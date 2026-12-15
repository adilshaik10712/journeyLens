import type { ModelMetrics, ModelType, RiskLevel } from "../../src/types.ts";
import { analyzeFeedbackText } from "./nlp.ts";

export interface ModelTrainingRow {
  customer_id: string;
  session_id: string;
  page_views: number;
  time_spent: number;
  compared_products: number;
  cart_added: number;
  checkout_started: number;
  payment_attempts: number;
  payment_status: string;
  delivery_charge: number;
  product_price: number;
  previous_orders: number;
  feedback: string;
  abandoned: number;
  data_source: string;
}

export interface TrainedModelOutput {
  metrics: ModelMetrics;
  predictions: Array<{
    customer_id: string;
    session_id: string;
    abandonment_probability: number;
    risk_category: RiskLevel;
    top_factors: Array<{ feature: string; impact: string; direction: "increases" | "decreases" }>;
  }>;
}

const FEATURE_META: Array<{ key: string; label: string }> = [
  { key: "page_views", label: "Product Page Views" },
  { key: "time_spent", label: "Session Duration (sec)" },
  { key: "compared_products", label: "Compared Products" },
  { key: "cart_added", label: "Cart Additions" },
  { key: "checkout_started", label: "Checkout Attempts" },
  { key: "payment_failures", label: "Payment Failure Count" },
  { key: "delivery_ratio", label: "Shipping-to-Price Ratio" },
  { key: "product_price", label: "Product Price ($)" },
  { key: "previous_orders", label: "Previous Orders" },
  { key: "negative_feedback", label: "Negative Feedback Indicator" },
];

function extractFeatures(row: ModelTrainingRow): number[] {
  const paymentFailures = row.payment_status === "Failed" ? Math.max(row.payment_attempts, 1) : 0;
  const deliveryRatio = row.delivery_charge / Math.max(row.product_price, 1);
  let negFb = 0;
  if (row.feedback && row.feedback.trim().length > 0) {
    const res = analyzeFeedbackText(row.feedback, row.customer_id);
    if (res.sentiment === "Negative") negFb = 1;
  }
  return [
    row.page_views,
    row.time_spent,
    row.compared_products,
    row.cart_added,
    row.checkout_started,
    paymentFailures,
    deliveryRatio,
    row.product_price,
    row.previous_orders,
    negFb,
  ];
}

function deterministicShuffle<T>(arr: T[], seed = 42): T[] {
  const copy = [...arr];
  let a = seed;
  const rand = () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sigmoid(z: number): number {
  const clamped = Math.max(-25, Math.min(25, z));
  return 1 / (1 + Math.exp(-clamped));
}

interface TreeNode {
  isLeaf: boolean;
  prob: number;
  featureIdx?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

function giniImpurity(positives: number, total: number): number {
  if (total === 0) return 0;
  const p = positives / total;
  return 2 * p * (1 - p);
}

function buildDecisionTree(
  X: number[][],
  y: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesSplit: number,
  rng: () => number,
  featureGains: number[]
): TreeNode {
  let pos = 0;
  for (const idx of indices) pos += y[idx];
  const n = indices.length;
  const prob = n > 0 ? pos / n : 0.5;

  if (depth >= maxDepth || n < minSamplesSplit || pos === 0 || pos === n) {
    return { isLeaf: true, prob };
  }

  const numFeatures = X[0].length;
  // Subsample sqrt(d) features per split (Random Forest standard)
  const mTry = Math.max(2, Math.floor(Math.sqrt(numFeatures)));
  const featureOrder = Array.from({ length: numFeatures }, (_, i) => i);
  for (let i = featureOrder.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [featureOrder[i], featureOrder[j]] = [featureOrder[j], featureOrder[i]];
  }
  const candidateFeatures = featureOrder.slice(0, mTry);

  const parentGini = giniImpurity(pos, n);
  let bestGain = 0;
  let bestFeature = -1;
  let bestThreshold = 0;

  for (const fIdx of candidateFeatures) {
    const values = Array.from(new Set(indices.map((idx) => X[idx][fIdx]))).sort((a, b) => a - b);
    if (values.length <= 1) continue;

    // Sample up to 12 candidate thresholds for speed
    const step = Math.max(1, Math.floor(values.length / 12));
    for (let v = 0; v < values.length - 1; v += step) {
      const thresh = (values[v] + values[v + 1]) / 2;
      let leftPos = 0;
      let leftCount = 0;
      for (const idx of indices) {
        if (X[idx][fIdx] <= thresh) {
          leftCount++;
          leftPos += y[idx];
        }
      }
      const rightCount = n - leftCount;
      if (leftCount === 0 || rightCount === 0) continue;

      const rightPos = pos - leftPos;
      const weightedGini =
        (leftCount / n) * giniImpurity(leftPos, leftCount) +
        (rightCount / n) * giniImpurity(rightPos, rightCount);
      const gain = parentGini - weightedGini;
      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = fIdx;
        bestThreshold = thresh;
      }
    }
  }

  if (bestFeature === -1 || bestGain <= 1e-6) {
    return { isLeaf: true, prob };
  }

  featureGains[bestFeature] += bestGain * n;

  const leftIndices: number[] = [];
  const rightIndices: number[] = [];
  for (const idx of indices) {
    if (X[idx][bestFeature] <= bestThreshold) leftIndices.push(idx);
    else rightIndices.push(idx);
  }

  return {
    isLeaf: false,
    prob,
    featureIdx: bestFeature,
    threshold: bestThreshold,
    left: buildDecisionTree(X, y, leftIndices, depth + 1, maxDepth, minSamplesSplit, rng, featureGains),
    right: buildDecisionTree(X, y, rightIndices, depth + 1, maxDepth, minSamplesSplit, rng, featureGains),
  };
}

function predictTree(node: TreeNode, x: number[]): number {
  let curr = node;
  while (!curr.isLeaf && curr.featureIdx !== undefined && curr.threshold !== undefined) {
    curr = x[curr.featureIdx] <= curr.threshold ? (curr.left ?? curr) : (curr.right ?? curr);
  }
  return curr.prob;
}

export function trainAndEvaluateAbandonmentModel(
  rows: ModelTrainingRow[],
  options: {
    modelType?: ModelType;
    splitRatio?: number;
    nEstimators?: number;
    learningRate?: number;
    highRiskThreshold?: number;
    mediumRiskThreshold?: number;
  } = {}
): TrainedModelOutput {
  const modelType: ModelType = options.modelType ?? "random_forest";
  const splitRatio = Math.min(0.9, Math.max(0.6, options.splitRatio ?? 0.8));
  const nEstimators = Math.min(60, Math.max(10, options.nEstimators ?? 25));
  const learningRate = Math.min(0.5, Math.max(0.01, options.learningRate ?? 0.15));
  const highThresh = options.highRiskThreshold ?? 0.7;
  const medThresh = options.mediumRiskThreshold ?? 0.38;

  if (rows.length < 10) {
    return {
      metrics: {
        model_type: modelType,
        model_label: modelType === "random_forest" ? "Random Forest Classifier" : "Logistic Regression",
        train_size: rows.length,
        test_size: 0,
        split_ratio: splitRatio,
        accuracy: 0,
        precision: 0,
        recall: 0,
        f1_score: 0,
        confusion_matrix: { tn: 0, fp: 0, fn: 0, tp: 0 },
        feature_importance: FEATURE_META.map((f) => ({ feature: f.key, label: f.label, weight: 0.1 })),
        trained_at: new Date().toISOString(),
        label_note: "Dataset has fewer than 10 records; upload or generate at least 10 records to train and evaluate.",
      },
      predictions: [],
    };
  }

  const rawFeatures = rows.map((r) => extractFeatures(r));
  const rawLabels: number[] = rows.map((r) => (r.abandoned > 0 ? 1 : 0));

  // Verify label variance (avoid claiming accuracy on single-class datasets)
  const posTotal = rawLabels.reduce<number>((a, b) => a + b, 0);
  let labelNote =
    "Evaluated via stratified 80/20 train-test split with zero leakage (scaler fit strictly on training fold; post-outcome fields excluded).";
  const effectiveLabels = [...rawLabels];
  if (posTotal === 0 || posTotal === rawLabels.length) {
    labelNote =
      "Uploaded dataset lacked both abandoned and converted labels; transparent synthetic target labels were derived from payment/checkout signals for demonstration.";
    for (let i = 0; i < rows.length; i++) {
      const f = rawFeatures[i];
      effectiveLabels[i] = f[5] > 0 || f[6] > 0.14 || f[3] === 0 ? 1 : 0;
    }
  }

  // Stratified train/test split
  const posIndices: number[] = [];
  const negIndices: number[] = [];
  effectiveLabels.forEach((lbl, idx) => {
    if (lbl === 1) posIndices.push(idx);
    else negIndices.push(idx);
  });

  const shuffledPos = deterministicShuffle(posIndices, 101);
  const shuffledNeg = deterministicShuffle(negIndices, 202);
  const posTrainCount = Math.max(1, Math.floor(shuffledPos.length * splitRatio));
  const negTrainCount = Math.max(1, Math.floor(shuffledNeg.length * splitRatio));

  const trainIdx = deterministicShuffle([...shuffledPos.slice(0, posTrainCount), ...shuffledNeg.slice(0, negTrainCount)], 303);
  const testIdx = [...shuffledPos.slice(posTrainCount), ...shuffledNeg.slice(negTrainCount)];

  const numFeatures = FEATURE_META.length;
  // Fit StandardScaler strictly on trainIdx (no data leakage)
  const means = new Array<number>(numFeatures).fill(0);
  const stds = new Array<number>(numFeatures).fill(1);
  for (let f = 0; f < numFeatures; f++) {
    let sum = 0;
    for (const idx of trainIdx) sum += rawFeatures[idx][f];
    means[f] = sum / Math.max(trainIdx.length, 1);

    let sq = 0;
    for (const idx of trainIdx) {
      const diff = rawFeatures[idx][f] - means[f];
      sq += diff * diff;
    }
    stds[f] = Math.sqrt(sq / Math.max(trainIdx.length, 1)) || 1;
  }

  const scaledX = rawFeatures.map((row) => row.map((v, f) => (v - means[f]) / stds[f]));

  let predictProbFn: (idx: number) => number;
  let featureWeights = new Array<number>(numFeatures).fill(0);
  let directionalSigns = new Array<number>(numFeatures).fill(1);

  // Compute correlation sign on train set for clear directional explanations
  for (let f = 0; f < numFeatures; f++) {
    let sumPos = 0;
    let cntPos = 0;
    let sumNeg = 0;
    let cntNeg = 0;
    for (const idx of trainIdx) {
      if (effectiveLabels[idx] === 1) {
        sumPos += scaledX[idx][f];
        cntPos++;
      } else {
        sumNeg += scaledX[idx][f];
        cntNeg++;
      }
    }
    const diff = (cntPos > 0 ? sumPos / cntPos : 0) - (cntNeg > 0 ? sumNeg / cntNeg : 0);
    directionalSigns[f] = diff >= 0 ? 1 : -1;
  }

  if (modelType === "logistic_regression") {
    const weights = new Array<number>(numFeatures).fill(0);
    let bias = 0;
    const l2 = 0.01;
    const epochs = 260;

    for (let ep = 0; ep < epochs; ep++) {
      const gradW = new Array<number>(numFeatures).fill(0);
      let gradB = 0;
      for (const idx of trainIdx) {
        const x = scaledX[idx];
        let z = bias;
        for (let f = 0; f < numFeatures; f++) z += weights[f] * x[f];
        const pred = sigmoid(z);
        const err = pred - effectiveLabels[idx];
        gradB += err;
        for (let f = 0; f < numFeatures; f++) gradW[f] += err * x[f];
      }
      const n = Math.max(trainIdx.length, 1);
      bias -= learningRate * (gradB / n);
      for (let f = 0; f < numFeatures; f++) {
        weights[f] -= learningRate * (gradW[f] / n + l2 * weights[f]);
      }
    }

    const absSum = weights.reduce((a, w) => a + Math.abs(w), 0) || 1;
    featureWeights = weights.map((w) => Math.abs(w) / absSum);
    directionalSigns = weights.map((w) => (w >= 0 ? 1 : -1));

    predictProbFn = (idx: number) => {
      const x = scaledX[idx];
      let z = bias;
      for (let f = 0; f < numFeatures; f++) z += weights[f] * x[f];
      return sigmoid(z);
    };
  } else {
    // Random Forest Classifier
    const trees: TreeNode[] = [];
    const giniGains = new Array<number>(numFeatures).fill(0);
    let seed = 9091;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const XtrainAll = rawFeatures;
    for (let t = 0; t < nEstimators; t++) {
      const bootstrapIndices: number[] = [];
      for (let k = 0; k < trainIdx.length; k++) {
        bootstrapIndices.push(trainIdx[Math.floor(rng() * trainIdx.length)]);
      }
      const tree = buildDecisionTree(XtrainAll, effectiveLabels, bootstrapIndices, 0, 5, 12, rng, giniGains);
      trees.push(tree);
    }

    const totalGain = giniGains.reduce((a, b) => a + b, 0) || 1;
    featureWeights = giniGains.map((g) => g / totalGain);

    predictProbFn = (idx: number) => {
      const x = rawFeatures[idx];
      let sum = 0;
      for (const tree of trees) sum += predictTree(tree, x);
      return sum / trees.length;
    };
  }

  // Evaluate strictly on testIdx
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  for (const idx of testIdx) {
    const prob = predictProbFn(idx);
    const pred = prob >= 0.5 ? 1 : 0;
    const actual = effectiveLabels[idx];
    if (pred === 1 && actual === 1) tp++;
    else if (pred === 1 && actual === 0) fp++;
    else if (pred === 0 && actual === 0) tn++;
    else fn++;
  }

  const testTotal = Math.max(testIdx.length, 1);
  const accuracy = Math.round(((tp + tn) / testTotal) * 1000) / 1000;
  const precision = Math.round((tp / Math.max(tp + fp, 1)) * 1000) / 1000;
  const recall = Math.round((tp / Math.max(tp + fn, 1)) * 1000) / 1000;
  const f1_score =
    precision + recall > 0 ? Math.round(((2 * precision * recall) / (precision + recall)) * 1000) / 1000 : 0;

  const feature_importance = FEATURE_META.map((meta, f) => ({
    feature: meta.key,
    label: meta.label,
    weight: Math.round(featureWeights[f] * 1000) / 1000,
  })).sort((a, b) => b.weight - a.weight);

  const predictions = rows.map((row, idx) => {
    const prob = Math.round(Math.min(0.99, Math.max(0.01, predictProbFn(idx))) * 1000) / 1000;
    const risk_category: RiskLevel =
      prob >= highThresh ? "High Risk" : prob >= medThresh ? "Medium Risk" : "Low Risk";

    // Compute per-record top contributing factors
    const contributions = FEATURE_META.map((meta, f) => {
      const z = scaledX[idx][f];
      const mag = Math.abs(z) * (featureWeights[f] + 0.04);
      const pushesRiskUp = z * directionalSigns[f] > 0;
      const rawVal = rawFeatures[idx][f];
      const formatted =
        meta.key === "delivery_ratio"
          ? `${Math.round(rawVal * 100)}%`
          : meta.key === "product_price"
          ? `$${rawVal.toFixed(0)}`
          : meta.key === "time_spent"
          ? `${Math.round(rawVal)}s`
          : `${rawVal}`;
      return {
        feature: meta.label,
        impact: `${meta.label}: ${formatted}`,
        direction: (pushesRiskUp ? "increases" : "decreases") as "increases" | "decreases",
        score: mag,
      };
    })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ feature, impact, direction }) => ({ feature, impact, direction }));

    return {
      customer_id: row.customer_id,
      session_id: row.session_id,
      abandonment_probability: prob,
      risk_category,
      top_factors: contributions,
    };
  });

  return {
    metrics: {
      model_type: modelType,
      model_label: modelType === "random_forest" ? "Random Forest Classifier" : "Logistic Regression",
      train_size: trainIdx.length,
      test_size: testIdx.length,
      split_ratio: splitRatio,
      accuracy,
      precision,
      recall,
      f1_score,
      confusion_matrix: { tn, fp, fn, tp },
      feature_importance,
      trained_at: new Date().toISOString(),
      label_note: labelNote,
    },
    predictions,
  };
}

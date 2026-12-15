import type { FeedbackAnalysisResult, FrictionCategory, SentimentLabel } from "../../src/types.ts";

type NlpCategory = Exclude<FrictionCategory, "None"> | "General Satisfaction";

const STOPWORDS = new Set([
  "i", "me", "my", "we", "our", "the", "a", "an", "and", "or", "but", "is", "are", "was", "were",
  "be", "been", "to", "of", "in", "on", "for", "with", "at", "by", "from", "as", "it", "this",
  "that", "not", "no", "too", "very", "so", "just", "have", "has", "had", "do", "does", "did",
  "can", "could", "would", "should", "will", "there", "their", "they", "them", "about", "after",
  "before", "during", "even", "though", "into", "more", "than", "when", "what", "why", "how",
]);

const TRAINING_CORPUS: Array<{ category: NlpCategory; docs: string[] }> = [
  {
    category: "Payment Failure",
    docs: [
      "my payment failed three times card declined gateway error",
      "credit debit card rejected payment retry timeout failed",
      "upi wallet transaction failed payment verification error 3ds",
      "checkout payment declined multiple attempts bank error",
      "payment keeps failing unable to pay charged error",
    ],
  },
  {
    category: "High Shipping Costs",
    docs: [
      "delivery charges are too high shipping fee expensive",
      "shipping cost jumped at checkout free shipping threshold",
      "extra delivery fee unreasonable cost shipping price",
      "shipping charges almost twenty percent of product price",
      "express delivery too expensive shipping cost surprised me",
    ],
  },
  {
    category: "Product Information Problems",
    docs: [
      "cannot find product specifications dimensions compatibility details",
      "sizing chart material details missing product description",
      "unclear product information lacks technical specs warranty",
      "images missing details dimensions specs unclear product page",
      "need more specification details before buying unclear info",
    ],
  },
  {
    category: "Delivery Uncertainty",
    docs: [
      "estimated delivery date keeps changing tracking timeline unclear",
      "not sure when item arrive delivery window dispatch guarantee",
      "unclear shipping timeline carrier delivery estimate uncertain",
      "when will this deliver before my trip no estimated arrival",
      "delivery date vague uncertain shipping duration",
    ],
  },
  {
    category: "Checkout Difficulties",
    docs: [
      "checkout process confusing too many required form fields",
      "promo code cleared shipping address checkout page reloaded",
      "forced account creation multi page checkout frustrating error",
      "complicated checkout steps broken form button mobile checkout",
      "cannot complete checkout form confusing validation error",
    ],
  },
  {
    category: "Poor Recommendations",
    docs: [
      "suggested accessories incompatible unrelated recommendations",
      "product recommendations showing mismatched out of stock items",
      "related products section irrelevant wrong alternatives",
      "recommendations did not match my style or searched product",
    ],
  },
  {
    category: "Cart Abandonment",
    docs: [
      "saved items in cart waiting for discount coupon promo",
      "added to cart to check total price left to think later",
      "got distracted abandoned cart forgot to finish order",
      "holding items in shopping cart comparing budget later",
    ],
  },
  {
    category: "Post-Purchase Concerns",
    docs: [
      "order is delayed tracking status stuck four days",
      "need return refund instructions package arrived late damaged",
      "order confirmed days ago still in transit support update",
      "refund status delayed shipment return policy customer support",
    ],
  },
  {
    category: "General Satisfaction",
    docs: [
      "smooth checkout fast confirmation happy with experience",
      "clear product specs reasonable shipping ordered quickly",
      "great experience payment went through first try love it",
      "easy comparison transparent delivery estimate awesome",
    ],
  },
];

const NEGATIVE_LEXICON = new Map<string, number>([
  ["fail", 2.0], ["failed", 2.2], ["failing", 2.0], ["declined", 2.0], ["error", 1.8],
  ["timeout", 1.8], ["rejected", 1.9], ["high", 1.1], ["expensive", 1.8], ["unreasonable", 1.9],
  ["cannot", 1.5], ["missing", 1.6], ["unclear", 1.6], ["lacks", 1.5], ["confusing", 1.8],
  ["frustrating", 2.0], ["broken", 2.0], ["delayed", 1.9], ["late", 1.6], ["stuck", 1.7],
  ["refund", 1.3], ["return", 1.0], ["incompatible", 1.8], ["unrelated", 1.5], ["irrelevant", 1.6],
  ["abandoned", 1.4], ["forgot", 1.0], ["problem", 1.5], ["issue", 1.4], ["bad", 1.8], ["poor", 1.8],
]);

const POSITIVE_LEXICON = new Map<string, number>([
  ["smooth", 1.8], ["fast", 1.5], ["happy", 1.8], ["clear", 1.5], ["reasonable", 1.5],
  ["great", 1.9], ["easy", 1.6], ["transparent", 1.6], ["love", 2.0], ["awesome", 2.0],
  ["quick", 1.4], ["helpful", 1.5], ["good", 1.5], ["reliable", 1.6], ["satisfied", 1.8],
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

interface TfidfModel {
  categories: NlpCategory[];
  idf: Map<string, number>;
  centroids: Map<NlpCategory, Map<string, number>>;
  vocabSize: number;
}

let cachedModel: TfidfModel | null = null;

function buildTfidfModel(): TfidfModel {
  if (cachedModel) return cachedModel;

  const allDocs: Array<{ category: NlpCategory; tokens: string[] }> = [];
  const df = new Map<string, number>();

  for (const group of TRAINING_CORPUS) {
    for (const doc of group.docs) {
      const tokens = tokenize(doc);
      allDocs.push({ category: group.category, tokens });
      const unique = new Set(tokens);
      for (const tok of unique) {
        df.set(tok, (df.get(tok) ?? 0) + 1);
      }
    }
  }

  const N = allDocs.length;
  const idf = new Map<string, number>();
  for (const [term, count] of df.entries()) {
    idf.set(term, Math.log((N + 1) / (count + 1)) + 1);
  }

  const centroids = new Map<NlpCategory, Map<string, number>>();
  for (const group of TRAINING_CORPUS) {
    const catVec = new Map<string, number>();
    const catDocs = allDocs.filter((d) => d.category === group.category);
    for (const d of catDocs) {
      const tf = new Map<string, number>();
      for (const tok of d.tokens) {
        tf.set(tok, (tf.get(tok) ?? 0) + 1);
      }
      for (const [tok, count] of tf.entries()) {
        const tfidf = (count / Math.max(d.tokens.length, 1)) * (idf.get(tok) ?? 1);
        catVec.set(tok, (catVec.get(tok) ?? 0) + tfidf / catDocs.length);
      }
    }
    // L2 normalize centroid
    let norm = 0;
    for (const v of catVec.values()) norm += v * v;
    norm = Math.sqrt(norm) || 1;
    for (const [k, v] of catVec.entries()) catVec.set(k, v / norm);
    centroids.set(group.category, catVec);
  }

  cachedModel = {
    categories: TRAINING_CORPUS.map((g) => g.category),
    idf,
    centroids,
    vocabSize: idf.size,
  };
  return cachedModel;
}

export function analyzeFeedbackText(text: string, customerId?: string): FeedbackAnalysisResult {
  const model = buildTfidfModel();
  const tokens = tokenize(text);

  if (tokens.length === 0) {
    return {
      customer_id: customerId,
      feedback_text: text,
      predicted_category: "Cart Abandonment",
      confidence: 0.45,
      sentiment: "Neutral",
      sentiment_score: 0,
      keywords: [],
      explanation: "Feedback text was empty or contained only stopwords; defaulted to neutral signal.",
    };
  }

  // Build TF-IDF vector for query
  const tf = new Map<string, number>();
  for (const tok of tokens) {
    tf.set(tok, (tf.get(tok) ?? 0) + 1);
  }

  const queryVec = new Map<string, number>();
  let queryNorm = 0;
  for (const [tok, count] of tf.entries()) {
    // Prefix/stem match against IDF vocabulary if exact match absent
    let idfVal = model.idf.get(tok);
    if (idfVal === undefined) {
      for (const [vocabTerm, vIdf] of model.idf.entries()) {
        if (tok.startsWith(vocabTerm.slice(0, 4)) || vocabTerm.startsWith(tok.slice(0, 4))) {
          idfVal = vIdf * 0.85;
          break;
        }
      }
    }
    const weight = (count / tokens.length) * (idfVal ?? 1.2);
    queryVec.set(tok, weight);
    queryNorm += weight * weight;
  }
  queryNorm = Math.sqrt(queryNorm) || 1;
  for (const [tok, w] of queryVec.entries()) {
    queryVec.set(tok, w / queryNorm);
  }

  // Cosine similarity against each category centroid
  const scores: Array<{ category: NlpCategory; sim: number; matchedTerms: string[] }> = [];
  for (const category of model.categories) {
    const centroid = model.centroids.get(category)!;
    let dot = 0;
    const matchedTerms: string[] = [];
    for (const [tok, qVal] of queryVec.entries()) {
      let cVal = centroid.get(tok) ?? 0;
      if (cVal === 0) {
        // Soft stem match for morphological variants (e.g. charges -> charge, fails -> fail)
        for (const [cTok, val] of centroid.entries()) {
          if (tok.length >= 4 && cTok.length >= 4 && (tok.startsWith(cTok.slice(0, 4)) || cTok.startsWith(tok.slice(0, 4)))) {
            cVal = Math.max(cVal, val * 0.8);
          }
        }
      }
      if (cVal > 0) {
        dot += qVal * cVal;
        matchedTerms.push(tok);
      }
    }
    scores.push({ category, sim: dot, matchedTerms });
  }

  scores.sort((a, b) => b.sim - a.sim);
  const best = scores[0];
  const second = scores[1];

  // Softmax over scaled cosine similarities for calibrated confidence
  const temp = 7.0;
  const maxSim = best.sim;
  const exps = scores.map((s) => Math.exp((s.sim - maxSim) * temp));
  const sumExps = exps.reduce((acc, v) => acc + v, 0);
  const rawConf = exps[0] / sumExps;
  const confidence = Math.round(Math.min(0.98, Math.max(0.42, rawConf)) * 100) / 100;

  // Sentiment calculation
  let posScore = 0;
  let negScore = 0;
  for (const tok of tokens) {
    posScore += POSITIVE_LEXICON.get(tok) ?? 0;
    negScore += NEGATIVE_LEXICON.get(tok) ?? 0;
  }
  const rawSentiment = (posScore - negScore) / Math.max(posScore + negScore, 1);
  let sentimentScore = Math.round(rawSentiment * 100) / 100;
  let sentiment: SentimentLabel = "Neutral";
  if (sentimentScore >= 0.18 || (best.category === "General Satisfaction" && negScore === 0)) {
    sentiment = "Positive";
    sentimentScore = Math.max(sentimentScore, 0.35);
  } else if (sentimentScore <= -0.15 || (best.category !== "General Satisfaction" && posScore === 0)) {
    sentiment = "Negative";
    sentimentScore = Math.min(sentimentScore, -0.35);
  }

  const keywords = Array.from(queryVec.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([term, score]) => ({ term, score: Math.round(score * 1000) / 1000 }));

  const matchedText = best.matchedTerms.length > 0
    ? `Matched TF-IDF terms (${best.matchedTerms.slice(0, 4).join(", ")})`
    : `Classified via semantic token distribution`;

  const marginNote = second && best.sim > 0
    ? ` with ${Math.round((best.sim - second.sim) * 100)}% cosine margin over ${second.category}.`
    : ".";

  return {
    customer_id: customerId,
    feedback_text: text,
    predicted_category: best.sim > 0.03 ? best.category : "Cart Abandonment",
    confidence,
    sentiment,
    sentiment_score: sentimentScore,
    keywords,
    explanation: `${matchedText}${marginNote}`,
  };
}

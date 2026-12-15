import type { DatabaseSync } from "node:sqlite";
import type {
  AbandonmentPredictionRow,
  AppSettings,
  CustomerProfileDetail,
  DashboardSummary,
  FeedbackAnalysisResult,
  FrictionCategory,
  FrictionDetection,
  JourneyRecord,
  ModelMetrics,
  RecoveryRecommendation,
  SeverityLevel,
} from "../src/types.ts";
import { generateSyntheticDataset, seedDatabaseIfEmpty } from "./data/generateData.ts";
import { clearAllJourneyData } from "./db.ts";
import { trainAndEvaluateAbandonmentModel } from "./ml/abandonmentModel.ts";
import { detectSessionFriction } from "./ml/frictionEngine.ts";
import { analyzeFeedbackText } from "./ml/nlp.ts";
import { validateAndCleanCsvRows, type RawCsvRow } from "./ml/preprocessing.ts";
import { buildRecoveryPlan } from "./ml/recoveryEngine.ts";

export const DEFAULT_SETTINGS: AppSettings = {
  active_model: "random_forest",
  split_ratio: 0.8,
  high_risk_threshold: 0.7,
  medium_risk_threshold: 0.38,
  dataset_filter: "all",
  n_estimators: 25,
  learning_rate: 0.15,
  gemini_configured: Boolean(process.env.GEMINI_API_KEY),
};

export function getSettings(db: DatabaseSync): AppSettings {
  const row = db.prepare("SELECT settings_json FROM model_metadata WHERE id = 1").get() as
    | { settings_json: string }
    | undefined;
  if (!row) {
    return { ...DEFAULT_SETTINGS, gemini_configured: Boolean(process.env.GEMINI_API_KEY) };
  }
  try {
    const parsed = JSON.parse(row.settings_json) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      gemini_configured: Boolean(process.env.GEMINI_API_KEY),
    };
  } catch {
    return { ...DEFAULT_SETTINGS, gemini_configured: Boolean(process.env.GEMINI_API_KEY) };
  }
}

export function getJoinedJourneyRecords(
  db: DatabaseSync,
  filters: {
    source?: "all" | "synthetic" | "uploaded";
    startDate?: string;
    endDate?: string;
    search?: string;
    customerId?: string;
    limit?: number;
  } = {}
): JourneyRecord[] {
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filters.source && filters.source !== "all") {
    conditions.push("s.data_source = ?");
    params.push(filters.source);
  }
  if (filters.startDate) {
    conditions.push("s.event_date >= ?");
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    conditions.push("s.event_date <= ?");
    params.push(filters.endDate);
  }
  if (filters.customerId) {
    conditions.push("s.customer_id = ?");
    params.push(filters.customerId);
  }
  if (filters.search && filters.search.trim() !== "") {
    const q = `%${filters.search.trim()}%`;
    conditions.push("(s.customer_id LIKE ? OR c.customer_name LIKE ? OR p.product_name LIKE ? OR s.session_id LIKE ?)");
    params.push(q, q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const limitClause = filters.limit ? `LIMIT ?` : "";
  if (filters.limit) params.push(filters.limit);

  const sql = `
    SELECT
      ROW_NUMBER() OVER (ORDER BY s.event_date DESC, s.session_id DESC) as id,
      s.customer_id,
      c.customer_name,
      c.segment as customer_segment,
      s.session_id,
      s.event_date,
      s.product_id,
      p.product_name,
      p.product_category,
      p.product_price,
      s.page_views,
      s.time_spent,
      s.compared_products,
      ca.cart_added,
      ca.checkout_started,
      pay.payment_attempts,
      pay.payment_status,
      ca.delivery_charge,
      o.delivery_status,
      COALESCE(
        (SELECT cf.feedback_text FROM customer_feedback cf WHERE cf.session_id = s.session_id LIMIT 1),
        ''
      ) as feedback,
      o.order_status,
      c.previous_orders,
      s.friction_type,
      ca.abandoned,
      s.data_source
    FROM sessions s
    JOIN customers c ON c.customer_id = s.customer_id
    JOIN products p ON p.product_id = s.product_id
    JOIN cart_activity ca ON ca.session_id = s.session_id
    JOIN payments pay ON pay.session_id = s.session_id
    JOIN orders o ON o.session_id = s.session_id
    ${whereClause}
    ORDER BY s.event_date DESC, s.session_id DESC
    ${limitClause}
  `;

  return db.prepare(sql).all(...params) as unknown as JourneyRecord[];
}

export function runFullAnalyticsPipeline(db: DatabaseSync, partialSettings?: Partial<AppSettings>): ModelMetrics {
  const currentSettings = getSettings(db);
  const settings: AppSettings = {
    ...currentSettings,
    ...partialSettings,
    gemini_configured: Boolean(process.env.GEMINI_API_KEY),
  };

  // Load all records matching dataset_filter (or all if training across full store)
  const rows = db.prepare(`
    SELECT
      s.customer_id,
      c.customer_name,
      s.session_id,
      s.event_date,
      s.product_id,
      p.product_name,
      p.product_category,
      p.product_price,
      p.spec_completeness,
      s.page_views,
      s.time_spent,
      s.compared_products,
      ca.cart_added,
      ca.checkout_started,
      pay.payment_attempts,
      pay.payment_status,
      ca.delivery_charge,
      o.delivery_status,
      o.order_status,
      c.previous_orders,
      ca.abandoned,
      s.data_source,
      COALESCE(
        (SELECT cf.feedback_text FROM customer_feedback cf WHERE cf.session_id = s.session_id LIMIT 1),
        ''
      ) as feedback
    FROM sessions s
    JOIN customers c ON c.customer_id = s.customer_id
    JOIN products p ON p.product_id = s.product_id
    JOIN cart_activity ca ON ca.session_id = s.session_id
    JOIN payments pay ON pay.session_id = s.session_id
    JOIN orders o ON o.session_id = s.session_id
    ${settings.dataset_filter !== "all" ? "WHERE s.data_source = ?" : ""}
  `).all(...(settings.dataset_filter !== "all" ? [settings.dataset_filter] : [])) as Array<{
    customer_id: string;
    customer_name: string;
    session_id: string;
    event_date: string;
    product_id: string;
    product_name: string;
    product_category: string;
    product_price: number;
    spec_completeness: number;
    page_views: number;
    time_spent: number;
    compared_products: number;
    cart_added: number;
    checkout_started: number;
    payment_attempts: number;
    payment_status: string;
    delivery_charge: number;
    delivery_status: string;
    order_status: string;
    previous_orders: number;
    abandoned: number;
    data_source: "synthetic" | "uploaded";
    feedback: string;
  }>;

  // Preserve admin approval statuses across re-runs
  const existingApprovals = new Map<string, string>();
  const oldRecs = db.prepare("SELECT session_id, approval_status FROM recovery_recommendations").all() as Array<{
    session_id: string;
    approval_status: string;
  }>;
  for (const r of oldRecs) {
    existingApprovals.set(r.session_id, r.approval_status);
  }

  // 1. Train & Evaluate ML Abandonment Model
  const mlResult = trainAndEvaluateAbandonmentModel(rows, {
    modelType: settings.active_model,
    splitRatio: settings.split_ratio,
    nEstimators: settings.n_estimators,
    learningRate: settings.learning_rate,
    highRiskThreshold: settings.high_risk_threshold,
    mediumRiskThreshold: settings.medium_risk_threshold,
  });

  const predMap = new Map(mlResult.predictions.map((p) => [p.session_id, p]));
  const nowIso = new Date().toISOString();

  db.exec("BEGIN TRANSACTION;");
  try {
    // 2. Refresh NLP metadata for feedback records missing keywords
    const feedbackRows = db.prepare("SELECT id, customer_id, feedback_text, keywords_json FROM customer_feedback").all() as Array<{
      id: number;
      customer_id: string;
      feedback_text: string;
      keywords_json: string;
    }>;
    const updateFb = db.prepare(
      "UPDATE customer_feedback SET predicted_category = ?, confidence = ?, sentiment = ?, sentiment_score = ?, keywords_json = ? WHERE id = ?"
    );
    for (const fb of feedbackRows) {
      if (fb.keywords_json === "[]" || !fb.keywords_json) {
        const res = analyzeFeedbackText(fb.feedback_text, fb.customer_id);
        updateFb.run(
          res.predicted_category,
          res.confidence,
          res.sentiment,
          res.sentiment_score,
          JSON.stringify(res.keywords),
          fb.id
        );
      }
    }

    // 3. Recompute friction_detections, abandonment_predictions, and recovery_recommendations
    db.exec("DELETE FROM friction_detections;");
    db.exec("DELETE FROM abandonment_predictions;");
    db.exec("DELETE FROM recovery_recommendations;");

    const insertFriction = db.prepare(`
      INSERT INTO friction_detections (
        customer_id, session_id, friction_category, detection_reason,
        severity_level, confidence_score, recommended_action, signal_sources, detected_at, data_source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertPrediction = db.prepare(`
      INSERT INTO abandonment_predictions (
        customer_id, session_id, abandonment_probability, risk_category,
        top_factors_json, model_type, predicted_at, data_source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertRecovery = db.prepare(`
      INSERT INTO recovery_recommendations (
        customer_id, session_id, friction_category, severity_level,
        abandonment_probability, recommended_action, why_suggested,
        action_steps_json, recovery_message, channel, approval_status,
        is_prediction_based, created_at, data_source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const updateSessionFriction = db.prepare("UPDATE sessions SET friction_type = ? WHERE session_id = ?");

    for (const row of rows) {
      const pred = predMap.get(row.session_id);
      if (pred) {
        insertPrediction.run(
          row.customer_id,
          row.session_id,
          pred.abandonment_probability,
          pred.risk_category,
          JSON.stringify(pred.top_factors),
          settings.active_model,
          nowIso,
          row.data_source
        );
      }

      const friction = detectSessionFriction(row);
      if (friction) {
        updateSessionFriction.run(friction.friction_category, row.session_id);
        insertFriction.run(
          friction.customer_id,
          friction.session_id,
          friction.friction_category,
          friction.detection_reason,
          friction.severity_level,
          friction.confidence_score,
          friction.recommended_action,
          friction.signal_sources,
          row.event_date,
          row.data_source
        );

        const prob = pred?.abandonment_probability ?? (row.abandoned ? 0.78 : 0.22);
        const plan = buildRecoveryPlan({
          customer_id: row.customer_id,
          customer_name: row.customer_name,
          session_id: row.session_id,
          product_name: row.product_name,
          product_category: row.product_category,
          product_price: row.product_price,
          delivery_charge: row.delivery_charge,
          friction_category: friction.friction_category,
          detection_reason: friction.detection_reason,
          severity_level: friction.severity_level,
          abandonment_probability: prob,
          payment_attempts: row.payment_attempts,
        });

        const status = existingApprovals.get(row.session_id) ?? "Pending Review";
        insertRecovery.run(
          row.customer_id,
          row.session_id,
          friction.friction_category,
          friction.severity_level,
          prob,
          plan.recommended_action,
          plan.why_suggested,
          JSON.stringify(plan.action_steps),
          plan.recovery_message,
          plan.channel,
          status,
          plan.is_prediction_based ? 1 : 0,
          row.event_date,
          row.data_source
        );
      } else {
        updateSessionFriction.run("None", row.session_id);
      }
    }

    db.prepare(`
      INSERT INTO model_metadata (id, model_type, metrics_json, settings_json, updated_at)
      VALUES (1, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        model_type = excluded.model_type,
        metrics_json = excluded.metrics_json,
        settings_json = excluded.settings_json,
        updated_at = excluded.updated_at
    `).run(settings.active_model, JSON.stringify(mlResult.metrics), JSON.stringify(settings), nowIso);

    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }

  return mlResult.metrics;
}

export function initializeStoreOnBoot(db: DatabaseSync): void {
  seedDatabaseIfEmpty(db, 1200);
  const meta = db.prepare("SELECT COUNT(*) as cnt FROM model_metadata").get() as { cnt: number };
  if (!meta || meta.cnt === 0) {
    runFullAnalyticsPipeline(db);
  }
}

export function getDashboardSummary(
  db: DatabaseSync,
  filters: { source?: "all" | "synthetic" | "uploaded"; startDate?: string; endDate?: string } = {}
): DashboardSummary {
  const settings = getSettings(db);
  const source = filters.source ?? settings.dataset_filter;
  const records = getJoinedJourneyRecords(db, {
    source,
    startDate: filters.startDate,
    endDate: filters.endDate,
  });

  const uniqueCustomers = new Set(records.map((r) => r.customer_id));
  const totalSessions = records.length;
  const totalOrders = records.filter((r) => r.order_status === "Confirmed" || r.order_status === "Refund Requested").length;
  const totalCartAbandonments = records.filter((r) => r.cart_added === 1 && r.abandoned === 1).length;
  const totalAbandoned = records.filter((r) => r.abandoned === 1).length;
  const successfulPayments = records.filter((r) => r.payment_status === "Success").length;
  const failedPayments = records.filter((r) => r.payment_status === "Failed").length;
  const conversionRate = totalSessions > 0 ? Math.round((totalOrders / totalSessions) * 1000) / 10 : 0;
  const abandonmentRate = totalSessions > 0 ? Math.round((totalAbandoned / totalSessions) * 1000) / 10 : 0;

  // Count high-risk unique customers in scope
  const highRiskRow = db
    .prepare(
      `SELECT COUNT(DISTINCT customer_id) as cnt FROM abandonment_predictions WHERE risk_category = 'High Risk' ${
        source !== "all" ? "AND data_source = ?" : ""
      }`
    )
    .get(...(source !== "all" ? [source] : [])) as { cnt: number };

  const frictionWhere: string[] = [];
  const frictionParams: string[] = [];
  if (source !== "all") {
    frictionWhere.push("data_source = ?");
    frictionParams.push(source);
  }
  if (filters.startDate) {
    frictionWhere.push("detected_at >= ?");
    frictionParams.push(filters.startDate);
  }
  if (filters.endDate) {
    frictionWhere.push("detected_at <= ?");
    frictionParams.push(filters.endDate);
  }
  const fClause = frictionWhere.length > 0 ? `WHERE ${frictionWhere.join(" AND ")}` : "";
  const frictionRows = db
    .prepare(`SELECT friction_category, COUNT(*) as cnt FROM friction_detections ${fClause} GROUP BY friction_category ORDER BY cnt DESC`)
    .all(...frictionParams) as Array<{ friction_category: string; cnt: number }>;

  const totalFrictionIssues = frictionRows.reduce((acc, r) => acc + r.cnt, 0);
  const friction_distribution = frictionRows.map((r) => ({
    category: r.friction_category,
    count: r.cnt,
    percentage: totalFrictionIssues > 0 ? Math.round((r.cnt / totalFrictionIssues) * 1000) / 10 : 0,
  }));

  // Daily trends (sorted ascending)
  const dailyMap = new Map<string, { date: string; orders: number; abandonments: number; revenue: number; sessions: number }>();
  const monthlyMap = new Map<string, { month: string; orders: number; abandonments: number; revenue: number }>();
  const categoryMap = new Map<string, { category: string; views: number; cart_adds: number; orders: number; abandonments: number }>();
  const paymentMap = new Map<string, number>([
    ["Success", 0],
    ["Failed", 0],
    ["Pending", 0],
    ["None", 0],
  ]);

  for (const r of records) {
    const d = dailyMap.get(r.event_date) ?? { date: r.event_date, orders: 0, abandonments: 0, revenue: 0, sessions: 0 };
    d.sessions++;
    if (r.order_status === "Confirmed") {
      d.orders++;
      d.revenue = Math.round((d.revenue + r.product_price) * 100) / 100;
    }
    if (r.abandoned === 1) d.abandonments++;
    dailyMap.set(r.event_date, d);

    const monthKey = r.event_date.slice(0, 7);
    const m = monthlyMap.get(monthKey) ?? { month: monthKey, orders: 0, abandonments: 0, revenue: 0 };
    if (r.order_status === "Confirmed") {
      m.orders++;
      m.revenue = Math.round((m.revenue + r.product_price) * 100) / 100;
    }
    if (r.abandoned === 1) m.abandonments++;
    monthlyMap.set(monthKey, m);

    const c = categoryMap.get(r.product_category) ?? {
      category: r.product_category,
      views: 0,
      cart_adds: 0,
      orders: 0,
      abandonments: 0,
    };
    c.views += r.page_views;
    c.cart_adds += r.cart_added;
    if (r.order_status === "Confirmed") c.orders++;
    if (r.abandoned === 1) c.abandonments++;
    categoryMap.set(r.product_category, c);

    paymentMap.set(r.payment_status, (paymentMap.get(r.payment_status) ?? 0) + 1);
  }

  // 8-stage Customer Journey Funnel
  const stage1 = totalSessions;
  const stage2 = records.filter((r) => r.page_views >= 2).length;
  const stage3 = records.filter((r) => r.compared_products >= 1 || r.page_views >= 4).length;
  const stage4 = records.filter((r) => r.cart_added === 1).length;
  const stage5 = records.filter((r) => r.checkout_started === 1).length;
  const stage6 = records.filter((r) => r.payment_attempts >= 1).length;
  const stage7 = records.filter((r) => r.order_status === "Confirmed" || r.order_status === "Refund Requested").length;
  const stage8 = records.filter((r) => r.order_status === "Confirmed" && r.delivery_status === "Delivered").length;

  const rawStages = [
    { stage: "1. Website Visit", count: stage1 },
    { stage: "2. Product Browsing", count: stage2 },
    { stage: "3. Product Comparison", count: stage3 },
    { stage: "4. Add to Cart", count: stage4 },
    { stage: "5. Checkout", count: stage5 },
    { stage: "6. Payment", count: stage6 },
    { stage: "7. Order Confirmation", count: stage7 },
    { stage: "8. Post-Purchase Delivered", count: stage8 },
  ];

  const journey_funnel = rawStages.map((s, idx) => {
    const prevCount = idx === 0 ? s.count : Math.max(rawStages[idx - 1].count, s.count);
    const dropOff = idx === 0 ? 0 : Math.max(0, rawStages[idx - 1].count - s.count);
    const convFromPrev = prevCount > 0 ? Math.round((s.count / prevCount) * 1000) / 10 : 100;
    const dropOffRate = prevCount > 0 ? Math.round((dropOff / prevCount) * 1000) / 10 : 0;
    return {
      stage: s.stage,
      step: idx + 1,
      count: s.count,
      conversion_from_prev: convFromPrev,
      drop_off_count: dropOff,
      drop_off_rate: dropOffRate,
    };
  });

  const sourceCounts = db
    .prepare("SELECT data_source, COUNT(*) as cnt FROM sessions GROUP BY data_source")
    .all() as Array<{ data_source: string; cnt: number }>;

  return {
    kpis: {
      total_customers: uniqueCustomers.size,
      total_sessions: totalSessions,
      total_orders: totalOrders,
      total_cart_abandonments: totalCartAbandonments,
      successful_payments: successfulPayments,
      failed_payments: failedPayments,
      conversion_rate: conversionRate,
      abandonment_rate: abandonmentRate,
      high_risk_customers: highRiskRow?.cnt ?? 0,
      total_friction_issues: totalFrictionIssues,
    },
    daily_trends: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-30),
    monthly_trends: Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
    payment_breakdown: Array.from(paymentMap.entries()).map(([status, count]) => ({ status, count })),
    friction_distribution,
    activity_by_category: Array.from(categoryMap.values()),
    journey_funnel,
    data_sources: {
      synthetic_count: sourceCounts.find((s) => s.data_source === "synthetic")?.cnt ?? 0,
      uploaded_count: sourceCounts.find((s) => s.data_source === "uploaded")?.cnt ?? 0,
    },
  };
}

export function getFrictionDetections(
  db: DatabaseSync,
  filters: { category?: string; severity?: string; search?: string; source?: string } = {}
): FrictionDetection[] {
  const conds: string[] = [];
  const params: string[] = [];
  if (filters.source && filters.source !== "all") {
    conds.push("data_source = ?");
    params.push(filters.source);
  }
  if (filters.category && filters.category !== "all") {
    conds.push("friction_category = ?");
    params.push(filters.category);
  }
  if (filters.severity && filters.severity !== "all") {
    conds.push("severity_level = ?");
    params.push(filters.severity);
  }
  if (filters.search) {
    const q = `%${filters.search.trim()}%`;
    conds.push("(customer_id LIKE ? OR detection_reason LIKE ? OR friction_category LIKE ?)");
    params.push(q, q, q);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  return db
    .prepare(`SELECT * FROM friction_detections ${where} ORDER BY confidence_score DESC, detected_at DESC LIMIT 300`)
    .all(...params) as unknown as FrictionDetection[];
}

export function getAbandonmentPredictions(
  db: DatabaseSync,
  filters: { risk?: string; search?: string; source?: string } = {}
): AbandonmentPredictionRow[] {
  const conds: string[] = [];
  const params: string[] = [];
  if (filters.source && filters.source !== "all") {
    conds.push("ap.data_source = ?");
    params.push(filters.source);
  }
  if (filters.risk && filters.risk !== "all") {
    conds.push("ap.risk_category = ?");
    params.push(filters.risk);
  }
  if (filters.search) {
    const q = `%${filters.search.trim()}%`;
    conds.push("(ap.customer_id LIKE ? OR c.customer_name LIKE ? OR p.product_name LIKE ?)");
    params.push(q, q, q);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  const rows = db
    .prepare(
      `SELECT
        ap.customer_id,
        ap.session_id,
        c.customer_name,
        p.product_name,
        p.product_price,
        ca.delivery_charge,
        ap.abandonment_probability,
        ap.risk_category,
        ca.abandoned as actual_abandoned,
        ap.top_factors_json,
        ap.data_source
      FROM abandonment_predictions ap
      JOIN customers c ON c.customer_id = ap.customer_id
      JOIN sessions s ON s.session_id = ap.session_id
      JOIN products p ON p.product_id = s.product_id
      JOIN cart_activity ca ON ca.session_id = ap.session_id
      ${where}
      ORDER BY ap.abandonment_probability DESC
      LIMIT 300`
    )
    .all(...params) as Array<{
    customer_id: string;
    session_id: string;
    customer_name: string;
    product_name: string;
    product_price: number;
    delivery_charge: number;
    abandonment_probability: number;
    risk_category: AbandonmentPredictionRow["risk_category"];
    actual_abandoned: number;
    top_factors_json: string;
    data_source: "synthetic" | "uploaded";
  }>;

  return rows.map((r) => ({
    ...r,
    top_factors: JSON.parse(r.top_factors_json || "[]"),
  }));
}

export function getRecoveryRecommendations(
  db: DatabaseSync,
  filters: { category?: string; status?: string; search?: string; source?: string } = {}
): RecoveryRecommendation[] {
  const conds: string[] = [];
  const params: string[] = [];
  if (filters.source && filters.source !== "all") {
    conds.push("rr.data_source = ?");
    params.push(filters.source);
  }
  if (filters.category && filters.category !== "all") {
    conds.push("rr.friction_category = ?");
    params.push(filters.category);
  }
  if (filters.status && filters.status !== "all") {
    conds.push("rr.approval_status = ?");
    params.push(filters.status);
  }
  if (filters.search) {
    const q = `%${filters.search.trim()}%`;
    conds.push("(rr.customer_id LIKE ? OR c.customer_name LIKE ? OR rr.recommended_action LIKE ?)");
    params.push(q, q, q);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";

  const rows = db
    .prepare(
      `SELECT
        rr.id,
        rr.customer_id,
        rr.session_id,
        c.customer_name,
        rr.friction_category,
        rr.severity_level,
        rr.abandonment_probability,
        rr.recommended_action,
        rr.why_suggested,
        rr.action_steps_json,
        rr.recovery_message,
        rr.channel,
        rr.approval_status,
        rr.is_prediction_based,
        rr.created_at
      FROM recovery_recommendations rr
      JOIN customers c ON c.customer_id = rr.customer_id
      ${where}
      ORDER BY rr.abandonment_probability DESC, rr.id DESC
      LIMIT 250`
    )
    .all(...params) as Array<{
    id: number;
    customer_id: string;
    session_id: string;
    customer_name: string;
    friction_category: Exclude<FrictionCategory, "None">;
    severity_level: SeverityLevel;
    abandonment_probability: number;
    recommended_action: string;
    why_suggested: string;
    action_steps_json: string;
    recovery_message: string;
    channel: RecoveryRecommendation["channel"];
    approval_status: RecoveryRecommendation["approval_status"];
    is_prediction_based: number;
    created_at: string;
  }>;

  return rows.map((r) => ({
    ...r,
    action_steps: JSON.parse(r.action_steps_json || "[]"),
    is_prediction_based: Boolean(r.is_prediction_based),
  }));
}

export function getCustomerProfileDetail(db: DatabaseSync, customerId: string): CustomerProfileDetail | null {
  const cust = db.prepare("SELECT * FROM customers WHERE customer_id = ?").get(customerId) as
    | {
        customer_id: string;
        customer_name: string;
        email_masked: string;
        segment: string;
        previous_orders: number;
        data_source: string;
      }
    | undefined;
  if (!cust) return null;

  const sessions = getJoinedJourneyRecords(db, { customerId });
  const latest = sessions[0];

  const viewedMap = new Map<
    string,
    { product_id: string; product_name: string; product_category: string; product_price: number; page_views: number; time_spent: number }
  >();
  for (const s of sessions) {
    const existing = viewedMap.get(s.product_id);
    if (existing) {
      existing.page_views += s.page_views;
      existing.time_spent += s.time_spent;
    } else {
      viewedMap.set(s.product_id, {
        product_id: s.product_id,
        product_name: s.product_name,
        product_category: s.product_category,
        product_price: s.product_price,
        page_views: s.page_views,
        time_spent: s.time_spent,
      });
    }
  }

  const cart_items = sessions
    .filter((s) => s.cart_added === 1)
    .map((s) => ({
      session_id: s.session_id,
      product_name: s.product_name,
      product_price: s.product_price,
      delivery_charge: s.delivery_charge,
      checkout_started: s.checkout_started,
      order_status: s.order_status,
    }));

  const payments = sessions
    .filter((s) => s.payment_attempts > 0 || s.payment_status !== "None")
    .map((s) => ({
      session_id: s.session_id,
      event_date: s.event_date,
      amount: Math.round((s.product_price + s.delivery_charge) * 100) / 100,
      attempts: s.payment_attempts,
      status: s.payment_status,
    }));

  const orders = sessions.map((s) => ({
    session_id: s.session_id,
    event_date: s.event_date,
    product_name: s.product_name,
    amount: Math.round((s.product_price + s.delivery_charge) * 100) / 100,
    order_status: s.order_status,
    delivery_status: s.delivery_status,
  }));

  const fbRows = db
    .prepare("SELECT * FROM customer_feedback WHERE customer_id = ? ORDER BY analyzed_at DESC")
    .all(customerId) as Array<{
    id: number;
    customer_id: string;
    feedback_text: string;
    predicted_category: FeedbackAnalysisResult["predicted_category"];
    confidence: number;
    sentiment: FeedbackAnalysisResult["sentiment"];
    sentiment_score: number;
    keywords_json: string;
    analyzed_at: string;
  }>;

  const feedbacks: FeedbackAnalysisResult[] = fbRows.map((r) => ({
    id: r.id,
    customer_id: r.customer_id,
    feedback_text: r.feedback_text,
    predicted_category: r.predicted_category,
    confidence: r.confidence,
    sentiment: r.sentiment,
    sentiment_score: r.sentiment_score,
    keywords: JSON.parse(r.keywords_json || "[]"),
    explanation: `Classified into ${r.predicted_category} (${Math.round(r.confidence * 100)}% confidence).`,
    analyzed_at: r.analyzed_at,
  }));

  const frictions = getFrictionDetections(db, {}).filter((f) => f.customer_id === customerId);
  const preds = getAbandonmentPredictions(db, {}).filter((p) => p.customer_id === customerId);
  const recommendations = getRecoveryRecommendations(db, {}).filter((r) => r.customer_id === customerId);

  // Build customer journey timeline for latest session
  const timeline: CustomerProfileDetail["timeline"] = [];
  if (latest) {
    timeline.push({
      stage: "Website Visit & Product Browsing",
      timestamp: latest.event_date,
      detail: `Viewed ${latest.product_name} (${latest.page_views} pages, ${Math.round(latest.time_spent)}s)`,
      status: "completed",
    });
    if (latest.compared_products > 0) {
      timeline.push({
        stage: "Product Comparison",
        timestamp: latest.event_date,
        detail: `Compared ${latest.compared_products} related alternatives`,
        status: "completed",
      });
    }
    timeline.push({
      stage: "Add to Cart",
      timestamp: latest.event_date,
      detail: latest.cart_added ? `Added ${latest.product_name} ($${latest.product_price.toFixed(2)})` : "Did not add item to cart",
      status: latest.cart_added ? "completed" : "dropped",
    });
    if (latest.cart_added) {
      timeline.push({
        stage: "Checkout Initiated",
        timestamp: latest.event_date,
        detail: latest.checkout_started
          ? `Checkout started · Delivery fee $${latest.delivery_charge.toFixed(2)}`
          : "Left before starting checkout",
        status: latest.checkout_started ? "completed" : "dropped",
      });
    }
    if (latest.checkout_started) {
      timeline.push({
        stage: "Payment Processing",
        timestamp: latest.event_date,
        detail:
          latest.payment_status === "Success"
            ? `Payment succeeded in ${latest.payment_attempts} attempt(s)`
            : latest.payment_status === "Failed"
            ? `Payment failed after ${latest.payment_attempts} attempt(s)`
            : "No payment submitted",
        status: latest.payment_status === "Success" ? "completed" : latest.payment_status === "Failed" ? "warning" : "dropped",
      });
    }
    timeline.push({
      stage: "Order & Post-Purchase",
      timestamp: latest.event_date,
      detail: `Order ${latest.order_status} · Delivery ${latest.delivery_status}`,
      status:
        latest.order_status === "Confirmed" && latest.delivery_status !== "Delayed"
          ? "completed"
          : latest.order_status === "Confirmed"
          ? "warning"
          : "dropped",
    });
  }

  return {
    customer: cust,
    sessions,
    viewed_products: Array.from(viewedMap.values()),
    cart_items,
    payments,
    orders,
    feedbacks,
    frictions,
    prediction: preds[0] ?? null,
    recommendations,
    timeline,
  };
}

export function ingestCsvRows(db: DatabaseSync, rawRows: RawCsvRow[]) {
  const report = validateAndCleanCsvRows(rawRows);
  if (report.cleaned_rows.length === 0) {
    return { report, metrics: null };
  }

  db.exec("BEGIN TRANSACTION;");
  try {
    const insertProd = db.prepare(`
      INSERT OR IGNORE INTO products (product_id, product_name, product_category, product_price, avg_delivery_days, spec_completeness)
      VALUES (?, ?, ?, ?, 3, 0.85)
    `);
    const insertCust = db.prepare(`
      INSERT OR IGNORE INTO customers (customer_id, customer_name, email_masked, segment, previous_orders, data_source, created_at)
      VALUES (?, ?, ?, 'Uploaded Segment', ?, 'uploaded', ?)
    `);
    const insertSes = db.prepare(`
      INSERT OR REPLACE INTO sessions (session_id, customer_id, product_id, event_date, page_views, time_spent, compared_products, friction_type, data_source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'uploaded')
    `);
    const insertCart = db.prepare(`
      INSERT OR REPLACE INTO cart_activity (session_id, customer_id, product_id, cart_added, checkout_started, delivery_charge, abandoned, data_source)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'uploaded')
    `);
    const insertPay = db.prepare(`
      INSERT OR REPLACE INTO payments (session_id, customer_id, payment_attempts, payment_status, amount, payment_method_type, data_source)
      VALUES (?, ?, ?, ?, ?, 'Card', 'uploaded')
    `);
    const insertOrder = db.prepare(`
      INSERT OR REPLACE INTO orders (session_id, customer_id, product_id, order_status, delivery_status, order_total, event_date, data_source)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'uploaded')
    `);
    const insertFb = db.prepare(`
      INSERT INTO customer_feedback (customer_id, session_id, feedback_text, predicted_category, confidence, sentiment, sentiment_score, keywords_json, analyzed_at, data_source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'uploaded')
    `);

    for (const r of report.cleaned_rows) {
      insertProd.run(r.product_id, r.product_name, r.product_category, r.product_price);
      insertCust.run(r.customer_id, r.customer_name, `${r.customer_id.toLowerCase()}@uploaded.example`, r.previous_orders, r.event_date);
      insertSes.run(r.session_id, r.customer_id, r.product_id, r.event_date, r.page_views, r.time_spent, r.compared_products, r.friction_type);
      insertCart.run(r.session_id, r.customer_id, r.product_id, r.cart_added, r.checkout_started, r.delivery_charge, r.abandoned);
      insertPay.run(r.session_id, r.customer_id, r.payment_attempts, r.payment_status, r.product_price + r.delivery_charge);
      insertOrder.run(r.session_id, r.customer_id, r.product_id, r.order_status, r.delivery_status, r.product_price + r.delivery_charge, r.event_date);

      if (r.feedback) {
        const nlp = analyzeFeedbackText(r.feedback, r.customer_id);
        insertFb.run(
          r.customer_id,
          r.session_id,
          r.feedback,
          nlp.predicted_category,
          nlp.confidence,
          nlp.sentiment,
          nlp.sentiment_score,
          JSON.stringify(nlp.keywords),
          r.event_date
        );
      }
    }
    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }

  const metrics = runFullAnalyticsPipeline(db);
  return {
    report: {
      total_rows: report.total_rows,
      valid_rows: report.valid_rows,
      duplicates_removed: report.duplicates_removed,
      missing_imputed: report.missing_imputed,
      sensitive_columns_stripped: report.sensitive_columns_stripped,
      inferred_labels_count: report.inferred_labels_count,
      warnings: report.warnings,
    },
    metrics,
  };
}

export function regenerateSyntheticStore(db: DatabaseSync, count = 1200): ModelMetrics {
  clearAllJourneyData(db, "synthetic");
  generateSyntheticDataset(db, count);
  return runFullAnalyticsPipeline(db);
}

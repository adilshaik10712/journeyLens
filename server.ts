import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { createServer as createViteServer } from "vite";
import type { ModelMetrics } from "./src/types.ts";
import { getDb, clearAllJourneyData } from "./server/db.ts";
import { analyzeFeedbackText } from "./server/ml/nlp.ts";
import { refineRecoveryMessageWithGemini } from "./server/ml/recoveryEngine.ts";
import {
  getAbandonmentPredictions,
  getCustomerProfileDetail,
  getDashboardSummary,
  getFrictionDetections,
  getJoinedJourneyRecords,
  getRecoveryRecommendations,
  getSettings,
  ingestCsvRows,
  initializeStoreOnBoot,
  regenerateSyntheticStore,
  runFullAnalyticsPipeline,
} from "./server/pipeline.ts";

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  const db = getDb();
  initializeStoreOnBoot(db);

  // 1. Dashboard Summary
  app.get("/api/dashboard", (req, res) => {
    try {
      const source = (req.query.source as "all" | "synthetic" | "uploaded") || undefined;
      const startDate = typeof req.query.startDate === "string" ? req.query.startDate : undefined;
      const endDate = typeof req.query.endDate === "string" ? req.query.endDate : undefined;
      const summary = getDashboardSummary(db, { source, startDate, endDate });
      res.json(summary);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 2. Customer Records & Data Management
  app.get("/api/customers", (req, res) => {
    try {
      const source = (req.query.source as "all" | "synthetic" | "uploaded") || getSettings(db).dataset_filter;
      const search = typeof req.query.search === "string" ? req.query.search : undefined;
      const customerId = typeof req.query.customerId === "string" ? req.query.customerId : undefined;
      const limit = req.query.limit ? Math.min(2000, Math.max(1, Number(req.query.limit))) : 250;
      const records = getJoinedJourneyRecords(db, { source, search, customerId, limit });
      res.json({ records, total: records.length });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get("/api/customers/:customerId", (req, res) => {
    try {
      const detail = getCustomerProfileDetail(db, req.params.customerId);
      if (!detail) {
        res.status(404).json({ error: `Customer '${req.params.customerId}' not found.` });
        return;
      }
      res.json(detail);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post("/api/customers/upload", (req, res) => {
    try {
      const rows = req.body?.rows;
      if (!Array.isArray(rows) || rows.length === 0) {
        res.status(400).json({ error: "Please provide a non-empty array of parsed CSV rows." });
        return;
      }
      const result = ingestCsvRows(db, rows);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post("/api/customers/add", (req, res) => {
    try {
      const body = req.body;
      if (!body || typeof body !== "object") {
        res.status(400).json({ error: "Invalid customer payload." });
        return;
      }
      const result = ingestCsvRows(db, [body]);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.delete("/api/customers/:customerId", (req, res) => {
    try {
      const cid = req.params.customerId;
      const info = db.prepare("DELETE FROM customers WHERE customer_id = ?").run(cid);
      if (Number(info.changes) === 0) {
        res.status(404).json({ error: "Customer not found." });
        return;
      }
      db.prepare("DELETE FROM friction_detections WHERE customer_id = ?").run(cid);
      db.prepare("DELETE FROM abandonment_predictions WHERE customer_id = ?").run(cid);
      db.prepare("DELETE FROM recovery_recommendations WHERE customer_id = ?").run(cid);
      db.prepare("DELETE FROM customer_feedback WHERE customer_id = ?").run(cid);
      res.json({ deleted: cid });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 3. Friction Detections
  app.get("/api/frictions", (req, res) => {
    try {
      const source = (req.query.source as string) || getSettings(db).dataset_filter;
      const category = typeof req.query.category === "string" ? req.query.category : "all";
      const severity = typeof req.query.severity === "string" ? req.query.severity : "all";
      const search = typeof req.query.search === "string" ? req.query.search : undefined;
      const items = getFrictionDetections(db, { source, category, severity, search });
      res.json({ items });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 4. Abandonment Prediction & Model Training
  app.get("/api/predictions", (req, res) => {
    try {
      const settings = getSettings(db);
      const source = (req.query.source as string) || settings.dataset_filter;
      const risk = typeof req.query.risk === "string" ? req.query.risk : "all";
      const search = typeof req.query.search === "string" ? req.query.search : undefined;
      const predictions = getAbandonmentPredictions(db, { source, risk, search });

      const meta = db.prepare("SELECT metrics_json FROM model_metadata WHERE id = 1").get() as
        | { metrics_json: string }
        | undefined;
      const metrics: ModelMetrics | null = meta ? (JSON.parse(meta.metrics_json) as ModelMetrics) : null;
      res.json({ predictions, metrics });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post("/api/ml/retrain", (req, res) => {
    try {
      const { active_model, split_ratio, high_risk_threshold, medium_risk_threshold, dataset_filter, n_estimators, learning_rate } =
        req.body ?? {};
      const metrics = runFullAnalyticsPipeline(db, {
        ...(active_model ? { active_model } : {}),
        ...(typeof split_ratio === "number" ? { split_ratio } : {}),
        ...(typeof high_risk_threshold === "number" ? { high_risk_threshold } : {}),
        ...(typeof medium_risk_threshold === "number" ? { medium_risk_threshold } : {}),
        ...(dataset_filter ? { dataset_filter } : {}),
        ...(typeof n_estimators === "number" ? { n_estimators } : {}),
        ...(typeof learning_rate === "number" ? { learning_rate } : {}),
      });
      res.json({ metrics, settings: getSettings(db) });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 5. NLP Customer Feedback Analysis
  app.get("/api/feedback", (req, res) => {
    try {
      const settings = getSettings(db);
      const source = (req.query.source as string) || settings.dataset_filter;
      const rows = db
        .prepare(
          `SELECT * FROM customer_feedback ${
            source !== "all" ? "WHERE data_source = ?" : ""
          } ORDER BY id DESC LIMIT 200`
        )
        .all(...(source !== "all" ? [source] : [])) as Array<{
        id: number;
        customer_id: string;
        feedback_text: string;
        predicted_category: string;
        confidence: number;
        sentiment: string;
        sentiment_score: number;
        keywords_json: string;
        analyzed_at: string;
      }>;
      const items = rows.map((r) => ({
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
      res.json({ items });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post("/api/feedback/analyze", (req, res) => {
    try {
      const { text, texts, saveToDb, customer_id } = req.body ?? {};
      if (Array.isArray(texts)) {
        const results = texts
          .filter((t) => typeof t === "string" && t.trim().length > 0)
          .slice(0, 200)
          .map((t, i) => {
            const analysis = analyzeFeedbackText(t, `FB-${i + 1}`);
            if (saveToDb) {
              db.prepare(
                `INSERT INTO customer_feedback (customer_id, session_id, feedback_text, predicted_category, confidence, sentiment, sentiment_score, keywords_json, analyzed_at, data_source)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'uploaded')`
              ).run(
                analysis.customer_id ?? `FB-${i + 1}`,
                `FB-SES-${Date.now()}-${i}`,
                analysis.feedback_text,
                analysis.predicted_category,
                analysis.confidence,
                analysis.sentiment,
                analysis.sentiment_score,
                JSON.stringify(analysis.keywords),
                new Date().toISOString().slice(0, 10)
              );
            }
            return analysis;
          });
        res.json({ results });
        return;
      }

      if (typeof text !== "string" || text.trim().length === 0) {
        res.status(400).json({ error: "Please provide feedback text to analyze." });
        return;
      }
      const analysis = analyzeFeedbackText(text, typeof customer_id === "string" ? customer_id : undefined);
      if (saveToDb) {
        db.prepare(
          `INSERT INTO customer_feedback (customer_id, session_id, feedback_text, predicted_category, confidence, sentiment, sentiment_score, keywords_json, analyzed_at, data_source)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'uploaded')`
        ).run(
          analysis.customer_id ?? "ADMIN-TEST",
          `FB-SES-${Date.now()}`,
          analysis.feedback_text,
          analysis.predicted_category,
          analysis.confidence,
          analysis.sentiment,
          analysis.sentiment_score,
          JSON.stringify(analysis.keywords),
          new Date().toISOString().slice(0, 10)
        );
      }
      res.json({ result: analysis });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 6. AI Recovery Assistant
  app.get("/api/recovery", (req, res) => {
    try {
      const source = (req.query.source as string) || getSettings(db).dataset_filter;
      const category = typeof req.query.category === "string" ? req.query.category : "all";
      const status = typeof req.query.status === "string" ? req.query.status : "all";
      const search = typeof req.query.search === "string" ? req.query.search : undefined;
      const items = getRecoveryRecommendations(db, { source, category, status, search });
      res.json({ items });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.patch("/api/recovery/:id/status", (req, res) => {
    try {
      const id = Number(req.params.id);
      const status = req.body?.approval_status;
      if (!["Pending Review", "Approved", "Dismissed"].includes(status)) {
        res.status(400).json({ error: "Invalid approval status." });
        return;
      }
      const info = db.prepare("UPDATE recovery_recommendations SET approval_status = ? WHERE id = ?").run(status, id);
      if (Number(info.changes) === 0) {
        res.status(404).json({ error: "Recommendation not found." });
        return;
      }
      res.json({ id, approval_status: status });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post("/api/recovery/:id/refine", async (req, res) => {
    try {
      const id = Number(req.params.id);
      const tone = (req.body?.tone as "empathetic" | "concise" | "incentive") || "empathetic";
      const rec = db
        .prepare(
          `SELECT rr.*, c.customer_name, p.product_name, p.product_price, fd.detection_reason
           FROM recovery_recommendations rr
           JOIN customers c ON c.customer_id = rr.customer_id
           JOIN sessions s ON s.session_id = rr.session_id
           JOIN products p ON p.product_id = s.product_id
           LEFT JOIN friction_detections fd ON fd.session_id = rr.session_id
           WHERE rr.id = ?`
        )
        .get(id) as
        | {
            id: number;
            customer_name: string;
            product_name: string;
            product_price: number;
            friction_category: string;
            detection_reason: string;
            recovery_message: string;
          }
        | undefined;

      if (!rec) {
        res.status(404).json({ error: "Recommendation record not found." });
        return;
      }

      const refined = await refineRecoveryMessageWithGemini({
        customer_name: rec.customer_name,
        product_name: rec.product_name,
        product_price: rec.product_price,
        friction_category: rec.friction_category,
        detection_reason: rec.detection_reason || rec.friction_category,
        current_message: rec.recovery_message,
        tone,
      });

      db.prepare("UPDATE recovery_recommendations SET recovery_message = ? WHERE id = ?").run(refined, id);
      res.json({ id, recovery_message: refined });
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  // 7. Settings & Dataset Reset
  app.get("/api/settings", (_req, res) => {
    try {
      res.json(getSettings(db));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post("/api/settings/regenerate", (req, res) => {
    try {
      const count = Math.min(2500, Math.max(200, Number(req.body?.count) || 1200));
      const metrics = regenerateSyntheticStore(db, count);
      res.json({ count, metrics });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete("/api/settings/uploaded", (_req, res) => {
    try {
      clearAllJourneyData(db, "uploaded");
      const metrics = runFullAnalyticsPipeline(db, { dataset_filter: "all" });
      res.json({ cleared: true, metrics });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // 8. CSV Export Report
  app.get("/api/reports/export", (req, res) => {
    try {
      const type = (req.query.type as string) || "journeys";
      const source = (req.query.source as "all" | "synthetic" | "uploaded") || getSettings(db).dataset_filter;
      let rows: Record<string, unknown>[] = [];

      if (type === "frictions") {
        rows = getFrictionDetections(db, { source }) as unknown as Record<string, unknown>[];
      } else if (type === "predictions") {
        rows = getAbandonmentPredictions(db, { source }).map((p) => ({
          customer_id: p.customer_id,
          session_id: p.session_id,
          customer_name: p.customer_name,
          product_name: p.product_name,
          product_price: p.product_price,
          delivery_charge: p.delivery_charge,
          abandonment_probability: p.abandonment_probability,
          risk_category: p.risk_category,
          actual_abandoned: p.actual_abandoned,
          top_factors: p.top_factors.map((f) => f.impact).join(" | "),
        }));
      } else if (type === "recovery") {
        rows = getRecoveryRecommendations(db, { source }).map((r) => ({
          customer_id: r.customer_id,
          session_id: r.session_id,
          friction_category: r.friction_category,
          severity_level: r.severity_level,
          abandonment_probability: r.abandonment_probability,
          recommended_action: r.recommended_action,
          why_suggested: r.why_suggested,
          channel: r.channel,
          approval_status: r.approval_status,
          recovery_message: r.recovery_message,
        }));
      } else {
        rows = getJoinedJourneyRecords(db, { source }) as unknown as Record<string, unknown>[];
      }

      if (rows.length === 0) {
        res.status(200).setHeader("Content-Type", "text/csv").send("no_records\n");
        return;
      }

      const headers = Object.keys(rows[0]);
      const escapeCsv = (val: unknown) => {
        const s = String(val ?? "");
        if (/[",\n\r]/.test(s)) {
          return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
      };
      const csvLines = [headers.join(","), ...rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(","))];

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="journeylens_${type}_report.csv"`);
      res.send(csvLines.join("\n"));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Vite middleware in dev / static build in production
  const isProd = process.env.NODE_ENV === "production";
  const distPath = path.resolve(process.cwd(), "dist");

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`JourneyLens server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

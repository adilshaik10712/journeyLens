import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "journeylens.db");

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  initSchema(db);
  dbInstance = db;
  return db;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS customers (
      customer_id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      email_masked TEXT NOT NULL,
      segment TEXT NOT NULL,
      previous_orders INTEGER NOT NULL DEFAULT 0,
      data_source TEXT NOT NULL DEFAULT 'synthetic',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      product_id TEXT PRIMARY KEY,
      product_name TEXT NOT NULL,
      product_category TEXT NOT NULL,
      product_price REAL NOT NULL,
      avg_delivery_days INTEGER NOT NULL DEFAULT 3,
      spec_completeness REAL NOT NULL DEFAULT 0.9
    );

    CREATE TABLE IF NOT EXISTS sessions (
      session_id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      event_date TEXT NOT NULL,
      page_views INTEGER NOT NULL,
      time_spent REAL NOT NULL,
      compared_products INTEGER NOT NULL DEFAULT 0,
      friction_type TEXT NOT NULL DEFAULT 'None',
      data_source TEXT NOT NULL DEFAULT 'synthetic',
      FOREIGN KEY (customer_id) REFERENCES customers(customer_id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cart_activity (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL UNIQUE,
      customer_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      cart_added INTEGER NOT NULL DEFAULT 0,
      checkout_started INTEGER NOT NULL DEFAULT 0,
      delivery_charge REAL NOT NULL DEFAULT 0,
      abandoned INTEGER NOT NULL DEFAULT 0,
      data_source TEXT NOT NULL DEFAULT 'synthetic',
      FOREIGN KEY (session_id) REFERENCES sessions(session_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL UNIQUE,
      customer_id TEXT NOT NULL,
      payment_attempts INTEGER NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'None',
      amount REAL NOT NULL DEFAULT 0,
      payment_method_type TEXT NOT NULL DEFAULT 'None',
      data_source TEXT NOT NULL DEFAULT 'synthetic',
      FOREIGN KEY (session_id) REFERENCES sessions(session_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL UNIQUE,
      customer_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      order_status TEXT NOT NULL DEFAULT 'Pending',
      delivery_status TEXT NOT NULL DEFAULT 'Estimated',
      order_total REAL NOT NULL DEFAULT 0,
      event_date TEXT NOT NULL,
      data_source TEXT NOT NULL DEFAULT 'synthetic',
      FOREIGN KEY (session_id) REFERENCES sessions(session_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS customer_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      feedback_text TEXT NOT NULL,
      predicted_category TEXT NOT NULL,
      confidence REAL NOT NULL,
      sentiment TEXT NOT NULL,
      sentiment_score REAL NOT NULL,
      keywords_json TEXT NOT NULL,
      analyzed_at TEXT NOT NULL,
      data_source TEXT NOT NULL DEFAULT 'synthetic'
    );

    CREATE TABLE IF NOT EXISTS friction_detections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      friction_category TEXT NOT NULL,
      detection_reason TEXT NOT NULL,
      severity_level TEXT NOT NULL,
      confidence_score REAL NOT NULL,
      recommended_action TEXT NOT NULL,
      signal_sources TEXT NOT NULL,
      detected_at TEXT NOT NULL,
      data_source TEXT NOT NULL DEFAULT 'synthetic'
    );

    CREATE TABLE IF NOT EXISTS abandonment_predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id TEXT NOT NULL,
      session_id TEXT NOT NULL UNIQUE,
      abandonment_probability REAL NOT NULL,
      risk_category TEXT NOT NULL,
      top_factors_json TEXT NOT NULL,
      model_type TEXT NOT NULL,
      predicted_at TEXT NOT NULL,
      data_source TEXT NOT NULL DEFAULT 'synthetic'
    );

    CREATE TABLE IF NOT EXISTS recovery_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      friction_category TEXT NOT NULL,
      severity_level TEXT NOT NULL,
      abandonment_probability REAL NOT NULL,
      recommended_action TEXT NOT NULL,
      why_suggested TEXT NOT NULL,
      action_steps_json TEXT NOT NULL,
      recovery_message TEXT NOT NULL,
      channel TEXT NOT NULL,
      approval_status TEXT NOT NULL DEFAULT 'Pending Review',
      is_prediction_based INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      data_source TEXT NOT NULL DEFAULT 'synthetic'
    );

    CREATE TABLE IF NOT EXISTS model_metadata (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      model_type TEXT NOT NULL,
      metrics_json TEXT NOT NULL,
      settings_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_customer ON sessions(customer_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_date ON sessions(event_date);
    CREATE INDEX IF NOT EXISTS idx_friction_customer ON friction_detections(customer_id);
    CREATE INDEX IF NOT EXISTS idx_predictions_risk ON abandonment_predictions(risk_category);
  `);
}

export function clearAllJourneyData(db: DatabaseSync, onlySource?: "synthetic" | "uploaded"): void {
  if (onlySource) {
    const tables = [
      "recovery_recommendations",
      "abandonment_predictions",
      "friction_detections",
      "customer_feedback",
      "orders",
      "payments",
      "cart_activity",
      "sessions",
      "customers",
    ];
    for (const table of tables) {
      db.prepare(`DELETE FROM ${table} WHERE data_source = ?`).run(onlySource);
    }
    return;
  }

  db.exec(`
    DELETE FROM recovery_recommendations;
    DELETE FROM abandonment_predictions;
    DELETE FROM friction_detections;
    DELETE FROM customer_feedback;
    DELETE FROM orders;
    DELETE FROM payments;
    DELETE FROM cart_activity;
    DELETE FROM sessions;
    DELETE FROM customers;
    DELETE FROM products;
  `);
}

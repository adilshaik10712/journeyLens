export type FrictionCategory =
  | "Payment Failure"
  | "Cart Abandonment"
  | "Delivery Uncertainty"
  | "Product Information Problems"
  | "Poor Recommendations"
  | "High Shipping Costs"
  | "Checkout Difficulties"
  | "Post-Purchase Concerns"
  | "None";

export type RiskLevel = "Low Risk" | "Medium Risk" | "High Risk";
export type SeverityLevel = "Low" | "Medium" | "High" | "Critical";
export type SentimentLabel = "Positive" | "Neutral" | "Negative";
export type ModelType = "random_forest" | "logistic_regression";

export interface JourneyRecord {
  id: number;
  customer_id: string;
  customer_name: string;
  customer_segment: string;
  session_id: string;
  event_date: string;
  product_id: string;
  product_name: string;
  product_category: string;
  product_price: number;
  page_views: number;
  time_spent: number;
  compared_products: number;
  cart_added: number;
  checkout_started: number;
  payment_attempts: number;
  payment_status: "Success" | "Failed" | "Pending" | "None";
  delivery_charge: number;
  delivery_status: "Delivered" | "Delayed" | "In Transit" | "Estimated" | "Cancelled";
  feedback: string;
  order_status: "Confirmed" | "Abandoned" | "Refund Requested" | "Pending";
  previous_orders: number;
  friction_type: FrictionCategory;
  abandoned: number;
  data_source: "synthetic" | "uploaded";
}

export interface FrictionDetection {
  id: number;
  customer_id: string;
  session_id: string;
  friction_category: Exclude<FrictionCategory, "None">;
  detection_reason: string;
  severity_level: SeverityLevel;
  confidence_score: number;
  recommended_action: string;
  signal_sources: string;
  detected_at: string;
  data_source: "synthetic" | "uploaded";
}

export interface AbandonmentPredictionRow {
  customer_id: string;
  session_id: string;
  customer_name: string;
  product_name: string;
  product_price: number;
  delivery_charge: number;
  abandonment_probability: number;
  risk_category: RiskLevel;
  actual_abandoned: number;
  top_factors: Array<{ feature: string; impact: string; direction: "increases" | "decreases" }>;
  data_source: "synthetic" | "uploaded";
}

export interface ModelMetrics {
  model_type: ModelType;
  model_label: string;
  train_size: number;
  test_size: number;
  split_ratio: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  confusion_matrix: {
    tn: number;
    fp: number;
    fn: number;
    tp: number;
  };
  feature_importance: Array<{ feature: string; label: string; weight: number }>;
  trained_at: string;
  label_note: string;
}

export interface FeedbackAnalysisResult {
  id?: number;
  customer_id?: string;
  feedback_text: string;
  predicted_category: Exclude<FrictionCategory, "None"> | "General Satisfaction";
  confidence: number;
  sentiment: SentimentLabel;
  sentiment_score: number;
  keywords: Array<{ term: string; score: number }>;
  explanation: string;
  analyzed_at?: string;
}

export interface RecoveryRecommendation {
  id: number;
  customer_id: string;
  session_id: string;
  customer_name: string;
  friction_category: Exclude<FrictionCategory, "None">;
  severity_level: SeverityLevel;
  abandonment_probability: number;
  recommended_action: string;
  why_suggested: string;
  action_steps: string[];
  recovery_message: string;
  channel: "Email Draft" | "SMS Draft" | "On-Site Prompt";
  approval_status: "Pending Review" | "Approved" | "Dismissed";
  is_prediction_based: boolean;
  created_at: string;
}

export interface DashboardSummary {
  kpis: {
    total_customers: number;
    total_sessions: number;
    total_orders: number;
    total_cart_abandonments: number;
    successful_payments: number;
    failed_payments: number;
    conversion_rate: number;
    abandonment_rate: number;
    high_risk_customers: number;
    total_friction_issues: number;
  };
  daily_trends: Array<{
    date: string;
    orders: number;
    abandonments: number;
    revenue: number;
    sessions: number;
  }>;
  monthly_trends: Array<{
    month: string;
    orders: number;
    abandonments: number;
    revenue: number;
  }>;
  payment_breakdown: Array<{ status: string; count: number }>;
  friction_distribution: Array<{ category: string; count: number; percentage: number }>;
  activity_by_category: Array<{
    category: string;
    views: number;
    cart_adds: number;
    orders: number;
    abandonments: number;
  }>;
  journey_funnel: Array<{
    stage: string;
    step: number;
    count: number;
    conversion_from_prev: number;
    drop_off_count: number;
    drop_off_rate: number;
  }>;
  data_sources: {
    synthetic_count: number;
    uploaded_count: number;
  };
}

export interface CustomerProfileDetail {
  customer: {
    customer_id: string;
    customer_name: string;
    segment: string;
    email_masked: string;
    previous_orders: number;
    data_source: string;
  };
  sessions: JourneyRecord[];
  viewed_products: Array<{
    product_id: string;
    product_name: string;
    product_category: string;
    product_price: number;
    page_views: number;
    time_spent: number;
  }>;
  cart_items: Array<{
    session_id: string;
    product_name: string;
    product_price: number;
    delivery_charge: number;
    checkout_started: number;
    order_status: string;
  }>;
  payments: Array<{
    session_id: string;
    event_date: string;
    amount: number;
    attempts: number;
    status: string;
  }>;
  orders: Array<{
    session_id: string;
    event_date: string;
    product_name: string;
    amount: number;
    order_status: string;
    delivery_status: string;
  }>;
  feedbacks: FeedbackAnalysisResult[];
  frictions: FrictionDetection[];
  prediction: AbandonmentPredictionRow | null;
  recommendations: RecoveryRecommendation[];
  timeline: Array<{
    stage: string;
    timestamp: string;
    detail: string;
    status: "completed" | "warning" | "dropped";
  }>;
}

export interface AppSettings {
  active_model: ModelType;
  split_ratio: number;
  high_risk_threshold: number;
  medium_risk_threshold: number;
  dataset_filter: "all" | "synthetic" | "uploaded";
  n_estimators: number;
  learning_rate: number;
  gemini_configured: boolean;
}

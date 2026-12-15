import type {
  AbandonmentPredictionRow,
  AppSettings,
  CustomerProfileDetail,
  DashboardSummary,
  FeedbackAnalysisResult,
  FrictionDetection,
  JourneyRecord,
  ModelMetrics,
  RecoveryRecommendation,
} from "../types";

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getDashboard: (params?: { source?: string; startDate?: string; endDate?: string }) => {
    const qs = new URLSearchParams();
    if (params?.source) qs.set("source", params.source);
    if (params?.startDate) qs.set("startDate", params.startDate);
    if (params?.endDate) qs.set("endDate", params.endDate);
    return apiFetch<DashboardSummary>(`/api/dashboard?${qs.toString()}`);
  },

  getCustomers: (params?: { source?: string; search?: string; customerId?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.source) qs.set("source", params.source);
    if (params?.search) qs.set("search", params.search);
    if (params?.customerId) qs.set("customerId", params.customerId);
    if (params?.limit) qs.set("limit", String(params.limit));
    return apiFetch<{ records: JourneyRecord[]; total: number }>(`/api/customers?${qs.toString()}`);
  },

  getCustomerDetail: (customerId: string) =>
    apiFetch<CustomerProfileDetail>(`/api/customers/${encodeURIComponent(customerId)}`),

  uploadCsvRows: (rows: Record<string, unknown>[]) =>
    apiFetch<{
      report: {
        total_rows: number;
        valid_rows: number;
        duplicates_removed: number;
        missing_imputed: number;
        sensitive_columns_stripped: string[];
        inferred_labels_count: number;
        warnings: string[];
      };
      metrics: ModelMetrics | null;
    }>("/api/customers/upload", {
      method: "POST",
      body: JSON.stringify({ rows }),
    }),

  addCustomerRecord: (row: Record<string, unknown>) =>
    apiFetch<{ report: unknown; metrics: ModelMetrics | null }>("/api/customers/add", {
      method: "POST",
      body: JSON.stringify(row),
    }),

  deleteCustomer: (customerId: string) =>
    apiFetch<{ deleted: string }>(`/api/customers/${encodeURIComponent(customerId)}`, {
      method: "DELETE",
    }),

  getFrictions: (params?: { source?: string; category?: string; severity?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.source) qs.set("source", params.source);
    if (params?.category) qs.set("category", params.category);
    if (params?.severity) qs.set("severity", params.severity);
    if (params?.search) qs.set("search", params.search);
    return apiFetch<{ items: FrictionDetection[] }>(`/api/frictions?${qs.toString()}`);
  },

  getPredictions: (params?: { source?: string; risk?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.source) qs.set("source", params.source);
    if (params?.risk) qs.set("risk", params.risk);
    if (params?.search) qs.set("search", params.search);
    return apiFetch<{ predictions: AbandonmentPredictionRow[]; metrics: ModelMetrics | null }>(
      `/api/predictions?${qs.toString()}`
    );
  },

  retrainModel: (payload: Partial<AppSettings>) =>
    apiFetch<{ metrics: ModelMetrics; settings: AppSettings }>("/api/ml/retrain", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getFeedbackList: (source?: string) => {
    const qs = new URLSearchParams();
    if (source) qs.set("source", source);
    return apiFetch<{ items: FeedbackAnalysisResult[] }>(`/api/feedback?${qs.toString()}`);
  },

  analyzeFeedback: (payload: { text?: string; texts?: string[]; saveToDb?: boolean; customer_id?: string }) =>
    apiFetch<{ result?: FeedbackAnalysisResult; results?: FeedbackAnalysisResult[] }>("/api/feedback/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getRecoveryList: (params?: { source?: string; category?: string; status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.source) qs.set("source", params.source);
    if (params?.category) qs.set("category", params.category);
    if (params?.status) qs.set("status", params.status);
    if (params?.search) qs.set("search", params.search);
    return apiFetch<{ items: RecoveryRecommendation[] }>(`/api/recovery?${qs.toString()}`);
  },

  updateRecoveryStatus: (id: number, approval_status: RecoveryRecommendation["approval_status"]) =>
    apiFetch<{ id: number; approval_status: string }>(`/api/recovery/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ approval_status }),
    }),

  refineRecoveryDraft: (id: number, tone: "empathetic" | "concise" | "incentive") =>
    apiFetch<{ id: number; recovery_message: string }>(`/api/recovery/${id}/refine`, {
      method: "POST",
      body: JSON.stringify({ tone }),
    }),

  getSettings: () => apiFetch<AppSettings>("/api/settings"),

  regenerateSynthetic: (count: number) =>
    apiFetch<{ count: number; metrics: ModelMetrics }>("/api/settings/regenerate", {
      method: "POST",
      body: JSON.stringify({ count }),
    }),

  clearUploadedData: () =>
    apiFetch<{ cleared: boolean; metrics: ModelMetrics }>("/api/settings/uploaded", {
      method: "DELETE",
    }),

  downloadReportCsv: async (type: "journeys" | "frictions" | "predictions" | "recovery", source = "all") => {
    const res = await fetch(`/api/reports/export?type=${encodeURIComponent(type)}&source=${encodeURIComponent(source)}`);
    if (!res.ok) throw new Error("Failed to export CSV report.");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `journeylens_${type}_report.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },
};

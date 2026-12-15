import { useEffect, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import type { AbandonmentPredictionRow, ModelMetrics, ModelType } from "../types";

interface AbandonmentPredictionProps {
  datasetFilter: "all" | "synthetic" | "uploaded";
  refreshKey: number;
  onSelectCustomer: (customerId: string) => void;
  onModelRetrained: () => void;
}

export function AbandonmentPrediction({
  datasetFilter,
  refreshKey,
  onSelectCustomer,
  onModelRetrained,
}: AbandonmentPredictionProps) {
  const [predictions, setPredictions] = useState<AbandonmentPredictionRow[]>([]);
  const [metrics, setMetrics] = useState<ModelMetrics | null>(null);
  const [riskFilter, setRiskFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedModel, setSelectedModel] = useState<ModelType>("random_forest");
  const [training, setTraining] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    api
      .getPredictions({ source: datasetFilter, risk: riskFilter, search: search || undefined })
      .then((res) => {
        setPredictions(res.predictions);
        setMetrics(res.metrics);
        if (res.metrics?.model_type) setSelectedModel(res.metrics.model_type);
      })
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetFilter, refreshKey, riskFilter]);

  const handleTrainModel = async (modelType: ModelType) => {
    setSelectedModel(modelType);
    setTraining(true);
    setError(null);
    try {
      await api.retrainModel({ active_model: modelType });
      load();
      onModelRetrained();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setTraining(false);
    }
  };

  const cm = metrics?.confusion_matrix;

  return (
    <div className="space-y-6">
      {/* Model Selector & Evaluation Metrics */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Abandonment Risk Model Performance (Held-Out Test Split)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{metrics?.label_note}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                disabled={training}
                onClick={() => handleTrainModel("random_forest")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  selectedModel === "random_forest" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                Random Forest
              </button>
              <button
                type="button"
                disabled={training}
                onClick={() => handleTrainModel("logistic_regression")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  selectedModel === "logistic_regression" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                Logistic Regression
              </button>
            </div>
            <button
              type="button"
              disabled={training}
              onClick={() => handleTrainModel(selectedModel)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${training ? "animate-spin" : ""}`} />
              <span>{training ? "Training..." : "Retrain"}</span>
            </button>
          </div>
        </div>

        {error && <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700">{error}</div>}

        {metrics && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 pt-2 border-t border-slate-100">
              <div>
                <div className="text-xs text-slate-500">Test Accuracy</div>
                <div className="font-display text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {(metrics.accuracy * 100).toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Precision</div>
                <div className="font-display text-2xl font-bold font-mono tabular-nums text-blue-600 mt-1">
                  {(metrics.precision * 100).toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Recall</div>
                <div className="font-display text-2xl font-bold font-mono tabular-nums text-emerald-600 mt-1">
                  {(metrics.recall * 100).toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">F1-Score</div>
                <div className="font-display text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {(metrics.f1_score * 100).toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Train / Test Samples</div>
                <div className="font-display text-lg font-bold font-mono tabular-nums text-slate-700 mt-1.5">
                  {metrics.train_size} / {metrics.test_size}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
              {/* Feature Importance */}
              <div className="lg:col-span-2 border border-slate-200 rounded-lg p-4">
                <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                  Feature Importance ({metrics.model_label})
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={metrics.feature_importance}
                      layout="vertical"
                      margin={{ top: 0, right: 20, left: 40, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" tick={{ fontSize: 11, fill: "#64748B" }} />
                      <YAxis type="category" dataKey="label" width={155} tick={{ fontSize: 11, fill: "#334155" }} />
                      <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#E2E8F0" }} />
                      <Bar dataKey="weight" name="Relative Weight" fill="#2563EB" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Confusion Matrix */}
              {cm && (
                <div className="border border-slate-200 rounded-lg p-4 flex flex-col justify-between">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 mb-1">
                      Confusion Matrix (Test Set)
                    </h3>
                    <p className="text-xs text-slate-500 mb-4">Actual vs. predicted abandonment outcome</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-center">
                    <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200">
                      <div className="text-[11px] font-medium text-emerald-700">True Negative (Converted)</div>
                      <div className="font-mono tabular-nums text-2xl font-bold text-emerald-900 mt-1">{cm.tn}</div>
                    </div>
                    <div className="p-4 rounded-lg bg-amber-50 border border-amber-200">
                      <div className="text-[11px] font-medium text-amber-700">False Positive</div>
                      <div className="font-mono tabular-nums text-2xl font-bold text-amber-900 mt-1">{cm.fp}</div>
                    </div>
                    <div className="p-4 rounded-lg bg-amber-50 border border-amber-200">
                      <div className="text-[11px] font-medium text-amber-700">False Negative</div>
                      <div className="font-mono tabular-nums text-2xl font-bold text-amber-900 mt-1">{cm.fn}</div>
                    </div>
                    <div className="p-4 rounded-lg bg-blue-50 border border-blue-200">
                      <div className="text-[11px] font-medium text-blue-700">True Positive (Abandoned)</div>
                      <div className="font-mono tabular-nums text-2xl font-bold text-blue-900 mt-1">{cm.tp}</div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-3 text-center font-mono">
                    Updated {metrics.trained_at.slice(0, 19).replace("T", " ")} UTC
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Customer Risk Ranking Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {["all", "High Risk", "Medium Risk", "Low Risk"].map((rk) => (
              <button
                key={rk}
                type="button"
                onClick={() => setRiskFilter(rk)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  riskFilter === rk ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {rk === "all" ? "All Risk Tiers" : rk}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search customer or product..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && load()}
                className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-md text-xs w-56"
              />
            </div>
            <button
              type="button"
              onClick={load}
              className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
            >
              Filter
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                <th className="py-3 px-4">Customer ID</th>
                <th className="py-3 px-4">Customer & Product</th>
                <th className="py-3 px-4 text-right">Abandonment Prob.</th>
                <th className="py-3 px-4">Risk Category</th>
                <th className="py-3 px-4">Top Contributing Factors</th>
                <th className="py-3 px-4 text-right">Observed Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Scoring customer risk probabilities...
                  </td>
                </tr>
              ) : predictions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No predictions match your current filter.
                  </td>
                </tr>
              ) : (
                predictions.slice(0, 120).map((p) => (
                  <tr key={p.session_id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4 font-mono tabular-nums">
                      <button
                        type="button"
                        onClick={() => onSelectCustomer(p.customer_id)}
                        className="text-blue-600 font-semibold hover:underline"
                      >
                        {p.customer_id}
                      </button>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{p.customer_name}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.product_name} · ${p.product_price.toFixed(2)}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                      {(p.abandonment_probability * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 font-semibold">
                      <span
                        className={
                          p.risk_category === "High Risk"
                            ? "text-red-600"
                            : p.risk_category === "Medium Risk"
                            ? "text-amber-600"
                            : "text-emerald-600"
                        }
                      >
                        {p.risk_category}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 max-w-md">
                      {p.top_factors.map((f) => f.impact).join(" · ")}
                    </td>
                    <td className="py-2.5 px-4 text-right font-medium text-slate-600">
                      {p.actual_abandoned ? "Abandoned" : "Converted"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

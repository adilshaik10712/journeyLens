import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api } from "../api/client";
import type { FrictionDetection as FrictionDetectionItem } from "../types";

interface FrictionDetectionProps {
  datasetFilter: "all" | "synthetic" | "uploaded";
  refreshKey: number;
  onSelectCustomer: (customerId: string) => void;
}

const FRICTION_CATEGORIES = [
  "all",
  "Payment Failure",
  "Cart Abandonment",
  "High Shipping Costs",
  "Product Information Problems",
  "Delivery Uncertainty",
  "Checkout Difficulties",
  "Poor Recommendations",
  "Post-Purchase Concerns",
];

const SEVERITIES = ["all", "Critical", "High", "Medium", "Low"];

export function FrictionDetection({ datasetFilter, refreshKey, onSelectCustomer }: FrictionDetectionProps) {
  const [items, setItems] = useState<FrictionDetectionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("all");
  const [severity, setSeverity] = useState("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    api
      .getFrictions({
        source: datasetFilter,
        category,
        severity,
        search: search || undefined,
      })
      .then((res) => setItems(res.items))
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetFilter, refreshKey, category, severity]);

  const criticalCount = items.filter((i) => i.severity_level === "Critical").length;
  const highCount = items.filter((i) => i.severity_level === "High").length;
  const avgConfidence =
    items.length > 0
      ? Math.round((items.reduce((acc, i) => acc + i.confidence_score, 0) / items.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Detected Friction Issues</div>
          <div className="font-display text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {items.length.toLocaleString()}
          </div>
          <div className="text-xs text-slate-400 mt-1">Explainable multi-signal detections</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Critical & High Severity</div>
          <div className="font-display text-2xl font-bold font-mono tabular-nums text-red-600 mt-1">
            {(criticalCount + highCount).toLocaleString()}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {criticalCount} critical · {highCount} high priority
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Mean Detection Confidence</div>
          <div className="font-display text-2xl font-bold font-mono tabular-nums text-blue-600 mt-1">
            {avgConfidence}%
          </div>
          <div className="text-xs text-slate-400 mt-1">Behavioral + transaction + NLP evidence</div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="border border-slate-200 rounded-md px-3 py-1.5 text-xs bg-white text-slate-800"
            >
              {FRICTION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c === "all" ? "All Friction Categories" : c}
                </option>
              ))}
            </select>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="border border-slate-200 rounded-md px-3 py-1.5 text-xs bg-white text-slate-800"
            >
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s === "all" ? "All Severities" : `${s} Severity`}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search customer ID or reason..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && load()}
                className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-md text-xs w-60"
              />
            </div>
            <button
              type="button"
              onClick={load}
              className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
            >
              Search
            </button>
          </div>
        </div>

        {error && <div className="p-4 text-xs text-red-600 bg-red-50">{error}</div>}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                <th className="py-3 px-4">Customer ID</th>
                <th className="py-3 px-4">Friction Category</th>
                <th className="py-3 px-4">Detection Reason (Explainable Rule / Signal)</th>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4 text-right">Confidence</th>
                <th className="py-3 px-4">Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Evaluating behavioral and transaction friction signals...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No friction detections match your current filter.
                  </td>
                </tr>
              ) : (
                items.slice(0, 120).map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50/80 transition-colors align-top">
                    <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectCustomer(f.customer_id)}
                        className="text-blue-600 font-semibold hover:underline"
                      >
                        {f.customer_id}
                      </button>
                      <div className="text-[11px] text-slate-400">{f.session_id}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{f.friction_category}</div>
                      <div className="text-[11px] text-slate-400">{f.signal_sources}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-md leading-relaxed">{f.detection_reason}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          f.severity_level === "Critical"
                            ? "text-red-700"
                            : f.severity_level === "High"
                            ? "text-red-600"
                            : f.severity_level === "Medium"
                            ? "text-amber-600"
                            : "text-slate-600"
                        }`}
                      >
                        {f.severity_level}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {Math.round(f.confidence_score * 100)}%
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-sm leading-relaxed">{f.recommended_action}</td>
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

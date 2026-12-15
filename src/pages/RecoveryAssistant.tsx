import { useEffect, useState } from "react";
import { Check, Copy, Search, Sparkles } from "lucide-react";
import { api } from "../api/client";
import type { RecoveryRecommendation } from "../types";

interface RecoveryAssistantProps {
  datasetFilter: "all" | "synthetic" | "uploaded";
  refreshKey: number;
  onSelectCustomer: (customerId: string) => void;
}

const CATEGORIES = [
  "all",
  "Payment Failure",
  "Cart Abandonment",
  "High Shipping Costs",
  "Delivery Uncertainty",
  "Product Information Problems",
  "Poor Recommendations",
  "Checkout Difficulties",
  "Post-Purchase Concerns",
];

export function RecoveryAssistant({ datasetFilter, refreshKey, onSelectCustomer }: RecoveryAssistantProps) {
  const [items, setItems] = useState<RecoveryRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [refiningId, setRefiningId] = useState<number | null>(null);
  const [tone, setTone] = useState<"empathetic" | "concise" | "incentive">("empathetic");
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    api
      .getRecoveryList({
        source: datasetFilter,
        category,
        status,
        search: search || undefined,
      })
      .then((res) => setItems(res.items))
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetFilter, refreshKey, category, status]);

  const handleStatusChange = async (id: number, newStatus: RecoveryRecommendation["approval_status"]) => {
    setError(null);
    try {
      await api.updateRecoveryStatus(id, newStatus);
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, approval_status: newStatus } : item)));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCopy = async (id: number, msg: string) => {
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleRefineWithGemini = async (id: number) => {
    setRefiningId(id);
    setError(null);
    try {
      const res = await api.refineRecoveryDraft(id, tone);
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, recovery_message: res.recovery_message } : item)));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRefiningId(null);
    }
  };

  const pendingCount = items.filter((i) => i.approval_status === "Pending Review").length;
  const approvedCount = items.filter((i) => i.approval_status === "Approved").length;

  return (
    <div className="space-y-6">
      {/* Governance & Filter Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              AI Recovery Action Queue (Human-in-the-Loop Approval)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Every action includes an explainable rationale. Messages remain drafts for administrator review and copy—nothing is auto-sent.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
            <span className="text-amber-600 font-semibold">{pendingCount} Pending Review</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-emerald-600 font-semibold">{approvedCount} Approved</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="border border-slate-200 rounded-md px-3 py-1.5 text-xs bg-white text-slate-800"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c === "all" ? "All Friction Categories" : c}
                </option>
              ))}
            </select>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="border border-slate-200 rounded-md px-3 py-1.5 text-xs bg-white text-slate-800"
            >
              <option value="all">All Approval States</option>
              <option value="Pending Review">Pending Review</option>
              <option value="Approved">Approved</option>
              <option value="Dismissed">Dismissed</option>
            </select>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value as "empathetic" | "concise" | "incentive")}
              className="border border-slate-200 rounded-md px-3 py-1.5 text-xs bg-white text-slate-800"
              title="Tone for AI draft refinement"
            >
              <option value="empathetic">AI Tone: Empathetic</option>
              <option value="concise">AI Tone: Concise</option>
              <option value="incentive">AI Tone: Incentive-Led</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search customer or action..."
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

        {error && (
          <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
        )}
      </div>

      {/* Recovery Cards List */}
      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-44 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500">
          No recovery recommendations match the selected filter.
        </div>
      ) : (
        <div className="space-y-4">
          {items.slice(0, 40).map((rec) => (
            <div key={rec.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <button
                      type="button"
                      onClick={() => onSelectCustomer(rec.customer_id)}
                      className="font-mono font-semibold text-blue-600 hover:underline"
                    >
                      {rec.customer_id}
                    </button>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-800">{rec.customer_name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{rec.friction_category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-red-600 font-semibold">
                      {Math.round(rec.abandonment_probability * 100)}% risk
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{rec.channel}</span>
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-900 mt-1">{rec.recommended_action}</h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-xs font-semibold mr-2 ${
                      rec.approval_status === "Approved"
                        ? "text-emerald-600"
                        : rec.approval_status === "Dismissed"
                        ? "text-slate-400"
                        : "text-amber-600"
                    }`}
                  >
                    {rec.approval_status}
                  </span>
                  {rec.approval_status !== "Approved" && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(rec.id, "Approved")}
                      className="px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                    >
                      Approve
                    </button>
                  )}
                  {rec.approval_status !== "Dismissed" && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(rec.id, "Dismissed")}
                      className="px-3 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              </div>

              <div className="text-xs text-slate-700 leading-relaxed">
                <span className="font-semibold text-slate-900">Why suggested: </span>
                {rec.why_suggested}
                {rec.is_prediction_based && (
                  <span className="text-slate-400"> (Model-predicted risk signal)</span>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <div className="text-xs font-semibold text-slate-800 mb-2">Recommended Playbook Steps</div>
                  <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                    {rec.action_steps.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-800">Personalized Recovery Message Draft</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={refiningId === rec.id}
                        onClick={() => handleRefineWithGemini(rec.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{refiningId === rec.id ? "Refining..." : "Refine with Gemini"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(rec.id, rec.recovery_message)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900"
                      >
                        {copiedId === rec.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === rec.id ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs text-slate-700 leading-relaxed">
                    {rec.recovery_message}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

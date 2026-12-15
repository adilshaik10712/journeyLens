import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import type { DashboardSummary } from "../types";

interface JourneyAnalysisProps {
  datasetFilter: "all" | "synthetic" | "uploaded";
  refreshKey: number;
}

const STAGE_INSIGHTS: Record<number, { title: string; drivers: string }> = {
  1: { title: "Website Visit", drivers: "Initial session entry across organic, direct, and campaign landing pages." },
  2: { title: "Product Browsing", drivers: "Single-page bounces indicate landing mismatch or slow product discovery." },
  3: { title: "Product Comparison", drivers: "High comparison loops without cart additions reflect unclear specifications or poor recommendations." },
  4: { title: "Add to Cart", drivers: "Drop-offs here stem from price hesitation, missing variant info, or missing promo cues." },
  5: { title: "Checkout", drivers: "Checkout abandonment is driven by high delivery charges, forced account creation, and long forms." },
  6: { title: "Payment", drivers: "Drop-offs at payment indicate gateway timeouts, card declines, or missing preferred payment rails." },
  7: { title: "Order Confirmation", drivers: "Confirmed revenue realized; remaining gap is failed/pending transactions." },
  8: { title: "Post-Purchase Delivered", drivers: "Gap between confirmed orders and delivered orders indicates carrier delays or refund inquiries." },
};

export function JourneyAnalysis({ datasetFilter, refreshKey }: JourneyAnalysisProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [selectedStep, setSelectedStep] = useState<number>(5);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getDashboard({ source: datasetFilter })
      .then(setSummary)
      .finally(() => setLoading(false));
  }, [datasetFilter, refreshKey]);

  if (loading && !summary) {
    return <div className="h-96 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }
  if (!summary) return null;

  const funnel = summary.journey_funnel;
  const maxCount = Math.max(funnel[0]?.count || 1, 1);
  const worstDrop = [...funnel].sort((a, b) => b.drop_off_count - a.drop_off_count)[0];
  const selectedStage = funnel.find((s) => s.step === selectedStep) || funnel[0];

  return (
    <div className="space-y-6">
      {/* Top Diagnostic Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Top Journey Bottleneck</div>
          <div className="font-display text-lg font-bold text-red-600 mt-1">{worstDrop?.stage}</div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {worstDrop?.drop_off_count.toLocaleString()} customers dropped ({worstDrop?.drop_off_rate}% stage loss)
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">End-to-End Visit-to-Order</div>
          <div className="font-display text-lg font-bold text-blue-600 mt-1 font-mono tabular-nums">
            {summary.kpis.conversion_rate.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {summary.kpis.total_orders.toLocaleString()} confirmed out of {summary.kpis.total_sessions.toLocaleString()} visits
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Post-Purchase Fulfillment Completion</div>
          <div className="font-display text-lg font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {funnel[7] && funnel[6] && funnel[6].count > 0
              ? `${Math.round((funnel[7].count / funnel[6].count) * 1000) / 10}%`
              : "0.0%"}
          </div>
          <div className="text-xs text-slate-500 mt-1">Delivered cleanly without refund or delay friction</div>
        </div>
      </div>

      {/* Interactive 8-Stage Visual Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-6">
          <div className="mb-5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              8-Stage Customer Shopping Journey Funnel
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any stage to inspect drop-off volume and friction drivers at that point in the customer journey.
            </p>
          </div>

          <div className="space-y-3">
            {funnel.map((stage) => {
              const widthPct = Math.max(8, Math.round((stage.count / maxCount) * 100));
              const isSelected = stage.step === selectedStep;
              return (
                <button
                  key={stage.step}
                  type="button"
                  onClick={() => setSelectedStep(stage.step)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    isSelected
                      ? "border-blue-600 bg-blue-50/40"
                      : "border-slate-200 hover:border-slate-300 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-semibold text-slate-900">{stage.stage}</span>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="text-slate-900 font-semibold">{stage.count.toLocaleString()} customers</span>
                      {stage.step > 1 && (
                        <span className={stage.drop_off_rate > 20 ? "text-red-600" : "text-slate-500"}>
                          -{stage.drop_off_count.toLocaleString()} ({stage.drop_off_rate}% drop)
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-sm overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        isSelected ? "bg-blue-600" : stage.drop_off_rate > 25 ? "bg-amber-500" : "bg-slate-700"
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Stage Diagnosis & Drop-Off Chart */}
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs text-slate-500">Selected Stage Diagnosis</div>
            <h3 className="font-display text-base font-bold text-slate-900 mt-1">{selectedStage?.stage}</h3>
            <div className="mt-4 grid grid-cols-2 gap-3 pb-4 border-b border-slate-100 text-xs">
              <div>
                <div className="text-slate-500">Stage Retention</div>
                <div className="font-mono tabular-nums text-lg font-bold text-slate-900 mt-0.5">
                  {selectedStage?.conversion_from_prev}%
                </div>
              </div>
              <div>
                <div className="text-slate-500">Stage Drop-Off</div>
                <div className="font-mono tabular-nums text-lg font-bold text-red-600 mt-0.5">
                  {selectedStage?.drop_off_count.toLocaleString()}
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mt-4">
              {STAGE_INSIGHTS[selectedStage?.step || 1]?.drivers}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
              Stage-by-Stage Drop-Off Volume
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnel.slice(1)} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="step" tickFormatter={(v) => `S${v}`} tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#E2E8F0" }} />
                  <Bar dataKey="drop_off_count" name="Drop-Offs" radius={[4, 4, 0, 0]}>
                    {funnel.slice(1).map((entry) => (
                      <Cell
                        key={entry.step}
                        fill={entry.step === selectedStep ? "#2563EB" : entry.drop_off_rate > 22 ? "#DC2626" : "#64748B"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

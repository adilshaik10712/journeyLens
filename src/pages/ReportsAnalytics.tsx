import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import type { DashboardSummary } from "../types";

interface ReportsAnalyticsProps {
  datasetFilter: "all" | "synthetic" | "uploaded";
  refreshKey: number;
}

export function ReportsAnalytics({ datasetFilter, refreshKey }: ReportsAnalyticsProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getDashboard({ source: datasetFilter })
      .then(setSummary)
      .catch((err) => setError((err as Error).message));
  }, [datasetFilter, refreshKey]);

  const handleExport = async (type: "journeys" | "frictions" | "predictions" | "recovery") => {
    setDownloading(type);
    setError(null);
    try {
      await api.downloadReportCsv(type, datasetFilter);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDownloading(null);
    }
  };

  if (!summary) {
    return <div className="h-96 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  const highRiskPct =
    summary.kpis.total_customers > 0
      ? Math.round((summary.kpis.high_risk_customers / summary.kpis.total_customers) * 1000) / 10
      : 0;

  return (
    <div className="space-y-6">
      {/* CSV Export Panel */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Exportable Analytics & Audit Reports (CSV)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Download live SQLite tables, friction detections, ML predictions, or recovery queues for offline analysis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {(
              [
                { id: "journeys", label: "Customer Journeys CSV" },
                { id: "frictions", label: "Friction Detections CSV" },
                { id: "predictions", label: "Abandonment Risks CSV" },
                { id: "recovery", label: "Recovery Playbooks CSV" },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                disabled={downloading === btn.id}
                onClick={() => handleExport(btn.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-blue-600" />
                <span>{downloading === btn.id ? "Exporting..." : btn.label}</span>
              </button>
            ))}
          </div>
        </div>
        {error && <div className="mt-3 text-xs text-red-600">{error}</div>}
      </div>

      {/* Executive Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">Total Friction Points Detected</div>
          <div className="font-display text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.kpis.total_friction_issues.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">Top Friction Problem</div>
          <div className="font-display text-base font-bold text-red-600 mt-2 truncate">
            {summary.friction_distribution[0]?.category || "None"}
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
            {summary.friction_distribution[0]?.percentage || 0}% of detected issues
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">High-Risk Customer Share</div>
          <div className="font-display text-2xl font-bold font-mono tabular-nums text-amber-600 mt-1">
            {highRiskPct}%
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
            {summary.kpis.high_risk_customers} of {summary.kpis.total_customers} customers
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">Conversion vs. Abandonment</div>
          <div className="font-display text-xl font-bold font-mono tabular-nums text-blue-600 mt-1.5">
            {summary.kpis.conversion_rate}% / {summary.kpis.abandonment_rate}%
          </div>
        </div>
      </div>

      {/* Trends & Ranked Root Causes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
            Monthly Orders & Abandonment Trajectory
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={summary.monthly_trends} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#E2E8F0" }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="orders" name="Orders" stroke="#16A34A" strokeWidth={2} />
                <Line type="monotone" dataKey="abandonments" name="Abandonments" stroke="#DC2626" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
            Most Common Customer Problems Breakdown
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.friction_distribution} margin={{ top: 8, right: 12, left: -12, bottom: 32 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 10, fill: "#64748B" }}
                  angle={-20}
                  textAnchor="end"
                  interval={0}
                />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#E2E8F0" }} />
                <Bar dataKey="count" name="Cases" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Category Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Friction & Conversion Statistics Summary Table
          </h3>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
              <th className="py-3 px-4">Friction Category</th>
              <th className="py-3 px-4 text-right">Detected Count</th>
              <th className="py-3 px-4 text-right">Share of Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {summary.friction_distribution.map((row) => (
              <tr key={row.category}>
                <td className="py-2.5 px-4 font-medium text-slate-900">{row.category}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">{row.count}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">{row.percentage}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

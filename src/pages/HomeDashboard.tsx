import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api/client";
import type { DashboardSummary } from "../types";

interface HomeDashboardProps {
  datasetFilter: "all" | "synthetic" | "uploaded";
  refreshKey: number;
}

const PAYMENT_COLORS: Record<string, string> = {
  Success: "#16A34A",
  Failed: "#DC2626",
  Pending: "#D97706",
  None: "#94A3B8",
};

const FRICTION_COLORS = [
  "#2563EB",
  "#DC2626",
  "#D97706",
  "#0EA5E9",
  "#475569",
  "#16A34A",
  "#7C3AED",
  "#64748B",
];

export function HomeDashboard({ datasetFilter, refreshKey }: HomeDashboardProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [trendMode, setTrendMode] = useState<"daily" | "monthly">("daily");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const loadData = (sd = startDate, ed = endDate) => {
    setLoading(true);
    setError(null);
    api
      .getDashboard({
        source: datasetFilter,
        startDate: sd || undefined,
        endDate: ed || undefined,
      })
      .then(setSummary)
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData(startDate, endDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetFilter, refreshKey]);

  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-80 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!summary) return null;

  const { kpis } = summary;
  const kpiCards = [
    { label: "Total Customers", value: kpis.total_customers.toLocaleString(), sub: `${kpis.total_sessions.toLocaleString()} sessions` },
    { label: "Total Orders", value: kpis.total_orders.toLocaleString(), sub: "Confirmed & active" },
    { label: "Cart Abandonments", value: kpis.total_cart_abandonments.toLocaleString(), sub: "Dropped after cart add" },
    { label: "Successful Payments", value: kpis.successful_payments.toLocaleString(), sub: "Completed transactions", tone: "text-emerald-600" },
    { label: "Failed Payments", value: kpis.failed_payments.toLocaleString(), sub: "Gateway declines", tone: "text-red-600" },
    { label: "Conversion Rate", value: `${kpis.conversion_rate.toFixed(1)}%`, sub: "Orders / total sessions", tone: "text-blue-600" },
    { label: "Abandonment Rate", value: `${kpis.abandonment_rate.toFixed(1)}%`, sub: "Unconverted journeys", tone: "text-amber-600" },
    { label: "High-Risk Customers", value: kpis.high_risk_customers.toLocaleString(), sub: `${kpis.total_friction_issues.toLocaleString()} friction signals`, tone: "text-red-600" },
  ];

  const trendData =
    trendMode === "daily"
      ? summary.daily_trends.map((d) => ({ label: d.date, orders: d.orders, abandonments: d.abandonments }))
      : summary.monthly_trends.map((m) => ({ label: m.month, orders: m.orders, abandonments: m.abandonments }));

  return (
    <div className="space-y-6">
      {/* Scope & Date Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs text-slate-600">
          <span className="font-semibold text-slate-900">Active Store Data:</span>{" "}
          <span className="font-mono tabular-nums">{summary.data_sources.synthetic_count.toLocaleString()}</span> synthetic demo journeys
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{summary.data_sources.uploaded_count.toLocaleString()}</span> uploaded CSV journeys
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="text-slate-500">From</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="border border-slate-200 rounded-md px-2.5 py-1.5 text-xs text-slate-800 bg-white"
          />
          <label className="text-slate-500">To</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="border border-slate-200 rounded-md px-2.5 py-1.5 text-xs text-slate-800 bg-white"
          />
          <button
            type="button"
            onClick={() => loadData(startDate, endDate)}
            className="px-3 py-1.5 rounded-md bg-slate-900 text-white font-medium hover:bg-slate-800 transition-colors"
          >
            Apply Dates
          </button>
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setStartDate("");
                setEndDate("");
                loadData("", "");
              }}
              className="px-2.5 py-1.5 rounded-md border border-slate-200 text-slate-600 hover:text-slate-900"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <div key={card.label} className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs font-medium text-slate-500">{card.label}</div>
            <div className={`font-display text-2xl font-bold font-mono tabular-nums mt-1.5 ${card.tone || "text-slate-900"}`}>
              {card.value}
            </div>
            <div className="text-xs text-slate-400 mt-1">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Primary Trend & Payment Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Sales & Cart Abandonment Trends
              </h2>
              <p className="text-xs text-slate-500">Confirmed orders vs. abandoned journeys over time</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setTrendMode("daily")}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  trendMode === "daily" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                Daily (30d)
              </button>
              <button
                type="button"
                onClick={() => setTrendMode("monthly")}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  trendMode === "monthly" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                Monthly
              </button>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#E2E8F0" }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="orders" name="Confirmed Orders" stroke="#2563EB" fill="#DBEAFE" strokeWidth={2} />
                <Area type="monotone" dataKey="abandonments" name="Abandonments" stroke="#DC2626" fill="#FEE2E2" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">Payment Outcome Breakdown</h2>
            <p className="text-xs text-slate-500">Transaction status distribution across sessions</p>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={summary.payment_breakdown}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={2}
                >
                  {summary.payment_breakdown.map((entry) => (
                    <Cell key={entry.status} fill={PAYMENT_COLORS[entry.status] || "#94A3B8"} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#E2E8F0" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
            {summary.payment_breakdown.map((item) => (
              <div key={item.status} className="flex items-center justify-between px-1">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: PAYMENT_COLORS[item.status] || "#94A3B8" }}
                  />
                  <span>{item.status}</span>
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">{item.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Category Activity & Friction Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Customer Activity & Abandonments by Category
            </h2>
            <p className="text-xs text-slate-500">Cart additions vs. confirmed orders vs. abandonments</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.activity_by_category} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#E2E8F0" }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="cart_adds" name="Cart Adds" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="orders" name="Orders" fill="#16A34A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="abandonments" name="Abandonments" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Detected Friction Category Distribution
            </h2>
            <p className="text-xs text-slate-500">Root-cause counts classified across active sessions</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summary.friction_distribution}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 40, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis type="category" dataKey="category" width={140} tick={{ fontSize: 11, fill: "#334155" }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#E2E8F0" }} />
                <Bar dataKey="count" name="Detected Sessions" radius={[0, 4, 4, 0]}>
                  {summary.friction_distribution.map((entry, idx) => (
                    <Cell key={entry.category} fill={FRICTION_COLORS[idx % FRICTION_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

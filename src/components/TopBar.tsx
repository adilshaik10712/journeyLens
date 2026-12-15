import { RefreshCw } from "lucide-react";
import type { NavPage } from "./Sidebar";

interface TopBarProps {
  activePage: NavPage;
  datasetFilter: "all" | "synthetic" | "uploaded";
  onDatasetFilterChange: (source: "all" | "synthetic" | "uploaded") => void;
  onRetrain: () => void;
  isRetraining: boolean;
}

const PAGE_TITLES: Record<NavPage, string> = {
  dashboard: "Home Dashboard",
  customers: "Customer Management",
  journey: "Customer Journey Analysis",
  friction: "Friction Detection",
  prediction: "Abandonment Prediction",
  feedback: "Feedback Analysis",
  recovery: "AI Recovery Assistant",
  reports: "Reports and Analytics",
  settings: "Settings",
};

export function TopBar({
  activePage,
  datasetFilter,
  onDatasetFilterChange,
  onRetrain,
  isRetraining,
}: TopBarProps) {
  return (
    <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8 shrink-0">
      <div className="flex items-center gap-2 text-sm min-w-0">
        <span className="text-slate-400 font-medium whitespace-nowrap shrink-0">JourneyLens</span>
        <span className="text-slate-300" aria-hidden="true">/</span>
        <h1 className="font-display font-semibold text-slate-900 truncate">
          {PAGE_TITLES[activePage]}
        </h1>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
        {(
          [
            { id: "all", label: "All Records" },
            { id: "synthetic", label: "Synthetic Demo" },
            { id: "uploaded", label: "Uploaded CSV" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onDatasetFilterChange(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              datasetFilter === tab.id
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onRetrain}
          disabled={isRetraining}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRetraining ? "animate-spin" : ""}`} />
          <span>{isRetraining ? "Training Models..." : "Retrain Pipeline"}</span>
        </button>
      </div>
    </header>
  );
}

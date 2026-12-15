import {
  Activity,
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  FileText,
  GitBranch,
  LayoutDashboard,
  MessageSquareText,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";

export type NavPage =
  | "dashboard"
  | "customers"
  | "journey"
  | "friction"
  | "prediction"
  | "feedback"
  | "recovery"
  | "reports"
  | "settings";

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  totalRecords: number;
  highRiskCount: number;
}

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: typeof LayoutDashboard }> = [
  { id: "dashboard", label: "Home Dashboard", icon: LayoutDashboard },
  { id: "customers", label: "Customer Management", icon: Users },
  { id: "journey", label: "Customer Journey Analysis", icon: GitBranch },
  { id: "friction", label: "Friction Detection", icon: AlertTriangle },
  { id: "prediction", label: "Abandonment Prediction", icon: BrainCircuit },
  { id: "feedback", label: "Feedback Analysis", icon: MessageSquareText },
  { id: "recovery", label: "AI Recovery Assistant", icon: Sparkles },
  { id: "reports", label: "Reports and Analytics", icon: FileText },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Sidebar({ activePage, onNavigate, totalRecords, highRiskCount }: SidebarProps) {
  return (
    <aside className="w-64 shrink-0 bg-slate-900 text-slate-200 flex flex-col border-r border-slate-800 min-h-screen">
      <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800">
        <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0">
          <Activity className="w-4 h-4" />
        </div>
        <span className="font-display font-bold text-base tracking-tight text-white whitespace-nowrap">
          JourneyLens
        </span>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isActive
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:text-white hover:bg-slate-800/80"
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-white" : "text-slate-400"}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 text-xs text-slate-400 space-y-1.5">
        <div className="flex items-center justify-between">
          <span>Indexed Sessions</span>
          <span className="font-mono tabular-nums text-slate-200">{totalRecords.toLocaleString()}</span>
        </div>
        <div className="flex items-center justify-between">
          <span>High-Risk Customers</span>
          <span className="font-mono tabular-nums text-amber-400">{highRiskCount.toLocaleString()}</span>
        </div>
        <div className="pt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
          <BarChart3 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">SQLite · Scikit-Style ML</span>
        </div>
      </div>
    </aside>
  );
}

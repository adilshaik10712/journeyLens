import { useEffect, useState } from "react";
import { api } from "./api/client";
import { CustomerDetailDrawer } from "./components/CustomerDetailDrawer";
import { Sidebar, type NavPage } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { AbandonmentPrediction } from "./pages/AbandonmentPrediction";
import { CustomerManagement } from "./pages/CustomerManagement";
import { FeedbackAnalysis } from "./pages/FeedbackAnalysis";
import { FrictionDetection } from "./pages/FrictionDetection";
import { HomeDashboard } from "./pages/HomeDashboard";
import { JourneyAnalysis } from "./pages/JourneyAnalysis";
import { RecoveryAssistant } from "./pages/RecoveryAssistant";
import { ReportsAnalytics } from "./pages/ReportsAnalytics";
import { SettingsPage } from "./pages/SettingsPage";

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>("dashboard");
  const [datasetFilter, setDatasetFilter] = useState<"all" | "synthetic" | "uploaded">("all");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isRetraining, setIsRetraining] = useState(false);
  const [sidebarStats, setSidebarStats] = useState({ totalRecords: 1200, highRiskCount: 0 });
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  useEffect(() => {
    api
      .getDashboard({ source: datasetFilter })
      .then((res) => {
        setSidebarStats({
          totalRecords: res.kpis.total_sessions,
          highRiskCount: res.kpis.high_risk_customers,
        });
      })
      .catch(() => {
        // Sidebar stats fallback silently
      });
  }, [datasetFilter, refreshKey]);

  const handleGlobalRetrain = async () => {
    setIsRetraining(true);
    setBannerMsg(null);
    try {
      const res = await api.retrainModel({ dataset_filter: datasetFilter });
      setRefreshKey((k) => k + 1);
      setBannerMsg(
        `Pipeline retrained (${res.metrics.model_label}) · Test Accuracy ${(res.metrics.accuracy * 100).toFixed(1)}% · F1 ${(
          res.metrics.f1_score * 100
        ).toFixed(1)}%`
      );
      setTimeout(() => setBannerMsg(null), 5000);
    } catch (err) {
      setBannerMsg((err as Error).message);
    } finally {
      setIsRetraining(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        totalRecords={sidebarStats.totalRecords}
        highRiskCount={sidebarStats.highRiskCount}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activePage={activePage}
          datasetFilter={datasetFilter}
          onDatasetFilterChange={setDatasetFilter}
          onRetrain={handleGlobalRetrain}
          isRetraining={isRetraining}
        />

        {bannerMsg && (
          <div className="mx-6 mt-4 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-medium flex items-center justify-between">
            <span>{bannerMsg}</span>
            <button type="button" onClick={() => setBannerMsg(null)} className="text-slate-400 hover:text-white">
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">
          {activePage === "dashboard" && (
            <HomeDashboard datasetFilter={datasetFilter} refreshKey={refreshKey} />
          )}
          {activePage === "customers" && (
            <CustomerManagement
              datasetFilter={datasetFilter}
              refreshKey={refreshKey}
              onSelectCustomer={setSelectedCustomerId}
              onDataChanged={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {activePage === "journey" && (
            <JourneyAnalysis datasetFilter={datasetFilter} refreshKey={refreshKey} />
          )}
          {activePage === "friction" && (
            <FrictionDetection
              datasetFilter={datasetFilter}
              refreshKey={refreshKey}
              onSelectCustomer={setSelectedCustomerId}
            />
          )}
          {activePage === "prediction" && (
            <AbandonmentPrediction
              datasetFilter={datasetFilter}
              refreshKey={refreshKey}
              onSelectCustomer={setSelectedCustomerId}
              onModelRetrained={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {activePage === "feedback" && (
            <FeedbackAnalysis
              datasetFilter={datasetFilter}
              refreshKey={refreshKey}
              onSelectCustomer={setSelectedCustomerId}
            />
          )}
          {activePage === "recovery" && (
            <RecoveryAssistant
              datasetFilter={datasetFilter}
              refreshKey={refreshKey}
              onSelectCustomer={setSelectedCustomerId}
            />
          )}
          {activePage === "reports" && (
            <ReportsAnalytics datasetFilter={datasetFilter} refreshKey={refreshKey} />
          )}
          {activePage === "settings" && (
            <SettingsPage
              onSettingsUpdated={(newFilter) => {
                setDatasetFilter(newFilter);
                setRefreshKey((k) => k + 1);
              }}
            />
          )}
        </main>
      </div>

      <CustomerDetailDrawer
        customerId={selectedCustomerId}
        onClose={() => setSelectedCustomerId(null)}
        onStatusUpdated={() => setRefreshKey((k) => k + 1)}
      />
    </div>
  );
}

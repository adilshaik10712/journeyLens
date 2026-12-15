import { useEffect, useState } from "react";
import { CheckCircle2, Database, ShieldCheck, Sliders } from "lucide-react";
import { api } from "../api/client";
import type { AppSettings } from "../types";

interface SettingsPageProps {
  onSettingsUpdated: (newFilter: "all" | "synthetic" | "uploaded") => void;
}

export function SettingsPage({ onSettingsUpdated }: SettingsPageProps) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [synthCount, setSynthCount] = useState(1200);

  useEffect(() => {
    api
      .getSettings()
      .then(setSettings)
      .catch((err) => setError((err as Error).message));
  }, []);

  if (!settings) {
    return <div className="h-80 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await api.retrainModel(settings);
      setSettings(res.settings);
      onSettingsUpdated(res.settings.dataset_filter);
      setMessage(
        `Saved settings and retrained ${res.metrics.model_label} (${(res.metrics.accuracy * 100).toFixed(1)}% test accuracy).`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateSynthetic = async () => {
    setRegenerating(true);
    setMessage(null);
    setError(null);
    try {
      const res = await api.regenerateSynthetic(synthCount);
      onSettingsUpdated(settings.dataset_filter);
      setMessage(
        `Regenerated ${res.count.toLocaleString()} synthetic e-commerce journeys and updated ML models (${(
          res.metrics.accuracy * 100
        ).toFixed(1)}% accuracy).`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRegenerating(false);
    }
  };

  const handleClearUploaded = async () => {
    setMessage(null);
    setError(null);
    try {
      await api.clearUploadedData();
      onSettingsUpdated("all");
      setMessage("Cleared all user-uploaded CSV records and restored pipeline to synthetic demo dataset.");
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {message && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{message}</span>
        </div>
      )}
      {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      {/* ML Pipeline Configuration */}
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <Sliders className="w-4 h-4 text-blue-600" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Machine Learning & Risk Threshold Configuration
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1.5">Active Classification Algorithm</label>
            <select
              value={settings.active_model}
              onChange={(e) => setSettings({ ...settings, active_model: e.target.value as AppSettings["active_model"] })}
              className="w-full border border-slate-200 rounded-md px-3 py-2 bg-white text-slate-900"
            >
              <option value="random_forest">Random Forest Classifier (Gini Ensemble)</option>
              <option value="logistic_regression">Logistic Regression (L2 Standardized)</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1.5">Default Dataset Scope</label>
            <select
              value={settings.dataset_filter}
              onChange={(e) =>
                setSettings({ ...settings, dataset_filter: e.target.value as AppSettings["dataset_filter"] })
              }
              className="w-full border border-slate-200 rounded-md px-3 py-2 bg-white text-slate-900"
            >
              <option value="all">All Records (Synthetic + Uploaded)</option>
              <option value="synthetic">Synthetic Demo Dataset Only</option>
              <option value="uploaded">Uploaded CSV Dataset Only</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1.5">
              Train / Test Split Ratio ({Math.round(settings.split_ratio * 100)}% Train)
            </label>
            <input
              type="range"
              min={0.6}
              max={0.9}
              step={0.05}
              value={settings.split_ratio}
              onChange={(e) => setSettings({ ...settings, split_ratio: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1.5">
              Random Forest Trees ({settings.n_estimators})
            </label>
            <input
              type="range"
              min={10}
              max={50}
              step={5}
              value={settings.n_estimators}
              onChange={(e) => setSettings({ ...settings, n_estimators: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1.5">
              High Risk Probability Threshold ({Math.round(settings.high_risk_threshold * 100)}%)
            </label>
            <input
              type="number"
              min={0.5}
              max={0.95}
              step={0.05}
              value={settings.high_risk_threshold}
              onChange={(e) => setSettings({ ...settings, high_risk_threshold: Number(e.target.value) })}
              className="w-full border border-slate-200 rounded-md px-3 py-2 font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1.5">
              Medium Risk Probability Threshold ({Math.round(settings.medium_risk_threshold * 100)}%)
            </label>
            <input
              type="number"
              min={0.15}
              max={0.65}
              step={0.05}
              value={settings.medium_risk_threshold}
              onChange={(e) => setSettings({ ...settings, medium_risk_threshold: Number(e.target.value) })}
              className="w-full border border-slate-200 rounded-md px-3 py-2 font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? "Saving & Retraining..." : "Save & Retrain Pipeline"}
          </button>
        </div>
      </form>

      {/* Synthetic Data & SQLite Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <Database className="w-4 h-4 text-slate-700" />
          <h2 className="font-display text-base font-semibold text-slate-900">SQLite Dataset Management</h2>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
          <div>
            <div className="font-semibold text-slate-900">Regenerate Synthetic E-Commerce Dataset</div>
            <div className="text-slate-500 mt-0.5">
              Generates fresh seeded customer journeys across 16 products and 8 friction patterns.
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={synthCount}
              onChange={(e) => setSynthCount(Number(e.target.value))}
              className="border border-slate-200 rounded-md px-2.5 py-1.5 bg-white font-mono tabular-nums"
            >
              <option value={600}>600 records</option>
              <option value={1200}>1,200 records</option>
              <option value={2000}>2,000 records</option>
            </select>
            <button
              type="button"
              disabled={regenerating}
              onClick={handleRegenerateSynthetic}
              className="px-3.5 py-1.5 rounded-md bg-slate-900 text-white font-semibold hover:bg-slate-800 disabled:opacity-60"
            >
              {regenerating ? "Generating..." : "Regenerate Synthetic Data"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100 text-xs">
          <div>
            <div className="font-semibold text-slate-900">Remove Uploaded CSV Records</div>
            <div className="text-slate-500 mt-0.5">Deletes only uploaded rows while preserving synthetic demo data.</div>
          </div>
          <button
            type="button"
            onClick={handleClearUploaded}
            className="px-3.5 py-1.5 rounded-md border border-red-200 text-red-600 font-semibold hover:bg-red-50"
          >
            Clear Uploaded Data
          </button>
        </div>
      </div>

      {/* Security & Privacy Safeguards */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-2.5 text-xs text-slate-600">
        <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Data Quality, Security & AI Transparency Safeguards</span>
        </div>
        <ul className="list-disc pl-5 space-y-1">
          <li>Sensitive fields (card numbers, CVVs, passwords, SSNs) are automatically stripped during CSV ingestion.</li>
          <li>All SQLite operations use parameterized queries with masked customer contact identifiers.</li>
          <li>ML feature standardization is computed strictly on the training split to prevent data leakage.</li>
          <li>
            Server-side Gemini draft refinement status:{" "}
            <span className="font-semibold text-slate-900">
              {settings.gemini_configured ? "Configured via environment secret" : "Optional (offline deterministic drafts active)"}
            </span>
          </li>
        </ul>
      </div>
    </div>
  );
}

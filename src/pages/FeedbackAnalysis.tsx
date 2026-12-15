import { useEffect, useRef, useState } from "react";
import Papa from "papaparse";
import { MessageSquarePlus, Upload } from "lucide-react";
import { api } from "../api/client";
import type { FeedbackAnalysisResult } from "../types";

interface FeedbackAnalysisProps {
  datasetFilter: "all" | "synthetic" | "uploaded";
  refreshKey: number;
  onSelectCustomer: (customerId: string) => void;
}

const SAMPLE_PROMPTS = [
  "My payment failed three times.",
  "Delivery charges are too high.",
  "I cannot find the product specifications.",
  "My order is delayed.",
  "The checkout process is confusing.",
];

export function FeedbackAnalysis({ datasetFilter, refreshKey, onSelectCustomer }: FeedbackAnalysisProps) {
  const [text, setText] = useState("My payment failed three times.");
  const [saveToDb, setSaveToDb] = useState(false);
  const [liveResult, setLiveResult] = useState<FeedbackAnalysisResult | null>(null);
  const [storedItems, setStoredItems] = useState<FeedbackAnalysisResult[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadStored = () => {
    api
      .getFeedbackList(datasetFilter)
      .then((res) => setStoredItems(res.items))
      .catch((err) => setError((err as Error).message));
  };

  useEffect(() => {
    loadStored();
    handleAnalyze("My payment failed three times.", false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetFilter, refreshKey]);

  const handleAnalyze = async (inputText = text, shouldSave = saveToDb) => {
    if (!inputText.trim()) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await api.analyzeFeedback({ text: inputText, saveToDb: shouldSave });
      if (res.result) setLiveResult(res.result);
      if (shouldSave) loadStored();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleBatchUpload = (file: File) => {
    setError(null);
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const texts = results.data
            .map((r) => String(r.feedback ?? r.feedback_text ?? r.comment ?? Object.values(r)[0] ?? "").trim())
            .filter(Boolean);
          if (texts.length === 0) {
            throw new Error("No feedback text column found in CSV.");
          }
          await api.analyzeFeedback({ texts, saveToDb: true });
          loadStored();
        } catch (err) {
          setError((err as Error).message);
        } finally {
          if (fileRef.current) fileRef.current.value = "";
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Interactive NLP Input */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                TF-IDF Feedback Classifier & Sentiment Engine
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Analyze individual customer comments or batch-upload feedback CSVs.
              </p>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleBatchUpload(file);
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Feedback CSV</span>
            </button>
          </div>

          <textarea
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste customer feedback text here..."
            className="w-full border border-slate-200 rounded-lg p-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />

          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setText(sample);
                  handleAnalyze(sample, false);
                }}
                className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-xs text-slate-700 transition-colors"
              >
                {sample}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={saveToDb}
                onChange={(e) => setSaveToDb(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Save analyzed record to SQLite feedback log</span>
            </label>
            <button
              type="button"
              disabled={analyzing}
              onClick={() => handleAnalyze(text, saveToDb)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>{analyzing ? "Analyzing..." : "Analyze Feedback"}</span>
            </button>
          </div>
          {error && <div className="text-xs text-red-600">{error}</div>}
        </div>

        {/* Live NLP Result Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-slate-900">NLP Analysis Output</h3>
          {liveResult ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-4 pb-4 border-b border-slate-100">
                <div>
                  <div className="text-xs text-slate-500">Friction Category</div>
                  <div className="text-sm font-bold text-slate-900 mt-1">{liveResult.predicted_category}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Sentiment</div>
                  <div
                    className={`text-sm font-bold mt-1 ${
                      liveResult.sentiment === "Negative"
                        ? "text-red-600"
                        : liveResult.sentiment === "Positive"
                        ? "text-emerald-600"
                        : "text-slate-700"
                    }`}
                  >
                    {liveResult.sentiment} ({liveResult.sentiment_score.toFixed(2)})
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Confidence</div>
                  <div className="text-sm font-mono tabular-nums font-bold text-blue-600 mt-1">
                    {Math.round(liveResult.confidence * 100)}%
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-500 mb-2">Top TF-IDF Weighted Keywords</div>
                {liveResult.keywords.length === 0 ? (
                  <p className="text-xs text-slate-400">No salient non-stopword tokens extracted.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {liveResult.keywords.map((kw) => (
                      <div
                        key={kw.term}
                        className="flex items-center justify-between px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs"
                      >
                        <span className="font-medium text-slate-800">{kw.term}</span>
                        <span className="font-mono tabular-nums text-slate-500">{kw.score.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                <span className="font-semibold text-slate-900">Explainability: </span>
                {liveResult.explanation}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Enter feedback text and run analysis to inspect NLP outputs.</p>
          )}
        </div>
      </div>

      {/* Stored Feedback Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Analyzed Customer Feedback Corpus ({storedItems.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                <th className="py-3 px-4">Customer ID</th>
                <th className="py-3 px-4">Feedback Text</th>
                <th className="py-3 px-4">Predicted Friction</th>
                <th className="py-3 px-4">Sentiment</th>
                <th className="py-3 px-4 text-right">Confidence</th>
                <th className="py-3 px-4">Top Keywords</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {storedItems.slice(0, 80).map((fb, idx) => (
                <tr key={fb.id ?? idx} className="hover:bg-slate-50/80">
                  <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                    {fb.customer_id ? (
                      <button
                        type="button"
                        onClick={() => onSelectCustomer(fb.customer_id!)}
                        className="text-blue-600 font-semibold hover:underline"
                      >
                        {fb.customer_id}
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-slate-800 max-w-md">{fb.feedback_text}</td>
                  <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">{fb.predicted_category}</td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <span
                      className={`font-semibold ${
                        fb.sentiment === "Negative"
                          ? "text-red-600"
                          : fb.sentiment === "Positive"
                          ? "text-emerald-600"
                          : "text-slate-600"
                      }`}
                    >
                      {fb.sentiment}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                    {Math.round(fb.confidence * 100)}%
                  </td>
                  <td className="py-2.5 px-4 text-slate-500">
                    {fb.keywords.map((k) => k.term).slice(0, 4).join(", ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

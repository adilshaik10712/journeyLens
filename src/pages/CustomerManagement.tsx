import { useEffect, useRef, useState } from "react";
import Papa from "papaparse";
import { CheckCircle2, Plus, Search, Trash2, Upload } from "lucide-react";
import { api } from "../api/client";
import type { JourneyRecord } from "../types";

interface CustomerManagementProps {
  datasetFilter: "all" | "synthetic" | "uploaded";
  refreshKey: number;
  onSelectCustomer: (customerId: string) => void;
  onDataChanged: () => void;
}

type ActivityTab = "all" | "browsing" | "cart" | "payments" | "orders";

export function CustomerManagement({
  datasetFilter,
  refreshKey,
  onSelectCustomer,
  onDataChanged,
}: CustomerManagementProps) {
  const [records, setRecords] = useState<JourneyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [customerIdFilter, setCustomerIdFilter] = useState("");
  const [activeTab, setActiveTab] = useState<ActivityTab>("all");
  const [uploading, setUploading] = useState(false);
  const [uploadReport, setUploadReport] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [newRecord, setNewRecord] = useState({
    customer_id: "",
    customer_name: "",
    product_category: "Electronics",
    product_price: "199",
    page_views: "6",
    time_spent: "240",
    cart_added: "1",
    checkout_started: "1",
    payment_attempts: "2",
    payment_status: "Failed",
    delivery_charge: "29",
    delivery_status: "Estimated",
    order_status: "Abandoned",
    feedback: "My payment failed twice and delivery charge felt too high.",
    previous_orders: "1",
    abandoned: "1",
  });

  const fetchRecords = () => {
    setLoading(true);
    setError(null);
    api
      .getCustomers({
        source: datasetFilter,
        search: search || undefined,
        customerId: customerIdFilter || undefined,
        limit: 200,
      })
      .then((res) => setRecords(res.records))
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetFilter, refreshKey]);

  const handleFileUpload = (file: File) => {
    setError(null);
    setUploadReport(null);
    setUploading(true);

    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          if (results.errors.length > 0 && results.data.length === 0) {
            throw new Error(`CSV parse error: ${results.errors[0].message}`);
          }
          const res = await api.uploadCsvRows(results.data);
          const r = res.report;
          const summary = `Imported ${r.valid_rows} valid records (${r.duplicates_removed} duplicates removed, ${r.missing_imputed} missing fields imputed).${
            r.warnings.length > 0 ? " " + r.warnings.join(" ") : ""
          }`;
          setUploadReport(summary);
          fetchRecords();
          onDataChanged();
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setUploading(false);
          if (fileInputRef.current) fileInputRef.current.value = "";
        }
      },
      error: (err) => {
        setError(`Failed to read CSV file: ${err.message}`);
        setUploading(false);
      },
    });
  };

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.addCustomerRecord({
        ...newRecord,
        customer_id: newRecord.customer_id.trim() || `CUST-NEW-${Date.now().toString().slice(-4)}`,
        customer_name: newRecord.customer_name.trim() || "New Customer",
        session_id: `SES-MAN-${Date.now().toString().slice(-6)}`,
      });
      setUploadReport("Added new customer journey record and refreshed ML/friction pipeline.");
      setShowAddForm(false);
      fetchRecords();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDelete = async (cid: string) => {
    try {
      await api.deleteCustomer(cid);
      setConfirmDeleteId(null);
      setUploadReport(`Deleted customer ${cid} and associated session logs.`);
      fetchRecords();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const downloadSampleTemplate = () => {
    const csv = [
      "customer_id,customer_name,session_id,event_date,product_id,product_name,product_category,product_price,page_views,time_spent,cart_added,checkout_started,payment_attempts,payment_status,delivery_charge,delivery_status,feedback,order_status,previous_orders,abandoned",
      'UPL-501,Riya Nair,UPL-S1,2026-12-12,PRD-201,UltraBook Air 14,Electronics,899,7,310,1,1,3,Failed,14.99,Estimated,"My payment failed three times at checkout.",Abandoned,2,1',
      'UPL-502,David Park,UPL-S2,2026-12-13,PRD-202,TrailJacket Pro,Apparel,120,4,140,1,1,0,None,28.50,Estimated,"Delivery charges are too high.",Abandoned,0,1',
      'UPL-503,Elena Brooks,UPL-S3,2026-12-14,PRD-203,Studio Headphones,Audio & Tech,219,5,190,1,1,1,Success,0,In Transit,"Smooth checkout and clear product specs.",Confirmed,4,0',
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "journeylens_sample_template.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Upload & Controls Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Customer Dataset Ingestion & Inspection
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload CSV datasets with automatic validation, deduplication, missing-value imputation, and sensitive-field stripping.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={downloadSampleTemplate}
              className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Download Sample CSV
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Record</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? "Validating & Ingesting..." : "Upload CSV Dataset"}</span>
            </button>
          </div>
        </div>

        {uploadReport && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{uploadReport}</span>
          </div>
        )}
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
        )}

        {/* Manual Add Record Form */}
        {showAddForm && (
          <form onSubmit={handleAddRecord} className="pt-4 border-t border-slate-200 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-600 mb-1">Customer ID</label>
              <input
                type="text"
                placeholder="e.g. CUST-9901"
                value={newRecord.customer_id}
                onChange={(e) => setNewRecord({ ...newRecord, customer_id: e.target.value })}
                className="w-full border border-slate-200 rounded-md px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Customer Name</label>
              <input
                type="text"
                placeholder="e.g. Priya Sharma"
                value={newRecord.customer_name}
                onChange={(e) => setNewRecord({ ...newRecord, customer_name: e.target.value })}
                className="w-full border border-slate-200 rounded-md px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Product Price ($)</label>
              <input
                type="number"
                value={newRecord.product_price}
                onChange={(e) => setNewRecord({ ...newRecord, product_price: e.target.value })}
                className="w-full border border-slate-200 rounded-md px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Delivery Charge ($)</label>
              <input
                type="number"
                value={newRecord.delivery_charge}
                onChange={(e) => setNewRecord({ ...newRecord, delivery_charge: e.target.value })}
                className="w-full border border-slate-200 rounded-md px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Payment Attempts</label>
              <input
                type="number"
                value={newRecord.payment_attempts}
                onChange={(e) => setNewRecord({ ...newRecord, payment_attempts: e.target.value })}
                className="w-full border border-slate-200 rounded-md px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Payment Status</label>
              <select
                value={newRecord.payment_status}
                onChange={(e) => setNewRecord({ ...newRecord, payment_status: e.target.value })}
                className="w-full border border-slate-200 rounded-md px-2.5 py-1.5 bg-white"
              >
                <option value="Success">Success</option>
                <option value="Failed">Failed</option>
                <option value="Pending">Pending</option>
                <option value="None">None</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Order Status</label>
              <select
                value={newRecord.order_status}
                onChange={(e) => setNewRecord({ ...newRecord, order_status: e.target.value })}
                className="w-full border border-slate-200 rounded-md px-2.5 py-1.5 bg-white"
              >
                <option value="Abandoned">Abandoned</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Refund Requested">Refund Requested</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Abandoned (0/1)</label>
              <select
                value={newRecord.abandoned}
                onChange={(e) => setNewRecord({ ...newRecord, abandoned: e.target.value })}
                className="w-full border border-slate-200 rounded-md px-2.5 py-1.5 bg-white"
              >
                <option value="1">1 (Abandoned)</option>
                <option value="0">0 (Converted)</option>
              </select>
            </div>
            <div className="col-span-2 md:col-span-3">
              <label className="block text-slate-600 mb-1">Customer Feedback</label>
              <input
                type="text"
                value={newRecord.feedback}
                onChange={(e) => setNewRecord({ ...newRecord, feedback: e.target.value })}
                className="w-full border border-slate-200 rounded-md px-2.5 py-1.5"
              />
            </div>
            <div className="flex items-end gap-2">
              <button type="submit" className="px-4 py-2 rounded-md bg-slate-900 text-white font-semibold hover:bg-slate-800">
                Save & Score
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-2 rounded-md border border-slate-200 text-slate-600"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Search, Filter & Activity View Tabs */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search customer, product, session..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchRecords()}
                className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-md text-xs w-64"
              />
            </div>
            <input
              type="text"
              placeholder="Exact Customer ID (e.g. CUST-1001)"
              value={customerIdFilter}
              onChange={(e) => setCustomerIdFilter(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchRecords()}
              className="px-3 py-1.5 border border-slate-200 rounded-md text-xs w-52"
            />
            <button
              type="button"
              onClick={fetchRecords}
              className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
            >
              Filter
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: "all", label: "Overview" },
                { id: "browsing", label: "Browsing" },
                { id: "cart", label: "Cart Activity" },
                { id: "payments", label: "Payments" },
                { id: "orders", label: "Orders & Feedback" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === t.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* High-Density Customer Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                <th className="py-3 px-4">Customer ID</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Product</th>
                {(activeTab === "all" || activeTab === "browsing") && (
                  <>
                    <th className="py-3 px-4 text-right">Views</th>
                    <th className="py-3 px-4 text-right">Time (s)</th>
                  </>
                )}
                {(activeTab === "all" || activeTab === "cart") && (
                  <>
                    <th className="py-3 px-4 text-right">Price</th>
                    <th className="py-3 px-4 text-right">Ship Fee</th>
                    <th className="py-3 px-4">Cart / Checkout</th>
                  </>
                )}
                {(activeTab === "all" || activeTab === "payments") && (
                  <>
                    <th className="py-3 px-4 text-right">Attempts</th>
                    <th className="py-3 px-4">Payment Status</th>
                  </>
                )}
                {(activeTab === "all" || activeTab === "orders") && (
                  <>
                    <th className="py-3 px-4">Order / Delivery</th>
                    <th className="py-3 px-4">Feedback</th>
                  </>
                )}
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-8 text-center text-slate-400">
                    Loading customer records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-8 text-center text-slate-500">
                    No matching customer records found. Adjust filters or upload a CSV dataset.
                  </td>
                </tr>
              ) : (
                records.slice(0, 100).map((r) => (
                  <tr key={r.session_id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4 font-mono tabular-nums">
                      <button
                        type="button"
                        onClick={() => onSelectCustomer(r.customer_id)}
                        className="text-blue-600 hover:underline font-semibold"
                      >
                        {r.customer_id}
                      </button>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{r.customer_name}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{r.session_id}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="text-slate-900 max-w-[180px] truncate">{r.product_name}</div>
                      <div className="text-[11px] text-slate-400">{r.product_category}</div>
                    </td>

                    {(activeTab === "all" || activeTab === "browsing") && (
                      <>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">{r.page_views}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">{r.time_spent}</td>
                      </>
                    )}

                    {(activeTab === "all" || activeTab === "cart") && (
                      <>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                          ${r.product_price.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          ${r.delivery_charge.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {r.cart_added ? "In Cart" : "No Cart"} · {r.checkout_started ? "Checkout" : "Browsed"}
                        </td>
                      </>
                    )}

                    {(activeTab === "all" || activeTab === "payments") && (
                      <>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {r.payment_attempts}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`font-medium ${
                              r.payment_status === "Success"
                                ? "text-emerald-600"
                                : r.payment_status === "Failed"
                                ? "text-red-600"
                                : "text-slate-500"
                            }`}
                          >
                            {r.payment_status}
                          </span>
                        </td>
                      </>
                    )}

                    {(activeTab === "all" || activeTab === "orders") && (
                      <>
                        <td className="py-2.5 px-4">
                          <span
                            className={`font-medium ${
                              r.order_status === "Confirmed"
                                ? "text-emerald-700"
                                : r.order_status === "Abandoned"
                                ? "text-red-600"
                                : "text-amber-700"
                            }`}
                          >
                            {r.order_status}
                          </span>
                          <span className="text-slate-400"> · {r.delivery_status}</span>
                        </td>
                        <td className="py-2.5 px-4 max-w-[200px] truncate text-slate-600" title={r.feedback}>
                          {r.feedback || "—"}
                        </td>
                      </>
                    )}

                    <td className="py-2.5 px-4 text-slate-500 capitalize">{r.data_source}</td>
                    <td className="py-2.5 px-4 text-right">
                      {confirmDeleteId === r.customer_id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDelete(r.customer_id)}
                            className="text-red-600 font-semibold hover:underline"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-slate-500 hover:underline"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(r.customer_id)}
                          className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                          title={`Delete ${r.customer_id}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between">
          <span>Showing up to 100 matching sessions ({records.length} fetched)</span>
          <span>Click any Customer ID to inspect full journey timeline</span>
        </div>
      </div>
    </div>
  );
}

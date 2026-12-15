import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  MessageSquare,
  Package,
  ShoppingCart,
  X,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";
import type { CustomerProfileDetail } from "../types";

interface CustomerDetailDrawerProps {
  customerId: string | null;
  onClose: () => void;
  onStatusUpdated?: () => void;
}

export function CustomerDetailDrawer({ customerId, onClose, onStatusUpdated }: CustomerDetailDrawerProps) {
  const [detail, setDetail] = useState<CustomerProfileDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    if (!customerId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getCustomerDetail(customerId)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch((err) => {
        if (!cancelled) setError((err as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  if (!customerId) return null;

  const handleCopy = async (id: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleApprove = async (id: number, status: "Approved" | "Dismissed") => {
    try {
      await api.updateRecoveryStatus(id, status);
      const refreshed = await api.getCustomerDetail(customerId);
      setDetail(refreshed);
      onStatusUpdated?.();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="w-full max-w-4xl bg-white h-full overflow-y-auto border-l border-slate-200 flex flex-col">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Customer Profile & Journey Timeline</p>
            <h2 className="font-display text-lg font-bold text-slate-900 truncate">
              {detail ? `${detail.customer.customer_name} · ${detail.customer.customer_id}` : customerId}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            aria-label="Close customer profile"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-8 flex-1">
          {loading && (
            <div className="space-y-4">
              <div className="h-20 bg-slate-100 rounded-lg animate-pulse" />
              <div className="h-44 bg-slate-100 rounded-lg animate-pulse" />
            </div>
          )}

          {error && (
            <div className="p-4 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {detail && !loading && (
            <>
              {/* Customer Overview */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-6 border-b border-slate-200">
                <div>
                  <div className="text-xs text-slate-500">Segment</div>
                  <div className="text-sm font-semibold text-slate-900 mt-1">{detail.customer.segment}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Masked Contact</div>
                  <div className="text-sm font-mono text-slate-700 mt-1 truncate">{detail.customer.email_masked}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Previous Orders</div>
                  <div className="text-sm font-mono tabular-nums font-semibold text-slate-900 mt-1">
                    {detail.customer.previous_orders}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Predicted Abandonment Risk</div>
                  <div className="mt-1 flex items-center gap-2">
                    {detail.prediction ? (
                      <span
                        className={`text-sm font-mono tabular-nums font-bold ${
                          detail.prediction.risk_category === "High Risk"
                            ? "text-red-600"
                            : detail.prediction.risk_category === "Medium Risk"
                            ? "text-amber-600"
                            : "text-emerald-600"
                        }`}
                      >
                        {Math.round(detail.prediction.abandonment_probability * 100)}% · {detail.prediction.risk_category}
                      </span>
                    ) : (
                      <span className="text-sm text-slate-500">Not scored</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Complete Customer Journey Timeline */}
              <section>
                <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                  Latest Session Journey Timeline
                </h3>
                <div className="space-y-3 border border-slate-200 rounded-lg p-4 bg-slate-50/50">
                  {detail.timeline.map((step, i) => (
                    <div key={i} className="flex items-start gap-3">
                      {step.status === "completed" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      ) : step.status === "warning" ? (
                        <Clock className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-slate-900">{step.stage}</span>
                          <span className="text-xs font-mono tabular-nums text-slate-400">{step.timestamp}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">{step.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Detected Friction & ML Risk Factors */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <section>
                  <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                    Detected Friction Points ({detail.frictions.length})
                  </h3>
                  {detail.frictions.length === 0 ? (
                    <p className="text-xs text-slate-500 border border-slate-200 rounded-lg p-4">
                      No journey friction detected for this customer.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {detail.frictions.map((f) => (
                        <div key={f.id} className="border border-slate-200 rounded-lg p-3.5 bg-white">
                          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                            <span className="font-semibold text-slate-900">{f.friction_category}</span>
                            <span className="font-mono tabular-nums">
                              {f.severity_level} · {Math.round(f.confidence_score * 100)}% conf
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed">{f.detection_reason}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section>
                  <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                    ML Risk Contributing Factors
                  </h3>
                  {detail.prediction ? (
                    <div className="border border-slate-200 rounded-lg p-3.5 space-y-2.5 bg-white">
                      {detail.prediction.top_factors.map((fac, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs">
                          <span className="text-slate-700 font-medium">{fac.impact}</span>
                          <span
                            className={`font-medium ${
                              fac.direction === "increases" ? "text-red-600" : "text-emerald-600"
                            }`}
                          >
                            {fac.direction === "increases" ? "Increases risk" : "Reduces risk"}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 border border-slate-200 rounded-lg p-4">
                      No model prediction available.
                    </p>
                  )}
                </section>
              </div>

              {/* Viewed Products, Cart, Payments, Orders */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <section>
                  <h3 className="font-display text-sm font-semibold text-slate-900 mb-2 flex items-center gap-2">
                    <Package className="w-4 h-4 text-slate-400" />
                    <span>Viewed Products & Cart</span>
                  </h3>
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {detail.viewed_products.map((vp) => (
                      <div key={vp.product_id} className="p-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-medium text-slate-900">{vp.product_name}</div>
                          <div className="text-slate-500">
                            {vp.product_category} · {vp.page_views} views · {vp.time_spent}s
                          </div>
                        </div>
                        <div className="font-mono tabular-nums font-semibold text-slate-900">
                          ${vp.product_price.toFixed(2)}
                        </div>
                      </div>
                    ))}
                  </div>
                  {detail.cart_items.length > 0 && (
                    <div className="mt-3 border border-slate-200 rounded-lg p-3 bg-slate-50 text-xs space-y-1.5">
                      <div className="font-medium text-slate-700 flex items-center gap-1.5">
                        <ShoppingCart className="w-3.5 h-3.5" />
                        <span>Cart Activity ({detail.cart_items.length})</span>
                      </div>
                      {detail.cart_items.map((c) => (
                        <div key={c.session_id} className="flex justify-between text-slate-600">
                          <span className="truncate">{c.product_name}</span>
                          <span className="font-mono tabular-nums">
                            Ship ${c.delivery_charge.toFixed(2)} · {c.order_status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section>
                  <h3 className="font-display text-sm font-semibold text-slate-900 mb-2 flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-slate-400" />
                    <span>Payment & Order History</span>
                  </h3>
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {detail.orders.map((o) => (
                      <div key={o.session_id} className="p-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-medium text-slate-900">{o.product_name}</div>
                          <div className="text-slate-500 font-mono tabular-nums">
                            {o.event_date} · {o.order_status} · Delivery: {o.delivery_status}
                          </div>
                        </div>
                        <div className="font-mono tabular-nums font-semibold text-slate-900">
                          ${o.amount.toFixed(2)}
                        </div>
                      </div>
                    ))}
                  </div>
                  {detail.payments.length > 0 && (
                    <div className="mt-3 border border-slate-200 rounded-lg p-3 bg-slate-50 text-xs space-y-1.5">
                      <div className="font-medium text-slate-700">Payment Attempts (Non-Sensitive Summary)</div>
                      {detail.payments.map((p) => (
                        <div key={p.session_id} className="flex justify-between text-slate-600 font-mono tabular-nums">
                          <span>{p.session_id}</span>
                          <span>
                            {p.attempts} attempt(s) · {p.status} · ${p.amount.toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Customer Feedback */}
              <section>
                <h3 className="font-display text-sm font-semibold text-slate-900 mb-2 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-slate-400" />
                  <span>Customer Feedback & NLP Classification</span>
                </h3>
                {detail.feedbacks.length === 0 ? (
                  <p className="text-xs text-slate-500 border border-slate-200 rounded-lg p-4">
                    No written feedback recorded for this customer.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {detail.feedbacks.map((fb, i) => (
                      <div key={i} className="border border-slate-200 rounded-lg p-3.5 text-xs">
                        <p className="text-slate-800 italic">"{fb.feedback_text}"</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-slate-500">
                          <span className="font-medium text-slate-800">{fb.predicted_category}</span>
                          <span aria-hidden="true">·</span>
                          <span>Sentiment: {fb.sentiment}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{Math.round(fb.confidence * 100)}% confidence</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Recovery Recommendations */}
              <section>
                <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                  Recommended Recovery Actions ({detail.recommendations.length})
                </h3>
                {detail.recommendations.length === 0 ? (
                  <p className="text-xs text-slate-500 border border-slate-200 rounded-lg p-4">
                    No recovery actions queued.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {detail.recommendations.map((rec) => (
                      <div key={rec.id} className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className="text-xs text-slate-500">
                              {rec.friction_category} · {rec.channel} · {rec.approval_status}
                            </div>
                            <h4 className="text-sm font-semibold text-slate-900 mt-0.5">{rec.recommended_action}</h4>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleApprove(rec.id, "Approved")}
                              className="px-3 py-1.5 rounded-md text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                            >
                              Approve Draft
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(rec.id, rec.recovery_message)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                            >
                              {copiedId === rec.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>{copiedId === rec.id ? "Copied" : "Copy Message"}</span>
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">Why suggested:</span> {rec.why_suggested}
                        </p>
                        <div className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs text-slate-700 leading-relaxed">
                          {rec.recovery_message}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

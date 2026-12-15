export interface RawCsvRow {
  [key: string]: string | number | undefined | null;
}

export interface CleanedJourneyRow {
  customer_id: string;
  customer_name: string;
  session_id: string;
  event_date: string;
  product_id: string;
  product_name: string;
  product_category: string;
  product_price: number;
  page_views: number;
  time_spent: number;
  compared_products: number;
  cart_added: number;
  checkout_started: number;
  payment_attempts: number;
  payment_status: "Success" | "Failed" | "Pending" | "None";
  delivery_charge: number;
  delivery_status: "Delivered" | "Delayed" | "In Transit" | "Estimated" | "Cancelled";
  feedback: string;
  order_status: "Confirmed" | "Abandoned" | "Refund Requested" | "Pending";
  previous_orders: number;
  friction_type: string;
  abandoned: number;
  abandoned_label_inferred: boolean;
}

export interface CsvValidationReport {
  total_rows: number;
  valid_rows: number;
  duplicates_removed: number;
  missing_imputed: number;
  sensitive_columns_stripped: string[];
  inferred_labels_count: number;
  warnings: string[];
  cleaned_rows: CleanedJourneyRow[];
}

const SENSITIVE_FIELD_PATTERNS = [
  "card_number",
  "cc_number",
  "credit_card",
  "cvv",
  "cvc",
  "password",
  "passwd",
  "pin",
  "ssn",
  "secret",
  "token",
];

function toNum(val: unknown, fallback: number, min = 0): { num: number; imputed: boolean } {
  if (val === undefined || val === null || String(val).trim() === "") {
    return { num: fallback, imputed: true };
  }
  const cleaned = String(val).replace(/[$,%]/g, "").trim();
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) {
    return { num: fallback, imputed: true };
  }
  return { num: Math.max(min, parsed), imputed: false };
}

function toBinary(val: unknown, fallback: number): { num: number; imputed: boolean } {
  if (val === undefined || val === null || String(val).trim() === "") {
    return { num: fallback, imputed: true };
  }
  const s = String(val).trim().toLowerCase();
  if (["1", "true", "yes", "y", "abandoned"].includes(s)) return { num: 1, imputed: false };
  if (["0", "false", "no", "n", "completed", "confirmed"].includes(s)) return { num: 0, imputed: false };
  const n = Number(s);
  if (Number.isFinite(n)) return { num: n > 0 ? 1 : 0, imputed: false };
  return { num: fallback, imputed: true };
}

function normalizePaymentStatus(val: unknown): "Success" | "Failed" | "Pending" | "None" {
  const s = String(val ?? "").trim().toLowerCase();
  if (s.includes("fail") || s.includes("declin") || s.includes("error")) return "Failed";
  if (s.includes("succ") || s.includes("paid") || s.includes("approv") || s.includes("comp")) return "Success";
  if (s.includes("pend") || s.includes("proc")) return "Pending";
  return "None";
}

function normalizeDeliveryStatus(val: unknown): "Delivered" | "Delayed" | "In Transit" | "Estimated" | "Cancelled" {
  const s = String(val ?? "").trim().toLowerCase();
  if (s.includes("deliv")) return "Delivered";
  if (s.includes("delay") || s.includes("late")) return "Delayed";
  if (s.includes("transit") || s.includes("ship")) return "In Transit";
  if (s.includes("cancel")) return "Cancelled";
  return "Estimated";
}

function normalizeOrderStatus(val: unknown, abandoned: number, paymentStatus: string): "Confirmed" | "Abandoned" | "Refund Requested" | "Pending" {
  const s = String(val ?? "").trim().toLowerCase();
  if (s.includes("refund")) return "Refund Requested";
  if (s.includes("confirm") || s.includes("comp") || s.includes("paid")) return "Confirmed";
  if (s.includes("aband") || s.includes("drop")) return "Abandoned";
  if (s.includes("pend")) return "Pending";
  if (abandoned === 1) return "Abandoned";
  if (paymentStatus === "Success") return "Confirmed";
  return "Abandoned";
}

export function validateAndCleanCsvRows(rawRows: RawCsvRow[]): CsvValidationReport {
  const warnings: string[] = [];
  const sensitiveColumns = new Set<string>();
  const seenKeys = new Set<string>();
  const cleanedRows: CleanedJourneyRow[] = [];

  let duplicatesRemoved = 0;
  let missingImputed = 0;
  let inferredLabelsCount = 0;

  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return {
      total_rows: 0,
      valid_rows: 0,
      duplicates_removed: 0,
      missing_imputed: 0,
      sensitive_columns_stripped: [],
      inferred_labels_count: 0,
      warnings: ["Uploaded CSV contains no data rows."],
      cleaned_rows: [],
    };
  }

  // Compute median product price from valid rows for imputation
  const validPrices = rawRows
    .map((r) => Number(String(r.product_price ?? "").replace(/[$,]/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  const medianPrice = validPrices.length > 0 ? validPrices[Math.floor(validPrices.length / 2)] : 149.0;

  for (let idx = 0; idx < rawRows.length; idx++) {
    const raw = rawRows[idx];
    const normalized: Record<string, string | number | undefined | null> = {};

    for (const [k, v] of Object.entries(raw)) {
      const cleanKey = k.trim().toLowerCase().replace(/\s+/g, "_");
      if (SENSITIVE_FIELD_PATTERNS.some((pat) => cleanKey.includes(pat))) {
        sensitiveColumns.add(k);
        continue;
      }
      normalized[cleanKey] = v;
    }

    const customerIdRaw = String(normalized.customer_id ?? "").trim();
    if (!customerIdRaw) {
      missingImputed++;
    }
    const customerId = customerIdRaw || `UPL-CUST-${idx + 1}`;
    const sessionId = String(normalized.session_id ?? "").trim() || `UPL-SES-${Date.now()}-${idx + 1}`;

    const dedupKey = `${customerId}::${sessionId}`;
    if (seenKeys.has(dedupKey)) {
      duplicatesRemoved++;
      continue;
    }
    seenKeys.add(dedupKey);

    const priceRes = toNum(normalized.product_price, medianPrice, 1);
    const viewsRes = toNum(normalized.page_views, 4, 1);
    const timeRes = toNum(normalized.time_spent, 150, 5);
    const comparedRes = toNum(normalized.compared_products, 1, 0);
    const cartRes = toBinary(normalized.cart_added, 1);
    const checkoutRes = toBinary(normalized.checkout_started, cartRes.num);
    const attemptsRes = toNum(normalized.payment_attempts, checkoutRes.num ? 1 : 0, 0);
    const deliveryChargeRes = toNum(normalized.delivery_charge, 8.99, 0);
    const prevOrdersRes = toNum(normalized.previous_orders, 0, 0);

    if (priceRes.imputed) missingImputed++;
    if (viewsRes.imputed) missingImputed++;
    if (timeRes.imputed) missingImputed++;
    if (cartRes.imputed) missingImputed++;
    if (checkoutRes.imputed) missingImputed++;
    if (deliveryChargeRes.imputed) missingImputed++;

    const paymentStatus = normalizePaymentStatus(normalized.payment_status);
    const deliveryStatus = normalizeDeliveryStatus(normalized.delivery_status);

    let abandoned = 0;
    let labelInferred = false;
    if (normalized.abandoned !== undefined && String(normalized.abandoned).trim() !== "") {
      abandoned = toBinary(normalized.abandoned, 0).num;
    } else {
      labelInferred = true;
      inferredLabelsCount++;
      const os = String(normalized.order_status ?? "").toLowerCase();
      if (os.includes("confirm") || paymentStatus === "Success") {
        abandoned = 0;
      } else {
        abandoned = 1;
      }
    }

    const orderStatus = normalizeOrderStatus(normalized.order_status, abandoned, paymentStatus);
    const eventDateRaw = String(normalized.event_date ?? "").trim();
    const eventDate = /^\d{4}-\d{2}-\d{2}/.test(eventDateRaw)
      ? eventDateRaw.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    const productId = String(normalized.product_id ?? "").trim() || `UPL-PRD-${(idx % 12) + 1}`;
    const productCategory = String(normalized.product_category ?? "").trim() || "General Retail";
    const productName = String(normalized.product_name ?? "").trim() || `${productCategory} Item ${productId}`;
    const customerName = String(normalized.customer_name ?? "").trim() || `Customer ${customerId}`;
    const feedback = String(normalized.feedback ?? "").trim();
    const frictionType = String(normalized.friction_type ?? "").trim() || "None";

    cleanedRows.push({
      customer_id: customerId,
      customer_name: customerName,
      session_id: sessionId,
      event_date: eventDate,
      product_id: productId,
      product_name: productName,
      product_category: productCategory,
      product_price: Math.round(priceRes.num * 100) / 100,
      page_views: Math.round(viewsRes.num),
      time_spent: Math.round(timeRes.num),
      compared_products: Math.round(comparedRes.num),
      cart_added: cartRes.num,
      checkout_started: checkoutRes.num,
      payment_attempts: Math.round(attemptsRes.num),
      payment_status: paymentStatus,
      delivery_charge: Math.round(deliveryChargeRes.num * 100) / 100,
      delivery_status: deliveryStatus,
      feedback,
      order_status: orderStatus,
      previous_orders: Math.round(prevOrdersRes.num),
      friction_type: frictionType,
      abandoned,
      abandoned_label_inferred: labelInferred,
    });
  }

  if (duplicatesRemoved > 0) {
    warnings.push(`Removed ${duplicatesRemoved} duplicate (customer_id, session_id) records.`);
  }
  if (sensitiveColumns.size > 0) {
    warnings.push(`Stripped sensitive credential columns for privacy: ${Array.from(sensitiveColumns).join(", ")}.`);
  }
  if (inferredLabelsCount > 0) {
    warnings.push(`Inferred 'abandoned' labels for ${inferredLabelsCount} rows missing an explicit label using payment/order status.`);
  }

  return {
    total_rows: rawRows.length,
    valid_rows: cleanedRows.length,
    duplicates_removed: duplicatesRemoved,
    missing_imputed: missingImputed,
    sensitive_columns_stripped: Array.from(sensitiveColumns),
    inferred_labels_count: inferredLabelsCount,
    warnings,
    cleaned_rows: cleanedRows,
  };
}

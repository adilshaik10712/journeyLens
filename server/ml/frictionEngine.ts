import type { FrictionCategory, SeverityLevel } from "../../src/types.ts";
import { analyzeFeedbackText } from "./nlp.ts";

export interface JourneySignalInput {
  customer_id: string;
  session_id: string;
  product_price: number;
  page_views: number;
  time_spent: number;
  compared_products: number;
  cart_added: number;
  checkout_started: number;
  payment_attempts: number;
  payment_status: string;
  delivery_charge: number;
  delivery_status: string;
  order_status: string;
  feedback: string;
  abandoned: number;
  spec_completeness?: number;
}

export interface DetectedFrictionOutput {
  customer_id: string;
  session_id: string;
  friction_category: Exclude<FrictionCategory, "None">;
  detection_reason: string;
  severity_level: SeverityLevel;
  confidence_score: number;
  recommended_action: string;
  signal_sources: string;
}

export function detectSessionFriction(input: JourneySignalInput): DetectedFrictionOutput | null {
  const shippingRatio = input.delivery_charge / Math.max(input.product_price, 1);
  const nlp = input.feedback && input.feedback.trim().length > 0 ? analyzeFeedbackText(input.feedback, input.customer_id) : null;
  const nlpCat = nlp && nlp.predicted_category !== "General Satisfaction" ? nlp.predicted_category : null;

  // Priority 1: Payment Failure
  if (input.payment_status === "Failed" || (input.payment_attempts >= 2 && input.order_status !== "Confirmed")) {
    const attempts = Math.max(input.payment_attempts, 1);
    const reason =
      nlpCat === "Payment Failure"
        ? `${attempts} failed payment attempts combined with gateway error feedback.`
        : `${attempts} payment attempts resulted in status '${input.payment_status}' during checkout.`;
    return {
      customer_id: input.customer_id,
      session_id: input.session_id,
      friction_category: "Payment Failure",
      detection_reason: reason,
      severity_level: attempts >= 3 || input.abandoned === 1 ? "Critical" : "High",
      confidence_score: nlpCat === "Payment Failure" ? 0.96 : 0.91,
      recommended_action: "Suggest alternative payment method (UPI/Wallet/BNPL), display troubleshooting tips, and send secure retry link.",
      signal_sources: nlpCat ? "Transaction Events + NLP Feedback" : "Transaction Events",
    };
  }

  // Priority 2: Post-Purchase Concerns
  if (input.order_status === "Refund Requested" || (input.order_status === "Confirmed" && input.delivery_status === "Delayed") || nlpCat === "Post-Purchase Concerns") {
    return {
      customer_id: input.customer_id,
      session_id: input.session_id,
      friction_category: "Post-Purchase Concerns",
      detection_reason:
        input.order_status === "Refund Requested"
          ? "Refund requested following order placement and delayed carrier milestone."
          : `Confirmed order shows '${input.delivery_status}' fulfillment status${nlpCat ? " with post-purchase support feedback" : ""}.`,
      severity_level: input.order_status === "Refund Requested" ? "Critical" : "High",
      confidence_score: nlpCat === "Post-Purchase Concerns" ? 0.93 : 0.87,
      recommended_action: "Provide live order tracking update, transparent return/refund policy, and proactive support escalation.",
      signal_sources: nlpCat ? "Order Fulfillment + NLP Feedback" : "Order Fulfillment",
    };
  }

  // Priority 3: High Shipping Costs
  if (shippingRatio >= 0.14 || nlpCat === "High Shipping Costs") {
    const pct = Math.round(shippingRatio * 100);
    return {
      customer_id: input.customer_id,
      session_id: input.session_id,
      friction_category: "High Shipping Costs",
      detection_reason:
        shippingRatio >= 0.14
          ? `Delivery charge ($${input.delivery_charge.toFixed(2)}) equals ${pct}% of product price ($${input.product_price.toFixed(2)}).`
          : `Customer feedback cited excessive shipping/delivery charges (${Math.round((nlp?.confidence ?? 0.8) * 100)}% NLP confidence).`,
      severity_level: shippingRatio >= 0.2 || input.abandoned === 1 ? "High" : "Medium",
      confidence_score: shippingRatio >= 0.14 && nlpCat === "High Shipping Costs" ? 0.95 : 0.88,
      recommended_action: "Offer free-shipping threshold eligibility or economy ground shipping option.",
      signal_sources: nlpCat === "High Shipping Costs" ? "Pricing + NLP Feedback" : "Cart & Shipping Telemetry",
    };
  }

  // Priority 4: Checkout Difficulties
  if ((input.checkout_started === 1 && input.abandoned === 1 && input.payment_attempts === 0 && input.time_spent >= 270) || nlpCat === "Checkout Difficulties") {
    return {
      customer_id: input.customer_id,
      session_id: input.session_id,
      friction_category: "Checkout Difficulties",
      detection_reason: `Customer spent ${Math.round(input.time_spent / 60)}m in session after starting checkout with 0 completed payments${nlpCat ? " and reported form/checkout friction" : ""}.`,
      severity_level: input.abandoned === 1 ? "High" : "Medium",
      confidence_score: nlpCat === "Checkout Difficulties" ? 0.92 : 0.81,
      recommended_action: "Enable express 1-click guest checkout and auto-fill saved shipping fields.",
      signal_sources: nlpCat === "Checkout Difficulties" ? "Checkout Funnel + NLP Feedback" : "Checkout Funnel Telemetry",
    };
  }

  // Priority 5: Delivery Uncertainty
  if ((input.delivery_status === "Estimated" && input.abandoned === 1 && nlpCat === "Delivery Uncertainty") || nlpCat === "Delivery Uncertainty") {
    return {
      customer_id: input.customer_id,
      session_id: input.session_id,
      friction_category: "Delivery Uncertainty",
      detection_reason: "Customer hesitated over vague delivery window and lack of guaranteed dispatch ETA.",
      severity_level: input.abandoned === 1 ? "High" : "Medium",
      confidence_score: Math.max(0.79, nlp?.confidence ?? 0.82),
      recommended_action: "Display guaranteed delivery date calculator and carrier tracking preview.",
      signal_sources: "Fulfillment Metadata + NLP Feedback",
    };
  }

  // Priority 6: Product Information Problems
  if (
    nlpCat === "Product Information Problems" ||
    (input.page_views >= 6 && input.compared_products >= 2 && input.cart_added === 0 && (input.spec_completeness ?? 0.85) < 0.78)
  ) {
    return {
      customer_id: input.customer_id,
      session_id: input.session_id,
      friction_category: "Product Information Problems",
      detection_reason: `High research intensity (${input.page_views} page views, ${input.compared_products} comparisons) without checkout conversion due to incomplete specs.`,
      severity_level: input.abandoned === 1 ? "Medium" : "Low",
      confidence_score: nlpCat === "Product Information Problems" ? 0.91 : 0.78,
      recommended_action: "Surface structured specification table, sizing/compatibility guide, and comparable alternatives.",
      signal_sources: nlpCat ? "Browsing + Product Metadata + NLP" : "Browsing + Product Metadata",
    };
  }

  // Priority 7: Poor Recommendations
  if (nlpCat === "Poor Recommendations" || (input.page_views >= 7 && input.compared_products >= 3 && input.cart_added === 0)) {
    return {
      customer_id: input.customer_id,
      session_id: input.session_id,
      friction_category: "Poor Recommendations",
      detection_reason: `Customer browsed ${input.page_views} pages and compared ${input.compared_products} products without finding a suitable cart match.`,
      severity_level: "Medium",
      confidence_score: nlpCat === "Poor Recommendations" ? 0.89 : 0.74,
      recommended_action: "Refresh personalized recommendations using category affinity and price-band matching.",
      signal_sources: nlpCat ? "Browsing Behavior + NLP Feedback" : "Browsing Behavior",
    };
  }

  // Priority 8: Cart Abandonment
  if ((input.cart_added === 1 && input.abandoned === 1) || nlpCat === "Cart Abandonment" || input.abandoned === 1) {
    return {
      customer_id: input.customer_id,
      session_id: input.session_id,
      friction_category: "Cart Abandonment",
      detection_reason:
        input.cart_added === 1
          ? `Item ($${input.product_price.toFixed(2)}) added to cart but session ended without purchase confirmation.`
          : "Session ended prior to cart conversion with drop-off in consideration stage.",
      severity_level: input.product_price >= 200 ? "High" : "Medium",
      confidence_score: nlpCat === "Cart Abandonment" ? 0.88 : 0.83,
      recommended_action: "Send saved-cart reminder with personalized incentive where margin allows.",
      signal_sources: nlpCat ? "Cart Activity + NLP Feedback" : "Cart Activity",
    };
  }

  return null;
}

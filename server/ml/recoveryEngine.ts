import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { FrictionCategory, SeverityLevel } from "../../src/types.ts";

export interface RecoveryPlanInput {
  customer_id: string;
  customer_name: string;
  session_id: string;
  product_name: string;
  product_category: string;
  product_price: number;
  delivery_charge: number;
  friction_category: Exclude<FrictionCategory, "None">;
  detection_reason: string;
  severity_level: SeverityLevel;
  abandonment_probability: number;
  payment_attempts: number;
}

export interface GeneratedRecoveryPlan {
  recommended_action: string;
  why_suggested: string;
  action_steps: string[];
  recovery_message: string;
  channel: "Email Draft" | "SMS Draft" | "On-Site Prompt";
  is_prediction_based: boolean;
}

export function buildRecoveryPlan(input: RecoveryPlanInput): GeneratedRecoveryPlan {
  const firstName = input.customer_name.split(" ")[0] || "there";
  const riskPct = Math.round(input.abandonment_probability * 100);

  switch (input.friction_category) {
    case "Payment Failure":
      return {
        recommended_action: "Switch Payment Rail & Send 1-Click Retry Link",
        why_suggested: `Suggested because ${input.detection_reason} (Estimated abandonment risk: ${riskPct}%, predicted pattern). Offering an alternative payment method prevents repeat gateway declines.`,
        action_steps: [
          "Enable instant fallback to UPI, Wallet, or BNPL at checkout",
          "Display clear card-verification troubleshooting guidance (3DS / bank limit check)",
          "Queue a single-click saved-cart payment retry draft for admin approval",
        ],
        recovery_message: `Hi ${firstName}, we noticed a payment interruption while you were completing your order for ${input.product_name} ($${input.product_price.toFixed(2)}). Your cart is safely reserved—you can switch to UPI, digital wallet, or another card in one click without re-entering your address.`,
        channel: "Email Draft",
        is_prediction_based: true,
      };

    case "High Shipping Costs":
      return {
        recommended_action: "Apply Free-Shipping Threshold or Economy Carrier Option",
        why_suggested: `Suggested because shipping of $${input.delivery_charge.toFixed(2)} represents ${Math.round((input.delivery_charge / Math.max(input.product_price, 1)) * 100)}% of the item price ($${input.product_price.toFixed(2)}). Removing fee shock directly addresses checkout drop-off.`,
        action_steps: [
          "Surface economy ground shipping option with lower flat fee",
          "Unlock complimentary shipping code when order qualifies for threshold",
          "Present transparent total landed cost before payment screen",
        ],
        recovery_message: `Hi ${firstName}, thanks for considering ${input.product_name}. We have unlocked a complimentary standard shipping option on your saved cart (saving $${input.delivery_charge.toFixed(2)}), ready whenever you want to complete checkout.`,
        channel: "Email Draft",
        is_prediction_based: true,
      };

    case "Delivery Uncertainty":
      return {
        recommended_action: "Provide Guaranteed Dispatch Window & Carrier ETA",
        why_suggested: `Suggested because delivery status remained vague during checkout (${riskPct}% predicted abandonment risk). Concrete arrival dates reduce buyer hesitation.`,
        action_steps: [
          "Pin exact estimated arrival date range using warehouse ZIP lookup",
          "Attach carrier tracking preview and dispatch SLA commitment",
          "Allow delivery-date notification opt-in prior to payment",
        ],
        recovery_message: `Hi ${firstName}, if you were checking delivery timing for ${input.product_name}, orders placed today ship within 24 hours with a guaranteed 2–3 business day tracked delivery window.`,
        channel: "SMS Draft",
        is_prediction_based: true,
      };

    case "Product Information Problems":
      return {
        recommended_action: "Deliver Spec Sheet & Side-by-Side Comparison Card",
        why_suggested: `Suggested because browsing depth and comparison signals indicate missing technical or sizing confidence (${input.detection_reason}).`,
        action_steps: [
          "Send concise specification sheet covering dimensions, compatibility, and warranty",
          "Highlight verified buyer Q&A for the specific product",
          "Include 2 comparable alternatives in the same category",
        ],
        recovery_message: `Hi ${firstName}, here are the full technical specifications, sizing guide, and warranty coverage for ${input.product_name}—along with two top-rated ${input.product_category} alternatives in case you are still comparing options.`,
        channel: "Email Draft",
        is_prediction_based: true,
      };

    case "Poor Recommendations":
      return {
        recommended_action: "Curate Category-Matched Alternatives",
        why_suggested: `Suggested because high product browsing without cart addition signals recommendation mismatch (${riskPct}% predicted drop-off risk).`,
        action_steps: [
          "Filter out incompatible accessories from related-item slots",
          "Recommend 3 top-rated items matched to viewed price band",
          "Prompt quick preference selector on next session return",
        ],
        recovery_message: `Hi ${firstName}, based on your interest in ${input.product_category}, we curated three closely matched alternatives around $${input.product_price.toFixed(0)} with verified customer ratings so you do not have to search through unrelated items.`,
        channel: "On-Site Prompt",
        is_prediction_based: true,
      };

    case "Checkout Difficulties":
      return {
        recommended_action: "Offer Express Guest Checkout Link with Pre-Filled Cart",
        why_suggested: `Suggested because extended checkout session duration with zero completed payments indicates form or flow friction.`,
        action_steps: [
          "Bypass multi-step registration with single-screen guest checkout",
          "Preserve entered shipping and promo state across reloads",
          "Surface instant live-chat assistance on the checkout summary step",
        ],
        recovery_message: `Hi ${firstName}, sorry checkout felt slow earlier. We saved ${input.product_name} in a streamlined one-page express link—no account login required—so you can wrap up in under 30 seconds.`,
        channel: "Email Draft",
        is_prediction_based: true,
      };

    case "Post-Purchase Concerns":
      return {
        recommended_action: "Send Proactive Tracking Update & Hassle-Free Return Info",
        why_suggested: `Suggested because confirmed order experienced fulfillment delay or refund inquiry (${input.severity_level} severity). Proactive care preserves retention.`,
        action_steps: [
          "Send current carrier scan status and updated delivery ETA",
          "Share 1-click self-service return and refund policy summary",
          "Escalate ticket to priority customer support queue for follow-up",
        ],
        recovery_message: `Hi ${firstName}, we are tracking your ${input.product_name} order closely and apologize for the transit delay. Here is your live carrier update link, plus our direct support contact and no-hassle 30-day return/refund guarantee if anything falls short.`,
        channel: "Email Draft",
        is_prediction_based: false,
      };

    case "Cart Abandonment":
    default:
      return {
        recommended_action: "Send Saved Cart Reminder with Targeted 10% Courtesy Offer",
        why_suggested: `Suggested because ${input.detection_reason} (Abandonment risk model score: ${riskPct}%). A gentle reminder recovers undecided buyers.`,
        action_steps: [
          "Display saved cart items with current stock availability",
          "Include a time-limited 10% courtesy code on orders over $100",
          "Provide direct link back to cart summary",
        ],
        recovery_message: `Hi ${firstName}, your ${input.product_name} is still waiting in your cart. Whenever you are ready, use courtesy code SAVE10 at checkout for 10% off your order.`,
        channel: "Email Draft",
        is_prediction_based: true,
      };
  }
}

export async function refineRecoveryMessageWithGemini(params: {
  customer_name: string;
  product_name: string;
  product_price: number;
  friction_category: string;
  detection_reason: string;
  current_message: string;
  tone: "empathetic" | "concise" | "incentive";
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  const prompt = `Write a personalized, trustworthy customer recovery message (60-85 words) for an e-commerce store administrator to review before sending.
Customer First Name: ${params.customer_name.split(" ")[0] || "Customer"}
Product: ${params.product_name} ($${params.product_price.toFixed(2)})
Detected Friction: ${params.friction_category}
Observed Signal: ${params.detection_reason}
Requested Tone: ${params.tone}
Baseline Draft: ${params.current_message}

Requirements:
- Address the exact friction clearly without sounding robotic or pushy.
- Never invent fake tracking numbers or claim actions already executed without approval.
- Keep it plain text, ready to copy and send.`;

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: prompt,
    config: {
      systemInstruction: "You are a customer experience strategist writing clear, respectful, conversion-focused e-commerce recovery drafts.",
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const text = (response.text ?? "").trim();
  if (!text) {
    throw new Error("Gemini returned an empty recovery draft.");
  }
  return text;
}

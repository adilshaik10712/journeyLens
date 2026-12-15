import type { DatabaseSync } from "node:sqlite";

function createRng(seed: number): () => number {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ProductSeed {
  product_id: string;
  product_name: string;
  product_category: string;
  product_price: number;
  avg_delivery_days: number;
  spec_completeness: number;
}

export const SYNTHETIC_PRODUCTS: ProductSeed[] = [
  { product_id: "PRD-101", product_name: "AeroPulse ANC Headphones", product_category: "Audio & Tech", product_price: 219.0, avg_delivery_days: 2, spec_completeness: 0.95 },
  { product_id: "PRD-102", product_name: "Lumina 4K Studio Monitor 27\"", product_category: "Electronics", product_price: 489.0, avg_delivery_days: 4, spec_completeness: 0.72 },
  { product_id: "PRD-103", product_name: "Nordic Oak Ergonomic Desk", product_category: "Home & Living", product_price: 349.0, avg_delivery_days: 6, spec_completeness: 0.68 },
  { product_id: "PRD-104", product_name: "VeloPro Smart Fitness Watch", product_category: "Fitness Gear", product_price: 179.0, avg_delivery_days: 2, spec_completeness: 0.92 },
  { product_id: "PRD-105", product_name: "BaristaCraft Espresso Machine", product_category: "Kitchen Appliances", product_price: 299.0, avg_delivery_days: 4, spec_completeness: 0.85 },
  { product_id: "PRD-106", product_name: "Merino Travel Shell Jacket", product_category: "Apparel", product_price: 145.0, avg_delivery_days: 3, spec_completeness: 0.64 },
  { product_id: "PRD-107", product_name: "KeyWave Mechanical Keyboard", product_category: "Electronics", product_price: 129.0, avg_delivery_days: 2, spec_completeness: 0.94 },
  { product_id: "PRD-108", product_name: "PureAir HEPA Smart Purifier", product_category: "Home & Living", product_price: 199.0, avg_delivery_days: 5, spec_completeness: 0.88 },
  { product_id: "PRD-109", product_name: "TrailStride Carbon Running Shoes", product_category: "Fitness Gear", product_price: 162.0, avg_delivery_days: 3, spec_completeness: 0.71 },
  { product_id: "PRD-110", product_name: "SonicBar Compact Soundbar", product_category: "Audio & Tech", product_price: 249.0, avg_delivery_days: 3, spec_completeness: 0.9 },
  { product_id: "PRD-111", product_name: "ChefPrecision Induction Cooktop", product_category: "Kitchen Appliances", product_price: 229.0, avg_delivery_days: 5, spec_completeness: 0.78 },
  { product_id: "PRD-112", product_name: "LinenWeave Tailored Overshirt", product_category: "Apparel", product_price: 88.0, avg_delivery_days: 3, spec_completeness: 0.89 },
  { product_id: "PRD-113", product_name: "VoltDock GaN 140W Hub", product_category: "Electronics", product_price: 79.0, avg_delivery_days: 2, spec_completeness: 0.96 },
  { product_id: "PRD-114", product_name: "CloudRest Memory Foam Pillow", product_category: "Home & Living", product_price: 68.0, avg_delivery_days: 4, spec_completeness: 0.91 },
  { product_id: "PRD-115", product_name: "HydroCore Insulated Kettlebells", product_category: "Fitness Gear", product_price: 115.0, avg_delivery_days: 5, spec_completeness: 0.84 },
  { product_id: "PRD-116", product_name: "StudioMic USB-C Condenser", product_category: "Audio & Tech", product_price: 139.0, avg_delivery_days: 2, spec_completeness: 0.93 },
];

const FIRST_NAMES = [
  "Aarav", "Maya", "Liam", "Sophia", "Noah", "Elena", "Ethan", "Chloe", "Lucas", "Nadia",
  "Oliver", "Priya", "Daniel", "Hannah", "Mateo", "Zoe", "Rohan", "Claire", "Julian", "Amara",
  "Samuel", "Leah", "Victor", "Tessa", "Kieran", "Ananya", "Henry", "Camila", "Marcus", "Sana",
];

const LAST_NAMES = [
  "Patel", "Chen", "Brooks", "Nair", "Alvarez", "Kim", "OConnor", "Bennett", "Sharma", "Moreau",
  "Foster", "Singh", "Reed", "Nakamura", "Rossi", "Wright", "Das", "Jensen", "Kulkarni", "Grant",
];

const SEGMENTS = ["Returning Loyal", "High-Intent Browser", "Price Sensitive", "First-Time Visitor"];
const PAYMENT_METHODS = ["Card", "UPI", "Wallet", "BNPL"];

const FEEDBACK_BANK: Record<string, string[]> = {
  "Payment Failure": [
    "My payment failed three times at the final step even though my card works.",
    "Card payment declined repeatedly with a gateway timeout error.",
    "Tried UPI and card twice but transaction failed and no retry link appeared.",
    "Checkout froze during 3DS payment verification and charged error popped up.",
    "Payment gateway keeps rejecting my wallet payment without explaining why.",
  ],
  "High Shipping Costs": [
    "Delivery charges are too high compared to the item price.",
    "Shipping fee jumped at checkout and made the order way too expensive.",
    "Almost 20% extra just for standard shipping, decided not to buy.",
    "Express delivery cost is unreasonable and free shipping threshold is unclear.",
    "High shipping costs surprised me right before paying.",
  ],
  "Product Information Problems": [
    "I cannot find the product specifications, dimensions, or compatibility details.",
    "Sizing chart and material details are missing on the product page.",
    "Product description lacks technical specs and warranty information.",
    "Images don't show ports or exact dimensions so I hesitated to purchase.",
    "Unclear product information made me leave to compare elsewhere.",
  ],
  "Delivery Uncertainty": [
    "Estimated delivery date keeps changing and no tracking timeline is shown.",
    "Not sure when this item will actually arrive before my trip.",
    "Delivery window says 4 to 12 days with no clear dispatch guarantee.",
    "Unclear shipping timeline and no carrier details before placing order.",
    "Delivery uncertainty stopped me from completing the purchase today.",
  ],
  "Checkout Difficulties": [
    "The checkout process is confusing with too many required form fields.",
    "Promo code box cleared my shipping address twice during checkout.",
    "Checkout page kept reloading and forced me to re-enter address details.",
    "Too many steps and forced account creation made checkout frustrating.",
    "Confusing multi-page checkout flow caused an error on mobile.",
  ],
  "Poor Recommendations": [
    "Suggested accessories were completely incompatible with the item I viewed.",
    "Product recommendations kept showing unrelated items instead of matching models.",
    "Could not find a suitable alternative because recommendations felt random.",
    "Related items section showed out-of-stock or mismatched products.",
  ],
  "Cart Abandonment": [
    "Saved items in my cart to check for a discount coupon later.",
    "Got distracted before checkout and forgot to complete my cart.",
    "Added to cart to see total price and left to think about the purchase.",
    "Waiting for a seasonal promo code before checking out my cart.",
  ],
  "Post-Purchase Concerns": [
    "My order is delayed and tracking status has not updated in four days.",
    "Need clear return and refund instructions because package arrived late.",
    "Order confirmed days ago but still stuck in transit with no support update.",
    "Concerned about delayed shipment and how to request a refund if needed.",
  ],
  "None": [
    "Smooth checkout and fast confirmation, really happy with the experience.",
    "Clear product specs and reasonable shipping, ordered in under three minutes.",
    "Great experience overall, payment went through on the first try.",
    "Easy comparison and transparent delivery estimate.",
    "",
  ],
};

function pick<T>(rng: () => number, arr: T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function seedDatabaseIfEmpty(db: DatabaseSync, totalRecords = 1200): number {
  const existing = db.prepare("SELECT COUNT(*) as cnt FROM sessions").get() as { cnt: number };
  if (existing && existing.cnt > 0) {
    return existing.cnt;
  }
  return generateSyntheticDataset(db, totalRecords);
}

export function generateSyntheticDataset(db: DatabaseSync, totalRecords = 1200): number {
  const rng = createRng(20261214);
  const now = new Date("2026-12-14T12:00:00Z");

  // Insert products
  const insertProduct = db.prepare(`
    INSERT OR IGNORE INTO products (product_id, product_name, product_category, product_price, avg_delivery_days, spec_completeness)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const p of SYNTHETIC_PRODUCTS) {
    insertProduct.run(p.product_id, p.product_name, p.product_category, p.product_price, p.avg_delivery_days, p.spec_completeness);
  }

  // Create 620 synthetic customers
  const customerCount = Math.max(400, Math.floor(totalRecords * 0.55));
  const customers: Array<{ id: string; name: string; email_masked: string; segment: string; prevOrders: number }> = [];
  const insertCustomer = db.prepare(`
    INSERT OR IGNORE INTO customers (customer_id, customer_name, email_masked, segment, previous_orders, data_source, created_at)
    VALUES (?, ?, ?, ?, ?, 'synthetic', ?)
  `);

  db.exec("BEGIN TRANSACTION;");
  try {
    for (let i = 1; i <= customerCount; i++) {
      const fn = pick(rng, FIRST_NAMES);
      const ln = pick(rng, LAST_NAMES);
      const cid = `CUST-${String(1000 + i)}`;
      const seg = pick(rng, SEGMENTS);
      const prevOrders =
        seg === "Returning Loyal"
          ? 2 + Math.floor(rng() * 7)
          : seg === "First-Time Visitor"
          ? 0
          : Math.floor(rng() * 3);
      const createdDaysAgo = 15 + Math.floor(rng() * 180);
      const createdAt = new Date(now.getTime() - createdDaysAgo * 86400000).toISOString().slice(0, 10);
      const emailMasked = `${fn[0].toLowerCase()}***@${ln.toLowerCase()}.example`;
      customers.push({ id: cid, name: `${fn} ${ln}`, email_masked: emailMasked, segment: seg, prevOrders });
      insertCustomer.run(cid, `${fn} ${ln}`, emailMasked, seg, prevOrders, createdAt);
    }

    const insertSession = db.prepare(`
      INSERT INTO sessions (session_id, customer_id, product_id, event_date, page_views, time_spent, compared_products, friction_type, data_source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'synthetic')
    `);
    const insertCart = db.prepare(`
      INSERT INTO cart_activity (session_id, customer_id, product_id, cart_added, checkout_started, delivery_charge, abandoned, data_source)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'synthetic')
    `);
    const insertPayment = db.prepare(`
      INSERT INTO payments (session_id, customer_id, payment_attempts, payment_status, amount, payment_method_type, data_source)
      VALUES (?, ?, ?, ?, ?, ?, 'synthetic')
    `);
    const insertOrder = db.prepare(`
      INSERT INTO orders (session_id, customer_id, product_id, order_status, delivery_status, order_total, event_date, data_source)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'synthetic')
    `);
    const insertFeedback = db.prepare(`
      INSERT INTO customer_feedback (customer_id, session_id, feedback_text, predicted_category, confidence, sentiment, sentiment_score, keywords_json, analyzed_at, data_source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synthetic')
    `);

    for (let s = 1; s <= totalRecords; s++) {
      const cust = customers[Math.floor(rng() * customers.length)];
      const prod = pick(rng, SYNTHETIC_PRODUCTS);
      const sid = `SES-${String(10000 + s)}`;
      const daysAgo = Math.floor(rng() * 90);
      const eventDate = new Date(now.getTime() - daysAgo * 86400000).toISOString().slice(0, 10);

      // Select scenario distribution
      const roll = rng();
      let frictionType = "None";
      let pageViews = 3 + Math.floor(rng() * 5);
      let timeSpent = 120 + Math.round(rng() * 240);
      let comparedProducts = rng() < 0.5 ? 1 + Math.floor(rng() * 2) : 0;
      let cartAdded = 1;
      let checkoutStarted = 1;
      let paymentAttempts = 1;
      let paymentStatus: "Success" | "Failed" | "Pending" | "None" = "Success";
      let deliveryCharge = Math.round((4.99 + rng() * 10) * 100) / 100;
      let deliveryStatus: "Delivered" | "Delayed" | "In Transit" | "Estimated" | "Cancelled" =
        daysAgo > 7 ? "Delivered" : "In Transit";
      let orderStatus: "Confirmed" | "Abandoned" | "Refund Requested" | "Pending" = "Confirmed";
      let abandoned = 0;
      let feedbackText = "";

      if (roll < 0.45) {
        // Smooth converter
        frictionType = "None";
        cartAdded = 1;
        checkoutStarted = 1;
        paymentAttempts = 1;
        paymentStatus = "Success";
        orderStatus = "Confirmed";
        abandoned = 0;
        if (prod.product_price > 200) deliveryCharge = 0;
        if (rng() < 0.25) feedbackText = pick(rng, FEEDBACK_BANK["None"].filter(Boolean));
      } else if (roll < 0.58) {
        // Payment Failure (high abandonment)
        frictionType = "Payment Failure";
        pageViews = 4 + Math.floor(rng() * 5);
        timeSpent = 240 + Math.round(rng() * 260);
        cartAdded = 1;
        checkoutStarted = 1;
        paymentAttempts = 2 + Math.floor(rng() * 3);
        paymentStatus = "Failed";
        orderStatus = rng() < 0.9 ? "Abandoned" : "Pending";
        abandoned = orderStatus === "Abandoned" ? 1 : 0;
        deliveryStatus = "Cancelled";
        if (rng() < 0.72) feedbackText = pick(rng, FEEDBACK_BANK["Payment Failure"]);
      } else if (roll < 0.69) {
        // High Shipping Costs
        frictionType = "High Shipping Costs";
        pageViews = 4 + Math.floor(rng() * 4);
        timeSpent = 180 + Math.round(rng() * 190);
        cartAdded = 1;
        checkoutStarted = 1;
        deliveryCharge = Math.round(prod.product_price * (0.16 + rng() * 0.14) * 100) / 100;
        paymentAttempts = 0;
        paymentStatus = "None";
        orderStatus = rng() < 0.85 ? "Abandoned" : "Confirmed";
        abandoned = orderStatus === "Abandoned" ? 1 : 0;
        if (abandoned === 0) {
          paymentAttempts = 1;
          paymentStatus = "Success";
        } else {
          deliveryStatus = "Estimated";
        }
        if (rng() < 0.68) feedbackText = pick(rng, FEEDBACK_BANK["High Shipping Costs"]);
      } else if (roll < 0.78) {
        // Product Information Problems
        frictionType = "Product Information Problems";
        pageViews = 6 + Math.floor(rng() * 8);
        timeSpent = 260 + Math.round(rng() * 320);
        comparedProducts = 2 + Math.floor(rng() * 4);
        cartAdded = rng() < 0.35 ? 1 : 0;
        checkoutStarted = 0;
        paymentAttempts = 0;
        paymentStatus = "None";
        orderStatus = "Abandoned";
        abandoned = 1;
        deliveryStatus = "Estimated";
        if (rng() < 0.65) feedbackText = pick(rng, FEEDBACK_BANK["Product Information Problems"]);
      } else if (roll < 0.87) {
        // Cart Abandonment
        frictionType = "Cart Abandonment";
        pageViews = 3 + Math.floor(rng() * 5);
        timeSpent = 95 + Math.round(rng() * 160);
        cartAdded = 1;
        checkoutStarted = rng() < 0.3 ? 1 : 0;
        paymentAttempts = 0;
        paymentStatus = "None";
        orderStatus = "Abandoned";
        abandoned = 1;
        deliveryStatus = "Estimated";
        if (rng() < 0.55) feedbackText = pick(rng, FEEDBACK_BANK["Cart Abandonment"]);
      } else if (roll < 0.92) {
        // Delivery Uncertainty
        frictionType = "Delivery Uncertainty";
        pageViews = 5 + Math.floor(rng() * 4);
        timeSpent = 210 + Math.round(rng() * 180);
        cartAdded = 1;
        checkoutStarted = rng() < 0.65 ? 1 : 0;
        paymentAttempts = 0;
        paymentStatus = "None";
        deliveryStatus = "Estimated";
        orderStatus = rng() < 0.82 ? "Abandoned" : "Confirmed";
        abandoned = orderStatus === "Abandoned" ? 1 : 0;
        if (abandoned === 0) {
          paymentAttempts = 1;
          paymentStatus = "Success";
        }
        if (rng() < 0.65) feedbackText = pick(rng, FEEDBACK_BANK["Delivery Uncertainty"]);
      } else if (roll < 0.96) {
        // Checkout Difficulties
        frictionType = "Checkout Difficulties";
        pageViews = 5 + Math.floor(rng() * 6);
        timeSpent = 310 + Math.round(rng() * 240);
        cartAdded = 1;
        checkoutStarted = 1;
        paymentAttempts = rng() < 0.4 ? 1 : 0;
        paymentStatus = paymentAttempts > 0 ? "Pending" : "None";
        orderStatus = rng() < 0.86 ? "Abandoned" : "Confirmed";
        abandoned = orderStatus === "Abandoned" ? 1 : 0;
        deliveryStatus = abandoned ? "Estimated" : "In Transit";
        if (rng() < 0.7) feedbackText = pick(rng, FEEDBACK_BANK["Checkout Difficulties"]);
      } else if (roll < 0.985) {
        // Poor Recommendations
        frictionType = "Poor Recommendations";
        pageViews = 7 + Math.floor(rng() * 6);
        timeSpent = 220 + Math.round(rng() * 210);
        comparedProducts = 3 + Math.floor(rng() * 4);
        cartAdded = 0;
        checkoutStarted = 0;
        paymentAttempts = 0;
        paymentStatus = "None";
        orderStatus = "Abandoned";
        abandoned = 1;
        deliveryStatus = "Estimated";
        if (rng() < 0.65) feedbackText = pick(rng, FEEDBACK_BANK["Poor Recommendations"]);
      } else {
        // Post-Purchase Concerns
        frictionType = "Post-Purchase Concerns";
        cartAdded = 1;
        checkoutStarted = 1;
        paymentAttempts = 1;
        paymentStatus = "Success";
        deliveryStatus = "Delayed";
        orderStatus = rng() < 0.45 ? "Refund Requested" : "Confirmed";
        abandoned = 0;
        feedbackText = pick(rng, FEEDBACK_BANK["Post-Purchase Concerns"]);
      }

      const orderTotal = Math.round((prod.product_price + deliveryCharge) * 100) / 100;
      const methodType = paymentAttempts > 0 ? pick(rng, PAYMENT_METHODS) : "None";

      insertSession.run(sid, cust.id, prod.product_id, eventDate, pageViews, timeSpent, comparedProducts, frictionType);
      insertCart.run(sid, cust.id, prod.product_id, cartAdded, checkoutStarted, deliveryCharge, abandoned);
      insertPayment.run(sid, cust.id, paymentAttempts, paymentStatus, orderTotal, methodType);
      insertOrder.run(sid, cust.id, prod.product_id, orderStatus, deliveryStatus, orderTotal, eventDate);

      if (feedbackText) {
        insertFeedback.run(
          cust.id,
          sid,
          feedbackText,
          frictionType === "None" ? "General Satisfaction" : frictionType,
          0.9,
          frictionType === "None" ? "Positive" : "Negative",
          frictionType === "None" ? 0.72 : -0.68,
          JSON.stringify([]),
          eventDate
        );
      }
    }

    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }

  return totalRecords;
}

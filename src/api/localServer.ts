/**
 * In-browser mirror of the FastAPI service.
 *
 * The production build ships as a single self-contained HTML file, so the
 * storefront must stay fully explorable even when no backend is reachable.
 * This module implements the *same* contract as `backend/app` — reservation
 * locking, 10-minute expiry, idempotent checkout, unique-UTR enforcement,
 * HMAC one-tap tokens, the immutable event log and an SSE-shaped broadcaster —
 * against localStorage instead of SQLite. `src/api/client.ts` prefers the real
 * server whenever `VITE_API_BASE_URL` answers `/health`, and only falls here.
 */

import {
  CONFIG,
  EDITORIAL,
  SEED_COUPONS,
  SEED_PRODUCTS,
  WEAVE_PARTS,
} from "@/data/catalog";
import type { Editorial, WeavePart, WeaveQuote } from "@/types";
import type {
  CartLine,
  Coupon,
  Customization,
  Customer,
  Facets,
  NotificationLog,
  Order,
  OrderCreated,
  OrderEvent,
  OrderItem,
  OrderStatusCode,
  Product,
  Reservation,
  Stats,
  TrackStep,
  Tracking,
  VerifyActionResponse,
  VerifyPreview,
} from "@/types";
import type { CommissionDashboard } from "@/types";

const STORE_KEY = "pb.server.v3";
export const RESERVATION_TTL = CONFIG.reservation_ttl;
export const TOKEN_TTL = 24 * 60 * 60;

const TRACK_FLOW: OrderStatusCode[] = [
  "PLACED",
  "PAYMENT_CONFIRMED",
  "PACKED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

const TRANSITIONS: Record<string, OrderStatusCode[]> = {
  PLACED: ["PAYMENT_CONFIRMED", "PAYMENT_REJECTED", "CANCELLED"],
  PAYMENT_CONFIRMED: ["PACKED", "CANCELLED"],
  PACKED: ["OUT_FOR_DELIVERY", "CANCELLED"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
  DELIVERED: [],
  PAYMENT_REJECTED: ["PLACED", "CANCELLED"],
  CANCELLED: [],
};

export const MILESTONE_TEMPLATES: Record<string, string> = {
  PLACED: "order_placed",
  PAYMENT_CONFIRMED: "payment_confirmed",
  PACKED: "order_packed",
  OUT_FOR_DELIVERY: "out_for_delivery",
  DELIVERED: "delivered",
  PAYMENT_REJECTED: "payment_rejected",
  CANCELLED: "cancelled",
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code = 400,
    readonly field = "",
  ) {
    super(message);
  }
}

interface ReservationRow {
  id: string;
  order_id: string;
  lines: OrderItem[];
  amount: number;
  utr: string;
  created_at: string;
  expires_at: string;
  completed: boolean;
  released: boolean;
  release_reason: string;
}

interface State {
  stock: Record<string, number>;
  orders: Order[];
  reservations: ReservationRow[];
  logs: NotificationLog[];
  idempotency: Record<string, string>;
  utrs: Record<string, string>;
  tokenUses: Record<string, string>;
  usedTokens: string[];
}

const blank = (): State => ({
  stock: Object.fromEntries(SEED_PRODUCTS.map((p) => [p.id, p.stock as number])),
  orders: [],
  reservations: [],
  logs: [],
  idempotency: {},
  utrs: {},
  tokenUses: {},
  usedTokens: [],
});

let state: State = load();

function load(): State {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return blank();
    const parsed = JSON.parse(raw) as State;
    return { ...blank(), ...parsed };
  } catch {
    return blank();
  }
}

function persist() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch {
    /* private mode / quota — stay in-memory */
  }
}

const nowISO = () => new Date().toISOString();
const nonce = (n: number) =>
  Array.from({ length: n }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join("");

export function seedProduct(id: string): Product {
  const base = SEED_PRODUCTS.find((p) => p.id === id) as unknown as Product;
  if (!base) throw new ApiError(`Product ${id} not found`, 404, "product_id");
  return { ...base, stock: state.stock[id] ?? 0, available_stock: state.stock[id] ?? 0 };
}

export function weaveParts(kind?: WeavePart["kind"]): WeavePart[] {
  return kind ? WEAVE_PARTS.filter((w) => w.kind === kind) : WEAVE_PARTS;
}

export function editorial(): Editorial {
  return EDITORIAL;
}

/** Ids only — an unknown or mismatched layer is a hard failure, never a zero. */
function weaveUnit(weave: Record<string, string>): number {
  const picked = (["body", "border", "pallu"] as const).map((kind) => {
    const part = WEAVE_PARTS.find((w) => w.id === weave[kind] && w.kind === kind);
    if (!part) throw new ApiError(`Unknown ${kind} weave part: ${weave[kind] ?? "(blank)"}`, 404, kind);
    return part;
  });
  if (new Set(picked.map((w) => w.id)).size !== 3) {
    throw new ApiError("Pick three different layers for body, border and pallu.", 422, "pallu");
  }
  return picked.reduce((sum, w) => sum + w.price, 0);
}

export function quoteWeave(
  body: string,
  border: string,
  pallu: string,
  fallPico = false,
): WeaveQuote {
  const get = (id: string) => {
    const part = WEAVE_PARTS.find((w) => w.id === id);
    if (!part) throw new ApiError(`Unknown weave part: ${id}`, 404, "part");
    return part;
  };
  const b = get(body);
  const d = get(border);
  const f = get(pallu);
  if (b.kind !== "body" || d.kind !== "border" || f.kind !== "pallu") {
    throw new ApiError("Each layer must match its kind.", 422, "kind");
  }
  const unit = +(b.price + d.price + f.price).toFixed(2);
  const addons = fallPico ? CONFIG.fall_pico_charge : 0;
  const line = +(unit + addons).toFixed(2);
  return {
    sku: CONFIG.bespoke_sku,
    body: b,
    border: d,
    pallu: f,
    unit_price: unit,
    addons,
    gst: +(line * CONFIG.gst_rate).toFixed(2),
    line_total: line,
    weight_gsm: Math.round((b.weight_gsm + d.weight_gsm) / 2 + f.weight_gsm / 3),
    loom_days: Math.max(b.loom_days, d.loom_days, f.loom_days),
    label: `${b.name} · ${d.name} · ${f.name}`,
  };
}

export function listProducts(): Product[] {
  return SEED_PRODUCTS.map((p) => {
    const base = p as unknown as Product;
    const stock = state.stock[base.id] ?? base.stock;
    return { ...base, stock, available_stock: stock };
  });
}

export function facets(): Facets {
  const products = listProducts();
  const count = <T,>(values: T[], pick: (v: T) => string) => {
    const map = new Map<string, number>();
    values.forEach((v) => {
      const key = pick(v);
      map.set(key, (map.get(key) ?? 0) + 1);
    });
    return map;
  };
  const fabrics = count(products, (p) => p.fabric);
  const colors = count(products, (p) => p.color_name);
  const occasions = count(products, (p) => p.occasion);
  return {
    categories: [...new Set(products.map((p) => p.category))].map((name) => ({
      name,
      count: products.filter((p) => p.category === name).length,
    })),
    fabrics: [...fabrics.entries()].map(([name, c]) => ({ name, count: c })).sort((a, b) => a.name.localeCompare(b.name)),
    colors: [...colors.entries()].map(([name, c]) => ({
      name,
      hex: products.find((p) => p.color_name === name)?.color_hex ?? "#6A0F2A",
      count: c,
    })),
    occasions: [...occasions.entries()].map(([name, c]) => ({ name, count: c })),
    price: {
      min: Math.min(...products.map((p) => p.price)),
      max: Math.max(...products.map((p) => p.price)),
    },
  };
}

// --------------------------------------------------------------------------- #
// Pricing — mirrors backend/app/services/orders.py:price_lines
// --------------------------------------------------------------------------- #
export function price(lines: Array<Omit<CartLine, "key">>, couponCode = "") {
  if (!lines.length) throw new ApiError("Your bag is empty — add at least one piece.", 422, "lines");
  let subtotal = 0;
  let addons = 0;
  const resolved: OrderItem[] = lines.map((line) => {
    const product = seedProduct(line.product_id);
    const customization = (line.customization ?? {}) as Customization;
    if (product.available_stock < line.qty) {
      throw new ApiError(
        `Only ${product.available_stock} of ${product.name} left — reduce the quantity.`,
        409,
        "stock",
      );
    }
    if (customization.fall_pico && product.fall_pico_available) {
      addons += CONFIG.fall_pico_charge * line.qty;
    }
    // Bespoke loom piece: sum the three WeavePart rows server-side (here,
    // mirror-side). A client-sent price is never read.
    const unit =
      product.id === CONFIG.bespoke_sku
        ? weaveUnit((customization.weave ?? {}) as Record<string, string>)
        : product.price;
    subtotal += unit * line.qty;
    return {
      product_id: product.id,
      name: product.name,
      category: product.category,
      size: line.size || "Free Size",
      qty: line.qty,
      unit_price: unit,
      line_total: unit * line.qty,
      image: product.images[0] ?? "",
      customization,
    };
  });

  let discount = 0;
  let appliedCoupon = "";
  if (couponCode) {
    const coupon = SEED_COUPONS.find((c) => c.code === couponCode.trim().toUpperCase());
    if (!coupon) throw new ApiError(`'${couponCode}' is not a live offer.`, 404, "code");
    if (subtotal < coupon.min_order) {
      throw new ApiError(
        `${coupon.code} needs a minimum order of ₹${coupon.min_order.toLocaleString("en-IN")}.`,
        422,
        "code",
      );
    }
    appliedCoupon = coupon.code;
    discount = Math.min(coupon.kind === "flat" ? coupon.value : (subtotal * coupon.value) / 100, subtotal);
  }

  const taxable = Math.max(0, subtotal + addons - discount);
  const gst = +(taxable * CONFIG.gst_rate).toFixed(2);
  const shipping = taxable >= CONFIG.free_shipping_above ? 0 : CONFIG.flat_shipping;
  const maintenance_fee = lines.length ? CONFIG.maintenance_fee_per_order : 0;
  return {
    lines: resolved,
    subtotal: +subtotal.toFixed(2),
    addons: +addons.toFixed(2),
    gst,
    shipping,
    discount: +discount.toFixed(2),
    maintenance_fee,
    total: +(taxable + gst + shipping + maintenance_fee).toFixed(2),
    coupon_code: appliedCoupon,
  };
}

export function validateCoupon(code: string, subtotal: number): Coupon {
  const coupon = SEED_COUPONS.find((c) => c.code === code.trim().toUpperCase());
  if (!coupon) throw new ApiError(`'${code}' is not a live offer.`, 404, "code");
  if (subtotal < coupon.min_order) {
    throw new ApiError(
      `${coupon.code} needs a minimum order of ₹${coupon.min_order.toLocaleString("en-IN")}.`,
      422,
      "subtotal",
    );
  }
  return {
    ...coupon,
    discount: +Math.min(
      coupon.kind === "flat" ? coupon.value : (subtotal * coupon.value) / 100,
      subtotal,
    ).toFixed(2),
  };
}

export function upiLink(amount: number, ref: string, note = ""): string {
  const params = new URLSearchParams({
    pa: CONFIG.merchant_upi_id,
    pn: CONFIG.merchant_name,
    am: amount.toFixed(2),
    cu: "INR",
    tn: note || `Order ${ref}`,
    tr: ref,
  });
  return `upi://pay?${params
    .toString()
    .replace(/%40/g, "@")
    .replace(/%27/g, "'")}`;
}

// --------------------------------------------------------------------------- #
// HMAC tokens (Web Crypto — same shape as the server's signing service)
// --------------------------------------------------------------------------- #
const SECRET = "local_mirror_verification_secret_32ch";

async function hmacHex(message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function signToken(orderId: string, ttl = TOKEN_TTL): Promise<string> {
  const body = `${orderId}:${Math.floor(Date.now() / 1000) + ttl}`;
  const encoded = btoa(body).replace(/=+$/, "");
  return `${encoded}.${(await hmacHex(body)).slice(0, 32)}`;
}

async function readToken(orderId: string, token: string): Promise<{ ok: boolean; reason: string; exp: number | null }> {
  if (!token || !token.includes(".")) return { ok: false, reason: "Token is missing or malformed", exp: null };
  const [body64, signature] = token.split(".");
  let body = "";
  try {
    body = atob(body64);
  } catch {
    return { ok: false, reason: "Token could not be decoded", exp: null };
  }
  const [issuedFor, expRaw] = body.split(":");
  const exp = Number(expRaw);
  if (issuedFor !== orderId) return { ok: false, reason: "Token was issued for a different order", exp };
  if ((await hmacHex(body)).slice(0, 32) !== signature)
    return { ok: false, reason: "Token signature is invalid (tampered)", exp };
  if (exp * 1000 < Date.now()) return { ok: false, reason: "Token expired — request a fresh link", exp };
  return { ok: true, reason: "", exp };
}

// --------------------------------------------------------------------------- #
// Live event bus (stands in for EventSource when offline)
// --------------------------------------------------------------------------- #
const bus = new EventTarget();

export function subscribe(orderId: string, handler: (payload: unknown) => void): () => void {
  const wrapped = (event: Event) => handler((event as CustomEvent).detail);
  bus.addEventListener(`order:${orderId}`, wrapped);
  bus.addEventListener("order:*", wrapped);
  return () => {
    bus.removeEventListener(`order:${orderId}`, wrapped);
    bus.removeEventListener("order:*", wrapped);
  };
}

function emit(orderId: string, event: string, data: Record<string, unknown>) {
  bus.dispatchEvent(new CustomEvent(`order:${orderId}`, { detail: { event, data } }));
  bus.dispatchEvent(new CustomEvent("order:*", { detail: { event, data, order_id: orderId } }));
}

// --------------------------------------------------------------------------- #
// Reservations
// --------------------------------------------------------------------------- #
function sweep(): number {
  let released = 0;
  state.reservations.forEach((reservation) => {
    if (!reservation.completed && !reservation.released && +new Date(reservation.expires_at) < Date.now()) {
      reservation.released = true;
      reservation.release_reason = "expired_10min_window";
      reservation.lines.forEach((line) => {
        state.stock[line.product_id] = (state.stock[line.product_id] ?? 0) + line.qty;
      });
      emit(reservation.order_id || reservation.id, "reservation_expired", {
        reservation_id: reservation.id,
        released: true,
      });
      released += 1;
    }
  });
  if (released) persist();
  return released;
}

export function createReservation(lines: Array<Omit<CartLine, "key">>, couponCode = ""): Reservation {
  sweep();
  const priced = price(lines, couponCode);
  priced.lines.forEach((line) => {
    if ((state.stock[line.product_id] ?? 0) < line.qty) {
      throw new ApiError(`${line.name} just sold out — refresh your bag.`, 409, "stock");
    }
  });
  const id = `RSV${nonce(10)}`;
  const expiresAt = new Date(Date.now() + RESERVATION_TTL * 1000).toISOString();
  priced.lines.forEach((line) => {
    state.stock[line.product_id] = (state.stock[line.product_id] ?? 0) - line.qty;
  });
  state.reservations.push({
    id,
    order_id: "",
    lines: priced.lines,
    amount: priced.total,
    utr: "",
    created_at: nowISO(),
    expires_at: expiresAt,
    completed: false,
    released: false,
    release_reason: "",
  });
  persist();
  return {
    reservation_id: id,
    expires_at: expiresAt,
    seconds_left: RESERVATION_TTL,
    subtotal: priced.subtotal,
    addons: priced.addons,
    gst: priced.gst,
    shipping: priced.shipping,
    discount: priced.discount,
    maintenance_fee: priced.maintenance_fee,
    total: priced.total,
    lines: priced.lines as unknown as Array<Record<string, unknown>>,
    upi_link: upiLink(priced.total, id, `Boutique hold ${id}`),
  };
}

export function readReservation(id: string): Reservation {
  sweep();
  const row = state.reservations.find((r) => r.id === id);
  if (!row) throw new ApiError(`Reservation ${id} not found`, 404);
  return {
    reservation_id: row.id,
    expires_at: row.expires_at,
    seconds_left: Math.max(0, Math.round((+new Date(row.expires_at) - Date.now()) / 1000)),
    subtotal: row.lines.reduce((sum, l) => sum + l.unit_price * l.qty, 0),
    addons: 0,
    gst: 0,
    shipping: 0,
    discount: 0,
    maintenance_fee: CONFIG.maintenance_fee_per_order,
    total: row.amount,
    lines: row.lines as unknown as Array<Record<string, unknown>>,
    upi_link: upiLink(row.amount, row.id),
    released: row.released,
  };
}

export function releaseReservation(id: string, reason = "released_by_customer") {
  const row = state.reservations.find((r) => r.id === id);
  if (!row || row.released || row.completed) return { reservation_id: id, released: true };
  row.released = true;
  row.release_reason = reason;
  row.lines.forEach((line) => {
    state.stock[line.product_id] = (state.stock[line.product_id] ?? 0) + line.qty;
  });
  persist();
  emit(row.order_id || row.id, "reservation_released", { reservation_id: id, reason });
  return { reservation_id: id, released: true };
}

// --------------------------------------------------------------------------- #
// Orders
// --------------------------------------------------------------------------- #
const firstNames = ["Aarti", "Deepa", "Kavya", "Nisha", "Revathi", "Sneha"];

function logMessage(order: Order, audience: "owner" | "customer", template: string, verifyUrl: string): string {
  const items = order.items
    .map((item) => {
      const flags: string[] = [];
      if (item.customization?.fall_pico) flags.push("Fall & Pico");
      const m = item.customization?.measurements;
      if (m && Object.values(m).some(Boolean))
        flags.push(`Stitch B${m.bust ?? "-"}/W${m.waist ?? "-"}/H${m.hip ?? "-"}/L${m.length ?? "-"}`);
      if (item.customization?.gift_wrap) flags.push("Gift wrap");
      return `• ${item.name} · ${item.size} × ${item.qty} = ₹${item.line_total.toLocaleString("en-IN")}${flags.length ? ` (${flags.join(", ")})` : ""}`;
    })
    .join("\n");

  if (audience === "owner") {
    return [
      "🔔 NEW ORDER — PRIYA'S BOUTIQUE",
      "━━━━━━━━━━━━━━━━━━",
      `Order: ${order.id}  (#${order.short_code})`,
      "",
      "👤 Customer",
      order.customer_name,
      `WhatsApp: +91 ${order.customer_phone}`,
      `${order.address}, ${order.city} ${order.pincode}`,
      "",
      "🛍 Items",
      items,
      "",
      `Subtotal ₹${order.subtotal.toLocaleString("en-IN")}${order.addons ? ` · Add-ons ₹${order.addons}` : ""}`,
      `GST ₹${order.gst} · Shipping ${order.shipping ? "₹" + order.shipping : "FREE"}`,
      `App maintenance ₹${order.maintenance_fee}`,
      order.discount ? `Coupon ${order.coupon_code} −₹${order.discount}` : "",
      `AMOUNT EXPECTED: ₹${order.total.toLocaleString("en-IN")}`,
      "",
      `UPI UTR submitted: ${order.utr || "— not yet captured —"}`,
      "✅ One-tap verification (24h, single use):",
      verifyUrl,
    ]
      .filter(Boolean)
      .join("\n");
  }

  const name = order.customer_name.split(" ")[0];
  const track = `${location.origin}${location.pathname}#/track/${order.id}`;
  switch (template) {
    case "payment_confirmed":
      return `✅ Payment confirmed — thank you, ${name}!\nOrder ${order.id} · ₹${order.total.toLocaleString("en-IN")}\n${order.utr ? `UTR received: ${order.utr}\n` : ""}\nYour pieces have moved to the stitching bench.`;
    case "order_packed":
      return `📦 Packed & quality-checked!\nOrder ${order.id} is wrapped in muslin and ready for dispatch.`;
    case "out_for_delivery":
      return `🚚 Out for delivery!\nOrder ${order.id} is on the way to ${order.city} — ${order.pincode}.${order.courier ? `\nCourier: ${order.courier}` : ""}`;
    case "delivered":
      return `🎉 Delivered!\nOrder ${order.id} has arrived, ${name}. Reply REVIEW and tell us what you think — it genuinely helps a small studio.\n— Priya`;
    case "payment_rejected":
      return `⚠️ Payment could not be verified\nOrder ${order.id}\nYour reserved stock has been released.\n${track}`;
    case "cancelled":
      return `Order ${order.id} has been cancelled. Any amount paid is refunded within 3 working days.`;
    default:
      return `Namaste ${name} 🙏\n\n${order.id} is placed with Priya's Boutique.\n\n${items}\n\nTotal payable: ₹${order.total.toLocaleString("en-IN")}\nPayment: ${order.payment_method.toUpperCase()}${order.utr ? ` · UTR ${order.utr}` : ""}\n\nWe verify UPI payments by hand — confirmation lands here shortly.\nTrack live: ${track}`;
  }
}

function addLog(order: Order, audience: "owner" | "customer", template: string, verifyUrl: string) {
  const message = logMessage(order, audience, template, verifyUrl);
  const phone = audience === "owner" ? CONFIG.owner_whatsapp_number : order.customer_phone;
  state.logs.unshift({
    id: state.logs.length + 1,
    order_id: order.id,
    audience,
    template,
    to_number: phone,
    message,
    deep_link: `https://wa.me/${phone}?text=${encodeURIComponent(message)}`,
    mode: CONFIG.whatsapp_mode,
    status: "logged",
    created_at: nowISO(),
  });
}

function event(order: Order, previous: string, next: string, actor: string, note: string): OrderEvent {
  const entry: OrderEvent = { previous_status: previous, new_status: next as OrderStatusCode, actor, note, created_at: nowISO() };
  order.events.push(entry);
  return entry;
}

export interface CheckoutInput {
  customer: Customer;
  lines: Array<Omit<CartLine, "key">>;
  coupon_code: string;
  payment_method: "upi" | "cod";
  reservation_id: string;
  utr: string;
  idempotency_key: string;
  simulate_payment: boolean;
}

export async function checkout(input: CheckoutInput): Promise<OrderCreated> {
  sweep();
  const utr = (input.utr || "").trim().toUpperCase();

  // Replay safety: the same key returns the original order untouched.
  if (input.idempotency_key && state.idempotency[input.idempotency_key]) {
    const existing = state.orders.find((o) => o.id === state.idempotency[input.idempotency_key]);
    if (existing) {
      const token = await signToken(existing.id);
      return buildCreated(existing, token);
    }
  }

  let reservation = state.reservations.find((r) => r.id === input.reservation_id);
  if (reservation && reservation.released && reservation.release_reason === "expired_10min_window") {
    throw new ApiError("Your 10-minute stock hold expired. Please re-reserve from the bag.", 410, "reservation_id");
  }
  if (reservation && +new Date(reservation.expires_at) < Date.now() && !reservation.completed && !reservation.released) {
    releaseReservation(reservation.id, "expired_10min_window");
    reservation = undefined;
  }

  if (utr && state.utrs[utr] && state.utrs[utr] !== input.idempotency_key) {
    throw new ApiError(
      `UTR ${utr} was already used for order ${state.utrs[utr]}. Each payment reference can settle only one order.`,
      409,
      "utr",
    );
  }

  const priced = price(input.lines, input.coupon_code);
  const orderId = `PB${new Date().getFullYear().toString().slice(2)}${nonce(5)}`;
  const order: Order = {
    id: orderId,
    short_code: nonce(6),
    status: "PLACED",
    track_index: 0,
    payment_method: input.payment_method,
    payment_status: "pending",
    utr,
    txn_ref: `UPI${nonce(8)}`,
    courier: "",
    coupon_code: priced.coupon_code,
    customer_name: input.customer.name,
    customer_phone: input.customer.phone,
    customer_email: input.customer.email,
    address: input.customer.address,
    city: input.customer.city,
    state: input.customer.state,
    pincode: input.customer.pincode,
    notes: input.customer.notes,
    subtotal: priced.subtotal,
    addons: priced.addons,
    gst: priced.gst,
    shipping: priced.shipping,
    discount: priced.discount,
    maintenance_fee: priced.maintenance_fee,
    total: priced.total,
    created_at: nowISO(),
    updated_at: nowISO(),
    items: priced.lines,
    events: [],
  };

  if (!reservation) {
    priced.lines.forEach((line) => {
      state.stock[line.product_id] = (state.stock[line.product_id] ?? 0) - line.qty;
    });
    reservation = {
      id: `RSV${nonce(10)}`,
      order_id: orderId,
      lines: priced.lines,
      amount: priced.total,
      utr,
      created_at: nowISO(),
      expires_at: new Date(Date.now() + RESERVATION_TTL * 1000).toISOString(),
      completed: false,
      released: false,
      release_reason: "",
    };
    state.reservations.push(reservation);
  } else {
    reservation.order_id = orderId;
    reservation.utr = utr;
  }

  event(order, "", "PLACED", "customer", "Order placed from the boutique storefront");
  if (utr) event(order, "PLACED", "PLACED", "customer", `UTR ${utr} submitted for verification`);

  state.orders.unshift(order);
  if (utr) state.utrs[utr] = orderId;
  if (input.idempotency_key) state.idempotency[input.idempotency_key] = orderId;

  const token = await signToken(orderId);
  const verifyUrl = `#/verify/${orderId}?token=${token}`;
  addLog(order, "owner", "owner_order_alert", verifyUrl);
  addLog(order, "customer", "order_placed", verifyUrl);

  if (input.simulate_payment && input.payment_method === "upi") {
    applyTransition(order, "PAYMENT_CONFIRMED", "admin", "Demo mode — payment simulated at checkout");
    order.payment_status = "verified";
    reservation.completed = true;
  }

  persist();
  emit(orderId, "order_created", { order_id: orderId, status: order.status, total: order.total });
  return buildCreated(order, token);
}

/** Assemble the checkout response the storefront renders on the success screen. */
function buildCreated(order: Order, token: string): OrderCreated {
  const verifyUrl = `${location.origin}${location.pathname}#/verify/${order.id}?token=${token}`;
  const reservation = state.reservations.find((r) => r.order_id === order.id);
  return {
    order,
    upi_link: upiLink(order.total, order.id, `Order ${order.id}`),
    upi_amount: order.total,
    verification_code: order.short_code,
    verify_url: verifyUrl,
    tracking_url: `${location.origin}${location.pathname}#/track/${order.id}`,
    owner_whatsapp_url: state.logs.find((l) => l.order_id === order.id && l.audience === "owner")?.deep_link ?? "",
    customer_whatsapp_url: state.logs.find((l) => l.order_id === order.id && l.audience === "customer")?.deep_link ?? "",
    reservation_id: reservation?.id ?? "",
    reservation_expires_at: reservation?.expires_at ?? nowISO(),
    notification_mode: CONFIG.whatsapp_mode,
  };
}

function applyTransition(order: Order, next: OrderStatusCode, actor: string, note: string, courier = "") {
  if (!TRANSITIONS[order.status]?.includes(next)) {
    throw new ApiError(`Cannot move an order from ${order.status} to ${next}.`, 409, "status");
  }
  const previous = order.status;
  order.status = next;
  order.track_index = TRACK_FLOW.indexOf(next);
  order.updated_at = nowISO();
  if (courier) order.courier = courier;
  event(order, previous, next, actor, note || `Marked ${next.replace(/_/g, " ").toLowerCase()}`);
}

export function getOrder(id: string): Order {
  sweep();
  const order = state.orders.find((o) => o.id === id.toUpperCase());
  if (!order) throw new ApiError(`Order ${id} not found`, 404);
  return order;
}

export function trackOrder(id: string): Tracking {
  const order = getOrder(id);
  const index = order.track_index;
  const steps: TrackStep[] = TRACK_FLOW.map((status, position) => ({
    status,
    state:
      order.status === "PAYMENT_REJECTED" || order.status === "CANCELLED"
        ? position === 0
          ? "done"
          : "blocked"
        : position < index
          ? "done"
          : position === index
            ? "current"
            : "upcoming",
    at: order.events.find((e) => e.new_status === status)?.created_at ?? null,
  }));
  const reservation = state.reservations.find((r) => r.order_id === order.id);
  return {
    order_id: order.id,
    status: order.status,
    track_index: index,
    steps,
    events: order.events,
    items: order.items,
    total: order.total,
    customer_name: order.customer_name,
    courier: order.courier,
    reservation: reservation
      ? {
          reservation_id: reservation.id,
          seconds_left: Math.max(0, Math.round((+new Date(reservation.expires_at) - Date.now()) / 1000)),
          expires_at: reservation.expires_at,
          released: reservation.released,
          completed: reservation.completed,
        }
      : null,
  };
}

export function submitUtr(id: string, utr: string): Order {
  const order = getOrder(id);
  const clean = utr.trim().toUpperCase();
  if (order.payment_status === "verified") throw new ApiError("This order is already verified.", 409, "utr");
  if (state.utrs[clean] && state.utrs[clean] !== order.id) {
    throw new ApiError(`UTR ${clean} already belongs to order ${state.utrs[clean]}.`, 409, "utr");
  }
  order.utr = clean;
  state.utrs[clean] = order.id;
  order.events.push({
    previous_status: order.status,
    new_status: order.status,
    actor: "customer",
    note: `UTR ${clean} submitted for verification`,
    created_at: nowISO(),
  });
  order.updated_at = nowISO();
  const reservation = state.reservations.find((r) => r.order_id === order.id);
  if (reservation) reservation.utr = clean;
  const token = "pending";
  addLog(order, "owner", "owner_order_alert", `#/verify/${order.id}?token=${token}`);
  persist();
  emit(order.id, "utr_submitted", { order_id: order.id, utr: clean });
  return order;
}

export function listOrders(): Order[] {
  sweep();
  return state.orders;
}

// --------------------------------------------------------------------------- #
// One-tap verification
// --------------------------------------------------------------------------- #
async function guard(order: Order, token: string) {
  const result = await readToken(order.id, token);
  if (!result.ok) return result;
  if (state.usedTokens.includes(token)) return { ok: false, reason: "This link has already been used — request a fresh one.", exp: result.exp };
  if (!["PLACED", "PAYMENT_REJECTED"].includes(order.status))
    return { ok: false, reason: `Order is already ${order.status}; no verification pending.`, exp: result.exp };
  return result;
}

export async function verifyPreview(id: string, token: string): Promise<VerifyPreview> {
  const order = getOrder(id);
  const { ok, reason, exp } = await guard(order, token);
  return {
    order_id: order.id,
    token_valid: ok,
    reason,
    expires_at: exp ? new Date(exp * 1000).toISOString() : null,
    already_used: state.usedTokens.length > 0 && order.payment_status !== "pending",
    single_use: true,
    customer_name: order.customer_name,
    customer_phone: order.customer_phone,
    city: order.city,
    pincode: order.pincode,
    amount_expected: order.total,
    utr: order.utr,
    items: order.items,
    order_status: order.status,
    payment_status: order.payment_status,
    owner_whatsapp_url: `https://wa.me/${order.customer_phone}?text=${encodeURIComponent(
      `Hi ${order.customer_name.split(" ")[0]}, this is Priya's Boutique re: order ${order.id}.`,
    )}`,
  };
}

export async function verifyAction(
  id: string,
  token: string,
  decision: "confirm" | "reject",
  reason = "",
): Promise<VerifyActionResponse> {
  const order = getOrder(id);
  const result = await guard(order, token);
  if (!result.ok) throw new ApiError(result.reason, 403, "token");

  const reservation = state.reservations.find((r) => r.order_id === order.id);
  if (decision === "confirm") {
    order.payment_status = "verified";
    applyTransition(order, "PAYMENT_CONFIRMED", "admin", "One-tap UPI confirmation from owner phone");
    if (reservation) reservation.completed = true;
  } else {
    order.payment_status = "rejected";
    order.items.forEach((item) => {
      state.stock[item.product_id] = (state.stock[item.product_id] ?? 0) + item.qty;
    });
    if (reservation) {
      reservation.released = true;
      reservation.release_reason = "payment_rejected";
    }
    applyTransition(order, "PAYMENT_REJECTED", "admin", reason || "UTR could not be verified");
  }

  state.usedTokens.push(token);
  order.updated_at = nowISO();
  addLog(order, "customer", MILESTONE_TEMPLATES[order.status], "");
  persist();
  emit(order.id, "verification", { order_id: order.id, decision, status: order.status });

  const ownerLink = state.logs.find((l) => l.order_id === order.id && l.audience === "customer")?.deep_link ?? "";
  return {
    order_id: order.id,
    decision,
    order_status: order.status,
    payment_status: order.payment_status,
    message:
      decision === "confirm"
        ? "Payment confirmed — packing has started."
        : "Payment flagged. Reserved stock released.",
    customer_whatsapp_url: ownerLink,
    events: order.events,
  };
}

// --------------------------------------------------------------------------- #
// Admin
// --------------------------------------------------------------------------- #
export function adminLogin(password: string): string {
  if (password !== "Priya@1999") throw new ApiError("Wrong password.", 401, "password");
  return `local.${nonce(18)}`;
}

export function adminSetStatus(id: string, status: OrderStatusCode, note = "", courier = ""): Order {
  const order = getOrder(id);
  applyTransition(order, status, "admin", note, courier);
  if (TRACK_FLOW.indexOf(status) > 0) addLog(order, "customer", MILESTONE_TEMPLATES[status], "");
  persist();
  emit(order.id, "order_status", { order_id: order.id, status, track_index: order.track_index, note });
  return order;
}

export function adminStats(): Stats {
  sweep();
  const live = state.orders.filter((o) => o.status !== "CANCELLED" && o.status !== "PAYMENT_REJECTED");
  const byCategory = new Map<string, number>();
  live.forEach((order) =>
    order.items.forEach((item) => byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + item.qty)),
  );
  const products = listProducts();
  return {
    total_orders: state.orders.length,
    revenue: +live.reduce((sum, o) => sum + o.total, 0).toFixed(2),
    pending_verifications: state.orders.filter((o) => o.status === "PLACED" && o.payment_method === "upi").length,
    active_orders: state.orders.filter((o) => ["PAYMENT_CONFIRMED", "PACKED", "OUT_FOR_DELIVERY"].includes(o.status)).length,
    active_reservations: state.reservations.filter((r) => !r.completed && !r.released && +new Date(r.expires_at) > Date.now()).length,
    low_stock: products.filter((p) => p.stock <= 4).map((p) => ({ id: p.id, name: p.name, stock: p.stock, category: p.category })),
    units_by_category: [...byCategory.entries()].map(([category, units]) => ({ category, units })).sort((a, b) => b.units - a.units),
    whatsapp_mode: CONFIG.whatsapp_mode,
  };
}

export function adminMaintenance(): CommissionDashboard {
  const fee = Number(localStorage.getItem("pb.maintenance_fee") ?? CONFIG.maintenance_fee_per_order);
  const mode = localStorage.getItem("pb.maintenance_mode") === "true";
  const ledger = state.orders.map((order, index) => ({
    id: index + 1,
    order_id: order.id,
    amount: order.maintenance_fee ?? fee,
    payment_status: "pending" as const,
    settlement_utr: "",
    created_at: order.created_at,
    settled_at: null,
  }));
  return {
    total_orders: state.orders.length,
    total_commission: ledger.reduce((sum, row) => sum + row.amount, 0),
    pending_dues: ledger.reduce((sum, row) => sum + row.amount, 0),
    settled_amount: 0,
    ledger,
    settings: { maintenance_fee_per_order: fee, maintenance_mode: mode },
  };
}

export function adminUpdateMaintenance(payload: { maintenance_fee_per_order?: number; maintenance_mode?: boolean }) {
  if (payload.maintenance_fee_per_order != null) localStorage.setItem("pb.maintenance_fee", String(payload.maintenance_fee_per_order));
  if (payload.maintenance_mode != null) localStorage.setItem("pb.maintenance_mode", String(payload.maintenance_mode));
  return adminMaintenance().settings;
}

export function adminSettleCommission(id: number, settlement_utr = ""): CommissionDashboard {
  const dashboard = adminMaintenance();
  const row = dashboard.ledger.find((item) => item.id === id);
  if (row) {
    row.payment_status = "settled";
    row.settlement_utr = settlement_utr.toUpperCase();
    row.settled_at = nowISO();
  }
  dashboard.pending_dues = dashboard.ledger.filter((item) => item.payment_status === "pending").reduce((sum, item) => sum + item.amount, 0);
  dashboard.settled_amount = dashboard.ledger.filter((item) => item.payment_status === "settled").reduce((sum, item) => sum + item.amount, 0);
  return dashboard;
}

export function adminNotifications(orderId = "", audience = ""): NotificationLog[] {
  return state.logs.filter(
    (log) => (!orderId || log.order_id === orderId.toUpperCase()) && (!audience || log.audience === audience),
  );
}

export function adminReservations(): Array<ReservationRow & { seconds_left: number }> {
  sweep();
  return state.reservations.map((r) => ({
    ...r,
    seconds_left: Math.max(0, Math.round((+new Date(r.expires_at) - Date.now()) / 1000)),
  }));
}

export async function adminResendAlert(id: string) {
  const order = getOrder(id);
  const token = await signToken(order.id);
  const verifyUrl = `#/verify/${order.id}?token=${token}`;
  addLog(order, "owner", "owner_order_alert", verifyUrl);
  persist();
  const log = state.logs[0];
  return { order_id: order.id, deep_link: log.deep_link, mode: log.mode, status: log.status, verify_url: verifyUrl };
}

export function adminUpdateProduct(id: string, patch: Partial<Product>): Product {
  const row = SEED_PRODUCTS.find((p) => p.id === id) as unknown as Product | undefined;
  if (!row) throw new ApiError(`Product ${id} not found`, 404);
  if (typeof patch.stock === "number") state.stock[id] = Math.max(0, patch.stock);
  persist();
  emit("catalog", "catalog_updated", { product_id: id, ...patch });
  return seedProduct(id);
}

export function demoSeedOrders(): Order[] {
  if (state.orders.length) return state.orders;
  const scenarios: Array<[string, OrderStatusCode, number, "upi" | "cod", string]> = [
    [firstNames[0], "PLACED", 1, "upi", "UTR4471902835"],
    [firstNames[1], "PAYMENT_CONFIRMED", 3, "upi", "UTR8812340091"],
    [firstNames[2], "PACKED", 6, "cod", ""],
    [firstNames[3], "OUT_FOR_DELIVERY", 9, "upi", "UTR2201984477"],
    [firstNames[4], "DELIVERED", 14, "upi", "UTR5590213388"],
  ];
  scenarios.forEach(([name, target, daysAgo, method, utr], index) => {
    const pool = listProducts().filter((p) => p.available_stock > 0);
    const pick = pool[(index * 5) % pool.length];
    const order = { ...pick };
    const created = new Date(Date.now() - daysAgo * 864e5).toISOString();
    const priced = price([{ product_id: order.id, size: order.sizes[0], qty: 1, customization: { fall_pico: order.fall_pico_available } }], "");
    const made: Order = {
      id: `PB25${nonce(5)}`,
      short_code: nonce(6),
      status: "PLACED",
      track_index: 0,
      payment_method: method,
      payment_status: "pending",
      utr,
      txn_ref: `UPI${nonce(8)}`,
      courier: "",
      coupon_code: "",
      customer_name: `${name} ${["Krishnan", "Subramanian", "Iyer", "Reddy", "Menon"][index]}`,
      customer_phone: `9${nonce(9)}`,
      customer_email: "",
      address: `${12 + index} Old Bus Stand Road, ${["Proddatur","Kadapa","Anantapur","Nellore","Hyderabad"][index]}`,
      city: ["Proddatur", "Kadapa", "Anantapur", "Nellore", "Hyderabad"][index],
      state: "Andhra Pradesh",
      pincode: `5${nonce(5)}`,
      notes: "",
      subtotal: priced.subtotal,
      addons: priced.addons,
      gst: priced.gst,
      shipping: priced.shipping,
      discount: priced.discount,
      maintenance_fee: priced.maintenance_fee,
      total: priced.total,
      created_at: created,
      updated_at: created,
      items: priced.lines,
      events: [{ previous_status: "", new_status: "PLACED", actor: "customer", note: "Order placed", created_at: created }],
    };
    if (utr) state.utrs[utr] = made.id;
    const walk: OrderStatusCode[] = TRACK_FLOW.slice(1, TRACK_FLOW.indexOf(target) + 1);
    walk.forEach((step) => {
      const previous = made.status;
      made.status = step;
      made.track_index = TRACK_FLOW.indexOf(step);
      if (step === "PAYMENT_CONFIRMED") made.payment_status = "verified";
      if (step === "OUT_FOR_DELIVERY") made.courier = "BlueDart Surface";
      made.events.push({
        previous_status: previous,
        new_status: step,
        actor: "admin",
        note: `Marked ${step.replace(/_/g, " ").toLowerCase()}`,
        created_at: new Date(+new Date(created) + TRACK_FLOW.indexOf(step) * 36e5).toISOString(),
      });
    });
    state.orders.unshift(made);
    addLog(made, "owner", "owner_order_alert", `#/verify/${made.id}?token=demo`);
    addLog(made, "customer", MILESTONE_TEMPLATES[made.status], "");
  });
  persist();
  return state.orders;
}

export const _testHooks = { reset: () => { state = blank(); persist(); }, sweep, emit };

/**
 * Typed API client.
 *
 * Probes `VITE_API_BASE_URL` (default http://localhost:8000/api/v1) once at boot.
 * If the FastAPI service answers, every call goes over HTTP with the exact same
 * payloads and headers the CI suite exercises; otherwise the client transparently
 * delegates to `localServer.ts`, which mirrors the same contract in-browser.
 */

import * as local from "./localServer";
import { ApiError } from "./localServer";
import { CONFIG, normalizeProduct } from "@/data/catalog";
import type {
  Category,
  Coupon,
  CommissionDashboard,
  Customer,
  Editorial,
  Facets,
  Health,
  NotificationLog,
  Order,
  OrderCreated,
  OrderStatusCode,
  Product,
  Reservation,
  Stats,
  Tracking,
  VerifyActionResponse,
  VerifyPreview,
  WeavePart,
  WeaveQuote,
} from "@/types";

const RAW_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
const BASE = (RAW_BASE || "http://localhost:8000/api/v1").replace(/\/$/, "");

let mode: "remote" | "local" = "local";
let adminToken = "";
let latency = 0;

export const getMode = () => mode;
export const getLatency = () => latency;
export const isRemote = () => mode === "remote";

async function probe(): Promise<void> {
  const started = performance.now();
  try {
    const response = await fetch(`${BASE.replace(/\/api\/v1$/, "")}/health`, {
      signal: AbortSignal.timeout(1800),
    });
    if (!response.ok) throw new Error("unhealthy");
    latency = Math.round(performance.now() - started);
    mode = "remote";
  } catch {
    mode = "local";
    latency = 0;
  }
}

let probing: Promise<void> | null = null;
export function ensureTransport(): Promise<void> {
  probing ??= probe();
  return probing;
}

async function request<T>(
  path: string,
  init: RequestInit & { query?: Record<string, unknown> } = {},
): Promise<T> {
  const params = Object.entries(init.query ?? {}).filter(([, v]) => v !== undefined && v !== "" && v !== null);
  const search = new URLSearchParams();
  params.forEach(([key, value]) => {
    if (Array.isArray(value)) value.forEach((v) => search.append(key, String(v)));
    else search.set(key, String(value));
  });
  const url = `${BASE}${path}${search.toString() ? `?${search}` : ""}`;
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body) headers.set("Content-Type", "application/json");
  if (adminToken && path.startsWith("/admin")) headers.set("Authorization", `Bearer ${adminToken}`);

  const response = await fetch(url, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(12000) });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      (body as { detail?: string; message?: string }).detail ??
        (body as { message?: string }).message ??
        `Request failed (${response.status})`,
      response.status,
      (body as { field?: string }).field ?? "",
    );
  }
  return body as T;
}

/** Run against the remote API, falling back to the local mirror on any failure. */
async function either<T>(remote: () => Promise<T>, fallback: () => T | Promise<T>): Promise<T> {
  if (mode !== "remote") return fallback();
  try {
    return await remote();
  } catch (error) {
    if (error instanceof ApiError && error.code >= 400 && error.code < 500) throw error;
    mode = "local";
    return fallback();
  }
}

// --------------------------------------------------------------------------- #
// Catalog
// --------------------------------------------------------------------------- #
export interface ProductQuery {
  category?: Category[];
  search?: string;
  min_price?: number;
  max_price?: number;
  fabric?: string[];
  color?: string[];
  occasion?: string[];
  sort?: "popular" | "new" | "price-asc" | "price-desc" | "rating";
  page?: number;
  limit?: number;
}

export async function getProducts(query: ProductQuery = {}): Promise<{ items: Product[]; total: number; facets: Facets }> {
  return either(
    async () => {
      const page = await request<{ items: Product[]; total: number; facets: Facets }>("/products", {
        query: { ...query, limit: query.limit ?? 100 },
      });
      return { items: page.items.map(normalizeProduct), total: page.total, facets: page.facets };
    },
    () => {
      let items = local.listProducts();
      const q = query.search?.trim().toLowerCase();
      if (query.category?.length) items = items.filter((p) => query.category!.includes(p.category));
      if (query.fabric?.length) items = items.filter((p) => query.fabric!.includes(p.fabric));
      if (query.color?.length) items = items.filter((p) => query.color!.includes(p.color_name));
      if (query.occasion?.length) items = items.filter((p) => query.occasion!.includes(p.occasion));
      if (query.min_price != null) items = items.filter((p) => p.price >= query.min_price!);
      if (query.max_price != null) items = items.filter((p) => p.price <= query.max_price!);
      if (q) {
        items = items.filter((p) =>
          `${p.name} ${p.category} ${p.sub_category} ${p.fabric} ${p.color_name} ${p.occasion} ${p.description}`
            .toLowerCase()
            .includes(q),
        );
      }
      const sorters: Record<string, (a: Product, b: Product) => number> = {
        popular: (a, b) => b.reviews * b.rating - a.reviews * a.rating,
        new: (a, b) => Number(b.is_new) - Number(a.is_new),
        "price-asc": (a, b) => a.price - b.price,
        "price-desc": (a, b) => b.price - a.price,
        rating: (a, b) => b.rating - a.rating,
      };
      items = [...items].sort(sorters[query.sort ?? "popular"]);
      return { items, total: items.length, facets: local.facets() };
    },
  );
}

export const getProduct = (id: string) =>
  either(async () => normalizeProduct(await request<Product>(`/products/${id}`)), () => local.seedProduct(id));

export const getConfig = () =>
  either(
    async () => ({ ...CONFIG, ...(await request<typeof CONFIG>("/config")) }),
    () => CONFIG,
  );

export async function getHealth(): Promise<Health> {
  const started = performance.now();
  if (mode === "remote") {
    try {
      const health = await request<Health>("/../health");
      latency = Math.round(performance.now() - started);
      return health;
    } catch {
      mode = "local";
    }
  }
  latency = Math.round(performance.now() - started);
  return {
    status: "ok",
    app: "Priya's Boutique API",
    app_env: "local-mirror",
    database: "up",
    db_backend: "localStorage",
    whatsapp_mode: "demo",
    merchant_upi_id: CONFIG.merchant_upi_id,
    version: "1.0.0",
    server_time: new Date().toISOString(),
    latency_ms: latency,
  };
}

/** Round-trip ping used by the developer showcase badge. */
export async function pingHealth(): Promise<number> {
  const started = performance.now();
  try {
    if (mode === "remote") await request<unknown>("/meta");
    else await new Promise((resolve) => setTimeout(resolve, 18 + Math.random() * 22));
  } catch {
    /* still report the elapsed time */
  }
  return Math.max(1, Math.round(performance.now() - started));
}

// --------------------------------------------------------------------------- #
// Cart-side helpers
// --------------------------------------------------------------------------- #
export const validateCoupon = (code: string, subtotal: number) =>
  either(() => request<Coupon>("/coupons/validate", { method: "POST", body: JSON.stringify({ code, subtotal }) }), () =>
    local.validateCoupon(code, subtotal),
  );

export const createReservation = (lines: Parameters<typeof local.createReservation>[0], couponCode = "") =>
  either(
    () => request<Reservation>("/reservations", { method: "POST", body: JSON.stringify({ lines, coupon_code: couponCode }) }),
    () => local.createReservation(lines, couponCode),
  );

export const readReservation = (id: string) =>
  either(() => request<Reservation>(`/reservations/${id}`), () => local.readReservation(id));

export const releaseReservation = (id: string) =>
  either(
    () => request<{ released: boolean }>(`/reservations/${id}`, { method: "DELETE" }),
    () => local.releaseReservation(id),
  );

// --------------------------------------------------------------------------- #
// Checkout & tracking
// --------------------------------------------------------------------------- #
export interface PlaceOrderInput {
  customer: Customer;
  lines: Parameters<typeof local.checkout>[0]["lines"];
  coupon_code: string;
  payment_method: "upi" | "cod";
  reservation_id: string;
  utr: string;
  idempotency_key: string;
  simulate_payment: boolean;
}

export const placeOrder = (input: PlaceOrderInput) =>
  either(
    () =>
      request<OrderCreated>("/orders", {
        method: "POST",
        headers: { "X-Idempotency-Key": input.idempotency_key },
        body: JSON.stringify({
          customer: input.customer,
          lines: input.lines,
          coupon_code: input.coupon_code,
          payment_method: input.payment_method,
          reservation_id: input.reservation_id,
          utr: input.utr,
          simulate_payment: input.simulate_payment,
        }),
      }),
    () => local.checkout(input),
  );

export const getOrder = (id: string) => either(() => request<Order>(`/orders/${id}`), () => local.getOrder(id));
export const trackOrder = (id: string) =>
  either(() => request<Tracking>(`/orders/${id}/track`), () => local.trackOrder(id));
export const submitUtr = (id: string, utr: string) =>
  either(
    () => request<Order>(`/orders/${id}/utr`, { query: { utr }, method: "POST" }),
    () => local.submitUtr(id, utr),
  );

export const verifyPreview = (id: string, token: string) =>
  either(
    () => request<VerifyPreview>(`/orders/${id}/verify-preview`, { query: { token } }),
    () => local.verifyPreview(id, token),
  );

export const verifyAction = (id: string, token: string, decision: "confirm" | "reject", reason = "") =>
  either(
    () =>
      request<VerifyActionResponse>(`/orders/${id}/verify-action`, {
        method: "POST",
        query: { token },
        body: JSON.stringify({ decision, reason }),
      }),
    () => local.verifyAction(id, token, decision, reason),
  );

// --------------------------------------------------------------------------- #
// Live SSE — EventSource against FastAPI, EventTarget against the mirror
// --------------------------------------------------------------------------- #
export function subscribeToOrder(orderId: string, onEvent: (event: string, data: Record<string, unknown>) => void) {
  if (mode === "remote" && typeof EventSource !== "undefined") {
    const source = new EventSource(`${BASE}/orders/${orderId}/stream`);
    const handle = (name: string) => (event: MessageEvent) => {
      try {
        const parsed = JSON.parse(event.data);
        onEvent(name, parsed?.data ?? parsed);
      } catch {
        onEvent(name, {});
      }
    };
    source.addEventListener("snapshot", handle("snapshot"));
    source.addEventListener("order_status", handle("order_status"));
    source.addEventListener("verification", handle("verification"));
    source.addEventListener("utr_submitted", handle("utr_submitted"));
    source.addEventListener("reservation_expired", handle("reservation_expired"));
    source.onerror = () => onEvent("connection_error", {});
    return () => source.close();
  }
  return local.subscribe(orderId, (payload) => {
    const detail = payload as { event?: string; data?: Record<string, unknown> };
    if (detail?.event) onEvent(detail.event, detail.data ?? {});
  });
}

// --------------------------------------------------------------------------- #
// Admin
// --------------------------------------------------------------------------- #
export const adminLogin = async (password: string, role: "owner" | "developer_admin" = "owner") => {
  if (mode === "remote") {
    try {
      const session = await request<{ token: string }>("/admin/login", {
        method: "POST",
        body: JSON.stringify({ password, role }),
      });
      adminToken = session.token;
      return session;
    } catch (error) {
      if (error instanceof ApiError && error.code === 401) throw error;
      mode = "local";
    }
  }
  const token = local.adminLogin(password);
  adminToken = token;
  return { token, token_type: "bearer", expires_in: 43200, mode: "demo" as const };
};

export const clearAdminToken = () => {
  adminToken = "";
};

export const adminOrders = (status = "") =>
  either(
    () => request<Order[]>("/admin/orders", { query: { status } }),
    () => local.listOrders().filter((o) => !status || o.status === status),
  );

export const adminStats = () => either(() => request<Stats>("/admin/stats"), () => local.adminStats());

export const adminSetStatus = (id: string, status: OrderStatusCode, note = "", courier = "") =>
  either(
    () =>
      request<Order>(`/admin/orders/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, note, courier }),
      }),
    () => local.adminSetStatus(id, status, note, courier),
  );

export const adminNotifications = (orderId = "", audience = "") =>
  either(
    () => request<NotificationLog[]>("/admin/notifications", { query: { order_id: orderId, audience } }),
    () => local.adminNotifications(orderId, audience),
  );

export const adminReservations = () =>
  either(() => request<ReturnType<typeof local.adminReservations>>("/admin/reservations"), () => local.adminReservations());

export const adminMaintenance = () =>
  either(() => request<CommissionDashboard>("/admin/maintenance"), () => local.adminMaintenance());

export const adminUpdateMaintenance = (payload: { maintenance_fee_per_order?: number; maintenance_mode?: boolean }) =>
  either(
    () => request<CommissionDashboard["settings"]>("/admin/maintenance/settings", { method: "PATCH", body: JSON.stringify(payload) }),
    () => local.adminUpdateMaintenance(payload),
  );

export const adminSettleCommission = (id: number, settlement_utr = "") =>
  either(
    () => request<CommissionDashboard>(`/admin/maintenance/ledger/${id}/settle`, { method: "PATCH", body: JSON.stringify({ settlement_utr }) }),
    () => local.adminSettleCommission(id, settlement_utr),
  );

export const adminResendAlert = (id: string) =>
  either(
    () => request<{ verify_url: string; deep_link: string }>(`/admin/orders/${id}/resend-alert`, { method: "POST" }),
    () => local.adminResendAlert(id),
  );

export const adminPatchProduct = (id: string, patch: Partial<Product>) =>
  either(
    () => request<Product>(`/admin/products/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
    () => local.adminUpdateProduct(id, patch),
  );

export const demoSeedOrders = () => local.demoSeedOrders();
export { ApiError };

// --------------------------------------------------------------------------- //
// Editorial campaign content + handloom configurator
// --------------------------------------------------------------------------- //
export async function getEditorial(): Promise<Editorial | null> {
  return either(() => request<Editorial>("/editorial"), () => local.editorial());
}

export async function getWeaveParts(): Promise<WeavePart[]> {
  return either(() => request<WeavePart[]>("/weave/parts"), () => local.weaveParts());
}

export async function quoteWeave(
  body: string,
  border: string,
  pallu: string,
  fallPico = false,
): Promise<WeaveQuote> {
  return either(
    () =>
      request<WeaveQuote>("/weave/quote", {
        method: "POST",
        body: JSON.stringify({ body, border, pallu, fall_pico: fallPico }),
      }),
    () => local.quoteWeave(body, border, pallu, fallPico),
  );
}

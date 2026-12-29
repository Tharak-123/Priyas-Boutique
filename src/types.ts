/** Shared contracts — mirrors backend/app/schemas.py field for field. */

export type Category =
  | "Sarees"
  | "Lehengas"
  | "Pattu Sarees"
  | "Banaras Sarees"
  | "Pattu Dresses";

export type OrderStatusCode =
  | "PLACED"
  | "PAYMENT_CONFIRMED"
  | "PACKED"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "PAYMENT_REJECTED"
  | "CANCELLED";

export interface Variant {
  name: string;
  hex: string;
  image?: string;
}

export interface Product {
  id: string;
  name: string;
  category: Category;
  sub_category: string;
  price: number;
  mrp: number;
  discount_pct: number;
  fabric: string;
  color_name: string;
  color_hex: string;
  variants: Variant[];
  sizes: string[];
  images: string[];
  /** Canonical primary asset and complete gallery; derived from images at the boundary. */
  image?: string;
  gallery?: string[];
  weave_macro_image: string;
  occasion: string;
  description: string;
  care: string;
  style_note: string;
  tags: string[];
  rating: number;
  reviews: number;
  stock: number;
  available_stock: number;
  includes_blouse_piece: boolean;
  fall_pico_available: boolean;
  custom_stitching_available: boolean;
  is_featured: boolean;
  is_new: boolean;
}

export interface Measurements {
  bust?: number;
  waist?: number;
  hip?: number;
  length?: number;
}


export interface CartLine {
  key: string;
  product_id: string;
  size: string;
  qty: number;
  variant?: string;
  customization: Customization;
}

export interface Coupon {
  code: string;
  kind: "flat" | "pct";
  value: number;
  min_order: number;
  label: string;
  discount?: number;
}

export interface Totals {
  subtotal: number;
  addons: number;
  gst: number;
  shipping: number;
  discount: number;
  maintenance_fee: number;
  total: number;
  count: number;
  coupon_code: string;
}

export interface Customer {
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  notes: string;
}

export interface OrderItem {
  product_id: string;
  name: string;
  category: string;
  size: string;
  qty: number;
  unit_price: number;
  line_total: number;
  image: string;
  customization: Customization;
}

export interface OrderEvent {
  previous_status: string;
  new_status: OrderStatusCode | "";
  actor: string;
  note: string;
  created_at: string;
}

export interface Order {
  id: string;
  short_code: string;
  status: OrderStatusCode;
  track_index: number;
  payment_method: "upi" | "cod";
  payment_status: "pending" | "verified" | "rejected";
  utr: string;
  txn_ref: string;
  courier: string;
  coupon_code: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  notes: string;
  subtotal: number;
  addons: number;
  gst: number;
  shipping: number;
  discount: number;
  maintenance_fee: number;
  total: number;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
  events: OrderEvent[];
}

export interface OrderCreated {
  order: Order;
  upi_link: string;
  upi_amount: number;
  verification_code: string;
  verify_url: string;
  tracking_url: string;
  owner_whatsapp_url: string;
  customer_whatsapp_url: string;
  reservation_id: string;
  reservation_expires_at: string;
  notification_mode: string;
}

export interface Reservation {
  reservation_id: string;
  expires_at: string;
  seconds_left: number;
  subtotal: number;
  addons: number;
  gst: number;
  shipping: number;
  discount: number;
  maintenance_fee: number;
  total: number;
  lines: Array<Record<string, unknown>>;
  upi_link: string;
  released?: boolean;
}

export interface TrackStep {
  status: OrderStatusCode;
  state: "done" | "current" | "upcoming" | "blocked";
  at: string | null;
}

export interface Tracking {
  order_id: string;
  status: OrderStatusCode;
  track_index: number;
  steps: TrackStep[];
  events: OrderEvent[];
  items: OrderItem[];
  total: number;
  customer_name: string;
  courier: string;
  reservation: {
    reservation_id: string;
    seconds_left: number;
    expires_at: string;
    released: boolean;
    completed: boolean;
  } | null;
}

export interface VerifyPreview {
  order_id: string;
  token_valid: boolean;
  reason: string;
  expires_at: string | null;
  already_used: boolean;
  single_use: boolean;
  customer_name: string;
  customer_phone: string;
  city: string;
  pincode: string;
  amount_expected: number;
  utr: string;
  items: OrderItem[];
  order_status: OrderStatusCode;
  payment_status: string;
  owner_whatsapp_url: string;
}

export interface VerifyActionResponse {
  order_id: string;
  decision: "confirm" | "reject";
  order_status: OrderStatusCode;
  payment_status: string;
  message: string;
  customer_whatsapp_url: string;
  events: OrderEvent[];
}

export interface Stats {
  total_orders: number;
  revenue: number;
  pending_verifications: number;
  active_orders: number;
  active_reservations: number;
  low_stock: Array<{ id: string; name: string; stock: number; category: string }>;
  units_by_category: Array<{ category: string; units: number }>;
  whatsapp_mode: "live" | "demo";
}

export interface CommissionLedgerRow {
  id: number;
  order_id: string;
  amount: number;
  payment_status: "pending" | "settled";
  settlement_utr: string;
  created_at: string;
  settled_at: string | null;
}

export interface CommissionDashboard {
  total_orders: number;
  total_commission: number;
  pending_dues: number;
  settled_amount: number;
  ledger: CommissionLedgerRow[];
  settings: { maintenance_fee_per_order: number; maintenance_mode: boolean };
}

export interface NotificationLog {
  id: number;
  order_id: string;
  audience: "owner" | "customer";
  template: string;
  to_number: string;
  message: string;
  deep_link: string;
  mode: "live" | "demo";
  status: string;
  created_at: string;
}

export interface Facets {
  categories: Array<{ name: string; count: number }>;
  fabrics: Array<{ name: string; count: number }>;
  colors: Array<{ name: string; hex: string; count: number }>;
  occasions: Array<{ name: string; count: number }>;
  price: { min: number; max: number };
}

export interface ShopConfig {
  merchant_name: string;
  merchant_upi_id: string;
  owner_whatsapp_number: string;
  gst_rate: number;
  free_shipping_above: number;
  flat_shipping: number;
  fall_pico_charge: number;
  maintenance_fee_per_order: number;
  maintenance_mode: boolean;
  reservation_ttl: number;
  bespoke_sku: string;
  store_city?: string;
  store_state?: string;
  store_address?: string;
  store_phone?: string;
  store_hours?: string;
  store_location_label?: string;
  categories: Category[];
  whatsapp_mode: "live" | "demo";
}

export interface Health {
  status: string;
  app: string;
  app_env: string;
  database: string;
  db_backend: string;
  whatsapp_mode: string;
  merchant_upi_id: string;
  version: string;
  server_time: string;
  latency_ms: number;
}


// --------------------------------------------------------------------------- //
// Handloom configurator + editorial campaign content
// --------------------------------------------------------------------------- #
export interface WeavePart {
  id: string;
  kind: "body" | "border" | "pallu";
  name: string;
  fabric: string;
  hex: string;
  hex_secondary: string;
  price: number;
  weight_gsm: number;
  loom_days: number;
  image: string;
  blurb: string;
}

export interface WeaveQuote {
  sku: string;
  body: WeavePart;
  border: WeavePart;
  pallu: WeavePart;
  unit_price: number;
  addons: number;
  gst: number;
  line_total: number;
  weight_gsm: number;
  loom_days: number;
  label: string;
}

export interface Mood {
  key: string;
  label: string;
  title: string;
  caption: string;
  product_id: string;
  image: string;
  hex: string;
}

export interface LookPiece {
  key: string;
  label: string;
  detail: string;
  price: number;
  image: string;
  included_in_hero?: boolean;
  product_id?: string;
}

export interface StylingLook {
  key: string;
  name: string;
  caption: string;
  hero_product_id: string;
  hero_image: string;
  backdrop: string;
  pieces: LookPiece[];
}

export interface Reel {
  key: string;
  title: string;
  caption: string;
  poster: string;
  clip: string;
  duration: string;
  product_id: string;
  hue: string;
  number?: string;
  fabric?: string;
  location?: string;
}

export interface BridalSlide {
  key: string;
  name: string;
  /** e.g. "Pure mulberry silk · 5-inch korvai pallu" */
  fabric: string;
  product_id: string;
  image: string;
  glow: string;
  discount?: string | null;
}

export interface FilmFrame {
  product_id: string;
  label: string;
  frame: string;
}

export interface StoreInfo {
  city: string;
  state: string;
  label: string;
  address: string;
  phone: string;
  hours: string;
  maps_query: string;
  wafer: string;
}

export interface StyledLook {
  key: string;
  name: string;
  hero_product_id: string;
  blouse_product_id: string;
  blouse_price: number;
  image: string;
  hue: string;
  companions: LookPiece[];
}

export interface SilkCard {
  key: string;
  name: string;
  product_id: string;
  color: string;
  model: string;
  note: string;
}

export interface RackFilter {
  key: string;
  label: string;
  product_ids: string[];
}

export interface MuseFilm {
  title: string;
  poster: string;
  poster_landscape: string;
  clip: string;
  caption: string;
  location: string;
  side_column_left: string[];
  side_column_right: string[];
}

export interface EditorialReel extends Reel {
  number: string;
  fabric: string;
  location: string;
}

export interface Editorial {
  store: StoreInfo;
  hero: {
    image: string;
    fallback_images: string[];
    headline: string;
    location: string;
    ticker: string[];
  };
  moods: Mood[];
  moods_tagline: string;
  looks: StyledLook[];
  pick_a_silk: SilkCard[];
  rail: string[];
  rack_filters: RackFilter[];
  rack_captions: { explore: string; showcase: string; location: string };
  muse_film: MuseFilm;
  reels: EditorialReel[];
  bridal: BridalSlide[];
  weave: { loom_image: string; default: { body: string; border: string; pallu: string } };
  macros: Record<string, string>;
}

/** Cart line customisation gains the loom selection. */
export interface Customization {
  fall_pico?: boolean;
  blouse_piece?: boolean;
  measurements?: Measurements | null;
  stitching_notes?: string;
  gift_wrap?: boolean;
  weave?: { body: string; border: string; pallu: string };
}

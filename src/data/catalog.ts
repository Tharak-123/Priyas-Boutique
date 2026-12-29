import fixture from "./fixture.json";
import type {
  Category,
  Coupon,
  Editorial,
  Product,
  ShopConfig,
  Variant,
  WeavePart,
} from "@/types";

/**
 * The catalog fixture is exported straight out of `backend/seed.py`
 * (`python seed.py --export ../src/data/products.json`), so the offline
 * storefront and the FastAPI service can never drift apart.
 */

export const CATEGORIES: Category[] = [
  "Sarees",
  "Lehengas",
  "Pattu Sarees",
  "Banaras Sarees",
  "Pattu Dresses",
];

export const CATEGORY_META: Record<
  Category,
  { blurb: string; weave: string; accent: string; from: number; image: string }
> = {
  Sarees: {
    blurb: "Organza, georgette & designer party drapes",
    weave: "Fluid, lightweight, everyday-festive",
    accent: "#8B1522",
    from: 3190,
    image: "https://images.pexels.com/photos/6842791/pexels-photo-6842791.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1200",
  },
  Lehengas: {
    blurb: "Bridal zardozi, mirror-work & pastel florals",
    weave: "Structured flares, hand aari work",
    accent: "#6B0F1A",
    from: 12990,
    image: "https://images.pexels.com/photos/16328174/pexels-photo-16328174.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1200",
  },
  "Pattu Sarees": {
    blurb: "Kanjivaram, Gadwal & temple-border pure silk",
    weave: "21 days on the pit loom",
    accent: "#D4AF37",
    from: 9990,
    image: "https://images.pexels.com/photos/17152210/pexels-photo-17152210.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1200",
  },
  "Banaras Sarees": {
    blurb: "Katan, kadhuan brocade & tissue weaves",
    weave: "Madanpura jacquard cards",
    accent: "#A8841C",
    from: 8490,
    image: "https://images.pexels.com/photos/12992077/pexels-photo-12992077.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1200",
  },
  "Pattu Dresses": {
    blurb: "Langa voni, pavadai sets & silk anarkalis",
    weave: "Growing-girl heirlooms",
    accent: "#8F1F3F",
    from: 4290,
    image: "https://images.pexels.com/photos/34091727/pexels-photo-34091727.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1200",
  },
};

interface RawProduct extends Omit<Product, "variants" | "category"> {
  category: Category;
  variants: Variant[];
}

/** Keep identity and media together so no component can pair names and images by index. */
export function normalizeProduct(raw: Product): Product {
  const gallery = [...new Set([...(raw.images ?? []), raw.weave_macro_image].filter(Boolean))];
  return {
    ...raw,
    images: gallery,
    image: gallery[0] ?? "",
    gallery,
  };
}

export const SEED_PRODUCTS = (fixture.products as unknown as RawProduct[]).map((product) =>
  normalizeProduct(product as unknown as Product),
);
export const WEAVE_PARTS = fixture.weave_parts as unknown as WeavePart[];
export const EDITORIAL = fixture.editorial as unknown as Editorial;

/** Cheapest / richest legitimate loom build — used as the configurator bounds. */
export const WEAVE_RANGE = (() => {
  const prices = (k: WeavePart["kind"]) => WEAVE_PARTS.filter((w) => w.kind === k).map((w) => w.price);
  const lo = (a: number[]) => a.reduce((m, v) => (v < m ? v : m), Infinity);
  const hi = (a: number[]) => a.reduce((m, v) => (v > m ? v : m), 0);
  return {
    min: lo(prices("body")) + lo(prices("border")) + lo(prices("pallu")),
    max: hi(prices("body")) + hi(prices("border")) + hi(prices("pallu")),
  };
})();
export const SEED_COUPONS = fixture.coupons as Coupon[];
export const MACRO_IMAGES = fixture.macros as Record<string, string>;

export const FALLBACK_PRODUCT: Product = {
  ...(SEED_PRODUCTS[0] as unknown as Product),
};

/** Deterministic woven-gradient poster so a dead photo URL never shows a broken icon. */
export function posterFor(product: Pick<Product, "color_hex" | "name" | "id">): string {
  const hueSeed = [...product.id].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return `linear-gradient(140deg, ${product.color_hex} 0%, ${product.color_hex} 38%, rgba(212,175,55,0.85) 52%, ${product.color_hex} 66%, rgba(0,0,0,0.45) 100%) #${(hueSeed % 9) + 3}${(hueSeed % 7) + 2}f}`;
}

export const PALETTE = {
  crimson: "#6B0F1A",
  crimson2: "#8B1522",
  ivory: "#FAF6F0",
  obsidian: "#141010",
  gold: "#D4AF37",
  goldSoft: "#F4E3B8",
  rose: "#B76E79",
} as const;

export const BESPOKE_SKU = "PB-WOV-001";

export const CONFIG: ShopConfig = {
  merchant_name: "Priya's Boutique",
  merchant_upi_id: "priyasboutique@upi",
  owner_whatsapp_number: "918309355542",
  gst_rate: 0.05,
  free_shipping_above: 2500,
  flat_shipping: 99,
  fall_pico_charge: 250,
  maintenance_fee_per_order: 12,
  maintenance_mode: false,
  reservation_ttl: 600,
  bespoke_sku: BESPOKE_SKU,
  categories: CATEGORIES,
  whatsapp_mode: "demo",
};

export const DEVELOPER = {
  name: "Tharaka Durga Reddy Mopuri",
  initials: "TB",
  role: "Full Stack Developer",
  phone: "+918309355542",
  phoneDisplay: "+91 83093 55542",
  whatsappUrl: "https://wa.me/918309355542",
  email: "tharakadurgareddymopuru@gmail.com",
  linkedin: "https://www.linkedin.com/in/tharaka-durga-reddy-mopuri-218296286",
  instagram: "https://www.instagram.com/tharaka_durga_",
  github: "https://github.com/Tharak-123/Priyas-Boutique",
  summary:
    "Built Priya's Boutique end to end — a FastAPI + SQLAlchemy service with reservation-locked UPI checkout, HMAC single-use one-tap verification, a dual WhatsApp engine and an SSE order-tracking feed, wrapped in a heritage-showroom storefront with custom silk shaders and iOS-spring motion.",
  stack: [
    "Python FastAPI",
    "SQLAlchemy 2.0",
    "SQLite",
    "React 19",
    "Vite",
    "Tailwind CSS",
    "Three.js / R3F",
    "Framer Motion",
    "SSE",
    "WhatsApp Cloud API",
  ],
} as const;

export const inr = (value: number): string =>
  "₹" + Math.round(value).toLocaleString("en-IN", { maximumFractionDigits: 0 });

export const inrExact = (value: number): string =>
  "₹" +
  value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

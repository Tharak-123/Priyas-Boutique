import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import * as api from "@/api/client";
import { CONFIG } from "@/data/catalog";
import { flyToCart } from "@/utils/flyToCart";
import { useReducedMotion } from "@/utils/motion";
import { useApp } from "./App";
import { useWishlist } from "./Wishlist";
import type { CartLine, Coupon, Customization, Product, Reservation, Totals } from "@/types";

const KEY = "pb.cart.v3";

interface CartValue {
  lines: CartLine[];
  add: (product: Product, options: { size: string; qty: number; customization: Customization; source?: string | Element }) => void;
  setQty: (key: string, qty: number) => void;
  setCustomization: (key: string, patch: Customization) => void;
  remove: (key: string) => void;
  clear: () => void;
  totals: Totals;
  open: boolean;
  setOpen: (v: boolean) => void;
  couponCode: string;
  applyCoupon: (code: string) => Promise<boolean>;
  clearCoupon: () => void;
  couponError: string;
  reservation: Reservation | null;
  reserve: () => Promise<Reservation | null>;
  dropReservation: () => Promise<void>;
  landedAtBag: number;
}

const CartCtx = createContext<CartValue | null>(null);

const lineKey = (productId: string, size: string) => `${productId}::${size}`;

export function CartProvider({ children }: { children: ReactNode }) {
  const { products, toast, pushIsland, shopConfig } = useApp();
  const { syncStock } = useWishlist();
  const reduced = useReducedMotion();
  const [lines, setLines] = useState<CartLine[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "[]") as CartLine[];
    } catch {
      return [];
    }
  });
  const [open, setOpen] = useState(false);
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const couponCode = coupon?.code ?? "";
  const [couponError, setCouponError] = useState("");
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [landedAtBag, setLandedAtBag] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(lines));
    } catch {
      /* ignore */
    }
  }, [lines]);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const totals = useMemo<Totals>(() => {
    let subtotal = 0;
    let addons = 0;
    let count = 0;
    for (const line of lines) {
      const product = byId.get(line.product_id);
      if (!product) continue;
      subtotal += product.price * line.qty;
      if (line.customization.fall_pico && product.fall_pico_available) {
        addons += CONFIG.fall_pico_charge * line.qty;
      }
      count += line.qty;
    }
    const eligible =
      coupon && subtotal + addons >= coupon.min_order ? coupon.discount ?? 0 : 0;
    const discount = Math.min(eligible, subtotal + addons);
    const taxable = Math.max(0, subtotal + addons - discount);
    const gst = +(taxable * CONFIG.gst_rate).toFixed(2);
    const shipping = taxable === 0 || taxable >= CONFIG.free_shipping_above ? 0 : CONFIG.flat_shipping;
    const maintenance_fee = lines.length ? shopConfig.maintenance_fee_per_order : 0;
    return {
      subtotal: +subtotal.toFixed(2),
      addons: +addons.toFixed(2),
      gst,
      shipping,
      discount,
      maintenance_fee,
      total: +(taxable + gst + shipping + maintenance_fee).toFixed(2),
      count,
      coupon_code: discount > 0 ? couponCode : "",
    };
  }, [lines, byId, coupon, couponCode, reservation, shopConfig.maintenance_fee_per_order]);

  const add = useCallback<CartValue["add"]>(
    (product, { size, qty, customization, source }) => {
      const key = lineKey(product.id, size);
      setLines((prev) => {
        const existing = prev.find((l) => l.key === key);
        if (existing) {
          return prev.map((l) =>
            l.key === key ? { ...l, qty: Math.min(l.qty + qty, product.stock || 20), customization } : l,
          );
        }
        return [...prev, { key, product_id: product.id, size, qty, customization }];
      });
      if (source) {
        flyToCart({
          source,
          reducedMotion: reduced,
          onLand: () => setLandedAtBag(Date.now()),
        });
      } else {
        setLandedAtBag(Date.now());
      }
      const extras = [
        customization.fall_pico ? "fall & pico" : "",
        customization.measurements ? "custom stitching" : "",
        customization.gift_wrap ? "gift wrap" : "",
      ].filter(Boolean);
      toast({
        tone: "success",
        title: "Added to bag",
        message: `${product.name} · ${size}${extras.length ? ` · ${extras.join(", ")}` : ""}`,
      });
      pushIsland({
        title: `${product.name}`,
        detail: `${size} · ₹${(product.price * qty).toLocaleString("en-IN")}${extras.length ? ` · ${extras.join(" + ")}` : ""}`,
        tone: "gold",
      });
      syncStock();
    },
    [reduced, toast, pushIsland, syncStock],
  );

  const setQty = useCallback((key: string, qty: number) => {
    setLines((prev) =>
      qty <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, qty } : l)),
    );
    setReservation(null);
  }, []);

  const setCustomization = useCallback((key: string, patch: Customization) => {
    setLines((prev) =>
      prev.map((l) => (l.key === key ? { ...l, customization: { ...l.customization, ...patch } } : l)),
    );
    setReservation(null);
  }, []);

  const remove = useCallback(
    (key: string) => {
      setLines((prev) => prev.filter((l) => l.key !== key));
      setReservation(null);
      toast({ tone: "info", title: "Removed from bag" });
    },
    [toast],
  );

  const clear = useCallback(() => {
    setLines([]);
    setCoupon(null);
    setReservation(null);
  }, []);

  const applyCoupon = useCallback(
    async (code: string) => {
      try {
        const next = await api.validateCoupon(code, totals.subtotal + totals.addons);
        setCoupon(next);
        setCouponError("");
        toast({
          tone: "success",
          title: `${next.code} applied`,
          message: `−₹${next.discount?.toLocaleString("en-IN")}`,
        });
        // Coupons are priced server-side, so re-quote any live hold.
        if (reservation) setReservation(null);
        return true;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Invalid code";
        setCouponError(message);
        setCoupon(null);
        toast({ tone: "warn", title: "Coupon not applied", message });
        return false;
      }
    },
    [totals.subtotal, totals.addons, toast, reservation],
  );

  const clearCoupon = useCallback(() => {
    setCoupon(null);
    setCouponError("");
    setReservation(null);
  }, []);

  const reserve = useCallback(async () => {
    if (!lines.length) {
      toast({ tone: "warn", title: "Your bag is empty" });
      return null;
    }
    try {
      const created = await api.createReservation(
        lines.map(({ key: _key, ...rest }) => rest),
        couponCode,
      );
      setReservation(created);
      pushIsland({
        title: "Stock held for 10:00",
        detail: `₹${created.total.toLocaleString("en-IN")} · complete the UPI payment to lock it in`,
        tone: "gold",
      });
      return created;
    } catch (error) {
      toast({
        tone: "warn",
        title: "Could not hold this stock",
        message: error instanceof Error ? error.message : "Try again",
      });
      return null;
    }
  }, [lines, couponCode, toast, pushIsland]);

  const dropReservation = useCallback(async () => {
    if (!reservation) return;
    await api.releaseReservation(reservation.reservation_id).catch(() => null);
    setReservation(null);
    toast({ tone: "info", title: "Stock hold released" });
  }, [reservation, toast]);

  const value = useMemo<CartValue>(
    () => ({
      lines,
      add,
      setQty,
      setCustomization,
      remove,
      clear,
      totals,
      open,
      setOpen,
      couponCode,
      applyCoupon,
      clearCoupon,
      couponError,
      reservation,
      reserve,
      dropReservation,
      landedAtBag,
    }),
    [
      lines,
      add,
      setQty,
      setCustomization,
      remove,
      clear,
      totals,
      open,
      couponCode,
      applyCoupon,
      clearCoupon,
      couponError,
      reservation,
      reserve,
      dropReservation,
      landedAtBag,
    ],
  );

  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

export function useCart(): CartValue {
  const ctx = useContext(CartCtx);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}

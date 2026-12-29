import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import {
  BadgeCheck,
  Clock,
  Copy,
  Lock,
  ShieldCheck,
  Smartphone,
  Truck,
  Wallet,
  ArrowRight,
} from "lucide-react";
import { cn } from "@/utils/cn";
import { CONFIG, inr } from "@/data/catalog";
import { spring } from "@/utils/motion";
import * as api from "@/api/client";
import { useApp } from "@/context/App";
import { useCart } from "@/context/Cart";
import type { Customer, Reservation } from "@/types";

/**
 * Safe checkout: 10-minute reservation → UPI QR + intent → UTR capture →
 * idempotent order submit.
 *
 * The hold is taken the moment the shopper lands on the payment step, so the
 * countdown they watch is the same window the backend enforces. Submitting twice
 * on a slow network replays the first response instead of creating a second order.
 */

const EMPTY: Customer = { name: "", phone: "", email: "", address: "", city: "Proddatur", state: "Andhra Pradesh", pincode: "", notes: "" };

export function Checkout() {
  const { lines, totals, couponCode, reservation, reserve, dropReservation, clear, setOpen } = useCart();
  const { products, navigate, toast, pushIsland, addOrder, setLastOrder } = useApp();
  const [customer, setCustomer] = useState<Customer>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Customer, string>>>({});
  const [method, setMethod] = useState<"upi" | "cod">("upi");
  const [utr, setUtr] = useState("");
  const [simulate, setSimulate] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [held, setHeld] = useState<Reservation | null>(reservation);
  const timer = useRef<number | undefined>(undefined);
  const idempotencyKey = useMemo(() => `PBX${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 7).toUpperCase()}`, []);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  // Take the hold once on entry; release it if the shopper walks away.
  useEffect(() => {
    let cancelled = false;
    if (!reservation) {
      void (async () => {
        const created = await reserve();
        if (!cancelled && created) setHeld(created);
      })();
    } else {
      setHeld(reservation);
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!held) return;
    const deadline = +new Date(held.expires_at);
    const tick = () => {
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setSeconds(left);
      if (left === 0) {
        window.clearInterval(timer.current);
        toast({ tone: "warn", title: "Stock hold expired", message: "Reserve again to continue" });
      }
    };
    tick();
    timer.current = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer.current);
  }, [held, toast]);

  useEffect(() => () => window.clearInterval(timer.current), []);

  const again = useCallback(async () => {
    const created = await reserve();
    setHeld(created);
    if (created) toast({ tone: "success", title: "Stock re-held for 10:00" });
  }, [reserve, toast]);

  if (lines.length === 0) {
    return (
      <div className="mx-auto grid max-w-md place-items-center px-4 py-28 text-center">
        <Wallet className="mb-3 h-12 w-12 text-gold/60" strokeWidth={1.2} />
        <h1 className="font-display text-[30px] ink">Your bag is empty</h1>
        <p className="mt-2 text-[13.5px] leading-relaxed ink-2">
          Nothing to check out yet. Add a drape and the studio will hold it for ten minutes while you pay.
        </p>
        <button onClick={() => navigate({ name: "storefront" })} className="mt-6 rounded-full bg-maroon px-7 py-3 text-[13px] font-semibold text-ivory dark:bg-gold dark:text-obsidian">
          Browse the collections
        </button>
      </div>
    );
  }

  const set = (key: keyof Customer, value: string) => {
    setCustomer((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = () => {
    const next: Partial<Record<keyof Customer, string>> = {};
    if (customer.name.trim().length < 3) next.name = "Full name, please";
    if (!/^(\+91)?[6-9]\d{9}$/.test(customer.phone.replace(/\s/g, ""))) next.phone = "10-digit Indian WhatsApp number";
    if (customer.email && !/^\S+@\S+\.\S+$/.test(customer.email)) next.email = "Check the email format";
    if (customer.address.trim().length < 10) next.address = "House/flat and street are needed";
    if (customer.city.trim().length < 2) next.city = "City is required";
    if (!/^[1-9]\d{5}$/.test(customer.pincode)) next.pincode = "6-digit PIN code";
    if (method === "upi" && utr.trim() && !/^[A-Z0-9]{6,22}$/i.test(utr.trim())) next.pincode = undefined;
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    if (!validate()) {
      toast({ tone: "warn", title: "Check the highlighted fields" });
      return;
    }
    if (method === "upi" && !utr.trim() && !simulate) {
      toast({ tone: "warn", title: "UTR needed", message: "Paste the UPI reference, or switch on demo payment" });
      return;
    }
    if (!held || seconds === 0) {
      const created = await reserve();
      if (!created) return;
      setHeld(created);
    }

    setSubmitting(true);
    try {
      const created = await api.placeOrder({
        customer,
        lines: lines.map(({ key: _key, ...rest }) => rest),
        coupon_code: couponCode,
        payment_method: method,
        reservation_id: held?.reservation_id ?? "",
        utr: utr.trim().toUpperCase(),
        idempotency_key: idempotencyKey,
        simulate_payment: method === "upi" && simulate,
      });
      addOrder(created.order);
      setLastOrder(created.order);
      localStorage.setItem("pb.lastOrder", created.order.id);
      clear();
      pushIsland({
        title: `Order ${created.order.id}`,
        detail:
          method === "cod"
            ? "Cash on delivery placed — owner notified"
            : simulate
              ? "Payment confirmed — now at the stitching bench"
              : `Awaiting owner verification · ₹${created.order.total.toLocaleString("en-IN")}`,
        tone: method === "cod" || simulate ? "emerald" : "gold",
        href: `#/track/${created.order.id}`,
      });
      navigate({ name: "success", orderId: created.order.id });
    } catch (error) {
      toast({
        tone: "warn",
        title: "Checkout blocked",
        message: error instanceof Error ? error.message : "Something went wrong",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const amount = totals.total;
  const upiLink = held?.upi_link ?? `upi://pay?pa=${CONFIG.merchant_upi_id}&pn=Priya's%20Boutique&am=${amount.toFixed(2)}&cu=INR&tr=${idempotencyKey}`;
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  const holdRatio = Math.max(0, Math.min(1, seconds / CONFIG.reservation_ttl));

  const field = (key: keyof Customer, label: string, placeholder: string, extra = "", type = "text") => (
    <label className={cn("block", extra)}>
      <span className="eyebrow mb-1.5 block ink-2">{label}</span>
      <input
        type={type}
        inputMode={type === "tel" || key === "pincode" ? "numeric" : "text"}
        value={customer[key]}
        onChange={(e) => set(key, e.target.value)}
        placeholder={placeholder}
        className={cn(
          "w-full rounded-2xl border bg-surface px-3.5 py-3 text-[14px] ink outline-none transition-colors placeholder:opacity-55 focus:border-maroon dark:focus:border-gold",
          errors[key] ? "border-rose" : "hairline",
        )}
      />
      {errors[key] && <span className="mt-1 block text-[11.5px] text-rose">{errors[key]}</span>}
    </label>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <nav className="mb-8 flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] ink-2">
        <button onClick={() => setOpen(true)} className="hover:ink">Bag</button>
        <span className="opacity-40">→</span>
        <span className="text-maroon dark:text-gold">Payment</span>
        <span className="opacity-40">→</span>
        <span className="opacity-55">Track</span>
      </nav>

      <h1 className="font-display text-[38px] leading-tight ink">Secure checkout</h1>
      <p className="mt-1.5 text-[13.5px] ink-2">
        Stock is held while you pay. Nothing ships until Priya verifies the UTR by hand.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.25fr_0.9fr]">
        <div className="space-y-6">
          {/* ---------------------------------------------------- delivery */}
          <section className="rounded-3xl border hairline bg-surface p-5 shadow-ambient sm:p-6">
            <h2 className="mb-4 font-display text-[22px] ink">Where should it go?</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {field("name", "Full name", "Lakshmi Raghavan")}
              {field("phone", "WhatsApp number", "98765 43210", "", "tel")}
              {field("email", "Email (optional)", "you@example.com", "sm:col-span-2", "email")}
              {field("address", "Flat, house no. & street", "Flat 3B, 24 Lake View Road", "sm:col-span-2")}
              {field("city", "City", "Proddatur")}
              {field("state", "State", "Andhra Pradesh")}
              {field("pincode", "PIN code", "600017")}
              <label className="block sm:col-span-2">
                <span className="eyebrow mb-1.5 block ink-2">Note for the tailor (optional)</span>
                <textarea
                  rows={3}
                  value={customer.notes}
                  onChange={(e) => set("notes", e.target.value)}
                  placeholder="Fall & pico, blouse depth, gift message…"
                  className="w-full rounded-2xl border hairline bg-surface px-3.5 py-3 text-[14px] ink outline-none focus:border-maroon dark:focus:border-gold"
                />
              </label>
            </div>
          </section>

          {/* ------------------------------------------------------- method */}
          <section className="rounded-3xl border hairline bg-surface p-5 shadow-ambient sm:p-6">
            <h2 className="mb-4 font-display text-[22px] ink">Payment</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {([["upi", "UPI · GPay · PhonePe · Paytm", "Scan the QR or tap Pay on mobile", Smartphone], ["cod", "Cash on delivery", "₹0 extra inside Andhra Pradesh", Truck]] as const).map(([value, title, sub, Icon]) => (
                <button
                  key={value}
                  onClick={() => setMethod(value)}
                  className={cn(
                    "flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors",
                    method === value ? "border-maroon bg-maroon/5 dark:border-gold dark:bg-gold/10" : "hairline hover:border-maroon/40",
                  )}
                >
                  <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full", method === value ? "bg-maroon text-ivory dark:bg-gold dark:text-obsidian" : "bg-black/5 ink-2 dark:bg-white/10")}>
                    <Icon className="h-4 w-4" strokeWidth={1.7} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold ink">{title}</span>
                    <span className="block text-[12px] ink-2">{sub}</span>
                  </span>
                </button>
              ))}
            </div>

            {method === "upi" && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={spring.sheet} className="mt-5 grid gap-5 rounded-2xl border hairline bg-surface-2 p-4 sm:grid-cols-[auto_1fr]">
                <div className="mx-auto rounded-2xl bg-white p-3 shadow-ambient">
                  <QRCodeSVG value={upiLink} size={158} level="M" marginSize={2} fgColor="#3a0a18" bgColor="#ffffff" />
                  <p className="num mt-2 text-center text-[10.5px] text-[#6A0F2A]">{CONFIG.merchant_upi_id}</p>
                </div>
                <div>
                  <p className="num text-[22px] font-semibold ink">{inr(amount)}</p>
                  <p className="mt-1 text-[12.5px] leading-relaxed ink-2">
                    Pay to <span className="font-semibold ink">{CONFIG.merchant_upi_id}</span> for order reference{" "}
                    <span className="num font-mono ink">{held?.reservation_id ?? idempotencyKey}</span>.
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(CONFIG.merchant_upi_id).then(
                          () => toast({ tone: "success", title: "UPI ID copied" }),
                          () => toast({ tone: "warn", title: "Copy blocked by the browser" }),
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border hairline bg-surface px-3 py-1.5 text-[12px] ink"
                    >
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.8} /> Copy UPI ID
                    </button>
                    <a
                      href={upiLink}
                      className="inline-flex items-center gap-1.5 rounded-full bg-maroon px-3.5 py-1.5 text-[12px] font-semibold text-ivory dark:bg-gold dark:text-obsidian"
                    >
                      <Smartphone className="h-3.5 w-3.5" strokeWidth={1.9} /> Open UPI app
                    </a>
                  </div>

                  <label className="mt-4 block">
                    <span className="eyebrow mb-1.5 block ink-2">UPI reference / UTR</span>
                    <input
                      value={utr}
                      onChange={(e) => setUtr(e.target.value.toUpperCase())}
                      placeholder="e.g. UTR4471902835"
                      className="num w-full rounded-xl border hairline bg-surface px-3.5 py-2.5 font-mono text-[13.5px] ink outline-none focus:border-maroon dark:focus:border-gold"
                    />
                    <span className="mt-1 block text-[11px] ink-2">
                      Found under “Payment details” in your UPI app. One UTR can settle one order only.
                    </span>
                  </label>

                  <label className="mt-3 flex cursor-pointer items-center gap-2.5 rounded-xl border hairline bg-surface px-3 py-2.5">
                    <input type="checkbox" checked={simulate} onChange={(e) => setSimulate(e.target.checked)} className="h-4 w-4 accent-[#6A0F2A]" />
                    <BadgeCheck className="h-4 w-4 text-emerald-600" strokeWidth={1.8} />
                    <span className="text-[12.5px] ink">
                      Demo: simulate payment success
                      <span className="ml-1 ink-2">(skips manual verification)</span>
                    </span>
                  </label>
                </div>
              </motion.div>
            )}
          </section>
        </div>

        {/* -------------------------------------------------------- summary */}
        <aside className="lg:sticky lg:top-24 lg:h-fit">
          <div className="rounded-3xl border hairline bg-surface p-5 shadow-ambient">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-[20px] ink">Reservation</h2>
              <span className={cn("num inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold", seconds > 120 ? "bg-gold/18 text-gold-deep dark:text-gold" : "bg-rose/15 text-rose")}>
                <Clock className="h-3.5 w-3.5" strokeWidth={1.9} />
                {seconds > 0 ? `${mm}:${ss}` : "expired"}
              </span>
            </div>

            <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
              <motion.div
                animate={{ width: `${holdRatio * 100}%` }}
                transition={{ duration: 0.9, ease: "linear" }}
                className={cn("h-full rounded-full", holdRatio > 0.2 ? "bg-gradient-to-r from-maroon to-gold" : "bg-rose")}
              />
            </div>

            <ul className="mb-4 max-h-72 space-y-3 overflow-y-auto pr-1">
              {lines.map((line) => {
                const product = byId.get(line.product_id);
                if (!product) return null;
                const m = line.customization.measurements;
                return (
                  <li key={line.key} className="flex gap-3">
                    <img src={product.images[0]} alt="" className="h-16 w-14 shrink-0 rounded-xl object-cover" loading="lazy" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] ink">{product.name}</p>
                      <p className="num text-[11.5px] ink-2">{line.size} × {line.qty}</p>
                      {(line.customization.fall_pico || m) && (
                        <p className="mt-0.5 text-[10.5px] text-gold-deep dark:text-gold">
                          {line.customization.fall_pico ? "Fall & pico · " : ""}
                          {m && Object.values(m).some(Boolean) ? `B${m.bust ?? "–"} W${m.waist ?? "–"} H${m.hip ?? "–"} L${m.length ?? "–"}` : ""}
                        </p>
                      )}
                    </div>
                    <span className="num text-[13.5px] font-semibold ink">{inr(product.price * line.qty)}</span>
                  </li>
                );
              })}
            </ul>

            <dl className="num space-y-1.5 border-t hairline pt-3 text-[13px]">
              <Line label="Subtotal" value={inr(totals.subtotal)} />
              {totals.addons > 0 && <Line label="Finishing add-ons" value={inr(totals.addons)} />}
              {totals.discount > 0 && <Line label={`Coupon ${couponCode}`} value={`−${inr(totals.discount)}`} tone="emerald" />}
              <Line label="GST (5%)" value={inr(totals.gst)} />
              <Line label="Shipping" value={totals.shipping === 0 ? "Free" : inr(totals.shipping)} tone={totals.shipping === 0 ? "emerald" : undefined} />
              <Line label="App maintenance" value={inr(totals.maintenance_fee)} />
              <div className="flex items-baseline justify-between border-t hairline pt-2 text-[20px] font-semibold ink">
                <dt>Payable</dt><dd>{inr(totals.total)}</dd>
              </div>
            </dl>

            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={submit}
              disabled={submitting || (method === "upi" && seconds === 0 && !held)}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-maroon py-3.5 text-[13px] font-semibold uppercase tracking-[0.12em] text-ivory transition-colors hover:bg-maroon-light disabled:opacity-60 dark:bg-gold dark:text-obsidian dark:hover:bg-gold-soft"
            >
              {submitting ? "Placing…" : method === "upi" ? `Place order · ${inr(totals.total)}` : "Place COD order"}
              {!submitting && <Lock className="h-3.5 w-3.5" strokeWidth={2} />}
            </motion.button>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] ink-2">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.8} />
                Idempotency key <span className="font-mono ink">{idempotencyKey.slice(0, 10)}…</span>
              </span>
              <button
                onClick={async () => { await dropReservation(); navigate({ name: "storefront" }); }}
                className="underline underline-offset-2 hover:ink"
              >
                Release hold
              </button>
            </div>

            {seconds === 0 && held && (
              <button onClick={again} className="mt-3 w-full rounded-full border border-gold/60 py-2.5 text-[12.5px] font-semibold text-gold-deep dark:text-gold">
                Re-reserve stock (10:00)
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Line({ label, value, tone }: { label: string; value: string; tone?: "emerald" }) {
  return (
    <div className="flex justify-between">
      <dt className={cn(tone === "emerald" ? "text-emerald-700 dark:text-emerald-400" : "ink-2")}>{label}</dt>
      <dd className={cn(tone === "emerald" ? "text-emerald-700 dark:text-emerald-400" : "ink")}>{value}</dd>
    </div>
  );
}

export function OrderSuccess() {
  const { lastOrder, navigate, toast } = useApp();
  const [copied, setCopied] = useState(false);

  if (!lastOrder) {
    return (
      <div className="mx-auto grid max-w-md place-items-center px-4 py-28 text-center">
        <h1 className="font-display text-[30px] ink">No recent order</h1>
        <button onClick={() => navigate({ name: "storefront" })} className="mt-6 rounded-full bg-maroon px-7 py-3 text-[13px] font-semibold text-ivory dark:bg-gold dark:text-obsidian">
          Back to the boutique
        </button>
      </div>
    );
  }

  const order = lastOrder;
  const isDemo = order.payment_status !== "verified" && order.payment_method === "upi";

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <motion.div initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={spring.sheet} className="overflow-hidden rounded-[2rem] border hairline bg-surface shadow-lift">
        <div className="relative overflow-hidden bg-gradient-to-br from-maroon via-maroon-light to-obsidian px-6 py-10 text-center text-ivory">
          <span className="pointer-events-none absolute inset-0 weave-field opacity-15" />
          <motion.span initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...spring.bounce, delay: 0.15 }} className="relative grid h-16 w-16 place-items-center rounded-full bg-gold text-maroon mx-auto">
            <BadgeCheck className="h-8 w-8" strokeWidth={1.8} />
          </motion.span>
          <h1 className="relative mt-5 font-display text-[32px]">Thank you, {order.customer_name.split(" ")[0]}</h1>
          <p className="relative mt-2 text-[13.5px] text-ivory/80">
            Order <span className="num font-semibold text-gold">{order.id}</span>
            {order.payment_status === "verified" ? " · payment confirmed" : order.payment_method === "cod" ? " · cash on delivery" : " · awaiting owner verification"}
          </p>
          <div className="relative mt-6 inline-flex items-center gap-3 rounded-2xl border border-gold/40 bg-obsidian/30 px-5 py-3">
            <span className="eyebrow text-gold">Tracking code</span>
            <span className="num font-mono text-[20px] tracking-[0.22em] text-gold">{order.short_code}</span>
          </div>
        </div>

        <div className="p-6">
          {isDemo && (
            <p className="mb-5 rounded-2xl border border-gold/45 bg-gold/10 px-4 py-3 text-[12.5px] leading-relaxed ink-2">
              <Clock className="mr-1.5 inline h-3.5 w-3.5 text-gold-deep dark:text-gold" />
              Priya verifies UTRs by hand. Until then your stock stays held — the tracking page below updates live the moment she taps confirm on her phone.
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            {[["Amount", inr(order.total)], ["Payment", order.payment_method.toUpperCase()], ["Est. delivery", order.payment_status === "verified" ? "3–6 days" : "After verification"]].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-surface-2 px-4 py-3">
                <p className="eyebrow ink-2">{label}</p>
                <p className="num mt-0.5 text-[15px] font-semibold ink">{value}</p>
              </div>
            ))}
          </div>

          <ul className="mt-6 divide-y divide-[var(--hairline)]">
            {order.items.map((item) => (
              <li key={`${item.product_id}-${item.size}`} className="flex items-center gap-3 py-3">
                <img src={item.image} alt="" className="h-16 w-14 rounded-xl object-cover" loading="lazy" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] ink">{item.name}</p>
                  <p className="num text-[11.5px] ink-2">{item.size} · Qty {item.qty}</p>
                </div>
                <span className="num text-[14px] font-semibold ink">{inr(item.line_total)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1.5 border-t hairline pt-4 text-[13px]">
            <Line label="Subtotal" value={inr(order.subtotal)} />
            <Line label="GST" value={inr(order.gst)} />
            <Line label="Shipping" value={order.shipping ? inr(order.shipping) : "Free"} />
            <Line label="App maintenance" value={inr(order.maintenance_fee)} />
            <div className="flex justify-between border-t hairline pt-2 text-[16px] font-semibold ink"><dt>Grand total</dt><dd>{inr(order.total)}</dd></div>
          </dl>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button onClick={() => navigate({ name: "track", orderId: order.id })} className="flex items-center justify-center gap-2 rounded-full bg-maroon py-3.5 text-[13px] font-semibold text-ivory dark:bg-gold dark:text-obsidian">
              Track this order live <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </button>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(order.id).then(() => {
                  setCopied(true);
                  toast({ tone: "success", title: "Order ID copied" });
                  window.setTimeout(() => setCopied(false), 1800);
                });
              }}
              className="flex items-center justify-center gap-2 rounded-full border hairline py-3.5 text-[13px] font-semibold ink"
            >
              <Copy className="h-4 w-4" strokeWidth={1.8} />
              {copied ? "Copied" : "Copy order ID"}
            </button>
          </div>

          <p className="mt-5 text-center text-[11.5px] leading-relaxed ink-2">
            A WhatsApp confirmation was queued to +91 {order.customer_phone}. The owner alert with your UTR and a
            one-tap verification link went to the studio line.
          </p>
        </div>
      </motion.div>
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BadgeCheck,
  Bell,
  Check,
  ClipboardList,
  Clock,
  MapPin,
  PackageCheck,
  Radio,
  Truck,
} from "lucide-react";
import { cn } from "@/utils/cn";
import { inr } from "@/data/catalog";
import { spring } from "@/utils/motion";
import * as api from "@/api/client";
import { useApp } from "@/context/App";
import { useCart } from "@/context/Cart";
import type { OrderStatusCode, Tracking } from "@/types";

/**
 * Real-time tracking.
 *
 * Opens an EventSource against FastAPI (or subscribes to the in-browser mirror's
 * broadcaster when offline) and mutates the stepper in place as frames arrive —
 * no polling, no refresh. The reservation countdown and audit log update from the
 * same stream.
 */

const STEP_META: Record<OrderStatusCode, { label: string; caption: string; icon: typeof Clock }> = {
  PLACED: { label: "Order Placed", caption: "Received at the studio", icon: ClipboardList },
  PAYMENT_CONFIRMED: { label: "Payment Confirmed", caption: "UTR verified by Priya", icon: BadgeCheck },
  PACKED: { label: "Packing & Quality Check", caption: "Steamed, zari-checked, muslin-folded", icon: PackageCheck },
  OUT_FOR_DELIVERY: { label: "Out for Delivery", caption: "Handed to the courier", icon: Truck },
  DELIVERED: { label: "Delivered", caption: "Hope it feels like the loom", icon: Check },
  PAYMENT_REJECTED: { label: "Payment not verified", caption: "Reserved stock released", icon: Clock },
  CANCELLED: { label: "Cancelled", caption: "Nothing was charged", icon: Clock },
};

export function OrderTracking({ orderId }: { orderId: string }) {
  const { navigate, orders, toast, pushIsland } = useApp();
  const { setOpen } = useCart();
  const [data, setData] = useState<Tracking | null>(null);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const [pulse, setPulse] = useState(0);
  const [left, setLeft] = useState(0);

  const local = useMemo(() => orders.find((o) => o.id === orderId.toUpperCase()), [orders, orderId]);

  useEffect(() => {
    if (!orderId) return;
    let unsub: (() => void) | undefined;
    let alive = true;

    void (async () => {
      await api.ensureTransport();
      if (!alive) return;
      try {
        const first = await api.trackOrder(orderId);
        setData(first);
        setLeft(first.reservation?.seconds_left ?? 0);
        setLive(true);
        unsub = api.subscribeToOrder(orderId, (event, payload) => {
          if (!alive) return;
          if (event === "order_status" || event === "verification" || event === "snapshot") {
            void (async () => {
              const fresh = await api.trackOrder(orderId).catch(() => null);
              if (fresh) {
                setData(fresh);
                setPulse((p) => p + 1);
                pushIsland({
                  title: `${orderId} · ${STEP_META[fresh.status as OrderStatusCode]?.label ?? fresh.status}`,
                  detail: fresh.status === "PAYMENT_CONFIRMED" ? "Payment verified — onto the bench" : "Live status advanced by the studio",
                  tone: fresh.status === "PAYMENT_REJECTED" ? "rose" : "emerald",
                  progress: ((fresh.track_index + 1) / 5) * 100,
                });
              }
            })();
          }
          if (event === "utr_submitted") toast({ tone: "info", title: "UTR recorded", message: String(payload.utr ?? "") });
          if (event === "reservation_expired" || event === "reservation_released") setLeft(0);
        });
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "Order not found");
      }
    })();

    return () => {
      alive = false;
      unsub?.();
    };
  }, [orderId, pushIsland, toast]);

  useEffect(() => {
    if (!live || left <= 0) return;
    const timer = window.setInterval(() => setLeft((v) => Math.max(0, v - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [live, left]);

  if (!orderId) {
    return (
      <Shell title="Track an order" subtitle="Paste the order ID from your WhatsApp confirmation.">
        <TrackForm onSubmit={(id) => navigate({ name: "track", orderId: id })} />
      </Shell>
    );
  }

  if (error && !data) {
    return (
      <Shell title="Order not found" subtitle={error}>
        <div className="flex flex-wrap justify-center gap-3">
          {local && <button onClick={() => setData(null)} className="rounded-full border hairline px-5 py-2.5 text-[13px] ink">Retry</button>}
          <button onClick={() => setOpen(true)} className="rounded-full bg-maroon px-5 py-2.5 text-[13px] font-semibold text-ivory dark:bg-gold dark:text-obsidian">Open bag</button>
          <button onClick={() => navigate({ name: "storefront" })} className="rounded-full border hairline px-5 py-2.5 text-[13px] ink">Back to boutique</button>
        </div>
        {orders.length > 0 && (
          <ul className="mt-8 space-y-2 text-left">
            {orders.slice(0, 5).map((order) => (
              <li key={order.id}>
                <button onClick={() => navigate({ name: "track", orderId: order.id })} className="flex w-full items-center gap-3 rounded-2xl border hairline px-4 py-3 text-left">
                  <span className="num font-mono text-[13px] ink">{order.id}</span>
                  <span className="text-[12px] ink-2">{order.customer_name}</span>
                  <span className="num ml-auto text-[13px] ink">{inr(order.total)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Shell>
    );
  }

  if (!data) {
    return (
      <Shell title="Connecting…" subtitle="Opening the live order channel.">
        <div className="mx-auto max-w-md space-y-3">
          <div className="skeleton h-40 rounded-3xl" />
          <div className="skeleton h-24 rounded-3xl" />
        </div>
      </Shell>
    );
  }

  const terminal = data.status === "PAYMENT_REJECTED" || data.status === "CANCELLED";

  return (
    <Shell
      title={`Order ${data.order_id}`}
      subtitle={`${data.customer_name} · ${inr(data.total)}`}
      badge={live ? "live" : "connecting"}
    >
      {/* ------------------------------------------------------- stepper */}
      <div className="rounded-3xl border hairline bg-surface p-5 shadow-ambient sm:p-7">
        <div className="flex items-start">
          {data.steps.map((step, index) => {
            const meta = STEP_META[step.status];
            const Icon = meta.icon;
            const done = step.state === "done";
            const current = step.state === "current";
            return (
              <div key={step.status} className={cn("flex flex-1 items-start", index === data.steps.length - 1 && "flex-none")}>
                <div className="flex flex-col items-center gap-2 text-center">
                  <motion.span
                    key={`${step.status}-${pulse}`}
                    animate={current ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                    transition={{ duration: 0.6 }}
                    className={cn(
                      "grid h-11 w-11 place-items-center rounded-full border-2 transition-colors",
                      done && "border-emerald-600 bg-emerald-600 text-white",
                      current && "border-gold bg-gold text-maroon shadow-lift",
                      step.state === "blocked" && "border-rose bg-rose/15 text-rose",
                      step.state === "upcoming" && "hairline bg-surface-2 ink-2",
                    )}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.9} />
                  </motion.span>
                  <span className={cn("hidden max-w-[6.5rem] text-[11px] leading-tight sm:block", done || current ? "ink" : "ink-2")}>
                    {meta.label}
                  </span>
                  <span className="num hidden text-[10px] ink-2 sm:block">
                    {step.at ? new Date(step.at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "—"}
                  </span>
                </div>
                {index < data.steps.length - 1 && (
                  <div className="mt-5 h-0.5 flex-1 overflow-hidden rounded bg-black/8 dark:bg-white/10">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: done ? "100%" : "0%" }}
                      transition={{ duration: 0.7, ease: "easeOut" }}
                      className="h-full bg-gradient-to-r from-emerald-600 to-gold"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <Stat label="Current" value={STEP_META[data.status].label} tone={terminal ? "rose" : "gold"} />
          <Stat label="Payment" value={data.status === "PLACED" ? "Awaiting verification" : data.status === "PAYMENT_REJECTED" ? "Rejected" : "Verified"} />
          <Stat
            label="Stock hold"
            value={left > 0 ? `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}` : data.reservation?.completed ? "Locked in" : "Released"}
            tone={left > 0 ? "gold" : undefined}
          />
        </div>

        <p className="mt-4 flex items-start gap-2 text-[12px] leading-relaxed ink-2">
          <Radio className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={1.9} />
          {STEP_META[data.status].caption}. This panel is fed by a server-sent event stream — when the owner taps
          verify on her phone, the stepper moves here without a refresh.
        </p>
      </div>

      {/* ---------------------------------------------------- items + bill */}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border hairline bg-surface p-5">
          <h3 className="mb-3 font-display text-[19px] ink">Pieces</h3>
          <ul className="space-y-3">
            {data.items.map((item) => (
              <li key={`${item.product_id}-${item.size}`} className="flex gap-3">
                <img src={item.image} alt="" className="h-16 w-14 rounded-xl object-cover" loading="lazy" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] ink">{item.name}</p>
                  <p className="num text-[11.5px] ink-2">{item.size} × {item.qty}</p>
                  {item.customization?.fall_pico && <p className="text-[10.5px] text-gold-deep dark:text-gold">Fall &amp; pico finishing</p>}
                  {item.customization?.measurements && Object.values(item.customization.measurements).some(Boolean) && (
                    <p className="num text-[10.5px] text-gold-deep dark:text-gold">
                      B{item.customization.measurements.bust ?? "–"} W{item.customization.measurements.waist ?? "–"} H{item.customization.measurements.hip ?? "–"} L{item.customization.measurements.length ?? "–"}
                    </p>
                  )}
                </div>
                <span className="num text-[13.5px] font-semibold ink">{inr(item.line_total)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-start gap-2 border-t hairline pt-4 text-[12.5px] ink-2">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-deep dark:text-gold" strokeWidth={1.8} />
            <span>
              {data.customer_name}
              {data.courier && <span className="block text-[11.5px]">Courier: {data.courier}</span>}
              <span className="mt-1 block text-[11px] ink-2">
                Shipped from Proddatur, Andhra Pradesh
              </span>
            </span>
          </div>
        </div>

        <div className="rounded-3xl border hairline bg-surface p-5">
          <h3 className="mb-3 flex items-center gap-2 font-display text-[19px] ink">
            <Bell className="h-4 w-4 text-gold-deep dark:text-gold" strokeWidth={1.8} />
            Audit trail
          </h3>
          <ol className="relative space-y-4 pl-5">
            <span className="absolute left-[5px] top-1 h-[calc(100%-0.5rem)] w-px bg-gradient-to-b from-gold/60 via-hairline to-transparent" />
            <AnimatePresence initial={false}>
              {[...data.events].reverse().map((event, index) => (
                <motion.li
                  key={`${event.created_at}-${index}`}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={spring.sheet}
                  className="relative"
                >
                  <span className={cn("absolute -left-5 top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--surface)]", index === 0 ? "bg-gold" : "bg-stone-300 dark:bg-stone-600")} />
                  <p className="text-[13px] ink">{event.note}</p>
                  <p className="num mt-0.5 text-[11px] ink-2">
                    {new Date(event.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    {" · "}{event.actor}
                    {event.previous_status && event.previous_status !== event.new_status && <> · {event.previous_status} → {event.new_status}</>}
                  </p>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button onClick={() => navigate({ name: "storefront" })} className="rounded-full border hairline px-6 py-3 text-[13px] ink hover:border-gold/60">
          Keep browsing
        </button>
        <button onClick={() => setOpen(true)} className="rounded-full bg-maroon px-6 py-3 text-[13px] font-semibold text-ivory dark:bg-gold dark:text-obsidian">
          Open my bag
        </button>
      </div>
    </Shell>
  );
}

function Shell({ title, subtitle, badge, children }: { title: string; subtitle: string; badge?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end gap-3">
        <div>
          <span className="eyebrow text-gold-deep dark:text-gold">Live fulfilment</span>
          <h1 className="num mt-2 font-display text-[34px] leading-tight ink">{title}</h1>
          <p className="mt-1 text-[13.5px] ink-2">{subtitle}</p>
        </div>
        {badge && (
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-emerald-500/45 bg-emerald-500/10 px-3 py-1.5 text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 island-pulse" />
            {badge}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "gold" | "rose" }) {
  return (
    <div className={cn("rounded-2xl border px-4 py-3", tone === "rose" ? "border-rose/40 bg-rose/8" : tone === "gold" ? "border-gold/45 bg-gold/8" : "hairline bg-surface-2")}>
      <p className="eyebrow ink-2">{label}</p>
      <p className="mt-0.5 text-[14px] font-semibold ink">{value}</p>
    </div>
  );
}

function TrackForm({ onSubmit }: { onSubmit: (id: string) => void }) {
  const [value, setValue] = useState("");
  const { orders } = useApp();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onSubmit(value.trim().toUpperCase());
      }}
      className="mx-auto max-w-md"
    >
      <div className="flex gap-2 rounded-full border hairline bg-surface p-1.5 shadow-ambient">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value.toUpperCase())}
          placeholder="PB26ABC12"
          className="num w-full bg-transparent px-4 py-2 font-mono text-[14px] ink outline-none placeholder:font-sans placeholder:ink-2"
        />
        <button className="shrink-0 rounded-full bg-maroon px-5 py-2.5 text-[13px] font-semibold text-ivory dark:bg-gold dark:text-obsidian">Track</button>
      </div>
      {orders.length > 0 && (
        <div className="mt-4">
          <p className="eyebrow mb-2 text-center ink-2">Recent on this device</p>
          <div className="flex flex-wrap justify-center gap-2">
            {orders.slice(0, 4).map((order) => (
              <button key={order.id} onClick={() => onSubmit(order.id)} className="num rounded-full border hairline px-3 py-1.5 font-mono text-[12px] ink hover:border-gold/60">
                {order.id}
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Bell,
  ClipboardList,
  Clock,
  Lock,
  LogOut,
  MessageCircle,
  PackageCheck,
  Radio,
  RefreshCw,
  TrendingUp,
  TriangleAlert,
  Truck,
  Download,
  Settings2,
} from "lucide-react";
import { cn } from "@/utils/cn";
import { inr } from "@/data/catalog";
import { spring } from "@/utils/motion";
import * as api from "@/api/client";
import { useApp } from "@/context/App";
import type { CommissionDashboard, NotificationLog, Order, OrderStatusCode, Stats } from "@/types";

/** Owner console: verify queue, fulfilment pipeline, stats and WhatsApp logs. */

const STEPS: OrderStatusCode[] = ["PLACED", "PAYMENT_CONFIRMED", "PACKED", "OUT_FOR_DELIVERY", "DELIVERED"];
const NEXT_LABEL: Partial<Record<OrderStatusCode, string>> = {
  PLACED: "Confirm payment",
  PAYMENT_CONFIRMED: "Mark packed",
  PACKED: "Out for delivery",
  OUT_FOR_DELIVERY: "Mark delivered",
};

type Tab = "orders" | "products" | "logs" | "maintenance";

export function AdminDashboard() {
  const { adminAuthed, setAdminAuthed, navigate, toast, pushIsland } = useApp();
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"owner" | "developer_admin">("owner");
  const [tab, setTab] = useState<Tab>("orders");
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [logs, setLogs] = useState<NotificationLog[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [maintenance, setMaintenance] = useState<CommissionDashboard | null>(null);
  const [feeDraft, setFeeDraft] = useState("12");
  const [utrDrafts, setUtrDrafts] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    try {
      const [orderList, statBlock, maintenanceBlock] = await Promise.all([api.adminOrders(), api.adminStats(), api.adminMaintenance().catch(() => null)]);
      setOrders(orderList);
      setStats(statBlock);
      setLogs(await api.adminNotifications());
      if (maintenanceBlock) {
        setMaintenance(maintenanceBlock);
        setFeeDraft(String(maintenanceBlock.settings.maintenance_fee_per_order));
      }
    } catch (error) {
      toast({ tone: "warn", title: "Could not load the console", message: error instanceof Error ? error.message : "" });
    }
  }, [toast]);

  useEffect(() => {
    if (adminAuthed) void load();
  }, [adminAuthed, load]);

  const signIn = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await api.adminLogin(password, role);
      setAdminAuthed(true);
      toast({ tone: "success", title: "Signed in", message: "Welcome back, Priya" });
    } catch (error) {
      toast({ tone: "warn", title: "Wrong password", message: error instanceof Error ? error.message : "" });
    }
  };

  const advance = useCallback(
    async (order: Order, status: OrderStatusCode, courier = "") => {
      setBusy(order.id);
      try {
        const updated = await api.adminSetStatus(order.id, status, `Marked ${status.toLowerCase()}`, courier);
        setOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
        pushIsland({
          title: `${order.id} → ${status.replace(/_/g, " ").toLowerCase()}`,
          detail: "SSE pushed · customer WhatsApp queued",
          tone: status === "PAYMENT_CONFIRMED" ? "emerald" : "sky",
          progress: ((STEPS.indexOf(status) + 1) / 5) * 100,
        });
        void load();
      } catch (error) {
        toast({ tone: "warn", title: "Transition blocked", message: error instanceof Error ? error.message : "" });
      } finally {
        setBusy(null);
      }
    },
    [pushIsland, toast, load],
  );

  const pending = useMemo(() => orders.filter((o) => o.status === "PLACED" && o.payment_method === "upi"), [orders]);
  const pipeline = useMemo(() => orders.filter((o) => o.status !== "PLACED"), [orders]);

  if (!adminAuthed) {
    return (
      <div className="mx-auto max-w-sm px-4 py-20">
        <form onSubmit={signIn} className="rounded-[2rem] border hairline bg-surface p-7 text-center shadow-lift">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-maroon text-ivory dark:bg-gold dark:text-obsidian">
            <Lock className="h-6 w-6" strokeWidth={1.8} />
          </span>
          <h1 className="mt-4 font-display text-[26px] ink">Owner console</h1>
          <p className="mt-1 text-[12.5px] leading-relaxed ink-2">
            Secured by <span className="font-mono">ADMIN_PASSWORD</span>. Local password is{" "}
            <span className="font-mono ink">Priya@1999</span>.
          </p>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className="mt-6 w-full rounded-2xl border hairline bg-surface-2 px-4 py-3 text-center text-[14px] ink outline-none focus:border-maroon dark:focus:border-gold"
          />
          <select value={role} onChange={(e) => setRole(e.target.value as typeof role)} className="mt-3 w-full rounded-2xl border hairline bg-surface-2 px-4 py-3 text-center text-[13px] ink">
            <option value="owner">Owner</option>
            <option value="developer_admin">Developer admin</option>
          </select>
          <button className="mt-3 w-full rounded-full bg-maroon py-3.5 text-[13px] font-semibold uppercase tracking-[0.12em] text-ivory dark:bg-gold dark:text-obsidian">
            Sign in
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow text-gold-deep dark:text-gold">Studio operations</span>
          <h1 className="mt-2 font-display text-[38px] leading-tight ink">Owner console</h1>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-full border hairline px-4 py-2.5 text-[13px] ink hover:border-gold/60">
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.8} /> Refresh
          </button>
          <button
            onClick={() => {
              api.clearAdminToken();
              setAdminAuthed(false);
            }}
            className="inline-flex items-center gap-2 rounded-full border hairline px-4 py-2.5 text-[13px] ink-2 hover:ink"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.8} /> Sign out
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------------- stats */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {([
          { label: "Revenue", value: stats ? inr(stats.revenue) : "—", Icon: TrendingUp, tone: "gold" },
          { label: "Pending UPI", value: stats ? String(stats.pending_verifications) : "—", Icon: Clock, tone: "rose" },
          { label: "Active orders", value: stats ? String(stats.active_orders) : "—", Icon: Truck, tone: "sky" },
          { label: "Live holds", value: stats ? String(stats.active_reservations) : "—", Icon: Activity, tone: "gold" },
          { label: "Orders", value: stats ? String(stats.total_orders) : "—", Icon: ClipboardList, tone: "sky" },
        ] as const).map(({ label, value, Icon, tone }) => {
          return (
            <div key={label} className={cn("rounded-3xl border p-4 shadow-ambient", tone === "rose" ? "border-rose/40 bg-rose/8" : tone === "gold" ? "border-gold/45 bg-gold/8" : "hairline bg-surface")}>
              <Icon className={cn("mb-2.5 h-4 w-4", tone === "rose" ? "text-rose" : "text-gold-deep dark:text-gold")} strokeWidth={1.8} />
              <p className="num font-display text-[26px] leading-none ink">{value}</p>
              <p className="mt-1.5 eyebrow ink-2">{label}</p>
            </div>
          );
        })}
      </div>

      {stats && stats.low_stock.length > 0 && (
        <div className="mt-4 rounded-3xl border border-amber-500/45 bg-amber-500/8 p-4">
          <p className="flex items-center gap-2 text-[13px] font-semibold ink">
            <TriangleAlert className="h-4 w-4 text-amber-600" strokeWidth={1.9} />
            Low stock ({stats.low_stock.length})
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {stats.low_stock.map((item) => (
              <li key={item.id} className="num rounded-full border hairline bg-surface px-2.5 py-1 text-[11.5px] ink-2">
                {item.name} · {item.stock} left
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* -------------------------------------------------------------- tabs */}
      <div className="mt-7 flex gap-1.5 rounded-full border hairline bg-surface p-1.5">
        {([["orders", "Orders"], ["products", "Stock"], ["logs", "WhatsApp"], ["maintenance", "Maintenance & Commission"]] as Array<[Tab, string]>).map(([value, label]) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={cn("relative flex-1 rounded-full px-4 py-2.5 text-[13px] font-semibold transition-colors", tab === value ? "text-ivory dark:text-obsidian" : "ink-2")}
          >
            {tab === value && <motion.span layoutId="admin-tab" className="absolute inset-0 -z-10 rounded-full bg-maroon dark:bg-gold" transition={spring.pill} />}
            {label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
          {/* ----------------------------------------------------- ORDERS */}
          {tab === "orders" && (
            <div className="mt-5 space-y-4">
              {pending.length > 0 && (
                <section className="rounded-3xl border border-rose/45 bg-rose/8 p-5">
                  <h2 className="flex items-center gap-2 font-display text-[20px] ink">
                    <Clock className="h-4 w-4 text-rose" strokeWidth={1.9} />
                    Awaiting UPI verification ({pending.length})
                  </h2>
                  <div className="mt-3 space-y-2">
                    {pending.map((order) => (
                      <div key={order.id} className="flex flex-wrap items-center gap-3 rounded-2xl border hairline bg-surface p-3.5">
                        <div className="min-w-0 flex-1">
                          <p className="num font-mono text-[13.5px] ink">{order.id}</p>
                          <p className="text-[12px] ink-2">
                            {order.customer_name} · +91 {order.customer_phone} · {order.city} {order.pincode}
                          </p>
                          <p className="num text-[12px] ink-2">
                            UTR <span className="font-mono ink">{order.utr || "— not submitted —"}</span>
                          </p>
                        </div>
                        <span className="num text-[17px] font-semibold ink">{inr(order.total)}</span>
                        <div className="flex gap-2">
                          <button onClick={() => advance(order, "PAYMENT_CONFIRMED")} disabled={busy === order.id} className="rounded-full bg-emerald-600 px-4 py-2 text-[12.5px] font-semibold text-white disabled:opacity-60">
                            Verify &amp; pack
                          </button>
                          <button
                            onClick={async () => {
                              const res = await api.adminResendAlert(order.id).catch(() => null);
                              toast({
                                tone: "info",
                                title: "Owner alert re-queued",
                                message: res ? "One-tap link refreshed" : "",
                              });
                              void load();
                            }}
                            className="grid h-9 w-9 place-items-center rounded-full border hairline ink-2"
                            aria-label="Resend owner alert"
                          >
                            <MessageCircle className="h-4 w-4" strokeWidth={1.8} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="rounded-3xl border hairline bg-surface p-5">
                <h2 className="mb-3 font-display text-[20px] ink">Fulfilment pipeline ({pipeline.length})</h2>
                {pipeline.length === 0 ? (
                  <p className="py-8 text-center text-[13px] ink-2">No orders in progress yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {pipeline.map((order) => {
                      const stepIndex = STEPS.indexOf(order.status);
                      const next = STEPS[stepIndex + 1];
                      const open = expanded === order.id;
                      return (
                        <li key={order.id} className="overflow-hidden rounded-2xl border hairline bg-surface-2">
                          <button onClick={() => setExpanded(open ? null : order.id)} className="flex w-full flex-wrap items-center gap-3 p-3.5 text-left">
                            <div className="min-w-0 flex-1">
                              <p className="num font-mono text-[13.5px] ink">{order.id}</p>
                              <p className="text-[12px] ink-2">{order.customer_name} · {order.city}</p>
                            </div>
                            <span className={cn("rounded-full border px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.1em]", order.status === "DELIVERED" ? "border-emerald-500/45 text-emerald-700 dark:text-emerald-400" : order.status === "PAYMENT_REJECTED" ? "border-rose/45 text-rose" : "border-gold/50 text-gold-deep dark:text-gold")}>
                              {order.status.replace(/_/g, " ")}
                            </span>
                            <span className="num text-[15px] font-semibold ink">{inr(order.total)}</span>
                          </button>

                          <AnimatePresence>
                            {open && (
                              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring.sheet} className="overflow-hidden">
                                <div className="border-t hairline p-4">
                                  <div className="mb-3 flex items-center gap-1.5">
                                    {STEPS.map((step, index) => (
                                      <span key={step} className={cn("h-1.5 flex-1 rounded-full", index <= stepIndex ? "bg-gradient-to-r from-maroon to-gold" : "bg-black/8 dark:bg-white/10")} />
                                    ))}
                                  </div>
                                  <ul className="mb-3 space-y-1.5">
                                    {order.items.map((item) => (
                                      <li key={`${item.product_id}-${item.size}`} className="flex items-center gap-2 text-[12.5px]">
                                        <span className="min-w-0 flex-1 truncate ink">{item.name}</span>
                                        <span className="num ink-2">{item.size} × {item.qty}</span>
                                        <span className="num ink">{inr(item.line_total)}</span>
                                      </li>
                                    ))}
                                  </ul>
                                  <div className="flex flex-wrap gap-2">
                                    {next && (
                                      <button onClick={() => advance(order, next, next === "OUT_FOR_DELIVERY" ? "BlueDart Surface" : "")} disabled={busy === order.id} className="inline-flex items-center gap-1.5 rounded-full bg-maroon px-4 py-2 text-[12.5px] font-semibold text-ivory disabled:opacity-60 dark:bg-gold dark:text-obsidian">
                                        <PackageCheck className="h-3.5 w-3.5" strokeWidth={1.9} />
                                        {NEXT_LABEL[next]}
                                      </button>
                                    )}
                                    <button onClick={() => navigate({ name: "track", orderId: order.id })} className="inline-flex items-center gap-1.5 rounded-full border hairline px-4 py-2 text-[12.5px] ink">
                                      Tracking <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                                    </button>
                                  </div>
                                  {order.events.length > 0 && (
                                    <ol className="mt-3 space-y-1 border-t hairline pt-3">
                                      {[...order.events].reverse().slice(0, 5).map((event, index) => (
                                        <li key={index} className="num text-[11px] ink-2">
                                          {new Date(event.created_at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })} · {event.note}
                                        </li>
                                      ))}
                                    </ol>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          )}

          {/* ---------------------------------------------------- STOCK */}
          {tab === "products" && (
            <div className="mt-5 rounded-3xl border hairline bg-surface p-5">
              <h2 className="mb-3 font-display text-[20px] ink">Catalog stock</h2>
              <ul className="divide-y divide-[var(--hairline)]">
                {orders.length === 0 && stats === null ? null : null}
              </ul>
              <StockPanel onSaved={load} />
            </div>
          )}

          {/* ------------------------------------------------- WHATSAPP */}
          {tab === "logs" && (
            <div className="mt-5 rounded-3xl border hairline bg-surface p-5">
              <h2 className="flex items-center gap-2 font-display text-[20px] ink">
                <Bell className="h-4 w-4 text-gold-deep dark:text-gold" strokeWidth={1.8} />
                WhatsApp engine · {stats?.whatsapp_mode === "live" ? "live" : "demo mode"}
              </h2>
              <p className="mt-1 text-[12.5px] leading-relaxed ink-2">
                {stats?.whatsapp_mode === "live"
                  ? "Messages are being sent through the WhatsApp Business Cloud API."
                  : "No Cloud API keys configured, so payloads are logged below with clickable wa.me deep links."}
              </p>
              <ul className="mt-4 space-y-2">
                {logs.length === 0 && <p className="py-6 text-center text-[13px] ink-2">No notifications yet.</p>}
                {logs.map((log) => (
                  <li key={log.id} className="rounded-2xl border hairline bg-surface-2 p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em]", log.audience === "owner" ? "bg-maroon text-ivory dark:bg-gold dark:text-obsidian" : "bg-emerald-600 text-white")}>
                        {log.audience}
                      </span>
                      <span className="num font-mono text-[12px] ink">{log.order_id}</span>
                      <span className="rounded-full border hairline px-2 py-0.5 text-[10.5px] ink-2">{log.template}</span>
                      <span className="num ml-auto text-[10.5px] ink-2">
                        {new Date(log.created_at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
                      </span>
                    </div>
                    <pre className="mt-2 max-h-32 overflow-y-auto whitespace-pre-wrap rounded-xl bg-surface p-2.5 font-sans text-[11.5px] leading-relaxed ink-2">
                      {log.message}
                    </pre>
                    <a href={log.deep_link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.8} /> Open in WhatsApp · {log.mode}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {tab === "maintenance" && maintenance && (
            <MaintenancePanel
              dashboard={maintenance}
              feeDraft={feeDraft}
              setFeeDraft={setFeeDraft}
              utrDrafts={utrDrafts}
              setUtrDrafts={setUtrDrafts}
              onUpdate={async (payload) => {
                await api.adminUpdateMaintenance(payload);
                await load();
                toast({ tone: "success", title: "Maintenance settings saved" });
              }}
              onSettle={async (id) => {
                await api.adminSettleCommission(id, utrDrafts[id] ?? "");
                await load();
                toast({ tone: "success", title: "Commission marked settled" });
              }}
            />
          )}
        </motion.div>
      </AnimatePresence>

      <p className="mt-6 flex items-center justify-center gap-2 text-[11.5px] ink-2">
        <Radio className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.9} />
        Every status change here pushes an SSE frame and queues a customer WhatsApp update.
      </p>
    </div>
  );
}

function MaintenancePanel({
  dashboard,
  feeDraft,
  setFeeDraft,
  utrDrafts,
  setUtrDrafts,
  onUpdate,
  onSettle,
}: {
  dashboard: CommissionDashboard;
  feeDraft: string;
  setFeeDraft: (value: string) => void;
  utrDrafts: Record<number, string>;
  setUtrDrafts: Dispatch<SetStateAction<Record<number, string>>>;
  onUpdate: (payload: { maintenance_fee_per_order?: number; maintenance_mode?: boolean }) => Promise<void>;
  onSettle: (id: number) => Promise<void>;
}) {
  const exportCsv = () => {
    const header = "id,order_id,amount,payment_status,settlement_utr,created_at,settled_at";
    const rows = dashboard.ledger.map((row) => [row.id, row.order_id, row.amount, row.payment_status, row.settlement_utr, row.created_at, row.settled_at ?? ""].join(","));
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "commission-ledger.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mt-5 space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Total orders", dashboard.total_orders],
          ["Total commission", dashboard.total_commission],
          ["Pending dues", dashboard.pending_dues],
          ["Settled amount", dashboard.settled_amount],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-3xl border border-[#2D1216]/10 bg-[#FDF9F0] p-4 shadow-ambient">
            <p className="eyebrow text-[#9A6F1B]">{label}</p>
            <p className="num mt-2 font-display text-[26px] text-[#2D1216]">{label === "Total orders" ? value : inr(Number(value))}</p>
          </div>
        ))}
      </div>

      <section className="rounded-3xl border border-[#2D1216]/10 bg-[#FDF9F0] p-5 shadow-ambient">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-[22px] text-[#2D1216]"><Settings2 className="h-4 w-4 text-[#9A6F1B]" /> App maintenance &amp; commission</h2>
            <p className="mt-1 text-[12.5px] text-[#2D1216]/70">₹{dashboard.settings.maintenance_fee_per_order} is added server-side to every order.</p>
          </div>
          <a href="https://wa.me/918309355542" target="_blank" rel="noopener noreferrer" className="rounded-2xl border border-[#9A6F1B]/40 px-4 py-3 text-[12px] text-[#2D1216]">Developer support<br /><b>Tharaka Durga Reddy Mopuri</b><br />+91 8309355542</a>
        </div>
        <div className="mt-5 flex flex-wrap items-end gap-3">
          <label className="text-[12px] text-[#2D1216]"><span className="mb-1 block uppercase tracking-[.12em] text-[#9A6F1B]">Fee per order (₹)</span><input value={feeDraft} onChange={(e) => setFeeDraft(e.target.value)} type="number" min="0" step="0.01" className="w-32 rounded-xl border border-[#2D1216]/15 bg-white px-3 py-2 text-[#2D1216]" /></label>
          <button onClick={() => void onUpdate({ maintenance_fee_per_order: Number(feeDraft) })} className="rounded-full bg-[#4A1219] px-4 py-2.5 text-[12px] font-semibold text-[#FDF9F0]">Save fee</button>
          <button onClick={() => void onUpdate({ maintenance_mode: !dashboard.settings.maintenance_mode })} className="rounded-full border border-[#4A1219]/30 px-4 py-2.5 text-[12px] font-semibold text-[#4A1219]">{dashboard.settings.maintenance_mode ? "Disable maintenance mode" : "Enable maintenance mode"}</button>
          <button onClick={exportCsv} className="ml-auto inline-flex items-center gap-2 rounded-full border border-[#2D1216]/15 px-4 py-2.5 text-[12px] text-[#2D1216]"><Download className="h-3.5 w-3.5" /> Export CSV</button>
        </div>
      </section>

      <section className="overflow-hidden rounded-3xl border border-[#2D1216]/10 bg-[#FDF9F0] shadow-ambient">
        <div className="border-b border-[#2D1216]/10 px-5 py-4"><h2 className="font-display text-[21px] text-[#2D1216]">Per-order commission ledger</h2></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-[12px] text-[#2D1216]"><thead className="bg-[#4A1219] text-[#FDF9F0]"><tr><th className="px-5 py-3">Order</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Settlement UTR</th><th className="px-5 py-3">Action</th></tr></thead><tbody>{dashboard.ledger.map((row) => <tr key={row.id} className="border-b border-[#2D1216]/10"><td className="px-5 py-3 font-mono">{row.order_id}</td><td className="px-5 py-3 num">{inr(row.amount)}</td><td className="px-5 py-3 capitalize">{row.payment_status}</td><td className="px-5 py-3">{row.payment_status === "pending" ? <input value={utrDrafts[row.id] ?? ""} onChange={(e) => setUtrDrafts((prev) => ({ ...prev, [row.id]: e.target.value }))} placeholder="Optional UTR" className="rounded-lg border border-[#2D1216]/15 bg-white px-2 py-1.5" /> : row.settlement_utr || "—"}</td><td className="px-5 py-3">{row.payment_status === "pending" && <button onClick={() => void onSettle(row.id)} className="rounded-full bg-[#4A1219] px-3 py-1.5 font-semibold text-[#FDF9F0]">Mark as settled</button>}</td></tr>)}</tbody></table></div>
      </section>
    </div>
  );
}

function StockPanel({ onSaved }: { onSaved: () => void }) {
  const { products, toast } = useApp();
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const save = async (id: string) => {
    const value = Number(drafts[id]);
    if (Number.isNaN(value) || value < 0) return;
    try {
      await api.adminPatchProduct(id, { stock: value });
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      toast({ tone: "success", title: "Stock updated", message: `${id} → ${value}` });
      onSaved();
    } catch (error) {
      toast({ tone: "warn", title: "Update failed", message: error instanceof Error ? error.message : "" });
    }
  };

  return (
    <ul className="divide-y divide-[var(--hairline)]">
      {products.map((product) => (
        <li key={product.id} className="flex flex-wrap items-center gap-3 py-3">
          <img src={product.images[0]} alt="" className="h-11 w-9 rounded-lg object-cover" loading="lazy" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] ink">{product.name}</p>
            <p className="num text-[11.5px] ink-2">{product.id} · {product.category}</p>
          </div>
          <span className="num text-[13px] ink">{inr(product.price)}</span>
          <span className={cn("num rounded-full px-2.5 py-1 text-[11.5px] font-semibold", product.stock <= 4 ? "bg-rose/15 text-rose" : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400")}>
            {product.stock} left
          </span>
          <input
            value={drafts[product.id] ?? ""}
            onChange={(e) => setDrafts((prev) => ({ ...prev, [product.id]: e.target.value }))}
            placeholder={String(product.stock)}
            inputMode="numeric"
            className="num w-16 rounded-xl border hairline bg-surface-2 px-2.5 py-2 text-center text-[13px] ink outline-none focus:border-maroon dark:focus:border-gold"
          />
          <button
            onClick={() => void save(product.id)}
            disabled={drafts[product.id] === undefined || drafts[product.id] === ""}
            className="rounded-full border hairline px-3.5 py-2 text-[12px] font-semibold ink disabled:opacity-40"
          >
            Save
          </button>
        </li>
      ))}
    </ul>
  );
}

export const ADMIN_STEPS = STEPS;
export const ADMIN_BADGE = BadgeCheck;

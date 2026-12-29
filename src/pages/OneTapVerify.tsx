import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BadgeCheck,
  Check,
  Clock,
  Copy,
  Flag,
  IndianRupee,
  MapPin,
  MessageCircle,
  PackageCheck,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";
import { cn } from "@/utils/cn";
import { inr } from "@/data/catalog";
import { spring } from "@/utils/motion";
import * as api from "@/api/client";
import { useApp } from "@/context/App";
import type { VerifyPreview } from "@/types";

/**
 * One-tap UPI verification — the screen the boutique owner opens straight from
 * the WhatsApp alert on her phone. Large tap targets, the exact rupee amount,
 * a copyable UTR, and two decisions: confirm (advances the order, pushes SSE,
 * fires the customer WhatsApp) or flag (releases stock, queues a follow-up).
 *
 * The HMAC token is single-use and expires in 24h, so a forwarded link can't be
 * replayed later.
 */

export function OneTapVerify({ orderId, token }: { orderId: string; token: string }) {
  const { navigate, toast, pushIsland, refresh } = useApp();
  const [preview, setPreview] = useState<VerifyPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; link?: string } | null>(null);
  const [reason, setReason] = useState("");
  const [flagging, setFlagging] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      await api.ensureTransport();
      if (!alive) return;
      try {
        const data = await api.verifyPreview(orderId, token);
        if (alive) setPreview(data);
      } catch (error) {
        if (alive)
          setPreview({
            order_id: orderId,
            token_valid: false,
            reason: error instanceof Error ? error.message : "Link could not be validated",
            already_used: false,
            single_use: true,
            customer_name: "",
            customer_phone: "",
            city: "",
            pincode: "",
            amount_expected: 0,
            utr: "",
            items: [],
            order_status: "PLACED",
            payment_status: "pending",
            owner_whatsapp_url: "",
            expires_at: null,
          });
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [orderId, token]);

  const act = async (decision: "confirm" | "reject") => {
    setActing(true);
    try {
      const response = await api.verifyAction(orderId, token, decision, reason.trim());
      setResult({
        ok: decision === "confirm",
        message: response.message,
        link: response.customer_whatsapp_url,
      });
      pushIsland({
        title: decision === "confirm" ? `${orderId} confirmed` : `${orderId} flagged`,
        detail: response.message,
        tone: decision === "confirm" ? "emerald" : "rose",
        progress: decision === "confirm" ? 40 : 0,
      });
      void refresh();
    } catch (error) {
      setResult({ ok: false, message: error instanceof Error ? error.message : "Action failed" });
    } finally {
      setActing(false);
    }
  };

  if (loading) {
    return (
      <Frame>
        <div className="space-y-3">
          <div className="skeleton h-24 rounded-3xl" />
          <div className="skeleton h-40 rounded-3xl" />
          <div className="skeleton h-14 rounded-full" />
        </div>
      </Frame>
    );
  }

  if (!preview) return null;

  // ------------------------------------------------------- invalid / expired
  if (!preview.token_valid) {
    return (
      <Frame>
        <div className="rounded-3xl border border-rose/45 bg-rose/8 p-6 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-rose text-white">
            <ShieldAlert className="h-7 w-7" strokeWidth={1.8} />
          </span>
          <h1 className="mt-4 font-display text-[26px] ink">Link not usable</h1>
          <p className="mx-auto mt-2 max-w-sm text-[13.5px] leading-relaxed ink-2">{preview.reason}</p>
          <p className="num mt-4 inline-flex items-center gap-2 rounded-full border hairline px-3.5 py-2 text-[12px] ink">
            <span className="font-mono">{orderId}</span>
            <span className="opacity-40">·</span>
            <span>{preview.already_used ? "already actioned" : "token rejected"}</span>
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button onClick={() => navigate({ name: "admin" })} className="rounded-full bg-maroon px-6 py-3 text-[13px] font-semibold text-ivory dark:bg-gold dark:text-obsidian">
              Open owner console
            </button>
            <button onClick={() => navigate({ name: "storefront" })} className="rounded-full border hairline px-6 py-3 text-[13px] ink">
              Storefront
            </button>
          </div>
        </div>
      </Frame>
    );
  }

  // ------------------------------------------------------------- success state
  if (result) {
    return (
      <Frame>
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={spring.sheet} className="rounded-3xl border hairline bg-surface p-7 text-center shadow-lift">
          <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...spring.bounce, delay: 0.1 }} className={cn("mx-auto grid h-16 w-16 place-items-center rounded-full text-white", result.ok ? "bg-emerald-600" : "bg-rose")}>
            {result.ok ? <Check className="h-8 w-8" strokeWidth={2.2} /> : <TriangleAlert className="h-8 w-8" strokeWidth={1.9} />}
          </motion.span>
          <h1 className="mt-5 font-display text-[28px] ink">{result.ok ? "Payment confirmed" : "Payment flagged"}</h1>
          <p className="mx-auto mt-2 max-w-sm text-[13.5px] leading-relaxed ink-2">{result.message}</p>
          <p className="num mt-4 inline-flex items-center gap-2 rounded-full border hairline px-3.5 py-2 text-[12px] ink">
            <span className="font-mono">{orderId}</span>
            <span className="opacity-40">·</span>
            <span className="text-emerald-700 dark:text-emerald-400">{result.ok ? "SSE pushed to the customer" : "stock released"}</span>
          </p>

          <div className="mt-6 grid gap-3">
            <button onClick={() => navigate({ name: "track", orderId })} className="flex items-center justify-center gap-2 rounded-full bg-maroon py-3.5 text-[13px] font-semibold text-ivory dark:bg-gold dark:text-obsidian">
              View live tracking
            </button>
            {result.link && (
              <a href={result.link} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-full border border-emerald-500/45 py-3.5 text-[13px] font-semibold text-emerald-700 dark:text-emerald-400">
                <MessageCircle className="h-4 w-4" strokeWidth={1.8} /> Open customer WhatsApp
              </a>
            )}
            <button onClick={() => navigate({ name: "admin" })} className="rounded-full border hairline py-3 text-[13px] ink">
              Back to orders
            </button>
          </div>
        </motion.div>
      </Frame>
    );
  }

  // ------------------------------------------------------------- main screen
  const alreadyDone = preview.payment_status !== "pending";

  return (
    <Frame wide>
      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        {/* ------------------------------------------------- amount card */}
        <div className="rounded-3xl border hairline bg-surface p-5 shadow-ambient sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="eyebrow text-gold-deep dark:text-gold">Verify payment</span>
              <h1 className="num mt-1.5 font-display text-[30px] leading-none ink">{orderId}</h1>
            </div>
            <span className="num rounded-full border border-emerald-500/45 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              single-use · 24h
            </span>
          </div>

          <div className="mt-5 rounded-3xl bg-gradient-to-br from-maroon to-maroon-light p-5 text-ivory shadow-lift dark:from-gold dark:to-gold-soft dark:text-obsidian">
            <span className="eyebrow opacity-80">Amount expected</span>
            <p className="num mt-1 flex items-baseline gap-1 font-display text-[42px] leading-none">
              <IndianRupee className="h-7 w-7" strokeWidth={2.4} />
              {preview.amount_expected.toLocaleString("en-IN")}
            </p>
            <span className="num mt-2 block text-[12px] opacity-80">
              incl. 5% GST · {preview.items.length} piece{preview.items.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="mt-5 space-y-3">
            <Row label="Customer" value={preview.customer_name} />
            <Row label="WhatsApp" value={`+91 ${preview.customer_phone}`} />
            <Row label="City / PIN" value={`${preview.city} · ${preview.pincode}`} icon />
            <div>
              <span className="eyebrow ink-2">UPI reference (UTR)</span>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(preview.utr || "").then(() => {
                    setCopied(true);
                    toast({ tone: "success", title: "UTR copied" });
                    window.setTimeout(() => setCopied(false), 1600);
                  });
                }}
                disabled={!preview.utr}
                className="num mt-1.5 flex w-full items-center justify-between gap-2 rounded-2xl border hairline bg-surface-2 px-3.5 py-3 text-left font-mono text-[15px] ink transition-colors hover:border-gold/60 disabled:opacity-50"
              >
                <span className="truncate">{preview.utr || "— none submitted —"}</span>
                <Copy className="h-4 w-4 shrink-0 ink-2" strokeWidth={1.8} />
              </button>
              {copied && <span className="mt-1 block text-[11px] text-emerald-600">Copied to clipboard</span>}
            </div>
          </div>
        </div>

        {/* ------------------------------------------------ decision card */}
        <div className="space-y-4">
          <div className="rounded-3xl border hairline bg-surface p-5 shadow-ambient">
            <h2 className="mb-3 font-display text-[19px] ink">Pieces in this order</h2>
            <ul className="space-y-3">
              {preview.items.map((item) => (
                <li key={`${item.product_id}-${item.size}`} className="flex gap-3">
                  <img src={item.image} alt="" className="h-14 w-12 shrink-0 rounded-xl object-cover" loading="lazy" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] ink">{item.name}</p>
                    <p className="num text-[11px] ink-2">{item.size} × {item.qty}</p>
                    {item.customization?.fall_pico && <p className="text-[10px] text-gold-deep dark:text-gold">+ Fall &amp; pico</p>}
                    {item.customization?.measurements && Object.values(item.customization.measurements).some(Boolean) && (
                      <p className="num text-[10px] text-gold-deep dark:text-gold">
                        Stitch B{item.customization.measurements.bust ?? "–"} W{item.customization.measurements.waist ?? "–"} H{item.customization.measurements.hip ?? "–"} L{item.customization.measurements.length ?? "–"}
                      </p>
                    )}
                  </div>
                  <span className="num text-[13px] font-semibold ink">{inr(item.line_total)}</span>
                </li>
              ))}
            </ul>
          </div>

          {alreadyDone ? (
            <div className="rounded-3xl border border-emerald-500/45 bg-emerald-500/8 p-5 text-center">
              <BadgeCheck className="mx-auto h-8 w-8 text-emerald-600" strokeWidth={1.8} />
              <p className="mt-2 text-[13.5px] font-semibold ink">Already {preview.order_status}</p>
              <p className="mt-1 text-[12.5px] ink-2">Nothing left to action on this link.</p>
              <button onClick={() => navigate({ name: "track", orderId })} className="mt-4 w-full rounded-full bg-maroon py-3 text-[13px] font-semibold text-ivory dark:bg-gold dark:text-obsidian">
                Open tracking
              </button>
            </div>
          ) : (
            <>
              <AnimatePresence>
                {flagging && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={spring.sheet} className="overflow-hidden">
                    <div className="rounded-3xl border border-rose/45 bg-rose/8 p-4">
                      <label className="eyebrow mb-1.5 block text-rose">Why is this payment not verifiable?</label>
                      <textarea
                        rows={2}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="UTR not found in the bank statement…"
                        className="w-full rounded-xl border hairline bg-surface px-3 py-2.5 text-[13px] ink outline-none focus:border-rose"
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="grid gap-3">
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  disabled={acting}
                  onClick={() => act("confirm")}
                  className="flex items-center justify-center gap-2 rounded-full bg-emerald-600 py-4 text-[14px] font-semibold text-white shadow-lift transition-colors hover:bg-emerald-700 disabled:opacity-60"
                >
                  <PackageCheck className="h-5 w-5" strokeWidth={1.9} />
                  {acting ? "Confirming…" : "Confirm Payment & Start Packing"}
                </motion.button>

                {!flagging ? (
                  <button onClick={() => setFlagging(true)} className="flex items-center justify-center gap-2 rounded-full border border-rose/45 py-3.5 text-[13px] font-semibold text-rose transition-colors hover:bg-rose/10">
                    <Flag className="h-4 w-4" strokeWidth={1.9} /> Flag / Reject Payment
                  </button>
                ) : (
                  <motion.button whileTap={{ scale: 0.97 }} disabled={acting} onClick={() => act("reject")} className="flex items-center justify-center gap-2 rounded-full bg-rose py-3.5 text-[13px] font-semibold text-white disabled:opacity-60">
                    <TriangleAlert className="h-4 w-4" strokeWidth={1.9} />
                    {acting ? "Flagging…" : "Reject & release stock"}
                  </motion.button>
                )}

                <a href={preview.owner_whatsapp_url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-full border hairline py-3 text-[13px] ink">
                  <MessageCircle className="h-4 w-4 text-emerald-600" strokeWidth={1.8} /> Message the customer first
                </a>
              </div>

              <p className="flex items-start gap-2 text-[11.5px] leading-relaxed ink-2">
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-deep dark:text-gold" strokeWidth={1.8} />
                Confirming marks the payment <span className="font-medium ink">VERIFIED</span>, advances the stepper to
                <span className="font-medium ink"> Payment Confirmed</span>, pushes a live SSE frame and queues the
                customer&rsquo;s WhatsApp. Flagging releases the reserved stock instead.
              </p>
            </>
          )}
        </div>
      </div>
    </Frame>
  );
}

function Row({ label, value, icon }: { label: string; value: string; icon?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-24 shrink-0 pt-0.5 eyebrow ink-2">{label}</span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[14px] font-medium ink">
        {icon && <MapPin className="h-3.5 w-3.5 shrink-0 ink-2" strokeWidth={1.8} />}
        <span className="truncate">{value}</span>
      </span>
    </div>
  );
}

function Frame({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn("mx-auto px-4 py-8 sm:px-6", wide ? "max-w-5xl" : "max-w-md")}>
      <div className="mb-6 flex items-center gap-2.5 lg:hidden">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-maroon to-maroon-light font-display text-[16px] text-gold-soft">P</span>
        <span className="eyebrow text-gold-deep dark:text-gold">Priya&rsquo;s Boutique · Owner</span>
      </div>
      {children}
    </div>
  );
}

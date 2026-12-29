import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ShoppingBag, Tag, Trash2, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/utils/cn";
import { CONFIG, inr } from "@/data/catalog";
import { spring } from "@/utils/motion";
import { useApp } from "@/context/App";
import { useCart } from "@/context/Cart";

/** Slide-over iOS bag drawer with hold progress, coupon entry and live totals. */

export function CartDrawer() {
  const { open, setOpen, lines, setQty, remove, totals, clear, couponCode, applyCoupon, couponError, clearCoupon, reservation } = useCart();
  const { products, navigate, toast } = useApp();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const byId = new Map(products.map((p) => [p.id, p]));
  const taxable = totals.subtotal + totals.addons - totals.discount;
  const gap = Math.max(0, CONFIG.free_shipping_above - taxable);
  const progress = Math.min(100, (taxable / CONFIG.free_shipping_above) * 100);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex justify-end" initial="hidden" animate="show" exit="hidden">
          <motion.div className="absolute inset-0 z-40 bg-[#1A090C]/60 backdrop-blur-sm" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />

          <motion.aside
            role="dialog"
            aria-label="Shopping bag"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={spring.sheet}
            className="relative z-50 flex h-full w-full max-w-md flex-col border-l border-[#2D1216]/10 bg-[#FDF9F0] text-[#2D1216] shadow-2xl"
          >
            <header className="flex items-center gap-3 border-b hairline px-5 py-4">
              <div>
                <h2 className="font-display text-[24px] leading-none ink">Your bag</h2>
                <p className="num mt-1 text-[12px] ink-2">{totals.count} piece{totals.count === 1 ? "" : "s"}{reservation ? " · stock held" : ""}</p>
              </div>
              {lines.length > 0 && (
                <button onClick={clear} className="ml-auto text-[12px] ink-2 underline-offset-2 hover:underline">Empty</button>
              )}
              <button onClick={() => setOpen(false)} aria-label="Close bag" className="grid h-9 w-9 place-items-center rounded-full border hairline ink-2">
                <X className="h-4 w-4" strokeWidth={1.8} />
              </button>
            </header>

            {lines.length > 0 && (
              <div className="border-b hairline bg-surface-2 px-5 py-3">
                <p className="text-[12.5px] ink">
                  {gap > 0 ? (
                    <>Add <span className="num font-semibold text-maroon dark:text-gold">{inr(gap)}</span> more for free shipping</>
                  ) : (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">Free shipping unlocked</span>
                  )}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-maroon to-gold" animate={{ width: `${progress}%` }} transition={spring.sheet} />
                </div>
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              {lines.length === 0 ? (
                <div className="grid h-full place-content-center gap-3 text-center">
                  <ShoppingBag className="mx-auto h-12 w-12 text-gold/60" strokeWidth={1.2} />
                  <p className="font-display text-[22px] ink">Nothing folded in yet</p>
                  <p className="mx-auto max-w-xs text-[13px] leading-relaxed ink-2">
                    Pattu sarees, Banaras tissue and bridal lehengas are all on the shelf.
                  </p>
                  <button onClick={() => { setOpen(false); navigate({ name: "storefront" }); }} className="mx-auto mt-1 rounded-full bg-maroon px-6 py-2.5 text-[13px] font-semibold text-ivory dark:bg-gold dark:text-obsidian">
                    Browse the collections
                  </button>
                </div>
              ) : (
                <ul className="space-y-3">
                  <AnimatePresence initial={false}>
                    {lines.map((line) => {
                      const product = byId.get(line.product_id);
                      if (!product) return null;
                      const m = line.customization.measurements;
                      const notes = [
                        line.customization.fall_pico ? "Fall & pico +₹250" : "",
                        line.customization.blouse_piece && !line.customization.fall_pico ? "Blouse piece" : "",
                        m && Object.values(m).some(Boolean)
                          ? `B${m.bust ?? "–"} W${m.waist ?? "–"} H${m.hip ?? "–"} L${m.length ?? "–"}`
                          : "",
                        line.customization.gift_wrap ? "Gift wrap" : "",
                      ].filter(Boolean);
                      return (
                        <motion.li
                          key={line.key}
                          layout
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, x: 40 }}
                          transition={spring.sheet}
                          className="flex gap-3 overflow-hidden rounded-2xl border hairline bg-surface p-3"
                        >
                          <img src={product.images[0]} alt="" className="h-24 w-20 shrink-0 rounded-xl object-cover" loading="lazy" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-display text-[16px] leading-snug ink">{product.name}</p>
                            <p className="mt-0.5 text-[11.5px] ink-2">{product.fabric}</p>
                            <p className="num mt-0.5 text-[11.5px] ink-2">Size {line.size}</p>
                            {notes.length > 0 && (
                              <ul className="mt-1.5 flex flex-wrap gap-1">
                                {notes.map((note) => (
                                  <li key={note} className="num rounded-full bg-gold/15 px-2 py-0.5 text-[10.5px] text-gold-deep dark:text-gold">{note}</li>
                                ))}
                              </ul>
                            )}
                            <div className="mt-2 flex items-center justify-between">
                              <div className="flex items-center rounded-full border hairline">
                                <button onClick={() => setQty(line.key, line.qty - 1)} className="grid h-8 w-8 place-items-center ink-2">−</button>
                                <span className="num w-6 text-center text-[13px] font-semibold ink">{line.qty}</span>
                                <button onClick={() => setQty(line.key, Math.min(product.stock || 20, line.qty + 1))} className="grid h-8 w-8 place-items-center ink-2">+</button>
                              </div>
                              <span className="num text-[15px] font-semibold ink">{inr(product.price * line.qty)}</span>
                            </div>
                          </div>
                          <button onClick={() => remove(line.key)} aria-label="Remove" className="self-start text-stone-400 transition-colors hover:text-rose">
                            <Trash2 className="h-4 w-4" strokeWidth={1.7} />
                          </button>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              )}
            </div>

            {lines.length > 0 && (
              <footer className="shrink-0 border-t border-[#2D1216]/10 bg-[#FDF9F0] px-5 py-4">
                {couponCode ? (
                  <div className="mb-3 flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[13px]">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">{couponCode} · −{inr(totals.discount)}</span>
                    <button onClick={clearCoupon} className="text-[12px] ink-2 underline">remove</button>
                  </div>
                ) : (
                  <div className="mb-3">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Tag className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ink-2" strokeWidth={1.8} />
                        <input
                          value={code}
                          onChange={(e) => setCode(e.target.value)}
                          placeholder="PRIYA10 · ZARI2500 · UPI50"
                          className="w-full rounded-xl border hairline bg-surface-2 py-2.5 pl-9 pr-3 text-[13px] uppercase ink outline-none focus:border-maroon dark:focus:border-gold"
                        />
                      </div>
                      <button
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          await applyCoupon(code);
                          setBusy(false);
                          setCode("");
                        }}
                        className="rounded-xl border hairline px-4 text-[13px] font-semibold ink transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        {busy ? "…" : "Apply"}
                      </button>
                    </div>
                    {couponError && <p className="mt-1.5 text-[11.5px] text-rose">{couponError}</p>}
                  </div>
                )}

                <dl className="num space-y-1.5 text-[13px]">
                  <Row label="Subtotal" value={inr(totals.subtotal)} />
                  {totals.addons > 0 && <Row label="Finishing add-ons" value={inr(totals.addons)} />}
                  {totals.discount > 0 && <Row label={`Coupon ${couponCode}`} value={`−${inr(totals.discount)}`} tone="emerald" />}
                  <Row label={`GST (${Math.round(CONFIG.gst_rate * 100)}%)`} value={inr(totals.gst)} />
                  <Row label="Shipping" value={totals.shipping === 0 ? "Free" : inr(totals.shipping)} tone={totals.shipping === 0 ? "emerald" : undefined} />
                  <Row label="App maintenance" value={inr(totals.maintenance_fee)} />
                  <div className="flex justify-between border-t hairline pt-2 text-[17px] font-semibold ink">
                    <dt>Total</dt>
                    <dd>{inr(totals.total)}</dd>
                  </div>
                </dl>

                <button
                  onClick={() => {
                    if (!lines.length) {
                      toast({ tone: "warn", title: "Bag is empty" });
                      return;
                    }
                    setOpen(false);
                    navigate({ name: "checkout" });
                  }}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-maroon py-3.5 text-[13px] font-semibold uppercase tracking-[0.12em] text-ivory transition-colors hover:bg-maroon-light dark:bg-gold dark:text-obsidian"
                >
                  Checkout securely
                  <ArrowRight className="h-4 w-4" strokeWidth={2} />
                </button>
                <p className="mt-2 text-center text-[11px] ink-2">UPI · QR · Cash on delivery · 10-min stock hold</p>
              </footer>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: "emerald" }) {
  return (
    <div className="flex justify-between">
      <dt className={cn("capitalize", tone === "emerald" ? "text-emerald-700 dark:text-emerald-400" : "ink-2")}>{label}</dt>
      <dd className={cn(tone === "emerald" ? "text-emerald-700 dark:text-emerald-400" : "ink")}>{value}</dd>
    </div>
  );
}

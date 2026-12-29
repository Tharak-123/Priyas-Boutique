import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Clock, ExternalLink, Mail, MapPin, MessageCircle, Navigation, Package, Phone, ShieldCheck, X } from "lucide-react";
import { cn } from "@/utils/cn";
import { spring } from "@/utils/motion";
import { useApp } from "@/context/App";
import { BrandLogo } from "@/components/BrandLogo";
import { PALETTE } from "@/data/catalog";

/**
 * "Visit the Store" sheet — the single source of truth for the showroom address,
 * shipping policy and privacy note. Every one of them renders Proddatur,
 * Andhra Pradesh because each reads from the store payload the API returns.
 */

type Tab = "visit" | "shipping" | "privacy";

export function StoreDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { editorial } = useApp();
  const [tab, setTab] = useState<Tab>("visit");
  const store = editorial?.store;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!store) return null;

  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(store.maps_query)}`;

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 z-40 bg-[#1A090C]/60 backdrop-blur-sm" onClick={onClose} />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Visit the store"
            initial={{ y: reducedY, scale: 0.97, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: reducedY, scale: 0.97, opacity: 0 }}
            transition={spring.sheet}
            className="relative z-50 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] border border-[#2D1216]/10 bg-[#FDF9F0] text-[#2D1216] shadow-2xl sm:rounded-[2rem]"
          >
            <header className="flex items-start gap-3 border-b hairline p-5">
              <BrandLogo size={44} variant="maroon" />
              <div className="min-w-0 flex-1">
                <p className="eyebrow text-gold-3">The showroom</p>
                <h2 className="mt-1 font-display text-[26px] leading-tight ink">Priya&rsquo;s Boutique</h2>
                <p className="num mt-0.5 text-[12.5px] ink-2">{store.label}</p>
              </div>
              <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full border hairline ink-2 hover:bg-crimson hover:text-ivory">
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </header>

            <div className="flex gap-1.5 px-5 pt-4">
              {([["visit", "Visit"], ["shipping", "Shipping"], ["privacy", "Privacy"]] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={cn("relative rounded-full px-4 py-2 text-[12.5px] font-semibold transition-colors", tab === key ? "text-ivory dark:text-crimson" : "ink-2")}
                >
                  {tab === key && <motion.span layoutId="store-tab" className="absolute inset-0 -z-10 rounded-full bg-crimson dark:bg-gold" transition={spring.pill} />}
                  {label}
                </button>
              ))}
            </div>

            <div className="p-5">
              <AnimatePresence mode="wait">
                <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
                  {tab === "visit" && (
                    <div className="space-y-4">
                      <div className="rounded-2xl border hairline bg-white/55 p-4 dark:bg-black/25">
                        <p className="flex items-start gap-2.5 text-[14px] leading-relaxed ink">
                          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-crimson dark:text-gold" strokeWidth={1.9} />
                          <span>
                            {store.address}
                            <span className="mt-1 block text-[12.5px] ink-2">{store.wafer}</span>
                          </span>
                        </p>
                        <p className="mt-3 flex items-center gap-2.5 text-[13px] ink-2">
                          <Clock className="h-4 w-4 shrink-0 text-gold-3" strokeWidth={1.9} /> {store.hours}
                        </p>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <a href={maps} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-full bg-crimson py-3.5 text-[12.5px] font-semibold text-ivory transition-colors hover:bg-crimson-2 dark:bg-gold dark:text-crimson">
                          <Navigation className="h-4 w-4" strokeWidth={1.9} /> Get directions
                        </a>
                        <a href={`https://wa.me/918309355542?text=${encodeURIComponent("Hi Priya's Boutique, I'd like to visit the Proddatur showroom.")}`} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-full border border-emerald-500/50 py-3.5 text-[12.5px] font-semibold text-emerald-700 dark:text-emerald-400">
                          <MessageCircle className="h-4 w-4" strokeWidth={1.9} /> WhatsApp the store
                        </a>
                        <a href={`tel:+918309355542`} className="flex items-center justify-center gap-2 rounded-full border hairline py-3.5 text-[12.5px] font-semibold ink">
                          <Phone className="h-4 w-4" strokeWidth={1.9} /> {store.phone}
                        </a>
                        <a href="mailto:tharakadurgareddymopuru@gmail.com" className="flex items-center justify-center gap-2 rounded-full border hairline py-3.5 text-[12.5px] font-semibold ink">
                          <Mail className="h-4 w-4" strokeWidth={1.9} /> Email
                        </a>
                      </div>

                      <p className="num text-center text-[11.5px] ink-2">
                        All orders dispatch from {store.label} · hand delivery available in and around Proddatur
                      </p>
                    </div>
                  )}

                  {tab === "shipping" && (
                    <ul className="space-y-3 text-[13px] leading-relaxed ink-2">
                      {[
                        ["Dispatch from Proddatur, Andhra Pradesh", "Every parcel is steamed, zari-checked and muslin-folded at the showroom before it leaves."],
                        ["Free above ₹2,500", "Otherwise a flat ₹99. Metro deliveries land in 3–6 working days, elsewhere 5–8."],
                        ["Made-to-measure pieces", "Add 2 working days for fall & pico, 7–12 for full stitching. These are non-returnable once the bench starts."],
                        ["7-day returns", "Unworn, tags on. We arrange pickup free above ₹5,000."],
                      ].map(([title, body]) => (
                        <li key={title} className="flex gap-3 rounded-2xl border hairline bg-white/50 p-3.5 dark:bg-black/25">
                          <Package className="mt-0.5 h-4 w-4 shrink-0 text-crimson dark:text-gold" strokeWidth={1.9} />
                          <span>
                            <span className="block text-[13.5px] font-semibold ink">{title}</span>
                            {body}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {tab === "privacy" && (
                    <div className="space-y-3 text-[13px] leading-relaxed ink-2">
                      <p className="flex items-center gap-2 text-[13.5px] font-semibold ink">
                        <ShieldCheck className="h-4 w-4 text-crimson dark:text-gold" strokeWidth={1.9} /> How your details are used
                      </p>
                      <p>Your name, WhatsApp number and delivery address are used only to fulfil and deliver this order from our Proddatur, Andhra Pradesh showroom.</p>
                      <p>UPI references (UTRs) are stored against the order so a payment can be matched and refunded. Verification links are signed, expire in 24 hours and work exactly once.</p>
                      <p>We never sell or share customer data. Order history on this device lives in your browser until you clear it.</p>
                      <p>To request a copy or deletion, WhatsApp the studio on {store.phone}.</p>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              <a href={maps} target="_blank" rel="noopener noreferrer" className="mt-5 flex items-center justify-center gap-1.5 text-[12px] ink-2 underline underline-offset-4 hover:text-crimson dark:hover:text-gold">
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.9} /> Open {store.label} in Maps
              </a>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const reducedY = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 8 : "70%";

export { PALETTE };

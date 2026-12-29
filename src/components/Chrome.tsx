import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Heart, LayoutGrid, Menu, MessageCircle, Moon, Search, ShoppingBag, Sun, X } from "lucide-react";
import { cn } from "@/utils/cn";
import { spring } from "@/utils/motion";
import { useApp } from "@/context/App";
import { useCart } from "@/context/Cart";
import { useTheme } from "@/context/Theme";
import { useWishlist } from "@/context/Wishlist";
import { BrandLogo } from "@/components/BrandLogo";
import { DeveloperShowcaseModal } from "@/components/DeveloperShowcaseModal";
import { PALETTE, inr } from "@/data/catalog";

const NAV: Array<[string, string]> = [
  ["Archive", "archive"],
  ["Try the Look", "try-the-look"],
  ["Silks", "pick-a-silk"],
  ["The Rack", "the-rack"],
  ["Film", "muse-film"],
  ["Reels", "muse-reels"],
  ["Bridal", "bridal"],
];

/** Frosted glass pill navbar — floats over the hero, condenses on scroll. */
export function Header({ query, onQuery, onVisitStore, solid = false }: { query: string; onQuery: (v: string) => void; onVisitStore: () => void; solid?: boolean }) {
  const { totals, setOpen } = useCart();
  const wishlist = useWishlist();
  const { theme, toggle } = useTheme();
  const reduced = useReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const solidHeader = solid || scrolled;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const jump = (id: string) => {
    setMenu(false);
    document.getElementById(id)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] px-3 pt-3 sm:px-5 sm:pt-4">
      <div
        className={cn(
          "pointer-events-auto mx-auto flex max-w-[92rem] items-center gap-2 rounded-full border px-3 py-2 transition-all duration-300 sm:gap-3 sm:px-4",
          solidHeader
            ? "glass-deep border-white/25 shadow-[0_18px_50px_-24px_rgba(20,16,16,0.55)] dark:border-white/12"
            : "border-[#2D1216]/10 bg-[#FDF9F0]/85 backdrop-blur-md",
        )}
      >
        <button onClick={() => window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" })} aria-label="Priya's Boutique home" className="shrink-0">
          <BrandLogo size={scrolled ? 34 : 38} variant={scrolled ? "maroon" : "gold"} />
        </button>

        <nav className="ml-1 hidden items-center gap-0.5 lg:flex">
          {NAV.map(([label, id]) => (
            <button
              key={id}
              onClick={() => jump(id)}
              className={cn(
                "rounded-full px-3 py-2 text-[12.5px] font-medium transition-colors",
                solidHeader ? "ink-2 hover:bg-black/5 hover:ink dark:hover:bg-white/8" : "text-[#2D1216] hover:bg-[#2D1216]/5 hover:text-[#2D1216]",
              )}
            >
              {label}
            </button>
          ))}
        </nav>

        <label
          className={cn(
            "ml-auto hidden items-center gap-2 rounded-full px-3 py-1.5 xl:flex",
            solidHeader ? "border hairline bg-white/70 dark:bg-black/30" : "border border-white/25 bg-white/12",
          )}
        >
          <Search className={cn("h-3.5 w-3.5", solidHeader ? "ink-2" : "text-[#2D1216]/70")} strokeWidth={1.9} />
          <input
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Search silks…"
            className={cn("w-32 bg-transparent text-[12.5px] outline-none 2xl:w-44", solidHeader ? "ink placeholder:ink-2" : "text-[#2D1216] placeholder:text-[#2D1216]/60")}
          />
        </label>

        <div className={cn("ml-auto flex items-center gap-1.5 xl:ml-2")}>
          <button
            onClick={onVisitStore}
            className={cn(
              "mr-1 hidden shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-[11.5px] font-semibold uppercase tracking-[0.12em] transition-all hover:-translate-y-0.5 md:inline-flex",
              solidHeader ? "bg-crimson text-ivory hover:bg-crimson-2" : "bg-white/90 text-crimson hover:bg-gold",
            )}
          >
            Visit the Store
          </button>

          <button onClick={() => jump("archive")} aria-label="Wishlist" className={cn("relative hidden h-9 w-9 place-items-center rounded-full transition-colors sm:grid", solidHeader ? "ink-2 hover:bg-black/5 hover:ink dark:hover:bg-white/10" : "text-[#2D1216] hover:bg-[#2D1216]/5")}>
            <Heart className={cn("h-4 w-4", wishlist.count > 0 && (scrolled ? "fill-crimson text-crimson" : "fill-gold text-gold"))} strokeWidth={1.8} />
            {wishlist.count > 0 && (
              <span key={wishlist.count} className="count-flash num absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-crimson">
                {wishlist.count}
              </span>
            )}
          </button>

          <button data-cart-anchor onClick={() => setOpen(true)} aria-label={`Open bag, ${totals.count} items`} className={cn("relative grid h-9 w-9 place-items-center rounded-full transition-colors", solidHeader ? "ink-2 hover:bg-black/5 hover:ink dark:hover:bg-white/10" : "text-[#2D1216] hover:bg-[#2D1216]/5")}>
            <ShoppingBag className="h-4 w-4" strokeWidth={1.8} />
            {totals.count > 0 && (
              <span key={totals.count} className="count-flash num absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-crimson">
                {totals.count}
              </span>
            )}
          </button>

          <button onClick={toggle} aria-label={`Theme: ${theme === "ios" ? "iOS structured" : theme}`} title={`Theme: ${theme === "ios" ? "iOS structured" : theme}. Click to change`} className={cn("grid h-9 w-9 place-items-center rounded-full transition-colors", solidHeader ? "ink-2 hover:bg-black/5 hover:ink dark:hover:bg-white/10" : "text-[#2D1216] hover:bg-[#2D1216]/5")}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={theme} initial={{ rotate: -80, opacity: 0, scale: 0.7 }} animate={{ rotate: 0, opacity: 1, scale: 1 }} exit={{ rotate: 80, opacity: 0, scale: 0.7 }} transition={{ duration: 0.2 }}>
                {theme === "ios" ? <LayoutGrid className="h-4 w-4" strokeWidth={1.8} /> : theme === "dark" ? <Sun className="h-4 w-4" strokeWidth={1.8} /> : <Moon className="h-4 w-4" strokeWidth={1.8} />}
              </motion.span>
            </AnimatePresence>
          </button>

          <button onClick={() => setMenu((v) => !v)} aria-label="Menu" className={cn("grid h-9 w-9 place-items-center rounded-full lg:hidden", solidHeader ? "ink hover:bg-black/5 dark:hover:bg-white/10" : "text-[#2D1216] hover:bg-[#2D1216]/5")}>
            {menu ? <X className="h-4 w-4" strokeWidth={2} /> : <Menu className="h-4 w-4" strokeWidth={2} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menu && (
          <motion.nav
            initial={{ opacity: 0, y: -12, height: 0 }}
            animate={{ opacity: 1, y: 0, height: "auto" }}
            exit={{ opacity: 0, y: -12, height: 0 }}
            transition={spring.sheet}
            className="glass-deep pointer-events-auto mx-auto mt-2 max-w-[92rem] overflow-hidden rounded-3xl border hairline p-4 shadow-lift lg:hidden"
          >
            <div className="mb-3 flex items-center gap-2 rounded-full border hairline bg-white/70 px-3.5 py-2.5 dark:bg-black/30">
              <Search className="h-4 w-4 ink-2" strokeWidth={1.8} />
              <input value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Search the boutique…" className="w-full bg-transparent text-[14px] ink outline-none" />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {NAV.map(([label, id]) => (
                <button key={id} onClick={() => jump(id)} className="rounded-2xl border hairline px-3 py-2.5 text-left text-[13px] ink hover:border-gold/60">
                  {label}
                </button>
              ))}
            </div>
            <button onClick={() => { setMenu(false); onVisitStore(); }} className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-crimson py-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-ivory">
              Visit the Store · Proddatur
            </button>
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  );
}

const TICKER = ["TRY THE LOOK", "PURE ZARI", "BRIDAL", "PATTU SAREES", "BANARASI", "LEHENGAS"];

export function GoldTicker() {
  return (
    <div className="fixed inset-x-0 bottom-0 z-[65] h-9 overflow-hidden border-t border-gold/30" style={{ background: "linear-gradient(90deg,#3F0A13,#5C0F1C 22%,#5C0F1C 78%,#3F0A13)" }}>
      <div className="ticker-track h-full items-center" style={{ animationDuration: "34s" }}>
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 items-center">
            {TICKER.map((label) => (
              <span key={`${copy}-${label}`} className="flex items-center gap-3 whitespace-nowrap px-7 text-[11px] font-semibold uppercase tracking-[0.28em] text-gold">
                ◆ {label}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Footer({ onVisitStore }: { onVisitStore: () => void }) {
  const { navigate, editorial } = useApp();
  const [showcase, setShowcase] = useState(false);
  const store = editorial?.store;

  return (
    <>
      <footer className="relative overflow-hidden bg-[#150c10] pb-14 pt-20 text-ivory">
        <div className="weave-field pointer-events-none absolute inset-0 opacity-[0.05]" />

        <div className="relative mx-auto max-w-[100rem] px-4 text-center sm:px-8">
          <h2 className="wordmark-emboss select-none font-display text-[clamp(2.3rem,11.5vw,10rem)] font-bold leading-[0.84] tracking-[-0.03em]">
            PRIYA&rsquo;S
            <br />
            BOUTIQUE
          </h2>
          <p className="mt-6 font-display text-[clamp(1rem,2.2vw,1.45rem)] italic text-gold-soft/80">
            Silk for the woven divine — Proddatur, Andhra Pradesh
          </p>
        </div>

        <div className="relative mt-12">
          <div className="korvai-band w-full opacity-95" />
          <span className="block h-px w-full bg-gold/40" />
        </div>

        <div className="relative mx-auto mt-12 grid max-w-[100rem] gap-10 px-4 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr_1.1fr]">
          <div>
            <BrandLogo size={46} variant="gold" wordmark />
            <p className="mt-4 max-w-sm text-[13px] leading-relaxed text-ivory/60">
              A family showroom buying at the loom from weaver families across Kanchipuram, Varanasi, Gadwal and
              Bhuj. The weaver&rsquo;s name goes on the invoice.
            </p>
            <button onClick={onVisitStore} className="mt-5 inline-flex items-center gap-2 rounded-full border border-gold/45 bg-gold/10 px-5 py-2.5 text-[12.5px] font-semibold text-gold-soft transition-transform hover:-translate-y-0.5">
              <MapPinLike /> Visit the Store
            </button>
          </div>

          <FootCol
            title="Sections"
            items={NAV.map(([label, id]) => [
              label,
              () => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }),
            ])}
          />
          <FootCol
            title="Orders"
            items={[
              ["Track an order", () => navigate({ name: "track", orderId: localStorage.getItem("pb.lastOrder") ?? "" })],
              ["Checkout", () => navigate({ name: "checkout" })],
              ["Owner verification", () => navigate({ name: "verify", orderId: "", token: "" })],
              ["Admin console", () => navigate({ name: "admin" })],
              ["Shipping & returns", onVisitStore],
              ["Privacy", onVisitStore],
            ]}
          />

          <div>
            <h4 className="eyebrow mb-3 text-gold">The showroom</h4>
            <address className="space-y-2 text-[13px] not-italic text-ivory/60">
              <p>{store?.address ?? "Proddatur, Andhra Pradesh"}</p>
              <p className="num">{store?.phone ?? "+91 83093 55542"}</p>
              <p>{store?.hours ?? "Mon–Sat, 10:00–20:00 IST"}</p>
            </address>
            <a
              href="https://wa.me/918309355542"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-400/45 bg-emerald-500/10 px-4 py-2.5 text-[12.5px] font-semibold text-emerald-300 transition-transform hover:-translate-y-0.5"
            >
              <MessageCircle className="h-4 w-4" strokeWidth={1.8} /> WhatsApp support
            </a>
          </div>
        </div>

        {/*
         * Developer credit. Deliberately inside a `relative z-50` wrapper with the
         * button as `relative z-50` too, so nothing in the footer (the korvai band,
         * the ambient weave layer, the fixed ticker) can intercept the click.
         */}
        <div className="relative z-50 mx-auto mt-14 max-w-[100rem] border-t border-white/8 px-4 pt-7 sm:px-8">
          <div className="flex flex-wrap items-center gap-4">
            <p className="num text-[11.5px] text-ivory/45">
              © {new Date().getFullYear()} Priya&rsquo;s Boutique · {store?.label ?? "Proddatur, Andhra Pradesh"} · All prices in INR
            </p>
            <button
              type="button"
              onClick={() => setShowcase(true)}
              aria-haspopup="dialog"
              className="group relative z-50 ml-auto inline-flex items-center gap-2.5 rounded-full border border-gold/45 bg-gold/10 px-5 py-2.5 text-[12.5px] font-medium text-gold-soft transition-all hover:-translate-y-0.5 hover:border-gold hover:bg-gold/20 hover:shadow-lift focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              <span>Engineered by</span>
              <span className="font-semibold text-ivory">Tharaka Durga Reddy Mopuri</span>
              <motion.span aria-hidden animate={{ scale: [1, 1.25, 1] }} transition={{ repeat: Infinity, duration: 2.1, ease: "easeInOut" }} className="text-rose">
                ♥
              </motion.span>
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:rotate-45" strokeWidth={1.9} />
            </button>
          </div>
        </div>
      </footer>

      <DeveloperShowcaseModal open={showcase} onClose={() => setShowcase(false)} />
    </>
  );
}

function MapPinLike() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.9} aria-hidden>
      <path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

function FootCol({ title, items }: { title: string; items: Array<[string, () => void]> }) {
  return (
    <div>
      <h4 className="eyebrow mb-3 text-gold">{title}</h4>
      <ul className="space-y-2">
        {items.map(([label, action]) => (
          <li key={label}>
            <button onClick={action} className="text-left text-[13px] text-ivory/60 transition-colors hover:text-gold-soft">
              {label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-14 left-1/2 z-[105] flex w-[min(92vw,25rem)] -translate-x-1/2 flex-col gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            layout
            onClick={() => dismissToast(t.id)}
            initial={{ opacity: 0, y: 26, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={spring.sheet}
            className={cn(
              "glass-deep pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3 text-left shadow-lift",
              t.tone === "success" && "border-emerald-500/50",
              t.tone === "info" && "border-gold/50",
              t.tone === "warn" && "border-rose/55",
            )}
          >
            <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", t.tone === "success" ? "bg-emerald-500" : t.tone === "warn" ? "bg-rose" : "bg-gold")} />
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold ink">{t.title}</span>
              {t.message && <span className="block truncate text-[12px] ink-2">{t.message}</span>}
            </span>
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}

export { PALETTE, inr };

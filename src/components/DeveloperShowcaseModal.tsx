import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Briefcase, Mail, MessageCircle, Phone, Server, Sparkles, X } from "lucide-react";

/* lucide-react v1 removed brand marks, so the three profile glyphs are inline. */
const GithubIcon = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
    <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .83-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.92-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.93.36.31.68.92.68 1.86v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
  </svg>
);
const LinkedinIcon = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
    <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3V9Zm6.5 0h3.83v1.64h.05c.53-.95 1.83-1.95 3.77-1.95 4.03 0 4.78 2.5 4.78 5.75V21h-4v-5.35c0-1.28-.02-2.92-1.83-2.92-1.83 0-2.11 1.38-2.11 2.81V21h-4V9Z" />
  </svg>
);
const InstagramIcon = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
    <path d="M12 2.16c3.2 0 3.58.01 4.85.07 1.17.05 1.96.24 2.65.51.72.28 1.33.66 1.94 1.27.61.61.99 1.22 1.27 1.94.27.69.46 1.48.51 2.65.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.24 1.96-.51 2.65a5.2 5.2 0 0 1-1.27 1.94 5.2 5.2 0 0 1-1.94 1.27c-.69.27-1.48.46-2.65.51-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.96-.24-2.65-.51a5.2 5.2 0 0 1-1.94-1.27 5.2 5.2 0 0 1-1.27-1.94c-.27-.69-.46-1.48-.51-2.65C2.17 15.58 2.16 15.2 2.16 12s.01-3.58.07-4.85c.05-1.17.24-1.96.51-2.65.28-.72.66-1.33 1.27-1.94A5.2 5.2 0 0 1 5.95 2.28c.69-.27 1.48-.46 2.65-.51C9.87 2.17 10.25 2.16 12 2.16Zm0 1.98c-3.15 0-3.5.01-4.74.07-.9.04-1.5.2-2.03.41-.51.2-.88.44-1.26.82-.38.38-.62.75-.82 1.26-.21.53-.37 1.13-.41 2.03-.06 1.24-.07 1.59-.07 4.74s.01 3.5.07 4.74c.04.9.2 1.5.41 2.03.2.51.44.88.82 1.26.38.38.75.62 1.26.82.53.21 1.13.37 2.03.41 1.24.06 1.59.07 4.74.07s3.5-.01 4.74-.07c.9-.04 1.5-.2 2.03-.41.51-.2.88-.44 1.26-.82.38-.38.62-.75.82-1.26.21-.53.37-1.13.41-2.03.06-1.24.07-1.59.07-4.74s-.01-3.5-.07-4.74c-.04-.9-.2-1.5-.41-2.03a3.4 3.4 0 0 0-.82-1.26 3.4 3.4 0 0 0-1.26-.82c-.53-.21-1.13-.37-2.03-.41-1.24-.06-1.59-.07-4.74-.07Zm0 3.37a5.09 5.09 0 1 1 0 10.18 5.09 5.09 0 0 1 0-10.18Zm0 1.98a3.11 3.11 0 1 0 0 6.22 3.11 3.11 0 0 0 0-6.22Zm5.36-2.42a1.19 1.19 0 1 1 0 2.38 1.19 1.19 0 0 1 0-2.38Z" />
  </svg>
);
import { cn } from "@/utils/cn";
import { DEVELOPER, PALETTE } from "@/data/catalog";
import { pingHealth, getMode } from "@/api/client";
import { spring } from "@/utils/motion";

/**
 * iOS-style glassmorphic developer showcase.
 *
 * Entrance runs on the shared damped spring, the ambient orb drifts, and a live
 * probe hits the FastAPI `/health` every 4s so the latency chip is a real
 * round-trip measurement rather than decoration. Closes on backdrop click,
 * the × button and Escape.
 */

interface Props {
  open: boolean;
  onClose: () => void;
}

export function DeveloperShowcaseModal({ open, onClose }: Props) {
  const [latency, setLatency] = useState<number | null>(null);
  const [probing, setProbing] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const run = async () => {
      setProbing(true);
      const ms = await pingHealth();
      if (!alive) return;
      setLatency(ms);
      setProbing(false);
    };
    void run();
    const timer = window.setInterval(run, 4000);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  const tone = probing ? "probing" : latency === null ? "unknown" : latency < 40 ? "fast" : latency < 140 ? "ok" : "slow";

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-end overflow-y-auto sm:place-items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="absolute inset-0 z-40 bg-[#1A090C]/60 backdrop-blur-sm" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />

          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label="About the developer"
            initial={{ y: 52, scale: 0.96, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 36, scale: 0.97, opacity: 0 }}
            transition={spring.sheet}
            className="relative z-50 w-full max-w-lg overflow-hidden rounded-t-[2rem] border border-[#2D1216]/10 bg-[#FDF9F0] text-[#2D1216] shadow-2xl sm:rounded-[2rem]"
          >
            {/* ambient gold orb */}
            <motion.span
              aria-hidden
              className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full blur-3xl"
              style={{ background: `radial-gradient(circle, ${PALETTE.gold}55, transparent 68%)` }}
              animate={{ y: [0, 14, 0], opacity: [0.7, 0.95, 0.7] }}
              transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
            />
            <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/75 to-transparent" />

            <button
              onClick={onClose}
              aria-label="Close"
              className="absolute right-4 top-4 z-10 grid h-9 w-9 place-items-center rounded-full border hairline ink-2 transition-colors hover:bg-crimson hover:text-ivory"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>

            <div className="relative p-6 sm:p-8">
              {/* card */}
              <div className="flex items-start gap-4">
                <motion.div
                  initial={{ rotate: -8, scale: 0.85, opacity: 0 }}
                  animate={{ rotate: 0, scale: 1, opacity: 1 }}
                  transition={{ ...spring.bounce, delay: 0.08 }}
                  className="relative grid h-[68px] w-[68px] shrink-0 place-items-center overflow-hidden rounded-2xl font-display text-[26px] text-gold-soft shadow-lift"
                  style={{ background: `linear-gradient(140deg, ${PALETTE.crimson}, ${PALETTE.crimson2} 55%, #2a070e)` }}
                >
                  <span className="weave-field absolute inset-0 opacity-25" />
                  <span className="relative">TB</span>
                  <span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full border-2 border-[var(--surface-2)] bg-gold text-[11px] font-bold text-crimson">✓</span>
                </motion.div>

                <div className="min-w-0 flex-1 pr-8">
                  <p className="eyebrow text-gold-3">Engineered by</p>
                  <h2 className="mt-1.5 font-display text-[clamp(1.5rem,4.4vw,1.85rem)] leading-tight ink">{DEVELOPER.name}</h2>
                  <p className="mt-1 flex items-center gap-1.5 text-[13px] ink-2">
                    <Briefcase className="h-3.5 w-3.5 text-crimson dark:text-gold" strokeWidth={1.9} />
                    {DEVELOPER.role}
                  </p>
                </div>
              </div>

              <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring.sheet, delay: 0.14 }} className="mt-5 text-[13.5px] leading-relaxed ink-2">
                {DEVELOPER.summary}
              </motion.p>

              {/* live API health + latency */}
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "num inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-[12px] font-semibold transition-colors",
                    tone === "fast" && "border-emerald-500/50 text-emerald-700 dark:text-emerald-400",
                    tone === "ok" && "border-gold/55 text-gold-3",
                    tone === "slow" && "border-amber-500/55 text-amber-700 dark:text-amber-400",
                    (tone === "probing" || tone === "unknown") && "hairline ink-2",
                  )}
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", tone === "fast" || tone === "ok" ? "bg-emerald-500 island-pulse" : "bg-stone-400")} />
                  FastAPI /health · {latency === null ? "—" : latency} ms
                </span>
                <span className="rounded-full border hairline px-3.5 py-2 text-[12px] ink-2">
                  {getMode() === "remote" ? "Live SQLite backend" : "Offline mirror"}
                </span>
              </div>

              {/* stack */}
              <div className="mt-5">
                <p className="eyebrow mb-2.5 ink-2">Stack behind this build</p>
                <div className="flex flex-wrap gap-1.5">
                  {DEVELOPER.stack.map((item, i) => {
                    const Icon = [Server, Sparkles, GithubIcon][i % 3];
                    return (
                      <motion.span
                        key={item}
                        initial={{ opacity: 0, y: 8, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ ...spring.pill, delay: 0.18 + i * 0.032 }}
                        whileHover={{ y: -3 }}
                        className="inline-flex items-center gap-1.5 rounded-full border hairline bg-white/55 px-2.5 py-1.5 text-[11.5px] font-medium ink dark:bg-black/25"
                      >
                        <Icon className="h-3 w-3 text-gold-3" strokeWidth={1.9} />
                        {item}
                      </motion.span>
                    );
                  })}
                </div>
              </div>

              {/* contact rail — every external link opens safely in a new tab */}
              <div className="mt-6 grid gap-2 sm:grid-cols-2">
                <a href={`tel:${DEVELOPER.phone}`} className="flex items-center gap-3 rounded-2xl border hairline bg-white/55 px-3.5 py-3 transition-transform hover:-translate-y-0.5 dark:bg-black/25">
                  <Phone className="h-4 w-4 text-crimson dark:text-gold" strokeWidth={1.9} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold ink">Call</span>
                    <span className="num block text-[11.5px] ink-2">{DEVELOPER.phoneDisplay}</span>
                  </span>
                </a>
                <a href={DEVELOPER.whatsappUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl border border-emerald-500/45 bg-emerald-500/10 px-3.5 py-3 transition-transform hover:-translate-y-0.5">
                  <MessageCircle className="h-4 w-4 text-emerald-700 dark:text-emerald-400" strokeWidth={1.9} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold ink">WhatsApp</span>
                    <span className="num block text-[11.5px] ink-2">{DEVELOPER.phoneDisplay}</span>
                  </span>
                </a>
                <a href={`mailto:${DEVELOPER.email}`} className="flex items-center gap-3 rounded-2xl border hairline bg-white/55 px-3.5 py-3 transition-transform hover:-translate-y-0.5 dark:bg-black/25">
                  <Mail className="h-4 w-4 text-gold-3" strokeWidth={1.9} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold ink">Email</span>
                    <span className="block truncate text-[11.5px] ink-2">{DEVELOPER.email}</span>
                  </span>
                </a>
                <a href={DEVELOPER.linkedin} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl border hairline bg-white/55 px-3.5 py-3 transition-transform hover:-translate-y-0.5 dark:bg-black/25">
                  <LinkedinIcon className="h-4 w-4 text-sky-700 dark:text-sky-400" />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold ink">LinkedIn</span>
                    <span className="block truncate text-[11.5px] ink-2">tharaka-durga-reddy-mopuri</span>
                  </span>
                </a>
                <a href={DEVELOPER.instagram} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl border hairline bg-white/55 px-3.5 py-3 transition-transform hover:-translate-y-0.5 dark:bg-black/25 sm:col-span-2">
                  <InstagramIcon className="h-4 w-4 text-rose" />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold ink">Instagram</span>
                    <span className="block truncate text-[11.5px] ink-2">@tharaka_durga_</span>
                  </span>
                </a>
              </div>

              <a
                href={DEVELOPER.github}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-crimson py-3.5 text-[12.5px] font-semibold uppercase tracking-[0.14em] text-ivory transition-colors hover:bg-crimson-2 dark:bg-gold dark:text-crimson"
              >
                <GithubIcon className="h-4 w-4" />
                View the repository
              </a>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default DeveloperShowcaseModal;

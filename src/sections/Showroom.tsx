import { Suspense, lazy, useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowRight, ArrowUpRight, MapPin, ChevronRight } from "lucide-react";
import { inr } from "@/data/catalog";
import { fadeUp, spring, staggerParent } from "@/utils/motion";
import { useApp } from "@/context/App";
import { WebGLErrorBoundary } from "@/components/WebGLErrorBoundary";
import { SilkFallback } from "@/components/WebGLErrorBoundary";
import type { Product } from "@/types";

const SilkHero3D = lazy(() => import("@/three/SilkHero3D"));

/** §1 Hero — full-bleed heritage showroom, glass pill nav sits above it. */
export function Hero() {
  const { editorial } = useApp();
  const reduced = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const hero = editorial?.hero;

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const img = useTransform(scrollYProgress, [0, 1], ["0%", reduced ? 0 : "18%"]);
  const copy = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : 90]);
  const shade = useTransform(scrollYProgress, [0, 1], [0.62, reduced ? 0.62 : 0.9]);

  const [failed, setFailed] = useState(false);
  const src = failed ? (hero?.fallback_images?.[0] ?? hero?.image) : hero?.image;

  if (!hero) return null;

  return (
    <section id="hero" ref={ref} className="relative isolate -mt-[76px] h-[100svh] min-h-[640px] overflow-hidden bg-[#FDF9F0] pt-[76px]">
      {/* backdrop */}
      <motion.div style={{ y: img }} className="absolute inset-0 z-0 scale-110">
        {!failed ? (
          <img
            src={src}
            alt="Priya's Boutique heritage showroom in Proddatur — silk-stacked shelves and draped mannequins"
            className="h-full w-full object-cover"
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="h-full w-full" style={{ background: "radial-gradient(80% 60% at 50% 20%, #FFF8E8, #F1E2C2 55%, #D4AF37)" }}>
            <span className="brocade absolute inset-0 opacity-20" />
          </div>
        )}
      </motion.div>
      <motion.div style={{ opacity: shade }} className="absolute inset-0 z-0 bg-gradient-to-b from-[#FDF9F0]/92 via-[#FDF9F0]/78 to-[#FDF9F0]/94" />
      <div className="weave-field pointer-events-none absolute inset-0 z-0 opacity-[0.08]" />

      {/* living silk ribbon drifting over the showroom plate */}
      <div className="pointer-events-none absolute inset-0 z-0 opacity-25 mix-blend-multiply">
        <WebGLErrorBoundary fallback={<SilkFallback caption="" />}>
          <Suspense fallback={null}>
            <SilkHero3D className="h-full w-full" />
          </Suspense>
        </WebGLErrorBoundary>
      </div>

      {/* copy */}
      <motion.div style={{ y: copy }} className="relative z-10 mx-auto flex h-full max-w-[100rem] flex-col justify-end px-4 pb-28 sm:px-8 lg:pb-32">
        <motion.div variants={staggerParent} initial="hidden" animate="show" className="max-w-3xl">
          <motion.span variants={fadeUp} className="inline-flex items-center gap-2 rounded-full border border-[#2D1216]/10 bg-[#FDF9F0]/75 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.2em] text-[#2D1216] backdrop-blur-md">
            <MapPin className="h-3.5 w-3.5 text-gold" strokeWidth={1.9} />
            {hero.location}
          </motion.span>

          <motion.h1 variants={fadeUp} className="mt-6 font-display text-[clamp(3.1rem,10.5vw,9rem)] font-semibold leading-[0.9] tracking-[-0.025em] text-[#2D1216]">
            Woven for
            <br />
            the <span className="italic text-[#9A6F1B]">Divine.</span>
          </motion.h1>

          <motion.p variants={fadeUp} className="mt-6 max-w-xl text-[15.5px] leading-relaxed text-[#2D1216] sm:text-[17px]">
            Temple looms, handwoven mulberry and real zari — kept the way they were made. Our heritage showroom in{" "}
            <span className="font-medium text-[#2D1216]">{hero.location}</span> holds every bolt, and the same silk is
            folded out for you here.
          </motion.p>

          <motion.div variants={fadeUp} className="mt-9 flex flex-wrap gap-3">
            <button
              onClick={() => document.getElementById("try-the-look")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" })}
              className="group inline-flex items-center gap-2.5 rounded-full bg-crimson px-7 py-4 text-[12.5px] font-semibold uppercase tracking-[0.14em] text-ivory shadow-lift transition-all hover:bg-crimson-2 hover:shadow-[0_20px_50px_-18px_rgba(92,15,28,0.8)]"
            >
              Try the Look
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" strokeWidth={2.2} />
            </button>
            <button
              onClick={() => document.getElementById("the-rack")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" })}
              className="group inline-flex items-center gap-2.5 rounded-full bg-white px-7 py-4 text-[12.5px] font-semibold uppercase tracking-[0.14em] text-crimson shadow-lift transition-all hover:bg-gold-soft"
            >
              Browse the Rack
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" strokeWidth={2.2} />
            </button>
          </motion.div>
        </motion.div>
      </motion.div>

      {/* maroon ticker of gold section names */}
      <div className="absolute inset-x-0 bottom-0 z-10 h-11 overflow-hidden border-t border-gold/25 hero-ticker">
        <div className="ticker-track h-full items-center" style={{ animationDuration: "30s" }}>
          {[0, 1].map((copy2) => (
            <div key={copy2} className="flex shrink-0 items-center">
              {hero.ticker.map((label) => (
                <button
                  key={`${copy2}-${label}`}
                  onClick={() => {
                    const id =
                      label === "TRY THE LOOK" ? "try-the-look" : label === "BRIDAL" ? "bridal" : label === "PATTU SAREES" ? "pick-a-silk" : "the-rack";
                    document.getElementById(id)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
                  }}
                  className="flex items-center gap-4 whitespace-nowrap px-8 text-[11.5px] font-semibold uppercase tracking-[0.26em] text-gold transition-colors hover:text-gold-soft"
                >
                  {label}
                  <ChevronRight className="h-3 w-3 opacity-50" strokeWidth={2.4} />
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** §2 Six Moods — gopuram-arched windows with a kalash finial crown. */
export function SixMoods({ onOpen }: { onOpen: (p: Product) => void }) {
  const { editorial, products } = useApp();
  const reduced = useReducedMotion();
  const moods = editorial?.moods ?? [];
  if (!moods.length) return null;

  return (
    <section id="archive" className="relative bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-[100rem] px-4 sm:px-8">
        <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr] lg:items-end">
          <div>
            <p className="eyebrow text-crimson/70">The Priya&rsquo;s Boutique Archive</p>
            <h2 className="mt-4 font-display text-[clamp(2.4rem,6vw,4.6rem)] font-semibold leading-[0.98] tracking-[-0.02em] text-[#141010]">
              Six Moods.{" "}
              <span
                className="bg-clip-text text-transparent"
                style={{ backgroundImage: "linear-gradient(96deg, #5C0F1C 8%, #8B1522 42%, #D4AF37 88%)" }}
              >
                Timeless Drapes
              </span>
            </h2>
          </div>
          <p className="font-display text-[clamp(1.15rem,2.2vw,1.7rem)] italic leading-snug text-[#5C0F1C] lg:text-right">
            {editorial?.moods_tagline}
          </p>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:gap-7">
          {moods.map((mood, i) => {
            const product = products.find((p) => p.id === mood.product_id);
            return (
              <motion.button
                key={mood.key}
                onClick={() => product && onOpen(product)}
                initial={{ opacity: 0, y: reduced ? 0 : 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-70px" }}
                transition={{ ...spring.gentle, delay: reduced ? 0 : i * 0.07 }}
                whileHover={reduced ? undefined : { y: -10 }}
                className="group text-left"
              >
                {/* finial + gopuram arch */}
                <div className="relative">
                  <span className="finial absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-[15px]" />
                  <span className="absolute left-1/2 top-[3px] z-10 h-[3px] w-[3px] -translate-x-1/2 rounded-full bg-gold-3" />

                  <div className="gopuram glow-gold-hover relative aspect-[3/4.05] border border-gold/45 bg-ivory p-[6px]">
                    <div className="gopuram relative h-full w-full overflow-hidden bg-crimson-3">
                      <img
                        src={mood.image}
                        alt={`${mood.title} — ${mood.caption}`}
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1100ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.07]"
                      />
                      <span className="absolute inset-0 bg-gradient-to-t from-[#12040a]/80 via-transparent to-transparent opacity-70 transition-opacity duration-500 group-hover:opacity-95" />

                      {/* inner gold hairline following the arch */}
                      <span className="pointer-events-none absolute inset-[7px] gopuram border border-gold/35" />

                      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4">
                        <span className="num rounded-full bg-gold px-2.5 py-1 text-[11px] font-bold text-crimson opacity-0 shadow transition-all duration-500 group-hover:opacity-100">
                          {product ? inr(product.price) : ""}
                        </span>
                        <span className="grid h-9 w-9 translate-y-2 place-items-center rounded-full border border-gold/60 bg-black/25 text-gold backdrop-blur transition-all duration-500 group-hover:translate-y-0 group-hover:bg-gold group-hover:text-crimson">
                          <ArrowRight className="h-4 w-4" strokeWidth={2} />
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                <p className="mt-5 text-center text-[11.5px] font-semibold uppercase leading-relaxed tracking-[0.22em] text-[#141010] transition-colors group-hover:text-crimson">
                  {mood.label}
                </p>
                <p className="mt-1 text-center text-[12px] text-[#6f6257]">{mood.caption}</p>
              </motion.button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

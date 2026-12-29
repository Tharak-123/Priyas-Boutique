import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { ArrowLeft, ArrowRight, Heart, Plus, ShoppingBag } from "lucide-react";
import { cn } from "@/utils/cn";
import { inr } from "@/data/catalog";
import { spring } from "@/utils/motion";
import { useApp } from "@/context/App";
import { useCart } from "@/context/Cart";
import { useWishlist } from "@/context/Wishlist";
import type { Product } from "@/types";

/* ============================ §3 TRY THE LOOK — centre-focus carousel ==== */

export function TryTheLook({ onOpen }: { onOpen: (p: Product) => void }) {
  const { editorial, products, toast } = useApp();
  const { add, setOpen } = useCart();
  const wishlist = useWishlist();
  const reduced = useReducedMotion();
  const looks = editorial?.looks ?? [];
  const [index, setIndex] = useState(6);
  const drag = useRef({ x: 0, on: false });

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const look = looks[index];
  const hero = look ? byId.get(look.hero_product_id) : undefined;
  const blouse = look ? byId.get(look.blouse_product_id) : undefined;

  const go = useCallback(
    (dir: number) => {
      if (!looks.length) return;
      setIndex((i) => (i + dir + looks.length) % looks.length);
    },
    [looks.length],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  if (!look || !hero) return null;

  // bundle = saree + blouse + companions, less 10%
  const raw = hero.price + look.blouse_price + look.companions.reduce((s, c) => s + c.price, 0);
  const bundle = raw * 0.9;

  const rows = [
    { key: "saree", label: "Saree", name: hero.name, price: hero.price, image: hero.images[0], product: hero },
    { key: "blouse", label: "Blouse", name: blouse?.name ?? "Bespoke Lined Blouse", price: look.blouse_price, image: blouse?.images[0] ?? look.companions[0].image, product: blouse },
    ...look.companions.map((c) => ({ key: c.key, label: c.label.split(" ")[0], name: c.label, price: c.price, image: c.image, product: undefined })),
  ];

  const addLook = () => {
    add(hero, {
      size: hero.sizes[0],
      qty: 1,
      customization: {
        blouse_piece: false,
        fall_pico: hero.fall_pico_available,
        stitching_notes: `Full look — ${look.name}. Blouse ₹${look.blouse_price}, accessories ₹${look.companions
          .reduce((s, c) => s + c.price, 0)
          .toLocaleString("en-IN")}`,
      },
      source: `[data-look-img="${look.key}"]`,
    });
    toast({
      tone: "success",
      title: "Full look added",
      message: `${look.name} · ${inr(bundle)}`,
    });
    setOpen(true);
  };

  return (
    <section id="try-the-look" className="relative overflow-hidden bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-[100rem] px-4 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="eyebrow text-crimson/70">Styled in the showroom</p>
            <h2 className="mt-3 font-display text-[clamp(2.2rem,5.4vw,4.2rem)] font-semibold leading-[1] tracking-[-0.02em] text-[#141010]">
              Try the Look.
            </h2>
          </div>
          <p className="max-w-xs text-[13px] leading-relaxed text-[#6f6257]">
            Eight full-length looks from the Proddatur floor. Drag the stage or use the arrows — the centre model
            stays sharp while the rest fall out of focus.
          </p>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[1.5fr_0.95fr]">
          {/* ---------------- stage ---------------- */}
          <div>
            <div
              className="relative flex h-[30rem] items-center justify-center overflow-hidden select-none sm:h-[38rem]"
              onPointerDown={(e) => (drag.current = { x: e.clientX, on: true })}
              onPointerUp={() => (drag.current.on = false)}
              onPointerLeave={() => (drag.current.on = false)}
              onPointerMove={(e) => {
                if (!drag.current.on) return;
                if (Math.abs(e.clientX - drag.current.x) > 60) {
                  go(e.clientX < drag.current.x ? 1 : -1);
                  drag.current.x = e.clientX;
                }
              }}
            >
              {/* floor wash */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#f4efe7] to-transparent" />

              {looks.map((l, i) => {
                const offset = ((i - index + looks.length + Math.floor(looks.length / 2)) % looks.length) - Math.floor(looks.length / 2);
                const centre = offset === 0;
                const far = Math.abs(offset) > 2;
                if (far) return null;
                const model = byId.get(l.hero_product_id);
                return (
                  <motion.button
                    key={l.key}
                    aria-hidden={!centre}
                    tabIndex={centre ? 0 : -1}
                    onClick={() => !centre && setIndex(i)}
                    animate={{
                      x: offset * (typeof window !== "undefined" && window.innerWidth < 640 ? 118 : 195),
                      scale: centre ? 1 : 0.84,
                      opacity: centre ? 1 : Math.abs(offset) === 1 ? 0.5 : 0.22,
                      filter: centre ? "blur(0px)" : `blur(${Math.min(6, Math.abs(offset) * 3.2)}px)`,
                      zIndex: 10 - Math.abs(offset),
                    }}
                    transition={reduced ? { duration: 0.15 } : spring.sheet}
                    className="absolute left-1/2 ml-[-8rem] h-[26rem] w-64 sm:ml-[-10rem] sm:h-[34rem] sm:w-80"
                  >
                    <div className="gopuram-clip relative h-full w-full overflow-hidden border border-gold/40 bg-crimson-3">
                      <img
                        data-look-img={l.key}
                        src={l.image}
                        alt={`${l.name} styled look`}
                        loading={Math.abs(offset) < 2 ? "eager" : "lazy"}
                        className="h-full w-full object-cover"
                        draggable={false}
                      />
                      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#12040a] to-transparent p-4 pt-14 text-left">
                        <span className="block font-display text-[19px] leading-tight text-white">{l.name}</span>
                        <span className="num block text-[12.5px] text-gold-soft">
                          {model ? inr(model.price) : ""}
                        </span>
                      </span>
                    </div>
                    {/* soft cast shadow */}
                    <span
                      className="absolute -bottom-5 left-1/2 h-6 w-[70%] -translate-x-1/2 rounded-[50%] bg-[#141010]/18 blur-md"
                      aria-hidden
                    />
                  </motion.button>
                );
              })}
            </div>

            {/* counter + controls */}
            <div className="mt-6 flex items-center justify-center gap-5">
              <button onClick={() => go(-1)} aria-label="Previous look" className="grid h-11 w-11 place-items-center rounded-full border border-[#141010]/15 text-[#141010] transition-all hover:border-crimson hover:bg-crimson hover:text-ivory">
                <ArrowLeft className="h-4 w-4" strokeWidth={2} />
              </button>
              <div className="text-center">
                <p className="num text-[13px] font-semibold tracking-wide text-[#141010]">
                  {index + 1} of {looks.length} · {look.name}
                </p>
                {!reduced && <p className="mt-0.5 text-[11px] uppercase tracking-[0.18em] text-[#6f6257]/70">Scroll or drag</p>}
              </div>
              <button onClick={() => go(1)} aria-label="Next look" className="grid h-11 w-11 place-items-center rounded-full border border-[#141010]/15 text-[#141010] transition-all hover:border-crimson hover:bg-crimson hover:text-ivory">
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
          </div>

          {/* ---------------- in this look ---------------- */}
          <aside className="rounded-[1.75rem] border border-[#141010]/10 bg-[#FAF6F0] p-5 shadow-ambient sm:p-6">
            <h3 className="font-display text-[24px] text-[#141010]">In this look</h3>
            <p className="mt-1 text-[12.5px] text-[#6f6257]">Six pieces, priced as styled.</p>

            <ul className="mt-5 space-y-2">
              <AnimatePresence mode="popLayout" initial={false}>
                {rows.map((row, i) => {
                  const wished = row.product ? wishlist.has(row.product.id) : false;
                  return (
                    <motion.li
                      key={`${look.key}-${row.key}`}
                      layout
                      initial={{ opacity: 0, x: reduced ? 0 : 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: reduced ? 0 : -12 }}
                      transition={{ ...spring.sheet, delay: reduced ? 0 : i * 0.035 }}
                      className="flex items-center gap-3 rounded-2xl border border-[#141010]/8 bg-white p-2.5"
                    >
                      <img src={row.image} alt="" loading="lazy" className="h-14 w-12 shrink-0 rounded-xl object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="eyebrow text-[9px] text-gold-3">{row.label}</p>
                        <p className="truncate text-[13.5px] font-medium text-[#141010]">{row.name}</p>
                        <p className="num text-[12px] text-[#6f6257]">{inr(row.price)}</p>
                      </div>
                      <button
                        onClick={() => row.product && wishlist.toggle(row.product)}
                        disabled={!row.product}
                        aria-label={`Save ${row.name}`}
                        className={cn(
                          "grid h-8 w-8 shrink-0 place-items-center rounded-full border transition-colors",
                          wished ? "border-crimson bg-crimson/10 text-crimson" : "border-[#141010]/12 text-[#6f6257] hover:border-crimson hover:text-crimson",
                          !row.product && "opacity-35",
                        )}
                      >
                        <Heart className={cn("h-3.5 w-3.5", wished && "fill-current")} strokeWidth={1.8} />
                      </button>
                      <button
                        onClick={() =>
                          row.product
                            ? add(row.product, {
                                size: row.product.sizes[0],
                                qty: 1,
                                customization: { blouse_piece: false, fall_pico: false },
                              })
                            : toast({ tone: "info", title: "Studio accessory", message: `${row.name} is added with the full look` })
                        }
                        aria-label={`Add ${row.name}`}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#141010] text-white transition-transform hover:scale-110 active:scale-90"
                      >
                        <Plus className="h-4 w-4" strokeWidth={2.2} />
                      </button>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>

            <div className="mt-5 border-t border-[#141010]/10 pt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-[12.5px] text-[#6f6257]">Bundle total</span>
                <span className="num text-[14px] text-[#6f6257] line-through">{inr(raw)}</span>
              </div>
              <p className="num mt-1 font-display text-[34px] leading-none text-crimson">{inr(bundle)}</p>
              <p className="eyebrow mt-1.5 text-gold-3">10% off with PRIYA10 applied</p>

              <button
                onClick={addLook}
                className="mt-4 flex w-full items-center justify-center gap-2.5 rounded-full bg-crimson py-4 text-[12.5px] font-semibold uppercase tracking-[0.14em] text-ivory transition-all hover:bg-crimson-2 active:scale-[0.98]"
              >
                <ShoppingBag className="h-4 w-4" strokeWidth={2} />
                Add full look to bag
              </button>
              <button onClick={() => onOpen(hero)} className="mt-2.5 w-full text-center text-[12.5px] text-[#6f6257] underline underline-offset-4 hover:text-crimson">
                Inspect the {hero.name}
              </button>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

/* ============================ §4 PICK A SILK — fanned colour arc ========= */

function SilkFanCard({
  card,
  product,
  offset,
  onPick,
  reduced,
}: {
  card: { key: string; name: string; color: string; model: string; note: string };
  product?: Product;
  offset: number;
  onPick: () => void;
  reduced: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const rotY = useSpring(useTransform(mx, [0, 1], [-15, 15]), spring.pill);
  const rotX = useSpring(useTransform(my, [0, 1], [11, -11]), spring.pill);
  const glareX = useTransform(mx, [0, 1], ["-25%", "125%"]);

  const spread = reduced ? 0.6 : 1;
  const rotate = offset * 6 * spread;
  const lift = Math.abs(offset) * 16;

  return (
    <motion.div
      ref={ref}
      onPointerMove={(e) => {
        if (reduced || !ref.current) return;
        const r = ref.current.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width);
        my.set((e.clientY - r.top) / r.height);
      }}
      onPointerLeave={() => {
        mx.set(0.5);
        my.set(0.5);
      }}
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={spring.sheet}
      whileTap={{ scale: 0.97 }}
      className="relative w-[15rem] shrink-0 sm:w-[17rem]"
      style={{ perspective: 1000 }}
    >
      <motion.div
        style={{ rotateZ: rotate, y: lift, rotateY: reduced ? 0 : rotY, rotateX: reduced ? 0 : rotX, transformStyle: "preserve-3d" }}
        transition={spring.sheet}
        className="relative aspect-[3/4.6] overflow-hidden rounded-t-[7rem] rounded-b-3xl"
      >
        {/* bold solid colour */}
        <div className="absolute inset-0" style={{ background: card.color }}>
          <span className="weave-field absolute inset-0 opacity-[0.13]" />
        </div>

        {/* huge condensed title sits BEHIND the model */}
        <span
          className="absolute inset-x-0 top-[28%] select-none text-center font-display text-[clamp(2.6rem,6vw,4.1rem)] font-bold uppercase leading-[0.86] tracking-[-0.03em] whitespace-nowrap text-white/22"
          style={{ transform: "translateZ(0)" }}
        >
          {card.name}
        </span>

        <img
          src={card.model}
          alt={`${card.name} silk saree`}
          loading="lazy"
          className="absolute inset-x-0 bottom-0 h-[78%] w-full object-cover object-top mix-blend-luminosity"
          style={{ transform: "translateZ(40px)" }}
        />
        {/* cast shadow under the model */}
        <span className="absolute bottom-4 left-1/2 h-8 w-[52%] -translate-x-1/2 rounded-[50%] bg-black/35 blur-lg" />

        {/* specular glare following tilt */}
        {!reduced && (
          <motion.span
            className="pointer-events-none absolute inset-0 opacity-60 mix-blend-screen"
            style={{
              background: "linear-gradient(115deg, transparent 38%, rgba(255,246,221,.42) 50%, transparent 62%)",
              backgroundSize: "240% 100%",
              backgroundPosition: glareX,
            }}
          />
        )}

        <span className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full border border-white/40 bg-black/20 text-white backdrop-blur transition-colors hover:bg-white hover:text-crimson">
          <Heart className="h-4 w-4" strokeWidth={1.8} />
        </span>

        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/65 to-transparent p-4 pt-12">
          <div>
            <p className="font-display text-[20px] leading-tight text-white">{card.name}</p>
            <p className="mt-0.5 text-[11.5px] text-white/70">{card.note}</p>
            {product && <p className="num mt-1.5 text-[15px] font-semibold text-gold-soft">{inr(product.price)}</p>}
          </div>
          <button
            onClick={onPick}
            aria-label={`Add ${card.name} to bag`}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#141010] text-white shadow-lift transition-transform hover:scale-110 active:scale-90"
          >
            <Plus className="h-5 w-5" strokeWidth={2.2} />
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function PickASilk() {
  const { editorial, products, toast } = useApp();
  const { add, setOpen } = useCart();
  const reduced = useReducedMotion();
  const [centre, setCentre] = useState(2);
  const cards = editorial?.pick_a_silk ?? [];
  if (!cards.length) return null;

  const byId = new Map(products.map((p) => [p.id, p]));

  const drop = (id: string) => {
    const product = byId.get(id);
    if (!product) return;
    add(product, {
      size: product.sizes[0],
      qty: 1,
      customization: { blouse_piece: product.includes_blouse_piece, fall_pico: false },
      source: `[data-fan-model="${id}"]`,
    });
    setOpen(true);
  };

  return (
    <section id="pick-a-silk" className="relative overflow-hidden bg-[#12040a] py-20 sm:py-24">
      <div className="brocade pointer-events-none absolute inset-0 opacity-[0.12]" />
      <div className="relative mx-auto max-w-[100rem] px-4 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow text-gold">Every colour, fanned out</p>
            <h2 className="mt-3 font-display text-[clamp(2.2rem,5.4vw,4.2rem)] font-semibold leading-none tracking-[-0.02em] text-white">
              Pick a Silk.
            </h2>
          </div>
          <p className="text-[12.5px] uppercase tracking-[0.16em] text-white/50">
            Tilt a card, press it, poke the silk.
          </p>
        </div>
      </div>

      <div className="relative mt-12 flex items-end justify-center gap-1 overflow-x-auto px-4 pb-6 no-bar sm:gap-2">
        {cards.map((card, i) => {
          const product = byId.get(card.product_id);
          return (
            <div key={card.key} className="flex items-end" onMouseEnter={() => setCentre(i)}>
              <SilkFanCard
                card={card}
                product={product}
                offset={i - centre}
                onPick={() => {
                  drop(card.product_id);
                  toast({ tone: "success", title: "Silk dropped in the bag", message: card.name });
                }}
                reduced={Boolean(reduced)}
              />
            </div>
          );
        })}
      </div>
      {cards.map((c) => (
        <span key={c.key} data-fan-model={c.product_id} className="pointer-events-none fixed left-1/2 top-1/2 h-1 w-1 opacity-0" />
      ))}
    </section>
  );
}

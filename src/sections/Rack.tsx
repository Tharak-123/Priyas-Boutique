import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Eye, Heart, MapPin, PackagePlus, X } from "lucide-react";
import { cn } from "@/utils/cn";
import { inr } from "@/data/catalog";
import { spring } from "@/utils/motion";
import { useApp } from "@/context/App";
import { useCart } from "@/context/Cart";
import { useWishlist } from "@/context/Wishlist";
import { SilkLoupeImage } from "@/components/SilkLoupeImage";
import { CustomizationDrawer } from "@/components/CustomizationDrawer";
import type { Customization, Product } from "@/types";

/* ===================================== §5 THE RACK — chrome rail ========= */

export function TheRack({ onOpen }: { onOpen: (id: string) => void }) {
  const { editorial, products } = useApp();
  const reduced = useReducedMotion();
  const [chip, setChip] = useState("all");
  const [hovered, setHovered] = useState<string | null>(null);

  const filters = editorial?.rack_filters ?? [];
  const railIds = editorial?.rail ?? [];
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const activeCount = useMemo(() => {
    if (!filters.length) return railIds.length;
    return filters.find((f) => f.key === chip)?.product_ids.length ?? railIds.length;
  }, [filters, chip, railIds]);

  const shown = useMemo(() => {
    const ids = filters.find((f) => f.key === chip)?.product_ids ?? railIds;
    return ids.map((id) => byId.get(id)).filter(Boolean) as Product[];
  }, [filters, chip, railIds, byId]);

  const captions = editorial?.rack_captions;

  return (
    <section id="the-rack" className="relative overflow-hidden bg-[#FAF6F0] py-20 sm:py-24">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-white to-transparent" />

      <div className="relative mx-auto max-w-[100rem] px-4 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="eyebrow text-crimson/70">Explore the collection</p>
            <h2 className="mt-3 font-display text-[clamp(2.2rem,5.4vw,4.2rem)] font-semibold leading-none tracking-[-0.02em] text-[#141010]">
              Every silk,
              <span className="font-display italic text-crimson"> on the rail.</span>
            </h2>
          </div>
          <div className="text-right">
            <p className="num text-[13px] text-[#6f6257]">
              {captions?.explore} · {activeCount} piece{activeCount === 1 ? "" : "s"}
            </p>
            <p className="mt-0.5 flex items-center justify-end gap-1.5 text-[11.5px] text-[#6f6257]/70">
              <MapPin className="h-3 w-3 text-gold-3" strokeWidth={2} />
              {captions?.location}
            </p>
          </div>
        </div>

        {/* filter chips with live counts */}
        <div className="no-bar mt-8 flex gap-2 overflow-x-auto pb-1">
          {filters.map((f) => (
            <button
              key={f.key}
              onClick={() => setChip(f.key)}
              className={cn(
                "relative shrink-0 rounded-full border px-4.5 py-2.5 text-[12.5px] font-medium transition-colors",
                chip === f.key ? "border-transparent text-ivory" : "border-[#141010]/12 text-[#6f6257] hover:border-crimson/40 hover:text-crimson",
              )}
            >
              {chip === f.key && (
                <motion.span layoutId="rack-chip" className="absolute inset-0 -z-10 rounded-full bg-crimson" transition={spring.pill} />
              )}
              {f.label}
              <span className="num ml-1.5 opacity-60">{f.product_ids.length}</span>
            </button>
          ))}
        </div>
      </div>

      {/* the rail */}
      <div className="relative mt-14">
        <div className="chrome-rod mx-auto max-w-[100rem] px-4 sm:px-8" />
        <div className="mx-auto flex max-w-[100rem] items-start justify-start gap-1 overflow-x-auto px-4 pb-10 pt-0 no-bar sm:justify-center sm:gap-0 sm:px-8">
          <AnimatePresence initial={false}>
            {shown.map((product, i) => {
              const isHover = hovered === product.id;
              const drape = product.images[0];
              return (
                <motion.button
                  key={product.id}
                  layout
                  initial={{ opacity: 0, y: reduced ? 0 : -40 }}
                  animate={{ opacity: 1, y: 0, transition: { ...spring.sheet, delay: reduced ? 0 : i * 0.03 } }}
                  exit={{ opacity: 0, y: reduced ? 0 : -36, transition: { duration: 0.22 } }}
                  onMouseEnter={() => setHovered(product.id)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => onOpen(product.id)}
                  className="group relative w-[8.5rem] shrink-0 pt-0 text-left sm:w-[10.5rem]"
                  whileHover={reduced ? undefined : { y: -14, scale: 1.06, zIndex: 30 }}
                  transition={spring.sheet}
                  style={{ zIndex: isHover ? 30 : 10 - Math.abs(i - shown.length / 2) }}
                >
                  {/* hanger */}
                  <span className="relative mx-auto block h-6 w-16">
                    <span className="hanger-hook absolute left-1/2 top-0 -translate-x-1/2" />
                    <span className="absolute bottom-0 left-1/2 h-[3px] w-14 -translate-x-1/2 rounded-full bg-[#b98a4e]" />
                  </span>

                  {/* the garment hanging from it */}
                  <span
                    className="relative mx-auto block aspect-[3/4.5] w-[88%] overflow-hidden rounded-b-[1.4rem] rounded-t-[3px] border border-gold/40 bg-crimson-3 shadow-ambient transition-shadow group-hover:shadow-lift"
                    style={{ clipPath: "polygon(12% 0, 88% 0, 100% 9%, 100% 100%, 0 100%, 0 9%)" }}
                  >
                    <img src={drape} alt={product.name} loading="lazy" className="h-full w-full object-cover" />
                    <span className="absolute inset-x-0 bottom-0 h-2.5 bg-gradient-to-r from-gold-3 via-gold to-gold-3 opacity-90" />
                    <span className="absolute left-1/2 top-0 h-3 w-[3px] -translate-x-1/2 bg-[#b98a4e]/70" />
                  </span>

                  {/* reveal on hover */}
                  <span
                    className={cn(
                      "pointer-events-none absolute inset-x-0 top-full pt-3 transition-all duration-300",
                      isHover ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0",
                    )}
                  >
                    <span className="block px-1 text-center font-display text-[14px] leading-tight text-[#141010]">{product.name}</span>
                    <span className="num mt-0.5 block text-center text-[13px] font-semibold text-crimson">{inr(product.price)}</span>
                  </span>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>
      </div>

      <p className="relative pb-2 text-center text-[11px] uppercase tracking-[0.2em] text-[#6f6257]/60">
        {captions?.showcase}
      </p>
    </section>
  );
}

/* ================= §6 RACK DETAIL MODAL — interactive lift-off =========== */

export function RackDetailModal({
  productId,
  onClose,
  onNavigate,
}: {
  productId: string | null;
  onClose: () => void;
  onNavigate: (id: string) => void;
}) {
  const { products, toast } = useApp();
  const { add, setOpen } = useCart();
  const wishlist = useWishlist();
  const reduced = useReducedMotion();

  const railIds = useMemo(
    () => (productId && products.some((p) => p.id === productId) ? products.filter((p) => p.id !== "PB-WOV-001").map((p) => p.id) : []),
    [products, productId],
  );

  const product = products.find((p) => p.id === productId) ?? null;
  const [side, setSide] = useState<"front" | "back">("front");
  const [size, setSize] = useState("");
  const [qty, setQty] = useState(1);
  const [custom, setCustom] = useState<Customization>({});
  const [showAvail, setShowAvail] = useState(false);
  const [activeImage, setActiveImage] = useState("");
  const [lighting, setLighting] = useState<"daylight" | "temple">("daylight");

  const closeModal = useCallback(() => {
    setActiveImage("");
    setLighting("daylight");
    setShowAvail(false);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!product) return;
    setSide("front");
    setSize(product.sizes[0]);
    setQty(1);
    setShowAvail(false);
    setActiveImage(product.images[0] ?? product.weave_macro_image);
    setLighting("daylight");
    setCustom({ blouse_piece: product.includes_blouse_piece, fall_pico: false, measurements: null, gift_wrap: false });
  }, [product]);

  useEffect(() => {
    if (!product) return;
    setActiveImage(side === "front" ? product.images[0] ?? product.weave_macro_image : product.images[1] ?? product.weave_macro_image);
  }, [product, side]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
      if (!productId) return;
      const i = railIds.indexOf(productId);
      if (e.key === "ArrowRight" && railIds[i + 1]) onNavigate(railIds[i + 1]);
      if (e.key === "ArrowLeft" && railIds[i - 1]) onNavigate(railIds[i - 1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [productId, railIds, closeModal, onNavigate]);

  const step = (dir: number) => {
    if (!productId) return;
    const i = railIds.indexOf(productId);
    const next = railIds[i + dir];
    if (next) onNavigate(next);
  };

  return (
    <AnimatePresence>
      {product && (
        <motion.div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          {/* blurred rail behind */}
          <motion.div
            className="absolute inset-0 z-40 bg-[#1A090C]/60 backdrop-blur-sm"
            onClick={closeModal}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={product.name}
            initial={reduced ? { opacity: 0 } : { y: "70%", scale: 0.82, opacity: 0, rotateX: 8 }}
            animate={{ y: 0, scale: 1, opacity: 1, rotateX: 0 }}
            exit={reduced ? { opacity: 0 } : { y: "60%", scale: 0.9, opacity: 0 }}
            transition={spring.sheet}
            className="relative z-50 flex max-h-[94vh] w-full max-w-4xl overflow-hidden rounded-t-[2rem] border border-[#2D1216]/10 bg-[#FDF9F0] text-[#2D1216] shadow-2xl sm:rounded-[2rem]"
            style={{ perspective: 1400 }}
          >
            <button onClick={closeModal} aria-label="Close" className="absolute right-3 top-3 z-20 grid h-10 w-10 place-items-center rounded-full border hairline bg-white/70 text-[14px] ink-2 backdrop-blur transition-colors hover:bg-crimson hover:text-ivory dark:bg-black/40">
              <X className="h-4 w-4" strokeWidth={2} />
            </button>

            <button onClick={() => step(-1)} aria-label="Previous piece" className="absolute left-2 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border hairline bg-white/70 ink-2 backdrop-blur transition-colors hover:bg-crimson hover:text-ivory sm:grid dark:bg-black/40">
              <ArrowLeft className="h-4 w-4" strokeWidth={2} />
            </button>
            <button onClick={() => step(1)} aria-label="Next piece" className="absolute right-2 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border hairline bg-white/70 ink-2 backdrop-blur transition-colors hover:bg-crimson hover:text-ivory sm:grid dark:bg-black/40">
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </button>

            <div className="grid min-h-0 flex-1 gap-0 overflow-y-auto md:grid-cols-[1.02fr_1fr] md:overflow-hidden">
              {/* --- media: loupe + front/back --- */}
              <div className="flex flex-col gap-3 p-4 md:p-6">
                <div className="flex items-center justify-center">
                  <div className="flex rounded-full border hairline bg-white/60 p-1 dark:bg-black/30">
                    {(["front", "back"] as const).map((option) => (
                      <button
                        key={option}
                        onClick={() => setSide(option)}
                        className={cn("relative rounded-full px-5 py-2 text-[12px] font-semibold capitalize transition-colors", side === option ? "text-ivory" : "ink-2")}
                      >
                        {side === option && <motion.span layoutId="side-pill" className="absolute inset-0 -z-10 rounded-full bg-crimson dark:bg-gold" transition={spring.pill} />}
                        {option}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mb-1 flex items-center justify-between gap-3">
                  <span className="eyebrow ink-2">Product eye view</span>
                  <div className="flex rounded-full border hairline bg-white/60 p-1 dark:bg-black/30" aria-label="Lighting filter">
                    {(["daylight", "temple"] as const).map((option) => (
                      <button
                        key={option}
                        onClick={() => setLighting(option)}
                        className={cn("rounded-full px-3 py-1.5 text-[10px] font-semibold capitalize", lighting === option ? "bg-crimson text-ivory dark:bg-gold dark:text-crimson" : "ink-2")}
                      >
                        {option === "temple" ? "Warm temple" : "Daylight"}
                      </button>
                    ))}
                  </div>
                </div>

                <SilkLoupeImage
                  key={`${product.id}-${side}`}
                  src={activeImage || product.images[0]}
                  activeImage={activeImage}
                  lighting={lighting}
                  macroSrc={product.weave_macro_image}
                  alt={`${product.name} — ${side}`}
                  zoom={2.5}
                />

                <div className="grid grid-cols-3 gap-2">
                  <Mini label="Fabric" value={product.fabric} />
                  <Mini label="Border" value={product.tags[0] ?? "Woven zari"} />
                  <Mini label="Colour" value={product.color_name} swatch={product.color_hex} />
                </div>
              </div>

              {/* --- details --- */}
              <div className="flex flex-col gap-5 p-4 md:overflow-y-auto md:p-6 md:pl-0">
                <div>
                  <p className="eyebrow text-gold-3">{product.category}</p>
                  <h2 className="mt-2 text-[clamp(1.5rem,3.6vw,2.15rem)] font-semibold uppercase leading-[1.06] tracking-[0.01em] ink">
                    {product.name}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] ink-2">
                    <span className="num rounded-full bg-emerald-500/12 px-2.5 py-1 font-semibold text-emerald-700 dark:text-emerald-400">★ {product.rating.toFixed(1)}</span>
                    <span>{product.reviews} reviews</span>
                    <span className="opacity-40">·</span>
                    <span className={cn(product.stock <= 5 ? "font-semibold text-crimson" : "text-emerald-700 dark:text-emerald-400")}>
                      {product.stock <= 5 ? `Only ${product.stock} left` : "In the showroom"}
                    </span>
                  </div>
                </div>

                <div className="flex items-end gap-3">
                  <span className="num font-display text-[32px] leading-none text-crimson dark:text-gold">{inr(product.price)}</span>
                  {product.discount_pct > 0 && <span className="num text-[15px] text-ink/35 line-through">{inr(product.mrp)}</span>}
                  {product.discount_pct > 0 && (
                    <span className="num rounded-full bg-gold/18 px-2.5 py-1 text-[12px] font-bold text-gold-3">−{product.discount_pct}%</span>
                  )}
                </div>
                <p className="-mt-3 text-[11.5px] ink-2">Inclusive of all taxes · 5% GST at checkout</p>

                <p className="text-[13.5px] leading-relaxed ink-2">{product.description}</p>

                <CustomizationDrawer product={product} value={custom} size={size} onSize={setSize} onChange={setCustom} />

                {/* availability at the Proddatur showroom */}
                <div className="rounded-2xl border hairline bg-white/50 p-4 dark:bg-black/25">
                  <button onClick={() => setShowAvail((v) => !v)} className="flex w-full items-center gap-2 text-[13px] font-semibold ink">
                    <Eye className="h-4 w-4 text-gold-3" strokeWidth={1.9} />
                    See availability
                    <span className="ml-auto text-[11px] ink-2">{showAvail ? "hide" : "showroom"}</span>
                  </button>
                  <AnimatePresence initial={false}>
                    {showAvail && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring.sheet} className="overflow-hidden">
                        <div className="mt-3 border-t hairline pt-3 text-[12.5px] ink-2">
                          <p className="flex items-center gap-1.5 font-medium ink">
                            <MapPin className="h-3.5 w-3.5 text-crimson dark:text-gold" strokeWidth={1.9} />
                            Proddatur, Andhra Pradesh
                          </p>
                          <ul className="num mt-2 space-y-1.5">
                            <li className="flex justify-between"><span>Showroom floor</span><span className={product.stock > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-crimson"}>{product.stock > 0 ? `${product.stock} on the rail` : "Not on floor"}</span></li>
                            <li className="flex justify-between"><span>Dispatch from store</span><span className="ink">3–6 days</span></li>
                            <li className="flex justify-between"><span>Walk-in trial</span><span className="text-emerald-700 dark:text-emerald-400">Available</span></li>
                            <li className="flex justify-between"><span>Free shipping above</span><span>₹2,500</span></li>
                          </ul>
                          <p className="mt-2 text-[11.5px] ink-2">Bridal fittings are by appointment at the Proddatur showroom.</p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="sticky bottom-0 -mx-4 mt-auto flex items-center gap-2 border-t hairline bg-white/80 px-4 py-3.5 backdrop-blur md:-mx-6 md:px-6 dark:bg-black/45">
                  <div className="flex items-center rounded-full border hairline">
                    <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="grid h-11 w-10 place-items-center ink-2">−</button>
                    <span className="num w-6 text-center text-[14px] font-semibold ink">{qty}</span>
                    <button onClick={() => setQty((q) => Math.min(product.stock || 10, q + 1))} className="grid h-11 w-10 place-items-center ink-2">+</button>
                  </div>

                  <button
                    onClick={() => {
                      add(product, { size, qty, customization: custom, source: `[data-modal-art="${product.id}"]` });
                      toast({ tone: "success", title: "Lifted off the rail", message: `${product.name} · ${size}` });
                    }}
                    className="group flex flex-1 items-center justify-center gap-2 rounded-full bg-crimson py-3.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-ivory transition-colors hover:bg-crimson-2 dark:bg-gold dark:text-crimson"
                  >
                    <PackagePlus className="h-4 w-4" strokeWidth={2} />
                    {custom.fall_pico || custom.measurements ? "Add with finishing" : "Add to Bag"} · {inr(product.price * qty)}
                  </button>

                  <button
                    onClick={() => wishlist.toggle(product)}
                    aria-label="Wishlist"
                    className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full border transition-colors", wishlist.has(product.id) ? "border-crimson bg-crimson/10 text-crimson" : "hairline-2 ink-2")}
                  >
                    <Heart className={cn("h-4 w-4", wishlist.has(product.id) && "fill-current")} strokeWidth={1.8} />
                  </button>
                </div>

                <button onClick={() => { closeModal(); setOpen(true); }} className="sr-only">
                  Open bag
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Mini({ label, value, swatch }: { label: string; value: string; swatch?: string }) {
  return (
    <div className="rounded-xl border hairline bg-white/55 px-3 py-2.5 dark:bg-black/25">
      <p className="eyebrow ink-2">{label}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-[12px] font-medium ink">
        {swatch && <span className="h-3 w-3 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: swatch }} />}
        <span className="truncate">{value}</span>
      </p>
    </div>
  );
}


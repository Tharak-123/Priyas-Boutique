import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Heart, MapPin, PackagePlus, Pause, Play, ShoppingBag, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/utils/cn";
import { inr } from "@/data/catalog";
import { spring } from "@/utils/motion";
import { useApp } from "@/context/App";
import { useCart } from "@/context/Cart";
import { useWishlist } from "@/context/Wishlist";

/* ============================ §7 THE MUSE FILM ========================== */

/** Column that scrolls endlessly in one direction, masked into white at both ends. */
function PhotoColumn({ images, up, delay = 0 }: { images: string[]; up: boolean; delay?: number }) {
  const reduced = useReducedMotion();
  const list = [...images, ...images];
  return (
    <div
      className="relative hidden h-full w-28 shrink-0 overflow-hidden md:block lg:w-40"
      style={{ maskImage: "linear-gradient(180deg,transparent,#000 16%,#000 84%,transparent)", WebkitMaskImage: "linear-gradient(180deg,transparent,#000 16%,#000 84%,transparent)" }}
    >
      <div
        className="flex flex-col gap-3"
        style={
          reduced
            ? undefined
            : { animation: `marquee-y ${28 + delay * 4}s linear infinite`, animationDirection: up ? "normal" : "reverse" }
        }
      >
        {list.map((src, i) => (
          <img key={`${src}-${i}`} src={src} alt="" loading="lazy" className="gopuram-clip h-40 w-full shrink-0 border border-gold/25 object-cover" />
        ))}
      </div>
    </div>
  );
}

export function MuseFilm() {
  const { editorial, products, toast } = useApp();
  const { add, setOpen } = useCart();
  const reduced = useReducedMotion();
  const film = editorial?.muse_film;
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);
  const [sound, setSound] = useState(false);

  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = "@keyframes marquee-y { from { transform: translateY(0) } to { transform: translateY(-50%) } }";
    document.head.appendChild(style);
    return () => { document.head.removeChild(style); };
  }, []);

  useEffect(() => {
    const node = video.current;
    if (!node) return;
    if (playing && !reduced) void node.play().catch(() => setPlaying(false));
    else node.pause();
  }, [playing, reduced]);

  useEffect(() => {
    if (video.current) video.current.muted = !sound;
  }, [sound]);

  if (!film) return null;

  const collectionIds = (editorial?.bridal ?? []).slice(0, 4).map((b) => b.product_id);

  return (
    <section id="muse-film" className="relative overflow-hidden bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-[100rem] px-4 sm:px-8">
        <p className="eyebrow text-center text-crimson/70">The Muse Film</p>
        <h2
          className="mt-4 text-center font-display text-[clamp(2.4rem,6.4vw,5rem)] font-semibold leading-none tracking-[-0.025em]"
          style={{ backgroundImage: "linear-gradient(96deg,#5C0F1C 6%,#8B1522 44%,#D4AF37 92%)", WebkitBackgroundClip: "text", backgroundClip: "color", color: "transparent" }}
        >
          {film.title}
        </h2>
      </div>

      <div className="mt-12 flex items-stretch justify-center gap-4 px-4 sm:gap-8">
        <PhotoColumn images={film.side_column_left} up delay={0} />

        <figure className="relative w-full max-w-3xl">
          {/* thin gold frame + corner brackets */}
          <span className="absolute -inset-3 rounded-[1.4rem] border border-gold/45" />
          {([["left-0 top-0", "border-l-2 border-t-2"], ["right-0 top-0", "border-r-2 border-t-2"], ["left-0 bottom-0", "border-b-2 border-l-2"], ["right-0 bottom-0", "border-b-2 border-r-2"]] as const).map(([pos, edge]) => (
            <span key={pos} className={cn("absolute -inset-3 h-7 w-7 border-gold", pos, edge)} />
          ))}

          <div className="relative aspect-video overflow-hidden rounded-[1rem] bg-[#12040a]">
            <video
              ref={video}
              src={film.clip}
              poster={film.poster}
              loop
              muted={!sound}
              playsInline
              preload="metadata"
              className="absolute inset-0 h-full w-full object-cover"
              onError={() => setPlaying(false)}
            />
            <AnimatePresence>
              {!playing && (
                <motion.button
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  onClick={() => setPlaying(true)}
                  aria-label="Play the brand film"
                  className="absolute inset-0 grid place-items-center bg-[#12040a]/45"
                >
                  <span className="grid h-20 w-20 place-items-center rounded-full border border-gold/70 bg-white/90 text-crimson shadow-lift">
                    <Play className="ml-1 h-7 w-7 fill-current" strokeWidth={0} />
                  </span>
                </motion.button>
              )}
            </AnimatePresence>

            {/* sound toggle pill */}
            <button
              onClick={() => setSound((v) => !v)}
              className="absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-full border border-white/30 bg-black/45 px-4 py-2 text-[12px] font-semibold text-white backdrop-blur transition-colors hover:bg-crimson"
            >
              {sound ? <Volume2 className="h-4 w-4" strokeWidth={1.9} /> : <VolumeX className="h-4 w-4" strokeWidth={1.9} />}
              {sound ? "Sound on" : "Sound off"}
            </button>
            <button
              onClick={() => setPlaying((v) => !v)}
              aria-label={playing ? "Pause" : "Play"}
              className="absolute bottom-3 right-3 grid h-10 w-10 place-items-center rounded-full border border-white/30 bg-black/45 text-white backdrop-blur hover:bg-crimson"
            >
              {playing ? <Pause className="h-4 w-4" strokeWidth={1.9} /> : <Play className="h-4 w-4 fill-current" strokeWidth={0} />}
            </button>

            <span className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-gold/40 bg-black/40 px-3 py-1.5 text-[10.5px] uppercase tracking-[0.16em] text-gold-soft backdrop-blur">
              <MapPin className="h-3 w-3" strokeWidth={2} /> {film.location}
            </span>
          </div>

          <figcaption className="mt-6 text-center font-display text-[17px] italic text-[#6f6257]">{film.caption}</figcaption>
        </figure>

        <PhotoColumn images={film.side_column_right} up={false} delay={2} />
      </div>

      <div className="mt-10 flex justify-center">
        <button
          onClick={() => {
            const first = products.find((p) => collectionIds.includes(p.id));
            if (!first) return;
            add(first, { size: first.sizes[0], qty: 1, customization: { blouse_piece: first.includes_blouse_piece, fall_pico: false } });
            toast({ tone: "success", title: "Muse collection added", message: first.name });
            setOpen(true);
          }}
          className="group inline-flex items-center gap-2.5 rounded-full bg-crimson px-8 py-4 text-[12.5px] font-semibold uppercase tracking-[0.16em] text-ivory shadow-lift transition-all hover:bg-crimson-2 active:scale-[0.98]"
        >
          <ShoppingBag className="h-4 w-4" strokeWidth={2} />
          Purchase the Collection
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" strokeWidth={2.2} />
        </button>
      </div>
    </section>
  );
}

/* ============================ §8 THE MUSE REELS — 3D arc ================= */

export function MuseReels() {
  const { editorial, products, toast } = useApp();
  const { add, setOpen } = useCart();
  const reduced = useReducedMotion();
  const reels = editorial?.reels ?? [];
  const [centre, setCentre] = useState(2);
  const [playing, setPlaying] = useState(true);
  const [full, setFull] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  useEffect(() => {
    const node = video.current;
    if (!node) return;
    if (playing) void node.play().catch(() => {});
    else node.pause();
  }, [playing, centre, full]);

  if (!reels.length) return null;
  const active = reels[centre];
  const product = byId.get(active.product_id);

  const step = (dir: number) => setCentre((i) => (i + dir + reels.length) % reels.length);

  return (
    <section id="muse-reels" className="relative overflow-hidden bg-[#12040a] py-20 sm:py-24">
      <div className="weave-field pointer-events-none absolute inset-0 opacity-[0.06]" />
      <div className="relative mx-auto max-w-[100rem] px-4 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="eyebrow text-gold">The Muse Reels</p>
            <h2 className="mt-3 font-display text-[clamp(2.2rem,5.4vw,4.2rem)] font-semibold leading-none tracking-[-0.02em] text-white">
              Silk, <span className="italic text-gold-soft">in motion.</span>
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => step(-1)} aria-label="Previous reel" className="grid h-11 w-11 place-items-center rounded-full border border-white/25 text-white transition-colors hover:border-gold hover:bg-gold hover:text-crimson">
              <ArrowLeft className="h-4 w-4" strokeWidth={2} />
            </button>
            <button onClick={() => setPlaying((v) => !v)} aria-label={playing ? "Pause reels" : "Play reels"} className="grid h-11 w-11 place-items-center rounded-full border border-white/25 text-white transition-colors hover:border-gold hover:bg-gold hover:text-crimson">
              {playing ? <Pause className="h-4 w-4" strokeWidth={2} /> : <Play className="h-4 w-4 fill-current" strokeWidth={0} />}
            </button>
            <button onClick={() => step(1)} aria-label="Next reel" className="grid h-11 w-11 place-items-center rounded-full border border-white/25 text-white transition-colors hover:border-gold hover:bg-gold hover:text-crimson">
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </div>
      </div>

      {/* 3D curved arc */}
      <div className="relative mt-14 flex items-center justify-center gap-0 overflow-x-auto px-4 pb-6 no-bar" style={{ perspective: 1500 }}>
        {reels.map((reel, i) => {
          const offset = i - centre;
          const centreCard = offset === 0;
          const rotateY = Math.max(-46, Math.min(46, -offset * 17));
          const translateZ = centreCard ? 110 : -Math.abs(offset) * 130;
          return (
            <motion.button
              key={reel.key}
              onClick={() => (centreCard ? setFull(true) : setCentre(i))}
              animate={{ rotateY, x: offset * 26, z: translateZ, scale: centreCard ? 1 : 0.86, opacity: centreCard ? 1 : 0.62 }}
              transition={reduced ? { duration: 0.15 } : spring.sheet}
              style={{ transformStyle: "preserve-3d" }}
              className={cn(
                "relative aspect-[9/16] w-[10.5rem] shrink-0 overflow-hidden rounded-[1.5rem] border sm:w-[13.5rem]",
                centreCard ? "border-gold shadow-lift" : "border-white/15",
              )}
            >
              {centreCard ? (
                <video src={reel.clip} poster={reel.poster} loop muted playsInline ref={video} className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <img src={reel.poster} alt={reel.title} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
              )}
              <span className="absolute inset-0 bg-gradient-to-t from-[#12040a] via-transparent to-[#12040a]/40" />

              <span className="absolute left-3 top-3 flex items-center gap-2">
                <span className="num rounded-full bg-black/50 px-2 py-1 font-mono text-[10.5px] text-gold-soft backdrop-blur">{reel.number}</span>
                <span className="num rounded-full bg-black/50 px-2 py-1 font-mono text-[10.5px] text-white/80 backdrop-blur">{reel.duration}</span>
              </span>

              {centreCard && (
                <span className="absolute inset-0 grid place-items-center">
                  <span className="grid h-16 w-16 place-items-center rounded-full border border-gold/70 bg-white/90 text-crimson shadow-lift">
                    <Play className="ml-1 h-6 w-6 fill-current" strokeWidth={0} />
                  </span>
                </span>
              )}

              <span className="absolute inset-x-0 bottom-0 p-3.5 text-left">
                <span className="eyebrow block text-[9px] text-gold">{reel.fabric}</span>
                <span className="mt-1 block font-display text-[17px] leading-tight text-white">{reel.title}</span>
                <span className="mt-0.5 flex items-center gap-1 text-[10.5px] text-white/60">
                  <MapPin className="h-2.5 w-2.5" strokeWidth={2} /> {reel.location}
                </span>
              </span>

              {/* animated gold progress bar on the centre reel */}
              {centreCard && (
                <span className="absolute inset-x-2 top-2 h-[3px] overflow-hidden rounded-full bg-white/20">
                  <motion.span
                    className="block h-full rounded-full bg-gradient-to-r from-gold-3 via-gold to-gold-soft"
                    animate={reduced ? { width: "62%" } : { width: ["4%", "100%"] }}
                    transition={{ duration: 7, repeat: Infinity, ease: "linear" }}
                  />
                </span>
              )}
            </motion.button>
          );
        })}
      </div>

      {/* centre readout */}
      <div className="mx-auto mt-6 flex max-w-[100rem] flex-wrap items-center gap-4 px-4 sm:px-8">
        <div className="min-w-0 flex-1">
          <p className="font-display text-[22px] text-white">{product?.name ?? active.title}</p>
          <p className="num text-[13px] text-gold-soft">{product ? inr(product.price) : active.caption}</p>
        </div>
        {product && (
          <button
            onClick={() => {
              add(product, { size: product.sizes[0], qty: 1, customization: { blouse_piece: product.includes_blouse_piece, fall_pico: false } });
              toast({ tone: "success", title: "Added from the reel", message: product.name });
              setOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-full bg-gold px-6 py-3 text-[12px] font-bold uppercase tracking-[0.14em] text-crimson active:scale-95"
          >
            <PackagePlus className="h-4 w-4" strokeWidth={2} /> Add to Bag
          </button>
        )}
      </div>

      {/* full screen with sound */}
      <AnimatePresence>
        {full && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] grid place-items-center bg-black">
            <video src={active.clip} poster={active.poster} autoPlay playsInline className="h-full w-full object-contain" />
            <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end gap-4 bg-gradient-to-t from-black to-transparent p-6">
              <div className="min-w-0 flex-1">
                <p className="eyebrow text-gold">{active.fabric}</p>
                <h3 className="mt-1 font-display text-[26px] text-white">{active.title}</h3>
                <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-white/65">
                  <MapPin className="h-3.5 w-3.5" strokeWidth={2} /> {active.location}
                </p>
              </div>
              {product && (
                <button
                  onClick={() => {
                    add(product, { size: product.sizes[0], qty: 1, customization: { blouse_piece: product.includes_blouse_piece, fall_pico: false } });
                    setFull(false);
                    setOpen(true);
                  }}
                  className="rounded-full bg-gold px-6 py-3 text-[12px] font-bold uppercase tracking-[0.14em] text-crimson"
                >
                  Add to Bag · {inr(product.price)}
                </button>
              )}
            </div>
            <button onClick={() => setFull(false)} aria-label="Close" className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full border border-white/30 bg-black/50 text-white backdrop-blur">
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/* ============================ §9 BRIDAL — arched carousel =============== */

export function BridalCollection({ onOpen }: { onOpen: (id: string) => void }) {
  const { editorial, products, toast } = useApp();
  const { add, setOpen } = useCart();
  const wishlist = useWishlist();
  const reduced = useReducedMotion();
  const slides = editorial?.bridal ?? [];
  const [index, setIndex] = useState(0);
  const byId = useMemo(() => new Map(products.map((prod) => [prod.id, prod] as const)), [products]);

  useEffect(() => {
    if (reduced || slides.length < 2) return;
    const t = window.setInterval(() => setIndex((i) => (i + 1) % slides.length), 7500);
    return () => window.clearInterval(t);
  }, [reduced, slides.length]);

  if (!slides.length) return null;
  const active = slides[index];
  const product = byId.get(active.product_id);

  const step = (dir: number) => setIndex((i) => (i + dir + slides.length) % slides.length);

  return (
    <section id="bridal" className="relative overflow-hidden bg-[#150c10] py-20 sm:py-24">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-[radial-gradient(60%_50%_at_50%_0%,rgba(212,175,55,0.16),transparent)]" />
      <div className="relative mx-auto max-w-[100rem] px-4 text-center sm:px-8">
        <p className="eyebrow text-gold">The Bridal Collection</p>
        <h2 className="mt-4 font-display text-[clamp(2.4rem,6vw,4.6rem)] font-semibold leading-none tracking-[-0.02em] text-white">
          For the muhurtham
          <span className="block italic text-gold-soft">and every vow after</span>
        </h2>
      </div>

      {/* curved carousel */}
      <div className="relative mt-14 flex items-center justify-center gap-0 overflow-x-auto px-4 pb-8 no-bar" style={{ perspective: 1600 }}>
        {slides.map((slide, i) => {
          const offset = ((i - index + slides.length + Math.floor(slides.length / 2)) % slides.length) - Math.floor(slides.length / 2);
          const centre = offset === 0;
          if (Math.abs(offset) > 2) return null;
          return (
            <motion.button
              key={slide.key}
              onClick={() => !centre && setIndex(i)}
              animate={{
                rotateY: centre ? 0 : -offset * 26,
                x: offset * (centre ? 0 : 150),
                z: centre ? 90 : -Math.abs(offset) * 160,
                scale: centre ? 1 : 0.86,
                opacity: centre ? 1 : 0.42,
              }}
              transition={reduced ? { duration: 0.15 } : spring.sheet}
              style={{ transformStyle: "preserve-3d" }}
              className="relative aspect-[3/4.6] w-[15rem] shrink-0 sm:w-[18rem]"
            >
              <div
                className={cn(
                  "gopuram relative h-full w-full overflow-hidden border bg-crimson-3",
                  centre ? "border-gold shadow-lift" : "border-white/15",
                )}
              >
                <img src={slide.image} alt={slide.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                <span className="absolute inset-0 bg-gradient-to-t from-[#150c10] via-transparent to-transparent" />
                {slide.discount && (
                  <span className="num absolute left-3 top-4 rounded-full bg-gold px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-crimson">
                    {slide.discount}
                  </span>
                )}
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* centre readout */}
      <div className="relative mx-auto max-w-2xl px-4 text-center sm:px-0">
        <h3 className="font-display text-[clamp(1.6rem,3.6vw,2.4rem)] leading-tight text-white">{active.name}</h3>
        <p className="mt-1.5 text-[13px] text-white/60">{active.fabric}</p>
        <p className="num mt-3 font-display text-[32px] leading-none text-gold">{product ? inr(product.price) : ""}</p>

        <div className="mt-6 flex items-center justify-center gap-3">
          <button onClick={() => step(-1)} aria-label="Previous bridal look" className="grid h-11 w-11 place-items-center rounded-full border border-white/25 text-white transition-colors hover:border-gold hover:bg-gold hover:text-crimson">
            <ArrowLeft className="h-4 w-4" strokeWidth={2} />
          </button>

          {product && (
            <>
              <button
                onClick={() => {
                  add(product, {
                    size: product.sizes[0],
                    qty: 1,
                    customization: { blouse_piece: product.includes_blouse_piece, fall_pico: false, stitching_notes: `Bridal — ${active.name}` },
                  });
                  toast({ tone: "success", title: "Added to cart", message: active.name });
                  setOpen(true);
                }}
                className="rounded-full bg-crimson px-7 py-3.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-ivory transition-colors hover:bg-crimson-2 dark:bg-gold dark:text-crimson"
              >
                Add to cart
              </button>
              <button
                onClick={() => wishlist.toggle(product)}
                aria-label="Save bridal look"
                className={cn("grid h-11 w-11 place-items-center rounded-full border transition-colors", wishlist.has(product.id) ? "border-gold bg-gold/15 text-gold" : "border-white/25 text-white/70 hover:border-gold hover:text-gold")}
              >
                <Heart className={cn("h-4 w-4", wishlist.has(product.id) && "fill-current")} strokeWidth={1.8} />
              </button>
              <button onClick={() => onOpen(product.id)} className="rounded-full border border-white/25 px-5 py-3.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/80 hover:border-gold hover:text-gold">
                Inspect
              </button>
            </>
          )}

          <button onClick={() => step(1)} aria-label="Next bridal look" className="grid h-11 w-11 place-items-center rounded-full border border-white/25 text-white transition-colors hover:border-gold hover:bg-gold hover:text-crimson">
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        <div className="mt-6 flex justify-center gap-2">
          {slides.map((s, i) => (
            <button key={s.key} onClick={() => setIndex(i)} aria-label={s.name} className={cn("h-1.5 rounded-full transition-all", i === index ? "w-8 bg-gold" : "w-1.5 bg-white/25 hover:bg-white/50")} />
          ))}
        </div>
      </div>
    </section>
  );
}

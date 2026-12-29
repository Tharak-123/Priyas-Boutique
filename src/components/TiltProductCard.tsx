import { useRef, useState } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { Heart, Star } from "lucide-react";
import { cn } from "@/utils/cn";
import { inr } from "@/data/catalog";
import { spring } from "@/utils/motion";
import { useCart } from "@/context/Cart";
import { useWishlist } from "@/context/Wishlist";
import type { Product } from "@/types";

/**
 * Tactile product card.
 *
 * Pointer position drives `rotateX`/`rotateY` motion values through a spring, and
 * the same normalised position slides a diagonal specular gradient across the
 * artwork — light travelling over woven zari rather than a generic hover zoom.
 */

interface Props {
  product: Product;
  index?: number;
  onOpen: (product: Product) => void;
}

export function TiltProductCard({ product, index = 0, onOpen }: Props) {
  const card = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { add } = useCart();
  const wishlist = useWishlist();
  const [imageFailed, setImageFailed] = useState(false);
  const [quickAdded, setQuickAdded] = useState(false);

  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const rotateX = useSpring(useTransform(py, [0, 1], [9, -9]), spring.pill);
  const rotateY = useSpring(useTransform(px, [0, 1], [-11, 11]), spring.pill);
  const glareX = useTransform(px, [0, 1], ["-30%", "130%"]);
  const glareY = useTransform(py, [0, 1], ["-20%", "120%"]);
  const lift = useTransform(py, [0, 1], [4, -4]);

  const track = (event: React.PointerEvent<HTMLDivElement>) => {
    const node = card.current;
    if (!node || reduced || event.pointerType === "touch") return;
    const rect = node.getBoundingClientRect();
    px.set((event.clientX - rect.left) / rect.width);
    py.set((event.clientY - rect.top) / rect.height);
  };

  const reset = () => {
    px.set(0.5);
    py.set(0.5);
  };

  const quickAdd = (event: React.MouseEvent) => {
    event.stopPropagation();
    const source = card.current?.querySelector<HTMLImageElement>("[data-product-art]");
    add(product, {
      size: product.sizes[0],
      qty: 1,
      customization: {
        fall_pico: false,
        blouse_piece: product.includes_blouse_piece,
      },
      source: source ?? undefined,
    });
    setQuickAdded(true);
    window.setTimeout(() => setQuickAdded(false), 1500);
  };

  const wished = wishlist.has(product.id);
  const left = product.stock <= 5;

  return (
    <motion.article
      initial={{ opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ ...spring.gentle, delay: reduced ? 0 : Math.min(index, 8) * 0.05 }}
      className="perspective-near group/card"
    >
      <motion.div
        ref={card}
        onPointerMove={track}
        onPointerLeave={reset}
        onClick={() => onOpen(product)}
        style={reduced ? undefined : { rotateX, rotateY, y: lift, transformStyle: "preserve-3d" }}
        whileHover={reduced ? undefined : { scale: 1.02 }}
        whileTap={{ scale: 0.985 }}
        transition={spring.sheet}
        className="relative cursor-pointer overflow-hidden rounded-3xl border hairline bg-surface shadow-ambient transition-shadow duration-300 hover:shadow-lift"
      >
        <div className="relative aspect-[4/5] overflow-hidden bg-surface-2">
          {!imageFailed ? (
            <img
              data-product-art
              src={product.images[0]}
              alt={product.name}
              loading="lazy"
              decoding="async"
              onError={() => setImageFailed(true)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            // Graceful poster: a woven gradient tuned to the SKU's own colourway.
            <div
              className="absolute inset-0 grid place-items-center"
              style={{
                background: `linear-gradient(150deg, ${product.color_hex}, rgba(212,175,55,0.85) 55%, ${product.color_hex})`,
              }}
            >
              <span className="weave-field absolute inset-0 opacity-25" />
              <span className="relative px-4 text-center font-display text-lg leading-tight text-white drop-shadow">
                {product.name}
              </span>
            </div>
          )}

          {/* Zari shimmer glare — follows the tilt normal */}
          {!reduced && (
            <motion.span
              aria-hidden
              className="zari-glare pointer-events-none absolute inset-0 opacity-0 mix-blend-screen transition-opacity duration-300 group-hover/card:opacity-100"
              style={{ backgroundPosition: glareX, backgroundSize: "260% 100%", maskImage: undefined }}
            />
          )}
          {!reduced && (
            <motion.span
              aria-hidden
              className="pointer-events-none absolute -inset-8 opacity-0 blur-2xl transition-opacity duration-500 group-hover/card:opacity-70"
              style={{
                background:
                  "radial-gradient(38% 32% at var(--gx,50%) var(--gy,50%), rgba(255,244,214,0.55), transparent 70%)",
                // @ts-expect-error custom props on motion style
                "--gx": glareX,
                "--gy": glareY,
              }}
            />
          )}

          <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
            {product.is_new && (
              <span className="rounded-full bg-gold px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-maroon shadow-sm">
                New in
              </span>
            )}
            {product.discount_pct > 0 && (
              <span className="num rounded-full bg-maroon/95 px-2.5 py-1 text-[10px] font-semibold text-ivory backdrop-blur">
                −{product.discount_pct}%
              </span>
            )}
            {left && (
              <span className="num rounded-full bg-obsidian/80 px-2.5 py-1 text-[10px] font-medium text-ivory backdrop-blur">
                {product.stock} left
              </span>
            )}
          </div>

          <button
            onClick={(e) => {
              e.stopPropagation();
              wishlist.toggle(product);
            }}
            aria-label={wished ? "Remove from wishlist" : "Save to wishlist"}
            aria-pressed={wished}
            className={cn(
              "glass absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full border hairline transition-transform duration-200 active:scale-90",
              wished ? "text-rose" : "ink-2 hover:text-maroon dark:hover:text-gold",
            )}
          >
            <Heart className={cn("h-4 w-4", wished && "fill-current")} strokeWidth={1.6} />
          </button>

          <div className="absolute inset-x-3 bottom-3 flex translate-y-3 items-center gap-2 opacity-0 transition-all duration-300 group-hover/card:translate-y-0 group-hover/card:opacity-100">
            <button
              onClick={quickAdd}
              className={cn(
                "flex-1 rounded-full py-2.5 text-[12px] font-semibold tracking-wide transition-colors",
                quickAdded ? "bg-emerald-600 text-white" : "bg-obsidian/90 text-ivory backdrop-blur hover:bg-maroon",
              )}
            >
              {quickAdded ? "In your bag ✓" : "Quick add"}
            </button>
            <span className="glass rounded-full border hairline px-3 py-2.5 text-[12px] font-medium ink">
              {inr(product.price)}
            </span>
          </div>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="eyebrow text-gold-deep dark:text-gold">{product.category}</span>
            <span className="num flex items-center gap-1 text-[11px] ink-2">
              <Star className="h-3 w-3 fill-gold text-gold" strokeWidth={0} />
              {product.rating.toFixed(1)}
              <span className="opacity-60">({product.reviews})</span>
            </span>
          </div>
          <h3 className="mt-1.5 font-display text-[19px] leading-snug ink transition-colors group-hover/card:text-maroon dark:group-hover/card:text-gold">
            {product.name}
          </h3>
          <p className="mt-0.5 line-clamp-1 text-[12px] ink-2">
            {product.sub_category} · {product.fabric}
          </p>

          <div className="mt-3 flex items-end gap-2">
            <span className="num text-[19px] font-semibold ink">{inr(product.price)}</span>
            {product.discount_pct > 0 && (
              <span className="num text-[13px] line-through ink-2">{inr(product.mrp)}</span>
            )}
            <span className="ml-auto flex -space-x-1">
              {product.variants.slice(0, 4).map((variant) => (
                <span
                  key={variant.name}
                  title={variant.name}
                  className="h-4 w-4 rounded-full ring-2 ring-surface"
                  style={{ background: variant.hex }}
                />
              ))}
            </span>
          </div>
        </div>
      </motion.div>
    </motion.article>
  );
}

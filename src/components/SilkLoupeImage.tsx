import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/utils/cn";

/**
 * Silk-weave macro loupe.
 *
 * A circular `background-image` magnifier follows the pointer at 2.2x–3x, so the
 * shopper can inspect zari interlock and thread counts. Only `background-position`
 * and `transform` change per frame — no layout, no repaint of the base image —
 * which keeps it pinned to the compositor at 60fps. Works with touch-drag too.
 */

interface Props {
  src: string;
  macroSrc: string;
  alt: string;
  zoom?: number;
  activeImage?: string;
  lighting?: "daylight" | "temple";
  className?: string;
  /** Called with the failed URL if the CDN 404s so the parent can swap in a poster. */
  onError?: () => void;
}

const LOUPE = 190;

export function SilkLoupeImage({ src, macroSrc, alt, zoom = 2.6, activeImage, lighting = "daylight", className, onError }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const [lens, setLens] = useState<{ x: number; y: number; bgX: string; bgY: string } | null>(null);
  const [broken, setBroken] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const displaySrc = activeImage || src;

  useEffect(() => {
    setLens(null);
    setBroken(false);
    setLoaded(false);
  }, [displaySrc, macroSrc]);

  const move = useCallback(
    (clientX: number, clientY: number) => {
      const node = frame.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
        setLens(null);
        return;
      }
      // background-size uses the container box so position math stays exact.
      const bgX = ((x / rect.width) * 100).toFixed(2);
      const bgY = ((y / rect.height) * 100).toFixed(2);
      setLens({ x, y, bgX, bgY });
    },
    [],
  );

  const fail = () => {
    setBroken(true);
    setLoaded(true);
    onError?.();
  };

  const source = broken ? macroSrc : displaySrc;
  const lightingFilter = lighting === "temple" ? "sepia(0.18) saturate(1.28) brightness(0.92) hue-rotate(-8deg)" : "none";

  return (
    <div
      ref={frame}
      className={cn(
        "group relative aspect-[4/5] w-full touch-none select-none overflow-hidden rounded-3xl bg-surface-2",
        className,
      )}
      onMouseEnter={(e) => move(e.clientX, e.clientY)}
      onMouseMove={(e) => move(e.clientX, e.clientY)}
      onMouseLeave={() => setLens(null)}
      onPointerDown={(e) => e.pointerType === "touch" && move(e.clientX, e.clientY)}
      onPointerMove={(e) => e.pointerType === "touch" && move(e.clientX, e.clientY)}
      onPointerLeave={() => setLens(null)}
      role="img"
      aria-label={`${alt} — hover or drag to inspect the weave`}
    >
      {!loaded && <div className="skeleton absolute inset-0" />}
      <img
        src={source}
        alt={alt}
        loading="eager"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={fail}
        className={cn(
          "absolute inset-0 h-full w-full object-cover transition-opacity duration-500",
          loaded ? "opacity-100" : "opacity-0",
        )}
        style={{ filter: lightingFilter }}
      />

      {/* Grain veil so the loupe edge reads as glass, not a hard cutout */}
      <div className="pointer-events-none absolute inset-0 weave-field opacity-[0.07]" />

      {lens && (
        <motion.div
          initial={{ opacity: 0, scale: 0.82 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.14 }}
          className="pointer-events-none absolute rounded-full border-2"
          style={{
            width: LOUPE,
            height: LOUPE,
            left: lens.x - LOUPE / 2,
            top: lens.y - LOUPE / 2,
            borderColor: "rgba(212,175,55,0.85)",
            boxShadow: "0 18px 40px -10px rgb(0 0 0 / 0.5), inset 0 0 0 6px rgb(255 255 255 / 0.12)",
            backgroundImage: `url(${displaySrc || macroSrc || source})`,
            backgroundSize: `${zoom * 100}% ${zoom * 100}%`,
            backgroundPosition: `${lens.bgX}% ${lens.bgY}%`,
            backgroundRepeat: "no-repeat",
            filter: lightingFilter,
          }}
        >
          <span className="absolute inset-x-0 -bottom-6 text-center font-mono text-[10px] text-gold">
            {zoom.toFixed(1)}×
          </span>
        </motion.div>
      )}

      <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
        <span className="glass num rounded-full border hairline px-2.5 py-1 font-mono text-[10px] ink-2">
          {zoom.toFixed(1)}× weave loupe
        </span>
        {broken && (
          <span className="rounded-full bg-rose/90 px-2.5 py-1 text-[10px] font-medium text-white">
            macro plate
          </span>
        )}
      </div>
    </div>
  );
}

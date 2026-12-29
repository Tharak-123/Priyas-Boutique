import { cn } from "@/utils/cn";

/**
 * Priya's Boutique royal emblem.
 *
 * A temple-lotus ring with a gopuram finial enclosing an intertwined serif P & B.
 * Three paint modes: ``gold`` for maroon/glass/dark surfaces, ``maroon`` for ivory,
 * and ``plate`` which fills the medallion with deep maroon for light chrome.
 *
 * The sheen is a gradient sweep on an SVG <stop> offset driven by CSS, so it works
 * inside the glass pill navbar without a wrapper or extra paint layer.
 */

export type LogoVariant = "gold" | "maroon" | "plate";

interface Props {
  size?: number;
  variant?: LogoVariant;
  wordmark?: boolean;
  className?: string;
  title?: string;
}

const PALETTE: Record<LogoVariant, { ring: string; mono: string; bg: string; text: string; sub: string }> = {
  gold: { ring: "url(#pb-gold)", mono: "url(#pb-gold)", bg: "transparent", text: "#D4AF37", sub: "#C9A227" },
  maroon: { ring: "url(#pb-gold-d)", mono: "#5C0F1C", bg: "transparent", text: "#5C0F1C", sub: "#A8841C" },
  plate: { ring: "url(#pb-gold)", mono: "url(#pb-gold)", bg: "#5C0F1C", text: "#5C0F1C", sub: "#A8841C" },
};

let uid = 0;

export function BrandLogo({ size = 40, variant = "gold", wordmark = false, className, title }: Props) {
  const id = `pbv${(uid += 1)}`;
  const c = PALETTE[variant];

  return (
    <span className={cn("group inline-flex items-center gap-2.5", className)}>
      <svg
        viewBox="0 0 64 64"
        width={size}
        height={size}
        role="img"
        aria-label={title ?? "Priya's Boutique emblem"}
        className="shrink-0 overflow-visible"
      >
        <defs>
          <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#F4E3B8" />
            <stop offset="0.45" stopColor="#D4AF37" />
            <stop offset="1" stopColor="#A8841C" />
          </linearGradient>
          <linearGradient id={`${id}-sheen`} x1="-1" y1="0" x2="0" y2="0" className="pb-sheen">
            <stop offset="0.2" stopColor="#FFF6DD" stopOpacity="0" />
            <stop offset="0.5" stopColor="#FFF6DD" stopOpacity="0.85" />
            <stop offset="0.8" stopColor="#FFF6DD" stopOpacity="0" />
          </linearGradient>
        </defs>

        {variant === "plate" && <rect x="1" y="1" width="62" height="62" rx="15" fill={c.bg} />}

        {/* temple-lotus frame */}
        <g fill="none" stroke={`url(#${id}-gold)`} strokeWidth="1.7">
          <circle cx="32" cy="32" r="23.5" opacity="0.95" />
          <circle cx="32" cy="32" r="19.2" opacity="0.55" strokeWidth="1" />
          <path d="M32 6.6c3.3 4.5 3.3 8.7 0 12.3-3.3-3.6-3.3-7.8 0-12.3Z" opacity="0.9" />
          <path d="M32 57.4c3.3-4.5 3.3-8.7 0-12.3-3.3 3.6-3.3 7.8 0 12.3Z" opacity="0.9" />
          <path d="M6.6 32c4.5-3.3 8.7-3.3 12.3 0-3.6 3.3-7.8 3.3-12.3 0Z" opacity="0.9" />
          <path d="M57.4 32c-4.5-3.3-8.7-3.3-12.3 0 3.6 3.3 7.8 3.3 12.3 0Z" opacity="0.9" />
        </g>

        {/* gopuram finial */}
        <path d={`M32 2.6c1.7 1.9 1.7 3.4 0 5.2-1.7-1.8-1.7-3.3 0-5.2Z`} fill={`url(#${id}-gold)`} />

        {/* intertwined P & B */}
        <g fontFamily="'Playfair Display', Georgia, serif" fontWeight="600" fill={`url(#${id}-gold)`}>
          <text x="20.4" y="41.8" fontSize="25.5">P</text>
          <text x="31.2" y="41.8" fontSize="25.5">B</text>
        </g>

        {/* hover sheen — clipped to the emblem so it reads as light on metal */}
        <rect x="0" y="0" width="64" height="64" fill={`url(#${id}-sheen)`} className="pb-sheen-rect" />
      </svg>

      {wordmark && (
        <span className="leading-none">
          <span className="block font-display text-[21px] tracking-tight" style={{ color: c.text }}>
            Priya&rsquo;s Boutique
          </span>
          <span className="eyebrow block" style={{ color: c.sub, fontSize: "9.5px" }}>
            Proddatur · Andhra Pradesh
          </span>
        </span>
      )}
    </span>
  );
}

export default BrandLogo;

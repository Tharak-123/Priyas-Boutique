import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Ruler, Scissors, Sparkles, Truck } from "lucide-react";
import { useState } from "react";
import { cn } from "@/utils/cn";
import { CONFIG, inr } from "@/data/catalog";
import { spring } from "@/utils/motion";
import type { Customization, Product } from "@/types";

/**
 * Category-aware personalisation.
 *
 * Drapes (Sarees / Pattu / Banaras) toggle the included unstitched blouse piece
 * against fall & pico finishing. Tailored pieces (Lehengas / Pattu Dresses) get a
 * size ladder plus a collapsible measurement drawer whose four fields are stored
 * as JSON on the order line, exactly as the FastAPI `customization` column does.
 */

interface Props {
  product: Product;
  value: Customization;
  size: string;
  onSize: (size: string) => void;
  onChange: (patch: Customization) => void;
}

const FIELDS: Array<[keyof NonNullable<Customization["measurements"]>, string, number, number]> = [
  ["bust", "Bust", 28, 52],
  ["waist", "Waist", 22, 52],
  ["hip", "Hip", 26, 62],
  ["length", "Length", 20, 60],
];

export function CustomizationDrawer({ product, value, size, onSize, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const isDrape = product.includes_blouse_piece || product.fall_pico_available;
  const measurements = value.measurements ?? {};

  const setMeasurement = (key: keyof NonNullable<Customization["measurements"]>, raw: string) => {
    const number = raw === "" ? undefined : Math.max(0, Number(raw));
    onChange({
      ...value,
      measurements: { ...measurements, [key]: number },
    });
  };

  const filled = FIELDS.filter(([key]) => measurements[key]).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="eyebrow ink-2">Select size</span>
        <span className="num ml-auto text-[11px] ink-2">
          {product.stock > 0 ? `${product.stock} in studio stock` : "Made to order"}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {product.sizes.map((option) => (
          <button
            key={option}
            onClick={() => onSize(option)}
            aria-pressed={size === option}
            className={cn(
              "relative min-w-[3.25rem] rounded-full border px-4 py-2 text-[13px] font-medium transition-colors",
              size === option
                ? "border-maroon text-ivory dark:border-gold dark:text-obsidian"
                : "hairline ink hover:border-maroon/50 dark:hover:border-gold/50",
            )}
            style={size === option ? { background: size === option ? (isDrape ? "#6A0F2A" : "#6A0F2A") : undefined } : undefined}
          >
            {size === option && (
              <motion.span
                layoutId="size-pill"
                className="absolute inset-0 -z-10 rounded-full bg-maroon dark:bg-gold"
                transition={spring.pill}
              />
            )}
            {option}
          </button>
        ))}
      </div>

      {/* ---------------------------------- drape categories --------------------------------- */}
      {isDrape && (
        <div className="space-y-2">
          <h4 className="flex items-center gap-2 font-display text-[17px] ink">
            <Scissors className="h-4 w-4 text-gold-deep dark:text-gold" strokeWidth={1.6} />
            Blouse & finishing
          </h4>

          <button
            onClick={() => onChange({ ...value, blouse_piece: !value.blouse_piece, fall_pico: false })}
            className={cn(
              "flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors",
              value.blouse_piece && !value.fall_pico
                ? "border-maroon/60 bg-maroon/5 dark:border-gold/50 dark:bg-gold/10"
                : "hairline",
            )}
          >
            <Marker active={Boolean(value.blouse_piece) && !value.fall_pico} />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-medium ink">Unstitched blouse piece — included</span>
              <span className="mt-0.5 block text-[12px] leading-relaxed ink-2">
                0.8 m of the same weave, matching the border. Free with every drape.
              </span>
            </span>
            <span className="num shrink-0 text-[13px] font-semibold text-emerald-700 dark:text-emerald-400">
              Free
            </span>
          </button>

          {product.fall_pico_available && (
            <button
              onClick={() => onChange({ ...value, fall_pico: !value.fall_pico, blouse_piece: !value.fall_pico })}
              className={cn(
                "flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                value.fall_pico
                  ? "border-maroon/60 bg-maroon/5 dark:border-gold/50 dark:bg-gold/10"
                  : "hairline",
              )}
            >
              <Marker active={Boolean(value.fall_pico)} />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-medium ink">Fall &amp; pico finishing</span>
                <span className="mt-0.5 block text-[12px] leading-relaxed ink-2">
                  A 4-inch fall protects the hem; pico edges it. Adds 2 working days.
                </span>
              </span>
              <span className="num shrink-0 text-[13px] font-semibold ink">+{inr(CONFIG.fall_pico_charge)}</span>
            </button>
          )}
        </div>
      )}

      {/* -------------------------------- tailored categories ------------------------------- */}
      {product.custom_stitching_available && (
        <div className="overflow-hidden rounded-2xl border hairline">
          <button
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="flex w-full items-center gap-3 p-3.5 text-left"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-maroon/10 text-maroon dark:bg-gold/15 dark:text-gold">
              <Ruler className="h-4 w-4" strokeWidth={1.6} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-medium ink">Custom stitching measurements</span>
              <span className="block text-[12px] ink-2">
                {filled ? `${filled} of 4 recorded · stitched to fit` : "Optional — leave blank for our standard grade"}
              </span>
            </span>
            <motion.span animate={{ rotate: open ? 180 : 0 }} transition={spring.sheet} className="ink-2">
              <ChevronDown className="h-4 w-4" strokeWidth={1.6} />
            </motion.span>
          </button>

          <AnimatePresence initial={false}>
            {open && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={spring.sheet}
                className="overflow-hidden"
              >
                <div className="grid grid-cols-2 gap-3 border-t hairline p-3.5 sm:grid-cols-4">
                  {FIELDS.map(([key, label, min, max]) => (
                    <label key={key} className="block">
                      <span className="eyebrow mb-1.5 block ink-2">{label} (in)</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min={min}
                        max={max}
                        value={measurements[key] ?? ""}
                        onChange={(e) => setMeasurement(key, e.target.value)}
                        placeholder={`${min}–${max}`}
                        className="num w-full rounded-xl border hairline bg-surface px-3 py-2.5 text-[14px] ink outline-none transition-colors focus:border-maroon dark:focus:border-gold"
                      />
                    </label>
                  ))}
                </div>
                <p className="border-t hairline bg-surface-2 px-3.5 py-2.5 text-[11.5px] leading-relaxed ink-2">
                  <Truck className="mr-1 inline h-3.5 w-3.5 text-gold-deep dark:text-gold" />
                  Made-to-measure pieces enter the bench queue immediately after UPI verification and
                  cannot be returned once stitching starts.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      <label className="flex cursor-pointer items-center gap-3 rounded-2xl border hairline p-3.5">
        <input
          type="checkbox"
          checked={Boolean(value.gift_wrap)}
          onChange={(e) => onChange({ ...value, gift_wrap: e.target.checked })}
          className="h-4 w-4 accent-maroon"
        />
        <Sparkles className="h-4 w-4 text-gold-deep dark:text-gold" strokeWidth={1.6} />
        <span className="text-[14px] ink">Gift wrap in a muslin pouch</span>
        <span className="num ml-auto text-[13px] ink-2">Free</span>
      </label>
    </div>
  );
}

function Marker({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition-colors",
        active ? "border-maroon bg-maroon text-ivory dark:border-gold dark:bg-gold dark:text-obsidian" : "hairline",
      )}
    >
      {active && (
        <motion.svg
          viewBox="0 0 24 24"
          className="h-3 w-3"
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={spring.bounce}
        >
          <path d="M4.5 12.5 9 17 19.5 6.5 18.5 5.5 9 15 5.5 11.5z" fill="currentColor" />
        </motion.svg>
      )}
    </span>
  );
}

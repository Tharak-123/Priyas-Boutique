import { AnimatePresence, motion } from "framer-motion";
import { Check, Package, Sparkles, TriangleAlert } from "lucide-react";
import { cn } from "@/utils/cn";
import { spring } from "@/utils/motion";
import { useApp, type IslandEvent } from "@/context/App";

/**
 * Dynamic Island / Live Activity pill.
 *
 * A single `layoutId` element morphs between a slim status dot and a full
 * activity card, so the same surface that whispers "bag updated" also expands
 * into a live tracking card the moment an SSE frame arrives.
 */

const TONES: Record<IslandEvent["tone"], { ring: string; dot: string; text: string }> = {
  gold: { ring: "border-gold/50", dot: "bg-gold", text: "text-gold-deep dark:text-gold" },
  emerald: { ring: "border-emerald-500/45", dot: "bg-emerald-500", text: "text-emerald-700 dark:text-emerald-400" },
  rose: { ring: "border-rose/50", dot: "bg-rose", text: "text-rose dark:text-rose-soft" },
  sky: { ring: "border-sky-500/45", dot: "bg-sky-500", text: "text-sky-700 dark:text-sky-400" },
};

function Glyph({ tone }: { tone: IslandEvent["tone"] }) {
  const cls = "h-3.5 w-3.5";
  if (tone === "emerald") return <Check className={cls} strokeWidth={2.2} />;
  if (tone === "rose") return <TriangleAlert className={cls} strokeWidth={1.9} />;
  if (tone === "sky") return <Package className={cls} strokeWidth={1.8} />;
  return <Sparkles className={cls} strokeWidth={1.8} />;
}

export function DynamicIsland() {
  const { island, clearIsland, navigate } = useApp();
  const tone = TONES[island?.tone ?? "gold"];

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[70] flex justify-center px-3">
      <AnimatePresence mode="wait">
        {island && (
          <motion.div
            key={island.id}
            layoutId="dynamic-island"
            layout
            initial={{ width: 44, height: 44, opacity: 0, y: -14 }}
            animate={{ width: "auto", height: "auto", opacity: 1, y: 0 }}
            exit={{ width: 44, height: 44, opacity: 0, y: -14 }}
            transition={spring.island}
            className={cn(
              "glass-strong pointer-events-auto relative flex max-w-[min(94vw,26rem)] items-center gap-3 overflow-hidden rounded-full border px-3 py-2.5 shadow-lift",
              tone.ring,
            )}
          >
            <span
              className={cn(
                "grid h-7 w-7 shrink-0 place-items-center rounded-full text-ivory",
                island.tone === "gold" && "bg-maroon dark:bg-gold dark:text-obsidian",
                island.tone === "emerald" && "bg-emerald-600",
                island.tone === "rose" && "bg-rose",
                island.tone === "sky" && "bg-sky-600",
              )}
            >
              <Glyph tone={island.tone} />
            </span>

            <motion.div
              initial={{ opacity: 0, x: 6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ ...spring.sheet, delay: 0.06 }}
              className="min-w-0 flex-1"
            >
              <p className="truncate text-[13px] font-semibold leading-tight ink">{island.title}</p>
              <p className="truncate text-[11.5px] leading-tight ink-2">{island.detail}</p>
            </motion.div>

            {typeof island.progress === "number" && (
              <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/5 dark:bg-white/5">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, Math.max(0, island.progress))}%` }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                  className={cn("h-full", tone.dot)}
                />
              </div>
            )}

            {island.href && (
              <button
                onClick={() => {
                  const id = island.href!.split("/").pop() ?? "";
                  navigate(id.startsWith("PB") ? { name: "track", orderId: id } : { name: "storefront" });
                  clearIsland();
                }}
                className={cn("shrink-0 text-[12px] font-semibold underline-offset-2 hover:underline", tone.text)}
              >
                Track
              </button>
            )}

            <button
              onClick={clearIsland}
              aria-label="Dismiss"
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[15px] ink-2 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            >
              ×
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

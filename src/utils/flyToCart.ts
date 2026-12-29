/**
 * Fly-to-cart arc.
 *
 * Clones the product thumbnail and animates it along a parabolic path into the
 * header bag using the Web Animations API — only transform/opacity are touched,
 * so every flight stays on the compositor. Rapid multi-taps each spawn their own
 * independent arc and self-remove on finish.
 */

const BAG_SELECTOR = "[data-cart-anchor]";

interface FlyOptions {
  /** CSS selector or element for the source artwork. */
  source: string | Element;
  reducedMotion?: boolean;
  onLand?: () => void;
}

function midpointArc(from: DOMRect, to: DOMRect) {
  const startX = from.left + from.width / 2;
  const startY = from.top + from.height / 2;
  const endX = to.left + to.width / 2;
  const endY = to.top + to.height / 2;

  const dx = endX - startX;
  const dy = endY - startY;
  // Perpendicular offset gives the flight its bend; longer hops arc higher.
  const lift = Math.min(190, 60 + Math.abs(dx) * 0.22 + Math.abs(dy) * 0.1);
  return {
    controls: [
      [startX + dx * 0.25, startY - lift],
      [startX + dx * 0.72, startY - lift * 0.55],
    ],
    end: [endX, endY],
  };
}

export function flyToCart({ source, reducedMotion = false, onLand }: FlyOptions): void {
  if (typeof document === "undefined") return;
  const el = typeof source === "string" ? document.querySelector(source) : source;
  const bag = document.querySelector(BAG_SELECTOR);
  if (!el || !bag) {
    onLand?.();
    return;
  }

  const from = el.getBoundingClientRect();
  const to = bag.getBoundingClientRect();
  if (from.width === 0 || reducedMotion) {
    pulseBag();
    onLand?.();
    return;
  }

  const clone = el.cloneNode(true) as HTMLElement;
  const computed = getComputedStyle(el);
  Object.assign(clone.style, {
    position: "fixed",
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    margin: "0",
    objectFit: computed.objectFit || "cover",
    borderRadius: computed.borderRadius || "14px",
    pointerEvents: "none",
    zIndex: "9999",
    willChange: "transform, opacity",
    boxShadow: "0 18px 40px -12px rgb(106 15 42 / 0.45)",
  });
  clone.removeAttribute("id");
  document.body.appendChild(clone);

  const { controls, end } = midpointArc(from, to);
  // Sample the bezier so we get a true arc from a two-keyframe WAAPI call.
  const samples = 26;
  const translate: string[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const mt = 1 - t;
    const x =
      mt ** 3 * (from.left + from.width / 2) +
      3 * mt ** 2 * t * controls[0][0] +
      3 * mt * t ** 2 * controls[1][0] +
      t ** 3 * end[0];
    const y =
      mt ** 3 * (from.top + from.height / 2) +
      3 * mt ** 2 * t * controls[0][1] +
      3 * mt * t ** 2 * controls[1][1] +
      t ** 3 * end[1];
    translate.push(`translate3d(${x - (from.left + from.width / 2)}px, ${y - (from.top + from.height / 2)}px, 0)`);
  }

  const animation = clone.animate(
    [
      { transform: `${translate[0]} scale(1)`, opacity: 0.85, offset: 0 },
      { transform: `${translate[Math.floor(samples * 0.12)]} scale(1.08)`, opacity: 1, offset: 0.14 },
      { transform: translate[Math.floor(samples * 0.55)], opacity: 0.96, offset: 0.6 },
      { transform: `${translate[samples]} scale(0.15)`, opacity: 0, offset: 1 },
    ],
    {
      duration: 720,
      easing: "cubic-bezier(0.34, 0.02, 0.2, 1)",
      fill: "forwards",
    },
  );

  const cleanup = () => clone.remove();
  animation.onfinish = () => {
    cleanup();
    pulseBag();
    onLand?.();
  };
  animation.oncancel = cleanup;
  // Belt-and-braces: never leak nodes if the tab is backgrounded mid-flight.
  window.setTimeout(cleanup, 1400);
}

/** Spring bounce on the bag badge once the arc lands. */
export function pulseBag(): void {
  const bag = document.querySelector<HTMLElement>(BAG_SELECTOR);
  if (!bag) return;
  bag.animate(
    [
      { transform: "scale(1)" },
      { transform: "scale(1.32)" },
      { transform: "scale(0.92)" },
      { transform: "scale(1)" },
    ],
    { duration: 460, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" },
  );
}

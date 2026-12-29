import { useEffect, useState } from "react";
import type { Transition, Variants } from "framer-motion";

/** iOS-style damped springs — the shared motion vocabulary of the app. */
export const spring = {
  sheet: { type: "spring", stiffness: 440, damping: 34, mass: 0.72 } satisfies Transition,
  island: { type: "spring", stiffness: 520, damping: 38, mass: 0.65 } satisfies Transition,
  pill: { type: "spring", stiffness: 620, damping: 42, mass: 0.55 } satisfies Transition,
  bounce: { type: "spring", stiffness: 380, damping: 24, mass: 0.65 } satisfies Transition,
  gentle: { type: "spring", stiffness: 260, damping: 28, mass: 0.7 } satisfies Transition,
} as const;

export const reducedTransition: Transition = { duration: 0.18, ease: "easeOut" };

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  return reduced;
}

export function useInView<T extends Element>(
  ref: React.RefObject<T | null>,
  options: IntersectionObserverInit = { threshold: 0.12 },
): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => entry.isIntersecting && setSeen(true));
    }, options);
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, options.threshold, options.root, options.rootMargin]);
  return seen;
}

/** Pause rendering when an element scrolls out of the viewport (WebGL guard). */
export function useVisibility(ref: React.RefObject<Element | null>): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries[0]?.isIntersecting ?? true),
      { threshold: 0.02 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return visible;
}

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: spring.gentle },
};

export const staggerParent: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.94 },
  show: { opacity: 1, scale: 1, transition: spring.sheet },
};

export const sheetScrim: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.22 } },
};

/** Scroll depth multipliers for the storytelling sections. */
export const depth = { slow: 0.35, mid: 0.6, fast: 1 } as const;

export const hasWebGL = (): boolean => {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
};

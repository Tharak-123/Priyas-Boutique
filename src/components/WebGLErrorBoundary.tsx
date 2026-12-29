import { Component, type ErrorInfo, type ReactNode } from "react";
import { hasWebGL } from "@/utils/motion";

interface Props {
  children: ReactNode;
  /** Pure-CSS stand-in shown when WebGL is missing or the scene throws. */
  fallback: ReactNode;
  label?: string;
}

interface State {
  failed: boolean;
}

/**
 * WebGL guard rail.
 *
 * Every R3F surface is wrapped so a driver crash, a blocked context or a
 * headless test runner degrades to a hand-written CSS drape instead of a blank
 * rectangle. Re-checks context availability on mount, not just at module load.
 */
export class WebGLErrorBoundary extends Component<Props, State> {
  state: State = { failed: !hasWebGL() };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) {
      console.warn("[WebGL] falling back to CSS render:", error.message, info.componentStack);
    }
  }

  componentDidUpdate(_props: Props, prev: State) {
    if (prev.failed && !this.state.failed && !hasWebGL()) this.setState({ failed: true });
  }

  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

/** Shared CSS drape used by both 3D fallbacks. */
export function SilkFallback({
  tint = "#6A0F2A",
  caption = "3D preview unavailable — showing the woven studio plate",
}: {
  tint?: string;
  caption?: string;
}) {
  return (
    <div
      className="relative grid h-full w-full place-items-center overflow-hidden rounded-3xl"
      style={{ perspective: "900px" }}
      role="img"
      aria-label={caption}
    >
      <div className="absolute inset-0 weave-field opacity-40" />
      <div className="preserve-3d relative h-56 w-40 rotate-x-14 float-drift">
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="absolute inset-y-0 rounded-full"
            style={{
              width: `${12 + i * 3}%`,
              left: `${i * 20}%`,
              background: `linear-gradient(180deg, ${tint}, rgba(212,175,55,0.9) 45%, ${tint})`,
              transform: `translateZ(${i * 8 - 16}px) rotateY(${-10 + i * 5}deg)`,
              opacity: 0.85,
              filter: `saturate(${1 + i * 0.06})`,
            }}
          />
        ))}
      </div>
      <p className="absolute bottom-4 px-4 text-center text-[11px] leading-snug ink-2">{caption}</p>
    </div>
  );
}

export const useWebGLAvailable = hasWebGL;

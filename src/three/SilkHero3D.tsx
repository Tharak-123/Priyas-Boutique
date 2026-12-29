import { useMemo, useRef } from "react";
import { Canvas, useFrame, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import { readTheme } from "@/context/Theme";
import { useReducedMotion, useVisibility } from "@/utils/motion";

/**
 * 3D silk + zari hero field.
 *
 * Five extruded ribbon bands share one custom shader: a vertex wave built from
 * three summed sines (so the ripple never looks like a plain sine sheet), and a
 * fragment pass that layers an anisotropic-style brushed highlight over a
 * champagne-gold / deep-maroon / royal-silk gradient with fresnel rim light.
 *
 * Cost controls: DPR capped at 1.5, rendering stops entirely when the canvas
 * scrolls out of view, and pointer parallax is replaced by a slow auto-drift on
 * touch devices and under prefers-reduced-motion.
 */

interface RibbonProps {
  index: number;
  reduced: boolean;
}

const PALETTE = {
  light: { a: "#6A0F2A", b: "#D4AF37", c: "#8E2A4D", rim: "#FFF3D0" },
  dark: { a: "#2A0714", b: "#D4AF37", c: "#5E1B36", rim: "#FFE9B3" },
};

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPointerX;
  uniform float uPointerY;
  uniform float uSpeed;
  varying vec2 vUv;
  varying float uWave;
  varying vec3 vNormal2;
  varying vec3 vView;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float t = uTime * uSpeed;
    // Three summed waves: a long body sway, a mid-frequency pleat and a fine shiver.
    float wave =
        sin(pos.x * 1.9 + t * 1.15) * 0.42
      + sin(pos.x * 4.4 - t * 0.85 + pos.y * 1.3) * 0.16
      + sin((pos.y * 3.1 + pos.x * 2.2) + t * 1.9) * 0.07;

    // Cursor pulls a soft bulge through the cloth near the pointer.
    float bulge = smoothstep(1.25, 0.0, distance(uv, vec2(uPointerX * 0.5 + 0.5, uPointerY * 0.5 + 0.5)));
    wave += bulge * 0.5;

    pos.z += wave;
    pos.x += sin(pos.y * 2.0 + t * 0.6) * 0.055;

    uWave = wave;

    // Cheap analytic normal from the wave derivative for the specular pass.
    float dx = cos(pos.x * 1.9 + t * 1.15) * 0.42 * 1.9;
    vNormal2 = normalize(vec3(-dx * 0.18, 0.25, 1.0));
    vView = normalize(cameraPosition - pos);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  uniform vec3 uRim;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  varying float uWave;
  varying vec3 vNormal2;
  varying vec3 vView;

  void main() {
    // Warp/weft micro-pattern, tighter than the mesh so it reads as woven silk.
    float weave = sin(vUv.x * 220.0) * 0.5 + 0.5;
    float weave2 = sin(vUv.y * 150.0) * 0.5 + 0.5;
    float cloth = mix(0.94, 1.04, weave * weave2);

    // Body gradient: maroon core, gold where the cloth rolls toward the light.
    float roll = smoothstep(-0.55, 0.75, uWave);
    vec3 base = mix(uColorA, uColorC, vUv.y);
    base = mix(base, uColorB, roll * 0.72);

    // Brushed anisotropic highlight streaking horizontally along the weft.
    float streak = pow(max(0.0, sin(vUv.x * 9.0 + uTime * 0.35 + uWave * 2.4)), 22.0);
    base += uRim * streak * 0.55;

    // Fresnel rim so the ribbon edge catches studio light.
    float fres = pow(1.0 - max(dot(normalize(vNormal2), normalize(vView)), 0.0), 3.0);
    base += uRim * fres * 0.42;

    // Zari border bands along the top and bottom selvedge.
    float border = smoothstep(0.035, 0.0, vUv.y) + smoothstep(0.965, 1.0, vUv.y);
    base = mix(base, uRim, border * 0.8);

    base *= cloth;
    gl_FragColor = vec4(base, uOpacity * (0.72 + roll * 0.28));
  }
`;

function Ribbon({ index, reduced }: RibbonProps) {
  const mesh = useRef<THREE.Mesh>(null);
  const theme = readTheme();
  const colors = PALETTE[theme === "ios" ? "light" : theme];

  const uniforms = useMemo(
    () => ({
      uTime: { value: index * 3.4 },
      uSpeed: { value: reduced ? 0.12 : 0.42 + index * 0.05 },
      uPointerX: { value: 0 },
      uPointerY: { value: 0 },
      uColorA: { value: new THREE.Color(colors.a) },
      uColorB: { value: new THREE.Color(colors.b) },
      uColorC: { value: new THREE.Color(colors.c) },
      uRim: { value: new THREE.Color(colors.rim) },
      uOpacity: { value: 0.92 - index * 0.11 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [colors.a, colors.b, colors.c, colors.rim, reduced, index],
  );

  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(5.4 + index * 0.6, 1.15 + index * 0.22, 64, 14);
    return geo;
  }, [index]);

  useFrame((state, delta) => {
    const material = mesh.current?.material as THREE.ShaderMaterial | undefined;
    if (!material) return;
    const u = material.uniforms;
    u.uTime.value += reduced ? delta * 0.12 : delta;

    if (reduced) {
      u.uPointerX.value = 0;
      u.uPointerY.value = 0;
    } else {
      // Smooth-follow the pointer; touch devices stay near centre with a drift.
      const drift = Math.sin(u.uTime.value * 0.25) * 0.35;
      const targetX = Number.isFinite(state.pointer.x) ? state.pointer.x : 0;
      const targetY = Number.isFinite(state.pointer.y) ? state.pointer.y : 0;
      const coarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
      u.uPointerX.value = THREE.MathUtils.lerp(u.uPointerX.value, coarse ? drift : targetX, 0.05);
      u.uPointerY.value = THREE.MathUtils.lerp(u.uPointerY.value, coarse ? drift * 0.4 : targetY, 0.05);
    }

    if (mesh.current) {
      mesh.current.rotation.z = Math.sin(u.uTime.value * 0.18 + index) * 0.09;
      mesh.current.position.y = THREE.MathUtils.lerp(
        mesh.current.position.y,
        -1.1 + index * 0.62 + (reduced ? 0 : state.pointer.y * 0.12),
        0.04,
      );
    }
  });

  return (
    <mesh ref={mesh} geometry={geometry} position={[index * 0.12 - 0.24, -1.1 + index * 0.62, -index * 0.5]}>
      <shaderMaterial
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

function Rig({ reduced }: { reduced: boolean }) {
  const group = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!group.current || reduced) return;
    group.current.rotation.y = THREE.MathUtils.lerp(
      group.current.rotation.y,
      state.pointer.x * 0.16,
      0.045,
    );
    group.current.rotation.x = THREE.MathUtils.lerp(
      group.current.rotation.x,
      -state.pointer.y * 0.1,
      0.045,
    );
  });
  return (
    <group ref={group} position={[0, 0, 0]}>
      {[0, 1, 2, 3].map((i) => (
        <Ribbon key={i} index={i} reduced={reduced} />
      ))}
    </group>
  );
}

export interface SilkHero3DProps {
  className?: string;
}

export default function SilkHero3D({ className = "" }: SilkHero3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const visible = useVisibility(host);
  const reduced = useReducedMotion();

  return (
    <div ref={host} className={className} aria-hidden="true">
      <Canvas
        dpr={[1, 1.25]}
        frameloop={visible && !reduced ? "always" : visible ? "demand" : "never"}
        camera={{ position: [0, 0, 5.2], fov: 42 }}
        gl={{
          antialias: false,
          alpha: true,
          powerPreference: "high-performance",
          failIfMajorPerformanceCaveat: false,
        }}
        style={{ pointerEvents: "none" }}
      >
        <ambientLight intensity={0.75} />
        <directionalLight position={[3, 4, 5]} intensity={1.15} color="#FFE9C4" />
        <directionalLight position={[-4, -2, 2]} intensity={0.6} color="#D4AF37" />
        <Rig reduced={reduced} />
      </Canvas>
    </div>
  );
}

export type RibbonProps2 = ThreeElements["mesh"];

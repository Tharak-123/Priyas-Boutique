import * as THREE from "three";

/**
 * Shared woven-silk shader.
 *
 * One vertex/fragment pair serves every 3D surface in the storefront (curtain,
 * hanging rail, filmstrip ribbon, loom preview) by switching uniforms instead of
 * shipping four near-duplicate materials.
 *
 * The vertex pass sums three sines at different frequencies so the ripple never
 * looks like a wobbling plane; the fragment pass layers:
 *   1. warp/weft micro-grain (two crossed sines, tighter than the mesh),
 *   2. a korvai-style interlocked border along both selvedges,
 *   3. a brushed anisotropic streak that runs along the weft,
 *   4. fresnel rim so folds catch studio light,
 *   5. brocade butis for the `pattern === 1` mode.
 */

export const SILK_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uAmp;
  uniform float uSway;
  uniform vec2 uPointer;
  varying vec2 vUv;
  varying float vWave;
  varying vec3 vWorld;
  varying vec3 vView;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float t = uTime * uSpeed;

    float wave =
        sin(pos.x * 1.7 + t * 1.05) * 0.46
      + sin(pos.x * 3.9 - t * 0.8 + pos.y * 1.15) * 0.2
      + sin((pos.y * 2.6 + pos.x * 1.9) + t * 1.7) * 0.09;

    // Hang sway: rotation about the top edge, so cloth on a rail moves like cloth.
    wave += uSway * sin(pos.y * 1.2 + t * 0.7) * (1.0 - uv.y);

    float bulge = smoothstep(1.1, 0.0, distance(uv, uPointer * 0.5 + 0.5));
    pos.z += wave * uAmp + bulge * uAmp * 0.85;
    pos.x += sin(pos.y * 1.9 + t * 0.55) * 0.045 * uAmp;

    vWave = wave;
    vView = normalize(cameraPosition - pos);
    vWorld = pos;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const SILK_FRAGMENT = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  uniform float uPattern;
  uniform float uBorder;
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;
  varying float vWave;
  varying vec3 vWorld;
  varying vec3 vView;

  void main() {
    float grain = (sin(vUv.x * 260.0) * 0.5 + 0.5) * (sin(vUv.y * 190.0) * 0.5 + 0.5);
    vec3 base = mix(uColorA, uColorC, smoothstep(0.0, 1.0, vUv.y));

    // Fold highlight where the cloth rolls toward the key light.
    float roll = smoothstep(-0.6, 0.8, vWave);
    base = mix(base, uColorB, roll * 0.62);

    // Brushed anisotropic streak travelling along the weft.
    float streak = pow(max(sin(vUv.x * 8.0 + uTime * 0.3 + vWave * 2.6), 0.0), 20.0);
    base += uColorB * streak * 0.5;

    // Fresnel rim on fold crests.
    float fres = pow(1.0 - max(dot(normalize(vec3(0.0, 0.22, 1.0)), normalize(vView)), 0.0), 3.0);
    base += uColorB * fres * 0.38;

    // Korvai selvedge: interlocked gold band top and bottom.
    float band = smoothstep(uBorder, 0.0, vUv.y) + smoothstep(1.0 - uBorder, 1.0, vUv.y);
    float zig = step(0.5, fract(vUv.x * 46.0 + (vUv.y < 0.5 ? 0.0 : 0.5)));
    base = mix(base, uColorB, band * (0.55 + zig * 0.45));

    // Brocade butis — a diamond lattice of gold motifs.
    if (uPattern > 0.5) {
      vec2 g = fract(vUv * vec2(15.0, 11.0)) - 0.5;
      float diamond = 1.0 - smoothstep(0.1, 0.34, abs(g.x) + abs(g.y));
      float stagger = step(0.5, fract(floor(vUv.y * 11.0) * 0.5 + floor(vUv.x * 15.0) * 0.25));
      base = mix(base, uColorB * (0.86 + roll * 0.5), diamond * (0.28 + stagger * 0.5) * (1.0 - band * 0.4));
    }

    base *= mix(0.95, 1.05, grain);
    gl_FragColor = vec4(base, uOpacity * (0.74 + roll * 0.26));
  }
`;

export interface SilkUniformOptions {
  a: string;
  b: string;
  c: string;
  pattern?: number;
  border?: number;
  opacity?: number;
  amp?: number;
  speed?: number;
  sway?: number;
  time?: number;
}

export function makeSilkUniforms(o: SilkUniformOptions) {
  return {
    uTime: { value: o.time ?? 0 },
    uSpeed: { value: o.speed ?? 0.5 },
    uAmp: { value: o.amp ?? 1 },
    uSway: { value: o.sway ?? 0 },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uColorA: { value: new THREE.Color(o.a) },
    uColorB: { value: new THREE.Color(o.b) },
    uColorC: { value: new THREE.Color(o.c) },
    uPattern: { value: o.pattern ?? 0 },
    uBorder: { value: o.border ?? 0.06 },
    uOpacity: { value: o.opacity ?? 1 },
  };
}

/** Cheap metallic silk for non-shader props (blouse, rails, frames). */
export function metal(color: string, metalness = 0.86, roughness = 0.26) {
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), metalness, roughness });
}

export const STUDIO = {
  key: "#FFE7BD",
  fill: "#9BB8FF",
  warm: "#D4AF37",
  crimson: "#6B0F1A",
  crimson2: "#8B1522",
  ivory: "#FAF6F0",
  obsidian: "#141010",
} as const;

/** Frame-to-frame damping helper so pointer follow never snaps. */
export const damp = THREE.MathUtils.damp;

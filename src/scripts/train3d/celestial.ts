// ---------- procedural planets, rings, comet tails and asteroids ----------
import * as THREE from 'three';
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE_GLSL } from './glsl';
import { mulberry32 } from './math';

/** Direction to the sun in camera space; passers live in the camera's frame. */
export const SUN = new THREE.Vector3(-0.66, 0.44, 0.5).normalize();
export const RING_INNER = 1.35;
export const RING_OUTER = 2.35;
export const HALO = 1.16; // atmosphere shell radius, relative to the body

export const PLANET_KINDS = { gas: 0, rock: 1, ocean: 2, ice: 3, lava: 4 } as const;
export type PlanetKind = keyof typeof PLANET_KINDS;

export interface PlanetLook {
  kind: PlanetKind;
  /** Dark, base, light and accent colours. */
  palette: [number, number, number, number];
  air: number;
  /** Atmosphere strength; 0 for airless bodies. */
  airPower: number;
}

const BODY_VERTEX = /* glsl */ `
varying vec3 vLocal;
varying vec3 vNormalV;
varying vec3 vViewDir;
void main() {
  vLocal = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormalV = normalize(normalMatrix * normal);
  vViewDir = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const PLANET_FRAGMENT = /* glsl */ `
uniform int uKind;
uniform vec3 uPalette[4];
uniform vec3 uAir;
uniform float uAirPower;
uniform float uSeed;
uniform float uSpin;
uniform vec3 uSun;
uniform vec3 uSunLocal;
uniform float uRing;
varying vec3 vLocal;
varying vec3 vNormalV;
varying vec3 vViewDir;
${NOISE_GLSL}

// Impact craters: bowl with a raised rim, one candidate per noise cell.
float craters(vec3 p) {
  vec3 cell = floor(p);
  float h = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 c = cell + vec3(x, y, z);
    vec3 center = c + 0.2 + 0.6 * vec3(hash31(c + 1.7), hash31(c + 5.3), hash31(c + 9.1));
    float r = 0.18 + 0.3 * hash31(c + 13.7);
    float d = distance(p, center) / r;
    h += smoothstep(1.0, 0.55, d) * -0.7 + smoothstep(0.3, 0.0, abs(d - 1.0)) * 0.4;
  }
  return h;
}
float ridged(vec3 p) { return 1.0 - abs(fbm3(p) * 2.0 - 1.0); }

void main() {
  float cs = cos(uSpin);
  float sn = sin(uSpin);
  vec3 p = normalize(vLocal);
  p = vec3(p.x * cs - p.z * sn, p.y, p.x * sn + p.z * cs);
  vec3 q = p + uSeed;
  vec3 col;
  vec3 emit = vec3(0.0);
  float height = 0.0;
  float bump = 0.0;
  float gloss = 0.0;
  float cloud = 0.0;

  if (uKind == 0) {
    // Gas giant: sheared bands, fine streaks and one long-lived storm.
    float shear = fbm3(vec3(q.x * 2.2, q.y * 6.0, q.z * 2.2)) - 0.5;
    vec3 eye = normalize(vec3(0.75, -0.32, 0.58));
    vec3 d = (p - eye) * vec3(1.0, 2.1, 1.0);
    float storm = smoothstep(0.42, 0.0, length(d));
    float lat = p.y + shear * 0.13 + storm * 0.05 * sin(length(d) * 38.0);
    float bands = noise3(vec3(lat * 9.0, uSeed, 2.0));
    float fine = fbm3(vec3(q.x * 3.0, lat * 34.0, q.z * 3.0));
    col = mix(uPalette[0], uPalette[1], smoothstep(0.2, 0.55, bands));
    col = mix(col, uPalette[2], smoothstep(0.5, 0.85, bands));
    col = mix(col, uPalette[3], smoothstep(0.45, 0.8, fine) * 0.5);
    col = mix(col, uPalette[3] * 1.15, storm * storm * 0.85);
    col *= 0.82 + fine * 0.36;
  } else if (uKind == 1) {
    float land = fbm3(q * 2.1);
    height = land * 0.8 + craters(q * 2.6) * 0.34 + craters(q * 6.2 + 4.0) * 0.16 + fbm3(q * 9.0) * 0.3;
    bump = 0.085;
    col = mix(uPalette[0], uPalette[1], smoothstep(0.32, 0.55, land));
    col = mix(col, uPalette[2], smoothstep(0.52, 0.72, land + (fbm3(q * 6.0) - 0.5) * 0.4));
    col *= 0.7 + clamp(height, 0.0, 1.2) * 0.5;
  } else if (uKind == 2) {
    float land = fbm3(q * 1.7 + (fbm3(q * 3.1) - 0.5) * 0.9);
    float shore = smoothstep(0.5, 0.53, land);
    float cap = smoothstep(0.74, 0.84, abs(p.y) + (land - 0.5) * 0.3);
    vec3 ground = mix(uPalette[1], uPalette[2], smoothstep(0.54, 0.68, land));
    vec3 sea = mix(uPalette[0], uPalette[3], smoothstep(0.36, 0.52, land) * 0.55);
    col = mix(mix(sea, ground, shore), vec3(0.86, 0.92, 0.98), cap);
    height = shore * land;
    bump = 0.05;
    gloss = (1.0 - shore) * (1.0 - cap);
    vec3 drift = q * 2.4 + vec3(uSpin * 0.5, 0.0, 0.0);
    cloud = smoothstep(0.52, 0.74, fbm3(drift + (fbm3(drift * 1.7) - 0.5) * 1.5));
  } else if (uKind == 3) {
    float sheet = fbm3(q * 2.4);
    float cracks = pow(ridged(q * 2.8 + (sheet - 0.5) * 1.4), 14.0) + 0.5 * pow(ridged(q * 6.0), 12.0);
    col = mix(uPalette[1], uPalette[2], smoothstep(0.35, 0.65, sheet));
    col = mix(col, uPalette[0], clamp(cracks, 0.0, 1.0) * 0.75);
    height = sheet * 0.5 - cracks * 0.3;
    bump = 0.05;
    gloss = 0.35;
  } else {
    float crust = fbm3(q * 3.0);
    float cracks = pow(ridged(q * 2.3 + (crust - 0.5) * 1.1), 10.0);
    col = mix(uPalette[0], uPalette[1], smoothstep(0.35, 0.7, crust));
    height = crust;
    bump = 0.08;
    emit = mix(uPalette[2], uPalette[3], cracks) * cracks * (0.75 + 0.5 * noise3(q * 5.0 + uSpin * 3.0)) * 1.9;
  }

  // Relief from screen-space height derivatives.
  vec3 n = normalize(vNormalV);
  if (bump > 0.0) {
    vec3 pos = -vViewDir;
    vec3 sx = dFdx(vLocal);
    vec3 sy = dFdy(vLocal);
    float scale = max(length(sx), length(sy));
    vec2 slope = vec2(dFdx(height), dFdy(height)) / max(scale, 1e-4);
    n = normalize(n - bump * vec3(clamp(slope, -6.0, 6.0), 0.0) * smoothstep(0.05, 0.4, dot(n, vViewDir)));
  }

  float facing = max(dot(normalize(vNormalV), vViewDir), 0.0);
  float ndl = dot(n, uSun);
  float smoothNdl = dot(normalize(vNormalV), uSun);
  float day = mix(max(ndl, 0.0), smoothstep(-0.16, 0.9, ndl), clamp(uAirPower, 0.0, 1.0));
  day *= smoothstep(-0.16, 0.06, smoothNdl);

  // Shadow of the ring system across the globe.
  if (uRing > 0.0) {
    float t = -vLocal.y / uSunLocal.y;
    float r = length((vLocal + uSunLocal * t).xz);
    float inRing = smoothstep(${RING_INNER.toFixed(2)}, ${(RING_INNER + 0.08).toFixed(2)}, r) * smoothstep(${RING_OUTER.toFixed(2)}, ${(RING_OUTER - 0.1).toFixed(2)}, r);
    day *= 1.0 - step(0.0, t) * inRing * (0.45 + 0.35 * noise3(vec3(r * 14.0, uSeed, 0.0)));
  }

  float cloudShade = mix(1.0, 0.78, cloud);
  col = mix(col * cloudShade, vec3(0.92, 0.95, 1.0), cloud * 0.85);
  vec3 lit = col * day * 1.45 * vec3(1.0, 0.95, 0.87);
  // Warm light bending through the air at the terminator.
  lit += col * vec3(1.0, 0.36, 0.14) * exp(-pow(smoothNdl / 0.13, 2.0)) * 0.3 * uAirPower;
  lit += col * vec3(0.03, 0.035, 0.075);
  vec3 h = normalize(uSun + vViewDir);
  lit += vec3(1.0, 0.92, 0.78) * pow(max(dot(n, h), 0.0), 48.0) * gloss * (1.0 - cloud) * step(0.0, smoothNdl) * 0.9;
  float rim = pow(1.0 - facing, 3.2);
  lit = mix(lit, uAir * 1.5 * smoothstep(-0.25, 0.6, smoothNdl), rim * uAirPower * 0.85);
  lit *= mix(1.0, smoothstep(0.0, 0.45, facing), 0.35 * (1.0 - uAirPower));

  gl_FragColor = vec4(lit + emit, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Air glow just outside the limb, brightest towards the sun.
const HALO_FRAGMENT = /* glsl */ `
uniform vec3 uAir;
uniform float uAirPower;
uniform vec3 uSun;
varying vec3 vNormalV;
varying vec3 vViewDir;
void main() {
  vec3 n = normalize(vNormalV);
  float r = length(cross(n, vViewDir)) * ${HALO.toFixed(2)};
  float fall = smoothstep(${HALO.toFixed(2)}, 0.99, r);
  float lit = smoothstep(-0.35, 0.75, dot(normalize(n - vViewDir * dot(n, vViewDir)), uSun));
  gl_FragColor = vec4(uAir * fall * fall * fall * (0.06 + lit) * uAirPower * 0.8, 1.0);
  #include <colorspace_fragment>
}`;

const RING_FRAGMENT = /* glsl */ `
uniform vec3 uPalette[4];
uniform float uSeed;
uniform vec3 uSunLocal;
varying vec3 vLocal;
${NOISE_GLSL}
void main() {
  float r = length(vLocal.xz);
  float t = (r - ${RING_INNER.toFixed(2)}) / ${(RING_OUTER - RING_INNER).toFixed(2)};
  float broad = noise3(vec3(t * 7.0, uSeed, 1.0));
  float grooves = noise3(vec3(t * 46.0, uSeed, 3.0)) * 0.6 + noise3(vec3(t * 120.0, uSeed, 5.0)) * 0.4;
  float gap = 1.0 - smoothstep(0.035, 0.018, abs(t - 0.62)) * 0.94; // Cassini-like division
  gap *= 1.0 - smoothstep(0.014, 0.006, abs(t - 0.88)) * 0.8;
  float alpha = (0.28 + 0.72 * broad) * (0.45 + 0.65 * grooves) * gap;
  alpha *= smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.93, t);
  // Shadow the planet casts on its ring.
  float along = dot(vLocal, uSunLocal);
  float miss = sqrt(max(dot(vLocal, vLocal) - along * along, 0.0));
  float lit = along < 0.0 ? smoothstep(0.96, 1.05, miss) : 1.0;
  vec3 c = mix(uPalette[1], uPalette[3], grooves) * (0.07 + lit * 1.35);
  gl_FragColor = vec4(c, clamp(alpha, 0.0, 0.94));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Head at uv.x = 0.08: a straight blue ion tail and a broad, curving dust tail.
const TAIL_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uSeed;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  float x = (vUv.x - 0.08) / 0.92;
  float y = (vUv.y - 0.5) * 2.0;
  float along = max(x, 0.0);
  float flow = fbm3(vec3(along * 5.0 - uTime * 0.5, y * 9.0 / (0.25 + along), uSeed));
  float rays = noise3(vec3(along * 2.0 - uTime * 0.8, y * 26.0 / (0.3 + along), uSeed + 4.0));
  float ionW = 0.035 + along * 0.13;
  float ion = exp(-pow(y / ionW, 2.0)) * pow(1.0 - along, 1.6) * (0.45 + rays * 0.8);
  float bend = -along * along * 0.62;
  float dustW = 0.05 + along * 0.42;
  float dust = exp(-pow((y - bend) / dustW, 2.0)) * pow(1.0 - along, 2.2) * (0.25 + flow * 0.9);
  float d = length(vec2(x * 2.6, y));
  float coma = exp(-d * d * 260.0) * 1.6 + exp(-d * 15.0) * 0.55;
  float behind = smoothstep(-0.01, 0.03, x);
  vec3 c = vec3(0.3, 0.62, 1.0) * ion * behind + vec3(1.0, 0.76, 0.48) * dust * 1.25 * behind + vec3(0.72, 0.95, 0.92) * coma;
  c *= smoothstep(0.0, 0.07, vUv.x) * smoothstep(1.0, 0.8, abs(y));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const TAIL_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Every planet and moon shares one compiled program; only uniforms differ. */
export function planetMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: BODY_VERTEX, fragmentShader: PLANET_FRAGMENT,
    uniforms: {
      uKind: { value: 0 }, uPalette: { value: [0, 0, 0, 0].map(() => new THREE.Color()) },
      uAir: { value: new THREE.Color() }, uAirPower: { value: 0 }, uSeed: { value: 0 }, uSpin: { value: 0 },
      uSun: { value: SUN }, uSunLocal: { value: SUN.clone() }, uRing: { value: 0 },
    },
  });
}

/** Halo and ring read the planet's own uniform objects, so one `applyLook` updates all three. */
export function haloMaterial(planet: THREE.ShaderMaterial) {
  const { uAir, uAirPower, uSun } = planet.uniforms;
  return new THREE.ShaderMaterial({
    vertexShader: BODY_VERTEX, fragmentShader: HALO_FRAGMENT, side: THREE.BackSide, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAir, uAirPower, uSun },
  });
}

export function ringMaterial(planet: THREE.ShaderMaterial) {
  const { uPalette, uSeed, uSunLocal } = planet.uniforms;
  return new THREE.ShaderMaterial({
    vertexShader: BODY_VERTEX, fragmentShader: RING_FRAGMENT, side: THREE.DoubleSide, transparent: true,
    depthWrite: false, uniforms: { uPalette, uSeed, uSunLocal },
  });
}

export function tailMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: TAIL_VERTEX, fragmentShader: TAIL_FRAGMENT, side: THREE.DoubleSide, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uSeed: { value: 0 } },
  });
}

export function applyLook(mat: THREE.ShaderMaterial, look: PlanetLook, seed: number) {
  const u = mat.uniforms;
  u.uKind.value = PLANET_KINDS[look.kind];
  look.palette.forEach((hex, i) => (u.uPalette.value[i] as THREE.Color).setHex(hex));
  (u.uAir.value as THREE.Color).setHex(look.air);
  u.uAirPower.value = look.airPower;
  u.uSeed.value = seed;
}

export function ringGeometry() {
  const g = new THREE.RingGeometry(RING_INNER, RING_OUTER, 128, 1);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Lumpy, cratered boulder with baked surface tones. */
export function asteroidGeometry(seed: number, detail: number) {
  const rnd = mulberry32(seed);
  const perlin = new ImprovedNoise();
  const off = rnd() * 80;
  const stretch = new THREE.Vector3(1, 0.66 + rnd() * 0.2, 0.74 + rnd() * 0.2);
  const pits = Array.from({ length: 16 }, () => ({
    dir: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
    r: 0.14 + rnd() ** 2 * 0.5,
  }));
  const base = new THREE.IcosahedronGeometry(1, detail);
  base.deleteAttribute('uv');
  base.deleteAttribute('normal');
  const geo = mergeVertices(base);
  base.dispose();
  const pos = geo.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const octave = (f: number) => perlin.noise(v.x * f + off, v.y * f + off, v.z * f + off);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const grain = octave(9) * 0.6 + octave(19) * 0.4;
    let h = octave(1.2) * 0.42 + octave(2.6) * 0.2 + octave(5.5) * 0.08 + grain * 0.045;
    let floor = 0;
    for (const pit of pits) {
      const d = v.angleTo(pit.dir) / pit.r;
      if (d < 1) {
        h -= (1 - d * d) * pit.r * 0.34;
        floor = Math.max(floor, 1 - d);
      } else if (d < 1.35) {
        h += (1 - (d - 1) / 0.35) * pit.r * 0.06; // raised rim
      }
    }
    const tone = THREE.MathUtils.clamp(0.42 + h * 0.8 + grain * 0.4 - floor * 0.25, 0.1, 1);
    col.set([tone, tone * 0.97, tone * 0.94], i * 3);
    v.multiplyScalar(1 + h).multiply(stretch);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

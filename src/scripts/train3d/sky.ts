// ---------- deep sky: layered nebula with parallax + twinkling stars ----------
import * as THREE from 'three';
import { mulberry32 } from './math';

const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;

// Domain-warped gas, painted once into a texture that tiles in both directions.
// rgb: square-root encoded nebula colour, a: loose foreground wisps.
const BAKE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p, vec2 period) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, period);
  vec2 b = mod(i + 1.0, period);
  return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x), mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y);
}
float fbm(vec2 p, vec2 period) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 7; i++) {
    s += a * noise(p, period);
    p *= 2.0;
    period *= 2.0;
    a *= 0.52;
  }
  return s;
}
void main() {
  vec2 per = vec2(8.0, 4.0);
  vec2 p = vUv * per;
  vec2 w = vec2(fbm(p + 3.7, per), fbm(p + 11.3, per)) - 0.5;
  vec2 w2 = vec2(fbm(p + w * 2.2 + 5.1, per), fbm(p + w * 2.2 + 8.9, per)) - 0.5;
  float gas = fbm(p + w2 * 2.6, per);
  float fine = fbm(p * 2.0 + w2 * 4.0 + 2.3, per * 2.0);
  float ridge = pow(1.0 - abs(fine * 2.0 - 1.0), 5.0);
  float dust = smoothstep(0.5, 0.78, fbm(p * 2.0 + w * 3.4 + 6.4, per * 2.0));
  float hue = smoothstep(0.32, 0.68, fbm(p + w * 1.2 + 14.2, per));
  float body = smoothstep(0.34, 0.9, gas);

  vec3 c = mix(vec3(0.17, 0.07, 0.42), vec3(0.04, 0.17, 0.52), hue) * body;
  c += mix(vec3(0.46, 0.13, 0.42), vec3(0.12, 0.42, 0.62), hue) * ridge * body * 0.5;
  c += vec3(0.95, 0.5, 0.22) * pow(body, 5.0) * 0.55;
  c *= 1.0 - dust * 0.8;
  gl_FragColor = vec4(sqrt(max(c, 0.0)), smoothstep(0.52, 0.88, fine) * (0.35 + ridge));
}`;

const SKY_FRAGMENT = /* glsl */ `
uniform sampler2D uNebula;
uniform float uAspect;
uniform float uTravel;
uniform float uTime;
varying vec2 vUv;
void main() {
  vec2 s = (vUv - 0.5) * vec2(uAspect, 1.0);
  vec2 sq = vec2(0.5, 1.0); // the nebula tile is 2:1
  vec3 far = texture2D(uNebula, (s * 0.62 + vec2(uTravel * 0.0035 + 0.42, 0.31)) * sq).rgb;
  vec3 mid = texture2D(uNebula, (s * 0.95 + vec2(uTravel * 0.009 + uTime * 0.0012 + 0.13, 0.74)) * sq).rgb;
  float wisp = texture2D(uNebula, (s * 1.25 + vec2(uTravel * 0.02 + uTime * 0.004, 0.18)) * sq).a;

  // Keep the framing calm: violet to the left, blue to the right, dark edges for the interface.
  float left = exp(-dot(vUv - vec2(0.2, 0.68), vUv - vec2(0.2, 0.68)) * 3.6);
  float right = exp(-dot(vUv - vec2(0.8, 0.6), vUv - vec2(0.8, 0.6)) * 3.2);
  vec3 c = vec3(0.0035, 0.004, 0.014);
  c += vec3(0.016, 0.007, 0.05) * left + vec3(0.004, 0.011, 0.048) * right;
  c += far * far * far * (0.1 + 0.42 * (left + right));
  c += mid * mid * mid * 0.16 * (0.2 + left + right);
  c += vec3(0.09, 0.1, 0.24) * wisp * wisp * 0.13;
  c = c * c / (c + 0.055) + vec3(0.0022, 0.0026, 0.009); // sink faint gas into black voids
  c *= mix(0.5, 1.0, smoothstep(0.0, 0.3, vUv.y)) * mix(0.62, 1.0, smoothstep(1.0, 0.76, vUv.y));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  // Dither: dark gradients band visibly in 8 bits.
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
}`;

const STAR_VERTEX = /* glsl */ `
attribute float aSize;
attribute float aPhase;
uniform float uTime;
uniform float uScale;
varying vec3 vColor;
varying float vFlare;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float twinkle = 0.78 + 0.22 * sin(uTime * (0.6 + fract(aPhase * 7.3) * 1.9) + aPhase * 6.283);
  vColor = color * twinkle;
  vFlare = smoothstep(2.6, 4.2, aSize);
  gl_PointSize = max(1.2, aSize * uScale * (1.0 + vFlare * 3.0) * clamp(90.0 / -mv.z, 0.55, 1.5));
  gl_Position = projectionMatrix * mv;
}`;

const STAR_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vFlare;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  float disc = mix(smoothstep(1.0, 0.2, r), exp(-r * r * 26.0) + 0.16 * exp(-r * 4.5), vFlare);
  float spikes = exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 3.6) + exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 3.6);
  float a = (disc + spikes * 0.6 * vFlare) * smoothstep(1.0, 0.7, r);
  gl_FragColor = vec4(vColor * a, a);
  #include <colorspace_fragment>
}`;

export interface Sky {
  group: THREE.Group;
  resize(aspect: number, scale: number): void;
  update(travel: number, time: number): void;
  dispose(): void;
}

function starGeometry() {
  const rand = mulberry32(19950314);
  const count = 2600;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const phase = new Float32Array(count);
  // Blackbody-like tints, from blue giants to orange dwarfs.
  const tints = [[0.68, 0.79, 1], [0.86, 0.91, 1], [1, 0.97, 0.92], [1, 0.86, 0.66], [1, 0.72, 0.5]];
  for (let i = 0; i < count; i++) {
    pos[i * 3] = -90 + rand() * 360;
    pos[i * 3 + 1] = -60 + rand() * 120;
    pos[i * 3 + 2] = -210 + rand() * 170;
    const tint = tints[Math.floor(rand() ** 1.4 * tints.length)];
    const b = 0.3 + rand() * 0.7;
    for (let k = 0; k < 3; k++) col[i * 3 + k] = tint[k] * b;
    size[i] = 1.1 + rand() ** 9 * 3.6; // a few bright stars among many faint ones
    phase[i] = rand();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  return geo;
}

export async function createSky(renderer: THREE.WebGLRenderer, coarse: boolean): Promise<Sky> {
  const quad = new THREE.PlaneGeometry(2, 2);
  const width = coarse ? 1024 : 2048;
  const nebula = new THREE.WebGLRenderTarget(width, width / 2, {
    depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
  });
  const bake = new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERTEX, fragmentShader: BAKE_FRAGMENT, depthTest: false });
  const bakeMesh = new THREE.Mesh(quad, bake);
  bakeMesh.frustumCulled = false;
  const bakeCamera = new THREE.Camera();
  renderer.setRenderTarget(nebula);
  await renderer.compileAsync(bakeMesh, bakeCamera);
  renderer.render(bakeMesh, bakeCamera);
  renderer.setRenderTarget(null);
  bake.dispose();

  const skyMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX, fragmentShader: SKY_FRAGMENT, depthTest: false, depthWrite: false,
    uniforms: { uNebula: { value: nebula.texture }, uAspect: { value: 1 }, uTravel: { value: 0 }, uTime: { value: 0 } },
  });
  const backdrop = new THREE.Mesh(quad, skyMat);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -10;

  const starGeo = starGeometry();
  const starMat = new THREE.ShaderMaterial({
    vertexShader: STAR_VERTEX, fragmentShader: STAR_FRAGMENT, vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uScale: { value: 1 } },
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;

  const group = new THREE.Group();
  group.add(backdrop, stars);
  return {
    group,
    resize(aspect, scale) {
      skyMat.uniforms.uAspect.value = aspect;
      starMat.uniforms.uScale.value = scale;
    },
    update(travel, time) {
      skyMat.uniforms.uTravel.value = travel;
      skyMat.uniforms.uTime.value = time;
      starMat.uniforms.uTime.value = time;
    },
    dispose() {
      quad.dispose();
      nebula.dispose();
      skyMat.dispose();
      starGeo.dispose();
      starMat.dispose();
    },
  };
}

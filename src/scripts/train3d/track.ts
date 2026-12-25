// ---------- the star rail: real rails and sleepers over a flowing river of light ----------
import * as THREE from 'three';
import { BODY_Z, TRAVEL_SPEED } from './constants';
import { NOISE_GLSL } from './glsl';
import type { TrainMaterials } from './materials';
import { mulberry32 } from './math';
import { Parts } from './parts';

const SPAN = 170; // length kept around the camera
const PITCH = 1.05; // sleeper spacing
const RAIL_Z = [-0.14, -2.06]; // under the wheel treads
const DUST_SPAN = 64;

const RIVER_VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// Three stacked sheets share this shader; lower sheets are wider, bluer and slower.
const RIVER_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uCenter;
varying vec3 vWorld;
${NOISE_GLSL}
void main() {
  float depth = (-2.06 - vWorld.y) / 0.5;
  float z = vWorld.z - (${BODY_Z.toFixed(2)});
  float x = vWorld.x - uTime * (${TRAVEL_SPEED.toFixed(2)} + 1.1 - depth * 0.5);
  float meander = (noise3(vec3(x * 0.12, depth * 5.0, uTime * 0.05)) - 0.5) * (0.5 + depth * 0.9);
  float zz = z + meander;
  vec3 s = vec3(x * 0.34, zz * 2.6 + depth * 3.0, uTime * 0.12 + depth * 9.0);
  float silk = noise3(s) * 0.55 + noise3(s * 2.1 + 7.3) * 0.29 + noise3(s * 4.3 + 3.1) * 0.16;
  float threads = pow(1.0 - abs(noise3(vec3(x * 0.2, zz * 7.5, depth * 7.0 + uTime * 0.1)) * 2.0 - 1.0), 7.0);
  float width = 0.85 + depth * 0.62;
  float across = exp(-zz * zz / (width * width));
  float core = exp(-pow(abs(z) - 0.96, 2.0) * 34.0) * (1.0 - depth * 0.42);
  float glow = across * (smoothstep(0.3, 0.85, silk) * 0.62 + threads * 0.55) + core * (0.32 + silk * 0.5) * 0.7;
  vec3 warm = mix(vec3(1.0, 0.55, 0.16), vec3(1.0, 0.84, 0.52), clamp(core + threads * across, 0.0, 1.0));
  vec3 cool = mix(vec3(0.34, 0.2, 0.86), vec3(0.16, 0.46, 0.95), silk);
  vec3 c = mix(warm, cool, clamp(depth * 0.42 + abs(zz) * 0.3, 0.0, 1.0));
  float ends = smoothstep(${(SPAN / 2).toFixed(1)}, ${(SPAN / 3).toFixed(1)}, abs(vWorld.x - uCenter));
  gl_FragColor = vec4(c * glow * glow * ends * (0.22 - depth * 0.065), 1.0);
  #include <colorspace_fragment>
}`;

const DUST_VERTEX = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform float uCenter;
uniform float uScale;
varying vec3 vColor;
void main() {
  // Wrap around the camera, so the cloud never needs to move or tile.
  float x = position.x + uTime * mix(1.4, 4.2, aSeed.x);
  x = uCenter + mod(x - uCenter, ${DUST_SPAN.toFixed(1)}) - ${(DUST_SPAN / 2).toFixed(1)};
  float t = uTime * (0.4 + aSeed.y) + aSeed.z * 6.283;
  vec3 p = vec3(x, position.y + sin(t) * 0.12, position.z + cos(t * 0.8) * 0.16);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float pulse = 0.55 + 0.45 * sin(t * 2.6);
  float edge = smoothstep(${(DUST_SPAN / 2).toFixed(1)}, ${(DUST_SPAN / 2.6).toFixed(1)}, abs(x - uCenter));
  vColor = mix(vec3(1.0, 0.7, 0.3), vec3(0.55, 0.74, 1.0), step(0.55, aSeed.w)) * pulse * edge;
  gl_PointSize = uScale * (0.05 + pow(aSeed.y, 6.0) * 0.17) * 1500.0 / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const DUST_FRAGMENT = /* glsl */ `
varying vec3 vColor;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float a = exp(-r * r * 14.0) + 0.28 * exp(-r * r * 3.2);
  gl_FragColor = vec4(vColor * a * smoothstep(1.0, 0.75, r), 1.0);
  #include <colorspace_fragment>
}`;

function railParts() {
  const p = new Parts();
  for (const z of RAIL_Z) {
    p.box('goldDim', 0, -1.965, z, SPAN, 0.03, 0.2); // foot
    p.box('steel', 0, -1.91, z, SPAN, 0.09, 0.045); // web
    p.box('gold', 0, -1.845, z, SPAN, 0.055, 0.1); // head
  }
  return p.merge();
}

function sleeperParts() {
  const p = new Parts();
  p.box('bodyDark', 0, -2.02, BODY_Z, 0.3, 0.075, 2.95);
  for (const x of [-0.13, 0.13]) p.box('goldDim', x, -1.98, BODY_Z, 0.022, 0.012, 2.9);
  for (const z of [BODY_Z + 1.48, BODY_Z - 1.48]) p.box('gold', 0, -2.02, z, 0.33, 0.1, 0.07);
  for (const z of RAIL_Z) {
    for (const dz of [-0.13, 0.13]) p.box('gold', 0, -1.955, z + dz, 0.12, 0.05, 0.07); // rail clips
  }
  return p.merge();
}

export interface Track {
  group: THREE.Group;
  resize(scale: number): void;
  update(center: number, time: number): void;
  dispose(): void;
}

export function createTrack(M: TrainMaterials): Track {
  const group = new THREE.Group();
  const owned: { dispose(): void }[] = [];

  const rails = new THREE.Group();
  for (const [key, geo] of railParts()) {
    const mesh = new THREE.Mesh(geo, M[key]);
    mesh.receiveShadow = true;
    rails.add(mesh);
    owned.push(geo);
  }
  // Light running inside each rail, visible on the near side of the web.
  const lineGeo = new THREE.BoxGeometry(SPAN, 0.028, 0.012);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xffd08a, toneMapped: false });
  for (const z of RAIL_Z) {
    const line = new THREE.Mesh(lineGeo, lineMat);
    line.position.set(0, -1.905, z + 0.028);
    rails.add(line);
  }

  const sleepers = new THREE.Group();
  const count = Math.ceil(SPAN / PITCH);
  const matrix = new THREE.Matrix4();
  for (const [key, geo] of sleeperParts()) {
    const mesh = new THREE.InstancedMesh(geo, M[key], count);
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, matrix.makeTranslation((i - count / 2) * PITCH, 0, 0));
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    sleepers.add(mesh);
    owned.push(geo, mesh);
  }

  const riverGeo = new THREE.PlaneGeometry(SPAN, 9);
  riverGeo.rotateX(-Math.PI / 2);
  const riverMat = new THREE.ShaderMaterial({
    // Opaque pass, between the train and the passers: hidden pixels are skipped by depth,
    // and planets cover the light instead of glowing through it.
    vertexShader: RIVER_VERTEX, fragmentShader: RIVER_FRAGMENT, depthWrite: false,
    blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uCenter: { value: 0 } },
  });
  const river = new THREE.Group();
  river.renderOrder = 1;
  for (let i = 0; i < 3; i++) {
    const sheet = new THREE.Mesh(riverGeo, riverMat);
    sheet.position.set(0, -2.08 - i * 0.48, BODY_Z);
    river.add(sheet);
  }

  const rnd = mulberry32(19950616);
  const dustCount = 1100;
  const pos = new Float32Array(dustCount * 3);
  const seed = new Float32Array(dustCount * 4);
  for (let i = 0; i < dustCount; i++) {
    const spread = (rnd() + rnd() + rnd()) / 1.5 - 1; // denser towards the track
    pos[i * 3] = rnd() * DUST_SPAN;
    pos[i * 3 + 1] = -2.05 - rnd() ** 1.6 * 1.5 + (rnd() < 0.12 ? rnd() * 0.7 : 0);
    pos[i * 3 + 2] = BODY_Z + 0.3 + spread * 3.4;
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = rnd();
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const dustMat = new THREE.ShaderMaterial({
    vertexShader: DUST_VERTEX, fragmentShader: DUST_FRAGMENT, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uCenter: { value: 0 }, uScale: { value: 1 } },
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;

  group.add(river, rails, sleepers, dust);
  owned.push(lineGeo, lineMat, riverGeo, riverMat, dustGeo, dustMat);
  return {
    group,
    resize(scale) { dustMat.uniforms.uScale.value = scale; },
    update(center, time) {
      rails.position.x = river.position.x = center;
      sleepers.position.x = Math.floor(center / PITCH) * PITCH + ((time * TRAVEL_SPEED) % PITCH);
      for (const mat of [riverMat, dustMat]) {
        mat.uniforms.uTime.value = time;
        mat.uniforms.uCenter.value = center;
      }
    },
    dispose() { for (const o of owned) o.dispose(); },
  };
}

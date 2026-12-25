// ---------- the locomotive, world coordinates (nose towards -X) ----------
// Rear to front: dark tender car, gold collar, ivory cylinder, firebox, boiler,
// domed nose under a winged visor, and a prow of three blades.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addBogie } from './coach';
import { BODY_Z, CRANK_R, LOCO_WHEEL_R, LOCO_WHEELS } from './constants';
import { cylX, cylZ, extrudeProfile, frameGeometry, shellGeometry, starGeometry, torusX } from './geometry';
import { Parts } from './parts';

type Vec3 = [number, number, number];
type Vec2 = [number, number];

const AXIS_Y = 0.45; // boiler axis
const BOILER_R = 1.05;
const BLADE_Z = [0.1, -2.3]; // near and far prow blades

/** Headlamp centres; the scene adds a glow sprite in front of each. */
export const LOCO_LAMPS: Vec3[] = [
  [-14.92, 1.5, BODY_Z],
  [-15.0, -0.8, BLADE_Z[0]],
  [-14.4, -0.98, BLADE_Z[0] + 0.33],
];

// ---------- construction helpers ----------
/** Surface of revolution about X from [x, radius] pairs listed front to rear. */
function turned(profile: Vec2[], seg = 48) {
  const pts = [...profile].reverse().map(([x, r]) => new THREE.Vector2(r, -x));
  const lathe = new THREE.LatheGeometry(pts, seg);
  lathe.rotateZ(Math.PI / 2);
  return toCreasedNormals(lathe, 0.6);
}

/** Point on the boiler skin; angle 0 faces the viewer (+Z), PI/2 is the top. */
const onBarrel = (x: number, a: number, r: number): Vec3 =>
  [x, AXIS_Y + Math.sin(a) * r, BODY_Z + Math.cos(a) * r];

function tube(points: Vec3[], radius: number, steps = points.length * 8, radial = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map((v) => new THREE.Vector3(...v)), false, 'centripetal');
  return new THREE.TubeGeometry(curve, steps, radius, radial);
}

/** Closed skin through matching outlines (top, +Z side, bottom, -Z side; front to rear), capped at both ends. */
function loft(rings: Vec3[][], crease = 0.5) {
  const pos: number[] = [];
  const tri = (a: Vec3, b: Vec3, c: Vec3) => pos.push(...a, ...b, ...c);
  const n = rings[0].length;
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      tri(rings[i][j], rings[i + 1][k], rings[i + 1][j]);
      tri(rings[i][j], rings[i][k], rings[i + 1][k]);
    }
  }
  const last = rings[rings.length - 1];
  for (let j = 1; j < n - 1; j++) {
    tri(rings[0][0], rings[0][j + 1], rings[0][j]);
    tri(last[0], last[j], last[j + 1]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return toCreasedNormals(geo, crease);
}

/** Extrude a [z, y] outline along X. */
function extrudeX(points: Vec2[], x0: number, x1: number) {
  const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(x0, 0, 0);
  return g;
}

/** Turn a flat [z, y] outline towards the front (-X) as a bevelled plate. */
function facingFront(shape: THREE.Shape, depth: number) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 8,
  });
  g.rotateY(-Math.PI / 2);
  return g;
}

// ---------- rear car ----------
function addRearCar(p: Parts) {
  p.add('loco', shellGeometry(4.4), { x: -2.8 });
  for (const x of [-4.94, -0.66]) p.add('loco', shellGeometry(0.12, 0.05), { x });
  p.add('loco', extrudeX(
    [[0.1, -1.24], [0.1, -0.86], [0.02, -0.72], [-2.22, -0.72], [-2.3, -0.86], [-2.3, -1.24]], -4.9, -0.62,
  ));
  p.box('gold', -2.76, -0.89, 0.104, 4.2, 0.022, 0.016);

  // Long gilded cartouche under the roof line, with two dashes at its front.
  p.add('gold', frameGeometry(4.0, 0.28, 3.93, 0.21, 0.03, 0.02, 0.018, 0), { x: -2.78, y: 1.1 });
  for (const y of [1.14, 1.06]) p.box('gold', -4.5, y, 0.008, 0.22, 0.022, 0.02);

  // Framed panel with a dart fin and arrowhead.
  p.add('bodyDark', frameGeometry(3.7, 1.24, 3.58, 1.12, 0.08, 0.05, 0.03, 0), { x: -2.78, y: 0.24 });
  p.add('goldDim', frameGeometry(3.52, 1.06, 3.49, 1.03, 0.05, 0.04, 0.008, 0), { x: -2.78, y: 0.24 });
  p.add('loco', extrudeProfile(
    [[-4.4, 0.62], [-3.5, 0.42], [-2.55, 0.26], [-3.5, 0.14], [-4.4, -0.16], [-4.0, 0.24]], 0.05, 0.03, true,
  ));
  p.add('gold', extrudeProfile([[-2.4, 0.37], [-2.16, 0.26], [-2.4, 0.15]], 0.04, 0.02, true));
  for (const y of [-0.46, -0.53, -0.6]) p.box('bodyDark', -2.78, y, 0.006, 4.1, 0.022, 0.03);

  // Raised roof housing and the gilded strips behind it.
  const hump: Vec2[] = [[-5.4, 1.5], [-4.85, 2.0], [-3.1, 2.0], [-2.5, 1.7]];
  p.add('bodyDark', extrudeProfile(hump, 1.3, BODY_Z, true));
  for (const z of [BODY_Z + 0.65, BODY_Z - 0.65]) {
    for (let i = 0; i < hump.length - 1; i++) {
      const [[x0, y0], [x1, y1]] = [hump[i], hump[i + 1]];
      p.box('gold', (x0 + x1) / 2, (y0 + y1) / 2 + 0.01, z, Math.hypot(x1 - x0, y1 - y0) + 0.03, 0.035, 0.04, Math.atan2(y1 - y0, x1 - x0));
    }
    p.box('gold', -1.65, 1.785, z, 1.7, 0.03, 0.05);
  }
  addBogie(p, -2.8);
}

// ---------- gold collar, ivory cylinder, flanges ----------
function addRevolver(p: Parts) {
  const at = { y: AXIS_Y, z: BODY_Z };
  p.add('gold', turned([
    [-5.46, 0.9], [-5.46, 1.08], [-5.4, 1.13], [-5.32, 1.13], [-5.28, 1.07], [-5.18, 1.07],
    [-5.14, 1.13], [-5.02, 1.13], [-4.96, 0.95],
  ]), at);

  // Ornate cage: a ladder of open brackets around a dark core.
  p.add('loco', turned([[-6.02, 0.96], [-5.44, 0.96]]), at);
  for (const x of [-5.99, -5.5]) p.add('gold', torusX(0.99, 0.035, 8, 48), { x, ...at });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const [x, y, z] = onBarrel(-5.745, a, 0.96);
    p.add('gold', frameGeometry(0.4, 0.27, 0.32, 0.18, 0.05, 0.03, 0.03, 0), { x, y, z, rx: -a });
    p.add('gold', new THREE.BoxGeometry(0.1, 0.1, 0.05), { x, y, z, rx: -a, rz: Math.PI / 4 });
  }

  // Ivory cylinder with recessed capsules.
  p.add('ivory', turned([
    [-7.34, 0.86], [-7.3, 0.93], [-7.22, 0.98], [-6.12, 0.98], [-6.04, 0.93], [-6.0, 0.86],
  ], 64), at);
  for (let i = 0; i < 10; i++) {
    const a = 0.15 + (i / 10) * Math.PI * 2;
    const [x, y, z] = onBarrel(-6.67, a, 0.965);
    p.add('goldDim', frameGeometry(0.98, 0.3, 0.92, 0.24, 0.14, 0.11, 0.018, 0), { x, y, z, rx: -a });
    const capsule = new THREE.CapsuleGeometry(0.085, 0.62, 4, 10);
    capsule.rotateZ(Math.PI / 2);
    p.add('ivory', capsule, { x, y, z, rx: -a, sz: 0.8 });
  }

  p.add('gold', turned([
    [-7.88, 0.86], [-7.86, 0.93], [-7.74, 0.93], [-7.74, 1.04], [-7.7, 1.07], [-7.6, 1.07], [-7.56, 1.04],
    [-7.56, 0.95], [-7.46, 0.95], [-7.46, 1.01], [-7.42, 1.04], [-7.34, 1.04], [-7.3, 1.0], [-7.3, 0.86],
  ]), at);
}

// ---------- firebox, stack ----------
function addFirebox(p: Parts) {
  const at = { y: AXIS_Y, z: BODY_Z };
  p.add('loco', turned([
    [-9.38, 1.0], [-9.38, 1.13], [-9.32, 1.17], [-8.25, 1.17], [-8.0, 1.12], [-7.86, 0.98], [-7.84, 0.85],
  ]), at);
  const pod = new THREE.SphereGeometry(1, 28, 16);
  p.add('loco', pod, { x: -8.35, y: 0.02, z: -0.08, sx: 0.78, sy: 0.4, sz: 0.4 });
  p.add('gold', torusX(0.355, 0.018, 6, 28), { x: -8.7, y: 0.02, z: -0.08 });

  // Scrollwork band.
  for (const x of [-9.3, -8.88]) p.add('gold', torusX(1.175, 0.032, 8, 56), { x, ...at });
  const curl: Vec2[] = [
    [0.02, -0.1], [0.08, -0.08], [0.09, -0.15], [-0.02, -0.17], [-0.12, -0.08], [-0.02, 0],
    [0.12, 0.08], [0.02, 0.17], [-0.09, 0.15], [-0.08, 0.08], [-0.02, 0.1],
  ];
  for (let a = -0.85; a < 2.4; a += 0.36) {
    p.add('gold', tube(curl.map(([u, v]) => onBarrel(-9.09 + u, a + v, 1.18)), 0.022, 34, 5));
  }

  // Flat chimney block with a slot, and the feed tube running ahead of it.
  p.add('loco', extrudeProfile([[-9.2, 1.45], [-9.1, 1.78], [-8.1, 1.78], [-7.95, 1.45]], 0.85, BODY_Z, true));
  p.add('loco', extrudeProfile(
    [[-8.95, 1.75], [-9.05, 2.1], [-8.95, 2.24], [-8.2, 2.24], [-8.1, 2.14], [-8.2, 1.75]], 0.46, BODY_Z, true,
  ));
  p.box('rubber', -8.58, 2.255, BODY_Z, 0.62, 0.012, 0.14);
  p.box('gold', -8.6, 1.8, BODY_Z, 1.02, 0.03, 0.9);
  const feed = { y: 1.6, z: BODY_Z };
  p.add('loco', cylX(0.2, 0.2, 1.5, 24), { x: -9.85, ...feed });
  p.add('gold', turned([[-10.72, 0.2], [-10.72, 0.24], [-10.5, 0.24], [-10.46, 0.2]], 24), feed);
  p.add('rubber', cylX(0.2, 0.2, 0.05, 24), { x: -10.68, ...feed });
}

// ---------- boiler ----------
function addBoiler(p: Parts) {
  const at = { y: AXIS_Y, z: BODY_Z };
  p.add('loco', turned([[-14.12, 1.0], [-14.06, BOILER_R], [-9.36, BOILER_R]], 64), at);
  for (const x of [-13.95, -11.35, -9.62]) {
    p.add('gold', turned([[x - 0.055, 1.04], [x - 0.045, 1.085], [x + 0.045, 1.085], [x + 0.055, 1.04]], 64), at);
    for (const a of [0.18, 1.05]) {
      const [, y, z] = onBarrel(x, a, 1.08);
      p.add('gold', starGeometry(0.13, 0.05, 0.02), { x, y, z, rx: -a });
    }
    for (let a = -0.8; a < 2.1; a += 0.17) {
      for (const dx of [-0.12, 0.12]) {
        const [rx, y, z] = onBarrel(x + dx, a, BOILER_R);
        p.add('steel', new THREE.SphereGeometry(0.018, 6, 4), { x: rx, y, z });
      }
    }
  }
  for (const a of [0.78, -0.42]) {
    const [, y, z] = onBarrel(0, a, BOILER_R);
    p.add('gold', cylX(0.016, 0.016, 4.3, 6), { x: -11.78, y, z });
  }
  // Stadium-shaped inspection plate.
  const [x, y, z] = onBarrel(-12.6, 0.36, 1.035);
  p.add('gold', frameGeometry(0.98, 0.27, 0.86, 0.15, 0.13, 0.07, 0.04, 0), { x, y, z, rx: -0.36 });

  // Filigree sweeping back from the front band.
  const vines: Vec2[][] = [
    [[-13.9, -0.3], [-13.5, -0.02], [-13.1, 0.06], [-12.85, -0.05], [-12.95, -0.18], [-13.1, -0.12]],
    [[-13.9, -0.62], [-13.3, -0.36], [-12.5, -0.22], [-11.95, -0.12], [-11.75, -0.22], [-11.9, -0.3], [-12.02, -0.22]],
    [[-13.9, 0.62], [-13.6, 0.4], [-13.4, 0.36], [-13.3, 0.46], [-13.42, 0.53]],
    [[-11.3, -0.62], [-10.8, -0.3], [-10.3, -0.18], [-10.05, -0.28], [-10.2, -0.36]],
  ];
  for (const vine of vines) p.add('gold', tube(vine.map(([vx, a]) => onBarrel(vx, a, 1.055)), 0.024));
}

// ---------- nose ----------
function addNose(p: Parts) {
  const at = { y: AXIS_Y, z: BODY_Z };
  p.add('loco', turned([
    [-14.66, 0], [-14.65, 0.4], [-14.58, 0.62], [-14.44, 0.84], [-14.26, 0.99], [-14.08, 1.04],
  ], 56), at);
  p.add('gold', torusX(1.045, 0.05, 10, 64), { x: -14.13, ...at });
  p.add('gold', torusX(0.87, 0.03, 8, 56), { x: -14.42, ...at });
  p.add('gold', torusX(0.62, 0.032, 8, 48), { x: -14.6, ...at });
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    p.add('gold', new THREE.ConeGeometry(0.036, 0.13, 4), {
      x: -14.54, y: AXIS_Y + Math.cos(a) * 0.74, z: BODY_Z + Math.sin(a) * 0.74, rx: a,
    });
  }
  // Ivory shell emblem: five petals fanned out of one point.
  for (let i = -2; i <= 2; i++) {
    const len = 0.86 - Math.abs(i) * 0.09;
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(0.05, len * 0.4, 0.15, len * 0.7, 0.1, len * 0.93);
    s.quadraticCurveTo(0, len * 1.06, -0.1, len * 0.93);
    s.bezierCurveTo(-0.15, len * 0.7, -0.05, len * 0.4, 0, 0);
    s.closePath();
    p.add('ivory', facingFront(s, 0.09 - Math.abs(i) * 0.02), { x: -14.66, y: AXIS_Y - 0.44, z: BODY_Z, rx: i * 0.27 });
  }
  // Pointed shield bridging the rings and the visor.
  const shield = new THREE.Shape([[0, -0.4], [0.34, 0.12], [0.42, 0.34], [0, 0.24], [-0.42, 0.34], [-0.34, 0.12]]
    .map(([x, y]) => new THREE.Vector2(x, y)));
  p.add('gold', facingFront(shield, 0.05), { x: -14.42, y: AXIS_Y + 0.86, z: BODY_Z, rz: -0.42 });
}

// ---------- winged visor + main lamp ----------
function addVisor(p: Parts) {
  // x, half width, crown height, droop at the edge, thickness, chevron sweep
  const ribs: [number, number, number, number, number, number][] = [
    [-15.3, 1.0, 1.99, 0.1, 0.03, 0.42],
    [-14.8, 1.04, 1.93, 0.16, 0.11, 0.3],
    [-14.1, 1.0, 1.82, 0.26, 0.17, 0.16],
    [-13.3, 0.86, 1.7, 0.36, 0.22, 0.06],
    [-12.6, 0.7, 1.6, 0.32, 0.2, 0],
    [-12.0, 0.45, 1.5, 0.14, 0.1, 0],
  ];
  const skin = ([x, w, top, droop, , sweep]: typeof ribs[number], t: number): Vec3 =>
    [x + Math.abs(t) * sweep, top - droop * t * t, BODY_Z + t * w];
  const steps = Array.from({ length: 13 }, (_, i) => i / 6 - 1);
  p.add('loco', loft(ribs.map((rib) => [
    ...steps.map((t) => skin(rib, t)),
    ...[...steps].reverse().map((t): Vec3 => {
      const [x, y, z] = skin(rib, t);
      return [x, y - rib[4], z];
    }),
  ]), 0.7));
  p.add('gold', tube(steps.map((t) => skin(ribs[0], t)), 0.032, 24));
  for (const side of [-1, 1]) {
    p.add('gold', tube(ribs.map((rib) => skin(rib, side)), 0.028, 30));
    p.add('gold', tube(ribs.slice(1).map((rib): Vec3 => {
      const [x, y, z] = skin(rib, side * 0.42);
      return [x, y + 0.005, z];
    }), 0.018, 24));
  }

  // Main headlamp in a gold barrel under the lip.
  const [lx, y, z] = LOCO_LAMPS[0];
  p.add('gold', turned([
    [lx - 0.02, 0.15], [lx - 0.04, 0.2], [lx, 0.23], [lx + 0.12, 0.23], [lx + 0.16, 0.18],
    [lx + 0.5, 0.18], [lx + 0.54, 0.22], [lx + 0.66, 0.22], [lx + 0.9, 0.12],
  ], 28), { y, z });
  p.add('lamp', new THREE.SphereGeometry(0.16, 18, 12), { x: lx, y, z, sx: 0.7 });
}

// ---------- prow ----------
/** Blade rib: x, ridge height, keel height, half width. */
type Rib = [number, number, number, number];
const SIDE_BLADE: Rib[] = [
  [-16.3, -1.7, -1.76, 0.008], [-15.75, -1.42, -1.79, 0.09], [-15.2, -1.16, -1.79, 0.17], [-14.6, -0.9, -1.78, 0.24],
  [-14.0, -0.7, -1.74, 0.28], [-13.4, -0.62, -1.42, 0.28], [-12.8, -0.62, -1.02, 0.26], [-11.9, -0.7, -0.84, 0.16],
];
const CENTRE_BLADE: Rib[] = [
  [-16.05, -1.62, -1.76, 0.015], [-15.4, -1.34, -1.79, 0.24], [-14.7, -1.0, -1.79, 0.48],
  [-14.0, -0.7, -1.76, 0.68], [-13.4, -0.62, -1.5, 0.72],
];

function bladeRing([x, top, keel, w]: Rib, z: number): Vec3[] {
  const h = top - keel;
  const shoulder = top - h * 0.3;
  const chine = keel + h * 0.16;
  return [
    [x, top, z], [x, shoulder, z + w], [x, chine, z + w], [x, keel, z + w * 0.5],
    [x, keel, z - w * 0.5], [x, chine, z - w], [x, shoulder, z - w],
  ];
}

/** Rib interpolated at x. */
function ribAt(ribs: Rib[], x: number): Rib {
  const i = Math.max(1, ribs.findIndex((r) => r[0] >= x));
  const [a, b] = [ribs[i - 1], ribs[i]];
  const t = (x - a[0]) / (b[0] - a[0]);
  return a.map((v, k) => v + (b[k] - v) * t) as Rib;
}

function addProw(p: Parts) {
  for (const z of BLADE_Z) {
    const rings = SIDE_BLADE.map((rib) => bladeRing(rib, z));
    p.add('loco', loft(rings, 0.4));
    const edges = z === BLADE_Z[0] ? [0, 1, 2] : [0, 1];
    for (const k of edges) p.add('gold', tube(rings.slice(0, k === 0 ? 8 : 6).map((r) => r[k]), k === 0 ? 0.034 : 0.022));
    // Gilded tip sheath.
    p.add('gold', loft([-16.36, -16.0, -15.72].map((x) => {
      const [rx, top, keel, w] = ribAt(SIDE_BLADE, Math.max(x, -16.3));
      return bladeRing([Math.min(rx, x), top + 0.014, keel - 0.014, w + 0.014], z);
    }), 0.4));
  }
  // Scroll on the visible blade face.
  const scroll: Vec2[] = [
    [-15.35, -1.6], [-14.95, -1.42], [-14.5, -1.2], [-14.15, -1.16], [-14.0, -1.32], [-14.18, -1.46], [-14.36, -1.36], [-14.26, -1.28],
  ];
  p.add('gold', tube(scroll.map(([x, y]): Vec3 => [x, y, BLADE_Z[0] + ribAt(SIDE_BLADE, x)[3] + 0.012]), 0.03, 56));

  // Centre cow-catcher with gilded ridges and slats.
  const rings = CENTRE_BLADE.map((rib) => bladeRing(rib, BODY_Z));
  p.add('loco', loft(rings, 0.4));
  for (const k of [0, 1, 6]) p.add('gold', tube(rings.map((r) => r[k]), 0.036));
  for (let x = -15.5; x < -13.9; x += 0.2) {
    const ring = bladeRing(ribAt(CENTRE_BLADE, x), BODY_Z);
    p.add('gold', tube([ring[1], ring[2]], 0.02, 1));
    p.add('gold', tube([ring[6], ring[5]], 0.02, 1));
  }
  // Gold chevron brow between the nose and the prow.
  const brow = ([x, w, y]: Vec3): Vec3[] => [
    [x + 0.5, y, BODY_Z - w], [x, y, BODY_Z], [x + 0.5, y, BODY_Z + w],
    [x + 0.62, y - 0.07, BODY_Z + w], [x + 0.14, y - 0.07, BODY_Z], [x + 0.62, y - 0.07, BODY_Z - w],
  ];
  p.add('gold', loft([brow([-14.95, 0.85, -0.62]), brow([-14.9, 0.88, -0.5])], 0.3));
  p.box('loco', -13.8, -0.6, BODY_Z, 1.2, 0.2, 1.3);
}

function addSidePods(p: Parts) {
  for (const z of BLADE_Z) {
    const out = z === BLADE_Z[0] ? 1 : -1;
    const lamps: Vec3[] = [
      [LOCO_LAMPS[1][0], LOCO_LAMPS[1][1], z],
      [LOCO_LAMPS[2][0], LOCO_LAMPS[2][1], z + out * 0.33],
    ];
    for (const [x, y, lz] of lamps) {
      p.add('gold', turned([
        [x - 0.02, 0.1], [x - 0.03, 0.14], [x, 0.165], [x + 0.1, 0.165], [x + 0.13, 0.13],
        [x + 0.5, 0.12], [x + 0.95, 0.05], [x + 1.05, 0],
      ], 22), { y, z: lz });
      p.add('lamp', new THREE.SphereGeometry(0.11, 14, 10), { x, y, z: lz, sx: 0.7 });
    }
    // Bullet-shaped side tank riding above each blade.
    const tank = { y: -0.36, z: z + out * 0.02 };
    p.add('gold', turned([[-14.55, 0], [-14.42, 0.08], [-14.22, 0.14]], 22), tank);
    p.add('loco', turned([[-14.22, 0.15], [-13.9, 0.19], [-12.9, 0.2], [-12.6, 0.15], [-12.5, 0]], 22), tank);
    for (const x of [-14.2, -13.4]) p.add('gold', torusX(x === -13.4 ? 0.2 : 0.155, 0.022, 6, 24), { x, ...tank });
  }
}

// ---------- pipework ----------
function addPipes(p: Parts) {
  const main: Vec3[] = [
    [-13.6, -1.5, 0.24], [-13.0, -1.46, 0.27], [-12.3, -1.2, 0.27], [-11.7, -0.98, 0.26], [-11.2, -0.93, 0.24],
    [-9.8, -0.92, 0.22], [-8.3, -0.92, 0.16],
  ];
  p.add('gold', tube(main, 0.115, 60, 12));
  const upper: Vec3[] = [
    [-12.2, -1.12, 0.22], [-11.7, -0.78, 0.2], [-11.2, -0.56, 0.17], [-10.7, -0.46, 0.14], [-10.2, -0.38, 0.12],
  ];
  p.add('gold', tube(upper, 0.1, 40, 12));
  // Trumpet mouth of the upper pipe.
  const horn = { x: -10.25, y: -0.39, z: 0.12, rz: 0.24 };
  p.add('gold', turned([
    [0, 0.1], [0.04, 0.135], [0.1, 0.135], [0.14, 0.11], [0.5, 0.17], [0.95, 0.24], [1.0, 0.26], [1.02, 0.24], [0.92, 0.18],
  ], 24), horn);
  p.add('rubber', cylX(0.19, 0.19, 0.02, 20), { x: -10.25 + 0.93 * Math.cos(0.24), y: -0.39 + 0.93 * Math.sin(0.24), z: 0.12, rz: 0.24 });
  p.add('gold', tube([[-11.0, -0.92, 0.3], [-10.8, -0.7, 0.34], [-10.3, -0.66, 0.34], [-9.5, -0.68, 0.32], [-9.2, -0.92, 0.26]], 0.05, 36, 8));
  p.add('goldDim', tube([[-12.9, -0.62, 0.18], [-12.0, -0.5, 0.12], [-11.4, -0.36, 0.06], [-10.6, -0.3, -0.04]], 0.05, 28, 8));
  for (const x of [-11.1, -10.1, -9.0]) p.add('gold', cylX(0.155, 0.155, 0.07, 18), { x, y: -0.92, z: 0.225 });

  // Upright canister and the rod to the rear car.
  const profile: Vec2[] = [
    [0, -1.72], [0.36, -1.72], [0.36, -1.6], [0.3, -1.56], [0.3, -0.76], [0.35, -0.72], [0.35, -0.62], [0.28, -0.56], [0.2, -0.48], [0, -0.45],
  ];
  const can = toCreasedNormals(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 32), 0.6);
  p.add('gold', can, { x: -8.1, z: 0.14 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    p.add('goldDim', new THREE.CylinderGeometry(0.016, 0.016, 0.76, 5), { x: -8.1 + Math.cos(a) * 0.3, y: -1.16, z: 0.14 + Math.sin(a) * 0.3 });
  }
  const rod = { y: -0.98, z: 0.06 };
  p.add('gold', cylX(0.075, 0.075, 3.1, 14), { x: -6.4, ...rod });
  for (const x of [-7.55, -6.5, -5.65]) p.add('gold', cylX(0.12, 0.12, 0.09, 18), { x, ...rod });
  p.add('goldDim', extrudeProfile([[-5.45, -1.2], [-5.45, -0.82], [-5.3, -0.7], [-4.85, -0.7], [-4.85, -1.2]], 0.3, 0.02, true));
}

// ---------- frame ----------
function addChassis(p: Parts) {
  p.box('bodyDark', -9.15, -0.95, BODY_Z, 8.7, 0.5, 1.5);
  p.box('bodyDark', -8.9, -0.67, BODY_Z, 7.8, 0.07, 2.36); // running board
  p.box('gold', -8.9, -0.67, 0.084, 7.8, 0.03, 0.012);
  for (const wx of LOCO_WHEELS) {
    // Leaf spring above each axle.
    for (let i = 0; i < 4; i++) p.box('steel', wx, -0.74 - i * 0.03, -0.1, 0.74 - i * 0.15, 0.022, 0.12);
  }
  // Brake hangers between the drive wheels.
  for (let i = 0; i < LOCO_WHEELS.length - 1; i++) {
    p.box('bodyDark', (LOCO_WHEELS[i] + LOCO_WHEELS[i + 1]) / 2, -1.12, -0.18, 0.07, 0.6, 0.08);
  }
}

/** Everything that does not turn. */
export function locoParts(): Parts {
  const p = new Parts();
  addRearCar(p);
  addRevolver(p);
  addFirebox(p);
  addBoiler(p);
  addNose(p);
  addVisor(p);
  addProw(p);
  addSidePods(p);
  addPipes(p);
  addChassis(p);
  return p;
}

/** One spoked drive wheel centred on the origin, axle along Z, visible face towards +Z. */
export function driveWheelParts(): Parts {
  const p = new Parts();
  p.add('steel', new THREE.TorusGeometry(LOCO_WHEEL_R - 0.045, 0.045, 8, 40), { sz: 1.3 });
  p.add('goldDim', new THREE.TorusGeometry(0.4, 0.022, 6, 36), { z: 0.03 });
  p.add('bodyDark', cylZ(0.43, 0.43, 0.04, 32), { z: -0.05 });
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    p.box('gold', Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0, 0.32, 0.026, 0.045, a);
  }
  p.add('gold', cylZ(0.09, 0.115, 0.13, 20), { z: 0.01 });
  p.add('steel', cylZ(0.045, 0.045, 0.16, 14), { z: 0.02 });
  // Counterweight crescent opposite the crank pin.
  const s = new THREE.Shape();
  s.absarc(0, 0, 0.39, Math.PI - 0.75, Math.PI + 0.75, false);
  s.quadraticCurveTo(-0.16, 0, Math.cos(Math.PI - 0.75) * 0.39, Math.sin(Math.PI - 0.75) * 0.39);
  p.add('steel', new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 10 }), { z: -0.01 });
  p.box('steel', CRANK_R / 2, 0, 0.045, CRANK_R, 0.09, 0.05);
  p.add('steel', cylZ(0.055, 0.055, 0.16, 16), { x: CRANK_R, z: 0.08 });
  return p;
}

/** Coupling rod centred on the origin; the scene moves it with the crank pins. */
export function couplingRodParts(): Parts {
  const p = new Parts();
  const first = LOCO_WHEELS[0];
  const span = LOCO_WHEELS[LOCO_WHEELS.length - 1] - first;
  p.box('steel', 0, 0, 0, span, 0.1, 0.05);
  p.box('bodyDark', 0, 0, 0.026, span, 0.04, 0.008);
  for (const wx of LOCO_WHEELS) {
    const x = wx - first - span / 2;
    p.add('steel', cylZ(0.105, 0.105, 0.075, 22), { x });
    p.add('gold', cylZ(0.055, 0.055, 0.1, 16), { x });
  }
  return p;
}

// ---------- one passenger coach, local x from 0 to COACH_LEN ----------
import * as THREE from 'three';
import {
  AXLE_Y, BODY_BOTTOM, BODY_DEPTH, BODY_SHOULDER, BODY_Z, COACH_GAP, COACH_LEN, CROWN, FRAME_H, FRAME_W,
  HOLE_H, HOLE_W, MARGIN, SPACING, WHEEL_R, WIN_Y,
} from './constants';
import {
  cylX, cylZ, diamondGeometry, extrudeProfile, frameGeometry, shellGeometry, starGeometry,
} from './geometry';
import { Parts } from './parts';

const BAYS = 6;
const ROOF_SKIRT = 1.2; // raised roof pieces run down to here, just above the belt line
const CENTER_PILLAR = 9.8;
const SEAM_PILLARS = [3.8, 6.8, 12.8, 15.8];
const ROOF_PANELS: [number, number, number][] = [
  [4.3, 6.2, 0.06], [6.9, 8.6, 0.05], [10.9, 12.6, 0.05], [13.3, 15.2, 0.06],
];
const RIBS = [3.2, 6.55, 13.05, 16.4];
const DOORS = [MARGIN / 2, COACH_LEN - MARGIN / 2];
const BOGIES = [2.6, 17.0];
const EQUIP_FRONT = 0.01; // equipment faces sit just proud of the sole bar
type Equip = { x0: number; x1: number; bot: number; top: number; d: number };
const EQUIP: Equip[] = [
  { x0: 4.2, x1: 5.7, bot: -1.52, top: -1.2, d: 0.5 },
  { x0: 6.0, x1: 7.5, bot: -1.45, top: -1.22, d: 0.42 },
  { x0: 7.8, x1: 8.9, bot: -1.66, top: -1.24, d: 0.4 },
  { x0: 9.2, x1: 10.5, bot: -1.58, top: -1.26, d: 0.6 },
  { x0: 10.8, x1: 12.2, bot: -1.68, top: -1.22, d: 0.45 },
  { x0: 12.5, x1: 13.6, bot: -1.5, top: -1.25, d: 0.5 },
  { x0: 13.85, x1: 15.4, bot: -1.6, top: -1.22, d: 0.42 },
];
const SIDE_FRAME: [number, number][] = [
  [-1.15, -1.22], [1.15, -1.22], [1.15, -1.42], [0.9, -1.42],
  [0, -1.52], [-0.9, -1.42], [-1.15, -1.42],
];

const bayX = (s: number) => MARGIN + FRAME_W / 2 + s * SPACING;

/** Height of the body's top curve, s = distance in from the near flank. */
function roofY(s: number) {
  if (s >= 0.62) return CROWN;
  const t = 1 - s / 0.62;
  return BODY_SHOULDER + (CROWN - BODY_SHOULDER) * Math.sqrt(1 - t * t);
}

/** Four-point compass star with a long lower point. */
function compassGeometry(R: number, down: number, r: number, depth: number) {
  const s = new THREE.Shape();
  const pts: [number, number][] = [[0, R], [r, r], [R, 0], [r, -r], [0, -down], [-r, -r], [-R, 0], [-r, r]];
  pts.forEach(([x, y], i) => { if (i) s.lineTo(x, y); else s.moveTo(x, y); });
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
}

/** Swept wing beside the compass star; sign mirrors it. */
function wingGeometry(sign: number, depth: number) {
  const s = new THREE.Shape();
  s.moveTo(sign * 0.14, 0.02);
  s.quadraticCurveTo(sign * 0.26, 0.18, sign * 0.27, 0.11);
  s.lineTo(sign * 0.24, 0);
  s.quadraticCurveTo(sign * 0.22, -0.09, sign * 0.14, -0.05);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
}

/** Helical coil spring path along -Y. */
class Coil extends THREE.Curve<THREE.Vector3> {
  r: number;
  h: number;
  turns: number;
  constructor(r: number, h: number, turns: number) {
    super();
    this.r = r;
    this.h = h;
    this.turns = turns;
  }
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = t * this.turns * Math.PI * 2;
    return target.set(Math.cos(a) * this.r, -t * this.h, Math.sin(a) * this.r);
  }
}

export function coachParts(): Parts {
  const p = new Parts();
  addShell(p);
  addRoof(p);
  addRoofUnit(p);
  addWindows(p);
  addDoors(p);
  addFlankLines(p);
  addEmblems(p);
  addUnderframe(p);
  for (const cx of BOGIES) addBogie(p, cx);
  return p;
}

function addShell(p: Parts) {
  p.add('body', shellGeometry(COACH_LEN), { x: COACH_LEN / 2 });
  // Two rounded lips at each end: a short proud one and a longer, thinner one.
  for (const x of [0, COACH_LEN]) {
    p.add('body', shellGeometry(0.16, 0.05), { x });
    p.add('body', shellGeometry(0.35, 0.025), { x });
  }
}

function addRoof(p: Parts) {
  for (const [a, b, grow] of ROOF_PANELS) {
    p.add('roof', shellGeometry(b - a, grow, ROOF_SKIRT), { x: (a + b) / 2 });
  }
  for (const x of RIBS) {
    p.add('goldDim', shellGeometry(0.07, 0.075, ROOF_SKIRT), { x });
    for (const dx of [-0.055, 0.055]) {
      for (let i = 0; i < 6; i++) {
        const s = 0.2 + i * 0.18;
        p.add('goldDim', new THREE.SphereGeometry(0.022, 6, 4), { x: x + dx, y: roofY(s), z: -s });
      }
    }
  }
  // Low dark fairings laid tangentially on the shoulder, over the middle panels.
  for (const x of [7.75, 11.75]) {
    p.add('bodyDark', new THREE.BoxGeometry(1.5, 0.24, 0.12), { x, y: 1.6, z: -0.1, rx: -0.75 });
  }
}

function addRoofUnit(p: Parts) {
  const x = CENTER_PILLAR;
  p.box('bodyDark', x, 1.72, BODY_Z, 1.9, 0.3, 1.0); // plinth, hidden in the roof
  p.add('bodyDark', extrudeProfile(
    [[-1, 1.8], [1, 1.8], [1, 1.98], [0.8, 2.12], [-0.8, 2.12], [-1, 1.98]],
    1.0, BODY_Z, true,
  ), { x });
  // Louvre slats on the near side, just proud of the housing face.
  for (let k = 0; k < 5; k++) p.box('steel', x, 1.87 + k * 0.05, BODY_Z + 0.52, 1.5, 0.02, 0.03);
  p.box('bodyDark', x, 1.8, -1.85, 0.9, 0.3, 0.4); // secondary box behind
}

function addWindows(p: Parts) {
  for (let s = 0; s < BAYS; s++) {
    const x = bayX(s);
    p.add('gold', frameGeometry(FRAME_W, FRAME_H, HOLE_W, HOLE_H, 0.16, 0.085, 0.05, 0.018), { x, y: WIN_Y });
    // Dark surround set into the flank; the gold frame covers its inner edge.
    p.add('bodyDark', frameGeometry(FRAME_W + 0.18, FRAME_H + 0.18, FRAME_W - 0.01, FRAME_H - 0.01, 0.2, 0.1, 0.025, 0), { x, y: WIN_Y });
    p.box('gold', x, WIN_Y - FRAME_H / 2 - 0.07, 0.05, FRAME_W + 0.12, 0.04, 0.1);
    const leftOfPillar = x < CENTER_PILLAR && bayX(s + 1) > CENTER_PILLAR; // no hinges facing the centre pillar
    if (!leftOfPillar) for (const dy of [0.25, -0.25]) p.box('goldDim', x + FRAME_W / 2 + 0.1, WIN_Y + dy, 0.03, 0.04, 0.14, 0.06);
  }
  for (const x of [bayX(0), bayX(BAYS - 1)]) {
    p.add('gold', frameGeometry(1.0, 0.1, 0.9, 0.06, 0.03, 0.01, 0.02, 0), { x, y: 1.24 });
  }
}

function addDoors(p: Parts) {
  for (const x of DOORS) {
    p.add('gold', frameGeometry(0.8, 2.0, 0.7, 1.9, 0.03, 0.02, 0.03, 0), { x, y: 0.05 });
    p.box('door', x, 0.05, 0, 0.66, 1.86, 0.04);
    p.add('gold', frameGeometry(0.4, 0.66, 0.34, 0.6, 0.02, 0.01, 0.02, 0.03), { x, y: 0.55 });
    p.box('darkGlass', x, 0.55, 0.03, 0.34, 0.6, 0.02);
    p.box('door', x, -0.42, 0.03, 0.46, 0.6, 0.02); // embossed lower panel
    for (const dx of [-0.44, 0.44]) {
      p.add('gold', new THREE.CylinderGeometry(0.022, 0.022, 1.1, 8), { x: x + dx, y: 0.1, z: 0.05 });
    }
    p.box('gold', x + 0.24, -0.1, 0.06, 0.035, 0.2, 0.05);
    // Folding two-tread step below the door.
    p.box('steel', x, -1.28, 0.125, 0.8, 0.05, 0.25);
    p.box('steel', x, -1.44, 0.125, 0.8, 0.05, 0.25);
    for (const dx of [-0.36, 0.36]) p.box('steel', x + dx, -1.36, 0.1, 0.03, 0.24, 0.2);
  }
}

function addFlankLines(p: Parts) {
  const L = COACH_LEN;
  const inner = L - 2.2; // lower lines stop short of the doors
  p.box('gold', L / 2, 1.17, 0.012, L, 0.025, 0.024);
  p.box('goldDim', L / 2, 1.11, 0.012, inner, 0.018, 0.024);
  p.box('gold', L / 2, -0.84, 0.012, inner, 0.02, 0.024);
  p.box('goldDim', L / 2, -0.78, 0.012, inner, 0.016, 0.024);
  p.box('goldDim', L / 2, -1.06, 0.012, inner, 0.016, 0.024);
  for (const y of [-0.7, -0.64, -0.58]) p.box('body', L / 2, y, 0, L - 2.4, 0.012, 0.024);
  for (const x of SEAM_PILLARS) p.box('bodyDark', x, 0.06, 0.006, 0.012, 2.48, 0.012);
}

function addEmblems(p: Parts) {
  const z = -0.004;
  const depth = 0.024;
  p.add('gold', compassGeometry(0.3, 0.42, 0.075, depth), { x: CENTER_PILLAR, y: 0.45, z });
  p.add('gold', wingGeometry(1, depth), { x: CENTER_PILLAR, y: 0.5, z });
  p.add('gold', wingGeometry(-1, depth), { x: CENTER_PILLAR, y: 0.5, z });
  p.add('gold', diamondGeometry(0.28, 0.02, depth), { x: CENTER_PILLAR, y: 0.45, z });
  for (const x of SEAM_PILLARS) {
    p.add('gold', starGeometry(0.1, 0.035, depth), { x, y: 0.68, z });
    p.add('gold', diamondGeometry(0.16, 0.015, depth), { x, y: 0.68, z });
    p.add('gold', new THREE.CylinderGeometry(0.018, 0.018, 0.84, 6), { x, y: -0.02, z: 0.012 });
  }
}

function addUnderframe(p: Parts) {
  p.box('bodyDark', COACH_LEN / 2, -1.24, -1.1, COACH_LEN - 0.5, 0.12, 2.1);
  for (const e of EQUIP) addEquipBox(p, e);
  for (let i = 0; i < EQUIP.length - 1; i++) addEquipPipe(p, EQUIP[i], EQUIP[i + 1]);
  p.add('steel', cylX(0.12, 0.12, 2.8, 14), { x: 11.8, y: -1.55, z: -0.6 }); // air tank
}

/** One equipment box: bevelled bottom edge, and a door with hinges and louvres on wide boxes. */
function addEquipBox(p: Parts, e: Equip) {
  const w = e.x1 - e.x0;
  const hw = w / 2;
  const cx = (e.x0 + e.x1) / 2;
  const b = 0.05;
  const shape: [number, number][] = [
    [-hw, e.top], [hw, e.top], [hw, e.bot + b], [hw - b, e.bot], [-hw + b, e.bot], [-hw, e.bot + b],
  ];
  p.add('body', extrudeProfile(shape, e.d, EQUIP_FRONT - e.d / 2, true), { x: cx });
  if (w < 1.2) return;
  const zf = EQUIP_FRONT + 0.006; // details sit just proud of the box face
  const dx = cx - hw + 0.4; // door on the left
  const top = e.top - 0.1;
  const bot = e.bot + 0.12;
  const dw = 0.5;
  const dh = top - bot;
  p.box('bodyDark', dx, top, zf, dw, 0.018, 0.012);
  p.box('bodyDark', dx, bot, zf, dw, 0.018, 0.012);
  for (const sx of [-1, 1]) p.box('bodyDark', dx + (sx * dw) / 2, (top + bot) / 2, zf, 0.018, dh, 0.012);
  for (const dy of [top - 0.05, bot + 0.05]) p.box('steel', dx - dw / 2, dy, zf + 0.008, 0.03, 0.06, 0.02); // hinges
  for (let k = 0; k < 3; k++) p.box('steel', cx + hw - 0.3, e.top - 0.16 - k * 0.06, zf + 0.004, 0.4, 0.02, 0.02); // louvres
}

/** Short pipe across a gap; both ends sit inside the neighbouring boxes, with an elbow at the gap. */
function addEquipPipe(p: Parts, a: Equip, b: Equip) {
  const x0 = a.x1 - 0.06;
  const x1 = b.x0 + 0.06;
  const y = -1.3;
  const z = -0.12;
  p.add('steel', cylX(0.02, 0.02, x1 - x0, 8), { x: (x0 + x1) / 2, y, z });
  p.add('steel', new THREE.SphereGeometry(0.035, 6, 4), { x: (a.x1 + b.x0) / 2, y, z });
}

export function addBogie(p: Parts, cx: number) {
  // Side frame sits in front of the wheels, so the lower wheel halves stay visible.
  p.add('bodyDark', extrudeProfile(SIDE_FRAME, 0.09, 0.045, true), { x: cx });
  p.add('steel', cylX(0.05, 0.05, 0.42, 10), { x: cx, y: -1.27, z: 0.12 }); // brake cylinder
  p.add('steel', new THREE.CylinderGeometry(0.02, 0.02, 0.2, 6), { x: cx + 1.0, y: -1.32, z: 0.11 }); // sand pipe
  for (const sx of [-0.4, 0.4]) {
    p.add('steel', new THREE.TubeGeometry(new Coil(0.09, 0.24, 3), 24, 0.012, 5, false), { x: cx + sx, y: -1.2, z: 0.15 });
  }
  for (const ax of [-0.78, 0.78]) addAxle(p, cx + ax);
}

function addAxle(p: Parts, x: number) {
  p.box('steel', x, AXLE_Y, 0.045, 0.24, 0.24, 0.12); // axle box, proud of the side frame
  p.add('goldDim', cylZ(0.07, 0.07, 0.03, 12), { x, y: AXLE_Y, z: 0.12 }); // round cap
  addWheel(p, x);
}

function addWheel(p: Parts, x: number) {
  const z = -0.12;
  p.add('steel', new THREE.TorusGeometry(WHEEL_R - 0.012, 0.025, 6, 20), { x, y: AXLE_Y, z }); // steel tyre, 0.05 wide
  p.add('bodyDark', cylZ(WHEEL_R - 0.05, WHEEL_R - 0.05, 0.03, 18), { x, y: AXLE_Y, z: z - 0.01 }); // dished web
  p.add('goldDim', new THREE.TorusGeometry(0.2, 0.012, 5, 16), { x, y: AXLE_Y, z: z + 0.02 }); // raised inner ring
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    p.add('bodyDark', cylZ(0.035, 0.035, 0.012, 8), { x: x + Math.cos(a) * 0.13, y: AXLE_Y + Math.sin(a) * 0.13, z: z + 0.01 });
  }
  // Brake shoe on the upper tread, rotated to follow the rim.
  const th = (100 * Math.PI) / 180;
  p.box('steel', x + Math.cos(th) * 0.38, AXLE_Y + Math.sin(th) * 0.38, z, 0.1, 0.06, 0.05, th - Math.PI / 2);
}

/** Bellows between two coaches, local x 0..COACH_GAP. */
export function gangwayParts(): Parts {
  const p = new Parts();
  const cx = COACH_GAP / 2;
  // Core sits just inside the shell profile; folds stand proud of it.
  p.add('rubber', shellGeometry(COACH_GAP, -0.15), { x: cx });
  for (let i = 0; i < 6; i++) p.add('bodyDark', foldGeometry(-0.12, 0.05), { x: 0.15 + i * 0.15 });
  // Buffer bar with a small goldDim coupler on its front face.
  p.box('steel', cx, -1.2, -1.1, COACH_GAP + 0.1, 0.1, 0.3);
  p.box('goldDim', cx, -1.2, -1.1, 0.22, 0.14, 0.36);
  return p;
}

/** Thin shaped rib of the bellows, centred on its own x. */
function foldGeometry(grow: number, depth: number) {
  const a = -grow;
  const b = BODY_DEPTH + grow;
  const s = new THREE.Shape();
  s.moveTo(a, BODY_BOTTOM - grow);
  s.lineTo(b, BODY_BOTTOM - grow);
  s.lineTo(b, BODY_SHOULDER);
  s.lineTo(BODY_DEPTH / 2, CROWN + grow);
  s.lineTo(a, BODY_SHOULDER);
  s.closePath();
  const flat = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  flat.rotateY(Math.PI / 2);
  flat.translate(-depth / 2, 0, 0);
  return flat;
}

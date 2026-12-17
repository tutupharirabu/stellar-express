// ---------- geometry builders ----------
import * as THREE from 'three';
import {
  BODY_BOTTOM, BODY_DEPTH, BODY_SHOULDER, COACH_PITCH, CROWN, FRAME_W,
  MARGIN, PER_COACH, ROOF_RISE, SPACING,
} from './constants';

function roundedRect(w: number, h: number, r: number, Ctor: typeof THREE.Shape | typeof THREE.Path, reverse = false) {
  const s = new Ctor();
  const x = -w / 2;
  const y = -h / 2;
  if (!reverse) {
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
  } else {
    s.moveTo(x + r, y);
    s.quadraticCurveTo(x, y, x, y + r);
    s.lineTo(x, y + h - r);
    s.quadraticCurveTo(x, y + h, x + r, y + h);
    s.lineTo(x + w - r, y + h);
    s.quadraticCurveTo(x + w, y + h, x + w, y + h - r);
    s.lineTo(x + w, y + r);
    s.quadraticCurveTo(x + w, y, x + w - r, y);
    s.lineTo(x + r, y);
  }
  return s;
}

export function frameGeometry(
  outerW: number, outerH: number, innerW: number, innerH: number,
  rOuter: number, rInner: number, depth: number, baseZ: number,
) {
  const shape = roundedRect(outerW, outerH, rOuter, THREE.Shape);
  shape.holes.push(roundedRect(innerW, innerH, rInner, THREE.Path, true));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSize: 0.009, bevelThickness: 0.009, bevelSegments: 1, curveSegments: 5,
  });
  geo.translate(0, 0, baseZ);
  return geo;
}

/** Streamlined coach cross-section extruded along X; the visible side sits at z = 0. */
export function coachGeometry(len: number) {
  const s = new THREE.Shape();
  const r = 0.14;
  s.moveTo(0, BODY_BOTTOM + r);
  s.quadraticCurveTo(0, BODY_BOTTOM, r, BODY_BOTTOM);
  s.lineTo(BODY_DEPTH - r, BODY_BOTTOM);
  s.quadraticCurveTo(BODY_DEPTH, BODY_BOTTOM, BODY_DEPTH, BODY_BOTTOM + r);
  s.lineTo(BODY_DEPTH, BODY_SHOULDER);
  s.bezierCurveTo(BODY_DEPTH, BODY_SHOULDER + ROOF_RISE, BODY_DEPTH * 0.76, CROWN, BODY_DEPTH * 0.5, CROWN);
  s.bezierCurveTo(BODY_DEPTH * 0.24, CROWN, 0, BODY_SHOULDER + ROOF_RISE, 0, BODY_SHOULDER);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 12 });
  geo.rotateY(Math.PI / 2); // shape x → -Z (body depth), extrusion z → +X (length)
  geo.translate(-len / 2, 0, 0);
  return geo;
}

/** Extrude an (x, y) silhouette by depth, centred on zCenter. */
export function extrudeProfile(points: [number, number][], depth: number, zCenter: number, bevel = false) {
  const s = new THREE.Shape();
  points.forEach(([x, y], i) => { if (i) s.lineTo(x, y); else s.moveTo(x, y); });
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth, bevelEnabled: bevel, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1,
  });
  g.translate(0, 0, zCenter - depth / 2);
  return g;
}

export function cylX(rt: number, rb: number, len: number, seg = 22) {
  const g = new THREE.CylinderGeometry(rt, rb, len, seg);
  g.rotateZ(Math.PI / 2);
  return g;
}

export function cylZ(rt: number, rb: number, len: number, seg = 22) {
  const g = new THREE.CylinderGeometry(rt, rb, len, seg);
  g.rotateX(Math.PI / 2);
  return g;
}

export function torusX(radius: number, tube: number, radial = 10, tubular = 32) {
  const g = new THREE.TorusGeometry(radius, tube, radial, tubular);
  g.rotateY(Math.PI / 2);
  return g;
}

/** Four-pointed compass star. */
export function starGeometry(R: number, r: number, depth: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? R : r;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i) s.lineTo(x, y); else s.moveTo(x, y);
  }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
}

/** Thin diamond outline around the star emblem. */
export function diamondGeometry(half: number, thickness: number, depth: number) {
  const inner = half - thickness * 1.4;
  const s = new THREE.Shape();
  s.moveTo(0, half); s.lineTo(-half, 0); s.lineTo(0, -half); s.lineTo(half, 0); s.closePath();
  const h = new THREE.Path();
  h.moveTo(0, inner); h.lineTo(inner, 0); h.lineTo(0, -inner); h.lineTo(-inner, 0); h.closePath();
  s.holes.push(h);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
}

export function layoutPositions(n: number) {
  const xs: number[] = [];
  for (let i = 0; i < n; i++) {
    const c = Math.floor(i / PER_COACH);
    const slot = i % PER_COACH;
    xs.push(c * COACH_PITCH + MARGIN + FRAME_W / 2 + slot * SPACING);
  }
  return { xs, coaches: Math.ceil(n / PER_COACH) };
}

export interface Instance {
  x: number; y: number; z: number;
  sx?: number; sy?: number; sz?: number;
}

export function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, list: Instance[]) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  list.forEach((it, i) => {
    p.set(it.x, it.y, it.z);
    s.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
  });
  mesh.count = list.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

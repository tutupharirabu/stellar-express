// ---------- occasional planets / asteroids passing behind the train ----------
import * as THREE from 'three';
import { FOV } from './constants';
import { mulberry32 } from './math';

export interface Passer {
  group: THREE.Group;
  planet: THREE.Mesh;
  planetMat: THREE.MeshStandardMaterial;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  moon: THREE.Mesh;
  tail: THREE.Mesh;
  tailMat: THREE.MeshBasicMaterial;
  rocks: THREE.Mesh[];
  active: boolean;
  kind: 'planet' | 'asteroid' | 'comet';
  startX: number;
  endX: number;
  startY: number;
  endY: number;
  arc: number;
  t: number;
  dur: number;
  z: number;
  size: number;
  spin: number;
  moonOrbit: number;
  moonPhase: number;
  moonSpeed: number;
}

export interface PasserSystem {
  passers: Passer[];
  update(dt: number, time: number, compact: boolean): void;
  dispose(): void;
}

export function createPasserSystem(opts: {
  camera: THREE.Camera;
  planetTextures: THREE.Texture[];
  G: {
    planet: THREE.BufferGeometry;
    planetRing: THREE.BufferGeometry;
    moon: THREE.BufferGeometry;
    plane: THREE.BufferGeometry;
    rock: THREE.BufferGeometry;
    rock2: THREE.BufferGeometry;
    rock3: THREE.BufferGeometry;
  };
  M: {
    moon: THREE.Material;
    rock: THREE.Material;
    rockWarm: THREE.Material;
    rockIce: THREE.Material;
  };
  glowTex: THREE.Texture;
}): PasserSystem {
  const { camera, planetTextures, G, M, glowTex } = opts;
  const passerRnd = mulberry32(20261217);
  const ringColors = [0xd8c39a, 0x9ab6d8, 0xc9a6e0, 0xe0b48a, 0x9fdcb8];
  const rockGeos = [G.rock, G.rock2, G.rock3];
  const rockMats = [M.rock, M.rockWarm, M.rockIce];
  const passers: Passer[] = [];
  for (let i = 0; i < 3; i++) {
    const group = new THREE.Group();
    group.visible = false;
    camera.add(group);
    const planetMat = new THREE.MeshStandardMaterial({
      map: planetTextures[0], roughness: 0.8, metalness: 0.06,
      emissive: 0x14122a, emissiveIntensity: 0.4,
    });
    const planet = new THREE.Mesh(G.planet, planetMat);
    planet.visible = false;
    group.add(planet);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd8c39a, transparent: true, opacity: 0.5, side: THREE.DoubleSide,
      depthWrite: false, toneMapped: false,
    });
    const ring = new THREE.Mesh(G.planetRing, ringMat);
    ring.visible = false;
    group.add(ring);
    const moon = new THREE.Mesh(G.moon, M.moon);
    moon.visible = false;
    group.add(moon);
    const tailMat = new THREE.MeshBasicMaterial({
      map: glowTex, color: 0xbfe3ff, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    });
    const tail = new THREE.Mesh(G.plane, tailMat);
    tail.visible = false;
    group.add(tail);
    const rocks: THREE.Mesh[] = [];
    for (let r = 0; r < 4; r++) {
      const rock = new THREE.Mesh(G.rock, M.rock);
      rock.visible = false;
      group.add(rock);
      rocks.push(rock);
    }
    passers.push({
      group, planet, planetMat, ring, ringMat, moon, tail, tailMat, rocks,
      active: false, kind: 'planet', startX: 0, endX: 0, startY: 0, endY: 0, arc: 0,
      t: 0, dur: 18, z: -25, size: 1, spin: 0.05,
      moonOrbit: 0, moonPhase: 0, moonSpeed: 0,
    });
  }
  let passerNextAt = 0.8 + passerRnd() * 2.5;

  function spawnPasser(p: Passer, compact: boolean) {
    const tan = Math.tan((FOV * Math.PI) / 360);
    const aspect = Math.max(0.25, window.innerWidth / Math.max(1, window.innerHeight));
    const depth = 22 + passerRnd() * 24; // distance from camera; train stays in front
    p.z = -depth;
    const focalPx = Math.max(1, window.innerHeight) / 2 / tan;
    const unit = depth / focalPx; // world units per CSS px at this depth
    const halfW = depth * tan * aspect;
    const halfH = depth * tan;
    const dir = passerRnd() < 0.5 ? 1 : -1;
    const margin = unit * 76; // just off-screen by a body's width
    p.startX = -dir * (halfW + margin);
    p.endX = dir * (halfW + margin);
    p.t = 0;
    // Cross the clear sky below the train (or above the roof during pans).
    // Compact framing keeps the free gap between the 3D window and the card.
    const sky = compact ? [0.43, 0.14, 0.09, 0.12] : [0.80, 0.1, 0.07, 0.12];
    const bandA = passerRnd() < 0.68;
    const bandB = passerRnd() < 0.3 ? !bandA : bandA;
    const ys = [bandA, bandB].map(
      (low) => (0.5 - (low ? sky[0] + passerRnd() * sky[1] : sky[2] + passerRnd() * sky[3])) * 2 * halfH,
    );
    p.startY = ys[0];
    p.endY = ys[1];
    p.arc = (passerRnd() - 0.5) * 0.22 * 2 * halfH; // gentle curved path
    p.dur = 9 + passerRnd() * 17;
    const roll = passerRnd();
    const kind: Passer['kind'] = roll < 0.42 ? 'planet' : roll < 0.86 ? 'asteroid' : 'comet';
    p.kind = kind;
    p.active = true;
    p.group.visible = true;
    p.planet.visible = false;
    p.ring.visible = false;
    p.moon.visible = false;
    p.tail.visible = false;
    for (const r of p.rocks) r.visible = false;

    if (kind === 'asteroid') {
      const count = 1 + Math.floor(passerRnd() * 4); // 1-4 rocks
      const base = unit * ((compact ? 12 : 18) + passerRnd() * (compact ? 18 : 26));
      p.size = base;
      p.spin = (passerRnd() - 0.5) * 0.9;
      const geoOffset = Math.floor(passerRnd() * rockGeos.length);
      const matOffset = Math.floor(passerRnd() * rockMats.length);
      for (let i = 0; i < count; i++) {
        const r = p.rocks[i];
        r.visible = true;
        r.geometry = rockGeos[(geoOffset + i) % rockGeos.length];
        r.material = rockMats[(matOffset + i) % rockMats.length];
        const sc = i === 0 ? base : base * (0.28 + passerRnd() * 0.45);
        r.scale.set(
          sc * (0.7 + passerRnd() * 0.6),
          sc * (0.55 + passerRnd() * 0.65),
          sc * (0.68 + passerRnd() * 0.55),
        );
        const spread = base * (1.8 + passerRnd() * 1.1);
        const ang = passerRnd() * 6.28;
        r.position.set(
          i === 0 ? (passerRnd() - 0.5) * base * 0.3 : Math.cos(ang) * spread,
          i === 0 ? (passerRnd() - 0.5) * base * 0.3 : Math.sin(ang) * spread * 0.6,
          (passerRnd() - 0.5) * base * (i === 0 ? 0.4 : 1.4),
        );
        r.rotation.set(passerRnd() * 6.28, passerRnd() * 6.28, passerRnd() * 6.28);
      }
    } else {
      const isComet = kind === 'comet';
      p.size = unit * (isComet
        ? (compact ? 8 : 12) + passerRnd() * (compact ? 8 : 10)
        : (compact ? 16 : 24) + passerRnd() * (compact ? 26 : 44));
      p.planet.visible = true;
      p.planet.scale.set(p.size, p.size * (0.82 + passerRnd() * 0.26), p.size);
      p.planetMat.map = planetTextures[isComet ? 4 : Math.floor(passerRnd() * planetTextures.length)];
      p.planetMat.emissiveIntensity = isComet ? 0.72 : 0.4;
      p.spin = (0.035 + passerRnd() * 0.06) * (passerRnd() < 0.5 ? -1 : 1);
      p.planet.rotation.set((passerRnd() - 0.5) * 0.5, passerRnd() * 6.28, (passerRnd() - 0.5) * 0.4);
      if (isComet) {
        p.dur = 6 + passerRnd() * 6;
        p.arc = 0;
        const dx = p.endX - p.startX;
        const dy = p.endY - p.startY;
        const len = Math.hypot(dx, dy) || 1;
        const tailLen = p.size * (6.5 + passerRnd() * 3.5);
        p.tail.visible = true;
        p.tail.scale.set(tailLen, p.size * 1.25, 1);
        p.tail.rotation.z = Math.atan2(dy, dx);
        p.tail.position.set(-(dx / len) * tailLen * 0.36, -(dy / len) * tailLen * 0.36, -p.size * 0.1);
        p.tailMat.color.setHex(passerRnd() < 0.5 ? 0xbfe3ff : 0xffe0b0);
      } else {
        if (passerRnd() < 0.42) {
          p.ring.visible = true;
          p.ring.rotation.set(1.12 + (passerRnd() - 0.5) * 0.7, (passerRnd() - 0.5) * 0.6, (passerRnd() - 0.5) * 0.8);
          p.ring.scale.setScalar(p.size * (1.55 + passerRnd() * 0.55));
          p.ringMat.color.setHex(ringColors[Math.floor(passerRnd() * ringColors.length)]);
        }
        if (passerRnd() < 0.45) {
          p.moon.visible = true;
          p.moonOrbit = p.size * (1.9 + passerRnd() * 0.9);
          p.moonPhase = passerRnd() * 6.28;
          p.moonSpeed = (0.35 + passerRnd() * 0.5) * (passerRnd() < 0.5 ? -1 : 1);
          p.moon.scale.setScalar(p.size * (0.13 + passerRnd() * 0.1));
          p.moon.position.set(Math.cos(p.moonPhase) * p.moonOrbit, 0, Math.sin(p.moonPhase) * p.moonOrbit * 0.6);
        }
      }
    }
    p.group.position.set(p.startX, p.startY, p.z);
  }

  return {
    passers,
    update(dt: number, time: number, compact: boolean) {
      if (time >= passerNextAt) {
        let idle = 0;
        for (const q of passers) if (!q.active) idle++;
        if (idle) {
          let pick = Math.floor(passerRnd() * idle);
          for (const q of passers) {
            if (!q.active && pick-- === 0) { spawnPasser(q, compact); break; }
          }
          passerNextAt = time + 4 + passerRnd() * 10;
        } else {
          passerNextAt = time + 2;
        }
      }
      for (const p of passers) {
        if (!p.active) continue;
        p.t += dt / p.dur;
        if (p.t >= 1) {
          p.active = false;
          p.group.visible = false;
          continue;
        }
        const t = p.t;
        p.group.position.set(
          p.startX + (p.endX - p.startX) * t,
          p.startY + (p.endY - p.startY) * t + p.arc * Math.sin(Math.PI * t),
          p.z,
        );
        if (p.kind === 'asteroid') {
          for (const r of p.rocks) {
            if (r.visible) {
              r.rotation.y += dt * p.spin * 0.6;
              r.rotation.x += dt * p.spin * 0.25;
            }
          }
        } else {
          p.planet.rotation.y += dt * p.spin;
          if (p.moon.visible) {
            p.moonPhase += dt * p.moonSpeed;
            p.moon.position.set(
              Math.cos(p.moonPhase) * p.moonOrbit,
              Math.sin(p.moonPhase) * p.moonOrbit * 0.34,
              Math.sin(p.moonPhase) * p.moonOrbit * 0.6,
            );
          }
        }
      }
    },
    dispose() {
      for (const p of passers) {
        p.planetMat.dispose();
        p.ringMat.dispose();
        p.tailMat.dispose();
        camera.remove(p.group);
      }
    },
  };
}

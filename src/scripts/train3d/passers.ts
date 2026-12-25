// ---------- occasional planets, asteroids and comets passing behind the train ----------
import * as THREE from 'three';
import {
  applyLook, asteroidGeometry, HALO, haloMaterial, planetMaterial, ringGeometry, ringMaterial,
  SUN, tailMaterial, type PlanetLook,
} from './celestial';
import { FOV } from './constants';
import { mulberry32 } from './math';

const ROCKS = 6;
const LOOKS: (PlanetLook & { ringChance: number })[] = [
  { kind: 'gas', palette: [0x8a5a34, 0xd2a06a, 0xf1dcb4, 0xc4683a], air: 0xffd9a0, airPower: 0.55, ringChance: 0.35 },
  { kind: 'gas', palette: [0x5b3f86, 0x9a78c0, 0xdcc6ee, 0xe39ab4], air: 0xc9a8ff, airPower: 0.6, ringChance: 0.8 },
  { kind: 'gas', palette: [0x1f5f86, 0x4fa6c2, 0xc3ecf0, 0x2f7fb8], air: 0x8fdcff, airPower: 0.65, ringChance: 0.5 },
  { kind: 'ocean', palette: [0x06264f, 0x2f6b3c, 0x9a8a58, 0x1f7f9c], air: 0x6fb4ff, airPower: 0.95, ringChance: 0 },
  { kind: 'rock', palette: [0x4a2016, 0x9c4a2c, 0xd99a68, 0xe8b890], air: 0xff9f70, airPower: 0.35, ringChance: 0 },
  { kind: 'ice', palette: [0x4f7ea6, 0xa9c9e2, 0xf2f8ff, 0xcfe6f7], air: 0xbfe4ff, airPower: 0.45, ringChance: 0.4 },
  { kind: 'lava', palette: [0x120c10, 0x3a2622, 0xff4a12, 0xffc04a], air: 0xff6a30, airPower: 0.4, ringChance: 0 },
];
const MOON: PlanetLook = { kind: 'rock', palette: [0x4d4c55, 0x85838c, 0xc9c6c8, 0xffffff], air: 0, airPower: 0 };

interface Passer {
  group: THREE.Group;
  /** Axial tilt shared by the globe and its ring. */
  tilt: THREE.Group;
  planetMat: THREE.ShaderMaterial;
  ring: THREE.Mesh;
  moon: THREE.Mesh;
  moonMat: THREE.ShaderMaterial;
  tail: THREE.Mesh;
  tailMat: THREE.ShaderMaterial;
  rocks: THREE.Mesh[];
  owned: THREE.Material[];
  active: boolean;
  kind: 'planet' | 'asteroid' | 'comet';
  startX: number; endX: number;
  startY: number; endY: number;
  arc: number;
  t: number;
  dur: number;
  z: number;
  spin: number;
  moonOrbit: number;
  moonPhase: number;
  moonSpeed: number;
}

export interface PasserSystem {
  update(dt: number, time: number, compact: boolean): void;
  dispose(): void;
}

export function createPasserSystem(camera: THREE.Camera): PasserSystem {
  const rnd = mulberry32((Math.random() * 2 ** 32) >>> 0); // a different sky on every visit
  const range = (min: number, max: number) => min + rnd() * (max - min);

  const sphere = new THREE.SphereGeometry(1, 64, 40);
  const ringGeo = ringGeometry();
  const tailGeo = new THREE.PlaneGeometry(1, 1);
  tailGeo.translate(0.42, 0, 0); // pivot on the comet's head
  const boulders = [3, 7, 12].map((seed) => asteroidGeometry(seed, 18));
  const rockMats = [0x9a938f, 0xa4785f, 0x7f8ba0].map((color) => new THREE.MeshStandardMaterial({
    color, vertexColors: true, roughness: 0.94, metalness: 0.05, envMapIntensity: 0.6,
  }));

  const passers: Passer[] = Array.from({ length: 3 }, () => {
    const group = new THREE.Group();
    group.visible = false;
    group.renderOrder = 2; // after the track's light, see track.ts
    camera.add(group);
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(geo, mat);
      parent.add(mesh);
      return mesh;
    };
    const tilt = new THREE.Group();
    group.add(tilt);
    const planetMat = planetMaterial();
    const haloMat = haloMaterial(planetMat);
    const ringMat = ringMaterial(planetMat);
    const moonMat = planetMaterial();
    const tailMat = tailMaterial();
    add(tilt, sphere, planetMat);
    add(tilt, sphere, haloMat).scale.setScalar(HALO);
    const ring = add(tilt, ringGeo, ringMat);
    const moon = add(group, sphere, moonMat);
    const tail = add(group, tailGeo, tailMat);
    const rocks = Array.from({ length: ROCKS }, () => add(group, boulders[0], rockMats[0]));
    return {
      group, tilt, planetMat, ring, moon, moonMat, tail, tailMat, rocks,
      owned: [planetMat, haloMat, ringMat, moonMat, tailMat],
      active: false, kind: 'planet', startX: 0, endX: 0, startY: 0, endY: 0, arc: 0,
      t: 0, dur: 18, z: -60, spin: 0.05, moonOrbit: 0, moonPhase: 0, moonSpeed: 0,
    };
  });
  let nextAt = 0.8 + rnd() * 2.5;

  function placeMoon(p: Passer) {
    p.moon.position.set(
      Math.cos(p.moonPhase) * p.moonOrbit,
      Math.sin(p.moonPhase) * p.moonOrbit * 0.3,
      Math.sin(p.moonPhase) * p.moonOrbit * 0.8,
    );
  }

  /** `px` converts CSS pixels to world units at the passer's depth. */
  function setupPlanet(p: Passer, px: number, compact: boolean) {
    const look = LOOKS[Math.floor(rnd() * LOOKS.length)];
    const size = px * (compact ? range(20, 50) : range(38, 108));
    applyLook(p.planetMat, look, range(1, 60));
    p.planetMat.uniforms.uSpin.value = rnd() * 6.28;
    p.spin = range(0.03, 0.08) * (rnd() < 0.5 ? -1 : 1);
    p.tilt.visible = true;
    p.tilt.scale.setScalar(size);
    p.tilt.rotation.set(range(0.12, 0.42), 0, range(-0.5, 0.5));
    const sunLocal = p.planetMat.uniforms.uSunLocal.value as THREE.Vector3;
    sunLocal.copy(SUN).applyQuaternion(p.tilt.quaternion.clone().invert());
    p.ring.visible = rnd() < look.ringChance;
    p.planetMat.uniforms.uRing.value = p.ring.visible ? 1 : 0;
    p.moon.visible = rnd() < 0.5;
    if (p.moon.visible) {
      applyLook(p.moonMat, MOON, range(1, 60));
      p.moon.scale.setScalar(size * range(0.1, 0.2));
      p.moonOrbit = size * range(2.6, 3.3);
      p.moonPhase = rnd() * 6.28;
      p.moonSpeed = range(0.12, 0.3) * (rnd() < 0.5 ? -1 : 1);
      placeMoon(p);
    }
  }

  /** A lead boulder with a loose escort of fragments. */
  function setupAsteroids(p: Passer, px: number, compact: boolean) {
    const base = px * (compact ? range(12, 26) : range(20, 48));
    const count = 2 + Math.floor(rnd() * (ROCKS - 1));
    const mat = rockMats[Math.floor(rnd() * rockMats.length)];
    p.spin = range(0.15, 0.45) * (rnd() < 0.5 ? -1 : 1);
    for (let i = 0; i < count; i++) {
      const rock = p.rocks[i];
      rock.visible = true;
      rock.geometry = boulders[Math.floor(rnd() * boulders.length)];
      rock.material = mat;
      rock.scale.setScalar(i === 0 ? base : base * (0.08 + rnd() ** 2 * 0.42));
      const ang = rnd() * 6.28;
      const spread = i === 0 ? 0 : base * range(1.7, 3.8);
      rock.position.set(Math.cos(ang) * spread, Math.sin(ang) * spread * 0.5, (rnd() - 0.5) * spread);
      rock.rotation.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28);
    }
  }

  function setupComet(p: Passer, px: number, compact: boolean) {
    p.dur = range(8, 14);
    p.arc = 0;
    p.spin = 0.6;
    const len = px * (compact ? range(190, 300) : range(360, 620));
    p.tail.visible = true;
    p.tail.scale.set(len, len * 0.42, 1);
    p.tail.rotation.z = Math.atan2(p.endY - p.startY, p.endX - p.startX) + Math.PI;
    p.tailMat.uniforms.uSeed.value = rnd() * 40;
    const nucleus = p.rocks[0];
    nucleus.visible = true;
    nucleus.geometry = boulders[0];
    nucleus.material = rockMats[2];
    nucleus.position.set(0, 0, 0);
    nucleus.scale.setScalar(len * 0.008);
  }

  function spawn(p: Passer, compact: boolean) {
    const tan = Math.tan((FOV * Math.PI) / 360);
    const height = Math.max(1, window.innerHeight);
    const depth = range(60, 95); // beyond the train, even when the camera pulls back
    const px = (2 * depth * tan) / height;
    const halfH = depth * tan;
    const halfW = px * window.innerWidth / 2;
    const roll = rnd();
    p.kind = roll < 0.5 ? 'planet' : roll < 0.82 ? 'asteroid' : 'comet';
    p.z = -depth;
    p.t = 0;
    p.dur = range(16, 34);
    // Wide enough for the largest ring, moon orbit or comet tail to clear the edge.
    const margin = px * (p.kind === 'comet' ? (compact ? 320 : 640) : p.kind === 'planet' ? (compact ? 175 : 370) : 200);
    const dir = rnd() < 0.5 ? 1 : -1;
    p.startX = -dir * (halfW + margin);
    p.endX = dir * (halfW + margin);
    // Cross the clear sky below the train, or above its roof during pans.
    // Compact framing keeps the free gap between the 3D window and the card.
    const sky = compact ? [0.43, 0.14, 0.09, 0.12] : [0.76, 0.14, 0.1, 0.14];
    const low = rnd() < 0.62;
    const endLow = rnd() < 0.3 ? !low : low;
    const lane = (isLow: boolean) =>
      (0.5 - (isLow ? sky[0] + rnd() * sky[1] : sky[2] + rnd() * sky[3])) * 2 * halfH;
    p.startY = lane(low);
    p.endY = lane(endLow);
    p.arc = (rnd() - 0.5) * 0.44 * halfH; // gentle curved path
    p.active = true;
    p.group.visible = true;
    for (const part of [p.tilt, p.moon, p.tail, ...p.rocks]) part.visible = false;
    if (p.kind === 'planet') setupPlanet(p, px, compact);
    else if (p.kind === 'asteroid') setupAsteroids(p, px, compact);
    else setupComet(p, px, compact);
    p.group.position.set(p.startX, p.startY, p.z);
  }

  return {
    update(dt, time, compact) {
      if (time >= nextAt) {
        const idle = passers.find((p) => !p.active);
        if (idle) spawn(idle, compact);
        nextAt = time + (idle ? range(4, 14) : 2);
      }
      for (const p of passers) {
        if (!p.active) continue;
        p.t += dt / p.dur;
        if (p.t >= 1) {
          p.active = false;
          p.group.visible = false;
          continue;
        }
        p.group.position.set(
          p.startX + (p.endX - p.startX) * p.t,
          p.startY + (p.endY - p.startY) * p.t + p.arc * Math.sin(Math.PI * p.t),
          p.z,
        );
        if (p.kind === 'planet') {
          p.planetMat.uniforms.uSpin.value += dt * p.spin;
          if (p.moon.visible) {
            p.moonPhase += dt * p.moonSpeed;
            placeMoon(p);
          }
          continue;
        }
        p.tailMat.uniforms.uTime.value = time;
        p.rocks.forEach((rock, i) => {
          if (!rock.visible) return;
          rock.rotation.y += dt * p.spin * (1 + i * 0.35);
          rock.rotation.x += dt * p.spin * 0.4;
        });
      }
    },
    dispose() {
      for (const p of passers) {
        for (const m of p.owned) m.dispose();
        camera.remove(p.group);
      }
      for (const g of [sphere, ringGeo, tailGeo, ...boulders]) g.dispose();
      for (const m of rockMats) m.dispose();
    },
  };
}

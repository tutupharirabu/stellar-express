// Sky train: a procedural Three.js scene with one lit window per birthday.
// Inspired by the Astral Express (dark streamlined coaches, brass trim, star
// emblems, steam engine) flying through a starry nebula. Every APOD photo sits
// in its own window; selecting a year pans the camera and zooms into it.
// Loaded lazily from app.ts only when results are shown on a WebGL-capable,
// motion-friendly device. Textures are fetched on demand near the active
// window and disposed once the camera moves on, keeping GPU memory small.
import * as THREE from 'three';
import { sized } from '../lib/apod';
import {
  AXLE_Y, BODY_DEPTH, BOILER_R, BOILER_Y, BOILER_Z, CAB_CX, CAB_LEN, COACH_GAP,
  COACH_LEN, COACH_PITCH, CROWN, DUST_TILE, EVICT_RADIUS, FOV, FRAME_H, FRAME_W,
  HOLE_H, HOLE_W, LOAD_RADIUS, LOCO_AXLE_Y, LOCO_WHEELS, MARGIN, PER_COACH,
  PHOTO_H, PHOTO_W, SPACING, TENDER_CX, TENDER_LEFT, TENDER_LEN, TENDER_RIGHT,
  WIN_Y, WHEEL_R,
} from './train3d/constants';
import { clamp01, easeInOutCubic, easeOutCubic, mulberry32 } from './train3d/math';
import {
  coachGeometry, cylX, cylZ, diamondGeometry, extrudeProfile, frameGeometry,
  instanced, layoutPositions, starGeometry, torusX, type Instance,
} from './train3d/geometry';
import {
  glowTexture, makeStarfield, nebulaTexture, placeholderTexture, planetTexture, railTexture,
} from './train3d/textures';
import { createPasserSystem } from './train3d/passers';

export type WindowStatus = 'loading' | 'ok' | 'missing' | 'error' | 'upcoming';

export interface WindowInfo {
  status: WindowStatus;
  src?: string;
  video?: boolean;
}

export interface SkyTrain {
  setWindows(years: number[]): void;
  setWindow(index: number, info: WindowInfo): void;
  focus(index: number, immediate?: boolean): void;
  resize(): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

interface Win {
  index: number;
  year: number;
  material: THREE.MeshBasicMaterial;
  mesh: THREE.Mesh;
  status: WindowStatus;
  src: string;
  tex: THREE.Texture | null;
  loading: boolean;
  token: number;
  dead: boolean;
}

interface Anim {
  t: number;
  dur: number;
  fx: number; fy: number; tx: number; ty: number;
  z0: number;
  outB: number;
  panA: number; panB: number;
  inA: number;
}

export function createSkyTrain(canvas: HTMLCanvasElement): SkyTrain | null {
  let renderer: THREE.WebGLRenderer;
  try {
    const coarse = matchMedia('(pointer: coarse)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
    renderer = new THREE.WebGLRenderer({
      canvas, antialias: dpr < 1.5, alpha: false, stencil: false, powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x04050e, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
  } catch {
    return null;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 600);
  scene.add(camera); // background passers live in camera space (sky layer)
  const stars = makeStarfield();
  scene.add(stars.group);

  const trainGroup = new THREE.Group();
  scene.add(trainGroup);

  // ---------- shared textures ----------
  const glowTex = glowTexture();
  const placeholderTex = placeholderTexture();
  placeholderTex.anisotropy = 2;
  const nebulaTex = nebulaTexture();
  const railTex = railTexture();
  const planetTextures = [
    planetTexture(['#d59b58', '#f0c98b', '#9c6238', '#e8b673', '#7a4b2c'], 11), // amber gas giant
    planetTexture(['#2c7d9b', '#6fc4d4', '#1b4f73', '#b9e6ea', '#163a58'], 23), // teal ocean world
    planetTexture(['#6b4a8f', '#a981c4', '#3c2c63', '#d0b5e6', '#2a2048'], 37), // violet dusk world
    planetTexture(['#a04b32', '#d98a5e', '#5c2a1f', '#f0b088', '#3d1a14'], 53), // rust rocky world
    planetTexture(['#c9d8e8', '#f3f8ff', '#8ea4bc', '#dce8f5', '#64788f'], 67), // pale ice world (also comets)
    planetTexture(['#2f8a63', '#76cf9a', '#1b5743', '#b8efcc', '#103a2c'], 79), // emerald world
  ];
  scene.background = nebulaTex;

  let placeholder = placeholderTex;

  // ---------- materials ----------
  const M = {
    body: new THREE.MeshStandardMaterial({ color: 0x16233f, roughness: 0.4, metalness: 0.4 }),
    bodyDark: new THREE.MeshStandardMaterial({ color: 0x0c1424, roughness: 0.52, metalness: 0.3 }),
    door: new THREE.MeshStandardMaterial({ color: 0x1d2c4e, roughness: 0.42, metalness: 0.38 }),
    vent: new THREE.MeshStandardMaterial({ color: 0x0c1424, roughness: 0.5, metalness: 0.4 }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xdaa94e, roughness: 0.3, metalness: 0.55, emissive: 0x2e1f07, emissiveIntensity: 0.55,
    }),
    goldDim: new THREE.MeshStandardMaterial({
      color: 0x8f7238, roughness: 0.42, metalness: 0.5, emissive: 0x1d1304, emissiveIntensity: 0.45,
    }),
    steel: new THREE.MeshStandardMaterial({ color: 0x36435e, roughness: 0.4, metalness: 0.5 }),
    darkGlass: new THREE.MeshStandardMaterial({
      color: 0x0a1526, roughness: 0.16, metalness: 0.55, emissive: 0x0a1628, emissiveIntensity: 0.5,
    }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x060a12, roughness: 0.92, metalness: 0.08 }),
    loco: new THREE.MeshStandardMaterial({ color: 0x0d1320, roughness: 0.34, metalness: 0.55 }),
    silver: new THREE.MeshStandardMaterial({ color: 0x8b93a6, roughness: 0.32, metalness: 0.65 }),
    rock: new THREE.MeshStandardMaterial({
      color: 0x5c5764, roughness: 0.92, metalness: 0.15, flatShading: true,
      emissive: 0x15131e, emissiveIntensity: 0.35,
    }),
    rockWarm: new THREE.MeshStandardMaterial({
      color: 0x6e564c, roughness: 0.94, metalness: 0.1, flatShading: true,
      emissive: 0x1b1310, emissiveIntensity: 0.32,
    }),
    rockIce: new THREE.MeshStandardMaterial({
      color: 0x7d8aa0, roughness: 0.72, metalness: 0.22, flatShading: true,
      emissive: 0x121722, emissiveIntensity: 0.4,
    }),
    moon: new THREE.MeshStandardMaterial({
      color: 0xb9c4d8, roughness: 0.88, metalness: 0.05,
      emissive: 0x141824, emissiveIntensity: 0.35,
    }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xfff2d2, toneMapped: false }),
  };

  // ---------- shared geometries ----------
  const G = {
    box: new THREE.BoxGeometry(1, 1, 1),
    plane: new THREE.PlaneGeometry(1, 1),
    coach: coachGeometry(COACH_LEN),
    tender: coachGeometry(TENDER_LEN),
    cab: coachGeometry(CAB_LEN),
    frame: frameGeometry(FRAME_W, FRAME_H, HOLE_W, HOLE_H, 0.16, 0.085, 0.05, 0.018),
    doorFrame: frameGeometry(0.74, 1.92, 0.69, 1.87, 0.085, 0.055, 0.028, 0.015),
    doorWin: frameGeometry(0.48, 0.66, 0.40, 0.58, 0.07, 0.04, 0.018, 0.04),
    cabWin: frameGeometry(0.56, 0.68, 0.44, 0.56, 0.08, 0.045, 0.025, 0.018),
    star: starGeometry(0.17, 0.058, 0.02),
    diamond: diamondGeometry(0.26, 0.05, 0.014),
    wheel: cylZ(WHEEL_R, WHEEL_R, 0.12, 22),
    hub: cylZ(0.095, 0.095, 0.16, 14),
    locoRim: new THREE.TorusGeometry(0.455, 0.045, 10, 30),
    locoDisc: cylZ(0.43, 0.43, 0.08, 28),
    locoSpoke: new THREE.BoxGeometry(0.84, 0.06, 0.05),
    locoHub: cylZ(0.1, 0.1, 0.17, 16),
    locoPin: cylZ(0.045, 0.045, 0.12, 12),
    // Streamlined black locomotive: boiler drum, silver band, pipes, hood,
    // pointed pilot and side skirt.
    boiler: cylX(BOILER_R, BOILER_R, 2.35, 28),
    locoDrum: cylX(0.82, 0.82, 0.42, 28),
    locoFace: cylX(0.7, 0.7, 0.1, 26),
    silverBand: cylX(0.8, 0.8, 0.34, 28),
    band: torusX(0.79, 0.03, 8, 32),
    ringBig: torusX(0.81, 0.042, 8, 32),
    frontRing: torusX(0.6, 0.035, 8, 28),
    frontRing2: torusX(0.32, 0.028, 8, 24),
    frontHub: cylX(0.15, 0.15, 0.12, 16),
    pipe: cylX(0.05, 0.05, 2.45, 12),
    pipeLower: cylX(0.04, 0.04, 2.0, 12),
    pipeV: new THREE.CylinderGeometry(0.04, 0.04, 0.24, 10),
    pipeJoint: new THREE.SphereGeometry(0.08, 10, 8),
    plaque: frameGeometry(0.42, 0.2, 0.34, 0.12, 0.07, 0.04, 0.015, 0),
    hood: extrudeProfile([
      [-4.5, 1.02], [-4.72, 1.4], [-5.28, 1.6], [-6.25, 1.52], [-7.72, 1.22],
      [-6.95, 1.13], [-5.8, 1.14], [-4.9, 0.99],
    ], 1.25, BOILER_Z, true),
    pilot: extrudeProfile([
      [-7.98, -0.62], [-6.66, -0.28], [-6.86, -1.02], [-7.5, -0.86],
    ], 1.34, BOILER_Z, true),
    skirt: extrudeProfile([
      [-7.12, -0.38], [-4.42, -0.38], [-4.42, -0.98], [-4.98, -1.1], [-6.55, -1.1], [-7.22, -0.72],
    ], 0.07, 0.005),
    lamp: new THREE.SphereGeometry(0.12, 12, 10),
    lampRing: torusX(0.125, 0.028, 8, 18),
    coal: new THREE.SphereGeometry(0.7, 12, 9),
    planet: new THREE.SphereGeometry(1, 26, 18),
    planetRing: new THREE.TorusGeometry(1, 0.032, 6, 48),
    moon: new THREE.SphereGeometry(1, 14, 10),
    rock: new THREE.IcosahedronGeometry(1, 1),
    rock2: new THREE.DodecahedronGeometry(1, 0),
    rock3: new THREE.OctahedronGeometry(1, 1),
  };
  const ownedGeo = [
    G.box, G.plane, G.coach, G.tender, G.cab, G.frame, G.doorFrame, G.doorWin, G.cabWin,
    G.star, G.diamond, G.wheel, G.hub, G.locoRim, G.locoDisc, G.locoSpoke, G.locoHub, G.locoPin,
    G.boiler, G.locoDrum, G.locoFace, G.silverBand, G.band, G.ringBig, G.frontRing, G.frontRing2,
    G.frontHub, G.pipe, G.pipeLower, G.pipeV, G.pipeJoint, G.plaque, G.hood, G.pilot, G.skirt,
    G.lamp, G.lampRing, G.coal, G.planet, G.planetRing, G.moon, G.rock, G.rock2, G.rock3,
  ];
  const ownedMat = Object.values(M);
  let extraMats: THREE.Material[] = [];

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight(0xa9c0ff, 0x1a1126, 1.15));
  const key = new THREE.DirectionalLight(0xfff1d8, 2.6);
  key.position.set(-5, 9, 12);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7fa2ff, 1.5);
  rim.position.set(8, 3, -8);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0x8fb0ff, 0.8);
  fill.position.set(7, 4, 11);
  scene.add(fill);
  const warmLight = new THREE.PointLight(0xffc46b, 26, 9, 2);
  scene.add(warmLight);

  // Active-window halo behind the photo (and around the frame).
  const glowMat = new THREE.MeshBasicMaterial({
    map: glowTex, color: 0xffd78f, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const glow = new THREE.Mesh(G.plane, glowMat);
  glow.scale.set(FRAME_W * 1.8, FRAME_H * 1.8, 1);
  glow.visible = false;
  scene.add(glow);

  // Distant bright star flare, screen-anchored via placeFlare().
  const flareMat = new THREE.SpriteMaterial({
    map: glowTex, color: 0xbcd6ff, transparent: true, opacity: 0.6,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const flare = new THREE.Sprite(flareMat);
  scene.add(flare);

  // ---------- luminous star-rail + stardust under the train ----------
  // Three seamless tiles follow the active carriage so the trail never ends.
  const railGeo = new THREE.PlaneGeometry(DUST_TILE, 2.5, 1, 1);
  railGeo.rotateX(-Math.PI / 2);
  const railMat = new THREE.MeshBasicMaterial({
    map: railTex, color: 0xffd98f, transparent: true, opacity: 0.86,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const railA = new THREE.Mesh(railGeo, railMat);
  const railB = new THREE.Mesh(railGeo, railMat);
  const railC = new THREE.Mesh(railGeo, railMat);
  for (const r of [railA, railB, railC]) {
    r.position.set(0, -1.98, -0.35);
    r.frustumCulled = false;
    scene.add(r);
  }

  const dustGeo = new THREE.BufferGeometry();
  {
    const rnd = mulberry32(19950616);
    const count = 470;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rnd() * DUST_TILE;
      pos[i * 3 + 1] = -1.94 - rnd() * rnd() * 0.7;
      pos[i * 3 + 2] = -1.0 + (rnd() - 0.35) * 2.7;
      const warm = rnd() < 0.4;
      const b = 0.4 + rnd() * 0.55;
      if (warm) { col[i * 3] = b; col[i * 3 + 1] = b * 0.8; col[i * 3 + 2] = b * 0.45; }
      else { col[i * 3] = b * 0.65; col[i * 3 + 1] = b * 0.8; col[i * 3 + 2] = b; }
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const dustMat = new THREE.PointsMaterial({
    map: glowTex, size: 0.18, sizeAttenuation: true, vertexColors: true, transparent: true,
    opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const dustA = new THREE.Points(dustGeo, dustMat);
  const dustB = new THREE.Points(dustGeo, dustMat);
  const dustC = new THREE.Points(dustGeo, dustMat);
  dustA.frustumCulled = false;
  dustB.frustumCulled = false;
  dustC.frustumCulled = false;
  scene.add(dustA, dustB, dustC);

  // Bigger glinting star sparks drifting along the rail.
  const sparkGeo = new THREE.BufferGeometry();
  {
    const rnd = mulberry32(424242);
    const count = 44;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rnd() * DUST_TILE;
      pos[i * 3 + 1] = -1.86 - rnd() * 0.45;
      pos[i * 3 + 2] = -1.3 + rnd() * 2.2;
      const warm = rnd() < 0.5;
      const b = 0.75 + rnd() * 0.25;
      if (warm) { col[i * 3] = b; col[i * 3 + 1] = b * 0.84; col[i * 3 + 2] = b * 0.55; }
      else { col[i * 3] = b * 0.82; col[i * 3 + 1] = b * 0.9; col[i * 3 + 2] = b; }
    }
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sparkGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const sparkMat = new THREE.PointsMaterial({
    map: glowTex, size: 0.46, sizeAttenuation: true, vertexColors: true, transparent: true,
    opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const sparkA = new THREE.Points(sparkGeo, sparkMat);
  const sparkB = new THREE.Points(sparkGeo, sparkMat);
  const sparkC = new THREE.Points(sparkGeo, sparkMat);
  for (const s of [sparkA, sparkB, sparkC]) {
    s.frustumCulled = false;
    scene.add(s);
  }

  // ---------- occasional planets / asteroids passing behind the train ----------
  const passers = createPasserSystem({ camera, planetTextures, G, M, glowTex });

  // ---------- mutable scene state ----------
  let windows: Win[] = [];
  let xs: number[] = [];
  let active = 0;
  let activeX = 0;
  let visible = false;
  let running = false;
  let rafId = 0;
  let lastT = 0;
  let time = 0;
  let inflight = 0;
  let tokenSeq = 0;
  let introPending = false;
  let anim: Anim | null = null;
  let locoWheels: THREE.Group[] = [];
  let locoRod: THREE.Mesh | null = null;
  let lampGlows: THREE.Sprite[] = [];

  // camera framing
  let compact = false;
  let landscapePhone = false;
  let camDist = 12;
  let visibleW = 12;
  let visibleH = 8;
  let yaw = 0.2;
  let pitch = 0.12;
  let shiftX = 1;
  let shiftY = -0.3;
  let overviewMul = 2;
  let lookTX = 0;
  let lookTY = WIN_Y;
  const cam = { lookX: 0, lookY: WIN_Y, zoom: 0 };

  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = motionQuery.matches;
  const onMotionChange = (e: MediaQueryListEvent) => {
    reduce = e.matches;
    if (reduce) finishAnim();
  };
  motionQuery.addEventListener?.('change', onMotionChange);

  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');

  function computeFraming() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const aspect = Math.max(0.25, w / h);
    landscapePhone = w >= 600 && h <= 520;
    compact = w <= 820 && !landscapePhone;
    const tan = Math.tan((FOV * Math.PI) / 360);
    const frac = compact ? 0.56 : 0.3;
    const widthDist = FRAME_W / (frac * 2 * tan * aspect);
    const heightDist = 4.6 / (2 * tan);
    camDist = Math.max(widthDist, heightDist, 3.4);
    visibleH = 2 * camDist * tan;
    visibleW = visibleH * aspect;
    if (compact) {
      shiftX = 0;
      shiftY = -0.19 * visibleH;
      yaw = 0.2;
      pitch = 0.24;
      overviewMul = 2.0;
    } else if (landscapePhone) {
      shiftX = 0.11 * visibleW;
      shiftY = -0.02 * visibleH;
      yaw = 0.28;
      pitch = 0.28;
      overviewMul = 2.3;
    } else {
      shiftX = 0.115 * visibleW;
      shiftY = -0.05 * visibleH;
      yaw = 0.34;
      pitch = 0.28;
      overviewMul = 2.6;
    }
    camera.aspect = aspect;
    camera.fov = FOV;
    camera.updateProjectionMatrix();
  }

  function setTarget() {
    if (!xs.length) {
      lookTX = 0;
      lookTY = WIN_Y;
      return;
    }
    const i = Math.max(0, Math.min(active, xs.length - 1));
    lookTX = xs[i] - shiftX;
    lookTY = WIN_Y + shiftY;
  }

  function paintWindow(win: Win) {
    win.material.color.setHex(win.index === active ? 0xffffff : 0x8f96ab);
  }

  function updateActiveVisuals() {
    for (const w of windows) paintWindow(w);
    glow.visible = windows.length > 0;
    warmLight.visible = windows.length > 0;
    if (!windows.length) return;
    const i = Math.max(0, Math.min(active, xs.length - 1));
    activeX = xs[i];
    glow.position.set(activeX, WIN_Y, 0.007);
    warmLight.position.set(activeX, WIN_Y + 0.3, 2.3);
  }

  function applyCamera() {
    const zMul = 1 + (overviewMul - 1) * cam.zoom;
    const D = camDist * zMul;
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    camera.position.set(
      cam.lookX - Math.sin(yaw) * cp * D,
      cam.lookY + sp * D,
      Math.cos(yaw) * cp * D,
    );
    camera.lookAt(cam.lookX, cam.lookY, 0);
  }

  function placeFlare() {
    const s = visibleW * (compact ? 0.9 : 0.8);
    if (compact) flare.position.set(cam.lookX + visibleW * 0.85, cam.lookY + visibleH * 0.27, -24);
    else flare.position.set(cam.lookX + visibleW * 1.1, cam.lookY - visibleH * 0.75, -24);
    flare.scale.setScalar(s);
  }

  // ---------- train construction ----------
  function clearTrain() {
    for (const w of windows) {
      w.dead = true;
      w.token++;
      if (w.tex) { w.tex.dispose(); w.tex = null; }
      w.material.dispose();
    }
    windows = [];
    xs = [];
    locoWheels = [];
    locoRod = null;
    lampGlows = [];
    for (const m of extraMats) m.dispose();
    extraMats = [];
    trainGroup.clear();
    glow.visible = false;
    warmLight.visible = false;
    activeX = 0;
  }

  function buildTrain(years: number[]) {
    clearTrain();
    anim = null;
    introPending = true;
    active = 0;
    const n = years.length;
    if (!n) return;
    const { xs: positions, coaches } = layoutPositions(n);
    xs = positions;
    const addAt = (
      geo: THREE.BufferGeometry, mat: THREE.Material,
      x: number, y: number, z: number,
      sx = 1, sy = 1, sz = 1,
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      trainGroup.add(m);
      return m;
    };

    const bodies: Instance[] = [];
    const trimGold: Instance[] = [];
    const trimDim: Instance[] = [];
    const diamonds: Instance[] = [];
    const starsList: Instance[] = [];
    const doorSlabs: Instance[] = [];
    const doorFrames: Instance[] = [];
    const doorWinFrames: Instance[] = [];
    const cabFrames: Instance[] = [];
    const glassPlanes: Instance[] = [];
    const vents: Instance[] = [];
    const rubber: Instance[] = [];
    const under: Instance[] = [];
    const wheels: Instance[] = [];
    const hubs: Instance[] = [];

    // Passenger coaches + locomotive are all instanced and share materials.
    for (let c = 0; c < coaches; c++) {
      const left = c * COACH_PITCH;
      const center = left + COACH_LEN / 2;
      bodies.push({ x: center, y: 0, z: 0 });

      trimGold.push(
        { x: center, y: 1.17, z: 0.012, sx: COACH_LEN - 0.5, sy: 0.022, sz: 0.024 },
        { x: center, y: -0.84, z: 0.014, sx: COACH_LEN - 0.34, sy: 0.026, sz: 0.028 },
      );
      trimDim.push(
        { x: center, y: 1.11, z: 0.011, sx: COACH_LEN - 0.62, sy: 0.011, sz: 0.02 },
        { x: center, y: -0.78, z: 0.012, sx: COACH_LEN - 0.5, sy: 0.011, sz: 0.02 },
        { x: center, y: -1.06, z: 0.011, sx: COACH_LEN - 0.18, sy: 0.018, sz: 0.02 },
      );

      // Compass emblems on the pillars between windows.
      for (let s = 0; s < PER_COACH - 1; s++) {
        const gx = left + MARGIN + FRAME_W / 2 + (s + 0.5) * SPACING;
        trimGold.push({ x: gx, y: -0.14, z: 0.014, sx: 0.018, sy: 1.16, sz: 0.02 });
        diamonds.push({ x: gx, y: 0.68, z: 0.012, sx: 0.42, sy: 0.42 });
        starsList.push({ x: gx, y: 0.68, z: 0.026, sx: 0.42, sy: 0.42 });
      }
      // Window sills.
      for (let s = 0; s < PER_COACH; s++) {
        const wx = left + MARGIN + FRAME_W / 2 + s * SPACING;
        trimDim.push({ x: wx, y: WIN_Y - FRAME_H / 2 - 0.035, z: 0.02, sx: FRAME_W + 0.12, sy: 0.024, sz: 0.045 });
      }

      // Doors at both ends of the coach.
      for (const side of [0, 1]) {
        // Centred in the end margin: equal gap to the coach end and the first window.
        const dx = side === 0 ? left + MARGIN / 2 : left + COACH_LEN - MARGIN / 2;
        doorSlabs.push({ x: dx, y: 0.05, z: 0.013, sx: 0.72, sy: 1.88, sz: 0.026 });
        doorFrames.push({ x: dx, y: 0.05, z: 0 });
        doorWinFrames.push({ x: dx, y: 0.42, z: 0 });
        glassPlanes.push({ x: dx, y: 0.42, z: 0.05, sx: 0.44, sy: 0.62, sz: 1 });
        trimGold.push(
          { x: dx + (side === 0 ? 0.255 : -0.255), y: -0.06, z: 0.038, sx: 0.045, sy: 0.22, sz: 0.03 },
          { x: dx, y: -1.17, z: 0.07, sx: 0.64, sy: 0.04, sz: 0.2 },
        );
      }

      // Roof vents.
      vents.push(
        { x: left + COACH_LEN * 0.3, y: CROWN + 0.075, z: -BODY_DEPTH / 2, sx: 0.86, sy: 0.16, sz: 0.6 },
        { x: left + COACH_LEN * 0.7, y: CROWN + 0.075, z: -BODY_DEPTH / 2, sx: 0.86, sy: 0.16, sz: 0.6 },
      );

      // Underframe, bogies and wheels.
      under.push({ x: center, y: -1.27, z: -0.55, sx: COACH_LEN - 3.3, sy: 0.22, sz: 0.9 });
      for (const bx of [left + 2.3, left + COACH_LEN - 2.3]) {
        under.push({ x: bx, y: -1.36, z: -0.28, sx: 2.1, sy: 0.26, sz: 0.42 });
        for (const ax of [-0.72, 0.72]) {
          wheels.push({ x: bx + ax, y: AXLE_Y, z: -0.08 });
          hubs.push({ x: bx + ax, y: AXLE_Y, z: 0.005 });
        }
      }

      // Bellows gangway to the next coach.
      if (c < coaches - 1) {
        const gx = left + COACH_LEN + COACH_GAP / 2;
        rubber.push({ x: gx, y: 0.04, z: -BODY_DEPTH / 2, sx: COACH_GAP + 0.06, sy: 2.24, sz: BODY_DEPTH * 0.8 });
        for (const off of [-0.28, 0, 0.28]) {
          rubber.push({ x: gx + off, y: 0.04, z: -BODY_DEPTH / 2, sx: 0.12, sy: 2.28, sz: BODY_DEPTH * 0.84 });
        }
        under.push({ x: gx, y: -1.18, z: -0.6, sx: COACH_GAP, sy: 0.1, sz: 0.22 });
        trimDim.push({ x: gx, y: -1.18, z: -0.45, sx: COACH_GAP * 0.6, sy: 0.07, sz: 0.08 });
      }
    }

    // ----- Tender -----
    trimGold.push(
      { x: TENDER_CX, y: 1.17, z: 0.012, sx: TENDER_LEN - 0.3, sy: 0.022, sz: 0.024 },
      { x: TENDER_CX, y: -0.84, z: 0.014, sx: TENDER_LEN - 0.24, sy: 0.026, sz: 0.028 },
      { x: TENDER_CX, y: -0.14, z: 0.014, sx: 0.018, sy: 1.16, sz: 0.02 },
    );
    trimDim.push(
      { x: TENDER_CX, y: 1.11, z: 0.011, sx: TENDER_LEN - 0.42, sy: 0.011, sz: 0.02 },
      { x: TENDER_CX, y: -0.78, z: 0.012, sx: TENDER_LEN - 0.36, sy: 0.011, sz: 0.02 },
      { x: TENDER_CX, y: -1.06, z: 0.011, sx: TENDER_LEN - 0.16, sy: 0.018, sz: 0.02 },
    );
    diamonds.push({ x: TENDER_CX, y: 0.68, z: 0.012 });
    starsList.push({ x: TENDER_CX, y: 0.68, z: 0.026 });
    under.push({ x: TENDER_CX, y: -1.27, z: -0.55, sx: 1.85, sy: 0.22, sz: 0.9 });
    for (const bx of [-2.42, -1.12]) {
      under.push({ x: bx, y: -1.36, z: -0.28, sx: 0.95, sy: 0.26, sz: 0.42 });
      wheels.push({ x: bx, y: AXLE_Y, z: -0.08 });
      hubs.push({ x: bx, y: AXLE_Y, z: 0.005 });
    }
    rubber.push(
      { x: TENDER_RIGHT + 0.275, y: 0.04, z: -BODY_DEPTH / 2, sx: 0.6, sy: 2.2, sz: BODY_DEPTH * 0.78 },
      { x: TENDER_LEFT - 0.225, y: 0.16, z: BOILER_Z, sx: 0.5, sy: 1.9, sz: 1.15 },
      { x: TENDER_RIGHT + 0.275, y: -1.18, z: -0.6, sx: 0.55, sy: 0.1, sz: 0.22 },
    );

    // ----- Locomotive: streamlined black express engine (brass pipes,
    // silver boiler band, pointed pilot, twin headlamps) -----
    cabFrames.push({ x: CAB_CX, y: 0.58, z: 0 });
    glassPlanes.push({ x: CAB_CX, y: 0.58, z: 0.04, sx: 0.48, sy: 0.6, sz: 1 });
    trimGold.push(
      { x: CAB_CX, y: 1.17, z: 0.012, sx: CAB_LEN - 0.16, sy: 0.022, sz: 0.024 },
      { x: CAB_CX, y: -0.84, z: 0.014, sx: CAB_LEN - 0.12, sy: 0.026, sz: 0.028 },
      { x: CAB_CX, y: -0.3, z: 0.012, sx: 0.03, sy: 0.56, sz: 0.02 },
    );

    // Boiler barrel, front drum and concentric gold rings on the nose.
    addAt(G.boiler, M.loco, -5.575, BOILER_Y, BOILER_Z);
    addAt(G.locoDrum, M.loco, -6.96, BOILER_Y, BOILER_Z);
    addAt(G.ringBig, M.gold, -7.13, BOILER_Y, BOILER_Z);
    addAt(G.ringBig, M.gold, -6.77, BOILER_Y, BOILER_Z);
    addAt(G.locoFace, M.loco, -7.17, BOILER_Y, BOILER_Z);
    addAt(G.frontRing, M.gold, -7.225, BOILER_Y, BOILER_Z);
    addAt(G.frontRing2, M.goldDim, -7.235, BOILER_Y, BOILER_Z);
    addAt(G.frontHub, M.gold, -7.26, BOILER_Y, BOILER_Z);
    // Silver collar + dark seams.
    addAt(G.silverBand, M.silver, -5.78, BOILER_Y, BOILER_Z);
    addAt(G.band, M.gold, -5.96, BOILER_Y, BOILER_Z);
    addAt(G.band, M.gold, -5.6, BOILER_Y, BOILER_Z);
    addAt(G.band, M.goldDim, -6.45, BOILER_Y, BOILER_Z);
    addAt(G.band, M.goldDim, -5.2, BOILER_Y, BOILER_Z);
    // Small bell on the hood crest and an outlined builder's plaque.
    addAt(G.lamp, M.gold, -4.98, 1.62, BOILER_Z, 0.8, 1, 0.8);
    addAt(G.plaque, M.gold, -5.2, 0.68, 0.02);

    // Hood, pointed pilot and side skirt (profiles already in world coords).
    addAt(G.hood, M.loco, 0, 0, 0);
    addAt(G.pilot, M.loco, 0, 0, 0);
    addAt(G.skirt, M.loco, 0, 0, 0);
    // Gold edge trim on the near faces of hood/pilot/skirt.
    const crest = addAt(G.box, M.gold, -4.985, 1.51, -0.095, 0.58, 0.045, 0.035);
    crest.rotation.z = -0.327;
    const prow = addAt(G.box, M.gold, -6.98, 1.4, -0.095, 1.46, 0.045, 0.035);
    prow.rotation.z = 0.208;
    const prowUnder = addAt(G.box, M.goldDim, -7.31, 1.185, -0.095, 0.83, 0.03, 0.03);
    prowUnder.rotation.z = -0.085;
    const pilotEdge = addAt(G.box, M.gold, -7.32, -0.45, -0.048, 1.36, 0.038, 0.035);
    pilotEdge.rotation.z = 0.252;
    const pilotLow = addAt(G.box, M.goldDim, -7.74, -0.74, -0.048, 0.54, 0.03, 0.03);
    pilotLow.rotation.z = -0.464;
    addAt(G.box, M.gold, -5.77, -0.375, 0.045, 2.68, 0.035, 0.03);

    // Brass pipework along the visible flank.
    addAt(G.pipe, M.gold, -5.7, -0.27, 0.06);
    addAt(G.pipeLower, M.gold, -5.9, -0.47, 0.065);
    for (const vx of [-6.7, -5.4, -4.65]) addAt(G.pipeV, M.gold, vx, -0.37, 0.06);
    for (const [jx, jy] of [[-6.92, -0.27], [-5.4, -0.27], [-4.55, -0.27], [-6.9, -0.47], [-4.92, -0.47]] as const) {
      addAt(G.pipeJoint, M.gold, jx, jy, 0.06);
    }
    addAt(G.pipeV, M.gold, -6.92, -0.09, 0.055, 1, 1.5, 1);
    addAt(G.pipeJoint, M.gold, -6.92, 0.09, 0.055);

    // Twin headlamps with gold mounts + glow, plus side marker lights.
    for (const lz of [-0.33, -1.15]) {
      addAt(G.box, M.gold, -7.24, 0.98, lz, 0.26, 0.035, 0.035);
      addAt(G.lampRing, M.gold, -7.27, 0.98, lz);
      addAt(G.lamp, M.lamp, -7.36, 0.98, lz, 0.82, 0.82, 0.82);
      const mat = new THREE.SpriteMaterial({
        map: glowTex, color: 0xfff1d0, transparent: true, opacity: 0.65,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      });
      extraMats.push(mat);
      const glowSprite = new THREE.Sprite(mat);
      glowSprite.position.set(-7.4, 0.98, lz + 0.1);
      glowSprite.scale.setScalar(1.55);
      trainGroup.add(glowSprite);
      lampGlows.push(glowSprite);
    }
    addAt(G.lamp, M.lamp, -7.28, 1.2, BOILER_Z, 0.5, 0.5, 0.5);
    addAt(G.lamp, M.lamp, -6.87, -0.27, 0.115, 0.32, 0.32, 0.32);
    addAt(G.lamp, M.lamp, -6.52, -0.47, 0.11, 0.3, 0.3, 0.3);
    addAt(G.lamp, M.lamp, -6.07, -0.47, 0.11, 0.28, 0.28, 0.28);

    // Dark spoked drive wheels tucked behind the skirt.
    for (const wx of LOCO_WHEELS) {
      const g = new THREE.Group();
      g.position.set(wx, LOCO_AXLE_Y, -0.1);
      const rim = new THREE.Mesh(G.locoRim, M.goldDim);
      rim.position.z = 0.055;
      g.add(rim);
      g.add(new THREE.Mesh(G.locoDisc, M.bodyDark));
      for (let s = 0; s < 3; s++) {
        const sp = new THREE.Mesh(G.locoSpoke, M.gold);
        sp.position.z = 0.05;
        sp.rotation.z = (s * Math.PI) / 3;
        g.add(sp);
      }
      const hub = new THREE.Mesh(G.locoHub, M.gold);
      hub.position.z = 0.075;
      g.add(hub);
      const pin = new THREE.Mesh(G.locoPin, M.gold);
      pin.position.set(0.26, 0, 0.085);
      g.add(pin);
      trainGroup.add(g);
      locoWheels.push(g);
    }
    // Coupling rod rides on the crank pins.
    locoRod = addAt(G.box, M.gold, -5.6, LOCO_AXLE_Y, -0.015, 2.6, 0.075, 0.05);

    // Tender coal mound.
    addAt(G.coal, M.bodyDark, TENDER_CX + 0.12, CROWN + 0.1, BOILER_Z, 1.3, 0.36, 0.8);
    vents.push({ x: TENDER_CX, y: CROWN + 0.075, z: -BODY_DEPTH / 2, sx: 0.74, sy: 0.14, sz: 0.5 });

    // ----- instanced meshes -----
    const addInst = (geo: THREE.BufferGeometry, mat: THREE.Material, list: Instance[]) => {
      if (list.length) trainGroup.add(instanced(geo, mat, list));
    };
    addInst(G.coach, M.body, bodies);
    // Tender + cab shells (single meshes).
    const tenderMesh = new THREE.Mesh(G.tender, M.body);
    tenderMesh.position.x = TENDER_CX;
    trainGroup.add(tenderMesh);
    const cabMesh = new THREE.Mesh(G.cab, M.body);
    cabMesh.position.x = CAB_CX;
    trainGroup.add(cabMesh);

    addInst(G.box, M.gold, trimGold);
    addInst(G.box, M.goldDim, trimDim);
    addInst(G.diamond, M.gold, diamonds);
    addInst(G.star, M.gold, starsList);
    addInst(G.box, M.door, doorSlabs);
    addInst(G.doorFrame, M.gold, doorFrames);
    addInst(G.doorWin, M.gold, doorWinFrames);
    addInst(G.cabWin, M.gold, cabFrames);
    addInst(G.plane, M.darkGlass, glassPlanes);
    addInst(G.box, M.vent, vents);
    addInst(G.box, M.rubber, rubber);
    addInst(G.box, M.bodyDark, under);
    addInst(G.wheel, M.steel, wheels);
    addInst(G.hub, M.gold, hubs);

    // Window frames for every bay of every coach, including the trailing bays
    // of the last coach that have no year yet; those keep plain glass.
    const totalSlots = coaches * PER_COACH;
    const frames: Instance[] = [];
    const emptyGlass: Instance[] = [];
    for (let s = 0; s < totalSlots; s++) {
      const gx = Math.floor(s / PER_COACH) * COACH_PITCH + MARGIN + FRAME_W / 2 + (s % PER_COACH) * SPACING;
      frames.push({ x: gx, y: WIN_Y, z: 0 });
      if (s >= n) emptyGlass.push({ x: gx, y: WIN_Y, z: 0.036, sx: PHOTO_W, sy: PHOTO_H, sz: 1 });
    }
    addInst(G.frame, M.gold, frames);
    if (emptyGlass.length) {
      const emptyMat = new THREE.MeshBasicMaterial({ map: placeholderTex, color: 0x9aa2b8, toneMapped: false });
      extraMats.push(emptyMat);
      addInst(G.plane, emptyMat, emptyGlass);
    }

    // Photo planes: one per birthday window.
    windows = years.map((year, index) => {
      const material = new THREE.MeshBasicMaterial({ map: placeholder, toneMapped: false });
      const mesh = new THREE.Mesh(G.plane, material);
      mesh.scale.set(PHOTO_W, PHOTO_H, 1);
      mesh.position.set(xs[index], WIN_Y, 0.036);
      trainGroup.add(mesh);
      return {
        index, year, material, mesh, status: 'loading', src: '', tex: null,
        loading: false, token: tokenSeq++, dead: false,
      };
    });

    updateActiveVisuals();
  }

  // ---------- textures on demand ----------
  function evictFar() {
    for (const w of windows) {
      if (w.tex && Math.abs(w.index - active) > EVICT_RADIUS) {
        w.tex.dispose();
        w.tex = null;
        w.material.map = placeholder;
      }
    }
  }

  async function loadTexture(win: Win) {
    if (win.dead || win.loading || win.status !== 'ok' || !win.src) return;
    const token = win.token;
    const src = win.src;
    const url = sized(src, matchMedia('(pointer: coarse)').matches || window.innerWidth <= 820 ? 640 : 1024);
    win.loading = true;
    inflight++;
    try {
      const tex = await loader.loadAsync(url);
      if (win.dead || win.token !== token || win.status !== 'ok' || win.src !== src) {
        tex.dispose();
        return;
      }
      const img = tex.image as HTMLImageElement | undefined;
      const aspect = img && img.width && img.height ? img.width / img.height : 1.5;
      const target = PHOTO_W / PHOTO_H;
      // Cover-fit: crop the longer axis so the photo always fills the window.
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      if (aspect > target) {
        const rx = target / aspect;
        tex.repeat.set(rx, 1);
        tex.offset.set((1 - rx) / 2, 0);
      } else {
        const ry = aspect / target;
        tex.repeat.set(1, ry);
        tex.offset.set(0, (1 - ry) / 2);
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      if (win.tex) win.tex.dispose();
      win.tex = tex;
      win.material.map = tex;
      win.material.needsUpdate = true;
      if (Math.abs(win.index - active) > EVICT_RADIUS) evictFar();
    } catch {
      // Keep the dark glass; the DOM card already reports any fetch failure.
    } finally {
      win.loading = false;
      inflight--;
      pump();
    }
  }

  function pump() {
    if (!visible || inflight >= 2) return;
    const near = windows
      .filter((w) => Math.abs(w.index - active) <= LOAD_RADIUS && !w.loading && !w.tex && w.status === 'ok' && !!w.src)
      .sort((a, b) => Math.abs(a.index - active) - Math.abs(b.index - active));
    for (const w of near) {
      if (inflight >= 2) break;
      void loadTexture(w);
    }
  }

  // ---------- animation ----------
  function finishAnim() {
    if (!anim) return;
    cam.lookX = anim.tx;
    cam.lookY = anim.ty;
    cam.zoom = 0;
    anim = null;
  }

  function stepAnim(dt: number) {
    if (!anim) return;
    anim.t += dt;
    const p = Math.min(1, anim.t / anim.dur);
    const out = anim.outB > 0 ? easeOutCubic(clamp01(p / anim.outB)) : 1;
    let z = anim.z0 + (1 - anim.z0) * out;
    if (p >= anim.inA) z = 1 - easeInOutCubic((p - anim.inA) / (1 - anim.inA));
    const pan = anim.panA === anim.panB
      ? 1
      : easeInOutCubic(clamp01((p - anim.panA) / (anim.panB - anim.panA)));
    cam.lookX = anim.fx + (anim.tx - anim.fx) * pan;
    cam.lookY = anim.fy + (anim.ty - anim.fy) * pan;
    cam.zoom = z;
    if (p >= 1) finishAnim();
  }

  function focus(index: number, immediate = false) {
    if (!windows.length) return;
    const next = Math.max(0, Math.min(index, windows.length - 1));

    if (introPending) {
      // First focus after building: open on the locomotive's nose, then glide
      // along the carriages and zoom into the first birthday window.
      introPending = false;
      active = next;
      setTarget();
      const locoLookX = -6.1 - shiftX;
      cam.lookX = locoLookX;
      cam.lookY = lookTY;
      cam.zoom = 1;
      anim = {
        t: 0, dur: 1.6, fx: locoLookX, fy: lookTY, tx: lookTX, ty: lookTY,
        z0: 1, outB: 0.2, panA: 0.26, panB: 0.7, inA: 0.6,
      };
      updateActiveVisuals();
      applyCamera();
      return;
    }

    if (next === active) {
      if (immediate && !anim) {
        setTarget();
        cam.lookX = lookTX;
        cam.lookY = lookTY;
        cam.zoom = 0;
        applyCamera();
      }
      return;
    }

    active = next;
    setTarget();
    updateActiveVisuals();
    evictFar();
    pump();

    if (immediate) {
      finishAnim();
      cam.lookX = lookTX;
      cam.lookY = lookTY;
      cam.zoom = 0;
      applyCamera();
      return;
    }
    if (reduce) {
      finishAnim();
      cam.lookX = lookTX;
      cam.lookY = lookTY;
      cam.zoom = 0;
      return;
    }
    // Zoom out to see the train, glide along it, then zoom into the new window.
    anim = {
      t: 0, dur: 1.0,
      fx: cam.lookX, fy: cam.lookY, tx: lookTX, ty: lookTY,
      z0: cam.zoom, outB: 0.28, panA: 0.1, panB: 0.76, inA: 0.64,
    };
  }

  function tick(now: number) {
    if (!running) return;
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016);
    lastT = now;
    if (!reduce) time += dt;
    if (anim) {
      if (reduce) finishAnim();
      else stepAnim(dt);
    }
    applyCamera();
    placeFlare();
    if (!reduce) passers.update(dt, time, compact);

    const bob = reduce ? 0 : Math.sin(time * 0.9) * 0.03;
    trainGroup.position.y = bob;
    glow.position.y = WIN_Y + bob;

    // Locomotive wheels + coupling rod.
    const phase = reduce ? 0 : time * 1.15;
    for (const g of locoWheels) g.rotation.z = phase;
    if (locoRod) locoRod.position.y = LOCO_AXLE_Y + Math.sin(phase) * 0.26;

    for (const s of lampGlows) s.material.opacity = reduce ? 0.66 : 0.58 + Math.sin(time * 2.7) * 0.09;
    glowMat.opacity = reduce ? 0.5 : 0.46 + Math.sin(time * 1.8) * 0.08;

    // Star rail + dust convey travel: drift toward +X (behind the train),
    // tiled so the trail always surrounds the active carriage.
    const off = reduce ? 0 : (time * 1.9) % DUST_TILE;
    const trailX = activeX + off;
    railA.position.x = trailX;
    railB.position.x = trailX - DUST_TILE;
    railC.position.x = trailX - DUST_TILE * 2;
    dustA.position.x = trailX;
    dustB.position.x = trailX - DUST_TILE;
    dustC.position.x = trailX - DUST_TILE * 2;
    sparkA.position.x = trailX;
    sparkB.position.x = trailX - DUST_TILE;
    sparkC.position.x = trailX - DUST_TILE * 2;
    railMat.opacity = reduce ? 0.86 : 0.82 + Math.sin(time * 3.2) * 0.06;
    sparkMat.opacity = reduce ? 0.88 : 0.78 + Math.sin(time * 4.1) * 0.12;
    stars.group.position.x = reduce ? 0 : Math.sin(time * 0.05) * 1.4;
    stars.group.position.y = reduce ? 0 : Math.sin(time * 0.12) * 0.25;

    renderer.render(scene, camera);
  }

  function startLoop() {
    if (running || !visible) return;
    running = true;
    lastT = 0;
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    running = false;
    cancelAnimationFrame(rafId);
  }

  function resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const coarse = matchMedia('(pointer: coarse)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
    renderer.setSize(w, h, false);
    computeFraming();
    if (xs.length) {
      setTarget();
      if (anim) {
        anim.tx = lookTX;
        anim.ty = lookTY;
      } else {
        cam.lookX = lookTX;
        cam.lookY = lookTY;
        cam.zoom = 0;
      }
    } else {
      cam.lookX = 0;
      cam.lookY = WIN_Y;
      cam.zoom = 0;
    }
    applyCamera();
  }

  computeFraming();
  resize();

  function applyVisible() {
    if (visible) {
      startLoop();
      pump();
    } else {
      stopLoop();
    }
  }

  return {
    setWindows(years: number[]) {
      buildTrain(years);
      applyVisible();
    },
    setWindow(index: number, info: WindowInfo) {
      const win = windows[index];
      if (!win) return;
      const src = info.src || '';
      const changed = win.status !== info.status || win.src !== src;
      win.status = info.status;
      win.src = src;
      if (changed) {
        win.token++;
        if (win.tex) { win.tex.dispose(); win.tex = null; }
        win.material.map = placeholder;
        win.material.needsUpdate = true;
        paintWindow(win);
      }
      if (changed || info.status === 'ok') pump();
    },
    focus,
    resize,
    setVisible(v: boolean) {
      visible = v;
      applyVisible();
    },
    dispose() {
      stopLoop();
      motionQuery.removeEventListener?.('change', onMotionChange);
      clearTrain();
      stars.dispose();
      railGeo.dispose();
      railMat.dispose();
      railTex.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
      for (const t of planetTextures) t.dispose();
      passers.dispose();
      glowMat.dispose();
      flareMat.dispose();
      nebulaTex.dispose();
      glowTex.dispose();
      placeholderTex.dispose();
      for (const g of ownedGeo) g.dispose();
      for (const m of ownedMat) m.dispose();
      renderer.dispose();
    },
  };
}

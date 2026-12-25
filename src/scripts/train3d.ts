// Sky train: a procedural Three.js scene with one lit window per birthday.
// Inspired by the Astral Express (dark streamlined coaches, brass trim, star
// emblems, steam engine) flying through a starry nebula. Every APOD photo sits
// in its own window; selecting a year pans the camera and zooms into it.
// Loaded lazily from app.ts only when results are shown on a WebGL-capable,
// motion-friendly device. Textures load once and stay on GPU for the session,
// so fast scrolling never drops a photo that was already shown.
import * as THREE from 'three';
import { sized } from '../lib/apod';
import {
  COACH_GAP, COACH_PITCH, CRANK_R, FOV, FRAME_H, FRAME_W, LOCO_AXLE_Y, LOCO_FRONT,
  LOCO_WHEEL_R, LOCO_WHEELS, MARGIN, PER_COACH, PHOTO_H, PHOTO_W, SPACING, TRAVEL_SPEED, WIN_Y,
} from './train3d/constants';
import { coachParts, gangwayParts } from './train3d/coach';
import { instanced, layoutPositions, type Instance } from './train3d/geometry';
import { couplingRodParts, driveWheelParts, LOCO_LAMPS, locoParts } from './train3d/loco';
import { createEnvironment, createTrainMaterials } from './train3d/materials';
import { clamp01, easeInOutCubic, springStep } from './train3d/math';
import type { MergedParts } from './train3d/parts';
import { createSky } from './train3d/sky';
import { glowTexture, placeholderTexture } from './train3d/textures';
import { createTrack } from './train3d/track';
import { createPasserSystem } from './train3d/passers';

export type WindowStatus = 'loading' | 'ok' | 'missing' | 'error' | 'upcoming';

export interface WindowInfo {
  status: WindowStatus;
  src?: string;
  video?: boolean;
}

export interface SkyTrain {
  /** Resolves when the train can be drawn without a stall. `photosMs`: also wait this long at most for every photo. */
  setWindows(years: number[], photosMs?: number): Promise<void>;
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

// Coupling rod rest position: centred between the drive wheels, in front of them.
const ROD_X = (LOCO_WHEELS[0] + LOCO_WHEELS[LOCO_WHEELS.length - 1]) / 2;
const ROD_Z = -0.02;

const PHOTO_LOADS = 8; // photos requested at the same time
const INTRO_PULL = 0.7; // how much further back the opening shot starts

// Building the scene takes a few hundred ms; pausing between the parts lets the page draw and respond.
const pause = () => new Promise<void>((resolve) => { setTimeout(resolve); });

export async function createSkyTrain(canvas: HTMLCanvasElement): Promise<SkyTrain | null> {
  const coarse = matchMedia('(pointer: coarse)').matches;
  let renderer: THREE.WebGLRenderer;
  try {
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
    renderer = new THREE.WebGLRenderer({
      canvas, antialias: dpr < 1.5, alpha: false, stencil: false, powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x04050e, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.debug.checkShaderErrors = false; // reading the logs stalls the first frame; turn on when editing shaders
  } catch {
    return null;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 600);
  scene.add(camera); // background passers live in camera space (sky layer)

  const trainGroup = new THREE.Group();
  scene.add(trainGroup);

  // ---------- shared textures ----------
  const glowTex = glowTexture();
  const placeholderTex = placeholderTexture();
  placeholderTex.anisotropy = 2;

  let placeholder = placeholderTex;

  // ---------- materials ----------
  const M = createTrainMaterials();

  // ---------- shared geometries ----------
  const G = { plane: new THREE.PlaneGeometry(1, 1) };
  const loco = locoParts().merge();
  await pause();
  const coach = coachParts().merge();
  await pause();
  const models = {
    loco,
    coach,
    driveWheel: driveWheelParts().merge(),
    couplingRod: couplingRodParts().merge(),
    gangway: gangwayParts().merge(),
  };
  await pause();
  const ownedGeo = [
    G.plane,
    ...Object.values(models).flatMap((set) => set.map(([, geo]) => geo)),
  ];
  const ownedMat = Object.values(M);
  let extraMats: THREE.Material[] = [];

  // ---------- lights ----------
  const environment = await createEnvironment(renderer);
  await pause();
  scene.environment = environment.texture;
  scene.add(new THREE.HemisphereLight(0xa9c0ff, 0x1a1126, 0.6));
  const key = new THREE.DirectionalLight(0xfff1d8, 2.6);
  key.castShadow = true;
  key.shadow.autoUpdate = false;
  key.shadow.mapSize.set(coarse ? 2048 : 4096, coarse ? 512 : 1024);
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  const slab = key.shadow.camera;
  slab.left = -24; slab.right = 24; slab.top = 5; slab.bottom = -5; slab.near = 4; slab.far = 30;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x7fa2ff, 1.5);
  rim.position.set(8, 3, -8);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0x8fb0ff, 0.6);
  fill.position.set(7, 4, 11);
  scene.add(fill);
  const warmLight = new THREE.PointLight(0xffc46b, 14, 9, 2);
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

  const sky = await createSky(renderer, coarse);
  const track = createTrack(M);
  scene.add(sky.group, track.group);
  await pause();
  // ---------- occasional planets, asteroids and comets behind the train ----------
  const passers = createPasserSystem(camera);
  await pause();

  // ---------- mutable scene state ----------
  let windows: Win[] = [];
  let xs: number[] = [];
  let active = 0;
  let visible = false;
  let ready = false;
  let running = false;
  let rafId = 0;
  let lastT = 0;
  let time = 0;
  let inflight = 0;
  let onPhotos: (() => void) | null = null;
  let buildSeq = 0; // a newer setWindows takes over from one still waiting
  let tokenSeq = 0;
  let introPending = false;
  let intro: { t: number; fromX: number } | null = null;
  let gliding = false;
  let panOmega = 9;
  let driveWheels: THREE.Group[] = [];
  let couplingRod: THREE.Group | null = null;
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
  const vel = { lookX: 0, lookY: 0, zoom: 0 };

  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = motionQuery.matches;
  const onMotionChange = (e: MediaQueryListEvent) => {
    reduce = e.matches;
    if (reduce && (intro || gliding)) settle();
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
    const x = xs[i];
    glow.position.set(x, WIN_Y, 0.007);
    warmLight.position.set(x, WIN_Y + 0.3, 2.3);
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

  // The shadow map is drawn once and reused until the camera leaves its slab;
  // only the train's gentle bob is replayed on the lookup matrix every frame.
  let shadowX = Infinity;
  let shadowBob = 0;
  const shadowMatrix = new THREE.Matrix4();
  const bobMatrix = new THREE.Matrix4();
  function followShadow(bob: number) {
    if (Math.abs(cam.lookX - shadowX) > 5) {
      shadowX = cam.lookX;
      shadowBob = bob;
      key.position.set(shadowX - 5, 9, 12);
      key.target.position.set(shadowX, 0, 0);
      key.updateMatrixWorld();
      key.target.updateMatrixWorld();
      key.shadow.updateMatrices(key);
      shadowMatrix.copy(key.shadow.matrix);
      key.shadow.needsUpdate = true;
    } else {
      key.shadow.matrix.copy(shadowMatrix).multiply(bobMatrix.makeTranslation(0, shadowBob - bob, 0));
    }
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
    driveWheels = [];
    couplingRod = null;
    lampGlows = [];
    for (const m of extraMats) m.dispose();
    extraMats = [];
    trainGroup.clear();
    gliding = false;
    glow.visible = false;
    warmLight.visible = false;
  }

  function buildTrain(years: number[]) {
    clearTrain();
    intro = null;
    introPending = true;
    active = 0;
    const n = years.length;
    if (!n) return;
    const { xs: positions, coaches } = layoutPositions(n);
    xs = positions;
    const put = (set: MergedParts, parent: THREE.Object3D, x = 0) => {
      for (const [key, geo] of set) {
        const mesh = new THREE.Mesh(geo, M[key]);
        mesh.position.x = x;
        mesh.castShadow = mesh.receiveShadow = key !== 'lamp';
        parent.add(mesh);
      }
    };

    // One mesh per coach and material, so carriages outside the view are culled.
    // Each coach brings the bellows gangway in front of it.
    for (let c = 0; c < coaches; c++) {
      put(models.coach, trainGroup, c * COACH_PITCH);
      put(models.gangway, trainGroup, c * COACH_PITCH - COACH_GAP);
    }

    put(models.loco, trainGroup);
    for (const wx of LOCO_WHEELS) {
      const g = new THREE.Group();
      g.position.set(wx, LOCO_AXLE_Y, -0.16);
      put(models.driveWheel, g);
      trainGroup.add(g);
      driveWheels.push(g);
    }
    couplingRod = new THREE.Group();
    put(models.couplingRod, couplingRod);
    trainGroup.add(couplingRod);

    LOCO_LAMPS.forEach(([lx, ly, lz], i) => {
      const mat = new THREE.SpriteMaterial({
        map: glowTex, color: 0xfff1d0, transparent: true, opacity: 0.65,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      });
      extraMats.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(lx - 0.15, ly, lz + 0.1);
      sprite.scale.setScalar(i === 0 ? 1.9 : 0.9);
      trainGroup.add(sprite);
      lampGlows.push(sprite);
    });
    shadowX = Infinity;

    // Trailing bays of the last coach that have no year yet keep plain glass.
    const totalSlots = coaches * PER_COACH;
    const emptyGlass: Instance[] = [];
    for (let s = n; s < totalSlots; s++) {
      const gx = Math.floor(s / PER_COACH) * COACH_PITCH + MARGIN + FRAME_W / 2 + (s % PER_COACH) * SPACING;
      emptyGlass.push({ x: gx, y: WIN_Y, z: 0.036, sx: PHOTO_W, sy: PHOTO_H, sz: 1 });
    }
    if (emptyGlass.length) {
      const emptyMat = new THREE.MeshBasicMaterial({ map: placeholderTex, color: 0x9aa2b8, toneMapped: false });
      extraMats.push(emptyMat);
      trainGroup.add(instanced(G.plane, emptyMat, emptyGlass));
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

  // ---------- textures: load every year once, keep them for the session ----------
  async function loadTexture(win: Win) {
    if (win.dead || win.loading || win.status !== 'ok' || !win.src) return;
    const token = win.token;
    const src = win.src;
    const url = sized(src, matchMedia('(pointer: coarse)').matches || window.innerWidth <= 820 ? 384 : 1024);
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
      renderer.initTexture(tex); // upload now, not in the middle of a camera move
      win.material.needsUpdate = true;
    } catch {
      // Keep the dark glass; the DOM card already reports any fetch failure.
      if (win.token === token) win.src = ''; // or pump() would request it forever
    } finally {
      win.loading = false;
      inflight--;
      pump();
    }
  }

  // Every window has its photo, or is known to have none.
  const photosDone = () => windows.every((w) => w.status !== 'loading' && (w.status !== 'ok' || !w.src || !!w.tex));

  function pump() {
    if (onPhotos && photosDone()) { onPhotos(); onPhotos = null; }
    if (!visible || inflight >= PHOTO_LOADS) return;
    const pending = windows
      .filter((w) => !w.loading && !w.tex && w.status === 'ok' && !!w.src)
      .sort((a, b) => Math.abs(a.index - active) - Math.abs(b.index - active));
    for (const w of pending) {
      if (inflight >= PHOTO_LOADS) break;
      void loadTexture(w);
    }
  }

  // ---------- animation ----------
  // Snap to the look targets and drop all motion state.
  function settle() {
    cam.lookX = lookTX;
    cam.lookY = lookTY;
    cam.zoom = 0;
    vel.lookX = 0;
    vel.lookY = 0;
    vel.zoom = 0;
    intro = null;
    gliding = false;
  }

  // Opening shot, 3.2 s: still closing in at the end of the warp, along the carriages, then into the first window.
  // The moves overlap, so the camera never stands still in between.
  function stepIntro(dt: number) {
    if (!intro) return;
    intro.t += dt;
    const p = Math.min(1, intro.t / 3.2);
    const oldX = cam.lookX;
    const oldZoom = cam.zoom;
    cam.zoom = 1 + INTRO_PULL * (1 - clamp01(p / 0.6)) ** 3 - easeInOutCubic(clamp01((p - 0.62) / 0.38));
    const pan = clamp01((p - 0.06) / 0.78);
    cam.lookX = intro.fromX + (lookTX - intro.fromX) * (0.5 - Math.cos(Math.PI * pan) / 2); // a sine: this ride is too long for a steeper curve
    cam.lookY = lookTY;
    // Keep the speed so an interrupting target continues without a stop.
    if (dt > 0) {
      vel.lookX = (cam.lookX - oldX) / dt;
      vel.zoom = (cam.zoom - oldZoom) / dt;
    }
    vel.lookY = 0;
    if (p >= 1) settle();
  }

  function stepGlide(dt: number) {
    springStep(cam, vel, 'lookX', lookTX, panOmega, dt);
    springStep(cam, vel, 'lookY', lookTY, panOmega, dt);
    // Pull back with the distance still to go: a hint for the next year, the full train for a long ride.
    const togo = Math.abs(lookTX - cam.lookX) / SPACING;
    springStep(cam, vel, 'zoom', Math.min(1, 0.35 * togo), 10, dt);
    if (togo < 0.001 && Math.abs(vel.lookX) < 0.01 && cam.zoom < 0.001) settle();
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
      const locoLookX = LOCO_FRONT + 1.9 - shiftX;
      cam.lookX = locoLookX;
      cam.lookY = lookTY;
      cam.zoom = 1 + INTRO_PULL;
      vel.lookX = 0;
      vel.lookY = 0;
      vel.zoom = 0;
      intro = { t: 0, fromX: locoLookX };
      gliding = false;
      updateActiveVisuals();
      applyCamera();
      return;
    }

    if (next === active) {
      if (immediate && !intro && !gliding) {
        setTarget();
        settle();
        applyCamera();
      }
      return;
    }

    active = next;
    setTarget();
    updateActiveVisuals();
    pump();

    if (immediate || reduce) {
      settle();
      applyCamera();
      return;
    }
    // A new target retargets from the current position and speed.
    intro = null;
    const years = Math.abs(lookTX - cam.lookX) / SPACING;
    panOmega = Math.max(5.5, 9 - 0.4 * Math.max(0, years - 1)); // longer rides take a little longer
    gliding = true;
  }

  function tick(now: number) {
    if (!running) return;
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016);
    lastT = now;
    if (!reduce) time += dt;
    if (reduce) {
      if (intro || gliding) settle();
    } else if (intro) {
      stepIntro(dt);
    } else if (gliding) {
      stepGlide(dt);
    }
    applyCamera();
    placeFlare();
    if (!reduce) passers.update(dt, time, compact);

    const bob = reduce ? 0 : Math.sin(time * 0.9) * 0.03;
    trainGroup.position.y = bob;
    glow.position.y = WIN_Y + bob;

    // Drive wheels + coupling rod, rolling at the speed of the track below.
    const phase = (time * TRAVEL_SPEED) / LOCO_WHEEL_R;
    for (const g of driveWheels) g.rotation.z = phase;
    couplingRod?.position.set(ROD_X + Math.cos(phase) * CRANK_R, LOCO_AXLE_Y + Math.sin(phase) * CRANK_R, ROD_Z);
    followShadow(bob);

    for (const s of lampGlows) s.material.opacity = reduce ? 0.66 : 0.58 + Math.sin(time * 2.7) * 0.09;
    glowMat.opacity = reduce ? 0.5 : 0.46 + Math.sin(time * 1.8) * 0.08;

    // The track streams towards +X (behind the train) and follows the camera.
    sky.update(cam.lookX, time);
    track.update(cam.lookX, time);

    renderer.render(scene, camera);
  }

  function startLoop() {
    if (running || !visible || !ready) return;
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
      if (!intro && !gliding) settle();
    } else {
      cam.lookX = 0;
      cam.lookY = WIN_Y;
      cam.zoom = 0;
    }
    applyCamera();
    const pointScale = renderer.getPixelRatio() * (h / 900);
    sky.resize(w / h, pointScale);
    track.resize(pointScale);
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
    async setWindows(years: number[], photosMs = 0) {
      const build = ++buildSeq;
      buildTrain(years);
      ready = false;
      stopLoop();
      applyVisible();
      // Drawing now would freeze the page until every shader has compiled; the driver does it in parallel.
      await renderer.compileAsync(scene, camera);
      if (photosMs && !photosDone()) {
        await new Promise<void>((resolve) => { onPhotos = resolve; setTimeout(resolve, photosMs); });
      }
      if (build !== buildSeq) return;
      ready = true;
      applyVisible();
      // The first frame is the heaviest one: let it pass before the caller reveals the scene.
      if (photosMs) await new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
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
      sky.dispose();
      track.dispose();
      passers.dispose();
      glowMat.dispose();
      flareMat.dispose();
      glowTex.dispose();
      placeholderTex.dispose();
      for (const g of ownedGeo) g.dispose();
      for (const m of ownedMat) m.dispose();
      environment.dispose();
      key.shadow.dispose();
      renderer.dispose();
    },
  };
}

// ---------- train materials + the studio reflections that make them read as metal ----------
import * as THREE from 'three';

export type MaterialKey =
  | 'body' | 'bodyDark' | 'door' | 'roof' | 'loco' | 'gold' | 'goldDim'
  | 'steel' | 'ivory' | 'darkGlass' | 'rubber' | 'lamp';
export type TrainMaterials = Record<MaterialKey, THREE.Material>;

export function createTrainMaterials(): TrainMaterials {
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  return {
    body: std({ color: 0x17233f, roughness: 0.36, metalness: 0.45 }),
    bodyDark: std({ color: 0x0c1322, roughness: 0.55, metalness: 0.4 }),
    door: std({ color: 0x1d2c4e, roughness: 0.4, metalness: 0.42 }),
    roof: std({ color: 0x101a30, roughness: 0.5, metalness: 0.5 }),
    loco: std({ color: 0x1c1e25, roughness: 0.38, metalness: 0.6 }),
    gold: std({ color: 0xd9a548, roughness: 0.28, metalness: 0.92 }),
    goldDim: std({ color: 0x9a7736, roughness: 0.42, metalness: 0.85 }),
    steel: std({ color: 0x4a546a, roughness: 0.36, metalness: 0.85 }),
    ivory: std({ color: 0xe9e6de, roughness: 0.32, metalness: 0.05 }),
    darkGlass: std({ color: 0x0a1526, roughness: 0.08, metalness: 0.6 }),
    rubber: std({ color: 0x090c13, roughness: 0.92, metalness: 0.05 }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xfff2d2, toneMapped: false }),
  };
}

/** Night-sky studio: a warm key strip, cool fill and the golden rail below. */
export async function createEnvironment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1024);
  const plane = new THREE.PlaneGeometry(1, 1);
  const mats: THREE.Material[] = [];
  const panel = (color: number, power: number, x: number, y: number, z: number, w: number, h: number) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
    const m = new THREE.Mesh(plane, mat);
    m.position.set(x, y, z);
    m.scale.set(w, h, 1);
    m.lookAt(0, 0, 0);
    mats.push(mat);
    scene.add(m);
  };
  panel(0xffe6bd, 9, -4, 8, 7, 9, 2.2); // key strip above the visible flank
  panel(0xa9c4ff, 1.7, 0, 10, -3, 16, 4); // cool sky along the roof
  panel(0x8f9cff, 0.55, 2, 1, 11, 22, 9); // soft nebula in front of the flat flank
  panel(0xffc27a, 1.5, 4, -3.4, 9, 20, 1.6); // rail glow mirrored low on the flank
  panel(0x7f8fff, 2.4, 10, 2, 5, 3, 7); // violet nebula to the rear
  panel(0xcfdcff, 2.6, -10, 3, 3, 3, 6); // starlight on the nose
  panel(0xffb85c, 2.6, 0, -7, 4, 18, 2); // rail glow from below
  // Compile for a cube target first, off the main thread; fromScene would wait for it.
  const probe = new THREE.WebGLCubeRenderTarget(1, { type: THREE.HalfFloatType });
  renderer.setRenderTarget(probe);
  await renderer.compileAsync(scene, new THREE.PerspectiveCamera());
  renderer.setRenderTarget(null);
  probe.dispose();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene); // no extra blur: the metals are rough enough, and it costs another shader
  pmrem.dispose();
  plane.dispose();
  for (const m of mats) m.dispose();
  return target;
}

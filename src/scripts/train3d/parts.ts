// ---------- merged part lists: many small details, one draw call per material ----------
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MaterialKey } from './materials';

export interface Placement {
  x?: number; y?: number; z?: number;
  rx?: number; ry?: number; rz?: number;
  /** Positive scales only: a negative scale would flip the triangle winding. */
  sx?: number; sy?: number; sz?: number;
}

export type MergedParts = [MaterialKey, THREE.BufferGeometry][];

export class Parts {
  private bins = new Map<MaterialKey, THREE.BufferGeometry[]>();

  /** Bake `geo` at a placement. Ownership moves here; `merge()` frees it. */
  add(mat: MaterialKey, geo: THREE.BufferGeometry, p: Placement = {}) {
    const flat = geo.index ? geo.toNonIndexed() : geo;
    if (flat !== geo) geo.dispose();
    flat.deleteAttribute('uv');
    flat.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(p.x ?? 0, p.y ?? 0, p.z ?? 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0)),
      new THREE.Vector3(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1),
    ));
    const bin = this.bins.get(mat);
    if (bin) bin.push(flat); else this.bins.set(mat, [flat]);
    return this;
  }

  /** Axis-aligned box centred on (x, y, z). */
  box(mat: MaterialKey, x: number, y: number, z: number, w: number, h: number, d: number, rz = 0) {
    return this.add(mat, new THREE.BoxGeometry(w, h, d), { x, y, z, rz });
  }

  merge(): MergedParts {
    return [...this.bins].map(([mat, list]) => {
      const merged = mergeGeometries(list);
      for (const g of list) g.dispose();
      return [mat, merged];
    });
  }
}

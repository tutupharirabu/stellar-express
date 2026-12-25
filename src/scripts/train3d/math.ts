// ---------- math helpers ----------
export const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
/** One exact step of a critically damped spring; keeps its speed when the goal moves. */
export function springStep<K extends string>(pos: Record<K, number>, vel: Record<K, number>, key: K, goal: number, omega: number, dt: number) {
  const a = pos[key] - goal;
  const b = vel[key] + omega * a;
  const e = Math.exp(-omega * dt);
  pos[key] = goal + (a + b * dt) * e;
  vel[key] = (b - omega * (a + b * dt)) * e;
}
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

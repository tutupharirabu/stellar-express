// hyperdrift transition (after picking a date on the landing page)
let warpSeq = 0;
let warpCanvas: HTMLCanvasElement | null = null;

// Back/forward cache can restore the page after land() left the canvas opaque;
// clear it so the restored page is not stuck behind the dark warp screen.
addEventListener('pageshow', (e) => {
  if (e.persisted && warpCanvas) {
    warpCanvas.classList.remove('on');
    warpCanvas.hidden = true;
  }
});

/** Star-Wars-style jump: stretch stars, flash, then run `land` (navigate to the journey). */
export function warpJump(land: () => void) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    land();
    return;
  }
  // A newer date supersedes an in-flight jump.
  const seq = ++warpSeq;
  let canvas = warpCanvas;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'warp';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.hidden = true;
    document.body.append(canvas);
    warpCanvas = canvas;
  }
  const w = Math.max(1, innerWidth);
  const h = Math.max(1, innerHeight);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    land();
    return;
  }
  const el = canvas;
  const dpr = Math.min(2, devicePixelRatio || 1);
  el.width = Math.round(w * dpr);
  el.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  el.hidden = false;
  el.classList.remove('on');
  void el.offsetWidth; // restart the fade-in transition
  el.classList.add('on');

  const count = Math.round(Math.max(140, Math.min(260, (w * h) / 5200)));
  const stars = Array.from({ length: count }, () => ({
    x: Math.random() * 2 - 1,
    y: Math.random() * 2 - 1,
    z: 0.08 + Math.random() * 0.92,
    warm: Math.random() < 0.16,
  }));
  const cx = w / 2;
  const cy = h / 2;
  const f = Math.max(w, h) * 0.5;
  const DUR = 1120;
  let start = 0;
  let last = 0;
  let landed = false;

  const frame = (now: number) => {
    if (seq !== warpSeq) return;
    if (!start) { start = now; last = now; }
    const dt = Math.min(0.035, (now - last) / 1000);
    last = now;
    const raw = (now - start) / DUR;
    const t = Math.min(1, raw);
    const launch = Math.max(0, Math.min(1, (t - 0.1) / 0.55));
    const speed = 0.3 + 17 * launch * launch;
    ctx.fillStyle = '#03040d';
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, f * 1.1);
    glow.addColorStop(0, `rgba(104,142,255,${0.1 + 0.32 * launch})`);
    glow.addColorStop(0.55, `rgba(72,58,168,${0.08 + 0.16 * launch})`);
    glow.addColorStop(1, 'rgba(3,4,13,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.lineCap = 'round';
    for (const s of stars) {
      const pz = s.z + speed * dt;
      s.z -= speed * dt;
      if (s.z <= 0.035) {
        s.x = Math.random() * 2 - 1;
        s.y = Math.random() * 2 - 1;
        s.z = 0.8 + Math.random() * 0.2;
        continue;
      }
      const inv = f / s.z;
      const sx = cx + s.x * inv;
      const sy = cy + s.y * inv;
      if (sx < -80 || sx > w + 80 || sy < -80 || sy > h + 80) {
        s.x = Math.random() * 2 - 1;
        s.y = Math.random() * 2 - 1;
        s.z = 0.9;
        continue;
      }
      const px = cx + (s.x * f) / pz;
      const py = cy + (s.y * f) / pz;
      const near = 1 - s.z;
      const alpha = Math.min(1, 0.28 + launch * 0.72) * (0.35 + near * 0.85);
      ctx.strokeStyle = s.warm
        ? `rgba(255,223,156,${alpha})`
        : `rgba(214,228,255,${alpha})`;
      ctx.lineWidth = 0.7 + near * 1.9;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }
    const flashIn = Math.max(0, Math.min(1, (t - 0.62) / 0.14));
    const flash = flashIn * flashIn * (3 - 2 * flashIn);
    if (flash > 0) {
      const fg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.72);
      fg.addColorStop(0, `rgba(236,243,255,${flash * 0.96})`);
      fg.addColorStop(0.55, `rgba(184,208,255,${flash * 0.9})`);
      fg.addColorStop(1, `rgba(96,130,235,${flash * 0.82})`);
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, w, h);
    }
    // Fade the flash and starfield back to the dark canvas colour, then land
    // on the next page whose veil fades in from that same dark colour.
    const blackout = Math.max(0, Math.min(1, (t - 0.76) / 0.16));
    if (blackout > 0) {
      ctx.fillStyle = `rgba(3,4,13,${blackout})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (!landed && t >= 0.94) {
      landed = true;
      land();
      return; // keep the dark canvas up until the next page takes over
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

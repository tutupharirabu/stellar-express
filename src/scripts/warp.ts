// hyperdrift transition (after picking a date on the landing page)
let warpSeq = 0;
let warpCanvas: HTMLCanvasElement | null = null;

// Back/forward cache can restore the page while the warp loop is still drawing;
// stop the loop and clear the canvas so the restored page is not covered.
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  warpSeq++; // a loop frozen in the back/forward cache must stop
  if (warpCanvas) {
    warpCanvas.classList.remove('on');
    warpCanvas.hidden = true;
  }
});

/**
 * Star-Wars-style jump: stream the stars, then run `land` (navigate) while they keep moving.
 * `reverse` plays the way back: the stars recede into the distance and calm down.
 */
export function warpJump(land: () => void, reverse = false) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    land();
    return;
  }
  stream(reverse ? 'home' : 'leave', land);
}

const FADE = 1100; // same as `.warp.cover` in global.css
let slowFrom = 0; // when the arriving warp starts to brake; 0 while it is held

// While the warp covers the page, nothing underneath may scroll. On window, because the page crossfade takes the events first.
const SCROLL = ['wheel', 'touchmove'];
const block = (e: Event) => { e.preventDefault(); e.stopPropagation(); };

/**
 * Stars while the page gets ready. `jumped`: hold the warp that brought the visitor here at full speed, over the page.
 * Otherwise the stars only drift behind the tickets.
 * Returns the function that fades them out.
 */
export function warpArrive(jumped: boolean) {
  slowFrom = 0;
  stream(jumped ? 'arrive' : 'drift');
  const seq = warpSeq;
  if (jumped) for (const type of SCROLL) addEventListener(type, block, { capture: true, passive: false });
  return () => {
    for (const type of SCROLL) removeEventListener(type, block, { capture: true });
    if (seq !== warpSeq) return; // another jump took over the canvas
    slowFrom = performance.now();
    warpCanvas?.classList.remove('on');
    setTimeout(() => {
      if (seq !== warpSeq || !warpCanvas) return;
      warpSeq++;
      warpCanvas.hidden = true;
    }, jumped ? FADE + 50 : 250); // after the CSS fade
  };
}

function stream(mode: 'leave' | 'home' | 'arrive' | 'drift', land?: () => void) {
  const reverse = mode === 'home';
  // A newer jump supersedes the one in flight.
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
    land?.();
    return;
  }
  const el = canvas;
  const dpr = Math.min(2, devicePixelRatio || 1);
  el.width = Math.round(w * dpr);
  el.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  el.hidden = false;
  el.classList.toggle('behind', mode === 'drift');
  el.classList.toggle('cover', mode === 'arrive');
  el.classList.remove('on');
  void el.offsetWidth; // restart the fade-in transition
  // After a jump the stars are already on screen, so continue at full strength instead of fading in again.
  el.style.transition = mode === 'arrive' ? 'none' : '';
  el.classList.add('on');
  void el.offsetWidth;
  el.style.transition = '';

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
  const RAMP = 700;
  const LAND = 650;
  let start = 0;
  let last = 0;
  let landed = false;

  const frame = (now: number) => {
    if (seq !== warpSeq) return;
    if (!start) { start = now; last = now - 16; } // a first step, so the first frame already has streaks
    const dt = Math.min(0.02, (now - last) / 1000); // a longer step throws most stars out of view at full speed
    last = now;
    const ramp = Math.min(1, (now - start) / RAMP);
    const brake = slowFrom ? Math.min(1, Math.max(0, now - slowFrom) / FADE) : 0;
    // Leaving speeds up, home slows down, an arrival holds its speed until the page is ready.
    const launch = mode === 'leave' ? ramp : mode === 'home' ? 1 - 0.7 * ramp : mode === 'arrive' ? 1 - 0.7 * brake : 0.3;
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
      const pz = s.z;
      s.z += (reverse ? speed : -speed) * dt;
      if (reverse ? s.z >= 1 : s.z <= 0.035) {
        s.z = reverse ? 0.1 + Math.random() * 0.4 : 0.8 + Math.random() * 0.2;
        // Coming home, a new star starts inside the view: from further out it would never drift in once they slow down.
        s.x = (Math.random() * 2 - 1) * (reverse ? (s.z * cx) / f : 1);
        s.y = (Math.random() * 2 - 1) * (reverse ? (s.z * cy) / f : 1);
        continue;
      }
      const inv = f / s.z;
      const sx = cx + s.x * inv;
      const sy = cy + s.y * inv;
      if (sx < -80 || sx > w + 80 || sy < -80 || sy > h + 80) {
        if (reverse) continue; // still outside the view, on its way in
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
    if (land && !landed && now - start >= LAND) {
      landed = true;
      land(); // keep drawing: the stars stream while the next page loads and crossfades in
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

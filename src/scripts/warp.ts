// Hyperdrift: the stars that carry the visitor between the landing page and the journey.
let warpSeq = 0;
let warpCanvas: HTMLCanvasElement | null = null;
let covering = false;

// A trip that fell back to a normal page load can leave this page in the back/forward cache with the warp still up.
addEventListener('pageshow', (e) => { if (e.persisted && covering) location.reload(); });

const FADE = 1100; // same as `.warp.cover` in global.css
let slowFrom = 0; // when the warp starts to brake; 0 while it is held

// While the warp covers the page, nothing underneath may scroll.
const SCROLL = ['wheel', 'touchmove'];
const block = (e: Event) => { e.preventDefault(); e.stopPropagation(); };

/**
 * Star-Wars-style jump over the page: the stars speed up and stream until `end`, which brakes and fades them.
 * `covered` resolves when the page underneath can be replaced. `reverse`: the stars recede, for the way back.
 */
export function warpStart(reverse = false) {
  slowFrom = 0;
  covering = true;
  const covered = new Promise<void>((resolve) => { stream(true, reverse, resolve); });
  const seq = warpSeq;
  for (const type of SCROLL) addEventListener(type, block, { capture: true, passive: false });
  return {
    covered,
    end() {
      if (seq !== warpSeq) return; // another jump took over the canvas
      covering = false;
      for (const type of SCROLL) removeEventListener(type, block, { capture: true });
      slowFrom = performance.now();
      warpCanvas?.classList.add('cover'); // the slow dissolve
      hide(seq, FADE + 50);
    },
  };
}

/** Calm stars behind the tickets while the train loads after a reload or a direct link. Returns the function that ends them. */
export function driftStart() {
  slowFrom = 0;
  stream(false, false, () => {});
  const seq = warpSeq;
  return () => { if (seq === warpSeq) hide(seq, 250); };
}

function hide(seq: number, after: number) {
  warpCanvas?.classList.remove('on');
  setTimeout(() => { // after the CSS fade
    if (seq !== warpSeq || !warpCanvas) return;
    warpSeq++;
    warpCanvas.hidden = true;
  }, after);
}

function stream(jump: boolean, reverse: boolean, onCovered: () => void) {
  // A newer stream supersedes the one in flight.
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
    onCovered();
    return;
  }
  const el = canvas;
  const dpr = Math.min(2, devicePixelRatio || 1);
  el.width = Math.round(w * dpr);
  el.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  el.hidden = false;
  el.classList.toggle('behind', !jump);
  el.classList.remove('on', 'cover');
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
  const RAMP = 700;
  const COVERED = 650;
  let start = 0;
  let last = 0;
  let covered = false;

  const frame = (now: number) => {
    if (seq !== warpSeq) return;
    if (!start) { start = now; last = now - 16; } // a first step, so the first frame already has streaks
    const dt = Math.min(0.02, (now - last) / 1000); // a longer step throws most stars out of view at full speed
    last = now;
    const ramp = Math.min(1, (now - start) / RAMP);
    const brake = slowFrom ? Math.min(1, Math.max(0, now - slowFrom) / FADE) : 0;
    const launch = jump ? ramp * (1 - 0.7 * brake) : 0.3;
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
    if (!covered && now - start >= COVERED) {
      covered = true;
      onCovered();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

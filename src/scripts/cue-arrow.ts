// Flat-isometric arrow that drops onto a key-like pad, above the scroll cue copy. Outlines are re-projected, never scaled.
// Echo motion blur ported from @web-kits/motion-blur by Raphael Salaja (MIT).
type Point = [x: number, y: number, z: number];

const LOOP = 1500, FALL = 350, RISE = 900; // ms, same loop as the chevrons
const APEX = 36, PRESS = 5, BOUNCE = 3;
const HW = 30, SW = 13, HH = 34, H = 74, D = 18; // head and shaft half-widths, head height, full height, depth
const PAD = 28, BASE = -10;
const COPIES = 8; // shares the GPU with the WebGL train on phones

const OUTLINE = [[0, 0], [HW, HH], [SW, HH], [SW, H], [-SW, H], [-SW, HH], [-HW, HH]]; // x-z silhouette, tip first
// paint order: head sides, then the shaft that stands on the shoulders, then whichever cap faces the viewer
const FACES = [
  ...[0, 6, 1, 5, 2, 4, 3].map((i) => {
    const [x1, z1] = OUTLINE[i], [x2, z2] = OUTLINE[(i + 1) % OUTLINE.length];
    const at: Point[] = [[x1, -D / 2, z1], [x2, -D / 2, z2], [x2, D / 2, z2], [x1, D / 2, z1]];
    return { tone: z1 === z2 ? 'top' : 'side', n: [z2 - z1, 0, x1 - x2] as Point, at };
  }),
  ...[-1, 1].map((side) => ({ tone: 'cap', n: [0, side, 0] as Point, at: OUTLINE.map(([x, z]): Point => [x, (side * D) / 2, z]) })),
];
const CORNERS = [...FACES[7].at, ...FACES[8].at];

// 2:1 dimetric: the viewer sees the +x, -y and +z sides
const project = ([x, y, z]: Point) => [(x + y) * 0.894, (x - y) * 0.447 - z];
const path = (points: Point[]) => `M${points.map((p) => project(p).map((v) => v.toFixed(1)).join(' ')).join('L')}Z`;
const spin = ([x, y, z]: Point, turn: number, lift: number): Point => {
  const c = Math.cos(turn), s = Math.sin(turn);
  return [x * c - y * s, x * s + y * c, z + lift];
};

function pose(t: number) {
  const n = Math.floor(t / LOOP), m = t - n * LOOP;
  let z = 0, pad = 0, turn = n * Math.PI; // counted up, not wrapped, so the blur sees no jump at the seam
  if (m < FALL) z = APEX * (1 - (m / FALL) ** 2);
  else if (m < RISE) {
    const p = (m - FALL) / (RISE - FALL);
    z = pad = p < 0.6 ? -PRESS * Math.sin((Math.PI * p) / 0.6) : BOUNCE * Math.sin((Math.PI * (p - 0.6)) / 0.4);
  } else {
    const q = (m - RISE) / (LOOP - RISE);
    z = APEX * (1 - (1 - q) ** 2);
    turn += Math.PI * q * q * (3 - 2 * q);
  }
  return { z, pad, turn };
}

function add<K extends 'g' | 'path'>(parent: SVGElement, tag: K, name?: string) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  if (name) el.setAttribute('class', name);
  parent.append(el);
  return el;
}

/** Starts the loop in an empty svg. The returned function stops it after `ms` (0 = now). */
export function playCueArrow(svg: SVGSVGElement): (ms: number) => void {
  const scale = svg.getBoundingClientRect().height / svg.viewBox.baseVal.height; // read once, never per frame
  if (!scale) return () => {}; // hidden (card list): nothing to animate
  svg.replaceChildren();
  const front = add(svg, 'path', 'pad-side'), right = add(svg, 'path', 'pad-side'), top = add(svg, 'path', 'pad-top');
  const shade = add(svg, 'path', 'shade');
  const host = add(svg, 'g');
  host.style.isolation = 'isolate';
  const layers: { g: SVGGElement; faces: SVGPathElement[] }[] = [];

  function render(t: number, open: number) {
    const { z, pad, turn } = pose(t);
    front.setAttribute('d', path([[-PAD, -PAD, BASE], [PAD, -PAD, BASE], [PAD, -PAD, pad], [-PAD, -PAD, pad]]));
    right.setAttribute('d', path([[PAD, -PAD, BASE], [PAD, PAD, BASE], [PAD, PAD, pad], [PAD, -PAD, pad]]));
    top.setAttribute('d', path([[-PAD, -PAD, pad], [PAD, -PAD, pad], [PAD, PAD, pad], [-PAD, PAD, pad]]));
    const height = Math.min(1, (z - pad) / APEX), k = 0.8 - 0.35 * height, x = HW * k, y = (D / 2) * k;
    shade.setAttribute('d', path(([[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0]] as Point[]).map((p) => spin(p, turn, pad))));
    shade.setAttribute('fill-opacity', (0.7 - 0.4 * height).toFixed(2));

    let streak = 0; // furthest screen travel of any corner while the 90 degree shutter is open
    if (open) {
      const a = pose(t - open / 2), b = pose(t + open / 2);
      for (const corner of CORNERS) {
        const [ax, ay] = project(spin(corner, a.turn, a.z)), [bx, by] = project(spin(corner, b.turn, b.z));
        streak = Math.max(streak, Math.hypot(bx - ax, by - ay) * scale);
      }
    }
    const count = streak > 0.5 ? Math.min(COPIES, Math.max(2, Math.ceil(streak / 1.5))) : 1;
    for (let i = 0; i < Math.max(count, layers.length); i++) {
      if (!layers[i]) {
        const g = add(host, 'g');
        layers[i] = { g, faces: FACES.map((f) => add(g, 'path', f.tone)) };
      }
      const { g, faces } = layers[i];
      g.style.display = i < count ? '' : 'none';
      if (i >= count) continue;
      // whole 255ths that add up to 255 keep the solid parts solid
      g.style.opacity = count > 1 ? String((Math.round(((i + 1) * 255) / count) - Math.round((i * 255) / count)) / 255) : '';
      g.style.mixBlendMode = count > 1 ? 'plus-lighter' : '';
      const at = pose(count > 1 ? t + (i / (count - 1) - 0.5) * open : t);
      const c = Math.cos(at.turn), s = Math.sin(at.turn);
      FACES.forEach(({ n: [a, b, up], at: points }, f) => {
        const visible = a * (c - s) - b * (c + s) + 0.894 * up > 1e-6;
        faces[f].setAttribute('d', visible ? path(points.map((p) => spin(p, at.turn, at.z))) : '');
      });
    }
  }

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    render(RISE, 0); // one still pose, resting on the pad
    return () => {};
  }
  let raf = 0, start = 0, last = 0, stopAt = Infinity;
  const frame = (now: number) => {
    if (now >= stopAt || document.documentElement.classList.contains('no-3d')) return;
    start ||= now;
    const dt = last ? Math.min(1000 / 24, Math.max(1000 / 240, now - last)) : 1000 / 60;
    last = now;
    render(now - start, dt / 4);
    raf = requestAnimationFrame(frame);
  };
  render(0, 0); // on screen from the first frame of the fade
  raf = requestAnimationFrame(frame);
  return (ms) => {
    stopAt = performance.now() + ms;
    if (!ms) cancelAnimationFrame(raf);
  };
}

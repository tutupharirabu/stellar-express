// ---------- procedural textures ----------
import * as THREE from 'three';
import { mulberry32 } from './math';

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function glowTexture() {
  return canvasTexture(128, 128, (g, w) => {
    const r = w / 2;
    const grd = g.createRadialGradient(r, r, 0, r, r, r);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.22, 'rgba(255,255,255,0.62)');
    grd.addColorStop(0.55, 'rgba(255,255,255,0.16)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, w);
  });
}

export function placeholderTexture() {
  return canvasTexture(256, 172, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#13233f');
    base.addColorStop(0.5, '#0a1529');
    base.addColorStop(1, '#050b17');
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    // glass reflections: a soft diagonal sheen and a cool corner glow
    const sheen = g.createLinearGradient(0, h * 0.15, w, h * 0.85);
    sheen.addColorStop(0, 'rgba(150,185,255,0)');
    sheen.addColorStop(0.4, 'rgba(150,185,255,0.13)');
    sheen.addColorStop(0.52, 'rgba(150,185,255,0.03)');
    sheen.addColorStop(1, 'rgba(150,185,255,0)');
    g.fillStyle = sheen;
    g.fillRect(0, 0, w, h);
    const corner = g.createRadialGradient(w * 0.82, h * 0.16, 0, w * 0.82, h * 0.16, w * 0.55);
    corner.addColorStop(0, 'rgba(106,134,220,0.22)');
    corner.addColorStop(1, 'rgba(106,134,220,0)');
    g.fillStyle = corner;
    g.fillRect(0, 0, w, h);
    // faint starlight caught in the glass (also marks windows without a photo)
    const glint = (x: number, y: number, r: number, a: number) => {
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, `rgba(224,235,255,${a})`);
      grd.addColorStop(0.3, `rgba(180,205,255,${a * 0.45})`);
      grd.addColorStop(1, 'rgba(180,205,255,0)');
      g.fillStyle = grd;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    glint(w * 0.7, h * 0.32, 13, 0.6);
    glint(w * 0.32, h * 0.66, 7, 0.36);
    glint(w * 0.53, h * 0.22, 4, 0.32);
    g.strokeStyle = 'rgba(224,235,255,0.35)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(w * 0.7 - 16, h * 0.32); g.lineTo(w * 0.7 + 16, h * 0.32);
    g.moveTo(w * 0.7, h * 0.32 - 18); g.lineTo(w * 0.7, h * 0.32 + 18);
    g.stroke();
    // inner vignette so the pane sits behind the frame
    const v = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.62);
    v.addColorStop(0, 'rgba(2,5,12,0)');
    v.addColorStop(1, 'rgba(2,5,12,0.55)');
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
  });
}

/** Banded planet surface for background passers (tileable around the sphere). */
export function planetTexture(palette: string[], seed: number) {
  const tex = canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = palette[0];
    g.fillRect(0, 0, w, h);
    const rnd = mulberry32(seed);
    for (let i = 0; i < 13; i++) {
      g.globalAlpha = 0.16 + rnd() * 0.34;
      g.fillStyle = palette[1 + Math.floor(rnd() * (palette.length - 1))];
      const baseY = rnd() * h;
      const bh = 2 + rnd() * 11;
      const amp = rnd() * 5;
      const freq = 1 + Math.floor(rnd() * 2);
      const phase = rnd() * 6.28;
      g.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const y = baseY + Math.sin((x / w) * Math.PI * 2 * freq + phase) * amp;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      for (let x = w; x >= 0; x -= 8) {
        const y = baseY + bh + Math.sin((x / w) * Math.PI * 2 * freq + phase) * amp;
        g.lineTo(x, y);
      }
      g.closePath();
      g.fill();
    }
    for (let i = 0; i < 3; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const rx = 6 + rnd() * 15;
      const grd = g.createRadialGradient(x, y, 0, x, y, rx);
      grd.addColorStop(0, rnd() < 0.5 ? palette[3] : palette[2]);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.35 + rnd() * 0.3;
      g.fillStyle = grd;
      g.beginPath();
      g.ellipse(x, y, rx, rx * (0.4 + rnd() * 0.3), 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** Luminous star-rail ribbon under the train (tiled along X). */
export function railTexture() {
  return canvasTexture(512, 64, (g, w, h) => {
    const core = g.createLinearGradient(0, 0, 0, h);
    core.addColorStop(0, 'rgba(255,220,150,0)');
    core.addColorStop(0.3, 'rgba(255,214,130,0.1)');
    core.addColorStop(0.44, 'rgba(255,224,160,0.5)');
    core.addColorStop(0.5, 'rgba(255,250,235,0.98)');
    core.addColorStop(0.56, 'rgba(255,224,160,0.5)');
    core.addColorStop(0.7, 'rgba(255,214,130,0.1)');
    core.addColorStop(1, 'rgba(255,220,150,0)');
    g.fillStyle = core;
    g.fillRect(0, 0, w, h);
    // starlight streaming along the rail
    const rnd = mulberry32(77);
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w;
      const y = h * 0.5 + (rnd() - 0.5) * h * 0.7;
      const r = 0.7 + rnd() * 2.4;
      const a = 0.25 + rnd() * 0.6;
      const grd = g.createRadialGradient(x, y, 0, x, y, r * 2.4);
      grd.addColorStop(0, `rgba(255,252,240,${a})`);
      grd.addColorStop(1, 'rgba(255,235,190,0)');
      g.fillStyle = grd;
      g.fillRect(x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8);
    }
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) {
      const x = rnd() * w;
      const len = 18 + rnd() * 64;
      g.fillStyle = `rgba(255,244,210,${0.22 + rnd() * 0.3})`;
      g.fillRect(x, h * 0.5 - 2.4, len, 4.8);
    }
    g.globalCompositeOperation = 'source-over';
  });
}

/** Deep-space nebula used as scene background. */
export function nebulaTexture() {
  return canvasTexture(1024, 768, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#050615');
    base.addColorStop(0.5, '#070717');
    base.addColorStop(1, '#04050e');
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const blob = (x: number, y: number, r: number, rgb: [number, number, number], a: number) => {
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`);
      grd.addColorStop(0.5, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * 0.38})`);
      grd.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
      g.fillStyle = grd;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    g.globalCompositeOperation = 'lighter';
    blob(w * 0.19, h * 0.24, w * 0.44, [92, 62, 188], 0.5);
    blob(w * 0.76, h * 0.3, w * 0.46, [44, 82, 198], 0.42);
    blob(w * 0.52, h * 0.62, w * 0.42, [156, 60, 170], 0.26);
    blob(w * 0.92, h * 0.74, w * 0.34, [56, 116, 204], 0.28);
    blob(w * 0.07, h * 0.74, w * 0.32, [80, 56, 158], 0.24);
    blob(w * 0.62, h * 0.1, w * 0.24, [128, 84, 190], 0.2);
    blob(w * 0.34, h * 0.5, w * 0.17, [214, 152, 84], 0.09);
    g.globalCompositeOperation = 'source-over';
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(4,5,13,0.5)');
    v.addColorStop(0.22, 'rgba(4,5,13,0)');
    v.addColorStop(0.8, 'rgba(4,5,13,0)');
    v.addColorStop(1, 'rgba(4,5,13,0.55)');
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
    const rnd = mulberry32(1995);
    for (let i = 0; i < 150; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const a = 0.12 + rnd() * 0.5;
      const s = rnd() < 0.88 ? 1 : 1.8;
      g.fillStyle = `rgba(220,230,255,${a})`;
      g.beginPath();
      g.arc(x, y, s, 0, Math.PI * 2);
      g.fill();
    }
  });
}

export interface Starfield {
  cool: THREE.Points;
  warm: THREE.Points;
  group: THREE.Group;
  dispose(): void;
}

export function makeStarfield(): Starfield {
  const rand = mulberry32(19950314);
  const coolCount = 1900;
  const coolPos = new Float32Array(coolCount * 3);
  const coolCol = new Float32Array(coolCount * 3);
  for (let i = 0; i < coolCount; i++) {
    coolPos[i * 3] = -60 + rand() * 320;
    coolPos[i * 3 + 1] = -55 + rand() * 110;
    coolPos[i * 3 + 2] = -200 + rand() * 175;
    const b = 0.35 + rand() * 0.65;
    const t = rand();
    coolCol[i * 3] = b * (0.8 + t * 0.15);
    coolCol[i * 3 + 1] = b * (0.84 + t * 0.08);
    coolCol[i * 3 + 2] = b;
  }
  const coolGeo = new THREE.BufferGeometry();
  coolGeo.setAttribute('position', new THREE.BufferAttribute(coolPos, 3));
  coolGeo.setAttribute('color', new THREE.BufferAttribute(coolCol, 3));
  const coolMat = new THREE.PointsMaterial({
    size: 0.13, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false,
  });
  const cool = new THREE.Points(coolGeo, coolMat);

  const warmCount = 120;
  const warmPos = new Float32Array(warmCount * 3);
  for (let i = 0; i < warmCount; i++) {
    warmPos[i * 3] = -50 + rand() * 300;
    warmPos[i * 3 + 1] = -40 + rand() * 80;
    warmPos[i * 3 + 2] = -160 + rand() * 135;
  }
  const warmGeo = new THREE.BufferGeometry();
  warmGeo.setAttribute('position', new THREE.BufferAttribute(warmPos, 3));
  const warmMat = new THREE.PointsMaterial({
    color: 0xffcf6e, size: 0.11, sizeAttenuation: true, transparent: true, opacity: 0.6, depthWrite: false,
  });
  const warm = new THREE.Points(warmGeo, warmMat);

  const group = new THREE.Group();
  group.add(cool, warm);
  return {
    cool, warm, group,
    dispose() { coolGeo.dispose(); coolMat.dispose(); warmGeo.dispose(); warmMat.dispose(); },
  };
}

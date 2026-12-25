// ---------- procedural textures ----------
import * as THREE from 'three';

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

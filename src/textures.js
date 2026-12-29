// Procedural canvas textures — keeps the app small and fast for mobile
import * as THREE from 'three';

const cache = new Map();

function canvasTex(key, size, draw, opts = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
  cache.set(key, t);
  return t;
}

function rand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function speckle(g, s, r, count, colors, rMin, rMax, alpha = 0.5) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[Math.floor(r() * colors.length)];
    g.globalAlpha = alpha * (0.35 + r() * 0.65);
    const rad = rMin + r() * (rMax - rMin);
    g.beginPath();
    g.arc(r() * s, r() * s, rad, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function dirtTex() {
  return canvasTex('dirt', 512, (g, s) => {
    const r = rand(7);
    g.fillStyle = '#5d5142';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = ['#4c4337', '#6b5d4b', '#54493c', '#726450'][Math.floor(r() * 4)];
      g.globalAlpha = 0.35;
      g.beginPath();
      g.ellipse(r() * s, r() * s, 20 + r() * 70, 12 + r() * 40, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    speckle(g, s, r, 2600, ['#3b342b', '#7c6d58', '#8a7b65', '#463d32'], 0.6, 2.6, 0.55);
    speckle(g, s, r, 220, ['#2f2a24', '#4a4136'], 2, 6, 0.35);
  }, { repeat: [44, 44] });
}
export function indoorFloorTex() {
  return canvasTex('floor', 512, (g, s) => {
    const r = rand(21);
    g.fillStyle = '#4a382a';
    g.fillRect(0, 0, s, s);
    const planks = 8;
    const pw = s / planks;
    for (let i = 0; i < planks; i++) {
      const tone = 60 + Math.floor(r() * 26);
      g.fillStyle = `rgb(${tone + 18},${tone - 2},${tone - 20})`;
      g.fillRect(i * pw, 0, pw - 2, s);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(i * pw + pw - 2, 0, 2, s);
      // grain
      for (let j = 0; j < 26; j++) {
        g.strokeStyle = `rgba(30,18,10,${0.08 + r() * 0.18})`;
        g.lineWidth = 1;
        const x = i * pw + r() * pw;
        g.beginPath();
        g.moveTo(x, 0);
        g.bezierCurveTo(x + r() * 8 - 4, s * 0.3, x + r() * 8 - 4, s * 0.7, x + r() * 4 - 2, s);
        g.stroke();
      }
      // joints
      const joint = r() * s;
      g.fillStyle = 'rgba(15,9,5,0.5)';
      g.fillRect(i * pw, joint, pw - 2, 2);
    }
  }, { repeat: [4, 3] });
}
export function woodTex() {
  return canvasTex('wood', 256, (g, s) => {
    const r = rand(33);
    g.fillStyle = '#5b4230';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = `rgba(${30 + r() * 30},${18 + r() * 16},10,${0.15 + r() * 0.25})`;
      g.lineWidth = 1 + r() * 2;
      const y = r() * s;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(s * 0.3, y + r() * 10 - 5, s * 0.6, y + r() * 10 - 5, s, y + r() * 6 - 3);
      g.stroke();
    }
    speckle(g, s, r, 120, ['#2e1f14', '#7a5b3f'], 0.6, 2, 0.3);
  }, { repeat: [2, 1] });
}
export function wallTex() {
  return canvasTex('wall', 512, (g, s) => {
    const r = rand(51);
    g.fillStyle = '#75695c';
    g.fillRect(0, 0, s, s);
    speckle(g, s, r, 500, ['#6a5e52', '#817467', '#5e5348', '#8d8071'], 3, 16, 0.25);
    // stains running down
    for (let i = 0; i < 26; i++) {
      const x = r() * s;
      const w = 4 + r() * 16;
      const grad = g.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, 'rgba(40,32,25,0.35)');
      grad.addColorStop(1, 'rgba(40,32,25,0)');
      g.fillStyle = grad;
      g.fillRect(x, 0, w, s * (0.3 + r() * 0.7));
    }
    speckle(g, s, r, 900, ['#5a4f44', '#8f8374'], 0.5, 2.2, 0.35);
  }, { repeat: [3, 1] });
}
export function darkWallTex() {
  return canvasTex('darkwall', 256, (g, s) => {
    const r = rand(64);
    g.fillStyle = '#3c3a37';
    g.fillRect(0, 0, s, s);
    speckle(g, s, r, 500, ['#33312e', '#45423e', '#2b2927', '#514d47'], 1, 5, 0.3);
  }, { repeat: [2, 2] });
}
export function metalTex() {
  return canvasTex('metal', 256, (g, s) => {
    const r = rand(81);
    g.fillStyle = '#4d5357';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = `rgba(${r() > 0.5 ? 200 : 20},${r() > 0.5 ? 210 : 25},${r() > 0.5 ? 215 : 28},${0.05 + r() * 0.1})`;
      g.beginPath();
      const y = r() * s;
      g.moveTo(0, y);
      g.lineTo(s, y + r() * 4 - 2);
      g.stroke();
    }
    speckle(g, s, r, 160, ['#6d4a33', '#3a2c22', '#78492b'], 1, 5, 0.35);
  }, { repeat: [1, 1] });
}
export function rockTex() {
  return canvasTex('rock', 256, (g, s) => {
    const r = rand(97);
    g.fillStyle = '#575550';
    g.fillRect(0, 0, s, s);
    speckle(g, s, r, 700, ['#4a4843', '#66635c', '#3b3936', '#74716a'], 2, 9, 0.4);
  }, { repeat: [1, 1] });
}
export function roofTex() {
  return canvasTex('roof', 256, (g, s) => {
    const r = rand(111);
    g.fillStyle = '#33383b';
    g.fillRect(0, 0, s, s);
    const rows = 8;
    const rh = s / rows;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < 8; x++) {
        const off = (y % 2) * 16;
        g.fillStyle = `rgb(${40 + r() * 22},${45 + r() * 22},${48 + r() * 22})`;
        g.fillRect(x * 32 + off - 16, y * rh + 2, 30, rh - 3);
      }
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(0, y * rh, s, 2);
    }
  }, { repeat: [3, 2] });
}
export function barkTex() {
  return canvasTex('bark', 128, (g, s) => {
    const r = rand(121);
    g.fillStyle = '#40352b';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = `rgba(${20 + r() * 30},${15 + r() * 18},10,${0.4})`;
      g.lineWidth = 1 + r() * 2;
      const x = r() * s;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + r() * 8 - 4, s);
      g.stroke();
    }
  }, { repeat: [1, 3] });
}

export function glowTex() {
  if (cache.has('glow')) return cache.get('glow');
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  cache.set('glow', t);
  return t;
}

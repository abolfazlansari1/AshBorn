// Ash Born — 2D canvas renderer: textured ground, 2.5D walls, realistic sprites, lighting
import { PPM, WALL_T, WALL_FACE, HOME, YARD, YARD_GATE, ROAD, CONTAINER_INFO, WORLD_RADIUS } from './world2d.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function loadImages(sprites) {
  const names = Object.keys(sprites);
  return Promise.all(names.map((n) => new Promise((res) => {
    const img = new Image();
    img.onload = () => res([n, img]);
    img.onerror = () => res([n, null]);
    img.src = sprites[n];
  }))).then((pairs) => Object.fromEntries(pairs));
}

function seeded(n) { let a = n; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function texAsphalt() {
  const c = makeCanvas(256, 256), g = c.getContext('2d');
  const r = seeded(11);
  g.fillStyle = '#282a2c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) {
    const v = 26 + Math.floor(r() * 34);
    g.fillStyle = `rgba(${v},${v},${v + 2},${0.25 + r() * 0.35})`;
    g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
  }
  for (let i = 0; i < 7; i++) {
    g.fillStyle = `rgba(70,66,60,${0.08 + r() * 0.1})`;
    g.beginPath(); g.ellipse(r() * 256, r() * 256, 20 + r() * 40, 10 + r() * 26, r() * 3, 0, 7); g.fill();
  }
  g.strokeStyle = 'rgba(12,12,13,0.65)'; g.lineWidth = 1.4;
  for (let i = 0; i < 9; i++) {
    let x = r() * 256, y = r() * 256; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 7; k++) { x += (r() - 0.5) * 46; y += (r() - 0.5) * 46; g.lineTo(x, y); }
    g.stroke();
  }
  return c;
}

function texWood() {
  const c = makeCanvas(256, 256), g = c.getContext('2d');
  const r = seeded(23);
  const plank = 32;
  for (let y = 0; y < 256; y += plank) {
    const base = 52 + Math.floor(r() * 18);
    g.fillStyle = `rgb(${base + 14},${base - 2},${base - 22})`;
    g.fillRect(0, y, 256, plank);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(${20 + r() * 20},${12 + r() * 12},${6 + r() * 8},${0.15 + r() * 0.25})`;
      g.lineWidth = 0.7 + r();
      g.beginPath();
      const yy = y + r() * plank;
      g.moveTo(0, yy); g.bezierCurveTo(64, yy + (r() - 0.5) * 5, 170, yy + (r() - 0.5) * 5, 256, yy + (r() - 0.5) * 3);
      g.stroke();
    }
    // plank seam + top highlight
    g.fillStyle = 'rgba(8,6,4,0.75)'; g.fillRect(0, y, 256, 1.6);
    g.fillStyle = 'rgba(255,220,170,0.05)'; g.fillRect(0, y + 1.6, 256, 1);
    // vertical joints
    const jx = r() * 256;
    g.fillStyle = 'rgba(8,6,4,0.6)'; g.fillRect((jx + y * 3) % 256, y, 1.5, plank);
  }
  return c;
}

function texPlaster() {
  const c = makeCanvas(256, 256), g = c.getContext('2d');
  const r = seeded(37);
  g.fillStyle = '#6f6252'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 70 + Math.floor(r() * 50);
    g.fillStyle = `rgba(${v + 10},${v},${v - 16},${0.12 + r() * 0.2})`;
    g.fillRect(r() * 256, r() * 256, 2 + r() * 4, 2 + r() * 4);
  }
  for (let i = 0; i < 12; i++) {
    g.fillStyle = `rgba(30,26,20,${0.1 + r() * 0.16})`;
    g.beginPath(); g.ellipse(r() * 256, r() * 256, 8 + r() * 26, 14 + r() * 40, r() * 3, 0, 7); g.fill();
  }
  // cracks
  g.strokeStyle = 'rgba(24,20,16,0.5)'; g.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    let x = r() * 256, y = r() * 256; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 30; y += r() * 24; g.lineTo(x, y); }
    g.stroke();
  }
  return c;
}

export class Renderer {
  constructor(canvas, imgs, world) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.imgs = imgs;
    this.world = world;
    this.cam = { x: 0, z: 0 };
    this.zoom = 1;
    this.s = PPM;
    this.W = 1; this.H = 1;
    this.t = 0;
    this.tints = new Map();
    this.buildTextures();
    this.resize();
  }

  // Mirror a texture into a 2x2 grid so that tiling it produces no visible
  // seams at the edges (works for any source, painted or procedural).
  makeSeamless(src) {
    const w = src.width, h = src.height;
    const c = makeCanvas(w * 2, h * 2), g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    g.save(); g.scale(-1, 1); g.drawImage(src, -w, 0); g.restore();
    g.save(); g.scale(1, -1); g.drawImage(src, 0, -h); g.restore();
    g.save(); g.scale(-1, -1); g.drawImage(src, -w, -h); g.restore();
    return c;
  }
  buildTextures() {
    const mk = (tex) => {
      const c = makeCanvas(256, 256), g = c.getContext('2d');
      g.drawImage(tex, 0, 0);
      return this.ctx.createPattern(this.makeSeamless(c), 'repeat');
    };
    this.patDirt = this.ctx.createPattern(this.makeSeamless(this.imgs.ground_dirt), 'repeat');
    this.patAsphalt = mk(texAsphalt());
    this.patWood = mk(texWood());
    this.patPlaster = mk(texPlaster());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    this.W = w; this.H = h;
    this.canvas.width = Math.floor(w * dpr); this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.dpr = dpr;
    this.zoom = clamp(Math.min(w, h) / 400, 0.92, 1.55);
  }

  updateCamera(px, pz, dt, snap) {
    const k = snap ? 1 : Math.min(1, dt * 6.5);
    this.cam.x += (px - this.cam.x) * k;
    this.cam.z += (pz - this.cam.z) * k;
    this.cam.x = clamp(this.cam.x, -WORLD_RADIUS + 4, WORLD_RADIUS - 4);
    this.cam.z = clamp(this.cam.z, -WORLD_RADIUS + 4, WORLD_RADIUS - 4);
  }

  X(x) { return (x - this.cam.x) * this.s + this.W / 2; }
  Y(z) { return (z - this.cam.z) * this.s + this.H / 2; }
  screenToWorld(sx, sy) { return { x: (sx - this.W / 2) / this.s + this.cam.x, z: (sy - this.H / 2) / this.s + this.cam.z }; }

  tinted(name, color, alpha) {
    const key = name + '|' + color + '|' + alpha;
    if (this.tints.has(key)) return this.tints.get(key);
    const img = this.imgs[name]; if (!img) return null;
    const c = makeCanvas(img.width, img.height), g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = alpha; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    this.tints.set(key, c);
    return c;
  }

  // ================== main draw ==================
  draw(game, dt) {
    this.t += dt;
    const g = this.ctx, W = this.W, H = this.H, s = PPM * this.zoom;
    this.s = s;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#0b0d0c'; g.fillRect(0, 0, W, H);
    const shake = game.shake || 0;
    const sx = shake > 0 ? (Math.sin(this.t * 47) * shake * 0.6 + Math.sin(this.t * 31) * shake * 0.4) * s : 0;
    const sy = shake > 0 ? (Math.cos(this.t * 53) * shake * 0.6 + Math.cos(this.t * 29) * shake * 0.4) * s : 0;
    const ox = W / 2 - this.cam.x * s + sx, oy = H / 2 - this.cam.z * s + sy;

    this.drawGround(g, ox, oy, s);
    this.drawFloors(g);
    this.drawBackWalls(g);
    this.drawBushesAndBlotches(g);
    this.drawSorted(g, game, dt);
    this.drawParticles(g, game, false);
    this.drawLighting(g, game, dt);
    this.drawParticles(g, game, true);
  }

  patternFill(g, pat, ox, oy, s, rect, alpha) {
    g.save();
    g.beginPath(); g.rect(rect.x, rect.y, rect.w, rect.h); g.clip();
    if (alpha != null) g.globalAlpha = alpha;
    const m = new DOMMatrix().translate(ox, oy).scale(s / 256 * 1.15);
    pat.setTransform(m);
    g.fillStyle = pat;
    g.fillRect(rect.x, rect.y, rect.w, rect.h);
    g.restore();
  }

  drawGround(g, ox, oy, s) {
    const W = this.W, H = this.H;
    // dirt base
    this.patternFill(g, this.patDirt, ox, oy, s, { x: 0, y: 0, w: W, h: H });
    // overall dark ground shading
    g.fillStyle = 'rgba(10,10,8,0.14)'; g.fillRect(0, 0, W, H);

    // yard area (packed earth)
    const yr = { x: this.X(YARD.x0), y: this.Y(YARD.z0), w: (YARD.x1 - YARD.x0) * s, h: (YARD.z1 - YARD.z0) * s };
    this.patternFill(g, this.patDirt, ox, oy, s, yr, 0.55);
    g.fillStyle = 'rgba(120,104,82,0.10)'; g.fillRect(yr.x, yr.y, yr.w, yr.h);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = Math.max(1, 0.08 * s); g.strokeRect(yr.x, yr.y, yr.w, yr.h);

    // road
    for (const r of this.world.roads) {
      const rx = this.X(r.x0), ry = this.Y(r.z0), rw = (r.x1 - r.x0) * s, rh = (r.z1 - r.z0) * s;
      // worn edges
      const grad = g.createLinearGradient(0, ry - 1.2 * s, 0, ry + rh + 1.2 * s);
      grad.addColorStop(0, 'rgba(46,38,28,0)'); grad.addColorStop(0.16, 'rgba(40,34,26,0.55)');
      grad.addColorStop(0.35, 'rgba(40,34,26,0)'); grad.addColorStop(0.65, 'rgba(40,34,26,0)');
      grad.addColorStop(0.84, 'rgba(40,34,26,0.55)'); grad.addColorStop(1, 'rgba(46,38,28,0)');
      g.fillStyle = grad; g.fillRect(rx, ry - 1.2 * s, rw, rh + 2.4 * s);
      this.patternFill(g, this.patAsphalt, ox, oy, s, { x: rx, y: ry, w: rw, h: rh });
      // dusty overlays on the road edges + centre line
      const edge = g.createLinearGradient(0, ry, 0, ry + rh);
      edge.addColorStop(0, 'rgba(70,56,38,0.45)'); edge.addColorStop(0.12, 'rgba(70,56,38,0)');
      edge.addColorStop(0.88, 'rgba(70,56,38,0)'); edge.addColorStop(1, 'rgba(70,56,38,0.45)');
      g.fillStyle = edge; g.fillRect(rx, ry, rw, rh);
      // worn dashed centre line
      const cz = (r.z0 + r.z1) / 2;
      g.fillStyle = 'rgba(190,168,110,0.30)';
      const dash = 2.6 * s, gap = 3.2 * s;
      const startX = Math.floor((this.cam.x - W / s) / (dash + gap)) * (dash + gap);
      for (let x = startX; x < this.cam.x + W / s; x += dash + gap) {
        g.fillRect(this.X(x), this.Y(cz) - 0.09 * s, dash, 0.18 * s);
      }
    }
  }

  drawFloors(g) {
    const s = this.s;
    for (const b of this.world.buildings) {
      const x = this.X(b.x0 + WALL_T), y = this.Y(b.z0 + WALL_T);
      const w = (b.x1 - b.x0 - 2 * WALL_T) * s, h = (b.z1 - b.z0 - 2 * WALL_T) * s;
      // outer drop shadow
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(this.X(b.x0) + 0.5 * s, this.Y(b.z0) + 0.6 * s, (b.x1 - b.x0) * s, (b.z1 - b.z0) * s);
      // floor texture clipped to inner area
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      g.globalAlpha = 1;
      const pat = b.floor === 'wood' ? this.patWood : this.patPlaster;
      pat.setTransform(new DOMMatrix().translate(x, y).scale(s / 256 * 0.9));
      g.fillStyle = pat; g.fillRect(x, y, w, h);
      // darken edges inside
      const gr = g.createLinearGradient(x, y, x, y + h);
      gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.14, 'rgba(0,0,0,0.12)');
      gr.addColorStop(0.86, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.4)');
      g.fillStyle = gr; g.fillRect(x, y, w, h);
      g.restore();
    }
  }

  wallStyle(kind) {
    return kind === 'home'
      ? { top: ['#8a7c69', '#6d6152'], face: ['#4a4238', '#2b2620'], line: 'rgba(20,16,12,0.35)' }
      : { top: ['#6c533a', '#4d3a28'], face: ['#33261a', '#1c140e'], line: 'rgba(10,7,5,0.45)' };
  }

  drawWallPoly(g, x0, z0, x1, z1, horizontal, style) {
    const s = this.s;
    let X0 = this.X(x0), Y0 = this.Y(z0), X1 = this.X(x1), Y1 = this.Y(z1);
    if (horizontal && X0 > X1) { [X0, X1] = [X1, X0]; }
    if (!horizontal && Y0 > Y1) { [Y0, Y1] = [Y1, Y0]; }
    const w = X1 - X0, h = Y1 - Y0;
    // top face
    const tg = g.createLinearGradient(0, Y0, 0, Y1);
    tg.addColorStop(0, style.top[0]); tg.addColorStop(1, style.top[1]);
    g.fillStyle = tg; g.fillRect(X0, Y0, w, h);
    // bevel highlight top edge
    g.fillStyle = 'rgba(255,240,210,0.22)';
    g.fillRect(X0, Y0, w, Math.max(1, 0.05 * s));
    // segment lines (planks/bricks)
    g.strokeStyle = style.line; g.lineWidth = Math.max(1, 0.035 * s);
    if (horizontal) {
      for (let x = x0 + 0.6; x < x1; x += 0.6) { g.beginPath(); g.moveTo(this.X(x), Y0); g.lineTo(this.X(x), Y1); g.stroke(); }
    } else {
      for (let z = z0 + 0.6; z < z1; z += 0.6) { g.beginPath(); g.moveTo(X0, this.Y(z)); g.lineTo(X1, this.Y(z)); g.stroke(); }
    }
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 1; g.strokeRect(X0 + 0.5, Y0 + 0.5, w - 1, h - 1);
  }

  drawWallFace(g, w, horizontal, style) {
    // south-facing vertical face that gives the wall visual height
    const s = this.s;
    const face = WALL_FACE;
    if (horizontal) {
      const x0 = this.X(w.x0), x1 = this.X(w.x1), y = this.Y(w.z1), fh = face * s;
      // ground shadow
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x0 + 0.15 * s, y, x1 - x0, fh * 0.5);
      const gr = g.createLinearGradient(0, y, 0, y + fh);
      gr.addColorStop(0, style.face[0]); gr.addColorStop(1, style.face[1]);
      g.fillStyle = gr; g.fillRect(x0, y, x1 - x0, fh);
      // horizontal plank lines
      g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = Math.max(1, 0.03 * s);
      for (let k = 1; k < 3; k++) { g.beginPath(); g.moveTo(x0, y + (fh * k) / 3); g.lineTo(x1, y + (fh * k) / 3); g.stroke(); }
      g.fillStyle = 'rgba(255,235,200,0.10)'; g.fillRect(x0, y, x1 - x0, Math.max(1, 0.03 * s));
    } else {
      // side walls: small face on the outer side
      const y0 = this.Y(w.z0), y1 = this.Y(w.z1), fh = face * s * 0.55;
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(this.X(w.x1), y0, fh * 0.45, y1 - y0);
      g.fillStyle = style.face[1];
      g.fillRect(this.X(w.x1), y0, Math.max(2, 0.16 * s), y1 - y0);
    }
  }

  drawBackWalls(g) {
    const s = this.s;
    for (const b of this.world.buildings) {
      const style = this.wallStyle(b.id === 'home' ? 'home' : 'cabin');
      for (const w of b.walls) {
        if (w.kind === 's') continue;
        const horiz = w.kind === 'n';
        this.drawWallPoly(g, w.x0, w.z0, w.x1, w.z1, horiz, style);
        if (w.kind === 'w') {
          g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(this.X(w.x1), this.Y(w.z0), 0.12 * s, (w.z1 - w.z0) * s);
        }
        if (w.kind === 'e') {
          g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(this.X(w.x0) - 0.12 * s, this.Y(w.z0), 0.12 * s, (w.z1 - w.z0) * s);
        }
      }
      // windows on the north wall (glowing)
      const n = b.walls[0];
      const wc = b.id === 'home' ? 2 : 1;
      for (let i = 0; i < wc; i++) {
        const wx = b.x0 + (b.x1 - b.x0) * ((i + 0.5) / wc) - 0.55;
        const x = this.X(wx), y = this.Y(n.z0);
        g.fillStyle = b.id === 'home' ? '#ffbf66' : '#c58c3e';
        g.fillRect(x, y + 0.04 * s, 1.1 * s, WALL_T * s * 0.92);
        g.fillStyle = 'rgba(20,14,8,0.85)';
        g.fillRect(x + 0.52 * s, y + 0.04 * s, 0.06 * s, WALL_T * s * 0.92);
        g.fillRect(x, y + 0.04 * s, 1.1 * s, Math.max(1, 0.05 * s));
      }
    }
  }

  drawBushesAndBlotches(g) {
    const s = this.s, t = this.t;
    // subtle ground blotches
    for (const b of this.world.blotches) {
      const x = this.X(b.x), y = this.Y(b.z);
      if (x < -80 || x > this.W + 80 || y < -80 || y > this.H + 80) continue;
      g.fillStyle = b.kind === 0 ? `rgba(20,16,10,${b.a})` : `rgba(110,96,70,${b.a * 0.5})`;
      g.beginPath(); g.ellipse(x, y, b.r * s, b.r * 0.62 * s, 0, 0, 7); g.fill();
    }
    for (const b of this.world.bushes) {
      const x = this.X(b.x), y = this.Y(b.z);
      if (x < -40 || x > this.W + 40 || y < -40 || y > this.H + 40) continue;
      const r = b.scale * 0.5 * s;
      const sway = Math.sin(t * 0.9 + b.x * 0.7) * 0.06 * r;
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.beginPath(); g.ellipse(x + r * 0.2, y + r * 0.22, r * 0.95, r * 0.5, 0, 0, 7); g.fill();
      // dry grass tuft
      const cols = b.v < 0.5 ? ['#5b5236', '#6e6340', '#4a442c'] : ['#4d5638', '#5f6a44', '#3c452c'];
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (i - 4) * 0.24 + Math.sin(t * 1.1 + i + b.x) * 0.06;
        g.strokeStyle = cols[i % 3]; g.lineWidth = Math.max(1, r * 0.11); g.lineCap = 'round';
        g.beginPath(); g.moveTo(x + sway, y);
        g.quadraticCurveTo(x + Math.cos(a) * r * 0.8 + sway, y + Math.sin(a) * r * 0.9, x + Math.cos(a) * r * 1.25 + sway * 2, y + Math.sin(a) * r * 1.15);
        g.stroke();
      }
    }
  }

  // ================== sorted entities ==================
  drawSorted(g, game, dt) {
    const s = this.s, w = this.world;
    const list = [];
    const viewPad = 4;
    const halfW = this.W / s / 2 + viewPad, halfH = this.H / s / 2 + viewPad;
    const vis = (x, z) => Math.abs(x - this.cam.x) < halfW && Math.abs(z - this.cam.z) < halfH;

    // south walls (with face)
    for (const b of w.buildings) {
      if (!vis((b.x0 + b.x1) / 2, b.z1)) continue;
      for (const wl of b.walls) {
        if (wl.kind === 's') list.push({ sy: wl.z1 + 0.02, fn: () => { const st = this.wallStyle(b.id === 'home' ? 'home' : 'cabin'); this.drawWallFace(g, wl, true, st); this.drawWallPoly(g, wl.x0, wl.z0, wl.x1, wl.z1, true, st); } });
      }
      // door frame posts
      const fx0 = b.door.x0, fx1 = b.door.x1;
      list.push({ sy: b.z1 + 0.01, fn: () => this.drawDoorFrame(g, b) });
    }
    // fences
    for (const f of w.fences) {
      const cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2;
      if (!vis(cx, cz)) continue;
      const vertical = (f.z1 - f.z0) > (f.x1 - f.x0);
      if (vertical) {
        list.push({ sy: f.z0 + 0.1 * (f.z0 > this.cam.z ? 0 : (f.z1 - f.z0)) + (f.z0 > this.cam.z ? 0 : 0), fn: () => this.drawFence(g, f, true) });
      } else {
        // split into short segments so characters between posts sort correctly
        for (let x = f.x0; x < f.x1 - 0.01; x += 1.5) {
          const seg = { x0: x, x1: Math.min(f.x1, x + 1.5), z0: f.z0, z1: f.z1 };
          list.push({ sy: seg.z1 + 0.03, fn: () => this.drawFence(g, seg, false) });
        }
      }
    }
    // home furniture
    for (const f of w.homeFurniture) {
      if (!vis(f.x, f.z)) continue;
      list.push({ sy: f.z1, fn: () => this.drawFurniture(g, f, game) });
    }
    // containers
    for (const c of w.containers) {
      if (!vis(c.x, c.z)) continue;
      list.push({ sy: c.z + (c.type === 'wreck' ? 0.4 : c.type === 'body' ? 0.05 : 0.18), fn: () => this.drawContainer(g, c, game) });
    }
    // trees & rocks
    for (const t of w.trees) {
      if (!vis(t.x, t.z)) continue;
      list.push({ sy: t.z + 0.25, fn: () => this.drawTree(g, t) });
    }
    for (const r of w.rocks) {
      if (!vis(r.x, r.z)) continue;
      list.push({ sy: r.z + 0.3, fn: () => this.drawRock(g, r) });
    }
    // rashid
    if (game.rashid && vis(game.rashid.x, game.rashid.z)) {
      list.push({ sy: game.rashid.z, fn: () => this.drawChar(g, game.rashid, dt) });
    }
    // enemies
    for (const e of game.enemies) {
      if (!vis(e.x, e.z)) continue;
      list.push({ sy: e.z, fn: () => this.drawEnemy(g, e, dt) });
    }
    // player
    if (game.player) list.push({ sy: game.player.z + 0.001, fn: () => this.drawChar(g, game.player, dt) });

    list.sort((a, b) => a.sy - b.sy);
    for (const it of list) it.fn();
  }

  drawDoorFrame(g, b) {
    const s = this.s, style = this.wallStyle(b.id === 'home' ? 'home' : 'cabin');
    const x0 = this.X(b.door.x0), x1 = this.X(b.door.x1), y = this.Y(b.z1 - WALL_T);
    const fh = WALL_FACE * s;
    // side jambs
    g.fillStyle = style.face[0];
    g.fillRect(x0 - 0.12 * s, y - 0.08 * s, 0.14 * s, WALL_T * s + fh * 0.9);
    g.fillRect(x1 - 0.02 * s, y - 0.08 * s, 0.14 * s, WALL_T * s + fh * 0.9);
    // glowing threshold strip
    g.fillStyle = 'rgba(255,176,86,0.18)';
    g.fillRect(x0, this.Y(b.z1), x1 - x0, 0.16 * s);
    // open door leaf swung inward
    g.save();
    g.translate(x0 + 0.06 * s, y + 0.1 * s);
    g.transform(1, 0, -0.35, 0.85, 0, 0);
    g.fillStyle = '#3c2c1c'; g.fillRect(0, 0, 0.9 * s, 0.1 * s);
    g.restore();
  }

  drawFence(g, f, vertical) {
    const s = this.s;
    if (vertical) {
      const x = (f.x0 + f.x1) / 2;
      const y0 = this.Y(f.z0), y1 = this.Y(f.z1), x0 = this.X(f.x0), x1 = this.X(f.x1);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(this.X(x + 0.12), y0, 0.3 * s, y1 - y0);
      g.fillStyle = '#3a2c1d'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
      g.fillStyle = 'rgba(255,230,190,0.12)'; g.fillRect(x0, y0, Math.max(1, 0.05 * s), y1 - y0);
      for (let z = f.z0 + 1.5; z < f.z1; z += 1.5) {
        g.fillStyle = '#2a1f14'; g.fillRect(this.X(x0), this.Y(z) - 0.09 * s, (x1 - x0) + 0.1 * s, 0.2 * s);
        g.fillStyle = 'rgba(255,230,190,0.15)'; g.fillRect(this.X(x0), this.Y(z) - 0.09 * s, (x1 - x0) + 0.1 * s, Math.max(1, 0.03 * s));
      }
    } else {
      const fx = f.x0, fw = f.x1 - f.x0;
      const x0 = this.X(fx), y = this.Y(f.z1), h = 0.42 * s;
      // shadow on the ground
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x0 + 0.12 * s, y, fw * s, h * 0.55);
      // posts
      g.fillStyle = '#33261a'; g.fillRect(x0, this.Y(f.z0), 0.16 * s, (f.z1 - f.z0) * s + h * 0.4);
      g.fillRect(x0 + fw * s - 0.16 * s, this.Y(f.z0), 0.16 * s, (f.z1 - f.z0) * s + h * 0.4);
      // rail + face
      const gr = g.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, '#54402c'); gr.addColorStop(0.35, '#3d2e1f'); gr.addColorStop(1, '#1f160e');
      g.fillStyle = gr; g.fillRect(x0, y, fw * s, h);
      // planks
      g.strokeStyle = 'rgba(10,7,4,0.5)'; g.lineWidth = Math.max(1, 0.03 * s);
      for (let k = 1; k < 3; k++) { g.beginPath(); g.moveTo(x0, y + (h * k) / 3); g.lineTo(x0 + fw * s, y + (h * k) / 3); g.stroke(); }
      g.fillStyle = 'rgba(255,225,180,0.18)'; g.fillRect(x0, this.Y(f.z0), fw * s, Math.max(1, 0.05 * s));
    }
  }

  drawFurniture(g, f, game) {
    const s = this.s;
    const x = this.X(f.x0), y = this.Y(f.z0), w = (f.x1 - f.x0) * s, h = (f.z1 - f.z0) * s;
    const lift = 0.34 * s; // visual top offset to feel elevated
    // shadow
    g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(x + 0.1 * s, y + lift * 0.9 + 0.06 * s, w, h);
    // legs (front face)
    const fx0 = x, fy = y + h - lift * 0.25;
    g.fillStyle = '#241a12';
    g.fillRect(fx0 + 0.06 * s, fy, w - 0.12 * s, lift * 0.9);
    if (f.kind === 'bed') {
      g.fillStyle = '#5d5648'; g.fillRect(x, y + lift * 0.2, w, h - lift * 0.2);
      g.fillStyle = '#7a7262'; g.fillRect(x + 0.05 * s, y + lift * 0.15, w - 0.1 * s, h * 0.42);
      g.fillStyle = '#9c927c'; g.fillRect(x + 0.14 * s, y + lift * 0.2, w * 0.28, h * 0.32);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, y + lift * 0.2 + h * 0.55, w, 0.06 * s);
      return;
    }
    if (f.kind === 'sofa') {
      g.fillStyle = '#3f3227'; g.fillRect(x, y + lift * 0.15, w, h - lift * 0.15);
      g.fillStyle = '#4d3d2f'; g.fillRect(x + 0.08 * s, y + lift * 0.1, w - 0.16 * s, h * 0.62);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x + w / 2 - 1, y + lift * 0.1, 2, h * 0.62);
      return;
    }
    // wooden tops: table / shelf / cabinet
    const isTable = f.kind === 'table';
    const tg = g.createLinearGradient(0, y, 0, y + h);
    if (isTable) { tg.addColorStop(0, '#6a5238'); tg.addColorStop(1, '#4c3a26'); }
    else { tg.addColorStop(0, '#4f3c2a'); tg.addColorStop(1, '#33261a'); }
    g.fillStyle = tg; g.fillRect(x, y + h * (isTable ? 0.12 : 0), w, h * (isTable ? 0.88 : 0.92));
    // plank lines
    g.strokeStyle = 'rgba(15,10,6,0.45)'; g.lineWidth = 1;
    for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x, y + (h * k) / 4); g.lineTo(x + w, y + (h * k) / 4); g.stroke(); }
    g.fillStyle = 'rgba(255,235,200,0.16)'; g.fillRect(x, y + h * (isTable ? 0.12 : 0), w, Math.max(1, 0.045 * s));
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (isTable) this.drawMiningRig(g, f, game);
    if (f.kind === 'shelf') {
      for (let k = 0; k < 3; k++) {
        g.fillStyle = ['#5b4a34', '#4a5a3a', '#3d3d48'][k];
        g.fillRect(x + 0.25 * s, y + (0.3 + k * 0.75) * s, 0.5 * s, 0.35 * s);
      }
    }
  }

  drawMiningRig(g, f, game) {
    const rig = game.state.rig;
    const s = this.s;
    const cx = this.X(f.x + 0.35), cy = this.Y(f.z - 0.05);
    if (!rig.built) {
      // empty spot outline hint
      g.strokeStyle = 'rgba(255,190,110,0.25)'; g.setLineDash([4, 4]); g.lineWidth = 1;
      g.strokeRect(cx - 0.8 * s, cy - 0.35 * s, 1.6 * s, 0.7 * s); g.setLineDash([]);
      return;
    }
    // computer case (tower) seen from above + monitor + keyboard glow
    g.fillStyle = '#16191c'; g.fillRect(cx - 0.85 * s, cy - 0.4 * s, 0.55 * s, 0.8 * s);
    g.fillStyle = '#262d33'; g.fillRect(cx - 0.8 * s, cy - 0.35 * s, 0.45 * s, 0.7 * s);
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 2.2);
    // GPU glow inside the case
    g.fillStyle = `rgba(255,${110 + pulse * 60},40,${0.65 + pulse * 0.3})`;
    g.fillRect(cx - 0.72 * s, cy - 0.22 * s, 0.3 * s, 0.44 * s);
    // monitor (tilted slightly)
    g.save(); g.translate(cx + 0.35 * s, cy - 0.22 * s); g.rotate(-0.06);
    g.fillStyle = '#0c0f12'; g.fillRect(-0.5 * s, -0.28 * s, 1.0 * s, 0.56 * s);
    const mg = g.createLinearGradient(0, -0.26 * s, 0, 0.26 * s);
    mg.addColorStop(0, `rgba(${70 + pulse * 30},${200 + pulse * 40},${190},0.95)`); mg.addColorStop(1, 'rgba(20,90,110,0.95)');
    g.fillStyle = mg; g.fillRect(-0.45 * s, -0.23 * s, 0.9 * s, 0.46 * s);
    // tiny chart on the screen
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.4; g.beginPath();
    for (let k = 0; k <= 8; k++) {
      const px = -0.4 * s + (k / 8) * 0.8 * s, py = 0.12 * s - (Math.sin(k * 1.3 + this.t * 1.5) * 0.5 + 0.5) * 0.3 * s;
      k === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.stroke();
    g.restore();
    // keyboard
    g.fillStyle = '#1c2024'; g.fillRect(cx - 0.15 * s, cy + 0.32 * s, 0.85 * s, 0.2 * s);
  }

  drawContainer(g, c, game) {
    const s = this.s, info = CONTAINER_INFO[c.type];
    const x = this.X(c.x), y = this.Y(c.z);
    if (c.type === 'body') {
      // blood pool
      g.fillStyle = 'rgba(74,8,8,0.55)';
      g.beginPath(); g.ellipse(x + 0.1 * s, y + 0.25 * s, 1.25 * s, 0.62 * s, 0.2, 0, 7); g.fill();
      g.fillStyle = 'rgba(40,4,4,0.5)';
      g.beginPath(); g.ellipse(x - 0.15 * s, y + 0.2 * s, 0.8 * s, 0.36 * s, -0.1, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.beginPath(); g.ellipse(x + 0.15 * s, y + 0.3 * s, 1.3 * s, 0.5 * s, 0.05, 0, 7); g.fill();
      const seed = (c.id.charCodeAt(0) * 31 + c.id.length * 7) % 100;
      const ang = (seed / 100) * 0.9 - 0.45 + 1.35;
      const img = this.imgs.raider;
      const H = 1.95 * s, Wd = H * img.width / img.height;
      g.save(); g.translate(x, y + 0.05 * s); g.rotate(ang);
      g.globalAlpha = c.searched ? 0.55 : 0.92;
      g.filter = 'brightness(0.58) saturate(0.7)';
      g.drawImage(img, -Wd / 2, -Wd / 2 - 0.1 * s, Wd, Wd);
      g.restore();
      g.filter = 'none'; g.globalAlpha = 1;
      return;
    }
    if (c.type === 'wreck') {
      const img = c.searched ? this.tinted('car', '#000000', 0.35) : this.imgs.car;
      const wm = info.w * 2.1 * s, hm = wm * img.width / img.height;
      g.save(); g.translate(x + 0.25 * s, y + 0.4 * s);
      g.rotate((c.rot != null ? c.rot : (c.rot = ((c.x * 13.7 + c.z * 7.3) % 3.14))));
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.beginPath(); g.ellipse(0, 0, wm * 0.5, hm * 0.5, 0, 0, 7); g.fill();
      g.drawImage(img, -wm / 2, -hm / 2, wm, hm);
      g.restore();
      return;
    }
    // crate-like containers
    let img = this.imgs.crate;
    if (info.ink === 'metal') img = this.tinted('crate', '#4f6c7a', 0.5);
    else if (info.ink === 'dark') img = this.tinted('crate', '#241c16', 0.45);
    else if (info.ink === 'olive') img = this.tinted('crate', '#4d5c2c', 0.55);
    else if (info.ink === 'gold') img = this.tinted('crate', '#c58a2a', 0.4);
    if (c.searched) img = this.tinted(c.type === 'toolbox' ? 'crate' : 'crate', '#000000', 0.5);
    const wm = info.w * 1.55 * s, hm = wm * img.width / img.height;
    g.save(); g.translate(x, y);
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.beginPath(); g.ellipse(0.2 * s, 0.18 * s, wm * 0.46, hm * 0.3, 0, 0, 7); g.fill();
    g.rotate(0.03 * Math.sin(c.x * 3.1));
    g.drawImage(img, -wm / 2, -hm * 0.72, wm, hm);
    g.restore();
    // highlight pulse for unsearched containers when the player is close
    if (!c.searched && game.nearContainer === c) {
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 5);
      g.strokeStyle = `rgba(255,178,84,${0.45 + pulse * 0.45})`;
      g.lineWidth = Math.max(1.5, 0.07 * s);
      g.beginPath(); g.ellipse(x, y - hm * 0.1, wm * 0.62, hm * 0.55, 0, 0, 7); g.stroke();
      // small diamond marker above
      const my = y - hm * 0.95 - 0.35 * s - pulse * 0.08 * s;
      g.fillStyle = `rgba(255,196,110,${0.75 + pulse * 0.25})`;
      g.beginPath(); g.moveTo(x, my - 0.22 * s); g.lineTo(x + 0.18 * s, my); g.lineTo(x, my + 0.22 * s); g.lineTo(x - 0.18 * s, my); g.closePath(); g.fill();
    }
  }

  drawTree(g, t) {
    const s = this.s, img = this.imgs.tree;
    const x = this.X(t.x), y = this.Y(t.z);
    const wm = 5.6 * t.scale * s;
    // long soft shadow
    g.save();
    g.globalAlpha = 0.42;
    g.filter = 'brightness(0) blur(3px)';
    g.translate(x + 0.55 * t.scale * s, y + 0.75 * t.scale * s);
    g.rotate(t.rot * 0.3);
    g.drawImage(img, -wm / 2, -wm / 2, wm, wm);
    g.restore();
    g.save(); g.translate(x, y); g.rotate(t.rot * 0.15);
    g.drawImage(img, -wm / 2, -wm / 2 + 0.1 * s, wm, wm);
    g.restore();
  }

  drawRock(g, r) {
    const s = this.s, img = this.imgs.rock;
    const x = this.X(r.x), y = this.Y(r.z);
    const wm = 2.9 * r.scale * s, hm = wm * img.height / img.width;
    g.fillStyle = 'rgba(0,0,0,0.42)';
    g.beginPath(); g.ellipse(x + 0.3 * r.scale * s, y + hm * 0.2, wm * 0.44, hm * 0.24, 0, 0, 7); g.fill();
    g.save(); g.translate(x, y); g.rotate(r.rot * 0.08);
    g.drawImage(img, -wm / 2, -hm * 0.66, wm, hm);
    g.restore();
  }

  drawChar(g, ch, dt) {
    const img = this.imgs[ch.sprite] || this.imgs.hero_m;
    if (!img) return;
    const s = this.s;
    const x = this.X(ch.x), z = this.Y(ch.z);
    const H = (ch.h || 2.6) * s, Wd = H * img.width / img.height;
    // ground shadow
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.beginPath(); g.ellipse(x + 0.12 * s, z + 0.02 * s, Wd * 0.3, Wd * 0.13, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath(); g.ellipse(x + 0.2 * s, z + 0.06 * s, Wd * 0.44, Wd * 0.19, 0, 0, 7); g.fill();

    const moving = !!ch.moving;
    const walk = ch.walk || 0;
    const bob = moving ? Math.abs(Math.sin(walk)) * 0.095 * s : Math.sin((ch.idle || 0) * 1.7) * 0.012 * s;
    const tilt = moving ? Math.sin(walk) * 0.06 : 0;
    const flash = ch.hitFlash > 0;

    g.save();
    g.translate(x, z - bob);
    g.rotate(tilt);
    if (ch.flip) g.scale(-1, 1);
    if (flash) g.filter = 'brightness(2.6) saturate(0.5)';
    g.globalAlpha = ch.alpha != null ? ch.alpha : 1;
    const squash = 1 + (moving ? Math.sin(walk * 2) * 0.022 : 0);
    const HH = H * squash;
    if (moving) {
      // Animate the single painted sprite by splitting it at the hip line:
      // the upper body stays put while the legs (lower half) shift and shear
      // with the walk phase. The clip rectangles overlap by 1px so no seam
      // shows between the two halves.
      const hip = Math.round(HH * 0.55);
      const step = Math.sin(walk);
      // upper body
      g.save();
      g.beginPath(); g.rect(-Wd - 2, -HH - 2, Wd * 2 + 4, hip + 3); g.clip();
      g.drawImage(img, -Wd / 2, -HH, Wd, HH);
      g.restore();
      // lower body: horizontal shift + shear around the hip pivot
      g.save();
      g.beginPath(); g.rect(-Wd - 2, -HH + hip - 3, Wd * 2 + 4, HH - hip + 6); g.clip();
      g.translate(0, -HH + hip);
      g.transform(1, 0, -step * 0.09, 1, step * 0.06 * Wd, 0);
      g.translate(0, HH - hip);
      g.drawImage(img, -Wd / 2, -HH, Wd, HH);
      g.restore();
    } else {
      g.drawImage(img, -Wd / 2, -HH, Wd, HH);
    }
    g.restore();

    // movement dust puffs are emitted by the game
  }

  drawEnemy(g, e, dt) {
    if (e.dead) return;
    this.drawChar(g, e, dt);
    const s = this.s;
    const x = this.X(e.x), z = this.Y(e.z);
    // health bar when damaged or aggro
    if (e.hp < e.maxHp || e.aggro) {
      const w = 1.15 * s, h = Math.max(3, 0.1 * s), y = z - 2.85 * s;
      g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
      g.fillStyle = '#b3312a'; g.fillRect(x - w / 2, y, w * Math.max(0, e.hp / e.maxHp), h);
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x - w / 2, y, w * Math.max(0, e.hp / e.maxHp), h * 0.4);
    }
    if (e.aggro) {
      // red alert diamond over the head
      const y = z - 3.25 * s + Math.sin(this.t * 6) * 0.05 * s;
      g.fillStyle = '#e2492f';
      g.beginPath(); g.moveTo(x, y - 0.24 * s); g.lineTo(x + 0.2 * s, y); g.lineTo(x, y + 0.24 * s); g.lineTo(x - 0.2 * s, y); g.closePath(); g.fill();
      g.fillStyle = '#2a0704'; g.fillRect(x - 0.04 * s, y - 0.12 * s, 0.08 * s, 0.16 * s); g.fillRect(x - 0.04 * s, y + 0.07 * s, 0.08 * s, 0.06 * s);
    }
  }

  // ================== particles ==================
  drawParticles(g, game, over) {
    const s = this.s;
    for (const p of game.parts) {
      if (!!p.over !== over) continue;
      const k = p.life / p.max;
      const x = this.X(p.x), y = this.Y(p.z);
      if (p.kind === 'dust') {
        g.fillStyle = `rgba(150,134,108,${0.34 * k})`;
        g.beginPath(); g.ellipse(x, y, p.size * s * (1.7 - k), p.size * s * 0.55 * (1.7 - k), 0, 0, 7); g.fill();
      } else if (p.kind === 'blood') {
        g.fillStyle = `rgba(120,14,10,${0.85 * k})`;
        g.beginPath(); g.arc(x, y, p.size * s * (0.6 + (1 - k) * 0.7), 0, 7); g.fill();
      } else if (p.kind === 'spark') {
        g.fillStyle = `rgba(255,210,120,${k})`;
        g.fillRect(x - 0.04 * s, y - 0.04 * s, 0.08 * s, 0.08 * s);
      } else if (p.kind === 'text') {
        g.save();
        g.font = `700 ${Math.round(0.62 * s)}px "Vazirmatn", Tahoma, sans-serif`;
        g.textAlign = 'center';
        g.globalAlpha = Math.min(1, k * 1.6);
        g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.8)';
        g.strokeText(p.text, x, y - (1 - k) * 1.2 * s);
        g.fillStyle = p.color || '#ffd08a';
        g.fillText(p.text, x, y - (1 - k) * 1.2 * s);
        g.restore();
      } else if (p.kind === 'flash') {
        // muzzle flash star
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.translate(x, y);
        g.rotate(p.rot || 0);
        const r = p.size * s * (0.6 + (1 - k) * 1.1);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
        gr.addColorStop(0, `rgba(255,240,190,${k})`); gr.addColorStop(0.4, `rgba(255,170,70,${k * 0.8})`); gr.addColorStop(1, 'rgba(255,120,30,0)');
        g.fillStyle = gr;
        g.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const rr = i % 2 === 0 ? r : r * 0.36;
          g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        g.closePath(); g.fill();
        g.restore();
      } else if (p.kind === 'tracer') {
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = `rgba(255,214,140,${k * 0.85})`;
        g.lineWidth = Math.max(1.5, 0.07 * s);
        g.beginPath(); g.moveTo(this.X(p.x0), this.Y(p.z0)); g.lineTo(this.X(p.x1), this.Y(p.z1)); g.stroke();
        g.restore();
      }
    }
  }

  // ================== dusk lighting & light pools ==================
  drawLighting(g, game, dt) {
    const W = this.W, H = this.H, s = this.s;
    // global dusk multiply
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = '#c9c2b5';
    g.fillRect(0, 0, W, H);
    g.restore();

    // warm light pools
    g.save();
    g.globalCompositeOperation = 'lighter';
    const pool = (wx, wz, radius, rgb, a) => {
      const x = this.X(wx), y = this.Y(wz), r = radius * s;
      if (x < -r || x > W + r || y < -r || y > H + r) return;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.55, `rgba(${rgb},${a * 0.35})`); gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    };
    const flick = 0.9 + 0.1 * Math.sin(this.t * 9.3) * Math.sin(this.t * 3.1);
    // home windows + door lantern
    pool(0, 5.6, 6.2, '255,166,84', 0.20 * flick);
    pool(-3.1, -4.4, 5.0, '255,170,90', 0.12 * flick);
    pool(3.1, -4.4, 5.0, '255,170,90', 0.12 * flick);
    // mining rig glow
    if (game.state.rig.built) {
      const pulse = 0.75 + 0.25 * Math.sin(this.t * 2.2);
      pool(3.65, -2.75, 4.0, '90,220,210', 0.20 * pulse);
    }
    // soft ambient moon light around the player so the area stays readable
    if (game.player) pool(game.player.x, game.player.z - 0.6, 9.5, '150,165,185', 0.09);
    // player flash light during shooting
    if (game.player && game.flash > 0) {
      pool(game.player.x, game.player.z - 0.8, 7.5, '255,190,110', 0.35 * Math.min(1, game.flash / 0.08));
    }
    // cabin windows
    for (const b of this.world.buildings) {
      if (b.id === 'home') continue;
      pool((b.x0 + b.x1) / 2, b.z0, 4.2, '220,150,70', 0.10 * flick);
    }
    g.restore();

    // cinematic vignette
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(4,6,10,0)'); vg.addColorStop(1, 'rgba(4,6,10,0.5)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);

    // drifting embers
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 22; i++) {
      const sd = i * 131.7;
      const px = ((Math.sin(this.t * (0.08 + (i % 5) * 0.012) + sd) * 0.5 + 0.5) * W + this.t * (6 + (i % 3) * 4)) % W;
      const py = ((Math.cos(this.t * (0.06 + (i % 4) * 0.01) + sd * 1.7) * 0.5 + 0.5) * H - this.t * (10 + (i % 3) * 6)) % H;
      const yy = py < 0 ? py + H : py;
      const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(this.t * 3 + i));
      g.fillStyle = `rgba(255,150,70,${a * 0.55})`;
      g.beginPath(); g.arc(px, yy, 1.2 + (i % 3) * 0.7, 0, 7); g.fill();
    }
    g.restore();
  }
}

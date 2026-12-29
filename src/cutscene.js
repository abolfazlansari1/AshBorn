// Ash Born — cinematic intro (2D): masked men bring the survivor by van, throw them down,
// the survivor gets up, walks into the house and meets Rashid who explains the shelter.
const EXTERIOR_END = 24.5;
const TOTAL = 44.5;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const ease = (k) => k * k * (3 - 2 * k);
const easeOut = (k) => 1 - Math.pow(1 - k, 2.4);

const SUBS = [
  // exterior
  { t: 0.6, d: 3.6, text: 'شب بود؛ ون سیاه از جادهٔ خاکی به سمت خانه رسید.' },
  { t: 5.6, d: 3.4, text: 'ماسک‌دارها در ون را باز کردند و تو را بیرون کشیدند.' },
  { t: 9.6, d: 3.2, text: 'تو را روی خاک انداختند و بعد بی‌حرف برگشتند.' },
  { t: 13.4, d: 3.0, text: 'ون رفت و تو تنها ماندی…' },
  { t: 17.6, d: 3.4, text: 'به سختی بلند شدی. تنها چراغ روشن، خانهٔ انتهای جاده بود.' },
  // interior
  { t: 26.0, d: 3.4, text: 'رشید: «خوبه که بیداری. من رشیدم؛ این خانه حالا مال خودت است.»' },
  { t: 29.6, d: 3.2, text: 'رشید: «اینجا امن است. بیرون فقط ویرانی است و مهاجم‌ها.»' },
  { t: 33.0, d: 3.6, text: 'رشید: «جعبه‌ها، ماشین‌های خراب و جسدها را بگرد؛ هر چیزی ارزش برداشتن دارد.»' },
  { t: 36.8, d: 3.4, text: 'رشید: «کارت گرافیک کمیاب است؛ از معمولی تا افسانه‌ای. جمع‌شان کن.»' },
  { t: 40.4, d: 3.8, text: 'رشید: «با کیس، مادربورد، پاور و مانیتور همین‌جا ماینر بساز تا برایت سکه بسازد.»' },
];

export class Cutscene2D {
  constructor(canvas, imgs, gender, { onSub, onTitle, onDone }) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.imgs = imgs;
    this.heroKey = gender === 'f' ? 'hero_f' : 'hero_m';
    this.heroName = gender === 'f' ? '' : '';
    this.onSub = onSub; this.onTitle = onTitle; this.onDone = onDone;
    this.t0 = 0; this.raf = 0; this.done = false; this.running = false;
    this.embers = Array.from({ length: 46 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 0.4 + Math.random() * 1.4, p: Math.random() * 6.28, v: 0.02 + Math.random() * 0.05 }));
    this.resize = this.resize.bind(this);
    this.loop = this.loop.bind(this);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * dpr); this.canvas.height = Math.floor(this.h * dpr);
    this.dpr = dpr;
  }

  start() {
    this.resize();
    window.addEventListener('resize', this.resize);
    this.t0 = performance.now();
    this.running = true; this.done = false;
    this.lastSub = null; this.lastTitle = null;
    this.raf = setInterval(() => this.loop(performance.now()), 16);
  }

  stop() {
    this.running = false;
    clearInterval(this.raf);
    window.removeEventListener('resize', this.resize);
    this.onSub?.('');
    this.onTitle?.('');
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.stop();
    this.onDone?.();
  }

  loop(now) {
    if (!this.running) return;
    const t = (now - this.t0) / 1000;
    if (t >= TOTAL) { this.draw(TOTAL); this.finish(); return; }
    this.draw(t);
    // subtitles
    let sub = '';
    for (const s of SUBS) if (t >= s.t && t < s.t + s.d) sub = s.text;
    if (sub !== this.lastSub) { this.lastSub = sub; this.onSub?.(sub); }
    const title = t < EXTERIOR_END ? (t < 17 ? 'جادهٔ خاکی — شب' : 'جلوی خانه') : 'خانه — داخل';
    if (title !== this.lastTitle) { this.lastTitle = title; this.onTitle?.(title); }
  }

  // camera mapping: design space 1000 x 562, cover-fit centered on focus
  setup(g, camX, camY, zoom, shakeX = 0, shakeY = 0) {
    const W = this.w, H = this.h;
    // landscape: cover-fill the screen; portrait: fit the whole scene across the screen width
    const portrait = W / H < 1.05;
    const sc = (portrait ? W / 1000 : Math.max(W / 1000, H / 562)) * zoom;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.translate(W / 2 + shakeX, H / 2 + shakeY);
    g.scale(sc, sc);
    g.translate(-camX, -camY);
    return sc;
  }

  draw(t) {
    const g = this.g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = '#050607'; g.fillRect(0, 0, this.w, this.h);
    if (t < EXTERIOR_END) this.drawExterior(g, t);
    else this.drawInterior(g, t - EXTERIOR_END);
    // fade to black at the very end
    const fadeOut = seg(t, TOTAL - 1.4, TOTAL);
    if (fadeOut > 0) { g.fillStyle = `rgba(0,0,0,${fadeOut})`; g.fillRect(0, 0, this.w, this.h); }
  }

  // ============================================================ EXTERIOR
  drawExterior(g, t) {
    // camera: slow pan toward house with gentle push-in
    const camX = lerp(470, 560, ease(seg(t, 0, EXTERIOR_END)));
    const camY = lerp(285, 296, ease(seg(t, 0, EXTERIOR_END)));
    const zoom = lerp(1.06, 1.16, ease(seg(t, 0, EXTERIOR_END)));
    // landing shake
    const landT = 12.35;
    const sh = t > landT ? Math.max(0, 1 - (t - landT) / 0.45) : 0;
    const shx = sh * 9 * Math.sin(t * 70), shy = sh * 6 * Math.cos(t * 55);
    this.setup(g, camX, camY, zoom, shx, shy);

    // ---- sky ----
    const sky = g.createLinearGradient(0, -160, 0, 430);
    sky.addColorStop(0, '#070a0e'); sky.addColorStop(0.42, '#0c1218'); sky.addColorStop(0.62, '#1c242b'); sky.addColorStop(0.8, '#4a3a2e'); sky.addColorStop(1, '#7a5634');
    g.fillStyle = sky; g.fillRect(-600, -1600, 2200, 1620);
    // moon glow
    let rg0 = g.createLinearGradient(0, 400, 0, 440);
    rg0.addColorStop(0, 'rgba(0,0,0,0)'); rg0.addColorStop(1, 'rgba(0,0,0,0)');
    void rg0;
    // moon glow
    let rg = g.createRadialGradient(780, 120, 0, 780, 120, 260);
    rg.addColorStop(0, 'rgba(210,220,225,0.34)'); rg.addColorStop(0.25, 'rgba(150,170,185,0.14)'); rg.addColorStop(1, 'rgba(120,140,160,0)');
    g.fillStyle = rg; g.fillRect(400, -200, 800, 700);
    g.fillStyle = 'rgba(225,228,220,0.75)'; g.beginPath(); g.arc(780, 120, 26, 0, 7); g.fill();
    // stars
    for (let i = 0; i < 70; i++) {
      const sx = (i * 197.3) % 1200 - 100, sy = (i * 83.7) % 230;
      const tw = 0.35 + 0.35 * Math.sin(t * 1.5 + i);
      g.fillStyle = `rgba(220,225,230,${tw * 0.6})`;
      g.fillRect(sx, sy, 1.6, 1.6);
    }
    // distant hills
    g.fillStyle = '#0f1418';
    g.beginPath(); g.moveTo(-200, 400); g.lineTo(-50, 330); g.lineTo(120, 365); g.lineTo(260, 310); g.lineTo(420, 360); g.lineTo(560, 330); g.lineTo(680, 372); g.lineTo(820, 320); g.lineTo(980, 368); g.lineTo(1200, 330); g.lineTo(1200, 460); g.lineTo(-200, 460); g.closePath(); g.fill();
    g.fillStyle = '#0a0d0f';
    g.beginPath(); g.moveTo(-200, 420); g.lineTo(80, 392); g.lineTo(240, 410); g.lineTo(470, 388); g.lineTo(640, 412); g.lineTo(860, 392); g.lineTo(1200, 410); g.lineTo(1200, 500); g.lineTo(-200, 500); g.closePath(); g.fill();
    // dead tree silhouettes far left
    const deadTree = (x, s) => {
      g.save(); g.translate(x, 415); g.scale(s, s);
      g.strokeStyle = '#080a0b'; g.lineCap = 'round';
      const branch = (x0, y0, ang, len, wdt, depth) => {
        if (depth <= 0 || len < 3) return;
        const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
        g.lineWidth = wdt; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        branch(x1, y1, ang - 0.42 - Math.random() * 0.2, len * 0.7, wdt * 0.66, depth - 1);
        branch(x1, y1, ang + 0.38 + Math.random() * 0.22, len * 0.66, wdt * 0.62, depth - 1);
      };
      g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -70); g.stroke();
      branch(0, -70, -1.25, 44, 4.5, 4); branch(0, -70, -1.9, 40, 4.2, 4);
      g.restore();
    };
    deadTree(150, 1.25); deadTree(330, 0.9);

    // ---- ground ----
    const gr = g.createLinearGradient(0, 415, 0, 820);
    gr.addColorStop(0, '#3a2c1f'); gr.addColorStop(0.25, '#241a12'); gr.addColorStop(1, '#070504');
    g.fillStyle = gr; g.fillRect(-600, 415, 2200, 1500);
    // dirt road strip
    g.fillStyle = 'rgba(86,66,44,0.35)';
    g.beginPath(); g.moveTo(-200, 505); g.lineTo(1200, 470); g.lineTo(1200, 520); g.lineTo(-200, 560); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(20,14,9,0.5)'; g.lineWidth = 2;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-100 + i * 260, 540 - i * 8); g.lineTo(160 + i * 260, 530 - i * 8); g.stroke(); }

    // ---- house ----
    const hx = 640, hy = 300, hw = 250, hh = 150;
    // ground shadow
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.beginPath(); g.ellipse(hx + hw / 2, hy + hh + 28, hw * 0.62, 22, 0, 0, 7); g.fill();
    // body
    const bg = g.createLinearGradient(0, hy, 0, hy + hh);
    bg.addColorStop(0, '#2b231b'); bg.addColorStop(1, '#120e0b');
    g.fillStyle = bg; g.fillRect(hx, hy, hw, hh);
    // plank lines
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.4;
    for (let i = 1; i < 9; i++) { g.beginPath(); g.moveTo(hx, hy + (hh * i) / 9); g.lineTo(hx + hw, hy + (hh * i) / 9); g.stroke(); }
    // roof
    g.fillStyle = '#1c1611';
    g.beginPath(); g.moveTo(hx - 22, hy + 6); g.lineTo(hx + hw / 2 - 6, hy - 86); g.lineTo(hx + hw + 22, hy + 6); g.lineTo(hx + hw + 4, hy + 14); g.lineTo(hx + hw / 2 - 6, hy - 66); g.lineTo(hx - 4, hy + 14); g.closePath(); g.fill();
    g.strokeStyle = '#3c2f21'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#15100c'; g.fillRect(hx + hw - 58, hy - 74, 22, 52);
    // porch roof
    g.fillStyle = '#1d1610';
    g.beginPath(); g.moveTo(hx + 18, hy + 96); g.lineTo(hx + 104, hy + 96); g.lineTo(hx + 116, hy + 84); g.lineTo(hx + 8, hy + 84); g.closePath(); g.fill();
    // door (dark opening with warm rim)
    g.fillStyle = '#070504'; g.fillRect(hx + 34, hy + 100, 56, 96);
    g.strokeStyle = '#3e2f20'; g.lineWidth = 4; g.strokeRect(hx + 34, hy + 100, 56, 96);
    g.fillStyle = 'rgba(255,170,80,0.22)'; g.fillRect(hx + 34, hy + 100, 56, 96);
    // lit window
    const wx = hx + 150, wy = hy + 34, ww = 66, wh = 68;
    g.fillStyle = '#ffb454'; g.fillRect(wx, wy, ww, wh);
    const wg = g.createLinearGradient(wx, wy, wx, wy + wh);
    wg.addColorStop(0, 'rgba(255,230,170,0.9)'); wg.addColorStop(1, 'rgba(255,140,50,0.75)');
    g.fillStyle = wg; g.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
    g.strokeStyle = '#17110c'; g.lineWidth = 5; g.strokeRect(wx, wy, ww, wh);
    g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.moveTo(wx, wy + wh / 2); g.lineTo(wx + ww, wy + wh / 2); g.stroke();
    // curtain silhouette
    g.fillStyle = 'rgba(40,24,10,0.55)'; g.beginPath(); g.moveTo(wx + 3, wy + 3); g.lineTo(wx + 22, wy + 3); g.lineTo(wx + 10, wy + wh - 3); g.lineTo(wx + 3, wy + wh - 3); g.closePath(); g.fill();
    // porch lamp + light pool
    const lampX = hx + 62, lampY = hy + 94;
    g.fillStyle = '#ffd894'; g.beginPath(); g.arc(lampX, lampY, 5, 0, 7); g.fill();
    const lpool = (x, y, r, a) => {
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, `rgba(255,170,80,${a})`); grd.addColorStop(0.5, `rgba(255,140,60,${a * 0.35})`); grd.addColorStop(1, 'rgba(255,120,40,0)');
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore();
    };
    const flick = 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 3.3);
    lpool(wx + ww / 2, wy + wh / 2, 190, 0.34 * flick);
    lpool(lampX, lampY, 170, 0.42 * flick);
    // light spilling on the ground in front of the door
    g.save(); g.globalCompositeOperation = 'lighter';
    const spill = g.createRadialGradient(hx + 62, hy + 206, 0, hx + 62, hy + 206, 130);
    spill.addColorStop(0, `rgba(255,160,70,${0.3 * flick})`); spill.addColorStop(1, 'rgba(255,130,50,0)');
    g.fillStyle = spill; g.beginPath(); g.ellipse(hx + 62, hy + 210, 120, 34, 0, 0, 7); g.fill();
    g.restore();

    // ---- van motion ----
    const vanIn = easeOut(seg(t, 0.2, 5.2));
    const vanOut = ease(seg(t, 15.9, 19.4));
    let vanX = lerp(-260, 300, vanIn);
    vanX = lerp(vanX, -420, vanOut);
    const driving = t < 5.15 || (t > 15.9 && t < 19.4);
    const bob = driving ? Math.sin(t * 24) * 1.6 : Math.sin(t * 3) * 0.5;
    const vanY = 452 + bob;

    // headlight beam on the road (in front of the van, to the right)
    if (t < 5.2 || (t < 6 && vanIn > 0.6)) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const beam = g.createLinearGradient(vanX + 172, 0, vanX + 520, 0);
      beam.addColorStop(0, 'rgba(255,226,160,0.34)'); beam.addColorStop(1, 'rgba(255,200,120,0)');
      g.fillStyle = beam;
      g.beginPath(); g.moveTo(vanX + 170, vanY - 10); g.lineTo(vanX + 520, vanY + 20); g.lineTo(vanX + 520, vanY + 62); g.lineTo(vanX + 170, vanY + 18); g.closePath(); g.fill();
      g.restore();
    }

    // ---- van drawing ----
    this.drawVan(g, vanX, vanY, t, driving);

    // ---- masked men + hero ----
    const raider = this.imgs.raider, heroImg = this.imgs[this.heroKey];
    const groundY = 548;
    // timeline
    const exitK = ease(seg(t, 5.4, 7.0));            // men appear beside the van
    const carryK = ease(seg(t, 7.0, 10.6));           // carry hero toward the drop spot
    const throwK = seg(t, 10.7, 11.35);               // hero flies
    const lieT = 11.35;
    // positions
    const vanSideX = vanX + 70;
    const dropX = 470;
    const menX = t < 10.7 ? lerp(vanSideX + 40, dropX - 44, carryK) : t < 12.3 ? lerp(dropX - 44, dropX - 30, seg(t, 10.7, 11.4)) : lerp(dropX - 30, vanSideX + 40, ease(seg(t, 12.5, 14.6)));
    const menReturning = t > 12.3;
    const menFade = t > 14.6 ? 1 - seg(t, 14.6, 15.6) : (t > 5.4 ? Math.min(1, exitK * 1.4) : 0);

    const drawMan = (x, y, h, phase, alpha, flip, dir) => {
      if (alpha <= 0.01) return;
      const w = h * (raider.width / raider.height);
      const bob2 = Math.abs(Math.sin(phase)) * 3;
      // shadow
      g.save(); g.globalAlpha = alpha; g.fillStyle = 'rgba(0,0,0,0.5)';
      g.beginPath(); g.ellipse(x, y, w * 0.34, 8, 0, 0, 7); g.fill(); g.restore();
      // cold rim light so the dark silhouette reads against the night
      g.save(); g.globalCompositeOperation = 'lighter';
      const rimG = g.createRadialGradient(x, y - h * 0.55, 0, x, y - h * 0.55, h * 0.72);
      rimG.addColorStop(0, `rgba(255,170,90,${0.20 * alpha})`); rimG.addColorStop(1, 'rgba(255,150,80,0)');
      g.fillStyle = rimG; g.beginPath(); g.arc(x, y - h * 0.55, h * 0.72, 0, 7); g.fill(); g.restore();
      g.save(); g.globalAlpha = alpha;
      const b = flip ? x + w / 2 : x - w / 2;
      if (flip) { g.translate(x, 0); g.scale(-1, 1); g.translate(-x, 0); }
      g.filter = 'brightness(0.82) saturate(0.85) contrast(1.06)';
      g.drawImage(raider, b, y - h - bob2, w, h);
      g.restore();
      void dir;
    };

    // hero carried / lying / getting up / walking in
    const heroH = 176;
    const heroW = heroH * (heroImg.width / heroImg.height);
    // state machine for hero
    let hx0, hy0, hRot = 0, hAlpha = 1, hFlip = false, hStandH = heroH;
    if (t < 7.0) { hx0 = null; }
    else if (t < 10.7) {
      // carried horizontally in the men's arms
      hx0 = menX + 4; hy0 = groundY - 114; hRot = Math.PI / 2 + 0.05;
    } else if (t < 11.35) {
      // thrown: arc from carried position to the ground at dropX
      const k = throwK;
      const x0 = dropX - 6, y0 = groundY - 114;
      hx0 = lerp(x0, dropX + 8, k); hy0 = lerp(y0, groundY - 18, k * k) - Math.sin(k * Math.PI) * 44;
      hRot = lerp(Math.PI / 2 + 0.05, -Math.PI / 2 + 0.08, k);
    } else if (t < 17.0) {
      // lying flat on the ground
      hx0 = dropX + 10; hy0 = groundY - 18; hRot = -Math.PI / 2 + 0.08;
    } else if (t < 19.0) {
      // getting up
      const k = ease(seg(t, 17.0, 19.0));
      hx0 = lerp(dropX + 10, dropX - 4, k); hy0 = lerp(groundY - 18, groundY - heroH / 2, k) - Math.sin(k * Math.PI) * 10; hRot = lerp(-Math.PI / 2 + 0.08, 0, k * k);
    } else {
      // walks into the house
      const k = ease(seg(t, 19.0, 22.6));
      hx0 = lerp(dropX - 4, hx + 62, k); hy0 = groundY - heroH / 2; hRot = 0; hFlip = false;
      if (t > 22.4) hAlpha = 1 - seg(t, 22.4, 23.2);
    }
    // dust on landing
    const sinceLand = t - 11.35;
    if (sinceLand >= 0 && sinceLand < 1.2) {
      const dk = sinceLand / 1.2;
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI * (0.15 + 0.7 * (i / 8));
        const r = 20 + dk * 70 * (0.6 + (i % 3) * 0.25);
        g.fillStyle = `rgba(150,130,100,${0.35 * (1 - dk)})`;
        g.beginPath(); g.ellipse(dropX + Math.cos(a) * r, groundY - 4 + Math.sin(a) * r * 0.35, 16 * (1 + dk), 8 * (1 + dk * 0.5), 0, 0, 7); g.fill();
      }
    }

    // draw the two men (behind the carried hero if carrying)
    const walkingMen = (t > 7.0 && t < 11.4) || menReturning;
    const phase = walkingMen ? t * 9 : 0;
    if (t > 5.4 && t < 16.2) {
      drawMan(menX - 30, groundY, 176, phase, menFade, menReturning);
      // hero drawn between the two men while carried
      if (hx0 != null && t < 11.35) this.drawHeroRot(g, heroImg, hx0, hy0, hRot, heroW, heroH, hAlpha, 0.82, true);
      drawMan(menX + 30, groundY + 4, 170, phase + 1.3, menFade, menReturning);
    }
    // hero (lying/rising/walking) after the throw
    if (hx0 != null && t >= 11.35) {
      const walking = t > 19.0;
      const bob = walking ? Math.abs(Math.sin(t * 9.5)) * 4 : 0;
      // ground shadow
      g.fillStyle = 'rgba(0,0,0,0.42)';
      g.beginPath(); g.ellipse(hx0 + 6, groundY + 4, walking ? 40 : 78, walking ? 12 : 20, 0, 0, 7); g.fill();
      if (walking) {
        g.save();
        g.globalAlpha = hAlpha;
        g.filter = 'brightness(0.98) saturate(0.95)';
        g.drawImage(heroImg, hx0 - heroW / 2, groundY - bob - heroH, heroW, heroH);
        g.restore();
      } else {
        this.drawHeroRot(g, heroImg, hx0, hy0, hRot, heroW, heroH, hAlpha, 0.86, true);
      }
    }

    // ---- fog layers ----
    for (let i = 0; i < 5; i++) {
      const fx = ((i * 260 + t * (8 + i * 2)) % 1500) - 250;
      const fy = 470 + i * 14;
      const fg = g.createRadialGradient(fx, fy, 0, fx, fy, 220);
      fg.addColorStop(0, 'rgba(150,160,170,0.07)'); fg.addColorStop(1, 'rgba(150,160,170,0)');
      g.fillStyle = fg; g.beginPath(); g.ellipse(fx, fy, 260, 42, 0, 0, 7); g.fill();
    }

    // ---- embers ----
    this.drawEmbers(g, t, 0.75);

    // ---- black fade in at the beginning, fade out at the end of exterior ----
    const fadeIn = 1 - seg(t, 0, 1.6);
    const fadeEnd = seg(t, EXTERIOR_END - 1.3, EXTERIOR_END);
    const fade = Math.max(fadeIn, fadeEnd);
    if (fade > 0) {
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.fillStyle = `rgba(0,0,0,${fade})`; g.fillRect(0, 0, this.w, this.h);
    }
  }

  drawHeroRot(g, img, x, y, rot, w, h, alpha, bright, centered) {
    g.save();
    g.globalAlpha = alpha;
    g.translate(x, y);
    g.rotate(rot);
    g.filter = `brightness(${bright}) saturate(0.95)`;
    if (centered) g.drawImage(img, -w / 2, -h / 2, w, h);
    else g.drawImage(img, -w / 2, -h, w, h);
    g.restore();
  }

  drawVan(g, x, y, t, driving) {
    g.save();
    g.translate(x, y);
    // ground shadow
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.beginPath(); g.ellipse(10, 34, 215, 20, 0, 0, 7); g.fill();
    // body
    const body = g.createLinearGradient(0, -96, 0, 26);
    body.addColorStop(0, '#2b3136'); body.addColorStop(0.4, '#181d21'); body.addColorStop(1, '#07090a');
    g.fillStyle = body;
    this.roundRect(g, -170, -96, 330, 122, 12); g.fill();
    // cabin (front) sloping hood on the right side (van faces right)
    g.beginPath(); g.moveTo(160, -96); g.lineTo(196, -62); g.lineTo(212, -10); g.lineTo(212, 26); g.lineTo(160, 26); g.closePath();
    g.fillStyle = '#14191d'; g.fill();
    g.beginPath(); g.moveTo(160, -96); g.lineTo(196, -62); g.lineTo(180, -60); g.lineTo(146, -90); g.closePath();
    g.fillStyle = '#2e363c'; g.fill();
    // side door (sliding door seam) + handles
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-20, -92); g.lineTo(-20, 22); g.moveTo(64, -92); g.lineTo(64, 22); g.stroke();
    g.fillStyle = '#3a4147'; g.fillRect(-40, -22, 16, 4); g.fillRect(44, -22, 16, 4);
    // windows
    const win = (wx, wy, ww, wh, r) => {
      g.fillStyle = '#0c1216'; this.roundRect(g, wx, wy, ww, wh, r); g.fill();
      const wg = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
      wg.addColorStop(0, 'rgba(90,110,125,0.55)'); wg.addColorStop(0.5, 'rgba(30,42,52,0.5)'); wg.addColorStop(1, 'rgba(70,90,100,0.3)');
      g.fillStyle = wg; this.roundRect(g, wx + 4, wy + 4, ww - 8, wh - 8, r); g.fill();
    };
    win(-140, -78, 66, 46, 6); win(70, -78, 62, 46, 6);
    // front windshield
    g.fillStyle = 'rgba(70,92,106,0.45)';
    g.beginPath(); g.moveTo(170, -72); g.lineTo(190, -60); g.lineTo(198, -38); g.lineTo(170, -38); g.closePath(); g.fill();
    // roof rack
    g.fillStyle = '#0d1114'; g.fillRect(-146, -108, 210, 8); g.fillRect(-138, -112, 6, 12); g.fillRect(-50, -112, 6, 12); g.fillRect(36, -112, 6, 12);
    // skid plate / lower trim
    g.fillStyle = '#0a0c0e'; g.fillRect(-176, 18, 392, 12);
    // wheels
    const wheel = (wx) => {
      const rot = driving ? t * 14 : 0;
      g.fillStyle = '#050607'; g.beginPath(); g.arc(wx, 26, 34, 0, 7); g.fill();
      g.strokeStyle = '#1a1e21'; g.lineWidth = 6; g.beginPath(); g.arc(wx, 26, 28, 0, 7); g.stroke();
      g.fillStyle = '#2a3035'; g.beginPath(); g.arc(wx, 26, 14, 0, 7); g.fill();
      g.save(); g.translate(wx, 26); g.rotate(rot);
      g.strokeStyle = '#454d54'; g.lineWidth = 3;
      for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(i * 1.2566) * 13, Math.sin(i * 1.2566) * 13); g.stroke(); }
      g.restore();
    };
    wheel(-104); wheel(138);
    // headlight (front, right) and tail light (left)
    g.fillStyle = '#ffe2a8'; this.roundRect(g, 204, -26, 14, 20, 4); g.fill();
    g.fillStyle = driving ? '#ff4a34' : '#7a1d16'; this.roundRect(g, -176, -30, 10, 22, 3); g.fill();
    if (driving) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const lg = g.createRadialGradient(212, -16, 0, 212, -16, 60);
      lg.addColorStop(0, 'rgba(255,220,150,0.55)'); lg.addColorStop(1, 'rgba(255,190,110,0)');
      g.fillStyle = lg; g.beginPath(); g.arc(212, -16, 60, 0, 7); g.fill();
      g.restore();
    }
    // dust behind wheels while driving
    if (driving) {
      for (let i = 0; i < 4; i++) {
        const dx = -190 - i * 34 - (t * 60) % 40;
        g.fillStyle = `rgba(120,104,82,${0.18 - i * 0.035})`;
        g.beginPath(); g.ellipse(dx, 30 + i * 3, 34 + i * 10, 14 + i * 4, 0, 0, 7); g.fill();
      }
    }
    g.restore();
  }

  roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }

  // ============================================================ INTERIOR
  drawInterior(g, tt) {
    // tt: 0..20
    const zoom = lerp(1.04, 1.2, ease(seg(tt, 0, 20)));
    const camX = lerp(480, 520, ease(seg(tt, 0, 20)));
    const camY = lerp(285, 300, ease(seg(tt, 0, 20)));
    this.setup(g, camX, camY, zoom);

    // ---- wall (wood planks) ----
    const wg = g.createLinearGradient(0, -200, 0, 380);
    wg.addColorStop(0, '#0e0b08'); wg.addColorStop(0.5, '#17120d'); wg.addColorStop(0.8, '#2a2018'); wg.addColorStop(1, '#1c150f');
    g.fillStyle = wg; g.fillRect(-600, -1800, 2200, 2180);
    // plank lines + vertical posts
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 2;
    for (let y = 0; y < 380; y += 38) { g.beginPath(); g.moveTo(-100, y); g.lineTo(1100, y); g.stroke(); }
    for (let x = 40; x < 1100; x += 180) {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, -50, 14, 430);
      g.fillStyle = 'rgba(255,220,170,0.05)'; g.fillRect(x + 14, -50, 4, 430);
    }
    // ---- floor ----
    const fg = g.createLinearGradient(0, 360, 0, 720);
    fg.addColorStop(0, '#2c2117'); fg.addColorStop(0.3, '#1b140e'); fg.addColorStop(1, '#070504');
    g.fillStyle = fg; g.fillRect(-600, 360, 2200, 1700);
    // floor boards perspective
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2;
    for (let i = 0; i <= 10; i++) {
      const x0 = -100 + i * 120, x1 = 300 + i * 66;
      g.beginPath(); g.moveTo(x0 + 60, 362); g.lineTo(x1 - 180, 600); g.stroke();
    }
    g.strokeStyle = 'rgba(0,0,0,0.3)';
    for (let i = 1; i < 4; i++) { const y = 362 + i * 54; g.beginPath(); g.moveTo(-100, y); g.lineTo(1100, y); g.stroke(); }

    // ---- window on the back wall (night outside) ----
    const wx = 110, wy = 90, ww = 150, wh = 120;
    g.fillStyle = '#0b1116'; g.fillRect(wx, wy, ww, wh);
    const ng = g.createLinearGradient(wx, wy, wx, wy + wh);
    ng.addColorStop(0, '#101a22'); ng.addColorStop(1, '#263340');
    g.fillStyle = ng; g.fillRect(wx + 5, wy + 5, ww - 10, wh - 10);
    g.fillStyle = 'rgba(190,205,215,0.6)'; g.beginPath(); g.arc(wx + 108, wy + 34, 14, 0, 7); g.fill();
    g.strokeStyle = '#120d09'; g.lineWidth = 8; g.strokeRect(wx, wy, ww, wh);
    g.lineWidth = 5; g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.moveTo(wx, wy + wh / 2); g.lineTo(wx + ww, wy + wh / 2); g.stroke();
    // moonlight shaft from the window
    g.save(); g.globalCompositeOperation = 'lighter';
    const shaft = g.createLinearGradient(wx + 60, wy + 80, wx + 360, 560);
    shaft.addColorStop(0, 'rgba(120,150,180,0.16)'); shaft.addColorStop(1, 'rgba(120,150,180,0)');
    g.fillStyle = shaft;
    g.beginPath(); g.moveTo(wx + 8, wy + 110); g.lineTo(wx + ww - 8, wy + 110); g.lineTo(wx + 420, 560); g.lineTo(wx + 80, 560); g.closePath(); g.fill();
    g.restore();

    // ---- table with the mining rig (right) ----
    const tx = 610, ty = 402, tw = 250, th = 20, tt2 = 128; // tabletop y, height of legs
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.ellipse(tx + tw / 2, 566, 150, 20, 0, 0, 7); g.fill();
    g.fillStyle = '#1a120c';
    g.fillRect(tx + 16, ty + 8, 16, tt2); g.fillRect(tx + tw - 32, ty + 8, 16, tt2);
    g.fillRect(tx + 52, ty + 8, 10, tt2 - 6); g.fillRect(tx + tw - 62, ty + 8, 10, tt2 - 6);
    const tg = g.createLinearGradient(0, ty - 8, 0, ty + 22);
    tg.addColorStop(0, '#6b5237'); tg.addColorStop(0.5, '#4a3723'); tg.addColorStop(1, '#2a1e13');
    g.fillStyle = tg; g.fillRect(tx, ty, tw, th);
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 1.5;
    for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(tx, ty + i * 4); g.lineTo(tx + tw, ty + i * 4); g.stroke(); }

    // computer case on the table
    const cx = tx + 22, cy = ty - 96;
    g.fillStyle = '#101418'; this.roundRect(g, cx, cy, 62, 96, 5); g.fill();
    g.fillStyle = '#1c2329'; this.roundRect(g, cx + 5, cy + 5, 52, 86, 4); g.fill();
    // GPU window glow inside the case
    const pulse = 0.55 + 0.45 * Math.sin(tt * 2.4);
    const gg = g.createLinearGradient(cx + 8, 0, cx + 54, 0);
    gg.addColorStop(0, `rgba(255,${110 + pulse * 60},40,${0.6 + pulse * 0.35})`); gg.addColorStop(1, 'rgba(255,80,30,0.35)');
    g.fillStyle = gg; this.roundRect(g, cx + 9, cy + 30, 44, 34, 3); g.fill();
    g.strokeStyle = `rgba(255,220,180,${0.4 + pulse * 0.3})`; g.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(cx + 18 + i * 13, cy + 47, 5, 0, 7); g.stroke(); }
    // cables
    g.strokeStyle = '#0a0c0e'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(cx + 58, cy + 20); g.bezierCurveTo(cx + 90, cy + 10, cx + 100, cy + 60, cx + 122, cy + 46); g.stroke();

    // monitor
    const mx = tx + 118, my = ty - 122;
    g.save(); g.translate(mx, my);
    g.fillStyle = '#0b0e11'; this.roundRect(g, 0, 0, 128, 84, 6); g.fill();
    g.fillStyle = '#16191d'; g.fillRect(54, 82, 20, 18); g.fillRect(36, 96, 56, 8);
    // screen content: glowing terminal with mining chart
    const sg = g.createLinearGradient(0, 6, 0, 78);
    sg.addColorStop(0, `rgba(${60 + pulse * 30},${196 + pulse * 30},${186},0.95)`); sg.addColorStop(1, 'rgba(14,74,92,0.95)');
    g.fillStyle = sg; this.roundRect(g, 6, 6, 116, 72, 3); g.fill();
    g.strokeStyle = 'rgba(6,30,36,0.85)'; g.lineWidth = 2.5; g.beginPath();
    let yy = 58;
    for (let i = 0; i <= 10; i++) {
      const px = 12 + i * 10.4, py = 40 + Math.sin(i * 1.1 + tt * 1.8) * 12 - (i > 5 ? 10 : 0);
      i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.stroke();
    g.fillStyle = 'rgba(6,30,36,0.65)';
    for (let i = 0; i < 4; i++) g.fillRect(12 + i * 26, 14, 18, 5);
    g.restore();
    // keyboard
    g.fillStyle = '#15191d'; this.roundRect(g, tx + 120, ty - 26, 112, 20, 3); g.fill();
    g.fillStyle = '#252b31';
    for (let r = 0; r < 2; r++) for (let c = 0; c < 9; c++) g.fillRect(tx + 124 + c * 11.6, ty - 22 + r * 8, 9, 5.5);
    // warm lamp glow + monitor light
    const lightPool = (x, y, r, rgb, a) => {
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, `rgba(${rgb},${a})`); grd.addColorStop(0.5, `rgba(${rgb},${a * 0.35})`); grd.addColorStop(1, `rgba(${rgb},0)`);
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore();
    };
    lightPool(tx + 190, ty - 80, 240, '90,220,210', 0.2 + 0.08 * pulse);
    lightPool(480, 170, 320, '255,170,90', 0.22 * (0.9 + 0.1 * Math.sin(tt * 8))); // hanging lamp
    // hanging lamp
    g.strokeStyle = '#0a0a0a'; g.lineWidth = 3; g.beginPath(); g.moveTo(480, -20); g.lineTo(480, 120); g.stroke();
    g.fillStyle = '#22201c'; g.beginPath(); g.moveTo(452, 148); g.lineTo(508, 148); g.lineTo(492, 116); g.lineTo(468, 116); g.closePath(); g.fill();
    g.fillStyle = '#ffd18a'; g.beginPath(); g.ellipse(480, 150, 16, 7, 0, 0, 7); g.fill();
    lightPool(480, 156, 70, '255,214,150', 0.55);

    // shelf left with supplies
    g.fillStyle = '#2a1f15'; g.fillRect(300, 214, 150, 10); g.fillRect(300, 300, 150, 10);
    g.fillStyle = '#3f3224'; g.fillRect(342, 214, 8, 96); g.fillRect(408, 214, 8, 96);
    const can = (x, y, c1, c2) => { g.fillStyle = c1; this.roundRect(g, x, y, 26, 34, 3); g.fill(); g.fillStyle = c2; g.fillRect(x, y + 8, 26, 8); };
    can(316, 180, '#5a4a32', '#2a2218'); can(352, 184, '#4a5560', '#232a30'); can(392, 180, '#5c4330', '#2b1f15');
    g.fillStyle = '#3a4a2c'; this.roundRect(g, 318, 268, 40, 32, 3); g.fill();
    g.fillStyle = '#4a4034'; this.roundRect(g, 372, 272, 52, 28, 3); g.fill();
    g.fillStyle = '#5d5648'; this.roundRect(g, 432, 274, 34, 26, 3); g.fill();

    // ---- characters ----
    const rashid = this.imgs.rashid, heroImg = this.imgs[this.heroKey];
    const floorY = 512;
    // hero enters from the right, walks to stand in front of Rashid
    const enterK = ease(seg(tt, 0.4, 2.6));
    const hX = lerp(880, 590, enterK);
    const hH = 210, hW = hH * (heroImg.width / heroImg.height);
    const walkPhase = tt < 2.6 ? tt * 9.5 : 0;
    const bob = walkPhase ? Math.abs(Math.sin(walkPhase)) * 5 : Math.sin(tt * 1.8) * 1.5;
    // shadows
    const shadow = (x, w) => { g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.ellipse(x + 8, floorY + 4, w * 0.34, 13, 0, 0, 7); g.fill(); };
    shadow(hX, hW); shadow(400, hW);
    // Rashid (left, slightly turned toward the hero)
    const rH = 214, rW = rH * (rashid.width / rashid.height);
    g.save();
    g.translate(400, floorY - Math.sin(tt * 1.5 + 1) * 1.6);
    g.scale(1, 1);
    g.filter = 'brightness(0.96) saturate(0.95)';
    g.drawImage(rashid, -rW / 2, -rH, rW, rH);
    g.restore();
    // hero
    g.save();
    g.translate(hX, floorY - bob);
    g.rotate(walkPhase ? Math.sin(walkPhase) * 0.035 : 0);
    g.scale(-1, 1); // face left toward Rashid
    g.filter = 'brightness(0.96) saturate(0.95)';
    g.drawImage(heroImg, -hW / 2, -hH, hW, hH);
    g.restore();
    // hero light rim from the monitor glow
    lightPool(hX, floorY - 110, 150, '90,200,190', 0.12);
    lightPool(400, floorY - 120, 140, '255,190,110', 0.12);

    // ---- fog/dust motes ----
    this.drawEmbers(g, tt + 30, 0.35);

    // ---- fade from black at the start ----
    const fadeIn = 1 - seg(tt, 0, 1.2);
    if (fadeIn > 0) {
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.fillStyle = `rgba(0,0,0,${fadeIn})`; g.fillRect(0, 0, this.w, this.h);
    }
  }

  drawEmbers(g, t, alpha) {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const e of this.embers) {
      const x = ((e.x + t * e.v * 0.4) % 1) * 1200 - 100;
      const y = 560 - ((e.y + t * e.v) % 1) * 620;
      const a = alpha * (0.25 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2.5 + e.p)));
      g.fillStyle = `rgba(255,150,70,${a})`;
      g.beginPath(); g.arc(x + Math.sin(t * 0.8 + e.p) * 14, y, e.s, 0, 7); g.fill();
    }
    g.restore();
  }
}

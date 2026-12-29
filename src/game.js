// Ash Born — gameplay engine (2D sprite version): movement, camera, looting, weapons, enemies, mining, saving
import {
  rollLoot, WEAPONS, ITEMS, RIG_PARTS, getDef, isWeaponKey, weaponIdOf,
  rarityMult, RARITY, makeWeapon, GPU_BY_RARITY,
} from './items.js';
import { createWorldData, collideCircle, inSafeZone, CONTAINER_INFO, HOME, YARD } from './world2d.js';

export const MAX_HP = 100;
const STORE_KEY = 'ashborn_save_v1';
const MINING_RATE = 0.1; // coins per second per GPU hash unit
const OFFLINE_CAP_S = 8 * 3600;
const PLAYER_SPEED = 4.7;
const PLAYER_R = 0.34;

// ---------------- tiny synthesized sound effects ----------------
class Sfx {
  constructor() { this.ctx = null; this.enabled = true; }
  init() {
    if (this.ctx || !this.enabled) return;
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; }
  }
  noise(dur, freq, q, gain) {
    const c = this.ctx; if (!c) return;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start();
  }
  tone(f0, f1, dur, gain, type = 'sine') {
    const c = this.ctx; if (!c) return;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), c.currentTime + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + dur);
  }
  shot(kind) {
    this.init();
    if (kind === 'shotgun') { this.noise(0.32, 1400, 0.8, 0.55); this.tone(120, 40, 0.22, 0.4, 'square'); }
    else if (kind === 'heavy') { this.noise(0.3, 2200, 1, 0.5); this.tone(180, 50, 0.2, 0.4, 'sawtooth'); }
    else if (kind === 'smg') this.noise(0.1, 2600, 1.2, 0.3);
    else this.noise(0.16, 2000, 1, 0.42);
  }
  hit() { this.init(); this.noise(0.12, 500, 1, 0.4); this.tone(160, 70, 0.12, 0.2, 'triangle'); }
  hurt() { this.init(); this.tone(220, 90, 0.25, 0.3, 'sawtooth'); }
  pickup() { this.init(); this.tone(520, 780, 0.12, 0.16, 'triangle'); }
  coin() { this.init(); this.tone(880, 1320, 0.16, 0.16); }
  empty() { this.init(); this.tone(300, 220, 0.06, 0.12, 'square'); }
  reload() { this.init(); this.noise(0.08, 900, 2, 0.25); setTimeout(() => this.noise(0.08, 1400, 2, 0.25), 140); }
  build() { this.init(); this.tone(220, 440, 0.2, 0.2, 'triangle'); setTimeout(() => this.tone(330, 660, 0.25, 0.2, 'triangle'), 120); }
}

export class Game {
  constructor(ui, renderer) {
    this.ui = ui;
    this.renderer = renderer;
    this.sfx = new Sfx();
    this.world = createWorldData();
    this.renderer.world = this.world;
    this.enemies = [];
    this.parts = [];
    this.keys = {};
    this.input = { move: { x: 0, z: 0 }, fire: false, pointer: { active: false, x: 0, y: 0 } };
    this.flash = 0;
    this.shake = 0;
    this.nearContainer = null;
    this.nearTable = false;
    this.reloading = 0;
    this.reloadTotal = 1;
    this.fireCd = 0;
    this.saveTimer = 0;
    this.dustTimer = 0;
    this.killCount = 0;
    this.lootSeq = 0;
    this.state = this.freshState('بازمانده', 'm');
    this.player = this.makePlayer();
    this.rashid = { x: -2.4, z: -1.1, sprite: 'rashid', h: 2.35, walk: 0, moving: false, idle: 0, flip: false };
    this.bindKeys();
  }

  freshState(name, gender) {
    return {
      name, gender,
      coins: 0,
      hp: MAX_HP,
      inv: [],
      weapons: [{ key: 'weapon:pistol', rarity: 'common', dur: WEAPONS.pistol.durability, maxDur: WEAPONS.pistol.durability, mag: WEAPONS.pistol.mag }],
      cur: 0,
      rig: { built: false, gpu: null, pending: 0, last: Date.now() },
      pos: { x: 0, z: 6.6 },
      playTime: 0,
      created: Date.now(),
    };
  }

  makePlayer() {
    return {
      x: this.state.pos.x, z: this.state.pos.z, sprite: this.state.gender === 'f' ? 'hero_f' : 'hero_m',
      h: 2.65, walk: 0, moving: false, flip: false, idle: 0, hitFlash: 0,
      facing: { x: 0, z: 1 }, aim: { x: 0, z: 1 },
    };
  }

  bindKeys() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'KeyR') this.reload();
      if (e.code === 'KeyE' || e.code === 'Space') { if (!e.repeat) this.ui.onInteractKey?.(); }
      if (e.code === 'Tab') { e.preventDefault(); this.ui.openInventory?.(); }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
  }

  // ================= lifecycle =================
  resetWorld(searchedIds) {
    for (const c of this.world.containers) {
      c.searched = !!(searchedIds && searchedIds.includes(c.id));
      c.items = null;
    }
    // remove temporary kill containers
    this.world.containers = this.world.containers.filter((c) => !c.temp);
    this.spawnEnemies();
  }

  spawnEnemies() {
    this.enemies = this.world.enemies.map((e, i) => ({
      id: i, x: e.x, z: e.z, sx: e.x, sz: e.z, sprite: 'raider', h: 2.72,
      hp: 62, maxHp: 62, speed: 2.45 + (i % 3) * 0.18, walk: Math.random() * 6, moving: false,
      flip: false, idle: Math.random() * 6, aggro: false, attackCd: 0, hitFlash: 0,
      dead: false, respawn: 0, wanderT: 0, wx: 0, wz: 0, dmg: 9 + (i % 3) * 2, name: 'مهاجم',
    }));
  }

  newGame(name, gender) {
    this.state = this.freshState(name || 'بازمانده', gender || 'm');
    this.resetWorld([]);
    this.parts = [];
    this.player = this.makePlayer();
    this.player.x = 0; this.player.z = 6.6;
    this.flash = 0; this.reloading = 0; this.fireCd = 0;
    this.save();
  }

  startPlaying(snapCamera) {
    this.player.x = this.state.pos.x; this.player.z = this.state.pos.z;
    this.renderer.updateCamera(this.player.x, this.player.z, 1, snapCamera !== false);
    this.saveTimer = 0;
  }

  loadSave() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return false;
      const s = JSON.parse(raw);
      if (!s || !s.name) return false;
      const st = this.freshState(s.name, s.gender === 'f' ? 'f' : 'm');
      Object.assign(st, s);
      st.hp = Math.max(1, Math.min(MAX_HP, s.hp ?? MAX_HP));
      st.inv = Array.isArray(s.inv) ? s.inv : [];
      st.weapons = Array.isArray(s.weapons) && s.weapons.length ? s.weapons : st.weapons;
      st.rig = Object.assign({ built: false, gpu: null, pending: 0, last: Date.now() }, s.rig || {});
      // offline mining
      if (st.rig.built && st.rig.gpu && ITEMS[st.rig.gpu]) {
        const rate = ITEMS[st.rig.gpu].hash * MINING_RATE;
        const elapsed = Math.max(0, Math.min(OFFLINE_CAP_S, (Date.now() - (st.rig.last || Date.now())) / 1000));
        st.rig.pending = (st.rig.pending || 0) + rate * elapsed;
        st.rig.last = Date.now();
      }
      st.pos = st.pos && typeof st.pos.x === 'number' ? st.pos : { x: 0, z: 6.6 };
      this.state = st;
      this.resetWorld(s.searched || []);
      this.parts = [];
      this.player = this.makePlayer();
      return true;
    } catch (e) { return false; }
  }

  hasSave() { try { return !!localStorage.getItem(STORE_KEY); } catch (e) { return false; } }

  continueGame() {
    if (!this.loadSave()) return false;
    this.renderer.updateCamera(this.player.x, this.player.z, 1, true);
    return true;
  }

  save() {
    try {
      const d = {
        ...this.state,
        hp: Math.round(this.state.hp),
        rig: { ...this.state.rig, last: Date.now(), pending: this.rigPendingRaw() },
        pos: { x: this.player.x, z: this.player.z },
        searched: this.world.containers.filter((c) => c.searched && !c.temp).map((c) => c.id),
      };
      delete d.temp;
      localStorage.setItem(STORE_KEY, JSON.stringify(d));
    } catch (e) { /* storage full or blocked */ }
  }

  rigRate() {
    const r = this.state.rig;
    if (!r.built || !r.gpu || !ITEMS[r.gpu]) return 0;
    return ITEMS[r.gpu].hash * MINING_RATE; // coins per second
  }
  rigPendingRaw() {
    const r = this.state.rig;
    if (!r.built) return 0;
    const el = Math.max(0, Math.min(OFFLINE_CAP_S, (Date.now() - (r.last || Date.now())) / 1000));
    return (r.pending || 0) + this.rigRate() * el;
  }

  // ================= inventory =================
  addItem(key, rarity, n = 1) {
    if (key === 'coin') { this.state.coins += n; return; }
    if (isWeaponKey(key)) {
      const w = makeWeapon(weaponIdOf(key), rarity);
      w.mag = WEAPONS[weaponIdOf(key)].mag;
      this.state.weapons.push(w);
      return;
    }
    const found = this.state.inv.find((i) => i.key === key && i.rarity === rarity);
    if (found) found.n += n; else this.state.inv.push({ key, rarity, n });
  }
  countItem(key, rarity) {
    return this.state.inv.filter((i) => i.key === key && (!rarity || i.rarity === rarity)).reduce((a, i) => a + i.n, 0);
  }
  consumeItem(key, rarity, n = 1) {
    for (let i = this.state.inv.length - 1; i >= 0 && n > 0; i--) {
      const it = this.state.inv[i];
      if (it.key === key && (!rarity || it.rarity === rarity)) {
        const take = Math.min(it.n, n);
        it.n -= take; n -= take;
        if (it.n <= 0) this.state.inv.splice(i, 1);
      }
    }
  }

  useItem(idx) {
    const it = this.state.inv[idx];
    if (!it) return;
    const def = getDef(it.key);
    if (def && def.heal) {
      if (this.state.hp >= MAX_HP) { this.ui.toast('سلامتی کامل است'); return; }
      this.state.hp = Math.min(MAX_HP, this.state.hp + def.heal);
      it.n--; if (it.n <= 0) this.state.inv.splice(idx, 1);
      this.sfx.pickup();
      this.addText(this.player.x, this.player.z - 1, '+' + def.heal, '#7fd67f');
      this.ui.refreshInventory?.();
    } else {
      this.ui.toast('این آیتم مصرف‌شدنی نیست');
    }
  }

  // ================= containers & looting =================
  openContainer(c) {
    if (!c) return;
    if (c.items == null) c.items = rollLoot(c.type);
    c.items = c.items.map((e) => ({ ...e, uid: Math.random().toString(36).slice(2) }));
    if (!c.items.length) {
      c.searched = true;
      this.ui.toast(infoLabel(c) + ' خالی بود');
      return;
    }
    this.sfx.pickup();
    this.ui.openLoot(c);
  }

  takeLoot(entry, all) {
    const c = this.ui.lootContainer;
    if (!c || !c.items) return;
    const list = all ? c.items.slice() : [entry];
    let took = false;
    for (const e of list) {
      if (e.key === 'coin') { this.state.coins += e.n; this.addText(this.player.x, this.player.z - 1, '+' + e.n + ' سکه', '#ffc46a'); }
      else this.addItem(e.key, e.rarity, e.n);
      c.items = c.items.filter((x) => x !== e);
      took = true;
    }
    if (took) {
      this.sfx.pickup();
      if (c.type === 'body' || c.type === 'military' || c.type === 'special') c.searched = true;
      if (!c.items.length) c.searched = true;
      this.ui.refreshLoot?.();
      this.ui.refreshInventory?.();
    }
  }

  // ================= mining =================
  buildRig(gpuKey) {
    const need = ['case', 'motherboard', 'psu', 'monitor'];
    for (const k of need) if (this.countItem(k) < 1) { this.ui.toast('قطعهٔ ' + ITEMS[k].name + ' را ندارید'); return false; }
    if (!gpuKey || this.countItem(gpuKey) < 1) { this.ui.toast('کارت گرافیک انتخاب‌شده را ندارید'); return false; }
    for (const k of need) this.consumeItem(k, null, 1);
    this.consumeItem(gpuKey, null, 1);
    this.state.rig = { built: true, gpu: gpuKey, pending: 0, last: Date.now() };
    this.sfx.build();
    this.ui.toast('دستگاه ماین ساخته شد و شروع به تولید سکه کرد');
    this.save();
    return true;
  }

  claimRig() {
    const r = this.state.rig;
    if (!r.built) return 0;
    const total = Math.floor(this.rigPendingRaw());
    if (total < 1) { this.ui.toast('هنوز سکه‌ای تولید نشده'); return 0; }
    this.state.coins += total;
    r.pending = 0; r.last = Date.now();
    this.sfx.coin();
    this.addText(3.3, -2.7, '+' + total + ' سکه', '#ffc46a');
    this.ui.toast(total.toLocaleString('fa-IR') + ' سکه دریافت شد');
    this.save();
    return total;
  }

  // ================= weapons =================
  curWeapon() { return this.state.weapons[this.state.cur] || null; }

  reload() {
    const w = this.curWeapon();
    if (!w || this.reloading > 0) return;
    const def = WEAPONS[weaponIdOf(w.key)];
    if (w.mag >= def.mag) return;
    this.reloading = def.reload; this.reloadTotal = def.reload;
    this.sfx.reload();
  }

  shoot() {
    const w = this.curWeapon();
    if (!w || this.reloading > 0 || this.fireCd > 0) return;
    const def = WEAPONS[weaponIdOf(w.key)];
    if (w.mag <= 0) { this.reload(); return; }
    this.fireCd = 60 / def.rpm;
    w.mag--;
    w.dur--;
    this.flash = 0.09;
    this.sfx.shot(def.pellets > 1 ? 'shotgun' : weaponIdOf(w.key) === 'smg' ? 'smg' : (def.dmg > 40 ? 'heavy' : 'pistol'));

    const p = this.player;
    const aim = this.aimDir();
    const mx = p.x + aim.x * 0.7, mz = p.z + aim.z * 0.7 - 1.05;
    const baseAngle = Math.atan2(aim.z, aim.x);
    this.parts.push({ kind: 'flash', x: mx, z: mz, life: 0.07, max: 0.07, size: 0.55, over: true, rot: baseAngle });
    this.parts.push({ kind: 'flash', x: mx + aim.x * 0.15, z: mz + aim.z * 0.15, life: 0.05, max: 0.05, size: 0.3, over: true, rot: baseAngle });
    // tiny recoil
    p.recoil = 0.12;
    this.shake = Math.min(0.3, this.shake + 0.14);

    let hitAny = false;
    for (let i = 0; i < (def.pellets || 1); i++) {
      const spread = (Math.random() - 0.5) * 2 * def.spread * (def.pellets > 1 ? 3.2 : 1);
      const ang = baseAngle + spread;
      const dx = Math.cos(ang), dz = Math.sin(ang);
      // find nearest enemy along the ray
      let best = null, bestT = def.range;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const ex = e.x - p.x, ez = e.z - p.z;
        const t = ex * dx + ez * dz;
        if (t < 0.3 || t > def.range) continue;
        const perp = Math.abs(ex * dz - ez * dx);
        const radius = 0.55 + t * def.spread * 0.4;
        if (perp < radius && t < bestT) { bestT = t; best = e; }
      }
      const endX = p.x + dx * (best ? bestT : def.range), endZ = p.z + dz * (best ? bestT : def.range) - 1.0;
      this.parts.push({ kind: 'tracer', x: mx, z: mz, x0: mx, z0: mz, x1: endX, z1: endZ, life: 0.07, max: 0.07, over: true });
      if (best) {
        hitAny = true;
        const dmg = def.dmg * rarityMult(w.rarity) * (0.9 + Math.random() * 0.2);
        this.damageEnemy(best, dmg, dx, dz);
      }
    }
    if (hitAny) this.sfx.hit();

    if (w.dur <= 0) {
      this.ui.toast(def.name + ' شکست');
      this.state.weapons.splice(this.state.cur, 1);
      this.state.cur = Math.max(0, Math.min(this.state.cur, this.state.weapons.length - 1));
      this.reloading = 0;
    } else if (w.mag <= 0) {
      this.reload();
    }
    this.fireCd = Math.max(this.fireCd, 1 / 30);
    this.syncCur();
  }

  syncCur() {
    // keep the selected weapon index valid
    if (this.state.cur >= this.state.weapons.length) this.state.cur = Math.max(0, this.state.weapons.length - 1);
  }

  damageEnemy(e, dmg, dx, dz) {
    e.hp -= dmg;
    e.hitFlash = 0.12;
    e.aggro = true;
    const ang = Math.atan2(dz, dx);
    for (let i = 0; i < 7; i++) {
      const a = ang + (Math.random() - 0.5) * 1.6;
      const sp = 1.2 + Math.random() * 2.6;
      this.parts.push({ kind: 'blood', x: e.x + (Math.random() - 0.5) * 0.3, z: e.z - 1.0 + (Math.random() - 0.5) * 0.5, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp * 0.6, life: 0.35 + Math.random() * 0.3, max: 0.65, size: 0.09 + Math.random() * 0.08, over: false });
    }
    this.addText(e.x + (Math.random() - 0.5) * 0.5, e.z - 2.2, String(Math.round(dmg)), '#ffd27a');
    if (e.hp <= 0 && !e.dead) this.killEnemy(e);
  }

  killEnemy(e) {
    e.dead = true;
    e.aggro = false;
    e.respawn = 55 + Math.random() * 45;
    this.killCount++;
    // corpse becomes a lootable body
    const id = 'kill_' + (++this.lootSeq);
    this.world.containers.push({ id, type: 'body', x: e.x, z: e.z, r: 1.4, searched: false, items: null, temp: true });
    this.addText(e.x, e.z - 2.4, 'کشته شد', '#ff8f6a');
    this.save();
  }

  aimDir() {
    // pointer aim (desktop) > auto aim at nearest enemy (touch/desktop fallback) > facing
    const p = this.player;
    if (this.input.pointer && this.input.pointer.active) {
      const w = this.renderer.screenToWorld(this.input.pointer.x, this.input.pointer.y);
      const dx = w.x - p.x, dz = w.z - (p.z - 1.0);
      const d = Math.hypot(dx, dz);
      if (d > 0.2) { p.aim.x = dx / d; p.aim.z = dz / d; return p.aim; }
    }
    const e = this.nearestEnemy(11);
    if (e) {
      const dx = e.x - p.x, dz = (e.z - 1.0) - (p.z - 1.0);
      const d = Math.hypot(dx, dz) || 1;
      p.aim.x = dx / d; p.aim.z = dz / d;
      return p.aim;
    }
    return p.facing;
  }

  nearestEnemy(maxDist) {
    let best = null, bd = maxDist || 999;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - this.player.x, e.z - this.player.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // ================= particles helpers =================
  addText(x, z, text, color) {
    this.parts.push({ kind: 'text', x, z, text, color, life: 0.9, max: 0.9, over: true });
  }
  addDust(x, z) {
    this.parts.push({ kind: 'dust', x: x + (Math.random() - 0.5) * 0.3, z: z + 0.05, vx: (Math.random() - 0.5) * 0.4, vz: -0.2 - Math.random() * 0.3, life: 0.55, max: 0.55, size: 0.26 + Math.random() * 0.14, over: false });
  }

  // ================= main update =================
  update(dt) {
    const st = this.state, p = this.player, w = this.world;
    dt = Math.min(dt, 0.05);
    st.playTime += dt;

    // ---- player input ----
    let ix = 0, iz = 0;
    const k = this.keys;
    if (k.KeyA || k.ArrowLeft) ix -= 1;
    if (k.KeyD || k.ArrowRight) ix += 1;
    if (k.KeyW || k.ArrowUp) iz -= 1;
    if (k.KeyS || k.ArrowDown) iz += 1;
    ix += this.input.move.x; iz += this.input.move.z;
    const il = Math.hypot(ix, iz);
    if (il > 1) { ix /= il; iz /= il; }
    const moving = il > 0.08;
    const sp = PLAYER_SPEED * Math.min(1, il);
    if (moving) {
      let nx = p.x + ix * sp * dt, nz = p.z + iz * sp * dt;
      // collide with static world
      let r = collideCircle(w, nx, nz, PLAYER_R);
      // collide with Rashid
      const rdx = r.x - this.rashid.x, rdz = r.z - this.rashid.z;
      const rd = Math.hypot(rdx, rdz);
      if (rd < 0.75 && rd > 1e-4) { r.x = this.rashid.x + (rdx / rd) * 0.75; r.z = this.rashid.z + (rdz / rd) * 0.75; }
      // collide with live enemies (soft)
      for (const e of this.enemies) {
        if (e.dead) continue;
        const ex = r.x - e.x, ez = r.z - e.z, ed = Math.hypot(ex, ez);
        if (ed < 0.8 && ed > 1e-4) { r.x = e.x + (ex / ed) * 0.8; r.z = e.z + (ez / ed) * 0.8; }
      }
      p.x = r.x; p.z = r.z;
      p.facing.x = ix / il; p.facing.z = iz / il;
      p.walk += dt * 10.5 * Math.min(1, il + 0.2);
      if (Math.abs(ix) > 0.15) p.flip = ix < 0;
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) { this.dustTimer = 0.24; this.addDust(p.x - p.facing.x * 0.2, p.z + 0.05); }
    }
    p.moving = moving;
    p.idle = (p.idle || 0) + dt;
    if (p.hitFlash > 0) p.hitFlash -= dt;
    if (this.flash > 0) this.flash -= dt;
    if (p.recoil > 0) { p.x -= p.aim.x * p.recoil * dt * 4; p.z -= p.aim.z * p.recoil * dt * 4; p.recoil -= dt; }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.8);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.6);
    // always update aim
    this.aimDir();
    st.pos.x = p.x; st.pos.z = p.z;

    // ---- weapon timers ----
    if (this.fireCd > 0) this.fireCd -= dt;
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) {
        const cw = this.curWeapon();
        if (cw) { const d = WEAPONS[weaponIdOf(cw.key)]; cw.mag = d.mag; }
        this.reloading = 0;
      }
    }
    if (this.input.fire) this.shoot();

    // ---- near container / table prompts ----
    let near = null, nd = 1e9;
    for (const c of w.containers) {
      if (c.searched) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < c.r + 0.55 && d < nd) { nd = d; near = c; }
    }
    this.nearContainer = near;
    const td = Math.hypot(3.3 - p.x, -2.7 - p.z);
    this.nearTable = td < 1.9;
    this.prompt = near ? { kind: 'loot', label: 'جستجو', container: near }
      : this.nearTable ? (st.rig.built ? { kind: 'rig', label: 'دریافت سکه' } : { kind: 'build', label: 'ساخت ماینر' })
        : null;

    // ---- enemies ----
    const safe = inSafeZone(p.x, p.z);
    for (const e of this.enemies) {
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.dead) {
        e.respawn -= dt;
        if (e.respawn <= 0) {
          e.dead = false; e.hp = e.maxHp; e.x = e.sx; e.z = e.sz; e.aggro = false; e.attackCd = 0;
        }
        continue;
      }
      const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz) || 0.001;
      const canAggro = !safe && dist < 12.5;
      if (canAggro) e.aggro = true;
      if (safe && e.aggro) e.aggro = false;
      if (e.aggro) {
        if (dist > 1.25) {
          const spd = e.speed;
          let nx = e.x + (dx / dist) * spd * dt, nz = e.z + (dz / dist) * spd * dt;
          let r = collideCircle(w, nx, nz, 0.38);
          // enemies keep out of the safe zone
          if (inSafeZone(r.x, r.z)) { r = collideCircle(w, e.x, e.z, 0.38); }
          // do not stack on the player
          if (Math.hypot(r.x - p.x, r.z - p.z) > 0.95) { e.x = r.x; e.z = r.z; }
          e.moving = true; e.walk += dt * 8.5; e.flip = dx < 0;
        } else {
          e.moving = false;
          e.attackCd -= dt;
          if (e.attackCd <= 0) {
            e.attackCd = 1.15;
            this.hurtPlayer(e.dmg, e);
          }
        }
      } else {
        // wander around the spawn point
        e.wanderT -= dt;
        if (e.wanderT <= 0) {
          e.wanderT = 2.5 + Math.random() * 4;
          const a = Math.random() * 6.283;
          e.wx = e.sx + Math.cos(a) * (2 + Math.random() * 5);
          e.wz = e.sz + Math.sin(a) * (2 + Math.random() * 5);
        }
        const wdx = e.wx - e.x, wdz = e.wz - e.z, wd = Math.hypot(wdx, wdz);
        if (wd > 0.4 && Math.hypot(e.x - e.sx, e.z - e.sz) < 12) {
          const r = collideCircle(w, e.x + (wdx / wd) * e.speed * 0.38 * dt, e.z + (wdz / wd) * e.speed * 0.38 * dt, 0.38);
          e.x = r.x; e.z = r.z;
          e.moving = true; e.walk += dt * 5.5; e.flip = wdx < 0;
        } else e.moving = false;
      }
      e.idle += dt;
    }

    // ---- rig accrual ----
    const r = st.rig;
    if (r.built) {
      // keep pending coherent: pending accumulates from last settlement
      const now = Date.now();
      if (!r.last) r.last = now;
      const el = Math.max(0, Math.min(OFFLINE_CAP_S, (now - r.last) / 1000));
      r.pending = (r.pending || 0) + this.rigRate() * el;
      r.last = now;
    }

    // ---- particles ----
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const pt = this.parts[i];
      pt.life -= dt;
      if (pt.life <= 0) { this.parts.splice(i, 1); continue; }
      if (pt.vx != null) { pt.x += pt.vx * dt; pt.z += pt.vz * dt; pt.vx *= 0.9; pt.vz *= 0.9; }
      if (pt.kind === 'dust') { pt.vx *= 1.04; }
    }

    // ---- camera ----
    this.renderer.updateCamera(p.x, p.z, dt, false);

    // ---- autosave ----
    this.saveTimer += dt;
    if (this.saveTimer > 8) { this.saveTimer = 0; this.save(); }

    // ---- HUD ----
    this.ui.updateHUD(this);
  }

  hurtPlayer(dmg, e) {
    const p = this.player;
    this.state.hp -= dmg;
    p.hitFlash = 0.18;
    this.sfx.hurt();
    this.addText(p.x, p.z - 2.2, '-' + Math.round(dmg), '#ff6a5a');
    // knock back
    const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 1;
    const r = collideCircle(this.world, p.x + (dx / d) * 0.55, p.z + (dz / d) * 0.55, PLAYER_R);
    p.x = r.x; p.z = r.z;
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * 6.283;
      this.parts.push({ kind: 'blood', x: p.x, z: p.z - 1.0, vx: Math.cos(a) * 2, vz: Math.sin(a), life: 0.35, max: 0.35, size: 0.08, over: false });
    }
    if (this.state.hp <= 0) {
      this.state.hp = 0;
      this.save();
      this.ui.showDeath(this);
    }
  }

  respawn() {
    const st = this.state;
    st.hp = MAX_HP;
    this.player.x = 0; this.player.z = 7.5;
    this.player.hitFlash = 0;
    st.pos.x = 0; st.pos.z = 7.5;
    this.enemies.forEach((e) => { e.aggro = false; });
    this.renderer.updateCamera(this.player.x, this.player.z, 1, true);
    this.save();
  }
}

function infoLabel(c) {
  const i = CONTAINER_INFO[c.type];
  return i ? i.label : 'جعبه';
}

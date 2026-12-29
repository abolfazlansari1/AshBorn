// Ash Born — gameplay engine: movement, camera, looting, weapons, enemies, mining, saving
import * as THREE from 'three';
import * as M from './models.js';
import * as T from './textures.js';
import { createWorld, WORLD_RADIUS } from './world.js';
import {
  rollLoot, WEAPONS, ITEMS, RIG_PARTS, getDef, isWeaponKey, weaponIdOf,
  rarityMult, RARITY, GPU_BY_RARITY,
} from './items.js';

export const MAX_HP = 100;
export const INV_CAP = 60;
const MINING_RATE = 0.1; // coins per second per hash unit
const MINING_CAP = 8 * 3600; // seconds of offline income
const PLAYER_RADIUS = 0.38;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerpAngle = (a, b, k) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};

const NPC_LINES = [
  'جعبه‌ها، ماشین‌های شکسته و جسدها را بگرد. هر چیزی که پیدا کردی با خودت بیاور خانه.',
  'محمولهٔ نظامی شمال نقشه بهترین غنیمت را دارد؛ ولی راهزنان هم آن‌جا هستند.',
  'ماینر که ساخته شد، هر چند ساعت یک‌بار سکه‌هایش را از میز کار جمع کن.',
  'اسلحهٔ بهتر از دست راهزنان و داخل جسدها پیدا می‌شود. حواست به فرسوده شدن اسلحه باشد.',
  'در خانه امنی؛ راهزنان تا حیاط نمی‌آیند. اگر زخمی شدی روی تخت استراحت کن یا از کوله‌پشتی استفاده کن.',
  'کارت گرافیک‌ها را نگه دار. کارت‌های کمیاب‌تر، سکهٔ بیشتری تولید می‌کنند.',
];

export class Game {
  constructor(renderer, ui, save, profile) {
    this.renderer = renderer;
    this.ui = ui;
    this.state = save;
    this.profile = profile;
    this.time = save.time || 0;
    this.dead = false;
    this.aimTimer = 0;
    this.lastShot = 0;
    this.mag = 0;
    this.reloading = 0;
    this.reloadTotal = 1;
    this.interactProgress = 0;
    this.interactTarget = null;
    this.tracers = [];
    this.effects = [];
    this.hudTimer = 0;
    this.mapTimer = 0;
    this.saveTimer = 0;
    this.noiseT = 0;
    this.input = { x: 0, y: 0, fire: false, interact: false };
    this.keys = {};
    this.npcLine = 0;

    const sc = new THREE.Scene();
    this.scene = sc;
    sc.background = new THREE.Color('#756c60');
    sc.fog = new THREE.FogExp2('#7c7367', 0.0068);

    this.hemi = new THREE.HemisphereLight('#a9bdd4', '#5c4a36', 1.3);
    sc.add(this.hemi);
    this.ambient = new THREE.AmbientLight('#7b8088', 0.42);
    sc.add(this.ambient);
    this.sun = new THREE.DirectionalLight('#ffd9b0', 3.2);
    this.sun.castShadow = true;
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    this.mobile = mobile;
    this.sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
    const sca = this.sun.shadow.camera;
    sca.left = -24; sca.right = 24; sca.top = 24; sca.bottom = -24; sca.near = 1; sca.far = 90;
    this.sun.shadow.bias = -0.0009;
    this.sun.shadow.normalBias = 0.02;
    sc.add(this.sun, this.sun.target);

    this.world = createWorld(sc);

    // player character
    const pr = profile;
    this.char = M.createCharacter({ gender: pr.gender, jacket: pr.jacket, skin: pr.skin });
    sc.add(this.char);
    this.pos = new THREE.Vector3(save.pos?.x ?? 0, 0, save.pos?.z ?? -1.5);
    this.rotY = Math.PI;
    this.hp = Math.max(1, save.hp ?? MAX_HP);

    // Rashid (survivor NPC) inside the house
    this.npc = M.createCharacter({ gender: 'male', jacket: '#3c3a33', pants: '#2a2822', skin: '#b08a66', hair: '#8f8a82', backpack: false });
    this.npc.position.set(-4.2, 0.05, -1.0);
    this.npc.rotation.y = Math.PI * 0.2;
    sc.add(this.npc);

    this.rigMesh = null;
    if (this.state.rig.built) this.spawnRigMesh(this.state.rig.gpuRarity);

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 420);
    this.camPos = new THREE.Vector3();
    this.camInit = false;
    this.indoorK = this.world.insideHome(this.pos.x, this.pos.z) ? 1 : 0;

    // muzzle light
    this.muzzleLight = new THREE.PointLight('#ffc27a', 0, 9, 2);
    sc.add(this.muzzleLight);

    // enemies
    this.enemies = [];
    this.spawnEnemies();

    // restore state
    this.state.coins = this.state.coins || 0;
    this.state.inv = this.state.inv || [];
    this.nextUid = 1;
    for (const e of this.state.inv) this.nextUid = Math.max(this.nextUid, (e.uid || 0) + 1);
    for (const id of this.state.searched || []) {
      const c = this.world.containers.find((cc) => cc.id === id);
      if (c) c.searched = true;
    }
    this.equippedUid = this.state.equippedUid || null;
    const eq = this.invEntry(this.equippedUid);
    if (eq && isWeaponKey(eq.key)) {
      M.attachWeapon(this.char, weaponIdOf(eq.key));
      this.mag = WEAPONS[weaponIdOf(eq.key)].mag;
    } else {
      this.equippedUid = null;
      // try to auto equip the best weapon
      const best = this.bestWeapon();
      if (best) this.equip(best.uid);
    }
    if (!this.equippedUid && !this.state.inv.some((e) => isWeaponKey(e.key)) && !this.state.starterGiven) {
      // starter pistol given at the end of the intro
      this.state.starterGiven = true;
    }

    // keyboard
    this.onKeyDown = (e) => {
      this.keys[e.code] = true;
      if (e.code === 'KeyR') this.startReload();
      if (e.code === 'KeyI' && this.state.pausedByModal === undefined) this.ui.toggleInventory();
    };
    this.onKeyUp = (e) => { this.keys[e.code] = false; };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  /* ------------------------------- inventory helpers ------------------------------- */
  invEntry(uid) { return this.state.inv.find((e) => e.uid === uid); }
  invCount() { return this.state.inv.length; }
  addEntry(entry) {
    const enh = { ...entry };
    if (enh.key === 'coin') { this.state.coins += enh.n || 0; return true; }
    const stackable = !isWeaponKey(enh.key) && !enh.key.startsWith('gpu_');
    if (stackable) {
      const ex = this.state.inv.find((e) => e.key === enh.key && e.rarity === enh.rarity && e.uid);
      if (ex) { ex.n = Math.min(999, (ex.n || 1) + (enh.n || 1)); return true; }
    }
    if (this.state.inv.length >= INV_CAP) return false;
    enh.uid = this.nextUid++;
    if (enh.n === undefined) enh.n = 1;
    this.state.inv.push(enh);
    return true;
  }
  addLoot(loot) {
    let added = 0, full = false;
    for (const item of loot) {
      if (this.addEntry(item)) added++;
      else full = true;
    }
    if (full) this.ui.toast('کوله‌پشتی پر است!');
    this.ui.refreshIfOpen();
    return added;
  }
  removeEntry(uid, count = 1) {
    const i = this.state.inv.findIndex((e) => e.uid === uid);
    if (i < 0) return false;
    const e = this.state.inv[i];
    if (!isWeaponKey(e.key) && !e.key.startsWith('gpu_') && (e.n || 1) > count) {
      e.n -= count;
    } else {
      if (this.equippedUid === uid) { this.equippedUid = null; M.attachWeapon(this.char, null); this.mag = 0; }
      this.state.inv.splice(i, 1);
    }
    return true;
  }
  countOf(key) {
    let n = 0;
    for (const e of this.state.inv) if (e.key === key) n += e.n || 1;
    return n;
  }
  weaponEntries() {
    return this.state.inv.filter((e) => isWeaponKey(e.key));
  }
  equippedDef() {
    const e = this.invEntry(this.equippedUid);
    return e ? WEAPONS[weaponIdOf(e.key)] : null;
  }
  bestWeapon() {
    const order = { legendary: 5, epic: 4, rare: 3, uncommon: 2, common: 1 };
    let best = null;
    for (const e of this.weaponEntries()) {
      if (!best || order[e.rarity] > order[best.rarity]) best = e;
    }
    return best;
  }
  equip(uid) {
    const e = this.invEntry(uid);
    if (!e || !isWeaponKey(e.key)) return;
    this.equippedUid = uid;
    this.state.equippedUid = uid;
    const id = weaponIdOf(e.key);
    M.attachWeapon(this.char, id);
    this.mag = WEAPONS[id].mag;
    this.reloading = 0;
    this.ui.refreshIfOpen();
    this.ui.toast('تجهیز شد: ' + WEAPONS[id].name);
  }
  useItem(uid) {
    const e = this.invEntry(uid);
    if (!e) return;
    const def = getDef(e.key);
    if (def && def.type === 'food') {
      if (this.hp >= MAX_HP) { this.ui.toast('سلامتی کامل است.'); return; }
      this.hp = Math.min(MAX_HP, this.hp + def.heal);
      this.removeEntry(uid, 1);
      this.ui.toast(`${def.name} استفاده شد (+${def.heal})`);
      this.ui.refreshIfOpen();
    }
  }

  /* ------------------------------- mining rig ------------------------------- */
  rigRate() {
    const r = this.state.rig;
    if (!r.built) return 0;
    return (ITEMS[r.gpuKey]?.hash || 0) * MINING_RATE;
  }
  rigPending() {
    const r = this.state.rig;
    if (!r.built) return 0;
    const secs = Math.min((Date.now() - r.lastCollect) / 1000, MINING_CAP);
    return Math.max(0, secs) * this.rigRate();
  }
  rigHourly() { return Math.round(this.rigRate() * 3600); }
  rigMissing() {
    const need = { case: 1, motherboard: 1, psu: 1, monitor: 1 };
    const have = this.state.inv.filter((e) => e.key.startsWith('gpu_'));
    const haveParts = {};
    for (const part of RIG_PARTS) haveParts[part] = part === 'gpu' ? have.length : this.countOf(part);
    return { need, haveParts, gpuCount: have.length };
  }
  buildRig(gpuUid) {
    if (this.state.rig.built) return false;
    const m = this.rigMissing();
    if (m.gpuCount < 1 || m.haveParts.case < 1 || m.haveParts.motherboard < 1 || m.haveParts.psu < 1 || m.haveParts.monitor < 1) return false;
    const gpu = gpuUid ? this.invEntry(gpuUid) : this.state.inv.find((e) => e.key.startsWith('gpu_'));
    if (!gpu) return false;
    for (const part of ['case', 'motherboard', 'psu', 'monitor']) {
      const entry = this.state.inv.find((e) => e.key === part);
      if (entry) this.removeEntry(entry.uid, 1);
    }
    this.removeEntry(gpu.uid, 1);
    this.state.rig = { built: true, gpuKey: gpu.key, gpuRarity: gpu.rarity, lastCollect: Date.now() };
    this.spawnRigMesh(gpu.rarity);
    this.ui.toast('دستگاه ماین ساخته شد! حالا سکه تولید می‌کند.');
    this.save();
    return true;
  }
  spawnRigMesh(rarity) {
    if (this.rigMesh) this.scene.remove(this.rigMesh);
    const rig = M.createMiningRig(rarity);
    rig.position.copy(this.world.home.miningAnchor);
    this.scene.add(rig);
    this.rigMesh = rig;
    this.rigLightBase = rig.userData.glow.intensity;
  }
  claimCoins() {
    if (!this.state.rig.built) return 0;
    const p = Math.floor(this.rigPending());
    if (p <= 0) { this.ui.toast('هنوز سکه‌ای تولید نشده.'); return 0; }
    this.state.coins += p;
    this.state.rig.lastCollect = Date.now();
    this.ui.toast(`${p} سکه جمع شد.`);
    this.save();
    return p;
  }

  /* ------------------------------- enemies ------------------------------- */
  spawnEnemies() {
    const rng = mulberry32(99173);
    for (let i = 0; i < this.world.enemySpawns.length; i++) {
      const s = this.world.enemySpawns[i];
      const isRaider = s.type === 'raider';
      const female = rng() < 0.35;
      let char;
      let weaponId = null;
      let hp, speed, dmg, aggro;
      if (isRaider) {
        const jackets = ['#3a2c26', '#2f3540', '#43322f', '#2b3330'];
        char = M.createCharacter({
          gender: female ? 'female' : 'male', mask: true,
          jacket: jackets[Math.floor(rng() * jackets.length)], pants: '#1d2024',
          skin: '#7a6a5a', hair: '#101010', packColor: '#35291f',
        });
        const roll = rng();
        weaponId = roll < 0.5 ? 'smg' : roll < 0.82 ? 'shotgun' : 'rifle';
        M.attachWeapon(char, weaponId);
        hp = 85 + Math.floor(rng() * 25);
        speed = 2.7;
        dmg = 12;
        aggro = 25;
      } else {
        const jackets = ['#3d3b32', '#343a3a', '#453b34', '#2f3630'];
        char = M.createCharacter({
          gender: female ? 'female' : 'male',
          jacket: jackets[Math.floor(rng() * jackets.length)], pants: '#25251f',
          skin: '#828a76', hair: '#22201b', backpack: false,
        });
        hp = 55 + Math.floor(rng() * 15);
        speed = 1.55 + rng() * 0.4;
        dmg = 9;
        aggro = 18;
      }
      char.position.set(s.x, 0, s.z);
      char.rotation.y = rng() * Math.PI * 2;
      this.scene.add(char);
      const bar = this.makeHpBar();
      this.scene.add(bar);
      this.enemies.push({
        id: 'e' + i, type: s.type, char, pos: new THREE.Vector3(s.x, 0, s.z),
        rotY: char.rotation.y, hp, maxHp: hp, alive: true, speed, dmg, aggro,
        state: 'idle', attackCd: 0, deathT: 0, wanderT: rng() * 5, wander: null,
        home: { x: s.x, z: s.z }, bar, pack: s.pack, rng: mulberry32(i * 7717 + 3),
      });
    }
  }
  makeHpBar() {
    const g = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.11), new THREE.MeshBasicMaterial({ color: '#101214', transparent: true, opacity: 0.85, depthTest: false, depthWrite: false }));
    bg.renderOrder = 8;
    const fg = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.065), new THREE.MeshBasicMaterial({ color: '#cf5c3e', depthTest: false, depthWrite: false }));
    fg.position.z = 0.002;
    fg.renderOrder = 9;
    g.add(bg, fg);
    g.userData = { fg };
    g.visible = false;
    return g;
  }
  setBar(e) {
    const bar = e.bar;
    bar.visible = e.alive && e.hp < e.maxHp;
    if (!bar.visible) return;
    bar.position.set(e.pos.x, 2.08, e.pos.z);
    bar.quaternion.copy(this.camera.quaternion);
    const k = Math.max(0.001, e.hp / e.maxHp);
    bar.userData.fg.scale.x = k;
    bar.userData.fg.position.x = -(1 - k) * 0.45;
  }
  updateEnemies(dt) {
    const px = this.pos.x, pz = this.pos.z;
    for (const e of this.enemies) {
      if (!e.alive) {
        if (e.deathT < 1) {
          e.deathT += dt;
          e.char.rotation.x = Math.min(Math.PI / 2, e.deathT * 4.5);
        }
        e.bar.visible = false;
        continue;
      }
      const dx = px - e.pos.x, dz = pz - e.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 75) { e.bar.visible = false; continue; }
      e.attackCd -= dt;
      let moving = false;
      let targetRot = e.rotY;

      // the home + yard is a safe zone: enemies do not chase into it
      const safeZone = px > -9.5 && px < 9.5 && pz > 4 && pz < 25;
      if (dist < e.aggro && !safeZone) e.state = 'chase';
      else if (dist > e.aggro * 1.7 || safeZone) e.state = 'idle';

      if (e.state === 'chase') {
        targetRot = Math.atan2(dx, dz);
        const closeEnough = e.type === 'walker' ? dist < 1.45 : dist < 7.5;
        if (!closeEnough) {
          const step = e.speed * dt;
          e.pos.x += (dx / dist) * step;
          e.pos.z += (dz / dist) * step;
          moving = true;
        }
        this.world.resolve(e.pos, 0.35);
        // attacks
        if (e.type === 'walker') {
          if (dist < 1.8 && e.attackCd <= 0) {
            e.attackCd = 1.3;
            this.damagePlayer(7 + e.dmg * 0.4 + e.rng() * 4);
          }
        } else {
          if (dist < 2.0 && e.attackCd <= 0) {
            e.attackCd = 1.2;
            this.damagePlayer(8 + e.rng() * 5);
          } else if (dist >= 2.0 && dist < 16 && e.attackCd <= 0) {
            e.attackCd = 1.75 + e.rng() * 0.6;
            const from = new THREE.Vector3(e.pos.x, 1.35, e.pos.z);
            const to = new THREE.Vector3(px, 1.25, pz);
            this.spawnTracer(from, to);
            if (e.rng() < 0.52) this.damagePlayer(7 + e.rng() * 6);
          }
        }
      } else {
        // idle wander
        e.wanderT -= dt;
        if (e.wanderT <= 0) {
          e.wanderT = 4 + e.rng() * 5;
          const a = e.rng() * Math.PI * 2;
          const r = 2 + e.rng() * 5;
          e.wander = { x: e.home.x + Math.cos(a) * r, z: e.home.z + Math.sin(a) * r };
        }
        if (e.wander) {
          const wx = e.wander.x - e.pos.x, wz = e.wander.z - e.pos.z;
          const wd = Math.hypot(wx, wz);
          if (wd > 0.4) {
            e.pos.x += (wx / wd) * e.speed * 0.35 * dt;
            e.pos.z += (wz / wd) * e.speed * 0.35 * dt;
            targetRot = Math.atan2(wx, wz);
            moving = true;
          }
        }
        this.world.resolve(e.pos, 0.35);
      }
      e.rotY = lerpAngle(e.rotY, targetRot, Math.min(1, dt * 6));
      e.char.position.set(e.pos.x, 0, e.pos.z);
      e.char.rotation.y = e.rotY;
      M.animateCharacter(e.char, dt, moving, e.speed > 2 ? 1.25 : 0.8, e.type === 'raider' && e.state === 'chase' && dist > 2 && dist < 16);
      this.setBar(e);
    }
  }
  findTarget(maxRange) {
    const fx = Math.sin(this.rotY), fz = Math.cos(this.rotY);
    let best = null, bestScore = 1e9;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > maxRange) continue;
      const dot = (dx * fx + dz * fz) / (d || 1);
      const ang = Math.acos(Math.max(-1, Math.min(1, dot)));
      if (ang > 1.0 && d > 2.6) continue;
      const score = ang + d * 0.03;
      if (score < bestScore) { bestScore = score; best = e; }
    }
    return best;
  }
  damageEnemy(e, dmg) {
    e.hp -= dmg;
    this.spawnBlood(e.pos.x, 1.2, e.pos.z);
    if (e.hp <= 0) {
      e.alive = false;
      e.state = 'dead';
      e.deathT = 0.001;
      e.bar.visible = false;
      this.state.kills = (this.state.kills || 0) + 1;
      const loot = rollLoot('body');
      this.ui.showLoot(loot, e.type === 'raider' ? 'راهزن از پای درآمد' : 'خاکسترنشین از پای درآمد');
    }
  }
  damagePlayer(dmg) {
    if (this.dead) return;
    this.hp = Math.max(0, this.hp - Math.round(dmg));
    this.ui.hurtFlash();
    if (this.hp <= 0) this.die();
  }
  die() {
    this.dead = true;
    this.reloading = 0;
    this.ui.showDeath();
  }
  respawn() {
    const penalty = Math.floor(this.state.coins * 0.1);
    this.state.coins -= penalty;
    this.hp = MAX_HP;
    this.dead = false;
    this.pos.set(0, 0, -1.5);
    this.rotY = Math.PI;
    const def = this.equippedDef();
    if (def) this.mag = def.mag;
    this.camInit = false;
    this.ui.hideDeath(penalty);
    this.save();
  }

  /* ------------------------------- effects ------------------------------- */
  spawnTracer(from, to) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([from.x, from.y, from.z, to.x, to.y, to.z], 3));
    const mat = new THREE.LineBasicMaterial({ color: '#ffd28a', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, mat, life: 0.07, max: 0.07 });
  }
  spawnBlood(x, y, z) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glowTex(), color: '#7c1b12', transparent: true, opacity: 0.85, depthWrite: false }));
    s.position.set(x + (Math.random() - 0.5) * 0.3, y + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.3);
    s.scale.setScalar(0.75);
    this.scene.add(s);
    this.effects.push({ obj: s, life: 0.28, max: 0.28, rise: 0.7 });
  }
  updateEffects(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.mat.opacity = Math.max(0, t.life / t.max) * 0.9;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        t.mat.dispose();
        this.tracers.splice(i, 1);
      }
    }
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt;
      e.obj.position.y += e.rise * dt;
      e.obj.material.opacity = Math.max(0, e.life / e.max) * 0.85;
      if (e.life <= 0) {
        this.scene.remove(e.obj);
        e.obj.material.dispose();
        this.effects.splice(i, 1);
      }
    }
  }

  /* ------------------------------- shooting ------------------------------- */
  startReload() {
    const def = this.equippedDef();
    if (!def || this.reloading > 0 || this.dead) return;
    if (this.mag >= def.mag) return;
    this.reloading = def.reload;
    this.reloadTotal = def.reload;
  }
  tryFire() {
    if (this.dead || this.reloading > 0) return;
    const now = performance.now() / 1000;
    const entry = this.invEntry(this.equippedUid);
    if (!entry || !isWeaponKey(entry.key)) {
      // fists
      if (now - this.lastShot < 0.65) return;
      this.lastShot = now;
      this.aimTimer = 0.4;
      const target = this.findTarget(2.2);
      if (target) this.damageEnemy(target, 9);
      return;
    }
    const def = WEAPONS[weaponIdOf(entry.key)];
    if (this.mag <= 0) { this.startReload(); return; }
    if (now - this.lastShot < 60 / def.rpm) return;
    this.lastShot = now;
    this.mag--;
    this.aimTimer = 1.3;
    this.shootBullets(def, entry);
    entry.dur--;
    if (entry.dur <= 0) this.breakWeapon(entry);
    else if (this.mag <= 0) this.startReload();
  }
  shootBullets(def, entry) {
    const fx = Math.sin(this.rotY), fz = Math.cos(this.rotY);
    const rx = fz, rz = -fx;
    const muzzle = new THREE.Vector3(this.pos.x + fx * 0.55 + rx * 0.22, 1.34, this.pos.z + fz * 0.55 + rz * 0.22);
    const target = this.findTarget(def.range + 5);
    const mult = rarityMult(entry.rarity);
    for (let i = 0; i < def.pellets; i++) {
      let end;
      if (target) {
        const dx = target.pos.x - this.pos.x, dz = target.pos.z - this.pos.z;
        const dist = Math.hypot(dx, dz);
        const chance = dist < 3 ? 0.96 : def.pellets > 1 ? Math.max(0.35, 0.9 - dist * 0.03) : Math.max(0.55, 0.95 - dist * 0.012);
        if (Math.random() < chance) {
          const dmg = def.dmg * mult * (0.88 + Math.random() * 0.24);
          this.damageEnemy(target, dmg);
          end = new THREE.Vector3(target.pos.x + (Math.random() - 0.5) * 0.3, 1.2 + Math.random() * 0.35, target.pos.z + (Math.random() - 0.5) * 0.3);
        } else {
          end = new THREE.Vector3(muzzle.x + fx * def.range * 0.8, 1.1, muzzle.z + fz * def.range * 0.8);
        }
      } else {
        const sp = (Math.random() - 0.5) * 2 * def.spread;
        const cs = Math.cos(sp), sn = Math.sin(sp);
        const ddx = fx * cs + rx * sn, ddz = fz * cs + rz * sn;
        end = new THREE.Vector3(muzzle.x + ddx * def.range * 0.8, 0.9 + Math.random() * 0.6, muzzle.z + ddz * def.range * 0.8);
      }
      this.spawnTracer(muzzle, end);
    }
    // muzzle flash
    this.muzzleLight.position.set(muzzle.x, muzzle.y, muzzle.z);
    this.muzzleLight.intensity = 9;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glowTex(), color: '#ffd28a', transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.copy(muzzle);
    s.scale.setScalar(0.9);
    this.scene.add(s);
    this.effects.push({ obj: s, life: 0.06, max: 0.06, rise: 0 });
  }
  breakWeapon(entry) {
    const def = WEAPONS[weaponIdOf(entry.key)];
    this.removeEntry(entry.uid, 1);
    this.ui.toast(`${def.name} فرسوده شد و از کار افتاد!`);
    const best = this.bestWeapon();
    if (best) this.equip(best.uid);
    else { this.equippedUid = null; M.attachWeapon(this.char, null); this.mag = 0; }
  }

  /* ------------------------------- interaction ------------------------------- */
  findInteractable() {
    let best = null, bestD = 1e9;
    for (const c of this.world.containers) {
      if (c.searched) continue;
      const d = Math.hypot(this.pos.x - c.x, this.pos.z - c.z);
      if (d < c.radius && d < bestD) {
        bestD = d;
        const label = c.type === 'body' ? 'جستجوی جسد' : c.type === 'wreck' ? 'جستجوی ماشین' : c.type === 'locker' ? 'جستجوی کمد' : c.type === 'military' ? (c.label || 'جستجوی محمولهٔ نظامی') : 'جستجوی جعبه';
        best = { kind: 'container', obj: c, label, hold: true, time: c.type === 'wreck' ? 2.2 : 1.6 };
      }
    }
    for (const it of this.world.interactables) {
      const d = Math.hypot(this.pos.x - it.x, this.pos.z - it.z);
      if (d < it.r && d < bestD) {
        bestD = d;
        best = { kind: it.type, obj: it, label: it.label, hold: it.type === 'mining' ? false : it.type === 'npc' || it.type === 'stash' || it.type === 'bed' || it.type === 'door', time: it.type === 'bed' ? 1.0 : 0.8 };
      }
    }
    return best;
  }
  triggerInteract(target) {
    if (!target) return;
    if (target.kind === 'container') {
      const c = target.obj;
      c.searched = true;
      if (!this.state.searched) this.state.searched = [];
      this.state.searched.push(c.id);
      const biasType = c.type;
      const loot = rollLoot(biasType === 'wreck' ? 'wreck' : biasType);
      this.ui.showLoot(loot, target.label.replace('جستجوی ', ''));
      this.save();
    } else if (target.kind === 'mining') {
      this.ui.openMining();
    } else if (target.kind === 'bed') {
      this.hp = MAX_HP;
      this.ui.toast('استراحت کردی. سلامتی کامل شد.');
    } else if (target.kind === 'stash') {
      this.ui.openInventory();
    } else if (target.kind === 'npc') {
      const line = NPC_LINES[this.npcLine % NPC_LINES.length];
      this.npcLine++;
      this.ui.showDialog('راشد', line);
    } else if (target.kind === 'door') {
      this.ui.toast(this.world.insideHome(this.pos.x, this.pos.z) ? 'خارج از خانه: مراقب راهزنان باش.' : 'به خانه برگشتی.');
    }
  }
  updateInteract(dt) {
    const target = this.findInteractable();
    this.interactTarget = target;
    if (!target) {
      this.interactProgress = 0;
      return;
    }
    if (target.kind === 'container') {
      if (this.input.interact) {
        this.interactProgress += dt / target.time;
        if (this.interactProgress >= 1) {
          this.interactProgress = 0;
          this.input.interact = false;
          this.triggerInteract(target);
        }
      } else {
        this.interactProgress = Math.max(0, this.interactProgress - dt * 2);
      }
    } else if (this.input.interact && !this.interactLatch) {
      this.interactLatch = true;
      this.triggerInteract(target);
    }
    if (!this.input.interact) this.interactLatch = false;
  }

  /* ------------------------------- main update ------------------------------- */
  update(dt) {
    dt = Math.min(dt, 0.05);
    this.time += dt;

    // keyboard -> input
    const k = this.keys;
    let kx = 0, ky = 0;
    if (k.KeyA || k.ArrowLeft) kx -= 1;
    if (k.KeyD || k.ArrowRight) kx += 1;
    if (k.KeyW || k.ArrowUp) ky += 1;
    if (k.KeyS || k.ArrowDown) ky -= 1;
    let ix = this.input.x, iy = this.input.y;
    if (kx !== 0 || ky !== 0) {
      const l = Math.hypot(kx, ky);
      ix = kx / l; iy = ky / l;
    }
    const fire = this.input.fire || !!k.Space;
    const interact = this.input.interact || !!k.KeyE;

    const len = Math.hypot(ix, iy);
    const mag = len > 0.14 ? Math.min(1, len) : 0;
    let moving = false;

    if (!this.dead) {
      if (mag > 0 && !this.ui.blockingInput) {
        const dx = ix / len, dz = -iy / len;
        const sprint = mag > 0.92 && !fire ? 1.18 : 1;
        let speed = 4.4 * Math.min(1, mag + 0.15) * sprint;
        if (fire) speed *= 0.72;
        const np = { x: this.pos.x + dx * speed * dt, z: this.pos.z + dz * speed * dt };
        this.world.resolve(np, PLAYER_RADIUS);
        const rr = Math.hypot(np.x, np.z);
        if (rr > WORLD_RADIUS) { np.x *= WORLD_RADIUS / rr; np.z *= WORLD_RADIUS / rr; }
        this.pos.x = np.x; this.pos.z = np.z;
        this.rotY = lerpAngle(this.rotY, Math.atan2(dx, dz), Math.min(1, dt * 11));
        moving = true;
      }
      // combat
      if (fire) this.tryFire();
      if (this.reloading > 0) {
        this.reloading -= dt;
        if (this.reloading <= 0) {
          this.reloading = 0;
          const def = this.equippedDef();
          if (def) this.mag = def.mag;
        }
      }
      this.aimTimer -= dt;
      this.updateInteract(dt);
    }

    // player visuals
    this.char.position.set(this.pos.x, 0, this.pos.z);
    this.char.rotation.y = this.rotY;
    M.animateCharacter(this.char, dt, moving, 1.0, this.aimTimer > 0);
    if (this.dead) this.char.rotation.x = Math.min(Math.PI / 2, this.char.rotation.x + dt * 4);
    else this.char.rotation.x = 0;

    // roof visibility and indoor blend
    const inside = this.world.insideHome(this.pos.x, this.pos.z);
    this.world.updateRoofs(this.pos);
    const targetK = inside ? 1 : 0;
    this.indoorK += (targetK - this.indoorK) * Math.min(1, dt * 4);
    this.scene.fog.density = 0.0068 * (1 - this.indoorK) + 0.0022 * this.indoorK;
    this.hemi.intensity = 1.3 * (1 - this.indoorK) + 0.85 * this.indoorK;
    this.sun.intensity = 3.2 * (1 - this.indoorK) + 1.4 * this.indoorK;
    this.ambient.intensity = 0.42 * (1 - this.indoorK) + 0.3 * this.indoorK;

    // camera
    const offOut = { x: 0, y: 17.5, z: 11.5 };
    const offIn = { x: 0, y: 11.2, z: 7.6 };
    const ox = offOut.x * (1 - this.indoorK) + offIn.x * this.indoorK;
    const oy = offOut.y * (1 - this.indoorK) + offIn.y * this.indoorK;
    const oz = offOut.z * (1 - this.indoorK) + offIn.z * this.indoorK;
    const tx = this.pos.x + ox, ty = oy, tz = this.pos.z + oz;
    if (!this.camInit) { this.camPos.set(tx, ty, tz); this.camInit = true; }
    else {
      const kk = Math.min(1, dt * 6);
      this.camPos.x += (tx - this.camPos.x) * kk;
      this.camPos.y += (ty - this.camPos.y) * kk;
      this.camPos.z += (tz - this.camPos.z) * kk;
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.pos.x, 1.15, this.pos.z);

    // sun follows player for crisp shadows
    this.sun.position.set(this.pos.x + 16, 26, this.pos.z + 11);
    this.sun.target.position.set(this.pos.x, 0, this.pos.z);
    this.sun.target.updateMatrixWorld();

    // enemies, effects, lights
    this.updateEnemies(dt);
    this.updateEffects(dt);
    this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 90);
    if (this.rigMesh) {
      const t = this.time;
      this.rigMesh.userData.ledMat.emissiveIntensity = 2 + Math.sin(t * 3.2) * 0.7;
      this.rigMesh.userData.glow.intensity = (this.rigLightBase || 2.2) * (0.8 + Math.sin(t * 3.2) * 0.2);
    }
    // NPC idle
    if (Math.hypot(this.pos.x - this.npc.position.x, this.pos.z - this.npc.position.z) < 40) {
      const rig = this.npc.userData.rig;
      rig.armR.rotation.x = -0.25 + Math.sin(this.time * 1.4) * 0.15;
      rig.head.rotation.y = Math.sin(this.time * 0.7) * 0.25;
    }

    // HUD
    this.hudTimer += dt;
    if (this.hudTimer > 0.1) {
      this.hudTimer = 0;
      this.pushHud();
    }
    this.mapTimer += dt;
    if (this.mapTimer > 0.14) {
      this.mapTimer = 0;
      this.ui.drawMinimap(this);
    }
    this.saveTimer += dt;
    if (this.saveTimer > 10) { this.saveTimer = 0; this.save(); }
  }

  pushHud() {
    const def = this.equippedDef();
    const entry = this.invEntry(this.equippedUid);
    const clockMin = (18 * 60 + 30 + Math.floor(this.time * 2)) % 1440;
    const day = 1 + Math.floor((18 * 60 + 30 + this.time * 2) / 1440);
    const hh = String(Math.floor(clockMin / 60)).padStart(2, '0');
    const mm = String(clockMin % 60).padStart(2, '0');
    this.ui.updateHud({
      hp: this.hp, maxHp: MAX_HP,
      weaponName: def ? def.name : 'دست‌ها',
      weaponBadge: def ? def.badge : 'H2H',
      rarity: entry ? entry.rarity : 'common',
      durPct: entry && def ? Math.max(0, entry.dur / entry.maxDur) : 1,
      dur: entry ? entry.dur : 0,
      mag: def ? this.mag : 0,
      magSize: def ? def.mag : 0,
      reloading: this.reloading > 0 ? 1 - this.reloading / this.reloadTotal : 0,
      coins: this.state.coins,
      inside: this.world.insideHome(this.pos.x, this.pos.z),
      distanceFromHome: Math.round(Math.hypot(this.pos.x, this.pos.z)),
      prompt: this.interactTarget && !this.dead ? this.interactTarget.label : '',
      promptHold: this.interactTarget ? this.interactTarget.hold : false,
      promptProgress: this.interactProgress,
      clock: `روز ${day} — ${hh}:${mm}`,
      threat: this.nearbyEnemies(),
      pendingHourly: this.rigHourly(),
      rigPending: Math.floor(this.rigPending()),
      invCount: this.state.inv.length,
    });
  }
  nearbyEnemies() {
    let n = 0;
    for (const e of this.enemies) if (e.alive && Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) < 26) n++;
    return n;
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  save() {
    if (this.state) {
      this.state.pos = { x: this.pos.x, z: this.pos.z };
      this.state.hp = this.hp;
      this.state.equippedUid = this.equippedUid;
      this.state.time = this.time;
    }
    this.ui.persist(this.state);
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
  }
}

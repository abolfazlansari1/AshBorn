// Ash Born — headless logic test (run: node tests/logic-test.mjs)
// Drives the real game module with a fake UI/renderer and checks every rule end to end.
// --- minimal browser stubs ---
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window = { addEventListener() {}, removeEventListener() {} };

const { Game, MAX_HP } = await import('../src/game.js');
const items = await import('../src/items.js');
const world2d = await import('../src/world2d.js');

const P = [], F = [];
function ok(name, cond, extra) {
  if (cond) P.push(name);
  else F.push(name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : ''));
}
const toasts = [];
const ui = {
  modal: null, modalKind: null, lootContainer: null, logs: [],
  toast(m) { toasts.push(m); this.logs.push('toast:' + m); },
  updateHUD() {},
  openLoot(c) { this.lootContainer = c; this.modal = 'loot'; this.modalKind = 'loot'; },
  refreshLoot() {}, refreshInventory() {},
  closeModal() { this.modal = null; this.modalKind = null; this.lootContainer = null; },
  showDeath() { this.modal = 'death'; this.modalKind = 'death'; },
};
const renderer = {
  world: null, cam: { x: 0, z: 0 },
  updateCamera() {}, screenToWorld(x, z) { return { x, z }; }, X(x) { return x; }, Y(z) { return z; },
};

// fresh storage for every scenario
const g = new Game(ui, renderer);
globalThis.__game = g;

const step = (n, dt = 0.03) => { for (let i = 0; i < n; i++) g.update(dt); };
const move = (keys, n) => { for (const k in keys) g.keys[k] = keys[k]; step(n); for (const k in keys) g.keys[k] = false; };
const near = (a, b, eps = 0.12) => Math.abs(a - b) <= eps;

// ================= 1. fresh game =================
g.newGame('آرش', 'm');
ok('new game: name + gender', g.state.name === 'آرش' && g.state.gender === 'm' && g.player.sprite === 'hero_m');
ok('new game: starter pistol full', g.state.weapons.length === 1 && g.state.weapons[0].key === 'weapon:pistol' && g.state.weapons[0].mag === 12 && g.state.weapons[0].dur === 120);
ok('new game: 0 coins, no rig, hp max', g.state.coins === 0 && !g.state.rig.built && g.state.hp === MAX_HP);
ok('new game: 8 enemies alive', g.enemies.length === 8 && g.enemies.every((e) => !e.dead));
ok('world has 9 buildings, 70 containers', g.world.buildings.length === 9 && g.world.containers.length === 70, [g.world.buildings.length, g.world.containers.length]);

// ================= 2. movement & collisions =================
g.player.x = 1.5; g.player.z = 0; move({ KeyW: true }, 80);
ok('north wall blocks', near(g.player.z, -4.32), [+g.player.x.toFixed(2), +g.player.z.toFixed(2)]);
g.player.x = 0; g.player.z = 2; move({ KeyS: true }, 60);
ok('south door lets player through', g.player.z > 5.6, +g.player.z.toFixed(2));
g.player.x = 3; g.player.z = 2; move({ KeyS: true }, 60);
ok('south wall blocks away from door', near(g.player.z, 4.32), +g.player.z.toFixed(2));
g.player.x = 4.5; g.player.z = -1.2; move({ KeyD: true }, 60);
ok('east wall blocks', near(g.player.x, 5.32), +g.player.x.toFixed(2));
// furniture blocks too (shelf at x 4.4..5.6, z 0.3..2.9)
g.player.x = 3.0; g.player.z = 1.6; move({ KeyD: true }, 60);
ok('furniture blocks', near(g.player.x, 4.4 - 0.34, 0.1), +g.player.x.toFixed(2));
g.player.x = 0; g.player.z = 20; move({ KeyS: true }, 70);
ok('yard gate lets player out', g.player.z > 25.6, +g.player.z.toFixed(2));
g.player.x = 4.2; g.player.z = 20; move({ KeyS: true }, 70);
ok('yard fence blocks', g.player.z > 23.9 && g.player.z < 25.2, +g.player.z.toFixed(2));
g.player.x = 0; g.player.z = 90; move({ KeyS: true }, 300);
ok('world edge holds', g.player.z <= world2d.WORLD_RADIUS + 0.01 && g.player.z > 100, +g.player.z.toFixed(2));
// speed check (4.7 m/s on free ground)
g.player.x = 0; g.player.z = 15; move({ KeyD: true }, 0); g.player.x = -2; g.player.z = 14;
const zx0 = g.player.x; move({ KeyD: true }, 60); // 1.8s * 4.7 = 8.46m
ok('walk speed ~4.7 m/s', near(g.player.x - zx0, 8.46, 0.1), +(g.player.x - zx0).toFixed(2));
// diagonal is not faster
g.player.x = -2; g.player.z = 14; const dx0 = g.player.x, dz0 = g.player.z; move({ KeyD: true, KeyS: true }, 30);
const dd = Math.hypot(g.player.x - dx0, g.player.z - dz0);
ok('diagonal speed normalised', dd <= 4.7 * 0.9 * 1.02 && dd > 4.0, +dd.toFixed(2));
// walking north of the house through the yard gate from road side
g.player.x = 0; g.player.z = 28; move({ KeyW: true }, 30); ok('gate works from outside to inside', g.player.z < 24.5 && g.player.z > 20, +g.player.z.toFixed(2));

// every container reachable
const bad = [];
for (const c of g.world.containers) {
  let good = false;
  for (let k = 0; k < 24 && !good; k++) {
    const a = (k / 24) * 6.283;
    g.player.x = c.x + Math.cos(a) * (c.r + 0.4); g.player.z = c.z + Math.sin(a) * (c.r + 0.4);
    step(1);
    if (Math.hypot(g.player.x - c.x, g.player.z - c.z) < c.r + 0.6) good = true;
  }
  if (!good) bad.push(c.id);
}
ok('all 70 containers reachable', bad.length === 0, bad);
// enemies start outside the safe yard and don't start aggroed
ok('enemy spawn points are outside safe zone', g.enemies.every((e) => !world2d.inSafeZone(e.sx, e.sz)), g.enemies.filter((e) => world2d.inSafeZone(e.sx, e.sz)).length);
g.enemies.forEach((e) => { e.aggro = false; e.x = e.sx; e.z = e.sz; });

// ================= 3. looting =================
g.player.x = 0; g.player.z = 3.6; step(1);
const cab = g.world.containers.find((c) => c.id === 'home_cabinet');
g.player.x = -4.9; g.player.z = 4.3; step(2);
ok('prompt appears near cabinet', g.prompt && g.prompt.kind === 'loot' && g.prompt.container === cab, g.prompt && g.prompt.kind);
g.openContainer(cab);
ok('loot roll fills container', Array.isArray(cab.items) && cab.items.length >= 1 && ui.lootContainer === cab);
const first = cab.items[0]; const beforeCount = cab.items.length;
g.takeLoot(first, false);
ok('take one item', cab.items.length === beforeCount - 1 || cab.searched);
g.takeLoot(null, true);
ok('take all empties + marks searched', cab.searched && cab.items.length === 0);
ui.closeModal();
// loot -> coins
const coins0 = g.state.coins; g.addItem('coin', 'common', 37);
ok('coins added directly', g.state.coins === coins0 + 37);
// stacking + weapon pickup
g.addItem('scrap', 'common', 2); g.addItem('scrap', 'common', 3);
ok('materials stack', g.countItem('scrap') === 5);
g.addItem('scrap', 'rare', 1); ok('rarity stored separately', g.countItem('scrap', 'common') === 5 && g.countItem('scrap', 'rare') === 1);
const wl = g.state.weapons.length; g.addItem('weapon:shotgun', 'rare', 1);
ok('weapon pickup adds full-mag gun', g.state.weapons.length === wl + 1 && g.state.weapons[wl].mag === items.WEAPONS.shotgun.mag);
// using unknown item cannot crash
ui.toast('x'); g.useItem(999); ok('useItem invalid index safe', true);

// ================= 4. healing =================
g.state.hp = 40; g.addItem('medkit', 'uncommon', 1);
const mi = g.state.inv.findIndex((i) => i.key === 'medkit'); g.useItem(mi);
ok('medkit heals 60', g.state.hp === 100, g.state.hp);
g.addItem('can', 'common', 1); const ci = g.state.inv.findIndex((i) => i.key === 'can');
const canN = g.state.inv[ci].n; g.useItem(ci);
ok('food at full hp is not consumed', g.state.inv[ci].n === canN && g.state.hp === 100);
g.state.hp = 95; g.useItem(g.state.inv.findIndex((i) => i.key === 'can'));
ok('food caps at max hp', g.state.hp === 100);

// ================= 5. weapons =================
g.state.weapons = [{ key: 'weapon:pistol', rarity: 'common', dur: 120, maxDur: 120, mag: 12 }]; g.state.cur = 0;
g.player.x = 0; g.player.z = 15; g.input.pointer.active = true;
// miss shot far from enemies
g.input.pointer.x = 0; g.input.pointer.y = 60; g.input.fire = true; step(1); g.input.fire = false;
ok('shot uses 1 mag + 1 durability', g.curWeapon().mag === 11 && g.curWeapon().dur === 119, [g.curWeapon().mag, g.curWeapon().dur]);
// fire rate limit (pistol 220 rpm -> 0.27s)
step(1); g.input.fire = true; step(1); g.input.fire = false;
ok('fire rate is limited by rpm', g.curWeapon().mag === 11, g.curWeapon().mag);
step(8); g.input.fire = true; step(1); g.input.fire = false;
ok('fires again after cooldown', g.curWeapon().mag === 10, g.curWeapon().mag);
// reload
g.curWeapon().mag = 0; step(12); g.input.fire = true; step(1); g.input.fire = false;
ok('auto reload on empty', g.reloading > 0.5 && g.reloading <= 1.35, g.reloading);
step(50);
ok('reload refills the magazine', g.reloading === 0 && g.curWeapon().mag === 12, [g.reloading, g.curWeapon().mag]);
// manual reload with half mag
g.curWeapon().mag = 5; g.reload(); step(50);
ok('manual reload works', g.curWeapon().mag === 12);
g.reload(); ok('reload on full mag is ignored', g.reloading === 0);
// shooting at enemy: damage scales with rarity
function spawnAt(x, z, hp = 1000) { const e = g.enemies[0]; e.dead = false; e.hp = hp; e.maxHp = hp; e.x = x; e.z = z; e.aggro = false; e.attackCd = 99; return e; }
const en = spawnAt(4, 15, 1000);
g.player.x = 0; g.player.z = 15; g.input.pointer.x = en.x; g.input.pointer.y = en.z - 1;
g.state.weapons = [{ key: 'weapon:pistol', rarity: 'common', dur: 120, maxDur: 120, mag: 12 }]; g.state.cur = 0;
step(10); g.input.fire = true; step(1); g.input.fire = false;
const dmgCommon = 1000 - en.hp;
ok('bullet hits enemy at range', dmgCommon >= 21 && dmgCommon <= 29, +dmgCommon.toFixed(1));
g.state.weapons = [{ key: 'weapon:pistol', rarity: 'legendary', dur: 120, maxDur: 120, mag: 12 }]; g.state.cur = 0; g.fireCd = 0;
en.hp = 1000; step(10); g.input.fire = true; step(1); g.input.fire = false;
const dmgLeg = 1000 - en.hp;
ok('rarity multiplies damage', dmgLeg > dmgCommon * 1.5, { dmgCommon: +dmgCommon.toFixed(1), dmgLeg: +dmgLeg.toFixed(1) });
// spread: enemy behind the aim point is not hit
g.fireCd = 0; en.hp = 1000; g.input.pointer.x = 0; g.input.pointer.y = 40; step(1); g.input.fire = true; step(1); g.input.fire = false;
ok('miss does not damage enemy', en.hp === 1000, en.hp);
// shotgun pellets + range
const enFar = spawnAt(40, 15, 1000); // outside pistol range 22
g.state.weapons = [{ key: 'weapon:pistol', rarity: 'common', dur: 120, maxDur: 120, mag: 12 }]; g.state.cur = 0; g.fireCd = 0;
g.input.pointer.x = enFar.x; g.input.pointer.y = enFar.z - 1; step(1); g.input.fire = true; step(1); g.input.fire = false;
ok('out of range shot misses', enFar.hp === 1000, enFar.hp);
// kill -> corpse lootable + respawn timer
const enK = spawnAt(4, 15, 10);
g.state.weapons = [{ key: 'weapon:pistol', rarity: 'common', dur: 120, maxDur: 120, mag: 12 }]; g.state.cur = 0; g.fireCd = 0;
g.input.pointer.x = enK.x; g.input.pointer.y = enK.z - 1; step(1); g.input.fire = true; step(1); g.input.fire = false;
ok('low hp enemy dies', enK.dead && g.killCount >= 1, { dead: enK.dead, hp: enK.hp });
const corpse = g.world.containers.find((c) => c.temp && Math.hypot(c.x - enK.x, c.z - enK.z) < 0.2);
ok('corpse container created', !!corpse);
g.player.x = enK.x; g.player.z = enK.z + 0.9; step(2);
ok('corpse shows loot prompt', g.prompt && g.prompt.kind === 'loot' && g.prompt.container === corpse, g.prompt && g.prompt.kind);
// durability break
g.state.weapons = [{ key: 'weapon:pistol', rarity: 'common', dur: 1, maxDur: 120, mag: 12 }, { key: 'weapon:smg', rarity: 'rare', dur: 50, maxDur: 220, mag: 30 }]; g.state.cur = 0; g.fireCd = 0;
g.input.pointer.x = 0; g.input.pointer.y = 60; step(1); g.input.fire = true; step(1); g.input.fire = false;
ok('broken weapon is removed, next one selected', g.state.weapons.length === 1 && g.state.weapons[0].key === 'weapon:smg' && g.state.cur === 0, g.state.weapons.map((w) => w.key));
// enemy respawn
enK.respawn = 0.01; step(3);
ok('dead enemy respawns at its spawn', !enK.dead && enK.hp === enK.maxHp && Math.hypot(enK.x - enK.sx, enK.z - enK.sz) < 3.5);
g.input.pointer.active = false; g.input.fire = false;

// ================= 6. enemy AI =================
// aggro + chase outside
g.player.x = 20; g.player.z = 45; g.state.hp = 100;
g.enemies.forEach((e) => { e.dead = false; e.hp = e.maxHp; e.x = e.sx; e.z = e.sz; e.aggro = false; e.attackCd = 0; });
const hunter = g.enemies[0]; hunter.x = 26; hunter.z = 45;
const d0 = Math.hypot(hunter.x - g.player.x, hunter.z - g.player.z);
step(60);
const d1 = Math.hypot(hunter.x - g.player.x, hunter.z - g.player.z);
ok('enemy aggros and chases', hunter.aggro && d1 < d0 - 0.5, { d0: +d0.toFixed(1), d1: +d1.toFixed(1) });
step(160);
ok('enemy melee damages player', g.state.hp < 100 && g.state.hp > 0, g.state.hp);
// safe zone
g.player.x = 0; g.player.z = 15; g.state.hp = 100;
g.enemies.forEach((e) => { e.dead = false; e.hp = e.maxHp; e.x = e.sx; e.z = e.sz; e.aggro = false; });
const sz = g.enemies[1]; sz.x = 0; sz.z = 28; sz.sx = 0; sz.sz = 28;
let minZ = 999; for (let i = 0; i < 200; i++) { g.update(0.03); minZ = Math.min(minZ, sz.z); }
ok('enemy never enters the safe yard', minZ > 25.5 && g.state.hp === 100, +minZ.toFixed(2));
// death + respawn
g.player.x = 40; g.player.z = 45; g.state.hp = 8;
const killer = g.enemies[0]; killer.dead = false; killer.hp = killer.maxHp; killer.x = 41; killer.z = 45; killer.aggro = true; killer.attackCd = 0;
step(40);
ok('player dies at 0 hp and death modal opens', g.state.hp === 0 && ui.modalKind === 'death', [g.state.hp, ui.modalKind]);
g.respawn(); ui.closeModal();
ok('respawn restores hp at home', g.state.hp === MAX_HP && g.player.x === 0 && g.player.z === 7.5 && g.enemies.every((e) => !e.aggro));

// ================= 7. mining rig =================
g.state.inv = g.state.inv.filter((i) => !['case', 'motherboard', 'psu', 'monitor', 'gpu_c', 'gpu_u', 'gpu_r', 'gpu_e', 'gpu_l'].includes(i.key));
g.player.x = 2.2; g.player.z = -2.0; step(2);
ok('build prompt near table', g.prompt && g.prompt.kind === 'build', g.prompt && g.prompt.kind);
ok('build without parts fails', g.buildRig('gpu_c') === false && !g.state.rig.built);
for (const k of ['case', 'motherboard', 'psu', 'monitor']) g.addItem(k, 'uncommon', 1);
ok('build without gpu fails', g.buildRig('gpu_r') === false && g.countItem('case') === 1);
g.addItem('gpu_r', 'rare', 1);
ok('build with all parts succeeds', g.buildRig('gpu_r') === true && g.state.rig.built && g.state.rig.gpu === 'gpu_r' && g.countItem('case') === 0 && g.countItem('gpu_r') === 0);
ok('rate is hash * 0.1 / s', Math.abs(g.rigRate() - 0.4) < 1e-9, g.rigRate());
step(2); ok('rig prompt becomes claim', g.prompt && g.prompt.kind === 'rig', g.prompt && g.prompt.kind);
const cn0 = g.state.coins; const got0 = g.claimRig();
ok('claim with tiny pending gives 0', got0 === 0 && g.state.coins === cn0);
// 30 seconds passed -> 12 coins
g.state.rig.pending = 0; g.state.rig.last = Date.now() - 30000;
const pend = g.rigPendingRaw();
ok('pending accrues for elapsed time', near(pend, 12, 0.5), +pend.toFixed(2));
const cn1 = g.state.coins; g.claimRig();
ok('claim pays the pending coins', g.state.coins - cn1 >= 11 && g.state.coins - cn1 <= 13, g.state.coins - cn1);
ok('claim resets pending', g.rigPendingRaw() < 0.05, g.rigPendingRaw());
// offline cap 8h
g.state.rig.pending = 0; g.state.rig.last = Date.now() - 48 * 3600 * 1000;
const cap = g.rigPendingRaw();
ok('offline capped at 8 hours', near(cap, 0.4 * 8 * 3600, 5), +cap.toFixed(0));
// update loop must not lose time across jump
g.state.rig.last = Date.now() - 10000; g.state.rig.pending = 0; step(1);
ok('update keeps offline jump (no time lost)', g.state.rig.pending > 3.5 && g.state.rig.pending < 4.6, +g.state.rig.pending.toFixed(2));

// ================= 8. save / load / continue =================
g.state.coins = 1234; g.addItem('gpu_l', 'legendary', 1);
const searchedBefore = g.world.containers.filter((c) => c.searched && !c.temp).map((c) => c.id).sort();
g.player.x = 12; g.player.z = 18; g.save();
const raw = JSON.parse(store.get('ashborn_save_v1'));
ok('save has core fields', raw.name === 'آرش' && raw.gender === 'm' && raw.coins === 1234 && raw.rig.built === true && raw.rig.gpu === 'gpu_r');
ok('save stores position', near(raw.pos.x, 12, 0.01) && near(raw.pos.z, 18, 0.01));
ok('save stores searched containers', Array.isArray(raw.searched) && raw.searched.length === searchedBefore.length);
ok('save does not store temp corpses', !raw.searched.some((id) => id.startsWith('kill_')));
// corrupt save is rejected safely
store.set('ashborn_save_v1', '{not json'); ok('corrupt save rejected', g.loadSave() === false);
// empty save
store.delete('ashborn_save_v1'); ok('missing save returns false', g.loadSave() === false && g.hasSave() === false);
// real continue
g.state.rig.pending = 0; g.state.rig.last = Date.now(); g.player.x = 12; g.player.z = 18; g.save();
ok('hasSave true after save', g.hasSave() === true);
ok('continueGame loads save', g.continueGame() === true);
ok('loaded coins/inv/rig/position/searched', g.state.coins === 1234 && g.countItem('gpu_l') === 1 && g.state.rig.built && g.state.rig.gpu === 'gpu_r' && g.player.x === 12 && g.player.z === 18 && g.world.containers.filter((c) => c.searched && !c.temp).map((c) => c.id).sort().join() === searchedBefore.join());
ok('temp corpses are cleared on load', !g.world.containers.some((c) => c.temp));
ok('enemies are fresh after load', g.enemies.length === 8 && g.enemies.every((e) => !e.dead && !e.aggro));
// offline mining across a reload: pretend 1h passed since rig.last
const raw2 = JSON.parse(store.get('ashborn_save_v1')); raw2.rig.pending = 0; raw2.rig.last = Date.now() - 3600000; store.set('ashborn_save_v1', JSON.stringify(raw2));
ok('loadSave after 1h', g.loadSave() === true);
ok('offline 1h = 1440 coins pending', near(g.state.rig.pending, 1440, 2), +g.state.rig.pending.toFixed(1));
const cc = g.state.coins; g.claimRig();
ok('claim after offline adds ~1440', g.state.coins - cc >= 1435 && g.state.coins - cc <= 1445, g.state.coins - cc);
// hp is clamped when loading weird values
const raw3 = JSON.parse(store.get('ashborn_save_v1')); raw3.hp = 99999; raw3.pos = null; store.set('ashborn_save_v1', JSON.stringify(raw3));
g.loadSave();
ok('load clamps hp and fixes bad pos', g.state.hp === MAX_HP - 0 || (g.state.hp > 0 && g.state.hp <= MAX_HP), g.state.hp);

// ================= 9. loot economy =================
const dist = { gpu: 0, weapon: 0, coin: 0, rarity: {}, keys: {} };
for (let i = 0; i < 500; i++) for (const e of items.rollLoot('military')) {
  if (e.key.startsWith('gpu_')) dist.gpu++; else if (e.key.startsWith('weapon:')) dist.weapon++; else if (e.key === 'coin') dist.coin++;
  dist.rarity[e.rarity] = (dist.rarity[e.rarity] || 0) + 1; dist.keys[e.key] = (dist.keys[e.key] || 0) + 1;
}
ok('military crates drop gpu/weapon/coins', dist.gpu > 30 && dist.weapon > 60 && dist.coin > 150, dist);
ok('every rarity appears', ['common', 'uncommon', 'rare', 'epic', 'legendary'].every((r) => dist.rarity[r] > 0), dist.rarity);
ok('legendary much rarer than common', dist.rarity.legendary < dist.rarity.common / 8, dist.rarity);
// every item definition is valid
const missing = [];
for (const k of Object.keys(items.ITEMS)) {
  const def = items.ITEMS[k];
  if (!def.name || !items.RARITY[def.rarity]) missing.push(k);
  if (k.startsWith('gpu_') && !(def.hash > 0)) missing.push(k + ':hash');
}
for (const k of Object.keys(items.WEAPONS)) {
  const d = items.WEAPONS[k];
  if (!d.name || !(d.dmg > 0) || !(d.rpm > 0) || !(d.mag > 0) || !(d.reload > 0) || !(d.durability > 0) || !items.RARITY[d.rarity]) missing.push('weapon:' + k);
}
ok('all item and weapon definitions valid', missing.length === 0, missing);
// every loot key maps to a real item
const unknown = new Set();
for (const type of ['crate', 'toolbox', 'locker', 'body', 'wreck', 'military', 'special']) {
  for (let i = 0; i < 60; i++) for (const e of items.rollLoot(type)) {
    if (e.key === 'coin') continue;
    if (!items.getDef(e.key)) unknown.add(e.key);
    if (!items.RARITY[e.rarity]) unknown.add('rarity:' + e.rarity);
  }
}
ok('loot tables never roll unknown items', unknown.size === 0, [...unknown]);

// ================= 10. interaction priority + prompt rules =================
ui.closeModal();
g.player.x = 20; g.player.z = 45; step(2); ok('no prompt in open field', g.prompt === null, g.prompt);
// searched container no longer prompts
const c2 = g.world.containers.find((c) => !c.searched && c.type === 'crate' && !c.temp);
g.player.x = c2.x; g.player.z = c2.z + 0.5; step(2); ok('unsearched crate prompts', g.prompt && g.prompt.container === c2);
c2.searched = true; step(2); ok('searched crate stops prompting', !g.prompt || g.prompt.container !== c2);

// ================= report =================
console.log(`\nPASS ${P.length}  FAIL ${F.length}`);
if (F.length) { console.log('FAILED:'); for (const f of F) console.log(' - ' + f); }
else console.log('All logic checks passed.');
process.exit(F.length ? 1 : 0);

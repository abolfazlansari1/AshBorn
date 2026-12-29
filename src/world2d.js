// Ash Born — 2D world definition (all units are meters; +z is south)
export const WORLD_RADIUS = 106;
export const PPM = 22; // pixels per meter at zoom 1
export const WALL_T = 0.34; // wall thickness
export const WALL_FACE = 0.62; // drawn "height" of walls, gives the 2.5D elevation look

export const HOME = { x0: -6, x1: 6, z0: -5, z1: 5 };
export const HOME_DOOR = { x: -0.95, w: 1.9 }; // gap on the south wall of the home
export const YARD = { x0: -9, x1: 9, z0: 5, z1: 25 };
export const YARD_GATE = { x: -1.9, w: 3.8 }; // gap on the south fence
export const ROAD = { z0: 31, z1: 41 };

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CONTAINER_INFO = {
  crate: { label: 'جعبهٔ چوبی', sprite: 'crate', w: 1.05, r: 1.0, ink: 0 },
  toolbox: { label: 'جعبه‌ابزار', sprite: 'crate', w: 0.95, r: 1.0, ink: 'metal' },
  wreck: { label: 'ماشین خراب', sprite: 'car', w: 2.0, r: 2.0, ink: 'rust' },
  body: { label: 'جسد', sprite: 'body', w: 2.1, r: 1.4, ink: 0 },
  locker: { label: 'کمد چوبی', sprite: 'crate', w: 1.1, r: 1.05, ink: 'dark' },
  military: { label: 'جعبهٔ نظامی', sprite: 'crate', w: 1.25, r: 1.2, ink: 'olive' },
  special: { label: 'صندوقچهٔ ویژه', sprite: 'crate', w: 1.25, r: 1.2, ink: 'gold' },
};

const CABIN_SPOTS = [
  [26, -15], [-27, -21], [36, 19], [-40, 13],
  [15, -47], [-19, -63], [55, -10], [-59, -50],
];

function rectHit(a, b, pad = 0) {
  return a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.z0 < b.z1 + pad && a.z1 > b.z0 - pad;
}

export function createWorldData() {
  const rnd = mulberry32(987654321);
  const buildings = [];
  const colliders = [];
  const containers = [];
  const homeFurniture = [];
  const props = [];
  const fences = []; // {x0,z0,x1,z1} visual + collision posts/rails
  const trees = [];
  const rocks = [];
  const bushes = [];
  const enemies = [];

  // ---------- wall builder ----------
  function addBuilding(id, x0, x1, z0, z1, door, floor, label) {
    const t = WALL_T;
    const walls = []; // visual walls: {x0,z0,x1,z1,kind,thick}
    const d = door || { x: (x0 + x1) / 2 - 0.95, w: 1.9 };
    // north
    walls.push({ x0, z0, x1, z1: z0 + t, kind: 'n' });
    // west & east
    walls.push({ x0, z0: z0 + t, x1: x0 + t, z1: z1 - t, kind: 'w' });
    walls.push({ x0: x1 - t, z0: z0 + t, x1, z1: z1 - t, kind: 'e' });
    // south with door gap
    const d0 = Math.max(x0 + 0.4, Math.min(x1 - 0.4 - d.w, d.x));
    walls.push({ x0, z0: z1 - t, x1: d0, z1, kind: 's' });
    walls.push({ x0: d0 + d.w, z0: z1 - t, x1, z1, kind: 's' });
    for (const w of walls) {
      colliders.push({ x0: w.x0, z0: w.z0, x1: w.x1, z1: w.z1, tag: 'wall' });
    }
    // lintel over the door (visual only, drawn as thin strip on top of south wall line)
    const b = { id, x0, x1, z0, z1, walls, door: { x0: d0, x1: d0 + d.w }, floor, label };
    buildings.push(b);
    return b;
  }

  // ---------- home ----------
  addBuilding('home', HOME.x0, HOME.x1, HOME.z0, HOME.z1, HOME_DOOR, 'wood', 'خانه');
  // home furniture (colliders + visual)
  const homeFurn = [
    { kind: 'table', x: 3.3, z: -2.7, w: 2.4, d: 1.25, h: 0.95 }, // mining table
    { kind: 'bed', x: -4.1, z: -3.4, w: 2.0, d: 1.3 },
    { kind: 'cabinet', x: -4.9, z: 3.2, w: 1.5, d: 1.0 },
    { kind: 'shelf', x: 5.0, z: 1.6, w: 1.2, d: 2.6 },
    { kind: 'sofa', x: 4.4, z: 3.3, w: 2.0, d: 1.0 },
  ];
  for (const f of homeFurn) {
    const r = { x0: f.x - f.w / 2, x1: f.x + f.w / 2, z0: f.z - f.d / 2, z1: f.z + f.d / 2, tag: 'furn' };
    colliders.push(r);
    homeFurniture.push({ ...f, ...r });
  }
  // furniture inside home uses local coords relative to home center in render

  // ---------- yard fences ----------
  const fenceCol = (x0, z0, x1, z1) => {
    fences.push({ x0, z0, x1, z1 });
    colliders.push({ x0, z0, x1, z1, tag: 'fence' });
  };
  const ft = 0.28;
  fenceCol(YARD.x0, YARD.z0, YARD.x0 + ft, YARD.z1); // west
  fenceCol(YARD.x1 - ft, YARD.z0, YARD.x1, YARD.z1); // east
  // south fence in two parts with the gate gap
  fenceCol(YARD.x0, YARD.z1 - ft, YARD_GATE.x, YARD.z1);
  fenceCol(YARD_GATE.x + YARD_GATE.w, YARD.z1 - ft, YARD.x1, YARD.z1);

  // ---------- cabins ----------
  const cabinKeys = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  CABIN_SPOTS.forEach(([cx, cz], i) => {
    const w = 7.2, d = 5.4;
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    addBuilding('cabin' + cabinKeys[i], x0, x1, z0, z1, null, 'wood', 'کلبهٔ ' + cabinKeys[i]);
    // interior furniture (colliders + visuals)
    const bedR = { x0: x0 + 0.6, x1: x0 + 2.0, z0: z0 + 0.6, z1: z0 + 1.6 };
    const cabR = { x0: x1 - 2.2, x1: x1 - 0.6, z0: z1 - 1.7, z1: z1 - 0.55 };
    colliders.push({ ...bedR, tag: 'furn' });
    colliders.push({ ...cabR, tag: 'furn' });
    homeFurniture.push({ kind: 'bed', x: (bedR.x0 + bedR.x1) / 2, z: (bedR.z0 + bedR.z1) / 2, w: 1.4, d: 1.0, ...bedR });
    homeFurniture.push({ kind: 'cabinet', x: (cabR.x0 + cabR.x1) / 2, z: (cabR.z0 + cabR.z1) / 2, w: 1.6, d: 1.15, ...cabR });
    // locker container inside
    containers.push({ id: 'cabin' + i + '_locker', type: 'locker', x: x1 - 1.5, z: z1 - 1.15, r: 1.35, searched: false, items: null });
    // a crate outside nearby
    const ang = rnd() * 6.283;
    containers.push({
      id: 'cabin' + i + '_crate', type: rnd() < 0.5 ? 'crate' : 'toolbox',
      x: cx + Math.cos(ang) * (w / 2 + 2.2), z: cz + Math.sin(ang) * (d / 2 + 2.2), r: 1.15, searched: false, items: null,
    });
  });

  // ---------- home containers ----------
  containers.push({ id: 'home_cabinet', type: 'locker', x: -4.9, z: 3.2, r: 1.35, searched: false, items: null, furniture: true });
  containers.push({ id: 'yard_crate', type: 'crate', x: 6.6, z: 21.5, r: 1.2, searched: false, items: null });

  // ---------- scatter containers ----------
  const blocked = (x, z, pad) => {
    const p = { x0: x - pad, x1: x + pad, z0: z - pad, z1: z + pad };
    if (x > YARD.x0 - pad && x < YARD.x1 + pad && z > 3 - pad && z < YARD.z1 + pad + 2) return true; // home/yard
    if (z > ROAD.z0 - 3 - pad && z < ROAD.z1 + 3 + pad) return true; // keep the road mostly clear
    for (const c of colliders) if (c.tag === 'wall' || c.tag === 'furn') { if (rectHit(p, c, 1.4)) return true; }
    for (const c of containers) { if (Math.hypot(c.x - x, c.z - z) < 5) return true; }
    return false;
  };
  const scatter = (count, types) => {
    let placed = 0, guard = 0;
    while (placed < count && guard < count * 60) {
      guard++;
      const a = rnd() * Math.PI * 2;
      const rr = 16 + Math.pow(rnd(), 0.75) * (WORLD_RADIUS - 18);
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (blocked(x, z, 1.2)) continue;
      const type = types[Math.floor(rnd() * types.length)];
      containers.push({ id: type + '_' + placed + '_' + Math.floor(rnd() * 1e5), type, x, z, r: CONTAINER_INFO[type].r, searched: false, items: null });
      placed++;
    }
  };
  scatter(30, ['crate', 'crate', 'crate', 'toolbox']);
  scatter(11, ['wreck']);
  scatter(9, ['body', 'body', 'crate']);
  // special containers
  containers.push({ id: 'military_0', type: 'military', x: -2, z: -93, r: 1.3, searched: false, items: null });
  containers.push({ id: 'special_0', type: 'special', x: 72, z: 62, r: 1.3, searched: false, items: null });

  // ---------- trees & rocks & bushes ----------
  const nearBuilding = (x, z, pad) => {
    for (const b of buildings) {
      if (x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad) return true;
    }
    if (x > YARD.x0 - 2 && x < YARD.x1 + 2 && z > HOME.z0 - 2 && z < YARD.z1 + 2.5) return true;
    if (z > ROAD.z0 - 1.5 && z < ROAD.z1 + 1.5) return true;

    return false;
  };
  const anyNear = (list, x, z, dmin) => list.some((p) => Math.hypot(p.x - x, p.z - z) < dmin);

  let guardT = 0;
  while (trees.length < 150 && guardT < 6000) {
    guardT++;
    const a = rnd() * Math.PI * 2;
    const rr = 28 + Math.pow(rnd(), 0.7) * (WORLD_RADIUS - 29);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (nearBuilding(x, z, 3.5)) continue;
    if (anyNear(trees, x, z, 4.2)) continue;
    if (containers.some((c) => Math.hypot(c.x - x, c.z - z) < 2.6)) continue;
    trees.push({ x, z, scale: 0.8 + rnd() * 0.65, rot: rnd() * 6.283, variant: rnd() });
  }
  let guardR = 0;
  while (rocks.length < 42 && guardR < 3000) {
    guardR++;
    const a = rnd() * Math.PI * 2;
    const rr = 26 + Math.pow(rnd(), 0.7) * (WORLD_RADIUS - 27);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (nearBuilding(x, z, 3)) continue;
    if (anyNear(trees, x, z, 3) || anyNear(rocks, x, z, 5)) continue;
    if (containers.some((c) => Math.hypot(c.x - x, c.z - z) < 2.4)) continue;
    rocks.push({ x, z, scale: 0.7 + rnd() * 0.75, rot: rnd() * 6.283 });
  }
  for (const r of rocks) colliders.push({ circle: true, x: r.x, z: r.z, r: 0.85 * r.scale });
  for (const t of trees) colliders.push({ circle: true, x: t.x, z: t.z, r: 0.38 });

  let guardB = 0;
  while (bushes.length < 260 && guardB < 5000) {
    guardB++;
    const a = rnd() * Math.PI * 2;
    const rr = 12 + Math.pow(rnd(), 0.65) * (WORLD_RADIUS - 12);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (nearBuilding(x, z, 0.8)) continue;
    if (x > HOME.x0 - 0.5 && x < HOME.x1 + 0.5 && z > HOME.z0 - 0.5 && z < HOME.z1 + 0.5) continue;
    if (z > ROAD.z0 + 0.5 && z < ROAD.z1 - 0.5) continue;
    bushes.push({ x, z, scale: 0.6 + rnd() * 0.8, rot: rnd() * 6.283, v: rnd() });
  }
  // ground blotches for variety
  const blotches = [];
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2, rr = rnd() * WORLD_RADIUS;
    blotches.push({ x: Math.cos(a) * rr, z: Math.sin(a) * rr, r: 2 + rnd() * 6, a: 0.05 + rnd() * 0.12, kind: rnd() < 0.5 ? 0 : 1 });
  }

  // ---------- enemies ----------
  const ENEMY_SPOTS = [
    [20, 44], [-28, 40], [46, 8], [-46, -12], [10, -40], [-24, -68], [62, -42], [-62, 34],
  ];
  for (const [x, z] of ENEMY_SPOTS) enemies.push({ x, z });

  return {
    buildings, colliders, containers, fences, trees, rocks, bushes, blotches, enemies,
    homeFurniture, roads: [{ x0: -118, x1: 118, z0: ROAD.z0, z1: ROAD.z1 }],
  };
}

// ---------- collision helpers ----------
export function collideCircle(world, px, pz, r) {
  let x = px, z = pz;
  for (const c of world.colliders) {
    if (c.circle) {
      const dx = x - c.x, dz = z - c.z;
      const d2 = dx * dx + dz * dz;
      const rr = c.r + r;
      if (d2 < rr * rr) {
        const d = Math.sqrt(d2) || 0.0001;
        const push = rr - d;
        x += (dx / d) * push; z += (dz / d) * push;
      }
    } else {
      // closest point on rect
      const cx = Math.max(c.x0, Math.min(x, c.x1));
      const cz = Math.max(c.z0, Math.min(z, c.z1));
      const dx = x - cx, dz = z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          x += (dx / d) * (r - d); z += (dz / d) * (r - d);
        } else {
          // centre inside rect: push out along the smallest axis
          const l = x - c.x0, rr = c.x1 - x, t = z - c.z0, b = c.z1 - z;
          const m = Math.min(l, rr, t, b);
          if (m === l) x = c.x0 - r; else if (m === rr) x = c.x1 + r; else if (m === t) z = c.z0 - r; else z = c.z1 + r;
        }
      }
    }
  }
  // world boundary
  const dc = Math.hypot(x, z);
  if (dc > WORLD_RADIUS - r) { x = (x / dc) * (WORLD_RADIUS - r); z = (z / dc) * (WORLD_RADIUS - r); }
  return { x, z };
}

export function inSafeZone(x, z) {
  return x > YARD.x0 - 0.6 && x < YARD.x1 + 0.6 && z > 3.5 && z < YARD.z1 - 0.6;
}

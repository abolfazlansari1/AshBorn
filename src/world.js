// World: home shelter, yard, wilderness, buildings, loot containers, collision grid
import * as THREE from 'three';
import * as T from './textures.js';
import * as M from './models.js';

export const WORLD_RADIUS = 110;
export const HOME = { minX: -6, maxX: 6, minZ: -5, maxZ: 5, height: 3.0 };
export const DOOR = { x: 0, halfW: 0.8, z: 5.0 };
export const YARD = { minX: -9, maxX: 9, minZ: 5, maxZ: 24, gateHalf: 1.7 };

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SIGN = (s) => new THREE.MeshStandardMaterial({ map: s, roughness: 0.95 });

function addBox(scene, w, h, d, material, x, y, z, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

export function createWorld(scene) {
  const rng = mulberry32(20261229);
  const colliders = [];
  const grid = new Map();
  const CELL = 6;
  const keyOf = (cx, cz) => cx + ',' + cz;

  function addCollider(c) {
    colliders.push(c);
    let minX, maxX, minZ, maxZ;
    if (c.t === 'box') { minX = c.minX; maxX = c.maxX; minZ = c.minZ; maxZ = c.maxZ; }
    else { minX = c.x - c.r; maxX = c.x + c.r; minZ = c.z - c.r; maxZ = c.z + c.r; }
    for (let cx = Math.floor(minX / CELL); cx <= Math.floor(maxX / CELL); cx++) {
      for (let cz = Math.floor(minZ / CELL); cz <= Math.floor(maxZ / CELL); cz++) {
        const k = keyOf(cx, cz);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(c);
      }
    }
    return c;
  }

  function resolve(pos, radius) {
    const cx = Math.floor(pos.x / CELL);
    const cz = Math.floor(pos.z / CELL);
    for (let ix = cx - 1; ix <= cx + 1; ix++) {
      for (let iz = cz - 1; iz <= cz + 1; iz++) {
        const list = grid.get(keyOf(ix, iz));
        if (!list) continue;
        for (const c of list) {
          if (c.t === 'box') {
            const nx = Math.max(c.minX, Math.min(pos.x, c.maxX));
            const nz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
            const dx = pos.x - nx;
            const dz = pos.z - nz;
            const d2 = dx * dx + dz * dz;
            if (d2 < radius * radius) {
              if (d2 > 1e-6) {
                const d = Math.sqrt(d2);
                pos.x = nx + (dx / d) * radius;
                pos.z = nz + (dz / d) * radius;
              } else {
                // inside the box: push out on the nearest side
                const l = pos.x - c.minX, r = c.maxX - pos.x, t = pos.z - c.minZ, b = c.maxZ - pos.z;
                const m = Math.min(l, r, t, b);
                if (m === l) pos.x = c.minX - radius;
                else if (m === r) pos.x = c.maxX + radius;
                else if (m === t) pos.z = c.minZ - radius;
                else pos.z = c.maxZ + radius;
              }
            }
          } else {
            const dx = pos.x - c.x;
            const dz = pos.z - c.z;
            const rr = radius + c.r;
            const d2 = dx * dx + dz * dz;
            if (d2 < rr * rr && d2 > 1e-6) {
              const d = Math.sqrt(d2);
              pos.x = c.x + (dx / d) * rr;
              pos.z = c.z + (dz / d) * rr;
            }
          }
        }
      }
    }
  }

  const containers = [];
  const interactables = [];
  const roofHiders = [];
  const enemySpawns = [];

  let cid = 0;
  function addContainer(type, x, z, rotY = 0, opts = {}) {
    const g = new THREE.Group();
    let mesh;
    let radius = 1.7;
    if (type === 'crate') mesh = M.createCrate(opts.big);
    else if (type === 'toolbox') mesh = M.createToolbox();
    else if (type === 'locker') mesh = M.createLocker();
    else if (type === 'body') mesh = M.createBody();
    else if (type === 'wreck') { mesh = M.createWreck(Math.floor(rng() * 4)); radius = 2.8; }
    else mesh = M.createCrate(true);
    g.add(mesh);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
    const c = { id: 'c' + cid++, type, x, z, mesh: g, radius, searched: !!opts.searched, label: opts.label };
    containers.push(c);
    if (type === 'wreck') {
      addCollider({ t: 'box', minX: x - 2.2, maxX: x + 2.2, minZ: z - 1.0, maxZ: z + 1.0 });
    } else if (type === 'locker' || type === 'crate' || type === 'military') {
      addCollider({ t: 'circle', x, z, r: type === 'locker' ? 0.4 : 0.45 });
    }
    return c;
  }

  /* ------------------------------- ground & roads ------------------------------- */
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(280, 280),
    new THREE.MeshStandardMaterial({ map: T.dirtTex(), color: '#c9bba5', roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const roadMat = new THREE.MeshStandardMaterial({ map: T.dirtTex(), color: '#a99a84', roughness: 1 });
  function road(w, d, x, z) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(x, 0.02, z);
    r.receiveShadow = true;
    scene.add(r);
  }
  road(230, 8, 0, 30);        // east-west highway
  road(7, 110, 0, 80);        // road south from the yard
  road(6, 90, 0, -45);        // road north behind the house

  /* ---------------------------------- home shelter ---------------------------------- */
  const homeGroup = new THREE.Group();
  scene.add(homeGroup);

  const wallMat = new THREE.MeshStandardMaterial({ map: T.wallTex(), roughness: 0.95 });
  const floorMat = new THREE.MeshStandardMaterial({ map: T.indoorFloorTex(), roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ map: T.roofTex(), roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ map: T.woodTex(), roughness: 0.9 });
  const WH = HOME.height, WT = 0.28;
  const hw = 6, hd = 5;

  // floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 9.6), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.05, 0);
  floor.receiveShadow = true;
  homeGroup.add(floor);

  // walls (interior visible)
  const northWall = addBox(homeGroup, 12 + WT, WH, WT, wallMat, 0, WH / 2, -hd);
  const westWall = addBox(homeGroup, WT, WH, 10 + WT, wallMat, -hw, WH / 2, 0);
  const eastWall = addBox(homeGroup, WT, WH, 10 + WT, wallMat, hw, WH / 2, 0);
  // south wall split around the door
  const southL = addBox(homeGroup, hw - DOOR.halfW, WH, WT, wallMat, -(DOOR.halfW + (hw - DOOR.halfW) / 2), WH / 2, hd);
  const southR = addBox(homeGroup, hw - DOOR.halfW, WH, WT, wallMat, DOOR.halfW + (hw - DOOR.halfW) / 2, WH / 2, hd);
  // door frame
  addBox(homeGroup, 0.14, 2.35, WT + 0.1, woodMat, -DOOR.halfW, 1.17, hd);
  addBox(homeGroup, 0.14, 2.35, WT + 0.1, woodMat, DOOR.halfW, 1.17, hd);
  addBox(homeGroup, DOOR.halfW * 2 + 0.3, 0.16, WT + 0.1, woodMat, 0, 2.36, hd);

  // colliders for walls
  addCollider({ t: 'box', minX: -6.2, maxX: 6.2, minZ: -5.2, maxZ: -4.86 });
  addCollider({ t: 'box', minX: -6.2, maxX: -5.86, minZ: -5, maxZ: 5 });
  addCollider({ t: 'box', minX: 5.86, maxX: 6.2, minZ: -5, maxZ: 5 });
  addCollider({ t: 'box', minX: -6.2, maxX: -DOOR.halfW, minZ: 4.86, maxZ: 5.2 });
  addCollider({ t: 'box', minX: DOOR.halfW, maxX: 6.2, minZ: 4.86, maxZ: 5.2 });

  // roof + porch (hidden when the player is indoors so the top-down camera can see in)
  const roofGroup = new THREE.Group();
  homeGroup.add(roofGroup);
  const slabGeo = new THREE.BoxGeometry(13.2, 0.22, 6.6);
  const rs1 = new THREE.Mesh(slabGeo, roofMat);
  rs1.position.set(0, WH + 1.25, 2.75);
  rs1.rotation.x = 0.56;
  const rs2 = new THREE.Mesh(slabGeo, roofMat);
  rs2.position.set(0, WH + 1.25, -2.75);
  rs2.rotation.x = -0.56;
  for (const m of [rs1, rs2]) { m.castShadow = true; roofGroup.add(m); }
  // gable walls triangle visual (simple boxes)
  addBox(roofGroup, 12, 1.3, 0.2, wallMat, 0, WH + 0.6, hd);
  // porch deck, steps, posts, porch roof
  addBox(homeGroup, 4.6, 0.16, 2.6, woodMat, 0, 0.08, hd + 1.4);
  addBox(homeGroup, 3.2, 0.12, 0.5, woodMat, 0, 0.04, hd + 2.9);
  addBox(roofGroup, 0.2, 2.6, 0.2, woodMat, -2.15, 1.4, hd + 2.55);
  addBox(roofGroup, 0.2, 2.6, 0.2, woodMat, 2.15, 1.4, hd + 2.55);
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(5, 0.16, 3.1), roofMat);
  porchRoof.position.set(0, 2.85, hd + 1.45);
  porchRoof.rotation.x = 0.12;
  porchRoof.castShadow = true;
  roofGroup.add(porchRoof);
  // porch lamp glow (drawn always)
  const porchLampMat = new THREE.MeshStandardMaterial({ color: '#ffe2ad', emissive: '#ffc370', emissiveIntensity: 2.5 });
  addBox(homeGroup, 0.12, 0.18, 0.12, porchLampMat, 1.1, 2.2, hd + 0.22, false);
  const porchLight = new THREE.PointLight('#ffb460', 7, 9, 1.8);
  porchLight.position.set(1.1, 2.1, hd + 0.7);
  homeGroup.add(porchLight);

  // interior furniture
  const table = M.createTable();
  table.position.set(-2.6, 0, -3.3);
  homeGroup.add(table);
  addCollider({ t: 'box', minX: -3.9, maxX: -1.3, minZ: -3.9, maxZ: -2.72 });

  const bed = M.createBed();
  bed.position.set(-4.85, 0, 0.9);
  homeGroup.add(bed);
  addCollider({ t: 'box', minX: -5.55, maxX: -4.15, minZ: -0.2, maxZ: 2.0 });

  const chest = M.createChest();
  chest.position.set(4.9, 0, -4.2);
  homeGroup.add(chest);
  addCollider({ t: 'box', minX: 4.3, maxX: 5.5, minZ: -4.55, maxZ: -3.85 });

  const kitchen = M.createKitchen();
  kitchen.position.set(4.6, 0, 0.8);
  kitchen.rotation.y = -Math.PI / 2;
  homeGroup.add(kitchen);
  addCollider({ t: 'box', minX: 4.25, maxX: 4.95, minZ: -0.5, maxZ: 2.1 });

  const sofa = M.createSofa();
  sofa.position.set(3.2, 0, 3.2);
  sofa.rotation.y = Math.PI;
  homeGroup.add(sofa);
  addCollider({ t: 'box', minX: 2.1, maxX: 4.3, minZ: 2.7, maxZ: 3.55 });

  const tv = M.createTvStand();
  tv.position.set(1.6, 0, -4.55);
  homeGroup.add(tv);
  addCollider({ t: 'box', minX: 0.55, maxX: 2.65, minZ: -4.85, maxZ: -4.25 });

  const shelf = M.createShelf();
  shelf.position.set(-5.65, 0, -2.2);
  shelf.rotation.y = Math.PI / 2;
  homeGroup.add(shelf);
  addCollider({ t: 'box', minX: -5.9, maxX: -5.4, minZ: -3.0, maxZ: -1.4 });

  const rug = M.createRug();
  rug.position.set(1.0, 0.05, 1.2);
  homeGroup.add(rug);

  const lamp = M.createLamp();
  lamp.position.set(-5.1, 0.05, 4.2);
  homeGroup.add(lamp);
  addCollider({ t: 'circle', x: -5.1, z: 4.2, r: 0.3 });
  const lamp2 = M.createLamp();
  lamp2.position.set(5.0, 0.05, -1.0);
  lamp2.scale.setScalar(0.75);
  lamp2.traverse((o) => { if (o.isPointLight) o.intensity = 22; });
  homeGroup.add(lamp2);

  // surface for the mining rig on the table
  const miningAnchor = new THREE.Vector3(-2.6, 0.87, -3.3);

  // interactables in the house
  interactables.push({ type: 'mining', x: -2.6, z: -2.35, r: 1.5, label: 'میز کار و ماینر' });
  interactables.push({ type: 'bed', x: -4.2, z: 0.9, r: 1.2, label: 'تخت' });
  interactables.push({ type: 'stash', x: 4.9, z: -3.55, r: 1.2, label: 'انبار خانه' });
  interactables.push({ type: 'npc', x: -4.2, z: -1.0, r: 1.4, label: 'راشد' });
  interactables.push({ type: 'door', x: 0, z: 5.0, r: 1.4, label: 'درب خانه' });

  /* ---------------------------------- yard ---------------------------------- */
  const fenceMat = woodMat;
  function fenceRun(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const f = M.createFence(len);
    f.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    f.rotation.y = Math.atan2(-dz, dx);
    homeGroup.add(f);
    addCollider({ t: 'box', minX: Math.min(x1, x2) - 0.18, maxX: Math.max(x1, x2) + 0.18, minZ: Math.min(z1, z2) - 0.18, maxZ: Math.max(z1, z2) + 0.18 });
  }
  fenceRun(-9, 5.6, -9, 24);
  fenceRun(9, 5.6, 9, 24);
  fenceRun(-9, 24, -YARD.gateHalf, 24);
  fenceRun(YARD.gateHalf, 24, 9, 24);
  fenceRun(-9, 5.6, -5.6, 5.6);
  fenceRun(5.6, 5.6, 9, 5.6);

  const van = M.createVan();
  van.position.set(4.2, 0, 14.5);
  van.rotation.y = -0.12;
  homeGroup.add(van);
  addCollider({ t: 'box', minX: 1.5, maxX: 7.1, minZ: 13.2, maxZ: 15.9 });
  // yard props
  const barrel = M.createBarrel();
  barrel.position.set(-7.6, 0, 12.5);
  homeGroup.add(barrel);
  addCollider({ t: 'circle', x: -7.6, z: 12.5, r: 0.4 });
  const ycrate = M.createCrate();
  ycrate.position.set(-7.4, 0, 8);
  homeGroup.add(ycrate);
  addCollider({ t: 'circle', x: -7.4, z: 8, r: 0.45 });

  /* ---------------------------------- wilderness cabins ---------------------------------- */
  const cabins = [
    { x: -50, z: 58, w: 9, d: 7, door: 0.6 },
    { x: 50, z: 56, w: 8.6, d: 7, door: -0.5 },
    { x: 4, z: 86, w: 10, d: 8, door: 0.2 },
    { x: -70, z: 96, w: 8.6, d: 6.5, door: 0.4 },
    { x: 66, z: 98, w: 9, d: 7, door: -0.6 },
    { x: -34, z: 78, w: 8, d: 6, door: 0.3 },
    { x: 36, z: 118, w: 9, d: 7, door: 0.5 },
    { x: -62, z: 36, w: 8, d: 6, door: -0.4 },
  ];
  const cabinInfo = [];
  for (const c of cabins) {
    const { x, z, w, d, door } = c;
    const hW = w / 2, hD = d / 2;
    const WH2 = 2.6, WT2 = 0.25;
    // floor
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, d - 0.4), floorMat);
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(x, 0.05, z);
    fl.receiveShadow = true;
    scene.add(fl);
    // walls
    addBox(scene, w + WT2, WH2, WT2, wallMat, x, WH2 / 2, z - hD);
    addBox(scene, WT2, WH2, d + WT2, wallMat, x - hW, WH2 / 2, z);
    addBox(scene, WT2, WH2, d + WT2, wallMat, x + hW, WH2 / 2, z);
    // south wall with door gap at x + door
    const doorC = x + door;
    const gap = 0.85;
    const leftLen = doorC - gap - (x - hW);
    const rightLen = x + hW - (doorC + gap);
    if (leftLen > 0.1) addBox(scene, leftLen, WH2, WT2, wallMat, (x - hW) + leftLen / 2, WH2 / 2, z + hD);
    if (rightLen > 0.1) addBox(scene, rightLen, WH2, WT2, wallMat, (doorC + gap) + rightLen / 2, WH2 / 2, z + hD);
    // frame
    addBox(scene, 0.12, 2.1, WT2 + 0.06, woodMat, doorC - gap, 1.05, z + hD);
    addBox(scene, 0.12, 2.1, WT2 + 0.06, woodMat, doorC + gap, 1.05, z + hD);
    // colliders
    addCollider({ t: 'box', minX: x - hW - 0.15, maxX: x + hW + 0.15, minZ: z - hD - 0.15, maxZ: z - hD + 0.15 });
    addCollider({ t: 'box', minX: x - hW - 0.15, maxX: x - hW + 0.15, minZ: z - hD, maxZ: z + hD });
    addCollider({ t: 'box', minX: x + hW - 0.15, maxX: x + hW + 0.15, minZ: z - hD, maxZ: z + hD });
    if (leftLen > 0.1) addCollider({ t: 'box', minX: x - hW, maxX: doorC - gap, minZ: z + hD - 0.15, maxZ: z + hD + 0.15 });
    if (rightLen > 0.1) addCollider({ t: 'box', minX: doorC + gap, maxX: x + hW, minZ: z + hD - 0.15, maxZ: z + hD + 0.15 });
    // roof group (hidden while the player is inside)
    const rg = new THREE.Group();
    const depth = Math.hypot(d / 2, 1.25);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.16, depth + 0.3), roofMat);
    slab.position.set(x, WH2 + 0.62, z + d * 0.25);
    slab.rotation.x = 0.5;
    const slabB = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.16, depth + 0.3), roofMat);
    slabB.position.set(x, WH2 + 0.62, z - d * 0.25);
    slabB.rotation.x = -0.5;
    slab.castShadow = slabB.castShadow = true;
    rg.add(slab, slabB);
    addBox(rg, w, 1.2, 0.18, wallMat, x, WH2 + 0.55, z + hD);
    scene.add(rg);
    roofHiders.push({ minX: x - hW + 0.2, maxX: x + hW - 0.2, minZ: z - hD + 0.2, maxZ: z + hD - 0.2, group: rg });
    cabinInfo.push({ x, z, w, d, doorC });

    // loot inside
    addContainer('locker', x - hW + 0.7, z - hD + 0.5, 0);
    addContainer('crate', x + hW - 0.9, z - hD + 0.8, rng() * 2);
    if (rng() < 0.75) addContainer('body', x + door + (rng() - 0.5) * 3, z + (rng() - 0.5) * 4, rng() * 6);
    if (rng() < 0.6) addContainer('toolbox', x + hW - 1, z + hD - 0.8, rng() * 6);
  }

  // outdoor searchable containers
  function farFromCabins(x, z, margin = 4) {
    for (const c of cabins) {
      if (Math.abs(x - c.x) < c.w / 2 + margin && Math.abs(z - c.z) < c.d / 2 + margin) return false;
    }
    return true;
  }
  function farFromHome(x, z, margin = 30) {
    return Math.hypot(x, z) > margin;
  }
  function onRoad(x, z) {
    if (Math.abs(z - 30) < 5.5) return true;
    if (Math.abs(x) < 5.5 && z > 24) return true;
    if (Math.abs(x) < 5 && z < -5) return true;
    return false;
  }
  const placed = [];
  let guard = 0;
  while (placed.length < 46 && guard++ < 3000) {
    const a = rng() * Math.PI * 2;
    const r = 30 + rng() * 78;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) > 104 || Math.abs(z) > 104) continue;
    if (!farFromCabins(x, z, 3) || onRoad(x, z)) continue;
    if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < 5)) continue;
    placed.push({ x, z });
    const roll = rng();
    let type = 'crate';
    if (roll > 0.86) type = 'military';
    else if (roll > 0.66) type = 'wreck';
    else if (roll > 0.46) type = 'toolbox';
    addContainer(type, x, z, rng() * Math.PI * 2, { big: rng() < 0.25 });
  }
  // one special military crate far north behind the house
  addContainer('military', -2, -96, 0.3, { big: true, label: 'کامیون نظامی' });
  // dead bodies in the open
  let bodies = 0; guard = 0;
  while (bodies < 22 && guard++ < 2000) {
    const a = rng() * Math.PI * 2;
    const r = 30 + rng() * 78;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) > 104 || Math.abs(z) > 104) continue;
    if (!farFromCabins(x, z, 2) || onRoad(x, z) || !farFromHome(x, z)) continue;
    if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < 3)) continue;
    addContainer('body', x, z, rng() * Math.PI * 2);
    bodies++;
  }

  /* ---------------------------------- trees & rocks (instanced) ---------------------------------- */
  const treeSpots = [];
  guard = 0;
  while (treeSpots.length < 430 && guard++ < 8000) {
    const x = (rng() * 2 - 1) * 108;
    const z = (rng() * 2 - 1) * 108;
    if (Math.hypot(x, z) < 27) continue;
    if (!farFromCabins(x, z, 3)) continue;
    if (onRoad(x, z)) continue;
    if (treeSpots.some((t) => Math.hypot(t.x - x, t.z - z) < 2.6)) continue;
    const scale = 0.75 + rng() * 0.85;
    const dead = rng() < 0.16;
    treeSpots.push({ x, z, scale, dead, rot: rng() * Math.PI * 2, tint: rng() });
    if (scale > 0.85) addCollider({ t: 'circle', x, z, r: 0.34 * scale });
  }
  {
    const n = treeSpots.length;
    const trunkGeo = new THREE.CylinderGeometry(0.17, 0.3, 3.2, 6);
    trunkGeo.translate(0, 1.6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ map: T.barkTex(), roughness: 0.95 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, n);
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    const leafGeo = new THREE.ConeGeometry(1.65, 4.6, 7);
    leafGeo.translate(0, 4.2, 0);
    const leafMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true });
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, n);
    leaves.castShadow = true;
    const mtx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const col = new THREE.Color();
    treeSpots.forEach((t, i) => {
      q.setFromAxisAngle(up, t.rot);
      pos.set(t.x, 0, t.z);
      scl.set(t.scale, t.scale * (0.9 + t.tint * 0.3), t.scale);
      mtx.compose(pos, q, scl);
      trunks.setMatrixAt(i, mtx);
      scl.set(t.dead ? 0.0001 : t.scale, t.dead ? 0.0001 : t.scale, t.dead ? 0.0001 : t.scale);
      mtx.compose(pos, q, scl);
      leaves.setMatrixAt(i, mtx);
      if (t.dead) col.set('#3a322a');
      else col.set(t.tint > 0.5 ? '#3c4a34' : '#4a4730');
      leaves.setColorAt(i, col);
    });
    leaves.instanceColor.needsUpdate = true;
    scene.add(trunks, leaves);
  }
  // rocks
  {
    const n = 90;
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ map: T.rockTex(), roughness: 0.95, flatShading: true, color: '#9a958c' });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, n);
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    const mtx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    let placedRocks = 0; guard = 0;
    while (placedRocks < n && guard++ < 2000) {
      const x = (rng() * 2 - 1) * 105;
      const z = (rng() * 2 - 1) * 105;
      if (Math.hypot(x, z) < 26 || !farFromCabins(x, z, 3) || onRoad(x, z)) continue;
      const s = 0.35 + rng() * 1.15;
      e.set(rng() * 3, rng() * 3, rng() * 3);
      q.setFromEuler(e);
      mtx.compose(new THREE.Vector3(x, s * 0.35, z), q, new THREE.Vector3(s, s * 0.8, s));
      rocks.setMatrixAt(placedRocks, mtx);
      if (s > 0.75) addCollider({ t: 'circle', x, z, r: s * 0.8 });
      placedRocks++;
    }
    rocks.count = placedRocks;
    rocks.instanceMatrix.needsUpdate = true;
    scene.add(rocks);
  }

  /* ---------------------------------- enemy spawn points ---------------------------------- */
  const raiderSpots = [];
  guard = 0;
  while (raiderSpots.length < 9 && guard++ < 500) {
    const a = rng() * Math.PI * 2;
    const r = 52 + rng() * 48;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) > 100 || Math.abs(z) > 100) continue;
    if (!farFromCabins(x, z, 5) || Math.hypot(x, z) < 46) continue;
    if (raiderSpots.some((p) => Math.hypot(p.x - x, p.z - z) < 18)) continue;
    raiderSpots.push({ x, z, count: 2 + Math.floor(rng() * 3) });
  }
  for (const s of raiderSpots) {
    for (let i = 0; i < s.count; i++) {
      const a = rng() * Math.PI * 2, d = 1.5 + rng() * 3;
      const x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
      if (onRoad(x, z)) continue;
      enemySpawns.push({ type: 'raider', x, z, pack: s });
    }
  }
  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2;
    const r = 48 + rng() * 58;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) > 102 || Math.abs(z) > 102) continue;
    if (!farFromCabins(x, z, 2)) continue;
    enemySpawns.push({ type: 'walker', x, z, pack: null });
  }

  /* ---------------------------------- helpers ---------------------------------- */
  function insideHome(x, z) {
    return x > -5.9 && x < 5.9 && z > -4.9 && z < 4.9;
  }
  function nearHomeDoor(x, z) {
    // the threshold zone where the roof decides its visibility
    return x > -3.2 && x < 3.2 && z > 2.6 && z < 7.2;
  }
  function updateRoofs(playerPos) {
    const inHome = insideHome(playerPos.x, playerPos.z);
    roofGroup.visible = !(inHome || nearHomeDoor(playerPos.x, playerPos.z));
    // interior walls' south side is hidden indoors so the camera can see the player
    southL.visible = !inHome;
    southR.visible = !inHome;
    for (const r of roofHiders) {
      const inside = playerPos.x > r.minX && playerPos.x < r.maxX && playerPos.z > r.minZ && playerPos.z < r.maxZ;
      r.group.visible = !inside;
    }
  }

  return {
    colliders, grid, resolve, containers, interactables, enemySpawns, cabins, roofHiders,
    home: { roofGroup, miningAnchor, southL, southR, lamp },
    van, insideHome, updateRoofs,
  };
}

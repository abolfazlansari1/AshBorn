// Procedural 3D models: characters, van, house, furniture, props, guns
import * as THREE from 'three';
import * as T from './textures.js';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + '|' + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.05, ...opts });
  matCache.set(key, m);
  return m;
}
function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/* ---------------------------------- characters ---------------------------------- */

export function createCharacter(opt = {}) {
  const gender = opt.gender || 'male';
  const female = gender === 'female';
  const jacket = opt.jacket || (female ? '#5c3a33' : '#31424a');
  const pants = opt.pants || (female ? '#2a2c33' : '#2b3036');
  const skin = opt.skin || (female ? '#d2a07a' : '#b38058');
  const hair = opt.hair || (female ? '#2b1c14' : '#1b1612');
  const boots = opt.boots || '#17140f';

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const bodyMat = mat(jacket, { roughness: 0.9 });
  const limbMat = mat(jacket, { roughness: 0.9 });
  const skinMat = mat(skin, { roughness: 0.75 });
  const pantsMat = mat(pants, { roughness: 0.92 });
  const bootsMat = mat(boots, { roughness: 0.7 });

  // legs
  const legGeo = new THREE.CapsuleGeometry(0.085, 0.56, 4, 8);
  function makeLeg(x) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.92, 0);
    pivot.add(mesh(legGeo, pantsMat, 0, -0.32, 0));
    pivot.add(mesh(box(0.15, 0.13, 0.28), bootsMat, 0, -0.86, 0.05));
    body.add(pivot);
    return pivot;
  }
  const hipX = female ? 0.1 : 0.11;
  const legL = makeLeg(-hipX);
  const legR = makeLeg(hipX);

  // torso
  const torso = new THREE.Group();
  body.add(torso);
  torso.add(mesh(new THREE.CapsuleGeometry(female ? 0.165 : 0.19, 0.4, 5, 12), bodyMat, 0, 1.3, 0));
  // belt
  torso.add(mesh(box(0.38, 0.07, 0.26), mat('#1b1815', { roughness: 0.6 }), 0, 1.02, 0));
  if (female) torso.add(mesh(new THREE.CapsuleGeometry(0.17, 0.2, 4, 10), bodyMat, 0, 1.22, 0.02));

  // backpack
  if (opt.backpack !== false) {
    torso.add(mesh(box(0.32, 0.42, 0.18), mat(opt.packColor || '#3d3a30', { roughness: 0.95 }), 0, 1.34, -0.24));
    torso.add(mesh(box(0.22, 0.16, 0.06), mat('#2a2620', { roughness: 0.95 }), 0, 1.24, -0.34));
  }

  // head
  const head = new THREE.Group();
  head.position.set(0, 1.68, 0);
  torso.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.135, 18, 14), opt.mask ? mat('#181a1d', { roughness: 0.85 }) : skinMat, 0, 0.04, 0));
  head.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 8), skinMat, 0, -0.08, 0));
  // hair
  const hairMat = mat(hair, { roughness: 0.95 });
  const hairCap = mesh(new THREE.SphereGeometry(0.148, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat, 0, 0.06, -0.012);
  hairCap.scale.set(1, 1.02, 1.04);
  head.add(hairCap);
  if (female) {
    head.add(mesh(new THREE.CapsuleGeometry(0.115, 0.3, 4, 10), hairMat, 0, -0.18, -0.09));
    head.add(mesh(box(0.2, 0.26, 0.1), hairMat, 0, -0.1, -0.11));
  }
  if (opt.mask) {
    // masked men: dark goggles band
    head.add(mesh(box(0.22, 0.05, 0.06), mat('#0c0d0f', { roughness: 0.3, metalness: 0.4 }), 0, 0.07, 0.11));
  } else {
    // eyes
    const eyeMat = mat('#141210', { roughness: 0.4 });
    head.add(mesh(new THREE.SphereGeometry(0.016, 6, 6), eyeMat, -0.045, 0.055, 0.125));
    head.add(mesh(new THREE.SphereGeometry(0.016, 6, 6), eyeMat, 0.045, 0.055, 0.125));
  }
  if (opt.hood) {
    head.add(mesh(new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.75), bodyMat, 0, 0.05, -0.02));
  }

  // arms
  const armGeo = new THREE.CapsuleGeometry(female ? 0.05 : 0.058, 0.48, 4, 8);
  const shoulderX = female ? 0.24 : 0.28;
  function makeArm(x) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.53, 0);
    pivot.add(mesh(armGeo, limbMat, 0, -0.27, 0));
    pivot.add(mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat, 0, -0.55, 0));
    body.add(pivot);
    return pivot;
  }
  const armL = makeArm(-shoulderX);
  const armR = makeArm(shoulderX);
  // shoulder caps
  torso.add(mesh(new THREE.SphereGeometry(female ? 0.075 : 0.085, 10, 8), bodyMat, -shoulderX, 1.55, 0));
  torso.add(mesh(new THREE.SphereGeometry(female ? 0.075 : 0.085, 10, 8), bodyMat, shoulderX, 1.55, 0));

  // gun mount in right hand (gun points along -Y = along the arm)
  const gunMount = new THREE.Group();
  gunMount.position.set(0, -0.56, 0.02);
  armR.add(gunMount);

  if (female) body.scale.setScalar(0.94);

  // subtle outline-less rim: extra light not needed
  root.userData = {
    rig: { body, torso, head, legL, legR, armL, armR, gunMount },
    gender,
    weaponMesh: null,
  };
  return root;
}

export function attachWeapon(character, weaponId) {
  const rig = character.userData.rig;
  if (character.userData.weaponMesh) {
    rig.gunMount.remove(character.userData.weaponMesh);
    character.userData.weaponMesh = null;
  }
  if (!weaponId) return;
  const g = makeGunMesh(weaponId);
  g.rotation.x = Math.PI / 2;
  rig.gunMount.add(g);
  character.userData.weaponMesh = g;
}

const _t = { v: 0 };
export function animateCharacter(ch, dt, moving, speedFactor = 1, aiming = false) {
  const rig = ch.userData.rig;
  const k = Math.min(1, dt * 12);
  const sx = Math.sin(_t.v) * 0.7;
  if (moving) {
    _t.v += dt * 8.5 * speedFactor;
    rig.legL.rotation.x += (Math.sin(_t.v) * 0.72 - rig.legL.rotation.x) * k;
    rig.legR.rotation.x += (-Math.sin(_t.v) * 0.72 - rig.legR.rotation.x) * k;
    rig.armL.rotation.x += (-Math.sin(_t.v) * 0.55 - rig.armL.rotation.x) * k;
    rig.body.position.y += (Math.abs(Math.sin(_t.v)) * 0.045 - rig.body.position.y) * k;
  } else {
    _t.v = 0;
    rig.legL.rotation.x *= 1 - k;
    rig.legR.rotation.x *= 1 - k;
    rig.armL.rotation.x += (0 - rig.armL.rotation.x) * k;
    rig.body.position.y += (Math.sin(performance.now() * 0.002) * 0.008 - rig.body.position.y) * k;
  }
  const targetArm = aiming && ch.userData.weaponMesh ? -1.45 : -0.22;
  rig.armR.rotation.x += (targetArm - rig.armR.rotation.x) * Math.min(1, dt * 14);
  // lean while moving
  rig.torso.rotation.x += ((moving ? 0.06 : 0) - rig.torso.rotation.x) * k;
}

/* ---------------------------------- weapons ---------------------------------- */

export function makeGunMesh(id) {
  const g = new THREE.Group();
  const dark = mat('#1c1e21', { roughness: 0.45, metalness: 0.65 });
  const grip = mat('#2a221c', { roughness: 0.85 });
  const add = (w, h, d, x, y, z, m = dark) => g.add(mesh(box(w, h, d), m, x, y, z));
  if (id === 'pistol') {
    add(0.05, 0.09, 0.22, 0, 0.02, 0.06);
    add(0.045, 0.13, 0.06, 0, -0.07, -0.02, grip);
  } else if (id === 'smg') {
    add(0.06, 0.09, 0.42, 0, 0.02, 0.08);
    add(0.045, 0.16, 0.055, 0, -0.09, 0.0, grip);
    add(0.05, 0.04, 0.28, 0, -0.02, -0.2, grip); // stock
    add(0.045, 0.2, 0.06, 0, -0.1, 0.14); // mag
  } else if (id === 'shotgun') {
    add(0.07, 0.09, 0.8, 0, 0.02, 0.16);
    add(0.06, 0.06, 0.5, 0, -0.05, 0.22, mat('#4b3a2a', { roughness: 0.7 }));
    add(0.06, 0.15, 0.09, 0, -0.08, -0.1, grip);
    add(0.065, 0.13, 0.3, 0, -0.02, -0.38, mat('#4b3a2a', { roughness: 0.7 }));
  } else if (id === 'rifle') {
    add(0.06, 0.09, 0.9, 0, 0.02, 0.16);
    add(0.05, 0.04, 0.34, 0, -0.055, 0.5); // barrel
    add(0.05, 0.17, 0.07, 0, -0.1, 0.18); // mag
    add(0.055, 0.15, 0.09, 0, -0.09, -0.05, grip);
    add(0.06, 0.11, 0.36, 0, 0.0, -0.46, mat('#3e2f22', { roughness: 0.7 }));
  } else {
    add(0.055, 0.085, 1.05, 0, 0.02, 0.2);
    add(0.045, 0.04, 0.55, 0, -0.04, 0.82);
    add(0.05, 0.06, 0.3, 0, 0.12, 0.14, mat('#0c0d0f', { roughness: 0.3, metalness: 0.5 })); // scope
    add(0.05, 0.13, 0.07, 0, -0.09, 0.12);
    add(0.055, 0.14, 0.09, 0, -0.08, -0.05, grip);
    add(0.06, 0.1, 0.42, 0, 0.0, -0.55, mat('#3a2c20', { roughness: 0.7 }));
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/* ---------------------------------- van ---------------------------------- */

export function createVan() {
  const g = new THREE.Group();
  const paint = mat('#15181b', { roughness: 0.4, metalness: 0.55 });
  const glass = mat('#0b1418', { roughness: 0.15, metalness: 0.7 });
  const trim = mat('#0c0d0e', { roughness: 0.6, metalness: 0.3 });
  const body = mesh(box(4.7, 1.75, 2.0), paint, 0, 1.35, 0);
  g.add(body);
  // hood / front lower
  g.add(mesh(box(0.9, 0.55, 1.9), paint, 2.45, 0.86, 0));
  // windshield (front = +X)
  const ws = mesh(box(0.6, 0.62, 1.76), glass, 2.24, 1.85, 0);
  ws.rotation.z = -0.5;
  g.add(ws);
  // side windows
  g.add(mesh(box(1.3, 0.55, 0.03), glass, 1.3, 1.85, 1.005));
  g.add(mesh(box(1.3, 0.55, 0.03), glass, 1.3, 1.85, -1.005));
  g.add(mesh(box(0.9, 0.55, 0.03), glass, -1.1, 1.85, 1.005));
  g.add(mesh(box(0.9, 0.55, 0.03), glass, -1.1, 1.85, -1.005));
  // bumpers
  g.add(mesh(box(0.18, 0.22, 2.06), trim, 2.86, 0.62, 0));
  g.add(mesh(box(0.18, 0.22, 2.06), trim, -2.38, 0.62, 0));
  // grill
  g.add(mesh(box(0.05, 0.24, 1.0), trim, 2.9, 1.0, 0));
  // lights
  const headMat = new THREE.MeshStandardMaterial({ color: '#fff3cf', emissive: '#ffe1a0', emissiveIntensity: 2.2, roughness: 0.3 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#a01414', emissive: '#ff2414', emissiveIntensity: 1.6, roughness: 0.4 });
  g.add(mesh(box(0.06, 0.16, 0.34), headMat, 2.92, 1.0, 0.72));
  g.add(mesh(box(0.06, 0.16, 0.34), headMat, 2.92, 1.0, -0.72));
  g.add(mesh(box(0.06, 0.34, 0.2), tailMat, -2.47, 1.25, 0.86));
  g.add(mesh(box(0.06, 0.34, 0.2), tailMat, -2.47, 1.25, -0.86));
  // roof rack
  g.add(mesh(box(2.6, 0.06, 1.5), trim, -0.8, 2.26, 0));
  // side sliding door line + handle
  g.add(mesh(box(0.05, 1.0, 0.05), trim, -0.4, 1.5, 1.03));
  // wheels
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 18);
  wheelGeo.rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 10);
  hubGeo.rotateX(Math.PI / 2);
  const wheelMat = mat('#0c0c0c', { roughness: 0.95 });
  const hubMat = mat('#6a6f73', { roughness: 0.4, metalness: 0.7 });
  const wheels = [];
  for (const x of [1.55, -1.45]) {
    for (const z of [0.92, -0.92]) {
      const w = new THREE.Group();
      w.add(mesh(wheelGeo, wheelMat));
      w.add(mesh(hubGeo, hubMat));
      w.position.set(x, 0.42, z);
      g.add(w);
      wheels.push(w);
    }
  }
  g.userData = { wheels };
  return g;
}

/* ---------------------------------- buildings ---------------------------------- */

export function createHouseExterior() {
  // used in the intro cutscene; front faces +Z, door at z = +3.5
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ map: T.wallTex(), roughness: 0.95 });
  const woodMat = new THREE.MeshStandardMaterial({ map: T.woodTex(), roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ map: T.roofTex(), roughness: 0.85 });
  const trim = mat('#2b2219', { roughness: 0.85 });
  const W = 8.4, H = 3.5, D = 7;
  g.add(mesh(box(W, H, D), wallMat, 0, H / 2, 0));
  // gable roof (two slabs)
  const slabGeo = box(W + 0.8, 0.18, D * 0.62);
  const s1 = mesh(slabGeo, roofMat, 0, H + 1.05, D * 0.27);
  s1.rotation.x = 0.62;
  const s2 = mesh(slabGeo, roofMat, 0, H + 1.05, -D * 0.27);
  s2.rotation.x = -0.62;
  g.add(s1, s2);
  // gable triangles (front/back)
  const triShape = new THREE.Shape();
  triShape.moveTo(-D * 0.5, 0);
  triShape.lineTo(D * 0.5, 0);
  triShape.lineTo(0, 1.85);
  triShape.closePath();
  const triGeo = new THREE.ExtrudeGeometry(triShape, { depth: W - 0.02, bevelEnabled: false });
  triGeo.rotateY(Math.PI / 2);
  triGeo.translate(-W / 2 + 0.01, H - 0.02, 0);
  g.add(mesh(triGeo, wallMat));
  // door
  g.add(mesh(box(1.15, 2.2, 0.1), mat('#241b14', { roughness: 0.85 }), 0, 1.1, D / 2 + 0.02));
  g.add(mesh(box(1.4, 2.4, 0.08), trim, 0, 1.2, D / 2 - 0.01));
  g.add(mesh(new THREE.SphereGeometry(0.05, 8, 8), mat('#b08a4a', { metalness: 0.7, roughness: 0.3 }), 0.4, 1.05, D / 2 + 0.09));
  // windows (warm lit)
  const winMat = new THREE.MeshStandardMaterial({ color: '#2a1f12', emissive: '#ffae4d', emissiveIntensity: 0.9, roughness: 0.3 });
  for (const x of [-2.6, 2.6]) {
    g.add(mesh(box(1.2, 1.15, 0.08), winMat, x, 1.85, D / 2 + 0.01));
    g.add(mesh(box(1.4, 0.1, 0.12), trim, x, 1.26, D / 2 + 0.03));
    g.add(mesh(box(1.4, 0.1, 0.12), trim, x, 2.44, D / 2 + 0.03));
    g.add(mesh(box(0.07, 1.2, 0.1), trim, x, 1.85, D / 2 + 0.03));
  }
  for (const z of [-1.6, 1.4]) {
    g.add(mesh(box(0.08, 1.1, 1.2), winMat, W / 2 + 0.01, 1.85, z));
    g.add(mesh(box(0.08, 1.1, 1.2), winMat, -W / 2 - 0.01, 1.85, z));
  }
  // porch
  const porchZ = D / 2 + 1.2;
  g.add(mesh(box(4.2, 0.22, 2.6), woodMat, 0, 0.11, D / 2 + 1.25));
  for (const x of [-1.95, 1.95]) g.add(mesh(box(0.18, 2.6, 0.18), woodMat, x, 1.4, porchZ));
  const pr = mesh(box(4.6, 0.14, 3.0), roofMat, 0, 2.78, D / 2 + 1.3);
  pr.rotation.x = 0.14;
  g.add(pr);
  // porch light
  const lamp = new THREE.PointLight('#ffb460', 9, 12, 1.8);
  lamp.position.set(0, 2.3, D / 2 + 0.5);
  g.add(lamp);
  g.add(mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshStandardMaterial({ color: '#ffe2ad', emissive: '#ffc370', emissiveIntensity: 3 }), 0.9, 2.25, D / 2 + 0.12));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glowTex(), color: '#ffb460', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.set(0.9, 2.25, D / 2 + 0.15);
  glow.scale.setScalar(1.6);
  g.add(glow);
  return g;
}

/* ---------------------------------- furniture & props ---------------------------------- */

export function createTable() {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ map: T.woodTex(), roughness: 0.85 });
  g.add(mesh(box(2.6, 0.09, 1.15), m, 0, 0.82, 0));
  const leg = mat('#2c2118', { roughness: 0.85 });
  for (const x of [-1.15, 1.15]) for (const z of [-0.45, 0.45]) g.add(mesh(box(0.1, 0.8, 0.1), leg, x, 0.4, z));
  return g;
}

export function createMiningRig(gpuRarity = 'uncommon') {
  const g = new THREE.Group();
  const dark = mat('#1c2024', { roughness: 0.5, metalness: 0.5 });
  // pc tower
  const tower = new THREE.Group();
  tower.position.set(-0.75, 0.865, 0);
  tower.add(mesh(box(0.46, 0.86, 0.92), dark, 0, 0.43, 0));
  tower.add(mesh(box(0.02, 0.72, 0.8), mat('#0e1113', { roughness: 0.3, metalness: 0.4 }), 0.235, 0.43, 0));
  // gpu glow inside
  const gpuColor = { common: '#9aa5a1', uncommon: '#63b36f', rare: '#4f97e6', epic: '#b07cf2', legendary: '#ffb545' }[gpuRarity] || '#63b36f';
  const ledMat = new THREE.MeshStandardMaterial({ color: gpuColor, emissive: gpuColor, emissiveIntensity: 2.4, roughness: 0.4 });
  tower.add(mesh(box(0.03, 0.1, 0.6), ledMat, 0.245, 0.6, 0));
  tower.add(mesh(box(0.03, 0.05, 0.45), ledMat, 0.245, 0.36, 0));
  const glow = new THREE.PointLight(gpuColor, 2.2, 3.4, 2);
  glow.position.set(0.4, 0.6, 0);
  tower.add(glow);
  g.add(tower);
  // monitor
  const mon = new THREE.Group();
  mon.position.set(0.75, 0.865, -0.1);
  mon.add(mesh(box(0.62, 0.36, 0.04), dark, 0, 0.34, 0));
  const screenMat = new THREE.MeshStandardMaterial({ color: '#0b1a1c', emissive: '#2f9a8f', emissiveIntensity: 1.4, roughness: 0.25 });
  mon.add(mesh(box(0.56, 0.3, 0.012), screenMat, 0, 0.34, 0.027));
  mon.add(mesh(box(0.08, 0.18, 0.08), dark, 0, 0.09, -0.02));
  mon.add(mesh(box(0.3, 0.03, 0.2), dark, 0, 0.015, -0.02));
  g.add(mon);
  // cables
  g.add(mesh(box(0.5, 0.03, 0.05), mat('#111214', { roughness: 0.7 }), 0.05, 0.875, 0.3));
  g.userData = { glow, ledMat, screenMat };
  return g;
}

export function createBed() {
  const g = new THREE.Group();
  const wood = mat('#33261c', { roughness: 0.85 });
  g.add(mesh(box(1.3, 0.32, 2.15), wood, 0, 0.2, 0));
  g.add(mesh(box(1.2, 0.2, 2.0), mat('#6c6456', { roughness: 0.95 }), 0, 0.44, 0));
  g.add(mesh(box(1.2, 0.12, 1.2), mat('#3e4a4d', { roughness: 0.95 }), 0, 0.55, 0.35));
  g.add(mesh(box(0.8, 0.14, 0.4), mat('#b7ad9a', { roughness: 0.95 }), 0, 0.58, -0.75));
  g.add(mesh(box(1.34, 0.9, 0.1), wood, 0, 0.55, -1.08));
  return g;
}

export function createChest() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: T.woodTex(), roughness: 0.85 });
  g.add(mesh(box(1.1, 0.62, 0.6), wood, 0, 0.31, 0));
  g.add(mesh(box(1.12, 0.06, 0.62), mat('#1b1c1e', { roughness: 0.5, metalness: 0.6 }), 0, 0.3, 0));
  g.add(mesh(box(0.16, 0.2, 0.08), mat('#8f7a4a', { roughness: 0.4, metalness: 0.6 }), 0, 0.42, 0.31));
  return g;
}

export function createKitchen() {
  const g = new THREE.Group();
  const body = mat('#3b3d3c', { roughness: 0.8 });
  g.add(mesh(box(2.6, 0.86, 0.62), body, 0, 0.43, 0));
  g.add(mesh(box(2.66, 0.06, 0.66), mat('#6a6b66', { roughness: 0.35, metalness: 0.3 }), 0, 0.89, 0));
  g.add(mesh(box(1.0, 0.9, 0.62), body, 0, 1.36, 0)); // cabinets
  g.add(mesh(box(0.5, 0.03, 0.4), mat('#1c1e20', { roughness: 0.4, metalness: 0.6 }), -0.6, 0.93, 0.05)); // sink
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.28, 8), mat('#8a8f93', { metalness: 0.8, roughness: 0.3 }), -0.6, 1.08, -0.2));
  return g;
}

export function createSofa() {
  const g = new THREE.Group();
  const fabric = mat('#3b3530', { roughness: 0.98 });
  g.add(mesh(box(2.0, 0.42, 0.85), fabric, 0, 0.28, 0));
  g.add(mesh(box(2.0, 0.65, 0.22), fabric, 0, 0.72, -0.34));
  g.add(mesh(box(0.2, 0.55, 0.85), fabric, -1.02, 0.5, 0));
  g.add(mesh(box(0.2, 0.55, 0.85), fabric, 1.02, 0.5, 0));
  return g;
}

export function createTvStand() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: T.woodTex(), roughness: 0.85 });
  g.add(mesh(box(1.9, 0.45, 0.5), wood, 0, 0.24, 0));
  const tv = new THREE.Group();
  tv.position.set(0, 0.48, 0);
  tv.add(mesh(box(1.35, 0.78, 0.06), mat('#0d0e10', { roughness: 0.4 }), 0, 0.43, 0));
  tv.add(mesh(box(1.27, 0.7, 0.01), mat('#121517', { roughness: 0.15, metalness: 0.4 }), 0, 0.43, 0.035));
  tv.add(mesh(box(0.3, 0.05, 0.2), mat('#0d0e10', { roughness: 0.4 }), 0, 0.02, 0));
  g.add(tv);
  return g;
}

export function createLamp() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.05, 12), mat('#1c1d1f', { roughness: 0.6 }), 0, 0.03, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 8), mat('#3c3f42', { metalness: 0.6, roughness: 0.4 }), 0, 0.82, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.3, 12, 1, true), mat('#b99b6c', { roughness: 0.95, side: THREE.DoubleSide }), 0, 1.68, 0));
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff0cf', emissive: '#ffc978', emissiveIntensity: 3 });
  g.add(mesh(new THREE.SphereGeometry(0.07, 8, 8), bulbMat, 0, 1.56, 0));
  const light = new THREE.PointLight('#ffbe74', 38, 15, 1.6);
  light.position.set(0, 1.6, 0);
  g.add(light);
  return g;
}

export function createRug() {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: '#4a2f2b', roughness: 1 });
  const r = mesh(box(3.0, 0.02, 2.0), m, 0, 0.012, 0);
  r.receiveShadow = true;
  r.castShadow = false;
  g.add(r);
  const inner = mesh(box(2.6, 0.022, 1.6), mat('#5d4137', { roughness: 1 }), 0, 0.014, 0);
  inner.castShadow = false;
  g.add(inner);
  return g;
}

export function createShelf() {
  const g = new THREE.Group();
  const wood = mat('#2e231a', { roughness: 0.9 });
  g.add(mesh(box(1.4, 2.0, 0.08), wood, 0, 1.0, -0.25));
  for (const y of [0.35, 0.85, 1.35, 1.85]) g.add(mesh(box(1.4, 0.06, 0.45), wood, 0, y, 0));
  g.add(mesh(box(0.08, 2.0, 0.45), wood, -0.68, 1.0, 0));
  g.add(mesh(box(0.08, 2.0, 0.45), wood, 0.68, 1.0, 0));
  // cans and boxes
  g.add(mesh(box(0.25, 0.3, 0.2), mat('#5a4a32', { roughness: 0.9 }), -0.35, 0.53, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10), mat('#7a2f24', { roughness: 0.5, metalness: 0.4 }), 0.15, 0.46, 0.05));
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10), mat('#7a2f24', { roughness: 0.5, metalness: 0.4 }), 0.34, 0.46, 0.02));
  g.add(mesh(box(0.3, 0.25, 0.2), mat('#3d4a3c', { roughness: 0.9 }), -0.2, 1.03, 0));
  return g;
}

export function createTree(seed = 1, dead = false) {
  const g = new THREE.Group();
  const h = 2.6 + (seed % 5) * 0.35;
  const trunk = mesh(new THREE.CylinderGeometry(0.16, 0.28, h, 7), new THREE.MeshStandardMaterial({ map: T.barkTex(), roughness: 0.95 }), 0, h / 2, 0);
  g.add(trunk);
  if (!dead) {
    const leaf = new THREE.MeshStandardMaterial({ color: seed % 2 ? '#3a4a35' : '#42462f', roughness: 0.95, flatShading: true });
    for (let i = 0; i < 3; i++) {
      const r = 1.5 - i * 0.32;
      const c = mesh(new THREE.ConeGeometry(r, 1.9, 7), leaf, 0, h + 0.3 + i * 0.9, 0);
      g.add(c);
    }
  } else {
    const bark = mat('#342c25', { roughness: 0.95 });
    for (let i = 0; i < 4; i++) {
      const b = mesh(new THREE.CylinderGeometry(0.04, 0.09, 1.5, 5), bark, Math.cos(i * 1.7) * 0.6, h - 0.2, Math.sin(i * 1.7) * 0.6);
      b.rotation.z = Math.cos(i * 1.7) * 0.9;
      b.rotation.x = -Math.sin(i * 1.7) * 0.9;
      g.add(b);
    }
  }
  return g;
}

export function createCrate(big = false) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: T.woodTex(), roughness: 0.9 });
  const dark = mat('#2a2018', { roughness: 0.9 });
  const s = big ? 1.15 : 0.8;
  g.add(mesh(box(s, s, s), wood, 0, s / 2, 0));
  for (const y of [0.06, s - 0.06]) g.add(mesh(box(s + 0.04, 0.09, s + 0.04), dark, 0, y, 0));
  for (const x of [-s / 2, s / 2]) g.add(mesh(box(0.07, s, s + 0.03), dark, x, s / 2, 0));
  return g;
}

export function createToolbox() {
  const g = new THREE.Group();
  const red = mat('#5c2620', { roughness: 0.55, metalness: 0.45 });
  g.add(mesh(box(0.6, 0.3, 0.3), red, 0, 0.15, 0));
  g.add(mesh(box(0.62, 0.05, 0.32), mat('#1b1b1c', { roughness: 0.5, metalness: 0.5 }), 0, 0.31, 0));
  g.add(mesh(box(0.26, 0.05, 0.05), mat('#111', { roughness: 0.5 }), 0, 0.37, 0));
  return g;
}

export function createLocker() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ map: T.metalTex(), color: '#8e9599', roughness: 0.55, metalness: 0.5 });
  g.add(mesh(box(0.85, 1.9, 0.5), metal, 0, 0.95, 0));
  g.add(mesh(box(0.8, 0.03, 0.03), mat('#1d1f21', { roughness: 0.5 }), 0, 1.0, 0.26));
  g.add(mesh(box(0.05, 0.16, 0.05), mat('#1d1f21', { roughness: 0.5 }), 0.3, 1.05, 0.27));
  return g;
}

export function createBody() {
  const g = new THREE.Group();
  const cloth = mat('#2f2a26', { roughness: 1 });
  const skin = mat('#8e7a68', { roughness: 0.95 });
  const torso = mesh(new THREE.CapsuleGeometry(0.19, 0.5, 4, 10), cloth, 0, 0.2, 0);
  torso.rotation.z = Math.PI / 2;
  g.add(torso);
  g.add(mesh(new THREE.SphereGeometry(0.125, 10, 8), skin, -0.48, 0.17, 0.05));
  const legGeo = new THREE.CapsuleGeometry(0.085, 0.5, 4, 8);
  const l1 = mesh(legGeo, mat('#23262a', { roughness: 1 }), 0.52, 0.1, 0.09);
  l1.rotation.z = Math.PI / 2 + 0.12;
  const l2 = mesh(legGeo, mat('#23262a', { roughness: 1 }), 0.5, 0.09, -0.1);
  l2.rotation.z = Math.PI / 2 - 0.18;
  g.add(l1, l2);
  const arm = mesh(new THREE.CapsuleGeometry(0.055, 0.42, 4, 8), cloth, -0.15, 0.14, 0.32);
  arm.rotation.z = Math.PI / 2;
  arm.rotation.y = 0.5;
  g.add(arm);
  return g;
}

export function createWreck(variant = 0) {
  const g = new THREE.Group();
  const colors = ['#4a3a2c', '#39424a', '#4d4034', '#3d3b36'];
  const paint = mat(colors[variant % colors.length], { roughness: 0.8, metalness: 0.35 });
  const glass = mat('#20262a', { roughness: 0.4, metalness: 0.5 });
  const wheel = mat('#101010', { roughness: 0.95 });
  g.add(mesh(box(4.2, 0.75, 1.8), paint, 0, 0.72, 0));
  g.add(mesh(box(2.1, 0.62, 1.62), paint, -0.2, 1.35, 0));
  g.add(mesh(box(1.9, 0.44, 1.66), glass, -0.2, 1.4, 0));
  for (const x of [1.35, -1.35]) for (const z of [0.86, -0.86]) g.add(mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12).rotateX(Math.PI / 2), wheel, x, 0.34, z));
  return g;
}

export function createBarrel() {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ map: T.metalTex(), color: '#6a5140', roughness: 0.7, metalness: 0.4 });
  g.add(mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.95, 14), m, 0, 0.475, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.06, 14), mat('#2a2420', { roughness: 0.7 }), 0, 0.7, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.06, 14), mat('#2a2420', { roughness: 0.7 }), 0, 0.25, 0));
  return g;
}

export function createFence(len = 8) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: T.woodTex(), roughness: 0.95 });
  for (let i = 0; i <= len; i += 2) g.add(mesh(box(0.14, 1.5, 0.14), wood, i - len / 2, 0.75, 0));
  g.add(mesh(box(len, 0.12, 0.07), wood, 0, 1.15, 0));
  g.add(mesh(box(len, 0.12, 0.07), wood, 0, 0.55, 0));
  return g;
}

export function createRockMesh(seed = 0) {
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const m = new THREE.MeshStandardMaterial({ map: T.rockTex(), roughness: 0.95, flatShading: true, color: seed % 2 ? '#a8a39a' : '#8f8a82' });
  const rock = new THREE.Mesh(geo, m);
  rock.castShadow = true;
  rock.receiveShadow = true;
  return rock;
}

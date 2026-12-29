// Intro cinematic: masked men bring the survivor by van, throw them out, the survivor gets up,
// walks into the house and meets Rashid, who explains the shelter.
import * as THREE from 'three';
import * as T from './textures.js';
import * as M from './models.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const ease = (k) => k * k * (3 - 2 * k);
const easeOut = (k) => 1 - Math.pow(1 - k, 2.2);
const easeIn = (k) => k * k;

function evalKeys(keys, t) {
  if (t <= keys[0][0]) return { p: keys[0][1], l: keys[0][2] };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t <= b[0]) {
      const k = ease(seg(t, a[0], b[0]));
      return {
        p: [lerp(a[1][0], b[1][0], k), lerp(a[1][1], b[1][1], k), lerp(a[1][2], b[1][2], k)],
        l: [lerp(a[2][0], b[2][0], k), lerp(a[2][1], b[2][1], k), lerp(a[2][2], b[2][2], k)],
      };
    }
  }
  const last = keys[keys.length - 1];
  return { p: last[1], l: last[2] };
}

const T_ENTER = 24.0;   // switch to the interior scene
const T_INT_IDLE = 30;  // interior duration
const T_TOTAL = T_ENTER + T_INT_IDLE;

const SUBS = [
  [0.6, 4.3, 'جادهٔ متروک — غروب'],
  [5.6, 9.4, 'مرد نقاب‌دار: «بندازش پایین. کارش تمومه.»'],
  [12.3, 15.6, '…'],
  [16.2, 19.6, 'پسری... دختری... کجا هستم؟'],
  [20.4, 23.7, 'باید برم داخل خونه.'],
  [24.7, 29.8, 'راشد: «خوب اومدی. من راشدم؛ تنها کسی که این طرف‌ها مونده.»'],
  [30.3, 35.8, 'راشد: «این خونه از این به بعد پناهگاه توئه. امنیتش با خودته.»'],
  [36.2, 41.6, 'راشد: «تو نقشه دنبال جعبه‌ها، ماشین‌ها و حتی جسدها بگرد و هر چی پیدا کردی بیار خونه.»'],
  [42.0, 47.6, 'راشد: «کارت گرافیک خیلی کم‌یابه. با قطعات کامپیوتر روی این میز یه ماینر بساز تا برات سکه بسازه.»'],
  [48.0, 53.2, 'راشد: «اسلحه‌ات فرسوده می‌شه؛ توی جاده بهترش رو پیدا می‌کنی. حالا برو، شهرت منتظره.»'],
];

export class IntroCutscene {
  constructor(renderer, profile, ui) {
    this.renderer = renderer;
    this.ui = ui;
    this.profile = profile;
    this.t = 0;
    this.done = false;
    this.subIndex = -1;
    this.aspect = 16 / 9;
    this.pose = 0;

    // ---------------- exterior scene ----------------
    const ext = new THREE.Scene();
    this.ext = ext;
    ext.background = new THREE.Color('#4a3a2c');
    ext.fog = new THREE.FogExp2('#6a5542', 0.0085);

    const hemi = new THREE.HemisphereLight('#b4c4d6', '#6e5640', 1.65);
    ext.add(hemi);
    const sun = new THREE.DirectionalLight('#ffbe88', 4.2);
    sun.position.set(-28, 16, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 90;
    sun.shadow.bias = -0.0008;
    ext.add(sun);
    ext.add(new THREE.AmbientLight('#8a7660', 0.85));

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({ map: T.dirtTex(), color: '#b3a28c', roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ext.add(ground);
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 8),
      new THREE.MeshStandardMaterial({ map: T.dirtTex(), color: '#8b7c69', roughness: 1 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.02, 16);
    road.receiveShadow = true;
    ext.add(road);

    const house = M.createHouseExterior();
    ext.add(house);

    // scenery
    const treeSpots = [[-12, -4, 1.2, 3], [11, -5, 1.1, 2], [-17, 6, 1.0, 1], [16, 4, 1.25, 4], [-22, 28, 1.1, 2], [19, 26, 1.0, 1], [-9, 30, 0.9, 4]];
    for (const [x, z, s, seed] of treeSpots) {
      const tr = M.createTree(seed);
      tr.position.set(x, 0, z);
      tr.scale.setScalar(s);
      ext.add(tr);
    }
    for (const [x, z, r] of [[-8, 10, 0.7], [8.5, 8, 0.5], [-14, 14, 1.0]]) {
      const rock = M.createRockMesh(Math.round(x));
      rock.position.set(x, r * 0.3, z);
      rock.scale.set(r * 1.3, r, r);
      ext.add(rock);
    }
    const barrel = M.createBarrel();
    barrel.position.set(5.2, 0, 8);
    ext.add(barrel);

    this.van = M.createVan();
    this.van.position.set(-40, 0, 16);
    ext.add(this.van);
    const headlight = new THREE.SpotLight('#ffe2b0', 40, 34, 0.5, 0.5, 1.4);
    headlight.position.set(2.9, 1.0, 0);
    headlight.target.position.set(12, 0.2, 0);
    this.van.add(headlight, headlight.target);

    // characters
    const pr = profile || {};
    this.player = M.createCharacter({
      gender: pr.gender || 'male',
      jacket: pr.jacket,
      skin: pr.skin,
      backpack: false,
    });
    this.player.position.set(0.6, 0.16, 11.5);
    this.player.rotation.x = -Math.PI / 2;
    ext.add(this.player);

    const menOpts = { gender: 'male', mask: true, hood: true, jacket: '#15181c', pants: '#0f1114', skin: '#131416', backpack: false, hair: '#0a0a0a' };
    this.men = [M.createCharacter(menOpts), M.createCharacter(menOpts)];
    for (const m of this.men) { m.visible = false; ext.add(m); }

    this.extCam = new THREE.PerspectiveCamera(42, this.aspect, 0.1, 400);
    this.extCamResize = () => { this.extCam.aspect = this.aspect; this.extCam.updateProjectionMatrix(); };

    // ---------------- interior scene ----------------
    const intr = new THREE.Scene();
    this.intr = intr;
    intr.background = new THREE.Color('#0b0c0d');
    intr.fog = new THREE.FogExp2('#191512', 0.02);
    intr.add(new THREE.HemisphereLight('#9a8a78', '#33281e', 0.7));
    const il1 = new THREE.PointLight('#ffbe78', 42, 16, 1.6);
    il1.position.set(-5.1, 1.9, 4.2);
    const il2 = new THREE.PointLight('#ffc07e', 28, 14, 1.7);
    il2.position.set(4.6, 1.4, -0.6);
    const il3 = new THREE.PointLight('#a8c8dc', 14, 13, 1.8);
    il3.position.set(0.5, 2.4, 2.0);
    intr.add(il1, il2, il3);

    const wm = new THREE.MeshStandardMaterial({ map: T.wallTex(), roughness: 0.95 });
    const fm = new THREE.MeshStandardMaterial({ map: T.indoorFloorTex(), roughness: 0.9 });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 9.6), fm);
    fl.rotation.x = -Math.PI / 2;
    fl.position.y = 0.05;
    fl.receiveShadow = true;
    intr.add(fl);
    const add = (w, h, d, m, x, y, z) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      b.castShadow = true; b.receiveShadow = true;
      intr.add(b);
      return b;
    };
    add(12.28, 3, 0.28, wm, 0, 1.5, -5);
    add(0.28, 3, 10.28, wm, -6, 1.5, 0);
    add(0.28, 3, 10.28, wm, 6, 1.5, 0);
    add(5.2, 3, 0.28, wm, -3.4, 1.5, 5);
    add(5.2, 3, 0.28, wm, 3.4, 1.5, 5);

    const table = M.createTable();
    table.position.set(-2.6, 0, -3.3);
    intr.add(table);
    const rig = M.createMiningRig('uncommon');
    rig.position.set(-2.6, 0.87, -3.3);
    intr.add(rig);
    const bed = M.createBed();
    bed.position.set(-4.85, 0, 0.9);
    intr.add(bed);
    const chest = M.createChest();
    chest.position.set(4.9, 0, -4.2);
    intr.add(chest);
    const kitchen = M.createKitchen();
    kitchen.position.set(4.6, 0, 0.8);
    kitchen.rotation.y = -Math.PI / 2;
    intr.add(kitchen);
    const sofa = M.createSofa();
    sofa.position.set(3.2, 0, 3.2);
    sofa.rotation.y = Math.PI;
    intr.add(sofa);
    const tv = M.createTvStand();
    tv.position.set(1.6, 0, -4.55);
    intr.add(tv);
    const shelf = M.createShelf();
    shelf.position.set(-5.65, 0, -2.2);
    shelf.rotation.y = Math.PI / 2;
    intr.add(shelf);
    const rug = M.createRug();
    rug.position.set(1.0, 0.05, 1.2);
    intr.add(rug);
    const lamp = M.createLamp();
    lamp.position.set(-5.1, 0.05, 4.2);
    lamp.scale.setScalar(1.0);
    intr.add(lamp);

    const npc = M.createCharacter({
      gender: 'male', jacket: '#3c3a33', pants: '#2a2822', skin: '#b08a66',
      hair: '#8f8a82', backpack: false,
    });
    npc.position.set(-3.9, 0.05, -1.0);
    npc.rotation.y = Math.PI * 0.18;
    intr.add(npc);
    npc.userData.rig.armR.rotation.x = -0.3;
    npc.userData.rig.armL.rotation.x = -0.15;
    this.npc = npc;

    this.inPlayer = M.createCharacter({
      gender: pr.gender || 'male', jacket: pr.jacket, skin: pr.skin,
    });
    this.inPlayer.position.set(0.1, 0.05, 4.6);
    this.inPlayer.rotation.y = Math.PI;
    intr.add(this.inPlayer);
    this.inPlayer.userData.rig.armR.rotation.x = -0.1;
    this.intrCam = new THREE.PerspectiveCamera(46, this.aspect, 0.05, 80);
    this.intrCamResize = () => { this.intrCam.aspect = this.aspect; this.intrCam.updateProjectionMatrix(); };
  }

  setAspect(a) {
    this.aspect = a;
    // wider vertical FOV on tall phone screens so the action fits horizontally
    this.extCam.fov = a < 0.9 ? 60 : 42;
    this.intrCam.fov = a < 0.9 ? 58 : 46;
    this.extCamResize();
    this.intrCamResize();
  }

  start() {
    this.t = 0;
    this.done = false;
    this.subIndex = -1;
    this.ui.setFade(1);
  }

  skip() {
    this.t = T_TOTAL + 0.01;
  }

  getActive() {
    if (this.t < T_ENTER) return { scene: this.ext, camera: this.extCam };
    return { scene: this.intr, camera: this.intrCam };
  }

  update(dt) {
    this.t += dt;
    const t = this.t;
    if (t >= T_TOTAL) {
      if (!this.done) {
        this.done = true;
        this.ui.setSubtitle('');
        this.ui.setFade(1);
      }
      return;
    }
    // subtitles
    let si = -1;
    for (let i = 0; i < SUBS.length; i++) {
      if (t >= SUBS[i][0] && t < SUBS[i][1]) { si = i; break; }
    }
    if (si !== this.subIndex) {
      this.subIndex = si;
      this.ui.setSubtitle(si >= 0 ? SUBS[si][2] : '');
    }
    // fade in / out
    let fade = 0;
    if (t < 1.6) fade = 1 - t / 1.6;
    if (t > T_TOTAL - 1.4) fade = clamp((t - (T_TOTAL - 1.4)) / 1.4, 0, 1);
    this.ui.setFade(fade);

    if (t < T_ENTER) this.updateExterior(t, dt);
    else this.updateInterior(t - T_ENTER, dt);
  }

  updateExterior(t, dt) {
    const cam = this.extCam;
    const KEY = [
      [0, [-15, 1.4, 22], [-20, 1.2, 16]],
      [4.6, [-8, 1.7, 20.5], [-1, 1.2, 16]],
      [7.2, [-7.6, 3.0, 15.6], [0.2, 0.9, 12.8]],
      [10.2, [-6.4, 2.9, 14.4], [0.6, 0.8, 11.6]],
      [11.8, [-4.6, 3.4, 18.5], [3.5, 0.9, 13.0]],
      [13.6, [0.2, 4.2, 21.5], [20, 1.0, 16.2]],
      [15.4, [2.2, 1.35, 14.4], [0.6, 0.6, 11.5]],
      [18.8, [0.4, 1.5, 14.9], [0.4, 1.0, 11.3]],
      [21.0, [-1.4, 2.2, 14.4], [0.1, 1.2, 8.6]],
      [24.0, [-0.5, 1.8, 12.2], [0, 1.5, 5.6]],
    ];
    const k = evalKeys(KEY, t);
    cam.position.set(k.p[0], k.p[1], k.p[2]);

    // van
    let vx;
    if (t < 5) vx = lerp(-38, 2, easeOut(seg(t, 0, 5)));
    else if (t < 12) vx = 2;
    else vx = lerp(2, 46, easeIn(seg(t, 12, 17)));
    this.van.position.set(vx, 0, 16);
    const spin = -(vx / 0.42);
    for (const w of this.van.userData.wheels) w.rotation.z = spin;

    // look target: keys, but follow the body while carried and the van while it drives away
    let lx = k.l[0], ly = k.l[1], lz = k.l[2];
    if (t >= 7.3 && t < 11.0) {
      const kk = ease(seg(t, 7.5, 10.0));
      lx = lerp(-3.2, 0.6, kk);
      ly = 1.05;
      lz = lerp(16.0, 11.5, kk);
    } else if (t >= 11.0 && t < 16.8) {
      const b = ease(seg(t, 15.2, 16.8));
      lx = lerp(vx, 0.6, b);
      ly = lerp(1.05, 0.7, b);
      lz = lerp(16, 11.5, b);
    }
    cam.lookAt(lx, ly, lz);

    // men
    const [mA, mB] = this.men;
    const player = this.player;
    const walk = (ch, x, z, rotY, moving, phase) => {
      ch.visible = true;
      ch.position.set(x, 0, z);
      ch.rotation.y = rotY;
      M.animateCharacter(ch, dt, moving, 1.25);
    };

    if (t < 5) {
      mA.visible = mB.visible = false;
    } else if (t < 6.6) {
      const kk = ease(seg(t, 5, 6.6));
      // appear beside the right door of the van and walk to the rear
      walk(mA, lerp(2.4, -1.5, kk), lerp(17.6, 16.75, kk), Math.atan2(-2 - 3.9 * kk, -0.85), true);
      walk(mB, lerp(1.0, -1.7, kk), lerp(17.7, 15.35, kk), Math.atan2(-2 - 2.7 * kk, 0.85), true);
    } else if (t < 7.5) {
      // opening the back doors
      mA.visible = mB.visible = true;
      mA.position.set(-1.5, 0, 16.75); mA.rotation.y = Math.PI;
      mB.position.set(-1.7, 0, 15.35); mB.rotation.y = Math.PI;
      M.animateCharacter(mA, dt, false);
      M.animateCharacter(mB, dt, false);
      mA.userData.rig.armR.rotation.x = -1.1;
      mB.userData.rig.armR.rotation.x = -1.1;
    } else if (t < 10.15) {
      // carrying the player out of the van
      const kk = ease(seg(t, 7.5, 10.0));
      const bx = lerp(-3.2, 0.6, kk);
      const bz = lerp(16.0, 11.5, kk);
      player.visible = true;
      player.position.set(bx, 1.02 + Math.sin(t * 7) * 0.025, bz);
      player.rotation.set(-Math.PI / 2, 0, 0);
      walk(mA, bx - 1.15, bz + 0.28, Math.PI / 2, true);
      walk(mB, bx + 1.15, bz - 0.28, Math.PI / 2, true);
      mA.userData.rig.armR.rotation.x = -1.25;
      mB.userData.rig.armR.rotation.x = -1.25;
    } else if (t < 11.0) {
      // drop the body
      const kk = seg(t, 10.15, 10.45);
      const bounce = kk >= 1 ? Math.abs(Math.sin(seg(t, 10.45, 11.0) * Math.PI)) * 0.12 : 0;
      player.position.set(0.6, lerp(1.02, 0.16, easeOut(kk)) + bounce, 11.5);
      player.rotation.set(-Math.PI / 2, 0, 0);
      mA.position.set(-0.55, 0, 11.85); mA.rotation.y = Math.PI / 2;
      mB.position.set(1.75, 0, 11.15); mB.rotation.y = Math.PI / 2;
      mA.userData.rig.armR.rotation.x = -0.6;
      mB.userData.rig.armR.rotation.x = -0.6;
      M.animateCharacter(mA, dt, false);
      M.animateCharacter(mB, dt, false);
    } else if (t < 12.3) {
      const kk = ease(seg(t, 11.0, 12.25));
      walk(mA, lerp(-0.55, 2.6, kk), lerp(11.85, 17.5, kk), Math.atan2(1.5, 5.65), true);
      walk(mB, lerp(1.75, 3.4, kk), lerp(11.15, 17.6, kk), Math.atan2(1.2, 6.45), true);
      player.position.set(0.6, 0.16, 11.5);
      player.rotation.set(-Math.PI / 2, 0, 0);
    } else {
      mA.visible = mB.visible = false;
      player.position.set(0.6, 0.16, 11.5);
      player.rotation.set(-Math.PI / 2, 0, 0);
    }

    // getting up (15.4 -> 18.6)
    if (t >= 15.4 && t < 21.0) {
      if (t < 17.0) {
        const kk = ease(seg(t, 15.4, 17.0));
        player.rotation.x = lerp(-Math.PI / 2, -0.85, kk);
        player.position.y = lerp(0.16, 0.42, kk);
        player.position.z = lerp(11.5, 11.85, kk);
      } else {
        const kk = ease(seg(t, 17.0, 18.6));
        player.rotation.x = lerp(-0.85, 0, kk);
        player.position.y = lerp(0.42, 0, kk);
        player.position.z = lerp(11.85, 11.55, kk);
      }
      player.rotation.y = Math.PI + Math.sin(t * 1.3) * 0.25;
      const rig = player.userData.rig;
      if (t < 18.6) {
        rig.armR.rotation.x = -0.9;
        rig.armL.rotation.x = -0.7;
      } else {
        rig.armR.rotation.x += (-0.1 - rig.armR.rotation.x) * Math.min(1, dt * 6);
        rig.armL.rotation.x += (-0.1 - rig.armL.rotation.x) * Math.min(1, dt * 6);
      }
      rig.head.rotation.y = Math.sin(t * 1.7) * 0.5;
    }
    // walk into the house (21 -> 24)
    if (t >= 21.0) {
      const kk = ease(seg(t, 21.0, 24.0));
      player.rotation.x = 0;
      player.rotation.y = Math.PI + Math.sin(t * 1.3) * 0.15;
      const x = lerp(0.6, 0.05, kk);
      const z = lerp(11.55, 4.4, kk);
      player.position.set(x, 0, z);
      player.userData.rig.head.rotation.y = 0;
      M.animateCharacter(player, dt, true, 1.1);
    }
  }

  updateInterior(t, dt) {
    const cam = this.intrCam;
    const KEY = [
      [0, [1.9, 2.3, 3.4], [0.0, 1.25, 4.5]],
      [2.6, [2.3, 2.2, 1.8], [-2.6, 1.2, -1.2]],
      [6.0, [-0.9, 1.85, 0.8], [-3.9, 1.25, -1.0]],
      [10.0, [-0.2, 2.3, 0.9], [-2.6, 0.95, -3.3]],
      [14.0, [2.1, 2.6, 0.4], [-4.6, 0.7, 0.7]],
      [18.0, [1.7, 2.5, -0.2], [4.4, 0.8, 0.6]],
      [22.0, [2.1, 2.0, 2.4], [-2.2, 1.2, -0.3]],
      [26.0, [1.6, 1.85, 2.8], [-2.6, 1.25, -0.9]],
      [30.0, [1.4, 1.8, 3.0], [-2.8, 1.3, -1.0]],
    ];
    const k = evalKeys(KEY, t);
    cam.position.set(k.p[0], k.p[1], k.p[2]);
    cam.lookAt(k.l[0], k.l[1], k.l[2]);

    // player walks in and stops
    const p = this.inPlayer;
    const kk = ease(seg(t, 0, 2.4));
    p.position.set(lerp(0.1, 0.9, kk), 0.05, lerp(4.6, 3.4, kk));
    p.rotation.set(0, Math.PI + 0.2, 0);
    M.animateCharacter(p, dt, t < 2.4, 1.1);
    // npc gestures
    const rig = this.npc.userData.rig;
    rig.armR.rotation.x = -0.35 + Math.sin(t * 1.6) * 0.22;
    rig.armL.rotation.x = -0.25 + Math.sin(t * 1.2 + 1) * 0.15;
    rig.head.rotation.y = Math.sin(t * 0.9) * 0.18;
    // rig light breathing
    const glow = this.intr.children.find((c) => c.userData && c.userData.ledMat);
    if (glow) glow.userData.ledMat.emissiveIntensity = 2 + Math.sin(t * 3) * 0.6;
  }
}

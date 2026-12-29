// Ash Born — bootstrap, renderer, state machine (loading -> menu -> cutscene -> game)
import './style.css';
import * as THREE from 'three';
import { UI } from './ui.js';
import { IntroCutscene } from './cutscene.js';
import { Game } from './game.js';
import { makeWeapon } from './items.js';

const ui = new UI();
const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

const renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.6 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.domElement.id = 'game';
ui.el.stage.appendChild(renderer.domElement);

let mode = 'loading'; // loading | menu | create | cutscene | playing
let game = null;
let cutscene = null;
let lastT = performance.now();

const PALETTES = {
  male: { jacket: '#31424a', skin: '#b38058' },
  female: { jacket: '#5c3a33', skin: '#d2a07a' },
};

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  if (game) game.resize(w, h);
  if (cutscene) cutscene.setAspect(w / h);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 150));

function startCutscene(profile) {
  mode = 'cutscene';
  ui.showScreen('none');
  ui.showHud(false);
  cutscene = new IntroCutscene(renderer, profile, ui);
  cutscene.setAspect(window.innerWidth / window.innerHeight);
  cutscene.start();
  ui.showCutscene(true);
  ui.onSkip = () => cutscene.skip();
}

function finishCutscene() {
  if (cutscene) {
    ui.onSkip = null;
    cutscene = null;
  }
  ui.showCutscene(false);
  ui.setFade(0);
  const profile = startCutscene.profile;
  const save = {
    version: 1,
    profile,
    inv: [makeWeapon('pistol', 'common')],
    coins: 0,
    hp: 100,
    rig: { built: false, gpuKey: null, gpuRarity: null, lastCollect: 0 },
    searched: [],
    pos: null,
    kills: 0,
    time: 0,
    starterGiven: true,
  };
  startGame(save, profile, true);
}

function startGame(save, profile, fresh = false) {
  mode = 'playing';
  ui.showScreen('none');
  ui.setFade(0);
  // reset transient UI state
  ui.deathOpen = false;
  ui.el.death.classList.add('hidden');
  if (ui.modalOpen) ui.closeModal();
  game = new Game(renderer, ui, save, profile);
  ui.game = game;
  ui.onExitToMenu = exitToMenu;
  ui.onModalClose = () => { if (game) game.save(); };
  if (game.equippedUid) game.equip(game.equippedUid);
  else if (game.bestWeapon()) game.equip(game.bestWeapon().uid);
  resize();
  ui.showHud(true);
  if (fresh) game.save();
  else ui.toast(`خوش برگشتی، ${profile.name}!`);
}

function exitToMenu() {
  if (game) {
    game.save();
    game.dispose();
    game = null;
  }
  ui.game = null;
  ui.showHud(false);
  mode = 'menu';
  ui.setContinueVisible(!!ui.loadSave());
  ui.showScreen('menu');
}

ui.onStartNew = ({ gender, name }) => {
  startCutscene.profile = { name, gender, ...PALETTES[gender] };
  startCutscene(startCutscene.profile);
};
ui.el.btnContinue.addEventListener('click', () => {
  const save = ui.loadSave();
  if (!save || !save.profile) { ui.toast('ذخیره‌ای پیدا نشد.'); return; }
  save.rig = save.rig || { built: false };
  startGame(save, save.profile);
});

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
  lastT = now;
  if (mode === 'cutscene' && cutscene) {
    cutscene.update(dt);
    if (cutscene.done) {
      finishCutscene();
      return;
    }
    const a = cutscene.getActive();
    renderer.render(a.scene, a.camera);
  } else if (mode === 'playing' && game) {
    if (!ui.blockingInput && !game.dead) game.update(dt);
    else game.world.updateRoofs(game.pos);
    renderer.render(game.scene, game.camera);
  }
}
requestAnimationFrame(frame);

// loading sequence
(function boot() {
  let p = 0;
  const steps = ['بارگذاری بافت‌ها…', 'ساختن نقشه…', 'آماده‌سازی بازمانده…', 'آماده است.'];
  const t = setInterval(() => {
    p += 0.08 + Math.random() * 0.07;
    if (p >= 1) {
      p = 1;
      clearInterval(t);
      setTimeout(() => {
        if (mode !== 'loading') return;
        mode = 'menu';
        ui.setContinueVisible(!!ui.loadSave());
        ui.showScreen('menu');
      }, 320);
    }
    ui.setLoading(p, steps[Math.min(steps.length - 1, Math.floor(p * steps.length))]);
  }, 130);
})();

// save on leave
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game) game.save();
});

// small debug/inspection hook (also used by automated checks)
window.__ashborn = {
  get mode() { return mode; },
  get game() { return game; },
  get ui() { return ui; },
  get cutscene() { return cutscene; },
};

// PWA service worker (production only)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Ash Born — bootstrap and screen flow
import './style.css';
import { SPRITES } from './assets/index.js';
import { loadImages, Renderer } from './render.js';
import { createWorldData } from './world2d.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { Cutscene2D } from './cutscene.js';
import * as items from './items.js';

const $ = (id) => document.getElementById(id);

async function boot() {
  const urls = { ...SPRITES, loadingBg: './loading.svg' };
  const ui = new UI(urls);
  ui.show('loading');
  ui.setLoading(0.1, 'بارگذاری تصاویر بازی…');
  const imgs = await loadImages(SPRITES);
  ui.setLoading(0.55, 'آماده‌سازی سرزمین سوخته…');
  await new Promise((r) => setTimeout(r, 30));

  const world = createWorldData();
  const canvas = $('game-canvas');
  const renderer = new Renderer(canvas, imgs, world);
  const game = new Game(ui, renderer);
  ui.game = game;
  ui.bindStageCanvas(canvas);
  // modals live at app level so the shop can also open from the main menu
  $('app').appendChild($('modal-root'));

  ui.setLoading(0.9, 'روشن کردن چراغ‌ها…');
  await new Promise((r) => setTimeout(r, 250));
  ui.setLoading(1, 'آماده است');
  await new Promise((r) => setTimeout(r, 200));

  // ---------- menu ----------
  const refreshContinue = () => {
    const b = $('btn-continue');
    if (b) b.style.display = game.hasSave() ? '' : 'none';
  };
  const showMenu = () => { refreshContinue(); ui.show('menu'); };

  let gender = 'm';
  const setupCreate = () => {
    gender = 'm';
    document.querySelectorAll('.gender-card').forEach((c) => c.classList.toggle('selected', c.dataset.gender === 'm'));
    $('name-input').value = '';
    ui.show('create');
  };

  $('btn-new').addEventListener('click', setupCreate);
  $('btn-continue').addEventListener('click', () => {
    if (game.continueGame()) { ui.closeModal(); startPlaying(true); }
    else ui.toast('ذخیره‌ای پیدا نشد');
  });
  $('btn-shop-menu').addEventListener('click', () => ui.openShop());
  $('btn-back').addEventListener('click', showMenu);
  document.querySelectorAll('.gender-card').forEach((card) => {
    card.addEventListener('click', () => {
      gender = card.dataset.gender;
      document.querySelectorAll('.gender-card').forEach((c) => c.classList.toggle('selected', c === card));
    });
  });
  $('btn-start').addEventListener('click', () => {
    const name = ($('name-input').value || '').trim() || 'بازمانده';
    game.newGame(name, gender);
    startCutscene(gender);
  });
  $('btn-menu').addEventListener('click', () => ui.openPause());
  ui.onExitToMenu = () => { showMenu(); };

  // ---------- cutscene ----------
  let cut = null;
  function startCutscene(g) {
    ui.show('cutscene');
    cut = new Cutscene2D($('cut-canvas'), imgs, g, {
      onSub: (txt) => { const el = $('cut-sub'); el.textContent = txt; el.style.opacity = txt ? '1' : '0'; },
      onTitle: (txt) => { $('cut-title').textContent = txt || ''; },
      onDone: () => {
        game.state.pos = { x: 0, z: 3.6 };
        game.player.x = 0; game.player.z = 3.6;
        game.player.facing.x = 0; game.player.facing.z = 1;
        startPlaying(false);
      },
    });
    cut.start();
  }
  $('cut-skip').addEventListener('click', () => { cut?.finish(); });

  function startPlaying(snap) {
    ui.closeModal();
    ui.show('playing');
    ui.hudBound = false;
    ui.cache = {};
    game.startPlaying(snap);
    renderer.updateCamera(game.player.x, game.player.z, 1, true);
    ui.updateHUD(game);
  }

  // ---------- main loop (timer driven so it also runs when animation frames are throttled) ----------
  let last = performance.now();
  function frame() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (ui.screen !== 'playing') return;
    if (!ui.modal) game.update(dt);
    renderer.draw(game, ui.modal ? 0 : dt);
  }
  setInterval(frame, 16);

  window.addEventListener('resize', () => { renderer.resize(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && ui.screen === 'playing') game.save(); });
  window.addEventListener('pointerdown', () => game.sfx.init(), { once: true });

  // debug hook (used by automated checks)
  window.__ashborn = { ui, game, renderer, items, cut: () => cut, getScreen: () => ui.screen };

  // service worker for offline PWA
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  showMenu();
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('load-text');
  if (el) el.textContent = 'خطا در بارگذاری: ' + err.message;
});

// Ash Born — interface: screens, HUD, joystick, modals, loot cards, minimap
import { RARITY, RARITY_ORDER, getDef, isWeaponKey, weaponIdOf, ITEMS, WEAPONS, RIG_PARTS } from './items.js';
import { WORLD_RADIUS, ROAD, HOME, YARD, CONTAINER_INFO, inSafeZone } from './world2d.js';

const $ = (id) => document.getElementById(id);

const ICON = {
  target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
  bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8V6a5 5 0 0 1 10 0v2"/><rect x="4" y="8" width="16" height="13" rx="3"/><path d="M9 13h6"/></svg>',
  reload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/></svg>',
  coin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5" stroke-opacity=".5"/><path d="M12 8.5v7" stroke-linecap="round"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.5S4 15 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15 12 20.5 12 20.5Z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};

export const SHOP_PACKS = [
  { id: 'coins_500', name: 'بستهٔ ۵۰۰ سکه', desc: 'برای شروع ماینر و خریدهای بعدی', price: '۴۹٬۰۰۰ تومان', badge: '۵۰۰' },
  { id: 'starter_kit', name: 'بستهٔ شروع', desc: 'کیس، مادربورد، منبع تغذیه و مانیتور', price: '۷۹٬۰۰۰ تومان', badge: 'کیت' },
  { id: 'case_gpu', name: 'کیس کارت گرافیک', desc: 'شانس دریافت کارت گرافیک نادر یا بهتر', price: '۹۹٬۰۰۰ تومان', badge: 'GPU' },
];

export class UI {
  constructor(sprites) {
    this.sprites = sprites; // { hero_m: img, ... } or data urls
    this.screen = 'loading';
    this.modal = null;
    this.lootContainer = null;
    this.game = null;
    this.cache = {};
    this.input = { move: { x: 0, z: 0 } };
    this.build();
    this.bindInput();
  }

  // ---------- DOM skeleton ----------
  build() {
    const app = $('app');
    app.innerHTML = `
    <section id="screen-loading" class="screen loading">
      <div class="loading-bg"></div>
      <div class="loading-content">
        <div class="logo"><span class="logo-ash">ASH</span><span class="logo-born">BORN</span></div>
        <p class="logo-sub">برخاسته از خاکستر</p>
        <div class="load-bar"><i id="load-fill"></i></div>
        <p class="load-text" id="load-text">در حال آماده‌سازی دنیا…</p>
      </div>
    </section>

    <section id="screen-menu" class="screen menu hidden">
      <div class="menu-bg"></div>
      <div class="menu-shade"></div>
      <div class="menu-inner">
        <div class="logo logo-big"><span class="logo-ash">ASH</span><span class="logo-born">BORN</span></div>
        <p class="logo-sub">برخاسته از خاکستر · بقا در سرزمین سوخته</p>
        <div class="menu-buttons">
          <button id="btn-new" class="btn primary">بازی جدید</button>
          <button id="btn-continue" class="btn">ادامهٔ بازی</button>
          <button id="btn-shop-menu" class="btn ghost">فروشگاه</button>
        </div>
        <p class="menu-foot">نسخهٔ ۲ · بازی آنلاین و خرید درون‌برنامه‌ای در به‌روزرسانی‌های بعدی</p>
      </div>
    </section>

    <section id="screen-create" class="screen create hidden">
      <div class="menu-bg"></div>
      <div class="menu-shade"></div>
      <div class="create-inner">
        <p class="eyebrow">ساخت بازمانده</p>
        <h2>شخصیت خود را انتخاب کنید</h2>
        <div class="gender-row">
          <button class="gender-card" data-gender="m">
            <div class="gender-art male"></div>
            <span class="gender-name">مرد</span>
            <span class="gender-check"></span>
          </button>
          <button class="gender-card" data-gender="f">
            <div class="gender-art female"></div>
            <span class="gender-name">زن</span>
            <span class="gender-check"></span>
          </button>
        </div>
        <label class="field-label" for="name-input">نام بازمانده</label>
        <input id="name-input" class="text-input" maxlength="14" placeholder="مثلاً آرش" autocomplete="off" />
        <div class="create-actions">
          <button id="btn-back" class="btn ghost">بازگشت</button>
          <button id="btn-start" class="btn primary">شروع داستان</button>
        </div>
      </div>
    </section>

    <section id="screen-cut" class="screen cutscene hidden">
      <canvas id="cut-canvas"></canvas>
      <div class="cut-bar top"></div>
      <div class="cut-bar bottom"></div>
      <div id="cut-title" class="cut-title"></div>
      <div id="cut-sub" class="cut-sub"></div>
      <button id="cut-skip" class="cut-skip">رد کردن معرفی</button>
    </section>

    <section id="stage" class="stage hidden">
      <canvas id="game-canvas"></canvas>
      <div id="hud" class="hud">
        <div class="hud-top">
          <div class="player-card">
            <div class="avatar"><img id="hud-avatar" alt="" /></div>
            <div class="pc-body">
              <div class="pc-name" id="hud-name">—</div>
              <div class="hp-bar"><i id="hud-hp-fill"></i></div>
              <div class="hp-text" id="hud-hp-text">۱۰۰</div>
            </div>
          </div>
          <div class="hud-top-right">
            <div class="coin-pill">${ICON.coin}<span id="hud-coins">۰</span></div>
            <button id="btn-menu" class="ic-btn" aria-label="منو">${ICON.menu}</button>
          </div>
        </div>

        <div class="map-wrap">
          <canvas id="minimap" width="264" height="264"></canvas>
          <div class="map-ring"></div>
          <span class="zone-label" id="zone-label">خانه</span>
        </div>

        <div id="prompt" class="prompt hidden">
          <button id="prompt-btn" class="prompt-btn">${ICON.search}<span id="prompt-text">جستجو</span></button>
        </div>

        <div class="weapon-card" id="weapon-card">
          <div class="wc-badge" id="wc-badge">P9</div>
          <div class="wc-body">
            <div class="wc-name" id="wc-name">پیسول</div>
            <div class="wc-meta">
              <div class="wc-dur"><i id="wc-dur-fill"></i></div>
              <span class="wc-ammo" id="wc-ammo">۱۲ / ۱۲</span>
            </div>
          </div>
        </div>

        <div id="joystick" class="joystick">
          <div class="joy-base" id="joy-base"><div class="joy-knob" id="joy-knob"></div></div>
        </div>

        <div class="actions">
          <button id="btn-fire" class="act fire" aria-label="شلیک">${ICON.target}</button>
          <div class="act-col">
            <button id="btn-reload" class="act small" aria-label="خشاب">${ICON.reload}</button>
            <button id="btn-bag" class="act small" aria-label="کوله">${ICON.bag}<span class="badge hidden" id="bag-badge">۰</span></button>
          </div>
        </div>

        <div id="toasts" class="toasts"></div>
      </div>

      <div id="modal-root" class="modal-root hidden">
        <div class="modal-backdrop" id="modal-backdrop"></div>
        <div class="modal" id="modal"></div>
      </div>
    </section>`;

    // screens bg images
    document.querySelectorAll('.menu-bg, .loading-bg').forEach((el) => {
      el.style.backgroundImage = `url(${this.sprites.loadingBg || ''})`;
    });
    // gender portraits use the real sprites
    const m = document.querySelector('.gender-art.male'), f = document.querySelector('.gender-art.female');
    if (m && this.sprites.hero_m) m.style.backgroundImage = `url(${this.sprites.hero_m})`;
    if (f && this.sprites.hero_f) f.style.backgroundImage = `url(${this.sprites.hero_f})`;
    const av = $('hud-avatar');
    if (av && this.sprites.hero_m) av.src = this.sprites.hero_m;
  }

  // ---------- screen switching ----------
  show(name) {
    this.screen = name;
    const map = { loading: 'screen-loading', menu: 'screen-menu', create: 'screen-create', cutscene: 'screen-cut', playing: 'stage' };
    for (const k in map) {
      const el = $(map[k]);
      if (el) el.classList.toggle('hidden', k !== name);
    }
  }

  setLoading(p, text) {
    const f = $('load-fill'); if (f) f.style.width = Math.round(p * 100) + '%';
    if (text && $('load-text')) $('load-text').textContent = text;
  }

  // ---------- joystick & input ----------
  bindInput() {
    const joy = $('joystick'), base = $('joy-base'), knob = $('joy-knob');
    let activeId = null, cx = 0, cy = 0, R = 52;
    const start = (e) => {
      if (activeId != null) return;
      activeId = e.pointerId;
      const rect = base.getBoundingClientRect();
      // place joystick base where available (static position)
      cx = rect.left + rect.width / 2; cy = rect.top + rect.height / 2; R = rect.width / 2 - 12;
      joy.classList.add('on');
      move(e);
    };
    const move = (e) => {
      if (e.pointerId !== activeId) return;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const nx = dx / R, nz = dy / R;
      this.input.move.x = nx; this.input.move.z = nz;
    };
    const end = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      knob.style.transform = 'translate(0px, 0px)';
      this.input.move.x = 0; this.input.move.z = 0;
      joy.classList.remove('on');
    };
    if (joy) {
      joy.addEventListener('pointerdown', (e) => { e.preventDefault(); start(e); joy.setPointerCapture?.(e.pointerId); });
      joy.addEventListener('pointermove', move);
      joy.addEventListener('pointerup', end);
      joy.addEventListener('pointercancel', end);
    }
    // fire button
    const fire = $('btn-fire');
    const setFire = (v) => (e) => { e.preventDefault(); if (this.game) this.game.input.fire = v; fire.classList.toggle('pressed', v); };
    fire.addEventListener('pointerdown', setFire(true));
    fire.addEventListener('pointerup', setFire(false));
    fire.addEventListener('pointercancel', setFire(false));
    fire.addEventListener('pointerleave', setFire(false));
    $('btn-reload').addEventListener('click', () => this.game?.reload());
    $('btn-bag').addEventListener('click', () => this.openInventory());
    $('prompt-btn').addEventListener('click', () => this.onInteractKey());
  }

  bindStageCanvas(canvas) {
    // desktop aim: mouse position over canvas
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (!this.game) return;
      this.game.input.pointer.active = true;
      this.game.input.pointer.x = e.clientX; this.game.input.pointer.y = e.clientY;
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      if (this.game) { this.game.input.fire = true; }
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') return;
      if (this.game) this.game.input.fire = false;
    });
  }

  onInteractKey() {
    const g = this.game;
    if (!g || this.screen !== 'playing') return;
    if (this.modal) return;
    const pr = g.prompt;
    if (!pr) return;
    if (pr.kind === 'loot') g.openContainer(pr.container);
    else if (pr.kind === 'rig') g.claimRig();
    else if (pr.kind === 'build') this.openMining();
  }

  // ---------- toasts ----------
  toast(msg) {
    const host = $('toasts');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    host.appendChild(el);
    while (host.children.length > 3) host.removeChild(host.firstChild);
    setTimeout(() => el.classList.add('out'), 2100);
    setTimeout(() => el.remove(), 2500);
  }

  // ---------- HUD ----------
  fmt(n) { return Number(n || 0).toLocaleString('fa-IR'); }

  updateHUD(game) {
    const st = game.state, c = this.cache;
    if (!this.hudBound) {
      this.hudBound = true;
      const av = $('hud-avatar');
      if (av && this.sprites[game.player.sprite]) av.src = this.sprites[game.player.sprite];
    }
    const hp = Math.max(0, Math.round(st.hp));
    if (c.hp !== hp) {
      c.hp = hp;
      $('hud-hp-fill').style.width = hp + '%';
      $('hud-hp-text').textContent = this.fmt(hp);
      $('hud-hp-fill').classList.toggle('low', hp <= 30);
    }
    if (c.name !== st.name) { c.name = st.name; $('hud-name').textContent = st.name; }
    if (c.coins !== st.coins) { c.coins = st.coins; $('hud-coins').textContent = this.fmt(st.coins); }
    // zone
    const p = game.player;
    let zone = 'بیرون';
    if (p.x > HOME.x0 && p.x < HOME.x1 && p.z > HOME.z0 && p.z < HOME.z1) zone = 'خانه';
    else if (inSafeZone(p.x, p.z)) zone = 'حیاط امن';
    else if (p.z > ROAD.z0 - 2 && p.z < ROAD.z1 + 2) zone = 'جادهٔ اصلی';
    if (c.zone !== zone) { c.zone = zone; $('zone-label').textContent = zone; }

    // weapon card
    const w = game.curWeapon();
    if (!w) {
      if (c.wkey !== 'none') {
        c.wkey = 'none';
        $('wc-name').textContent = 'بدون اسلحه';
        $('wc-badge').textContent = '—';
        $('wc-ammo').textContent = '—';
        $('wc-dur-fill').style.width = '0%';
        $('weapon-card').className = 'weapon-card';
      }
    } else {
      const def = getDef(w.key);
      const id = w.key + w.rarity + w.dur + w.mag + (game.reloading > 0 ? 'r' + Math.ceil(game.reloading * 10) : '');
      const wkey = id + '|' + st.cur;
      const rar = RARITY[w.rarity] || RARITY.common;
      const magMax = def.mag;
      if (c.wkey !== wkey) {
        c.wkey = wkey;
        $('wc-name').textContent = def.name;
        $('wc-badge').textContent = def.badge;
        $('wc-ammo').textContent = this.fmt(w.mag) + ' / ' + this.fmt(magMax);
        $('wc-dur-fill').style.width = Math.max(0, (w.dur / w.maxDur) * 100) + '%';
        $('wc-dur-fill').style.background = w.dur / w.maxDur < 0.25 ? '#d2513f' : rar.color;
        $('wc-badge').style.borderColor = rar.color;
        $('wc-badge').style.color = rar.color;
        const card = $('weapon-card');
        card.className = 'weapon-card' + (game.reloading > 0 ? ' reloading' : '') + (w.mag === 0 ? ' empty' : '');
      }
    }
    // reload ring on fire button
    const fire = $('btn-fire');
    const rel = game.reloading > 0 ? Math.round((1 - game.reloading / game.reloadTotal) * 100) : 0;
    if (c.rel !== rel) { c.rel = rel; fire.style.setProperty('--rel', rel + '%'); fire.classList.toggle('reloading', rel > 0); }

    // prompt
    const pr = game.prompt;
    const ptxt = pr ? pr.label : null;
    if (c.prompt !== ptxt) {
      c.prompt = ptxt;
      const el = $('prompt');
      el.classList.toggle('hidden', !pr);
      if (pr) {
        $('prompt-text').textContent = pr.kind === 'loot' ? 'جستجوی ' + CONTAINER_INFO[pr.container.type].label : pr.label;
        el.dataset.kind = pr.kind;
      }
    }
    // bag badge
    const cnt = st.inv.reduce((a, i) => a + i.n, 0);
    if (c.bag !== cnt) {
      c.bag = cnt;
      const b = $('bag-badge');
      b.textContent = this.fmt(cnt);
      b.classList.toggle('hidden', cnt === 0);
    }
    // minimap (throttle)
    c.mapT = (c.mapT || 0) + 1;
    if (c.mapT % 3 === 0) this.drawMinimap(game);
  }

  drawMinimap(game) {
    const cv = $('minimap'); if (!cv) return;
    const g = cv.getContext('2d');
    const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2;
    const sc = (W / 2 - 6) / (WORLD_RADIUS + 4);
    g.clearRect(0, 0, W, H);
    g.save();
    g.beginPath(); g.arc(cx, cy, W / 2 - 2, 0, 7); g.clip();
    g.fillStyle = '#12130f'; g.fillRect(0, 0, W, H);
    // yard + road
    g.fillStyle = '#1d1a14';
    g.fillRect(cx + YARD.x0 * sc, cy + HOME.z0 * sc, (YARD.x1 - YARD.x0) * sc, (YARD.z1 - HOME.z0) * sc);
    g.strokeStyle = '#3c3a33'; g.lineWidth = 9 * sc;
    g.beginPath(); g.moveTo(0, cy + ((ROAD.z0 + ROAD.z1) / 2) * sc); g.lineTo(W, cy + ((ROAD.z0 + ROAD.z1) / 2) * sc); g.stroke();
    // buildings
    for (const b of game.world.buildings) {
      g.fillStyle = b.id === 'home' ? '#6b5a3e' : '#3f3529';
      g.fillRect(cx + b.x0 * sc, cy + b.z0 * sc, (b.x1 - b.x0) * sc, (b.z1 - b.z0) * sc);
      g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 1;
      g.strokeRect(cx + b.x0 * sc, cy + b.z0 * sc, (b.x1 - b.x0) * sc, (b.z1 - b.z0) * sc);
    }
    // containers
    for (const c of game.world.containers) {
      const x = cx + c.x * sc, y = cy + c.z * sc;
      g.fillStyle = c.searched ? 'rgba(120,115,100,0.35)' : (c.type === 'military' || c.type === 'special' ? '#ffb347' : '#d9cf8f');
      g.beginPath(); g.arc(x, y, c.searched ? 1.6 : 2.6, 0, 7); g.fill();
    }
    // enemies
    for (const e of game.enemies) {
      if (e.dead) continue;
      g.fillStyle = e.aggro ? '#ff3b2f' : '#a8342b';
      g.beginPath(); g.arc(cx + e.x * sc, cy + e.z * sc, e.aggro ? 3.4 : 2.6, 0, 7); g.fill();
    }
    // player arrow
    const p = game.player;
    const px = cx + p.x * sc, py = cy + p.z * sc;
    const ang = Math.atan2(p.facing.z, p.facing.x);
    g.save(); g.translate(px, py); g.rotate(ang + Math.PI / 2);
    g.fillStyle = '#7be08f'; g.strokeStyle = '#07140a'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -9); g.lineTo(6.4, 7); g.lineTo(0, 3.4); g.lineTo(-6.4, 7); g.closePath();
    g.fill(); g.stroke();
    g.restore();
    g.restore();
  }

  // ---------- modals ----------
  openModal(html, cls) {
    this.modal = html;
    this.modalKind = cls || 'generic';
    const root = $('modal-root'), m = $('modal');
    m.className = 'modal ' + (cls || '');
    m.innerHTML = html;
    root.classList.remove('hidden');
  }

  closeModal() {
    this.modal = null;
    this.modalKind = null;
    this.lootContainer = null;
    $('modal-root').classList.add('hidden');
    $('modal').innerHTML = '';
  }

  // loot card
  openLoot(c) {
    this.lootContainer = c;
    this.renderLoot();
  }

  renderLoot() {
    const c = this.lootContainer;
    if (!c) { this.closeModal(); return; }
    const info = CONTAINER_INFO[c.type];
    const items = c.items || [];
    const rows = items.map((e) => {
      const def = getDef(e.key) || { name: e.key, badge: '?' };
      const rar = RARITY[e.rarity] || RARITY.common;
      const isW = isWeaponKey(e.key);
      const sub = isW ? `${rar.fa} · دوام ${e.dur}/${e.maxDur}` : `${rar.fa}${e.n > 1 ? ' · ×' + this.fmt(e.n) : ''}`;
      return `<button class="loot-row" data-uid="${e.uid}" style="--rc:${rar.color}">
        <span class="lr-badge">${def.badge || '?'}</span>
        <span class="lr-main"><b>${def.name}</b><small>${sub}</small></span>
        <span class="lr-take">برداشتن</span>
      </button>`;
    }).join('');
    const html = `
      <div class="modal-head">
        <div><p class="eyebrow">${info.label}</p><h3>${items.length ? 'آیتم‌های پیدا شده' : 'خالی است'}</h3></div>
        <button class="ic-btn" data-close>${ICON.close}</button>
      </div>
      <div class="loot-list">${rows || '<p class="empty-note">چیزی برای برداشتن نیست.</p>'}</div>
      ${items.length ? `<div class="modal-foot"><button class="btn primary" data-take-all>برداشتن همه</button></div>` : ''}`;
    this.openModal(html, 'loot');
    const m = $('modal');
    m.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    m.querySelectorAll('.loot-row').forEach((el) => el.addEventListener('click', () => {
      const uid = el.dataset.uid;
      const e = (this.lootContainer?.items || []).find((x) => x.uid === uid);
      if (e) this.game.takeLoot(e, false);
    }));
    m.querySelector('[data-take-all]')?.addEventListener('click', () => this.game.takeLoot(null, true));
  }

  refreshLoot() {
    if (this.lootContainer) this.renderLoot();
  }

  // inventory
  openInventory() {
    if (!this.game) return;
    this.renderInventory();
  }

  refreshInventory() {
    if (this.modalKind === 'inv') this.renderInventory();
  }

  renderInventory() {
    const st = this.game.state;
    this.modalKind = 'inv';
    const wRows = st.weapons.map((w, i) => {
      const def = getDef(w.key), rar = RARITY[w.rarity] || RARITY.common;
      const eq = i === st.cur;
      return `<button class="inv-row ${eq ? 'eq' : ''}" data-weapon="${i}" style="--rc:${rar.color}">
        <span class="lr-badge">${def.badge}</span>
        <span class="lr-main"><b>${def.name}</b><small>${rar.fa} · خشاب ${this.fmt(w.mag)}/${this.fmt(def.mag)} · دوام ${this.fmt(w.dur)}/${this.fmt(w.maxDur)}</small></span>
        <span class="lr-take">${eq ? 'در دست' : 'انتخاب'}</span>
      </button>`;
    }).join('');
    const iRows = st.inv.map((it, i) => {
      const def = getDef(it.key) || { name: it.key, badge: '?' };
      const rar = RARITY[it.rarity] || RARITY.common;
      const extra = def.hash ? ` · قدرت ماین ${def.hash}` : (def.type === 'component' ? ' · قطعهٔ ماینر' : '');
      const canUse = !!def.heal;
      return `<div class="inv-row static" style="--rc:${rar.color}">
        <span class="lr-badge">${def.badge || '?'}</span>
        <span class="lr-main"><b>${def.name}${it.n > 1 ? ' ×' + this.fmt(it.n) : ''}</b><small>${rar.fa}${extra}</small></span>
        ${canUse ? `<button class="lr-take use" data-use="${i}">مصرف</button>` : ''}
      </div>`;
    }).join('');
    const html = `
      <div class="modal-head">
        <div><p class="eyebrow">کوله‌پشتی ${st.name}</p><h3>وسایل شما</h3></div>
        <button class="ic-btn" data-close>${ICON.close}</button>
      </div>
      <div class="inv-coins">${ICON.coin}<b>${this.fmt(st.coins)}</b><span>سکه</span></div>
      <p class="sec-label">اسلحه‌ها</p>
      <div class="loot-list">${wRows || '<p class="empty-note">اسلحه‌ای ندارید.</p>'}</div>
      <p class="sec-label">آیتم‌ها</p>
      <div class="loot-list">${iRows || '<p class="empty-note">کوله خالی است. جعبه‌ها و جسدها را جستجو کنید.</p>'}</div>`;
    this.openModal(html, 'inv');
    const m = $('modal');
    m.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    m.querySelectorAll('[data-weapon]').forEach((el) => el.addEventListener('click', () => {
      this.game.state.cur = Number(el.dataset.weapon);
      this.game.reloading = 0;
      this.renderInventory();
    }));
    m.querySelectorAll('[data-use]').forEach((el) => el.addEventListener('click', () => {
      this.game.useItem(Number(el.dataset.use));
      this.renderInventory();
    }));
  }

  // mining rig
  openMining() {
    this.renderMining();
  }

  renderMining() {
    const g = this.game, st = g.state;
    this.modalKind = 'mine';
    const r = st.rig;
    const parts = RIG_PARTS.filter((k) => k !== 'gpu');
    const partRows = parts.map((k) => {
      const have = g.countItem(k);
      const ok = have > 0;
      return `<div class="req-row ${ok ? 'ok' : 'no'}"><span class="req-dot"></span><b>${ITEMS[k].name}</b><span class="req-n">${ok ? 'موجود' : 'ندارید'}</span></div>`;
    }).join('');
    const gpuKeys = ['gpu_c', 'gpu_u', 'gpu_r', 'gpu_e', 'gpu_l'];
    const gpuRows = gpuKeys.map((k) => {
      const n = g.countItem(k);
      const rar = RARITY[ITEMS[k].rarity];
      return `<button class="gpu-row ${this.selGpu === k ? 'sel' : ''} ${n ? '' : 'none'}" data-gpu="${k}" style="--rc:${rar.color}" ${n ? '' : 'disabled'}>
        <span class="lr-badge">${ITEMS[k].badge}</span>
        <span class="lr-main"><b>${ITEMS[k].name}</b><small>${rar.fa} · قدرت ${ITEMS[k].hash} · ${this.fmt(Math.round(ITEMS[k].hash * 360))} سکه در ساعت</small></span>
        <span class="lr-take">${n ? '×' + this.fmt(n) : 'ندارید'}</span>
      </button>`;
    }).join('');
    const pending = Math.floor(g.rigPendingRaw());
    let html;
    if (r.built) {
      const gdef = ITEMS[r.gpu];
      const rate = Math.round(g.rigRate() * 3600);
      html = `
      <div class="modal-head"><div><p class="eyebrow">دستگاه ماین</p><h3>${gdef ? gdef.name : 'فعال'}</h3></div><button class="ic-btn" data-close>${ICON.close}</button></div>
      <div class="mine-stats">
        <div><small>تولید</small><b>${this.fmt(rate)}</b><span>سکه / ساعت</span></div>
        <div><small>آمادهٔ دریافت</small><b id="mine-pending">${this.fmt(pending)}</b><span>سکه</span></div>
      </div>
      <p class="mine-note">دستگاه تا ۸ ساعت در غیاب شما هم کار می‌کند.</p>
      <div class="modal-foot"><button class="btn primary" data-claim ${pending < 1 ? 'disabled' : ''}>دریافت سکه‌ها</button></div>`;
    } else {
      if (!this.selGpu || g.countItem(this.selGpu) < 1) {
        this.selGpu = gpuKeys.find((k) => g.countItem(k) > 0) || null;
      }
      const ready = parts.every((k) => g.countItem(k) > 0) && this.selGpu;
      html = `
      <div class="modal-head"><div><p class="eyebrow">کارگاه خانگی</p><h3>ساخت دستگاه ماین</h3></div><button class="ic-btn" data-close>${ICON.close}</button></div>
      <p class="sec-label">قطعات لازم</p>
      <div class="req-list">${partRows}</div>
      <p class="sec-label">کارت گرافیک</p>
      <div class="loot-list">${gpuRows}</div>
      <div class="modal-foot"><button class="btn primary" data-build ${ready ? '' : 'disabled'}>ساخت دستگاه</button></div>`;
    }
    this.openModal(html, 'mine');
    const m = $('modal');
    m.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    m.querySelector('[data-claim]')?.addEventListener('click', () => { this.game.claimRig(); this.renderMining(); });
    m.querySelectorAll('[data-gpu]').forEach((el) => el.addEventListener('click', () => { this.selGpu = el.dataset.gpu; this.renderMining(); }));
    m.querySelector('[data-build]')?.addEventListener('click', () => {
      if (this.game.buildRig(this.selGpu)) { this.renderMining(); }
      else this.renderMining();
    });
  }

  // shop (stub for future IAP)
  openShop() {
    this.modalKind = 'shop';
    const rows = SHOP_PACKS.map((pk) => `<div class="shop-row">
      <span class="lr-badge">${pk.badge}</span>
      <span class="lr-main"><b>${pk.name}</b><small>${pk.desc}</small></span>
      <button class="lr-take" data-buy="${pk.id}">${pk.price}</button>
    </div>`).join('');
    const html = `
      <div class="modal-head"><div><p class="eyebrow">فروشگاه</p><h3>بسته‌های ویژه</h3></div><button class="ic-btn" data-close>${ICON.close}</button></div>
      <div class="loot-list">${rows}</div>
      <p class="mine-note">خرید درون‌برنامه‌ای هنوز فعال نشده است و در به‌روزرسانی بعدی اضافه می‌شود.</p>`;
    this.openModal(html, 'shop');
    const m = $('modal');
    m.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    m.querySelectorAll('[data-buy]').forEach((el) => el.addEventListener('click', () => { this.closeModal(); this.toast('فروشگاه در نسخهٔ بعدی فعال می‌شود'); }));
  }

  // pause menu
  openPause() {
    this.modalKind = 'pause';
    const html = `
      <div class="modal-head"><div><p class="eyebrow">توقف</p><h3>بازی متوقف شد</h3></div><button class="ic-btn" data-close>${ICON.close}</button></div>
      <div class="pause-btns">
        <button class="btn primary" data-close>ادامهٔ بازی</button>
        <button class="btn" id="pause-save">ذخیره و بازگشت به منو</button>
        <button class="btn ghost" id="pause-shop">فروشگاه</button>
        <button class="btn ghost" id="pause-online">بازی آنلاین (به‌زودی)</button>
      </div>
      <p class="mine-note">بازی هر چند ثانیه به‌طور خودکار ذخیره می‌شود.</p>`;
    this.openModal(html, 'pause');
    const m = $('modal');
    m.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', () => this.closeModal()));
    m.querySelector('#pause-save').addEventListener('click', () => { this.game.save(); this.closeModal(); this.onExitToMenu?.(); });
    m.querySelector('#pause-shop').addEventListener('click', () => this.openShop());
    m.querySelector('#pause-online').addEventListener('click', () => this.toast('بازی آنلاین در به‌روزرسانی بعدی اضافه می‌شود'));
  }

  showDeath() {
    this.modalKind = 'death';
    const html = `
      <div class="death-inner">
        <p class="eyebrow">پایان راه</p>
        <h3>شما از پا درآمدید</h3>
        <p class="mine-note">در خانهٔ امن دوباره به پا می‌شوید. وسایل شما محفوظ است.</p>
        <button class="btn primary" id="death-respawn">برخاستن دوباره</button>
      </div>`;
    this.openModal(html, 'death');
    $('modal').querySelector('#death-respawn').addEventListener('click', () => {
      this.closeModal();
      this.game.respawn();
    });
  }
}

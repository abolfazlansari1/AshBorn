// Ash Born — DOM interface: screens, HUD, joystick, modals, loot cards, minimap
import { RARITY, RARITY_ORDER, getDef, isWeaponKey, weaponIdOf, ITEMS, WEAPONS, RIG_PARTS } from './items.js';

const $ = (id) => document.getElementById(id);

const STORE_KEY = 'ashborn_save_v1';

export const SHOP_PACKS = [
  { id: 'coins_500', name: 'بستهٔ ۵۰۰ سکه', desc: 'برای شروع ماینر و خریدهای بعدی', price: '۴۹٬۰۰۰ تومان' },
  { id: 'starter_kit', name: 'بستهٔ شروع', desc: 'کیس، مادربورد، منبع تغذیه و مانیتور', price: '۷۹٬۰۰۰ تومان' },
  { id: 'case_gpu', name: 'کیس کارت گرافیک', desc: 'شانس دریافت کارت گرافیک نادر یا بهتر', price: '۹۹٬۰۰۰ تومان' },
];

// In-app purchase hook. Online payment is not connected in this version.
// Later: send pack.id to the store (Google Play Billing / web payment) and grant items on success.
export function iapPurchase(packId) {
  return { ok: false, reason: 'coming_soon', packId };
}

export class UI {
  constructor() {
    this.app = $('app');
    this.modal = null;
    this.deathOpen = false;
    this.paused = false;
    this.mode = null;
    this.game = null;
    this.persistCb = null;
    this.el = {};
    this.build();
    this.bind();
    this.modalOpen = false;
    this.miningTimer = null;
  }

  get blockingInput() { return this.modalOpen || this.deathOpen || this.paused; }

  build() {
    this.app.innerHTML = `
      <div id="stage"></div>
      <div id="vignette"></div>
      <div id="hurt"></div>

      <section id="loading" class="screen show">
        <div class="bg" style="background-image:url('./loading.svg')"></div>
        <div class="load-content">
          <div class="logo">ASH<span>BORN</span></div>
          <div class="tag">برخاسته از خاکستر</div>
          <div class="loadbar"><i id="loadfill"></i></div>
          <div class="loadtext" id="loadtext">در حال آماده‌سازی دنیا…</div>
        </div>
      </section>

      <section id="menu" class="screen">
        <div class="bg" style="background-image:url('./loading.svg')"></div>
        <div class="menu-content">
          <div class="logo small">ASH<span>BORN</span></div>
          <div class="tag">برخاسته از خاکستر</div>
          <div class="menu-btns">
            <button class="btn primary hidden" id="btnContinue">ادامهٔ بازی</button>
            <button class="btn primary" id="btnNew">شروع بازی جدید</button>
            <button class="btn" id="btnShopMenu">فروشگاه <em>به‌زودی</em></button>
            <button class="btn" id="btnOnlineMenu">بازی آنلاین <em>به‌زودی</em></button>
          </div>
          <div class="menu-foot">نسخهٔ ۱٫۰ — بتای موبایل<br/>دوربین از بالا • بقا، غنیمت و ماینینگ</div>
        </div>
      </section>

      <section id="create" class="screen">
        <div class="bg dark"></div>
        <div class="create-content">
          <h2>بازمانده‌ات را بساز</h2>
          <p class="hint">جنسیت و نامت را انتخاب کن.</p>
          <div class="gender-cards">
            <button class="gender-card selected" data-gender="male">
              <div class="portrait male"></div>
              <div class="gc-name">مرد</div>
            </button>
            <button class="gender-card" data-gender="female">
              <div class="portrait female"></div>
              <div class="gc-name">زن</div>
            </button>
          </div>
          <label class="name-label">نام بازمانده</label>
          <input id="nameInput" type="text" maxlength="14" placeholder="مثلاً آرش" autocomplete="off" />
          <div class="create-actions">
            <button class="btn" id="btnCreateBack">بازگشت</button>
            <button class="btn primary" id="btnCreateStart">شروع داستان</button>
          </div>
        </div>
      </section>

      <section id="cutscene" class="hidden">
        <div class="bar top"></div>
        <div class="bar bottom"></div>
        <div id="subtitle"></div>
        <button id="skipBtn">رد کردن ◀</button>
      </section>

      <div id="hud" class="hidden">
        <div class="topbar">
          <div class="hp-wrap">
            <div class="hp-top"><span class="hp-ico">✚</span><span id="hpNum">100</span><span class="hp-max">/ 100</span></div>
            <div class="hp-bar"><i id="hpFill"></i></div>
          </div>
          <div class="loc">
            <div id="clock">روز ۱ — ۱۸:۳۰</div>
            <div id="locSub">خانهٔ امن</div>
          </div>
          <button class="icon-btn" id="pauseBtn" aria-label="توقف">❚❚</button>
        </div>
        <div class="right-col">
          <div class="coin-pill"><span class="coin-ico">●</span><span id="coinNum">0</span><small>سکه</small></div>
          <canvas id="minimap" width="126" height="126"></canvas>
          <div class="weapon-card r-common" id="weaponCard">
            <div class="w-badge" id="wBadge">P9</div>
            <div class="w-info">
              <div class="w-name" id="wName">پیسول</div>
              <div class="w-dur"><i id="wDur"></i></div>
              <div class="w-ammo"><span id="wAmmo">12</span><span class="inf">∞</span><span class="rl hidden" id="wReload">در حال خشاب‌گذاری…</span></div>
            </div>
          </div>
          <button class="pill-btn" id="invBtn">کوله‌پشتی <b id="invCount">0</b></button>
        </div>
        <div id="threat" class="hidden">⚠ <span id="threatNum">0</span> دشمن نزدیک</div>
        <div id="joyZone"></div>
        <div id="joystick" class="idle"><div id="joyKnob"></div></div>
        <div class="actions">
          <button id="btnReload" class="abtn small"><span>خشاب</span></button>
          <button id="btnInteract" class="abtn interact"><span id="interactLabel">تعامل</span></button>
          <button id="btnFire" class="abtn fire"><span>شلیک</span></button>
        </div>
      </div>

      <div id="modal" class="hidden"><div class="modal-box"><button id="modalClose">✕</button><div id="modalBody"></div></div></div>
      <div id="death" class="hidden">
        <div class="death-box">
          <div class="death-title">خاکستر شدی</div>
          <div class="death-sub" id="deathSub">۱۰٪ سکه‌هایت از دست رفت.</div>
          <button class="btn primary" id="btnRespawn">بیدار شدن در خانه</button>
        </div>
      </div>
      <div id="toasts"></div>
      <div id="fade"></div>
    `;
    for (const id of ['stage', 'vignette', 'hurt', 'loading', 'menu', 'create', 'cutscene', 'subtitle', 'skipBtn', 'hud',
      'hpNum', 'hpFill', 'clock', 'locSub', 'pauseBtn', 'coinNum', 'minimap', 'weaponCard', 'wBadge', 'wName', 'wDur', 'wAmmo',
      'wReload', 'invBtn', 'invCount', 'threat', 'threatNum', 'joyZone', 'joystick', 'joyKnob', 'btnReload', 'btnInteract',
      'interactLabel', 'btnFire', 'modal', 'modalClose', 'modalBody', 'death', 'deathSub', 'btnRespawn', 'toasts', 'fade',
      'btnContinue', 'btnNew', 'btnShopMenu', 'btnOnlineMenu', 'btnCreateBack', 'btnCreateStart', 'nameInput', 'loadfill',
      'loadtext', 'deathTitle']) {
      this.el[id] = $(id);
    }
    this.ctx = this.el.minimap.getContext('2d');
  }

  bind() {
    // joystick
    const zone = this.el.joyZone;
    const joy = this.el.joystick;
    const knob = this.el.joyKnob;
    const R = 46;
    let joyId = null, bx = 0, by = 0;
    const setFromEvent = (e) => {
      let dx = e.clientX - bx, dy = e.clientY - by;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.game.input.x = dx / R;
      this.game.input.y = -dy / R;
    };
    zone.addEventListener('pointerdown', (e) => {
      if (!this.game || this.blockingInput) return;
      e.preventDefault();
      joyId = e.pointerId;
      bx = e.clientX; by = e.clientY;
      joy.classList.remove('idle');
      joy.style.left = bx + 'px';
      joy.style.top = by + 'px';
      joy.style.bottom = 'auto';
      setFromEvent(e);
      zone.setPointerCapture(e.pointerId);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyId || !this.game) return;
      setFromEvent(e);
    });
    const endJoy = (e) => {
      if (e.pointerId !== joyId) return;
      joyId = null;
      knob.style.transform = 'translate(0,0)';
      joy.classList.add('idle');
      joy.style.left = ''; joy.style.top = ''; joy.style.bottom = '';
      if (this.game) { this.game.input.x = 0; this.game.input.y = 0; }
    };
    zone.addEventListener('pointerup', endJoy);
    zone.addEventListener('pointercancel', endJoy);

    // fire hold
    const fire = this.el.btnFire;
    const setFire = (v) => { if (this.game) this.game.input.fire = v; fire.classList.toggle('down', v); };
    fire.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!this.blockingInput) setFire(true); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) fire.addEventListener(ev, () => setFire(false));

    // interact hold
    const inter = this.el.btnInteract;
    const setInter = (v) => { if (this.game) this.game.input.interact = v; inter.classList.toggle('down', v); };
    inter.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!this.blockingInput) setInter(true); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) inter.addEventListener(ev, () => setInter(false));

    this.el.btnReload.addEventListener('pointerdown', (e) => { e.preventDefault(); if (this.game && !this.blockingInput) this.game.startReload(); });
    this.el.invBtn.addEventListener('click', () => this.openInventory());
    this.el.pauseBtn.addEventListener('click', () => this.openPause());
    this.el.modalClose.addEventListener('click', () => this.closeModal());
    this.el.modal.addEventListener('pointerdown', (e) => { if (e.target === this.el.modal) this.closeModal(); });
    this.el.btnRespawn.addEventListener('click', () => { if (this.game) this.game.respawn(); });
    this.el.skipBtn.addEventListener('click', () => { if (this.onSkip) this.onSkip(); });

    // gender cards
    document.querySelectorAll('.gender-card').forEach((c) => {
      c.addEventListener('click', () => {
        document.querySelectorAll('.gender-card').forEach((x) => x.classList.remove('selected'));
        c.classList.add('selected');
        this.selectedGender = c.dataset.gender;
      });
    });
    // menu buttons are bound from main via ui.onX callbacks
    $('btnNew').addEventListener('click', () => this.goCreate());
    $('btnCreateBack').addEventListener('click', () => this.showScreen('menu'));
    $('btnCreateStart').addEventListener('click', () => {
      const name = (this.el.nameInput.value || '').trim() || (this.selectedGender === 'female' ? 'سارا' : 'آرش');
      if (this.onStartNew) this.onStartNew({ gender: this.selectedGender || 'male', name });
    });
    $('btnShopMenu').addEventListener('click', () => { this.showScreen('menu'); this.openShop(); });
    $('btnOnlineMenu').addEventListener('click', () => { this.showScreen('menu'); this.openOnline(); });
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        if (this.modalOpen) this.closeModal();
        else if (this.game && !this.deathOpen && this.el.hud.classList.contains('hidden') === false) this.openPause();
      }
    });
  }

  /* ------------------------------- screens ------------------------------- */
  showScreen(name) {
    for (const s of ['loading', 'menu', 'create']) this.el[s].classList.toggle('show', s === name);
  }
  setLoading(p, text) {
    this.el.loadfill.style.width = Math.round(p * 100) + '%';
    if (text) this.el.loadtext.textContent = text;
  }
  setContinueVisible(hasSave) { this.el.btnContinue.classList.toggle('hidden', !hasSave); }
  goCreate() {
    this.selectedGender = 'male';
    document.querySelectorAll('.gender-card').forEach((x) => x.classList.toggle('selected', x.dataset.gender === 'male'));
    this.el.nameInput.value = '';
    this.showScreen('create');
    setTimeout(() => { try { this.el.nameInput.focus(); } catch (e) { /* ignore */ } }, 120);
  }

  /* ------------------------------- cutscene overlay ------------------------------- */
  showCutscene(v) {
    this.el.cutscene.classList.toggle('hidden', !v);
    this.el.subtitle.textContent = '';
  }
  setSubtitle(text) { this.el.subtitle.textContent = text || ''; }
  setFade(v) { this.el.fade.style.opacity = String(v); }

  /* ------------------------------- HUD ------------------------------- */
  showHud(v) {
    this.el.hud.classList.toggle('hidden', !v);
    document.body.classList.toggle('playing', v);
  }
  updateHud(d) {
    const e = this.el;
    e.hpNum.textContent = d.hp;
    e.hpFill.style.width = Math.max(0, (d.hp / d.maxHp) * 100) + '%';
    e.hpFill.classList.toggle('low', d.hp < 35);
    e.clock.textContent = d.clock;
    e.locSub.textContent = d.inside ? 'خانهٔ امن' : (d.distanceFromHome < 28 ? `حیاط خانه — ${d.distanceFromHome} متر` : `منطقهٔ خطر — ${d.distanceFromHome} متر از خانه`);
    e.coinNum.textContent = d.coins;
    e.wName.textContent = d.weaponName;
    e.wBadge.textContent = d.weaponBadge;
    e.wDur.style.width = Math.round(d.durPct * 100) + '%';
    e.wDur.style.background = d.durPct < 0.25 ? '#c8503a' : d.durPct < 0.5 ? '#c7a04a' : '#7ea58a';
    e.wAmmo.textContent = d.weaponBadge === 'H2H' ? '—' : `${d.mag} / ${d.magSize}`;
    e.wReload.classList.toggle('hidden', !(d.reloading > 0));
    e.wReload.textContent = d.reloading > 0 ? `⟳ ${Math.round(d.reloading * 100)}٪` : '';
    const cardBox = e.weaponCard;
    cardBox.classList.toggle('reloading', d.reloading > 0);
    e.weaponCard.className = 'weapon-card r-' + d.rarity + (d.reloading > 0 ? ' reloading' : '');
    e.invCount.textContent = d.invCount;
    e.threat.classList.toggle('hidden', !(d.threat > 0));
    if (d.threat > 0) e.threatNum.textContent = d.threat;
    // interact prompt
    e.btnInteract.classList.toggle('hidden', !d.prompt);
    e.interactLabel.textContent = d.prompt || '';
    e.btnInteract.style.setProperty('--p', Math.round(d.promptProgress * 360) + 'deg');
    e.btnInteract.classList.toggle('holding', d.promptProgress > 0);
  }
  hurtFlash() {
    const h = this.el.hurt;
    h.classList.remove('flash');
    void h.offsetWidth;
    h.classList.add('flash');
  }
  toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    this.el.toasts.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2400);
    setTimeout(() => t.remove(), 2900);
  }

  /* ------------------------------- minimap ------------------------------- */
  drawMinimap(game) {
    const ctx = this.ctx;
    const S = 126, C = S / 2;
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath();
    ctx.arc(C, C, C - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(10,14,15,0.72)';
    ctx.fillRect(0, 0, S, S);
    const range = 58;
    const scale = (C - 6) / range;
    const px = game.pos.x, pz = game.pos.z;
    const toMap = (x, z) => ({ x: C + (x - px) * scale, y: C + (z - pz) * scale });
    // roads (light strips)
    ctx.fillStyle = 'rgba(120,105,85,0.22)';
    let r = toMap(0, 30);
    ctx.fillRect(0, r.y - 4 * scale, S, 8 * scale);
    r = toMap(0, 80);
    ctx.fillRect(r.x - 3.5 * scale, r.y, 7 * scale, 55 * scale);
    r = toMap(0, -45);
    ctx.fillRect(r.x - 3 * scale, r.y, 6 * scale, 45 * scale);
    // home
    const h = toMap(0, 0);
    ctx.fillStyle = '#d99a4e';
    ctx.fillRect(h.x - 6 * scale, h.y - 5 * scale, 12 * scale, 10 * scale);
    ctx.strokeStyle = 'rgba(217,154,78,0.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect(h.x - 9 * scale, h.y - 5 * scale, 18 * scale, 24 * scale);
    // containers
    for (const c of game.world.containers) {
      if (c.searched) continue;
      const dx = c.x - px, dz = c.z - pz;
      if (Math.abs(dx) > range || Math.abs(dz) > range) continue;
      const m = toMap(c.x, c.z);
      ctx.fillStyle = c.type === 'military' ? '#e8c25a' : c.type === 'body' ? '#7e9bb0' : c.type === 'wreck' ? '#9a8a6a' : c.type === 'locker' ? '#a58a6a' : '#c58a4e';
      const s = c.type === 'military' ? 4 : 2.4;
      ctx.fillRect(m.x - s / 2, m.y - s / 2, s, s);
    }
    // enemies
    for (const en of game.enemies) {
      if (!en.alive) continue;
      const dx = en.pos.x - px, dz = en.pos.z - pz;
      if (Math.hypot(dx, dz) > range) continue;
      const m = toMap(en.pos.x, en.pos.z);
      ctx.fillStyle = en.type === 'raider' ? '#e0533a' : '#b0453a';
      ctx.beginPath();
      ctx.arc(m.x, m.y, en.type === 'raider' ? 3 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // player arrow
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(-game.rotY + Math.PI);
    ctx.fillStyle = '#e9e2d2';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.4, 5);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(-4.4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // home marker on the edge if far
    const hd = Math.hypot(px, pz);
    if (hd > range * 0.9) {
      const a = Math.atan2(pz, px);
      ctx.fillStyle = '#d99a4e';
      ctx.beginPath();
      ctx.arc(C + Math.cos(a) * (C - 12), C + Math.sin(a) * (C - 12), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // ring
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(C, C, C - 2, 0, Math.PI * 2);
    ctx.stroke();
    // north tick
    ctx.fillStyle = 'rgba(230,220,200,0.6)';
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', C, 12);
  }

  /* ------------------------------- modal system ------------------------------- */
  openModal(html, cls = '') {
    this.el.modalBody.innerHTML = html;
    this.el.modal.className = 'show ' + cls;
    this.modalOpen = true;
    this.modalCls = cls;
  }
  closeModal() {
    this.el.modal.className = 'hidden';
    this.el.modalOpen = false;
    this.modalOpen = false;
    this.modalCls = '';
    if (this.miningTimer) { clearInterval(this.miningTimer); this.miningTimer = null; }
    if (this.onModalClose) { const f = this.onModalClose; this.onModalClose = null; f(); }
  }
  refreshIfOpen() {
    if (!this.modalOpen) return;
    if (this.modalCls === 'inventory') this.openInventory();
    else if (this.modalCls === 'mining') this.openMining();
  }

  /* ------------------------------- inventory ------------------------------- */
  badge(e) {
    const def = getDef(e.key);
    return `<div class="badge r-${e.rarity}"><span>${def.badge}</span></div>`;
  }
  openInventory() {
    const g = this.game;
    if (!g) return;
    const inv = [...g.state.inv].sort((a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity));
    const rows = inv.map((e) => {
      const def = getDef(e.key);
      const r = RARITY[e.rarity];
      const weapon = isWeaponKey(e.key);
      const isGpu = e.key.startsWith('gpu_');
      const eq = g.equippedUid === e.uid;
      let action = '';
      if (weapon) action = eq ? `<span class="tag-eq">مجهز</span>` : `<button class="mini-btn" data-equip="${e.uid}">تجهیز</button>`;
      else if (def.type === 'food') action = `<button class="mini-btn" data-use="${e.uid}">استفاده</button><span class="qty">×${e.n || 1}</span>`;
      else action = `<span class="qty">×${e.n || 1}</span>`;
      const extra = weapon ? `<div class="row-sub">قدرت ${Math.round(def.dmg * (1 + (RARITY_ORDER.indexOf(e.rarity) * 0.1)))}${def.pellets > 1 ? ' × ' + def.pellets : ''} • دوام ${e.dur}/${e.maxDur}</div>` : (isGpu ? `<div class="row-sub">قدرت ماین ${def.hash} واحد در ثانیه</div>` : '');
      return `<div class="inv-row" style="--rc:${r.color}">
        ${this.badge(e)}
        <div class="row-main">
          <div class="row-title"><b>${def.name}</b><span class="rar">${r.fa}</span></div>
          <div class="row-desc">${def.desc}</div>${extra}
        </div>
        <div class="row-side">${action}</div>
      </div>`;
    }).join('') || '<div class="empty">کوله‌پشتی خالی است.</div>';
    this.openModal(`
      <h3 class="m-title">کوله‌پشتی <small>${g.state.inv.length} / 60</small></h3>
      <div class="m-sub">اشیا را برای تجهیز یا استفاده انتخاب کن. اسلحه‌ها بی‌نیاز از فشنگ‌اند ولی دوام دارند.</div>
      <div class="inv-list">${rows}</div>
    `, 'inventory');
    this.el.modalBody.querySelectorAll('[data-equip]').forEach((b) => b.addEventListener('click', () => { g.equip(Number(b.dataset.equip)); this.openInventory(); }));
    this.el.modalBody.querySelectorAll('[data-use]').forEach((b) => b.addEventListener('click', () => { g.useItem(Number(b.dataset.use)); this.openInventory(); }));
  }
  toggleInventory() { if (this.modalOpen) this.closeModal(); else this.openInventory(); }

  /* ------------------------------- mining panel ------------------------------- */
  openMining() {
    const g = this.game;
    if (!g) return;
    const rig = g.state.rig;
    if (!rig.built) {
      const m = g.rigMissing();
      const need = [
        ['case', 'کیس کامپیوتر', m.need.case],
        ['motherboard', 'مادربورد', m.need.motherboard],
        ['psu', 'منبع تغذیه', m.need.psu],
        ['monitor', 'مانیتور', m.need.monitor],
      ];
      const rows = need.map(([k, name, n]) => {
        const have = m.haveParts[k] || 0;
        return `<div class="req ${have >= n ? 'ok' : 'miss'}">${this.badge({ key: k, rarity: ITEMS[k].rarity })}<span>${name}</span><b>${have} / ${n}</b></div>`;
      }).join('');
      const gpus = g.state.inv.filter((e) => e.key.startsWith('gpu_'));
      const gpuHtml = gpus.length
        ? gpus.map((e) => {
          const def = ITEMS[e.key];
          const r = RARITY[e.rarity];
          return `<button class="gpu-pick r-${e.rarity}" style="--rc:${r.color}" data-gpu="${e.uid}">
            <span class="badge r-${e.rarity}"><span>GPU</span></span>
            <span class="gp-main"><b>${def.name}</b><small>${r.fa} • قدرت ${def.hash}</small></span>
          </button>`;
        }).join('')
        : '<div class="empty small">هیچ کارت گرافیکی نداری. توی جعبه‌ها، ماشین‌ها و محمولهٔ نظامی بگرد.</div>';
      const complete = gpus.length > 0 && m.haveParts.case >= 1 && m.haveParts.motherboard >= 1 && m.haveParts.psu >= 1 && m.haveParts.monitor >= 1;
      this.openModal(`
        <h3 class="m-title">میز کار — ساخت دستگاه ماین</h3>
        <div class="m-sub">برای ساخت ماینر این قطعات را از نقشه پیدا کن و به خانه بیاور.</div>
        <div class="req-list">${rows}</div>
        <div class="sec-title">انتخاب کارت گرافیک</div>
        <div class="gpu-list">${gpuHtml}</div>
        <div class="m-actions"><button class="btn primary" id="btnBuild" ${complete ? '' : 'disabled'}>ساخت ماینر</button></div>
      `, 'mining');
      let chosen = gpus.length ? gpus[0].uid : null;
      const mark = () => this.el.modalBody.querySelectorAll('[data-gpu]').forEach((b) => b.classList.toggle('sel', Number(b.dataset.gpu) === chosen));
      mark();
      this.el.modalBody.querySelectorAll('[data-gpu]').forEach((b) => b.addEventListener('click', () => { chosen = Number(b.dataset.gpu); mark(); }));
      const bb = $('btnBuild');
      if (bb) bb.addEventListener('click', () => {
        if (g.buildRig(chosen)) this.openMining();
      });
    } else {
      const def = ITEMS[rig.gpuKey];
      const r = RARITY[rig.gpuRarity];
      const pending = Math.floor(g.rigPending());
      this.openModal(`
        <h3 class="m-title">دستگاه ماین — فعال</h3>
        <div class="rig-card r-${rig.gpuRarity}" style="--rc:${r.color}">
          ${this.badge({ key: rig.gpuKey, rarity: rig.gpuRarity })}
          <div>
            <b>${def.name}</b>
            <small>${r.fa} • قدرت ماین ${def.hash}</small>
          </div>
        </div>
        <div class="rig-stats">
          <div><small>درآمد ساعتی</small><b>${g.rigHourly()} سکه</b></div>
          <div><small>سکهٔ آمادهٔ جمع‌آوری</small><b id="rigPendingNum">${pending}</b></div>
        </div>
        <div class="m-sub">تا ۸ ساعت حتی وقتی بازی بسته است، دستگاه سکه تولید می‌کند.</div>
        <div class="m-actions"><button class="btn primary" id="btnClaim">جمع‌آوری سکه‌ها</button></div>
      `, 'mining');
      $('btnClaim').addEventListener('click', () => { g.claimCoins(); this.openMining(); });
      if (this.miningTimer) clearInterval(this.miningTimer);
      this.miningTimer = setInterval(() => {
        if (!this.modalOpen || this.modalCls !== 'mining') { clearInterval(this.miningTimer); this.miningTimer = null; return; }
        const el = $('rigPendingNum');
        if (el) el.textContent = Math.floor(g.rigPending());
      }, 500);
    }
  }

  /* ------------------------------- loot cards ------------------------------- */
  cardHtml(e) {
    const def = getDef(e.key);
    const r = RARITY[e.rarity];
    const weapon = isWeaponKey(e.key);
    const isGpu = e.key.startsWith('gpu_');
    const stat = weapon
      ? `قدرت ${def.dmg}${def.pellets > 1 ? ' × ' + def.pellets : ''} • دوام ${def.maxDur}`
      : isGpu ? `قدرت ماین ${def.hash}` : (def.heal ? `درمان ${def.heal}+` : `تعداد ${e.n || 1}`);
    return `<div class="loot-card r-${e.rarity}" style="--rc:${r.color}">
      <div class="lc-rar">${r.fa}</div>
      <div class="lc-badge"><span>${def.badge}</span></div>
      <div class="lc-name">${def.name}</div>
      <div class="lc-stat">${stat}</div>
      <div class="lc-glow"></div>
    </div>`;
  }
  showLoot(loot, title) {
    const g = this.game;
    if (!g) return;
    const cards = loot.map((e, i) => `<div class="lc-wrap" style="animation-delay:${i * 90}ms">${this.cardHtml(e)}</div>`).join('');
    this.openModal(`
      <h3 class="m-title">${title || 'غنیمت پیدا شد'}</h3>
      <div class="m-sub">کارت‌ها را بردار و به کوله‌پشتی اضافه کن.</div>
      <div class="loot-row">${cards}</div>
      <div class="m-actions"><button class="btn primary" id="btnTakeAll">برداشتن همه</button></div>
    `, 'loot');
    $('btnTakeAll').addEventListener('click', () => {
      g.addLoot(loot);
      if (this.onLootTaken) this.onLootTaken();
      this.closeModal();
    });
  }

  /* ------------------------------- dialogs, shop, online, pause, death ------------------------------- */
  showDialog(speaker, line) {
    this.openModal(`
      <div class="dlg-speaker">${speaker}</div>
      <div class="dlg-line">${line}</div>
      <div class="m-actions"><button class="btn primary" id="btnDlgOk">باشه</button></div>
    `, 'dialog');
    $('btnDlgOk').addEventListener('click', () => this.closeModal());
  }
  openShop() {
    const packs = SHOP_PACKS.map((p) => `<div class="shop-row">
      <div><b>${p.name}</b><small>${p.desc}</small></div>
      <button class="mini-btn disabled" disabled>${p.price}<em>به‌زودی</em></button>
    </div>`).join('');
    this.openModal(`
      <h3 class="m-title">فروشگاه</h3>
      <div class="m-sub">خرید درون‌برنامه‌ای در نسخه‌های بعدی فعال می‌شود. این بخش فقط نمایشی است و پرداختی انجام نمی‌شود.</div>
      <div class="shop-list">${packs}</div>
      <div class="soon-note">اتصال درگاه پرداخت و Google Play Billing در به‌روزرسانی بعدی.</div>
    `, 'shop');
  }
  openOnline() {
    this.openModal(`
      <h3 class="m-title">بازی آنلاین</h3>
      <div class="m-sub">در حال ساخت است. در به‌روزرسانی‌های بعدی می‌توانی با دوستانت وارد نقشهٔ مشترک شوی، غنیمت جابه‌جا کنی و با هم مبارزه کنی.</div>
      <div class="soon-note">به‌زودی — سرور چندنفره هنوز فعال نیست.</div>
    `, 'online');
  }
  openPause() {
    const g = this.game;
    if (!g) return;
    const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (e) { return {}; } })();
    try { g.save(); } catch (e) { /* ignore */ }
    const hourStr = saved.savedAt ? new Date(saved.savedAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : '—';
    this.openModal(`
      <h3 class="m-title">توقف</h3>
      <div class="m-sub">بازمانده: ${g.profile.name} — ${g.profile.gender === 'female' ? 'زن' : 'مرد'}</div>
      <div class="pause-grid">
        <div><small>سکه‌ها</small><b>${g.state.coins}</b></div>
        <div><small>دشمنان شکست‌خورده</small><b>${g.state.kills || 0}</b></div>
        <div><small>درآمد ماینر (ساعتی)</small><b>${g.rigHourly()} سکه</b></div>
        <div><small>آخرین ذخیره</small><b>${hourStr}</b></div>
      </div>
      <div class="m-actions col">
        <button class="btn primary" id="btnResume">ادامهٔ بازی</button>
        <button class="btn" id="btnPauseShop">فروشگاه</button>
        <button class="btn" id="btnPauseExit">ذخیره و خروج به منو</button>
      </div>
    `, 'pause');
    $('btnResume').addEventListener('click', () => this.closeModal());
    $('btnPauseShop').addEventListener('click', () => this.openShop());
    $('btnPauseExit').addEventListener('click', () => { g.save(); this.closeModal(); if (this.onExitToMenu) this.onExitToMenu(); });
  }
  showDeath() {
    this.deathOpen = true;
    this.el.death.classList.remove('hidden');
  }
  hideDeath(penalty) {
    this.deathOpen = false;
    this.el.death.classList.add('hidden');
    if (penalty > 0) this.toast(`${penalty} سکه بابت بیدار شدن کم شد.`);
  }
  persist(state) {
    try { state.savedAt = Date.now(); localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore quota */ }
  }
  loadSave() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { return null; }
  }
  clearSave() { try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ } }
}

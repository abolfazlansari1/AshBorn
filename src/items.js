// Ash Born — item catalog, rarity system, weapons and loot tables

export const RARITY = {
  common: { id: 'common', fa: 'معمولی', color: '#9aa5a1' },
  uncommon: { id: 'uncommon', fa: 'کمیاب', color: '#63b36f' },
  rare: { id: 'rare', fa: 'نادر', color: '#4f97e6' },
  epic: { id: 'epic', fa: 'حماسی', color: '#b07cf2' },
  legendary: { id: 'legendary', fa: 'افسانه‌ای', color: '#ffb545' },
};
export const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const RARITY_WEIGHT = { common: 62, uncommon: 24, rare: 9.5, epic: 3.6, legendary: 0.9 };
const RARITY_MULT = { common: 1, uncommon: 1.12, rare: 1.28, epic: 1.45, legendary: 1.7 };

export const ITEMS = {
  scrap: { name: 'آهن‌پاره', badge: 'SC', type: 'material', rarity: 'common', desc: 'قطعات فلزی کهنه. برای ساخت‌وساز به کار می‌آید.' },
  cloth: { name: 'پارچه', badge: 'CL', type: 'material', rarity: 'common', desc: 'تکه پارچهٔ کهنه.' },
  wood: { name: 'چوب', badge: 'WD', type: 'material', rarity: 'common', desc: 'چوب خشک برای سوخت و تعمیر.' },
  tape: { name: 'چسب برق', badge: 'TP', type: 'material', rarity: 'common', desc: 'برای بستن سیم‌ها و تعمیر وسایل.' },
  wires: { name: 'سیم و کابل', badge: 'WR', type: 'material', rarity: 'uncommon', desc: 'سیم‌های مسی سالم.' },
  electronics: { name: 'قطعات الکترونیکی', badge: 'EL', type: 'material', rarity: 'uncommon', desc: 'خازن، مقاومت و بردهای کوچک.' },

  can: { name: 'کنسرو', badge: '🥫', type: 'food', rarity: 'common', heal: 18, desc: 'کنسرو تاریخ‌گدشته. ۱۸ واحد سلامتی.' },
  water: { name: 'بطری آب', badge: '💧', type: 'food', rarity: 'common', heal: 8, desc: 'کمی آب. ۸ واحد سلامتی.' },
  bandage: { name: 'باند زخم', badge: '🩹', type: 'food', rarity: 'common', heal: 25, desc: 'زخم را می‌بندد. ۲۵ واحد سلامتی.' },
  medkit: { name: 'جعبه کمک‌های اولیه', badge: '✚', type: 'food', rarity: 'uncommon', heal: 60, desc: 'درمان کامل‌تر. ۶۰ واحد سلامتی.' },

  // currency (never stored in the backpack; added to the coin balance)
  coin: { name: 'سکه', badge: '●', type: 'currency', rarity: 'common', desc: 'سکهٔ بازی. برای خریدهای بعدی.' },

  // mining rig parts
  case: { name: 'کیس کامپیوتر', badge: 'CASE', type: 'component', rarity: 'uncommon', desc: 'بدنهٔ برجی کامپیوتر. پایهٔ دستگاه ماین.' },
  motherboard: { name: 'مادربورد', badge: 'MB', type: 'component', rarity: 'rare', desc: 'برد اصلی برای اتصال قطعات.' },
  psu: { name: 'منبع تغذیه', badge: 'PSU', type: 'component', rarity: 'uncommon', desc: 'برق دستگاه ماین را تأمین می‌کند.' },
  cpu: { name: 'پردازنده', badge: 'CPU', type: 'component', rarity: 'uncommon', desc: 'قطعهٔ جانبی برای ماینر.' },
  ram: { name: 'رم', badge: 'RAM', type: 'component', rarity: 'uncommon', desc: 'حافظهٔ دستگاه.' },
  ssd: { name: 'حافظه اس‌اس‌دی', badge: 'SSD', type: 'component', rarity: 'rare', desc: 'قطعهٔ باارزش کامپیوتر.' },
  cooler: { name: 'فن و خنک‌کننده', badge: 'FAN', type: 'component', rarity: 'uncommon', desc: 'جلوی داغ شدن دستگاه را می‌گیرد.' },
  monitor: { name: 'مانیتور', badge: 'MON', type: 'component', rarity: 'rare', desc: 'صفحه‌نمایش برای کارت گرافیک.' },

  // Graphics cards: the rare collectible, common to legendary
  gpu_c: { name: 'کارت گرافیک ASH-20', badge: 'GPU', type: 'gpu', rarity: 'common', hash: 1, desc: 'ضعیف، ولی برای شروع ماین خوب است.' },
  gpu_u: { name: 'کارت گرافیک ASH-30', badge: 'GPU', type: 'gpu', rarity: 'uncommon', hash: 2, desc: 'یک پله بهتر. تولید سکه را بیشتر می‌کند.' },
  gpu_r: { name: 'کارت گرافیک ASH-40', badge: 'GPU', type: 'gpu', rarity: 'rare', hash: 4, desc: 'کارت گرافیک نادر با خنک‌کنندهٔ دوقلو.' },
  gpu_e: { name: 'کارت گرافیک ASH-50 Ti', badge: 'GPU', type: 'gpu', rarity: 'epic', hash: 7, desc: 'کارت حماسی. ماینر را داغ می‌کند!' },
  gpu_l: { name: 'کارت گرافیک ASH-90 Legend', badge: 'GPU', type: 'gpu', rarity: 'legendary', hash: 12, desc: 'افسانهٔ سرزمین سوخته. بالاترین قدرت ماین.' },
};
export const GPU_BY_RARITY = { common: 'gpu_c', uncommon: 'gpu_u', rare: 'gpu_r', epic: 'gpu_e', legendary: 'gpu_l' };

export const WEAPONS = {
  pistol: { name: 'پیسول ۹ میلی‌متری', badge: 'P9', dmg: 24, rpm: 220, mag: 12, reload: 1.35, spread: 0.04, pellets: 1, range: 22, durability: 120, rarity: 'common', desc: 'اسلحهٔ اولیه. سبک و قابل‌اعتماد.' },
  smg: { name: 'اس‌ام‌جی کبرا', badge: 'SMG', dmg: 14, rpm: 720, mag: 30, reload: 1.8, spread: 0.055, pellets: 1, range: 20, durability: 220, rarity: 'uncommon', desc: 'شلیک سریع و خشاب بزرگ.' },
  shotgun: { name: 'شاتگان راگه', badge: 'SG', dmg: 13, rpm: 72, mag: 6, reload: 2.2, spread: 0.13, pellets: 6, range: 14, durability: 100, rarity: 'rare', desc: 'شش ساچمه در هر شلیک. در فاصلهٔ نزدیک کشنده.' },
  rifle: { name: 'تفنگ تهاجمی AK-R', badge: 'AK', dmg: 30, rpm: 420, mag: 30, reload: 2.0, spread: 0.035, pellets: 1, range: 28, durability: 180, rarity: 'epic', desc: 'تعادل خوب بین دقت و قدرت.' },
  dmr: { name: 'تک‌تیرانداز وِکس', badge: 'DMR', dmg: 85, rpm: 60, mag: 5, reload: 2.4, spread: 0.008, pellets: 1, range: 36, durability: 80, rarity: 'legendary', desc: 'هر گلوله یک ضربهٔ سنگین.' },
};
export const WEAPON_BY_RARITY = { common: 'pistol', uncommon: 'smg', rare: 'shotgun', epic: 'rifle', legendary: 'dmr' };
export const RIG_PARTS = ['case', 'motherboard', 'psu', 'gpu', 'monitor'];

export const isWeaponKey = (key) => key.startsWith('weapon:');
export const weaponIdOf = (key) => key.slice(7);
export const getDef = (key) => (isWeaponKey(key) ? WEAPONS[weaponIdOf(key)] : ITEMS[key]);
export const itemName = (key) => getDef(key).name;

export function rollRarity(bias = 0) {
  const m = Math.pow(1.55, bias);
  const w = {};
  let total = 0;
  for (const r of RARITY_ORDER) {
    const v = r === 'common' ? RARITY_WEIGHT[r] / Math.pow(1.25, bias) : RARITY_WEIGHT[r] * m;
    w[r] = v;
    total += v;
  }
  let x = Math.random() * total;
  for (const r of RARITY_ORDER) {
    x -= w[r];
    if (x <= 0) return r;
  }
  return 'common';
}
export const rarityMult = (r) => RARITY_MULT[r] || 1;

const COMMON_TABLE = [
  ['scrap', 12], ['cloth', 10], ['wood', 10], ['tape', 7], ['can', 7], ['water', 7], ['bandage', 5],
  ['wires', 5], ['electronics', 4], ['cpu', 1.6], ['ram', 1.6], ['psu', 1.2], ['case', 0.9],
  ['motherboard', 0.7], ['monitor', 0.6], ['ssd', 0.5], ['cooler', 0.7],
];
const CONTAINER = {
  crate: { rolls: [1, 3], bias: 0, gpu: 0.035, weapon: 0.045, coins: 0.35 },
  toolbox: { rolls: [2, 3], bias: 0.6, gpu: 0.05, weapon: 0.05, coins: 0.4 },
  locker: { rolls: [1, 3], bias: 0.4, gpu: 0.04, weapon: 0.06, coins: 0.3 },
  body: { rolls: [1, 2], bias: -0.2, gpu: 0.02, weapon: 0.08, coins: 0.5 },
  wreck: { rolls: [1, 3], bias: 0.1, gpu: 0.03, weapon: 0.03, coins: 0.25 },
  military: { rolls: [2, 4], bias: 1.4, gpu: 0.14, weapon: 0.22, coins: 0.6 },
  special: { rolls: [2, 3], bias: 2.2, gpu: 0.5, weapon: 0.25, coins: 0.5 },
};

function pickWeighted(table) {
  let total = 0;
  for (const [, w] of table) total += w;
  let x = Math.random() * total;
  for (const [k, w] of table) {
    x -= w;
    if (x <= 0) return k;
  }
  return table[0][0];
}

export function makeMaterial(key, rarity, n = 1) {
  return { key, rarity, n };
}
export function makeWeapon(weaponId, rarity) {
  const w = WEAPONS[weaponId];
  return { key: 'weapon:' + weaponId, rarity, dur: w.durability, maxDur: w.durability };
}
export function makeGpu(rarity) {
  return { key: GPU_BY_RARITY[rarity], rarity };
}

export function rollLoot(type) {
  const cfg = CONTAINER[type] || CONTAINER.crate;
  const out = [];
  const rolls = cfg.rolls[0] + Math.floor(Math.random() * (cfg.rolls[1] - cfg.rolls[0] + 1));
  for (let i = 0; i < rolls; i++) {
    const key = pickWeighted(COMMON_TABLE);
    const rarity = rollRarity(cfg.bias);
    const n = 1 + Math.floor(Math.random() * (rarity === 'common' ? 3 : 2));
    out.push(makeMaterial(key, rarity, n));
  }
  if (Math.random() < cfg.gpu) {
    out.push(makeGpu(rollRarity(cfg.bias + 1.2)));
  }
  if (Math.random() < cfg.weapon) {
    const rarity = rollRarity(cfg.bias + 0.5);
    out.push(makeWeapon(WEAPON_BY_RARITY[rarity], rarity));
  }
  if (Math.random() < cfg.coins) {
    out.push({ key: 'coin', rarity: 'common', n: 8 + Math.floor(Math.random() * 45) });
  }
  return out;
}

export function entryLabel(e) {
  if (e.key === 'coin') return 'سکه';
  return getDef(e.key)?.name || e.key;
}

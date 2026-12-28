// Проверка баланса: node test/balance.js <раздел> [число боёв]. Разделы внизу файла, выводы в docs/BALANCE.md.
// Игру не меняет: пробные правки (PATCH=имя) подменяют значения только в памяти этого процесса.
require('../js/data.js'); require('../js/champs.js'); require('../js/logic.js');
const G = globalThis.G, B = G.Battle;
let seed = +(process.env.SEED || 1); // повторяемая случайность: тот же SEED даёт те же числа
Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const MAXC = 10, { pick, chance, clamp, rnd } = G, TYPES = Object.keys(G.WEAPONS), STATS = Object.keys(G.STATS);
const BUILDS = { боец: { str: 4, atk: 3, vit: 3, def: 1 }, ловкач: { atk: 3, agi: 3, str: 3, vit: 2 }, маг: { mag: 5, vit: 3, str: 1, atk: 1 }, шоумен: { cha: 3, str: 3, atk: 3, vit: 3 } };

// ---------- Пробные правки: PATCH=край,чары node test/balance.js curve ----------
const edit = (name, ...pairs) => { let src = B.prototype[name].toString(); for (let i = 0; i < pairs.length; i += 2) { if (!src.includes(pairs[i])) throw Error('в ' + name + ' нет: ' + pairs[i]); src = src.replace(pairs[i], pairs[i + 1]); } B.prototype[name] = eval('({' + src + '})')[name]; };
const wield = (h, t, type) => G.canWield(h, type, t), START = !process.env.SWORD; // герой сразу берёт начальное оружие своего класса, SWORD=1 оставляет всем меч
const PATCHES = {
  // Правки опора, чемпионы, копьё, чары и оружие по характеристикам вошли в игру с версии 1.3, здесь остались только невнедрённые
  'край': () => edit('knock', "if (this.city.edge && (", "if (this.city.edge && !(f.edgeCd > this.round) && (", "if (w === 1) this.cheer(18);", "f.edgeCd = this.round + 3; if (w === 1) this.cheer(18);"), // шипы ранят одного бойца не чаще раза в 3 хода
  'чемпионы': () => { G.CHAMP_BOOST = (process.env.LV || '0,2,8,4,0,8').split(',').map(Number); }, // другие прибавки чемпионам: LV=0,2,8,4,0,8
  'уровни': () => { G.REQ = (process.env.REQ || '1,1,4,7,10,13,16,19').split(',').map(Number); }, // другие уровни открытия брони: REQ=1,1,4,7,10,13,16,19 как в 1.3
  'запасной': () => { const o = G.canWield; G.canWield = (h, type, t, v) => o(h, type, t, v) || h.level >= 4 + 3 * t; }, // как в 1.3: оружие открывал ещё и уровень
  'пороги': () => { G.NEED = [0, 0].concat(process.env.NEED.split(',').map(Number)); }, // NEED=6,10,15,20,25,31
  'опыт': () => { const o = G.makeEnemy; G.makeEnemy = (h, d) => { const e = o(h, d); if (d === 2) e.xp = Math.round(e.xp / 1.5 * 1.15); return e; }; },
  'статы': () => { edit('hit', '40 * (x - y)', '65 * (x - y)'); edit('cheer', 'Math.min(0.8, this.f[0].stats.cha * 0.03)', 'Math.min(1.5, this.f[0].stats.cha * 0.06)'); },
  'кожа': () => { const o = G.derive; G.derive = (f) => { o(f); if (f.relics && f.relics.includes('iron')) f.maxAr = Math.round(f.maxAr * 1.2); return f; }; },
};
for (const p of (process.env.PATCH || '').split(',').filter(Boolean)) { if (!PATCHES[p]) throw Error('нет правки ' + p + ', есть: ' + Object.keys(PATCHES).join(', ')); PATCHES[p](); }

// ---------- Боты ----------
const save = (b) => { const f = b.f[0]; if (f.hp < f.maxHp * 0.35) { if (b.can(0, 'potion')) return 'potion'; if (b.can(0, 'heal')) return 'heal'; } };
const near = (b) => (b.can(0, 'fwd') && b.dist() > b.reach(0) ? 'fwd' : 'rest');
const danger = (b) => !b.has(1, 'sly') && !b.f[1].fx.stun && b.intent === 'power' && b.dist() <= b.range(1, 'power');
// Умелый: читает замах, ломает стойку, пинает к краю, уходит с опасных клеток, не повторяется
function skilled(b, read = true) {
  const c = (a) => b.can(0, a), f = b.f[0], e = b.f[1];
  if (c('ult')) return 'ult';
  const s = save(b); if (s) return s;
  if (e.guard && c('kick')) return 'kick';
  if (read && danger(b)) { if (c('guard')) return 'guard'; if (c('back')) return 'back'; }
  if (b.zones && b.zones.includes(f.pos) && c('back')) return 'back';
  if (b.city.edge && e.pos >= 10 - (b.city.ice ? 3 : 2) && !e.fx.hold && f.last !== 'kick' && c('kick')) return 'kick';
  for (const s of ['bolt', 'ice', 'fireball']) if (f.stats.mag > f.stats.str && f.last !== s && c(s)) return s;
  const o = ['normal', 'power', 'quick'].filter((a) => c(a) && a !== f.last); if (o.length) return pick(o);
  for (const a of ['normal', 'quick', 'jump', 'fwd']) if (c(a)) return a;
  return 'rest';
}
const random = (b) => b.decide(0);
const middle = (b) => (Math.random() < 0.5 ? skilled(b) : random(b)); // «средний»: половина ходов наугад
// Один приём: он, как только возможен. Рёв толпы и зелье разрешены всем одинаково
const only = (...as) => (b) => { if (b.can(0, 'ult')) return 'ult'; const s = save(b); if (s) return s; for (const a of as) if (b.can(0, a)) return a; return near(b); };
const BOTS = {
  'умелый': skilled, 'умелый, намерение не читает': (b) => skilled(b, false), 'средний': middle, 'случайный': random,
  'только «Быстрый»': only('quick'), 'только «Удар»': only('normal'), 'только «Мощный»': only('power'), 'только «Рывок»': only('jump', 'back', 'normal'),
  'только «Пинок»': only('kick'),
  'Стойка на замах, иначе «Удар»': (b) => (danger(b) && b.can(0, 'guard') && !b.can(0, 'ult') ? 'guard' : only('normal')(b)),
  'всегда «Стойка»': (b) => (b.can(0, 'ult') ? 'ult' : save(b) || (b.can(0, 'guard') ? 'guard' : 'rest')),
  'Дротики, отход, потом «Удар»': (b) => (b.can(0, 'ult') ? 'ult' : save(b) || (b.f[0].jav > 0 ? (b.can(0, 'jav') ? 'jav' : b.can(0, 'back') ? 'back' : 'normal') : only('normal')(b))),
  'Насмешки до «Рёва толпы»': only('taunt'), 'Насмешка и «Удар» по очереди': (b) => only(b.f[0].last === 'taunt' ? 'normal' : 'taunt', 'normal')(b),
  '«Удар» и «Быстрый» по очереди': (b) => only(b.f[0].last === 'normal' ? 'quick' : 'normal', 'normal')(b),
  '«Мощный» и «Удар» по очереди': (b) => only(b.f[0].last === 'power' ? 'normal' : 'power', 'normal')(b),
};
const SPELLBOTS = { 'только «Огненный шар»': only('fireball', 'normal'), 'только «Молния»': only('bolt', 'normal'), 'только «Ледяные оковы»': only('ice', 'normal'), 'все чары по кругу': (b) => only(...['bolt', 'ice', 'fireball'].filter((x) => x !== b.f[0].last), 'normal')(b) };

// ---------- Бой и кампания ----------
function fight(h, e, ai, log) {
  const b = new B(h, e, G.CITIES[h.city]); let t = 0;
  while (!b.over && t++ < 300) {
    if (!b.heroStunned()) { let a = ai(b); if (!b.can(0, a)) a = 'rest'; if (log) log(a, b); b.act(0, a); }
    if (!b.over) b.enemyTurn(); if (!b.over) b.endRound();
  }
  return { b, t, win: b.over === 'win', hp: b.f[0].hp / b.f[0].maxHp };
}
const spend = (h, bl) => { const ks = Object.keys(bl); while (h.points > 0) { const k = ks.sort((x, y) => h.stats[x] / bl[x] - h.stats[y] / bl[y])[0]; h.stats[k]++; h.points--; } };
const price = G.price;
// Покупки по настоящим ценам лавки: зелья, оружие, броня, чары, остаток в заточку и стихию
function shop(h, o, L) {
  const buy = (k, p) => { if (p > h.gold) return false; h.gold -= p; if (L) L[k] = (L[k] || 0) + p; return true; };
  const can = (t) => G.reqLevel(t) <= h.level;
  while (h.potions < 2 && buy('зелья', price(h, 20 + h.level * 6))) h.potions++;
  if (o.mage) for (const s of ['fireball', 'heal', 'ice', 'bolt']) if (!h.spells.includes(s) && G.SPELLS[s][4] <= h.level && buy('чары', price(h, 60 + G.SPELLS[s][4] * 45))) h.spells.push(s);
  // смена класса: берём чужое оружие, как только удар им станет сильнее нынешнего
  const pow = (w) => { const [a, b] = G.weaponDmg(w); return (a + b) * G.power({ stats: h.stats, weapon: w }); };
  if (h.weapon.type !== o.wt && o.swapped) { for (let t = 7; t >= 0; t--) { const w = { type: o.wt, tier: t, up: 0, el: null }; if (wield(h, t, o.wt) && pow(w) > pow(h.weapon) && buy('оружие', G.costW(h, t))) { h.weapon = w; break; } } }
  else if (!o.noWeapon && !(G.ARMS[h.weapon.v] || {}).set) for (let t = 7; t > h.weapon.tier; t--) if (wield(h, t, o.wt) && !(o.goal && t === 7 && G.SETS[o.goal[1]]) && buy('оружие', G.costW(h, t))) { h.weapon = { type: o.wt, tier: t, up: 0, el: null }; break; }
  // цель: o.goal школа и сет, которые собирает бот. Копит на них и берёт обычную вещь, только если отстал на две ступени
  if (o.goal) {
    const far = o.goal.find((s) => G.SETS[s].far), v = far && G.SETS[far].weapon, A = G.ARMS[v], has = v && h.weapon.v === v; let wait = false;
    if (v && !has && G.partOpen(h, far, 'weapon') && G.canWield(h, A.type, A.tier, v)) { if (buy('сет', G.costW(h, A.tier, v))) h.weapon = { type: A.type, tier: A.tier, up: 0, el: null, v }; else wait = true; }
    for (const slot of ['arms', 'legs', 'head', 'body', 'shield']) {
      const s = o.goal.find((g) => G.partOpen(h, g, slot)), id = s && s + ':' + G.garbTier(h, s, slot); if (!id) { for (let t = G.topTier(h.level); t > h.armor[slot]; t--) if (buy('броня', G.costA(h, slot, t))) { Object.assign(h, G.dressed(h, slot, t)); break; } continue; }
      if (h.worn[slot] === id) continue; if (buy(G.SETS[s].far ? 'сет' : 'школа', G.costA(h, slot, id))) { Object.assign(h, G.dressed(h, slot, id)); continue; }
      wait = true; const t = G.topTier(h.level); if (t - h.armor[slot] >= 2 && buy('броня', G.costA(h, slot, t))) Object.assign(h, G.dressed(h, slot, t));
    }
    if (wait) return;
  } else if (!o.noArmor) for (const s of ['body', 'shield', 'head', 'legs', 'arms']) for (let t = 7; t > h.armor[s]; t--) if (can(t) && buy('броня', G.costA(h, s, t))) { h.armor[s] = t; delete h.worn[s]; break; }
  if (!o.noExtra) {
    const best = h.weapon.tier === 7 || (G.ARMS[h.weapon.v] || {}).set || !wield(h, h.weapon.tier + 1, o.wt); // точим, когда оружия лучше пока не продают
    while (best && (h.weapon.up || 0) < 5 && buy('заточка', price(h, G.upgradePrice(h.weapon)))) h.weapon.up = (h.weapon.up || 0) + 1;
    if (best && !h.weapon.el && buy('стихия', price(h, G.enchantPrice(h.weapon)))) h.weapon.el = o.el || pick(Object.keys(G.ELEMENTS));
  }
}
const newHero = () => { const h = G.newHero('x', {}, Object.fromEntries(STATS.map((s) => [s, 1]))); h.points = 10; return h; };
// FIT=1: герой берёт класс, который подходит его характеристикам, как подсказывает метка «Вам подходит». Без FIT класс случайный
const fitting = (b) => { const s = Object.fromEntries(STATS.map((k) => [k, b[k] || 0])), m = Math.max(...TYPES.map((t) => G.skill(s, t))); return pick(TYPES.filter((t) => G.skill(s, t) === m)); };
// Одна кампания с повторами после поражений. hook(момент, данные) для учёта
function campaign(o, hook = () => {}) {
  const h = newHero(); if (o.hpMul) h.hpMul = o.hpMul; let n = 0, row0 = 0; /* поражений подряд */ const wt = o.wt || (process.env.FIT ? fitting(o.build) : pick(TYPES)); if (START) h.weapon.type = wt; const so = Object.assign({ wt, mage: o.build.mag > (o.build.str || 0) }, o.shop);
  while (h.city < 6 && n < (o.max || 250)) {
    if (o.swap && !so.swapped && h.city >= o.swap.city) { so.swapped = true; so.wt = o.swap.wt; o = Object.assign({}, o, { build: o.swap.build }); }
    spend(h, o.build); const L = {}; hook('до лавки', { h }); shop(h, so, L); n++;
    const st = G.stage(h), diff = o.diff === 'страховка' ? (row0 >= 2 ? 0 : 1) : o.diff === 'mix' ? pick([0, 1, 2]) : o.diff ?? 1;
    const e = st === 'champ' ? G.makeChampion(h.city) : st === 'semi' ? G.makeSemi(h.city) : G.makeEnemy(h, diff);
    hook('перед боем', { h, st, L, e }); const r = fight(h, e, o.ai || skilled, o.log); h.potions = r.b.f[0].potions;
    row0 = r.win ? 0 : row0 + 1; hook('после боя', { h, st, r, e });
    if (r.win) {
      const w = G.rewards(h, e, r.b.crowd, o.mercy ?? Math.random() < 0.5); h.gold += w.gold; G.addXp(h, w.xp);
      if (st !== 'norm') G.unlock(h, h.city, st);
      if (st === 'semi') h.wins = G.WINS_NEEDED; else if (st === 'champ') { h.city++; h.wins = 0; const f = Object.keys(G.RELICS).filter((x) => !h.relics.includes(x)); h.relics.push(pick(f)); } else h.wins++;
    } else { const d = G.defeat(h, e); h.gold += d.pay - d.fee; G.addXp(h, d.xp); }
  }
  return { h, n, done: h.city >= 6 };
}
// Снимки героев перед боем: одинаковые исходные условия для сравнения тактик и вещей
function bank(n, o = {}) {
  const out = G.CITIES.map(() => ({ norm: [], semi: [], champ: [] })), bs = o.builds || ['боец', 'ловкач', 'шоумен'];
  for (let i = 0; i < n; i++) campaign(Object.assign({ build: BUILDS[bs[i % bs.length]], wt: TYPES[i % 4], ai: skilled }, o), (k, { h, st }) => { if (k === 'перед боем') { const c = JSON.parse(JSON.stringify(h)); delete c.maxHp; out[h.city][st].push(c); } });
  return out;
}
const foe = (h, st) => (st === 'champ' ? G.makeChampion(h.city) : st === 'semi' ? G.makeSemi(h.city) : st === 'hard' ? G.makeEnemy(h, 2) : G.makeEnemy(h, 1));
const rate = (bk, st, c, n, ai, mod) => { const l = bk[c][st === 'hard' ? 'norm' : st]; let w = 0, t = 0, hp = 0; for (let i = 0; i < n; i++) { let h = l[i % l.length]; if (mod) h = mod(JSON.parse(JSON.stringify(h))); if (hard) h = Object.assign({}, h, { hpMul: hard[c] || 1 }); const r = fight(h, foe(h, st), ai); w += r.win; t += r.t; hp += r.win ? r.hp : 0; } return { w: 100 * w / n, t: t / n, hp: w ? 100 * hp / w : 0 }; };
// Обычные бои против чемпионов почти всегда выигрываются, и разницы между вещами не видно.
// Поэтому здоровье героя урезается так, чтобы «средний» бот побеждал в половине боёв; там видна любая прибавка.
// Здоровье врага для этого не годится: шипы снимают долю от него, и толстый враг падает так же быстро
let hard = null;
const calib = (bk, mod) => { hard = null; const m = [0, 1, 2, 3, 4, 5].map((c) => { let a = 0.05, z = 4; for (let i = 0; i < 9; i++) { const x = Math.sqrt(a * z); hard = { [c]: x }; if (rate(bk, 'champ', c, 400, middle, mod).w < 50) a = x; else z = x; } return Math.sqrt(a * z); }); hard = m; return m; };
// PART=1/3 считает треть строк: части можно запускать одновременно
const [pi, pk] = (process.env.PART || '1/1').split('/').map(Number); let rowNo = 0; const mine = () => rowNo++ % pk === pi - 1;
const err = (n) => (98 / Math.sqrt(n)).toFixed(1); // наибольшая погрешность доли, 95%
const row = (a) => console.log('| ' + a.join(' | ') + ' |'), head = (a) => { row(a); row(a.map(() => '---')); }, r0 = (x) => Math.round(x);
module.exports = { G, BOTS, SPELLBOTS, BUILDS, TYPES, STATS, skilled, middle, random, only, fight, campaign, bank, rate, foe, spend, shop, newHero, price, err, row, head, r0 };

// ---------- Разделы ----------
const S = {
  // Один приём против всего: доля побед одинаковых героев
  tactics(n = 400) {
    const go = (bots, bk) => { head(['Бот', ...[1, 2, 3, 4, 5, 6].map((c) => 'ч' + c), 'полубоссы', 'опасные', 'равные', 'ходов', 'здоровья после победы']);
      for (const k in bots) { if (!mine()) continue; const ch = [0, 1, 2, 3, 4, 5].map((c) => rate(bk, 'champ', c, n, bots[k])), av = (st, m) => { let s = 0; for (let c = 0; c < 6; c++) s += rate(bk, st, c, n / 4, bots[k], m).w; return r0(s / 6); }; row([k, ...ch.map((x) => r0(x.w)), av('semi'), av('hard'), av('norm'), (ch.reduce((a, x) => a + x.t, 0) / 6).toFixed(1), r0(ch.reduce((a, x) => a + x.hp, 0) / 6)]); } };
    console.log(`Чемпионы по ${n} боёв в клетке (±${err(n)}), остальные столбцы по ${n * 1.5} (±${err(n * 1.5)})`);
    go(BOTS, bank(120)); console.log('\nМаг со всеми купленными чарами'); go(Object.assign({ 'умелый': skilled }, SPELLBOTS), bank(60, { builds: ['маг'] }));
  },
  // Короткая сводка для сравнения правок
  brief(n = 400) {
    const bk = bank(120), mg = bank(60, { builds: ['маг'] }), all = (b, ai) => [0, 1, 2, 3, 4, 5].map((c) => r0(rate(b, 'champ', c, n, ai).w)).join(' / ');
    console.log(`Правки: ${process.env.PATCH || 'нет'}. Победы над чемпионами 1–6, %, по ${n} боёв (±${err(n)})`); head(['Бот', 'победы']);
    for (const k of ['умелый', 'умелый, намерение не читает', 'средний', 'случайный', 'только «Пинок»', 'только «Мощный»']) row([k, all(bk, BOTS[k])]);
    row(['маг, умелый', all(mg, skilled)]); row(['маг, только «Огненный шар»', all(mg, SPELLBOTS['только «Огненный шар»'])]);
  },
  // Характеристика: вся кампания героя, у которого половина очков в ней
  builds(n = 150) {
    const mk = { 'поровну сила/мастерство/живучесть': { str: 1, atk: 1, vit: 1 } }; for (const s of STATS) { const o = { str: 1, atk: 1, vit: 1 }; o[s] = (o[s] || 0) + 3; mk['упор: ' + G.STATS[s][0]] = o; } for (const s of STATS) mk['только: ' + G.STATS[s][0]] = { [s]: 1 };
    console.log(`По ${n} кампаний. Доля побед с первой попытки по всем боям (в скобках худший чемпион), и сколько всего боёв ушло`);
    head(['Герой', 'умелый: побед', 'худший чемпион', 'боёв', 'средний: побед', 'худший чемпион', 'боёв', 'дошли']);
    for (const k in mk) { const out = [k]; let dn = 0; for (const ai of [skilled, middle]) { let w = 0, t = 0; const ch = [0, 1, 2, 3, 4, 5].map(() => [0, 0]); let tot = 0; for (let i = 0; i < n; i++) { const x = campaign({ build: mk[k], ai, shop: { mage: k.includes('Магия') } }, (m, d) => { if (m !== 'после боя') return; t++; w += d.r.win; if (d.st === 'champ') { ch[d.h.city][0] += d.r.win; ch[d.h.city][1]++; } }); tot += x.n; dn += x.done; } const p = ch.map((c) => (c[1] ? 100 * c[0] / c[1] : 0)), m = Math.min(...p); out.push(r0(100 * w / t) + '%', r0(m) + '% (ч' + (p.indexOf(m) + 1) + ')', (tot / n).toFixed(1)); } row([...out, r0(100 * dn / n / 2) + '%']); }
  },
  weapons(n = 1000) {
    const bk = bank(120), CC = [0, 1, 2, 3, 4, 5], avg = (f) => (CC.reduce((s, c) => s + f(c), 0) / 6).toFixed(1), T = (t) => (h) => { h.weapon.type = t; return h; };
    const a = {}; for (const t of TYPES) a[t] = [avg((c) => rate(bk, 'champ', c, n / 2, middle, T(t)).w), avg((c) => rate(bk, 'champ', c, n / 2, skilled, T(t)).w)];
    console.log('Какой доли здоровья хватает герою, чтобы средний бот выигрывал половину: ' + calib(bk).map((x) => x.toFixed(2)).join(', '));
    console.log(`Одинаковые герои с разным оружием против чемпионов, ${n} боёв в клетке (±${err(n)}), среднее ±${err(n * 6)}`); head(['Класс', 'средний бот, игра как есть', 'умелый, игра как есть', 'ч1 (выровнено)', 'ч2', 'ч3', 'ч4', 'ч5', 'ч6', 'среднее выровненное', 'ходов']);
    for (const t of TYPES) { const x = CC.map((c) => rate(bk, 'champ', c, n, middle, T(t))); row([G.WEAPONS[t].name, ...a[t], ...x.map((q) => r0(q.w)), avg((c) => x[c].w), avg((c) => x[c].t)]); }
  },
  // Прибавка от вещи или восьми очков характеристики там, где исход боя равный
  items(n = 700) {
    const bk = bank(120, { shop: { noExtra: true } }), CC = [0, 1, 2, 3, 4, 5], clean = (h) => { h.relics = []; h.weapon.up = 0; h.weapon.el = null; return h; }; calib(bk, clean);
    const val = (m) => CC.reduce((s, c) => s + rate(bk, 'champ', c, n, middle, (h) => m(clean(h))).w, 0) / 6, z = val((h) => h), N = n * 6, L = [], add = (k, m) => mine() && L.push([k, val((h) => { m(h); return h; }) - z]);
    console.log(`Выровненный бой, средний бот, без вещи ${z.toFixed(1)}%. По ${N} боёв на строку, погрешность разницы ±${(98 * Math.SQRT2 / Math.sqrt(N)).toFixed(1)} п.`); head(['Что добавлено', 'прибавка, п.']);
    for (const r in G.RELICS) if (!['midas', 'scholar'].includes(r)) add('реликвия: ' + G.RELICS[r][0], (h) => (h.relics = [r]));
    for (const e in G.ELEMENTS) add('стихия: ' + G.ELEMENTS[e][0], (h) => (h.weapon.el = e));
    for (const u of [1, 3, 5]) add('заточка +' + u, (h) => (h.weapon.up = u));
    add('оружие на уровень ниже', (h) => (h.weapon.tier = Math.max(0, h.weapon.tier - 1))); add('без брони', (h) => { for (const s in h.armor) h.armor[s] = 0; });
    for (const s of STATS) add('+8 очков: ' + G.STATS[s][0], (h) => { h.stats[s] += 8; });
    add('+8 очков: Магия и купленные чары', (h) => { h.stats.mag += 8; h.spells = Object.keys(G.SPELLS).filter((s) => G.SPELLS[s][4] <= h.level); });
    L.sort((a, b) => b[1] - a[1]).forEach(([k, v]) => row([k, (v > 0 ? '+' : '') + v.toFixed(1)]));
  },
  arms(n = 2500) {
    const bk = bank(120, { shop: { noExtra: true } }), noT = (h) => { h.relics = []; h.worn = {}; return h; }; let c = 2;
    console.log(`Выровненный бой с чемпионом того города, где вещь появляется. ${n} боёв (±${err(n)}), погрешность разницы ±${(98 * Math.SQRT2 / Math.sqrt(n)).toFixed(1)} п.`); head(['Вещь', 'обычная того же уровня', 'эта', 'разница']);
    const cmp = (name, a, b) => { if (!mine()) return; hard = null; let lo = 0.05, hi = 4; for (let i = 0; i < 9; i++) { const x = Math.sqrt(lo * hi); hard = { [c]: x }; if (rate(bk, 'champ', c, 500, middle, a).w < 50) lo = x; else hi = x; } const x = rate(bk, 'champ', c, n, middle, a).w, y = rate(bk, 'champ', c, n, middle, b).w; row([name, x.toFixed(1), y.toFixed(1), (y - x > 0 ? '+' : '') + (y - x).toFixed(1)]); };
    const W = (w) => (h) => { noT(h); h.weapon = Object.assign({ up: 0, el: null }, w); return h; };
    for (const v in G.ARMS) { const a = G.ARMS[v]; c = Math.min(5, Math.max(0, a.tier - 1)); cmp(a.name + ' (' + a.note + ')', W({ type: a.type, tier: a.tier }), W({ type: a.type, tier: a.tier, v })); }
    for (const id in G.TROPHIES) { const t = G.TROPHIES[id]; c = Math.min(5, t.city + 1); if (t.slot === 'weapon') cmp('трофей ' + t.name + ' (' + t.note + ')', W({ type: t.type, tier: t.tier }), W({ type: t.type, tier: t.tier, el: t.el || null, tr: id })); else cmp('трофей ' + t.name + ' (' + t.note + ')', (h) => { noT(h).armor[t.slot] = t.tier; return h; }, (h) => { noT(h).armor[t.slot] = t.tier; h.worn[t.slot] = id; return h; }); }
  },
  // Сколько стоит чтение намерения: бот-расчётчик проигрывает каждое действие вперёд, один видит замысел врага, другой угадывает
  intent(n = 40) {
    const bk = bank(120), clone = (b) => { const x = Object.assign(Object.create(B.prototype), b); x.push = () => {}; x.ev = []; x.f = b.f.map((f) => { const fx = {}; for (const k in f.fx) fx[k] = typeof f.fx[k] === 'object' ? { ...f.fx[k] } : f.fx[k]; return { ...f, fx }; }); return x; };
    const acts = Object.keys(G.ACTIONS), used = {}; let turns = 0, matter = 0;
    const calc = (see, K = 14, H = 7) => (b) => { let best = 'rest', bv = -9; for (const a of acts) { if (!b.can(0, a)) continue; let v = 0; for (let i = 0; i < K; i++) { const x = clone(b); if (!see) x.intent = x.decide(1); x.act(0, a); for (let j = 0; j < H && !x.over; j++) { if (!x.over) x.enemyTurn(); if (!x.over) x.endRound(); if (!x.over && !x.heroStunned()) { const q = middle(x); x.act(0, x.can(0, q) ? q : 'rest'); } } v += x.over === 'win' ? 1.5 : x.over ? -1.5 : x.f[0].hp / x.f[0].maxHp - x.f[1].hp / x.f[1].maxHp + x.crowd / 500; } if (v / K > bv) { bv = v / K; best = a; } } return best; };
    const see = calc(true), blind = calc(false); calib(bk); const cs = (process.env.CITY || '0,1,2,3,4,5').split(',').map(Number);
    console.log(`Выровненный бой (средний бот 50%), по ${n} боёв расчётчика в клетке (±${err(n)}), остальные по 600 (±${err(600)})`); head(['Город', 'расчётчик видит намерение', 'не видит', 'умелый читает', 'умелый не читает', 'умелый, пропускает только стойку']);
    for (const c of cs) row([c + 1, r0(rate(bk, 'champ', c, n, (b) => { const a = see(b); used[c] = used[c] || {}; used[c][a] = (used[c][a] || 0) + 1; return a; }).w), r0(rate(bk, 'champ', c, n, blind).w), r0(rate(bk, 'champ', c, 600, skilled).w), r0(rate(bk, 'champ', c, 600, (b) => skilled(b, false)).w), r0(rate(bk, 'champ', c, 600, (b) => { const a = skilled(b); return a === 'guard' && b.can(0, 'back') ? 'back' : a; }).w)]);
    for (const c of cs) { const s = Object.values(used[c]).reduce((a, x) => a + x, 0); console.log(`Действия расчётчика, город ${c + 1}: ` + Object.entries(used[c]).sort((a, b) => b[1] - a[1]).map(([k, v]) => G.ACTIONS[k].name + ' ' + r0(100 * v / s) + '%').join(', ')); }
  },
  // Чем убиваем, как часто враг застревает у края, ведут ли себя враги по-разному
  foes(n = 300) {
    const D = G.CITIES.map(() => ({})), P = G.CITIES.map(() => [0, 0, 0]), act = {}, len = {};
    const old = B.prototype.damage; B.prototype.damage = function (w, a, o = {}) { const h = this.f[w].hp, r = old.call(this, w, a, o); if (w === 1) { const d = D[G.CITIES.indexOf(this.city)], k = ({ edge: 'край арены', zone: 'гейзеры', fireball: 'чары', ice: 'чары', bolt: 'чары', hit: 'удары' })[o.src || 'hit'] || 'кровь, огонь, яд, шипы'; d[k] = (d[k] || 0) + h - this.f[w].hp; if (o.src === 'edge') this.edges = (this.edges || 0) + 1; } return r; };
    const oe = B.prototype.enemyTurn; B.prototype.enemyTurn = function () { const s = this.f[1].fx.stun, r = oe.call(this); if (!s) { const e = this.f[1], k = e.champ || e.semi ? e.name : 'обычный, ' + G.WEAPONS[e.weapon.type].name; act[k] = act[k] || {}; act[k][e.last] = (act[k][e.last] || 0) + 1; } return r; };
    for (let i = 0; i < n; i++) campaign({ build: BUILDS[['боец', 'ловкач', 'шоумен'][i % 3]], ai: skilled }, (k, d) => { if (k !== 'после боя') return; const p = P[d.h.city]; p[0]++; p[1] += (d.r.b.edges || 0) >= 3; p[2] += (d.r.b.edges || 0); const q = d.st === 'norm' ? 'обычный, ' + G.WEAPONS[d.e.weapon.type].name : d.e.name; len[q] = len[q] || [0, 0]; len[q][0]++; len[q][1] += d.r.t; });
    const ks = ['удары', 'край арены', 'гейзеры', 'кровь, огонь, яд, шипы']; console.log(`Умелый воин, ${n} кампаний. Откуда урон по здоровью врага`); head(['Город', ...ks, 'ударов о край за бой', 'боёв с тремя и больше']); D.forEach((d, i) => { const s = Object.values(d).reduce((a, x) => a + x, 0); row([i + 1, ...ks.map((k) => r0(100 * (d[k] || 0) / s) + '%'), (P[i][2] / P[i][0]).toFixed(1), r0(100 * P[i][1] / P[i][0]) + '%']); });
    const as = ['fwd', 'jump', 'quick', 'normal', 'power', 'kick', 'guard', 'jav', 'taunt', 'rest', 'back', 'fireball', 'ice', 'bolt', 'heal', 'potion']; console.log('\nЧто делают враги, % ходов'); head(['Враг', 'ходов в бою', ...as.map((a) => G.ACTIONS[a].name)]); for (const k in act) { const s = Object.values(act[k]).reduce((a, x) => a + x, 0); row([k, (len[k][1] / len[k][0]).toFixed(1), ...as.map((a) => r0(100 * (act[k][a] || 0) / s))]); }
  },
  // Можно ли застрять: неудачные герои и случайные ходы, предел 400 боёв. «Страховка» берёт лёгкий бой после двух поражений подряд
  stuck(n = 60) {
    console.log(`По ${n} кампаний, предел 400 боёв`); head(['Герой', 'бот', 'бои', 'дошли до конца', 'боёв, медиана', 'самая длинная серия поражений', 'где остановились']);
    for (const [k, b] of [['обычный', BUILDS['боец']], ['только Ловкость', { agi: 1 }], ['только Мастерство', { atk: 1 }], ['только Харизма', { cha: 1 }]]) for (const [an, ai] of [['средний', middle], ['случайный', random]]) for (const d of [1, 'страховка']) {
      let dn = 0, mx = 0; const N = [], at = {}; for (let i = 0; i < n; i++) { let run = 0; const x = campaign({ build: b, ai, diff: d, max: 400 }, (m, q) => { if (m === 'после боя') { run = q.r.win ? 0 : run + 1; mx = Math.max(mx, run); } }); dn += x.done; N.push(x.n); if (!x.done) at[x.h.city + 1] = (at[x.h.city + 1] || 0) + 1; }
      N.sort((a, b) => a - b); row([k, an, d === 1 ? 'всегда равные' : 'со страховкой', r0(100 * dn / n) + '%', N[n >> 1], mx, Object.entries(at).map(([c, q]) => `город ${c}: ${q}`).join(', ') || '—']);
    }
  },
  // Платный сброс: после восьми поражений подряд герой перестаёт ходить в лавку, копит на цену из G.respecPrice и раздаёт очки заново, как боец. PRICE=2 удваивает цену
  respec(n = 60) {
    const k = +(process.env.PRICE || 1); console.log(`Средний бот, по ${n} кампаний, предел 250 боёв, цена ×${k}`); head(['Герой', 'дошли без сброса', 'дошли со сбросом', 'боёв, медиана', 'цена, монет', 'бой, в котором сбросил']);
    for (const s of ['agi', 'atk', 'cha', 'mag']) { if (!mine()) continue; const out = []; let N, P = 0, W = 0, q = 0; for (const re of [false, true]) { let dn = 0; N = []; for (let i = 0; i < n; i++) { let run = 0, t = 0, was = false; const o = { build: { [s]: 1 }, wt: process.env.WT || 'mace', ai: middle, shop: { mage: false } }; let purse = 0; const x = campaign(o, (m, d) => { if (m === 'до лавки' && re && !was && run >= 8) { purse = d.h.gold; d.h.gold = 0; } if (m === 'перед боем') { d.h.gold += purse; purse = 0; } if (m !== 'после боя') return; t++; run = d.r.win ? 0 : run + 1; const c = price(d.h, G.respecPrice(d.h) * k); if (re && !was && run >= 8 && d.h.gold >= c) { was = true; d.h.gold -= c; P += c; W += t; q++; G.respec(d.h); o.build = BUILDS['боец']; } }); dn += x.done; N.push(x.n); } out.push(r0(100 * dn / n) + '%'); } N.sort((a, b) => a - b); row(['только ' + G.STATS[s][0], ...out, N[n >> 1], q ? r0(P / q) : '—', q ? r0(W / q) : '—']); }
  },
  // Чужое оружие без запасного уровня: каждый герой с каждым классом до конца, менять класс нельзя. RE=1 после восьми поражений подряд сбрасывает очки и учится под своё оружие
  locked(n = 60) {
    const H = { боец: BUILDS['боец'], ловкач: BUILDS['ловкач'], маг: BUILDS['маг'], 'маг без чар': BUILDS['маг'], шоумен: BUILDS['шоумен'], 'шоумен с ловкостью': { cha: 3, agi: 3, atk: 3, vit: 3 }, мечник: { agi: 4, vit: 3, atk: 2, def: 1 }, копейщик: { atk: 4, vit: 3, agi: 2, def: 1 }, стена: { vit: 4, def: 4, str: 3, atk: 2 }, 'всё поровну': { str: 1, agi: 1, atk: 1, def: 1, vit: 1, cha: 1, mag: 1 }, 'харизма и магия': { cha: 1, mag: 1 }, 'только защита': { def: 1 }, 'только ловкость': { agi: 1 }, 'только мастерство': { atk: 1 }, 'только харизма': { cha: 1 }, 'только магия': { mag: 1 } };
    const own = { sword: { agi: 4, vit: 3, atk: 2, def: 1 }, mace: BUILDS['боец'], axe: { str: 3, vit: 4, atk: 2, def: 1 }, spear: { atk: 4, vit: 3, agi: 2, def: 1 } };
    console.log(`Правки: ${process.env.PATCH || 'нет'}${process.env.RE ? ', со сбросом очков' : ''}. По ${n} кампаний, предел 250 боёв: дошли, % (медиана боёв / у каждого десятого больше)`); head(['Герой', 'бот', ...TYPES.map((t) => G.WEAPONS[t].name)]);
    for (const k in H) for (const [an, ai] of [['средний', middle], ['случайный', random]]) { if (!mine()) continue; row([k, an, ...TYPES.map((wt) => { let dn = 0; const N = []; for (let i = 0; i < n; i++) { let run = 0, was = false, purse = 0; const o = { build: H[k], wt, ai, diff: 'страховка', shop: { mage: k === 'маг' || (k === 'только магия' && !!process.env.MAGE) } }; const x = campaign(o, (m, d) => { if (!process.env.RE) return; const c = price(d.h, G.respecPrice(d.h)); if (m === 'до лавки' && !was && run >= 8) { purse = d.h.gold; d.h.gold = 0; } if (m === 'перед боем') { d.h.gold += purse; purse = 0; } if (m !== 'после боя') return; run = d.r.win ? 0 : run + 1; if (!was && run >= 8 && d.h.gold >= c) { was = true; d.h.gold -= c; G.respec(d.h); o.build = own[wt]; } }); dn += x.done; N.push(x.n); } N.sort((a, b) => a - b); return `${r0(100 * dn / n)} (${N[n >> 1]} / ${N[Math.floor(n * 0.9)]})`; })]); }
  },
  // Герои и классы оружия: средняя доля побед над чемпионами, вся кампания, средний бот. HPM урезает здоровье героя, чтобы не упираться в 100%
  classes(n = 60) {
    const H = { боец: BUILDS['боец'], ловкач: BUILDS['ловкач'], маг: BUILDS['маг'], шоумен: BUILDS['шоумен'], стена: { vit: 4, def: 4, str: 3, atk: 2 }, мечник: { agi: 4, vit: 3, atk: 2, def: 1 }, копейщик: { atk: 4, vit: 3, agi: 2, def: 1 }, секирщик: { str: 3, vit: 4, atk: 2, def: 1 }, 'шоумен с мечом': { cha: 3, agi: 3, atk: 3, vit: 3 } }, hpMul = +(process.env.HPM || 1);
    console.log(`Правки: ${process.env.PATCH || 'нет'}, здоровье героя ×${hpMul}. По ${n} кампаний в клетке; победы над чемпионами, %, в скобках боёв на кампанию`); head(['Герой', ...TYPES.map((t) => G.WEAPONS[t].name), 'лучший класс', 'классов не хуже лучшего на 10 п.']);
    for (const k in H) { if (!mine()) continue; const v = TYPES.map((wt) => { let w = 0, a = 0, f = 0; for (let i = 0; i < n; i++) f += campaign({ build: H[k], wt, ai: middle, hpMul, max: 120, shop: { mage: k === 'маг' } }, (m, d) => { if (m === 'после боя' && d.st === 'champ') { a++; w += d.r.win; } }).n; return [100 * w / a, f / n]; }), mx = Math.max(...v.map((x) => x[0])); row([k, ...v.map((x) => r0(x[0]) + ' (' + r0(x[1]) + ')'), G.WEAPONS[TYPES[v.findIndex((x) => x[0] === mx)]].name, v.filter((x) => x[0] >= mx - 10).length]); }
  },
  // Какой ступени оружие герой может взять у чемпиона каждого города, если копит только на свой класс
  reach(n = 60) {
    const H = { боец: BUILDS['боец'], ловкач: BUILDS['ловкач'], маг: BUILDS['маг'], шоумен: BUILDS['шоумен'], стена: { vit: 4, def: 4, str: 3, atk: 2 }, мечник: { agi: 4, vit: 3, atk: 2, def: 1 }, копейщик: { atk: 4, vit: 3, agi: 2, def: 1 }, 'всё в ловкость': { agi: 1 } };
    console.log('Правки: ' + (process.env.PATCH || 'нет') + '. Открытая ступень у чемпиона (в скобках характеристика класса)'); head(['Герой', 'класс', 'ч1', 'ч2', 'ч3', 'ч4', 'ч5', 'ч6']);
    for (const k in H) { const R = {}; for (let i = 0; i < n; i++) campaign({ build: H[k], ai: skilled, max: 60 }, (m, d) => { if (m === 'перед боем' && d.st === 'champ') for (const t of TYPES) { let q = 0; for (let j = 1; j <= 7; j++) if (wield(d.h, j, t)) q = j; const z = ((R[t] = R[t] || {})[d.h.city] = R[t][d.h.city] || [0, 0, 0]); z[0]++; z[1] += q; z[2] += G.skill(d.h.stats, t); } }); for (const t of TYPES) if (R[t]) row([k, G.WEAPONS[t].name, ...[0, 1, 2, 3, 4, 5].map((c) => (R[t][c] ? (R[t][c][1] / R[t][c][0]).toFixed(1) + ' (' + r0(R[t][c][2] / R[t][c][0]) + ')' : '—'))]); }
  },
  // Передумал в третьем городе: новые очки и новое оружие другого класса против того же героя без перемен
  swap(n = 100) {
    const S = { str: 4, vit: 3, atk: 2, def: 1 }, A = { agi: 4, vit: 3, atk: 2, def: 1 }, M = { atk: 4, vit: 3, agi: 2, def: 1 }, X = { str: 3, vit: 4, atk: 2, def: 1 }, hpMul = +(process.env.HPM || 1);
    const Q = [['булава → меч', S, 'mace', A, 'sword'], ['меч → булава', A, 'sword', S, 'mace'], ['копьё → топор', M, 'spear', X, 'axe'], ['топор → копьё', X, 'axe', M, 'spear']];
    console.log(`Правки: ${process.env.PATCH || 'нет'}, здоровье ×${hpMul}, по ${n} кампаний. Победы над чемпионами городов 3–6, %: не менял / сменил; бой, с которого в руках новый класс`); head(['Смена', 'не менял', 'сменил', 'боёв без смены', 'боёв со сменой', 'города 3 / 4 / 5 / 6 после смены', 'через сколько боёв взял новое']);
    for (const [k, b, wt, b2, w2] of Q) { const go = (swap) => { const c = [0, 1, 2, 3, 4, 5].map(() => [0, 0]); let f = 0, d = 0; for (let i = 0; i < n; i++) f += campaign({ build: b, wt, ai: middle, hpMul, max: 150, swap, shop: { mage: false } }, (m, x) => { if (m === 'перед боем' && x.h.city >= 2 && x.h.weapon.type !== w2) d++; if (m === 'после боя' && x.st === 'champ') { const q = c[x.h.city]; q[0] += x.r.win; q[1]++; } }).n; const l = c.slice(2); return { w: 100 * l.reduce((a, q) => a + q[0], 0) / l.reduce((a, q) => a + q[1], 0), f: f / n, l: l.map((q) => r0(100 * q[0] / q[1])).join(' / '), d: d / n }; }; const x = go(null), y = go({ city: 2, build: b2, wt: w2 }); row([k, r0(x.w), r0(y.w), r0(x.f), r0(y.f), y.l, y.d.toFixed(1)]); }
  },
  // Чем герой вооружён у чемпиона каждого города, если идёт со своим классом, и сколько золота остаётся
  arsenal(n = 60) {
    const H = { 'боец, булава': ['боец', 'mace'], 'боец, топор': ['боец', 'axe'], 'ловкач, меч': ['ловкач', 'sword'], 'шоумен, копьё': ['шоумен', 'spear'], 'шоумен, булава': ['шоумен', 'mace'], 'маг, топор': ['маг', 'axe'], 'мечник, меч': [{ agi: 4, vit: 3, atk: 2, def: 1 }, 'sword'], 'копейщик, копьё': [{ atk: 4, vit: 3, agi: 2, def: 1 }, 'spear'], 'всё в силу, булава': [{ str: 1 }, 'mace'], 'всё в ловкость, меч': [{ agi: 1 }, 'sword'] };
    console.log(`Правки: ${process.env.PATCH || 'нет'}. Средний бот, по ${n} кампаний: ступень купленного оружия у чемпиона / средняя ступень брони`); head(['Герой', 'ч1', 'ч2', 'ч3', 'ч4', 'ч5', 'ч6', 'монет в конце', 'побед над чемпионами, %']);
    for (const k in H) { const [b, wt] = H[k], R = [0, 1, 2, 3, 4, 5].map(() => [0, 0, 0]); let g = 0, w = 0, a = 0; for (let i = 0; i < n; i++) g += campaign({ build: BUILDS[b] || b, wt, ai: middle, max: 120, shop: { mage: b === 'маг' } }, (m, d) => { if (d.st !== 'champ') return; if (m === 'перед боем') { const q = R[d.h.city]; q[0]++; q[1] += d.h.weapon.tier; q[2] += Object.values(d.h.armor).reduce((x, y) => x + y, 0) / 5; } else if (m === 'после боя') { a++; w += d.r.win; } }).h.gold; row([k, ...R.map((q) => (q[0] ? (q[1] / q[0]).toFixed(1) + ' / ' + (q[2] / q[0]).toFixed(1) : '—')), r0(g / n), r0(100 * w / a)]); }
  },
  // Герой, раздавший очки в одну характеристику: доходит ли, если берёт подходящее ей оружие
  mono(n = 40) {
    const M = { str: 'mace', agi: 'sword', atk: 'spear', def: 'mace', vit: 'axe', cha: 'sword', mag: 'sword' }; console.log(`Правки: ${process.env.PATCH || 'нет'}. Средний бот, без чар, по ${n} кампаний, предел 250 боёв`); head(['Всё в одно', 'оружие', 'дошли', 'боёв, медиана', 'побед, %']);
    for (const s in M) { if (!mine()) continue; const N = []; let dn = 0, w = 0, a = 0; for (let i = 0; i < n; i++) { const x = campaign({ build: { [s]: 1 }, wt: M[s], ai: middle, shop: { mage: false } }, (m, d) => { if (m === 'после боя') { a++; w += d.r.win; } }); N.push(x.n); dn += x.done; } N.sort((p, q) => p - q); row([G.STATS[s][0], G.WEAPONS[M[s]].name, r0(100 * dn / n) + '%', N[n >> 1], r0(100 * w / a)]); }
  },
  // Как часто «Стойка» отвечает контрударом на «Мощный», который попал: по оружию врага
  counter(n = 300) {
    const R = {}, old = B.prototype.strike; B.prototype.strike = function (w, a) { const g = this.f[1 - w].guard && w === 1 && a === 'power', k = this.ev.length; old.call(this, w, a); if (!g) return; const ev = this.ev.slice(k); if (!ev.some((e) => e.res === 'block')) return; const t = G.WEAPONS[this.f[1].weapon.type].name, q = R[t] = R[t] || [0, 0]; q[0]++; q[1] += ev.some((e) => e.text === 'КОНТРУДАР!'); };
    for (let i = 0; i < n; i++) campaign({ build: BUILDS['боец'], wt: pick(['sword', 'axe', 'mace']) }); console.log(`Герой с мечом, топором или булавой, ${n} кампаний`); head(['Оружие врага', 'погашено «Мощных»', 'из них с контрударом']); for (const t in R) row([t, R[t][0], r0(100 * R[t][1] / R[t][0]) + '%']);
  },
  // Большое оружие против обычного со щитом: те же герои, выровненный бой с чемпионами 4–6. DMG и COST пробуют другие числа.
  // Записи big берутся из G.ARMS, а пока их нет, проба создаётся только в памяти этого процесса
  // Полные сеты дальних земель против обычных вещей и лучших школ того же уровня, на герое, для которого сет задуман
  sets(n = 1200) {
    const F = { knight: [{ str: 4, vit: 3, atk: 2, def: 1 }, 'mace'], wolf: [{ str: 4, vit: 4, atk: 2 }, 'axe'], scorpion: [{ agi: 4, vit: 3, atk: 2, str: 1 }, 'sword'], sea: [{ atk: 4, vit: 3, agi: 2, def: 1 }, 'spear'], praetor: [{ def: 4, vit: 3, str: 3 }, 'mace'], sun: [{ mag: 5, vit: 3, atk: 2 }, 'spear'] };
    console.log(`Чемпионы городов 5 и 6 в трудных условиях, по ${n} боёв в клетке (±${err(n * 2)} на разницу около ${(1.4 * err(n * 2)).toFixed(1)}). Победы, %; у обычных вещей около 50`); head(['Сет', 'бот', 'обычные вещи', 'школа мурмиллона', 'школа фракийца', '3 вещи сета', 'полный сет', 'полный без особого свойства']);
    for (const s in F) {
      if (!mine()) continue; const [build, wt] = F[s], S = G.SETS[s], bk = bank(24, { builds: ['боец'], build, wt }), mage = s === 'sun';
      const plain = (h) => { const t = G.topTier(h.level); h.worn = {}; for (const k in G.SLOTS) h.armor[k] = t; let x = 7; while (!G.canWield(h, wt, x)) x--; h.weapon = { type: wt, tier: x, up: 3, el: 'fire' }; return h; };
      const wear = (id, ks) => (h) => { plain(h); const t = G.topTier(h.level); for (const k of ks) if (G.SETS[id].items[k]) h.worn[k] = id + ':' + t; return h; }, ks = Object.keys(G.SLOTS), A = G.ARMS[S.weapon];
      const full = (h) => { wear(s, ks)(h); h.weapon = { type: A.type, tier: A.tier, up: 3, el: 'fire', v: S.weapon }; return h; };
      const wall = (b) => (b.f[0].last !== 'guard' && b.dist() <= b.range(1, 'normal') && b.can(0, 'guard') && !b.can(0, 'ult') ? 'guard' : skilled(b)); // щитовик: стойка через ход
      for (const [bn, ai] of [['средний', middle], ['умелый', skilled], ...(s === 'praetor' ? [['стойка через ход', wall]] : [])]) {
        hard = [1, 1, 1, 1, 1, 1]; for (const c of [4, 5]) { let a = 0.03, z = 4; for (let i = 0; i < 8; i++) { const x = Math.sqrt(a * z); hard = Object.assign([], hard, { [c]: x }); if (rate(bk, 'champ', c, 300, ai, plain).w < 50) a = x; else z = x; } hard[c] = Math.sqrt(a * z); }
        const av = (m) => ((rate(bk, 'champ', 4, n, ai, m).w + rate(bk, 'champ', 5, n, ai, m).w) / 2).toFixed(1), top = S.steps[1][1], sp = ['pierce', 'fury', 'venom', 'snare', 'riposte', 'siphon'].find((k) => top[k]);
        const r = [plain, wear('murm', ks), wear('thraex', ks), wear(s, ['head', 'arms', 'legs']), full].map(av), v = top[sp]; top[sp] = 0; r.push(av(full)); top[sp] = v; row([S.name, bn, ...r]);
      }
    }
  },
  big(n = 1500) {
    if (process.env.DMG) G.BIG.dmg = +process.env.DMG; if (process.env.COST) G.BIG.cost = +process.env.COST;
    console.log(`Урон +${Math.round(G.BIG.dmg * 100)}%, силы ×${G.BIG.cost}, по ${n} боёв в клетке (±${err(n)}). Победы среднего / умелого бота, %`); head(['Герой', 'оружие', 'со щитом', 'большое', 'разница, средний', 'умелый со щитом', 'умелый с большим', 'разница, умелый']);
    const H = [['боец', BUILDS['боец'], 'mace'], ['мечник', { agi: 4, vit: 3, atk: 2, def: 1 }, 'sword'], ['копейщик', { atk: 4, vit: 3, agi: 2, def: 1 }, 'spear'], ['секирщик', { str: 3, vit: 4, atk: 2, def: 1 }, 'axe'], ['шоумен', BUILDS['шоумен'], 'axe']];
    for (const [nm, build, wt] of H) {
      if (!mine()) continue; const bk = bank(24, { builds: ['боец'], build, wt }), real = Object.keys(G.ARMS).filter((k) => G.ARMS[k].big && G.ARMS[k].type === wt), made = !real.length; if (made) { G.ARMS.probe = { type: wt, tier: 6, name: 'проба', note: '', fx: {}, big: 1 }; real.push('probe'); }
      for (const v of real) {
        const plain = (h) => { h.weapon = { type: wt, tier: h.weapon.tier, up: h.weapon.up, el: h.weapon.el }; h.armor.shield = h.armor.body; return h; }, two = (h) => { plain(h).weapon.v = v; return h; }, res = [];
        for (const ai of [middle, skilled]) { hard = [0, 1, 2, 3, 4, 5].map((c) => { if (c < 3) return 1; let a = 0.05, z = 4; for (let i = 0; i < 8; i++) { const x = Math.sqrt(a * z); hard = { [c]: x }; if (rate(bk, 'champ', c, 300, ai, plain).w < 50) a = x; else z = x; } return Math.sqrt(a * z); }); const av = (m) => [3, 4, 5].reduce((s, c) => s + rate(bk, 'champ', c, n, ai, m).w, 0) / 3, x = av(plain), y = av(two); res.push(x.toFixed(1), y.toFixed(1), (y > x ? '+' : '') + (y - x).toFixed(1)); }
        row([nm, G.ARMS[v].name, ...res]);
      }
      if (made) delete G.ARMS.probe;
    }
  },
  economy(n = 400) {
    for (const [nm, ai, diff] of [['умелый, «равные» бои', skilled, 1], ['умелый, «опасные» бои', skilled, 2], ['средний, «равные» бои', middle, 1]]) {
      const R = G.CITIES.map(() => ({ n: 0, inc: 0, sp: {}, left: 0, full: 0, vis: 0, empty: 0, lv: 0 })); let end = 0, last;
      for (let i = 0; i < n; i++) { last = null; const x = campaign({ build: BUILDS[['боец', 'ловкач', 'шоумен'][i % 3]], ai, diff }, (k, d) => { const r = R[Math.min(5, d.h.city)]; if (k === 'до лавки') { if (last != null) r.inc += Math.max(0, d.h.gold - last); } if (k === 'перед боем') { r.vis++; for (const q in d.L) r.sp[q] = (r.sp[q] || 0) + d.L[q]; if (!Object.keys(d.L).some((q) => q !== 'зелья')) r.empty++; const t = Math.min(7, Math.floor((d.h.level - 1) / 3) + 1); if (d.st === 'champ' && d.h.wins === 3) { r.n++; r.left += d.h.gold; r.lv += d.h.level; r.full += d.h.weapon.tier >= t && Object.values(d.h.armor).every((a) => a >= t); } last = d.h.gold; } }); end += x.h.gold; }
      console.log(`\n${nm}, ${n} кампаний, в среднем за город`); head(['Город', 'уровень у чемпиона', 'доход', 'оружие', 'броня', 'заточка', 'стихия', 'зелья', 'остаток у чемпиона', 'всё лучшее уже куплено', 'заходов без покупки вещей']);
      R.forEach((r, i) => row([i + 1, (r.lv / r.n).toFixed(1), r0(r.inc / n), ...['оружие', 'броня', 'заточка', 'стихия', 'зелья'].map((k) => r0((r.sp[k] || 0) / n)), r0(r.left / r.n), r0(100 * r.full / r.n) + '%', r0(100 * r.empty / r.vis) + '%'])); console.log('Остаток в конце кампании: ' + r0(end / n));
    }
  },
  // Доход и траты по городам: герой в обычных вещах, в школе и с целью собрать сет дальних земель. Когда собран полный сет и сколько боёв он стоил
  prices(n = 200) {
    const V = { knight: [{ str: 4, vit: 3, atk: 2, def: 1 }, 'mace'], wolf: [{ str: 4, vit: 4, atk: 2 }, 'axe'], scorpion: [{ agi: 4, vit: 3, atk: 2, str: 1 }, 'sword'], sea: [{ atk: 4, vit: 3, agi: 2, def: 1 }, 'spear'], praetor: [{ def: 4, vit: 3, str: 3 }, 'mace'], sun: [{ mag: 5, vit: 3, atk: 2 }, 'spear'] };
    const L = [['обычные вещи', null, 'боец'], ['школа фракийца', ['thraex'], 'боец']]; for (const s in V) L.push([G.SETS[s].name, [s, 'thraex'], s]);
    const D = [['умелый, равные', skilled, 1], ['умелый, опасные', skilled, 2], ['средний, равные', middle, 1], ['случайный, равные', random, 'страховка']], ks = ['оружие', 'броня', 'школа', 'сет', 'заточка', 'стихия', 'чары', 'зелья'];
    for (const [nm, goal, who] of L) for (const [dn, ai, diff] of D) {
      if (!mine()) continue; const R = G.CITIES.map(() => ({ n: 0, inc: 0, f: 0, sp: {}, left: 0 })), three = [], full = []; let end = 0, done = 0, F = 0;
      for (let i = 0; i < n; i++) {
        let last = null, city = 0, t3 = 0, t6 = 0; const b = V[who], x = campaign({ build: b ? b[0] : BUILDS[who], wt: b ? b[1] : undefined, ai, diff, max: 300, shop: { goal } }, (k, { h, L: B, st }) => {
          const r = R[Math.min(5, h.city)]; if (k === 'до лавки') { if (last != null) R[city].inc += h.gold - last; city = Math.min(5, h.city); }
          if (k !== 'перед боем') return; r.f++; for (const q in B) r.sp[q] = (r.sp[q] || 0) + B[q]; last = h.gold; if (st === 'champ' && !h.seenC) h.seenC = {}; if (st === 'champ' && !h.seenC[h.city]) { h.seenC[h.city] = 1; r.n++; r.left += h.gold; }
          if (goal) { const c = G.setCount(h, goal[0]), all = G.setParts(goal[0]).length, now = h.city + 1; if (c >= 3 && !t3) three.push(t3 = now); if (c >= all && !t6) full.push(t6 = now); }
        }); if (last != null) R[5].inc += x.h.gold - last; end += x.h.gold; done += x.done; F += x.n;
      }
      const av = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) + ' (' + r0(100 * a.length / n) + '%)' : '—'), used = ks.filter((k) => R.some((r) => r.sp[k]));
      console.log(`\n${nm}, ${dn}: дошли ${done}/${n}, боёв ${(F / n).toFixed(1)}, в конце ${r0(end / n)} монет${goal ? `; 3 вещи в городе ${av(three)}, полный набор в городе ${av(full)}` : ''}`);
      head(['Город', 'боёв', 'доход', 'за бой', ...used, 'всего трат', 'остаток у чемпиона']); R.forEach((r, i) => row([i + 1, (r.f / n).toFixed(1), r0(r.inc / n), r0(r.inc / r.f), ...used.map((k) => r0((r.sp[k] || 0) / n)), r0(used.reduce((a, k) => a + (r.sp[k] || 0), 0) / n), r0(r.left / (r.n || 1))]));
    }
  },
  curve(n = 250) {
    for (const [nm, ai] of [['умелый', skilled], ['средний', middle], ['случайный', random]]) {
      const R = G.CITIES.map(() => ({})), F = []; let mx = 0, dn = 0;
      for (let i = 0; i < n; i++) { let run = 0; const x = campaign({ build: BUILDS[['боец', 'ловкач', 'шоумен'][i % 3]], ai }, (k, d) => { if (k !== 'после боя') return; const q = (R[d.h.city][d.st] = R[d.h.city][d.st] || [0, 0, 0, 0]); q[0]++; q[1] += d.r.win; q[2] += d.r.t; q[3] += d.r.win ? d.r.hp : 0; run = d.r.win ? 0 : run + 1; mx = Math.max(mx, run); }); F.push(x.n); dn += x.done; }
      F.sort((a, b) => a - b); console.log(`\n${nm}: прошли ${dn}/${n}, боёв до финала: медиана ${F[n >> 1]}, у 90% не больше ${F[Math.floor(n * 0.9)]}, самая длинная серия поражений ${mx}`); head(['Город', 'обычные', 'полубосс', 'чемпион', 'ходов в обычном', 'ходов с чемпионом', 'здоровья после победы над чемпионом']);
      R.forEach((r, i) => { const p = (k) => r0(100 * r[k][1] / r[k][0]) + '%'; row([i + 1, p('norm'), p('semi'), p('champ'), (r.norm[2] / r.norm[0]).toFixed(1), (r.champ[2] / r.champ[0]).toFixed(1), r0(100 * r.champ[3] / r.champ[1]) + '%']); });
    }
  },
  variety(n = 250) {
    for (const [nm, ai, bs] of [['умелый воин', skilled, ['боец', 'ловкач', 'шоумен']], ['умелый маг', skilled, ['маг']], ['средний', middle, ['боец', 'ловкач', 'шоумен']]]) {
      const A = G.CITIES.map(() => ({})), U = G.CITIES.map(() => [0, 0, 0, 0]); let cur = new Set(), city = 0, used = 0;
      for (let i = 0; i < n; i++) campaign({ build: BUILDS[bs[i % bs.length]], ai, log: (a) => { A[city][a] = (A[city][a] || 0) + 1; if (a === 'ult') used++; cur.add(a); } }, (k, d) => { if (k === 'перед боем') { city = d.h.city; cur = new Set(); used = 0; } if (k === 'после боя') { const u = U[city]; u[0]++; u[1] += cur.size; u[2] += used; u[3] += d.r.t; } });
      console.log(`\n${nm}, ${n} кампаний: доля действий, %`); const ks = Object.keys(G.ACTIONS); head(['Город', ...ks.map((k) => G.ACTIONS[k].name), 'разных за бой', 'рёвов за бой', 'ходов']);
      A.forEach((a, i) => { const s = Object.values(a).reduce((x, y) => x + y, 0), u = U[i]; row([i + 1, ...ks.map((k) => r0(100 * (a[k] || 0) / s)), (u[1] / u[0]).toFixed(1), (u[2] / u[0]).toFixed(2), (u[3] / u[0]).toFixed(1)]); });
    }
  },
};
if (require.main === module) { const f = S[process.argv[2]]; if (!f) { console.log('Разделы: ' + Object.keys(S).join(', ')); process.exit(1); } f(process.argv[3] ? +process.argv[3] : undefined); }

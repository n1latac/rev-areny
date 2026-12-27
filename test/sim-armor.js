// Сравнение наборов брони: node test/sim-armor.js [боёв на клетку]. Один и тот же герой, меняются только вещи.
// Уровень врага подбирается так, чтобы в обычной броне выходило около половины побед: там разница видна лучше всего.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
require('../js/data.js'); require('../js/champs.js'); require('../js/logic.js');
const G = globalThis.G, N = +process.argv[2] || 1500, SL = Object.keys(G.SLOTS);
const builds = { боец: { str: 4, atk: 3, vit: 3, def: 1 }, ловкач: { atk: 3, agi: 3, str: 3, vit: 2 }, стена: { vit: 4, def: 3, str: 3 }, маг: { mag: 5, vit: 3, str: 1, atk: 1 } };
const smart = (b) => { // тот же порядок решений, что у «умного» бота в sim.js
  const i = b.intent, c = (a) => b.can(0, a), f = b.f[0], e = b.f[1];
  if (c('ult')) return 'ult'; if (f.hp < f.maxHp * 0.35) { if (c('potion')) return 'potion'; if (c('heal')) return 'heal'; }
  if (e.guard && c('kick')) return 'kick'; if (!b.has(1, 'sly') && i === 'power' && b.dist() <= b.range(1, 'power') && c('guard')) return 'guard';
  for (const s of ['bolt', 'ice', 'fireball']) if (f.stats.mag > f.stats.str && f.last !== s && c(s)) return s;
  const o = ['normal', 'power', 'quick'].filter((a) => c(a) && a !== f.last); if (o.length) return G.pick(o);
  return ['normal', 'quick', 'jump', 'fwd'].find(c) || 'rest';
};
const fight = (h, e, ai) => { const b = new G.Battle(h, e, G.CITIES[h.city]); let t = 0; while (!b.over && t++ < 200) { if (!b.heroStunned()) b.act(0, ai(b)); if (!b.over) b.enemyTurn(); if (!b.over) b.endRound(); } return b.over === 'win'; };
// Наборы: обычные вещи, пять вещей школы, три вещи школы плюс лучшие открытые трофеи в свободных слотах
const best = (city, t, slot) => Object.keys(G.TROPHIES).filter((k) => { const x = G.TROPHIES[k]; return x.slot === slot && x.city < city && x.tier <= t; }).pop();
function wear(kit, city, t) {
  const h = { armor: Object.fromEntries(SL.map((s) => [s, t])), worn: {} }, [s, mode] = kit.split('+'), tro = {}; for (const k of SL) { const id = best(city, t, k); if (id) tro[k] = id; }
  const free = mode === 'трофеи' ? Object.keys(tro).slice(0, s === 'обычная' ? 5 : 2) : [];
  for (const k of SL) if (free.includes(k)) { h.worn[k] = tro[k]; h.armor[k] = G.TROPHIES[tro[k]].tier; } else if (G.SCHOOLS[s]) h.worn[k] = s + ':' + t;
  return h;
}
const kits = ['обычная', 'обычная+трофеи', ...Object.keys(G.SCHOOLS), ...Object.keys(G.SCHOOLS).map((s) => s + '+трофеи')];

const hero = (b, bn, L, i, k) => {
  const h = G.newHero('x', {}, { str: 1, agi: 1, atk: 1, def: 1, vit: 1, cha: 1, mag: 1 }), city = Math.min(5, Math.floor(L / 4)), t = G.topTier(L); h.level = L; h.city = city; h.potions = 1; let p = 10 + (L - 1) * 4;
  while (p--) h.stats[Object.keys(b).sort((x, y) => h.stats[x] / b[x] - h.stats[y] / b[y])[0]]++;
  if (bn === 'маг') h.spells = ['fireball', 'heal', 'ice', 'bolt'].filter((s) => L >= G.SPELLS[s][4]);
  h.weapon = { type: Object.keys(G.WEAPONS)[i % 4], tier: t, up: 0, el: null }; return Object.assign(h, wear(k, city, t));
};
const FOES = ['боец', 'чемпион'], LV = [3, 8, 13, 19];
function cell(bn, L, foe, k, up, n) { let w = 0; for (let i = 0; i < n; i++) { const h = hero(builds[bn], bn, L, i, k); w += fight(h, foe === 'чемпион' ? G.makeChampion(h.city, up) : G.makeEnemy({ level: L + up, city: h.city }, 1), smart); } return 100 * w / n; }
if (!isMainThread) {
  const bn = workerData, out = [];
  for (const L of LV) for (const foe of FOES) { let up = 0; while (up < 24 && cell(bn, L, foe, 'обычная', up, 150) > 58) up++; out.push({ L, foe, up, row: Object.fromEntries(kits.map((k) => [k, cell(bn, L, foe, k, up, N)])) }); }
  parentPort.postMessage(out);
} else Promise.all(Object.keys(builds).map((b) => new Promise((ok, no) => new Worker(__filename, { workerData: b, argv: process.argv.slice(2) }).on('message', (o) => ok([b, o])).on('error', no)))).then((res) => {
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length, f = (d) => ((d >= 0 ? '+' : '') + d.toFixed(1)).padEnd(8), all = res.flatMap((r) => r[1]), d = (c, k) => c.row[k] - c.row['обычная'], top = {};
  console.log(`Доля побед против обычной брони, ${N} боёв на клетку, погрешность клетки ±${(98 / Math.sqrt(N)).toFixed(1)}\n${'набор'.padEnd(18)}всего   ${res.map((r) => r[0].padEnd(8)).join('')}${LV.map((l) => ('ур.' + l).padEnd(8)).join('')}${FOES.map((x) => x.padEnd(8)).join('')}`);
  for (const k of kits) console.log(k.padEnd(18) + f(avg(all.map((c) => d(c, k)))) + res.map((r) => f(avg(r[1].map((c) => d(c, k))))).join('') + LV.map((l) => f(avg(all.filter((c) => c.L === l).map((c) => d(c, k))))).join('') + FOES.map((x) => f(avg(all.filter((c) => c.foe === x).map((c) => d(c, k))))).join(''));
  for (const c of all) { const b = Object.keys(G.SCHOOLS).sort((x, y) => c.row[y] - c.row[x])[0]; top[b] = (top[b] || 0) + 1; }
  console.log(`Обычная броня: ${avg(all.map((c) => c.row['обычная'])).toFixed(0)}% побед. Лучшая школа по ${all.length} положениям:`, JSON.stringify(top));
});

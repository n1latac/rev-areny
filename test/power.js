// Сколько решают броня и характеристики: node test/power.js armor или stats [боёв]. Считает в несколько потоков, каждый раздел меньше минуты.
// JS=путь к другой папке js: те же бои на старых правилах, так сняты таблицы «до и после» в docs/BALANCE.md.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), path = require('path');
const JS = path.resolve(process.env.JS || path.join(__dirname, '../js')); for (const f of ['data', 'champs', 'logic']) require(path.join(JS, f + '.js'));
const G = globalThis.G, SL = Object.keys(G.SLOTS), ST = Object.keys(G.STATS), CITY = [0, 1, 2, 3, 4, 5], pick = G.pick;
// Герой своего класса: половина очков в характеристику оружия, остальное поровну в пользу бою
const OWN = { sword: { agi: 4, vit: 3, atk: 2, def: 1 }, axe: { str: 4, vit: 4, atk: 2 }, mace: { str: 4, vit: 3, atk: 2, def: 1 }, spear: { atk: 4, vit: 3, agi: 1, def: 2 }, маг: { mag: 5, vit: 3, str: 1, atk: 1 } };
const smart = (b) => {
  const c = (a) => b.can(0, a), f = b.f[0], e = b.f[1]; if (c('ult')) return 'ult';
  if (f.hp < f.maxHp * 0.35) { if (c('potion')) return 'potion'; if (c('heal')) return 'heal'; }
  if (e.guard && c('kick')) return 'kick'; if (!b.has(1, 'sly') && b.intent === 'power' && b.dist() <= b.range(1, 'power') && c('guard')) return 'guard';
  for (const s of ['bolt', 'ice', 'fireball']) if (f.last !== s && c(s)) return s;
  const o = ['normal', 'power', 'quick'].filter((a) => c(a) && a !== f.last); if (o.length) return pick(o);
  return ['normal', 'quick', 'jump', 'fwd'].find(c) || 'rest';
};
const middle = (b) => (Math.random() < 0.5 ? smart(b) : b.decide(0));
function fight(h, e, ai, m) {
  const b = new G.Battle(h, e, G.CITIES[h.city]); let t = 0; const eat = (l) => { if (m) for (const x of l || []) if (x.t === 'dmg' && x.w === 0) { m.ar += x.ar; m.all += x.ar + x.hp; if (x.ar && x.src === 'hit') m.hits++; } };
  while (!b.over && t++ < 300) { const s = b.heroStunned(); eat(s || b.act(0, ai(b))); if (!b.over) eat(b.enemyTurn()); if (!b.over) eat(b.endRound()); }
  if (m) { m.t += t; m.n++; } return b.over === 'win';
}
const deal = (h, bl, p) => { const ks = Object.keys(bl); while (p-- > 0) h.stats[ks.sort((x, y) => h.stats[x] / bl[x] - h.stats[y] / bl[y])[0]]++; };
function hero(cls, L, wear, opt = {}) {
  const wt = G.WEAPONS[cls] ? cls : opt.wt || pick(Object.keys(G.WEAPONS)), h = G.newHero('x', {}, Object.fromEntries(ST.map((k) => [k, 1])), wt), t = G.topTier(L);
  h.level = L; h.city = Math.min(5, Math.floor(L / 4)); h.potions = 1; deal(h, opt.build || OWN[cls], 10 + (L - 1) * 4 - (opt.less || 0)); if (opt.more) for (const k in opt.more) h.stats[k] += opt.more[k];
  if (h.stats.mag > 8) h.spells = ['fireball', 'heal', 'ice', 'bolt'].filter((s) => L >= G.SPELLS[s][4]);
  h.weapon.tier = opt.tier ?? Math.min(t, G.openTier(h, wt)); for (const k of SL) h.armor[k] = { нет: 0, обычная: Math.max(L < 5 ? 0 : 1, t - 1), лучшая: t }[wear]; if (wear === 'обычная' && L < 5) h.armor.body = h.armor.legs = 1; return h;
}
const pct = (x) => Math.round(100 * x);
const JOBS = {
  // Один и тот же герой без брони, в обычной (ступень позади новинки) и в лучшей по уровню
  armor: (cls, n) => CITY.map((c) => { const L = c * 4 + 3, r = { c }; for (const w of ['нет', 'обычная', 'лучшая']) { const m = { ar: 0, all: 0, hits: 0, t: 0, n: 0 }; let a = 0, z = 0, d = 0; for (let i = 0; i < n; i++) { const h = hero(cls, L, w); a += fight(h, G.makeEnemy(h, 1), middle, m); d += fight(h, G.makeEnemy(h, 2), middle, m); z += fight(h, G.makeChampion(c), middle, m); } const h = G.derive(hero(cls, L, w)); r[w] = { eq: a / n, hard: d / n, champ: z / n, hits: m.hits / m.n, share: m.ar / m.all, t: m.t / m.n, ar: h.maxAr, hp: h.maxHp }; } return r; }),
  // Что дают 12 очков: базовый герой недобрал 12 очков, его соперник подобран на половину побед, затем все 12 уходят в одну характеристику
  stats: (cls, n) => [7, 13, 21].map((L) => { const mk = (k) => hero(cls, L, 'обычная', { less: 12, more: k ? { [k]: 12 } : {}, tier: Math.max(1, G.topTier(L) - 1) }); let up = -Math.round(L * 0.7); const e = () => G.makeChampion(Math.min(5, Math.floor(L / 4)), up), w = (k, n) => { let a = 0; for (let i = 0; i < n; i++) a += fight(mk(k), e(), middle); return a / n; }; while (up < 40 && w(null, 400) > 0.5) up++; const b = w(null, n * 2); return { L, b, up, d: Object.fromEntries(ST.map((k) => [k, w(k, n) - b])) }; }),
};
if (!isMainThread) { const [job, cls, n] = workerData; parentPort.postMessage(JOBS[job](cls, n)); return; }
const job = process.argv[2] || 'armor', N = +process.argv[3] || (job === 'stats' ? 700 : 600);
Promise.all(Object.keys(OWN).map((c) => new Promise((ok, no) => new Worker(__filename, { workerData: [job, c, N], argv: process.argv.slice(2) }).on('message', (o) => ok([c, o])).on('error', no)))).then((R) => {
  const nm = (c) => (G.WEAPONS[c] ? G.WEAPONS[c].name : 'Маг'), W = ['нет', 'обычная', 'лучшая'], avg = (l) => l.reduce((a, x) => a + x, 0) / l.length;
  if (job === 'armor') {
    const line = (t, l) => console.log(`| ${t} | ` + ['eq', 'hard', 'champ'].map((k) => W.map((w) => pct(avg(l.map((r) => r[w][k])))).join(' / ')).join(' | ') + ' | ' + W.map((w) => avg(l.map((r) => r[w].hits)).toFixed(1)).join(' / ') + ' | ' + W.map((w) => pct(avg(l.map((r) => r[w].share)))).join(' / ') + ' | ' + W.map((w) => avg(l.map((r) => r[w].t)).toFixed(1)).join(' / ') + ' | ' + W.map((w) => Math.round(avg(l.map((r) => r[w].ar)))).join(' / ') + ' из ' + Math.round(avg(l.map((r) => r[W[0]].hp))) + ' |');
    console.log('Без брони / обычная / лучшая\n| | равный, % | опасный, % | чемпион, % | ударов в броню за бой | доля урона в броню, % | ходов | броня и здоровье |\n|---|---|---|---|---|---|---|---|');
    for (const c of CITY) line('Город ' + (c + 1), R.map((r) => r[1][c])); for (const [c, l] of R) line(nm(c), l); line('Всего', R.flatMap((r) => r[1]));
  } else {
    console.log('Прибавка побед от 12 очков в одну характеристику, пунктов (соперник подобран на 50%)\n| | ' + ST.map((k) => G.STATS[k][0]).join(' | ') + ' |\n|---' + '|---'.repeat(ST.length) + '|');
    const line = (t, l) => console.log(`| ${t} | ` + ST.map((k) => { const v = Math.round(100 * avg(l.map((r) => r.d[k]))); return (v > 0 ? '+' : '') + v; }).join(' | ') + ' |');
    for (const [c, l] of R) line(nm(c), l); [7, 13, 21].forEach((L, i) => line('Уровень ' + L, R.map((r) => r[1][i]))); line('Всего', R.flatMap((r) => r[1]));
  }
});

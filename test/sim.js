// Баланс-симуляция: node test/sim.js — боты проходят кампанию целиком.
require('../js/data.js'); require('../js/champs.js'); require('../js/logic.js');
const G = globalThis.G, N = 300;
const builds = { боец: { str: 4, atk: 3, vit: 3, def: 1 }, ловкач: { atk: 3, agi: 3, str: 3, vit: 2 }, маг: { mag: 5, vit: 3, str: 1, atk: 1 }, шоумен: { cha: 3, str: 3, atk: 3, vit: 3 } };

function smart(b) {
  const i = b.intent, c = (a) => b.can(0, a), f = b.f[0], e = b.f[1], hide = b.has(1, 'sly');
  if (c('ult')) return 'ult';
  if (f.hp < f.maxHp * 0.35) { if (c('potion')) return 'potion'; if (c('heal')) return 'heal'; }
  if (e.guard && c('kick')) return 'kick';
  if (!hide && i === 'power' && b.dist() <= b.range(1, 'power') && c('guard') ) return 'guard';
  for (const s of ['bolt', 'ice', 'fireball']) if (f.stats.mag > f.stats.str && f.last !== s && c(s)) return s;
  const o = ['normal', 'power', 'quick'].filter((a) => c(a) && a !== f.last);
  if (o.length) return G.pick(o);
  for (const a of ['normal', 'quick', 'jump', 'fwd']) if (c(a)) return a;
  return 'rest';
}
const dumb = (b) => b.decide(0);
function fight(h, e, ai) {
  const b = new G.Battle(h, e, G.CITIES[h.city]); let t = 0;
  while (!b.over && t++ < 200) {
    if (!b.heroStunned()) { const a = ai(b); if (!b.can(0, a) && a !== 'rest') throw Error('нелегально ' + a); b.act(0, a); }
    if (!b.over) b.enemyTurn();
    if (!b.over) b.endRound();
    for (const f of b.f) if (![f.hp, f.ar, f.st, f.mp, f.pos].every((x) => Number.isFinite(x) && x >= 0)) throw Error('битое состояние');
    if (b.f[0].pos >= b.f[1].pos) throw Error('бойцы прошли сквозь друг друга');
  }
  if (t >= 200) throw Error('бесконечный бой');
  return { b, t };
}
function shop(h, wt) {
  const m = G.discount(h), S = process.env.SET; // SET=murm|thraex|secutor|retiar: бот одевается у одной школы
  for (let go = true; go;) {
    go = false;
    for (let t = 7; t > h.weapon.tier; t--) { const p = Math.round(G.weaponPrice(t) * m); if (G.reqLevel(t) <= h.level && p <= h.gold) { h.gold -= p; h.weapon = arm({ type: wt, tier: t, up: 0, el: h.weapon.el }); go = true; break; } }
    for (const s in G.SLOTS) for (let t = 7; t > h.armor[s]; t--) { const p = Math.round((S ? G.garbPrice : G.armorPrice)(s, t) * m); if (G.reqLevel(t) <= h.level && p <= h.gold) { h.gold -= p; h.armor[s] = t; if (S) h.worn[s] = S + ':' + t; else delete h.worn[s]; go = true; break; } }
  }
}
// ARMS=1: бот берёт второе оружие уровня, когда оно есть
const arm = (w) => { const l = process.env.ARMS ? G.armIds(w.type, w.tier) : []; if (l.length) w.v = G.pick(l); return w; };
// TROPHY=1: бот вдобавок скупает все открытые трофеи своего типа, проверка, что они не ломают баланс
function trophies(h, wt) {
  for (const id of h.trophies) { const t = G.TROPHIES[id], W = t.slot === 'weapon', p = Math.round(G.trophyPrice(id) * G.discount(h)); if (G.reqLevel(t.tier) > h.level || p > h.gold || (W ? t.type !== wt || t.tier < h.weapon.tier || h.weapon.tr === id : t.tier < h.armor[t.slot] || h.worn[t.slot] === id)) continue; h.gold -= p; if (W) h.weapon = { type: wt, tier: t.tier, up: 0, el: t.el || null, tr: id }; else { h.armor[t.slot] = t.tier; h.worn[t.slot] = id; } }
}
function spend(h, b) {
  const sum = Object.values(b).reduce((a, x) => a + x, 0);
  while (h.points > 0) { let k = Object.keys(b).sort((x, y) => h.stats[x] / b[x] - h.stats[y] / b[y])[0]; h.stats[k]++; h.points--; }
}
for (const [ainame, ai] of [['умный', smart], ['случайный', dumb]]) for (const bn in builds) {
  const res = G.CITIES.map(() => ({ w: 0, n: 0, cw: 0, cn: 0, sw: 0, sn: 0, t: 0, lv: 0, gold: 0 })); let done = 0;
  for (let i = 0; i < N; i++) {
    const h = G.newHero('x', {}, { str: 1, agi: 1, atk: 1, def: 1, vit: 1, cha: 1, mag: 1 }); h.points = 10;
    const wt = G.pick(Object.keys(G.WEAPONS)); let tries = 0;
    while (h.city < 6 && tries++ < 150) {
      spend(h, builds[bn]);
      if (bn === 'маг') h.spells = ['fireball', 'heal', 'ice', 'bolt'].filter((s) => h.level >= G.SPELLS[s][4]);
      shop(h, wt); if (process.env.TROPHY) trophies(h, wt); h.potions = 2;
      const st = G.stage(h), ch = st === 'champ', sm = st === 'semi', R = res[h.city];
      const e = ch ? G.makeChampion(h.city) : sm ? G.makeSemi(h.city) : G.makeEnemy(h, 1), { b, t } = fight(h, e, ai), won = b.over === 'win';
      if (ch) { R.cn++; R.cw += won; R.lv += h.level; } else if (sm) { R.sn++; R.sw += won; } else { R.n++; R.w += won; R.t += t; }
      if (won) {
        const r = G.rewards(h, e, b.crowd, false); h.gold += r.gold; G.addXp(h, r.xp);
        if (ch || sm) G.unlock(h, h.city, ch ? 'champ' : 'semi');
        if (sm) h.wins = G.WINS_NEEDED; else if (ch) { h.city++; h.wins = 0; const free = Object.keys(G.RELICS).filter((x) => !h.relics.includes(x)); h.relics.push(G.pick(free)); } else h.wins++;
      } else { h.gold = Math.round(h.gold * 0.85); G.addXp(h, Math.round(e.xp * 0.25)); }
    }
    if (h.city >= 6) done++;
  }
  console.log(`\n${ainame} / ${bn}: прошли ${done}/${N}`);
  console.log(res.map((r, i) => `  г${i + 1}: бои ${(100 * r.w / r.n) | 0}% (${(r.t / r.n).toFixed(1)} ход.), полубосс ${(100 * r.sw / r.sn) | 0}%, чемпион ${(100 * r.cw / r.cn) | 0}% на ур.${(r.lv / r.cn).toFixed(1)}`).join('\n'));
}

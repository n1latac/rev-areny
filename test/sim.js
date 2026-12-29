// Баланс-симуляция: node test/sim.js — боты проходят кампанию целиком. ONLY=случайный/шоумен или ONLY=маг берёт часть ботов, части можно запускать одновременно.
require('../js/data.js'); require('../js/champs.js'); require('../js/logic.js');
const G = globalThis.G, N = 300;
const builds = { боец: { str: 4, atk: 3, vit: 3, def: 1 }, ловкач: { atk: 3, agi: 3, str: 3, vit: 2 }, маг: { mag: 5, vit: 3, str: 1, atk: 1 }, шоумен: { cha: 3, str: 3, atk: 3, vit: 3 } };

const ones = () => ({ str: 1, agi: 1, atk: 1, def: 1, vit: 1, cha: 1, mag: 1 });
// ---------- Правила 1.3: быстрая проверка перед кампаниями ----------
{
  const ok = (x, t) => { if (!x) throw Error('правило нарушено: ' + t); }, H = (st, type, o) => Object.assign(G.newHero('x', {}, Object.assign(ones(), st), type), o);
  ok(G.canWield(H({}), 'sword', 1) && !G.canWield(H({ agi: 5 }), 'sword', 2) && G.canWield(H({ agi: 6 }), 'sword', 2), 'порог ловкости у мечей');
  ok(!G.canWield(H({ str: 10, vit: 9 }), 'axe', 3) && G.canWield(H({ str: 10, vit: 10 }), 'axe', 3), 'топоры: сила и живучесть пополам');
  for (const t of Object.keys(G.WEAPONS)) for (let q = 2; q <= 7; q++) ok(!G.canWield(H({}, t, { level: 99 }), t, q), 'оружие открывает только характеристика, уровень не помогает: ' + t + ' ' + q);
  for (const v in G.ARMS) { const A = G.ARMS[v]; if (A.tier > 1) ok(!G.canWield(H({}, A.type, { level: 99, city: 5 }), A.type, A.tier, v) && G.canWield(H(Object.fromEntries(G.skillKeys({ type: A.type, v }).map((k) => [k, G.NEED[A.tier]]))), A.type, A.tier, v), 'порог второго и сетового оружия: ' + v); }
  // числа в описаниях характеристик совпадают с правилами
  for (const k in G.STATS) for (const n of [1, 14, 60]) { const h = H({ [k]: n }), F = G.statFacts(h, k); ok(F.length >= 2 && F.every((f) => Number.isFinite(f.v) && Number.isFinite(f.d) && (f.max ? f.d === 0 : f.d >= 0)), 'описание характеристики ' + k + ' ' + n); }
  { const h = H({ vit: 5, mag: 5 }), a = G.statFacts(h, 'vit')[0], b = G.derive(H({ vit: 6, mag: 5 })).maxHp; ok(a.v === G.derive(H({ vit: 5, mag: 5 })).maxHp && a.v + a.d === b, 'прибавка здоровья за очко'); }
  ok(G.weaponAdvice(H({ str: 20 }, 'sword', { level: 13 })).type === 'mace' && G.weaponAdvice(H({ cha: 20 }, 'sword', { level: 13 })).respec && !G.weaponAdvice(H({ agi: 15 }, 'sword', { level: 13 })), 'совет об отставшем оружии');
  ok(Math.abs(G.power(H({ str: 20 }, 'sword')) - 2) < 1e-9 && Math.abs(G.power(H({ str: 20 }, 'mace')) - 2.2) < 1e-9, 'урон от характеристики класса');
  const p = G.respec(H({ str: 7, cha: 4 }, 'mace', { points: 2 })); ok(p.points === 11 && p.stats.str === 1 && p.stats.cha === 1, 'сброс возвращает все очки');
  // броня и характеристики 1.6
  for (const k in G.STATS) for (const n of [1, 5, 12, 24]) { const f = G.statFacts(H({ [k]: n }, 'spear', { level: 12 }), k)[0]; ok(f.d > 0, 'очко сразу что-то даёт: ' + k + ' ' + n); }
  for (const t in G.WEAPONS) ok(G.power(H({ str: 9 }, t)) > G.power(H({ str: 8 }, t)) + 0.0199, 'сила помогает любому оружию: ' + t);
  const clad = (st, t, o) => H(st, 'sword', Object.assign({ level: 12, armor: { head: t, body: t, arms: t, legs: t, shield: t } }, o)), arOf = (h) => G.derive(h).maxAr;
  ok([2, 3, 4, 5, 6, 7].every((t) => arOf(clad({}, t)) >= arOf(clad({}, t - 1)) + 50) && arOf(clad({ def: 11 }, 4)) > arOf(clad({}, 4)) && arOf(clad({ str: 11 }, 4)) > arOf(clad({}, 4)), 'ступени брони, защита и сила заметны');
  ok(arOf(clad({}, 4, { relics: ['iron'] })) > arOf(clad({}, 4)) && G.armorHits(clad({}, 4)) > G.armorHits(clad({}, 3)) && G.armorHits(clad({}, 0)) === 0, 'сколько ударов держит броня');
  { // прежние формулы 1.5: броня, крит, рёв и зелье старого героя не слабее. Урон не слабее у всех, кроме топоров с перекосом в живучесть (с 1.7 она даёт им меньше)
    const was = { ar: (s, t) => (t ? Math.round(G.SLOTS[s][1] * (0.1 + 0.9 * t)) : 0), pow: (h) => 1 + 0.06 * Math.max(G.skill(h.stats, h.weapon), Math.max(h.stats.str, h.stats.agi, h.stats.atk) / 2) };
    for (let i = 0; i < 500; i++) { const st = {}; for (const k in G.STATS) st[k] = 1 + Math.floor(Math.random() * 30); const h = clad(st, 1 + i % 7, { weapon: { type: Object.keys(G.WEAPONS)[i % 4], tier: i % 8 } }); let a = 0; for (const s in G.SLOTS) a += was.ar(s, h.armor[s]); ok(arOf(h) > a && (h.weapon.type === 'axe' && st.vit > st.str || G.power(h) >= was.pow(h) - 1e-9) && G.critOf(st) >= Math.min(20, st.atk * 0.5) && G.cheerOf(st) >= Math.min(0.8, st.cha * 0.03) && G.potionOf(st) >= 0.4, 'старый герой не слабее'); }
    // здоровье с 1.7: у героя, вложившего в живучесть до трети очков, оно почти прежнее, большой перекос теряет, но не обесценивается, и такому герою положен один бесплатный сброс
    for (let L = 1; L <= 30; L++) for (const part of [0, 0.1, 0.2, 0.3, 0.5, 1]) { const v = Math.round(1 + part * (10 + 4 * (L - 1))), hp = G.derive(H({ vit: v }, 'sword', { level: L })).maxHp, old = 40 + 12 * v + 6 * L; ok(hp >= old * (part <= 0.3 ? 0.84 : part <= 0.5 ? 0.7 : 0.45) && G.derive(H({ vit: v + 12 }, 'sword', { level: L })).maxHp >= hp + 12, 'здоровье старого героя: уровень ' + L + ', живучесть ' + v); }
    const o = H({ vit: 40, str: 9 }, 'axe', { level: 12, respecs: 2 }), full = G.respecPrice(o); delete o.rules; G.migrateRules(o); ok(o.freeRespec && G.price(o, G.respecPrice(o)) === 0, 'старому герою один сброс бесплатно');
    G.respec(o); ok(o.points === 47 && !o.freeRespec && G.respecPrice(o) === full && !G.migrateRules(o).freeRespec && !G.migrateRules(H({ vit: 9 })).freeRespec, 'бесплатный сброс только один, новому герою не положен');
    const e = JSON.parse(JSON.stringify(G.makeEnemy(H({}, 'sword', { level: 12, city: 2 }), 2))); e.maxAr = 40; G.derive(e); ok(e.maxAr !== 40 && new G.Battle(H({}), e, G.CITIES[2]).f[1].ar === e.maxAr, 'враг со старой афиши получает нынешнюю броню'); }
  { // второе дыхание последнего чемпиона
    const q = new G.Battle(H({ vit: 40 }, 'sword', { level: 24, city: 5 }), G.makeChampion(5), G.CITIES[5]), E = q.f[1], R0 = Math.random; q.f[0].pos = 4; E.pos = 5; E.ar = 0; q.damage(1, 1e5);
    ok(!q.over && E.revived && E.hp === Math.round(E.maxHp * G.RISE.hp) && E.ar === Math.round(E.maxAr * G.RISE.ar) && q.f[0].pos === 2, 'император встаёт и отбрасывает героя');
    const fire = (guard, m) => { q.f[0].guard = guard; q.f[0].hp = q.f[0].maxHp; q.ev = []; q.f[0].stats.mag = m; q.flame(1, 100); return q.ev.length ? q.ev[0].hp + q.ev[0].ar : 0; };
    ok(fire(false, 1) > 0 && fire(true, 1) === 0 && fire(false, 50) < fire(false, 1), 'огонь: стойка спасает, магия ослабляет'); q.f[0].guard = false; q.f[0].pos = 4; q.ev = []; Math.random = () => 0.999; q.strike(1, 'normal'); Math.random = R0; ok(q.ev.some((e) => e.res === 'miss') && q.ev.some((e) => e.src === 'burn'), 'огонь обжигает и при промахе');
    for (let i = 0; i < 300; i++) ok(q.decide(1) !== 'guard', 'во второй фазе не защищается'); q.damage(1, 1e5); ok(q.over === 'win', 'второй раз император не встаёт'); ok([0, 1, 2, 3, 4].every((i) => !G.makeChampion(i).rise), 'второе дыхание только у последнего'); }
  // большое оружие и сет на временных записях, в игру они не попадают
  const S = Object.keys(G.SETS)[0], items = G.SETS[S].items; G.ARMS.tmpBig = { type: 'sword', tier: 5, name: 'проба', note: '', fx: {}, big: 1, set: 'tmp' }; G.SETS.tmp = { name: 'проба', ar: 1, far: 1, note: '', fx: {}, weapon: 'tmpBig', steps: [[3, { st: 5 }, ''], [6, { dmg: 0.1 }, '']], items };
  const full = H({}, 'sword', { city: 4, armor: { head: 5, body: 5, arms: 5, legs: 5, shield: 5 }, worn: Object.fromEntries(Object.keys(items).map((k) => [k, 'tmp:5'])) }), one = G.derive(Object.assign({}, full)).maxAr;
  full.weapon = { type: 'sword', tier: 5, up: 0, el: null, v: 'tmpBig' }; const b = new G.Battle(full, G.makeEnemy(full, 1), G.CITIES[0]);
  ok(Math.abs(b.f[0].maxAr - one + G.garbVal('shield', 'tmp', 5) * G.wearMul(full.stats)) <= 1 && !b.f[0].armor.shield && !b.f[0].worn.shield, 'щит за большим оружием не защищает и не рисуется');
  ok(full.worn.shield === 'tmp:5' && G.setCount(full, 'tmp') === 6 && b.f[0].tx.dmg === 0.1, 'щит остаётся вещью набора'); ok(b.cost(0, 'normal') > new G.Battle(H({}), G.makeEnemy(full, 1), G.CITIES[0]).cost(0, 'normal'), 'большое оружие тяжелее');
  ok(!G.partOpen(H({}), 'tmp', 'arms') && G.partOpen(H({}), 'tmp', 'weapon') && !G.armIds('sword').includes('tmpBig'), 'сет открывается по частям и не лежит на обычной полке');
  const f = G.makeFar(full, 'tmp'); ok(G.setCount(f, 'tmp') === 6 && new G.Battle(H({}), f, G.CITIES[1]).f[1].tx.dmg === 0.1, 'гость из дальних земель дерётся в полном сете');
  delete G.ARMS.tmpBig; delete G.SETS.tmp;
  // цены и открытие 1.4
  for (const s in G.SETS) { const S = G.SETS[s]; ok(S.cost > 1 && (S.far ? S.city >= 1 && S.city <= 4 : S.lvl > 1), 'у набора есть цена и открытие: ' + s); for (const k of G.setParts(s).filter((x) => x !== 'weapon')) ok(!G.partOpen(H({}), s, k) && G.partOpen(H({}, 'sword', { level: 22, city: 5 }), s, k), 'часть закрыта в начале и открыта в конце: ' + s + ' ' + k); }
  ok([1, 2, 3, 4, 5, 6, 7].every((t) => G.topTier(G.reqLevel(t)) === t && (t < 2 || G.topTier(G.reqLevel(t) - 1) === t - 1)), 'ступени брони открываются по порядку');
  const old = H({}, 'sword', { level: 4, armor: { head: 2, body: 0, arms: 0, legs: 1, shield: 0 }, worn: { head: 'thraex:2' } }); ok(G.garbTier(old, 'thraex', 'head') === 2 && G.derive(old).maxAr > 0, 'купленное в 1.3 не ухудшается');
  // особая броня на временных записях, настоящие записи G.WEAR не нужны
  const W0 = G.WEAR; G.WEAR = { tmpA: { slot: 'head', tier: 3, name: 'проба', note: '', fx: { crit: 4, dodge: -2 } }, tmpB: { slot: 'head', tier: 3, name: 'проба', note: '', fx: { hp: 0.1 } } };
  const w = H({ vit: 10 }, 'sword', { level: 8, gold: 5000 }), hp0 = G.derive(w).maxHp; Object.assign(w, G.dressed(w, 'head', 'wear:tmpB'));
  ok(w.worn.head === 'wear:tmpB' && w.armor.head === 3 && G.fxOf(w).hp === 0.1 && G.derive(w).maxHp > hp0 && G.armorItem('head', 'wear:tmpB').ar === G.armorVal('head', 3), 'особая броня надевается и действует');
  ok(G.wearPrice('tmpA') === G.armorPrice('head', 3) && G.wearPrice('tmpB') > G.wearPrice('tmpA') && G.tradeA(w, 'head') === Math.round(G.wearPrice('tmpB') * 0.3), 'цена и зачёт особой брони'); ok(!Object.assign({}, w, G.dressed(w, 'head', 4)).worn.head, 'обычная вещь сменяет особую');
  let seen = 0; for (let i = 0; i < 600; i++) { const e = G.makeEnemy(H({}, 'sword', { level: 8, city: 2 }), 1); if (G.wearOf(e.worn.head)) { seen++; if (G.wearOf(e.worn.head).tier !== e.armor.head || G.fxOf(e).hp || G.fxOf(e).crit) throw Error('особая броня у врага не облик'); } } ok(seen > 5, 'особая броня встречается у врагов');
  if (W0) G.WEAR = W0; else delete G.WEAR; ok(G.derive(w).maxAr > 0 && G.fxOf(w).hp === 0, 'без записи вещь считается обычной');
  // приёмы оружия и доспехов 1.8: каждый включаем поодиночке при предсказуемой случайности
  { const R0 = Math.random, foe = G.makeEnemy(H({}, 'sword', { level: 10, city: 1 }), 1), src = JSON.stringify([G.ARMS, G.WEAR, G.TROPHIES, G.SETS, G.RELIC_FX]);
    for (const k of G.PERKS) ok(src.includes('"' + k + '":'), 'приём есть хотя бы у одной вещи: ' + k);
    // mine приёмы героя, his приёмы врага, r случайность: 0.5 попадание без крита, 0 всё удаётся
    const duel = (mine, his, a, o = {}) => { Math.random = () => 0.5; const b = new G.Battle(H({ str: 10, atk: 20 }, 'sword', { level: 10 }), JSON.parse(JSON.stringify(foe)), Object.assign({}, G.CITIES[1], { edge: null, ice: 0, loud: 0 })), [A, D] = b.f; for (const f of b.f) { f.hp = f.maxHp = 1e5; f.ar = 0; for (const k in f.tx) f.tx[k] = 0; f.relics = []; } Object.assign(A.tx, mine); Object.assign(D.tx, his); A.pos = 4; D.pos = o.gap ? 4 + o.gap : 5; D.weapon = { type: 'sword', tier: 3, up: 0, el: null }; if (o.prep) o.prep(b, A, D); b.ev = []; Math.random = () => (o.r == null ? 0.5 : o.r); if (a) b.strike(0, a); Math.random = R0; return { b, A, D, lost: 1e5 - D.hp, mine: 1e5 - A.hp }; };
    const more = (k, v, a, o) => duel({ [k]: v }, {}, a, o).lost > duel({}, {}, a, o).lost, guard = { prep: (b, A, D) => { D.guard = true; } };
    ok(more('flail', 1, 'normal', guard) && !duel({ flail: 1 }, {}, 'power', guard).mine && duel({}, {}, 'power', guard).mine > 0, 'цеп бьёт мимо стойки'); ok(more('finish', 0.3, 'normal', { prep: (b, A, D) => { D.hp = 3e4; } }) && !more('finish', 0.3, 'normal'), 'добивание только по раненому');
    ok(more('first', 0.5, 'normal') && !more('first', 0.5, 'normal', { prep: (b, A) => { A.opened = true; } }), 'первый укол один раз'); ok(more('leap', 0.4, 'jump') && more('ult', 0.3, 'ult') && more('jav', 0.6, 'jav') && !more('leap', 0.4, 'normal'), 'прыжок, рёв и дротик сильнее');
    ok(duel({ slip: 0.5 }, {}, 'normal', { prep: (b, A, D) => { D.ar = D.maxAr = 9e4; } }).lost > duel({}, {}, 'normal', { prep: (b, A, D) => { D.ar = D.maxAr = 9e4; } }).lost, 'клинок проходит сквозь броню');
    ok(duel({ hook: 1 }, {}, 'power', { gap: 2 }).b.dist() === 1 && duel({}, {}, 'power').b.dist() === 2 && duel({ shove: 1 }, {}, 'power').b.dist() === 3 && duel({ shove: 1 }, { root: 1 }, 'power').b.dist() === 2, 'крюк, толчок и упор');
    ok(duel({ strip: 100 }, {}, 'normal', guard).D.fx.stun && duel({ toll: 100 }, {}, 'power').D.fx.stun && duel({}, { gaze: 100 }, 'normal', guard).A.fx.stun && duel({}, { brace: 1 }, 'normal', guard).A.pos === 3, 'срыв стойки, звон, взгляд и отпор');
    ok(more('twice', 100, 'quick') && more('jolt', 0.5, 'normal', { r: 0 }) && !more('jolt', 0.5, 'normal'), 'второй укол и молния'); ok(duel({}, { chill: 10 }, 'normal').A.st < duel({}, {}, 'normal').A.st && duel({}, { scald: 0.2 }, 'normal').mine > 0 && duel({ vkick: 1 }, {}, 'kick').D.fx.poison, 'холод, жар и ядовитый пинок');
    const om = duel({}, { omen: 1 }, 'normal'); ok(!om.lost && (Math.random = () => 0.5, om.b.strike(0, 'normal'), Math.random = R0, om.D.hp < 1e5), 'ворон отвлекает один раз'); ok(duel({ step: 1 }, {}).b.stepRange(0) === duel({}, {}).b.stepRange(0) + 1, 'длинный шаг');
    const rg = duel({ regen: 0.01 }, {}, null, { prep: (b, A) => { A.hp = 5e4; } }); rg.b.endRound(); ok(rg.A.hp > 5e4, 'лечение по капле'); }
  // реликвии на выбор: три разные, одна подходит; вещи наборов лежат на обычных полках
  for (const s in G.STATS) for (let i = 0; i < 60; i++) { const h = H({ [s]: 20 }, 'sword', { relics: ['vamp', 'eye'] }), o = G.relicOffer(h); ok(o.length === 3 && new Set(o).size === 3 && o.every((k) => !h.relics.includes(k)) && o.some((k) => G.suits(h).includes(k)), 'выбор реликвий: ' + s); }
  for (const s in G.SETS) { const v = G.SETS[s].weapon; if (v && G.ARMS[v]) ok(G.setArms(G.ARMS[v].type, G.ARMS[v].tier).concat(G.armIds(G.ARMS[v].type, G.ARMS[v].tier)).includes(v), 'оружие набора на полке: ' + s); }
  // особые свойства полных сетов: каждое проверяем настоящим сетом при предсказуемой случайности
  const R = Math.random, suit = (id, st = {}) => { const a = G.ARMS[G.SETS[id].weapon]; return H(Object.assign({ str: 10, agi: 10, atk: 10, def: 10, vit: 10, mag: 10 }, st), a.type, { level: 16, city: 4, weapon: { type: a.type, tier: a.tier, up: 0, el: null, v: G.SETS[id].weapon }, armor: { head: 5, body: 5, arms: 5, legs: 5, shield: 5 }, worn: Object.fromEntries(Object.keys(G.SLOTS).map((x) => [x, id + ':5'])) }); };
  const duel = (id, roll) => { const h = suit(id), d = H({ vit: 40 }, 'sword', { level: 16, armor: { head: 5, body: 5, arms: 5, legs: 5, shield: 5 } }), q = new G.Battle(h, d, G.CITIES[0]); q.f[0].pos = 4; q.f[1].pos = 5; Math.random = () => roll; return q; };
  let q = duel('knight', 0.3); q.strike(0, 'power'); const cut = q.ev.find((e) => e.t === 'dmg'); q = duel('knight', 0.3); q.f[0].tx.pierce = 0; q.strike(0, 'power'); const dull = q.ev.find((e) => e.t === 'dmg'); ok(cut.hp > dull.hp && cut.ar < dull.ar, 'рыцарь пробивает часть брони');
  q = duel('wolf', 0.5); const calm = q.base(0); q.f[0].hp = 1; ok(q.base(0) > calm * 1.15, 'раненый волк бьёт сильнее');
  q = duel('scorpion', 0.01); q.strike(0, 'normal'); ok(q.f[1].fx.poison, 'критический удар скорпиона отравляет'); q = duel('scorpion', 0.6); q.strike(0, 'normal'); ok(!q.f[1].fx.poison && !q.f[1].fx.bleed, 'обычный удар скорпиона не отравляет');
  q = duel('sea', 0.1); q.strike(0, 'normal'); ok(q.f[1].fx.snare && !q.can(1, 'back') && !q.can(1, 'fwd') && !q.can(1, 'jump') && q.range(1, 'normal') === 1 && q.can(1, 'normal'), 'сеть держит на месте, но бить не мешает'); q.endRound(); ok(!q.f[1].fx.snare, 'сеть держит врага один ход');
  q = duel('sea', 0.1); q.f[1].tx.snare = 20; q.strike(1, 'normal'); q.endRound(); ok(q.f[0].fx.snare, 'сеть врага доживает до хода героя'); q.endRound(); ok(!q.f[0].fx.snare, 'и потом спадает');
  q = duel('praetor', 0.3); q.f[0].guard = true; q.strike(1, 'normal'); ok(q.f[1].ar < q.f[1].maxAr, 'преторианец отвечает на удар в щит'); q = duel('knight', 0.3); q.f[0].guard = true; q.strike(1, 'normal'); ok(q.f[1].ar === q.f[1].maxAr, 'без сета ответа нет');
  q = duel('sun', 0.3); q.f[0].mp = 0; q.strike(0, 'normal'); ok(q.f[0].mp === 12, 'удар жреца возвращает ману'); Math.random = R;
  ok(G.canWield(H({ str: 25 }), 'sword', 6, 'oath') && !G.canWield(H({ agi: 25 }), 'sword', 6, 'oath') && G.canWield(H({ def: 25 }), 'sword', 6, 'aquila') && G.canWield(H({ mag: 25 }), 'spear', 6, 'dawn'), 'оружие сета служит характеристике своего сета');
  for (let i = 0; i < 400; i++) { const e = G.makeEnemy(H({}, 'sword', { level: 22, city: 5 }), 1); if (G.isBig(e.weapon) || (G.ARMS[e.weapon.v] || {}).set) throw Error('у обычного врага редкое оружие'); }
  const k = new G.Battle(H({}), G.makeEnemy(H({}), 1), G.CITIES[0]); k.f[1].pos = 5; k.knock(1, 2); const at = k.f[1].pos; k.knock(1, 2); ok(at === 7 && k.f[1].pos === 7, 'после отброса боец упирается'); for (let i = 0; i < 3; i++) k.endRound(); k.knock(1, 2); ok(k.f[1].pos === 9, 'через два хода его снова можно сдвинуть');
}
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
// Цены как в лавке: старая вещь идёт в зачёт за 30%. SET=murm, SET=knight и так далее: бот собирает этот набор, пока части не открыты, берёт обычные вещи
function shop(h, wt) {
  const m = G.discount(h), S = process.env.SET;
  if (h.weapon.type !== wt) for (let t = 7; t >= h.weapon.tier; t--) { const p = G.costW(h, t); if (G.canWield(h, wt, t) && p <= h.gold) { h.gold -= p; h.weapon = arm({ type: wt, tier: t, up: 0, el: null }); break; } }
  for (let go = true; go;) {
    go = false;
    for (let t = 7; t > h.weapon.tier; t--) { const p = G.costW(h, t); if (G.canWield(h, h.weapon.type, t) && p <= h.gold) { h.gold -= p; h.weapon = arm({ type: h.weapon.type, tier: t, up: 0, el: h.weapon.el }); go = true; break; } }
    if (!process.env.NAKED) for (const s in G.SLOTS) for (let t = G.topTier(h.level); t > h.armor[s]; t--) { const id = S && G.partOpen(h, S, s) && t === G.garbTier(h, S, s) ? S + ':' + t : t, p = G.costA(h, s, id); if (p <= h.gold) { h.gold -= p; Object.assign(h, G.dressed(h, s, id)); go = true; break; } }
  }
  // лучшего оружия пока не продают: остаток идёт в заточку и стихию
  const w = h.weapon, pay = (x) => { const p = Math.round(x * m); return p <= h.gold && ((h.gold -= p), true); };
  if (w.tier === 7 || !G.canWield(h, wt, w.tier + 1)) { while (w.up < 5 && pay(G.upgradePrice(w))) w.up++; if (!w.el && pay(G.enchantPrice(w))) w.el = G.pick(Object.keys(G.ELEMENTS)); }
}
// NAKED=1: бот совсем не покупает броню
// ARMS=1: бот берёт второе оружие уровня, когда оно есть
const arm = (w) => { const l = process.env.ARMS ? G.armIds(w.type, w.tier) : []; if (l.length) w.v = G.pick(l); return w; };
// TROPHY=1: бот вдобавок скупает все открытые трофеи своего типа, проверка, что они не ломают баланс
function trophies(h, wt) {
  for (const id of h.trophies) { const t = G.TROPHIES[id], W = t.slot === 'weapon', p = Math.round(G.trophyPrice(id) * G.discount(h)); if (!(W ? G.canWield(h, t.type, t.tier) : G.reqLevel(t.tier) <= h.level) || p > h.gold || (W ? t.type !== wt || t.tier < h.weapon.tier || h.weapon.tr === id : t.tier < h.armor[t.slot] || h.worn[t.slot] === id)) continue; h.gold -= p; if (W) h.weapon = { type: wt, tier: t.tier, up: 0, el: t.el || null, tr: id }; else { h.armor[t.slot] = t.tier; h.worn[t.slot] = id; } }
}
function spend(h, b) {
  const sum = Object.values(b).reduce((a, x) => a + x, 0);
  while (h.points > 0) { let k = Object.keys(b).sort((x, y) => h.stats[x] / b[x] - h.stats[y] / b[y])[0]; h.stats[k]++; h.points--; }
}
for (const [ainame, ai] of [['умный', smart], ['случайный', dumb]]) for (const bn in builds) {
  if (process.env.ONLY && !(ainame + '/' + bn).includes(process.env.ONLY)) continue;
  const res = G.CITIES.map(() => ({ w: 0, n: 0, cw: 0, cn: 0, ct: 0, sw: 0, sn: 0, t: 0, lv: 0, gold: 0 })); let done = 0, told = 0;
  for (let i = 0; i < N; i++) {
    let bd = builds[bn], heard = false, wt = G.pick(Object.keys(G.WEAPONS)); const h = G.newHero('x', {}, ones(), wt); h.points = 10; if (process.env.NAKED) h.armor.legs = 0; let tries = 0, row = 0; // row: поражений подряд, после трёх бот, как и игрок, берёт лёгкий бой
    while (h.city < 6 && tries++ < 150) {
      // после трёх поражений подряд бот, как игрок, один раз слушает совет игры: берёт свой класс оружия или сбрасывает очки. STUBBORN=1 не слушает
      const tip = row >= 3 && !heard && !process.env.STUBBORN && G.weaponAdvice(h), fee = G.price(h, G.respecPrice(h));
      if (tip && tip.type) { wt = tip.type; heard = true; told++; } else if (tip && h.gold >= fee) { h.gold -= fee; G.respec(h); bd = { vit: 3, atk: 2 }; for (const k of G.CLASS_STATS[wt]) bd[k] = 4; heard = true; told++; }
      spend(h, bd);
      if (bn === 'маг') h.spells = ['fireball', 'heal', 'ice', 'bolt'].filter((s) => h.level >= G.SPELLS[s][4]);
      shop(h, wt); if (process.env.TROPHY) trophies(h, wt); h.potions = 2;
      const st = G.stage(h), ch = st === 'champ', sm = st === 'semi', R = res[h.city];
      const e = ch ? G.makeChampion(h.city) : sm ? G.makeSemi(h.city) : G.makeEnemy(h, row >= 3 ? 0 : 1), { b, t } = fight(h, e, ai), won = b.over === 'win'; row = won ? 0 : row + 1;
      if (ch) { R.cn++; R.cw += won; R.ct += t; R.lv += h.level; } else if (sm) { R.sn++; R.sw += won; } else { R.n++; R.w += won; R.t += t; }
      if (won) {
        const r = G.rewards(h, e, b.crowd, false); h.gold += r.gold; G.addXp(h, r.xp);
        if (ch || sm) G.unlock(h, h.city, ch ? 'champ' : 'semi');
        if (sm) h.wins = G.WINS_NEEDED; else if (ch) { h.city++; h.wins = 0; const free = Object.keys(G.RELICS).filter((x) => !h.relics.includes(x)); h.relics.push(G.pick(free)); } else h.wins++;
      } else { const d = G.defeat(h, e); h.gold += d.pay - d.fee; G.addXp(h, d.xp); }
    }
    if (h.city >= 6) done++;
  }
  console.log(`\n${ainame} / ${bn}: прошли ${done}/${N}${told ? `, послушали совет ${told}` : ''}`);
  console.log(res.map((r, i) => `  г${i + 1}: бои ${(100 * r.w / r.n) | 0}% (${(r.t / r.n).toFixed(1)} ход.), полубосс ${(100 * r.sw / r.sn) | 0}%, чемпион ${(100 * r.cw / r.cn) | 0}% на ур.${(r.lv / r.cn).toFixed(1)} (${(r.ct / r.cn).toFixed(1)} ход.)`).join('\n'));
}

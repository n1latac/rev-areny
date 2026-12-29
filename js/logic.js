// Чистая логика без DOM: характеристики, бой, ИИ, награды. Запускается и в Node (test/sim.js).
(function (G) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const chance = (p) => Math.random() * 100 < p;
  Object.assign(G, { clamp, rnd, pick, chance });

  G.HIT = 1.12; // общая сила оружия у героя и врагов: крепкая броня не должна затягивать бои
  G.weaponDmg = (w) => {
    const avg = G.HIT * (9 + 3.3 * w.tier) * G.WEAPONS[w.type].dmg * (1 + 0.07 * (w.up || 0));
    return [Math.round(avg * 0.8), Math.round(avg * 1.2)];
  };
  // Броня вещи. Полный комплект своей ступени держит примерно столько же урона, сколько здоровье героя
  G.armorVal = (slot, t) => (t ? Math.round(G.SLOTS[slot][1] * (2.2 * t - 0.2)) : 0);
  G.ARMOR_SHARE = 0.7; // такую долю каждого удара принимает броня, пока её не собьют; с «Железной кожей» 0.9 и сама броня крепче
  // У героя броню вещей усиливают защита и сила: он умеет её носить. У врагов числа брони только от вещей
  G.wearMul = (s) => 1 + s.def * 0.015 + s.str * 0.01;
  const skin = (f) => (f.relics || []).includes('iron');
  G.shareOf = (f) => (skin(f) ? 0.9 : G.ARMOR_SHARE);
  G.arOn = (h, ar) => Math.round(ar * G.wearMul(h.stats) * (skin(h) ? 1.2 : 1)); // сколько эта броня даёт именно этому герою
  // Сколько обычных ударов равного врага принимает на себя вся броня героя: одно понятное число для лавки и лудуса
  G.armorHits = (h) => { const r = spread(h.level, BUILDS[4]), [a, b] = G.weaponDmg({ type: 'sword', tier: Math.max(0, G.topTier(h.level) - 1) }), hit = (a + b) / 2 * (1 + 0.06 * r.str) * (1 - G.soakOf(h.stats)); return Math.round(10 * G.derive(Object.assign({}, h)).maxAr / hit / G.shareOf(h)) / 10; };
  // Уровень, с которого продают броню ступени 0–7: примерно по новой ступени на город. У оружия свои пороги ниже
  G.REQ = [1, 1, 5, 8, 12, 15, 19, 23];
  G.reqLevel = (t) => G.REQ[t];
  // Оружие: у каждого класса своя характеристика. Ступень открывает только порог NEED, уровень героя не важен. Ступени 0 и 1 доступны всем
  G.NEED = [0, 0, 6, 10, 15, 20, 25, 31];
  G.CLASS_STATS = { sword: ['agi'], axe: ['str', 'vit'], mace: ['str'], spear: ['atk'] };
  // Оружие сета может служить другой характеристике: поле by в G.ARMS. Сюда передают класс или само оружие
  G.skillKeys = (w) => (w.v && !w.tr && G.ARMS[w.v] && G.ARMS[w.v].by) || G.CLASS_STATS[w.type || w];
  G.skill = (s, w) => { const k = G.skillKeys(w); return k.reduce((a, x) => a + s[x], 0) / k.length; }; // у топоров среднее, половинки не округляются
  G.canWield = (h, type, t, v) => t <= 1 || G.skill(h.stats, { type, v }) >= G.NEED[t];
  // Прибавка к урону. Сила: +2% за очко с любым оружием, а классу, которому она служит, больше (булавам 6%, топорам 4%, ещё 2% топорам даёт живучесть).
  // У героя основное даёт характеристика класса (или половина лучшей боевой, чтобы чужое оружие не было бесполезным), у врагов сила
  G.strAny = (s) => s.str * 0.02;
  G.power = (f) => { const s = f.stats; if (foe(f)) return 1 + 0.06 * s.str; const k = G.skillKeys(f.weapon); return 1 + 0.06 * Math.max(k === G.CLASS_STATS.axe ? (2 * s.str + s.vit) / 3 : G.skill(s, f.weapon), Math.max(s.str, s.agi, s.atk) / 2) + (k.includes('str') ? 0 : G.strAny(s)); };
  // Большое оружие (big в G.ARMS) занимает обе руки: щит надет и считается в наборе, но не защищает и в бою не виден
  G.BIG = { dmg: 0.18, cost: 1.25 };
  G.isBig = (w) => !!(w && !w.tr && G.ARMS[w.v] && G.ARMS[w.v].big);
  G.bare = (f) => { if (!G.isBig(f.weapon) || !(f.armor.shield || (f.worn && f.worn.shield))) return f; const worn = Object.assign({}, f.worn); delete worn.shield; return Object.assign({}, f, { worn, armor: Object.assign({}, f.armor, { shield: 0 }) }); };
  // Урон обычного удара без учёта защиты врага, для лавки и лудуса
  G.hitDmg = (f) => { const k = G.power(f) * (1 + G.fxOf(f).dmg) * (G.isBig(f.weapon) ? 1 + G.BIG.dmg : 1); return G.weaponDmg(f.weapon).map((n) => Math.round(n * k)); };
  // Вещь школы «thraex:5»: разбор, броня и цена. Числа брони школа меняет только герою, у врагов это облик
  G.garb = (id) => { const [s, t] = typeof id === 'string' ? id.split(':') : []; return t && G.SETS[s] ? { s, t: +t } : null; };
  G.garbVal = (slot, s, t) => Math.round(G.armorVal(slot, t) * G.SETS[s].ar);
  G.garbPrice = (slot, t, s) => Math.round(G.armorPrice(slot, t) * ((s && G.SETS[s].cost) || 1.15)); // cost множитель цены набора
  G.topTier = (level) => { let t = 1; while (t < 7 && level >= G.reqLevel(t + 1)) t++; return t; };
  // Лавка шьёт вещь набора по уровню героя, но не хуже той, что на нём уже есть (в старых сохранениях она бывает выше)
  G.garbTier = (h, s, slot) => { const g = G.garb((h.worn || {})[slot]); return Math.max(G.topTier(h.level), g && g.s === s ? g.t : 0); };
  G.setCount = (f, s) => { const w = f.weapon || {}, own = G.SETS[s].weapon; return Object.values(f.worn || {}).filter((id) => (G.garb(id) || {}).s === s).length + (own && (w.tr === own || w.v === own) ? 1 : 0); };
  G.setSteps = (f, s) => { const n = G.setCount(f, s); return G.SETS[s].steps.filter((x) => n >= x[0]); }; // достигнутые ступени набора
  G.nextStep = (f, s) => { const n = G.setCount(f, s); return G.SETS[s].steps.find((x) => n < x[0]) || null; };
  G.setParts = (s) => Object.keys(G.SLOTS).filter((k) => G.SETS[s].items[k]).concat(G.SETS[s].weapon ? ['weapon'] : []);
  // Когда набор появляется в лавке. Школы: с уровня lvl. Сеты дальних земель (far): с города city (счёт с нуля) наручи, поножи и шлем,
  // в следующем городе щит и нагрудник. Оружие сета, как и любое другое, открывает только характеристика
  G.partNeed = (h, s, slot) => { const S = G.SETS[s]; if (slot === 'weapon') return null; if (!S.far) return h.level >= (S.lvl || 1) ? null : { lvl: S.lvl }; const a = S.city == null ? 1 : S.city, city = a + (slot === 'shield' || slot === 'body' ? 1 : 0); return h.champion || h.city >= city ? null : { city }; };
  G.partOpen = (h, s, slot) => !G.partNeed(h, s, slot);
  const foe = (f) => f.champ || f.semi || f.diff != null;
  G.discount = (h) => 1 - Math.min(0.25, h.stats.cha * 0.01);
  // Что дают характеристики в бою. Этими же формулами лудус объясняет их игроку (G.statFacts), поэтому числа не расходятся
  G.hitRaw = (A, D, a = 'normal') => { const x = A.atk, y = (D.def + D.agi) / 2; return G.ACTIONS[a].base + 40 * (x - y) / (x + y + 6); };
  G.dodgeOf = (s) => s.agi / (s.agi + 200); // ловкий герой уходит от части ударов, даже самых метких. У врагов этого нет
  G.critOf = (s) => 40 * s.atk / (s.atk + 40);
  G.soakOf = (s) => s.def / (s.def + 70);
  G.cheerOf = (s) => Math.min(2, s.cha * 0.04);
  G.fameOf = (s) => Math.min(60, 10 + s.cha); // с каким рёвом толпы герой начинает бой
  G.potionOf = (s) => Math.min(1, 0.4 + s.mag * 0.01); // какую долю здоровья возвращает зелье
  G.wardOf = (s) => s.mag / (s.mag + 50); // насколько магия ослабляет чары, огонь и яд
  G.WARDED = ['fireball', 'ice', 'bolt', 'burn', 'poison'];
  G.tauntOf = (A, D) => clamp(55 + (A.cha - D.cha) * 4, 20, 95);
  G.STEP_AGI = 15; G.stepOf = (s) => 2 + (s.agi >= G.STEP_AGI ? 1 : 0);
  G.spellPow = (a, s) => ({ fireball: 5 + s.mag * 1.7, ice: 3 + s.mag * 0.9, bolt: 7 + s.mag * 2.1, heal: 14 + s.mag * 4 })[a];
  G.weaponPrice = (t, v) => Math.round((40 + 110 * t) * ((v && G.ARMS[v] && (G.SETS[G.ARMS[v].set] || {}).cost) || 1));
  G.armorPrice = (slot, t) => Math.round((15 + 50 * t) * G.SLOTS[slot][1] / 6);
  // Особая броня G.WEAR: в hero.worn[слот] лежит «wear:ключ», в hero.armor[слот] её ступень. Дороже обычной, только если у неё одни плюсы
  G.wearOf = (id) => (typeof id === 'string' && id.startsWith('wear:') && (G.WEAR || {})[id.slice(5)]) || null;
  G.wearIds = (slot, tier) => Object.keys(G.WEAR || {}).filter((k) => G.WEAR[k].slot === slot && (tier == null || G.WEAR[k].tier === tier));
  G.wearPrice = (k) => { const w = G.WEAR[k]; return Math.round(G.armorPrice(w.slot, w.tier) * (Object.values(w.fx || {}).some((v) => v < 0) ? 1 : 1.15)); };
  // Любая броня с полки бронника: ступень (число), «школа:ступень» или «wear:ключ»
  G.armorItem = (slot, id) => { const g = G.garb(id), w = G.wearOf(id); return g ? { t: g.t, s: g.s, ar: G.garbVal(slot, g.s, g.t), price: G.garbPrice(slot, g.t, g.s) } : w ? { t: w.tier, w, ar: G.armorVal(slot, w.tier), price: G.wearPrice(id.slice(5)) } : { t: +id, ar: G.armorVal(slot, +id), price: G.armorPrice(slot, +id) }; };
  // Цена для героя: скидка за харизму и зачёт старой вещи (30%). Трофеи остаются у героя, за них зачёта нет
  G.price = (h, p) => (p ? Math.max(1, Math.round(p * G.discount(h))) : 0);
  G.tradeW = (h) => { const w = h.weapon; return w.tr ? 0 : Math.round(G.weaponPrice(w.tier, w.v) * 0.3 + (w.up || 0) * 15); };
  G.tradeA = (h, slot) => { const id = (h.worn || {})[slot]; return h.armor[slot] && !G.TROPHIES[id] ? Math.round(G.armorItem(slot, G.garb(id) || G.wearOf(id) ? id : h.armor[slot]).price * 0.3) : 0; };
  G.costW = (h, t, v) => Math.max(0, G.price(h, G.weaponPrice(t, v)) - G.tradeW(h));
  G.costA = (h, slot, id) => Math.max(0, G.price(h, G.armorItem(slot, id).price) - G.tradeA(h, slot));
  G.dressed = (h, slot, id) => { const worn = Object.assign({}, h.worn); if (G.garb(id) || G.wearOf(id)) worn[slot] = id; else delete worn[slot]; return { armor: Object.assign({}, h.armor, { [slot]: G.armorItem(slot, id).t }), worn }; };
  G.upgradePrice = (w) => Math.round((40 + 45 * w.tier) * (1 + (w.up || 0) * 0.5));
  G.enchantPrice = (w) => 150 + 70 * w.tier;
  G.xpNeed = (l) => 50 + l * 25;
  G.weaponName = (w) => (w.tr ? G.TROPHIES[w.tr].name : G.ARMS[w.v] ? G.ARMS[w.v].name : G.WEAPONS[w.type].names[w.tier]) + (w.up ? ' +' + w.up : '');

  // Трофеи: hero.trophies открытые, hero.bought купленные, hero.worn {слот: трофей или вещь школы}, hero.weapon.tr трофейное оружие, hero.weapon.v второе оружие уровня из G.ARMS
  G.trophyIds = (city, from) => Object.keys(G.TROPHIES).filter((k) => G.TROPHIES[k].city === city && (!from || G.TROPHIES[k].from === from));
  G.trophyFoe = (id) => { const t = G.TROPHIES[id]; return (t.from === 'semi' ? G.SEMIS : G.CHAMPS)[t.city].name; };
  G.trophyPrice = (id) => { const t = G.TROPHIES[id]; return Math.round((t.slot === 'weapon' ? G.weaponPrice(t.tier) : G.armorPrice(t.slot, t.tier)) * 1.25); };
  // Приёмы вещей: поля fx, которые меняют сам бой, а не числа. Работают в Battle, словами объяснены в SPECIAL (js/main.js)
  //   flail  удар проходит мимо стойки, контрудара нет       strip  шанс (%), что удар в стойку сломает её         brace  стойка отталкивает нападающего на столько клеток
  //   hook   мощный удар подтягивает врага и держит его      shove  мощный удар отбрасывает на столько клеток дальше  root   вас отбрасывают на столько клеток меньше
  //   toll   шанс (%), что мощный удар оглушит               twice  шанс (%), что быстрый удар попадёт дважды      slip   доля удара мимо брони
  //   finish прибавка по врагу слабее 40% здоровья           first  прибавка к первому попаданию боя               leap   прибавка к рывку          ult прибавка к РЁВУ ТОЛПЫ
  //   jolt   крит добавляет молнию этой силы                 omen   столько раз за бой удар врага пройдёт мимо     gaze   шанс (%), что удар в вашу стойку заставит врага замереть
  //   mock   насмешка удаётся чаще на столько процентов      step   шаг длиннее                                    chill  кто бьёт вблизи, теряет столько сил
  //   scald  доля урона, которая возвращается ударившему     vkick  пинок отравляет                                spell  прибавка к чарам
  //   jav    прибавка к урону дротиков                       regen  доля здоровья каждый ход
  G.PERKS = ['flail', 'strip', 'brace', 'hook', 'shove', 'root', 'toll', 'twice', 'slip', 'finish', 'first', 'leap', 'ult', 'jolt', 'omen', 'gaze', 'mock', 'step', 'chill', 'scald', 'vkick', 'spell', 'jav', 'regen'];
  G.RELIC_FX = { idol: { cheer: 0.25 }, wind: { leap: 0.4, dodge: 4 }, quiver: { jav: 0.6, acc: 3 }, lotus: { regen: 0.01 } }; // у врагов те же реликвии работают по-старому
  // Каким характеристикам служит реликвия. Из трёх предложенных хотя бы одна подходит герою
  const SUIT = { str: ['vamp', 'rage', 'boot'], agi: ['wind', 'eye', 'mirror'], atk: ['eye', 'quiver', 'vamp'], def: ['iron', 'mirror', 'thorns'], vit: ['phoenix', 'thorns', 'iron'], cha: ['idol', 'midas', 'rage'], mag: ['lotus', 'phoenix', 'scholar'] };
  G.suits = (h) => { const top = Object.keys(SUIT).sort((a, b) => h.stats[b] - h.stats[a]).slice(0, 2); return [...new Set(top.flatMap((k) => SUIT[k]))]; };
  G.relicOffer = (h) => {
    const mix = (l) => l.map((k) => [Math.random(), k]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), free = mix(Object.keys(G.RELICS).filter((k) => !h.relics.includes(k))), own = free.find((k) => G.suits(h).includes(k));
    return mix((own ? [own] : []).concat(free.filter((k) => k !== own)).slice(0, 3));
  };
  // Свойства действуют только на героя: у боссов те же вещи уже учтены в характеристиках
  G.fxOf = (f) => {
    const o = { st: 0, mp: 0, ar: 0, hp: 0, dmg: 0, crit: 0, acc: 0, dodge: 0, bleed: 0, cheer: 0, pierce: 0, fury: 0, venom: 0, snare: 0, riposte: 0, siphon: 0 }; for (const k of G.PERKS) o[k] = 0; if (foe(f) && !f.far) return o; const big = G.isBig(f.weapon), add = (fx) => { for (const k in fx) o[k] += fx[k]; };
    for (const id of Object.keys(f.worn || {}).filter((k) => !(big && k === 'shield')).map((k) => f.worn[k]).concat((f.weapon && f.weapon.tr) || [])) { const g = G.garb(id); add(g ? G.SETS[g.s].fx : (G.wearOf(id) || G.TROPHIES[id] || {}).fx); }
    const v = f.weapon && !f.weapon.tr && G.ARMS[f.weapon.v]; if (v) add(v.fx);
    for (const s in G.SETS) for (const x of G.setSteps(f, s)) add(x[1]);
    for (const r of f.relics || []) add(G.RELIC_FX[r]);
    return o;
  };
  // Что даёт сам набор: свойство каждой надетой вещи и достигнутые ступени, без свойств оружия
  G.setFx = (f, s) => { const o = {}, add = (fx, n) => { for (const k in fx) o[k] = (o[k] || 0) + fx[k] * n; }; add(G.SETS[s].fx, Object.keys(f.worn || {}).filter((k) => (G.garb(f.worn[k]) || {}).s === s && !(k === 'shield' && G.isBig(f.weapon))).length); for (const x of G.setSteps(f, s)) add(x[1], 1); return o; };
  // Оружие наборов продаётся на той же полке (setArms), но к обычным врагам не попадает
  G.armIds = (type, tier) => Object.keys(G.ARMS).filter((k) => !G.ARMS[k].set && G.ARMS[k].type === type && (tier == null || G.ARMS[k].tier === tier));
  G.setArms = (type, tier) => Object.keys(G.ARMS).filter((k) => G.ARMS[k].set && G.ARMS[k].type === type && G.ARMS[k].tier === tier);
  G.unlock = (h, city, from) => { const n = G.trophyIds(city, from).filter((k) => !h.trophies.includes(k)); h.trophies.push(...n); return n; };
  // Старые сохранения: трофеи пройденных городов открыты, полубоссов там уже не встретить
  G.migrateTrophies = (h) => {
    h.worn = h.worn || {}; h.bought = h.bought || []; h.kept = h.kept || {};
    if (!h.trophies) { h.trophies = []; for (let i = 0; i < 6; i++) if (h.champion || i < h.city) G.unlock(h, i); }
    return h;
  };
  // Какой бой ждёт в городе: обычный, полубосс (последний перед чемпионом) или чемпион
  G.stage = (h) => {
    if (h.champion) return h.wins >= G.WINS_NEEDED ? 'champ' : h.wins === G.WINS_NEEDED - 1 ? 'semi' : 'norm';
    const met = G.trophyIds(h.city, 'semi').every((k) => h.trophies.includes(k)); return met && h.wins >= G.WINS_NEEDED ? 'champ' : !met && h.wins >= G.WINS_NEEDED - 1 ? 'semi' : 'norm';
  };

  G.RISE = { hp: 0.4, ar: 0.35, fire: 0.5 }; // второе дыхание последнего чемпиона (rise в js/champs.js): какую долю здоровья и брони он возвращает и какую долю удара добавляет огонь
  // Здоровье: основу даёт уровень, а каждое следующее очко живучести прибавляет меньше прежнего (первое 10, тридцатое 5). Враги считаются так же
  G.HP = { base: 44, level: 10, vit: 800, half: 75 };
  G.vitHp = (s) => G.HP.vit * s.vit / (s.vit + G.HP.half);
  G.derive = (f) => {
    const s = f.stats, x = G.fxOf(f);
    f.maxHp = Math.round((G.HP.base + G.vitHp(s) + f.level * G.HP.level) * (f.hpMul || 1) * (1 + x.hp));
    const big = G.isBig(f.weapon);
    f.maxAr = Object.keys(G.SLOTS).reduce((a, k) => { if (big && k === 'shield') return a; const g = !foe(f) && f.worn && G.garb(f.worn[k]); return a + (g ? G.garbVal(k, g.s, g.t) : G.armorVal(k, f.armor[k])); }, 0) + x.ar;
    f.maxAr = foe(f) ? Math.round(f.maxAr * (skin(f) ? 1.2 : 1)) : G.arOn(f, Math.max(0, f.maxAr));
    f.maxSt = 70 + s.vit * 3 + f.level + x.st;
    f.maxMp = 14 + s.mag * 4 + x.mp;
    return f;
  };

  G.RULES = 17; // правила характеристик, по которым рос герой. В сохранениях до 1.7 поля rules нет
  G.newHero = (name, look, stats, type = 'sword') => ({
    name, look, stats, level: 1, xp: 0, points: 0, gold: 150, city: 0, wins: 0, totalWins: 0, losses: 0, champion: false,
    weapon: { type, tier: 0, up: 0, el: null }, armor: { head: 0, body: 0, arms: 0, legs: 1, shield: 0 },
    relics: [], spells: [], potions: 1, trophies: [], bought: [], worn: {}, kept: {}, rules: G.RULES,
  });

  // Сброс очков в лудусе: первый стоит около половины награды за бой, чтобы на него накопил и неудачник, каждый следующий дороже
  G.respecPrice = (h) => (h.freeRespec ? 0 : 40 + 15 * h.level) * (1 + Math.min(4, h.respecs || 0));
  G.respec = (h) => { for (const k in h.stats) { h.points += h.stats[k] - 1; h.stats[k] = 1; } if (h.freeRespec) delete h.freeRespec; else h.respecs = (h.respecs || 0) + 1; return h; };
  // Живучесть стала скромнее, поэтому герой из прежних версий один раз сбрасывает очки бесплатно. Цена следующих сбросов от этого не растёт
  G.migrateRules = (h) => { if (!h.rules) { h.rules = G.RULES; if (Object.values(h.stats).some((v) => v > 1)) h.freeRespec = 1; } return h; };

  // Какое оружие открывает характеристика: классы и оружие сетов с полем by
  G.statArms = (k) => Object.keys(G.CLASS_STATS).filter((t) => G.CLASS_STATS[t].includes(k)).sort((a, b) => G.CLASS_STATS[a].length - G.CLASS_STATS[b].length).map((type) => ({ type })).concat(Object.keys(G.ARMS).filter((v) => (G.ARMS[v].by || []).includes(k)).map((v) => ({ type: G.ARMS[v].type, tier: G.ARMS[v].tier, v })));
  G.openTier = (h, type) => { let t = 1; while (t < 7 && G.canWield(h, type, t + 1)) t++; return t; };
  // Характеристика в числах: v сейчас, d прибавка от следующего очка, max дальше не растёт. Точность и промахи считаются против равного врага со средними характеристиками
  const pc = (x) => Math.round(x * 1000) / 10, WITH = (h, k, n) => Object.assign({}, h, { stats: Object.assign({}, h.stats, { [k]: h.stats[k] + n }) });
  const dmgOf = (type) => (h) => pc(G.power({ stats: h.stats, weapon: { type } }) - 1), rival = (h) => spread(h.level, BUILDS[4]), spell = (a) => (h) => Math.round(G.spellPow(a, h.stats));
  const missed = (h) => pc(1 - clamp(G.hitRaw(rival(h), h.stats) - G.fxOf(h).dodge, 10, 97) / 100 * (1 - G.dodgeOf(h.stats)));
  // Порядок строк: сначала польза любому герою, потом урон своего оружия. Первая строка видна в списке характеристик и растёт с каждым очком
  const FACTS = {
    str: [['Урон оружием', '%', (h) => pc(G.strAny(h.stats))], ['Броня вещей', '%', (h) => pc(h.stats.str * 0.01)], ['Урон булав', '%', dmgOf('mace')], ['Урон топоров', '%', dmgOf('axe')]],
    agi: [['Враг промахнётся', 'p', missed], ['Шаг, клеток', '', (h) => G.stepOf(h.stats), () => G.STEP_AGI], ['Урон мечей', '%', dmgOf('sword')]],
    atk: [['Вы попадёте', 'p', (h) => pc(clamp(G.hitRaw(h.stats, rival(h)) + G.fxOf(h).acc, 10, 97) / 100)], ['Шанс крита', '%', (h) => pc(G.critOf(h.stats) / 100)], ['Урон копий', '%', dmgOf('spear')]],
    def: [['Урон по вам', '-', (h) => pc(G.soakOf(h.stats))], ['Броня вещей', '%', (h) => pc(h.stats.def * 0.015)], ['Враг промахнётся', 'p', missed]],
    vit: [['Здоровье', '', (h) => G.derive(h).maxHp], ['Запас сил', '', (h) => G.derive(h).maxSt], ['Урон топоров', '%', dmgOf('axe')]],
    cha: [['Рёв растёт быстрее', '%', (h) => pc(G.cheerOf(h.stats))], ['Рёв в начале боя', 'p', (h) => G.fameOf(h.stats)], ['Скидка в лавках', 'p', (h) => pc(1 - G.discount(h))], ['Насмешка удастся', 'p', (h) => G.tauntOf(h.stats, rival(h))]],
    mag: [['Зелье лечит', 'p', (h) => pc(G.potionOf(h.stats))], ['Чары, огонь, яд по вам', '-', (h) => pc(G.wardOf(h.stats))], ['Мана', '', (h) => G.derive(h).maxMp], ['Огненный шар', '', spell('fireball')], ['Исцеление', '', spell('heal')]],
  };
  G.statFacts = (h, k) => FACTS[k].map(([name, unit, f, at]) => { const v = f(WITH(h, k, 0)), d = Math.round((f(WITH(h, k, 1)) - v) * 10) / 10; return { name, unit, v, d, at: at && h.stats[k] < at() - 1 ? at() : 0, max: f(WITH(h, k, 200)) === v }; });
  // Совет после поражения: оружие отстало от уровня, потому что характеристики растут в другую сторону
  G.weaponAdvice = (h) => {
    const w = h.weapon, want = Math.min(7, G.topTier(h.level)), have = Math.max(w.tier, G.openTier(h, w.type)); if (want - have < 2) return null;
    const best = Object.keys(G.WEAPONS).sort((a, b) => G.skill(h.stats, b) - G.skill(h.stats, a))[0]; return best !== w.type && G.openTier(h, best) - have >= 2 ? { type: best } : { respec: true };
  };

  const HAIR = ['#3b2418', '#1c1720', '#a8642c', '#d8b04a', '#7a7a80', '#8e2f1f'];
  const SKIN = ['#f0c29a', '#e2a878', '#c58a5c', '#96603c', '#6b4128'];
  G.HAIR = HAIR; G.SKIN = SKIN;

  function spread(level, build) {
    const st = { str: 1, agi: 1, atk: 1, def: 1, vit: 1, cha: 1, mag: 1 };
    const keys = Object.keys(build), sum = keys.reduce((a, k) => a + build[k], 0);
    const pts = 10 + (level - 1) * 4;
    keys.forEach((k) => (st[k] += Math.round(pts * build[k] / sum)));
    return st;
  }
  const BUILDS = [
    { str: 4, vit: 3, atk: 3 }, { atk: 4, agi: 3, str: 3, vit: 2 }, { vit: 4, def: 4, str: 3, atk: 2 }, { mag: 4, vit: 3, atk: 2, str: 2 }, { str: 3, atk: 3, def: 2, vit: 3, agi: 2 },
  ];
  // Школа по оружию: облик шлема, повязки и щита, на правила не влияет
  const dress = (e) => { // ретиарий дерётся без шлема; двое из трёх бойцов школы выходят в её доспехах, броня в цифрах прежняя
    const s = e.look.gl; e.worn = s === 'retiar' ? { head: 0 } : {};
    if (G.SETS[s] && chance(67)) for (const k in G.SETS[s].items) if (e.armor[k]) e.worn[k] = s + ':' + e.armor[k];
    if (G.WEAR) for (const k in G.SLOTS) { const l = e.armor[k] && e.worn[k] == null ? G.wearIds(k, e.armor[k]) : []; if (l.length && chance(35)) e.worn[k] = 'wear:' + pick(l); } // особая броня у врагов только облик
    return e;
  };
  const SCHOOL = { sword: ['murm', 'thraex', 'secutor'], axe: ['provoc', 'thraex'], mace: ['murm', 'secutor'], spear: ['hoplo', 'retiar'] };
  G.purse = (level) => 45 + 27 * level; // награда за равный бой до рёва толпы и добивания
  // diff: 0 лёгкий, 1 равный, 2 опасный
  // Телосложение под силу бойца: только вид (рисует G.BODY), на числа не влияет
  const bodyOf = (b) => pick(b.mag ? ['old', 'old', 'lean', ''] : b.str > 3 ? ['big', 'big', 'short', ''] : b.agi > 2 ? ['lean', 'lean', 'short', ''] : b.def > 3 ? ['big', 'short', 'old', ''] : ['lean', 'short', 'old', 'big', '']);
  G.makeEnemy = (hero, diff) => {
    const level = Math.max(1, hero.level + [-1, 0, 1][diff]);
    const build = pick(BUILDS);
    const top = G.topTier(level);
    const armor = {};
    for (const k in G.SLOTS) armor[k] = chance([50, 70, 88][diff]) ? Math.max(0, top - (chance(45) ? 1 : 0)) : 0;
    const relics = [];
    if (diff && hero.city + diff > 1) relics.push(pick(Object.keys(G.TRAITS)));
    const w = { type: pick(Object.keys(G.WEAPONS)), tier: clamp(top - (diff === 2 ? 0 : 1), 0, 7), up: 0, el: diff === 2 && level > 6 ? pick(Object.keys(G.ELEMENTS)) : null };
    const alt = G.armIds(w.type, w.tier).filter((k) => !G.ARMS[k].big); if (alt.length && chance(50)) w.v = pick(alt); // только вид: свойства считаются у героя. Большое оружие у врагов бывает лишь в полном сете
    const rich = [0.75, 1, 1.5][diff], pay = [0.75, 1, 1.35][diff]; // за опасный бой опыта в полтора раза больше, монет на треть
    const body = bodyOf(build), old = body === 'old';
    return G.derive(dress({
      name: pick(G.NAMES) + ' ' + pick(G.NICKS), level, diff, stats: spread(level, build), weapon: w, armor, relics,
      hpMul: [0.85, 0.95, 1.05][diff] + hero.city * 0.07,
      spells: build.mag ? (level > 5 ? ['fireball', 'heal'] : ['fireball']) : [], potions: diff === 2 ? 1 : 0,
      look: { skin: pick(SKIN), hair: old ? pick([0, 0, 1, 3]) : Math.floor(rnd(0, 5)), hairCol: old ? pick(['#c9c4bb', '#a9a49c', '#e6e0d2']) : pick(HAIR), beard: old ? 2 : Math.floor(rnd(0, 3)), scale: rnd(0.95, 1.08), form: 'human', body, gl: pick(SCHOOL[w.type]), corrupt: hero.city / 5 },
      gold: Math.round(G.purse(level) * pay), xp: Math.round(G.xpNeed(level) * 0.85 * rich),
    }));
  };
  // Редкий гость из дальних земель: вместо «опасного» бойца выходит враг в полном сете, и прибавки сета у него работают
  G.FAR_CHANCE = 10;
  const FAR_BUILD = { sword: { str: 4, atk: 3, agi: 3, vit: 3 }, axe: { str: 4, vit: 4, atk: 3 }, mace: { str: 4, vit: 4, def: 3 }, spear: { atk: 4, str: 4, vit: 3 } };
  G.makeFar = (hero, s) => {
    const S = G.SETS[s], level = hero.level + 1, t = G.topTier(level), A = G.ARMS[S.weapon] || G.TROPHIES[S.weapon], type = A ? A.type : 'sword', armor = {}, worn = {};
    for (const k in G.SLOTS) { armor[k] = S.items[k] ? t : 0; if (S.items[k]) worn[k] = s + ':' + t; }
    const w = { type, tier: t, up: 0, el: null }; if (A) w[G.ARMS[S.weapon] ? 'v' : 'tr'] = S.weapon;
    return G.derive({
      name: pick(G.NAMES), far: s, school: S.name, level, diff: 2, stats: spread(level, S.fx.mp ? { mag: 4, str: 3, atk: 3, vit: 3 } : FAR_BUILD[type]), weapon: w, armor, worn, relics: [pick(Object.keys(G.TRAITS))], hpMul: 1.1 + hero.city * 0.07, spells: S.fx.mp ? (level > 5 ? ['fireball', 'heal'] : ['fireball']) : [], potions: 1,
      look: Object.assign({ skin: pick(SKIN), hair: 1, hairCol: pick(HAIR), beard: 1, scale: 1.08, form: 'human', corrupt: hero.city / 5 }, S.look),
      gold: Math.round(G.purse(level) * 2.2), xp: Math.round(G.xpNeed(level) * 1.5),
    });
  };
  G.makeOffers = (hero) => { const l = Object.keys(G.SETS).filter((s) => G.SETS[s].far), o = [0, 1, 2].map((d) => G.makeEnemy(hero, d)); if (l.length && hero.city + (hero.champion ? 1 : 0) > 0 && chance(G.FAR_CHANCE)) o[2] = G.makeFar(hero, pick(l)); return o; };
  // Чемпионы сильнее своего номера на афише: характеристики как у бойца на столько уровней выше
  G.CHAMP_BOOST = [0, 4, 10, 12, 3, 16];
  G.makeChampion = (i, endless) => {
    const c = G.CHAMPS[i], level = i * 4 + (i ? 4 : 3) + (endless || 0), t = clamp(i + 2, 1, 7);
    return G.derive({
      name: c.name, say: c.say, level, champ: true, rise: c.rise, diff: 2, stats: spread(level + G.CHAMP_BOOST[i], c.build), hpMul: [1, 1.5, 1.6, 1.4, 1.6, 1.5][i],
      weapon: { type: c.wtype, tier: clamp(i + 1, 0, 7), up: 1, el: c.el || null, tr: c.tr },
      armor: { head: i === 5 ? 0 : t, body: t, arms: t - 1, legs: t, shield: c.wtype === 'spear' ? 0 : t - 1 },
      relics: c.relics.slice(), spells: c.spells.slice(), potions: 1, look: c.look, worn: c.worn,
      gold: 200 + 140 * (i + 1) + (endless || 0) * 60, xp: Math.round(G.xpNeed(level) * 1.5),
    });
  };

  // Полубосс: сильнее обычного бойца, слабее чемпиона
  G.makeSemi = (i, endless) => {
    const c = G.SEMIS[i], level = i * 4 + (i ? 3 : 2) + (endless || 0), t = clamp(Math.floor((level - 1) / 3) + 1, 1, 7);
    return G.derive({
      name: c.name, say: c.say, lose: c.lose, school: c.school, level, semi: true, diff: 1, stats: spread(level, c.build), hpMul: [0.85, 1.3, 0.9, 1.35, 0.95, 1.75][i],
      weapon: { type: c.wtype, tier: clamp(t - 1, 1, 7), up: 0, el: c.el || null, tr: c.tr },
      armor: { head: c.look.gl === 'retiar' ? 0 : t, body: t - 1, arms: t, legs: t, shield: c.wtype === 'axe' || c.look.gl === 'retiar' ? 0 : t },
      relics: c.relics.slice(), spells: [], potions: 1, look: Object.assign({}, c.look, { form: 'human', corrupt: i / 5 }), worn: c.worn,
      gold: Math.round(G.purse(level) * 1.5), xp: Math.round(G.xpNeed(level) * 0.95),
    });
  };

  G.ACTIONS = {
    back: { name: 'Отойти', icon: '⬅️', cost: 5 },
    fwd: { name: 'Шаг', icon: '➡️', cost: 5 },
    jump: { name: 'Рывок', icon: '💨', cost: 16, base: 74, mul: 0.8 },
    quick: { name: 'Быстрый', icon: '🗡️', cost: 8, base: 88, mul: 0.65 },
    normal: { name: 'Удар', icon: '⚔️', cost: 14, base: 76, mul: 1 },
    power: { name: 'Мощный', icon: '🔨', cost: 24, base: 60, mul: 1.65 },
    kick: { name: 'Пинок', icon: '🦶', cost: 10, base: 84, mul: 0.25 },
    guard: { name: 'Стойка', icon: '🛡️', cost: 6 },
    jav: { name: 'Дротик', icon: '🎯', cost: 9, base: 74, mul: 0.7 },
    taunt: { name: 'Насмешка', icon: '🗯️', cost: 4 },
    rest: { name: 'Отдых', icon: '💤', cost: 0 },
    potion: { name: 'Зелье', icon: '🧪', cost: 0 },
    ult: { name: 'РЁВ ТОЛПЫ', icon: '🏟️', cost: 0, mul: 2.4 },
  };
  for (const k in G.SPELLS) G.ACTIONS[k] = { name: G.SPELLS[k][0], icon: G.SPELLS[k][2], cost: 0, mp: G.SPELLS[k][1], spell: true };
  const MELEE = ['jump', 'quick', 'normal', 'power', 'kick', 'ult'];
  const SWING = ['jump', 'quick', 'normal', 'power', 'ult']; // удары самим оружием: их меняет большое оружие
  const MAXC = 10;

  // Для подсказок: сколько ходов осталось состоянию и сколько урона оно наносит за ход
  G.fxLeft = (f) => { const o = {}; for (const k in f.fx) o[k] = { n: f.fx[k].n || 1, d: f.fx[k].d ? Math.max(1, Math.round(f.fx[k].d)) : 0 }; return o; };
  class Battle {
    constructor(hero, enemy, city) {
      const prep = (f, pos, dir) => {
        G.derive(f);
        return Object.assign({}, f, { hp: f.maxHp, ar: f.maxAr, st: f.maxSt, mp: f.maxMp, pos, dir, fx: {}, guard: false, tx: G.fxOf(f), big: G.isBig(f.weapon), armor: G.bare(f).armor, worn: G.bare(f).worn, jav: 2 + (f.relics.includes('quiver') ? 3 : 0), last: null, revived: false });
      };
      this.f = [prep(hero, 2, 1), prep(enemy, 8, -1)];
      this.city = city; this.round = 1; this.zones = null; this.over = null; this.gift = false;
      this.crowd = Math.min(70, G.fameOf(this.f[0].stats) + (this.has(0, 'idol') ? 35 : 0));
      this.ev = [];
      this.intent = this.decide(1);
    }
    has(w, r) { return this.f[w].relics.includes(r); }
    dist() { return Math.abs(this.f[0].pos - this.f[1].pos); }
    reach(w, kind) { return kind === 'kick' ? 1 : G.WEAPONS[this.f[w].weapon.type].reach; }
    // Дальность с учётом подшага: удар достаёт и врага, стоящего чуть поодаль
    range(w, a) { return this.reach(w, a) + (this.f[w].fx.snare ? 0 : { quick: 2, normal: 2, power: 1, kick: 1 }[a] || 0); }
    cost(w, a) { return Math.round(G.ACTIONS[a].cost * (1 + this.f[w].level * 0.025) * (this.f[w].big && SWING.includes(a) ? G.BIG.cost : 1)); }
    jumpRange(w) { return 5 + (this.has(w, 'wind') ? 1 : 0); }
    stepRange(w) { return G.stepOf(this.f[w].stats) + (this.has(w, 'wind') ? 1 : 0) + this.f[w].tx.step; }
    can(w, a) {
      const f = this.f[w], d = this.dist(), A = G.ACTIONS[a];
      if (f.st < this.cost(w, a) || (A.mp && f.mp < A.mp)) return false;
      if (A.spell) return f.spells.includes(a) && (a !== 'heal' || f.hp < f.maxHp);
      switch (a) {
        case 'fwd': return d > 1 && !f.fx.snare; // опутанный сетью бьёт с места, но не ходит
        case 'back': return !f.fx.snare && (f.dir > 0 ? f.pos > 0 : f.pos < MAXC);
        case 'jump': return !f.fx.snare && d > this.range(w, 'normal') && d <= this.reach(w) + this.jumpRange(w);
        case 'quick': case 'normal': case 'power': case 'kick': return d <= this.range(w, a);
        case 'jav': return f.jav > 0 && d >= 2;
        case 'potion': return f.potions > 0 && f.hp < f.maxHp;
        case 'ult': return w === 0 && this.crowd >= 100;
      }
      return true;
    }
    hit(w, a) {
      const A = this.f[w], D = this.f[1 - w];
      if (a === 'ult') return 100;
      return clamp(G.hitRaw(A.stats, D.stats, a) - (A.fx.weak ? 15 : 0) + A.tx.acc - D.tx.dodge, 10, 97) * (w ? 1 - G.dodgeOf(D.stats) : 1); // не округляем: каждое очко должно что-то менять
    }
    push(t, o) {
      const s = this.f.map((f) => ({ hp: f.hp, ar: f.ar, st: f.st, mp: f.mp, pos: f.pos, guard: f.guard, fx: Object.keys(f.fx), left: G.fxLeft(f) }));
      this.ev.push(Object.assign({ t, snap: s, crowdNow: this.crowd }, o));
    }
    cheer(n) {
      if (n > 0) n *= (1 + G.cheerOf(this.f[0].stats)) * (this.city.loud ? 1.5 : 1) * (1 + this.f[0].tx.cheer);
      this.crowd = clamp(this.crowd + n, 0, 100);
    }
    damage(w, amount, o = {}) {
      const f = this.f[w];
      if (w === 0 && G.WARDED.includes(o.src)) amount *= 1 - G.wardOf(f.stats); // у врагов магия только для чар
      amount = Math.max(1, Math.round(amount));
      let toAr = 0;
      if (!o.pierce) {
        const share = G.shareOf(f) * (1 - (o.pen || 0));
        const want = amount * share * (o.crush ? 1.7 : 1);
        toAr = Math.min(f.ar, Math.round(want));
        amount = Math.max(0, Math.round(amount - toAr / (o.crush ? 1.7 : 1)));
      }
      f.ar -= toAr; f.hp = Math.max(0, f.hp - amount);
      this.push('dmg', { w, hp: amount, ar: toAr, crit: o.crit, src: o.src || 'hit' });
      if (f.hp <= 0) {
        if (this.has(w, 'phoenix') && !f.revived) {
          f.revived = true; f.hp = Math.round(f.maxHp * (f.rise ? G.RISE.hp : 0.35)); f.fx = {};
          if (f.rise) { f.ar = Math.max(f.ar, Math.round(f.maxAr * G.RISE.ar)); f.st = f.maxSt; f.guard = false; }
          this.push('text', { w, text: f.rise ? 'ВТОРОЕ ДЫХАНИЕ!' : 'ФЕНИКС!', col: '#ffb02a', big: true, rise: f.rise });
          if (f.rise) this.knock(1 - w, 2);
        } else if (!this.over) { this.over = w === 0 ? 'lose' : 'win'; this.push('ko', { w }); }
      }
      return amount + toAr;
    }
    heal(w, n) {
      const f = this.f[w]; n = Math.min(f.maxHp - f.hp, Math.round(n));
      if (n > 0) { f.hp += n; this.push('heal', { w, n }); }
    }
    knock(w, n) {
      const f = this.f[w], from = f.pos;
      if (f.fx.hold) return this.push('text', { w, text: 'Упёрся!', col: '#d8e6a0' }); // только что отлетел: следующие два хода его не сдвинуть
      f.fx.hold = { n: 3 };
      if (this.city.ice) n++;
      n = Math.max(0, n - f.tx.root); if (!n) return this.push('text', { w, text: 'Упёрся!', col: '#d8e6a0' });
      let hitEdge = false;
      for (let i = 0; i < n; i++) {
        const p = f.pos - f.dir;
        if (p < 0 || p > MAXC) { hitEdge = true; break; }
        f.pos = p;
      }
      this.push('knock', { w, from, to: f.pos });
      if (this.city.edge && (hitEdge || f.pos === 0 || f.pos === MAXC) && !this.over) {
        if (w === 1) this.cheer(18);
        this.push('text', { w, text: this.city.edge.toUpperCase() + '!', col: this.city.edgeCol, big: true });
        this.damage(w, f.maxHp * 0.11, { src: 'edge', pierce: true });
      }
    }
    // Крюк: враг оказывается вплотную, теряет силы и не может отойти на своём ходу
    pull(w, v) {
      const D = this.f[v], from = D.pos; while (this.dist() > 1) D.pos += D.dir;
      D.st = Math.max(0, D.st - 14); D.fx.snare = { n: v ? 1 : 2 }; this.push('knock', { w: v, from, to: D.pos, pull: true }); this.push('text', { w: v, text: 'На крюке!', col: '#ffd9a0' });
    }
    base(w) {
      const f = this.f[w], [a, b] = G.weaponDmg(f.weapon);
      return rnd(a, b) * (1 + f.tx.dmg) * (1 + f.tx.fury * (1 - f.hp / f.maxHp)) * G.power(f) * (this.has(w, 'rage') && f.hp < f.maxHp * 0.35 ? 1.4 : 1);
    }
    heavy(w, a) { return this.f[w].big && SWING.includes(a) ? 1 + G.BIG.dmg : 1; }
    soak(w) { return 1 - G.soakOf(this.f[w].stats); }
    // Второе дыхание: клинок пылает и обжигает, даже если удар прошёл мимо. Огонь ослабляет магия героя, а стойка и отход не пускают его совсем
    flame(w, dmg) { const v = 1 - w; if (this.f[w].rise && this.f[w].revived && !this.f[v].guard && !this.over) this.damage(v, dmg * G.RISE.fire, { src: 'burn' }); }
    strike(w, a) {
      const A = this.f[w], v = 1 - w, D = this.f[v], W = G.WEAPONS[A.weapon.type], melee = a !== 'jav';
      const lucky = chance(this.hit(w, a)), raven = lucky && a !== 'ult' && D.tx.omen > (D.omens || 0); if (raven) D.omens = (D.omens || 0) + 1;
      if (!lucky || raven) {
        this.push('attack', { w, a, res: 'miss' });
        this.push('text', raven ? { w: v, text: 'Ворон отвлёк врага!', col: '#c9b6ff', big: true } : { w: v, text: 'Мимо!', col: '#fff' });
        if (w === 0) this.cheer(-3); else this.cheer(3);
        if (melee) this.flame(w, this.base(w) * G.ACTIONS[a].mul * this.soak(v));
        return;
      }
      const crit = a !== 'kick' && chance(5 + W.crit + G.critOf(A.stats) + (this.has(w, 'eye') ? 12 : 0) + A.tx.crit);
      let dmg = this.base(w) * this.heavy(w, a) * G.ACTIONS[a].mul * (crit ? 1.6 : 1) * this.soak(v);
      if (a === 'kick' && this.has(w, 'boot')) dmg *= 2;
      const X = A.tx, arm = melee && a !== 'kick'; // приёмы работают от удара самим оружием
      if (arm) { dmg *= (D.hp < D.maxHp * 0.4 ? 1 + X.finish : 1) * (a === 'jump' ? 1 + X.leap : a === 'ult' ? 1 + X.ult : 1); if (X.first && !A.opened) { dmg *= 1 + X.first; this.push('text', { w, text: 'Первый укол!', col: '#ffe27a' }); } A.opened = true; } else if (a === 'jav') dmg *= 1 + X.jav;
      let counter = false, broken = false, blocked = false;
      if (D.guard && a !== 'ult') {
        if (a === 'kick') { broken = true; D.guard = false; }
        else {
          blocked = true;
          const over = arm && X.flail; dmg *= over ? (a === 'power' ? 0.5 : 0.8) : a === 'power' ? 0.2 : 0.4; if (over) this.push('text', { w: v, text: 'Мимо стойки!', col: '#ffd9a0' });
          counter = melee && !over && this.dist() <= Math.max(2, this.reach(v)) && /* копейщика через клетку тоже достаёт */ (a === 'power' || this.has(v, 'mirror'));
        }
      }
      this.push('attack', { w, a, res: blocked ? 'block' : 'hit', crit });
      const dealt = this.damage(v, dmg, { crit, pen: arm ? 1 - (1 - X.slip) * (1 - (a === 'power' ? X.pierce : 0)) : 0, crush: melee && a !== 'kick' && A.weapon.type === 'mace' });
      if (w === 0) this.cheer(blocked ? 1 : crit ? 14 : { quick: 5, normal: 7, power: 13, kick: 6, jump: 9, jav: 6, ult: 0 }[a]);
      if (melee && !blocked) this.flame(w, dmg);
      if (this.over) return;
      if (melee && a !== 'kick' && this.has(w, 'vamp')) this.heal(w, dealt * 0.12);
      if (melee && this.has(v, 'thorns')) { this.damage(w, dealt * 0.2, { src: 'thorns' }); if (this.over) return; }
      if (melee && D.tx.scald) { this.damage(w, dealt * D.tx.scald, { src: 'burn' }); if (this.over) return; }
      if (melee && D.tx.chill) { A.st = Math.max(0, A.st - D.tx.chill); this.push('text', { w, text: 'Стынет от холода', col: '#9fe8ff' }); }
      if (blocked && arm && chance(X.strip)) { broken = true; counter = false; D.guard = false; }
      if (broken) { D.fx.stun = 1; this.push('text', { w: v, text: 'Стойка сломана!', col: '#ffd23c', big: true }); if (w === 0) this.cheer(12); }
      if (melee && a !== 'kick' && A.tx.siphon && A.mp < A.maxMp) { A.mp = Math.min(A.maxMp, A.mp + A.tx.siphon); this.push('text', { w, text: 'Свет солнца: мана', col: '#ffe27a' }); }
      if (!blocked && a !== 'kick') this.procs(w, v, melee, crit);
      if (a === 'kick' && X.vkick) { D.fx.poison = { n: 4, d: this.base(w) * 0.12 }; this.push('text', { w: v, text: 'Отравлен', col: '#a5ee5a' }); }
      if (arm && crit && X.jolt) { this.push('text', { w: v, text: 'Молния!', col: '#bfe4ff', big: true }); this.damage(v, this.base(w) * X.jolt * this.soak(v), { src: 'bolt', pierce: true }); if (this.over) return; }
      if (a === 'quick' && !blocked && chance(X.twice)) { this.push('text', { w, text: 'Дважды!', col: '#ffe27a' }); this.push('attack', { w, a, res: 'hit' }); this.damage(v, dmg / (crit ? 1.6 : 1) * 0.8, {}); if (this.over) return; }
      if (a === 'kick' || a === 'ult') this.knock(v, a === 'ult' ? 2 : 2 + (this.has(w, 'boot') ? 1 : 0));
      else if (a === 'power' && !blocked) { if (X.hook) this.pull(w, v); else this.knock(v, 1 + X.shove); }
      if (this.over) return;
      if (a === 'power' && !blocked && chance(X.toll)) { D.fx.stun = 1; this.push('text', { w: v, text: 'Оглушён!', col: '#ffd23c', big: true }); if (w === 0) this.cheer(8); }
      if (blocked && !broken && melee && chance(D.tx.gaze)) { A.fx.stun = 1; this.push('text', { w, text: 'Окаменел!', col: '#c8d0c0', big: true }); }
      if (blocked && !broken && melee && !counter && D.tx.brace) this.knock(w, D.tx.brace);
      if (this.over) return;
      const rip = !counter && blocked && melee && D.tx.riposte && this.dist() <= Math.max(2, this.reach(v)) ? D.tx.riposte : 0; // преторианец отвечает на любой удар в щит, но слабее контрудара
      if ((counter || rip) && !this.over) {
        this.push('text', { w: v, text: rip ? 'Ответный удар!' : 'КОНТРУДАР!', col: '#7fe3ff', big: !rip });
        this.push('attack', { w: v, a: 'quick', res: 'hit' });
        if (!rip) A.st = Math.max(0, A.st - 18);
        if (v === 0) this.cheer(rip ? 6 : 18);
        this.damage(w, this.base(v) * this.heavy(v, 'quick') * (rip || 0.85) * this.soak(w), { crush: D.weapon.type === 'mace' });
      }
    }
    procs(w, v, melee, crit) {
      const A = this.f[w], D = this.f[v], p = this.base(w);
      if (melee && chance((A.weapon.type === 'axe' ? 30 : 0) + A.tx.bleed)) { D.fx.bleed = { n: 3, d: p * 0.14 }; this.push('text', { w: v, text: 'Кровотечение', col: '#ff5a5a' }); }
      if (!melee) return;
      if (A.weapon.el === 'fire' && chance(35)) { D.fx.burn = { n: 3, d: p * 0.16 }; this.push('text', { w: v, text: 'Горит!', col: '#ff9a3a' }); }
      if (crit && A.tx.venom || A.weapon.el === 'poison' && chance(35)) { D.fx.poison = { n: 5, d: p * 0.1 }; this.push('text', { w: v, text: 'Отравлен', col: '#a5ee5a' }); }
      if (A.weapon.el === 'frost' && chance(18)) { D.fx.stun = 1; this.push('text', { w: v, text: 'Заморожен!', col: '#9fe8ff' }); }
      if (chance(A.tx.snare)) { D.fx.snare = { n: v ? 1 : 2 }; this.push('text', { w: v, text: 'Опутан сетью!', col: '#9fe0c8' }); } // герой ходит первым, поэтому на нём сеть должна пережить конец раунда
    }
    // Один ход бойца. Возвращает список событий для анимации.
    act(w, a) {
      this.ev = [];
      const f = this.f[w], v = 1 - w, foe = this.f[v], A = G.ACTIONS[a];
      f.guard = false;
      f.st -= this.cost(w, a);
      if (A.mp) f.mp -= A.mp;
      const step = (n) => { const from = f.pos; for (let i = 0; i < n && this.dist() > 1; i++) f.pos += f.dir; return from; };
      if (w === 0 && f.last === a && a !== 'fwd') { this.cheer(-7); this.push('text', { w, text: 'Толпе скучно…', col: '#c9b8a0' }); }
      switch (a) {
        case 'fwd': { const from = step(this.stepRange(w)); this.push('move', { w, from, to: f.pos }); break; }
        case 'back': {
          const from = f.pos; f.pos = clamp(f.pos - f.dir * this.stepRange(w), 0, MAXC);
          if (w === 0) this.cheer(-5);
          this.push('move', { w, from, to: f.pos, back: true });
          if (this.city.edge && (f.pos === 0 || f.pos === MAXC)) this.damage(w, f.maxHp * 0.06, { src: 'edge', pierce: true });
          break;
        }
        case 'ult': case 'jump': {
          const from = f.pos, r = this.reach(w);
          while (this.dist() > r) f.pos += f.dir;
          if (from !== f.pos) this.push('move', { w, from, to: f.pos, jump: true });
          if (a === 'ult') { this.crowd = 15; f.st = Math.min(f.maxSt, f.st + f.maxSt * 0.4); this.push('ult', { w }); }
          this.strike(w, a); break;
        }
        case 'quick': case 'normal': case 'power': case 'kick': {
          const from = f.pos, r = this.reach(w, a);
          for (let i = this.range(w, a) - r; i > 0 && this.dist() > r; i--) f.pos += f.dir;
          if (from !== f.pos) this.push('move', { w, from, to: f.pos });
          if (this.dist() > this.reach(w, a)) {
            this.push('attack', { w, a, res: 'miss' }); this.push('text', { w, text: 'В пустоту!', col: '#fff' });
            if (w === 1) this.cheer(8);
          } else this.strike(w, a);
          break;
        }
        case 'jav': f.jav--; this.push('shoot', { w, kind: 'jav' }); this.strike(w, 'jav'); break;
        case 'guard': f.guard = true; this.push('guard', { w }); break;
        case 'rest': f.st = Math.min(f.maxSt, f.st + f.maxSt * 0.5); if (w === 0) this.cheer(-4); this.push('rest', { w }); break;
        case 'potion': f.potions--; this.push('potion', { w }); this.heal(w, f.maxHp * (w ? 0.4 : G.potionOf(f.stats))); break;
        case 'taunt': {
          this.push('taunt', { w, text: pick(G.TAUNTS) });
          if (w === 0) this.cheer(12);
          if (chance(G.tauntOf(f.stats, foe.stats) + f.tx.mock)) { foe.fx.weak = { n: 3 }; foe.st = Math.max(0, foe.st - 10 - f.tx.mock / 2); this.push('text', { w: v, text: 'Вне себя! −15% точности', col: '#ffb0e0' }); }
          break;
        }
        case 'heal': this.push('cast', { w, a }); this.heal(w, G.spellPow('heal', f.stats) * (1 + f.tx.spell)); break;
        default: { // боевые заклинания
          this.push('cast', { w, a });
          const pow = G.spellPow(a, f.stats) * (1 + f.tx.spell) * rnd(0.85, 1.15) * (f.last === a ? 0.5 : 1); // то же заклинание подряд враг уже ждёт
          this.damage(v, pow * (foe.guard ? 0.7 : 1), { src: a, pierce: a === 'bolt' });
          if (w === 0) this.cheer(9);
          if (this.over) break;
          if (a === 'fireball') foe.fx.burn = { n: 3, d: pow * 0.12 };
          if (a === 'ice') { foe.fx.stun = 1; this.push('text', { w: v, text: 'Скован льдом!', col: '#9fe8ff' }); }
        }
      }
      f.last = a;
      f.st = Math.max(0, f.st);
      if (w === 0 && !this.over && !this.gift && this.crowd >= 60) {
        this.gift = true;
        if (f.hp < f.maxHp * 0.7) { this.push('gift', { w, text: 'Толпа бросает вам жареную курицу!' }); this.heal(0, f.maxHp * 0.18); }
        else { f.st = f.maxSt; f.jav++; this.push('gift', { w, text: 'Толпа бросает дротик и флягу: силы восстановлены!' }); }
      }
      return this.ev;
    }
    enemyTurn() {
      const f = this.f[1];
      if (f.fx.stun) { delete f.fx.stun; f.guard = false; this.ev = []; this.push('stun', { w: 1 }); return this.ev; }
      let a = this.intent;
      // От мощного удара можно уйти шагом назад: замах уже не остановить.
      if (!(a === 'power' && f.st >= this.cost(1, a)) && !this.can(1, a)) a = this.decide(1);
      return this.act(1, a);
    }
    // Проверка в начале хода игрока: true, если ход пропущен
    heroStunned() {
      if (!this.f[0].fx.stun) return null;
      delete this.f[0].fx.stun; this.f[0].guard = false; this.ev = []; this.push('stun', { w: 0 }); return this.ev;
    }
    endRound() {
      this.ev = [];
      if (this.zones && !this.over) {
        this.push('zone', { cells: this.zones });
        const z = this.zones; this.zones = null;
        for (const w of [1, 0]) if (!this.over && z.includes(this.f[w].pos)) {
          if (w === 1) this.cheer(15);
          this.damage(w, this.f[w].maxHp * 0.12, { src: 'zone', pierce: true });
        }
      } else if (this.city.zone && this.round % 3 === 2 && !this.over) {
        const c = this.f[pick([0, 1])].pos;
        this.zones = [c - 1, c, c + 1].filter((x) => x >= 0 && x <= MAXC);
        this.push('warn', { cells: this.zones });
      }
      for (const w of [0, 1]) {
        const f = this.f[w];
        for (const k of ['bleed', 'burn', 'poison', 'weak', 'hold', 'snare']) {
          const e = f.fx[k]; if (!e || this.over) continue;
          if (e.d) this.damage(w, e.d, { src: k, pierce: k !== 'burn' });
          if (--e.n <= 0) delete f.fx[k];
        }
        if (f.tx.regen && !this.over && f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * f.tx.regen)); // лечит молча: всплывать каждый ход незачем
        f.st = Math.min(f.maxSt, f.st + 4); f.mp = Math.min(f.maxMp, f.mp + (this.has(w, 'lotus') ? 7 : 1));
      }
      this.round++;
      if (!this.over) this.intent = this.decide(1);
      this.push('sync', {});
      return this.ev;
    }
    decide(w) {
      const f = this.f[w], foe = this.f[1 - w], d = this.dist(), o = {};
      const edge = this.city.edge && !foe.fx.hold && (foe.dir > 0 ? foe.pos <= 2 : foe.pos >= MAXC - 2);
      if (d > this.reach(w)) { o.fwd = 2.5; o.jump = 3; o.quick = 2; o.normal = 3; o.power = 1.5; o.guard = d <= this.range(1 - w, 'normal') && f.last !== 'guard' ? 1.5 : 0; o.jav = 2.5; o.taunt = 0.5; }
      else { o.quick = 3; o.normal = 4.5; o.power = 3; o.kick = edge ? 4 : 1.2; o.guard = f.last === 'guard' ? 0 : 1.8; o.taunt = 0.4; }
      if (this.zones && this.zones.includes(f.pos)) { o.back = 4; o.fwd = (o.fwd || 0) + 3; }
      if (f.rise && f.revived) { o.guard = 0; o.power = (o.power || 0) * 2; } // вторая фаза: только вперёд, зато замах виден заранее
      if (f.st < f.maxSt * 0.3) o.rest = 5;
      if (f.hp < f.maxHp * 0.35) { o.potion = 6; o.heal = 6; }
      o.fireball = 2.5; o.ice = 2; o.bolt = 2.5;
      const list = Object.keys(o).filter((a) => o[a] > 0 && this.can(w, a));
      if (!list.length) return 'rest';
      let r = Math.random() * list.reduce((s, a) => s + o[a], 0);
      for (const a of list) if ((r -= o[a]) <= 0) return a;
      return list[0];
    }
  }
  G.Battle = Battle; G.MELEE = MELEE;

  G.rewards = (hero, enemy, crowd, mercy) => ({
    gold: Math.round(enemy.gold * (1 + crowd / 250) * (hero.relics.includes('midas') ? 1.25 : 1) * (mercy ? 1 : 1.3)),
    xp: Math.round(enemy.xp * (hero.relics.includes('scholar') ? 1.2 : 1) * (mercy ? 1.3 : 1)),
  });
  // Поражение: лекарь берёт 15% кошелька, но за честный бой распорядитель платит пятую часть награды, чтобы невезучий мог сменить снаряжение
  G.defeat = (h, e, quit) => ({ fee: Math.round(h.gold * 0.15), pay: quit ? 0 : Math.round(e.gold * 0.2), xp: Math.round(e.xp * 0.25) });
  G.addXp = (h, n) => {
    let ups = 0; h.xp += n;
    while (h.xp >= G.xpNeed(h.level)) { h.xp -= G.xpNeed(h.level); h.level++; h.points += 4; ups++; }
    return ups;
  };
  G.WINS_NEEDED = 3;
})(globalThis.G);

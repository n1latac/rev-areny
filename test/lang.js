// Проверка переводов без зависимостей: node test/lang.js
// Собирает русские тексты прямо из кода и смотрит, что у каждого есть английский и украинский и что они целы.
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
for (const f of ['lang', 'lang/en', 'lang/uk', 'data', 'champs', 'story', 'logic']) require('../js/' + f + '.js');
const G = globalThis.G, RU = /[а-яё]/i, LANGS = ['en', 'uk']; let bad = 0; const fail = (...a) => { bad++; console.log(...a); };

// ---------- Русские строки в коде, кроме комментариев. kind: str обычная, tag шаблон с _`…`, tpl шаблон без перевода ----------
function scan(src) {
  const out = []; let i = 0, line = 1; const next = () => { if (src[i] === '\n') line++; return src[i++]; };
  (function code(inner) {
    let depth = 0, prev = '';
    while (i < src.length) {
      const c = src[i], two = src.substr(i, 2);
      if (two === '//') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (two === '/*') { while (src.substr(i, 2) !== '*/') next(); i += 2; continue; }
      if (c === '/' && (!prev || /[(,=:[!&|?{};]/.test(prev))) { let set = false; i++; while (src[i] !== '/' || set) { if (src[i] === '\\') i++; else if (src[i] === '[') set = true; else if (src[i] === ']') set = false; i++; } i++; prev = 'x'; continue; }
      if (c === "'" || c === '"') { let s = ''; const at = line; i++; while (src[i] !== c) { if (src[i] === '\\') i++; s += next(); } i++; out.push({ kind: 'str', s, at }); prev = 'x'; continue; }
      if (c === '`') {
        const kind = /(^|[^\w$.])_$|G\.t$/.test(src.slice(Math.max(0, i - 3), i)) ? 'tag' : 'tpl', at = line; let s = '', n = 0; i++;
        while (src[i] !== '`') { if (src[i] === '\\') { i++; s += next(); } else if (src.substr(i, 2) === '${') { i += 2; code(true); s += '{' + n++ + '}'; } else s += next(); }
        i++; out.push({ kind, s, at }); prev = 'x'; continue;
      }
      if (c === '{') depth++; if (c === '}') { if (inner && !depth) { i++; return; } depth--; }
      if (!/\s/.test(c)) prev = c; next();
    }
  })(false);
  return out.filter((x) => RU.test(x.s));
}
const texts = new Map(), add = (s, where) => { if (!texts.has(s)) texts.set(s, where); };
const LOGO = ['РЁВ', 'АРЕНЫ', 'РЕВ', 'АРЕНИ']; // слова и буквы логотипа рисуются, а не пишутся
for (const f of ['data', 'champs', 'story', 'logic', 'main']) for (const { kind, s, at } of scan(read(`js/${f}.js`))) {
  const where = `js/${f}.js:${at}`;
  if (f === 'main' && (s.length === 1 || LOGO.includes(s))) continue;
  if (kind !== 'tpl') { add(s, where); continue; }
  const rest = s.replace(/data-ru="([^"]*)"/g, (m, k) => { add(k, where); return ''; }); if (RU.test(rest)) fail('Текст мимо перевода, нужен шаблон _`…`:', where, rest.trim().slice(0, 90));
}
for (const c of G.CITIES) if (c.edge) add(c.edge.toUpperCase() + '!', 'js/logic.js, край арены');
for (const f of ['arena', 'core', 'fx', 'poses', 'town', 'fighter']) if (/fillText|strokeText/.test(read(`js/draw/${f}.js`))) fail('Надпись на холсте мимо перевода: js/draw/' + f + '.js');
for (const m of read('style.css').matchAll(/content:\s*(['"])(.*?)\1/g)) if (RU.test(m[2])) fail('Русский текст в style.css:', m[2]);

// ---------- У каждого текста есть перевод, в словаре нет лишнего ----------
const NUM = /\{[^}]*\}|[+−×]?\d+(?:[.,]\d+)?/g, norm = (s) => s.replace(NUM, (x) => (x[0] === '{' ? x : '#'));
for (const l of LANGS) {
  G.setLang(l); const map = G.langMap(l);
  for (const [s, where] of texts) { G.langMiss.clear(); G.t(s); if (G.langMiss.size) fail(`Нет перевода (${l}):`, where, s); }
  for (const a of G.NAMES) for (const b of G.NICKS) { G.langMiss.clear(); G.tName(a + ' ' + b); if (G.langMiss.size) fail(`Имя (${l}):`, a, b); }
  const used = new Set(); for (const s of texts.keys()) { used.add(norm(s)); for (const p of s.split(/, |\. /)) used.add(norm(p)); }
  for (const k in map) if (RU.test(k) && !used.has(norm(k))) fail(`Лишний ключ (${l}), в коде такого текста нет:`, k);
  const seen = {}; for (const k in map) { const n = norm(k); if (seen[n] && norm(map[seen[n]]) !== norm(map[k])) fail(`Ключи отличаются только числом, а переводы разные (${l}):`, seen[n], '|', k); seen[n] = k; }
}
const keys = LANGS.map((l) => new Set(Object.keys(G.langMap(l)))); for (const k of keys[0]) if (!keys[1].has(k)) fail('Есть в en, нет в uk:', k); for (const k of keys[1]) if (!keys[0].has(k)) fail('Есть в uk, нет в en:', k);

// ---------- Подстановки, буквы, знаки ----------
const NAMED = { имя: 'name', узлы: 'knots' }, holes = (s) => [...new Set((s.match(/\{[^}]*\}/g) || []).map((x) => { const n = x.slice(1, -1).split('|')[0]; return NAMED[n] || n; }))].sort().join();
for (const l of LANGS) for (const [k, v] of Object.entries(G.langMap(l))) {
  if (!v || !v.trim()) fail(`Пустой перевод (${l}):`, k);
  if (holes(k) !== holes(v)) fail(`Подстановки не совпали (${l}):`, k, '→', v);
  if (l === 'en' && /[\u0400-\u04ff]/.test(v)) fail('Кириллица в английском:', v);
  if (l === 'uk' && /[ыэъё]/i.test(v)) fail('Русская буква в украинском:', v);
  if (l === 'uk' && /[a-z]/i.test(v.replace(/\{[^}]*\}/g, ''))) fail('Латиница в украинском:', v);
  if (/["<>&'`]/.test(v)) fail(`Знак ломает разметку, нужны ’ “ ” « » (${l}):`, v);
  if (/^\s|\s$|\s\s/.test(v)) fail(`Лишний пробел (${l}):`, v);
  for (const m of v.matchAll(/\{\d\|([^}]*)\}/g)) { const n = m[1].split('|').length; if (l === 'en' ? n !== 2 : n < 3) fail(`Не все формы числа (${l}):`, v); }
  if (/^\(/.test(k) !== /^\(/.test(v)) fail(`Жест в скобках потерял скобки (${l}):`, v);
}

// ---------- Числа ----------
const eq = (l, got, want) => { if (got !== want) fail(`Число (${l}): «${got}», а нужно «${want}»`); };
const HITS = '{0} {0|удар|удара|ударов|удара}', forms = { ru: ['1 удар', '3 удара', '5 ударов', '11 ударов', '21 удар', '2,5 удара'], en: ['1 hit', '3 hits', '5 hits', '11 hits', '21 hits', '2.5 hits'], uk: ['1 удар', '3 удари', '5 ударів', '11 ударів', '21 удар', '2,5 удару'] };
for (const l in forms) { G.setLang(l); [1, 3, 5, 11, 21, 2.5].forEach((n, i) => eq(l, G.t(HITS, n), forms[l][i])); eq(l, G.num(1.5), l === 'en' ? '1.5' : '1,5'); }
G.setLang('en'); eq('en', G.t('×1,9 по броне'), '×1.9 vs armor'); eq('en', G.t('+3% урона, −8% к точности'), '+3% damage, −8% accuracy'); G.setLang('uk'); eq('uk', G.t('×1,9 по броне'), '×1,9 по броні');
G.setLang('ru'); for (const s of texts.keys()) if (!/\{\d/.test(s)) eq('ru', G.t(s), s);

// ---------- Язык без выбора: старое сохранение остаётся русским, новичку язык браузера ----------
{
  const guess = (nav, store) => { globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null) }; Object.defineProperty(globalThis, 'navigator', { value: { language: nav }, configurable: true }); return G.guessLang(); };
  for (const [nav, store, want] of [['uk-UA', {}, 'uk'], ['ru-RU', {}, 'ru'], ['en-US', {}, 'en'], ['de-DE', {}, 'en'], ['en-US', { 'rev-areny-save': '{}' }, 'ru'], ['ru', { 'rev-areny-save': '{}', 'rev-areny-lang': 'uk' }, 'uk'], ['uk', { 'rev-areny-lang': 'xx' }, 'uk']]) { const got = guess(nav, store); if (got !== want) fail('Выбор языка:', nav, JSON.stringify(store), 'получился', got, 'а нужен', want); }
}

console.log(bad ? `ОШИБОК: ${bad}` : `переводы в порядке: текстов ${texts.size}, языков 3`); process.exit(bad ? 1 : 0);

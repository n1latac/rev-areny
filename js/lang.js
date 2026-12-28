// Языки. Русский текст в коде это и исходник, и ключ: G.t(текст) отдаёт его перевод из js/lang/en.js и js/lang/uk.js.
// Правила, сохранения и сравнения строк живут на русском, переводится только то, что попадает на экран. Как добавлять тексты: docs/LANG.md
globalThis.G = globalThis.G || {};
(function (G) {
  const KEY = 'rev-areny-lang', DICT = {};
  G.LANGS = { ru: 'Русский', en: 'English', uk: 'Українська' };
  G.lang = 'ru';
  // Числа в ключе и в переводе заменяемы: «+9% к криту» переводит и «+7% к криту», поэтому правка баланса не ломает перевод
  const NUM = /\{[^}]*\}|[+−×]?\d+(?:[.,]\d+)?/g;
  const nums = (s) => (s.match(NUM) || []).filter((x) => x[0] !== '{'), norm = (s) => s.replace(NUM, (x) => (x[0] === '{' ? x : '#'));
  const dec = (s) => String(s).replace(/(\d)[.,](?=\d)/g, G.lang === 'en' ? '$1.' : '$1,');
  G.num = dec;
  G.addLang = (code, map) => {
    const D = DICT[code] = DICT[code] || { map: {}, num: {} }; Object.assign(D.map, map);
    for (const k in map) { const a = nums(k), b = nums(map[k]); if (a.length && a.length === b.length && a.every((x, i) => x.replace(',', '.') === b[i].replace(',', '.'))) D.num[norm(k)] = norm(map[k]); }
  };
  G.langMap = (code) => (DICT[code] || { map: {} }).map; // для проверки test/lang.js
  function find(k) {
    const D = DICT[G.lang]; if (D.map[k] !== undefined) return D.map[k];
    const v = D.num[norm(k)]; if (v === undefined) return null;
    const n = nums(k); let i = 0; return v.replace(/#/g, () => dec(n[i++]));
  }
  // Свойства вещей собраны из кусочков: «+8% урона, +5% к криту». Целиком такой строки в словаре может не быть
  function pieces(k) { if (!/, |\. /.test(k)) return null; const l = k.split(/(, |\. )/).map((x, i) => (i % 2 ? x : find(x))); return l.includes(null) ? null : l.join(''); }
  // Множественное число: {0|удар|удара|ударов|удара}, последняя форма для дробей. В английском две: {0|hit|hits}
  const form = (n, f) => {
    if (G.lang === 'en') return n === 1 ? f[0] : f[1]; if (n % 1) return f[3] || f[1];
    const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? f[0] : a > 1 && a < 5 && (b < 11 || b > 14) ? f[1] : f[2];
  };
  const fill = (s, p) => (p.length ? s.replace(/\{(\d)(?:\|([^}]*))?\}/g, (m, i, f) => (f ? form(+p[i], f.split('|')) : typeof p[i] === 'number' ? dec(p[i]) : p[i])) : s);
  G.langMiss = new Set(); // чего не нашлось в словаре: смотреть в консоли, пока правите тексты
  // G.t('текст'), G.t('текст {0}', x) или шаблоном G.t`текст ${x}`: подстановки станут {0}, {1}
  G.t = (k, ...p) => {
    if (Array.isArray(k)) k = k.reduce((a, s, i) => a + '{' + (i - 1) + '}' + s);
    if (!k || G.lang === 'ru') return fill(k || '', p);
    let v = find(k); if (v === null) v = pieces(k); if (v === null) { if (/[а-яё]/i.test(k)) G.langMiss.add(k); v = k; }
    return fill(v, p);
  };
  // Имя бойца: у обычного врага это имя и прозвище из двух списков
  G.tName = (n) => { if (G.lang === 'ru' || find(n) !== null) return G.t(n); const i = n.indexOf(' '); return i < 0 ? G.t(n) : G.t(n.slice(0, i)) + ' ' + G.t(n.slice(i + 1)); };
  // Без выбора: со старым сохранением остаётся русский, новым игрокам язык браузера
  G.guessLang = () => {
    try { const l = localStorage.getItem(KEY); if (G.LANGS[l]) return l; if (localStorage.getItem('rev-areny-save')) return 'ru'; } catch (e) { /* без хранилища решает браузер */ }
    const n = String((globalThis.navigator || {}).language || 'ru').slice(0, 2).toLowerCase(); return n === 'ru' || n === 'uk' ? n : 'en';
  };
  G.setLang = (l, keep) => { G.lang = G.LANGS[l] ? l : 'ru'; if (keep) try { localStorage.setItem(KEY, G.lang); } catch (e) { /* не запомним, но сработает */ } };
})(globalThis.G);

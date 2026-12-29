// Экраны, анимация боя, сохранение.
(function (G) {
  const $ = (s) => document.querySelector(s), ui = $('#ui'), stage = $('#stage'), cv = $('#cv'), c = cv.getContext('2d');
  const KEY = 'rev-areny-save', esc = (s) => String(s).replace(/[&<>"']/g, (m) => '&#' + m.charCodeAt(0) + ';');
  const _ = G.t, gl = G.tName; // перевод текста и имени бойца, см. js/lang.js
  let hero = null, screen = 'title', time = 0, V = null, preview = null, scale = 1;
  // Телефон и планшет: крупная раскладка (.touch в style.css). touched: последнее нажатие было пальцем, а не мышью
  const view = $('#view'), TOUCH = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && Math.min(window.screen.width, window.screen.height) < 600);
  let side = false, touched = false, downAt = 0, naming = false, fitKey = '';

  // Чёткость холста: если кадры не успевают, снижаем её по ступеням
  const QUALITY = [2, 1.5, 1.25, 1]; let quality = 0, samples = [], calm = 0, best = 0, dens = 0;
  function tune(ms) {
    if (document.hidden || ms > 250) return;
    samples.push(ms); if (samples.length < 50) return;
    const m = samples.slice(15).sort((a, b) => a - b)[17]; samples = [];
    if (m > 24 && quality < QUALITY.length - 1) {
      if (calm < 0) best = quality + 1; // вернули чёткость, и снова тормозит: выше уже не поднимаем
      calm = 0; const w = cv.width; do quality++; while (quality < QUALITY.length - 1 && QUALITY[quality] * 1280 >= w); fit();
    } else if (m < 19 && quality > best) { // короткий рывок прошёл: через 5 спокойных замеров поднимаем на ступень
      if (++calm >= 5 && !(V && V.busy)) { quality--; calm = -4; fit(); } // поднимаем только в паузе, не посреди удара
    } else if (calm < 0) calm++; else calm = 0;
  }
  function fit() {
    if (naming) return; // открыта клавиатура: экран под ней не перестраиваем
    // Меряем #view, а не innerWidth: Chrome на Android растягивает innerWidth под ширину сцены, и игра вылезала за экран
    const w = view.clientWidth || innerWidth, h = view.clientHeight || innerHeight, up = TOUCH && h > w, turn = up && side; // side: телефон держат боком, а экран не поворачивается
    scale = turn ? Math.min(h / 1280, w / 720) : Math.min(w / 1280, h / 720);
    stage.style.transform = `${turn ? 'rotate(90deg) ' : ''}scale(${scale}) translate(-50%,-50%)`; view.classList.toggle('up', up && !side); view.classList.toggle('side', turn);
    const key = [scale, quality, devicePixelRatio].join(); if (key === fitKey) return; fitKey = key;
    const d = Math.min(QUALITY[quality], Math.max(1, scale * (devicePixelRatio || 1))); cv.width = 1280 * d; cv.height = 720 * d; c.setTransform(d, 0, 0, d, 0, 0);
    dens = Math.max(dens, d); cv.qk = dens / d; // спрайты держат прежнюю плотность: смена чёткости не заставляет печь их заново посреди боя
  }
  addEventListener('resize', fit); if (window.ResizeObserver) new ResizeObserver(fit).observe(view); fit();

  // Пергамент и железо в style.css это SVG-шум: видеокарта считала его заново при каждой перерисовке кнопки или шкалы.
  // Один раз превращаем их в картинки под текущую плотность экрана. Не вышло: остаётся исходный SVG, вид тот же.
  const SKINS = ['--parch', '--metal'].map((k) => [k, getComputedStyle(document.documentElement).getPropertyValue(k).trim().replace(/^url\(["']?|["']?\)$/g, '').replace(/\\(.)/g, '$1')]); let skinD = 0, skinT;
  function skins() {
    const d = Math.min(3, Math.max(1, Math.ceil(scale * (devicePixelRatio || 1) * 4) / 4)); if (d === skinD) return; skinD = d;
    for (const [k, src] of SKINS) {
      const m = new Image(); m.onload = () => {
        const q = document.createElement('canvas'); q.width = m.naturalWidth * d; q.height = m.naturalHeight * d; q.getContext('2d').drawImage(m, 0, 0, q.width, q.height);
        try { q.toBlob((b) => { if (!b || d !== skinD) return; const u = URL.createObjectURL(b), p = new Image(); p.onload = () => document.documentElement.style.setProperty(k, `image-set(url("${u}") ${d}x)`); p.src = u; }); } catch (e) { /* холст закрыт для чтения: рисует сам браузер */ }
      }; m.src = src;
    }
  }
  addEventListener('resize', () => { clearTimeout(skinT); skinT = setTimeout(skins, 400); }); skins();

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(hero)); } catch (e) { /* приватный режим: играем без сохранения */ } };
  const load = () => { try { return migrate(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return null; } };
  // hero.story: e/k/b/w + номер города (вход, разговор после полубосса, перед боем, после победы), m/g пощажено и обобрано, v версия сюжета, ending. В старых сохранениях поля нет: пройденное считаем увиденным.
  function migrate(h) {
    if (!h || !h.story) { if (!h || !h.stats) return null; h.story = {}; for (let i = 0; i < 6; i++) if (h.champion ? i < 5 : i < h.city) for (const k of 'ebw') h.story[k + i] = 1; if (h.champion) h.story.e5 = 1; }
    return G.migrateRules(G.migrateTrophies(h));
  }
  let tt; const toast = (s) => { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), Math.max(1900, s.length * 75)); };

  // ---------- Иконки: сетка 32×32, цвет от текста, прорези цветом --cut ----------
  const DISP = "'PT Serif Caption', 'PT Serif', 'Palatino Linotype', Georgia, serif", CUT = 'var(--cut, #1b1118)';
  const F = (d, x = '') => `<path d="${d}" ${x}/>`, L = (d, w = 2.8) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const K = (d, w = 2) => `<path d="${d}" fill="none" stroke="${CUT}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`, KF = (d) => `<path d="${d}" fill="${CUT}"/>`, dot = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  const HEART = 'M16 29C6 21 3 16 3 11a7 7 0 0 1 13-4 7 7 0 0 1 13 4c0 5-3 10-13 18z', SHIELD = 'M16 3 27 7v8c0 7-5 12-11 14C10 27 5 22 5 15V7z', FLAME = 'M17 2c1 6 9 9 9 17 0 6-4 11-10 11S6 25 6 19c0-5 3-7 4-11 2 1 3 3 3 5 3-3 4-7 4-11z';
  const spikes = (n, a, b) => 'M' + Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? a : b, t = Math.PI * i / n; return (16 + Math.sin(t) * r).toFixed(1) + ' ' + (16 - Math.cos(t) * r).toFixed(1); }).join('L') + 'z';
  const THUMB = 'M12 14l5-11c4 0 4 4 3 9h7c3 0 3 3 2 5l-3 9c-1 2-2 2-4 2H12zM3 14h6v14H3z';
  const ICONS = {
    back: F('M14 4 2 16l12 12v-8h7l8 5-3-9 3-9-8 5h-7z'), fwd: F('M18 4l12 12-12 12v-8h-7l-8 5 3-9-3-9 8 5h7z'),
    jump: L('M4 25C6 8 18 5 24 15', 3.6) + F('M30 11l-2 14-11-8z') + L('M3 30h7M14 30h4', 2.2),
    quick: F('M30 3l-3 9-11 11-6-6L21 6z') + L('M8 15l10 10M10.500 22.500 5 28') + L('M3 5h10M3 10h6', 2.2),
    normal: F('M4 3l5 1 16 16-4 4L5 8zM28 3l-5 1L7 20l4 4L27 8z') + L('M19 27l8-8M13 27l-8-8M24 24l4 4M8 24l-4 4'),
    power: `<g transform="rotate(42 16 16)">${F('M5 3h22l-2 6 2 6H5l2-6zM14 15h4v16h-4z')}${K('M11 4v10M21 4v10', 1.6)}</g>`,
    kick: F('M10 2h10v13l8 4c2 1 3 4 2 9H10z') + K('M10 24h20M15 8h5M15 12h5', 1.8) + L('M2 9h5M2 15h4M2 21h5', 2.4),
    guard: F(SHIELD) + K('M16 8v16M9.500 13.500h13', 2.4), jav: L('M4 28 21 11', 2.6) + F('M31 1l-3 15-5-3-4-4-3-5z') + F('M2 22l5-5 1 5 2 2 5 1-5 5-6 1-3-3z') + K('M5 27l6-6', 1.4),
    taunt: F('M3 4h26v18H16l-8 8v-8H3z') + K('M11 9v5M16 9v5M21 9v5', 3) + KF(dot(11, 18, 1.6) + dot(16, 18, 1.6) + dot(21, 18, 1.6)),
    rest: F('M7 2h18v4l-6.500 10L25 26v4H7v-4l6.500-10L7 6z') + K('M11 7h10M12 26l4-4 4 4', 1.8),
    potion: F('M12 2h8v3h-1v6l7 12c1.500 3 0 7-3 7H9c-3 0-4.500-4-3-7l7-12V5h-1z') + K('M9 20h14', 2) + KF(dot(14, 25, 1.7) + dot(19, 24, 1.2)),
    ult: F('M7 9C8 2 24 2 25 9l-4 3H11z') + F('M8 13c2-4 14-4 16 0l6 4-5 1-1 7-8 6-8-6-1-7-5-1z') + KF(dot(12.5, 19, 2.6) + dot(19.5, 19, 2.6)) + K('M8 13.5c4-2 12-2 16 0M16 16v13M13 24v3M19 24v3', 1.6), // шлем с гребнем
    fireball: F(FLAME) + KF('M16 28c-3 0-5-2-5-5 0-3 3-4 4-8 3 2 6 5 6 8s-2 5-5 5z'), ice: L('M16 2v28M4 9l24 14M28 9 4 23M12 4l4 4 4-4M12 28l4-4 4 4M4 14l5-2-1-6M28 18l-5 2 1 6M28 14l-5-2 1-6M4 18l5 2-1 6', 2.3),
    heal: F(HEART) + K('M16 10v11M10.500 15.500h11', 3.6), bolt: F('M20 1 5 18h8l-3 13 17-19h-9z'),
    coin: F(dot(16, 16, 13.5)) + K(dot(16, 16, 9.8), 1.5) + KF('M10 13l3.500 2.500L16 10l2.500 5.500L22 13l-1.500 8h-9z'), xp: F(spikes(5, 6, 14.5)), hp: F(HEART), ar: F(SHIELD) + K('M10 11l6 5 6-5M10 18l6 5 6-5', 2),
    st: F('M16 3l12 11-4 4-8-7-8 7-4-4zM16 14l12 11-4 4-8-7-8 7-4-4z'), mp: F('M16 1l10 11-10 19L6 12z') + K('M6 12h20M12.500 12 16 29l3.500-17', 1.5),
    poison: F('M16 2C8 2 4 7 4 14c0 4 2 6 4 8v7h16v-7c2-2 4-4 4-8 0-7-4-12-12-12z') + KF(dot(11, 15, 3.4) + dot(21, 15, 3.4) + 'M16 18l2 4h-4z') + K('M13 29v-3M19 29v-3', 1.8),
    yield: F('M9 30C7 26 6 22 7 17c1-2 4-2 5 0V4c0-4 6-4 6 0v10h5c4 0 5 3 4 7l-2 9z') + K('M18 18h7M18 22h7M18 26h6', 1.8), rudis: F('M16 1l4 5v15h-8V6zM5 20h22v4H5zM14 24h4v7h-4z') + K('M16 6v13M14 10l1 5M18 9v6', 1.3),
    crown: F('M2 9l8 6 6-12 6 12 8-6-4 18H6z') + K('M7 23h18', 1.8),
    sound: F('M3 12h6l9-8v24l-9-8H3z') + L('M22 11c3 3 3 7 0 10M26 7c5 5 5 13 0 18', 2.4), mute: F('M3 12h6l9-8v24l-9-8H3z') + L('M22 12l7 8M29 12l-7 8', 2.6),
    nomus: F(dot(9, 25, 5) + dot(24, 22, 5)) + L('M13 25V7l15-3v18', 2.8) + K('M3 4l26 26', 5) + L('M3 4l26 26', 2.6),
    bleed: F('M16 1c5 9 10 13 10 19a10 10 0 0 1-20 0C6 14 11 10 16 1z') + K('M11 20c0 3 2 5 4 5', 2), weak: L(dot(16, 16, 9), 2.6) + L('M16 2v6M16 24v6M2 16h6M24 16h6M5 27 27 5', 2.6), stun: L('M16 17c-1-3 4-4 5 0 1 6-9 7-11 0C8 8 21 4 26 13c4 9-7 18-17 14', 2.8),
    vamp: F('M2 5c9 4 19 4 28 0-1 6-3 8-5 9l-3 15-4-14h-4l-4 14-3-15C5 13 3 11 2 5z'), thorns: F(spikes(10, 8, 15)) + KF(dot(16, 16, 4)), idol: F('M4 4c8 3 16 3 24 0v12c0 8-6 13-12 14C10 29 4 24 4 16z') + K('M9 12c1-2 4-2 5 0M18 12c1-2 4-2 5 0M10 19c3 4 9 4 12 0', 2.4),
    phoenix: F('M30 2C13 3 5 12 6 25c10 1 21-5 24-23z') + K('M25 7 8 23M15 10v6M20 7v6M12 20h7M17 15h7', 1.6) + L('M8 23l-5 6', 2.6), scholar: F('M5 3h19c4 0 5 2 5 6h-5v14c0 4-2 6-5 6H6c3-1 4-3 4-6V9c0-3-1-6-5-6z') + K('M14 10h6M14 15h6M14 20h6', 1.8),
    midas: F('M12 30C7 27 4 21 3 16c2-2 5 0 6 3V5c0-4 5-4 5 0v9h9c5 0 6 3 5 8l-2 8z') + K('M18.500 15v5M23 15v5', 1.8), iron: F('M2 7h28c0 6-5 9-10 9v5l6 3v5H6v-5l6-3v-5C7 16 3 13 2 7z') + K('M7 11h16', 1.6),
    wind: F('M2 4c12 0 23 4 28 16-2 6-9 9-15 7 3-1 5-3 5-5-6 2-11 1-13-4 3 0 6-1 7-2C7 16 3 11 2 4z') + K('M9 9c6 1 11 4 14 9', 1.6), eye: F('M1 16C8 5 24 5 31 16 24 27 8 27 1 16z') + KF(dot(16, 16, 6.5)) + F(dot(16, 16, 2.8)),
    lotus: F('M16 2c5 7 6 13 0 23-6-10-5-16 0-23zM3 10c8 0 11 6 12 16C6 27 3 20 3 10zM29 10c-8 0-11 6-12 16 9 1 12-6 12-16z') + L('M7 30h18', 2.4), mirror: F(dot(16, 11, 10) + 'M14 20h4v11h-4z') + K(dot(16, 11, 6.500), 1.8) + K('M13 11l4-4', 1.8),
    quiver: F('M8 13h16l-3 17H11zM12 1l3 6H9zM20 1l3 6h-6z') + L('M12 6v6M20 6v6M16 4v8', 2.2) + K('M10 18h12', 1.8), rage: F(HEART) + KF('M18 7l-7 9h4l-2 8 8-11h-5z'),
    lock: L('M10 14V10a6 6 0 0 1 12 0v4', 3.4) + F('M5 14h22v15H5z') + KF(dot(16, 20, 2.4) + 'M15 21h2v5h-2z'),
    mercy: F(THUMB), loot: `<g transform="rotate(180 16 16)">${F(THUMB)}</g>`,
  };
  ICONS.boot = ICONS.kick;
  const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">${ICONS[n] || ''}</svg>`;
  const imgs = {}; // те же иконки для холста
  function icImg(n, col) { const k = n + col; if (!imgs[k]) { const m = imgs[k] = new Image(); m.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 32 32" fill="${col}" color="${col}">${ICONS[n].split(CUT).join('#f3e2bd')}</svg>`); } return imgs[k]; }
  const drawIc = (n, col, x, y, s) => { const m = icImg(n, col); if (m.complete && m.naturalWidth) c.drawImage(m, x - s / 2, y - s / 2, s, s); };
  const gold = (n) => `<span class="num gold">${ic('coin')}${n}</span>`, exp = (n) => `<span class="num">${ic('xp')}${n}</span>`;

  // Делегирование кликов: data-a="имя:аргумент"
  const on = {};
  // Звук нажатия по смыслу кнопки: удар в щит, дверь, пергамент. Пустая строка: у действия свой звук
  const TAP = { fight: 'start', born: 'start', bornYes: 'start', create: 'start', cont: 'start', do: 'tap', town: 'door', shop: 'door', hero: 'door', board: 'door', title: 'door', goto: 'door', gear: 'door', lesson: 'leaf', noTut: 'leaf', tab: 'leaf', page: 'leaf', mySet: 'leaf', rumor: 'leaf', next: 'leaf', skip: 'leaf', part: 'leaf', pick: 'leaf', wt: 'pick', relic: 'heal', buyW: '', buyA: '', buyT: '', buyS: '', buyP: '', up: '', ench: '', respecYes: '', mercy: '', yield: '' };
  ui.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (touched && !b) { const t = e.target.closest('[title]'); if (t) toast(t.title); } if (!b || b.disabled || firstTap(b, !e.detail)) return; const [n, ...a] = b.dataset.a.split(':'), s = n === 'st' ? (a[1] > 0 ? 'up' : 'down') : TAP[n] === undefined ? 'click' : TAP[n]; if (s) G.sfx(s); on[n](...a); });
  const muteIc = () => { const m = $('#mute'); m.innerHTML = ic(['sound', 'nomus', 'mute'][G.sound]); m.title = _(['Звук и музыка', 'Звук без музыки', 'Звук выключен'][G.sound]); m.setAttribute('aria-label', m.title); }; muteIc();
  $('#mute').onclick = () => { G.setSound((G.sound + 1) % 3); muteIc(); G.sfx('click'); toast($('#mute').title); $('#mute').blur(); };
  // Язык: кнопка рядом со звуком. На титуле с полным названием, дальше коротко
  const GLOBE = `<svg class="i" viewBox="0 0 32 32" aria-hidden="true">${L('M16 3a13 13 0 1 0 0 26a13 13 0 1 0 0-26zM3.500 16h25M16 3c-9 8-9 18 0 26M16 3c9 8 9 18 0 26', 2.4)}</svg>`, CODE = { ru: 'RU', en: 'EN', uk: 'UA' };
  let again = null; // чем перерисовать итоги, трофеи и выбор реликвии, если на них сменили язык
  function labels() {
    const b = $('#lang'); document.documentElement.lang = G.lang; document.title = _('Рёв Арены'); document.querySelector('meta[name=description]').content = _('Пошаговая гладиаторская игра в браузере: шесть городов, полубоссы и чемпионы, рёв толпы и пояс с шестью узлами.');
    b.innerHTML = `${GLOBE}<span class="full">${G.LANGS[G.lang]}</span><span class="code">${CODE[G.lang]}</span>`; b.title = _('Язык'); b.setAttribute('aria-label', `${b.title}: ${G.LANGS[G.lang]}`);
    view.querySelectorAll('[data-ru]').forEach((e) => { e.textContent = _(e.dataset.ru); }); muteIc();
  }
  $('#lang').onclick = () => {
    if ($('#ask') || (V && (V.dead || V.b.over || V.paused) && !V.end)) return; G.sfx('click'); if (V && !V.end) pause(V, true);
    ask(_('Язык'), '', Object.keys(G.LANGS).sort((a, b) => (b === G.lang) - (a === G.lang)).map((l) => btn('lang:' + l, `<span lang="${l}">${G.LANGS[l]}</span>`, l === G.lang ? 'gold' : 'alt')).join(''), 640); $('#ask').classList.add('langs');
  };
  on.lang = (l) => {
    const same = l === G.lang; G.setLang(l, true); if (same) return on.stay(); labels(); if (V) { $('#ask').remove(); return relangBattle(V); }
    if (draft && draft.given) { const was = Object.keys(G.LANGS).some((x) => { G.lang = x; return draft.name === _(draft.given); }); G.lang = l; if (was) draft.name = _(draft.given); } // имя, которое подсказала игра, тоже на новом языке
    ({ title, create, town, shop, board: on.board, hero: heroScreen, scene: page, choice }[screen] || again)();
  };
  function relangBattle(v) {
    const i = v.b.intent; stageBattle(); if (v.end) { G.music(null); v.end(); } else { menu(); if (v.busy) v.b.intent = i; } hudSync(); pause(v, false);
  }
  const btn = (a, t, cls = '', dis = false) => `<button class="btn ${cls}" data-a="${a}" ${dis ? 'disabled' : ''}>${t}</button>`;
  // Вопрос поверх экрана: первая кнопка безопасная, она же в фокусе. Пока он открыт, до кнопок под ним не добраться
  function ask(title, html, buttons, w = 560) {
    if ($('#ask')) return; for (const x of ui.children) x.inert = true;
    ui.insertAdjacentHTML('beforeend', `<div class="veil" id="ask"><div class="panel center" role="dialog" aria-modal="true" aria-label="${title}" style="width:${w}px;top:330px"><h2>${title}</h2>${html}<div class="row" style="justify-content:center">${buttons}</div></div></div>`);
    $('#ask .btn').focus({ preventScroll: true });
  }
  // ---------- Пояснения: data-note="текст" ----------
  // Мышь видит их наведением, палец касанием (второе касание убирает), клавиатура фокусом
  const noteBox = document.createElement('div'); noteBox.id = 'note'; noteBox.setAttribute('role', 'tooltip'); stage.append(noteBox);
  let noteEl = null, noteT;
  const noted = (text) => `data-note="${esc(text)}" tabindex="0"`;
  function note(el) {
    clearTimeout(noteT); noteEl = el; if (!el) return noteBox.classList.remove('on'); noteBox.textContent = el.dataset.note;
    // Место на экране переводим в точки сцены: она уменьшена, а на телефоне бывает и повёрнута
    const r = el.getBoundingClientRect(), v = view.getBoundingClientRect(), turn = view.classList.contains('side'), a = (r.left + r.right - v.left - v.right) / 2 / scale, b = (r.top + r.bottom - v.top - v.bottom) / 2 / scale;
    const x = 640 + (turn ? b : a), y = 360 + (turn ? -a : b), h = (turn ? r.width : r.height) / scale / 2, w = noteBox.offsetWidth, t = noteBox.offsetHeight, low = y + h + 8 + t < 712;
    noteBox.style.left = G.clamp(x - w / 2, 8, 1272 - w) + 'px'; noteBox.style.top = (low ? y + h + 8 : y - h - 8 - t) + 'px'; noteBox.classList.add('on');
    if (touched) noteT = setTimeout(() => note(null), 7000);
  }
  const noteAt = (e) => e.target.closest && e.target.closest('[data-note]');
  ui.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { const n = noteAt(e); if (n !== noteEl) note(n); } }); ui.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') note(null); });
  ui.addEventListener('focusin', (e) => { if (!touched && e.target.dataset.note && e.target.matches(':focus-visible')) note(e.target); }); ui.addEventListener('focusout', () => { if (!touched) note(null); });
  addEventListener('click', (e) => { if (touched) { const n = noteAt(e); note(n && n !== noteEl ? n : null); } }, true);
  // Музыка: титул и сцены, город и лавки, бой, бой с боссом
  const tune4 = (s) => { const e = s === 'battle' ? V.enemy : null; G.music(e ? (e.champ || e.semi ? 'boss' : 'fight') : s === 'versus' ? 'boss' : ['title', 'scene', 'choice', 'spoil', 'relic'].includes(s) ? 'myth' : 'town', hero && s !== 'title' && s !== 'create' ? (e ? V.ci : hero.city) : 0); };
  const show = (s, html) => { note(null); const p = TOUCH && stage.dataset.screen === s && ui.querySelector('.panel'), y = p ? p.scrollTop : 0; screen = s; stage.dataset.screen = s; tune4(s); ui.innerHTML = html; ui.querySelectorAll('[data-r]').forEach((e) => G.iconRelic(e, e.dataset.r)); if (y) ui.querySelector('.panel').scrollTop = y; };

  // ---------- Палец вместо мыши ----------
  // Покупка всегда в два шага: нажатие на вещь только выбирает её, покупает отдельная кнопка в полосе #buybar. Мышь вдобавок примеряет и сравнивает наведением
  const PAID = ['buyW', 'buyA', 'buyT', 'buyS', 'buyP', 'up', 'ench']; let sel = null, help = false;
  addEventListener('pointerdown', (e) => { touched = e.pointerType !== 'mouse'; downAt = performance.now(); }, true);
  function firstTap(b, keys) { // true: нажатие только показало, что это такое
    const a = b.dataset.a, n = a.split(':')[0];
    if (touched && b.classList.contains('act') && b.tip && (help || performance.now() - downAt > 450)) { help = false; $('.acts').classList.remove('ask'); $('#tip').textContent = b.tip; return true; }
    if (!PAID.includes(n) || b.closest('#buybar')) return false;
    sel = b; ui.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); if (b.wear) b.wear(); G.sfx('click'); fillBar(offer(b, true));
    if (keys) { const x = $('#buybar .btn:not(:disabled)'); if (x) x.focus({ preventScroll: true }); } // с клавиатуры: Enter выбирает, второй Enter покупает
    return true;
  }
  // ---------- Сравнение с надетым ----------
  // Герой, каким он станет после покупки a. Щит при двуручном, свойства вещей и ступени наборов считают те же правила, что и в бою
  function bought(a) {
    const [n, k, ...p] = a.split(':'), w = hero.weapon, T = G.TROPHIES[k];
    return Object.assign({}, hero, n === 'buyW' ? { weapon: SW(k) } : n === 'buyA' ? G.dressed(hero, k, p.join(':')) : n === 'up' ? { weapon: Object.assign({}, w, { up: (w.up || 0) + 1 }) } : n === 'ench' ? { weapon: Object.assign({}, w, { el: k }) }
      : n !== 'buyT' ? {} : T.slot === 'weapon' ? { weapon: TW(k) } : { armor: Object.assign({}, hero.armor, { [T.slot]: T.tier }), worn: Object.assign({}, hero.worn, { [T.slot]: k }) });
  }
  const DIFF = { dmg: 'Урон', ar: 'Броня', hp: 'Здоровье', st: 'Выносливость', mp: 'Мана', crit: 'Крит', acc: 'Точность', dodge: 'Уклонение', bleed: 'Кровотечение', cheer: 'Рёв толпы' }, PART = ['crit', 'acc', 'dodge', 'bleed', 'cheer'];
  const powers = (h) => { const f = G.derive(Object.assign({}, h)), x = G.fxOf(f), W = G.WEAPONS[f.weapon.type], d = G.hitDmg(f); return { dmg: (d[0] + d[1]) / 2, ar: f.maxAr, hp: f.maxHp, st: f.maxSt, mp: f.maxMp, crit: W.crit + x.crit, acc: x.acc, dodge: x.dodge, bleed: (f.weapon.type === 'axe' ? 30 : 0) + x.bleed, cheer: x.cheer * 100 }; };
  const gains = (a) => { const o = powers(hero), n = powers(bought(a)), r = {}; for (const k in DIFF) { const d = n[k] - o[k]; r[k] = Math.abs(d) < 0.01 ? 0 : Math.sign(d) * Math.max(1, Math.round(Math.abs(d))); } return r; };
  const arrow = (d, cls, text, title = '') => `<em class="${cls} ${d > 0 ? 'up' : d < 0 ? 'down' : 'same'}"${title ? ` title="${title}"` : ''}>${d > 0 ? '▲' : d < 0 ? '▼' : '='}${text}</em>`;
  // Метка на карточке: у оружия разница урона, у брони разница всей брони
  const cmp = (a, k) => { const d = gains(a)[k], w = _(DIFF[k]), n = Math.abs(d); return arrow(d, 'cmp', d ? ' ' + n : '', d > 0 ? _`${w}: больше на ${n}, чем сейчас` : d ? _`${w}: меньше на ${n}, чем сейчас` : _`${w}: столько же, сколько сейчас`); };
  const diffs = (a) => { const g = gains(a); return Object.keys(DIFF).filter((k) => g[k]).map((k) => arrow(g[k], 'df', ` ${_(DIFF[k])} ${sign(g[k])}${PART.includes(k) ? '%' : ''}`)).join(''); };
  // Чего не видно в числах: двуручное, пропавшие заточка и чары, другая манера боя
  function changes(a) {
    const n = a.split(':')[0], w = hero.weapon, x = bought(a).weapon; if (n === 'up' || n === 'ench' || w === x) return n === 'buyA' && a.split(':')[1] === 'shield' && G.isBig(w) ? [_('В руках двуручное: щит не действует')] : [];
    const el = w.el && _(G.ELEMENTS[w.el][0]), lost = w.tr ? '' : w.up && el ? _`Пропадут заточка +${w.up} и чары «${el}»` : w.up ? _`Пропадёт заточка +${w.up}` : el ? _`Пропадут чары «${el}»` : ''; // у трофея они остаются (keep)
    return [G.isBig(x) && !G.isBig(w) && _(hero.armor.shield ? 'Двуручное: щит не действует' : 'Двуручное, без щита'), !G.isBig(x) && G.isBig(w) && hero.armor.shield && _('Щит снова действует'), lost, x.el && _`Чары «${_(G.ELEMENTS[x.el][0])}»`].concat(x.type !== w.type && (x.type === 'mace' || x.type === 'spear') && _(G.WEAPONS[x.type].perk)).filter(Boolean);
  }
  // Полоса покупки собирается из самой карточки: там уже есть имя, свойства, порог и цена
  function offer(b, picked) {
    const a = b.dataset.a, n = a.split(':')[0], q = (s) => b.querySelector(s), txt = (s) => (q(s) ? q(s).textContent.trim() : ''), k = a.split(':')[1], pr = q('.pr');
    const row = (t, info, label, dis, df = '', more = '') => `<div><b>${t}</b>${df && `<span class="dfs">${df}</span>`}<p>${info.filter(Boolean).join('. ')}</p>${more}</div>${picked || TOUCH ? btn(a, label, 'gold', dis) : '<span class="pickme">' + _('Нажмите на вещь, чтобы выбрать') + '</span>'}`;
    if (n === 'up') return row(_('Заточка оружия'), [wName(hero.weapon)], _('Заточить') + ' ' + q('.num').outerHTML, false, diffs(a));
    if (n === 'ench') return row(_`Чары: ${_(G.ELEMENTS[k][0])}`, [_(G.ELEMENTS[k][2]), hero.weapon.el ? _`Прежние чары «${_(G.ELEMENTS[hero.weapon.el][0])}» пропадут` : ''], _('Купить') + ' ' + q('.num').outerHTML);
    if (n === 'buyP') return row(_('Лечебное зелье'), [_`Возвращает ${heals()} здоровья`, _`У вас ${hero.potions} из ${3}`], _('Купить') + ' ' + pr.innerHTML);
    const own = b.classList.contains('own'), lock = b.classList.contains('lock'), set = q('.set'), df = n === 'buyS' || own ? '' : diffs(a), many = df.split('<em').length - 1 /* на телефоне длинный список разницы заменяет строку свойств */, stat = [...(q('.ln') || b).childNodes].filter((x) => x.nodeType === 3).map((x) => x.data.trim()).join(' ');
    const T = G.TROPHIES[k], I = n === 'buyW' ? G.ARMS[SW(k).v] : n === 'buyT' ? T : n === 'buyA' ? G.wearOf(a.split(':').slice(2).join(':')) : null, deed = I ? perks(I.fx) : [];
    const info = n === 'buyS' ? [_(G.SPELLS[k][3]), _`Мана: ${G.SPELLS[k][1]}`] : [(n === 'buyA' || (n === 'buyT' && T.slot !== 'weapon')) && !own && holds(a), ...(!TOUCH || many > 4 ? [] : [stat, !deed.length && !set && txt('.fxn')]), lock && (txt('.req') || txt('.beat')), ...(own ? [] : changes(a)), set && TOUCH && set.textContent];
    return row(txt('b'), info, own ? pr.textContent : lock ? (pr ? (TOUCH ? pr.textContent.toLowerCase() : _`Закрыто: ${pr.textContent.toLowerCase()}`) : _('Закрыто')) : pr.querySelector('.num') ? _('Купить') + ' ' + pr.innerHTML : pr.textContent, own || lock, n === 'buyS' ? '' : own ? `<em class="df same">${_('Сейчас на вас')}</em>` : df || `<em class="df same">= ${_('Как сейчас')}</em>`, (deed.length ? `<p class="deed">${deed.join('. ')}.</p>` : '') + (set ? setInfo(...set.dataset.set.split('|')) : ''));
  }
  // Броня простыми словами: сколько обычных ударов равного врага она выдержит
  const wName = (w) => _(G.weaponName(Object.assign({}, w, { up: 0 }))) + (w.up ? ' +' + w.up : '');
  const blows = (n) => _('{0} {0|удар|удара|ударов|удара}', n), heals = () => Math.round(100 * G.potionOf(hero.stats)) + '%', takes = () => Math.round(100 * G.shareOf(hero)) + '%';
  const holds = (a) => { const o = G.armorHits(hero), n = G.armorHits(bought(a)); return o === n ? _`Вся броня держит ${blows(n)}` : _`Вся броня выдержит ${blows(n)}, сейчас ${o}`; };
  const barHint = () => {
    if (shopKind === 'magic') return `<p class="idle">${_('Нажмите на товар, чтобы выбрать его. Купить можно будет кнопкой здесь.')}</p>`;
    const b = (x) => `<b>${x}</b>`, dmg = b(G.hitDmg(hero).join('–')), ar = b(G.derive(Object.assign({}, hero)).maxAr);
    return `<p class="idle">${shopKind === 'armor' ? _`Сейчас у вас урон ${dmg}, броня ${ar}, она держит ${b(blows(G.armorHits(hero)))}. Броня принимает ${takes()} урона, пока её не собьют.` : _`Сейчас у вас урон ${dmg}, броня ${ar}.`} ${_(TOUCH ? 'Нажмите на вещь, и здесь появится сравнение.' : 'Наведите курсор на вещь, и здесь появится сравнение.')}</p>`;
  };
  const fillBar = (html) => { const x = $('#buybar'); if (x.was !== html) x.innerHTML = x.was = html; }; // то же самое не перерисовываем: иначе кнопка «Купить» пропадёт прямо под нажатием
  const buybar = () => { sel = null; return `<div class="buybar" id="buybar">${barHint()}</div>`; };
  // Во весь экран и набок. Где браузер так не умеет (iPhone) или поворот запрещён, поворачиваем саму сцену
  async function wide() {
    try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await window.screen.orientation.lock('landscape'); await new Promise((r) => setTimeout(r, 700)); } catch (e) { /* не умеет: повернём сцену сами */ }
    side = view.clientHeight > view.clientWidth; fit(); if (screen === 'title') title();
  }
  on.full = () => { if (side) { side = false; fit(); title(); } else wide(); };
  const fullBtn = () => (!TOUCH ? '' : side ? btn('full', _('Не поворачивать'), 'alt sm fscr') : document.fullscreenEnabled && !document.fullscreenElement ? btn('full', _('Во весь экран'), 'alt sm fscr') : '');
  if (TOUCH) {
    stage.classList.add('touch');
    view.insertAdjacentHTML('beforeend', `<div id="turn"><p><b data-ru="Поверните телефон набок"></b><span data-ru="Игра станет вдвое крупнее. Если экран не поворачивается, нажмите кнопку и держите телефон боком."></span></p><button class="btn gold" data-ru="Играть боком"></button></div>
      <form id="namebox" hidden><label for="nm" data-ru="Имя гладиатора"></label><div><input id="nm" type="text" maxlength="16" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done"><button class="btn gold" data-ru="Готово"></button></div></form>`);
    $('#turn .btn').onclick = wide;
    // Имя вводим в отдельной строке вверху экрана: клавиатура её не закрывает и сцену не двигает
    const box = $('#namebox'), nm = $('#nm'), close = () => { if (!naming) return; naming = false; box.hidden = true; if (draft) draft.name = nm.value; nm.blur(); scrollTo(0, 0); fit(); if (screen === 'create') create(); };
    on.name = () => { naming = true; box.hidden = false; nm.value = draft.name; nm.focus({ preventScroll: true }); nm.select(); };
    box.onsubmit = (e) => { e.preventDefault(); close(); }; nm.onblur = close; box.onclick = (e) => { if (e.target === box) close(); };
    // В повёрнутой сцене браузер не понимает, куда листать: «вверх по листу» там значит «вправо по экрану»
    let drag = null;
    ui.addEventListener('pointerdown', (e) => { const p = e.target.closest('.panel'); drag = p && view.classList.contains('side') ? { p, x: e.clientX, y: p.scrollTop } : null; });
    addEventListener('pointermove', (e) => { if (drag) drag.p.scrollTop = drag.y + (e.clientX - drag.x) / scale; });
    for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { drag = null; });
    document.addEventListener('fullscreenchange', () => { fit(); if (screen === 'title') title(); });
    document.addEventListener('contextmenu', (e) => { if (e.target !== nm) e.preventDefault(); });
    // Телефон может закрыть свёрнутую игру: розданные, но не подтверждённые очки тоже сохраняем
    document.addEventListener('visibilitychange', () => { if (document.hidden && hero && screen === 'hero' && draft) try { localStorage.setItem(KEY, JSON.stringify(Object.assign({}, hero, { stats: draft.stats, points: draft.points }))); } catch (e) { /* приватный режим */ } });
  }

  // ---------- Титул и создание ----------
  const knight = { look: { skin: '#e2a878', hair: 2, hairCol: '#8e2f1f', beard: 1 }, weapon: { type: 'sword', tier: 5, el: 'fire' }, armor: { head: 3, body: 0, arms: 4, legs: 3, shield: 5 }, stats: { str: 9 } }; // гладиатор: гребень, маника, пояс, скутум
  const rigs = [new G.Rig(), new G.Rig()];
  // Буквы логотипа: рубленые, с клиновидными засечками
  function logo() {
    const st = (x, tail = 0) => `M${x - 5} 0L${x + 22} -3L${x + 17} 10V88L${x + 24} ${100 + tail}L${x + 9} ${94 + tail / 2}L${x - 5} ${101 + tail}L${x} 88V10z`;
    const E = st(0) + 'M15 0H50L60 -8L55 21L46 12H15zM15 42H39L47 34V61L39 53H15zM15 88H45L60 73L55 101H15z';
    const A = {
      'Р': [66, st(0, 16) + 'M15 3L48 -1L63 13V40L47 57L15 53V42L38 44L46 36V19L38 11L15 14z'], 'Ё': [64, E + 'M18 -34L28 -23L18 -11L8 -23zM42 -34L52 -23L42 -11L32 -23z'], 'Е': [64, E],
      'В': [66, st(0) + 'M15 0H45L58 12V34L47 46L62 58V84L47 101H15V89H38L46 81V62L37 53H15V42H35L43 34V18L36 11H15z'],
      'А': [82, 'M36 -12L72 90L84 105L62 98L50 101L45 78H27L20 97L-8 106L3 92zM36 34L29 66H42z'], 'Н': [72, st(0) + st(46) + 'M15 45L48 38V53L15 60z'], 'Ы': [92, st(0) + st(66) + 'M15 40H40L52 51V84L39 101H15V89H32L37 82V59L31 51H15z'],
    };
    const word = (w, x, y, k) => { let r = '', q = 0; for (const ch of w) { r += `<path transform="translate(${x + q * k} ${y}) scale(${k})" d="${A[ch][1]}"/>`; q += A[ch][0] + 10; } return r; };
    Object.assign(A, { // буквы для английского и украинского названий
      'И': [76, st(0) + st(50) + 'M10 74L46 0H62V26L26 101H10z'], R: [76, st(0) + 'M15 3L48 -1L63 13V40L47 57L15 53V42L38 44L46 36V19L38 11L15 14zM24 52L45 50L62 88L77 101L57 98L46 104z'],
      O: [68, 'M18 -3H52L68 14V84L52 101H18L2 84V14zM26 11L21 19V79L26 88H44L49 79V19L44 11z'], F: [58, st(0) + 'M15 0H50L60 -8L55 21L46 12H15zM15 42H39L47 34V61L39 53H15z'], T: [64, 'M-3 -7L9 0H55L67 -7L63 23L52 12H44V88L51 101L35 95L19 101L26 88V12H14L1 23z'],
      N: [76, st(0) + st(50) + 'M10 0H27L62 72V101H46L10 28z'], A: A['А'], E: A['Е'], H: A['Н'], ' ': [22, ''],
    });
    const W = { ru: () => word('РЁВ', 24, 66, 1.72) + word('АРЕНЫ', 24, 290, 1.3), uk: () => word('РЕВ', 24, 66, 1.72) + word('АРЕНИ', 24, 290, 1.3), en: () => word('ROAR', 24, 40, 1.52) + word('OF THE', 26, 218, 0.46) + word('ARENA', 24, 290, 1.28) }[G.lang]();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1160" height="900" viewBox="0 0 580 450"><defs><linearGradient id="lg" gradientUnits="objectBoundingBox" x1="0" y1="0" x2=".15" y2="1"><stop offset="0" stop-color="#fff1c4"/><stop offset=".42" stop-color="#d79a3c"/><stop offset=".5" stop-color="#7a3a17"/><stop offset=".56" stop-color="#e06a22"/><stop offset="1" stop-color="#8f1220"/></linearGradient>
      <filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="3" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="7"/></filter></defs>
      <g filter="url(#rough)"><g fill="#12060c" stroke="#12060c" stroke-width="13" stroke-linejoin="round" transform="translate(5 9)">${W}</g><g fill="#12060c" stroke="#12060c" stroke-width="11" stroke-linejoin="round">${W}</g><g fill="url(#lg)">${W}</g><g fill="none" stroke="#fff3cf" stroke-width="1.4" opacity=".3" transform="translate(-1.5 -1.5)">${W}</g></g></svg>`;
    return `<img class="logo" alt="${_('Рёв Арены')}" src="data:image/svg+xml,${encodeURIComponent(svg)}">`; // картинкой: фильтр считается один раз
  }
  function title() {
    const s = load(); V = null; preview = null; SC = null; G.crowdNoise(0.004);
    show('title', `<div class="title">${logo()}<p>${_('Тебя продали за чужой долг. Пояс с шестью узлами отдали просто так.')}</p>
      <div class="col">${s ? btn('cont', _`Продолжить: ${esc(s.name)}, ур. ${s.level}`, 'gold big') : ''}${btn('create', _('Новый гладиатор'), s ? '' : 'big')}</div></div>${fullBtn()}<small class="ver">${G.VERSION}</small>`);
  }
  on.title = title;
  on.cont = () => {
    hero = load(); if (!hero) return title(); const st = hero.story, go = () => { st.v = 2; save(); hero.pend ? afterWin() : hero.recap ? home() : town(); };
    if (st.v || hero.champion || st.ending) return go(); // игра начата до «Шести узлов»: сперва коротко напомним, откуда пояс
    hero.city ? scene(ST.recap, go, { bg: 't' + hero.city }) : scene(ST.intro, go, { art: 'intro' });
  };
  let draft, part = 0; // part: на телефоне создание героя в два шага, облик и характеристики
  on.create = () => {
    const nm = G.pick(G.NAMES); draft = { name: _(nm), given: nm, look: { skin: G.SKIN[1], hair: 1, hairCol: G.HAIR[0], beard: 0, scale: 1 }, stats: { str: 1, agi: 1, atk: 1, def: 1, vit: 1, cha: 1, mag: 1 }, points: 10, wt: 'sword' }; statSel = 'str'; part = 0;
    create();
  };
  // Характеристики и оружие: у каждого класса своя (G.CLASS_STATS), пороги в G.NEED
  const SKILL = { sword: 'Ловкость', axe: 'Сила + живучесть', mace: 'Сила', spear: 'Мастерство' }, ALL = Object.keys(G.WEAPONS);
  const need = (w) => G.NEED[w.tier] * G.skillKeys(w).length, lack = (st, w) => need(w) - G.skillKeys(w).reduce((a, k) => a + st[k], 0); // у топоров считаем сумму двух характеристик
  const skillName = (w) => (G.skillKeys(w) === G.CLASS_STATS[w.type] ? _(SKILL[w.type]) : G.skillKeys(w).map((k) => _(G.STATS[k][0])).join(' + '));
  const have = (st, w) => need(w) - lack(st, w);
  const reqText = (w, card) => _`${card && w.type === 'axe' && skillName(w) === _(SKILL.axe) ? _('Сила + живуч.') : skillName(w)} ${need(w)}, у вас ${have(hero.stats, w)}`; // на карточке длинное имя топоров короче
  // ---------- Характеристики: слева главное, справа всё о выбранной ----------
  const val = (f, v) => (f.unit === '%' ? `+${v}%` : f.unit === '-' ? `−${v}%` : f.unit === 'p' ? v + '%' : v), num = G.num;
  const plus1 = (f) => (f.max ? `<i class="cap">${_('предел')}</i>` : f.at ? `<i class="cap">${_`${f.v + 1} при ${f.at}`}</i>` : f.d ? `<i>${num((f.unit === '-' ? '−' : '+') + f.d + (f.unit ? '%' : ''))}</i>` : `<i class="cap">${_('пока +0')}</i>`);
  let statSel = 'str';
  const armLine = (st, k, a) => { // ближайшее закрытое оружие и сколько до него осталось
    const h = { stats: st }, W = G.WEAPONS[a.type], t = a.v ? (G.canWield(h, a.type, a.tier, a.v) ? -1 : a.tier) : W.names.findIndex((_, i) => !G.canWield(h, a.type, i)), w = { type: a.type, tier: t, v: a.v }, name = _(a.v ? G.ARMS[a.v].name : W.name), co = G.skillKeys(w).filter((x) => x !== k).map((x) => _(G.STATS[x][0]).toLowerCase());
    if (t < 0) return `<div class="arml"><b>${name}</b><span>${_(a.v ? 'открыто' : 'открыты все')}</span></div>`;
    return `<div class="arml"><b>${name}${co.length ? ` <small>${_`и ${co.join(', ')}`}</small>` : ''}</b><em>${_`ещё ${lack(st, w)}`}</em><i class="way"><i style="width:${Math.min(100, 100 * have(st, w) / need(w))}%"></i></i><span>${a.v ? _`при ${need(w)}, у вас ${have(st, w)}` : _`«${_(W.names[t])}» при ${need(w)}, у вас ${have(st, w)}`}</span></div>`;
  };
  function statCard(h) {
    const k = statSel, arms = G.statArms(k).slice(0, 2);
    return `<h3>${_(G.STATS[k][0])} <b>${h.stats[k]}</b></h3><p>${_(G.STATS[k][1])}</p><div class="fact cap"><span>${_('Что даёт')}</span><span>${_('сейчас')}</span><i>${_('+1 очко')}</i></div>${G.statFacts(h, k).map((f) => `<div class="fact"><span>${_(f.name)}</span><b>${num(val(f, f.v))}</b>${plus1(f)}</div>`).join('')}<div class="armh">${_('Открывает оружие')}</div>${arms.map((a) => armLine(h.stats, k, a)).join('') || `<div class="arml none">${_('Никакого, только помогает в бою и в лавке')}</div>`}`;
  }
  const advice = () => { const a = G.weaponAdvice(hero); return !a ? '' : `<p class="advice">${a.type ? _`Ваше оружие отстаёт. По характеристикам вам больше подходят ${_(G.WEAPONS[a.type].name).toLowerCase()}, загляните к оружейнику.` : hero.freeRespec ? _`Ваше оружие отстаёт: ${_(SKILL[hero.weapon.type]).toLowerCase()} почти не растёт. Вложите туда очки или сбросьте их в лудусе бесплатно.` : _`Ваше оружие отстаёт: ${_(SKILL[hero.weapon.type]).toLowerCase()} почти не растёт. Вложите туда очки или сбросьте их в лудусе за ${price(G.respecPrice(hero))} монет.`}</p>`; };
  const statRows = (h, base, pts) => `<div class="stats"><div>${Object.keys(G.STATS).map((k) => { const f = G.statFacts(h, k)[0], st = h.stats; return `<div class="statrow ${k === statSel ? 'on' : ''}" data-st="${k}"><button class="sn" data-a="pick:${k}" aria-pressed="${k === statSel}">${_(G.STATS[k][0])}</button><button class="pm" data-a="st:${k}:-1" ${st[k] <= base[k] ? 'disabled' : ''} aria-label="${_`${_(G.STATS[k][0])}: меньше`}">−</button><span class="v">${st[k]}</span><button class="pm" data-a="st:${k}:1" ${pts ? '' : 'disabled'} aria-label="${_`${_(G.STATS[k][0])}: больше`}">+</button><button class="sm1" data-a="pick:${k}" tabindex="-1"><small>${_(f.name)}</small><b>${num(val(f, f.v))}</b>${plus1(f)}</button></div>`; }).join('')}</div><div class="statcard" id="statcard" aria-live="polite">${statCard(h)}</div></div>`;
  const pickStat = (k) => { if (k === statSel || !draft) return; statSel = k; ui.querySelectorAll('.statrow').forEach((e) => { const on = e.dataset.st === k; e.classList.toggle('on', on); e.querySelector('.sn').setAttribute('aria-pressed', on); }); $('#statcard').innerHTML = statCard(sheet()); };
  // Герой с черновиком очков: до первого боя вещей на нём ещё нет
  const sheet = () => (screen === 'create' ? Object.assign(G.newHero('', draft.look, draft.stats, draft.wt)) : Object.assign({}, hero, { stats: draft.stats }));
  on.pick = pickStat;
  ui.addEventListener('pointerover', (e) => { const r = e.pointerType === 'mouse' && e.target.closest('.statrow'); if (r) pickStat(r.dataset.st); });
  const ones = { str: 1, agi: 1, atk: 1, def: 1, vit: 1, cha: 1, mag: 1 };
  function create() {
    screen = 'create'; const fit = Math.max(...ALL.map((k) => G.skill(draft.stats, k))), L = draft.look, sw = (key, arr) => arr.map((x) => `<button class="sw ${L[key] === x ? 'on' : ''}" style="background:${x}" data-a="look:${key}:${x}" aria-label="${x}"></button>`).join('');
    preview = { f: { look: L, armor: { head: 0, body: 0, arms: 0, legs: 1, shield: 0 }, weapon: { type: draft.wt, tier: 0 }, stats: draft.stats }, x: TOUCH ? 195 : 235, y: 610, s: TOUCH ? 1.6 : 1.75 };
    if (TOUCH) return createTouch(fit, sw);
    show('create', `<div class="panel newbie" style="left:466px;top:4px;width:800px"><h2>${_('Новичок в лудусе')}</h2>
      <div class="row" style="margin:4px 0"><b>${_('Имя')}</b><input id="nm" type="text" maxlength="16" value="${esc(draft.name)}"><b>${_('Кожа')}</b>${sw('skin', G.SKIN)}</div>
      <div class="row" style="margin-bottom:4px">${btn('cyc:hair:5', _('Причёска'), 'alt sm')}${btn('cyc:beard:3', _('Борода'), 'alt sm')}<b>${_('Волосы')}</b>${sw('hairCol', G.HAIR)}</div>
      <div class="row between"><h3>${_('Характеристики')}</h3><h3>${_`Очков: ${draft.points}`}</h3></div>${statRows(sheet(), ones, draft.points)}
      <h3 style="margin:3px 0 10px">${_('Первое оружие')}</h3><div class="cards starters">${ALL.map((k) => `<button class="card arm ${draft.wt === k ? 'own' : ''}" data-a="wt:${k}"><canvas width="150" height="46" data-wt="${k}"></canvas><b>${_(G.WEAPONS[k].names[0])}</b><small class="fxn">${_(SKILL[k])}</small>${fit > 1 && G.skill(draft.stats, k) === fit ? `<i class="mark">${_('Вам подходит')}</i>` : ''}</button>`).join('')}</div>
      <div class="row between" style="margin-top:7px">${btn('title', _('Назад'), 'alt')}<span class="muted">${_(draft.points ? 'Ланиста ждёт: раздайте все очки' : 'Готов к песку')}</span>${btn('born', _('На арену!'), 'gold', draft.points > 0)}</div></div>`);
    ui.querySelectorAll('[data-wt]').forEach((e) => G.iconWeapon(e, { type: e.dataset.wt, tier: 0 }));
    $('#nm').oninput = (e) => (draft.name = e.target.value);
  }
  function createTouch(fit, sw) {
    const name = `<button class="namebtn" data-a="name"><small>${_('Имя')}</small><b>${esc(draft.name) || _('Безымянный')}</b><u>${_('изменить')}</u></button>`;
    show('create', `<div class="panel newbie" style="left:392px;top:4px;width:876px;height:712px"><div class="row between"><h2>${_(part ? 'Характеристики' : 'Новичок в лудусе')}</h2>${part ? `<h3>${_`Очков: ${draft.points}`}</h3>` : ''}</div>
      ${part ? statRows(sheet(), ones, draft.points) : `<div class="row look">${name}${btn('cyc:hair:5', _('Причёска'), 'alt sm')}${btn('cyc:beard:3', _('Борода'), 'alt sm')}</div><div class="row look"><b>${_('Кожа')}</b>${sw('skin', G.SKIN)}</div><div class="row look"><b>${_('Волосы')}</b>${sw('hairCol', G.HAIR)}</div>
      <div class="cards starters">${ALL.map((k) => `<button class="card arm ${draft.wt === k ? 'own' : ''}" data-a="wt:${k}"><canvas width="150" height="46" data-wt="${k}"></canvas><b>${_(G.WEAPONS[k].names[0])}</b><small class="fxn">${_(SKILL[k])}</small></button>`).join('')}</div>`}
      <div class="row between foot">${part ? btn('part:0', _('Назад'), 'alt') : btn('title', _('Назад'), 'alt')}<span class="muted">${_(!part ? 'Облик и первое оружие' : draft.points ? 'Раздайте все очки' : 'Готов к песку')}</span>${part ? btn('born', _('На арену!'), 'gold', draft.points > 0) : btn('part:1', _('Дальше'), 'gold')}</div></div>`);
    ui.querySelectorAll('[data-wt]').forEach((e) => G.iconWeapon(e, { type: e.dataset.wt, tier: 0 }));
  }
  on.part = (n) => { part = +n; create(); };
  on.look = (k, v) => { draft.look[k] = v; create(); };
  on.cyc = (k, n) => { draft.look[k] = (draft.look[k] + 1) % +n; create(); };
  on.wt = (k) => { draft.hand = true; draft.wt = k; create(); };
  on.st = (k, d) => { d = +d; statSel = k; draft.stats[k] += d; draft.points -= d; if (screen !== 'create') return heroScreen(); if (!draft.hand) { const sk = (t) => G.skill(draft.stats, t), b = Math.max(...ALL.map(sk)); if (sk(draft.wt) < b) draft.wt = ALL.find((t) => sk(t) === b); } create(); }; // первое оружие идёт за характеристиками, пока игрок не выбрал его сам
  // Сохранение одно: старого героя заменяем только после явного согласия
  on.born = () => {
    const s = load(); if (!s) return on.bornYes();
    ask(_('Заменить старого героя?'), `<p>${_`Сейчас сохранён боец ${`<b>${_`${esc(s.name)}, уровень ${s.level}`}</b>`}. Новый займёт его место, и вернуть старого будет нельзя.`}</p>`, btn('cont', _('Играть старым'), 'gold') + btn('bornYes', _('Заменить новым')));
  };
  on.bornYes = () => { G.setLang(G.lang, true); hero = G.newHero(draft.name.trim() || _('Безымянный'), draft.look, draft.stats, draft.wt); hero.story = { v: 2 }; hero.tut = 1; save(); scene(ST.intro, () => { town(); }, { art: 'intro' }); };

  // ---------- Сюжетные сцены ----------
  const ST = G.STORY; let SC = null, VS = null;
  const nb = (t) => t.replace(/[-…](?=[a-zа-яёіїєґ])/gi, '$&\u2060'); // «с-список» и «…Правда» не рвутся на две строки
  const say = (t) => esc(nb(_(t))).split(/\{(?:имя|name)\}/).join(esc(hero.name)).split(/\{(?:узлы|knots)\}/).join(6 - hero.city), quo = (t) => _('«{0}»', t), once = (k) => { hero.story[k] = 1; save(); };
  // o: { bg: 't0' | 'a0' | 'abyss', foe: боец справа, head: [заголовок, подпись], art }
  function scene(lines, done, o = {}) {
    V = null; preview = null; SC = { lines: lines.filter((l) => !l[2] || l[2](hero.story, hero)), i: 0, done, o, hero, foe: o.foe || null, down: o.down, t: 0, rigs: [new G.Rig(), new G.Rig()] }; page();
  }
  function page() {
    const s = SC, [k, t] = s.lines[s.i], o = s.o, near = ST.cast[k] || (k === 'c' ? o.foe : k === 's' ? G.makeSemi(hero.city) : k >= '0' && k <= '4' ? G.makeChampion(+k) : null), w = near ? 'c' : k === 'x' ? 'n' : k;
    if (near ? !s.foe || s.foe.name !== near.name : k === 'x') { s.foe = near; s.down = k === '5'; s.rigs[1] = new G.Rig(); } // справа стоит тот, кто говорил последним
    if (o.ending === 'free' && k === 'l') { s.gift = true; s.hero = Object.assign({}, hero, { weapon: { type: 'sword', tier: 1, tr: 'rudis' } }); }
    const name = { h: esc(hero.name), c: near && gl(near.name), a: _('Голос снизу'), n: '' }[w]; s.who = w;
    show('scene', `<div class="scene" data-a="next"><i class="lb t"></i><i class="lb b"></i>${o.head && (w !== 'a' || o.ending) ? `<div class="chapter ${s.i ? 'still' : ''}"><h1>${_(o.head[0])}</h1><span>${_(o.head[1])}</span></div>` : ''}
      <div class="speech ${w}">${name ? `<b class="plaque">${name}</b>` : ''}<p>${say(t)}</p></div><div class="scenebar"><span class="pips">${s.lines.map((_, i) => `<i class="${i <= s.i ? 'on' : ''}"></i>`).join('')}</span><span class="next">${_('Дальше')} <kbd>${_('Пробел')}</kbd></span><button class="skip" data-a="skip">${_('Пропустить')} <kbd>Esc</kbd></button></div></div>`);
    if (w === 'a') G.sfx('boom');
  }
  on.next = () => { if (!SC) return; if (++SC.i < SC.lines.length) page(); else on.skip(); };
  on.skip = () => { if (!SC) return; const d = SC.done; SC = null; d(); };
  // Выход чемпиона
  function versus(enemy) {
    const ci = hero.city, seen = hero.story['r' + ci], cities = ST.cities[ci]; preview = null; SC = null;
    const go = () => { if (!VS || VS.enemy !== enemy) return; clearTimeout(VS.tm); VS = null; startFight(enemy); };
    VS = { enemy, ci, t: 0, go, rigs: [new G.Rig(), new G.Rig()], hit: false, tm: setTimeout(go, 3900) }; hero.story['r' + ci] = 1; save();
    show('versus', `<div class="versus" data-a="go"><i class="lb t"></i><i class="lb b"></i><div class="vs-name ${gl(enemy.name).length > 16 ? 'long' : ''}"><span>${_('Чемпион')} · ${_(G.CITIES[ci].name)}</span><h1>${gl(enemy.name)}</h1><p>${quo(nb(_(hero.story.ending ? G.pick(cities.later) : seen ? G.pick(cities.again) : enemy.say)))}</p></div><div class="vs-hero">${esc(hero.name)}<small>${_`уровень ${hero.level}`}</small></div><span class="next">${_('К бою')} <kbd>${_('Пробел')}</kbd></span></div>`);
    G.sfx('horn'); G.crowdNoise(0.05); heat(enemy, 1, 1); heat(hero, 0, 1); // первый показ оружия дорогой: прячем его до начала движения
  }
  on.go = () => VS && VS.go();

  // ---------- Город ----------
  const topbar = (back) => `<div class="topbar"><b>${esc(hero.name)}</b>${hero.story.ending ? `<em>${_(ST.endings[hero.story.ending].title)}</em>` : ''}<span class="seal" title="${_('Уровень')}">${hero.level}</span><span class="xpb" title="${_('Опыт')}"><i style="width:${100 * hero.xp / G.xpNeed(hero.level)}%"></i><u>${hero.xp} / ${G.xpNeed(hero.level)}</u></span>${gold(hero.gold)}<span style="flex:1"></span>${back ? btn('town', _('В город'), 'sm gold') : `<span class="where">${_(G.CITIES[hero.city].name)}</span>${btn('title', _('Меню'), 'sm alt')}`}</div>`;
  const spot = (a, x, y, w, h, t) => `<button class="spot" data-a="${a}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"><span>${t}</span></button>`;
  function town() {
    V = null; preview = null; save(); G.crowdNoise(0.006);
    const ci = hero.city, Q = ST.cities[ci];
    if (!hero.story['e' + ci]) return scene(Q.enter, () => { once('e' + ci); town(); if (!hero.totalWins && !hero.losses) toast(_('Загляните в лавки: в кошельке 150 монет')); }, { bg: 't' + ci, head: [G.CITIES[ci].name, Q.place], solo: true });
    const st = G.stage(hero); if (st === 'champ' && !hero.champion && !hero.story['k' + ci]) return scene(Q.talk, () => { once('k' + ci); town(); }, { bg: 't' + ci });
    const pool = rumors(); let k; do k = G.pick(pool); while (k === rumor && pool.length > 1); rumor = k;
    const left = G.WINS_NEEDED - hero.wins, h = _('Лудус') + (hero.points ? ` <i class="plus">+${hero.points}</i>` : '');
    show('town', topbar() + spot('shop:weapon', 20, 270, 190, 290, _('Оружейник')) + spot('shop:armor', 224, 290, 184, 270, _('Бронник')) + spot('board', 440, 200, 400, 300, _({ norm: 'Арена', semi: 'Арена: полубосс!', champ: 'Арена: бой с чемпионом!' }[st])) + spot('shop:magic', 872, 290, 184, 270, _('Алхимик')) + spot('hero', 1070, 270, 190, 290, h)
      + `<button class="rumor" data-a="rumor" title="${_('Ещё слух')}"><b>${_('Слухи')}</b><span id="rum">${say(rumor)}</span></button><div class="notice"><b>${_(G.CITIES[ci].arena)}</b><span class="pips">${[0, 1, 2].map((i) => `<i class="${i < hero.wins && !(i === 2 && st === 'semi') ? 'on' : ''} ${i === 2 ? 'semi' : ''}" ${i === 2 ? `title="${_('Полубосс')}"` : ''}></i>`).join('')}</span><br>${st === 'norm' ? _`Побед до боя с чемпионом: ${left}` : `<em>${_`${gl((st === 'semi' ? G.SEMIS : G.CHAMPS)[ci].name)} ждёт вас`}</em>`}<br><span class="muted">${_(G.CITIES[ci].note)}</span></div>`);
  }
  let rumor;
  // После финала прежние слухи устарели. О пощаде и обобранных говорят, когда набралось пять побед
  const rumors = () => { const st = hero.story; return (ST.rumorsEnd[st.ending] || ST.rumors[hero.city]).concat((st.m || 0) + (st.g || 0) < 5 ? [] : ST.rumorsWay[ST.kind(st) ? 'kind' : 'hard']); };
  on.rumor = () => { const p = rumors(); rumor = p[(p.indexOf(rumor) + 1) % p.length]; $('#rum').innerHTML = say(rumor); };
  on.town = () => { if (screen === 'hero' && draft) { hero.stats = draft.stats; hero.points = draft.points; } draft = null; town(); };

  // ---------- Казарма ----------
  on.hero = () => { statSel = G.skillKeys(hero.weapon)[0]; draft = { stats: Object.assign({}, hero.stats), points: hero.points }; heroScreen(); if (hero.freeRespec === 1) { hero.freeRespec = 2; save(); toast(_('Живучесть теперь даёт меньше здоровья. Один раз очки можно сбросить бесплатно')); } };
  function heroScreen() {
    const t = G.derive(Object.assign({}, hero, { stats: draft.stats })), [a, b] = G.hitDmg(t), spent = Object.values(draft.stats).some((v) => v > 1);
    const few = hero.relics.length <= 2; preview = { f: t, x: 230, y: 610, s: 1.6 };
    show('hero', topbar(true) + setBadges() + `<div class="panel" style="left:450px;top:74px;width:800px;height:630px"><div class="row between"><h2>${_('Лудус')}</h2><h3>${_`Свободных очков: ${draft.points}`}</h3>${btn('respec', `${_('Сбросить очки')} · ${hero.freeRespec ? _('бесплатно') : gold(price(G.respecPrice(hero)))}`, 'sm alt', !spent)}</div>${statRows(t, hero.stats, draft.points)}
      <div class="facts">${[['hp', _('Здоровье'), t.maxHp], ['ar', t.maxAr ? _`Броня держит ${blows(G.armorHits(t))}` : _('Броня'), t.maxAr], ['st', _('Силы'), t.maxSt], ['mp', _('Мана'), t.maxMp], ['normal', _('Урон'), `${a}–${b}`], ['crown', _('Победы'), `${hero.totalWins}/${hero.totalWins + hero.losses}`]].map(([i, n, v]) => `<span${i === 'ar' ? ' class="two" ' + noted(_`Броня принимает на себя ${takes()} каждого удара, пока её не собьют. Здесь видно, сколько обычных ударов равного врага она выдержит. К следующему бою она снова цела.`) : ''}>${ic(i, i)}<b>${v}</b><small>${n}</small></span>`).join('')}</div>
      <div class="gear">${['weapon'].concat(Object.keys(G.SLOTS)).map((k) => gearTile(k, a, b)).join('')}</div>
      <div class="relics ${few ? '' : 'many'}"><h3>${_('Реликвии')}</h3>${hero.relics.map((r) => (few ? `<span><canvas width="52" height="52" data-r="${r}"></canvas><span><b>${_(G.RELICS[r][0])}</b><small>${_(G.RELICS[r][2])}</small></span></span>` : `<span ${noted(_(G.RELICS[r][2]))}><canvas width="34" height="34" data-r="${r}"></canvas><b${tight(_(G.RELICS[r][0]), 15, 11.6)}>${_(G.RELICS[r][0])}</b></span>`)).join('') || `<span class="muted">${_('Пока пусто. Реликвию даёт победа над чемпионом.')}</span>`}</div></div>`);
    ui.querySelectorAll('[data-g]').forEach((e) => { const k = e.dataset.g, w = hero.weapon, id = hero.worn[k]; k === 'weapon' ? G.iconWeapon(e, w) : G.iconArmor(e, k, G.TROPHIES[id] || G.garb(id) || G.wearOf(id) ? id : hero.armor[k], k === 'shield' ? 0.42 : 0.5); });
  }
  // Надетая вещь: имя с заточкой, числа, особое свойство. Нажатие ведёт на её полку
  function gearTile(k, a, b) {
    const w = hero.weapon, id = hero.worn[k], T = G.TROPHIES[k === 'weapon' ? w.tr : id], g = G.garb(id), x = G.wearOf(id), t = hero.armor[k], back = k === 'shield' && G.isBig(w), A = G.ARMS[w.v];
    const [name, info, prop] = k === 'weapon' ? [wName(w), w.el ? _`Урон ${`${a}–${b}`}, чары «${_(G.ELEMENTS[w.el][0])}»` : _`Урон ${`${a}–${b}`}`, _(T ? T.note : A && !w.tr ? A.note : G.WEAPONS[w.type].perk)]
      : !t ? [_`${_(G.SLOTS[k][0])}: пусто`, _('Загляните к броннику'), ''] : [_(T ? T.name : g ? G.SETS[g.s].items[k] : x ? x.name : G.SLOTS[k][2][t]), back ? _('За спиной: в руках двуручное') : _`Броня ${G.arOn(draft ? { stats: draft.stats, relics: hero.relics } : hero, g ? G.garbVal(k, g.s, g.t) : G.armorVal(k, t))}`, _(T ? T.note : g ? G.SETS[g.s].note : x ? x.note : '')];
    return `<button class="gearb ${t || k === 'weapon' ? '' : 'none'}" data-a="gear:${k}" title="${_('Открыть в лавке')}"><canvas width="52" height="44" data-g="${k}"></canvas><span><b${tight(name, 22, 13)}>${name}</b><small>${info}</small>${prop ? `<small${tight(prop, 27, 11.3)}>${prop}</small>` : ''}</span></button>`;
  }
  on.gear = (k) => {
    if (draft) { hero.stats = draft.stats; hero.points = draft.points; draft = null; save(); } const w = hero.weapon, id = hero.worn[k], W = k === 'weapon';
    shopKind = W ? 'weapon' : 'armor'; openTab((W ? w.tr : G.TROPHIES[id]) ? 'tr' : W ? w.type : k); shop();
  };

  // Сброс очков: за монеты и только после вопроса, черновик распределения тоже возвращается
  on.respec = () => {
    if ($('#ask')) return; const p = price(G.respecPrice(hero)); if (hero.gold < p) return toast(_`Сброс стоит ${p} монет`);
    ui.insertAdjacentHTML('beforeend', `<div class="veil" id="ask"><div class="panel center" role="dialog" aria-label="${_('Сбросить очки?')}" style="width:540px;top:330px"><h2>${_('Начать учёбу заново?')}</h2><p>${_(hero.freeRespec ? 'Все характеристики вернутся к единице, очки можно раздать снова. Оружие и броня останутся у вас. Этот сброс бесплатный.' : 'Все характеристики вернутся к единице, очки можно раздать снова. Оружие и броня останутся у вас. Следующий сброс будет дороже.')}</p><div class="row" style="justify-content:center">${btn('stay', _('Оставить как есть'), 'gold')}${btn('respecYes', `${_('Сбросить')} · ${p ? gold(p) : _('бесплатно')}`)}</div></div></div>`);
    $('#ask .btn').focus({ preventScroll: true });
  };
  on.respecYes = () => { if (!pay(price(G.respecPrice(hero)))) return; hero.stats = draft.stats; hero.points = draft.points; G.respec(hero); save(); on.hero(); toast(_`Очки возвращены: ${hero.points}`); };

  // ---------- Лавки ----------
  let shopKind, tab, pageNo = 0;
  const PAGE = TOUCH ? 6 : 12, pageAt = (i) => (i < 0 ? 0 : Math.floor(i / PAGE)), myPage = () => pageAt(G.WEAPONS[tab] ? rack().findIndex((id) => inHand(SW(id))) : shelf().indexOf(onBody(tab)));
  const openTab = (t) => { tab = t; pageNo = G.WEAPONS[t] || G.SLOTS[t] ? myPage() : 0; };
  on.shop = (k) => { shopKind = k; openTab(k === 'weapon' ? hero.weapon.type : k === 'armor' ? 'head' : ''); shop(); };
  on.tab = (t) => { openTab(t); shop(); };
  on.page = (n) => { pageNo = +n; shop(); };
  // Значок набора в лудусе открывает полку, где лежит следующая вещь этого набора
  on.mySet = (s) => {
    hero.stats = draft.stats; hero.points = draft.points; draft = null; save();
    const l = G.setParts(s), k = l.find((x) => !partOn(s, x) && G.partOpen(hero, s, x)) || l.find((x) => !partOn(s, x)) || l[0], v = G.SETS[s].weapon, A = G.ARMS[v];
    shopKind = k === 'weapon' ? 'weapon' : 'armor'; openTab(k !== 'weapon' ? k : A ? A.type : 'tr'); if (k !== 'weapon') pageNo = pageAt(shelf().findIndex((id) => (G.garb(id) || {}).s === s)); else if (A) pageNo = pageAt(rack().indexOf(`${A.type}.${A.tier}.${v}`)); shop();
  };
  const price = (p) => G.price(hero, p), tradeW = () => G.tradeW(hero), tradeA = (s) => G.tradeA(hero, s);
  const TW = (id) => { const t = G.TROPHIES[id]; return Object.assign({ type: t.type, tier: t.tier, up: 0, el: t.el || null, tr: id }, hero.kept[id]); }, keep = () => { const w = hero.weapon; if (w.tr) hero.kept[w.tr] = { up: w.up || 0, el: w.el }; } /* заточка трофея не пропадает */, worn = (id) => hero.weapon.tr === id || Object.values(hero.worn).includes(id);
  // Полка класса: по уровням, сначала обычное оружие, за ним второе из G.ARMS, последним оружие наборов. Ключ карточки «класс.уровень» или «класс.уровень.вариант»
  const rack = () => G.WEAPONS[tab].names.flatMap((n, t) => [tab + '.' + t].concat(G.armIds(tab, t).concat(G.setArms(tab, t)).map((v) => tab + '.' + t + '.' + v))), SW = (id) => { const [type, t, v] = id.split('.'), w = { type, tier: +t, up: 0, el: null }; if (v) w.v = v; return w; };
  const inHand = (x) => { const w = hero.weapon; return !w.tr && w.type === x.type && w.tier === x.tier && (w.v || '') === (x.v || ''); };
  const wCost = (t, v) => G.costW(hero, t, v), aCost = (s, id) => G.costA(hero, s, id);
  // Полка бронника: обычные вещи по ступеням, за каждой особая броня G.WEAR той же ступени, потом вещи наборов: школы и дальние земли. Ключ: «ступень», «wear:ключ» или «набор:ступень»
  const shelf = () => [1, 2, 3, 4, 5, 6, 7].flatMap((t) => [String(t)].concat(G.wearIds(tab, t).map((k) => 'wear:' + k))).concat(Object.keys(G.SETS).filter((s) => G.SETS[s].items[tab]).map((s) => s + ':' + G.garbTier(hero, s, tab)));
  const onBody = (slot) => hero.worn[slot] || String(hero.armor[slot]);
  // Чего не хватает: закрытая вещь серая и с замком, доступная, но дорогая остаётся цветной, полоска снизу показывает, сколько уже накоплено
  const needText = (n) => (n.lvl ? _`Уровень ${n.lvl}` : _`Город: ${_(G.CITIES[n.city].name)}`), locked = (t) => `<span class="pr need">${ic('lock')}${t}</span>`;
  const coins = (n) => `<span class="pr${n > hero.gold ? ' far' : ''}">${gold(n)}</span>${n > hero.gold ? `<i class="saving" title="${_`Не хватает монет: ${n - hero.gold}`}"><i style="width:${Math.floor(100 * hero.gold / n)}%"></i></i>` : ''}`;
  // Длинные имена и подписи мельче, чтобы не вылезали за карточку. Когда у слота есть особая броня, рядов на странице три и значки ниже
  const tight = (t, max, px) => (t.length > max ? ` style="font-size:${px}px;letter-spacing:-.25px"` : ''), icoH = () => (G.wearIds(tab).length ? 66 : 84);
  const plain = (id) => {
    const slot = tab, x = G.armorItem(slot, id), own = onBody(slot) === id, L = !own && G.reqLevel(x.t) > hero.level;
    return `<button class="card arm ${own ? 'own' : L ? 'lock' : ''}" data-a="buyA:${slot}:${id}" data-pv="a|${slot}|${id}"><canvas width="150" height="${icoH()}" data-ic="a|${slot}|${id}"></canvas>${own ? '' : cmp(`buyA:${slot}:${id}`, 'ar')}<b${tight(_(x.w ? x.w.name : G.SLOTS[slot][2][x.t]), 19, 13.4)}>${_(x.w ? x.w.name : G.SLOTS[slot][2][x.t])}</b>${x.w || icoH() < 80 ? `<small class="fxn"${x.w ? tight(brief(x.w), 27, 11.2) : ''}>${x.w ? brief(x.w) : ''}</small>` : ''}<span class="ln">${_`Броня ${G.arOn(hero, x.ar)}`}${own ? `<span class="pr">${_('Надето')}</span>` : L ? locked(_`Уровень ${G.reqLevel(x.t)}`) : coins(aCost(slot, id))}</span></button>`;
  };
  const pips = (n, all) => `<span class="pips">${Array.from({ length: all }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
  // ---------- Что даёт набор, простыми словами ----------
  const pct = (v) => Math.round(v * 100) + '%', sign = (v) => (v < 0 ? '−' : '+') + Math.abs(v);
  const FX = { dmg: (v) => _`${sign(Math.round(v * 100))}% урона`, hp: (v) => _`${sign(Math.round(v * 100))}% здоровья`, crit: (v) => _`${sign(v)}% к криту`, acc: (v) => _`${sign(v)}% к точности`, dodge: (v) => _`${sign(v)}% к уклонению`, bleed: (v) => _`кровотечение ${sign(v)}%`, st: (v) => _`${sign(v)} выносливости`, mp: (v) => _`${sign(v)} маны`, ar: (v) => _`${sign(v)} брони`, cheer: (v) => _`${sign(Math.round(v * 100))}% к рёву толпы` };
  const fxText = (fx) => Object.keys(FX).filter((k) => fx[k]).map((k) => FX[k](fx[k])).join(', ');
  // Особое свойство полного сета: короткое имя и что оно делает в бою
  const SPECIAL = {
    pierce: (v) => [_('Пробой брони'), _`Мощный удар проходит сквозь ${pct(v)} брони врага`], fury: (v) => [_('Ярость раненого'), _`Чем меньше здоровья, тем сильнее удары: до +${pct(v)} урона`],
    venom: () => [_('Ядовитый удар'), _('Каждый критический удар оружием отравляет врага')], snare: (v) => [_('Бросок сети'), _`Удар с шансом ${v}% опутывает врага: он ход не может сойти с места`],
    riposte: (v) => [_('Ответный удар'), _`Приняли удар в стойке и сразу бьёте в ответ в ${pct(v)} силы`], siphon: (v) => [_('Сила солнца'), _`Каждое попадание оружием возвращает ${v} маны`],
  };
  // Приёмы вещей (G.PERKS): что делает вещь в бою, полным предложением для полосы покупки
  const PERK = {
    flail: () => _('Стойка почти не спасает врага от этого оружия, и контрудара он не нанесёт'), strip: (v) => _`Удар в стойку с шансом ${v}% ломает её, и враг пропускает ход`,
    brace: () => _('Кто ударит в вашу стойку, отлетит на клетку'), hook: () => _('Мощный удар не отбрасывает врага, а подтягивает вплотную: он теряет силы и не может отойти'),
    shove: () => _('Мощный удар отбрасывает на клетку дальше'), root: () => _('Вас отбрасывают на клетку меньше'), toll: (v) => _`Мощный удар с шансом ${v}% оглушает: враг пропускает ход`,
    twice: (v) => _`Быстрый удар с шансом ${v}% попадает дважды`, slip: (v) => _`${pct(v)} урона брони не касается и сразу ранит`, finish: (v) => _`По врагу, у которого меньше 40% здоровья, урон на ${pct(v)} выше`,
    first: (v) => _`Первое попадание боя на ${pct(v)} сильнее`, leap: (v) => _`Удар с рывка на ${pct(v)} сильнее`, ult: (v) => _`РЁВ ТОЛПЫ бьёт на ${pct(v)} сильнее`, jolt: () => _('Критический удар бьёт ещё и молнией, сквозь броню'),
    omen: () => _('Раз за бой ворон бросается врагу в лицо, и верный удар проходит мимо'), gaze: (v) => _`Кто ударит в вашу стойку, с шансом ${v}% каменеет и пропускает ход`, mock: (v) => _`Насмешка удаётся на ${v}% чаще и отнимает у врага вдвое больше сил`,
    step: () => _('Шаг на клетку длиннее'), chill: (v) => _`Кто бьёт вас вблизи, теряет ${v} сил`, scald: (v) => _`Кто бьёт вас вблизи, обжигается: ${pct(v)} урона возвращается ему`,
    vkick: () => _('Пинок отравляет врага'), spell: (v) => _`Все чары на ${pct(v)} сильнее`,
  };
  const brief = (x) => { const t = _(x.note); return perks(x.fx).length ? t.split(/, (?=[+−])/)[0] : t; }; // на карточке вещи с приёмом только сам приём: цена за него видна в сравнении
  const perks = (fx) => Object.keys(SPECIAL).filter((k) => fx[k]).map((k) => SPECIAL[k](fx[k])[1]).concat(Object.keys(PERK).filter((k) => fx[k]).map((k) => PERK[k](fx[k])));
  const special = (fx) => { const k = Object.keys(SPECIAL).find((x) => fx[x]); return k ? SPECIAL[k](fx[k]) : null; };
  const many = (n) => _('{0} {0|вещь|вещи|вещей}', n);
  const partOn = (s, slot) => { const w = hero.weapon, k = G.SETS[s].weapon; return slot === 'weapon' ? w.tr === k || (!w.tr && w.v === k) : (G.garb(hero.worn[slot]) || {}).s === s; };
  const stepText = (x) => { const sp = special(x[1]); return sp ? quo(sp[0]) : fxText(x[1]); };
  // Строка набора на карточке: чей он и сколько вещей будет, если надеть и эту. Что даёт набор, целиком написано в полосе покупки (setInfo)
  function setLine(s, slot) {
    const S = G.SETS[s], on = partOn(s, slot), all = G.setParts(s).length, k = G.setCount(hero, s) + (on ? 0 : 1), hit = !on && S.steps.some((x) => x[0] === k), nm = _(S.name), t = nm.length > 14 ? _`«${nm}»: ${k} из ${all}` : _`Набор «${nm}»: ${k} из ${all}`;
    return `<small class="set ${hit ? 'hit' : on ? 'on' : ''}" data-set="${s}|${k}"${tight(t, 28, 11)}>${t}</small>`;
  }
  const stepLong = (x) => { const sp = special(x[1]), t = fxText(x[1]); return sp ? `${sp[1]}${t ? `. ${_`Ещё ${t}`}` : ''}` : t; };
  // Ступени набора: действующие с этой вещью выделены
  function setInfo(s, k) {
    return `<p class="steps">${G.SETS[s].steps.map((x) => `<span class="${k >= x[0] ? 'on' : ''}"><b>${many(x[0])}:</b> ${stepLong(x)}</span>`).join('')}</p>`;
  }
  const garb = (s, slot) => {
    const S = G.SETS[s], t = G.garbTier(hero, s, slot), id = s + ':' + t, own = hero.worn[slot] === id, old = partOn(s, slot), need = own ? null : G.partNeed(hero, s, slot);
    return `<button class="card arm garb ${own ? 'own' : need ? 'lock' : ''}" data-a="buyA:${slot}:${id}" data-pv="a|${slot}|${id}"><canvas width="150" height="${icoH()}" data-ic="a|${slot}|${id}"></canvas>${old && !own ? `<i class="mark">${_(need ? 'Надето' : 'Улучшить')}</i>` : ''}${own ? '' : cmp(`buyA:${slot}:${id}`, 'ar')}<b${tight(_(S.items[slot]), 24, 13.6)}>${_(S.items[slot])}</b><small class="fxn">${_(S.note)}</small><span class="ln${need && need.city ? ' mid' : ''}">${need && need.city ? '' : _`Броня ${G.arOn(hero, G.garbVal(slot, s, t))}`}${own ? `<span class="pr">${_('Надето')}</span>` : need ? locked(needText(need)) : coins(aCost(slot, id))}</span>${setLine(s, slot)}</button>`;
  };
  // Карточка оружия: урон уже с характеристикой героя. Закрытому нужна строка порога и сколько не хватает
  const BIG_TXT = () => _`Двуручное: щит не действует, урон +${Math.round(G.BIG.dmg * 100)}%, удары дороже на ${Math.round(G.BIG.cost * 100 - 100)}%`;
  const weaponCard = (id) => {
    const x = SW(id), own = inHand(x), A = G.ARMS[x.v], S = A && A.set, need = S && !own ? G.partNeed(hero, S, 'weapon') : null, L = !own && (need || !G.canWield(hero, x.type, x.tier, x.v)), big = G.isBig(x);
    return `<button class="card arm ${own ? 'own' : L ? 'lock' : ''}" data-a="buyW:${id}" data-pv="w|${id}"><canvas width="150" height="58" data-ic="w|${id}"></canvas>${big ? `<i class="mark two" title="${BIG_TXT()}">${_('Двуручное, без щита')}</i>` : ''}${own ? '' : cmp('buyW:' + id, 'dmg')}<b${tight(wName(x), 24, 13.6)}>${wName(x)}</b><small class="fxn"${A ? tight(brief(A), 27, 11.2) : ''}>${A ? brief(A) : ''}</small>${L && !need ? `<small class="req">${reqText(x, 1)}</small>` : ''}<span class="ln${need ? ' mid' : ''}">${need ? '' : _`Урон ${G.hitDmg(Object.assign({}, hero, { weapon: x })).join('–')}`}${own ? `<span class="pr">${_('В руках')}</span>` : need ? locked(needText(need)) : L ? locked(_`ещё ${lack(hero.stats, x)}`) : coins(wCost(x.tier, x.v))}</span>${S ? setLine(S, 'weapon') : ''}</button>`;
  };
  const sums = (s) => fxText(G.setFx(hero, s));
  // Надетые наборы в лудусе: до двух, начиная с самого полного
  function setBadges() {
    const l = Object.keys(G.SETS).map((s) => [s, G.setCount(hero, s)]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 2); if (!l.length) return '';
    return `<div class="badges">${l.map(([s, n]) => { const S = G.SETS[s], next = G.nextStep(hero, s), last = S.steps[S.steps.length - 1], sp = n >= last[0] && special(last[1]);
      return `<button class="badge ${next ? '' : 'on'}" data-a="mySet:${s}" title="${_('Открыть набор в лавке')}"><b>${_(S.name)}${pips(n, G.setParts(s).length)}</b>${sp ? `<u>${sp[0]}</u><span>${sp[1]}</span>` : ''}<span>${_`Действует: ${sums(s) || _('пока ничего')}`}</span>${next ? `<i>${_`Ещё ${many(next[0] - n)}: ${stepText(next)}`}</i>` : ''}</button>`; }).join('')}</div>`;
  }
  const pay = (n) => { if (hero.gold < n) { G.sfx('deny'); toast(_`Не хватает монет: ${n - hero.gold}`); return false; } hero.gold -= n; G.sfx('coin'); save(); return true; };
  // Витрина трофеев: до победы серая вещь и имя владельца, купленная вещь остаётся у героя навсегда
  const trCost = (id) => { const t = G.TROPHIES[id]; return hero.bought.includes(id) ? 0 : Math.max(1, price(G.trophyPrice(id)) - (t.slot === 'weapon' ? tradeW() : tradeA(t.slot))); };
  const trTab = () => `<button class="tab tr ${tab === 'tr' ? 'on' : ''}" data-a="tab:tr">${_('Трофеи')}</button>`;
  function trophies(ids, w, h) {
    return ids.map((id) => {
      const t = G.TROPHIES[id], open = hero.trophies.includes(id), own = worn(id), W = t.slot === 'weapon', got = hero.bought.includes(id), L = !got && (W ? !G.canWield(hero, t.type, t.tier) : G.reqLevel(t.tier) > hero.level); // купленное не закрывается
      const nm = `<b${tight(_(t.name), 24, 13.6)}>${_(t.name)}</b>`, nt = `<small class="fxn">${brief(t)}</small>`, st = W ? _`Урон ${G.hitDmg(Object.assign({}, hero, { weapon: TW(id) })).join('–')}` : _`Броня ${G.arOn(hero, G.armorVal(t.slot, t.tier))}`;
      const cost = own || got ? `<span class="pr">${_(own ? (W ? 'В руках' : 'Надето') : W ? 'Взять' : 'Надеть')}</span>` : L ? locked(W ? _`ещё ${lack(hero.stats, t)}` : _`Уровень ${G.reqLevel(t.tier)}`) : coins(trCost(id));
      const body = open ? (W ? `${nm}<br>${st}<br>${nt}<br>${L ? `<small class="req">${reqText(t, 1)}</small>` : ''}${cost}` : `${nm}${nt}<span class="ln">${st}${cost}</span>`) : `${nm}${nt}${W ? `<span class="ln mid">${st}</span>` : ''}<span class="beat">${ic('lock')}${_`Победите: ${gl(G.trophyFoe(id))}`}</span>`;
      return `<button class="card trophy ${open && W ? '' : 'arm '}${!open ? 'lock hid' : own ? 'own' : L ? 'lock' : ''}" data-a="buyT:${id}" data-pv="t|${id}"><canvas width="${w}" height="${h}" data-ic="t|${id}"></canvas>${own ? '' : cmp('buyT:' + id, W ? 'dmg' : 'ar')}${body}</button>`;
    }).join('');
  }
  const pager = (pages) => (pages > 1 ? `<span class="pager">${btn('page:' + (pageNo - 1), '‹', 'sm alt', !pageNo)}<b>${_`${pageNo + 1} из ${pages}`}</b>${btn('page:' + (pageNo + 1), '›', 'sm alt', pageNo >= pages - 1)}</span>` : '');
  function shop() {
    // на примерке щита двуручное оружие ненадолго сменяет обычное, иначе щита не видно
    const dress = (f, slot) => (slot === 'shield' && G.isBig(f.weapon) ? Object.assign({}, f, { weapon: { type: f.weapon.type, tier: f.weapon.tier } }) : f), base = dress(hero, tab);
    preview = TOUCH ? { f: base, x: 168, y: 560, s: 1.32 } : { f: base, x: 210, y: 458, s: 1.32 };
    let h = '';
    if (shopKind === 'weapon') {
      const w = hero.weapon, up = w.up || 0;
      const cls = !!G.WEAPONS[tab], l = cls ? rack() : [], pages = Math.ceil(l.length / PAGE); pageNo = G.clamp(pageNo, 0, Math.max(0, pages - 1));
      h = `<div class="row between shophead"><h2>${_('Оружейник')}</h2><span class="muted">${tab === 'tr' ? _('Оружие побеждённых') : `${_(G.WEAPONS[tab].perk)}. ${_(SKILL[tab])}: <b>${G.CLASS_STATS[tab].reduce((a, k) => a + hero.stats[k], 0)}</b>${l.slice(pageNo * PAGE, (pageNo + 1) * PAGE).some((id) => G.isBig(SW(id))) ? `<br><small>${BIG_TXT()}</small>` : ''}`}</span>${pager(pages)}</div><div class="tabs">${ALL.map((k) => `<button class="tab ${tab === k ? 'on' : ''}" data-a="tab:${k}">${_(G.WEAPONS[k].name)}</button>`).join('')}${trTab()}</div>
      <div class="cards${cls ? ' rack' : ''}" style="grid-template-columns:repeat(4,minmax(0,1fr))">${cls ? l.slice(pageNo * PAGE, (pageNo + 1) * PAGE).map((id) => weaponCard(id)).join('') : trophies(Object.keys(G.TROPHIES).filter((k) => G.TROPHIES[k].slot === 'weapon'), 150, 84)}</div>
      <div class="row" style="margin-top:8px;gap:8px"><b style="flex:1">${wName(w)}${w.el ? ` <span class="tag">${_(G.ELEMENTS[w.el][0])}</span>` : ''}</b>${btn('up', up >= 5 ? _('Заточено до предела') : `${_('Заточить')} +${up + 1} · ${gold(price(G.upgradePrice(w)))}`, 'sm', up >= 5)}${Object.keys(G.ELEMENTS).map((e) => `<button class="btn sm alt" data-a="ench:${e}" title="${_(G.ELEMENTS[e][2])}" ${w.el === e ? 'disabled' : ''}>${_(G.ELEMENTS[e][0])} · ${gold(price(G.enchantPrice(w)))}</button>`).join('')}</div>`;
    } else if (shopKind === 'armor') {
      const l = G.SLOTS[tab] ? shelf() : [], pages = Math.ceil(l.length / PAGE); pageNo = G.clamp(pageNo, 0, Math.max(0, pages - 1));
      const card = (id) => (G.garb(id) ? garb(id.split(':')[0], tab) : plain(id));
      h = `<div class="row between shophead"><h2>${_('Бронник')}</h2><span class="muted">${tab === 'shield' && G.isBig(hero.weapon) ? `<small>${_('В руках двуручное: щит за спиной и броню не даёт, но в наборе считается')}</small>` : ''}</span>${pager(pages)}</div><div class="tabs">${Object.keys(G.SLOTS).map((k) => `<button class="tab ${tab === k ? 'on' : ''}" data-a="tab:${k}">${_(G.SLOTS[k][0])}</button>`).join('')}${trTab()}</div>
      <div class="cards" style="grid-template-columns:repeat(4,minmax(0,1fr));gap:${tab === 'tr' ? '7px;line-height:1.15' : '8px'}">${tab === 'tr' ? trophies(Object.keys(G.TROPHIES).filter((k) => G.TROPHIES[k].slot !== 'weapon'), 106, 72) : l.slice(pageNo * PAGE, (pageNo + 1) * PAGE).map(card).join('')}</div>`;
    } else {
      h = `<h2>${_('Алхимик')}</h2><div class="cards" style="grid-template-columns:1fr 1fr;margin-top:8px">${Object.keys(G.SPELLS).map((k) => { const s = G.SPELLS[k], own = hero.spells.includes(k), L = s[4] > hero.level; return `<button class="card ${own ? 'own' : L ? 'lock' : ''}" data-a="buyS:${k}"><div class="relic el-${k}">${ic(k)}</div><b>${_(s[0])}</b><br>${_(s[3])}.<br><span class="num mana">${ic('mp')}${s[1]}</span> ${own ? `<span class="pr">${_('Изучено')}</span>` : L ? locked(_`Уровень ${s[4]}`) : coins(price(60 + s[4] * 45))}</button>`; }).join('')}
      <button class="card" data-a="buyP"><div class="relic el-potion">${ic('potion')}</div><b>${_('Лечебное зелье')}</b><br>${_`Возвращает ${heals()} здоровья. У вас: ${hero.potions} из ${3}`}<br><span class="pr">${gold(price(20 + hero.level * 6))}</span></button></div>`;
    }
    show('shop', topbar(true) + `<div class="panel" style="left:410px;top:72px;width:850px;height:636px;padding:${shopKind === 'weapon' ? '4px 12px 0' : shopKind === 'armor' ? '4px 22px 0' : '14px 22px'}">${h}</div>` + buybar());
    ui.querySelectorAll('[data-ic]').forEach((e) => { const [k, a, b] = e.dataset.ic.split('|'), T = G.TROPHIES[a]; k === 't' ? (T.slot === 'weapon' ? G.iconWeapon(e, TW(a)) : G.iconArmor(e, T.slot, a, T.slot === 'shield' ? 0.59 : 0.7)) : k === 'w' ? G.iconWeapon(e, SW(a)) : G.iconArmor(e, a, G.garb(b) || G.wearOf(b) ? b : +b, (a === 'shield' ? 0.69 : 0.8) * (e.height < 80 ? 0.8 : 1)); });
    ui.querySelectorAll('.panel [data-a]').forEach((e) => { // примерка и сравнение при наведении; уводим курсор: снова видна выбранная вещь
      const n = e.dataset.a.split(':')[0]; if (!PAID.includes(n)) return; const pv = e.dataset.pv && e.dataset.pv.split('|'), slot = pv && (pv[0] === 'a' ? pv[1] : pv[0] === 't' ? G.TROPHIES[pv[1]].slot : 'weapon');
      if (pv) e.wear = () => preview && (preview.f = dress(bought(e.dataset.a), slot));
      e.onpointerenter = (x) => { if (x.pointerType !== 'mouse') return; if (e.wear) e.wear(); fillBar(offer(e, sel === e)); };
      e.onpointerleave = (x) => { if (x.pointerType !== 'mouse' || !preview || !$('#buybar')) return; preview.f = base; if (sel && sel.wear) sel.wear(); fillBar(sel ? offer(sel, true) : barHint()); };
    });
  }
  const partOk = (s, slot) => { const n = G.partNeed(hero, s, slot); if (n) toast(n.lvl ? _`Нужен уровень ${n.lvl}` : _`Привезут в город: ${_(G.CITIES[n.city].name)}`); return !n; };
  const lvlOk = (l) => l <= hero.level || (toast(_`Нужен уровень ${l}`), false);
  const handOk = (w) => G.canWield(hero, w.type, w.tier, w.v) || (toast(_`Не хватает ${lack(hero.stats, w)}. Нужно: ${reqText(w)}`), false), bigToast = (t) => (G.isBig(hero.weapon) ? _('Двуручное: щит за спиной и не защищает') : t);
  on.buyW = (id) => {
    const x = SW(id), t = x.tier, w = hero.weapon, S = G.ARMS[x.v] && G.ARMS[x.v].set; if (inHand(x)) return; if (S && G.SETS[S] && !partOk(S, 'weapon')) return; if (!handOk(x)) return;
    if (pay(wCost(t, x.v))) { const tr = w.tr; keep(); hero.weapon = x; save(); shop(); toast(bigToast(_(tr ? 'Трофей ждёт вас в лавке' : 'Старое оружие ушло в зачёт'))); }
  };
  on.buyT = (id) => {
    const t = G.TROPHIES[id]; if (!t || worn(id)) return; if (!hero.trophies.includes(id)) return toast(_`Сначала победите бойца: ${gl(G.trophyFoe(id))}`);
    const W = t.slot === 'weapon', old = hero.bought.includes(id) ? (W ? tradeW() : tradeA(t.slot)) : 0; if (!hero.bought.includes(id) && !(W ? handOk(t) : lvlOk(G.reqLevel(t.tier)))) return; if (!pay(trCost(id))) return;
    if (!hero.bought.includes(id)) hero.bought.push(id); hero.gold += old; if (W) { keep(); hero.weapon = TW(id); } else { hero.armor[t.slot] = t.tier; hero.worn[t.slot] = id; }
    save(); shop(); toast(_(t.name) + ': ' + _(t.note));
  };
  on.buyA = (slot, ...p) => {
    const id = p.join(':'), g = G.garb(id), x = G.armorItem(slot, id), t = x.t, mine = hero.worn[slot], had = g && G.setSteps(hero, g.s).length; if (onBody(slot) === id || (g && !partOk(g.s, slot))) return;
    if (t > hero.armor[slot] && !lvlOk(G.reqLevel(t))) return;
    if (!pay(aCost(slot, id))) return; Object.assign(hero, G.dressed(hero, slot, id)); save(); shop(); if (x.w) toast(`${_(x.w.name)}: ${_(x.w.note)}`); else if (G.TROPHIES[mine]) toast(_('Трофей ждёт вас в лавке'));
    if (g) { const S = G.SETS[g.s]; const got = G.setSteps(hero, g.s); toast(got.length > had ? `${_(S.name)}, ${many(got[got.length - 1][0])}: ${stepText(got.pop())}` : `${_(S.items[slot])}: ${_(S.note)}`); }
  };
  on.buyS = (k) => { if (hero.spells.includes(k)) return; if (lvlOk(G.SPELLS[k][4]) && pay(price(60 + G.SPELLS[k][4] * 45))) { hero.spells.push(k); save(); shop(); } };
  on.buyP = () => { if (hero.potions >= 3) return toast(_('Больше трёх не унести')); if (pay(price(20 + hero.level * 6))) { hero.potions++; save(); shop(); } };
  on.up = () => { if (pay(price(G.upgradePrice(hero.weapon)))) { hero.weapon.up = (hero.weapon.up || 0) + 1; save(); G.sfx('forge'); shop(); } };
  on.ench = (e) => { if (pay(price(G.enchantPrice(hero.weapon)))) { hero.weapon.el = e; save(); G.sfx('magic'); shop(); } };

  // ---------- Доска контрактов ----------
  // Черты и реликвии врага: те же правила, что у реликвий героя (has в js/logic.js), но сказано про врага
  const TRAIT = {
    vamp: 'Лечится, когда бьёт: возвращает себе 12% урона, нанесённого оружием.', thorns: 'Бьёте вблизи и раните себя: 20% вашего урона возвращается вам. Дротики и чары безопасны.', rage: 'Когда у него меньше 35% здоровья, бьёт на 40% сильнее. Не давайте ему долго жить раненым.',
    iron: 'Броня на 20% крепче и берёт на себя 90% урона, а не 70%. Сначала придётся её сбить.', wind: 'Ходит и прыгает на клетку дальше обычного.', sly: 'Вы не увидите, что он собирается сделать. Чаще вставайте в стойку.', eye: 'Чаще бьёт критически: шанс выше на 12%.',
    phoenix: 'Один раз за бой встаёт после гибели, и у него снова 35% здоровья.', rise: 'Один раз за бой встаёт после гибели: снова 40% здоровья и часть брони. Дальше он только нападает, а клинок обжигает, даже если удар прошёл мимо. От огня спасают стойка и отход, магия его ослабляет.'.replace(40, Math.round(G.RISE.hp * 100)), mirror: 'В стойке отвечает ударом на любой ваш удар вблизи, а не только на мощный. Стойку ломает пинок.', boot: 'Его пинок отбрасывает на клетку дальше и бьёт вдвое сильнее.', lotus: 'Каждый ход получает на 6 маны больше и чаще колдует.', quiver: 'Носит на 3 дротика больше.',
  };
  let offers;
  const spoils = (ci, from) => { const l = G.trophyIds(ci, from).filter((k) => !hero.trophies.includes(k)); return l.length ? `<br><small class="fxn">${_`Победа откроет в лавке: ${l.map((k) => _(G.TROPHIES[k].name)).join(', ')}`}</small>` : ''; };
  // Афиша держится до следующего боя, даже если закрыть игру: перебирать соперников входом и выходом нельзя. Снимает её finish
  function posters() {
    const b = hero.board, fine = (e) => e && e.look && e.stats && e.armor && G.WEAPONS[(e.weapon || {}).type] && Array.isArray(e.relics);
    if (!(b && b.v === G.VERSION && b.ci === hero.city && Array.isArray(b.list) && b.list.length === 3 && b.list.every(fine))) { hero.board = { v: G.VERSION, ci: hero.city, list: G.makeOffers(hero) }; save(); }
    hero.board.list.forEach(G.derive); // броня и здоровье на афише по нынешним правилам, даже если её напечатала прежняя версия
    return hero.board.list;
  }
  on.board = () => {
    preview = null;
    const st = G.stage(hero), champ = st === 'champ', semi = st === 'semi', one = champ || semi, tut = !!hero.tut && !one, up = hero.champion ? Math.max(0, hero.level - hero.city * 4 - 4) : 0;
    const ci = hero.city; offers = champ ? [G.makeChampion(hero.city, up)] : semi ? [G.makeSemi(hero.city, up)] : posters();
    if (hero.story.ending === 'free' && !champ) offers.forEach((e) => (e.look.corrupt = 0)); // договора нет, порча ушла
    show('board', topbar(true) + `<div class="panel center" style="width:${one ? 560 : 1080}px;top:390px"><h2>${_(champ ? 'Главный бой игр' : semi ? 'Последний заслон' : 'Афиша боёв')}</h2><p class="muted" style="margin:4px 0 10px">${tut ? `${_('Первый бой учебный: игра подскажет, что делать.')} ${btn('noTut', _('Пропустить обучение'), 'sm alt')}` : _(G.CITIES[hero.city].note)}</p>
      <div class="cards" style="grid-template-columns:repeat(${offers.length},1fr)">${offers.map((e, i) => `<div class="card poster"><canvas width="300" height="270" data-op="${i}"></canvas><h3>${gl(e.name)}</h3>${one ? `${semi ? `<b class="risk r2">${_`Полубосс, ${_(e.school)}`}</b><br>` : ''}<i>${said(e.say)}</i><br>` : `<b class="risk r${i}">${e.far ? _`Гость арены: ${_(e.school)}` + '<br>' : _(['Лёгкий', 'Равный', 'Опасный'][i])}</b> `}${_`Уровень ${e.level}`} <span class="num hp">${ic('hp')}${e.maxHp}</span> <span class="num ar">${ic('ar')}${e.maxAr}</span><br>${e.relics.map((r) => `<span class="tag" ${noted(_(TRAIT[e.rise && r === 'phoenix' ? 'rise' : r] || G.RELICS[r][2]))}>${_(e.rise && r === 'phoenix' ? 'Второе дыхание' : G.TRAITS[r] || G.RELICS[r][0])}</span>`).join('') || `<span class="muted">${_('Боец без причуд')}</span>`}<br><span class="pr">${gold(e.gold)} ${exp(e.xp)}</span>${one ? spoils(ci, champ ? 'champ' : 'semi') : ''}<br>${btn('fight:' + i, _(tut && i ? 'После обучения' : 'На песок!'), 'sm', tut && i > 0)}</div>`).join('')}</div></div>`);
    ui.querySelectorAll('[data-op]').forEach((k) => G.drawFighter(k.getContext('2d'), G.bare(offers[k.dataset.op]), G.POSES.idle, { x: 158, y: 256, scale: one ? 0.78 : 0.85, dir: -1 }));
    setTimeout(() => { if (screen !== 'board') return; wc.canvas.qk = cv.qk; const m = c.getTransform(); wc.setTransform(m.a, 0, 0, m.d, 0, 0); G.drawArena(wc, ci, time, 0); }, 120); // арена печётся, пока игрок читает афишу
  };

  // ---------- Бой ----------
  on.fight = (i) => {
    const e = offers[+i], ci = hero.city; if (!e.champ) return startFight(e);
    if (hero.story['b' + ci]) return versus(e);
    scene(ST.cities[ci].before, () => { once('b' + ci); versus(e); }, { bg: 'a' + ci, foe: e });
  };
  // Бой живёт, пока он на экране и герой не сдался. Все ожидания идут через hold: мёртвый бой просто никогда не продолжится.
  const live = (v) => V === v && !v.dead;
  const hold = (v, fn) => { if (!live(v)) return; if (v.paused) v.held.push(fn); else fn(); };
  // Скорость боя 1 или 2: на неё делятся все ожидания (wait) и умножается время кадра (drawBattle), поэтому удары, полёты и надписи не расходятся
  let speed = 1; try { speed = localStorage.getItem('rev-areny-speed') === '2' ? 2 : 1; } catch (e) { /* без хранилища бой идёт обычно */ }
  const wait = (v, ms) => new Promise((r) => setTimeout(() => hold(v, r), ms / speed));
  const keyHint = (k) => (TOUCH ? '' : ' ' + _`(клавиша ${k})`);
  const speedSync = () => { stage.classList.toggle('fast', speed > 1); const b = $('#speed'); if (!b) return; b.setAttribute('aria-pressed', speed > 1); b.title = _(speed > 1 ? 'Скорость боя: двойная' : 'Скорость боя: обычная') + keyHint('X'); b.setAttribute('aria-label', _('Ускорить бой вдвое')); };
  on.speed = () => { speed = 3 - speed; try { localStorage.setItem('rev-areny-speed', speed); } catch (e) { /* не запомним, но сработает */ } speedSync(); $('#speed').blur(); toast(_(speed > 1 ? 'Бой идёт вдвое быстрее' : 'Обычная скорость боя')); };
  const DESC = {
    back: 'Отступить. От мощного удара можно уйти, и он пройдёт впустую.', fwd: 'Подойти ближе', jump: 'Прыжок через пол-арены с ударом', quick: 'Слабый, но точный. Достаёт с подшагом до двух клеток.', normal: 'Надёжный удар. Достаёт с подшагом до двух клеток.', power: 'Огромный урон и отброс, подшаг на клетку. По стойке почти бесполезен.', kick: 'Подшаг на клетку. Отбрасывает и ломает стойку. У края арены смертельно опасен. Отлетевший упирается: два хода его не сдвинуть.',
    guard: 'Гасит удар. Мощный удар встречает контратакой. Боится пинка.', jav: 'Бросок издалека', taunt: 'Заводит толпу и сбивает врагу прицел', rest: 'Вернуть половину сил', get potion() { return _`Вылечить ${heals()} здоровья`; }, ult: 'Удар без промаха, ×2,4 урона с любой дистанции!',
  };
  function startFight(enemy) {
    preview = null; SC = null; const b = new G.Battle(hero, enemy, G.CITIES[hero.city]);
    V = { b, enemy, ci: hero.city, act: [0, 1].map((w) => ({ rig: new G.Rig(), x: G.cellX(b.f[w].pos), dir: w ? -1 : 1, walk: 0, mood: null, flash: 0, wreck: 0 })), snap: b.f.map((f) => ({ hp: f.hp, ar: f.ar, st: f.st, mp: f.mp, pos: f.pos, guard: false, fx: [], left: {} })), crowd: b.crowd, parts: [], litter: [], fl: [], shots: [], shake: 0, slow: 1, zones: null, busy: true, banner: null, dead: false, paused: false, held: [], tut: hero.tut ? 0 : null, tutAge: 0 }; // tutAge: ходов в этом уроке, затянувшийся урок сменяется сам
    stageBattle(); menu();
    hudSync(); G.sfx('horn'); G.crowdNoise(0.03);
    if (enemy.semi) V.say = { w: 1, text: _(enemy.say), t: 2400 };
    run(V);
  }
  function stageBattle() {
    const b = V.b, line = (k, cls, n) => `<div class="bar ${cls}" title="${n}">${ic(k)}<div><s class="${k}"></s><i class="${k}"></i><em></em></div></div>`;
    const hud = (w, f) => `<div class="hud ${w ? 'r' : 'l'}" id="h${w}"><div class="nm"><span class="seal">${f.level}</span><span>${esc(w ? gl(f.name) : f.name)}</span></div>${line('hp', '', _('Здоровье'))}<div class="thin">${line('ar', 's', _('Броня'))}${line('st', 's', _('Силы'))}${f.spells.length ? line('mp', 's', _('Мана')) : ''}</div><div class="fx"></div></div>`;
    show('battle', hud(0, b.f[0]) + hud(1, b.f[1]) + `<div class="crowd"><span>${_('Рёв толпы')}</span><div class="maw">${ic('ult')}<div class="bar"><div><i></i><em></em></div></div></div></div><button id="speed" data-a="speed">×2</button><div id="acts"></div>`);
    speedSync();
  }
  // ---------- Учебный бой ----------
  // hero.tut есть только у нового героя и пропадает после первого боя или по кнопке «Пропустить». V.tut: номер урока, null когда учить нечему.
  // Застрять нельзя: если нужное действие сейчас невозможно, урок открывает запасные, а отдых доступен всегда
  const LESSONS = 6;
  function lesson() {
    const b = V.b, near = b.dist() <= b.range(0, 'normal'); if (V.tut === 0 && near) V.tut = 1;
    if (V.tut === 2 || V.tut === 3) b.intent = b.can(1, 'power') ? 'power' : b.can(1, 'normal') ? 'normal' : b.intent; // урок о защите: враг бьёт, если может
    else if (V.tut === 0 && b.can(1, 'fwd')) b.intent = 'fwd'; else if (V.tut > 3) b.intent = 'rest'; // на подходе, отдыхе и насмешке не нападает, чтобы новичок дошёл до конца уроков целым
    const i = b.intent, hits = i === 'power' || i === 'normal', f = b.f[0], away = Math.abs(Math.max(0, f.pos - b.stepRange(0)) - b.f[1].pos) > b.range(1, i);
    const l = [
      () => ['Подойдите к врагу', _`Отсюда его не достать. Нажмите «Шаг»${keyHint('→')}.`, ['fwd']],
      () => ['Ударьте', _('Процент на кнопке показывает, как часто удар попадает. «Быстрый» точнее, «Удар» сильнее.'), ['quick', 'normal']],
      () => ['Читайте врага', i === 'power' ? _`Табличка над врагом показывает его следующий ход. Сейчас это «${_(G.ACTIONS[i].name)}», очень сильный удар.` : _`Табличка над врагом показывает его следующий ход. Сейчас это «${_(G.ACTIONS[i].name)}».`, []],
      () => ['Защититесь', _(i === 'power' ? 'Встаньте в стойку: мощный удар почти не пройдёт, а если враг попадёт, вы сразу ответите.' : 'Встаньте в стойку: она гасит больше половины удара.') + (hits && away ? ' ' + _('Или отойдите: враг ударит в пустоту.') : ''), hits && away ? ['guard', 'back'] : ['guard']],
      () => ['Отдохните', _('Почти каждое действие тратит силы, это зелёная полоска вверху. «Отдых» возвращает половину запаса.'), ['rest']],
      () => ['Заведите толпу', _('Удачные удары наполняют «Рёв толпы» вверху, а повторы подряд толпе скучны. Полная шкала даёт удар без промаха. Нажмите «Насмешка».'), ['taunt']],
    ][V.tut]();
    if (l[2].length && !l[2].some((a) => b.can(0, a))) return { name: _(l[0]), text: _`Сейчас это не выйдет. ${why(l[2][0])}. Выберите другое действие.`, allow: ['fwd', 'jump', 'guard', 'rest'].filter((a) => b.can(0, a)) };
    return { name: _(l[0]), text: l[1], allow: l[2].filter((a) => b.can(0, a)), goal: l[2], next: V.tut === 2, look: { 4: '#h0 .bar:has(i.st)', 5: '.crowd' }[V.tut] };
  }
  const lessonBox = (T) => `<div class="lesson" aria-live="polite"><small>${_`Урок ${V.tut + 1} из ${LESSONS}`}</small><b>${T.name}</b><p>${T.text}</p><div class="row">${T.next ? btn('lesson', _('Понятно'), 'sm gold') : ''}<button class="notut" data-a="noTut">${_('Пропустить обучение')}</button></div></div>`;
  const tutOff = () => { delete hero.tut; save(); if (V) V.tut = null; };
  on.lesson = () => { if (V && V.tut === 2 && !V.busy && !V.paused) { V.tut = 3; menu(); } };
  on.noTut = () => { if (screen === 'board') { tutOff(); return on.board(); } if (V && !V.busy && !V.paused) { tutOff(); menu(); toast(_('Обучение пропущено, доступны все действия')); } };
  const FXI = { burn: ['fireball', 'Горит'], poison: ['poison', 'Отравлен'], bleed: ['bleed', 'Кровотечение'], weak: ['weak', 'Сбит прицел'], hold: ['st', 'Упёрся'], snare: ['weak', 'Опутан'], stun: ['stun', 'Оглушён'] };
  // Что значит состояние. Числа из правил боя: strike, damage, endRound в js/logic.js. w: 0 герой, 1 враг
  const turns = (n) => (n === 1 ? _('Остался 1 ход') : _`Осталось ходов: ${n}`);
  function fxNote(k, w, x) {
    return { burn: () => _`Огонь: ${x.d} урона в конце каждого хода, часть берёт на себя броня. ${turns(x.n)}.`, poison: () => _`Яд: ${x.d} урона в конце каждого хода, броня не спасает. ${turns(x.n)}.`, bleed: () => _`Рана: ${x.d} урона в конце каждого хода, броня не спасает. ${turns(x.n)}.`,
      weak: () => (w ? _`Враг попадает реже: точность ударов ниже на 15%. ${turns(x.n)}.` : _`Вы попадаете реже: точность ударов ниже на 15%. ${turns(x.n)}.`), hold: () => (w ? _`Врага недавно отбросило, и теперь враг крепко стоит на ногах: снова отбросить не получится. ${turns(x.n)}.` : _`Вас недавно отбросило, и теперь вы крепко стоите на ногах: снова отбросить не получится. ${turns(x.n)}.`),
      snare: () => (w ? _`Враг в сети: с места не сойти, удары достают только вблизи. ${turns(x.n)}.` : _`Вы в сети: с места не сойти, удары достают только вблизи. ${turns(x.n)}.`), stun: () => _(w ? 'Враг пропустит следующий ход.' : 'Вы пропустите следующий ход.'),
      guard: () => _(w ? 'Обычный удар по стойке слабее на 60%, мощный на 80%, и на мощный враг ответит ударом. Пинок ломает стойку и оглушает. Рёв толпы бьёт в полную силу. Держится до его следующего хода.' : 'Обычный удар по стойке слабее на 60%, мощный на 80%, и на мощный вы ответите ударом. Пинок ломает стойку и оглушает. Держится до вашего следующего хода.') }[k]();
  }
  function hudSync() {
    if (!V || screen !== 'battle') return;
    for (const w of [0, 1]) {
      const h = $('#h' + w), s = V.snap[w], f = V.b.f[w], put = (k, v, m) => { const i = h.querySelector('i.' + k); if (i) { i.style.transform = i.previousElementSibling.style.transform = `scaleX(${m ? v / m : 0})`; i.nextElementSibling.textContent = `${Math.round(v)} / ${m}`; } };
      put('hp', s.hp, f.maxHp); put('ar', s.ar, f.maxAr); put('st', s.st, f.maxSt); put('mp', s.mp, f.maxMp);
      const chip = (k, icon, ru, n, name = _(ru)) => `<span class="${k === 'guard' ? 'grd' : k}" data-k="${k}" ${noted(fxNote(k, w, (s.left || {})[k]))} aria-label="${name}">${ic(icon)}<b>${name}</b>${n ? `<i>${n}</i>` : ''}</span>`, box = h.querySelector('.fx'), html = s.fx.map((k) => chip(k, ...FXI[k], k === 'stun' ? 0 : s.left[k].n)).join('') + (s.guard ? chip('guard', 'guard', 'В стойке', 0) : '');
      if (box.html !== html) { const k = noteEl && box.contains(noteEl) && noteEl.dataset.k; box.html = html; box.innerHTML = html; box.classList.toggle('many', s.fx.length + (s.guard ? 1 : 0) > 3); if (k) note(box.querySelector(`[data-k=${k}]`)); }
      h.classList.toggle('low', s.hp > 0 && s.hp < f.maxHp * 0.3);
    }
    const k = $('.crowd'); k.classList.toggle('full', V.crowd >= 100); k.querySelector('.bar i').style.transform = `scaleX(${V.crowd / 100})`; k.querySelector('em').textContent = V.crowd >= 100 ? _('Удар готов!') : Math.round(V.crowd) + '%';
  }
  // Клавиши закреплены за действиями и не прыгают вместе с панелью. e.code не зависит от раскладки.
  const KEYS = { back: ['←', 'ArrowLeft'], fwd: ['→', 'ArrowRight'], jump: ['↑', 'ArrowUp'], quick: ['1', 'Digit1'], normal: ['2', 'Digit2'], power: ['3', 'Digit3'], kick: ['4', 'Digit4'], guard: ['5', 'Digit5'], jav: ['6', 'Digit6'], taunt: ['7', 'Digit7'], rest: ['8', 'Digit8'], potion: ['9', 'Digit9'], fireball: ['Q', 'KeyQ'], ice: ['W', 'KeyW'], heal: ['E', 'KeyE'], bolt: ['R', 'KeyR'], ult: ['Пробел', 'Space'] };
  function why(a) { // почему действие недоступно
    const b = V.b, f = b.f[0], A = G.ACTIONS[a];
    if (f.st < b.cost(0, a)) return _('Не хватает сил: отдохните ход');
    if (A.mp && f.mp < A.mp) return _('Не хватает маны');
    if ((a === 'heal' || a === 'potion') && f.hp >= f.maxHp) return _('Вы и так целы');
    if (a === 'jav') return _(f.jav ? 'Слишком близко для броска' : 'Дротики кончились');
    if (a === 'back') return _('Дальше только стена');
    if (a === 'jump') return b.dist() > b.reach(0) + b.jumpRange(0) ? _('Слишком далеко для рывка') : _('Рывок не нужен: удар и так достанет');
    return _('Враг не на той дистанции');
  }
  function menu() {
    const b = V.b, f = b.f[0], ids = ['back', 'fwd', 'jump', 'quick', 'normal', 'power', 'kick', 'jav', 'guard', 'taunt', 'rest'].concat(f.potions ? ['potion'] : []);
    if (b.crowd >= 100) ids.unshift('ult');
    const el = $('#acts'), far = b.dist() > b.reach(0);
    // показываем только уместное для дистанции, чтобы панель не пестрела
    const list = ids.filter((a) => !(far ? ['quick', 'normal', 'power', 'kick'] : ['jump', 'fwd', 'jav']).includes(a) || b.can(0, a));
    const T = V.tut === null ? null : lesson(); V.list = T ? T.allow : list.concat(f.spells); V.goal = T && T.goal; ui.querySelectorAll('.look').forEach((x) => x.classList.remove('look')); if (T && T.look) $(T.look).classList.add('look');
    const one = (a) => {
      const A = G.ACTIONS[a], cost = b.cost(0, a), ok = b.can(0, a), h = A.base ? Math.round(b.hit(0, a)) : a === 'ult' || (A.spell && a !== 'heal') ? 100 : 0, n = a === 'jav' ? f.jav : a === 'potion' ? f.potions : 0;
      return `<button class="act ${a === 'ult' ? 'ult' : ''} ${A.spell ? 'spell' : ''} ${ok ? '' : 'off'} k-${a}" data-a="do:${a}" data-t="${a}" ${ok ? '' : 'aria-disabled="true"'}><kbd>${_(KEYS[a][0])}</kbd>${ic(a, 'ic')}<span class="an">${_(a === 'ult' ? 'Рёв толпы' : A.name)}${n ? ` ×${n}` : ''}</span><span class="af"><span class="${A.mp ? 'mana' : 'stam'}">${A.mp || cost ? ic(A.mp ? 'mp' : 'st') + (A.mp || cost) : `<small>${_('даром')}</small>`}</span>${h ? `<b class="${h >= 75 ? 'hi' : h >= 50 ? 'mid' : 'lo'}">${h}%</b>` : ''}</span></button>`;
    };
    el.innerHTML = `<div class="tip" id="tip">${tipDefault()}</div><div class="acts ${V.busy ? 'wait' : ''} ${T ? 'tut' : ''}">${T ? lessonBox(T) + T.allow.map(one).join('') : list.map(one).join('')}${f.spells.length && !T ? `<div class="spells n${f.spells.length}">${f.spells.map(one).join('')}</div>` : ''}<button class="act quit" data-a="quit" data-t="quit"><kbd>Esc</kbd>${ic('yield', 'ic')}<span class="an">${_('Сдаться')}</span></button>${TOUCH && !T ? `<button class="act help" data-a="help"><span class="ic">?</span><span class="an">${_('Что это')}</span></button>` : ''}</div>`; help = false;
    if (TOUCH) { const n = Math.max(5, Math.ceil((V.list.length + 2) / 2)), p = el.querySelector('.acts'); p.style.setProperty('--n', n); p.classList.toggle('many', n > 7); }
    el.querySelectorAll('[data-t]').forEach((x) => { const a = x.dataset.t, t = a === 'quit' ? _('Поднять палец и просить пощады. Считается поражением.') : (b.can(0, a) ? '' : why(a) + '. ') + (DESC[a] ? (a === 'potion' ? DESC[a] : _(DESC[a])) : _(G.SPELLS[a][3]) + (a === 'heal' ? '' : '. ' + _('Два раза подряд вдвое слабее'))); x.tip = t; x.onpointerenter = x.onfocus = () => $('#tip') && ($('#tip').textContent = t); x.onpointerleave = x.onblur = () => $('#tip') && V && ($('#tip').textContent = tipDefault()); });
  }
  on.help = () => { help = !help; $('.acts').classList.toggle('ask', help); $('#tip').textContent = help ? _('Нажмите на действие, и здесь появится, что оно делает') : tipDefault(); };
  // ---------- Сдача ----------
  const pause = (v, p) => { v.paused = p; if (!p) v.held.splice(0).forEach((f) => hold(v, f)); };
  on.quit = () => {
    if (!V || V.dead || V.paused || V.b.over) return; pause(V, true);
    const loss = Math.round(hero.gold * 0.15);
    ui.insertAdjacentHTML('beforeend', `<div class="veil" id="ask"><div class="panel center" role="dialog" aria-label="${_('Сдаться?')}" style="width:520px;top:330px"><h2>${_('Просить пощады?')}</h2><p>${_`Поднять палец значит проиграть бой: лекарь возьмёт ${loss} монет.`}</p><div class="row" style="justify-content:center">${btn('stay', _('Драться дальше'), 'gold')}${btn('yield', _('Сдаться'))}</div></div></div>`);
    $('#ask .btn').focus({ preventScroll: true });
  };
  on.stay = () => { const a = $('#ask'); if (a) a.remove(); for (const x of ui.children) x.inert = false; if (V) pause(V, false); };
  on.yield = () => {
    const v = V, a = $('#ask'); if (a) a.remove(); if (!v || v.dead || v.b.over) return;
    v.dead = true; v.paused = false; v.held = []; v.busy = true; v.b.over = 'lose'; v.shots = []; v.zones = null; v.slow = 1; $('#acts').innerHTML = '';
    v.act[0].rig.play([[260, 'rest'], [600, 'rest']], 'rest'); v.act[1].rig.play([], 'win'); v.act[1].mood = 'win'; v.act[1].moodT = 1e9;
    v.say = { w: 0, text: _(G.pick(ST.quit)), t: 1e9 }; G.sfx('lose'); setTimeout(() => { if (V === v) { v.say = null; finish(v, true); } }, 1700 / speed);
  };
  function tipDefault() {
    const b = V.b, i = b.intent; if (V.tut !== null) return '';
    if (b.f[1].fx.stun) return _('Враг оглушён и пропустит ход. Бейте!');
    if (b.f[1].guard) return _('Враг в стойке: пинок сломает её и оглушит');
    if (b.zones && b.zones.includes(b.f[0].pos)) return _('Уходите с отмеченных клеток!');
    if (b.has(1, 'sly')) return _('Хитрец скрывает намерения');
    if (i === 'power' && b.dist() <= b.range(1, i)) return _('Враг замахивается! Встаньте в стойку или отойдите');
    if (b.f[1].rise && b.f[1].revived) return _('Клинок пылает и обжигает даже при промахе. Спасут стойка и отход');
    return _('Над врагом видно, что он задумал. Повторять одно и то же скучно для толпы.');
  }
  on.do = (a) => { if (!V || V.busy || V.dead || V.paused || (V.tut !== null && !V.list.includes(a))) return; if (!V.b.can(0, a)) { G.sfx('deny'); return toast(why(a)); } V.busy = true; const p = $('.acts'); if (p) p.classList.add('wait'); const t = $('#tip'); if (t) t.textContent = ''; if (V.tut !== null && ((V.goal && V.goal.includes(a) && V.tut > 0) || ++V.tutAge > 7) && ((V.tutAge = 0), ++V.tut === LESSONS)) { tutOff(); toast(_('Обучение пройдено! Теперь доступны все действия')); } V.choose(a); };
  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
    const ok = e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter', esc = e.code === 'Escape', langs = $('#ask.langs');
    if (ok && document.activeElement.tagName === 'BUTTON') return; // кнопка в фокусе сработает сама
    const hit = (fn) => { e.preventDefault(); fn(); };
    if (langs) { if (esc) hit(on.stay); return; }
    if (screen === 'scene' && SC) { if (ok || e.code === 'ArrowRight') hit(on.next); else if (esc) hit(on.skip); }
    else if (screen === 'versus') { if (ok || esc) hit(on.go); }
    else if (screen === 'battle' && V) {
      if (esc) return hit(V.paused ? on.stay : on.quit); if (e.code === 'KeyX') return hit(on.speed);
      if (ok && V.tut === 2) return hit(on.lesson);
      const code = e.code.replace('Numpad', 'Digit'), a = !V.busy && !V.paused && V.list && V.list.find((k) => KEYS[k][1] === code); if (a) hit(() => { G.sfx('tap'); on.do(a); });
    } else if (esc && screen === 'create') { if ($('#ask')) hit(on.stay); } else if (esc && ['hero', 'shop', 'board', 'recap'].includes(screen)) hit($('#ask') ? on.stay : on.town);
  });

  async function run(v) {
    const b = v.b;
    v.banner = { t: _('К БОЮ!'), a: 1 }; await wait(v, 1300);
    while (!b.over && live(v)) {
      const st = b.heroStunned();
      if (st) await playEv(v, st);
      else { v.busy = false; menu(); const a = await new Promise((r) => (v.choose = r)); await playEv(v, b.act(0, a)); }
      if (!b.over && live(v)) { await wait(v, 260); await playEv(v, b.enemyTurn()); }
      if (!b.over && live(v)) await playEv(v, b.endRound());
    }
    if (!live(v)) return;
    await wait(v, 1100); if (live(v)) finish(v);
  }
  const float = (v, w, text, col, big, icon) => { v.fl.forEach((f) => { if (f.w === w) f.y -= big ? 42 : 32; }); v.fl.push({ x: v.act[w].x + (w ? 72 : -72), y: G.GROUND - 262, w, text, col, big, icon, t: 0 }); };
  function burst(v, w, col, n, o = {}) { const x = v.act[w].x; for (let i = 0; i < n; i++) v.parts.push({ x: x + G.rnd(-20, 20), y: G.GROUND - (o.y || 130) + G.rnd(-30, 30), vx: G.rnd(-0.35, 0.35) + (o.dx || 0), vy: G.rnd(-0.5, 0.05) * (o.up || 1), g: o.g === undefined ? 0.0013 : o.g, r: G.rnd(2.5, o.r || 7), col: Array.isArray(col) ? G.pick(col) : col, life: G.rnd(400, 900), t: 0, kind: o.kind || 'spark' }); }
  const dust = (v, x, n, k) => { for (let i = 0; i < n; i++) v.parts.push({ x: x + G.rnd(-46, 46) * k, y: G.GROUND + G.rnd(-4, 12), vx: G.rnd(-0.22, 0.22) * k, vy: G.rnd(-0.2, -0.02) * k, g: 0.0003, r: G.rnd(5, 10) * k, col: '#d9b27f', life: G.rnd(420, 800), t: 0, kind: 'dust' }); };
  // Броня на виду: на половине мнётся, на нуле шлем, кираса и маника слетают на песок и лежат до конца боя
  const wreckOf = (v, w) => { const s = v.snap[w], m = v.b.f[w].maxAr; return !m || s.ar > m / 2 ? 0 : s.ar > 0 ? 1 : 2; };
  const PLATE = ['#c9ced6', '#8f97a6', '#d8a848', '#a8703a'];
  function breakArmor(v) {
    for (const w of [0, 1]) {
      const A = v.act[w], k = wreckOf(v, w), was = A.wreck; A.wreck = k; if (k <= was) continue;
      burst(v, w, PLATE, k > 1 ? 22 : 9, { kind: 'shard', r: 8, up: 1.3 }); G.sfx('clang'); if (k < 2) continue;
      v.shake = Math.max(v.shake, 12); float(v, w, _('Броня разбита!'), '#dbe7ef');
      G.loses(v.b.f[w]).forEach((slot, i) => { const cv = G.gearSprite(v.b.f[w], slot); if (cv) v.litter.push({ cv, w, x: A.x, y: G.GROUND - { head: 222, body: 140, arms: 130 }[slot], vx: -A.dir * [0.2, 0.09, 0.3][i] + G.rnd(-0.03, 0.03), vy: [-0.5, -0.16, -0.36][i], a: 0, va: -A.dir * [0.009, 0.005, 0.012][i], dir: A.dir, end: { head: 0.35, body: 1.5, arms: 1.35 }[slot], fl: G.GROUND + [6, -2, 16][i], low: { head: 24, body: 20, arms: 9 }[slot] }); });
    }
  }
  function drawLitter(v, dt) {
    for (const p of v.litter) {
      if (!p.done) {
        p.vy += 0.0016 * dt; p.x = G.clamp(p.x + p.vx * dt, 40, 1240); p.y += p.vy * dt; p.a += p.va * dt;
        if (p.y > p.fl - p.low) { p.y = p.fl - p.low; if (p.vy > 0.25) { p.vy *= -0.32; p.vx *= 0.5; p.va *= 0.6; dust(v, p.x, 5, 0.7); G.sfx('clang'); } else p.done = 1; }
      } else p.a += (Math.round((p.a + p.dir * p.end) / (Math.PI * 2)) * Math.PI * 2 - p.dir * p.end - p.a) * Math.min(1, dt * 0.012);
      c.save(); if (p.y > p.fl - 60) { c.globalAlpha = 0.35; c.fillStyle = '#1c1030'; c.beginPath(); c.ellipse(p.x, p.fl, p.low * 1.5, 6, 0, 0, 7); c.fill(); c.globalAlpha = 1; } c.translate(p.x, p.y); c.rotate(p.a); c.scale(p.dir, 1); c.drawImage(p.cv, -90, -90, 180, 180); c.restore();
    }
  }
  const SRC = { burn: ['#ff9a3a', 'fireball'], poison: ['#9be34a', 'poison'], bleed: ['#ff5a5a', 'bleed'], edge: ['#fff', ''], zone: ['#ffb04a', ''], thorns: ['#e0c080', 'thorns'] };
  const tween = (v, w, x, ms, walk) => new Promise((r) => { v.act[w].tw = { a: v.act[w].x, b: x, t: 0, d: ms, walk, r: () => live(v) && r() }; });

  async function playEv(v, evs) {
    for (const e of evs) {
      if (!live(v)) return;
      const A = v.act[e.w], O = v.act[1 - e.w]; let sync = true;
      const done = () => { v.snap = e.snap; v.crowd = e.crowdNow; hudSync(); breakArmor(v); G.crowdNoise(0.02 + v.crowd * 0.0008); G.crowdLevel(v.crowd / 100); e.snap.forEach((s, i) => { const B = v.act[i]; if (B.rig.base !== 'ko') B.rig.base = s.guard ? 'guard' : s.fx.includes('stun') ? 'stun' : 'idle'; }); };
      switch (e.t) {
        case 'move': if (e.jump) { A.rig.play([[170, 'jump'], [230, 'jump']]); G.sfx('swing'); await tween(v, e.w, G.cellX(e.to), 380); } else { G.sfx('step'); await tween(v, e.w, G.cellX(e.to), 130 + 130 * Math.abs(e.to - e.from), e.back ? -1 : 1); } break;
        case 'attack': {
          const wt = v.b.f[e.w].weapon.type, K = e.a !== 'jav' && G.strike(wt, e.a);
          if (e.a !== 'jav') { A.rig.play(K.keys); A.mood = 'yell'; await wait(v, K.at + 20); G.sfx('swing'); if (e.a !== 'kick') { A.trail = 170; A.trailA = e.a; } await wait(v, 70); if (wt === 'mace' && e.a !== 'quick' && e.a !== 'kick') { const hard = e.a !== 'normal'; dust(v, A.x + A.dir * 120, hard ? 26 : 10, hard ? 1.5 : 1); v.shake = Math.max(v.shake, hard ? 15 : 5); if (hard) G.sfx('boom'); } else if (wt === 'axe' && (e.a === 'power' || e.a === 'ult')) dust(v, A.x, 14, 1); else if (wt === 'spear' && e.a !== 'quick' && e.a !== 'kick') dust(v, A.x - A.dir * 20, 7, 0.8); }
          if (e.res === 'block') { G.sfx('clang'); burst(v, 1 - e.w, ['#fff', '#ffe08a'], 14, { dx: A.dir * 0.1 }); } else if (e.res === 'miss') O.rig.play([[120, 'hit']]);
          sync = false; break;
        }
        case 'dmg': {
          const n = e.hp + e.ar, s = SRC[e.src]; A.flash = 130; A.mood = 'hurt'; A.moodT = 420;
          if (e.src === 'hit' || !s) { if (!e.snap[e.w].guard) A.rig.play([[80, 'hit'], [170, 'hit']]); G.sfx(e.crit ? 'crit' : e.ar > e.hp ? 'clang' : 'hit'); if (e.hp) { const ax = v.b.f[1 - e.w].weapon.type === 'axe' ? 1.7 : 1; burst(v, e.w, ['#c4262b', '#8e1219'], Math.min(26, 6 + e.hp / 4) * ax, { kind: 'blood', dx: -A.dir * 0.2 * ax }); } if (e.ar) burst(v, e.w, ['#e6edf2', '#ffd98a'], 8); v.shake = e.crit ? 16 : 6; }
          else { burst(v, e.w, s[0], 12, { kind: { burn: 'fire', poison: 'poison', bleed: 'blood' }[e.src] }); G.sfx(e.src === 'edge' || e.src === 'zone' ? 'boom' : 'hit'); if (e.src === 'edge') v.shake = 14; }
          float(v, e.w, '−' + n + (e.crit ? ' ' + _('КРИТ!') : ''), s ? s[0] : e.crit ? '#ffd23c' : e.ar > e.hp ? '#dbe7ef' : '#ff6a5a', e.crit, s && s[1]); done(); if (v.enemy.champ && e.w && !v.half && e.snap[1].hp > 0 && e.snap[1].hp < v.b.f[1].maxHp / 2) { v.half = true; v.say = { w: 1, text: _(ST.cities[v.ci].half), t: 1900 }; } await wait(v, e.crit ? 420 : 280); break;
        }
        case 'knock': A.rig.play(e.pull ? [[80, 'drag'], [200, 'drag']] : [[80, 'hit'], [200, 'hit']]); burst(v, e.w, '#d9b27f', 10, { kind: 'dust', y: 8, up: 0.4 }); await tween(v, e.w, G.cellX(e.to), 90 + 70 * Math.abs(e.to - e.from)); break;
        case 'text': float(v, e.w, _(e.text), e.col, e.big); if (e.rise) { burst(v, e.w, ['#ff9a3a', '#ffd23c'], 40, { kind: 'fire', g: -0.0005, r: 9 }); G.sfx('boom'); v.shake = 14; } if (e.big) G.sfx('cheer'); await wait(v, e.big ? 330 : 160); break;
        case 'heal': float(v, e.w, '+' + e.n, '#8cf06a'); burst(v, e.w, ['#8cf06a', '#eaffd0'], 16, { kind: 'heal', g: -0.0004 }); G.sfx('heal'); done(); await wait(v, 260); break;
        case 'guard': A.rig.base = 'guard'; G.sfx('clang'); await wait(v, 260); break;
        case 'rest': A.rig.play([[250, 'rest'], [450, 'rest']]); float(v, e.w, _('Передышка'), '#b8f08a'); await wait(v, 600); break;
        case 'taunt': A.rig.play([[200, 'taunt'], [700, 'taunt']]); A.mood = 'yell'; A.moodT = 1200; v.say = { w: e.w, text: _(e.w && v.enemy.champ ? G.pick(ST.cities[v.ci].taunts) : e.text), t: 1500 }; G.sfx('cheer'); await wait(v, 950); break;
        case 'potion': A.rig.play([[200, 'drink'], [350, 'drink']]); await wait(v, 480); break;
        case 'cast': {
          A.rig.play([[200, 'castUp'], [120, 'cast'], [260, 'cast']]); burst(v, e.w, { fireball: '#ff9a3a', ice: '#9fe8ff', bolt: '#fff27a', heal: '#8cf06a' }[e.a], 16, { kind: { fireball: 'fire', ice: 'frost', heal: 'heal' }[e.a], g: -0.0003 }); G.sfx('magic'); await wait(v, 320);
          if (e.a === 'bolt') { v.bolt = { x: O.x, t: 320 }; G.sfx('boom'); v.shake = 12; } else if (e.a !== 'heal') await new Promise((r) => v.shots.push({ k: e.a, a: A.x + A.dir * 60, b: O.x, t: 0, d: 260, r: () => live(v) && r() })); break;
        }
        case 'shoot': A.rig.play([[180, 'wind'], [90, 'chop'], [120, 'chop']]); await wait(v, 230); G.sfx('swing'); await new Promise((r) => v.shots.push({ k: 'jav', dir: A.dir, a: A.x + A.dir * 50, b: O.x, t: 0, d: 240, r: () => live(v) && r() })); break;
        case 'stun': float(v, e.w, _('Пропускает ход'), '#ffd23c'); A.rig.play([[100, 'stun'], [500, 'stun']]); await wait(v, 550); break;
        case 'ult': v.banner = { t: _('РЁВ ТОЛПЫ!'), a: 1 }; G.sfx('cheer'); G.sfx('horn'); burst(v, e.w, ['#ffd23c', '#ff8a1f', '#fff'], 40, { kind: 'gold', g: -0.0005, r: 9 }); await wait(v, 500); break;
        case 'gift': v.banner = { t: _(e.text), a: 1, sm: true }; G.sfx('cheer'); await wait(v, 700); break;
        case 'warn': v.zones = e.cells; float(v, 0, _`${_(G.CITIES[v.ci].zone)} скоро ударит!`, G.CITIES[v.ci].zoneCol); await wait(v, 300); break;
        case 'zone': v.zones = null; G.sfx('boom'); v.shake = 14; for (const k of e.cells) for (let i = 0; i < 26; i++) v.parts.push({ x: G.cellX(k) + G.rnd(-40, 40), y: G.GROUND, vx: G.rnd(-0.08, 0.08), vy: G.rnd(-0.95, -0.3), g: 0.0012, r: G.rnd(5, 14), col: G.pick([G.CITIES[v.ci].zoneCol, '#fff3b0']), kind: v.ci === 3 ? 'poison' : 'fire', life: 900, t: 0 }); await wait(v, 350); break;
        case 'ko': A.rig.play([[120, 'hit'], [380, 'ko']], 'ko'); O.rig.base = 'win'; A.mood = 'hurt'; A.moodT = 1e9; O.mood = 'win'; O.moodT = 1e9; v.slow = 0.4; v.shake = 18; G.sfx('boom'); G.sfx('cheer'); done(); await wait(v, 900); v.slow = 1; continue;
      }
      if (e.t !== 'knock' && e.t !== 'move' && sync) done();
      if (A && !A.moodT) A.mood = null;
    }
    const s = v.b.f; v.snap = s.map((f) => ({ hp: f.hp, ar: f.ar, st: f.st, mp: f.mp, pos: f.pos, guard: f.guard, fx: Object.keys(f.fx), left: G.fxLeft(f) })); v.crowd = v.b.crowd; hudSync();
  }

  // ---------- Итоги ----------
  let after;
  const said = (t, x = _(t)) => (x[0] === '(' ? x.slice(1, -1) : quo(nb(x))); // у немой Эхиды вместо слов жест
  const heal = () => { const H = ST.heal; return hero.story.ending === 'free' ? G.pick(H.free) : H.first[hero.losses - 1] || G.pick(H.more); };
  function finish(v, quit) {
    G.music(null); delete hero.board; delete hero.tut; hero.potions = v.b.f[0].potions; $('#acts').innerHTML = ''; const Q = v.enemy.champ && ST.cities[v.ci], quote = (t, who) => (t ? `<p class="quote">${said(t)}<small>${gl(who || v.enemy.name)}</small></p>` : '');
    if (v.b.over === 'win') {
      G.sfx('win'); const a = G.rewards(hero, v.enemy, v.b.crowd, true), b = G.rewards(hero, v.enemy, v.b.crowd, false); after = { v, r: [a, b] };
      const card = (i, n, icon, t, r) => `<button class="card verdict v${i}" data-a="mercy:${i}"><div class="relic">${ic(icon)}</div><h3>${n}</h3>${t}<br><span class="pr">${gold(r.gold)} ${exp(r.xp)}</span></button>`;
      v.end = () => ui.insertAdjacentHTML('beforeend', `<div class="veil soft"><div class="panel center result win" style="width:660px;top:345px"><h2>${_('Победа')}</h2>${quote(Q ? Q.win : v.enemy.lose)}<p>${_('Соперник лежит и ждёт. Толпа тоже ждёт. Что покажете?')}</p><div class="cards" style="grid-template-columns:1fr 1fr">${card(0, _('Пощадить'), 'mercy', _('Помочь встать. Больше опыта'), a)}${card(1, _('Обобрать'), 'loot', _('Забрать всё до сандалий. Больше монет'), b)}</div></div></div>`);
      v.end(); save();
    } else {
      G.sfx('lose'); const { fee: loss, pay: wage, xp } = G.defeat(hero, v.enemy, quit); hero.gold += wage - loss; hero.losses++; const up = G.addXp(hero, xp), med = heal(); save();
      v.end = () => ui.insertAdjacentHTML('beforeend', `<div class="veil soft"><div class="panel center result lose" style="width:560px;top:345px"><h2>${_(quit ? 'Пощада' : 'Поражение')}</h2>${quote(Q && Q.lose)}${quit ? `<p>${_(ST.quitText)}</p>` : quote(med, ST.cast.m.name)}<div class="toll"><span class="num gold">${ic('coin')}−${loss}</span>${wage ? `<span class="num gold" title="${_('Плата за честный бой')}">${ic('coin')}+${wage}</span>` : ''}<span class="num">${ic('xp')}+${xp}</span></div>${up ? `<p><b>${_('Новый уровень!')}</b></p>` : ''}${advice()}${btn(up ? 'hero' : 'town', _(up ? 'Раздать очки' : 'В город'), 'gold')}</div></div>`); v.end();
    }
  }
  on.mercy = (i) => {
    if (!after) return; const { v, r } = after, w = r[+i], ci = v.ci, st = hero.story, good = +i === 0; after = null; st[good ? 'm' : 'g'] = (st[good ? 'm' : 'g'] || 0) + 1; if (v.enemy.champ) st['m' + ci] = good ? 1 : 0; hero.gold += w.gold; hero.totalWins++; G.sfx('coin'); const from = hero.level; G.addXp(hero, w.xp); hero.recap = { gold: w.gold, xp: w.xp, from };
    const got = v.enemy.champ || v.enemy.semi ? G.unlock(hero, ci, v.enemy.champ ? 'champ' : 'semi') : [];
    if (v.enemy.semi) { hero.wins = G.WINS_NEEDED; save(); return spoil(got, home); }
    if (!v.enemy.champ) { hero.wins++; save(); return home(); }
    const last = !hero.champion && hero.city === 5; hero.wins = 0;
    if (hero.champion || last) { hero.city = Math.floor(Math.random() * 6); hero.champion = true; } else hero.city++;
    hero.pend = { ci, last, got }; save(); afterWin(); // pend: если закрыть вкладку до выбора реликвии, продолжим с этого места
  };
  // Итог победы. Рядовой бой: короткая строка поверх города. Отдельное окно только тогда, когда с новым уровнем в лавках что-то открылось
  function news(from, to) {
    const l = [], add = (lvl, icon, name, text, act, place) => lvl > from && lvl <= to && l.push({ icon, name, text, act, place });
    for (let t = 2; t <= 7; t++) add(G.reqLevel(t), 'ar', _`Броня: ${_(G.SLOTS.head[2][t]).toLowerCase()} и вещи под стать`, _`Новая ступень для всех пяти частей: до +${G.arOn(hero, G.armorVal('body', t) - G.armorVal('body', t - 1))} брони за вещь`, `goto:armor:body:${t}`, _('К броннику'));
    for (const s in G.SETS) if (!G.SETS[s].far) add(G.SETS[s].lvl || 1, 'guard', _`Доспехи школы «${_(G.SETS[s].name)}»`, _`Каждая вещь: ${_(G.SETS[s].note)}`, `goto:armor:${G.setParts(s)[0]}:${s}:${G.garbTier(hero, s, G.setParts(s)[0])}`, _('К набору'));
    for (const k in G.SPELLS) if (!hero.spells.includes(k)) add(G.SPELLS[k][4], k, _(G.SPELLS[k][0]), _(G.SPELLS[k][3]), 'goto:magic', _('К алхимику'));
    const tr = hero.trophies.filter((id) => G.TROPHIES[id].slot !== 'weapon' && !hero.bought.includes(id)); for (const id of tr) add(G.reqLevel(G.TROPHIES[id].tier), 'crown', _`Трофей: ${_(G.TROPHIES[id].name)}`, _(G.TROPHIES[id].note), 'goto:armor:tr', _('К трофеям'));
    return l;
  }
  const points = (n) => _('{0} {0|очко|очка|очков}', n);
  function home() {
    const r = hero.recap, up = r ? hero.level - r.from : 0; delete hero.recap; save(); if (!r) return hero.points ? on.hero() : town();
    const list = () => (up ? news(r.from, hero.level) : []), sum = _`+${r.gold} монет, +${r.xp} опыта`;
    if (!list().length) { up ? on.hero() : town(); return toast(up ? _`Новый уровень: ${hero.level}! ${sum}` : _`Победа: ${sum}`); }
    V = null; preview = null; SC = null; G.sfx('heal');
    (again = () => show('recap', `<div class="panel center" style="width:720px"><h2>${_`Новый уровень: ${hero.level}`}</h2><div class="toll">${gold('+' + r.gold)}${exp('+' + r.xp)}<span class="num">+${points(up * 4)}</span></div>
      <h3>${_('Теперь можно купить')}</h3><div class="news">${list().map((x) => `<div>${ic(x.icon)}<span><b>${x.name}</b><small>${x.text}</small></span>${btn(x.act, x.place, 'sm alt')}</div>`).join('')}</div>
      <div class="row" style="justify-content:center">${hero.points ? btn('hero', _('Раздать очки'), 'gold') : ''}${btn('town', _('В город'), hero.points ? '' : 'gold')}</div></div>`))();
  }
  // Сразу к нужной полке: goto:лавка:вкладка:ступень или goto:лавка:вкладка:набор:ступень
  on.goto = (kind, t = '', ...id) => { shopKind = kind; openTab(t); if (id.length) pageNo = pageAt(shelf().indexOf(id.join(':'))); shop(); };
  // После чемпиона: разговор, в Столице выбор концовки, потом реликвия
  function afterWin() {
    const { ci, last, got } = hero.pend, Q = ST.cities[ci]; V = null; preview = null;
    if (!hero.story['w' + ci]) return scene(Q.after, () => { once('w' + ci); afterWin(); }, { bg: 'a' + ci, foe: G.makeChampion(ci), down: true });
    if (ci === 5 && !hero.story.ending) return choice();
    if (got && got.length) return spoil(got, () => { hero.pend.got = null; save(); afterWin(); });
    relics(last);
  }
  // Карточка открытых трофеев
  let spoilDone;
  function spoil(ids, done) {
    if (!ids.length) return done(); V = null; preview = null; SC = null; spoilDone = done; G.sfx('horn');
    (again = () => { show('spoil', `<div class="panel center" style="width:${ids.length > 1 ? 640 : 420}px"><h2>${_(ids.length > 1 ? 'Трофеи открыты' : 'Трофей открыт')}</h2><p>${_('Снаряжение побеждённого выставлено в лавке на вкладке «Трофеи».')}</p><div class="cards" style="grid-template-columns:repeat(${ids.length},1fr)">${ids.map((id) => { const t = G.TROPHIES[id]; return `<div class="card poster"><canvas width="180" height="150" data-tr="${id}"></canvas><h3>${_(t.name)}</h3>${t.slot === 'weapon' ? `${_('Оружейник')}<br>${reqText(t)}` : _`Бронник, уровень ${G.reqLevel(t.tier)}`}<br><small class="fxn">${_(t.note)}</small></div>`; }).join('')}</div><div style="margin-top:12px">${btn('spoil', _('Дальше'), 'gold')}</div></div>`);
    ui.querySelectorAll('[data-tr]').forEach((e) => { const t = G.TROPHIES[e.dataset.tr]; t.slot === 'weapon' ? G.iconWeapon(e, TW(e.dataset.tr)) : G.iconArmor(e, t.slot, e.dataset.tr); }); })();
  }
  on.spoil = () => { const d = spoilDone; spoilDone = null; d && d(); };
  function choice() {
    const C = ST.choice, one = (k, icon) => `<button class="fate ${k}" data-a="fate:${k}">${ic(icon)}<h2>${_(C[k][0])}</h2><p>${_(C[k][1])}</p></button>`; SC = { o: { bg: 'abyss' }, who: 'a', t: 0, rigs: [new G.Rig(), new G.Rig()] };
    show('choice', `<div class="choice"><h1>${_(C.title)}</h1><p>${_(C[ST.kind(hero.story) ? 'kind' : 'hard'])}</p><div class="fates">${one('throne', 'crown')}${one('free', 'rudis')}</div></div>`);
  }
  on.fate = (k) => {
    if (hero.story.ending) return; const E = ST.endings[k]; hero.story.ending = k;
    if (k === 'throne') Object.assign(hero.look, { form: 'human', corrupt: 0.55 }); // рога поверх человека, без хвоста и когтей; только облик, на правила не влияет
    save(); G.sfx('boom'); G.sfx('horn'); scene(E.lines, () => afterWin(), { bg: k === 'throne' ? 'abyss' : 'a5', head: [E.title, ''], ending: k });
  };
  function relics(last) {
    const free = G.relicOffer(hero); V = null; preview = null; SC = null;
    if (!free.length) { delete hero.pend; return home(); }
    (again = () => show('relic', `<div class="panel center" style="width:960px"><h2>${_(last ? 'Песок Империи ваш!' : 'Чемпион повержен!')}</h2><p>${last ? _('Теперь города зовут вас наперебой, а чемпионы растут вместе с вами.') : _`Дорога ведёт дальше: ${_(G.CITIES[hero.city].name)}.`} ${_('Распорядитель выносит награду: выберите реликвию.')}</p><div class="cards" style="grid-template-columns:repeat(${free.length},1fr)">${free.map((k) => `<button class="card" data-a="relic:${k}">${G.suits(hero).includes(k) ? `<i class="mark">${_('Подходит вам')}</i>` : ''}<canvas width="150" height="150" data-r="${k}"></canvas><h3>${_(G.RELICS[k][0])}</h3>${_(G.RELICS[k][2])}</button>`).join('')}</div></div>`))();
  }
  on.relic = (k) => { hero.relics.push(k); delete hero.pend; save(); home(); };

  // ---------- Отрисовка ----------
  // Части бойцов печём заранее, пока ничего не движется: в городе, на выходе чемпиона, перед первым ходом и пока игрок думает
  const wc = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); wc.canvas.width = wc.canvas.height = 1;
  const heat = (f, w, n) => { const m = c.getTransform(); wc.canvas.qk = cv.qk; wc.setTransform(m.a, 0, 0, m.d, 0, 0); return G.warmFighter(wc, G.bare(f), { dir: w ? -1 : 1, scale: 1.02, wreck: V && V.act[w].wreck || 0 }, n); };
  function drawBattle(dt) {
    const v = V; dt *= v.paused ? 0 : v.slow * speed;
    const rest = !v.act.some((A) => A.rig.q.length || A.tw || A.flash > 0) && !v.shots.length && !v.parts.length && !v.litter.some((p) => !p.done); if (rest) heat(v.b.f[1], 1, 1) && heat(v.b.f[0], 0, 1);
    c.save();
    if (v.shake > 0.5) { c.translate(G.rnd(-v.shake, v.shake), G.rnd(-v.shake, v.shake) * 0.6); v.shake *= Math.pow(0.992, dt); }
    G.drawArena(c, v.ci, time, v.crowd);
    if (v.zones) for (const k of v.zones) G.drawZoneMark(c, G.cellX(k), G.CITIES[v.ci], time);
    drawLitter(v, dt);
    const gap = Math.max(0, 156 - Math.abs(v.act[0].x - v.act[1].x)) / 2; // вблизи раздвигаем фигуры, чтобы не слипались
    for (const w of [1, 0]) {
      const A = v.act[w], f = v.b.f[w]; A.rig.update(dt, time);
      if (A.moodT) { A.moodT = Math.max(0, A.moodT - dt); if (!A.moodT) A.mood = null; }
      if (A.tw) { const t = A.tw; t.t += dt; const k = Math.min(1, t.t / t.d); A.x = G.lerp(t.a, t.b, k); A.walk = t.walk ? (A.walk || 0.01) + dt * 0.013 * t.walk : 0; if (k >= 1) { A.tw = null; A.walk = 0; t.r(); } }
      if (A.trail > 0) { A.trail -= dt; G.drawTrail(c, A.x - A.dir * gap, A.dir, A.trail / 170, f.weapon, A.trailA); }
      if (A.flash > 0) { A.flash -= dt; c.filter = 'brightness(1.9)'; }
      G.drawFighter(c, f, A.rig.p, { x: A.x - A.dir * gap, y: G.GROUND + (w ? 0 : 10), dir: A.dir, time: time + w * 700, breath: A.rig.breath, walk: A.walk, mood: A.mood, wreck: A.wreck || 0, scale: 1.02, bake: rest ? 1 : 0 });
      c.filter = 'none';
      if (v.snap[w].fx.includes('burn') && Math.random() < 0.4) burst(v, w, ['#ff9a3a', '#ffd75a'], 1, { kind: 'fire', g: -0.0008 });
      if (v.snap[w].fx.includes('stun') && !v.b.over) G.drawStun(c, A.x - A.dir * gap, G.GROUND - 262, time);
    }
    v.parts = v.parts.filter((p) => { p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y > G.GROUND + 16) { p.y = G.GROUND + 16; p.vx = p.vy = 0; } G.drawParticle(c, p); return p.t < p.life; }); c.globalAlpha = 1;
    v.shots = v.shots.filter((s) => {
      s.t += dt; const k = Math.min(1, s.t / s.d), x = G.lerp(s.a, s.b, k), y = G.GROUND - 150 - Math.sin(k * Math.PI) * 26;
      G.drawShot(c, s.k, x, y, s.b > s.a ? 1 : -1, time);
      if (s.k !== 'jav') v.parts.push({ x, y, vx: G.rnd(-0.1, 0.1), vy: G.rnd(-0.1, 0.1), g: 0, r: 9, col: s.k === 'ice' ? '#9fe8ff' : '#ff8a2a', kind: s.k === 'ice' ? 'frost' : 'fire', life: 260, t: 0 });
      if (k >= 1) { s.r(); return false; } return true;
    });
    if (v.bolt) { v.bolt.t -= dt; G.drawBolt(c, v.bolt.x, v.bolt.t / 320); if (v.bolt.t <= 0) v.bolt = null; }
    c.restore();
    c.textAlign = 'center'; c.lineJoin = 'round'; c.strokeStyle = '#1a0d14';
    v.fl = v.fl.filter((f) => { f.t += dt; const k = f.t / 1300; c.globalAlpha = Math.min(1, 2.4 * (1 - k)); c.font = `bold ${f.big ? 36 : 27}px ${DISP}`; c.lineWidth = 7; const x = G.clamp(f.x, 150, 1130), y = f.y - k * 46; c.strokeText(f.text, x, y); c.fillStyle = f.col; c.fillText(f.text, x, y); if (f.icon) drawIc(f.icon, f.col, x - c.measureText(f.text).width / 2 - 20, y - 10, 28); return k < 1; }); c.globalAlpha = 1;
    // реплика: светлый пергамент; намерение врага: тёмная бирка с иконкой
    const bubble = (x, y, text, icon, dark, warn) => {
      c.font = `bold 19px ${DISP}`; const w = c.measureText(text).width + (icon ? 66 : 34), tx = x; x = G.clamp(x, w / 2 + 8, 1272 - w / 2); const l = x - w / 2, t = y - 28;
      c.beginPath(); c.moveTo(l + 9, t); c.lineTo(l + w - 7, t + 2); c.lineTo(l + w, t + 11); c.lineTo(l + w - 3, t + 36); c.lineTo(l + w - 12, t + 42); c.lineTo(tx + 11, t + 41); c.lineTo(tx, t + 54); c.lineTo(tx - 9, t + 41); c.lineTo(l + 7, t + 42); c.lineTo(l, t + 32); c.lineTo(l + 2, t + 8); c.closePath();
      c.fillStyle = dark ? (warn ? '#7d1420' : '#2a2230') : '#efdcb0'; c.lineWidth = 5; c.strokeStyle = '#160b12'; c.stroke(); c.fill(); c.lineWidth = 1.5; c.strokeStyle = dark ? (warn ? '#ff9a5a' : '#8d7f95') : '#9a733c'; c.stroke();
      c.fillStyle = dark ? '#ffe9bd' : '#2a1410'; c.fillText(text, x + (icon ? 15 : 0), y); if (icon) drawIc(icon, '#ffe9bd', l + 26, y - 7, 27);
    };
    if (v.say) { v.say.t -= dt; bubble(v.act[v.say.w].x, 222, v.say.text); if (v.say.t <= 0) v.say = null; }
    else if (!v.busy && !v.b.over) { const b = v.b, i = b.intent, hide = b.has(1, 'sly'), st = b.f[1].fx.stun, d = b.dist() <= b.range(1, i); bubble(v.act[1].x, 222, st ? _('Оглушён') : hide ? _('Что-то задумал') : `${_(G.ACTIONS[i].name)}${i === 'power' && d ? '!' : ''}`, st ? 'stun' : hide ? 'eye' : i, true, !st && !hide && i === 'power' && d); }
    if (v.tut === 2 && !v.busy) { const x = v.act[1].x, y = 186 + Math.sin(time / 170) * 5; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 17, y - 24); c.lineTo(x - 7, y - 24); c.lineTo(x - 7, y - 48); c.lineTo(x + 7, y - 48); c.lineTo(x + 7, y - 24); c.lineTo(x + 17, y - 24); c.closePath(); c.lineWidth = 7; c.strokeStyle = '#1a0d14'; c.stroke(); c.fillStyle = '#ffcf5a'; c.fill(); } // учебный бой: стрелка на намерение врага
    if (v.banner) { const k = v.banner; k.a -= dt / 1500; c.globalAlpha = Math.max(0, Math.min(1, k.a * 2.5)); c.font = `bold ${k.sm ? 30 : k.t.length > 16 ? 54 : 74}px ${DISP}`; c.strokeStyle = '#1a0d14'; c.lineWidth = k.sm ? 8 : 14; const by = k.sm ? 146 : 230; c.strokeText(k.t, 640, by); c.fillStyle = '#ffcf5a'; c.fillText(k.t, 640, by); c.globalAlpha = 1; if (k.a <= 0) v.banner = null; }
  }
  // Фоны сцен запекаются один раз: в кадре только drawImage
  const bgs = new Map();
  function backdrop(key) {
    if (bgs.has(key)) return bgs.get(key);
    if (bgs.size > 2) bgs.delete(bgs.keys().next().value);
    const k = document.createElement('canvas'); k.width = 1280; k.height = 720; const x = k.getContext('2d'), grad = (g, ...st) => { st.forEach(([p, q]) => g.addColorStop(p, q)); x.fillStyle = g; x.fillRect(0, 0, 1280, 720); };
    if (key === 'abyss') {
      x.fillStyle = '#0c0711'; x.fillRect(0, 0, 1280, 720); grad(x.createRadialGradient(640, 760, 20, 640, 760, 760), [0, '#ff6a22'], [0.16, '#c0231f'], [0.45, '#4a0f2c'], [1, 'rgba(20,8,26,0)']);
      // подземелье под ареной: кладка, арки с решётками, столбы, цепи
      const r = G.D.seeded(91), arch = (ax, ay, w, h) => { x.beginPath(); x.moveTo(ax - w, ay); x.lineTo(ax - w, ay - h); x.arc(ax, ay - h, w, Math.PI, 0); x.lineTo(ax + w, ay); x.closePath(); };
      for (let row = 0; row < 15; row++) for (let i = -1; i < 15; i++) { const bx = i * 96 + (row % 2) * 48, by = row * 40; x.fillStyle = `rgba(${70 + r() * 34},${26 + r() * 14},${44 + r() * 14},${0.3 + r() * 0.25})`; x.fillRect(bx + 2, by + 2, 92, 36); }
      for (const [ax, w, h] of [[150, 104, 210], [640, 236, 200], [1130, 104, 210]]) {
        arch(ax, 566, w + 26, h); x.fillStyle = '#241020'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#0a0509'; x.stroke();
        for (let q = 0; q <= 10; q++) { const t = Math.PI + q / 10 * Math.PI; x.lineWidth = 3; x.beginPath(); x.moveTo(ax + Math.cos(t) * w, 566 - h + Math.sin(t) * w); x.lineTo(ax + Math.cos(t) * (w + 26), 566 - h + Math.sin(t) * (w + 26)); x.stroke(); }
        arch(ax, 566, w, h); const g = x.createLinearGradient(0, 560 - h - w, 0, 566); g.addColorStop(0, '#13060f'); g.addColorStop(0.55, '#5c1224'); g.addColorStop(1, '#ff6a22'); x.fillStyle = g; x.fill();
        if (w < 200) { x.save(); arch(ax, 566, w, h); x.clip(); x.strokeStyle = '#0c060b'; x.lineWidth = 9; x.beginPath(); for (let v = -w; v <= w; v += 34) { x.moveTo(ax + v, 200); x.lineTo(ax + v, 566); } for (let v = 270; v < 566; v += 50) { x.moveTo(ax - w, v); x.lineTo(ax + w, v); } x.stroke(); x.restore(); }
      }
      for (const px of [330, 950]) { x.fillStyle = '#1b0c18'; x.fillRect(px - 32, 0, 64, 566); x.fillStyle = 'rgba(255,120,60,.16)'; x.fillRect(px + (px < 640 ? 24 : -32), 0, 8, 566); x.fillStyle = '#2b1424'; x.fillRect(px - 44, 60, 88, 26); x.fillRect(px - 44, 530, 88, 36); }
      x.fillStyle = '#1a0a12'; x.fillRect(0, 566, 1280, 154); grad(x.createRadialGradient(640, 600, 20, 640, 600, 560), [0, 'rgba(255,110,40,.42)'], [0.4, 'rgba(150,24,34,.2)'], [1, 'rgba(8,3,10,.55)']);
      x.strokeStyle = '#08040c'; for (const cx of [60, 250, 1030, 1220]) for (let q = 0; q < 6 + r() * 4; q++) { x.lineWidth = 6; x.beginPath(); x.ellipse(cx, q * 21, q % 2 ? 3 : 8, 13, 0, 0, 7); x.stroke(); }
    } else {
      const ci = +key[1]; x.save(); key[0] === 't' ? G.drawTown(x, ci, 0) : G.drawArena(x, ci, 0, 60); x.restore();
      x.fillStyle = 'rgba(28,12,38,.5)'; x.fillRect(0, 0, 1280, 720);
      grad(x.createLinearGradient(0, 0, 0, 720), [0, 'rgba(14,6,20,.72)'], [0.4, 'rgba(14,6,20,.05)'], [0.75, 'rgba(60,10,26,.25)'], [1, 'rgba(12,5,14,.92)']);
      if (key[2] === 'm') { grad(x.createRadialGradient(960, 330, 40, 960, 330, 560), [0, 'rgba(255,96,32,.5)'], [0.5, 'rgba(160,20,40,.32)'], [1, 'rgba(10,4,14,0)']); grad(x.createLinearGradient(0, 0, 760, 0), [0, 'rgba(12,5,16,.93)'], [0.6, 'rgba(12,5,16,.62)'], [1, 'rgba(12,5,16,0)']); }
    }
    bgs.set(key, k); return k;
  }
  const emb = Array.from({ length: 46 }, () => ({ x: Math.random() * 1280, y: Math.random() * 720, v: G.rnd(0.02, 0.09), r: G.rnd(1, 3.4), p: Math.random() * 7 }));
  function embers(dt) { c.save(); c.globalCompositeOperation = 'lighter'; for (const e of emb) { e.y -= e.v * dt; e.x += Math.sin(time / 700 + e.p) * 0.02 * dt; if (e.y < -8) { e.y = 728; e.x = Math.random() * 1280; } c.globalAlpha = Math.min(1, e.y / 420) * (0.5 + 0.5 * Math.sin(time / 160 + e.p)); c.fillStyle = e.r > 2.4 ? '#ff7a2a' : '#ffc46a'; c.beginPath(); c.arc(e.x, e.y, e.r, 0, 7); c.fill(); } c.restore(); }
  // Бездна: голос из пылающего гладиаторского шлема. Шлем запечён, живут только огонь и решётка.
  let helm;
  const holes = [[-54, 52, 37], [54, 52, 37]];
  function bakeHelm() {
    const k = document.createElement('canvas'); k.width = 900; k.height = 980; const x = k.getContext('2d'); x.scale(2, 2); x.translate(225, 260); x.lineJoin = 'round';
    const P = (d, fill, w = 7) => { const p = new Path2D(d); x.lineWidth = w; x.strokeStyle = '#0d060b'; x.stroke(p); x.fillStyle = fill; x.fill(p); return p; }, lin = (a, b, ...st) => { const g = x.createLinearGradient(a, 0, b, 0); st.forEach((q, i) => g.addColorStop(i / (st.length - 1), q)); return g; };
    const iron = lin(-130, 130, '#2a1b3d', '#4b3d50', '#7d6a72', '#b98a68'), bronze = lin(-200, 200, '#4a2417', '#a5652c', '#f0b95e', '#8a4a1e');
    const crest = P('M-34 -120C-150 -190 -120 -236 -84 -222C-74 -250 -34 -254 0 -246C34 -254 74 -250 84 -222C120 -236 150 -190 34 -120z', lin(-120, 120, '#4a0b22', '#9c1a2c', '#e0482c'));
    x.save(); x.clip(crest); x.strokeStyle = 'rgba(40,4,14,.6)'; x.lineWidth = 3; for (let i = -7; i <= 7; i++) { x.beginPath(); x.moveTo(i * 4, -112); x.quadraticCurveTo(i * 13, -180, i * 19, -262); x.stroke(); } x.restore();
    P('M-126 -8C-132 -108 -72 -152 0 -152C72 -152 132 -108 126 -8z', iron); P('M-15 -152H15L11 -26H-11z', bronze, 4);
    x.strokeStyle = 'rgba(255,205,150,.5)'; x.lineWidth = 3; x.beginPath(); x.arc(20, -40, 88, -1.1, -0.25); x.stroke();
    P('M-116 2C-60 -10 60 -10 116 2L106 116C88 166 34 194 0 206C-34 194 -88 166 -106 116z', iron); P('M-9 0H9L6 200H-6z', bronze, 4);
    P('M-212 30C-160 -34 -70 -46 0 -46C70 -46 160 -34 212 30C150 8 70 0 0 0C-70 0 -150 8 -212 30z', bronze);
    for (const [hx, hy, hr] of holes) { x.beginPath(); x.arc(hx, hy, hr + 9, 0, 7); x.fillStyle = bronze; x.lineWidth = 5; x.strokeStyle = '#0d060b'; x.stroke(); x.fill(); x.beginPath(); x.arc(hx, hy, hr, 0, 7); x.fillStyle = '#12060c'; x.fill(); }
    x.fillStyle = '#12060c'; for (const q of [-66, -46, -26, 26, 46, 66]) { x.beginPath(); x.roundRect(q - 5, 112, 10, 62 - Math.abs(q) * 0.45, 5); x.fill(); }
    for (let i = -6; i <= 6; i++) { if (!i) continue; x.beginPath(); x.arc(i * 28, -24 + Math.abs(i) * Math.abs(i) * 0.8, 4.5, 0, 7); x.fillStyle = '#ffd99a'; x.lineWidth = 3; x.strokeStyle = '#4a2417'; x.stroke(); x.fill(); }
    return k;
  }
  function abyss(a, talk, x, low) { // low: шлем ниже и меньше, чтобы не спорить с заголовком
    helm = helm || bakeHelm(); c.save(); c.globalAlpha = a; c.translate(x, (low ? 326 : 288) + Math.sin(time / 1100) * 5); const z = low ? 0.68 : 0.86; c.scale(z, z); c.drawImage(helm, -225, -260, 450, 490);
    const f = talk ? 0.75 + 0.25 * Math.sin(time / 70) : 0.5 + 0.12 * Math.sin(time / 420), look = Math.sin(time / 1300) * 5;
    for (const [hx, hy, hr] of holes) {
      c.globalAlpha = a * f; c.fillStyle = '#d8321c'; c.beginPath(); c.arc(hx, hy, hr, 0, 7); c.fill(); c.globalAlpha = a; c.fillStyle = '#ffb03a'; c.beginPath(); c.ellipse(hx + look, hy, 23, 11, hx < 0 ? 0.28 : -0.28, 0, 7); c.fill(); c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(hx + look, hy, 6, 0, 7); c.fill();
      c.strokeStyle = '#1a0d14'; c.lineWidth = 5; c.beginPath(); for (const q of [-22, 0, 22]) { const h = Math.sqrt(hr * hr - q * q); c.moveTo(hx + q, hy - h); c.lineTo(hx + q, hy + h); c.moveTo(hx - h, hy + q); c.lineTo(hx + h, hy + q); } c.stroke();
    }
    c.globalAlpha = a * f; c.fillStyle = talk ? '#ffc04a' : '#e0481c'; for (const q of [-66, -46, -26, 26, 46, 66]) { c.beginPath(); c.roundRect(q - 3, 114, 6, 58 - Math.abs(q) * 0.45, 3); c.fill(); }
    c.restore();
  }
  const actor = (f, rig, dt, x, y, dir, sc, mood) => { rig.update(dt, time); G.drawFighter(c, G.bare(f), rig.p, { x, y, dir, scale: sc, time: time + x, breath: rig.breath, mood, noWeapon: f.unarmed }); };
  function drawScene(dt) {
    const s = SC, o = s.o, w = s.who; s.t += dt; const intro = o.art === 'intro';
    c.drawImage(backdrop(intro ? ST.introBg[s.i] : o.bg), 0, 0);
    const dark = o.bg === 'abyss' || w === 'a', aside = !s.foe && screen !== 'choice' && (o.ending || w === 'a'); // aside: герой и голос вдвоём, шлем справа
    s.ab = G.clamp((s.ab || 0) + (dark ? dt : -dt) / 500, 0, 1);
    if (s.ab > 0) { if (o.bg !== 'abyss') { c.globalAlpha = s.ab * 0.94; c.drawImage(backdrop('abyss'), 0, 0); c.globalAlpha = 1; } s.ax = G.lerp(s.ax || (aside ? 880 : 640), aside ? 880 : 640, Math.min(1, dt / 200)); abyss(s.ab, w === 'a', s.ax, !!o.ending || screen === 'choice'); }
    embers(dt); if (screen === 'choice') return;
    const talk = (k) => (w === k ? (Math.sin(s.t / 120) > 0 && s.t % 4000 < 2200 ? 'yell' : null) : null), near = (k) => { const q = 'n' + k; return (s[q] = G.lerp(s[q] || 0, w === k ? 1 : 0, Math.min(1, dt / 140))); };
    const h = near('h'), n = near('c'), hx = s.foe ? 300 : aside ? 400 : 640; s.hx = G.lerp(s.hx || hx, hx, Math.min(1, dt / 160)); s.rigs[0].base = s.gift ? 'win' : 'idle';
    actor(s.hero, s.rigs[0], dt, s.hx + (s.foe ? h * 40 : 0), 590, 1, 1.5, talk('h'));
    if (s.foe) { s.rigs[1].base = s.down ? 'rest' : 'idle'; actor(s.foe, s.rigs[1], dt, 975 - n * 40, 590, -1, 1.42, talk('c')); }
  }
  function drawVersus(dt) {
    const v = VS, city = G.CITIES[v.ci], out = (k) => 1 - Math.pow(1 - G.clamp(k, 0, 1), 4), a = out((v.t - 150) / 480), b = out((v.t - 620) / 420); v.t += dt; if (v.t > 1100) heat(v.enemy, 1, 1) && heat(hero, 0, 1); c.save();
    if (!v.hit && v.t > 640) { v.hit = true; v.shake = 20; G.sfx('boom'); G.sfx('cheer'); } if (v.shake > 0.5) { c.translate(G.rnd(-v.shake, v.shake), G.rnd(-v.shake, v.shake) * 0.6); v.shake *= Math.pow(0.99, dt); }
    c.drawImage(backdrop('a' + v.ci), 0, 0);
    const band = (col, off, w, al) => { c.globalAlpha = al; c.fillStyle = col; c.beginPath(); c.moveTo(640 + off + (1 - a) * 1300, 0); c.lineTo(640 + off + w + (1 - a) * 1300, 0); c.lineTo(330 + off + w + (1 - a) * 1300, 720); c.lineTo(330 + off + (1 - a) * 1300, 720); c.fill(); c.globalAlpha = 1; };
    band('#12060f', 0, 1400, 0.55); band(city.zoneCol || city.edgeCol || '#b3122e', -34, 26, 0.95); band('#b3122e', 0, 9, 0.9);
    c.globalAlpha = 0.16; c.fillStyle = '#ffd9a0'; for (let i = 0; i < 14; i++) { const y = (i * 137 + 40) % 720, x = 1400 - ((time * (0.9 + (i % 5) * 0.3) + i * 311) % 1100); c.fillRect(x, y, 170, 2 + (i % 3)); } c.globalAlpha = 1; embers(dt);
    actor(hero, v.rigs[0], dt, 210 - (1 - b) * 520, 650, 1, 1.25, null); actor(v.enemy, v.rigs[1], dt, 965 + (1 - a) * 700, 690, -1, 1.95, v.t > 1500 ? 'yell' : null);
    if (v.t > 620 && v.t < 860) { c.globalAlpha = 1 - (v.t - 620) / 240; c.fillStyle = '#fff2d0'; c.fillRect(-30, -30, 1340, 780); } c.restore();
  }
  let prev = performance.now(), pr = new G.Rig();
  function frame(now) {
    requestAnimationFrame(frame);
    tune(now - prev); const dt = Math.min(50, now - prev); prev = now; time += dt;
    if (V) return drawBattle(dt);
    if (hero && !VS && !SC && !preview && (screen === 'town' || screen === 'board')) heat(hero, 0, 1) && screen === 'board' && offers && offers.length === 1 && heat(offers[0], 1, 1);
    if (screen === 'title') { // маленький боец против того, кто ждёт в конце
      c.drawImage(backdrop('a5m'), 0, 0); embers(dt); actor(boss, rigs[1], dt, 1000, 700, -1, 1.95, null); actor(knight, rigs[0], dt, 690, 690, 1, 1.12, null);
    } else if (VS) drawVersus(dt);
    else if (SC) drawScene(dt);
    else {
      G.drawTown(c, hero ? hero.city : 0, time); if (screen !== 'town') { c.fillStyle = 'rgba(22,9,24,.62)'; c.fillRect(0, 0, 1280, 720); }
      if (preview) { pr.update(dt, time); G.drawFighter(c, G.bare(preview.f), pr.p, { x: preview.x, y: preview.y, scale: preview.s, time, breath: pr.breath }); }
    }
  }
  const boss = G.makeChampion(5);
  G.setLang(G.guessLang()); labels(); title(); requestAnimationFrame(frame);
  G.debug = { get V() { return V; }, get hero() { return hero; } };
})(globalThis.G);

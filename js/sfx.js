// Звук арены. Файлов нет: инструменты считаются один раз в массивы, дальше играют как обычные сэмплы.
(function (G) {
  const RATE = 24000, TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);

  // ---------- Инструменты: чистые функции, проверяются в Node (test/sound.js) ----------
  const bake = (sec, fn) => { const n = Math.round(sec * RATE), d = new Float32Array(n); let top = 0; fn(d, n); for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] *= Math.min(1, (n - i) / 200) / (top || 1); return d; };
  const noise = () => Math.random() * 2 - 1;
  // Бронза: негармоничные обертоны, верхние гаснут первыми. p: [кратность, громкость, затухание]
  const metal = (f, sec, p, hit) => () => bake(sec, (d, n) => { p.forEach(([k, v, q], j) => { for (let i = 0; i < n; i++) { const t = i / RATE; d[i] += Math.sin(TAU * f * k * t + j) * v * Math.exp(-t * q); } }); for (let i = 0; i < n; i++) d[i] += noise() * hit * Math.exp(-i / RATE * 160); });
  // Барабан: мембрана с падающим тоном и шлепок
  const drum = (f0, f1, sec, q, slap, sq) => () => bake(sec, (d, n) => { let ph = 0, lp = 0; for (let i = 0; i < n; i++) { const t = i / RATE; ph += (f1 + (f0 - f1) * Math.exp(-t * 28)) / RATE; lp += (noise() - lp) * 0.35; d[i] = (Math.sin(TAU * ph) + 0.35 * Math.sin(TAU * ph * 1.59) * Math.exp(-t * 14)) * Math.exp(-t * q) + lp * slap * Math.exp(-t * sq); } });
  // Струна лиры (Карплус и Стронг)
  const string = (f, sec, soft) => () => bake(sec, (d, n) => { const N = Math.round(RATE / f), r = new Float32Array(N); let a = 0; for (let i = 0; i < N; i++) r[i] = a += (noise() - a) * soft; const m = r.reduce((s, v) => s + v, 0) / N; for (let i = 0; i < N; i++) r[i] -= m; for (let i = 0; i < n; i++) { const k = i % N; d[i] = r[k]; r[k] = (r[k] + r[(k + 1) % N]) * 0.4985; } });
  // Рог: медь раскрывается с атакой, лёгкое дрожание губ. w: громкости гармоник
  const wind = (f, sec, w, att, vib) => () => bake(sec, (d, n) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / RATE, open = Math.min(1, t / att), e = open * Math.exp(-Math.max(0, t - att) * 0.5) * Math.min(1, (sec - t) * 7); ph += f * (1 + vib * Math.sin(TAU * 5.2 * t) * Math.min(1, t * 1.5) - 0.02 * Math.exp(-t * 30)) / RATE; let s = 0; for (let h = 0; h < w.length; h++) s += w[h] * Math.pow(open * (0.75 + 0.25 * e), h * 0.55) * Math.sin(TAU * ph * (h + 1)); d[i] = s * e + noise() * 0.012 * e; } });
  const puff = (sec, k, q, att = 0.004) => () => bake(sec, (d, n) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / RATE; a += (noise() - a) * k; b += (a - b) * k * 0.3; d[i] = (a - b) * Math.min(1, t / att) * Math.exp(-t * q); } });
  const BRONZE = [[1, 1, 5], [2.32, 0.7, 8], [3.86, 0.5, 13], [5.13, 0.35, 18], [7.4, 0.25, 30]], BLADE = [[1, 0.6, 9], [1.51, 0.8, 11], [2.43, 0.7, 14], [3.21, 0.5, 20], [4.6, 0.3, 30]];
  const BANK = {
    tymp: drum(120, 62, 0.9, 5, 0.5, 60), tom: drum(230, 150, 0.4, 12, 0.7, 70), rim: drum(620, 430, 0.12, 45, 0.9, 90),
    lyre: string(293.66, 1.8, 0.55), bass: string(146.83, 2.2, 0.3), horn: wind(146.83, 2.6, [1, 0.85, 0.7, 0.5, 0.36, 0.24, 0.15, 0.1], 0.09, 0.004), aulos: wind(293.66, 2, [1, 0.12, 0.55, 0.1, 0.3, 0.05, 0.12], 0.05, 0.009),
    drone: () => bake(4, (d, n) => { for (const [f, v] of [[73.5, 1], [73.25, 0.8], [110.25, 0.55], [147, 0.3], [220.5, 0.12]]) for (let i = 0; i < n; i++) d[i] += Math.sin(TAU * f * i / RATE) * v; }), // частоты кратны 1/4 Гц: четыре секунды замыкаются в кольцо
    sistrum: () => bake(0.16, (d, n) => { let p = 0; for (let i = 0; i < n; i++) { const t = i / RATE, x = noise(); d[i] = (x - p) * (Math.exp(-t * 60) + 0.6 * Math.exp(-Math.abs(t - 0.05) * 90)) + 0.3 * Math.sin(TAU * 6100 * t) * Math.exp(-t * 40); p = x; } }),
    shield: metal(310, 1, BRONZE, 0.9), stud: metal(980, 0.22, BRONZE.map(([k, v, q]) => [k, v, q * 5]), 0.8), blade: metal(1150, 0.7, BLADE, 0.6), gong: metal(98, 2.6, BRONZE.map(([k, v, q]) => [k, v, q * 0.35]), 0.3), coinA: metal(2350, 0.3, BLADE, 0.2),
    wood: drum(330, 210, 0.16, 32, 0.8, 80), leaf: puff(0.16, 0.8, 26, 0.03), whoosh: puff(0.24, 0.45, 15, 0.06), sand: puff(0.12, 0.2, 32), thud: drum(150, 48, 0.3, 14, 1.1, 40), roar: puff(1.8, 0.22, 1.8, 0.25),
  };
  const raw = {}, pcm = (n) => raw[n] || (raw[n] = BANK[n]());

  // ---------- Мелодии ----------
  // Ступени лада от ре: 0..6 внутри октавы, 7 октавой выше. В каждом городе свой лад и высота.
  const DOR = [0, 2, 3, 5, 7, 9, 10], AEO = [0, 2, 3, 5, 7, 8, 10], PHR = [0, 1, 3, 5, 7, 8, 10], HIJ = [0, 1, 4, 5, 7, 8, 10];
  const PLACE = [[DOR, 0], [DOR, 3], [AEO, -2], [PHR, 0], [HIJ, 2], [PHR, -2]];
  const semi = (sc, d) => sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7), x = null;
  // Песни пишутся тактами; [ступень, длина в долях] или x (тишина)
  const LYRE = [[0, 4, 7, 9, 7, 4], [-1, 3, 6, 8, 6, 3], [0, 4, 7, 9, 7, 4], [-3, 1, 4, 8, 4, 1], [2, 4, 9, 11, 9, 4], [-1, 3, 6, 10, 6, 3], [-3, 1, 4, 6, 4, 1], [0, 4, 7, 9, 7, 4]];
  const TUNE = [[[4, 4], x, x, x, [7, 2], x, [6, 4], x, x, x, [4, 2], x], [[5, 6], x, x, x, x, x, [3, 6], x, x, x, x, x], [[4, 4], x, x, x, [2, 2], x, [3, 2], x, [2, 2], x, [1, 2], x], [[1, 10], x, x, x, x, x, x, x, x, x, x, x],
    [[4, 4], x, x, x, [7, 2], x, [9, 4], x, x, x, [8, 2], x], [[7, 6], x, x, x, x, x, [6, 6], x, x, x, x, x], [[4, 2], x, [3, 2], x, [1, 2], x, [2, 4], x, x, x, [1, 2], x], [[0, 11], x, x, x, x, x, x, x, x, x, x, x]];
  const RIFF = ['0..0..0.0..0-.0.', '0..0..0.2.1.0.-.', '0..0..0.0..0-.0.', '3..2..1.0..--.0.'], CALL = [{ 0: [4, 6], 6: [4, 2], 8: [7, 8] }, { 0: [6, 3], 4: [5, 3], 8: [4, 7] }, { 0: [4, 6], 6: [4, 2], 8: [8, 5], 13: [7, 3] }, { 0: [6, 3], 3: [5, 3], 6: [4, 2], 8: [0, 8] }], DARK = [{ 0: [0, 6], 6: [1, 6], 12: [0, 4] }, { 0: [3, 8], 8: [1, 8] }, { 0: [0, 6], 6: [1, 4], 10: [4, 6] }, { 0: [3, 5], 5: [1, 5], 10: [0, 6] }];
  const BEAT = { tymp: ['X.....x.X.......', 'X.....x.X...x.x.'], tom: ['....x..x....x.x.', '....x..x..x.xxxx'], rim: ['..x...x...x...x.', '..x...x...x...x.'] }, WAR = { tymp: ['X..X..X.X..X..X.', 'X..X..X.X.XXX.X.'], tom: ['..x..x..x.x..x.x', '.xx..x..x.xx.xxx'], rim: ['x...x...x...x...', 'x...x...x...x...'] };
  // Такт песни: список [доля, инструмент, полутонов от основы сэмпла, громкость, длина в долях]
  const SONGS = {
    myth: { step: 0.21, len: 16, bar(b, sc) { // титул и рассказы: тяжёлый шаг, далёкий рог
      const o = [[0, 'tymp', 0, 0.7], [3, 'tymp', -2, 0.35]], q = b % 8; if (q % 2) o.push([12, 'tom', -5, 0.22], [14, 'tom', -5, 0.3]);
      const H = { 1: [[0, 0, 6], [6, 4, 10]], 3: [[0, 3, 4], [4, 2, 4], [8, 1, 8]], 5: [[0, 0, 6], [6, 4, 4], [10, 7, 6]], 7: [[0, 4, 4], [4, 1, 4], [8, 0, 8]] }[q]; if (H) for (const [s, d, l] of H) o.push([s, 'horn', semi(sc, d), 0.3, l]);
      if (!(q % 2)) [0, 4, 7, 8, 11].forEach((d, i) => o.push([4 + i * 2, 'bass', semi(sc, d - 0), 0.2 - i * 0.02, 8])); return o;
    }, drone: 0.16 },
    town: { step: 0.185, len: 12, bar(b, sc) { // город: лира, поверх неё через раз авлос
      const q = b % 8, sec = Math.floor(b / 8) % 3, o = LYRE[q].map((d, i) => [i * 2, 'lyre', semi(sc, d) - (i ? 0 : 0), i ? 0.2 : 0.28, 8]); o.push([0, 'bass', semi(sc, LYRE[q][0]), 0.3, 12]);
      if (sec) { o.push([0, 'tom', -7, 0.24], [6, 'tom', -4, 0.16], [10, 'rim', 0, 0.06]); TUNE[q].forEach((n, i) => n && o.push([i, sec === 1 ? 'aulos' : 'horn', semi(sc, n[0]) + (sec === 1 ? 0 : 0), sec === 1 ? 0.11 : 0.13, n[1]])); } return o;
    }, drone: 0.05 },
    fight: { step: 0.138, len: 16, bar: (b, sc, lvl) => war(b, sc, lvl, BEAT, CALL, 0.34), drone: 0 },
    boss: { step: 0.122, len: 16, bar: (b, sc, lvl) => war(b, sc, lvl, WAR, DARK, 0.42), drone: 0.14 },
  };
  function war(b, sc, lvl, kit, tune, v) { // чем громче толпа, тем больше инструментов
    const o = [], q = b % 4, sec = Math.floor(b / 4) % 4;
    for (const k in kit) [...kit[k][q === 3 ? 1 : 0]].forEach((c, s) => { if (c !== '.' && (k !== 'rim' || lvl > 0.3)) o.push([s, k, k === 'tom' && s % 4 === 3 ? 3 : 0, { tymp: 0.7, tom: 0.34, rim: 0.1 }[k] * (c === 'X' ? 1.15 : 0.75)]); });
    [...RIFF[q]].forEach((c, s) => c !== '.' && o.push([s, 'bass', semi(sc, c === '-' ? -1 : +c), v, 3]));
    if (sec % 2 || lvl > 0.65) for (const s in tune[q]) { const [d, l] = tune[q][s]; o.push([+s, 'horn', semi(sc, d), 0.24 + lvl * 0.08, l]); if (lvl > 0.65) o.push([+s, 'horn', semi(sc, d - 3), 0.13, l]); }
    if (lvl > 0.45) for (let s = 0; s < 16; s += 2) o.push([s, 'sistrum', 0, s % 4 ? 0.05 : 0.09]);
    return o;
  }

  // ---------- Воспроизведение ----------
  let ac, master, sfxBus, musicBus, hall, crowdGain, crowdV = 0, mood = null, place = 0, level = 0, now = null, timer; const buf = {};
  G.sound = 0; try { G.sound = Math.min(2, +localStorage.getItem('rev-areny-sound') || 0); } catch (e) { /* без хранилища звук включён */ } // 0: всё, 1: без музыки, 2: тишина
  const sample = (n) => { if (!buf[n]) { const d = pcm(n); buf[n] = ac.createBuffer(1, d.length, RATE); buf[n].getChannelData(0).set(d); } return buf[n]; };
  function play(n, vol, st = 0, at = 0, out = sfxBus, dur = 0, wet = 0) {
    const t = Math.max(ac.currentTime, at), s = ac.createBufferSource(), g = ac.createGain(); s.buffer = sample(n); s.playbackRate.value = Math.pow(2, st / 12); g.gain.setValueAtTime(vol, t);
    s.start(t); if (dur) { g.gain.setValueAtTime(vol, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.12); s.stop(t + dur + 0.15); }
    s.connect(g).connect(out); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w).connect(hall); } return s;
  }
  function init() {
    if (ac) { if (ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {}); return; } // на iPhone после звонка или сворачивания бывает и 'interrupted'
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ac = new A(); master = ac.createGain(); const lim = ac.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; lim.attack.value = 0.004; master.connect(lim).connect(ac.destination);
    sfxBus = ac.createGain(); musicBus = ac.createGain(); sfxBus.connect(master); musicBus.connect(master);
    // Каменные трибуны: короткое эхо
    hall = ac.createConvolver(); const hr = ac.sampleRate, ir = ac.createBuffer(2, Math.round(hr * 1.3), hr); // эхо принимает только частоту самого устройства
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let a = 0; for (let i = 0; i < d.length; i++) { a += (noise() - a) * 0.4 * RATE / hr; d[i] = a * Math.exp(-i / hr * 4.2); } } hall.buffer = ir; hall.connect(master);
    const nb = ac.createBuffer(1, RATE * 3, RATE), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = noise();
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), sway = ac.createOscillator(), sw = ac.createGain(), am = ac.createGain(); s.buffer = nb; s.loop = true; f.type = 'bandpass'; f.frequency.value = 650; f.Q.value = 0.7; sway.frequency.value = 0.23; sw.gain.value = 0.25; sway.connect(sw).connect(am.gain); sway.start(); // толпа дышит, а не шипит ровно
    crowdGain = ac.createGain(); crowdGain.gain.value = 0; s.connect(f).connect(am).connect(crowdGain).connect(master); s.start();
    volume(); G.crowdNoise(crowdV); swap(); timer = setInterval(pump, 90);
  }
  for (const e of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(e, init); // касание пальцем разрешает звук только на отпускании
  document.addEventListener('visibilitychange', () => { if (ac) (document.hidden ? ac.suspend() : ac.resume()).catch(() => {}); }); // свернули или ушли на другую вкладку: тишина
  // Считаем инструменты заранее, по одному, чтобы первое нажатие не дёргалось
  const queue = Object.keys(BANK); (function next() { const n = queue.shift(); if (n) { pcm(n); setTimeout(next, 40); } })();
  const volume = () => { if (!ac) return; master.gain.setTargetAtTime(G.sound === 2 ? 0 : 0.9, ac.currentTime, 0.03); musicBus.gain.setTargetAtTime(G.sound ? 0 : 0.55, ac.currentTime, 0.08); };
  G.setSound = (v) => { G.sound = v; try { localStorage.setItem('rev-areny-sound', v); } catch (e) { /* не запомним, но сработает */ } volume(); if (ac && !v !== !!now) swap(); }; // без музыки ноты не считаем вовсе

  function swap() { // плавно сменить песню
    if (now) { now.out.gain.setTargetAtTime(0, ac.currentTime, 0.25); const o = now; setTimeout(() => { o.out.disconnect(); if (o.dr) o.dr.stop(); }, 1500); now = null; }
    if (!mood || G.sound) return;
    const song = SONGS[mood], out = ac.createGain(), w = ac.createGain(); out.gain.value = 0; out.gain.setTargetAtTime(1, ac.currentTime, 0.3); out.connect(musicBus); w.gain.value = 0.22; out.connect(w).connect(hall);
    now = { song, out, bar: 0, t: ac.currentTime + 0.25, key: PLACE[place] };
    if (song.drone) { const s = now.dr = ac.createBufferSource(), g = ac.createGain(); s.buffer = sample('drone'); s.loop = true; s.playbackRate.value = Math.pow(2, now.key[1] / 12); g.gain.value = song.drone; s.connect(g).connect(out); s.start(); }
  }
  function pump() { // ставим ноты на такт вперёд
    if (!now || ac.state !== 'running') return; if (now.t < ac.currentTime) now.t = ac.currentTime + 0.05;
    while (now.t < ac.currentTime + 0.5) { const { song, key } = now; for (const [s, n, st, v, l] of song.bar(now.bar, key[0], level)) play(n, v * rnd(0.9, 1.05), st + (l ? key[1] : 0), now.t + s * song.step + rnd(0, 0.006), now.out, l ? l * song.step : 0); now.bar++; now.t += song.len * song.step; }
  }
  G.music = (m, city = 0) => { if (m === mood && city === place) return; mood = m; place = city; if (m !== 'fight' && m !== 'boss') level = 0; if (ac) swap(); };

  // ---------- Звуки игры ----------
  const v = (n, vol, st = 0, at = 0, wet = 0.12, dur = 0) => play(n, vol, st + rnd(-0.5, 0.5), ac.currentTime + at, sfxBus, dur, wet);
  const brass = (l, vol) => l.forEach(([st, at, dur]) => play('horn', vol, st, ac.currentTime + at, sfxBus, dur, 0.3));
  const S = {
    click: () => { v('wood', 0.3); v('stud', 0.12); }, leaf: () => v('leaf', 0.35), door: () => { v('wood', 0.45, -7); v('wood', 0.25, -10, 0.07); }, up: () => { v('stud', 0.22, 3); }, down: () => { v('stud', 0.18, -4); }, deny: () => { v('thud', 0.3, 5); v('wood', 0.2, -9, 0.06); },
    tap: () => v('tom', 0.3), start: () => { v('shield', 0.5, 0, 0, 0.3); v('tymp', 0.6, 0, 0, 0.2); }, pick: () => { v('blade', 0.16, 4); v('wood', 0.2, -3); },
    swing: () => v('whoosh', 0.4), step: () => v('sand', 0.4), hit: () => { v('thud', 0.75); v('sand', 0.35, 4); }, clang: () => { v('blade', 0.34, 0, 0, 0.2); v('shield', 0.22, 5); }, crit: () => { S.hit(); v('blade', 0.3, -5, 0, 0.3); v('tymp', 0.7, -3, 0.02, 0.25); },
    magic: () => { [0, 4, 7, 12].forEach((st, i) => v('lyre', 0.28, st + 7, i * 0.05, 0.6)); v('whoosh', 0.3, -5); }, heal: () => [0, 4, 7, 12].forEach((st, i) => v('lyre', 0.32, st, i * 0.09, 0.5)),
    coin: () => [0, 5, 2, 7].forEach((st, i) => v('coinA', 0.16, st, i * 0.055)), forge: () => { v('blade', 0.42, -4, 0, 0.3); v('blade', 0.3, -2, 0.2, 0.3); },
    boom: () => { v('tymp', 0.95, -5, 0, 0.3); v('gong', 0.34, 0, 0, 0.2); }, cheer: () => { v('roar', 0.5, 0, 0, 0.2); v('roar', 0.35, 5, 0.12); [0, 0.16, 0.32].forEach((t) => v('shield', 0.07, 2, t + 0.1)); },
    horn: () => brass([[0, 0, 0.16], [0, 0.2, 0.1], [7, 0.34, 0.7]], 0.32), win: () => { brass([[0, 0, 0.16], [4, 0.2, 0.16], [7, 0.4, 0.2], [12, 0.66, 1]], 0.32); brass([[7, 0.66, 1]], 0.2); [0, 0.2, 0.4, 0.66].forEach((t) => v('tymp', 0.5, 0, t)); }, lose: () => { brass([[3, 0, 0.45], [2, 0.5, 0.45], [0, 1, 0.45], [-5, 1.5, 1.2]], 0.26); v('tymp', 0.6, -5, 1.5, 0.3); },
  };
  G.sfx = (n) => { if (ac && G.sound < 2) try { S[n](); } catch (e) { console.error(e); } }; // сбой звука не должен мешать кнопке
  G.crowdNoise = (q) => { crowdV = q; if (ac) crowdGain.gain.setTargetAtTime(q, ac.currentTime, 0.3); };
  G.crowdLevel = (q) => (level = q);
  G.soundLab = { RATE, BANK, SONGS, PLACE, S, pcm, get ac() { return ac; }, get master() { return master; }, get now() { return now; } };
})(globalThis.G);

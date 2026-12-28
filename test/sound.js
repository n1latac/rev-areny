// Проверка звука без колонок: сэмплы целые, ноты существуют, песни не перегружают выход.
// node test/sound.js [папка] : с папкой ещё и сохраняет песни в WAV, чтобы послушать.
globalThis.addEventListener = () => {}; globalThis.document = { addEventListener() {} }; globalThis.localStorage = { getItem: () => null };
globalThis.G = {}; const T = globalThis.setTimeout; globalThis.setTimeout = () => 0; require('../js/sfx.js'); globalThis.setTimeout = T;
const { RATE, BANK, SONGS, PLACE, pcm } = G.soundLab, fs = require('fs'), out = process.argv[2]; let bad = 0; const t0 = performance.now();
for (const n in BANK) { const t = performance.now(), d = pcm(n), ms = performance.now() - t; let e = 0; for (const x of d) { if (!Number.isFinite(x)) { bad++; console.log('не число', n); break; } e += x * x; } if (process.argv[3]) console.log(n, (d.length / RATE).toFixed(2) + ' с', 'rms', Math.sqrt(e / d.length).toFixed(3), ms.toFixed(0) + ' мс'); }
console.log('инструменты: ' + Object.keys(BANK).length + ', ' + (performance.now() - t0).toFixed(0) + ' мс');
for (const m in SONGS) for (const [lvl, city] of m === 'fight' || m === 'boss' ? [[0, 0], [1, 5]] : [[0, 0], [0, 4]]) {
  const S = SONGS[m], bars = 16, bar = S.len * S.step, L = Math.ceil((bars * bar + 3) * RATE), d = new Float32Array(L), [sc, key] = PLACE[city]; let count = 0;
  const add = (n, t, st, v, dur) => { const s = pcm(n); if (!Number.isFinite(st + v + t)) { bad++; console.log('плохая нота', m, n, t, st, v); return; } const r = Math.pow(2, st / 12), a = Math.round(t * RATE); count++; for (let i = 0; i * r < s.length - 1 && a + i < L; i++) { const q = i / RATE, g = dur && q > dur * 0.8 ? 1 - (q - dur * 0.8) / (dur * 0.2 + 0.12) : 1; if (g <= 0) break; d[a + i] += s[Math.floor(i * r)] * v * g; } };
  if (S.drone) for (let t = 0; t < bars * bar; t += 4 / Math.pow(2, key / 12)) add('drone', t, key, S.drone, 0);
  for (let b = 0; b < bars; b++) for (const [s, n, st, v, l] of S.bar(b, sc, lvl)) add(n, b * bar + s * S.step, st + (l ? key : 0), v, l ? l * S.step : 0);
  let top = 0, e = 0; for (const x of d) { top = Math.max(top, Math.abs(x)); e += x * x; } console.log(m, 'толпа', lvl, 'город', city, (bars * bar).toFixed(0) + ' с', 'нот', count, 'пик', top.toFixed(2), 'rms', Math.sqrt(e / L).toFixed(3));
  if (top * 0.55 > 1.6) { bad++; console.log('слишком громко', m); }
  if (out) { const b = Buffer.alloc(44 + L * 2); b.write('RIFF'); b.writeUInt32LE(36 + L * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(L * 2, 40); for (let i = 0; i < L; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, d[i] / Math.max(1, top))) * 32000), 44 + i * 2); fs.writeFileSync(`${out}/${m}-${city}.wav`, b); }
}
console.log(bad ? 'ОШИБОК: ' + bad : 'звук в порядке'); process.exit(bad ? 1 : 0);

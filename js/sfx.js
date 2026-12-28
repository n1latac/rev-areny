// Звуки синтезируются на лету, файлов нет.
(function (G) {
  let ac, noise, crowdGain; G.muted = false;
  function init() {
    if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; } // на iPhone после звонка или сворачивания бывает и 'interrupted'
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ac = new A(); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.6;
    crowdGain = ac.createGain(); crowdGain.gain.value = 0; s.connect(f).connect(crowdGain).connect(ac.destination); s.start();
  }
  for (const e of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(e, init); // касание пальцем разрешает звук только на отпускании
  // Свернули игру на телефоне: толпа не должна шуметь в кармане
  if (matchMedia('(pointer: coarse)').matches) document.addEventListener('visibilitychange', () => { if (ac) (document.hidden ? ac.suspend() : ac.resume()).catch(() => {}); });
  function tone(type, f0, f1, dur, vol, at = 0) { const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur); }
  function hiss(freq, dur, vol, type = 'bandpass', at = 0) { const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(ac.destination); s.start(t, Math.random()); s.stop(t + dur); }
  const S = {
    click: () => tone('square', 520, 300, 0.05, 0.04), swing: () => hiss(1500, 0.18, 0.2), step: () => hiss(300, 0.08, 0.2, 'lowpass'),
    hit: () => { hiss(500, 0.14, 0.5, 'lowpass'); tone('triangle', 170, 55, 0.18, 0.35); }, clang: () => { [1250, 1870, 2640].forEach((f) => tone('triangle', f, f * 0.96, 0.32, 0.08)); hiss(4000, 0.06, 0.25); },
    crit: () => { S.hit(); tone('sawtooth', 320, 60, 0.35, 0.16); }, magic: () => { tone('sine', 280, 1300, 0.4, 0.16); hiss(2400, 0.4, 0.1); }, heal: () => [523, 659, 784].forEach((f, i) => tone('sine', f, f, 0.3, 0.12, i * 0.09)),
    coin: () => { tone('square', 990, 990, 0.07, 0.05); tone('square', 1320, 1320, 0.2, 0.05, 0.07); }, boom: () => { hiss(180, 0.7, 0.8, 'lowpass'); tone('sine', 110, 30, 0.6, 0.5); },
    cheer: () => { hiss(900, 1.4, 0.24); hiss(1700, 1, 0.1, 'bandpass', 0.1); }, horn: () => [196, 262, 330, 392].forEach((f, i) => tone('sawtooth', f, f, i === 3 ? 0.7 : 0.2, 0.07, i * 0.17)), lose: () => [330, 294, 247, 196].forEach((f, i) => tone('triangle', f, f * 0.98, 0.4, 0.14, i * 0.25)),
  };
  G.sfx = (n) => { if (ac && !G.muted) S[n](); };
  G.crowdNoise = (v) => { if (ac) crowdGain.gain.setTargetAtTime(G.muted ? 0 : v, ac.currentTime, 0.3); };
})(globalThis.G);

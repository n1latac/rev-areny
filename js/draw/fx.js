// Боевые эффекты: частицы, снаряды, следы ударов, молнии, метки опасных клеток.
// Частицы запечены в маленькие спрайты по виду и цвету; shadowBlur в кадре не используется.
(function (G) {
  const { PI, layer, seeded } = G.D, TAU = PI * 2;
  const FR = (v) => v - Math.floor(v), hs = (i) => FR(Math.sin(i * 91.7 + 1.3) * 43758.5), cl = (v) => Math.max(0, Math.min(1, v));
  const rgbOf = (h) => { if (h.length === 4) h = '#' + h.slice(1).replace(/./g, '$&$&'); const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const tone = (h, k, a = 1) => { const f = (v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)); return `rgba(${rgbOf(h).map(f)},${a})`; };
  // Палитры стихий: [ядро, основной, край, тёмный контур]
  const EL = { fire: ['#fff1a8', '#ff9428', '#d92a14', '#4a0f14'], frost: ['#ffffff', '#a4ebff', '#4a92dc', '#1c2f66'], poison: ['#f0ffa8', '#8fe04a', '#3b8a2c', '#142f1a'], steel: ['#ffffff', '#ffeccb', '#a99ad0', '#2a1b3d'], ult: ['#fffbe0', '#ffc832', '#f0521c', '#4a0f1c'] };
  const starPath = (c, x, y, R, r, n, a0 = -PI / 2) => { for (let i = 0; i < n * 2; i++) { const a = a0 + i * PI / n, q = i % 2 ? r : R; i ? c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : c.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); };
  const flamePath = (c, h, w, s) => { c.moveTo(0, w * 0.75); c.bezierCurveTo(-w * 1.5, w * 0.6, -w * 0.9, -h * 0.35, s - w * 0.15, -h * 0.55); c.quadraticCurveTo(s * 0.4, -h * 0.75, s * 1.3, -h); c.bezierCurveTo(s + w * 0.5, -h * 0.6, w * 1.4, -h * 0.2, w * 0.9, w * 0.2); c.quadraticCurveTo(w * 0.5, w * 0.75, 0, w * 0.75); };

  // ---------- Частицы ----------
  const S = 64, sprites = new Map(); // радиус формы в спрайте 20 px, центр 32
  const paint = {
    blood(c, col, v) { c.fillStyle = tone(col, -0.72); c.beginPath(); blob(c, 22, v); c.fill(); c.fillStyle = col; c.beginPath(); blob(c, 18.5, v); c.fill(); c.fillStyle = tone(col, -0.35, 0.8); c.beginPath(); c.ellipse(-3, 6, 12, 8, 0.3, 0, 7); c.fill(); c.fillStyle = 'rgba(255,190,180,.9)'; c.beginPath(); c.ellipse(6, -8, 5, 2.8, -0.6, 0, 7); c.fill(); },
    dust(c, col, v) { const r = seeded(v * 77 + 9); for (const [k, q] of [[-0.45, 0], [0, -2], [0.35, -5]]) for (let i = 0; i < 6; i++) { const a = r() * TAU, d = r() * 11, R = 8 + r() * 7 + q, g = c.createRadialGradient(Math.cos(a) * d, Math.sin(a) * d + q, 0, Math.cos(a) * d, Math.sin(a) * d + q, R); g.addColorStop(0, tone(col, k, 0.5)); g.addColorStop(0.7, tone(col, k, 0.3)); g.addColorStop(1, tone(col, k, 0)); c.fillStyle = g; c.fillRect(-32, -32, 64, 64); } },
    fire(c, col, v) { c.translate(0, 9); const s = v % 2 ? 6 : -6; for (const [f, k] of [['rgba(110,16,22,.75)', 1.12], ['#e2391a', 1], [col, 0.78], ['#ffe58a', 0.46], ['#fffbe0', 0.24]]) { c.save(); c.scale(k, k); c.fillStyle = f; c.beginPath(); flamePath(c, 34 + v * 2, 13, s); c.fill(); c.restore(); } },
    frost(c, col, v) { if (v < 2) { c.lineCap = 'round'; for (const [f, w] of [['#2c4f8c', 6.5], [col, 3.8], ['#fff', 1.5]]) { c.strokeStyle = f; c.lineWidth = w; c.beginPath(); for (let i = 0; i < 6; i++) { const a = i * PI / 3, x = Math.cos(a), y = Math.sin(a); c.moveTo(0, 0); c.lineTo(x * 21, y * 21); for (const s of [-0.75, 0.75]) { c.moveTo(x * 12, y * 12); c.lineTo(x * 12 + Math.cos(a + s) * 7, y * 12 + Math.sin(a + s) * 7); } } c.stroke(); } } else { const p = [[-6, 14], [-10, 0], [-1, -23], [9, -4], [6, 16]]; c.beginPath(); p.forEach((q) => c.lineTo(...q)); c.closePath(); c.lineWidth = 5; c.strokeStyle = '#2c4f8c'; c.lineJoin = 'round'; c.stroke(); c.fillStyle = col; c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-1, -23); c.lineTo(9, -4); c.lineTo(0, 2); c.fill(); c.fillStyle = 'rgba(50,110,200,.55)'; c.beginPath(); c.moveTo(-10, 0); c.lineTo(0, 2); c.lineTo(-6, 14); c.fill(); } },
    poison(c, col) { c.fillStyle = tone(col, -0.75); c.beginPath(); c.arc(0, 0, 21, 0, 7); c.fill(); const g = c.createRadialGradient(4, -5, 1, 0, 0, 19); g.addColorStop(0, tone(col, 0.65)); g.addColorStop(0.45, col); g.addColorStop(1, tone(col, -0.5)); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 18.5, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,230,.95)'; c.beginPath(); c.ellipse(7, -8, 5, 3.4, -0.7, 0, 7); c.fill(); c.strokeStyle = tone(col, 0.6, 0.8); c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 14.5, 1.3, 2.7); c.stroke(); },
    heal(c, col, v) { glow(c, col, 30, 0.55); if (v % 2) { c.beginPath(); starPath(c, 0, 0, 19, 4.5, 4); } else { c.beginPath(); for (const [x, y, w, h] of [[-5, -16, 10, 32], [-16, -5, 32, 10]]) c.roundRect(x, y, w, h, 3); } c.lineWidth = 4; c.strokeStyle = tone(col, -0.65); c.lineJoin = 'round'; c.stroke(); c.fillStyle = tone(col, 0.35); c.fill(); c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(2, -3, 4, 0, 7); c.fill(); },
    gold(c, col, v) { if (v < 2) { c.fillStyle = '#4a1f14'; c.beginPath(); c.arc(0, 0, 21, 0, 7); c.fill(); const g = c.createLinearGradient(12, -18, -12, 18); g.addColorStop(0, '#fff6bd'); g.addColorStop(0.4, '#f5bd38'); g.addColorStop(1, '#a5601a'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 18.5, 0, 7); c.fill(); c.strokeStyle = 'rgba(110,55,15,.85)'; c.lineWidth = 1.8; c.beginPath(); c.arc(0, 0, 14, 0, 7); c.stroke(); c.fillStyle = 'rgba(110,55,15,.9)'; c.beginPath(); starPath(c, 0, 0, 10, 4.4, 5); c.fill(); } else { glow(c, col, 30, 0.7); c.fillStyle = tone(col, 0.5); c.beginPath(); starPath(c, 0, 0, 27, 3.6, 4); c.fill(); c.fillStyle = '#fff'; c.beginPath(); starPath(c, 0, 0, 14, 3, 4); c.fill(); } },
    shard(c, col, v) { const q = [[-14, -9, 8, -15, 16, 2, 2, 13], [-16, 2, -2, -13, 15, -5, 5, 12], [-12, -12, 14, -6, 4, 14, -9, 8], [-17, -4, 4, -10, 17, 4, -4, 9]][v]; for (const [f, k] of [['#170d1c', 1.25], [tone(col, -0.45), 1], [col, 0.72]]) { c.fillStyle = f; c.beginPath(); for (let i = 0; i < 8; i += 2) c.lineTo(q[i] * k + (k < 0.8 ? 2 : 0), q[i + 1] * k - (k < 0.8 ? 2 : 0)); c.closePath(); c.fill(); } },
    spark(c, col) { for (const [f, k] of [['rgba(120,30,20,.5)', 1], [col === '#fff' ? '#ffe9b0' : col, 0.66], ['#fff', 0.3]]) { c.fillStyle = f; c.beginPath(); c.moveTo(20 * k + 8, 0); c.lineTo(8, 9 * k); c.lineTo(8 - 38 * k, 0); c.lineTo(8, -9 * k); c.fill(); } },
  };
  function blob(c, R, v) { for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU, q = R * (0.86 + 0.16 * Math.sin(a * 3 + v * 2)); i ? c.lineTo(Math.cos(a) * q, Math.sin(a) * q) : c.moveTo(Math.cos(a) * q, Math.sin(a) * q); } }
  function glow(c, col, R, a) { const g = c.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, tone(col, 0.4, a)); g.addColorStop(0.4, tone(col, 0, a * 0.45)); g.addColorStop(1, tone(col, 0, 0)); c.fillStyle = g; c.fillRect(-R, -R, R * 2, R * 2); }
  const sprite = (kind, col, v) => { const id = kind + col + v; let s = sprites.get(id); if (!s) { s = layer(S, S, (c) => { c.translate(S / 2, S / 2); paint[kind](c, col, v); }); if (sprites.size > 300) sprites.clear(); sprites.set(id, s); } return s; };
  const put = (c, s, x, y, r, ang, sx = 1, sy = 1) => { const k = r / 20; c.save(); c.translate(x, y); if (ang) c.rotate(ang); c.scale(k * sx, k * sy); c.drawImage(s, -S / 2, -S / 2); c.restore(); };

  // p: { x, y, r, col, t, life, kind }; kind: blood | spark | dust | fire | frost | poison | heal | gold
  G.drawParticle = (c, p) => {
    const q = cl(p.t / p.life), kind = paint[p.kind] ? p.kind : 'spark'; if (q >= 1) return;
    if (p.sd === undefined) p.sd = Math.random(); // своё зерно, чтобы частицы не были близнецами
    const v = Math.floor(p.sd * 4), vx = p.vx || 0, vy = p.vy || 0, sp = Math.hypot(vx, vy), a0 = c.globalAlpha, spr = sprite(kind, p.col, kind === 'spark' ? 0 : v), late = (k) => a0 * Math.min(1, (1 - q) * k);
    if (kind === 'blood') { c.globalAlpha = late(3); if (!sp && p.y > G.GROUND) put(c, spr, p.x, p.y, p.r * (1.5 + p.sd), 0, 1.5, 0.34); else put(c, spr, p.x, p.y, p.r * 1.05, Math.atan2(vy, vx), 1 + Math.min(1.5, sp * 2.4), 1 / (1 + Math.min(0.6, sp))); }
    else if (kind === 'shard') { c.globalAlpha = late(5); const down = p.y > G.GROUND; put(c, spr, p.x, p.y, p.r * 1.3, p.sd * 6 + (down ? 0 : p.t * 0.012 * (v % 2 ? 1 : -1)), 1, down ? 0.5 : 1); }
    else if (kind === 'dust') { c.globalAlpha = a0 * (1 - q) * 0.9; put(c, spr, p.x, p.y, p.r * (1.6 + q * 3.4), p.sd * 6 + q); }
    else if (kind === 'fire') { c.globalAlpha = late(2.2); put(c, spr, p.x + Math.sin(p.t / 70 + p.sd * 9) * 2, p.y, p.r * (1.75 - q * 1.15), vx * 0.9, 1, 1 + 0.2 * Math.sin(p.t / 45 + p.sd * 9)); }
    else if (kind === 'frost') { c.globalAlpha = late(2.4); put(c, spr, p.x, p.y, p.r * 1.35 * (1 - q * 0.35), p.sd * 6 + p.t * 0.003 * (v % 2 ? 1 : -1)); }
    else if (kind === 'poison') { if (q > 0.86) { c.globalAlpha = a0 * (1 - q) * 7; c.strokeStyle = p.col; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 5; i++) { const a = i * 1.257 + p.sd * 6, R = p.r * (0.8 + (q - 0.86) * 8); c.moveTo(p.x + Math.cos(a) * R, p.y + Math.sin(a) * R); c.lineTo(p.x + Math.cos(a) * R * 1.5, p.y + Math.sin(a) * R * 1.5); } c.stroke(); } else { const w = 1 + 0.12 * Math.sin(p.t / 80 + p.sd * 9); put(c, spr, p.x + Math.sin(p.t / 120 + p.sd * 8) * 3, p.y, p.r * (0.9 + q * 0.35), 0, w, 2 - w); } }
    else if (kind === 'heal') { c.globalAlpha = Math.min(a0, q * 9) * Math.min(1, (1 - q) * 2.5); put(c, spr, p.x + Math.sin(p.t / 150 + p.sd * 7) * 7, p.y, p.r * 1.45, 0); }
    else if (kind === 'gold') { c.globalAlpha = late(3); if (v < 2) { const w = Math.cos(p.t / 85 + p.sd * 9); put(c, spr, p.x, p.y, p.r * 1.15, p.sd - 0.5, Math.max(0.16, Math.abs(w)), 1); } else put(c, spr, p.x, p.y, p.r * 1.5 * (0.7 + 0.3 * Math.sin(p.t / 60 + p.sd * 9)), p.sd); }
    else { // искра: прочерк вдоль полёта с белым ядром
      c.globalAlpha = late(2); put(c, spr, p.x, p.y, p.r * 1.7 * (1 - q * 0.8), sp ? Math.atan2(vy, vx) : 0, 0.8 + sp * 2, 1);
    }
    c.globalAlpha = a0;
  };

  // ---------- Следы ударов ----------
  // Серп между углами a0 (хвост) и a1 (голова); кромка рваная, как сухая кисть
  function sickle(c, R, w, a0, a1, rough, ph) {
    const n = 16; c.beginPath();
    for (let i = 0; i <= n; i++) { const s = i / n, a = a0 + (a1 - a0) * s; c.lineTo(Math.cos(a) * R, Math.sin(a) * R); }
    for (let i = n; i >= 0; i--) { const s = i / n, a = a0 + (a1 - a0) * s, W = w * Math.pow(s, 0.8) * (1 - Math.pow(s, 9) * 0.75) * (1 - rough * hs(i + ph)); c.lineTo(Math.cos(a) * (R - W), Math.sin(a) * (R - W)); }
    c.closePath();
  }
  const SW = { // углы хвоста и головы, радиус, толщина
    quick: [-1.2, 0.5, 138, 26], normal: [-2.3, 0.35, 158, 42], power: [-2.9, 0.62, 170, 62], jump: [-2.0, 0.85, 166, 50], ult: [-3.3, 0.68, 184, 84],
    // топор метёт по кругу (последнее число сплющивает дугу в плоскость земли), булава падает отвесно
    axenormal: [-2.9, 0.25, 160, 46, 0.4], axepower: [-6.2, 0.3, 172, 60, 0.36], axeult: [-6.5, 0.4, 188, 84, 0.38], macenormal: [-2.3, 0.8, 152, 52], macepower: [-2.5, 0.95, 162, 74], maceult: [-2.8, 0.95, 178, 92], swordpower: [-3.1, 0.8, 174, 54],
  };
  // k: 1 в начале взмаха, 0 в конце; a: действие (quick, normal, power, jump, ult)
  G.drawTrail = (c, x, dir, k, weapon, a) => {
    k = cl(k); if (!k) return; const q = 1 - k, el = weapon.el || (a === 'ult' ? 'ult' : 'steel'), C = EL[el], sp = weapon.type === 'spear', head = cl(q / 0.5), tail = cl((q - 0.3) / 0.7), al = Math.min(1, k * 2.6), big = a === 'ult' ? 1.5 : a === 'power' ? 1.2 : 1, far = G.twoHand && G.twoHand(weapon) ? 1.18 : 1; // большое оружие чертит дугу шире
    c.save(); c.translate(x, G.GROUND - 148); c.scale(dir * far, far); c.lineCap = 'round';
    const type = weapon.type; if (sp || a === 'quick' && type !== 'axe' && type !== 'mace') { // выпад: клин и линии скорости
      const L0 = 30 + tail * 110, L1 = 80 + head * (sp ? 185 * (big > 1 ? 1.22 : 1) : 115), y = sp && a !== 'quick' ? (big > 1 ? 46 : 28) : 14; c.globalAlpha = al * 0.9;
      for (const [col, h, d] of [[C[2], 17, 0], [C[1], 11, 9], [C[0], 5, 18]]) { c.fillStyle = col; c.globalAlpha = al * (h === 17 ? 0.45 : 0.9); c.beginPath(); c.moveTo(L0 + d, y); c.quadraticCurveTo((L0 + L1) / 2, y - h, L1 - d * 0.4, y); c.quadraticCurveTo((L0 + L1) / 2, y + h * 0.8, L0 + d, y); c.fill(); }
      c.strokeStyle = C[1]; c.lineWidth = 2.4; c.globalAlpha = al * 0.75; c.beginPath(); for (let i = 0; i < 6; i++) { const yy = y + (i - 2.5) * 11, s = L0 + hs(i) * 50; c.moveTo(s, yy); c.lineTo(s + (L1 - L0) * (0.25 + hs(i + 7) * 0.35), yy * 0.8 + 3); } c.stroke();
      c.globalAlpha = al * head; c.fillStyle = C[0]; c.beginPath(); starPath(c, L1, y, 24 * k + 8, 4, 4, 0); c.fill(); deco(c, el, (s) => [L0 + (L1 - L0) * s, y - 8 + Math.sin(s * 9) * 9], q, al, 1);
    } else {
      const [s0, s1, R, w, flat] = SW[type + a] || SW[a] || SW.normal; if (flat) { c.translate(0, 26); c.scale(1, -flat); } const a1 = s0 + (s1 - s0) * head, a0 = s0 + (s1 - s0) * tail * 0.85; c.globalAlpha = al * 0.4;
      c.globalAlpha = al * 0.66; c.fillStyle = C[2]; sickle(c, R + 2, w, a0, a1, 0.3, 11); c.fill(); c.globalAlpha = al * 0.85; c.fillStyle = C[1]; sickle(c, R, w * 0.62, a0 + 0.06, a1, 0.35, 23); c.fill(); c.globalAlpha = al; c.fillStyle = C[0]; sickle(c, R - 2, w * 0.24, a0 + 0.16, a1, 0.3, 37); c.fill();
      c.strokeStyle = C[0]; for (let i = 0; i < 4 * big; i++) { const r = R - w * (0.5 + 0.2 * i), b = a0 + (a1 - a0) * (0.25 + hs(i) * 0.3); c.globalAlpha = al * 0.55; c.lineWidth = 1.4 + hs(i + 3) * 1.6; c.beginPath(); c.arc(0, 0, r, b, Math.max(b, a1 - 0.05 - hs(i + 9) * 0.3)); c.stroke(); }
      if (a === 'ult') { c.globalAlpha = al * 0.8; c.fillStyle = C[2]; sickle(c, R + 34, 22, a0 + 0.2, a1 - 0.12, 0.5, 5); c.fill(); c.fillStyle = C[0]; sickle(c, R + 32, 9, a0 + 0.3, a1 - 0.14, 0.5, 8); c.fill(); }
      deco(c, el, (s, o) => { const b = a0 + (a1 - a0) * s; return [Math.cos(b) * (R + o), Math.sin(b) * (R + o)]; }, q, al, big);
      if (!flat && (a === 'power' || a === 'ult' || a === 'jump' || type === 'mace' && a !== 'quick') && q > 0.42) { // удар в землю
        const e = (q - 0.42) / 0.58, X = Math.cos(s1) * R * 0.86, Y = 150 / far; c.globalAlpha = (1 - e) * 0.9; c.strokeStyle = C[1]; c.lineWidth = 7 * (1 - e) + 1; c.beginPath(); c.ellipse(X, Y, (30 + e * 85) * big, (7 + e * 17) * big, 0, 0, 7); c.stroke();
        for (let i = 0; i < 9; i++) { const b = -PI + PI * (i + 0.5) / 9, l = (18 + hs(i + 2) * 40) * big; const X0 = X + Math.cos(b) * (18 + e * 60), Y0 = Y + Math.sin(b) * (4 + e * 30); c.fillStyle = i % 2 ? C[0] : C[1]; c.beginPath(); c.moveTo(X0 - Math.sin(b) * 4, Y0 + Math.cos(b) * 4); c.lineTo(X0 + Math.cos(b) * l * (1 - e * 0.5), Y0 + Math.sin(b) * l * (1 - e * 0.5)); c.lineTo(X0 + Math.sin(b) * 4, Y0 - Math.cos(b) * 4); c.fill(); }
      }
    }
    c.restore();
  };
  function deco(c, el, at, q, al, big) { // что срывается с кромки следа
    c.globalAlpha = al; const n = Math.round(9 * big);
    for (let i = 0; i < n; i++) {
      const s = (i + 0.6) / n, [x, y] = at(s, 2 + q * 16 * hs(i)), r = (5 + hs(i + 5) * 6) * (0.5 + s * 0.7);
      if (el === 'fire' || el === 'ult') put(c, sprite('fire', el === 'ult' ? '#ffc832' : '#ff8a2a', i % 4), x, y, r * 1.6, (hs(i) - 0.5) * 0.8);
      else if (el === 'frost') put(c, sprite('frost', '#a4ebff', 2 + i % 2), x, y, r * 1.35, i * 1.3 + q);
      else if (el === 'poison') put(c, sprite('poison', '#8fe04a', 0), x, y + q * 22 * hs(i + 2), r * 0.8, 0, 0.85, 1.2);
      else if (i % 2) { c.fillStyle = '#fff'; c.beginPath(); starPath(c, x, y, r * 1.1, r * 0.2, 4, i); c.fill(); }
    }
  }

  // ---------- Снаряды ----------
  const dart = () => dart.cv || (dart.cv = layer(300, 90, (c) => { // дротик 100×30, остриё вправо, запас 3x
    c.scale(3, 3); c.translate(50, 15); c.lineJoin = 'round'; const f = (p, a, b) => { c.beginPath(); p.forEach((q) => c.lineTo(q[0], q[1])); c.closePath(); c.lineWidth = 3.4; c.strokeStyle = '#24131a'; c.stroke(); const g = c.createLinearGradient(0, -8, 0, 8); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fill(); };
    f([[-40, -2], [22, -2.2], [22, 2.2], [-40, 2]], '#d6a067', '#5a3324'); for (const s of [-1, 1]) { f([[-46, s * 2], [-38, s * 11], [-22, s * 11], [-27, s * 5], [-18, s * 2]], '#ef6a55', '#7a1a2c'); c.strokeStyle = '#4a1020'; c.lineWidth = 0.8; c.beginPath(); for (let i = 0; i < 4; i++) { c.moveTo(-42 + i * 5, s * 2); c.lineTo(-36 + i * 5, s * 9.6); } c.stroke(); }
    f([[18, -3], [24, -8], [46, 0], [24, 8], [18, 3]], '#f8fdff', '#5e6d84'); c.strokeStyle = '#fff'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(22, 0); c.lineTo(42, 0); c.stroke(); f([[8, -3.4], [15, -3.4], [15, 3.4], [8, 3.4]], '#ffe2a0', '#7a4522'); }));
  const halo = (col) => halo[col] || (halo[col] = layer(160, 160, (c) => { c.translate(80, 80); glow(c, col, 80, 0.85); }));
  // kind: jav | fireball | ice; dir: направление полёта
  G.drawShot = (c, kind, x, y, dir, time) => {
    c.save(); c.translate(x, y); c.scale(dir, 1);
    if (kind === 'jav') {
      c.fillStyle = 'rgba(255,244,215,.5)'; for (const [o, l, h] of [[-9, 70, 1.6], [0, 110, 2.4], [8, 58, 1.4]]) { c.beginPath(); c.moveTo(-40, o - h); c.lineTo(-40 - l, o); c.lineTo(-40, o + h); c.fill(); }
      c.rotate(Math.sin(time / 40) * 0.035); c.drawImage(dart(), -58, -17.5, 116, 35);
    } else if (kind === 'ice') {
      c.drawImage(halo('#8fdcff'), -78, -78, 156, 156); c.fillStyle = 'rgba(215,246,255,.4)'; for (let i = 0; i < 6; i++) { const q = FR(time / 260 + i / 6); c.globalAlpha = 1 - q; c.beginPath(); c.ellipse(-18 - q * 85, Math.sin(i * 2.4) * 13, 15 + q * 9, 7 + q * 4, 0, 0, 7); c.fill(); } c.globalAlpha = 1;
      const sh = (a, l, w) => { c.save(); c.rotate(a); c.beginPath(); c.moveTo(-14, -w * 0.6); c.lineTo(l * 0.45, -w); c.lineTo(l, 0); c.lineTo(l * 0.4, w); c.lineTo(-14, w * 0.6); c.closePath(); c.lineWidth = 4.5; c.lineJoin = 'round'; c.strokeStyle = '#1f3a78'; c.stroke(); c.fillStyle = '#8edcff'; c.fill(); c.fillStyle = '#f4fdff'; c.beginPath(); c.moveTo(-14, -w * 0.6); c.lineTo(l * 0.45, -w); c.lineTo(l, 0); c.lineTo(l * 0.3, -w * 0.1); c.fill(); c.fillStyle = 'rgba(52,112,205,.7)'; c.beginPath(); c.moveTo(-14, w * 0.6); c.lineTo(l * 0.3, w * 0.25); c.lineTo(l, 0); c.lineTo(l * 0.4, w); c.fill(); c.restore(); };
      const j = Math.sin(time / 60) * 0.05; sh(2.5 + j, 32, 8); sh(-2.45 - j, 30, 8); sh(1.15, 27, 8); sh(-1.1, 29, 8); sh(0.52 - j, 38, 9); sh(-0.5 + j, 38, 9); sh(0, 58, 13);
      for (let i = 0; i < 4; i++) { const q = FR(time / 330 + i * 0.25); put(c, sprite('frost', '#a4ebff', i % 2), -24 - q * 66, Math.sin(i * 3 + time / 200) * 19, 7 * (1 - q), time / 200 + i); }
    } else {
      c.drawImage(halo('#ff7a1f'), -95, -95, 190, 190);
      const tl = (col, k) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < 7; i++) { const a = PI + (i - 3) * 0.34, l = (68 - Math.abs(i - 3) * 9 + Math.sin(time / 38 + i * 2.1) * 11) * k, w = 0.46, R = 25 * k, m = Math.sin(time / 55 + i) * 6; c.moveTo(Math.cos(a - w) * R, Math.sin(a - w) * R); c.quadraticCurveTo(Math.cos(a) * l * 0.7, Math.sin(a - w * 0.5) * l * 0.75 + m, -Math.abs(Math.cos(a)) * l * 1.35, Math.sin(a) * l * 0.55 + m); c.quadraticCurveTo(Math.cos(a) * l * 0.7, Math.sin(a + w * 0.7) * l * 0.7 + m, Math.cos(a + w) * R, Math.sin(a + w) * R); c.closePath(); } c.moveTo(27 * k, 0); c.arc(0, 0, 27 * k, 0, 7); c.fill(); };
      tl('#7a1420', 1.13); tl('#e2371a', 1); tl('#ff8c22', 0.8); c.translate(4, 0); tl('#ffd55a', 0.55); c.fillStyle = '#fffbe4'; c.beginPath(); c.arc(4, 0, 9.5 + Math.sin(time / 30), 0, 7); c.fill();
      c.strokeStyle = 'rgba(180,36,18,.85)'; c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < 3; i++) { const a = time / 85 + i * 2.1; c.moveTo(Math.cos(a) * 20, Math.sin(a) * 20); c.arc(0, 0, 20, a, a + 0.9); } c.stroke();
      for (let i = 0; i < 5; i++) { const q = FR(time / 300 + i / 5); put(c, sprite('fire', '#ff8a2a', i % 4), -30 - q * 85, Math.sin(i * 2.7) * 20, 8 * (1 - q), -1.4); }
    }
    c.restore();
  };

  // ---------- Молния ----------
  // k: 1 в начале вспышки, 0 в конце
  G.drawBolt = (c, x, k) => {
    k = cl(k); if (!k) return; const st = Math.floor(k * 5), gy = G.GROUND + 4, r = seeded(st * 7919 + Math.round(x) + 13), al = Math.min(1, k * 1.8) * (st % 2 ? 1 : 0.8); for (let i = 0; i < 3; i++) r();
    const zig = (x0, y0, x1, y1, d, n) => { let p = [[x0, y0], [x1, y1]]; for (let i = 0; i < n; i++, d *= 0.55) { const o = [p[0]]; for (let j = 1; j < p.length; j++) o.push([(p[j - 1][0] + p[j][0]) / 2 + (r() - 0.5) * d, (p[j - 1][1] + p[j][1]) / 2 + (r() - 0.5) * d * 0.35], p[j]); p = o; } return p; };
    const main = zig(x + (r() - 0.5) * 160, -20, x, gy, 150, 4), br = []; for (let i = 0; i < 5; i++) { const p = main[2 + Math.floor(r() * 11)], s = r() < 0.5 ? -1 : 1; br.push(zig(p[0], p[1], p[0] + s * (50 + r() * 100), Math.min(gy, p[1] + 50 + r() * 90), 50, 2)); }
    const go = (ls, w, col, a) => { c.globalAlpha = al * a; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (const l of ls) l.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); };
    c.save(); c.lineCap = 'butt'; c.lineJoin = 'bevel'; 
    c.globalAlpha = al; c.drawImage(halo('#7fb0ff'), x - 190, gy - 100, 380, 170);
    c.globalAlpha = al * 0.75; c.drawImage(halo('#7fb0ff'), x - 85, -260, 170, gy + 340); go([main], 17, '#7fa8ff', 0.5); go(br, 3.4, '#cfe0ff', 1); go([main], 6.5, '#fffdf0', 1);
    c.globalAlpha = al; for (const [col, s] of [['#8fb4ff', 1], ['#fffbe0', 0.6]]) { c.fillStyle = col; c.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, q = (i % 2 ? 22 : 48 + r() * 42) * s * (1.3 - k * 0.4); c.lineTo(x + Math.cos(a) * q, gy + Math.sin(a) * q * 0.36); } c.fill(); }
    const e = 1 - k; c.strokeStyle = '#dce8ff'; c.lineWidth = 5 * k + 1; c.globalAlpha = k; c.beginPath(); c.ellipse(x, gy, 40 + e * 120, 12 + e * 30, 0, 0, 7); c.stroke(); c.fillStyle = '#4a3a58'; for (let i = 0; i < 7; i++) { const a = -PI * (i + 0.7) / 8, d = 25 + e * 110 * (0.5 + hs(i)); c.save(); c.translate(x + Math.cos(a) * d, gy + Math.sin(a) * d * 0.9 + e * e * 60); c.rotate(i + e * 7); c.fillRect(-4, -3, 8 - i % 3, 6); c.restore(); }
    c.restore();
  };

  // ---------- Метка опасной клетки ----------
  const cracks = (col) => cracks[col] || (cracks[col] = layer(480, 200, (c) => { // трещины в земле, 3x, центр (240,100)
    c.translate(240, 100); c.scale(3, 3); const r = seeded(4242); c.save(); c.scale(1, 0.34); const g = c.createRadialGradient(0, 0, 8, 0, 0, 62); g.addColorStop(0, tone(col, 0.2, 1)); g.addColorStop(0.55, tone(col, -0.1, 0.75)); g.addColorStop(1, tone(col, -0.3, 0)); c.fillStyle = g; c.fillRect(-70, -70, 140, 140); c.restore();
    const ls = []; for (let i = 0; i < 11; i++) { let a = i / 11 * TAU + r() * 0.3, x = 0, y = 0; const p = [[0, 0]], l = 30 + r() * 24; for (let j = 1; j <= 4; j++) { a += (r() - 0.5) * 0.6; x += Math.cos(a) * l / 4; y += Math.sin(a) * l / 4; p.push([x, y * 0.32]); } ls.push(p); if (i % 2) ls.push([p[2], [p[2][0] + Math.cos(a + 0.9) * 13, p[2][1] + Math.sin(a + 0.9) * 4]]); }
    c.lineCap = c.lineJoin = 'round'; for (const [s, w] of [[tone(col, -0.8, 0.9), 4.4], [col, 3.1], [tone(col, 0.7), 1.3]]) { c.strokeStyle = s; for (const p of ls) for (let j = 1; j < p.length; j++) { c.lineWidth = w * (1.25 - j * 0.22); c.beginPath(); c.moveTo(...p[j - 1]); c.lineTo(...p[j]); c.stroke(); } }
    c.fillStyle = tone(col, -0.88); c.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, q = i % 2 ? 10 : 15; c.lineTo(Math.cos(a) * q, Math.sin(a) * q * 0.36); } c.fill(); c.fillStyle = tone(col, 0.5); c.beginPath(); c.ellipse(0, 0.6, 8, 2.6, 0, 0, 7); c.fill(); }));
  G.drawZoneMark = (c, x, city, time) => {
    const col = city.zoneCol, y = G.GROUND + 6, pu = 0.5 + 0.5 * Math.sin(time / 130), kind = city.ice ? 'frost' : rgbOf(col)[1] > rgbOf(col)[0] ? 'poison' : 'fire'; c.save(); c.translate(x, y);
    c.globalAlpha = 0.7 + pu * 0.3; c.drawImage(cracks(col), -80, -33.3, 160, 66.7);
    for (let i = 0; i < 2; i++) { const q = FR(time / 900 + i / 2); c.globalAlpha = (1 - q) * 0.9; c.strokeStyle = tone(col, 0.35); c.lineWidth = 3.4 * (1 - q) + 0.6; c.beginPath(); c.ellipse(0, 0, 14 + q * 40, 5 + q * 12, 0, 0, 7); c.stroke(); }
    // предупреждающие клинья по краю клетки
    c.globalAlpha = 0.95; for (const s of [-1, 1]) { const X = s * (50 + pu * 5); c.beginPath(); c.moveTo(X, -7); c.lineTo(X - s * 13, 0); c.lineTo(X, 7); c.lineTo(X + s * 4, 0); c.closePath(); c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = tone(col, -0.82); c.stroke(); c.fillStyle = tone(col, 0.12); c.fill(); }
    for (let i = 0; i < 7; i++) { const q = FR(time / (780 + i * 60) + hs(i)), px = (hs(i + 3) - 0.5) * 58 + Math.sin(time / 170 + i) * 3; c.globalAlpha = Math.min(1, q * 6) * (1 - q); put(c, sprite(kind, col, i % 4), px, -q * (34 + 34 * hs(i + 8)), kind === 'fire' ? 11 * (1 - q * 0.6) : 4 + hs(i) * 4, 0); }
    c.restore();
  };

  // ---------- Оглушение ----------
  const stunStar = () => stunStar.cv || (stunStar.cv = layer(96, 96, (c) => { c.translate(48, 48); c.lineJoin = 'round'; c.beginPath(); starPath(c, 0, 0, 36, 16, 5); c.lineWidth = 11; c.strokeStyle = '#3d1c1c'; c.stroke(); const g = c.createLinearGradient(18, -34, -14, 34); g.addColorStop(0, '#fffbd0'); g.addColorStop(0.45, '#ffcf3c'); g.addColorStop(1, '#d9701c'); c.fillStyle = g; c.fill(); c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.moveTo(0, -30); c.lineTo(8, -10); c.lineTo(0, -4); c.lineTo(-7, -10); c.fill(); c.fillStyle = 'rgba(150,50,40,.35)'; c.beginPath(); c.moveTo(-34, -11); c.lineTo(0, 2); c.lineTo(-21, 29); c.lineTo(-15, 5); c.fill(); }));
  G.drawStun = (c, x, y, time) => {
    c.save(); c.translate(x, y); c.rotate(Math.sin(time / 520) * 0.09); c.lineCap = 'round'; const w = time / 260;
    for (let i = 0; i < 3; i++) { const a = w + i * TAU / 3; for (let j = 0; j < 5; j++) { c.globalAlpha = 0.6 - j * 0.11; c.strokeStyle = '#ffe08a'; c.lineWidth = 4.4 - j * 0.75; c.beginPath(); c.ellipse(0, 0, 40, 11, 0, a - 0.24 * (j + 1), a - 0.24 * j); c.stroke(); } } c.globalAlpha = 1;
    for (const i of [0, 1, 2].sort((p, q) => Math.sin(w + p * TAU / 3) - Math.sin(w + q * TAU / 3))) { const a = w + i * TAU / 3, d = Math.sin(a), s = 13 + d * 3.6; c.save(); c.translate(Math.cos(a) * 40, d * 11); c.rotate(Math.sin(time / 190 + i * 2) * 0.45); c.globalAlpha = 0.8 + d * 0.2; c.drawImage(stunStar(), -s, -s, s * 2, s * 2); c.restore(); }
    c.strokeStyle = '#e9ddff'; c.lineWidth = 2.6; c.globalAlpha = 0.85; c.beginPath(); for (let i = 0; i <= 26; i++) { const a = i * 0.42 + time / 170, r = i * 0.44; c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.5 - 3); } c.stroke(); c.restore();
  };
})(globalThis.G);

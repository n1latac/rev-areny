// Персонажи: анатомия, лица, броня, порча, чемпионы, иконки брони.
// Боец рисуется в общий offscreen-слой, затем по силуэту проходит тёплый и холодный контровой свет.
// Свет справа сверху в координатах экрана: у бойца, смотрящего влево (dir = -1), освещена спина.
(function (G) {
  const { PI } = G.D, lerp = G.lerp, TAU = PI * 2, H = PI / 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), hyp = Math.hypot, sin = Math.sin, cos = Math.cos;
  // Текущее состояние рисования: контекст, вектор света в локальных координатах, время, запаздывание ткани и волос
  let c, lx = 0.8, ly = -0.6, T = 0, S = null;

  // ---------- Цвет ----------
  const memo = (fn) => { const m = new Map(); return (...a) => { const k = a.join('|'); let v = m.get(k); if (v === undefined) { if (m.size > 600) m.clear(); m.set(k, (v = fn(...a))); } return v; }; };
  const ch = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const mx = memo((a, b, t) => { const p = ch(a), q = ch(b); return '#' + p.map((v, i) => Math.round(lerp(v, q[i], t)).toString(16).padStart(2, '0')).join(''); });
  const SHD = '#2a1b3d', SUN = '#ffe2ad';
  // Палитра формы: блик, свет, полутон, тень, глубокая тень, контур, холодный рефлекс
  const pal = memo((h) => ({ hi: mx(h, '#fff3d8', 0.6), l: mx(h, SUN, 0.32), m: h, s: mx(h, SHD, 0.4), d: mx(h, SHD, 0.66), ln: mx(h, '#170b1c', 0.8), rx: mx(mx(h, SHD, 0.35), '#8a96ea', 0.4) }));
  const matPal = memo((t) => { if (TP[t]) return TP[t]; const m = G.MATERIALS[t] || G.MATERIALS[4]; return { hi: mx(m[1], '#ffffff', 0.45), l: m[1], m: m[0], s: mx(m[2], SHD, 0.15), d: mx(m[2], SHD, 0.55), ln: mx(m[2], '#120a1a', 0.68), rx: mx(m[2], '#8a96ea', 0.45), t: m[3] }; });
  const metPal = memo((h, l, d, t) => ({ hi: mx(l, '#ffffff', 0.5), l, m: h, s: mx(d, SHD, 0.15), d: mx(d, SHD, 0.55), ln: mx(d, '#120a1a', 0.7), rx: mx(d, '#8a96ea', 0.45), t: t || l }));
  const IRON = metPal('#7d858c', '#c2cad1', '#444a54', '#b5653a'), GOLD = metPal('#dba62c', '#ffe58a', '#85570f', '#a3162a'), BRASS = metPal('#b98a45', '#ecc987', '#64451c'), ICEM = metPal('#6f9cc4', '#d7efff', '#32548a', '#dff6ff'), SOOT = metPal('#55505c', '#a8a0ac', '#28242f', '#ff5a1f'), SEA = metPal('#a9803f', '#e8cd8a', '#4f4a2c', '#4a9a84'), VIP = metPal('#5f8a5a', '#cfe39a', '#28483a', '#d9b04a');
  // Палитры именного снаряжения: чемпионы и полубоссы
  const TP = { boar: IRON, hook: SEA, frost: ICEM, cobra: GOLD, forge: SOOT, laurel: GOLD, net: SEA, viper: VIP, stove: SOOT };
  const lvl = (v) => (typeof v === 'string' ? 4 : v || 0);
  const LEATHER = '#7a4a28', BONE = '#d8c8a2', EMB = '#ff5a1f', HOT = '#ffc04a';

  // ---------- Пути ----------
  const pc = new Map();
  const P = (s) => { let p = pc.get(s); if (!p) pc.set(s, (p = new Path2D(s))); return p; };
  // Гладкая кривая через точки
  function sm(a, open) {
    const p = new Path2D(), n = a.length, g = (i) => (open ? a[clamp(i, 0, n - 1)] : a[(i + n) % n]); p.moveTo(a[0][0], a[0][1]);
    for (let i = 0; i < (open ? n - 1 : n); i++) { const q = g(i - 1), r = g(i), s = g(i + 1), t = g(i + 2); p.bezierCurveTo(r[0] + (s[0] - q[0]) / 6, r[1] + (s[1] - q[1]) / 6, s[0] - (t[0] - r[0]) / 6, s[1] - (t[1] - r[1]) / 6, s[0], s[1]); }
    if (!open) p.closePath(); return p;
  }
  const poly = (a) => { const p = new Path2D(); a.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); return p; };
  // Локальная система координат; свет поворачивается вместе с ней
  function fr(x, y, r, sx, sy, fn) {
    const ox = lx, oy = ly, C = cos(r), Q = sin(r); c.save(); c.translate(x, y); if (r) c.rotate(r); if (sx !== 1 || sy !== 1) c.scale(sx, sy);
    lx = (ox * C + oy * Q) * Math.sign(sx); ly = (-ox * Q + oy * C) * Math.sign(sy); fn(); lx = ox; ly = oy; c.restore();
  }

  // ---------- Кисти ----------
  // Живой контур: толще со стороны тени, тоньше на свету
  function ink(p, pl, w = 1.7) { c.save(); c.translate(-lx * w * 0.55, -ly * w * 0.55); c.strokeStyle = pl.ln; c.lineWidth = w * 2; c.lineJoin = 'round'; c.stroke(p); c.restore(); }
  // Серповидная полоса внутри формы: форма минус она же со сдвигом
  function cres(p, x, y, col, a) { const q = new Path2D(); q.rect(-500, -500, 1000, 1000); q.addPath(p, { a: 1, b: 0, c: 0, d: 1, e: x, f: y }); c.globalAlpha = a; c.fillStyle = col; c.fill(q, 'evenodd'); }
  function shadeIn(p, pl, k, fn) {
    c.save(); c.clip(p);
    cres(p, lx * k * 1.7, ly * k * 1.7, pl.s, 0.5); cres(p, lx * k * 0.85, ly * k * 0.85, pl.s, 0.75); cres(p, lx * k * 0.34, ly * k * 0.34, pl.rx, 0.75);
    cres(p, -lx * k * 0.55, -ly * k * 0.55, pl.l, 0.75); c.globalAlpha = 1; if (fn) fn(); c.restore();
  }
  // Матовая форма: кожа, ткань, дерево
  function form(p, pl, k = 5, w = 1.7, fn) { if (w) ink(p, pl, w); c.fillStyle = pl.m; c.fill(p); shadeIn(p, pl, k, fn); }
  // Металл: полосы отражений поперёк света, r радиус формы вокруг (x, y)
  function met(p, pl, r = 14, x = 0, y = 0, w = 1.7, fn) {
    ink(p, pl, w); const g = c.createLinearGradient(x + lx * r, y + ly * r, x - lx * r, y - ly * r);
    g.addColorStop(0, pl.l); g.addColorStop(0.16, pl.hi); g.addColorStop(0.3, pl.l); g.addColorStop(0.46, pl.m); g.addColorStop(0.7, pl.s); g.addColorStop(0.86, pl.d); g.addColorStop(1, pl.rx);
    c.fillStyle = g; c.fill(p); c.save(); c.clip(p); cres(p, lx * 1.6, ly * 1.6, pl.rx, 0.7); cres(p, -lx * 1.5, -ly * 1.5, pl.hi, 0.85); c.globalAlpha = 1; if (fn) fn(); c.restore();
  }
  // Мазок с утончением к концам: x0, y0, контрольная точка, x1, y1, толщина
  const brush = (q, a, w) => { const [x0, y0, cx, cy, x1, y1] = a, dx = x1 - x0, dy = y1 - y0, l = hyp(dx, dy) || 1, k = a[6] || w, nx = (-dy / l) * k, ny = (dx / l) * k; q.moveTo(x0, y0); q.quadraticCurveTo(cx + nx, cy + ny, x1, y1); q.quadraticCurveTo(cx - nx, cy - ny, x0, y0); };
  function br(col, w, list, a = 1) { const q = new Path2D(); for (const s of list) brush(q, s, w); c.globalAlpha = a; c.fillStyle = col; c.fill(q); c.globalAlpha = 1; }
  function line(p, col, w = 1.5, a = 1) { c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.stroke(typeof p === 'string' ? P(p) : p); c.globalAlpha = 1; }
  function fill(p, col, a = 1) { c.globalAlpha = a; c.fillStyle = col; c.fill(typeof p === 'string' ? P(p) : p); c.globalAlpha = 1; }
  const dot = (x, y, r, col, a = 1) => { c.globalAlpha = a; c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.globalAlpha = 1; };
  function rivets(l, pl, r = 1.5) { for (const [x, y] of l) { dot(x - lx * 0.6, y - ly * 0.6, r + 0.7, pl.ln); dot(x, y, r, pl.l); dot(x + lx * r * 0.35, y + ly * r * 0.35, r * 0.45, pl.hi); } }
  // Царапины и потёртости, детерминированные
  function wear(n, seed, x, y, w, h, col, a = 0.5) { const q = new Path2D(); let s = seed * 7919 + 13; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const X = x + r() * w, Y = y + r() * h, L = 2 + r() * 6, A = r() * 3; brush(q, [X, Y, X + cos(A) * L * 0.5, Y + sin(A) * L * 0.5, X + cos(A) * L, Y + sin(A) * L], 0.7); } c.globalAlpha = a; c.fillStyle = col; c.fill(q); c.globalAlpha = 1; }
  function specks(n, seed, x, y, w, h, col, a, R = 1.2) { c.globalAlpha = a; c.fillStyle = col; c.beginPath(); let s = seed * 104729 + 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const X = x + r() * w, Y = y + r() * h, z = R * (0.4 + r()); c.moveTo(X + z, Y); c.arc(X, Y, z, 0, TAU); } c.fill(); c.globalAlpha = 1; }
  const glowSp = memo((col) => { const k = document.createElement('canvas'); k.width = k.height = 64; const x = k.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32), [r, v, b] = ch(col); g.addColorStop(0, `rgba(${r},${v},${b},1)`); g.addColorStop(0.35, `rgba(${r},${v},${b},.45)`); g.addColorStop(1, `rgba(${r},${v},${b},0)`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return k; });
  const glow = (x, y, r, col, a = 1) => { c.save(); c.globalAlpha = a; c.globalCompositeOperation = 'lighter'; c.drawImage(glowSp(col), x - r, y - r, r * 2, r * 2); c.restore(); };
  const pulse = (o = 0) => 0.78 + 0.22 * sin(T / 260 + o);
  // Раскалённая трещина
  function crack(s, w = 1.6, col = EMB, hot = HOT) { const p = typeof s === 'string' ? P(s) : s; line(p, '#17101f', w * 2.6, 0.8); line(p, col, w * 1.5); line(p, hot, w * 0.6, pulse()); }
  // Рог или шип: x, y основание, a угол, L длина, w ширина, b изгиб
  function horn(x, y, a, L, w, b, pl = pal(BONE), rings = 5) {
    const A = [], B = [], C = []; let X = x, Y = y, t = a; const n = 8;
    for (let i = 0; i <= n; i++) { const k = i / n, r = w * (1 - Math.pow(k, 1.25)) * 0.5, nx = -sin(t) * r, ny = cos(t) * r; A.push([X + nx, Y + ny]); B.unshift([X - nx, Y - ny]); C.push([X, Y, nx, ny]); X += (cos(t) * L) / n; Y += (sin(t) * L) / n; t += b / n; }
    form(sm(A.concat(B)), pl, w * 0.3, 1.5, () => { for (let i = 1; i < Math.min(rings, 8); i++) { const q = C[i]; br(pl.d, 0.9, [[q[0] + q[2], q[1] + q[3], q[0] + 2, q[1] + 1, q[0] - q[2], q[1] - q[3]]], 0.7); } });
  }
  // Пряди: [x, y, угол, длина, ширина, изгиб]; sw влияние движения
  function locks(list, pl, sw = 1, w = 1.4) {
    const q = new Path2D(), hl = new Path2D(), L = S ? S.dyn : { hx: 0, hy: 0 };
    list.forEach(([x, y, a, l, W, b = 0], i) => {
      const k = (l / 40) * sw, wx = L.hx * k * 20 + sin(T / 430 + i * 0.7) * k * 1.8, wy = L.hy * k * 9, a2 = a + b, mxx = x + cos(a) * l * 0.55, my = y + sin(a) * l * 0.55, ex = mxx + cos(a2) * l * 0.5 + wx, ey = my + sin(a2) * l * 0.5 + wy, nx = -sin(a) * W * 0.5, ny = cos(a) * W * 0.5, qx = mxx + wx * 0.3, qy = my + wy * 0.3;
      const u = cos(a) * W * 0.45, v = sin(a) * W * 0.45; q.moveTo(x - u, y - v); q.quadraticCurveTo(x + nx, y + ny, x + nx + u, y + ny + v); q.quadraticCurveTo(qx + nx * 1.2, qy + ny * 1.2, ex, ey); q.quadraticCurveTo(qx - nx * 1.2, qy - ny * 1.2, x - nx + u, y - ny + v); q.quadraticCurveTo(x - nx, y - ny, x - u, y - v); q.closePath();
      hl.moveTo(x, y); hl.quadraticCurveTo(qx + lx * W * 0.12, qy + ly * W * 0.12, (qx + ex) / 2, (qy + ey) / 2);
    });
    ink(q, pl, w); c.fillStyle = pl.m; c.fill(q); shadeIn(q, pl, 2.4); line(hl, pl.l, 1.1, 0.75);
  }
  // ---------- Голова ----------
  // Система координат головы: центр (0,0), череп примерно -30..31 по x, -46..32 по y, взгляд вправо в три четверти
  const HEAD = [[-19, 22], [-24, 8], [-29, -10], [-26, -31], [-9, -45], [11, -45], [24, -35], [29, -20], [27.5, -9], [30, 1], [28, 15], [22, 29], [10, 33], [-4, 29], [-13, 17]];
  const seedOf = (k) => { let n = 7; for (const s of (k.skin || '') + (k.hairCol || '') + (k.hair | 0) + (k.beard | 0)) n = (n * 31 + s.charCodeAt(0)) % 9973; return n; };
  // Глаз: g цвет свечения или null
  function eye(x, y, w, h, m, pl, g, look = 1) {
    fill(sm([[x - w - 2, y], [x, y - h - 4], [x + w + 2, y - 1], [x, y + h + 3]]), pl.d, 0.5);
    if (m === 'hurt') { br(pl.ln, 1.5, [[x - w, y - 3, x, y - 1, x + w, y], [x - w, y + 3, x, y + 1, x + w, y]]); return; }
    if (m === 'shut') { br(pl.ln, 1.6, [[x - w - 1, y, x, y + 4, x + w + 1, y - 0.5]]); return; }
    const big = m === 'yell' ? 1.25 : 1, p = new Path2D(`M${x - w},${y + 1} Q${x - 1},${y - h * 1.5 * big} ${x + w},${y - 0.5} Q${x + 1},${y + h * 1.35} ${x - w},${y + 1}Z`);
    if (g) { fill(p, '#1c0a14'); c.save(); c.clip(p); fill(p, g); dot(x + look, y, 1.5, '#fff6d0'); c.restore(); line(p, pl.ln, 1.2); glow(x, y, 12, g, 0.5 * pulse()); }
    else { fill(p, '#efe3d0'); c.save(); c.clip(p); fill(`M${x - w},${y - h} h${w * 2} v${h * 0.7} h${-w * 2}Z`, pl.d, 0.5); dot(x + 1.2 * look, y, 2.9, '#4a3320'); dot(x + 1.2 * look, y, 1.6, '#120a10'); c.restore(); dot(x + 1.2 * look + lx * 1.2, y - 1.3, 0.8, '#fff'); }
    br(pl.ln, 1.7, [[x - w - 1.2, y + 0.6, x - 0.5, y - h * 1.7 * big, x + w + 1.2, y - 1]]); br(pl.ln, 0.6, [[x - w, y + 1.4, x, y + h * 1.5, x + w, y]], 0.8);
  }
  // Рот: teeth клыки 0..1
  function mouth(m, pl, x = 0, y = 0, fang = 0) {
    c.save(); c.translate(x, y);
    if (m === 'yell' || m === 'hurt') {
      const o = m === 'yell' ? P('M5,15 Q14,11 26,14 Q28,22 21,27 Q12,28 7,23Z') : P('M7,17 Q15,14 25,16 Q26,22 20,24 Q12,25 8,22Z');
      ink(o, pl, 1.1); fill(o, '#4a0f1a'); c.save(); c.clip(o); fill('M2,8 h28 v9.5 q-14,-3 -28,0Z', '#efe2c4'); line('M9,12v6M13,11v6M17.5,11v6M22,11v6', '#9a8468', 0.8); fill('M9,30 Q15,19 22,30Z', '#a8384a'); fill('M6,26 h20 v-2.6 q-10,2.6 -20,0Z', '#d9c9a8'); c.restore();
      br(pl.s, 1.2, [[2, 11, 1, 18, 5, 25]], 0.9);
    } else if (m === 'win') { fill('M6,15 Q16,20 26,13 Q24,23 16,23 Q9,22 6,15Z', '#4a0f1a'); fill('M8,16.4 Q16,20 25,14.4 Q24,18.5 16,20 Q10,19 8,16.4Z', '#efe2c4'); br(pl.ln, 1.2, [[4, 13, 15, 22, 27, 11.5]]); }
    else { br(pl.ln, 1.25, [[6, 19, 14, 16, 25, 18.6]]); br(pl.s, 1.3, [[10, 23.5, 16, 25, 22, 22.8]], 0.8); br(pl.l, 0.9, [[11, 21.4, 16, 22, 22, 20.8]], 0.7); br(pl.ln, 0.8, [[5, 17.5, 4.4, 19.6, 6, 21.4]], 0.8); }
    if (fang) for (const X of [9, 22]) horn(X, 21, -H - (X > 15 ? -0.12 : 0.12), 5 + fang * 8, 4.6, 0, pal('#e8dcbc'), 0);
    c.restore();
  }
  const nose = (pl, big = 0) => {
    fill(`M18,-13 C20,-5 ${29 + big},1 ${31 + big},6 C${31 + big},10 25,11 19,9 C15,8 16,3 17,-1Z`, pl.m); fill('M18,-12 C18,-4 25,1 29,5 C25,5 21,4 18.6,0Z', pl.l, lx > 0 ? 0.9 : 0.45); fill('M15,6 C18,9 24,9 30,8 C27,12 19,12 15,9Z', pl.s, 0.9);
    br(pl.ln, 1.1, [[20, -11, 23 + big * 0.5, -1, 31 + big, 5], [31 + big, 5, 32 + big, 9.5, 25, 10.4], [16.2, 5, 13.6, 9.6, 18.6, 10]]); dot(22.5, 9.4, 1.3, pl.ln, 0.85);
  };
  const browLines = (pl, m) => { const u = m === 'yell' ? -2 : m === 'hurt' ? 2 : 0; br(pl.s, 1.6, [[-1, -20, 8, -20 + u, 15, -15], [20, -15, 25, -20 + u, 29, -19]], 0.8); br(pl.ln, 0.8, [[15.4, -21, 14.4, -17, 16, -14], [19, -21, 19.8, -17.6, 18.6, -14.4]], 0.7); br(pl.s, 0.8, [[0, -30, 12, -34, 24, -29], [2, -25.5, 12, -28, 25, -24.5]], 0.55); };
  const brows = (col, m, w = 3.4) => { const i = m === 'hurt' ? 3 : 0, o = m === 'win' ? -3 : 0; br(col, w, [[-3, -14 + i + o, 6, -20.5 + o, 16.5, -10.5 - i], [18.5, -10.5 - i, 23, -17.5 + o, 31, -16 + i + o]]); };
  const ear = (pl, pointed = 0) => { const p = pointed ? new Path2D(`M-15,5 C-20,-2 ${-22 - pointed * 14},${-12 - pointed * 8} ${-26 - pointed * 16},${-14 - pointed * 14} C-18,-16 -9,-14 -7,-6 C-6,2 -10,8 -15,5Z`) : P('M-14,8 C-19,4 -20,-9 -13,-12 C-6,-13 -5,-4 -8,1 C-9,6 -11,10 -14,8Z'); form(p, pl, 2, 1.2, () => br(pl.d, 1.3, [[-15, -7, -8, -10, -10, 1], [-13, -4, -14, 1, -12, 5]], 0.8)); };

  const HAIR = {
    // задний слой причёски
    back(k, pl, helm) {
      if (k.hair === 3) locks([[-20, -14, 1.95, 62, 17, -0.3], [-24, -6, 2.15, 58, 15, -0.35], [-14, 4, 1.8, 58, 16, -0.2], [-20, 6, 2.0, 66, 14, -0.45], [-10, 14, 1.7, 48, 13, -0.1]], pl, 1);
      if (k.hair === 2) { const y = helm ? 6 : -22; locks([[-26, y, 2.7, 46, 14, -1.0], [-27, y + 2, 2.5, 60, 12, -1.0], [-25, y + 5, 2.2, 46, 11, -0.7], [-26, y - 1, 2.9, 34, 10, -1.2]], pl, 1.3); }
    },
    front(k, pl) {
      if (k.hair === 1) {
        locks([[-20, -26, 2.4, 22, 12, -0.6], [-26, -14, 2.2, 20, 11, -0.7], [-24, -4, 1.9, 18, 10, -0.5]], pl, 0.3);
        form(P('M-9,-2 L-11,-12 L-16,-4 L-19,3 L-24,-1 L-26,7 C-35,-4 -37,-26 -29,-38 L-36,-42 L-24,-45 L-27,-52 L-13,-52 L-12,-59 L2,-55 L8,-61 L15,-53 L25,-55 L25,-47 L35,-43 C35,-37 34,-32 31,-23 L27,-31 L24,-23 L18,-33 L13,-24 L6,-33 L1,-22 L-4,-29 L-6,-14Z'), pl, 4, 1.6, () => br(pl.l, 1.5, [[-22, -36, -6, -52, 14, -45], [-27, -22, -26, -36, -14, -44], [2, -40, 12, -46, 24, -40]], 0.75));
        
      } else if (k.hair === 2) {
        form(P('M-7,-8 C-12,-14 -17,-8 -18,1 C-24,4 -27,0 -29,-8 C-35,-30 -24,-50 0,-52 C20,-53 32,-42 31,-27 C26,-34 14,-34 6,-29 C-1,-25 -5,-18 -7,-8Z'), pl, 4, 1.6, () => { br(pl.d, 1, [[28, -34, 4, -46, -25, -26], [16, -36, -4, -40, -26, -16], [4, -30, -10, -30, -24, -8]], 0.8); br(pl.l, 1.2, [[24, -41, 2, -52, -20, -36], [10, -38, -8, -42, -24, -24]], 0.8); });
        form(P('M-31,-26 L-23,-31 L-20,-22 L-28,-17Z'), pal('#8b2f2a'), 2, 1.2); locks([[24, -36, 1.1, 20, 6, 0.4]], pl, 0.5);
      } else if (k.hair === 3) {
        form(P('M-6,4 C-7,-10 -8,-18 -4,-26 C4,-34 14,-34 20,-41 C24,-37 29,-30 31,-20 C36,-36 26,-54 2,-54 C-24,-54 -38,-32 -31,-4 C-29,6 -26,14 -20,20 C-16,12 -10,14 -6,4Z'), pl, 4, 1.6, () => { br(pl.d, 1.1, [[18, -44, -8, -44, -18, -8], [12, -46, -18, -46, -26, -8], [16, -44, -4, -36, -12, -4]], 0.8); br(pl.l, 1.3, [[14, -49, -16, -50, -28, -20], [16, -42, -2, -40, -10, -14]], 0.8); });
        locks([[-15, -14, 1.5, 60, 13, 0.25], [-9, -20, 1.45, 52, 10, 0.3]], pl, 0.7, 1.1);
      } else if (k.hair === 4) {
        fill('M-14,-4 C-28,-14 -30,-32 -14,-42 C0,-48 18,-46 26,-34 C10,-38 -8,-28 -14,-4Z', pl.d, 0.5);
        { const w = S ? S.dyn.hx * 6 : 0, q = []; for (let i = 0; i <= 14; i++) { const a = -3.1 + i * 0.16, r = i % 2 ? 40 : 58 + sin(i * 2.1) * 5 + sin(T / 210 + i) * 1.2; q.push([cos(a) * r * 0.86 - 3 + (i % 2 ? 0 : w - 5), sin(a) * r - 15]); } for (let i = 8; i >= 0; i--) { const a = -3.0 + i * 0.25; q.push([cos(a) * 27 - 1, sin(a) * 28 - 14]); } form(poly(q), pl, 5, 1.8, () => { const l = []; for (let i = 0; i < 12; i++) { const a = -3.0 + i * 0.19; l.push([cos(a) * 25 - 2, sin(a) * 27 - 14, cos(a) * 34 - 4, sin(a) * 40 - 14, cos(a) * 42 - 7, sin(a) * 52 - 15]); } br(pl.d, 1.2, l, 0.8); br(pl.l, 0.9, l.map((s) => s.map((v, k) => v + (k % 2 ? 0 : 2.5))), 0.7); }); }
      } else if (!k.hair) { br(pal(k.skin).hi, 2.2, [[8, -40, 18, -39, 23, -31]], 0.55); }
    },
    beard(k, pl, m) {
      if (!k.beard) return;
      const o = m === 'yell' ? 3 : 0;
      if (k.beard === 1) form(new Path2D(`M-9,-2 L-6,8 C-1,14 5,13 9,12 L17,11 L28,11.5 L29,17 L25,${25 + o} L22,${31 + o} L18,${35 + o} L14,${39 + o} L10,${35 + o} L5,${37 + o} L1,32 L-5,31 L-7,25 L-13,21 L-12,12 L-15,8Z`), pl, 3.4, 1.4, () => br(pl.l, 0.9, [[-6, 10, 0, 22, 8, 32], [2, 16, 8, 26, 14, 34], [20, 16, 21, 24, 18, 31]], 0.7));
      else { locks([[-7, 14, 1.35, 34, 14, 0.2], [0, 22, 1.45, 42, 15, 0.1], [8, 25, 1.55, 48, 15, 0.05], [16, 24, 1.7, 40, 14, 0.1], [22, 18, 1.8, 28, 12, 0.2]], pl, 0.5); form(new Path2D(`M-9,-2 L-6,8 C-1,14 5,13 9,12 L17,11 L28,11.5 L29,18 L24,${27 + o} L16,${34 + o} L6,33 L-6,28 L-13,18 L-15,6Z`), pl, 3.4, 0.6, () => br(pl.l, 0.9, [[-6, 10, 0, 22, 8, 32], [2, 16, 8, 26, 14, 34], [20, 16, 21, 24, 18, 31]], 0.7)); }
    },
  };

  // Лицо обычного человека с порчей cr
  function face(k, pl, m, cr, helm) {
    const sd = seedOf(k), hp = pal(k.hairCol || '#3b2418'), g = cr > 0.3 ? (cr > 0.7 ? '#ff2a1a' : cr > 0.5 ? '#ff4a30' : '#ff7a4a') : null, blink = SHUT ? 'shut' : m;
    const skull = sm(HEAD);
    form(skull, pl, 6, 1.7, () => {
      fill('M-12,-8 C-4,2 2,6 4,16 C6,24 12,30 4,34 L-24,34 L-32,-8Z', pl.s, lx > 0 ? 0.42 : 0.2); // скула и челюсть
      br(pl.s, 3, [[-8, 6, 2, 8, 7, 17]], 0.55); br(pl.l, 2.4, [[-4, 2, 4, 4, 12, 3], [8, 27, 14, 30, 20, 25]], 0.6); fill('M3,-38 C12,-42 24,-36 26,-24 C18,-28 8,-28 1,-24Z', pl.l, 0.45);
      br(pl.d, 0.9, [[13.5, 9, 8, 12, 6, 17]], 0.6); if (sd % 3 === 0) br(pl.s, 0.8, [[30, -4, 26, -1, 22, 1], [-1, -2, 4, 1.6, 9, 1]], 0.8);
      specks(16, sd, -20, -10, 46, 38, pl.d, 0.3, 0.7);
      if (!k.beard && k.hair !== 3) specks(60, sd + 3, -10, 13, 36, 18, hp.d, 0.32, 0.7);
    });
    if (cr > 0.1) veins(P('M-20,16 C-16,8 -10,8 -7,0 M-14,10 C-6,12 -2,20 4,22 M-22,-22 C-16,-20 -14,-28 -8,-30 M-15,-24 L-11,-18 M26,14 C24,8 25,4 28,0'), cr);
    const ns = sd % 4 === 1 ? 2 : 0;
    eye(8, -5, 5.6, 3, blink, pl, g); if (k.patch) patch(); else eye(24, -5, 4.4, 2.9, blink, pl, g);
    nose(pl, ns); browLines(pl, m); HAIR.beard(k, hp, m); mouth(m, pl, 0, 0, cr > 0.65 ? cr * 0.4 : 0);
    brows(k.hair || k.beard ? hp.d : pl.d, m); ear(pl, cr > 0.5 ? cr : 0);
    if (sd % 5 < 2) { br(pl.d, 1.1, [[-2, -22, 6, -10, 4, 8]], 0.7); br(pl.l, 0.6, [[-0.6, -21, 7.4, -10, 5.4, 7]], 0.9); }
  }
  const patch = () => { line('M24,-12 C8,-24 -10,-26 -27,-24', '#1a1016', 3); form(P('M17,-13 C22,-16 30,-15 31,-10 C32,-3 29,3 24,3 C18,2 16,-5 17,-13Z'), pal('#33242a'), 2, 1.2); };
  function veins(p, cr, w = 1) { const hot = cr > 0.7; line(p, hot ? '#17101f' : '#3a1440', (hot ? 2.6 : 1.7) * w * (0.75 + cr * 0.5), clamp(0.35 + cr, 0, 0.9)); if (cr > 0.5) line(p, hot ? EMB : '#b3122e', 1 * w, clamp(cr * pulse(1), 0, 1)); }

  // Рога, растущие с порчей
  function hornsBack(cr) { if (cr < 0.35) return; const k = clamp((cr - 0.3) / 0.7, 0, 1), pl = pal(mx('#8a7a68', '#2a1a24', cr)); horn(20, -36, -1.0 - k * 0.1, 10 + k * 34, 7 + k * 6, -1.0 * k, pl); }
  function hornsFront(cr) { if (cr < 0.35) return; const k = clamp((cr - 0.3) / 0.7, 0, 1), pl = pal(mx('#9a8a76', '#33202a', cr)); horn(-10, -39, -2.0 - k * 0.45, 12 + k * 48, 9 + k * 8, 1.9 * k, pl, 7); if (cr > 0.75) { horn(-22, -26, -2.9, 14, 7, 0.8, pl, 3); horn(12, -43, -1.5, 9, 6, 0.3, pl, 3); } }

  // Кожа с учётом порчи: землистая, потом багрово-угольная
  const skinHex = memo((h, cr) => (cr < 0.05 ? h : cr < 0.5 ? mx(h, '#7a6a7c', cr * 0.75) : mx(mx(h, '#7a6a7c', 0.38), '#7c2233', (cr - 0.5) * 1.5)));
  const skinPal = (k) => pal(skinHex(k.skin, +(k.corrupt || 0).toFixed(2)));
  // ---------- Шлемы гладиаторов ----------
  // Общие части: купол, широкие поля, нащёчник, решётчатое забрало, назатыльник, гребень
  const BOWL = 'M-33,4 C-41,-26 -28,-54 1,-56 C26,-57 39,-42 37,-18 L20,-18 C6,-16 -8,-12 -14,-2 L-20,8Z';
  const bowl = (pl, fn) => met(P(BOWL), pl, 38, 0, -20, 1.8, () => { br(pl.s, 1.5, [[-37, -6, -6, -30, 38, -27]]); br(pl.hi, 0.9, [[-37, -10, -6, -34, 37, -31]]); wear(9, 3, -30, -52, 60, 34, pl.hi, 0.55); if (fn) fn(); });
  const nape = (pl) => met(P('M-31,-2 C-37,8 -46,13 -52,20 C-42,27 -24,24 -10,14 L-13,-4Z'), pl, 16, -30, 10, 1.6, () => { line('M-46,19 C-36,19 -24,15 -14,8', pl.s, 1.4); });
  const brim = (pl, col) => met(P('M-45,2 C-38,-13 -14,-21 8,-23 C28,-25 43,-25 53,-19 C51,-13 44,-12 36,-12 C16,-13 -8,-8 -22,3 C-30,10 -43,10 -45,2Z'), pl, 13, 4, -14, 1.7, () => { line('M-40,2 C-32,-9 -10,-16 10,-18 C28,-20 40,-20 49,-17.5', col || pl.s, col ? 2 : 1.3); });
  const cheek = (pl) => { met(P('M-17,-6 L-3,-13 C0,-3 1,5 8,12 L13,26 L3,33 C-8,28 -15,14 -17,-6Z'), pl, 18, -3, 10, 1.7, () => line('M-11,-3 C-8,10 -3,20 5,27', pl.s, 1.4)); rivets([[-10, -5], [4, 25]], pl, 1.3); };
  // Глаза за забралом: обычный блеск или жар порчи
  const peep = (cr, xs, y, r = 1.5) => { for (const x of xs) if (cr > 0.3) { dot(x, y, r + 1.2, '#ff3a26'); dot(x, y, r * 0.6, '#ffd9a0'); glow(x, y, 13, '#ff2a1a', pulse()); } else dot(x, y, r, '#cbb9a6', 0.55); };
  const VIS = 'M-14,-8 C2,-15 22,-18 38,-15 C42,-2 41,12 35,24 L22,38 C8,38 -4,32 -9,23 C-14,12 -16,2 -14,-8Z';
  // kind: grid решётка, holes круглые глазницы
  function visor(pl, cr, kind = 'grid') {
    met(P(VIS), pl, 34, 12, 8, 1.8, () => {
      br(pl.hi, 1, [[21, -15, 25, 10, 22, 36]]); br(pl.s, 1.5, [[19, -15, 22, 10, 19, 37], [-12, 14, 6, 14, 38, 8]]);
      for (const [x, y] of [[-2, 20], [4, 20], [10, 20], [1, 26], [7, 26], [13, 26], [27, 17], [32, 15.5], [27, 24]]) dot(x, y, 1.35, pl.ln);
      if (kind === 'grid') for (const q of ['M-9,-4 C0,-9 10,-11 17,-11 L18,9 C8,10 0,11 -7,12Z', 'M24,-12 L37,-12 C39,-5 39,1 38,5 L25,8Z']) { fill(q, '#150b16'); }
    });
    if (kind === 'grid') { peep(cr, [8, 30], -2); const g = P('M-8,2 C2,-1 10,-2 18,-2.4 M-7,7.5 C2,5 10,4 18,3.6 M-3,-8 L-1,12 M3,-10 L5,11 M9,-11 L11,10 M25,-4 L39,-5 M25,2 L39,0.6 M29,-13 L30,7 M34,-13 L35,6'); line(g, pl.ln, 2.8); line(g, pl.l, 1.4); }
    else for (const [x, r] of [[6, 7.4], [30, 5.8]]) { met(new Path2D(`M${x - r},-3 a${r},7.4 0 1,0 ${r * 2},0 a${r},7.4 0 1,0 ${-r * 2},0`), pl, 9, x, -3, 1.4); c.fillStyle = '#150b16'; c.beginPath(); c.ellipse(x, -3, r - 2.4, 4.8, 0, 0, TAU); c.fill(); peep(cr, [x + 1], -3, 1.7); }
    rivets([[-10, -2], [-7, 18]], pl, 1.5);
  }
  const CREST = [[20, -48], [16, -72], [-6, -82], [-32, -70], [-48, -42], [-50, -8], [-40, 8], [-34, -14], [-30, -34], [-14, -50]];
  const LOW = [[16, -50], [6, -66], [-14, -68], [-34, -54], [-45, -30], [-44, -6], [-36, 2], [-32, -20], [-26, -38], [-10, -50]];
  function crest(cols, pts) { const pl = pal(cols[0]), w = S ? S.dyn.hx * 8 : 0, q = pts.map(([x, y], i) => [x + (i > 3 && i < 8 ? w : 0), y]); form(sm(q), pl, 5, 1.8, () => { const l = []; for (let i = 0; i < 13; i++) { const a = -0.7 - i * 0.22; l.push([cos(a) * 28 - 4, sin(a) * 30 - 18, cos(a) * 42 - 8, sin(a) * 46 - 16, cos(a) * 62 - 12, sin(a) * 66 - 14]); } br(pl.d, 1.3, l, 0.9); br(mx(cols[1], SUN, 0.3), 0.8, l.map((s) => s.map((v, i) => v + (i % 2 ? 1 : 2.6))), 0.8); }); }
  // Металлический киль под гребнем
  const ridge = (pl, h = 0) => met(new Path2D(`M22,-46 C16,${-62 - h} -14,${-68 - h} -34,-46 C-43,-34 -46,-16 -41,0 L-31,-6 C-32,-32 -14,-50 14,-50Z`), pl, 26, -10, -40, 1.6, () => line(new Path2D(`M18,-49 C10,${-60 - h} -14,${-62 - h} -31,-43 C-39,-32 -41,-16 -37,-3`), pl.s, 1.5));
  const feather = (x, y, a, L, w, col) => fr(x, y, a, 1, 1, () => { const q = pal(col), l = []; for (let i = 1; i < 6; i++) l.push([L * i * 0.15, 0, L * (i * 0.15 + 0.1), -w * 0.25, L * (i * 0.15 + 0.16), -w * 0.5], [L * i * 0.15, 0, L * (i * 0.15 + 0.1), w * 0.2, L * (i * 0.15 + 0.14), w * 0.42]); form(new Path2D(`M0,0 C${L * 0.15},${-w * 0.8} ${L * 0.8},${-w * 0.75} ${L},${w * 0.12} C${L * 0.75},${w * 0.65} ${L * 0.2},${w * 0.6} 0,0Z`), q, 2.4, 1.4, () => br(q.d, 0.9, l, 0.7)); line(new Path2D(`M-3,0 Q${L * 0.5},${-w * 0.08} ${L * 0.96},${w * 0.1}`), q.l, 1.3); });
  const patina = (n, x, y, w, h) => specks(n, 4, x, y, w, h, '#4a9a84', 0.55, 1.7);
  const leaf = (x, y, a, L = 15, pl = GOLD) => fr(x, y, a, 1, 1, () => met(new Path2D(`M0,0 C${L * 0.3},-5.4 ${L * 0.75},-4 ${L},0 C${L * 0.75},4 ${L * 0.3},4.6 0,0Z`), pl, 6, L * 0.5, 0, 1.2, () => line(new Path2D(`M1,0 L${L - 2},0`), pl.s, 0.9)));

  // draw спереди, back за головой (качается), shut лицо скрыто, open лицо целиком открыто
  const HE = {
    1: { hair: true, draw() { const cl = pal('#c9b58e'); form(P('M-29,-15 C-14,-22 10,-27 31,-20 L30,-31 C12,-39 -12,-36 -29,-26Z'), cl, 3, 1.5, () => { br(cl.d, 0.9, [[-28, -20, 0, -30, 30, -24], [-27, -23, -6, -33, 14, -34]], 0.7); fill('M4,-32 C10,-35 16,-30 14,-25 C10,-21 4,-24 4,-32Z', '#8e1a22', 0.75); }); },
      back() { const w = S.dyn.hx * 14, cl = pal('#c9b58e'); form(new Path2D(`M-27,-22 C-38,-20 -44,-8 ${-52 + w},2 L${-44 + w},6 C-36,-4 -34,-10 -26,-16Z M-27,-22 C-36,-26 -44,-24 ${-55 + w},-18 L${-50 + w},-11 C-40,-18 -34,-18 -26,-17Z`), cl, 2, 1.3); } },
    2: { ear: true, draw(pl) { // варёная кожа: купол из клиньев, нащёчники, валик на лбу
      form(P('M-33,4 C-40,-26 -28,-53 1,-55 C26,-56 38,-41 36,-19 L20,-18 C6,-17 -6,-14 -9,-6 C-8,6 -4,14 6,22 L2,32 C-10,28 -18,18 -20,6 L-28,14 C-32,12 -33,8 -33,4Z'), pl, 5, 1.8, () => { line('M2,-56 C-6,-44 -8,-32 -6,-18 M-16,-50 C-24,-40 -28,-24 -27,-10 M20,-52 C22,-42 22,-32 20,-20', pl.d, 1.7); wear(14, 5, -30, -52, 62, 40, pl.d); wear(10, 9, -30, -52, 62, 40, pl.hi, 0.5); });
      form(P('M-36,-4 C-24,-20 10,-30 39,-25 L39,-15 C14,-20 -14,-12 -31,3Z'), pal('#6b3a20'), 3, 1.5, () => line('M-32,-3 C-18,-16 12,-24 38,-20', '#d9b98a', 1.1)); rivets([[-26, -6], [-12, -15], [4, -20], [20, -22], [34, -21], [-4, 18]], BRASS); } },
    3: { draw(pl, cr) { return HE.thraex.draw(pl, cr); }, back(pl) { HE.thraex.back(pl); } },
    4: { shut: true, draw(pl, cr) { HE.murm.draw(pl, cr); }, back(pl) { HE.murm.back(pl); } },
    5: { shut: true, draw(pl, cr) { HE.secutor.draw(pl, cr); }, back(pl) { HE.secutor.back(pl); } },
    6: { draw(pl) { // парадное золото: высокий гребень, перья, чеканка
      nape(pl); bowl(pl, () => { line('M-26,-20 C-30,-34 -20,-44 -10,-42 C-2,-40 -2,-30 -9,-30 C-14,-31 -13,-36 -9,-36 M6,-28 C4,-40 12,-48 20,-44 C26,-40 24,-32 18,-33', pl.s, 1.8); line('M-27,-21 C-31,-35 -21,-45 -11,-43 M5,-29 C3,-41 11,-49 19,-45', pl.hi, 0.8); }); cheek(pl); brim(pl, pl.t); for (const [x, a] of [[-26, -2.1], [-18, -2.0], [-10, -1.9], [-2, -1.75], [6, -1.62]]) leaf(x, -10 - (x + 26) * 0.32, a, 13, pl); form(P('M17,-40 L22,-33 L17,-25 L12,-33Z'), pal('#c01f3a'), 2, 1.2, () => dot(16, -35, 1.6, '#ffb0b8')); },
      back(pl) { feather(-26, -40, -2.25, 48, 15, '#efe4d0'); feather(-22, -44, -1.95, 50, 15, '#c9243a'); crest(['#a3162a', '#e0503f'], CREST); ridge(pl, 2); } },
    7: { shut: true, horned: true, draw(pl, cr) { // Бездна: шлем мурмиллона, который смотрит сам
      const b = pal('#4a3b52'); nape(pl); bowl(pl); visor(pl, 1); brim(pl, '#b3122e'); crack('M4,-54 L0,-44 L6,-38 L1,-30 M-20,-46 L-14,-36 L-19,-26 M-8,18 L-2,22 L-4,30 M30,14 L33,20', 1.1); for (const x of [8, 30]) glow(x, -2, 16, EMB, pulse()); horn(27, -40, -0.95, 40, 13, -1.5, b, 6); horn(-14, -44, -2.3, 60, 17, 1.9, b, 8); horn(-29, -20, -2.9, 18, 9, 0.8, b, 4); }, back(pl) { crest(['#4a1026', '#b3122e'], LOW); ridge(pl); } },
    // --- школы гладиаторов ---
    murm: { shut: true, draw(pl, cr) { nape(pl); bowl(pl, () => { line('M-20,-14 C-26,-30 -14,-42 -2,-36 C4,-32 0,-24 -6,-27', pl.s, 1.6); }); visor(pl, cr); brim(pl); rivets([[-28, -6], [44, -18]], pl, 1.4); }, back(pl) { crest(['#8e1f22', '#d04a36'], CREST); ridge(pl); } },
    thraex: { ear: false, draw(pl) { // широкие поля, грифон на гребне, лицо открыто
      nape(pl); bowl(pl, () => patina(12, -34, -40, 40, 40)); cheek(pl); brim(pl); met(P('M-6,-56 C-2,-74 12,-88 32,-86 C48,-84 54,-70 48,-58 C44,-52 36,-54 37,-61 C38,-66 34,-70 28,-68 C20,-64 20,-56 21,-49Z'), pl, 20, 20, -68, 1.7, () => { line('M4,-58 C8,-72 20,-80 33,-79 C42,-77 46,-68 43,-60', pl.s, 1.5); dot(34, -73, 1.8, pl.ln); line('M0,-62 l8,3 M5,-70 l7,4 M13,-77 l5,5', pl.s, 1.3); }); }, back(pl) { crest(['#7a1f1f', '#c2553a'], LOW); ridge(pl, 6); } },
    secutor: { shut: true, draw(pl, cr) { // гладкий купол и малые глазницы: сети не за что зацепиться
      nape(pl); met(P('M-34,6 C-42,-26 -28,-55 2,-56 C27,-57 40,-42 39,-16 L20,-17 C4,-15 -8,-10 -12,2 L-18,12Z'), pl, 40, 0, -20, 1.8, () => { br(pl.hi, 1.4, [[-30, -20, -20, -46, 6, -50]]); wear(12, 8, -30, -52, 60, 36, pl.hi, 0.6); line('M-30,8 C-24,-12 4,-26 39,-23', pl.t, 2.2); }); visor(pl, cr, 'holes'); }, back(pl) { crest(['#a3162a', '#e0503f'], LOW.map(([x, y]) => [x, y - 3])); ridge(pl, 1); } },
    hoplo: { draw(pl) { nape(pl); bowl(pl, () => { fill('M12,-50 C22,-46 26,-38 24,-30 C16,-30 8,-34 6,-42Z', pl.s, 0.6); }); cheek(pl); brim(pl); }, back(pl) { feather(-20, -38, -2.5, 46, 14, '#e8dcc4'); feather(-16, -42, -2.15, 52, 14, '#3f6f8f'); feather(-10, -46, -1.8, 50, 14, '#e8dcc4'); ridge(pl); } },
    provoc: { shut: true, draw(pl, cr) { nape(pl); bowl(pl, () => line('M-34,0 C-22,-18 8,-28 38,-25', pl.t, 3)); visor(pl, cr, 'holes'); }, back() { feather(-22, -34, -2.3, 40, 13, '#d9c9a8'); } },
    // --- именные шлемы чемпионов ---
    boar: { shut: true, draw(pl, cr) {
      nape(pl); bowl(pl, () => { specks(20, 6, -34, -52, 66, 40, pl.t, 0.5, 1.6); }); for (const [x, y, a] of [[-24, -40, -2.3], [16, -51, -1.25]]) fr(x, y, a, 1, 1, () => met(P('M-4,-8 C8,-10 18,-6 24,0 C16,6 6,9 -4,8Z'), pl, 9, 8, 0, 1.5, () => fill('M2,-3 C8,-4 14,-2 18,0 C12,3 6,4 2,3Z', pl.ln, 0.8)));
      visor(pl, cr); brim(pl); met(P('M11,10 C14,4 30,3 34,8 C37,16 34,23 25,24 C15,25 9,19 11,10Z'), pl, 12, 23, 14, 1.6); dot(18, 15, 2.6, pl.ln); dot(28, 14, 2.4, pl.ln); const t = pal('#f3e8cc'); horn(4, 27, -0.1, 40, 11, -1.9, t, 4); horn(33, 25, 0.1, 30, 9, -1.8, t, 4); rivets([[-28, -6], [2, 27]], pl, 2); },
      back() { const h = pal('#7a3a1a'); locks([[14, -46, -1.35, 34, 12, -0.7], [6, -50, -1.6, 40, 13, -0.8], [-3, -51, -1.85, 42, 14, -0.8], [-12, -49, -2.1, 42, 14, -0.8], [-20, -43, -2.35, 40, 14, -0.8], [-27, -34, -2.6, 36, 14, -0.8], [-31, -22, -2.85, 34, 13, -0.8], [-32, -9, 3.0, 30, 12, -0.7]], h, 0.7); } },
    hook: { draw(pl) { nape(pl); bowl(pl, () => patina(34, -36, -54, 74, 52)); cheek(pl); brim(pl, pl.t); const b = pal('#e6dabc'); for (const [x, y, r] of [[-22, -30, 3.4], [-16, -24, 2.4], [-26, -22, 2.2], [28, -34, 2.6]]) { form(new Path2D(`M${x - r},${y} a${r},${r} 0 1,0 ${r * 2},0 a${r},${r} 0 1,0 ${-r * 2},0`), b, 1, 1); dot(x, y, r * 0.35, b.ln); } line('M12,-46 v12 M7,-42 h10 M5,-35 C6,-28 18,-28 19,-36', IRON.ln, 5); line('M12,-46 v12 M7,-42 h10 M5,-35 C6,-28 18,-28 19,-36', IRON.l, 2.6); },
      back(pl) { met(P('M20,-46 C14,-66 -6,-92 -34,-96 C-26,-84 -28,-76 -44,-72 C-34,-64 -38,-54 -52,-46 C-42,-40 -42,-28 -48,-14 L-34,-6 C-34,-32 -16,-50 12,-50Z'), pl, 34, -14, -56, 1.9, () => { line('M10,-52 C-2,-68 -14,-82 -28,-90 M2,-52 C-10,-64 -24,-72 -38,-72 M-10,-48 C-22,-54 -34,-52 -46,-47 M-20,-40 C-30,-40 -36,-34 -42,-22', pl.s, 2); patina(26, -52, -94, 70, 84); }); } },
    frost: { draw(pl) { nape(pl); bowl(pl, () => { line('M-22,-12 L-16,-24 L-24,-34 M-16,-24 L-6,-30 M8,-32 L14,-42 L6,-50 M14,-42 L24,-44', '#f2fbff', 1.2, 0.9); }); cheek(pl); brim(pl, '#f2fbff'); for (let i = 0; i < 8; i++) shard(-34 + i * 11, -1 - Math.min(i, 5) * 3.6 + (i > 5 ? 0 : 0), 1.6, 6 + (i * 5) % 6, 4); form(P('M16,-46 L22,-38 L16,-28 L10,-38Z'), ICE, 2, 1.3); },
      back(pl) { crest(['#dfe9f4', '#ffffff'], LOW); for (const [x, y, a, l, w] of [[14, -48, -1.2, 34, 11], [4, -52, -1.5, 46, 13], [-8, -52, -1.85, 52, 14], [-20, -46, -2.2, 48, 13], [-30, -34, -2.55, 40, 12], [-35, -20, -2.9, 30, 10]]) shard(x, y, a, l, w); ridge(pl); } },
    cobra: { half: true, draw(pl, cr) { // маска кобры: из-под неё видны человеческие рот и подбородок
      const g = pal('#2fae6a'); bowl(pl, () => scales(-40, -56, 40, 0, 8, pl.s, 0.8)); met(P('M-18,-10 C-4,-22 20,-26 40,-19 C46,-12 46,-4 42,2 L33,9 C28,4 22,3 18,7 L4,11 C-6,11 -14,6 -18,-10Z'), pl, 26, 12, -8, 1.8, () => { br(pl.s, 2, [[-14, -10, 4, -20, 18, -11], [22, -12, 32, -20, 42, -14]]); br(pl.hi, 1, [[-12, -13, 4, -23, 18, -14]]); dot(24, 1.5, 1.4, pl.ln); dot(31, 1, 1.3, pl.ln); });
      for (const [x, k] of [[7, 1], [32, 0.8]]) fr(x, -6, -0.12, k, k, () => { fill('M-9,1 C-5,-7 5,-7 10,1 C5,6 -4,6 -9,1Z', '#150b16'); fill('M-6.6,0.8 C-3,-4.6 4,-4.6 7.4,0.8 C3,4 -3,4 -6.6,0.8Z', '#ffd23c'); fill('M1,-4 C2.6,-1 2.6,1.6 1,3.8 C-.6,1.6 -.6,-1 1,-4Z', '#170b1c'); }); if (cr > 0.3) for (const x of [7, 32]) glow(x, -6, 13, '#ffd23c', 0.5 * pulse());
      for (const x of [9, 30]) horn(x, 8, H + (x < 20 ? 0.06 : 0.12), 15, 5, 0.25, pal('#f6eed6'), 0); form(P('M10,-46 C-4,-58 -4,-80 10,-88 C24,-84 30,-66 24,-46Z'), pal('#1f6a55'), 5, 1.6, () => { scales(-8, -92, 32, -40, 7, '#123a30', 0.9); }); met(P('M12,-46 C9,-58 9,-70 13,-80 C20,-88 36,-84 40,-74 C36,-70 28,-70 23,-71 C21,-62 22,-52 21,-44Z'), pl, 14, 20, -66, 1.6, () => { line('M12,-54 h9 M11,-60 h10 M11,-66 h11', pl.s, 1.2); line('M24,-74 L38,-75', pl.ln, 1.1); }); dot(26, -79, 1.9, '#a3162a'); form(P('M-8,-40 L-2,-35 L-8,-27 L-14,-34Z'), g, 1.8, 1.2); met(P('M-19,-8 L-7,-10 C-6,4 -4,12 0,20 L-6,30 C-14,22 -19,8 -19,-8Z'), pl, 14, -10, 10, 1.5, () => line('M-14,-4 C-12,10 -9,18 -5,24', '#1f7a6a', 2)); },
      back(pl) { const g = pal('#1f6a55'); form(sm([[4, -48], [-28, -52], [-56, -30], [-64, 4], [-54, 36], [-30, 58], [-8, 50], [-4, 10]]), g, 8, 2.1, () => { scales(-70, -56, 10, 62, 9, g.d, 0.9); line(sm([[0, -40], [-26, -43], [-48, -24], [-55, 4], [-46, 32], [-27, 49], [-10, 42]], true), pl.ln, 6.4); line(sm([[0, -40], [-26, -43], [-48, -24], [-55, 4], [-46, 32], [-27, 49], [-10, 42]], true), pl.m, 4); c.save(); c.translate(-38, 2); fill('M0,-15 C10,-13 10,11 0,15 C-10,11 -10,-13 0,-15Z', '#e0b23c'); fill('M0,-9 C6,-7 6,7 0,9 C-6,7 -6,-7 0,-9Z', '#7c1026'); c.restore(); }); form(sm([[26, -36], [44, -28], [53, -4], [47, 24], [32, 42], [20, 30]]), g, 6, 2, () => { scales(20, -40, 60, 48, 9, g.d, 0.9); line(sm([[30, -30], [42, -22], [47, -2], [41, 20], [31, 33]], true), pl.m, 3.6); }); } },
    forge: { shut: true, horned: true, draw(pl, cr) { // кованый шлем провокатора: щитки над глазами, жар изнутри
      const b = pal('#3a2a30'); nape(pl); horn(25, -40, -0.5, 40, 16, -1.6, b, 7); bowl(pl, () => { for (let i = 0; i < 26; i++) { const x = -34 + ((i * 29) % 70), y = -54 + ((i * 17) % 46); dot(x, y, 3, pl.d, 0.28); dot(x + 1, y - 1, 1.6, pl.l, 0.3); } }); met(P('M-37,-2 C-22,-20 10,-32 39,-28 L40,-17 C14,-20 -12,-10 -30,8Z'), pl, 12, 4, -14, 1.6); visor(pl, 1, 'holes'); rivets([[-26, -4], [-14, -12], [0, -18], [14, -22], [28, -23]], pl, 2.2); line('M0,28 L4,18 M7,30 L10,19 M14,31 L16,20 M28,26 L28,16 M33,21 L33,13', '#17101f', 4); line('M0,28 L4,18 M7,30 L10,19 M14,31 L16,20 M28,26 L28,16 M33,21 L33,13', EMB, 2.2, pulse()); crack('M-14,-50 L-8,-42 L-14,-34 M22,-50 L18,-42 L24,-34', 1.1); horn(-14, -38, -2.6, 62, 20, 2.4, b, 9); } },
    laurel: { hair: true, ear: true, draw(pl) { line('M-30,-8 C-26,-24 -4,-36 30,-29', pl.ln, 5); line('M-30,-8 C-26,-24 -4,-36 30,-29', pl.m, 2.6); for (let i = 0; i < 9; i++) { const k = i / 8, x = -30 + k * 56, y = -10 - Math.sin(k * 1.75) * 21, a = -0.75 + k * 0.62; leaf(x, y, a - 0.75, 17, pl); leaf(x + 1, y + 2, a + 0.6, 14, pl); } met(P('M25,-37 a6,6 0 1,0 12,0 a6,6 0 1,0 -12,0'), pl, 7, 31, -37, 1.4, () => dot(31, -37, 3, '#a3162a')); }, back() { const w = S.dyn.hx * 12, q = pal('#5a1a86'); form(new Path2D(`M-28,-10 C-40,-4 -46,8 ${-50 + w},24 L${-41 + w},23 C-37,10 -32,2 -26,-3Z M-28,-10 C-36,2 -36,14 ${-37 + w},32 L${-29 + w},28 C-29,14 -28,4 -24,-3Z`), q, 2, 1.3); } },
  };
  const helmOf = (f) => { const v = (f.worn && f.worn.head) || (f.armor && f.armor.head) || 0, g = f.look.gl; if (!v) return null; return Object.assign({ pl: matPal(v) }, typeof v === 'number' && v > 2 && v < 7 && HE[g] ? HE[g] : HE[v]); };
  // Стёжка ромбами: поддоспешник, набивные рукава
  const quilt = (x0, y0, x1, y1, s, col, a = 0.6) => { const q = new Path2D(), h = y1 - y0; for (let x = x0 - h; x < x1 + h; x += s) { q.moveTo(x, y0); q.lineTo(x + h, y1); q.moveTo(x + h, y0); q.lineTo(x, y1); } line(q, col, 1, a); };

  function headHuman(f, m, noBack, skin) {
    const k = f.look, h = helmOf(f), cr = k.corrupt || 0, pl = skin || skinPal(k), hp = pal(k.hairCol || '#3b2418'), hc = k.noHorn ? 0 : cr;
    if (!noBack) hairPart(f); hornsBack(h && h.horned ? 0 : hc);
    if (h && h.shut) { form(P('M-20,10 L-8,34 L18,34 L20,10Z'), pl, 4, 1.4); if (k.beard === 2) locks([[-2, 28, 1.4, 30, 13, 0.1], [7, 31, 1.5, 36, 14, 0], [16, 30, 1.7, 30, 12, 0.1]], hp, 0.5); }
    else { (k.fem ? faceF : face)(k, pl, m, cr, h); if (!h || h.hair) HAIR.front(k, hp); }
    if (h && h.ear) ear(pl); if (h) h.draw(h.pl, cr); hornsFront(h && h.horned ? 0 : hc);
  }
  // Женское лицо: мягче скулы, те же глаза и рот
  function faceF(k, pl, m, cr, helm) {
    const ice = k.form === 'frost', g = cr > 0.3 ? (ice ? '#8fe8ff' : '#ff4a30') : null, md = m === 'hurt' ? m : SHUT ? 'shut' : null, hp = pal(k.hairCol || '#3b2418');
    form(sm([[-16, 20], [-23, 4], [-27, -14], [-22, -33], [-6, -44], [12, -43], [24, -33], [27.5, -19], [26, -8], [28, 2], [24, 14], [17, 25], [9, 28], [0, 23], [-9, 14]]), pl, 5, 1.6, () => { fill('M-14,-6 C-2,2 2,10 6,28 L-24,28Z', pl.s, 0.32); br(pl.s, 2.2, [[-4, 5, 3, 7, 8, 15]], 0.55); if (ice) line('M-10,8 l6,-2 l3,5 M-4,6 l0,-7 M-20,-24 l7,2 l3,-6 M24,8 l-4,-3 l1,-5', '#f6fcff', 1.1, 0.95); });
    if (cr > 0.1 && !ice) veins(P('M-20,16 C-16,8 -10,8 -7,0 M-14,10 C-6,12 -2,20 4,22 M26,14 C24,8 25,4 28,0'), cr * 0.8);
    eye(8, -5.5, 5.8, 3.6, md, pl, g); eye(23, -5.5, 4.4, 3.3, md, pl, g); fill('M18,-11 C20,-4 26,1 27.5,5 C26,8 21,8 17,7Z', pl.l, 0.7); br(pl.ln, 0.9, [[20, -9, 23, -1, 28, 4], [28, 4, 28, 7.4, 22, 8]]); brows(hp.d, m, 2); br(ice ? '#3f6fb0' : '#8e1f2c', 1.6, [[2, 2, 8, 5, 13, 1]], 0.6);
    if (m) mouth(m, pl, 1, 0); else { fill('M9,17 C13,14 16,16 18,15 C21,15 23,16 24,17 C20,22 13,22 9,17Z', ice ? '#8a7aa8' : '#a8443c'); br(pl.ln, 0.8, [[9, 17, 16, 18, 24, 17]]); }
  }
  // ---------- Тело ----------
  // Кости: d = (sin a, cos a), передняя сторона n = (cos a, -sin a)
  const J = (q, a, l) => [q[0] + sin(a) * l, q[1] + cos(a) * l];
  // Силуэт конечности из двух костей по станциям [доля, вперёд, назад]
  function limbPath(p0, p1, p2, a1, a2, U, L, g) {
    const F = [], B = [], put = (o, q, a, [t, f, b]) => { const x = o[0] + (q[0] - o[0]) * t, y = o[1] + (q[1] - o[1]) * t, nx = cos(a), ny = -sin(a); F.push([x + nx * f * g, y + ny * f * g]); B.unshift([x - nx * b * g, y - ny * b * g]); };
    U.forEach((s) => put(p0, p1, a1 + (a2 - a1) * clamp(s[0] - 0.75, 0, 0.25) * 2, s)); L.forEach((s) => put(p1, p2, a2 - (a2 - a1) * clamp(0.2 - s[0], 0, 0.2) * 1.2, s)); return sm(F.concat(B));
  }
  const ARM_U = [[-0.22, 5, 6], [0, 9.5, 11], [0.25, 11.5, 11], [0.5, 10.5, 9.5], [0.7, 10, 9], [0.95, 7.2, 8]], ARM_L = [[0.14, 8, 9.5], [0.34, 9.2, 8.6], [0.62, 7, 6.6], [0.95, 4.8, 4.8]];
  const LEG_U = [[-0.12, 12, 13], [0.1, 14.5, 15.5], [0.35, 15, 13], [0.62, 12.5, 10.5], [0.86, 9.4, 8.6]], LEG_L = [[0.02, 9.4, 8.2], [0.16, 7.6, 10], [0.34, 6.8, 11.5], [0.6, 5.8, 7.6], [0.92, 5, 5.2]];
  const bone = (q, a, g, fn) => fr(q[0], q[1], H - a, 1, g, fn);
  // Тень, падающая от части тела на то, что уже нарисовано
  function cast(p, k = 6, a = 0.4) { c.save(); c.globalCompositeOperation = 'source-atop'; c.translate(-lx * k, -ly * k * 1.1); c.globalAlpha = a; c.fillStyle = SHD; c.fill(p); c.restore(); }

  // Кисть в системе рукояти (+x вдоль оружия): пальцы обхватывают древко
  function fist(pl, g, glove, claws = 0) {
    const q = glove || pl; form(P('M-8.5,-7 C-9,-10 8,-10.5 9,-7 L9,5 C8,8.5 -8,8.5 -9,5Z'), q, 2.6, 1.5);
    for (let i = 0; i < 4; i++) { const x = -6.4 + i * 4.3; form(P(`M${x - 2.3},-3 C${x - 2.6},-6.5 ${x + 2.4},-6.5 ${x + 2.3},-3 L${x + 2.2},4 C${x + 2},7.6 ${x - 2},7.6 ${x - 2.3},4Z`), q, 1.3, 0.9); if (claws) horn(x, 5.5, H + 0.3, 4 + claws * 7, 3.6, 0.7, pal('#2a1a24'), 0); }
    form(P('M4,-8.5 C9,-11 13,-7 11,-3 C9,0 5,1 2,-1 C1,-4 1,-7 4,-8.5Z'), q, 1.6, 1.1);
  }
  // Свободная кисть вдоль предплечья: open 0 кулак, 1 растопырена
  function hand(pl, open, glove, claws = 0) {
    const q = glove || pl, o = clamp(open, 0, 1);
    for (let i = 3; i >= 0; i--) {
      const y = -5 + i * 3.3, a = (i - 1.5) * 0.2 * o - (1 - o) * 1.15, l1 = 6.5, l2 = 6.5 - (i === 3 ? 1.6 : 0), x1 = 9 + cos(a * 0.6) * l1, y1 = y + sin(a * 0.6) * l1, b = a - 0.25 - (1 - o) * 1.3, x2 = x1 + cos(b) * l2, y2 = y1 + sin(b) * l2;
      const p = new Path2D(); p.moveTo(8, y); p.lineTo(x1, y1); p.lineTo(x2, y2); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = q.ln; c.lineWidth = 6.6; c.stroke(p); c.strokeStyle = i % 2 ? q.m : mx(q.m, q.s, 0.35); c.lineWidth = 4.2; c.stroke(p); line(p, q.l, 1, 0.5); if (claws) horn(x2, y2, b, 4 + claws * 8, 4, -0.7, pal('#2a1a24'), 0);
    }
    form(P('M-2,-5.4 C4,-7.5 10,-7.5 11.5,-5 C12.6,0 12,5 10,6.6 C5,7.4 0,6 -2,4.8Z'), q, 2.4, 1.4); if (!glove) fill('M-6,-3.6 L2,-4.4 L2,4 L-6,3.4Z', pl.m);
    form(sm([[2, -5], [6, -9 - o * 3], [10 + o * 2, -11 - o * 4], [12 + o, -9 - o * 3], [9, -5], [5, -2]]), q, 1.4, 1.1);
  }
  const FOOT = 'M-4.6,-6 C-6,-3 -11,1 -11,5 C-11,8 -9,9.5 -6,9.5 L20,9.5 C25,9 24,4 18,2 C12,0 7,-3 4.8,-6Z';
  // Босая или обутая стопа, щиколотка в (0,0), подошва на y = 9
  function foot(pl, t, cr) {
    if (t === 7) { const m = t === 7 ? matPal(7) : pl; (t === 7 ? met : form)(P('M-8,-7 C-12,0 -14,6 -12,9.5 L20,9.5 C24,6 18,1 10,-1 L7,-8Z'), m, t === 7 ? 14 : 4, t === 7 ? 4 : 1.7, 0); for (const x of [8, 14, 20]) horn(x, 5, 0.42, 13, 7, 0.4, pal('#2a1a24'), 0); horn(-10, 4, 2.7, 10, 6, -0.6, pal('#2a1a24'), 0); return; }
    form(P(FOOT), pl, 3, t === 0 || t === 1 ? 0 : 1.6, () => { br(pl.d, 1, [[-5, -2, -2, 1, -4, 5]], 0.6); br(pl.l, 1.2, [[5, -4, 10, 1, 17, 3]], 0.7); });
    br(pl.ln, 0.7, [[14, 4, 16, 6, 15, 9.5], [17, 4, 19, 6, 18.4, 9.5], [20.4, 5, 21.6, 7, 21, 9.5]], 0.9);
    footTop(pl, t, cr);
  }
  function footTop(pl, t, cr) {
    if (cr > 0.45 && t < 3) for (const x of [16, 20, 23]) horn(x, 6.5, 0.3, 10 * cr + 1, 3.5 + cr * 2, 0.4, pal('#2a1a24'), 0);
    if (!t) return; const id = typeof t === 'string', lt = pal(t === 1 ? '#8a5a30' : t === 2 ? '#6b3d20' : t === 6 || t === 'laurel' ? '#8e1f2c' : t === 'frost' ? '#e4e9f2' : t === 'viper' || t === 'cobra' ? '#2c4a34' : t === 'forge' ? '#2a1a1c' : '#5a3220');
    form(P('M-11.5,7 L24,7 L23,11 L-11.5,11Z'), lt, 1.4, 1);
    if (t === 1) { line('M8,-3 L13,8 M12,-1 L3,8 M-7,2 L8,-3 M16,2 l4,6', lt.ln, 4); line('M8,-3 L13,8 M12,-1 L3,8 M-7,2 L8,-3 M16,2 l4,6', lt.m, 2.8); return; }
    // калига: пятка и подъём в ремнях, пальцы открыты
    form(P('M-8,-10 C-8,-4 -12,1 -11.5,8 L-3,8 C-3,3 0,1 3,3 L4,8 L7.6,8 L7,1 L11,8 L14.6,8 L10.6,-1 L15,1.6 L17,8 L20,8 C20,3 14,-1 8.6,-4 L8,-10Z'), lt, 2.4, 1.4, () => { br(lt.l, 1.2, [[-7, -6, 0, -3, 8, -7]], 0.7); });
    if (t > 2 || id) { const m = matPal(t); met(P('M-9,-12 L9,-12 L9.4,-7.6 L-9.4,-7Z'), m, 8, 0, -10, 1.3); rivets([[-7, 4], [5, 5], [12.6, 5]], m, 1.2); }
  }

  // ---------- Броня рук и ног (в системе кости: x вдоль, −y вперёд) ----------
  // Маника: набегающие полосы от плеча к кисти. x0..x1 вдоль кости, w0..w1 полуширина
  function manica(pl, x0, x1, w0, w1, n, trim) { for (let i = n - 1; i >= 0; i--) { const a = x0 + ((x1 - x0) * i) / n, b = a + ((x1 - x0) / n) * 1.45, u = lerp(w0, w1, i / n), v = lerp(w0, w1, (i + 1) / n); met(new Path2D(`M${a},${-u} C${a + 2.6},${-u * 0.4} ${a + 2.6},${u * 0.4} ${a},${u} L${b},${v + 0.8} C${b + 3},${v * 0.4} ${b + 3},${-v * 0.4} ${b},${-v - 0.8}Z`), pl, 12, (a + b) / 2, 0, 1.2, () => { if (trim) line(new Path2D(`M${b - 1},${-v} C${b + 2},${-v * 0.4} ${b + 2},${v * 0.4} ${b - 1},${v}`), trim, 1.3); }); } }
  // Чешуйчатый рукав
  const squama = (pl, x0, x1, w0, w1, s = 6) => met(new Path2D(`M${x0},${-w0} C${lerp(x0, x1, 0.5)},${-w0 - 1.5} ${x1 - 4},${-w1 - 1} ${x1},${-w1} L${x1},${w1} C${x1 - 4},${w1 + 1} ${lerp(x0, x1, 0.5)},${w0 + 1.5} ${x0},${w0}Z`), pl, 14, (x0 + x1) / 2, 0, 1.6, () => { scales(x0 - 4, -18, x1 + 4, 18, s, pl.ln, 0.75); });
  const straps = (xs, col = '#4d2a18') => { const q = pal(col); for (const x of xs) form(new Path2D(`M${x},-12.6 C${x + 1.4},-5 ${x + 1.4},5 ${x},12.6 L${x + 4},12 C${x + 5.4},5 ${x + 5.4},-5 ${x + 4},-12Z`), q, 1.4, 1); };
  const bracer = (pl, col, fn) => { met(P('M3,-11 C14,-13 25,-9.6 32,-8.8 L34,0 L32,8.8 C22,10 11,12.4 3,11.6Z'), pl, 13, 16, 0, 1.7, fn); for (const x of [6, 27]) fill(new Path2D(`M${x},-14 h3 v28 h-3Z`), col, 0.9); };
  const FORE = {
    1(pl) { const q = pal('#d2c19c'); form(P('M8,-9.6 C16,-10 25,-7.4 32,-6 L33,5.6 C24,7 16,9.6 8,9.4Z'), q, 3, 1.3, () => { br(q.d, 0.8, [[8, -2, 12, -6, 18, -10], [8, 7, 15, 1, 22, -8], [14, 9, 20, 3, 27, -7], [20, 9, 26, 3, 32, -5]], 0.75); specks(9, 3, 8, -8, 24, 16, '#8e1a22', 0.5, 1.6); }); form(new Path2D(`M9,7 C6,14 ${10 + S.dyn.bx * 8},19 ${5 + S.dyn.bx * 14},25 L${10 + S.dyn.bx * 14},24 C14,18 12,12 13,7Z`), q, 1.5, 1); },
    2(pl) { form(P('M4,-11 C14,-13 25,-9 31,-7.5 L32,7 C23,9 12,12 4,11.4Z'), pl, 3.4, 1.6, () => { br(pl.d, 1, [[6, -12, 8, 0, 6, 12], [29, -9, 30.4, 0, 29, 8]], 0.8); line('M10,-3 l5,5 m0,-5 l-5,5 M17,-3 l5,5 m0,-5 l-5,5 M24,-2.6 l4,4 m0,-4 l-4,4', pl.t, 1.3); wear(7, 4, 5, -9, 24, 18, pl.d, 0.7); }); },
    3(pl) { met(P('M-3,-12 C8,-14 22,-9 31,-8.5 L34,0 L32,9 C22,9.4 10,12.6 1,13.5 L-8,8 C-6,0 -7,-6 -3,-12Z'), pl, 13, 14, 0, 1.7, () => { br(pl.s, 1.2, [[-4, 1, 14, -3, 32, 0], [2, -13, 5, 0, 1, 13], [27, -9, 29, 0, 27, 9]]); br(pl.hi, 0.8, [[-4, -1.4, 14, -5.4, 31, -2]]); specks(8, 6, -4, -10, 34, 22, '#4a8a6a', 0.5, 1.4); }); },
    4(pl, far) { if (far) bracer(pl, '#4a3226'); else { manica(pl, -3, 32, 11.6, 8.2, 6); straps([5, 20]); } },
    5(pl, far) { if (far) bracer(pl, pl.t, () => scales(0, -14, 36, 14, 6, pl.ln, 0.6)); else { squama(pl, -3, 31, 11.8, 8.6); met(P('M27,-9.4 L33,-9.6 L33,9.2 L27,9.2Z'), GOLD, 10, 30, 0, 1.3); } },
    6(pl, far) { if (!far) manica(pl, -4, 14, 12, 10.6, 3, pl.t); met(P('M8,-11.8 C18,-13 25,-9.8 32,-9 L35,0 L32,8.8 C22,10 14,12 8,11.6Z'), pl, 13, 20, 0, 1.7, () => { fill('M10,-14 h3.4 v28 h-3.4Z', pl.t); line('M16,3 q3,-9 6,-3 t6,-3 t5,1', pl.s, 1.2); line('M16,4.4 q3,-9 6,-3 t6,-3 t5,1', pl.hi, 0.6); }); form(P('M23,-7 L27.6,-3 L23,1 L19,-3Z'), pal('#c01f3a'), 1.4, 1); },
    boar(pl, far) { if (far) { bracer(pl, '#3c2216'); return; } manica(pl, -3, 32, 11.8, 8.6, 5); straps([3, 21], '#3c2216'); },
    hook(pl) { manica(pl, -3, 32, 11.6, 8.4, 6); specks(12, 5, -2, -10, 34, 20, '#4a9a84', 0.6, 1.5); },
    frost(pl) { bracer(pl, '#f2f8ff', () => line('M10,-6 l6,6 l-6,6 M20,-6 l6,6 l-6,6', '#f2fbff', 1.2, 0.8)); shard(10, 8, 2.6, 15, 7); shard(18, 8, 2.45, 11, 6); },
    cobra(pl) { squama(VIP, -3, 20, 11.6, 9.4, 5.4); met(P('M17,-9.4 L32,-8.8 L32,8.4 L17,9.6Z'), pl, 11, 24, 0, 1.5, () => line('M21,-10 v22 M28,-10 v22', '#1f7a6a', 2.4)); },
    forge(pl) { bracer(pl, '#2a1a1c', () => { for (let i = 0; i < 9; i++) dot(4 + ((i * 11) % 28), -8 + ((i * 7) % 16), 2, pl.d, 0.4); }); crack('M9,-2 L15,2 L20,-3 L26,2', 0.9); },
    laurel(pl) { bracer(pl, '#5a1a86', () => { for (let i = 0; i < 4; i++) line(new Path2D(`M${11 + i * 4},4 q3,-5 6,-6 M${11 + i * 4},4 q4,0 6,-1`), pl.s, 1.1); }); form(P('M18,-7 L23,-2 L18,3 L13,-2Z'), pal('#c01f3a'), 1.4, 1.1); },
    net(pl, far) { // маника Нереи: узлы сети и бронзовые полосы
      manica(pl, -3, 30, 11.8, 8.6, 5); const r = pal('#d8c79c'); const q = 'M-2,-11 L8,0 L-1,11 M8,-12 L18,0 L8,12 M18,-10 L28,0 L18,10 M8,0 L0,-10 M18,0 L9,-11 M28,0 L19,-10 M8,0 L0,10 M18,0 L9,11 M28,0 L19,9'; line(q, r.ln, 2.4); line(q, r.m, 1.3); rivets([[8, 0], [18, 0]], metPal('#7c858c', '#d6dee4', '#3c424c'), 1.6); },
    7(pl) { horn(4, 6, 2.5, 26, 11, 0.9, pal('#4a3b52'), 4); horn(14, 8, 2.35, 15, 8, 0.8, pal('#4a3b52'), 3); met(P('M-4,-10 L6,-14 L12,-10 L20,-12 L25,-8 L34,-10 L37,0 L34,9 L24,8 L16,12 L8,10 L-4,12 L-9,2Z'), pl, 14, 14, 0, 1.8, () => br(pl.l, 1, [[6, -13, 9, 0, 6, 12], [20, -12, 23, 0, 17, 11]])); crack('M0,2 L8,-1 L13,3 L21,-1 L31,2', 1); },
  };
  const UPARM = {
    3(pl, far) { if (!far) { const q = pal('#c9b58e'); form(P('M8,-12.6 C16,-13.6 28,-11.6 36,-9 L36,8.4 C26,11 16,12 8,12Z'), q, 3, 1.4, () => quilt(4, -14, 38, 14, 7, q.d, 0.5)); straps([13, 25], '#7a1f1f'); } },
    4(pl, far) { if (!far) manica(pl, 4, 38, 12.8, 10, 6); }, 5(pl, far) { if (!far) squama(pl, 4, 38, 13, 10); }, 6(pl, far) { if (!far) manica(pl, 6, 38, 12.8, 10.6, 5, pl.t); },
    boar(pl, far) { if (!far) manica(pl, 6, 38, 13, 10.4, 5); }, hook(pl, far) { if (!far) manica(pl, 5, 38, 12.8, 10, 6); }, cobra(pl) { line('M17,-11 C22,-4 16,2 21,10 M23,-11 C28,-4 22,2 27,10', pl.ln, 5); line('M17,-11 C22,-4 16,2 21,10 M23,-11 C28,-4 22,2 27,10', pl.l, 3); }, laurel(pl) { met(P('M16,-13 L25,-12 L25,12 L16,12.6Z'), pl, 12, 20, 0, 1.4, () => line('M20.5,-13 v26', '#5a1a86', 2)); }, net(pl, far) { if (!far) manica(pl, 5, 38, 12.8, 10, 5); },
    7(pl) { met(P('M6,-11 L14,-15 L18,-11 L27,-12 L32,-8 L32,8 L22,12 L16,9 L6,12Z'), pl, 13, 18, 0, 1.6); crack('M8,1 L16,-3 L21,2 L29,-1', 0.9); } };
  // Чеканная солнечная розетка
  const rosette = (x, y, r, pl) => { const q = new Path2D(); for (let i = 0; i < 20; i++) { const a = (i * PI) / 10, R2 = i % 2 ? r * 0.62 : r; q[i ? 'lineTo' : 'moveTo'](x + cos(a) * R2, y + sin(a) * R2); } q.closePath(); met(q, pl, r, x, y, 1.1); met(new Path2D(`M${x - r * 0.42},${y} a${r * 0.42},${r * 0.42} 0 1,0 ${r * 0.84},0 a${r * 0.42},${r * 0.42} 0 1,0 ${-r * 0.84},0`), pl, r * 0.5, x, y, 1, () => dot(x, y, r * 0.2, pl.t)); };
  // Высокая гладиаторская понож: наколенник, ребро, стёганый край
  function greave(pl, fn, face) { const q = pal('#cdbb92'); form(P('M2,-12 C16,-13.6 34,-10.6 48,-9.6 L49,9 C36,12 24,15.4 13,15 L2,12Z'), q, 3, 1.3); met(P('M5,-10.4 C18,-12.6 34,-9.6 47,-8.4 L48.6,0 L47,7.4 C35,9 24,12.6 14,12.4 L5,10Z'), pl, 14, 24, 0, 1.7, () => { br(pl.s, 1.3, [[8, -2, 26, -5, 47, -2]]); br(pl.hi, 0.9, [[8, -4, 26, -7, 46, -4.4]]); if (fn) fn(); });
    met(P('M-12,-5 C-10,-14 0,-17 8,-12 L12,0 L8,9 C0,13 -9,11 -12,4Z'), pl, 14, 0, -2, 1.6, () => { if (!face) { line('M-6,-7 C1,-9 6,-4 5,1 C4,6 -2,7 -6,5', pl.s, 1.4); return; } rosette(0, -1, 7, pl); }); }
  const SHIN = {
    1() { const l = pal('#8a5a30'); line('M44,-6 L30,7 M44,6 L30,-6 M30,-6 L18,11 M30,8 L17,-7 M16,-8 L15,11', l.ln, 3.6); line('M44,-6 L30,7 M44,6 L30,-6 M30,-6 L18,11 M30,8 L17,-7 M16,-8 L15,11', l.m, 2.2); },
    2(pl) { form(P('M4,-9 C14,-11 32,-8 45,-7 L46,7 C36,10 24,14 14,13 C9,13 5,11 3,9Z'), pl, 3.6, 1.6, () => { br(pl.d, 1, [[12, -10, 15, 0, 12, 13], [36, -8, 38, 0, 36, 9]], 0.8); line('M16,-6 L20,8 M22,-6 L18,8 M24,-6 L29,8 M31,-6 L26,8', pl.t, 1.2, 0.9); wear(8, 3, 5, -8, 38, 18, pl.d, 0.6); }); form(P('M-3,-9 C3,-12 9,-11 11,-8 L10,8 C5,9 0,8 -4,6Z'), pal('#a98a62'), 3, 1.3); },
    3(pl) { met(P('M-10,-8 C-6,-14 2,-13 6,-11 C18,-13 34,-9 46,-8 L48,2 L45,8 C35,9 24,13 14,13 C6,12 -2,9 -8,8Z'), pl, 14, 18, 0, 1.7, () => { br(pl.s, 1.3, [[8, -2, 26, -5, 46, -2], [6, -12, 9, 0, 5, 12], [14, 9, 24, 7, 34, 6]]); br(pl.hi, 0.8, [[8, -4, 26, -7, 45, -4.4]]); line('M-5,-7 C0,-9 3,-4 2,0 C1,4 -3,5 -6,4', pl.s, 1.3); specks(10, 9, 0, -10, 44, 22, '#4a8a6a', 0.45, 1.4); }); },
    4(pl) { greave(pl); }, 5(pl) { greave(pl, () => { scales(14, -14, 48, 16, 7, pl.ln, 0.55); }); met(P('M41,-9.4 L47,-9 L47,8.6 L41,9.6Z'), GOLD, 9, 44, 0, 1.3); },
    6(pl) { greave(pl, () => { line('M14,3 q5,-10 9,-3 t9,-3 t9,-2 t8,0', pl.s, 1.3); line('M14,4.4 q5,-10 9,-3 t9,-3 t9,-2 t8,0', pl.hi, 0.7); fill('M41,-12 h4 v24 h-4Z', pl.t); }, true); },
    boar(pl) { greave(pl); }, hook(pl) { greave(pl, () => { specks(16, 5, 0, -12, 46, 24, '#4a9a84', 0.6, 1.6); line('M20,-8 C28,-2 28,2 20,8 M28,-8 C36,-2 36,2 28,8', pl.s, 1.4); }); },
    frost(pl) { greave(pl, () => line('M18,-2 L42,-4 M24,-3 l5,-5 M24,-3 l6,4 M33,-3.6 l5,-4 M33,-3.6 l6,4', '#f2fbff', 1.1, 0.85)); locks([[43, -7, 0.2, 11, 10, 0], [43, -1, 0.1, 12, 10, 0], [43, 5, 0, 11, 10, 0]], pal('#e9eef6'), 0, 1.2); },
    cobra(pl) { greave(VIP, () => scales(8, -14, 48, 16, 6, VIP.ln, 0.6)); met(P('M40,-9 L46,-8.6 L46,8.4 L40,9.4Z'), pl, 9, 43, 0, 1.3); },
    forge(pl) { greave(pl); crack('M14,2 L20,-3 L27,3 L36,-1', 1); }, laurel(pl) { greave(pl, () => { fill('M41,-12 h4 v24 h-4Z', '#5a1a86'); line('M16,6 q4,-7 8,-2 t8,-2 t8,0', pl.s, 1.4); }, true); },
    viper(pl) { // змея обвивает голень, голова на колене
      greave(pl, () => scales(6, -14, 48, 16, 6, pl.ln, 0.4)); const g = 'M44,9 C36,4 36,-6 42,-9 M33,11 C25,5 25,-7 31,-10 M22,13 C14,6 13,-8 19,-12'; line(g, GOLD.ln, 7); line(g, GOLD.m, 4.6); line(g, GOLD.l, 1.6); form(P('M8,-8 C2,-13 -8,-12 -13,-4 C-14,2 -9,6 -4,5 C2,8 8,4 11,-2Z'), pal('#d9b04a'), 3, 1.6, () => { dot(-5, -5, 1.9, '#a3162a'); dot(-3, 2, 1.5, '#a3162a'); }); },
    7(pl) { horn(2, -8, -2.6, 22, 11, 0.7, pal('#4a3b52'), 4); horn(20, 11, 2.0, 14, 8, 0.8, pal('#4a3b52'), 3); horn(32, 9, 2.0, 11, 7, 0.8, pal('#4a3b52'), 2); met(P('M-10,-6 L-4,-14 L6,-12 L14,-15 L20,-10 L32,-12 L38,-8 L48,-10 L48,8 L36,9 L28,13 L14,14 L4,10 L-8,8Z'), pl, 15, 18, 0, 1.8, () => br(pl.l, 1, [[14, -14, 17, 0, 13, 13], [32, -12, 34, 0, 29, 12]])); crack('M-4,0 L6,-3 L12,2 L22,-3 L30,1 L42,-2', 1); },
  };
  // Набивная обмотка бедра: защита гладиатора вместо лат
  const fascia = (col, m) => { const q = pal(col); form(P('M14,-17 C24,-17.6 35,-14 43,-11.6 L43,9 C34,12.6 24,14.6 14,14.6Z'), q, 4, 1.5, () => quilt(8, -20, 46, 18, 8, q.d, 0.6)); for (const x of [20, 34]) if (m) met(new Path2D(`M${x},-17 L${x + 4},-16.4 L${x + 4},13.6 L${x},14.2Z`), m, 14, x, 0, 1.1); else form(new Path2D(`M${x},-17 L${x + 3.6},-16.4 L${x + 3.6},13.6 L${x},14.2Z`), pal('#4d2a18'), 1.2, 1); };
  const THIGH = {
    4() { fascia('#b9a67e'); }, 5() { fascia('#a8323a'); }, 6(pl) { fascia('#e2d2a8', pl); }, boar() { fascia('#8a6a48'); }, forge() { fascia('#5a3a34'); }, laurel(pl) { fascia('#6a2a94', pl); }, viper() { fascia('#3f6a4a'); },
    7(pl) { met(P('M6,-15 L16,-20 L22,-15 L34,-17 L42,-11 L40,9 L28,13 L20,10 L8,15Z'), pl, 18, 25, 0, 1.8, () => br(pl.l, 1, [[20, -17, 24, 0, 18, 13]])); crack('M10,0 L18,-5 L24,1 L36,-4', 1); },
  };
  // Наплечники в системе плеча, наружу −x
  const plate = (pl, r = 1) => met(P('M-20,9 C-25,-10 -10,-23 3,-21 C16,-19 20,-6 17,8 C7,3 -8,3 -20,9Z'), pl, 20 * r, -2, -6, 1.8, () => { br(pl.s, 1.4, [[-19, 3, -4, -4, 17, 3]]); br(pl.hi, 1, [[-20, 0, -4, -8, 17, 0]]); });
  const tabs = (col, m) => { for (let i = 0; i < 5; i++) form(P(`M${-16 + i * 6},4 h6 l0.6,14 l-3.4,3 l-3.4,-3Z`), pal(col), 2, 1.1, () => m && dot(-13 + i * 6, 15, 1.3, m.l)); };
  const lionPaul = (pl) => { met(P('M-21,8 C-26,-10 -12,-24 2,-22 C16,-20 20,-6 17,8 C6,3 -8,3 -21,8Z'), pl, 20, -2, -6, 1.7, () => line('M-20,5 C-8,0 6,0 16,5', pl.s, 1.5)); rosette(-1, -8, 8.4, pl); };
  const PAUL = {
    2(pl) { for (let i = 2; i >= 0; i--) form(P(`M${-15 + i},${-8 + i * 7} C${-8},${-16 + i * 7} 8,${-15 + i * 7} 13,${-6 + i * 7} L12,${3 + i * 7} L6,${6 + i * 7} L0,${3 + i * 7} L-7,${7 + i * 7} L-15,${3 + i * 7}Z`), pl, 3, 1.4, () => line(P(`M${-13},${-1 + i * 7} C-6,${-7 + i * 7} 6,${-7 + i * 7} 11,${-1 + i * 7}`), pl.t, 0.9, 0.8)); },
    3(pl) { for (let i = 0; i < 4; i++) form(P(`M${-13 + i * 6},4 h6 l0.6,14 l-3.4,3 l-3.4,-3Z`), pal('#7a1f1f'), 2, 1.1); met(P('M-17,8 C-22,-10 -8,-20 3,-18 C14,-16 17,-4 14,7 C6,3 -8,3 -17,8Z'), pl, 18, -1, -5, 1.7, () => { line('M-16,3 C-8,-2 6,-2 14,3', pl.s, 1.5); line('M-2,-8 m-5,0 a5,5 0 1,0 10,0 a5,5 0 1,0 -10,0', pl.s, 1.4); specks(8, 5, -18, -18, 32, 26, '#4a8a6a', 0.5, 1.4); }); },
    4(pl) { for (let i = 3; i >= 0; i--) met(P(`M${-16 + i * 0.8},${-6 + i * 6.4} C-9,${-18 + i * 6.4} 8,${-17 + i * 6} ${14 - i * 0.4},${-6 + i * 6} L${13 - i * 0.4},${2 + i * 6} C6,${-5 + i * 6} -8,${-5 + i * 6.4} ${-16 + i * 0.8},${3 + i * 6.4}Z`), pl, 13, 0, -6 + i * 6, 1.4); rivets([[-11, -7], [9, -8], [-11, 0], [10, -2], [-10, 7]], pl, 1.2); },
    5(pl) { for (let i = 0; i < 5; i++) form(P(`M${-16 + i * 6},8 h6 l0.6,13 l-3.4,3 l-3.4,-3Z`), pal('#a3162a'), 2, 1.1); met(P('M-20,12 C-24,-8 -10,-21 2,-19 C14,-17 18,-5 16,11 C6,7 -8,7 -20,12Z'), pl, 20, -2, -5, 1.7, () => scales(-26, -24, 22, 16, 7, pl.ln, 0.8)); line('M-20,11 C-8,6 6,6 16,10', GOLD.ln, 5); line('M-20,11 C-8,6 6,6 16,10', GOLD.l, 2.8); },
    6(pl) { for (let i = 0; i < 5; i++) form(P(`M${-16 + i * 6},7 h6 l0.6,14 l-3.4,3 l-3.4,-3Z`), pal(pl.t), 2, 1.1, () => dot(-13 + i * 6, 18, 1.3, pl.l)); lionPaul(pl); },
    boar(pl) { tabs('#4a2c1c', pl); plate(pl); specks(10, 3, -20, -20, 36, 26, pl.t, 0.5, 1.6); horn(-2, -10, -1.75, 13, 7, 0, pl, 0); },
    hook(pl) { tabs('#7a1b28', pl); plate(pl); specks(14, 3, -20, -20, 36, 26, '#4a9a84', 0.6, 1.8); const b = pal('#e6dabc'); form(P('M-9,-4 C-10,-13 6,-14 6,-4 C4,0 -6,0 -9,-4Z'), b, 2, 1.2, () => line('M-1.5,0 L-7,-8 M-1.5,0 L-4,-11 M-1.5,0 L1,-11 M-1.5,0 L4,-8', b.d, 1)); },
    frost(pl) { plate(pl); shard(-8, -10, -2.5, 27, 12); shard(1, -14, -1.95, 31, 12); shard(9, -12, -1.4, 20, 9); locks([[-15, 4, 2.0, 15, 13, 0.2], [-8, 3, 1.7, 15, 13, 0.1], [0, 3, 1.5, 14, 13, 0], [8, 4, 1.2, 14, 12, -0.1]], pal('#e9eef6'), 0.15, 1.3); },
    cobra(pl) { for (let i = 2; i >= 0; i--) met(P(`M${-19 + i * 2},${2 + i * 5} C${-14},${-13 + i * 5} 4,${-15 + i * 5} 12,${-5 + i * 5} L8,${4 + i * 5} L2,${i * 5} L-4,${6 + i * 5} L-11,${2 + i * 5}Z`), i % 2 ? VIP : pl, 14, -3, -4 + i * 5, 1.4); },
    forge(pl, near) { const b = pal('#33262e'); horn(-9, -14, -2.1, 24, 15, 0.4, b, 0); horn(4, -18, -1.6, 19, 13, 0.2, b, 0); if (near) horn(-17, -4, -2.7, 18, 13, 0.4, b, 0); tabs('#3a2026', pl); plate(pl); rivets([[-14, 1], [-5, -3], [5, -3], [13, 1]], pl, 1.8); crack('M-14,-9 L-6,-13 L0,-7 L8,-14', 1.3); },
    laurel(pl) { tabs('#5a1a86', pl); lionPaul(pl); },
    stove(pl) { tabs('#3a2420', pl); plate(pl); rivets([[-14, 1], [-5, -3], [5, -3], [13, 1]], pl, 1.7); crack('M-10,-10 L-3,-13 L3,-8 L9,-12', 0.9); },
    7(pl, near) { const b = pal('#4a3b52'); if (near) { horn(-10, -8, -2.35, 34, 15, 0.9, b, 6); horn(-15, 2, -2.8, 22, 11, 0.7, b, 4); } horn(4, -14, -1.5, near ? 26 : 22, 12, 0.35, b, 4); met(P('M-21,12 L-22,0 L-16,-6 L-14,-16 L-4,-18 L4,-23 L10,-15 L17,-10 L15,0 L18,9 L8,6 L2,12 L-6,8 L-12,14Z'), pl, 20, -2, -5, 1.9, () => { br(pl.l, 1.1, [[-20, 0, -4, -10, 16, -5], [-14, 9, 0, 0, 16, 6]]); br(pl.d, 1.4, [[-20, 3, -4, -7, 16, -2]]); }); crack('M-14,-4 L-6,-9 L-2,-3 L6,-8 L11,-2 M-2,-3 L-4,6', 1.1); },
  };
  // ---------- Торс ----------
  // b масса 0..1, tw скрутка, bx вдох, e припуск под броню
  function torsoPath(b, tw, bx, e = 0, fem = 0, fat = 0) {
    const N = -(16.5 + 23 * b) + 8 * tw - e, X = 15.5 + 19 * b - 4 * tw + e, y = -bx, w = fem * 3 - fat * 3, B = fat * 9;
    return sm([[-8, -82 + y], [N + 10, -78 - 3 * b + y], [N, -71 + y], [N - 2, -57 + y], [N + 4 + w, -40 + y], [-(15 + 8 * b) - e + w, -22], [-(15.5 + 5 * b) - e + w, -10], [-20 - e - w * 0.7, 3], [-12, 13], [8, 14], [20 + e + w * 0.7, 4], [15.5 + 5 * b + e - w + B, -8], [16 + 7 * b + e - w + B, -23], [X + 1 - w + B * 0.35, -42 + y], [X + 3, -57 + y], [X - 1, -70 + y], [X - 9, -78 - 2 * b + y], [11, -83 + y]]);
  }
  // Мускулатура нагого торса
  function muscles(pl, K, a = 1) {
    const { b, tw, bx, N, X } = K, m = (0.4 + 0.6 * b) * a, y = -bx;
    fill(P('M7,-46 C10,-30 8,-14 5,2 L-20,8 L-28,-40 C-16,-32 0,-34 7,-46Z'), pl.s, 0.28 * a);
    fill(sm([[N + 5, -66 + y], [-8, -72 + y], [5, -66 + y], [5, -50 + y], [-6, -44 + y], [N + 6, -50 + y]]), pl.l, 0.42 * m); fill(sm([[10, -67 + y], [X - 6, -70 + y], [X, -58 + y], [16, -46 + y], [9, -51 + y]]), pl.l, 0.42 * m);
    fill(sm([[N + 2, -52 + y], [-10, -41 + y], [6, -45 + y], [7, -40 + y], [-10, -34 + y], [N + 4, -42 + y]]), pl.s, 0.75 * m); fill(sm([[8, -45 + y], [18, -42 + y], [X + 1, -52 + y], [X, -42 + y], [18, -36 + y], [8, -39 + y]]), pl.s, 0.75 * m);
    br(pl.ln, 1.3 * m + 0.3, [[N + 3, -53 + y, -12, -37 + y, 6, -45 + y], [8, -45 + y, 18, -39 + y, X + 1, -53 + y], [7, -68 + y, 8, -56 + y, 7, -44 + y], [6.4, -40, 7.4, -22, 5, -2]], 0.85 * a);
    br(pl.ln, 0.95 * m, [[-7, -33, 0, -29, 6, -32], [7, -32, 13, -29, 17, -34], [-7, -23, 0, -19.6, 6, -22], [6.6, -22, 12, -20, 16, -24], [-8, -13, -1, -10, 5, -12], [6, -12, 11, -10.4, 15, -14], [-9, -36, -11, -20, -9, -8], [17, -36, 18.6, -22, 16, -10]], 0.7 * a);
    br(pl.l, 1.5 * m, [[-6, -28, -1, -26, 4, -28], [8.4, -28, 12, -26, 15.6, -29], [-6, -18, -1, -16, 4, -18]], 0.6 * a);
    br(pl.ln, 1.1 * m, [[-18, -9, -12, 2, -4, 9], [17, -9, 13, 2, 8, 9], [N + 6, -39, N + 11, -36, N + 13, -30], [N + 9, -33, N + 13, -30, N + 14, -24], [X - 1, -40, X - 5, -36, X - 6, -30]], 0.6 * a);
    br(pl.s, 1.8, [[-3, -76 + y, N + 14, -76 + y, N + 8, -71 + y], [10, -77 + y, X - 8, -77 + y, X - 5, -71 + y]], 0.8 * a); br(pl.l, 1, [[-3, -78 + y, N + 14, -79 + y, N + 8, -73 + y], [10, -79 + y, X - 8, -79 + y, X - 5, -73 + y]], 0.7 * a); dot(5.6, -8, 1.3, pl.ln, 0.9 * a);
    if (b < 0.3) br(pl.s, 1.1, [[N + 6, -40, -14, -37, -8, -34], [N + 8, -33, -14, -30, -8, -27], [X - 2, -40, 18, -36, 14, -33]], 0.8);
  }
  function scars(pl, sd) { const L = [[[-16, -62, -8, -52, 0, -50], [-12, -28, -2, -24, 2, -14]], [[12, -64, 18, -56, 24, -54], [-14, -20, -6, -22, 2, -28]], [[-20, -48, -14, -50, -8, -58]]][sd % 3]; for (const s of L) { br(pl.d, 1.3, [s], 0.65); br(pl.hi, 0.7, [s.map((v) => v + 0.7)], 0.8); const mx1 = (s[0] + 2 * s[2] + s[4]) / 4, my = (s[1] + 2 * s[3] + s[5]) / 4; br(pl.d, 0.6, [[mx1 - 2, my + 2, mx1, my, mx1 + 2, my - 2], [mx1 + 2, my + 4, mx1 + 4, my + 2, mx1 + 6, my]], 0.6); } }

  // Чешуйчатый доспех с каймой по вороту и подолу
  function squamaBody(pl, K, tr) { met(K.tp(3.4), pl, 46, 2, -40, 1.9, () => { const q = new Path2D(), h = new Path2D(); let r = 0; for (let y = -88; y < 14; y += 7.4, r++) for (let x = -48 + (r % 2) * 5; x < 48; x += 10) { q.moveTo(x, y); q.quadraticCurveTo(x + 0.6, y + 9, x + 5, y + 10.4); q.quadraticCurveTo(x + 9.4, y + 9, x + 10, y); h.moveTo(x + 2, y + 6.6); h.quadraticCurveTo(x + 5, y + 9.4, x + 8, y + 6.6); } line(q, pl.ln, 1.3, 0.85); line(h, pl.hi, 1, 0.75); fill(P('M7,-46 C10,-30 8,-14 5,12 L-40,12 L-40,-44 C-16,-34 0,-34 7,-46Z'), pl.d, 0.3); wear(8, 14, -34, -80, 66, 80, pl.hi, 0.5); }); line('M-15,-81 C-6,-66 12,-66 19,-81', tr.ln, 6.4); line('M-15,-81 C-6,-66 12,-66 19,-81', tr.m, 4); line('M-15,-82 C-6,-67 12,-67 19,-82', tr.hi, 1.2); }
  const CUIR = {
    1(pl, K) { // стёганка: простёганный лён с кожаной окантовкой
      const q = pal('#cdb98c'), t = pal('#7a4526'); form(K.tp(3), q, 6, 1.8, () => { quilt(-46, -90, 46, 14, 13, q.d, 0.55); for (let y = -78; y < 10; y += 6.5) for (let x = -40 + ((y + 78) % 13 ? 6.5 : 0); x < 42; x += 13) dot(x, y, 0.9, q.d, 0.6); fill('M-24,-22 l13,-3 l2,12 l-13,3Z', '#9a6a44'); line('M-24,-22 l13,-3 l2,12 l-13,3Z', q.ln, 0.9); line('M-25,-19l3,1M-18,-26l1,4M-12,-20l3,-1M-16,-13l1,4', '#efe0bd', 1); specks(24, 6, -30, -10, 56, 24, '#5a3c28', 0.35, 2); });
      line('M-14,-80 C-6,-64 12,-64 18,-80', t.ln, 5.6); line('M-14,-80 C-6,-64 12,-64 18,-80', t.m, 3.4); line('M4,-66 L4,6', t.ln, 4.4); line('M4,-66 L4,6', t.m, 2.6); for (const y of [-56, -42, -28, -14]) { line(`M-3,${y} h14`, t.ln, 4); line(`M-3,${y} h14`, t.l, 2); }
    },
    2(pl, K) { // клёпаная варёная кожа с перевязью
      const { N, X } = K; form(K.tp(2.5), pl, 6, 1.8, () => {
        fill(P('M-9,-90 L4,-60 L16,-90Z'), pl.d, 0.9); line('M-9,-84 L4,-59 L15,-86', pl.t, 1.4, 0.8); line('M4,-58 L4,10', pl.ln, 1.6); line('M0,-54 L8,-49 M8,-54 L0,-49 M0,-44 L8,-39 M8,-44 L0,-39 M0,-34 L8,-29 M8,-34 L0,-29 M0,-24 L8,-19 M8,-24 L0,-19', '#d9b98a', 1.3);
        br(pl.d, 1.2, [[N, -44, -14, -34, 2, -38], [6, -38, 18, -34, X + 2, -46], [-22, -26, -12, -20, 2, -22], [6, -22, 14, -20, 22, -26]], 0.8); wear(26, 11, -34, -80, 66, 86, pl.d, 0.7); wear(14, 12, -34, -80, 66, 86, pl.hi, 0.45);
      }); const st = pal('#4d2a18'), b2 = P('M-28,-76 L-18,-80 L25,-14 L20,-4Z'); form(b2, st, 1.6, 1.3); rivets([[-18, -70], [-10, -57], [-1, -44], [8, -31], [16, -17]], metPal('#c49a48', '#f0d08a', '#7a5a24'), 1.5); met(P('M-9,-60 L3,-65 L8,-55 L-4,-50Z'), metPal('#c49a48', '#f0d08a', '#7a5a24'), 8, 0, -58, 1.2, () => fill('M-5,-59 L2,-62 L4,-56 L-3,-53Z', st.d));
    },
    3(pl, K) { // бронзовая анатомическая кираса с патиной
      const { X, N } = K; met(K.tp(3), pl, 46, 2, -40, 1.9, () => { muscles(Object.assign({}, pl, { ln: pl.s }), K, 0.95); specks(26, 8, -34, -84, 70, 92, '#4a8a6a', 0.45, 2); fill(P('M-26,-10 C-10,-2 14,-2 26,-12 L26,-4 C12,6 -10,6 -26,-2Z'), pl.s, 0.6); wear(12, 7, -34, -80, 66, 80, pl.hi, 0.6); });
      line(`M-14,-80 C-6,-66 12,-66 18,-80`, pl.ln, 4.6); line(`M-14,-80 C-6,-66 12,-66 18,-80`, pl.hi, 2.4); line('M-16,-46 q-4,-6 2,-7 q5,0 3,5 M22,-48 q4,-5 -2,-7 q-4,0 -3,5', pl.ln, 1); rivets([[N + 4, -30], [X - 3, -30], [-20, -14], [19, -14]], pl, 1.7);
    },
    4(pl, K) { // лорика сегментата: обручи, застёжки посередине, пластины на груди
      form(K.tp(1.5), pal('#7a1f1f'), 5, 1.7); c.save(); c.clip(K.tp(4.4));
      for (let i = 4; i >= 0; i--) { const y = -48 + i * 11; met(P(`M-44,${y - 5} C-20,${y + 4} 20,${y + 4} 44,${y - 7} L44,${y + 6} C20,${y + 17} -20,${y + 17} -44,${y + 8}Z`), pl, 11, 0, y + 5, 1.5, () => { specks(5, i + 3, -34, y - 2, 68, 14, pl.t, 0.45, 1.5); wear(4, i + 20, -34, y, 68, 12, pl.hi, 0.6); }); }
      for (const [d, k] of [['M-46,-92 L-6,-92 L3,-66 L3,-44 C-14,-36 -34,-40 -46,-50Z', -18], ['M14,-92 L48,-92 L48,-52 C36,-40 18,-38 5,-44 L5,-66Z', 24]]) met(P(d), pl, 22, k, -62, 1.7, () => { line(k < 0 ? 'M-46,-66 C-26,-58 -10,-58 2,-62' : 'M46,-68 C30,-60 16,-60 6,-62', pl.s, 1.6); wear(5, k + 40, k - 16, -80, 30, 34, pl.hi, 0.6); }); c.restore();
      line(K.tp(3.4), pl.ln, 1.5); line('M4,-64 L4,6', pl.ln, 3); for (const y of [-58, -46, -34, -23, -12]) { met(new Path2D(`M-6,${y} L14,${y - 0.6} L14,${y + 5.4} L-6,${y + 6}Z`), BRASS, 6, 4, y + 3, 1.1); dot(-2, y + 3, 1.1, BRASS.ln); dot(10, y + 2.6, 1.1, BRASS.ln); } rivets([[-22, -70], [-22, -52], [-10, -50], [28, -70], [28, -54], [16, -50]], BRASS, 1.7);
      line('M-13,-82 C-5,-68 11,-68 17,-82', '#3a0f14', 5); line('M-13,-82 C-5,-68 11,-68 17,-82', '#b3262e', 2.8);
    },
    5(pl, K) { // лорика скуамата: стальная чешуя, золотая кайма
      squamaBody(pl, K, GOLD); met(P('M-10,-62 L17,-63 L15,-44 L4,-36 L-7,-44Z'), GOLD, 16, 4, -50, 1.5, () => { line('M4,-60 L4,-40 M-6,-55 L13,-56', GOLD.s, 1.2); }); dot(4, -51, 3, '#a3162a'); dot(5, -52, 1, '#ffb0a0');
    },
    6(pl, K) { // золото: солнце, чеканка, багряная лента
      met(K.tp(4), pl, 46, 3, -40, 1.9, () => { muscles(Object.assign({}, pl, { ln: pl.s }), K, 0.7); line('M-22,-30 q6,-8 9,-1 t8,1 M18,-30 q-4,-8 -8,0 M-20,-16 q8,-7 11,0 t9,0 t9,0 t8,-3', pl.s, 1.5); line('M-22,-28.6 q6,-8 9,-1 t8,1 M-20,-14.6 q8,-7 11,0 t9,0 t9,0 t8,-3', pl.hi, 0.8); });
      form(P('M20,-84 L28,-74 C16,-50 -4,-26 -26,-10 L-27,-24 C-8,-38 10,-60 20,-84Z'), pal(pl.t), 3, 1.4, () => br(pal(pl.t).d, 1.2, [[24, -78, 6, -44, -26, -18], [22, -80, 2, -44, -27, -22]], 0.7));
      const q = new Path2D(); for (let i = 0; i < 24; i++) { const a = (i * PI) / 12, r = i % 2 ? 8.4 : 14; q[i ? 'lineTo' : 'moveTo'](6 + cos(a) * r, -54 + sin(a) * r); } q.closePath(); met(q, pl, 14, 6, -54, 1.4); met(P('M-1.5,-54 a7.5,7.5 0 1,0 15,0 a7.5,7.5 0 1,0 -15,0'), pl, 8, 6, -54, 1.1); dot(6, -54, 3.4, '#a3162a'); dot(7, -55, 1.2, '#ff9a8a');
      line('M-15,-81 C-6,-68 12,-68 19,-81', pl.ln, 5); line('M-15,-81 C-6,-68 12,-68 19,-81', pl.l, 3); rivets([[-10, -74], [-3, -71.4], [5, -71], [12, -73]], metPal('#c01f3a', '#ff8a8a', '#6a0f20'), 1.2);
    },
    hook(pl, K) { // бронзовая чешуя в зелени, цепь с морской добычей
      squamaBody(pl, K, BRASS); patina(40, -36, -80, 72, 86); const { N, X } = K; form(P(`M${N + 1},-72 L${N + 11},-80 L25,-18 L20,-7Z`), pal('#3c2418'), 2, 1.4); chain([[-12, -72], [-10, -65], [-5, -59], [2, -56], [9, -57], [15, -62], [18, -69]], 3);
      const b = pal('#efe2c4'); form(P('M-6,-52 C-7,-62 11,-62 10,-52 C8,-46 -4,-46 -6,-52Z'), b, 2, 1.4, () => line('M2,-46 L-4,-56 M2,-46 L0,-59 M2,-46 L5,-59 M2,-46 L8,-55', b.d, 1.1)); met(P('M14,-40 a5,5 0 1,0 10,0 a5,5 0 1,0 -10,0'), GOLD, 6, 19, -40, 1.2, () => line('M17,-42 h4 v4', GOLD.s, 1)); met(P('M-24,-44 a4.6,4.6 0 1,0 9.2,0 a4.6,4.6 0 1,0 -9.2,0'), GOLD, 6, -19, -44, 1.2);
      form(poly([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => { const a = -H + (i * PI) / 5, r = i % 2 ? 3.4 : 8; return [-4 + cos(a) * r, -26 + sin(a) * r]; })), pal('#d0603a'), 1.6, 1.3);
    },
    frost(m, K) { const { N, X } = K; met(sm([[N + 3, -66], [-12, -72], [4, -62], [18, -72], [X, -66], [X + 5, -52], [18, -34], [17, -14], [22, 2], [-20, 2], [-15, -14], [-16, -34], [N - 2, -50]]), m, 40, 2, -36, 1.8, () => { fill('M-30,-46 C-20,-34 -4,-34 3,-46 C10,-34 24,-36 32,-48 L30,-30 C18,-24 10,-26 3,-32 C-6,-24 -20,-24 -28,-30Z', m.s, 0.6); br(m.hi, 1, [[N, -52, -12, -38, 2, -47], [4, -47, 16, -38, X + 4, -54]]); br(m.d, 1.2, [[3, -58, 4, -30, 2, 0], [-14, -26, -8, -14, -10, 0], [16, -26, 12, -14, 14, 0]], 0.7); line('M-12,-20 L-5,-14 L-12,-8 M14,-20 L9,-14 L14,-8 M-4,-24 L2,-18 L8,-24', '#eaf8ff', 1.4, 0.9); });
      fr(3, -52, 0, 1, 1, () => { form(P('M0,-9 L6,0 L0,10 L-6,0Z'), ICE, 2.4, 1.5); }); glow(3, -52, 20, '#7fdcff', 0.7 * pulse());
        },
    cobra(pl, K) { // чешуя храма и широкий золотой воротник
      const { N, X } = K; squamaBody(VIP, K, pl); met(P(`M${N - 1},-72 C-16,-88 14,-88 ${X + 2},-73 C${X},-52 16,-40 5,-34 C-8,-40 -22,-50 ${N - 1},-72Z`), pl, 32, 0, -62, 1.8, () => { for (const [k, col] of [[0.78, '#1f7a6a'], [0.56, '#a3162a']]) { const q = new Path2D(`M${(N + 2) * k},-76 C${-20 * k},${-34 - k * 6} ${20 * k},${-34 - k * 6} ${X * k},-76`); line(q, pl.ln, 6.4); line(q, col, 4.4); } }); form(P('M5,-52 L11,-44 L5,-32 L-1,-44Z'), pal('#2fae6a'), 2.6, 1.5); glow(5, -43, 15, '#8fe04a', 0.6);
    },
    forge(pl, K) { // нагрудная плита провокатора на цепях, тело вокруг раскалено
      for (const d of ['M-16,-60 L-26,-84', 'M24,-60 L30,-84', 'M-20,-28 L-44,-22', 'M28,-28 L44,-24']) { line(d, '#1c1220', 7); line(d, '#6b3d28', 4); }
      met(P('M-24,-72 C-8,-78 18,-78 32,-73 L34,-34 L24,-18 L-14,-17 L-25,-32Z'), pl, 40, 4, -46, 2, () => { for (let i = 0; i < 30; i++) { const x = -22 + ((i * 37) % 54), y = -74 + ((i * 23) % 56); dot(x, y, 3.4, pl.d, 0.22); dot(x + 1, y - 1, 1.8, pl.l, 0.25); } line('M-19,-68 C-6,-72 16,-72 28,-69 L29,-36 L21,-23 L-11,-22 L-20,-34Z', pl.s, 1.8); }); rivets([[-18, -66], [27, -67], [28, -38], [-19, -36], [-9, -22], [19, -23]], pl, 2.4);
      const h = P('M-8,-58 L18,-59 L18,-50 L9,-47 L8,-36 L16,-30 L-6,-29 L1,-36 L1,-47 L-8,-50Z'); glow(5, -46, 34, EMB, 0.7); line(h, '#17101f', 4.4); fill(h, EMB); c.save(); c.clip(h); glow(5, -46, 18, '#ffd98a', 1); c.restore(); crack('M-8,-50 L-16,-46 L-21,-52 M18,-50 L25,-46 L30,-52', 1.2);
    },
    laurel(pl, K) { // мускульная кираса с пылающим сердцем
      met(K.tp(4), pl, 48, 3, -40, 2, () => { muscles(Object.assign({}, pl, { ln: pl.s }), K, 1); line('M-24,-14 q6,-6 10,1 t9,1 t9,-1 t9,-1 t9,-3', pl.s, 1.6); line('M-24,-12.6 q6,-6 10,1 t9,1 t9,-1 t9,-1 t9,-3', pl.hi, 0.8); });
      const h = P('M5,-64 L13,-59 L16,-49 L10,-39 L6,-29 L1,-39 L-6,-49 L-3,-59Z'); glow(5, -49, 44, EMB, 0.9); line(h, '#17101f', 4.4); fill(h, EMB); c.save(); c.clip(h); glow(5, -47, 22, '#fff0b0', 1); c.restore(); crack('M-6,-49 L-17,-45 L-23,-51 M16,-49 L24,-45 L29,-51 M6,-29 L3,-19 L8,-9 M-3,-59 L-10,-67 M13,-59 L19,-67', 1.5);
      line('M-15,-81 C-6,-67 12,-67 19,-81', pl.ln, 6); line('M-15,-81 C-6,-67 12,-67 19,-81', '#5a1a86', 3.6); for (const s of [-1, 1]) fr(s < 0 ? -15 : 24, -72, s * 0.5, s, 1, () => { leaf(0, 0, 0.4, 12, pl); leaf(0, 0, 1.3, 11, pl); });
    },
    stove(pl, K) { // закопчённая кираса с печной дверцей
      met(K.tp(3.4), pl, 46, 2, -40, 1.9, () => { muscles(Object.assign({}, pl, { ln: pl.s }), K, 0.6); specks(50, 8, -36, -84, 72, 92, '#17101a', 0.5, 2.6); wear(12, 7, -34, -80, 66, 80, pl.hi, 0.5); }); met(P('M-12,-62 L19,-63 L20,-34 L-11,-33Z'), pl, 20, 4, -48, 2, () => {}); fill('M-7,-57 L14,-58 L15,-39 L-6,-38Z', '#17101f'); glow(4, -47, 26, EMB, 0.8); for (const x of [-3, 3, 9]) { line(new Path2D(`M${x},-54 v13`), EMB, 4); line(new Path2D(`M${x},-53 v11`), HOT, 1.6); } rivets([[-9, -60], [16, -61], [17, -36], [-8, -35], [-22, -70], [27, -70], [-20, -14], [19, -14]], pl, 1.9); line('M-14,-80 C-6,-66 12,-66 18,-80', pl.ln, 5); line('M-14,-80 C-6,-66 12,-66 18,-80', pl.l, 2.6);
    },
    7(pl, K) { // живой панцирь: рёбра, глаз в груди, трещины
      const b = pal('#4a3b52'); met(K.tp(5), pl, 48, 4, -42, 2, () => { fill(P('M8,-46 C14,-30 12,-10 4,14 L-40,14 L-40,-50Z'), pl.d, 0.45); for (let i = 0; i < 4; i++) { const y = -46 + i * 12; br(pl.ln, 2.2, [[-30, y - 6, -14, y + 8, 4, y + 2], [32, y - 8, 22, y + 6, 8, y + 2]]); br(pl.l, 1, [[-30, y - 3.4, -14, y + 10.6, 4, y + 4.6], [32, y - 5.4, 22, y + 8.6, 8, y + 4.6]], 0.8); } });
      for (const [x, y, s] of [[-18, -30, -1], [-17, -17, -1], [22, -31, 1], [21, -18, 1]]) horn(x, y, s < 0 ? 2.75 : 0.35, 13, 7, s * 0.7, b, 0);
      form(P('M-6,-62 C0,-72 14,-72 20,-63 C15,-50 0,-49 -6,-62Z'), pal('#241527'), 2, 1.8); fill('M-2,-61.6 C3,-68 12,-68 16.4,-62.4 C12,-55 3,-54 -2,-61.6Z', EMB); dot(7.4, -61.6, 4.4, HOT); fill('M7.4,-67 C9.6,-63 9.6,-60 7.4,-56 C5.2,-60 5.2,-63 7.4,-67Z', '#170b1c'); glow(7.4, -61.6, 26, EMB, 0.75 * pulse());
      crack('M-6,-62 L-14,-66 L-19,-58 L-27,-60 M20,-63 L25,-58 L30,-62 M6,-51 L3,-42 L8,-32 L4,-20 L7,-8 M3,-42 L-6,-38 M8,-32 L15,-28', 1.3); horn(-8, -80, -2.1, 15, 8, 0.3, b, 0); horn(16, -81, -1.0, 13, 8, -0.3, b, 0);
    },
  };

  // ---------- Броня школ: один рисунок на школу, металл берётся от уровня. Ключ «школа:уровень», как в hero.worn ----------
  const SETS = {
    retiar: { // без шлема: налобник с рыбой, сеть узлов на рукаве, голени в обмотках
      head: { hair: true, ear: true, draw(pl) { met(P('M-30,-13 C-14,-22 12,-29 33,-22 L32,-33 C14,-41 -12,-38 -30,-25Z'), pl, 16, 0, -26, 1.6, () => { line('M-28,-22 C-10,-34 14,-38 31,-30 M-28,-16 C-12,-24 12,-30 31,-25', pl.s, 1.2); }); met(P('M2,-30 C8,-41 21,-41 27,-31 L34,-37 L33,-22 L27,-28 C20,-20 8,-20 2,-30Z'), pl, 12, 16, -31, 1.5, () => { scales(10, -42, 28, -18, 5, pl.s, 0.8); dot(8, -31, 1.6, pl.ln); }); },
        back(pl) { const w = S.dyn.hx * 14, q = pal('#2f7f86'); form(new Path2D(`M-27,-22 C-40,-18 -47,-4 ${-56 + w},8 L${-46 + w},12 C-38,0 -34,-10 -26,-15Z M-27,-22 C-38,-26 -48,-22 ${-60 + w},-14 L${-54 + w},-6 C-42,-15 -34,-17 -26,-16Z`), q, 2, 1.4); } },
      fore(pl, far) { if (!far) { bracer(pl, '#2f5f68', () => scales(2, -14, 36, 14, 7, pl.ln, 0.75)); straps([15], '#2f5f68'); return; } manica(pl, -3, 31, 11.8, 8.6, 6); straps([3, 22], '#2f5f68'); }, up(pl, far) { if (far) manica(pl, 4, 38, 12.8, 10, 6); },
      shin(pl) { form(P('M10,-9.6 C22,-11 34,-9 46,-8 L47,8 C36,10 24,13.6 12,12.4Z'), pal('#d2c19c'), 3, 1.5, () => { const q = pal('#d2c19c'); for (let x = 8; x < 48; x += 6) br(q.d, 1, [[x, 13, x + 5, 1, x + 7, -12]], 0.75); }); met(P('M18,-10.6 L29,-10 L29,11 L18,12.4Z'), pl, 12, 24, 0, 1.4, () => { scales(14, -14, 32, 14, 6, pl.ln, 0.6); }); },
    },
    thraex: { // высокий гриф, перья по бокам, высокие поножи с маской
      head: { draw(pl) { HE.thraex.draw(pl); met(P('M4,-24 C2,-33 10,-41 18,-39 C27,-39 32,-31 29,-23 C24,-18 9,-18 4,-24Z'), pl, 11, 17, -30, 1.3, () => { dot(12, -30, 1.8, pl.ln); dot(22, -30, 1.8, pl.ln); line('M12,-24 Q17,-20 22,-24 M17,-29 v3', pl.s, 1.2); }); }, back(pl) { feather(-20, -36, -2.7, 50, 14, '#3f7f5a'); feather(-14, -44, -2.3, 58, 15, '#e8dcc4'); crest(['#2f6a48', '#6fae7a'], LOW); ridge(pl, 6); } },
      fore(pl, far) { if (far) bracer(pl, '#2f5a3c', () => line('M9,5 q4,-11 9,-4 t10,-3', pl.s, 1.3)); else { squama(pl, -3, 29, 11.8, 8.8, 5.6); met(P('M26,-9.6 L33,-9.6 L33,9.2 L26,9.4Z'), pl, 10, 30, 0, 1.3); } }, up(pl, far) { if (!far) squama(pl, 4, 38, 13, 10, 5.6); },
      shin(pl) { greave(pl, () => { line('M16,-6 C24,0 24,4 16,9 M26,-7 C34,-2 34,3 26,9 M36,-7 C43,-2 43,3 36,8', pl.s, 1.4); line('M17,-6 C25,0 25,4 17,9', pl.hi, 0.7); fill('M42,-12 h3.6 v24 h-3.6Z', '#2f6a48'); }, true); }, thigh(pl) { THIGH[4](pl); line('M16,-15 L42,-10', '#2f6a48', 2.4); line('M16,12 L42,8', '#2f6a48', 2.4); },
    },
    murm: { // рыбий плавник вместо гребня, решётка, широкие поля
      head: { shut: true, draw(pl, cr) { nape(pl); bowl(pl, () => scales(-36, -58, 14, -14, 9, pl.s, 0.7)); visor(pl, cr); brim(pl, '#e8c46a'); rivets([[-28, -6], [-14, -14], [2, -19], [18, -21], [34, -20]], pl, 1.7); },
        back(pl) { const q = pal('#b03a2a'); form(P('M22,-46 C22,-66 10,-86 -10,-96 C-8,-86 -14,-82 -26,-84 C-22,-74 -28,-68 -42,-66 C-36,-58 -40,-50 -54,-44 C-46,-38 -44,-28 -52,-16 L-34,-8 C-34,-32 -16,-50 12,-50Z'), q, 7, 2, () => { br(q.d, 1.6, [[14, -50, 8, -72, -8, -92], [2, -52, -8, -70, -24, -82], [-10, -48, -22, -60, -40, -65], [-20, -40, -34, -46, -51, -44], [-28, -28, -38, -28, -49, -20]], 0.9); br(q.l, 1, [[10, -52, 3, -72, -12, -90], [-2, -52, -13, -69, -28, -80], [-14, -47, -26, -57, -42, -63]], 0.8); }); ridge(pl); } },
      fore(pl, far) { if (far) bracer(pl, '#7a1f1f'); else { manica(pl, -3, 32, 12.2, 8.8, 6, '#b03a2a'); straps([5, 20], '#5a2018'); } }, up(pl, far) { if (!far) manica(pl, 4, 38, 13.2, 10.6, 6, '#b03a2a'); },
      shin(pl) { greave(pl, () => { scales(24, -14, 48, 16, 7, pl.ln, 0.5); fill('M20,-13 h3 v28 h-3Z', '#b03a2a'); }); }, thigh() { THIGH[5](); },
    },
    secutor: { // гладкое яйцо с двумя глазницами: сети не за что зацепиться; самые толстые пластины
      head: { shut: true, draw(pl, cr) { nape(pl); form(P('M-24,8 L-14,34 L20,38 L24,12Z'), pal('#5a2a22'), 4, 1.6); met(P('M-35,12 C-46,-22 -32,-58 3,-60 C32,-60 45,-40 42,-10 C41,10 36,24 25,37 C12,39 -2,34 -10,26 C-20,28 -30,24 -35,12Z'), pl, 46, 2, -14, 2, () => { br(pl.hi, 1.8, [[-31, -14, -24, -48, 6, -54]]); br(pl.s, 2, [[-14, 26, -20, -4, -8, -20], [22, -16, 27, 10, 24, 37]]); wear(18, 8, -34, -56, 74, 86, pl.hi, 0.55); wear(12, 5, -34, -56, 74, 86, pl.d, 0.6); });
          met(P('M-15,-14 C2,-23 24,-27 43,-22 L43.5,-15 C24,-19 4,-15 -9,-7 C-9,8 -5,20 6,33 L-2,34 C-14,22 -18,4 -15,-14Z'), pl, 24, 6, 0, 1.5, () => line('M42,-18.6 C24,-23 4,-19 -12,-10 C-13,8 -8,22 2,33', '#b03a2a', 2.2)); for (const [x, r] of [[8, 7], [32, 5.6]]) { met(new Path2D(`M${x - r},-5 a${r},7 0 1,0 ${r * 2},0 a${r},7 0 1,0 ${-r * 2},0`), pl, 9, x, -5, 1.4); c.fillStyle = '#150b16'; c.beginPath(); c.ellipse(x, -5, r - 2.6, 4.4, 0, 0, 7); c.fill(); peep(cr, [x + 1], -5, 1.6); } for (const [x, y] of [[4, 18], [10, 19], [16, 20], [7, 25], [13, 26], [29, 18], [34, 16], [31, 24]]) dot(x, y, 1.5, pl.ln); rivets([[-27, 6], [-22, 16], [-14, 22]], pl, 1.8); },
        back(pl) { crest(['#a3162a', '#e0503f'], LOW.map(([x, y]) => [x - 1, y - 9])); met(P('M26,-52 C16,-74 -20,-76 -38,-50 C-46,-36 -46,-18 -42,-2 L-32,-6 C-34,-32 -14,-54 16,-54Z'), pl, 28, -10, -44, 1.8, () => line('M20,-57 C8,-68 -18,-68 -33,-47 C-40,-34 -41,-18 -38,-5', pl.s, 1.6)); } },
      fore(pl, far) { manica(pl, -4, 33, 13.2, 9.8, 4); rivets([[4, -6], [13, -5], [22, -5], [4, 6], [13, 5], [22, 4]], pl, 1.5); if (far) straps([8], '#3a2620'); }, up(pl, far) { manica(pl, far ? 14 : 3, 38, 14, 11.4, far ? 3 : 4); },
      shin(pl) { greave(pl, () => { br(pl.hi, 1.8, [[8, -3, 28, -6, 47, -3]]); br(pl.d, 1.8, [[8, 0, 28, -2, 47, 0]]); rivets([[14, 8], [26, 7], [38, 5]], pl, 1.7); }); met(P('M39,-10.4 L47,-10 L47.6,9 L39,10.6Z'), pl, 10, 44, 0, 1.5); }, thigh() { THIGH[4](); },
    },
  };
  // Нагрудники, наплечники и поясные цвета школ
  const GRIF = 'M-6,-56 C-2,-74 12,-88 32,-86 C48,-84 54,-70 48,-58 C44,-52 36,-54 37,-61 C38,-66 34,-70 28,-68 C20,-64 20,-56 21,-49Z';
  Object.assign(SETS.retiar, {
    kilt: '#2f7f86', loin: true,
    body(pl, K) { // открытая грудь: чешуйчатая перевязь, раковина и сетчатый пояс с грузилами
      const tl = pal('#2f5f68'), rp = pal('#cdb98a'); if (K.look.fem) strophium(K); c.save(); c.clip(K.tp(2.4));
      form(P('M4,-92 L34,-92 C28,-54 4,-24 -26,-2 L-44,-18 C-16,-34 4,-58 4,-92Z'), tl, 3, 1.7); met(P('M10,-92 L28,-92 C23,-56 0,-28 -26,-9 L-36,-18 C-12,-34 8,-60 10,-92Z'), pl, 26, 0, -46, 1.3, () => scales(-44, -94, 40, 4, 8, pl.ln, 0.85));
      form(P('M-44,-25 C-14,-15 16,-15 44,-27 L44,-9 C16,3 -14,3 -44,-7Z'), tl, 3, 1.6, () => { const q = new Path2D(); for (let x = -50; x < 50; x += 8) { q.moveTo(x, -30); q.lineTo(x + 18, 6); q.moveTo(x + 18, -30); q.lineTo(x, 6); } line(q, rp.ln, 2.6); line(q, rp.m, 1.3); }); c.restore();
      met(P('M7,-34 L1,-37 C-9,-41 -13,-52 -7,-59 C-1,-65 15,-65 21,-59 C27,-52 23,-41 13,-37Z'), pl, 17, 7, -50, 1.7, () => { line('M7,-36 L-7,-53 M7,-36 L-1,-60 M7,-36 L7,-63 M7,-36 L15,-60 M7,-36 L21,-53', pl.s, 1.8); line('M6,-37 L-8,-54 M6,-37 L-2,-61 M6,-37 L6,-64 M6,-37 L14,-61 M6,-37 L20,-54', pl.hi, 0.7); }); rivets([[-18, -9], [-6, -6], [6, -6], [17, -9]], pl, 2.6);
    },
    paul(pl, near) { if (near) { form(P('M-17,6 C-20,-10 -8,-19 3,-17 C14,-15 16,-4 13,6 C6,0 -8,0 -17,6Z'), pal('#2f5f68'), 3, 1.6, () => line('M-14,-1 C-6,-6 6,-6 12,-1', '#cdb98a', 1.6)); rivets([[-9, -8], [0, -10], [8, -7]], pl, 1.7); } else fr(0, 0, 0, -1.08, 1.08, () => galerus(true, pl)); },
  });
  Object.assign(SETS.thraex, {
    kilt: '#2f6a48',
    body(pl, K) { // короткий пекторал с грифоном поверх зелёной стёганки, ремни накрест и фестоны
      const g = pal('#3b7350'), { N, X } = K; form(K.tp(2), g, 6, 1.8, () => { quilt(-46, -90, 46, 14, 11, g.d, 0.7); fill('M7,-40 C10,-26 8,-14 5,12 L-40,12 L-40,-40Z', g.s, 0.3); });
      c.save(); c.clip(K.tp(4)); const l = pal('#5a321c'); form(P('M-44,-22 L-30,-34 L30,8 L18,18Z'), l, 2, 1.4); form(P('M44,-24 L32,-36 L-26,8 L-14,18Z'), l, 2, 1.4); met(P('M-4,-13 L2,-19 L10,-13 L2,-6Z'), pl, 9, 3, -13, 1.4, () => dot(3, -13, 2, pl.ln));
      for (let i = 0; i < 7; i++) form(new Path2D(`M${-31 + i * 10},-46 h9.4 l0.4,14 l-5,5 l-5,-5Z`), pal('#d8c69a'), 2, 1.2, () => fill(new Path2D(`M${-31 + i * 10},-36 h10 v3 h-10Z`), '#2f6a48'));
      met(P('M-46,-92 L-12,-92 C-6,-70 14,-70 20,-92 L46,-92 L46,-50 C34,-36 18,-40 4,-34 C-12,-40 -32,-36 -46,-48Z'), pl, 42, 2, -60, 1.9, () => { line('M-46,-52 C-32,-41 -12,-45 4,-39 C18,-45 34,-41 46,-55', pl.s, 1.8); line('M-46,-53.4 C-32,-42.4 -12,-46.4 4,-40.4 C18,-46.4 34,-42.4 46,-56.4', pl.hi, 0.8); wear(9, 8, -34, -84, 66, 46, pl.hi, 0.55); }); c.restore();
      fr(-14, -8, 0, 0.8, 0.8, () => { met(P(GRIF), pl, 22, 22, -68, 2.6, () => { line('M4,-58 C8,-72 20,-80 33,-79 C42,-77 46,-68 43,-60', pl.s, 2.6); dot(34, -73, 3, pl.ln); line('M0,-62 l8,3 M5,-70 l7,4 M13,-77 l5,5', pl.s, 2.4); }); }); line('M-15,-81 C-7,-64 13,-64 19,-81', pl.ln, 5); line('M-15,-81 C-7,-64 13,-64 19,-81', '#2f6a48', 3); rivets([[N + 6, -56], [X - 5, -57]], pl, 2);
    },
    paul(pl) { tabs('#2f6a48', pl); met(P('M-21,11 C-26,-10 -11,-23 3,-21 C16,-19 20,-6 17,10 C7,5 -8,5 -21,11Z'), pl, 20, -2, -5, 1.8, () => scales(-28, -26, 24, 16, 8, pl.ln, 0.85)); line('M-20,9 C-8,4 6,4 16,8', pl.ln, 4.4); line('M-20,9 C-8,4 6,4 16,8', pl.hi, 2); },
  });
  Object.assign(SETS.murm, {
    kilt: '#b03a2a',
    body(pl, K) { // литая кираса: рыба-мормир на алой эмали, волны по подолу
      const { N, X } = K; met(K.tp(3.8), pl, 46, 2, -40, 1.9, () => {
        muscles(Object.assign({}, pl, { ln: pl.s }), K, 0.55); fill('M-46,-68 C-16,-60 20,-60 46,-70 L46,-36 C20,-26 -16,-26 -46,-34Z', pl.ln); fill('M-46,-65 C-16,-57 20,-57 46,-67 L46,-39 C20,-29 -16,-29 -46,-37Z', '#a8322a'); br('#6d1a22', 3, [[-44, -40, -10, -30, 44, -41]], 0.8); br('#e0705a', 1.6, [[-40, -62, 0, -55, 42, -64]], 0.8);
        for (const y of [-14, -4, 6]) { const w = `M-46,${y} q6,-9 11.5,0 t11.5,0 t11.5,0 t11.5,0 t11.5,0 t11.5,0 t11.5,0 t11.5,0`; line(w, pl.s, 2.4); line(new Path2D(w), pl.hi, 0.9, 0.8); } wear(8, 12, -34, -80, 66, 80, pl.hi, 0.5); });
      met(P('M-21,-46 C-12,-61 8,-62 19,-51 L30,-61 L27,-48 L31,-35 L19,-43 C9,-33 -12,-33 -21,-46Z'), pl, 18, 2, -48, 1.7, () => { scales(-9, -64, 20, -32, 6.4, pl.s, 0.9); line('M-10,-60 C-6,-52 -6,-42 -10,-34 M20,-50 L28,-56 M20,-47 L27,-47 M20,-44 L28,-38', pl.s, 1.6); dot(-14.5, -48.5, 2, pl.ln); }); form(P('M-3,-58 C2,-66 10,-66 13,-57Z'), pal('#b03a2a'), 1.4, 1.2);
      line('M-14,-81 C-6,-68 12,-68 18,-81', pl.ln, 5.4); line('M-14,-81 C-6,-68 12,-68 18,-81', pl.l, 3.2); rivets([[N + 5, -72], [X - 4, -73]], pl, 1.9);
    },
    paul(pl) { tabs('#b03a2a', pl); for (const [y, k] of [[6, 0.84], [-1, 0.95], [-8, 1]]) fr(-1, y, 0, k, k, () => met(P('M-19,8 C-23,-6 -11,-15 2,-14 C14,-13 18,-3 16,7 L9,3 L4,9 L-3,4 L-10,10Z'), pl, 17, -2, -3, 1.5, () => br(pl.hi, 0.9, [[-18, 2, -4, -9, 15, 1]]))); },
  });
  Object.assign(SETS.secutor, {
    kilt: '#5a2a22',
    body(pl, K) { // гладкий колокол с ребром посередине: клинку не за что зацепиться
      const { N, X } = K; met(K.tp(6), pl, 50, 3, -40, 2.2, () => {
        fill('M5,-90 C9,-60 9,-30 5,20 L-60,20 L-60,-60 C-30,-50 -6,-66 5,-90Z', pl.d, 0.2); br(pl.hi, 2.2, [[5, -72, 9, -40, 5, 4]]); br(pl.d, 2, [[2.4, -72, 6, -40, 2.4, 4]], 0.8); br(pl.hi, 3, [[14, -74, 27, -56, 20, -24]], 0.75);
        for (const y of [-26, -10]) { line(`M-46,${y - 2} C-18,${y + 8} 22,${y + 8} 46,${y - 5}`, pl.ln, 2.6); line(`M-46,${y + 0.4} C-18,${y + 10.4} 22,${y + 10.4} 46,${y - 2.6}`, pl.hi, 1); } wear(16, 21, -36, -82, 72, 88, pl.d, 0.5); wear(16, 9, -36, -82, 72, 88, pl.hi, 0.5); });
      met(P('M-20,-86 C-20,-66 -10,-61 3,-61 C16,-61 25,-67 24,-86 L15,-84 C14,-73 9,-70 3,-70 C-4,-70 -10,-73 -11,-84Z'), pl, 18, 2, -72, 1.7, () => line('M-15,-84 C-14,-68 -6,-65.4 3,-65.4 C12,-65.4 20,-69 20,-84', '#b03a2a', 2.4)); const e = [[N + 1, -62], [N + 3, -50], [-20, -20], [-19, -4], [X, -63], [X - 1, -51], [21, -21], [20, -5]]; rivets(e, pl, 2.1);
    },
    paul(pl) { met(P('M-22,17 C-28,-2 -13,-10 1,-9 C15,-8 20,2 17,15 C7,9 -8,9 -22,17Z'), pl, 19, -2, 4, 1.8, () => line('M-20,12 C-8,5 6,5 16,11', '#b03a2a', 2)); met(P('M-24,8 C-30,-15 -13,-28 3,-26 C19,-24 23,-7 19,7 C8,1 -9,1 -24,8Z'), pl, 24, -2, -8, 2, () => { br(pl.hi, 2, [[-20, -4, -10, -20, 6, -22]]); br(pl.s, 1.5, [[-23, 3, -4, -6, 19, 2]]); }); rivets([[-17, 0], [13, -1]], pl, 1.9); },
  });
  // ---------- Сеты бойцов из дальних земель (G.SETS, far: 1). Цвет свой, от уровня вещи не зависит ----------
  // Поля сверх школьных: pl палитра, cape и rag плащ и рваный край, glove цвет перчатки, foot своя обувь
  const BLK = metPal('#434a60', '#97a3bf', '#1b1d2b', '#b01c30'), CRIMSON = '#a3182c';
  // Латная кость: гладкая пластина от x0 до x1 с ребром
  const plateBone = (pl, x0, x1, w0, w1, fn) => met(new Path2D(`M${x0},${-w0} C${lerp(x0, x1, 0.3)},${-w0 - 2} ${lerp(x0, x1, 0.7)},${-w1 - 1.4} ${x1},${-w1} L${x1 + 1.6},0 L${x1},${w1} C${lerp(x0, x1, 0.7)},${w1 + 1.4} ${lerp(x0, x1, 0.3)},${w0 + 2} ${x0},${w0} L${x0 - 1.6},0Z`), pl, w0 + 2, (x0 + x1) / 2, 0, 1.7, () => { br(pl.hi, 1, [[x0 + 2, -w0 * 0.35, (x0 + x1) / 2, -w0 * 0.55, x1 - 1, -w1 * 0.35]]); br(pl.d, 1.1, [[x0 + 2, -w0 * 0.12, (x0 + x1) / 2, -w0 * 0.28, x1 - 1, -w1 * 0.1]]); if (fn) fn(); });
  SETS.knight = {
    pl: BLK, kilt: '#5c1220', cape: '#8e1524', rag: 1.5, glove: '#4b5268',
    head: { shut: true, draw(pl, cr) { // глухой шлем с острым теменем: крестовая накладка, узкая щель, дыхала
      form(P('M-26,10 L-24,46 C-8,56 18,58 32,48 L28,14Z'), pal('#4a4e60'), 4, 1.6, () => scales(-30, 8, 36, 60, 5, '#14121c', 0.9));
      met(P('M-35,10 C-42,-20 -30,-52 2,-70 C30,-56 43,-34 42,-8 L39,18 L25,40 C8,43 -8,39 -20,30 C-29,26 -34,19 -35,10Z'), pl, 46, 2, -14, 2.1, () => { fill('M24,-60 C27,-30 27,10 24,44 L60,44 L60,-60Z', pl.d, 0.35); br(pl.hi, 2, [[-31, -8, -27, -40, 0, -62]]); wear(18, 8, -34, -60, 74, 96, pl.hi, 0.5); line('M-36,8 C-24,14 -4,18 20,22', pl.d, 1.6); line('M-36,9.6 C-24,15.6 -4,19.6 20,23.6', pl.hi, 0.7); });
      fill('M-12,-15 C2,-13 14,-11 23,-10 L41,-14 L41,-7 L24,-1.6 C12,-3 0,-5 -12,-8Z', '#0b0710'); peep(cr, [9, 32], -7, 1.8);
      met(P('M20,-66 L27,-62 C28,-50 28,-34 28,-19 L43,-23 L43,-15 L27,-10 C14,-11 0,-13 -14,-16 L-14,-22 C-2,-20 10,-18 21,-18 C21,-36 21,-52 17,-60Z'), pl, 18, 18, -30, 1.4, () => { line('M23,-62 C24.6,-48 24.6,-32 24.4,-16', pl.hi, 1); }); met(P('M21,-3 L28,-4.6 C28.6,12 28,26 25,41 L19,41 C22,26 22,12 21,-3Z'), pl, 9, 24, 18, 1.4);
      for (const [x, y] of [[-2, 6], [6, 8], [14, 9.4], [2, 14], [10, 16], [-3, 21], [6, 24], [14, 25], [34, 5], [33, 13], [31, 21]]) { dot(x, y, 1.8, '#0b0710'); dot(x + 0.5, y + 1.2, 0.8, pl.l, 0.5); } rivets([[-26, 5], [-14, 10], [-10, -19], [38, -19], [24, -54]], pl, 1.6); },
      back(pl) { // рваный алый султан
        const w = S.dyn.hx * 12, q = pal(CRIMSON); form(sm([[2, -66], [-10, -88], [-34, -92], [-58 + w * 0.4, -74], [-70 + w, -42], [-64 + w, -30], [-74 + w * 1.2, -10], [-60 + w, -14], [-62 + w * 1.2, 10], [-48 + w * 0.8, -6], [-42 + w * 0.6, 6], [-40, -22], [-30, -48], [-10, -60]]), q, 6, 1.9, () => { br(q.d, 1.8, [[-2, -68, -30, -84, -62, -40], [-6, -66, -34, -66, -58, -10], [-12, -62, -34, -52, -46, -8], [-4, -72, -28, -88, -52, -72]], 0.85); br(q.l, 1, [[0, -72, -26, -88, -56, -60], [-8, -66, -34, -72, -62, -28]], 0.8); }); met(P('M-8,-60 L6,-74 L14,-62 L2,-54Z'), pl, 10, 4, -64, 1.5); } },
    up(pl) { plateBone(pl, 6, 34, 13.6, 11, () => { line('M27,-14 v28', pl.t, 1.8); rivets([[12, 5], [22, 5]], pl, 1.3); }); },
    fore(pl) { // налокотник с крылом, наруч и раструб перчатки
      plateBone(pl, 7, 27, 11, 9, () => line('M12,-13 v26', pl.d, 1.2)); met(P('M22,-10 L34,-12 C37,-5 37,5 34,12 L22,10 C24,4 24,-4 22,-10Z'), pl, 12, 28, 0, 1.6, () => { line('M32,-12 C35,-5 35,5 32,12', pl.t, 1.7); });
      met(P('M-11,-8 C-6,-15 6,-14 10,-8 L20,0 L10,8 C5,14 -6,14 -11,8 C-14,3 -14,-3 -11,-8Z'), pl, 14, 0, 0, 1.7, () => { line('M-9,0 L16,0', pl.s, 1.6); line('M-9,-1.4 L16,-1.4', pl.hi, 0.8); }); dot(-1, 0, 2.6, pl.ln); dot(-1, 0, 1.6, pl.t); },
    thigh(pl) { form(P('M10,-16 L44,-11 L44,9 L10,15Z'), pal('#23212e'), 3, 1.4); for (const [a, b, u, v] of [[8, 22, 17.6, 15.6], [19, 33, 16, 13.8], [30, 44, 14.2, 12]]) met(new Path2D(`M${a},${-u} C${a + 5},${-u - 1} ${b - 2},${-v - 1} ${b},${-v} C${b + 3},-6 ${b + 3},4 ${b},8 L${a},10Z`), pl, 15, (a + b) / 2, -4, 1.5, () => br(pl.hi, 0.9, [[a + 3, -8, (a + b) / 2, -9, b, -7]])); },
    shin(pl) { met(P('M4,-10.6 C16,-13 34,-10 49,-8.6 L50,8.4 C38,10.6 24,14.4 12,13.6 L4,10Z'), pl, 15, 26, 0, 1.8, () => { br(pl.hi, 1.5, [[9, -3, 28, -6, 48, -3]]); br(pl.d, 1.5, [[9, -0.6, 28, -3, 48, 0]]); line('M42,-12 v24', pl.t, 2); wear(7, 5, 8, -10, 38, 20, pl.hi, 0.5); }); met(P('M-13,-6 C-10,-15 2,-17 9,-12 L19,-1 L9,10 C0,14 -9,12 -13,5Z'), pl, 15, 0, -2, 1.8, () => { line('M-11,-1 L15,-1', pl.s, 1.6); line('M-11,-2.4 L15,-2.4', pl.hi, 0.8); }); met(P('M-4,2 L9,8 L6,17 L-6,14Z'), pl, 9, 1, 10, 1.4); dot(-1, -2, 2.4, pl.t); },
    foot(pl) { met(P('M-9,-13 L9,-13 C10,-7 13,-4 18,-1 L31,6 L27,10.5 L-11,10.5 C-13,2 -11,-6 -9,-13Z'), pl, 14, 6, 0, 1.8, () => { for (const x of [9, 14, 19, 24]) line(new Path2D(`M${x},${-8 + (x - 9) * 0.55} C${x + 3},-1 ${x + 2},6 ${x - 1},11`), pl.ln, 1.3); br(pl.hi, 1, [[-6, -8, 4, -6, 14, -1]]); }); fill('M-11,9 L27.6,9 L27,11 L-11,11Z', pl.ln); },
    body(pl, K) { // выпуклая кираса с ребром, острый набрюшник, горжет, алая эмаль
      const { N, X } = K; met(K.tp(5), pl, 48, 3, -42, 2.1, () => { fill('M6,-90 C11,-60 11,-30 6,20 L-60,20 L-60,-60 C-30,-50 -6,-66 6,-90Z', pl.d, 0.25); br(pl.hi, 2.2, [[6, -74, 12, -44, 6, 6]]); br(pl.d, 2, [[3, -74, 8.6, -44, 3, 6]], 0.9); br(pl.hi, 2.4, [[15, -74, 27, -58, 22, -36]], 0.7); wear(20, 21, -36, -82, 72, 88, pl.hi, 0.45); wear(12, 4, -36, -82, 72, 88, pl.ln, 0.5); });
      c.save(); c.clip(K.tp(5)); met(P('M-60,-30 C-30,-34 -8,-42 6,-58 C16,-43 32,-36 60,-34 L60,20 L-60,20Z'), pl, 30, 4, -20, 1.8, () => { br(pl.hi, 1.8, [[6, -50, 11, -30, 6, 4]]); for (const y of [-18, -6]) { line(`M-50,${y - 3} C-20,${y + 7} 24,${y + 7} 50,${y - 6}`, pl.ln, 2.2); line(`M-50,${y - 1} C-20,${y + 9} 24,${y + 9} 50,${y - 4}`, pl.hi, 0.9); } }); line('M-60,-34.4 C-30,-38.4 -9,-46 6,-62 C17,-47 32,-40.4 60,-38.4', pl.ln, 4); line('M-60,-34.4 C-30,-38.4 -9,-46 6,-62 C17,-47 32,-40.4 60,-38.4', pl.t, 2.3); c.restore();
      met(P('M-21,-88 C-21,-69 -11,-62 3,-60 C17,-62 27,-69 26,-88 L15,-85 C13,-76 9,-73 3,-73 C-4,-73 -10,-76 -11,-85Z'), pl, 18, 2, -74, 1.8, () => { line('M-16,-85 C-15,-71 -7,-66 3,-65 C13,-66 21,-71 21,-85', pl.t, 2); }); form(P('M6,-34 L12,-25 L6,-12 L0,-25Z'), pal('#c01f3a'), 2.4, 1.5, () => dot(7.4, -27, 1.5, '#ffc0c0')); rivets([[N + 2, -56], [N + 5, -44], [X, -57], [X - 2, -46], [-18, -8], [21, -9]], pl, 1.9); },
    paul(pl, near) { // три пластины внахлёст и острый гребень
      for (const [y, k] of [[13, 0.8], [6, 0.92]]) fr(-1, y, 0, k, k, () => met(P('M-21,9 C-25,-7 -12,-16 2,-15 C15,-14 20,-4 18,8 C8,3 -8,3 -21,9Z'), pl, 18, -2, -3, 1.7, () => br(pl.hi, 1, [[-20, 3, -4, -5, 17, 2]])));
      met(P('M-26,8 C-33,-14 -15,-30 3,-28 C20,-26 25,-8 20,8 C9,1 -10,1 -26,8Z'), pl, 25, -2, -9, 2, () => { br(pl.hi, 2, [[-22, -4, -12, -21, 6, -23]]); line('M-25,5 C-10,-2 9,-2 20,5', pl.t, 2); wear(6, 3, -22, -24, 38, 24, pl.hi, 0.6); });
      if (near) met(P('M-24,-10 C-26,-26 -20,-38 -8,-46 C-10,-36 -4,-30 8,-27 C-4,-26 -14,-20 -24,-10Z'), pl, 14, -12, -28, 1.7, () => br(pl.hi, 1.2, [[-21, -16, -19, -30, -11, -40]])); rivets([[-18, -4], [13, -5]], pl, 1.8); },
  };
  // Северный волк: железо и кольчуга, поверх серая шкура
  const NORD = metPal('#7c8896', '#d8e2ea', '#3b4452', '#c79a48'), FUR = '#8b8893', FURD = '#565361';
  const rings = (x0, y0, x1, y1, pl) => { scales(x0, y0, x1, y1, 4.6, pl.ln, 0.95); scales(x0 + 1, y0 + 1.6, x1, y1, 4.6, pl.hi, 0.4); };
  const RUNES = 'M0,-5 v10 M0,-5 l4,3 l-4,3 M8,-5 v10 M8,0 l4,-4 M16,5 v-10 l4,4 l-4,3 M25,-5 l-3,5 l3,5 M31,-5 v10 M28,-2 l6,4';
  SETS.wolf = {
    pl: NORD, kilt: '#3d516b', cape: '#625e6b', rag: 0.8,
    head: { ear: false, draw(pl) { // шлем с железными очками, по краю мех; лицо и борода человека открыты
      met(P('M-33,2 C-39,-24 -26,-52 4,-62 C28,-54 40,-38 38,-17 L20,-17 C4,-17 -10,-12 -16,0 L-22,8Z'), pl, 40, 0, -22, 1.9, () => { br(pl.hi, 1.4, [[-28, -14, -20, -44, 2, -54]]); wear(12, 3, -30, -56, 60, 36, pl.hi, 0.55); });
      met(P('M1,-64 L9,-62 C13,-48 15,-32 14,-17 L5,-17 C6,-32 5,-48 1,-64Z'), BRASS, 8, 8, -40, 1.3, () => line('M6,-58 C9,-44 10,-30 9.6,-18', BRASS.s, 1.2)); met(P('M-36,-1 C-24,-18 6,-26 39,-24 L40,-15 C12,-17 -14,-8 -30,7Z'), BRASS, 10, 2, -14, 1.5, () => { line('M-30,1 l5,-6 l2,5 l5,-8 l3,5 l6,-7 l3,5 l7,-6 l3,5 l7,-5 l3,5 l7,-4 l3,4 l6,-3', BRASS.s, 1.3); });
      met(new Path2D('M-9,-13 C0,-18 13,-19 19,-16 C25,-19 35,-19 40,-14 C41,-5 37,2 31,2 C27,2 25,-1 24,-4 L25,10 L18,11 L17,-3 C14,3 3,4 -3,0 C-7,-3 -9,-8 -9,-13Z M14.6,-8 A7.8,5 0 1,0 -1,-8 A7.8,5 0 1,0 14.6,-8Z M36.6,-8.6 A5.8,4.8 0 1,0 25,-8.6 A5.8,4.8 0 1,0 36.6,-8.6Z'), pl, 14, 16, -6, 1.4); rivets([[-24, -2], [38, -20]], pl, 1.5);
      form(P('M-31,4 L-14,2 C-13,14 -10,24 -4,34 L-22,44 C-32,32 -34,18 -31,4Z'), pal('#4a5160'), 4, 1.5, () => rings(-40, 0, 2, 48, pl)); },
      back() { // шкура с ушами лежит на затылке, как капюшон
        const w = S.dyn.hx * 10, q = pal(FUR), d = pal(FURD); for (const [x, y, a, k] of [[-24, -48, -2.05, 1], [-2, -56, -1.62, 0.9]]) fr(x, y, a, k, k, () => { form(P('M-6,-12 C8,-13 22,-6 32,2 C20,9 6,12 -6,11Z'), q, 4, 1.7, () => fill('M4,-5 C12,-5 20,-1 26,2 C18,5 10,6 4,5Z', '#3a3140')); });
        form(sm([[8, -58], [-22, -62], [-46, -44], [-55 + w * 0.3, -12], [-60 + w * 0.6, 24], [-46 + w * 0.5, 50], [-22, 52], [-14, 10], [-30, -10], [-14, -44]]), q, 7, 1.9, () => br(d.m, 2.4, [[-20, -58, -46, -30, -46, 14], [-30, -46, -52, -14, -50, 30], [-24, -30, -38, 0, -34, 40]], 0.7));
        locks([[-14, -60, -2.4, 18, 12, -0.7], [-28, -56, -2.7, 20, 13, -0.7], [-40, -46, -3.0, 20, 13, -0.7], [-48, -32, 2.9, 20, 13, -0.6], [-52, -16, 2.6, 22, 14, -0.5], [-54, 2, 2.4, 24, 14, -0.5], [-55, 20, 2.2, 24, 14, -0.4], [-50, 38, 1.9, 22, 14, -0.3], [-38, 48, 1.7, 20, 13, -0.2], [-26, 50, 1.5, 18, 12, 0]], q, 0.35, 1.5); } },
    up(pl) { form(P('M2,-13.4 C14,-15 24,-13 31,-11.4 L32,11 C22,13 12,14 2,13Z'), pal('#5b6472'), 4, 1.6, () => rings(-4, -18, 36, 18, pl)); line('M31,-11 L32,11', BRASS.ln, 4.4); line('M31,-11 L32,11', BRASS.l, 2.4); },
    fore(pl) { form(P('M4,-10.6 C14,-12.4 25,-9.4 32,-8 L33,8 C23,10 12,12 4,11Z'), pal('#5a3a28'), 3.4, 1.6); for (const y of [-6.4, 0, 6.4]) met(new Path2D(`M8,${y - 2} L30,${y * 0.8 - 1.8} L30,${y * 0.8 + 1.8} L8,${y + 2}Z`), pl, 4, 18, y, 1); for (const x of [10, 25]) met(new Path2D(`M${x},-11.6 h3.4 v23 h-3.4Z`), BRASS, 11, x, 0, 1); locks([[2, -9, 2.7, 13, 9, 0.2], [2, -3, 3.0, 14, 9, 0], [2, 4, -3.0, 14, 9, 0], [3, 9, -2.7, 13, 9, -0.2]], pal(FUR), 0.1, 1.2); },
    thigh() { form(P('M8,-17 C22,-18 34,-14 45,-11 L45,9 C34,12 22,15 8,15Z'), pal('#4b5f78'), 5, 1.6, () => { const q = pal('#4b5f78'); br(q.d, 1.6, [[10, -10, 26, -4, 43, -8], [12, 4, 26, 2, 42, 6]], 0.7); for (let x = 12; x < 44; x += 8) line(new Path2D(`M${x},-20 v40`), '#2c3a50', 1.6, 0.6); }); },
    shin() { form(P('M0,-11 C16,-13 34,-10 48,-9 L49,9 C36,12 24,15 12,14 L0,11Z'), pal('#5a3a28'), 4, 1.7); line('M46,-8 L30,10 M46,9 L30,-9 M30,-9 L15,13 M30,10 L15,-11', '#24160f', 4.6); line('M46,-8 L30,10 M46,9 L30,-9 M30,-9 L15,13 M30,10 L15,-11', '#c49a62', 2.6); locks([[4, -11, 0.4, 17, 11, 0.3], [5, -5, 0.2, 19, 11, 0], [5, 2, 0, 19, 11, 0], [4, 8, -0.2, 18, 11, 0], [2, 12, -0.4, 16, 11, -0.2]], pal(FUR), 0.1, 1.4); },
    foot() { boot(12, '#5a3a28'); line('M-9,-2 L12,3 M-9,5 L9,-6', '#24160f', 3.6); line('M-9,-2 L12,3 M-9,5 L9,-6', '#c49a62', 2); },
    body(pl, K) { // кольчуга, перевязь, бронзовая фибула с волчьим узлом, мех на вороте
      form(K.tp(4), pal('#6a7583'), 8, 2, () => { rings(-52, -92, 52, 20, pl); fill(P('M7,-46 C10,-30 8,-14 5,12 L-44,12 L-44,-40 C-16,-32 0,-34 7,-46Z'), '#2a2f44', 0.35); });
      const st = pal('#5a3422'); form(P('M-30,-74 L-18,-80 L26,-10 L19,0Z'), st, 2, 1.5); form(P('M33,-74 L23,-80 L-24,-12 L-18,-1Z'), st, 2, 1.5); rivets([[-19, -68], [-11, -55], [15, -27], [21, -16], [23, -68], [15, -55], [-12, -20]], BRASS, 1.6);
      met(P('M-9,-42 a13,13 0 1,0 26,0 a13,13 0 1,0 -26,0'), BRASS, 14, 4, -42, 1.8, () => { line('M-4,-42 a8,8 0 1,0 16,0 a8,8 0 1,0 -16,0', BRASS.s, 1.4); line('M0,-47 L4,-40 L8,-47 M-1,-39 L4,-35 L9,-39 M4,-40 L4,-35', BRASS.ln, 1.8); });
      fur([[-26, -78, 2.2], [-17, -81, 1.9], [-8, -78, 1.7], [0, -74, 1.55], [9, -74, 1.5], [18, -78, 1.3], [26, -79, 1.0]], FUR, 12); },
    paul(pl, near) { const q = pal(FUR); locks([[-20, 2, 2.1, 24, 15, 0.3], [-12, 6, 1.8, 26, 15, 0.1], [-2, 8, 1.6, 27, 15, 0], [8, 6, 1.35, 25, 15, -0.1], [15, 1, 1.0, 22, 14, -0.3]], pal(FURD), 0.2, 1.6); locks([[-20, -8, 2.5, 23, 15, 0.3], [-15, -2, 2.0, 25, 16, 0.2], [-5, 0, 1.7, 25, 16, 0], [6, -1, 1.4, 24, 16, -0.1], [14, -7, 0.9, 22, 15, -0.2], [-12, -16, 2.9, 20, 14, 0.4], [6, -17, 0.4, 18, 13, 0.3]], q, 0.15, 1.6); if (near) met(P('M-13,-9 a11,11 0 1,0 22,0 a11,11 0 1,0 -22,0'), pl, 12, -2, -9, 1.7, () => { line('M-2,-16 v14 M-2,-14 l5,4 l-5,4', '#8fd3f2', 2); }); },
  };
  // Пустынный скорпион: чёрный лак и песок, лицо под повязкой, над шлемом жало
  const LACQ = metPal('#40363c', '#a8949a', '#171219', '#e0aa48'), SAND = metPal('#cf9f58', '#ffe3a8', '#7d5426', '#2a1f24'), LINEN = '#d9b981';
  const SCORP = 'M0,7 L0,-5 M-2,-4 C-10,-5 -13,-12 -8,-18 M2,-4 C10,-5 13,-12 8,-18 M-8,-18 l5,2 M8,-18 l-5,2 M-1,-2 l-10,-1 M-1,2 l-10,3 M-1,5 l-8,7 M1,-2 l10,-1 M1,2 l10,3 M1,5 l8,7 M0,7 C0,21 15,21 14,9 C14,4 9,3 7,7';
  const scorp = (x, y, k, col = SAND) => fr(x, y, 0, k, k, () => { line(SCORP, col.ln, 5.4); line('M0,8 L0,-6', col.ln, 9); line('M0,7 L0,-5', col.m, 6.4); line(SCORP, col.l, 2.6); });
  SETS.scorpion = {
    pl: LACQ, kilt: '#b98a4e', loin: true, glove: '#6b4a34',
    head: { ear: false, draw(pl) {
      const q = pal(LINEN); form(P('M-24,2 C-8,6 6,5 17,2 L32,-1 C33,12 30,24 23,34 C12,39 -4,36 -14,28 C-22,20 -26,12 -24,2Z'), q, 5, 1.7, () => { br(q.d, 1.6, [[-22, 8, 2, 14, 31, 5], [-19, 18, 4, 22, 30, 13], [-12, 28, 6, 30, 26, 22]], 0.75); br(q.hi, 0.9, [[-20, 5, 4, 10, 30, 2], [-17, 15, 5, 19, 29, 10]], 0.8); });
      met(P('M-35,6 C-41,-24 -28,-52 2,-60 C28,-54 40,-38 38,-18 L22,-15 C6,-16 -10,-12 -16,0 L-22,12Z'), pl, 40, 0, -22, 1.9, () => { scales(-44, -58, 44, 10, 9, pl.l, 0.6); br(pl.hi, 1.6, [[-29, -14, -22, -42, 0, -52]]); });
      met(P('M-37,2 C-24,-17 6,-26 40,-23 L46,-13 L30,-16 C8,-17 -14,-8 -30,10Z'), SAND, 11, 4, -13, 1.5, () => line('M-33,3 C-20,-12 8,-20 40,-18', SAND.s, 1.3)); met(P('M14,-24 L22,-36 L30,-23 L23,-9Z'), SAND, 9, 22, -24, 1.4, () => dot(22, -24, 2.6, '#8e1a22'));
      for (const [x, y, a, k] of [[-37, -26, -2.2, 1.12], [-45, -44, -1.9, 1.05], [-49, -63, -1.5, 0.98], [-46, -81, -1.0, 0.92], [-34, -95, -0.45, 0.86], [-18, -101, 0.05, 0.8]]) fr(x, y, a, k, k, () => met(P('M-9,-9.6 C-2,-13 8,-11 13,-7 C15,-2 15,3 13,7 C7,11 -3,12 -9,9.6 C-6,3 -6,-3 -9,-9.6Z'), pl, 12, 1, 0, 1.6, () => { line('M8,-10 C11,-3 11,3 8,10', SAND.m, 2.2); }));
      met(P('M-9,-110 C4,-114 13,-108 14,-99 C22,-96 30,-87 32,-74 C24,-82 16,-86 8,-87 C-2,-86 -10,-92 -9,-110Z'), SAND, 16, 6, -98, 1.8, () => { br(SAND.hi, 1.4, [[-3, -107, 9, -106, 12, -96]]); fill('M20,-91 C26,-87 30,-81 32,-74 C26,-80 22,-83 17,-85Z', '#7fae3a', 0.75); }); },
      back() { const w = S.dyn.hx * 16, q = pal(LINEN); form(new Path2D(`M-26,0 C-40,6 -46,22 ${-56 + w},44 L${-46 + w},42 L${-42 + w},54 C-32,34 -24,24 -16,14Z M-26,-4 C-42,-4 -54,8 ${-68 + w * 1.2},18 L${-58 + w * 1.2},24 C-44,16 -34,10 -22,8Z`), q, 3, 1.6); } },
    up(pl) { for (const [a, k] of [[22, 0.86], [12, 0.94], [2, 1]]) met(new Path2D(`M${a},${-14 * k} C${a + 6},${-15 * k} ${a + 11},${-14 * k} ${a + 14},${-11 * k} L${a + 14},${11 * k} C${a + 10},${14 * k} ${a + 5},${15 * k} ${a},${14 * k} C${a + 3},5 ${a + 3},-5 ${a},${-14 * k}Z`), pl, 14, a + 6, 0, 1.6, () => line(new Path2D(`M${a + 11},${-14 * k} C${a + 14},-4 ${a + 14},4 ${a + 11},${14 * k}`), SAND.m, 2)); },
    fore(pl) { SETS.scorpion.wrap(6, 34); met(P('M-4,-11.6 C6,-15 18,-13 26,-10 L31,-3 L25,-1 L30,4 L22,5 C14,3 4,3 -4,6Z'), pl, 13, 12, -4, 1.7, () => { line('M-2,-8 C8,-11 18,-9 26,-6', SAND.m, 1.8); }); horn(6, -11, -2.3, 14, 8, 0.5, pal('#d9b06a'), 0); horn(16, -11, -2.3, 11, 7, 0.5, pal('#d9b06a'), 0); },
    wrap(a, b) { const q = pal(LINEN); form(new Path2D(`M${a},-9.6 C${a + 10},-10.4 ${b - 8},-8 ${b},-6.6 L${b},6.4 C${b - 8},8.6 ${a + 10},10.4 ${a},9.8Z`), q, 3, 1.4, () => { for (let x = a - 4; x < b; x += 5.4) br(q.d, 0.9, [[x, 12, x + 5, 1, x + 7, -12]], 0.8); }); },
    thigh() { const q = pal('#b98a4e'); form(P('M4,-18 C20,-20 38,-17 47,-12 L47,11 C36,16 20,18 4,16Z'), q, 6, 1.7, () => br(q.d, 2, [[6, -8, 26, -2, 46, -8], [6, 6, 28, 2, 46, 6], [12, -16, 30, -10, 46, -12]], 0.7)); },
    shin(pl) { const q = pal(LINEN); form(P('M2,-11 C16,-12.6 34,-9.6 48,-8 L49,8 C36,11 24,14 12,13 L2,11Z'), q, 3.4, 1.6, () => { for (let x = 4; x < 50; x += 6) br(q.d, 1, [[x, 14, x + 5, 1, x + 7, -13]], 0.8); }); for (const [a, k] of [[30, 0.8], [17, 0.9], [4, 1]]) met(new Path2D(`M${a},${-11 * k} C${a + 8},${-14 * k} ${a + 13},${-12 * k} ${a + 17},${-8.6 * k} L${a + 18},0 C${a + 10},${3 * k} ${a + 5},${3 * k} ${a},${4 * k} C${a + 2},-3 ${a + 2},-6 ${a},${-11 * k}Z`), pl, 11, a + 8, -5, 1.5, () => line(new Path2D(`M${a + 13},${-12 * k} C${a + 16},-5 ${a + 16},-2 ${a + 14},3`), SAND.m, 1.7)); met(P('M-11,-5 C-9,-14 2,-15 9,-10 L15,-2 L8,7 C0,11 -9,10 -11,4Z'), pl, 13, 0, -2, 1.7, () => dot(1, -3, 3, SAND.m)); },
    foot() { boot(12, '#8a5f38', LINEN); },
    body(pl, K) { // ряды чёрной чешуи с песочной каймой, на груди скорпион, кушак
      met(K.tp(3.6), pl, 46, 2, -40, 1.9, () => { for (let r = 0, y = -92; y < 14; y += 9, r++) for (let x = -50 + (r % 2) * 5.6; x < 50; x += 11.2) { const q = new Path2D(`M${x},${y} C${x},${y + 9} ${x + 3},${y + 12} ${x + 5.6},${y + 13} C${x + 8},${y + 12} ${x + 11.2},${y + 9} ${x + 11.2},${y}`); line(q, pl.ln, 2.6); line(q, r % 3 === 1 ? SAND.m : pl.l, r % 3 === 1 ? 1.7 : 0.9, r % 3 === 1 ? 0.95 : 0.7); } fill(P('M7,-46 C10,-30 8,-14 5,12 L-44,12 L-44,-44 C-16,-34 0,-34 7,-46Z'), '#120d16', 0.3); });
      met(P('M-22,-80 C-14,-62 16,-60 27,-79 L30,-62 C24,-42 14,-34 4,-27 C-8,-34 -22,-44 -26,-62Z'), pl, 30, 2, -58, 1.8, () => { line('M-23,-66 C-18,-48 -8,-38 4,-31 C14,-38 24,-46 27,-66', SAND.m, 2); br(pl.hi, 1.6, [[-20, -70, -16, -52, -4, -42]]); }); scorp(3, -53, 0.86);
      const q = pal('#8e3a26'); c.save(); c.clip(K.tp(5)); form(P('M-50,-22 C-20,-13 20,-13 50,-24 L50,-8 C20,3 -20,3 -50,-6Z'), q, 4, 1.7, () => br(q.d, 1.6, [[-40, -14, 0, -2, 44, -16], [-40, -8, 0, 3, 44, -10]], 0.8)); c.restore(); },
    paul(pl, near) { for (const [y, k] of [[12, 0.78], [4, 0.9], [-5, 1.02]]) fr(-1, y, 0, k, k, () => met(P('M-22,9 C-27,-8 -13,-18 2,-17 C16,-16 21,-5 18,8 L10,4 L5,9 L-3,4 L-9,10 L-15,5Z'), pl, 19, -2, -4, 1.7, () => { line('M-21,6 L-15,2 L-9,7 L-3,1 L5,6 L10,1 L17,5', SAND.m, 1.9); br(pl.hi, 1.2, [[-18, -2, -8, -13, 6, -13]]); })); if (near) horn(-6, -20, -2.0, 22, 11, 0.9, pal('#d9b06a'), 4); },
  };
  // Морской охотник: бронза в зелёной патине, раковины, сеть
  const PATN = metPal('#5c9a8c', '#c8f0d8', '#275061', '#e2684a'), SHELL = metPal('#ecd2b4', '#fff8ea', '#b07f72', '#e2684a');
  // Гребешок: веер рёбер из точки (x, y), r радиус, a куда смотрит
  const shell = (x, y, r, a, pl = SHELL) => fr(x, y, a, r / 20, r / 20, () => { const o = [[-6, 3], [-8, -3]]; for (let i = 0; i <= 8; i++) { const t = -PI + 0.35 + (i * (PI - 0.7)) / 8, R1 = i % 2 ? 19 : 21; o.push([cos(t) * R1, sin(t) * R1 * 0.98 - 1]); } o.push([8, -3], [6, 3]); met(sm(o), pl, 20, 0, -9, 1.9, () => { const l = []; for (let i = 0; i < 8; i++) { const t = -PI + 0.52 + (i * (PI - 1.04)) / 7; l.push([0, 1, cos(t) * 11, sin(t) * 11, cos(t) * 21, sin(t) * 21]); } br(pl.s, 1.5, l, 0.9); br(pl.hi, 0.8, l.map((q) => q.map((n, i) => (i % 2 ? n : n + 1.7))), 0.9); line('M-15,-8 C-8,-16 8,-16 15,-8', pl.t, 1.5, 0.55); }); });
  const mesh = (q, col = '#d9c59a') => { line(q, '#2a2024', 3); line(q, col, 1.5); };
  SETS.sea = {
    pl: PATN, kilt: '#23606e',
    head: { ear: false, draw(pl) { // завиток наутилуса на виске, веер раковины надо лбом
      nape(pl); bowl(pl, () => { patina(16, -34, -54, 70, 46); for (const x of [-22, -8, 8, 24]) line(new Path2D(`M${x * 0.4},-58 C${x},-46 ${x * 1.1},-30 ${x * 1.15},-14`), pl.s, 1.7); }); cheek(pl); brim(pl, SHELL.l);
      met(P('M-32,-14 a13,13 0 1,0 26,0 a13,13 0 1,0 -26,0'), SHELL, 14, -19, -14, 1.7, () => { line('M-7,-14 C-7,-25 -23,-28 -29,-18 C-33,-8 -23,-2 -16,-6 C-10,-10 -13,-19 -20,-18 C-24,-16 -22,-11 -18,-12', SHELL.s, 1.9); line('M-10,-23 l-5,5 M-20,-27 l1,7 M-30,-19 l7,2 M-30,-8 l7,-3 M-20,-1 l1,-6', SHELL.t, 1.2); });
      shell(23, -23, 15, 0.1); dot(23, -24, 2.4, '#fff'); },
      back() { // коралловый плавник вместо гребня
        const q = pal('#d65a40'), w = S.dyn.hx * 7; form(new Path2D(`M22,-48 C20,-66 14,-80 4,-94 C2,-82 -2,-78 -8,-76 C-10,-88 -18,-96 -30,-100 C-26,-88 -28,-80 -34,-74 C-40,-80 -50,-82 ${-60 + w},-78 C-50,-70 -48,-60 -50,-52 C-58,-52 -64,-48 ${-70 + w},-38 C-58,-38 -52,-32 -50,-22 C-56,-18 -58,-10 ${-58 + w},0 L-36,-4 C-34,-32 -16,-50 12,-50Z`), q, 7, 2, () => { br(q.d, 1.7, [[12, -52, 8, -74, 4, -92], [-2, -52, -16, -72, -28, -96], [-14, -46, -34, -62, -56, -76], [-24, -36, -46, -42, -66, -38], [-30, -20, -44, -20, -56, -4]], 0.9); br(q.l, 1.1, [[8, -54, 4, -74, 1, -88], [-6, -52, -20, -70, -31, -92], [-18, -44, -36, -58, -56, -72], [-27, -34, -46, -39, -64, -36]], 0.8); }); ridge(PATN); } },
    up(pl, far) { met(P('M6,-13.6 L16,-13 L16,13 L6,13.6Z'), pl, 13, 11, 0, 1.6, () => line('M9,-14 v28 M13,-14 v28', pl.s, 1.3)); if (!far) mesh(P('M17,-11 L26,0 L17,11 M26,-11 L17,0 L26,11 L35,0 L26,-11 M35,-9 L26,0 L35,9')); },
    fore(pl) { met(P('M0,-12 C12,-14.6 24,-10.6 33,-10 L36,0 L33,10 C24,11 12,13 0,12.4Z'), pl, 13, 16, 0, 1.8, () => { line('M4,4 q4,-11 9,-3 t9,-2 t9,-2', pl.hi, 1.8); line('M4,7 q4,-11 9,-3 t9,-2 t9,-2', pl.s, 1.3); patina(6, 0, -10, 34, 20); }); for (const x of [2, 28]) { line(new Path2D(`M${x},-12 L${x + 3},11`), '#2a2024', 5.4); line(new Path2D(`M${x},-12 L${x + 3},11`), '#d9c59a', 3); } shell(-1, 5, 11, -1.7); },
    thigh() { const q = pal('#23606e'); form(P('M12,-17 C24,-17.6 35,-14 44,-11.6 L44,9 C34,12.6 24,14.6 12,14.6Z'), q, 4, 1.5); mesh(P('M10,-17 L22,-1 L10,14 M24,-17 L12,-1 L24,15 L36,0 L24,-17 M38,-14 L26,0 L38,12 M44,-6 L38,0 L44,6')); },
    shin(pl) { greave(pl, () => { line('M16,2 q5,-9 9,-2 t9,-2 t9,-2 t9,0', pl.hi, 1.6); line('M16,8 q5,-9 9,-2 t9,-2 t9,-2 t9,0', pl.s, 1.5); patina(9, 8, -10, 40, 22); }); shell(-1, 7, 15, 0); line('M44,-9 L45,9', '#2a2024', 5); line('M44,-9 L45,9', '#d9c59a', 2.8); },
    body(pl, K) { // литая чешуя, две раковины на груди, через плечо сеть с поплавками
      const { N, X } = K; squamaBody(pl, K, BRASS); patina(30, -36, -80, 72, 86); shell((N + 6) / 2 - 3, -43, 17, -0.1); shell((X + 6) / 2 + 3, -44, 15, 0.12);
      c.save(); c.clip(K.tp(6)); const b = P('M24,-92 L44,-86 C38,-48 12,-12 -34,8 L-46,-12 C-6,-26 20,-54 24,-92Z'); fill(b, '#1c2a30', 0.35); c.save(); c.clip(b); const q = new Path2D(); for (let i = -14; i < 16; i++) { q.moveTo(i * 9 - 60, -95); q.lineTo(i * 9 + 60, 20); q.moveTo(i * 9 + 60, -95); q.lineTo(i * 9 - 60, 20); } mesh(q); c.restore(); line('M24,-92 C20,-54 -6,-26 -46,-12 M44,-86 C38,-48 12,-12 -34,8', '#2a2024', 5); line('M24,-92 C20,-54 -6,-26 -46,-12 M44,-86 C38,-48 12,-12 -34,8', '#d9c59a', 2.8); c.restore();
      for (const [x, y] of [[31, -58], [20, -36], [3, -17], [-15, -5]]) form(new Path2D(`M${x - 4.4},${y} a4.4,4.4 0 1,0 8.8,0 a4.4,4.4 0 1,0 -8.8,0`), pal('#d65a40'), 1.6, 1.3); },
    paul(pl) { tabs('#23606e', BRASS); shell(-2, 11, 25, 0); rivets([[-2, 8]], BRASS, 2.6); },
  };
  // Преторианец: пурпур, золото, орёл
  const PRAE = metPal('#d3a13c', '#ffeeb4', '#7c4d18', '#7a2ba6'), PURP = '#6b2496';
  const EAGLE = 'M0,-9 C-5,-13 -11,-13 -16,-21 C-24,-20 -30,-13 -32,-3 L-26,-6 L-28,4 L-21,0 L-21,10 L-14,5 L-13,13 L-7,8 L-5,14 L-9,23 L0,19 L9,23 L5,14 L7,8 L13,13 L14,5 L21,10 L21,0 L28,4 L26,-6 L32,-3 C30,-13 24,-20 16,-21 C11,-13 5,-13 0,-9Z';
  const eagle = (x, y, k, pl) => fr(x, y, 0, k, k, () => { met(P(EAGLE), pl, 24, 0, 0, 2.2, () => { line('M-7,-8 C-14,-8 -20,-10 -26,-8 M-6,-3 C-12,-2 -17,-3 -22,-1 M-5,2 C-9,4 -13,4 -16,5 M7,-8 C14,-8 20,-10 26,-8 M6,-3 C12,-2 17,-3 22,-1 M5,2 C9,4 13,4 16,5 M-3,14 L-4,20 M3,14 L4,20 M0,12 V19', pl.s, 1.7); }); met(P('M-5,-9 C-6,-17 -1,-21 4,-20 C8,-19 10,-16 14,-13 C9,-13 7,-11 6,-7Z'), pl, 9, 2, -14, 1.9, () => dot(3.4, -16, 1.4, pl.ln)); });
  SETS.praetor = {
    pl: PRAE, kilt: PURP, cape: '#5e1f86',
    head: { ear: false, draw(pl) { nape(pl); bowl(pl, () => { line('M-28,-16 C-32,-34 -18,-46 -4,-44 C6,-42 6,-30 -3,-29 C-10,-30 -9,-37 -4,-37', pl.s, 1.8); line('M-29,-17 C-33,-35 -19,-47 -5,-45', pl.hi, 0.9); }); cheek(pl); fr(-8, 12, 0.35, 0.34, 0.34, () => { met(P(EAGLE), PRAE, 22, 0, 0, 2.6); });
      met(P('M-37,-1 C-24,-20 6,-30 41,-27 L41,-15 C12,-19 -14,-9 -30,7Z'), pl, 12, 2, -16, 1.6, () => line('M-33,0 C-20,-15 10,-23 40,-21', pl.t, 2.8)); for (let i = 0; i < 7; i++) leaf(-29 + i * 9, -3 - i * 3.1 + (i > 4 ? (i - 4) * 1.6 : 0), -1.05 + i * 0.06, 12, pl); met(P('M21,-40 L29,-30 L23,-18 L15,-29Z'), pl, 10, 22, -29, 1.4, () => dot(22, -29, 3.2, '#8b2fc0')); dot(23, -30.4, 1.1, '#f0d0ff'); },
      back(pl) { feather(-24, -36, -2.6, 46, 14, '#f0e8da'); crest([PURP, '#a55cd6'], CREST.map(([x, y]) => [x * 1.05, y < -40 ? y * 1.16 : y])); ridge(pl, 4); } },
    up(pl) { const q = pal(PURP); form(P('M0,-14.6 C12,-17 22,-15 28,-14 L30,13 C20,16 10,16 0,14Z'), q, 5, 1.7, () => br(q.d, 1.7, [[2, -8, 14, -4, 28, -9], [2, 4, 14, 3, 28, 6]], 0.8)); line('M27,-14 L29,13', pl.ln, 5.4); line('M27,-14 L29,13', pl.l, 3.2); },
    fore(pl) { met(P('M1,-12 C12,-14 24,-10.6 32,-9.6 L35,0 L32,9.6 C22,11 11,12.6 1,12Z'), pl, 13, 16, 0, 1.8, () => { fill('M3,-15 h4 v30 h-4Z M27,-14 h3.6 v28 h-3.6Z', pl.t); }); fr(17, 0, H, 0.36, 0.36, () => met(P(EAGLE), PRAE, 22, 0, 0, 2.8)); },
    thigh(pl) { fascia('#e9dcc2', pl); },
    shin(pl) { greave(pl, () => { fill('M42,-13 h4 v26 h-4Z', pl.t); line('M15,5 q4,-9 9,-3 t9,-3 t9,-1', pl.s, 1.4); }, true); fr(27, -1, H, 0.42, 0.42, () => met(P(EAGLE), PRAE, 22, 0, 0, 2.6)); },
    body(pl, K) { // парадная кираса: орёл во всю грудь, пурпурный пояс полководца узлом
      const { N, X } = K; met(K.tp(4.4), pl, 48, 3, -40, 2, () => { muscles(Object.assign({}, pl, { ln: pl.s }), K, 0.75); wear(9, 7, -34, -80, 66, 80, pl.hi, 0.5); }); eagle(3, -50, 0.86, metPal('#f0e6cf', '#ffffff', '#a88a5c', '#fff'));
      line('M-16,-81 C-7,-66 13,-66 20,-81', pl.ln, 7); line('M-16,-81 C-7,-66 13,-66 20,-81', pl.t, 4.4); line('M-16,-82 C-7,-67 13,-67 20,-82', '#c58ae8', 1.2); const q = pal(PURP); c.save(); c.clip(K.tp(6)); form(P('M-50,-27 C-20,-17 20,-17 50,-28 L50,-16 C20,-5 -20,-5 -50,-15Z'), q, 3.4, 1.7, () => br(q.l, 1, [[-44, -21, 0, -10, 44, -22]], 0.8)); c.restore(); form(P('M2,-16 L10,-18 L16,4 L10,2 L8,8 L2,-4 L-4,8 L-7,2 L-13,4 L-4,-16Z'), q, 2.4, 1.5); form(P('M-5,-20 C0,-24 8,-24 11,-19 C10,-12 0,-10 -5,-14Z'), q, 2, 1.5); rivets([[N + 5, -72], [X - 3, -73]], pl, 2.2); },
    paul(pl) { tabs(PURP, pl); for (const [y, k] of [[8, 0.8], [1, 0.92], [-7, 1.04]]) fr(-1, y, 0, k, k, () => met(P('M-21,6 C-25,-9 -12,-17 2,-16 C15,-15 20,-4 18,7 L12,11 L8,4 L2,12 L-3,4 L-9,12 L-13,4 L-19,11Z'), pl, 18, -2, -4, 1.6, () => { line('M-15,8 V-2 M-6,8 V-4 M5,8 V-4 M14,7 V-2', pl.s, 1.3); br(pl.hi, 1, [[-18, -3, -6, -13, 10, -11]]); })); rosette(-1, -14, 8, pl); },
  };
  // Жрец Солнца: белёный лён, золото, лицо под маской солнца
  const SUNG = metPal('#ecb22e', '#fff6bc', '#9a6410', '#fff3d4'), WHITE = '#efe5d0', ray = (r1, r2, n, a0 = 0, w = 0.5) => { const q = new Path2D(); for (let i = 0; i < n; i++) { const a = a0 + (i * TAU) / n, d = (PI / n) * w * 2; q.moveTo(cos(a - d) * r1, sin(a - d) * r1); q.lineTo(cos(a) * (i % 2 ? r2 * 0.84 : r2), sin(a) * (i % 2 ? r2 * 0.84 : r2)); q.lineTo(cos(a + d) * r1, sin(a + d) * r1); q.closePath(); } return q; };
  SETS.sun = {
    pl: SUNG, kilt: '#eadfc6', cape: '#e6dabf',
    head: { shut: true, draw(pl, cr) { // золотое лицо солнца: спокойные глаза, короткие лучи по краю
      const v = pal(WHITE); form(P('M-37,-8 C-38,-40 -14,-60 12,-57 C32,-54 40,-38 40,-20 L20,-26 C0,-24 -14,-10 -14,10 L-10,44 C-24,46 -34,36 -37,16Z'), v, 6, 1.9, () => br(v.d, 1.8, [[-30, -20, -28, 10, -22, 42], [-22, -34, -24, 4, -14, 42], [-6, -52, -24, -40, -32, -10]], 0.6)); line('M-36,4 L-13,2 M-34,20 L-12,16 M-30,34 L-11,30', pl.m, 2.6);
      fr(14, -4, 0, 1, 1.06, () => { met(ray(27, 43, 18, 0.1, 0.42), pl, 40, 0, 0, 1.7); });
      met(P('M-13,-6 C-14,-28 0,-37 17,-36 C34,-35 44,-22 43,-5 C42,14 34,29 20,34 C4,33 -12,18 -13,-6Z'), pl, 34, 16, -2, 2, () => { br(pl.hi, 2, [[-6, -14, 2, -30, 18, -32]]); br(pl.s, 2.4, [[-9, -2, -6, 18, 16, 31]], 0.8); line('M-2,-15 C3,-21 11,-21 16,-15 M24,-15 C28,-20 34,-20 38,-15', pl.s, 2.6); line('M20,-13 C19,-3 23,3 25,6 C22,9 18,9 15,7', pl.s, 1.9); br(pl.hi, 1.2, [[22, -12, 22, -2, 26, 4]]); line('M9,18 C15,22 25,22 31,16 M13,23.4 C18,26 23,26 27,22', pl.ln, 1.8); dot(3, 8, 5.4, '#e07a2a', 0.35); dot(35, 7, 4.4, '#e07a2a', 0.35); });
      for (const [x, k] of [[7, 1], [31, 0.8]]) { fill(new Path2D(`M${x - 7 * k},-7 C${x - 2},-12 ${x + 4 * k},-12 ${x + 7.4 * k},-7 C${x + 3},-3.4 ${x - 3},-3.4 ${x - 7 * k},-7Z`), '#1c0f14'); } peep(cr, [8, 31], -7.4, 1.8); met(P('M10,-28 a7,7 0 1,0 14,0 a7,7 0 1,0 -14,0'), pl, 8, 17, -28, 1.3, () => dot(17, -28, 3.6, '#e2502a')); dot(18, -29, 1.3, '#ffe0b0'); },
      back(pl) { // большой нимб лучей и белое покрывало
        const w = S.dyn.hx * 12, v = pal(WHITE); fr(-4, -18, 0, 1, 1, () => { met(ray(40, 82, 20, 0.16, 0.4), pl, 70, 0, 0, 2); met(P('M-50,0 a50,50 0 1,0 100,0 a50,50 0 1,0 -100,0'), pl, 50, 0, 0, 2, () => { line('M-44,0 a44,44 0 1,0 88,0 a44,44 0 1,0 -88,0', pl.s, 2.4); }); });
        form(new Path2D(`M-10,-50 C-40,-50 -48,-16 ${-52 + w * 0.5},20 L${-60 + w},58 L${-22 + w * 0.6},64 L-8,30Z`), v, 7, 1.9, () => br(v.d, 2, [[-30, -40, -44, 6, -48 + w, 56], [-20, -30, -32, 10, -34 + w, 60]], 0.6)); } },
    up(pl) { const q = pal(WHITE); form(P('M-2,-15 C12,-18 24,-17 33,-17 L38,15 C24,18 10,17 -2,14Z'), q, 6, 1.7, () => br(q.d, 1.8, [[0, -8, 16, -4, 34, -11], [0, 5, 16, 3, 36, 8], [4, 11, 18, 8, 36, 13]], 0.6)); line('M32,-17 L37,15', pl.ln, 5.4); line('M32,-17 L37,15', pl.l, 3.4); },
    fore(pl) { met(P('M2,-10 C12,-12 22,-11 30,-14 L38,-10 L34,-4 L40,0 L34,4 L38,10 L30,14 C22,11 12,12 2,10.6Z'), pl, 14, 18, 0, 1.8, () => { line('M6,-12 v24 M10,-12 v24', pl.s, 1.4); line('M14,0 H34 M15,-4 L30,-9 M15,4 L30,9', pl.s, 1.6); }); met(P('M12,0 a5.4,5.4 0 1,0 10.8,0 a5.4,5.4 0 1,0 -10.8,0'), pl, 6, 17, 0, 1.2, () => dot(17.4, 0, 2.6, '#e2502a')); },
    thigh(pl) { fascia(WHITE, pl); },
    shin(pl) { const q = pal(WHITE); form(P('M2,-12 C16,-13.6 34,-10.6 49,-9.6 L50,9 C36,12 24,15 12,14.6 L2,12Z'), q, 3.6, 1.6, () => { for (let x = 6; x < 50; x += 6.4) br(q.d, 1, [[x, 14, x + 5, 1, x + 7, -13]], 0.7); }); met(P('M9,-11.4 C18,-13 28,-11 34,-10 L48,-1 L34,7 C26,9 16,11 9,10Z'), pl, 14, 24, 0, 1.7, () => { line('M12,-1 H44 M13,-6 L34,-5 M13,5 L34,3', pl.s, 1.4); br(pl.hi, 1.1, [[12, -4, 24, -7, 36, -5]]); }); fr(-1, -1, 0, 1, 1, () => { met(ray(8, 16, 12, 0.2, 0.42), pl, 15, 0, 0, 1.4); met(P('M-9,0 a9,9 0 1,0 18,0 a9,9 0 1,0 -18,0'), pl, 9, 0, 0, 1.5, () => dot(0, 0, 4, '#e2502a')); }); },
    body(pl, K) { // льняное облачение, широкое ожерелье, на груди солнечный диск, золотая полоса до пояса
      const q = pal(WHITE), { N, X } = K; form(K.tp(3.6), q, 7, 1.9, () => { br(q.d, 2.2, [[N + 4, -60, -20, -30, -16, 6], [-14, -66, -12, -30, -8, 6], [X - 4, -60, 22, -34, 18, 6], [16, -60, 15, -30, 14, 6]], 0.55); });
      met(P('M-3,-46 L13,-46 L12,14 L-2,14Z'), pl, 12, 5, -18, 1.6, () => { line('M0,-26 h10 M0,-18 h10 M0,-10 h10 M0,-2 h10', pl.s, 1.5); line('M5,-34 l4,4 l-4,4 l-4,-4Z', pl.s, 1.4); }); met(P(`M${N + 1},-73 C-18,-90 16,-90 ${X},-74 C${X - 2},-60 20,-51 5,-49 C-10,-51 -26,-58 ${N + 1},-73Z`), pl, 28, 0, -68, 1.8, () => { for (const [k, col] of [[0.84, '#2f7fa8'], [0.62, '#e2502a']]) { const u = new Path2D(`M${N * k},-79 C${-20 * k},${-48 - k * 9} ${22 * k},${-48 - k * 9} ${X * k},-79`); line(u, pl.ln, 5.4); line(u, col, 3.4); } });
      fr(5, -44, 0, 1, 1, () => { met(ray(11, 22, 16, 0.1, 0.42), pl, 20, 0, 0, 1.6); met(P('M-12,0 a12,12 0 1,0 24,0 a12,12 0 1,0 -24,0'), pl, 12, 0, 0, 1.7, () => line('M-8,0 a8,8 0 1,0 16,0 a8,8 0 1,0 -16,0', pl.s, 1.3)); dot(0, 0, 5, pl.ln); dot(0, 0, 4, '#e2502a'); dot(1.4, -1.6, 1.4, '#ffe0b0'); }); },
    paul(pl) { const q = pal(WHITE); form(P('M-24,14 C-28,-8 -14,-24 3,-22 C18,-20 23,-4 20,14 L14,19 L8,13 L1,20 L-5,13 L-12,20 L-17,13Z'), q, 6, 1.8, () => { br(q.d, 1.7, [[-18, 12, -16, -4, -8, -14], [-4, 14, -4, -2, 0, -14], [12, 12, 12, -2, 8, -12]], 0.55); line('M-24,11 L-17,9 L-12,16 L-5,9 L1,16 L8,9 L14,15 L20,10', pl.m, 2.4); }); fr(-2, -8, 0, 1, 1, () => { met(ray(9, 19, 14, 0.1, 0.42), pl, 17, 0, 0, 1.5); met(P('M-10,0 a10,10 0 1,0 20,0 a10,10 0 1,0 -20,0'), pl, 10, 0, 0, 1.6, () => { line('M-6,0 a6,6 0 1,0 12,0 a6,6 0 1,0 -12,0', pl.s, 1.3); }); }); },
  };
  // ---------- Другая броня на том же уровне (G.WEAR). Рисунок на вещь, в hero.worn лежит «wear:ключ» ----------
  // Поля как у сетов (head, body, paul, fore, up, shin, thigh, foot, kilt, loin, cape, rag, glove). Сверх них:
  // low голая стопа в сандалии, ax и ay припуск рамки руки и стопы, когда вещь выступает за неё
  const twist = (d, w, col, a, dash) => { c.save(); c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'butt'; c.setLineDash(dash); c.stroke(typeof d === 'string' ? P(d) : d); c.restore(); };
  const rope = (d, w, q) => { line(d, q.ln, w + 2.8); line(d, q.m, w); twist(d, w, q.s, 0.85, [1.5, 3.2]); line(d, q.l, w * 0.28, 0.65); };
  // Кусок одежды по форме торса: рисуется внутри силуэта с припуском e и получает контур по его краю
  const drape = (K, e, p, q, k, fn, w = 1.6) => { const t = K.tp(e); if (typeof p === 'string') p = P(p); c.save(); c.clip(t); form(p, q, k, w, fn); c.restore(); c.save(); c.clip(p); line(t, q.ln, 3.4); c.restore(); };
  // Виток вокруг кости: x место, w полуширина, h толщина
  const loop = (x, w, h, q, fn) => form(new Path2D(`M${x},${-w} C${x + 4.4},${-w * 0.4} ${x + 4.4},${w * 0.4} ${x + 1.4},${w} L${x + 1.4 + h},${w} C${x + 4.4 + h},${w * 0.4} ${x + 4.4 + h},${-w * 0.4} ${x + h},${-w}Z`), q, 1.5, 1.1, fn);
  const cordage = (x0, x1, w0, w1, n, q) => { const h = (x1 - x0) / n; for (let i = 0; i < n; i++) { const x = x0 + i * h, w = lerp(w0, w1, i / n); loop(x, w, h, q, () => { for (let y = -w; y < w; y += 3.6) br(q.d, 0.8, [[x + 1, y + 2.4, x + h * 0.5 + 2, y + 1.6, x + h + 4, y - 1.6]], 0.75); }); } };
  // Кованое перо и круглая бляха
  const quill = (x, y, a, L, w, q, vein = 1) => fr(x, y, a, 1, 1, () => met(new Path2D(`M0,${-w * 0.28} C${L * 0.3},${-w * 0.72} ${L * 0.74},${-w * 0.62} ${L},${w * 0.1} C${L * 0.78},${w * 0.6} ${L * 0.34},${w * 0.66} 0,${w * 0.3}Z`), q, w, L * 0.5, 0, 1.3, () => { if (vein) { line(new Path2D(`M1,0 L${L * 0.92},${w * 0.08}`), q.s, 1.1); br(q.s, 0.7, [[L * 0.3, 0, L * 0.42, w * 0.2, L * 0.5, w * 0.5], [L * 0.5, 0, L * 0.62, w * 0.2, L * 0.7, w * 0.44], [L * 0.36, 0, L * 0.48, -w * 0.26, L * 0.56, -w * 0.52]], 0.8); } }));
  const boss = (x, y, r, q, fn, w = 1.6) => met(new Path2D(`M${x - r},${y} a${r},${r} 0 1,0 ${r * 2},0 a${r},${r} 0 1,0 ${-r * 2},0`), q, r, x, y, w, fn);
  const circ = (x, y, r) => new Path2D(`M${x - r},${y} a${r},${r} 0 1,0 ${r * 2},0 a${r},${r} 0 1,0 ${-r * 2},0`);
  // Завитки овчины и пряди у виска из-под шапки
  const fleece = (l, r, q) => l.forEach(([x, y], i) => { const R1 = r * (0.86 + (i * 7 % 5) * 0.07); form(circ(x, y, R1), q, R1 * 0.5, 1.1, () => line(new Path2D(`M${x - R1 * 0.5},${y + R1 * 0.1} a${R1 * 0.5},${R1 * 0.5} 0 1,1 ${R1 * 0.7},${R1 * 0.36}`), q.s, 1)); });
  const temple = () => { const k = S.K && S.K.look; if (k && k.hair) locks([[-24, -4, 1.9, 22, 11, -0.3], [-15, -8, 1.65, 20, 10, 0.1]], pal(k.hairCol || '#3b2418'), 0.3, 1.2); };
  const NIGHT = metPal('#3b3450', '#a99ad0', '#161022', '#ff5a1f'), OLDG = metPal('#c4923a', '#ffe09a', '#6b4313', '#ff5a1f'), SILVER = metPal('#c3ccd6', '#ffffff', '#6a7788', '#a3162a'), CROW = metPal('#2c2f40', '#77809c', '#12131f', '#b98a45');
  const ROPE = pal('#c6a266'), WOOL = pal('#e3d8c0'), WOOD = pal('#a9793f');
  const WEAR = {
    // --- шлемы ---
    pileus: { head: { draw() { // войлочный колпак бедняка: мятая верхушка, валик, заплата
      temple(); const q = pal('#a08a66'); form(P('M-33,-5 C-36,-24 -30,-40 -20,-54 C-16,-62 -20,-72 -12,-76 C-2,-80 6,-72 10,-64 C22,-54 36,-42 38,-20 C18,-26 -10,-20 -33,-5Z'), q, 7, 1.8, () => { br(q.d, 1.5, [[-18, -56, -8, -60, 8, -62], [-14, -50, 0, -46, 6, -54], [22, -48, 20, -38, 26, -28], [-26, -34, -18, -30, -20, -18]], 0.75); specks(46, 5, -36, -78, 74, 62, q.d, 0.28, 1); specks(26, 8, -36, -78, 74, 62, q.hi, 0.4, 0.9); fill('M2,-46 L16,-48 L18,-34 L5,-32Z', '#7c5a4a'); line('M2,-46 L16,-48 L18,-34 L5,-32Z', q.ln, 0.9); line('M0,-43h4M1,-37h5M9,-50v4M14,-50v4M16,-44h4M9,-35v5M14,-36v5', '#e8d6ae', 1.1); });
      form(P('M-37,-1 C-27,-19 8,-31 40,-26 C44,-22 43,-17 40,-15 C14,-20 -13,-10 -31,6 C-36,7 -39,3 -37,-1Z'), pal('#8a7352'), 4, 1.7, () => { br('#4a3a2c', 1.2, [[-34, 1, -18, -18, 10, -23], [6, -20, 24, -24, 40, -21]], 0.6); specks(20, 9, -38, -30, 80, 36, '#c9b48c', 0.5, 0.9); }); } } },
    cowl: { head: { draw() { // дорожный капюшон: шерсть вокруг лица, острый куль сзади
      const q = pal('#6d5a4c'); fill('M-16,2 C-14,-22 6,-36 33,-30 L33,-20 C12,-24 -4,-14 -6,6 C-6,20 0,28 10,34 L0,40 C-14,32 -18,18 -16,2Z', SHD, 0.45);
      form(P('M37,-27 C36,-52 16,-64 -8,-58 C-42,-48 -48,-10 -40,18 C-44,34 -42,46 -34,54 C-14,62 16,58 28,46 L20,33 C4,38 -8,28 -11,10 C-14,-12 6,-32 37,-27Z'), q, 8, 1.9, () => { br(q.d, 2, [[-30, -30, -30, 0, -26, 48], [-16, -46, -26, -14, -16, 40], [2, -54, -20, -34, -20, 6], [-20, 52, -4, 48, 18, 40]], 0.65); br(q.l, 1.3, [[-36, -20, -38, 4, -34, 34], [6, -56, -16, -44, -24, -16]], 0.6); specks(40, 4, -44, -60, 76, 116, q.d, 0.3, 1); });
      line('M36,-28 C6,-33 -13,-13 -11,9 C-9,27 4,37 20,33', q.ln, 5.6); line('M36,-28 C6,-33 -13,-13 -11,9 C-9,27 4,37 20,33', '#a08767', 3.2); twist('M36,-28 C6,-33 -13,-13 -11,9 C-9,27 4,37 20,33', 3.2, '#5a4636', 0.8, [1.2, 3.6]); line('M10,40 C12,48 8,54 12,62 M15,39 C20,46 18,52 22,58', ROPE.ln, 4); line('M10,40 C12,48 8,54 12,62 M15,39 C20,46 18,52 22,58', ROPE.m, 2.2); },
      back() { const w = S.dyn.hx * 12, q = pal('#5f4d42'); form(new Path2D(`M-2,-58 C-28,-60 -44,-50 ${-60 + w},-62 C${-62 + w},-46 -58,-28 -50,-10 C-50,14 -50,34 -44,50 L-20,54 L-6,-10Z`), q, 8, 1.9, () => br(q.d, 2, [[-54, -54, -40, -40, -34, -10], [-44, -44, -48, -10, -38, 40]], 0.6)); } } },
    tuskcap: { head: { draw() { // микенский шлем: кожаная шапка в рядах кабаньих клыков
      const q = pal('#6b3f26'), b = pal('#eadcb8'); form(P('M-34,6 C-42,-24 -28,-54 1,-57 C27,-58 40,-42 38,-17 L20,-17 C4,-15 -8,-10 -13,2 L-20,12Z'), q, 6, 1.9);
      c.save(); c.clip(P('M-36,8 C-44,-24 -29,-56 1,-59 C28,-60 42,-43 40,-15 L20,-15 C4,-13 -8,-8 -13,4 L-20,14Z')); [[0.98, 8, 1, 1.25], [0.5, 6, -1, 1.2]].forEach(([k, n, s, z]) => { for (let i = 0; i < n; i++) { const a = PI * 1.02 + (i * PI * 0.92) / (n - 1), x = 3 + cos(a) * 33 * k, y = -15 + sin(a) * 37 * k; fr(x, y, a + H, z * s, z, () => form(P('M-5,8.4 C-7,-1 -3,-9.6 6.4,-12 C4,-6 4.4,2 4.4,8.4 C1,10 -2,10 -5,8.4Z'), b, 2.8, 1.3, () => { br(b.d, 0.8, [[0.6, 8, -0.4, 0, 4, -9]], 0.55); fill('M-6,5.4 L5,5.4 L5,10 L-6,10Z', '#a98f5e', 0.55); })); } }); line('M-32,-22 C-20,-34 22,-40 38,-30', '#d9b98a', 1.6); c.restore();
      form(P('M-37,-1 C-25,-19 8,-30 40,-26 L40,-17 C14,-21 -13,-11 -30,6Z'), q, 3, 1.6, () => line('M-33,0 C-20,-15 10,-25 39,-21.6', '#d9b98a', 1.2)); rivets([[-27, -5], [-13, -14], [3, -20], [19, -23], [34, -22]], BRASS, 1.6);
      form(P('M-19,-4 L-4,-12 C-2,2 0,12 8,22 L4,33 C-10,28 -18,14 -19,-4Z'), q, 4, 1.7, () => line('M-13,-2 C-11,12 -4,22 3,27', '#d9b98a', 1, 0.8)); for (const [x, y, a] of [[-9, 0, 1.45], [-4, 12, 1.1]]) fr(x, y, a, 1, 1, () => form(P('M-7,-3.6 C0,-6 8,-4 10,2 C4,4.6 -2,4.6 -7,3.4Z'), b, 2, 1.1)); boss(1, -58, 5.4, BRASS, () => {}, 1.4); },
      back() { locks([[2, -62, -2.5, 40, 13, -0.9], [-1, -60, -2.85, 52, 14, -1.1], [-3, -57, 3.05, 54, 13, -1.0], [-2, -62, -2.2, 26, 10, -0.8]], pal('#3a2620'), 1, 1.6); } } },
    corinth: { head: { shut: true, draw(pl, cr) { // коринфский шлем: цельная бронза, прорезь буквой Т
      met(P('M-35,14 C-43,-22 -30,-57 3,-59 C31,-59 44,-40 42,-14 L44,8 C44,22 41,32 35,43 L27,33 L23,46 C6,44 -8,36 -15,24 C-22,29 -34,24 -35,14Z'), pl, 46, 2, -12, 2, () => { br(pl.s, 2.2, [[-15, 24, -22, 2, -14, -16]], 0.9); br(pl.hi, 1.6, [[-30, -14, -22, -46, 4, -54]]); specks(22, 6, -36, -58, 78, 100, '#4a8a6a', 0.45, 1.8); wear(16, 5, -34, -56, 74, 94, pl.hi, 0.5); line('M-9,-20 C-2,-30 12,-29 19,-19 C26,-28 36,-29 42,-22', pl.s, 2.4); line('M-9,-21.6 C-2,-31.6 12,-30.6 19,-20.6 C26,-29.6 36,-30.6 42,-23.6', pl.hi, 0.9); });
      const eye1 = P('M-6,-7 C0,-16 13,-15 18.4,-8 L19,2 L22,8 L24,40 L18,41 C18,26 17,14 14,5 C6,6 -2,2 -6,-7Z'), eye2 = P('M25.4,-8 C30,-15 38,-14 42,-8 C41,0 37,5 31,5 L30,38 L26,40 L24.6,8 L26,2Z'); for (const e of [eye1, eye2]) { line(e, pl.ln, 4.2); line(e, pl.l, 2); fill(e, '#150b16'); }
      met(P('M19.4,-12 L25,-12 C25.6,-2 27,6 26.4,13 L22.4,17 L18.8,13 C20.4,4 20,-4 19.4,-12Z'), pl, 7, 22, 2, 1.4); peep(cr, [8, 34], -5, 1.8); rivets([[-28, 14], [-10, 24], [4, 36]], pl, 1.4); form(P('M8,-44 L13,-36 L8,-28 L3,-36Z'), pal('#274f86'), 1.6, 1.1); },
      back() { const f = CREST.map(([x, y]) => [x * 1.02, y - 9]); crest(['#274f86', '#7fa8d8'], f); ridge(matPal(3), 9); for (let i = 0; i < 6; i++) dot(12 - i * 8.6, -61 - sin(i * 0.62) * 8 + i * i * 0.9, 2, '#274f86'); } } },
    phryg: { head: { ear: false, draw(pl) { // верх клонится вперёд, нащёчники выбиты кудрявой бородой
      nape(pl); met(P('M-34,4 C-43,-24 -36,-50 -18,-62 C-14,-82 4,-96 24,-92 C42,-88 48,-74 40,-64 C34,-59 26,-62 28,-69 C24,-75 14,-72 14,-64 C15,-56 24,-52 31,-43 C37,-35 39,-27 37,-18 L20,-18 C6,-16 -8,-12 -14,-2 L-20,8Z'), pl, 46, 2, -40, 1.9, () => { br(pl.s, 2, [[-10, -64, 0, -84, 26, -84], [-22, -52, -10, -56, 8, -56]]); br(pl.hi, 1.4, [[-29, -14, -28, -46, -8, -68], [-6, -74, 6, -90, 26, -88]]); line('M-24,-14 C-30,-30 -18,-42 -8,-36 C-2,-32 -6,-24 -12,-26 M4,-26 C4,-38 14,-42 20,-36', pl.s, 1.7); line('M-25,-15 C-31,-31 -19,-43 -9,-37 M5,-27 C5,-39 15,-43 21,-37', pl.hi, 0.8); wear(12, 6, -32, -84, 66, 66, pl.hi, 0.5); });
      line('M-17,-60 C-4,-56 10,-54 24,-50', BRASS.ln, 5); line('M-17,-60 C-4,-56 10,-54 24,-50', BRASS.l, 2.8); met(P('M-37,0 C-26,-18 8,-29 40,-26 L41,-16 C14,-20 -14,-9 -31,7Z'), BRASS, 10, 2, -14, 1.6, () => line('M-32,2 q4,-8 8,-5 t8,-5 t8,-4 t9,-3 t9,-2 t9,-1 t9,0', BRASS.s, 1.4));
      met(P('M-18,-5 L-3,-12 C-1,0 2,8 10,15 C14,22 13,32 6,38 C-8,34 -18,16 -18,-5Z'), pl, 20, -3, 12, 1.7, () => { for (const [x, y, r] of [[-9, 6, 4], [-3, 14, 4.4], [4, 21, 4.4], [-7, 18, 3.6], [1, 29, 4], [7, 30, 3.2]]) line(new Path2D(`M${x + r},${y} a${r},${r} 0 1,1 ${-r},${-r} a${r * 0.5},${r * 0.5} 0 1,1 ${r * 0.2},${r * 0.9}`), pl.s, 1.4); }); rivets([[-11, -4]], BRASS, 1.6); } } },
    raven: { head: { ear: false, draw(pl) { // кельтский шлем: на темени чёрный ворон с раскрытыми крыльями
      nape(pl); bowl(pl, () => { fill('M-42,-8 C-24,-22 10,-34 40,-32 L40,-24 C12,-26 -20,-14 -40,2Z', '#7a1f2a', 0.8); for (const x of [-26, -10, 8, 26]) line(new Path2D(`M${x},${-12 - (x + 26) * 0.24} a3.4,3.4 0 1,1 0.1,0`), pl.hi, 1.1); }); cheek(pl); boss(-3, 10, 5.4, BRASS, () => dot(-3, 10, 2, '#a3162a'), 1.3); met(P('M-37,-1 C-24,-19 8,-29 40,-26 L41,-17 C14,-20 -14,-9 -30,7Z'), BRASS, 10, 2, -14, 1.5, () => line('M-33,1 C-20,-14 10,-24 40,-21', BRASS.s, 1.6));
      met(P('M-20,-56 L-54,-60 L-46,-53 L-56,-48 L-44,-46 L-50,-38 L-18,-50Z'), CROW, 16, -34, -52, 1.6, () => line('M-20,-54 L-48,-57 M-20,-52 L-48,-48 M-20,-51 L-42,-42', CROW.s, 1.3));
      met(P('M-26,-52 C-18,-66 0,-74 16,-72 C20,-82 32,-85 40,-79 C46,-78 56,-74 62,-66 C54,-68 48,-68 43,-67 C38,-58 24,-52 8,-52Z'), CROW, 20, 10, -66, 1.8, () => { for (const [x, y] of [[18, -62], [26, -62], [22, -56], [30, -57], [14, -56]]) br(CROW.l, 1, [[x, y, x + 1, y + 4, x + 5, y + 4]], 0.7); }); met(P('M41,-79 C49,-78 58,-73 63,-65 C55,-69 48,-69 42,-68Z'), OLDG, 7, 50, -72, 1.4, () => line('M42,-72.6 C49,-73 55,-71 60,-67', OLDG.s, 1.2)); fill('M30,-77 L39,-74.6 L32,-72.4Z', '#ff9a2a'); dot(35, -74.8, 1.2, '#170b1c'); br(CROW.ln, 2.2, [[27, -78.6, 34, -79, 41, -75]]); line('M4,-53 v5 M16,-53 v5', OLDG.ln, 5); line('M4,-53 v5 M16,-53 v5', OLDG.m, 2.8);
      for (const [x, y, a, L, w] of [[-12, -60, 3.06, 46, 12], [-10, -63, -2.98, 54, 13], [-7, -66, -2.74, 58, 14], [-3, -68, -2.5, 58, 14], [2, -69, -2.26, 52, 14], [7, -69, -2.02, 42, 13]]) quill(x, y, a, L, w, CROW); met(P('M-16,-56 C-14,-68 0,-76 14,-70 C14,-62 4,-56 -16,-56Z'), CROW, 12, 0, -64, 1.5, () => { for (const x of [-8, -1, 6]) br(CROW.l, 1, [[x, -66, x + 1, -61, x + 5, -61]], 0.8); }); },
      back() { for (const [x, y, a, L, w] of [[8, -70, -1.78, 34, 12], [12, -70, -1.5, 34, 13], [16, -69, -1.2, 34, 12], [19, -68, -0.92, 30, 11]]) quill(x, y, a, L, w, CROW); } } },
    crista: { head: { ear: false, draw(pl) { // шлем центуриона: гребень поперёк головы, чеканные брови
      met(P('M-31,-2 C-39,8 -50,14 -58,22 C-46,31 -24,28 -9,16 L-13,-4Z'), pl, 18, -32, 12, 1.7, () => line('M-52,21 C-40,22 -24,18 -12,9 M-46,15 C-36,16 -24,12 -14,4', pl.s, 1.5)); bowl(pl, () => { line('M-8,-30 C-2,-40 12,-41 20,-31 C26,-39 34,-39 39,-32 M-6,-25 C0,-34 11,-35 19,-26 C26,-33 33,-33 38,-27', pl.s, 2); line('M-8,-31.6 C-2,-41.6 12,-42.6 20,-32.6 C26,-40.6 34,-40.6 39,-33.6', pl.hi, 0.9); }); cheek(pl); for (const [x, y] of [[-8, 3], [0, 17]]) boss(x, y, 4, GOLD, null, 1.1);
      met(P('M-38,0 C-26,-18 8,-29 44,-27 L46,-17 C16,-20 -14,-9 -31,8Z'), GOLD, 11, 3, -14, 1.7, () => line('M-33,1 C-20,-14 12,-24 44,-22', GOLD.s, 1.6)); rivets([[-22, -6], [-6, -14], [12, -19], [30, -21]], GOLD, 1.7); },
      back(pl) { const w = S.dyn.hx * 6, q = pal('#a3182c'), o = []; for (let i = 0; i <= 14; i++) { const a = PI * 1.13 + (i * PI * 0.85) / 14; o.push([1 + cos(a) * 56 + w * (i < 9 ? 1 : 0.4), -32 + sin(a) * (66 + (i % 2) * 3)]); } o.push([30, -34], [0, -44], [-26, -28]); form(sm(o), q, 7, 2, () => { const d = [], l = []; for (let i = 0; i < 17; i++) { const a = PI * 1.12 + (i * PI * 0.86) / 16; d.push([1 + cos(a) * 26, -30 + sin(a) * 28, 1 + cos(a + 0.04) * 42, -32 + sin(a + 0.04) * 46, 1 + cos(a) * 56, -32 + sin(a) * 66]); l.push([3 + cos(a) * 34, -30 + sin(a) * 38, 3 + cos(a) * 44, -32 + sin(a) * 48, 3 + cos(a) * 53, -32 + sin(a) * 60]); } br(q.d, 1.7, d, 0.9); br('#ef6a55', 1.1, l, 0.85); });
        met(P('M-40,-24 C-38,-50 -18,-68 4,-68 C26,-68 42,-54 42,-32 L34,-32 C32,-48 20,-58 3,-58 C-14,-58 -30,-44 -32,-24Z'), GOLD, 30, 0, -46, 1.6, () => line('M-36,-26 C-34,-48 -16,-63 4,-63 C22,-63 37,-51 38,-34', GOLD.s, 1.6)); } } },
    lionhood: { head: { draw() { // львиная шкура, как у Геркулеса: пасть над лбом, лицо человека открыто
      const q = pal('#c98b3c'), m = pal('#7d3f1c'), b = pal('#f6ecd0');
      locks([[-26, -26, 2.1, 34, 16, -0.3], [-30, -12, 1.95, 38, 16, -0.2], [-28, 4, 1.8, 40, 16, -0.15], [-22, -10, 1.75, 40, 15, 0], [-17, 6, 1.6, 40, 15, 0.1], [-24, 20, 1.75, 36, 15, 0], [-12, 22, 1.45, 34, 14, 0.15]], m, 0.4, 1.6);
      form(P('M-32,-10 C-40,-38 -26,-62 2,-66 C18,-68 30,-63 38,-57 C50,-56 60,-48 60,-37 C60,-29 53,-25 45,-26 C38,-22 28,-24 22,-26 C4,-26 -10,-20 -18,-4Z'), q, 7, 2, () => { br(q.d, 2, [[-22, -30, -6, -38, 10, -36], [28, -60, 34, -50, 30, -40], [38, -34, 48, -30, 58, -34]], 0.6); br(q.l, 1.8, [[-26, -30, -14, -56, 8, -60], [34, -54, 44, -54, 54, -46]], 0.7); fill('M33,-24 C35,-33 44,-37 51,-36 C56,-36 60,-39 62,-42 L62,-22Z', '#f0dcb0', 0.8); br(q.d, 1.6, [[33, -25, 37, -36, 50, -37]], 0.6); wear(24, 9, -30, -62, 66, 40, q.d, 0.6); });
      form(P('M50,-55 C56,-57 63,-50 61,-44 C57,-42 51,-45 50,-55Z'), pal('#3a2024'), 1.6, 1.3); fill('M18,-49 C23,-55 32,-53 34,-46 C28,-43 21,-43 18,-49Z', '#1c0f14'); fill('M21,-48.4 C24,-52 30,-51 31.6,-47 C28,-45.4 23,-45.4 21,-48.4Z', GOLD.m); dot(27, -48.4, 1.5, '#170b1c'); br(q.ln, 2.4, [[13, -52, 23, -60, 36, -51]]); for (const [x, y] of [[44, -36], [49, -34], [54, -36]]) dot(x, y, 1, m.ln);
      form(P('M-14,-56 C-20,-68 -12,-76 -2,-72 C4,-68 4,-60 0,-55Z'), q, 3, 1.6, () => fill('M-10,-58 C-13,-66 -8,-70 -3,-67 C0,-64 0,-60 -2,-57Z', m.d)); horn(50, -27, H + 0.1, 15, 7, 0.35, b, 0); horn(35, -25, H + 0.14, 13, 6.4, 0.3, b, 0); for (const x of [40, 44.6]) horn(x, -26, H, 6, 4, 0, b, 0);
      met(P('M-34,-7 C-22,-24 4,-33 24,-29 L23,-22 C4,-25 -14,-15 -26,0Z'), GOLD, 9, -4, -18, 1.4, () => line('M-30,-5 C-18,-19 4,-29 23,-25.6', GOLD.s, 1.2)); form(P('M-8,-25 L-2,-20 L-8,-13 L-14,-18Z'), pal('#c01f3a'), 1.6, 1.1, () => dot(-8, -21, 1.3, '#ffb0b8')); },
      back() { const m = pal('#8a4820'); locks([[4, -62, -2.2, 34, 18, -0.8], [-10, -62, -2.45, 40, 19, -0.8], [-24, -52, -2.75, 42, 20, -0.8], [-32, -38, -3.05, 40, 20, -0.7], [-36, -22, 2.9, 40, 20, -0.6], [-38, -4, 2.6, 42, 20, -0.5], [-36, 14, 2.3, 44, 20, -0.4], [-28, 28, 2.0, 40, 19, -0.3], [-16, 34, 1.8, 34, 17, -0.2]], m, 0.6, 1.9); } } },
    hades: { head: { shut: true, horned: true, draw(pl, cr) { // венец Аида: чёрная сталь, зубцы короны, огонь за прорезями
      const g = OLDG; form(P('M-28,8 L-30,44 C-12,54 16,56 32,46 L28,14Z'), pal('#2c2638'), 4, 1.6, () => scales(-34, 6, 36, 58, 5, '#0c0812', 0.9)); met(P('M-35,12 C-44,-22 -30,-55 3,-58 C31,-58 44,-40 42,-12 L40,14 L30,40 C22,46 12,45 4,40 C-6,36 -14,30 -18,22 C-27,24 -34,20 -35,12Z'), pl, 46, 2, -14, 2, () => { br(pl.hi, 1.8, [[-30, -12, -22, -46, 4, -52]]); br(pl.d, 2.4, [[-17, 22, -22, 0, -12, -18]]); wear(14, 8, -34, -54, 74, 90, pl.hi, 0.45); });
      for (const e of ['M-8,-12 C2,-9 12,-6 19,0 C11,4 -2,2 -8,-12Z', 'M42,-14 C36,-10 30,-6 26,0 C31,4 40,2 42,-14Z']) { line(e, pl.ln, 4); fill(e, EMB); } line('M-3,-7 C4,-4 10,-2 15,0 M39,-9 C35,-5 32,-3 29,0', HOT, 1.7); glow(7, -4, 17, EMB, 0.75); glow(34, -4, 14, EMB, 0.75); met(P('M20,-30 L25,-30 L27,6 L23,14 L18,7Z'), g, 9, 22, -8, 1.4);
      for (const x of [4, 10, 16, 28, 33]) { line(new Path2D(`M${x},16 L${x + 1.6},33`), '#0b0710', 3.6); line(new Path2D(`M${x + 0.3},19 L${x + 1.3},30`), EMB, 1.3, 0.85); }
      for (const [x, y, a, h] of [[-32, -12, -0.5, 26], [-22, -23, -0.34, 34], [-8, -31, -0.18, 42], [8, -36, -0.02, 48], [23, -37, 0.14, 40], [36, -34, 0.3, 30]]) fr(x, y, a, 1, 1, () => { met(new Path2D(`M-7,6 C-8,${-h * 0.35} -3,${-h * 0.6} 0,${-h} C3,${-h * 0.6} 8,${-h * 0.35} 7,6Z`), g, 9, 0, -h * 0.4, 1.7, () => line(new Path2D(`M0,2 L0,${-h * 0.72}`), g.s, 1.5)); dot(0, -6, 2.6, g.ln); dot(0, -6, 1.7, EMB); });
      met(P('M-39,-2 C-26,-22 8,-34 42,-32 L43,-20 C14,-23 -14,-12 -32,8Z'), g, 12, 2, -16, 1.7, () => line('M-35,1 C-21,-16 10,-28 42,-26', g.s, 1.6)); for (const [x, y] of [[-23, -9], [-5, -20], [15, -26], [33, -27]]) { dot(x, y, 3, g.ln); dot(x, y, 2, '#c01f3a'); } },
      back() { const w = S.dyn.hx * 14, q = pal('#4a1530'); form(new Path2D(`M4,-52 C-30,-62 -50,-40 ${-58 + w * 0.5},-6 L${-70 + w},22 L${-56 + w},20 L${-60 + w * 1.1},50 L${-44 + w * 0.8},36 L-36,58 L-20,30 L-8,-10Z`), q, 7, 1.9, () => { br(q.d, 2.2, [[-24, -46, -46, -14, -56, 18], [-20, -36, -38, 4, -46, 34], [-18, -20, -28, 14, -34, 48]], 0.75); br('#a3162a', 1.1, [[-30, -46, -52, -18, -62, 18], [-24, -26, -36, 10, -40, 42]], 0.8); }); } } },

    // --- корпус ---
    exomis: { kilt: '#a5906c', loin: 1, body(pl, K) { // туника через одно плечо: дыры, заплата, верёвка вместо пояса
      if (K.look.fem) strophium(K); const q = pal('#a5906c'); drape(K, 2.6, 'M12,-96 L46,-96 L50,20 L-50,20 L-50,-36 C-34,-36 -14,-46 -2,-62 C4,-72 9,-82 12,-96Z', q, 7, () => { br(q.d, 2.2, [[20, -76, 4, -46, -26, -26], [28, -66, 12, -36, -18, -12], [26, -44, 20, -24, 14, 6], [-24, -28, -18, -12, -20, 8], [0, -40, 2, -18, -4, 6]], 0.6); br(q.l, 1.4, [[24, -74, 10, -44, -18, -24], [30, -52, 26, -28, 20, 0]], 0.55); specks(34, 6, -34, -60, 70, 74, '#5a4230', 0.35, 2); fill('M8,-36 L22,-39 L24,-25 L11,-23Z', '#7d5a44'); line('M8,-36 L22,-39 L24,-25 L11,-23Z', q.ln, 0.9); line('M6,-33h4M7,-27h5M12,-40v4M18,-41v4M22,-34h4M14,-26v5M20,-27v5', '#e6d3a6', 1.1); fill('M-20,-22 L-12,-26 L-9,-17 L-16,-14Z', S.K.pl.s); line('M-20,-22 L-12,-26 L-9,-17 L-16,-14Z', q.ln, 1.3); });
      c.save(); c.clip(K.tp(3)); line('M12,-96 C9,-82 4,-72 -2,-62 C-14,-46 -34,-36 -50,-36', q.ln, 3.2); line('M12,-96 C9,-82 4,-72 -2,-62 C-14,-46 -34,-36 -50,-36', q.l, 1.5); c.restore(); form(P('M20,-86 L30,-82 L27,-71 L17,-74Z'), q, 2, 1.5, () => line('M19,-80 L28,-77', q.d, 1.6)); c.save(); c.clip(K.tp(4)); rope('M-46,-14 C-16,-5 18,-5 46,-15', 4.6, ROPE); c.restore(); } },
    fleecy: { kilt: '#7d5634', loin: 1, body(pl, K) { // овчинная безрукавка мехом внутрь, грудь открыта
      if (K.look.fem) strophium(K); const q = pal('#a06c3e'); for (const [d, s] of [['M-54,-96 L-12,-96 C-14,-66 -10,-34 -16,20 L-54,20Z', -1], ['M20,-96 L54,-96 L54,20 L20,20 C24,-34 22,-66 20,-96Z', 1]]) drape(K, 3.6, d, q, 7, () => { br(q.d, 1.7, [[s * 26, -66, s * 20, -34, s * 24, 4], [s * 30, -50, s * 27, -26, s * 20, -20]], 0.6); line(s < 0 ? 'M-30,-44 h12 v16 h-12Z' : 'M23,-34 h10 v14 h-10Z', '#e6cf9a', 1.1, 0.85); specks(24, s + 6, s < 0 ? -36 : 16, -80, 22, 92, q.d, 0.35, 1.2); wear(9, s + 8, s < 0 ? -36 : 16, -80, 22, 92, q.hi, 0.5); });
      const a = [], b = []; for (let i = 0; i < 12; i++) { const y = -76 + i * 7.4; a.push([-13 + sin(i * 0.9) * 1.6, y]); b.push([20 + sin(i * 1.1 + 1) * 1.6, y]); } fleece(a.concat(b), 5.2, WOOL); fleece([[-20, -79], [27, -77]], 5.6, WOOL); for (const y of [-50, -30, -10]) { rope(`M-11,${y} C-2,${y + 5} 10,${y + 5} 18,${y - 1}`, 2.6, ROPE); form(new Path2D(`M0,${y - 1} L8,${y} L8,${y + 6} L0,${y + 5.4}Z`), WOOD, 1.4, 1.2); } },
      paul() { const l = []; for (let i = 0; i < 6; i++) l.push([-17 + i * 6.4, 3 + (i % 2) * 3 - sin(i * 0.63) * 3]); fleece([[-15, -5], [-7, -12], [2, -14], [10, -9]], 6.4, WOOL); fleece(l, 5.8, WOOL); } },
    coiled: { kilt: '#8a5a34', loin: 1, body(pl, K) { // толстый корабельный канат, намотанный вокруг тела
      const q = ROPE, t = K.tp(4.4), y0 = -66; form(K.tp(2), pal('#7a5636'), 5, 1.6); c.save(); c.clip(t); rope('M-20,-94 C-18,-80 -18,-70 -16,-58', 8, q); rope('M26,-94 C24,-80 24,-70 22,-58', 8, q); for (let i = 9; i >= 0; i--) { const y = y0 + i * 8.2; form(new Path2D(`M-48,${y - 5} C-18,${y + 4} 22,${y + 4} 48,${y - 7} L48,${y + 2.6} C22,${y + 13.4} -18,${y + 13.4} -48,${y + 4.4}Z`), q, 2.4, 1.3, () => { for (let x = -46; x < 48; x += 5.2) { const s = 5 - Math.pow(x / 48, 2) * 8 - x * 0.02; br(q.d, 1.2, [[x, y + s + 3, x + 3.4, y + s, x + 6, y + s - 6]], 0.75); } }); } c.restore();
      c.save(); c.lineCap = 'round'; line(t, q.ln, 1.8); c.restore(); rope('M2,-44 C-8,-54 -12,-40 2,-38 C14,-36 18,-52 6,-46 C-2,-42 -4,-30 -8,-20', 5, q); rope('M6,-42 C12,-34 10,-26 13,-18', 5, q); for (const [x, y, a] of [[-8, -20, 1.8], [13, -18, 1.4]]) locks([[x, y, a, 11, 5, 0.2], [x, y, a - 0.3, 10, 4, 0]], q, 0, 1); },
      paul() { const q = ROPE; for (let i = 2; i >= 0; i--) { const y = -8 + i * 7.4; form(new Path2D(`M${-17 + i},${y + 3} C-10,${y - 9} 8,${y - 9} ${15 - i},${y + 2} L${15 - i},${y + 9} C8,${y - 1} -10,${y - 1} ${-17 + i},${y + 10}Z`), q, 2, 1.4, () => { for (let x = -18; x < 18; x += 5) br(q.d, 1.1, [[x, y + 6, x + 3, y, x + 5, y - 8]], 0.75); }); } } },
    linen: { kilt: '#e2d6ba', body(pl, K) { // льняной панцирь: клеёный лён, наплечные лопасти, синий меандр
      const q = pal('#e8dec6'), u = '#2c5a96', { N, X } = K; form(K.tp(3.6), q, 7, 1.9, () => { specks(30, 5, -36, -84, 72, 96, q.d, 0.22, 1.6); br(q.d, 1.6, [[N + 6, -50, -16, -36, -14, -20], [X - 4, -48, 20, -36, 18, -20]], 0.5); line('M4,-60 V8', q.d, 1.4, 0.6); });
      c.save(); c.clip(K.tp(3.6)); const m = (y, col) => { line(`M-50,${y - 3} C-18,${y + 6} 20,${y + 6} 50,${y - 5}`, col, 1.8); line(`M-50,${y + 9} C-18,${y + 18} 20,${y + 18} 50,${y + 7}`, col, 1.8); for (let x = -40; x < 42; x += 9) { const s = 4 - Math.pow(x / 50, 2) * 8; line(new Path2D(`M${x},${y + s + 9} v-6 h6 v3.4 h-3`), col, 1.5); } }; m(-24, u); fill('M-50,-9 C-18,0 20,0 50,-11 L50,-4 C20,7 -18,7 -50,-2Z', '#a8322a'); c.restore();
      for (const [d, x] of [['M-26,-88 L-9,-88 C-8,-72 -7,-58 -3,-46 L-17,-43 C-23,-56 -27,-72 -26,-88Z', -15], ['M17,-88 L33,-88 C33,-72 29,-56 24,-44 L10,-46 C14,-58 17,-72 17,-88Z', 22]]) { c.save(); c.clip(K.tp(5)); form(P(d), q, 4, 1.7, () => line(P(d), u, 5)); c.restore(); } for (const x of [-11, 17]) { boss(x, -51, 3.4, BRASS, null, 1.1); } rope('M-11,-48 C-6,-38 0,-38 4,-34 M17,-48 C13,-38 8,-38 4,-34', 1.8, pal('#a8322a')); fr(3.4, -33, 0, 1, 1, () => { met(star8(0, 0, 12.4, 6.6), GOLD, 11, 0, 0, 1.4); boss(0, 0, 4.6, GOLD, () => dot(0, 0, 1.8, '#a8322a'), 1.1); }); line('M-14,-81 C-6,-67 12,-67 18,-81', q.ln, 5); line('M-14,-81 C-6,-67 12,-67 18,-81', u, 2.8); },
      paul() { const q = pal('#e8dec6'); for (let i = 0; i < 5; i++) form(P(`M${-17 + i * 6.4},0 h6.4 l0.6,17 l-3.6,3 l-3.6,-3Z`), q, 2, 1.2, () => fill(new Path2D(`M${-18 + i * 6.4},11 h8 v3 h-8Z`), '#2c5a96')); form(P('M-19,7 C-23,-9 -9,-19 3,-17 C14,-15 18,-4 15,7 C7,2 -8,2 -19,7Z'), q, 4, 1.7, () => { line('M-18,3 C-8,-2 7,-2 15,3', '#a8322a', 2.2); }); } },
    discs: { kilt: '#96301f', loin: 1, body(pl, K) { // самнитский доспех: три бронзовых диска на голой груди и широкий пояс
      if (K.look.fem) strophium(K); const st = pal('#5a331f'); c.save(); c.clip(K.tp(2)); for (const d of ['M-21,-94 L-13,-94 L-8,-60 L-16,-58Z', 'M20,-94 L28,-94 L24,-58 L16,-60Z', 'M-52,-50 L-20,-56 L-18,-48 L-52,-40Z', 'M52,-52 L26,-56 L25,-48 L52,-42Z']) form(P(d), st, 1.6, 1.3); c.restore();
      const g = (x, y, r) => boss(x, y, r, pl, () => { line(circ(x, y, r * 0.76), pl.s, 1.5); line(circ(x, y, r * 0.7), pl.hi, 0.7); line(circ(x, y, r * 0.42), pl.s, 1.5); specks(7, x + 40, x - r, y - r, r * 2, r * 2, '#4a8a6a', 0.5, 1.6); }, 1.9); met(P('M-4,-66 L12,-66 L28,-34 L22,-18 L-14,-17 L-20,-33Z'), pl, 24, 4, -44, 1.7); g(-8, -29, 11.6); g(17, -30, 11.6); g(4, -54, 18.6); for (let i = 0; i < 12; i++) { const a = (i * PI) / 6; dot(4 + cos(a) * 11, -54 + sin(a) * 11, 1.2, pl.s); } for (const [x, y, r] of [[-8, -29, 3.2], [17, -30, 3.2], [4, -54, 5]]) boss(x, y, r, pl, null, 1.1);
      c.save(); c.clip(K.tp(4)); met(P('M-46,-19 C-16,-10 18,-10 46,-20 L46,0 C18,10 -16,10 -46,1Z'), pl, 14, 0, -6, 1.8, () => { line('M-46,-15 C-16,-6 18,-6 46,-16 M-46,-3 C-16,6 18,6 46,-4', pl.s, 1.4); rivets([[-24, -6], [-15, -3.4], [-6, -2], [14, -2], [23, -4]], pl, 1.7); }); c.restore(); },
      paul() { const st = pal('#5a331f'); form(P('M-15,5 C-18,-9 -7,-17 3,-15 C12,-13 14,-4 12,5 C5,1 -7,1 -15,5Z'), st, 3, 1.6, () => line('M-13,1 C-6,-4 5,-4 11,1', '#c9a06a', 1)); const m = matPal(3); boss(-1, -6, 6.4, m, () => line(circ(-1, -6, 3.6), m.s, 1.3), 1.5); } },
    crossed: { kilt: '#5a2f22', body(pl, K) { // ремни накрест в железных пластинах, шипастая бляха посередине, торс открыт
      if (K.look.fem) strophium(K); const st = pal('#4a2a1c'); c.save(); c.clip(K.tp(3)); form(P('M-50,-24 C-16,-15 18,-15 50,-26 L50,8 C18,16 -16,16 -50,8Z'), st, 4, 1.7, () => { line('M-50,-20 C-16,-11 18,-11 50,-22 M-50,2 C-16,11 18,11 50,1', '#b98a5a', 1.1, 0.8); }); for (let i = 0; i < 7; i++) { const x = -27 + i * 9, y = -10 - Math.pow((x - 2) / 30, 2) * 6; met(new Path2D(`M${x - 3.6},${y - 7} h7.2 v15 h-7.2Z`), pl, 9, x, y, 1.2, () => specks(2, i + 3, x - 4, y - 7, 8, 14, pl.t, 0.5, 1.4)); } c.restore();
      for (const [x0, y0, x1, y1] of [[25, -80, -23, -20], [-19, -81, 29, -20]]) { const a = Math.atan2(y1 - y0, x1 - x0), L = hyp(x1 - x0, y1 - y0); c.save(); c.clip(K.tp(4)); fr(x0, y0, a, 1, 1, () => { form(new Path2D(`M-8,-6.4 H${L + 10} V6.4 H-8Z`), st, 2, 1.5, () => line(new Path2D(`M-8,-4.8 H${L + 10} M-8,4.8 H${L + 10}`), '#b98a5a', 0.9, 0.8)); for (let i = 0; i < 6; i++) { const x = 4 + i * (L / 6); met(new Path2D(`M${x},-7.4 h${L / 6 - 2.4} v14.8 h${-(L / 6 - 2.4)}Z`), pl, 9, x + 5, 0, 1.3, () => { specks(3, i + 9, x, -7, 12, 14, pl.t, 0.55, 1.5); }); rivets([[x + L / 12 - 1, -4], [x + L / 12 - 1, 4]], BRASS, 1.1); } }); c.restore(); }
      met(star8(3, -50, 16.4, 11.6), pl, 16, 3, -50, 1.9); boss(3, -50, 9.6, pl, () => line(circ(3, -50, 7), pl.s, 1.4), 1.5); met(P('M-1.6,-46 L5.6,-60 L8,-46.4 C5,-44 1,-44 -1.6,-46Z'), pl, 7, 4, -50, 1.4); },
      paul(pl, near) { const st = pal('#4a2a1c'); for (let i = 0; i < 5; i++) form(P(`M${-16 + i * 6},3 h6 l0.4,13 l-3.2,3.4 l-3.2,-3.4Z`), st, 2, 1.1, () => dot(-13 + i * 6, 13, 1.3, pl.l)); form(P('M-19,8 C-24,-10 -10,-21 3,-19 C15,-17 19,-4 16,8 C7,3 -8,3 -19,8Z'), st, 4, 1.7, () => line('M-18,4 C-8,-1 7,-1 16,4', '#b98a5a', 1.1)); if (near) met(P('M-11,-7 L-13,-24 L-4,-11Z'), pl, 7, -9, -12, 1.4); met(P('M1,-12 L4,-27 L10,-10Z'), pl, 7, 5, -14, 1.4); rivets([[-14, -1], [-5, -4], [4, -4], [12, -1]], pl, 1.9); } },
    phalerae: { kilt: '#9a1c2a', body(pl, K) { // кольчуга ветерана: сбруя с наградными дисками, алый шейный платок
      const { N, X } = K, m = pal('#76818f'); form(K.tp(4), m, 8, 2, () => { rings(-52, -92, 52, 20, pl); fill(P('M7,-46 C10,-30 8,-14 5,12 L-44,12 L-44,-40 C-16,-32 0,-34 7,-46Z'), '#2a2f44', 0.32); }); c.save(); c.clip(K.tp(4)); line('M-50,4 C-18,13 20,13 50,3', BRASS.ln, 5.4); line('M-50,4 C-18,13 20,13 50,3', BRASS.l, 3); c.restore();
      const st = pal('#6a2a1c'); c.save(); c.clip(K.tp(5)); for (const d of ['M-52,-58 C-16,-51 20,-51 52,-60', 'M-52,-39 C-16,-32 20,-32 52,-41', 'M-52,-20 C-16,-13 20,-13 52,-22', 'M-19,-94 C-18,-60 -16,-34 -14,8', 'M26,-94 C25,-60 23,-34 20,8', 'M3.4,-66 V8']) { line(d, st.ln, 7); line(d, st.m, 4.4); line(d, st.l, 1, 0.5); } c.restore();
      [[-16.6, -53], [3.4, -51.6], [23.6, -53.6], [-15.4, -34.6], [3.4, -32.6], [22, -35], [-14, -15.6], [3.4, -13.6], [20.4, -16]].forEach(([x, y], i) => { const q = i % 2 ? SILVER : GOLD, r = i === 4 ? 9.4 : 7.6; boss(x, y, r, q, () => { line(circ(x, y, r * 0.72), q.s, 1.2); if (i % 2) line(new Path2D(`M${x - r * 0.4},${y} h${r * 0.8} M${x},${y - r * 0.4} v${r * 0.8}`), q.s, 1.4); }, 1.6); if (!(i % 2)) boss(x, y, r * 0.36, q, null, 0.9); });
      const r = pal('#b3202e'); form(P('M-17,-84 C-12,-70 14,-68 23,-84 L25,-74 C20,-60 -14,-60 -20,-74Z'), r, 4, 1.7, () => br(r.d, 1.6, [[-17, -78, 2, -62, 22, -78], [-15, -72, 2, -58, 18, -70]], 0.75)); form(P('M-1,-70 L9,-70 L14,-54 L6,-58 L2,-50 L-4,-60Z'), r, 3, 1.5); },
      paul(pl) { tabs('#9a1c2a', GOLD); form(P('M-21,11 C-26,-10 -11,-23 3,-21 C16,-19 20,-6 17,10 C7,5 -8,5 -21,11Z'), pal('#76818f'), 5, 1.8, () => rings(-28, -26, 24, 16, pl)); line('M-20,9 C-8,4 6,4 16,8', BRASS.ln, 4.6); line('M-20,9 C-8,4 6,4 16,8', BRASS.l, 2.4); boss(-1, -8, 7, SILVER, () => line(circ(-1, -8, 4.4), SILVER.s, 1.2), 1.5); } },
    plumata: { kilt: '#26508e', cape: '#234a86', body(pl, K) { // чешуя-перья: серебро с золотым ребром, золотые крылья на груди
      const { N, X } = K; met(K.tp(4), SILVER, 46, 2, -40, 1.9, () => { let r = 0; for (let y = 10; y > -96; y -= 9.4, r++) for (let x = -50 + (r % 2) * 5.4; x < 50; x += 10.8) { const q = r % 3 === 1 ? GOLD : SILVER; met(new Path2D(`M${x - 5.2},${y - 8} C${x - 5.6},${y + 1} ${x - 3},${y + 6} ${x},${y + 10} C${x + 3},${y + 6} ${x + 5.6},${y + 1} ${x + 5.2},${y - 8}Z`), q, 7, x, y, 0.8, () => { line(new Path2D(`M${x},${y - 7} V${y + 8} M${x},${y + 4} l-3,-3.6 M${x},${y + 4} l3,-3.6 M${x},${y} l-3.4,-3.6 M${x},${y} l3.4,-3.6`), q.s, 0.8); }); } fill(P('M7,-46 C10,-30 8,-14 5,12 L-44,12 L-44,-44 C-16,-34 0,-34 7,-46Z'), '#26304e', 0.32); });
      c.save(); c.clip(K.tp(6)); for (const s of [-1, 1]) for (const [a, L, w] of [[0.62, 25, 9], [0.3, 30, 10], [-0.02, 33, 10.6], [-0.34, 33, 10.6]]) quill(4 + s * 5, -53, s > 0 ? a : PI - a, L, w, GOLD); c.restore(); met(P(`M-20,-86 C-16,-66 -6,-61 4,-61 C14,-61 24,-67 26,-86 L18,-84 C16,-74 10,-70 4,-70 C-3,-70 -9,-74 -12,-84Z`), GOLD, 16, 4, -72, 1.7, () => line('M-16,-85 C-13,-70 -5,-65.6 4,-65.6 C13,-65.6 20,-70 22,-85', '#26508e', 2.2)); met(P('M4,-66 L13,-54 L4,-38 L-5,-54Z'), GOLD, 12, 4, -53, 1.7); form(P('M4,-60 L9,-53.4 L4,-44 L-1,-53.4Z'), pal('#2f7fd8'), 2, 1.1, () => dot(5, -55, 1.6, '#d8f0ff')); },
      paul(pl, near) { for (const [x, a, L, q] of [[-12, 2.1, 26, SILVER], [-5, 1.8, 28, SILVER], [3, 1.5, 27, SILVER], [10, 1.2, 24, SILVER], [-14, 2.45, 20, GOLD], [-8, 1.98, 20, GOLD], [-1, 1.65, 21, GOLD], [6, 1.35, 20, GOLD], [11, 0.95, 17, GOLD]]) quill(x, -5, a, L, 11, q); met(P('M-19,3 C-23,-12 -9,-23 3,-21 C15,-19 19,-9 16,3 C7,-2 -8,-2 -19,3Z'), GOLD, 20, -2, -8, 1.8, () => { line('M-18,-1 C-8,-6 7,-6 15,-1', GOLD.s, 1.5); }); boss(-1, -12, 4.6, GOLD, () => dot(-1, -12, 2.8, '#2f7fd8'), 1.3); } },
    aegis: { pl: NIGHT, kilt: '#2c1a34', cape: '#3d1030', rag: 1.2, body(pl, K) { // эгида: чёрная кираса, золотая голова Горгоны в клубке змей
      const { N, X } = K, g = OLDG; met(K.tp(5), pl, 48, 3, -40, 2.1, () => { muscles(Object.assign({}, pl, { ln: pl.d, l: pl.m, s: pl.s }), K, 0.8); scales(-52, -92, 52, 20, 9, pl.d, 0.8); br(pl.hi, 1.8, [[15, -74, 27, -58, 22, -36], [N + 6, -66, -22, -44, -20, -16]], 0.55); wear(14, 5, -36, -82, 72, 88, pl.hi, 0.4); });
      const VERD = metPal('#5f8a52', '#d2eb9a', '#233c26'), F = metPal('#a9b09a', '#f0f2dc', '#4f5a52'), sn = [[2.6, 31, 1], [3.15, 33, -1], [3.7, 31, 1], [4.2, 27, -1], [5.2, 27, 1], [5.75, 31, -1], [6.3, 33, 1], [0.55, 31, -1], [2.05, 27, -1], [1.1, 27, 1]];
      c.save(); c.clip(K.tp(7)); sn.forEach(([a, L, s], i) => { const q = i % 2 ? VERD : g, p = []; for (let j = 0; j <= 8; j++) { const k = j / 8, r = 6 + (L - 6) * k, w = sin(k * 6.6) * 5 * s * k; p.push([4 + cos(a) * r - sin(a) * w, -47 + sin(a) * r + cos(a) * w]); } const d = sm(p, true); line(d, q.ln, 7.6); line(d, q.m, 5); twist(d, 5, q.s, 0.6, [1.2, 3]); line(d, q.l, 1.4); const [ex, ey] = p[8], t = Math.atan2(ey - p[7][1], ex - p[7][0]); fr(ex, ey, t, 1, 1, () => { form(P('M-4,-3.6 C1,-6 7,-3.4 9,0 C7,3.4 1,6 -4,3.6Z'), q, 1.8, 1.5); dot(3.4, -2, 1.2, '#170b1c'); dot(3.4, 2, 1.2, '#170b1c'); }); }); c.restore();
      met(P('M-7,-52 C-7,-62 15,-62 15,-52 C16,-44 12,-35 4,-32 C-4,-35 -8,-44 -7,-52Z'), F, 15, 4, -47, 1.8, () => { br(F.s, 1.7, [[-6, -53, -1, -57, 3, -52], [5, -52, 9, -57, 14, -53]]); fill('M4,-52 L6.6,-43 L2.6,-42Z', F.s, 0.8); }); for (const [d, q] of [['M-8,-46 C-12,-54 -4,-58 -4,-62 C-2,-66 3,-64 4,-60', VERD], ['M16,-46 C20,-54 12,-58 12,-62 C10,-66 5,-64 4,-60', g]]) { line(d, q.ln, 6.4); line(d, q.m, 4); line(d, q.l, 1.2); } for (const x of [-1.6, 9.6]) { fill(new Path2D(`M${x - 3.6},-48.6 Q${x},-52 ${x + 3.6},-48.6 Q${x},-46 ${x - 3.6},-48.6Z`), '#170b1c'); dot(x, -48.8, 1.5, EMB); glow(x, -49, 7, EMB, 0.8); } fill('M0,-38.6 Q4,-40.6 8,-38.6 Q4,-35.6 0,-38.6Z', '#8e1f3a');
      line('M-15,-82 C-6,-68 12,-68 19,-82', g.ln, 6.4); line('M-15,-82 C-6,-68 12,-68 19,-82', g.l, 3.6); crack('M-22,-20 L-15,-15 L-18,-8 L-10,-3 M24,-24 L18,-17 L22,-9', 1.1); },
      paul(pl, near) { const g = OLDG; tabs('#2c1a34', g); for (const [y, k] of [[5, 0.86], [-5, 1.04]]) fr(-1, y, 0, k, k, () => met(P('M-21,9 C-26,-8 -12,-18 2,-17 C16,-16 20,-5 18,8 C8,3 -9,3 -21,9Z'), pl, 19, -2, -4, 1.8, () => { line('M-20,5 C-9,-1 8,-1 17,5', g.m, 2.2); br(pl.hi, 1.2, [[-18, -2, -8, -13, 6, -13]]); })); const d = near ? 'M10,-10 C2,-22 -12,-20 -12,-10 C-12,-3 -3,-3 -4,-10 C-6,-20 -22,-22 -22,-34' : 'M8,-8 C2,-18 -10,-16 -10,-8 C-10,-3 -3,-3 -4,-9'; line(d, g.ln, 8); line(d, g.m, 5.2); twist(d, 5.2, g.s, 0.8, [1.4, 3]); line(d, g.l, 1.4); if (near) fr(-22, -34, -1.9, 1, 1, () => { form(P('M-5,-4 C1,-7 8,-4 11,0 C8,4 1,7 -5,4Z'), g, 2, 1.5); dot(4, -2, 1.4, EMB); dot(4, 2, 1.4, EMB); }); } },

    // --- руки ---
    cords: { fore() { cordage(3, 31, 11.4, 8, 6, ROPE); rope('M6,-10 C14,-2 22,2 29,8', 2.8, pal('#9a7642')); locks([[8, 10, 1.9, 13, 5, 0.3], [11, 10, 1.6, 15, 5, 0.1]], ROPE, 0.6, 1.1); } },
    slats: { fore() { const q = pal('#c9b58e'); form(P('M2,-10.4 C14,-11 25,-8.4 33,-7 L33,6.6 C24,8.4 13,10.8 2,10.4Z'), q, 3, 1.4); for (const [y, i] of [[-8.6, 0], [-2.8, 1], [3.2, 2], [8.6, 3]]) form(new Path2D(`M${4 + (i % 2) * 2},${y - 2.8} L${30 + (i % 2) * 2},${y * 0.78 - 2.4} L${31 - (i % 2)},${y * 0.78 + 2.4} L${3 + (i % 3)},${y + 2.8}Z`), i % 2 ? pal('#8d6236') : WOOD, 1.8, 1.2, () => br('#4a2f1c', 0.8, [[4, y, 16, y - 1.4, 30, y * 0.8 + 0.6], [10, y + 1.4, 18, y + 0.4, 26, y * 0.8 + 1.6]], 0.7)); for (const x of [9, 24]) loop(x, 12.4 - x * 0.1, 3.4, pal('#5a3220')); } },
    padded: { up(pl, far) { if (far) return; const q = pal('#b5853f'); form(P('M4,-13.6 C14,-15 28,-13 38,-10.6 L38,10 C28,12.6 14,14 4,13.4Z'), q, 4, 1.6, () => quilt(0, -16, 42, 16, 8, q.d, 0.75)); straps([14, 28], '#5a2a1c'); }, fore() { const q = pal('#b5853f'); form(P('M-4,-13 C8,-14.4 22,-11 32,-9.4 L33,8.6 C22,11 9,14 -3,13.4 C-7,6 -7,-6 -4,-13Z'), q, 4, 1.6, () => quilt(-8, -16, 38, 16, 7.4, q.d, 0.75)); form(P('M29,-10.4 L35,-9.8 L35.6,9 L29.6,9.8Z'), pal('#8e2f26'), 2, 1.3); for (const x of [6, 19]) { straps([x], '#5a2a1c'); met(new Path2D(`M${x - 1},-3.4 h6.4 v6.8 h-6.4Z`), BRASS, 5, x + 2, 0, 1); } } },
    cestus: { glove: '#6f4022', fore(pl) { const q = pal('#6f4022'); fleece([[1, -9], [0, -3], [0, 3.4], [1, 9.4]], 4.8, WOOL); form(P('M4,-11 C14,-12.6 25,-9.4 34,-7.6 L35,7 C24,9.4 12,12 4,11Z'), q, 3, 1.6); const d = 'M6,-12 L16,11 M13,-12 L23,10 M20,-11 L30,8.6 M27,-9.6 L35,6 M8,11.6 L15,-12 M16,11 L23,-11 M24,9.6 L30,-9'; line(d, q.ln, 5); line(d, '#a86a3a', 3); line(d, '#e0a468', 0.8, 0.8); met(P('M12,-6.4 L28,-5.2 L30,0 L28,5.2 L12,6.4 L9,0Z'), pl, 8, 19, 0, 1.5, () => line('M12,0 H28', pl.s, 1.2)); rivets([[14, -2.8], [20.4, -2.4], [26, -2], [14, 3], [20.4, 2.6], [26, 2.4]], pl, 1.9); } },
    torcs: { up(pl) { const d = 'M4,-10 C14,-12 10,-2 18,-4 C25,-6 21,4 29,1 M10,7 C16,2 20,9 27,6 M8,-3 a3,3 0 1,0 5,1'; line(d, '#27507a', 2.4, 0.75); met(P('M12,-13.4 L19,-13 C22,-5 22,5 19,12.6 L12,13 C15,5 15,-5 12,-13.4Z'), SILVER, 12, 16, 0, 1.5); for (let y = -11; y < 12; y += 4) br(SILVER.s, 1.1, [[12, y + 3, 16, y + 1, 22, y - 2]], 0.9); }, fore(pl) { line('M2,-6 C9,-8 6,1 13,-1 M3,6 C10,3 10,9 16,6 M-2,0 a3,3 0 1,0 5,1', '#27507a', 2.2, 0.75); form(P('M11,-10.8 C18,-11 26,-8.8 32,-7.6 L32,7.4 C26,8.8 18,10.6 11,10.4Z'), pal('#5a3422'), 2.6, 1.4); for (const [x, w, q] of [[12, 11.2, BRASS], [19, 10.2, SILVER], [26, 9.2, BRASS]]) { met(new Path2D(`M${x},${-w} L${x + 5},${-w + 0.4} C${x + 8},-4 ${x + 8},4 ${x + 5},${w - 0.4} L${x},${w} C${x + 3},4 ${x + 3},-4 ${x},${-w}Z`), q, 10, x + 3, 0, 1.3); for (let y = -9; y < 10; y += 3.6) br(q.s, 0.9, [[x, y + 2, x + 3, y + 0.6, x + 8, y - 1.6]], 0.9); } for (const y of [-3.4, 3.4]) boss(23, y, 2.7, BRASS, null, 1.1); } },
    scissor: { ax: 18, up(pl, far) { if (far) return; manica(pl, 18, 38, 12, 10.4, 3); }, fore(pl) { // стальная труба скиссора с полукруглым лезвием
      met(P('M4,-10 C-2,-25 8,-35 26,-34 C37,-33 44,-26 47,-17 C38,-25 30,-25 27,-20 C25,-16 25,-12 26,-7Z'), SILVER, 18, 24, -22, 1.8, () => { br('#ffffff', 1.6, [[6, -22, 14, -33, 30, -31], [30, -31, 40, -28, 45, -19]], 0.9); line('M8,-14 C7,-23 14,-28 24,-27', SILVER.s, 1.5); });
      met(P('M-7,-12.6 C6,-14.4 22,-12 35,-10.6 L36.6,0 L35,10.4 C22,12 6,14 -6,12.8 C-9,5 -9,-5 -7,-12.6Z'), pl, 14, 14, 0, 1.8, () => { br(pl.hi, 1.2, [[-5, -5, 14, -8, 34, -5]]); wear(8, 4, -6, -10, 40, 20, pl.d, 0.6); }); for (const x of [-3, 29]) met(new Path2D(`M${x},-13 h4.6 v26 h-4.6Z`), GOLD, 12, x + 2, 0, 1.2); rivets([[8, -7], [16, -7], [24, -6.4], [8, 6], [16, 6], [24, 5.6]], pl, 1.5); } },
    wingarm: { ax: 14, up(pl) { met(P('M15,-13.4 L25,-12.6 L25,12.4 L15,13.2Z'), pl, 12, 20, 0, 1.5, () => line('M18,-14 v28 M22,-14 v28', pl.s, 1.2)); }, fore(pl) { // золотые наручи с крыльями к локтю
      for (const [x, y, a, L] of [[24, -7, -2.35, 25], [22, -7, -2.62, 31], [20, -5, -2.88, 34], [18, -3, 3.12, 32]]) quill(x, y, a, L, 10, a < 0 ? pl : SILVER); met(P('M7,-11.4 C17,-13 25,-10 33,-9.4 L36,0 L33,9 C23,10.4 14,12 7,11.4 L11,0Z'), pl, 13, 20, 0, 1.8, () => { fill('M28,-13 h4 v26 h-4Z', pl.t); line('M13,-5 q6,-5 12,0 M13,5 q6,5 12,0', pl.s, 1.4); }); form(P('M20,-5 L25,0 L20,5 L15,0Z'), pal('#c01f3a'), 1.5, 1.2, () => dot(20.6, -1.6, 1.2, '#ffb0b8')); } },
    chains: { pl: NIGHT, ax: 10, up(pl) { for (const x of [9, 24]) { line(`M${x},-10 L${x + 8},10`, '#0f0a16', 5.4); for (const i of [1, 3, 0, 2, 4]) link(x + i * 2, -9.5 + i * 4.8, i % 2, pl, 0, 1.15); } }, fore(pl) { // разорванные кандалы: чёрное железо, звенья ещё горячие
      for (const [x, y] of [[-2, -11], [8, -10.4]]) { line(new Path2D(`M${x},${y} l10,21`), '#0f0a16', 8); for (let i = 0; i < 5; i++) link(x + i * 2.3, y + 1 + i * 4.9, i % 2, pl); }
      met(P('M17,-12.6 L36,-11 L38,0 L36,11 L17,12.4 C20,5 20,-5 17,-12.6Z'), pl, 14, 27, 0, 1.9, () => { line('M21,-13 C24,-5 24,5 21,13 M32,-12 C34,-5 34,5 32,12', OLDG.m, 2.2); br(pl.hi, 1.1, [[20, -6, 28, -8, 36, -5]]); }); boss(28, 0, 4.6, OLDG, () => dot(28, 0, 2.6, EMB), 1.4); crack('M20,5 L25,8 L29,6 L34,9', 0.9); for (let i = 0; i < 4; i++) link(24 + i * 1.6 + S.dyn.bx * i * 4, 13 + i * 4.8, i % 2, pl, i > 1); } },

    // --- ноги ---
    reeds: { low: 1, shin() { const q = pal('#c2a95e'), g = pal('#8d8a44'); form(P('M1,-11 L46,-9 L47,9 L1,12Z'), pal('#5a4526'), 2, 1.3); for (let i = 0; i < 7; i++) { const y = -10 + i * 3.5, o = (i * 5) % 4; form(new Path2D(`M${-2 + o},${y - 1.9} L${47 + (i * 3) % 4},${y * 0.82 - 1.7} L${47 + (i * 3) % 4},${y * 0.82 + 1.7} L${-2 + o},${y + 1.9}Z`), i % 3 === 1 ? g : q, 1.2, 1, () => line(new Path2D(`M${13 + o * 2},${y - 2} v4 M${31 - o},${y * 0.88 - 2} v4`), '#5a4526', 0.9)); } for (const x of [8, 24, 39]) { loop(x, 12.4 - x * 0.07, 3, ROPE); } rope('M25,-4 C20,2 32,4 27,10', 2, ROPE); } },
    bells: { low: 1, shin() { const q = pal('#a8362c'); form(P('M8,-10.4 C22,-12 34,-9.6 47,-8.4 L48,8 C36,10.6 22,14 9,13Z'), q, 3.4, 1.5, () => { for (let x = 4; x < 50; x += 6.4) br(q.d, 1.1, [[x, 14, x + 5, 1, x + 8, -13]], 0.8); }); for (const x of [12, 38]) { loop(x, x < 20 ? 13 : 10, 3.6, pal('#4d2a18')); const w = x < 20 ? 12 : 9; for (const y of [-w * 0.72, 0, w * 0.72]) { const X = x + 7 + (1 - Math.abs(y) / w) * 2.4; boss(X, y, 3.7, BRASS, () => {}, 1.3); line(new Path2D(`M${X + 0.6},${y - 2} v4`), BRASS.ln, 1.2); dot(X + 2.4, y, 0.9, BRASS.ln); } } } },
    endromis: { shin() { const q = pal('#a8703a'), t = pal('#d9b27c'); form(P('M9,-11.6 C22,-12.6 36,-9.6 49,-8.6 L50,8.6 C37,10.6 24,14 10,13.4Z'), q, 4, 1.6, () => { fill('M12,-14 H52 V-3 L12,-2Z', q.s, 0.35); wear(10, 5, 10, -10, 38, 22, q.d, 0.6); }); line('M16,-8 L23,-1 M23,-8.4 L16,-1 M24,-8 L31,-1 M31,-8 L24,-1 M32,-7.6 L39,-1 M39,-7.6 L32,-1 M40,-7 L47,-1 M47,-7 L40,-1', '#3a2014', 3.4); line('M16,-8 L23,-1 M23,-8.4 L16,-1 M24,-8 L31,-1 M31,-8 L24,-1 M32,-7.6 L39,-1 M39,-7.6 L32,-1 M40,-7 L47,-1 M47,-7 L40,-1', '#f0d29a', 1.7);
      for (const [y, l] of [[-7.6, 17], [0, 21], [8, 18]]) form(new Path2D(`M5,${y - 5} L13,${y - 5} C18,${y - 5} ${l + 4},${y - 4} ${l + 6},${y} C${l + 4},${y + 4} 18,${y + 5} 13,${y + 5} L5,${y + 5}Z`), t, 2.4, 1.4, () => { line(new Path2D(`M${l + 1},${y - 3} h5 M${l + 2},${y} h5 M${l + 1},${y + 3} h5`), t.ln, 1); specks(5, y + 20, 6, y - 4, 14, 8, '#7a4a28', 0.7, 1.7); }); form(P('M3,-13 L9,-13.4 L9.6,14 L4,13.6Z'), q, 2, 1.4); },
      foot() { const K = S.K, q = pal('#a8703a'); foot(K.pl, 0, K.cr); form(P('M-9,-13 L9,-13 C9,-6 13,-3 16,0 L14,8 L10,2 L6,8 L-12,8 C-13,0 -10,-4 -9,-13Z'), q, 3, 1.5, () => br(q.d, 1.2, [[-8, -5, 0, -1, 9, -7], [-8, 1, 0, 4, 8, -1]], 0.75)); line('M0,-9 L10,-3 M9,-10 L1,-3 M4,-3 L13,2', '#f0d29a', 1.8); form(P('M-12,7 L25,7 L24,11 L-12,11Z'), pal('#4d2a18'), 1.4, 1.1); } },
    quilted: { thigh() { const q = pal('#c4b086'); form(P('M4,-18 C20,-20 36,-16 47,-12.6 L47,10.4 C36,14.4 20,17 4,16Z'), q, 5, 1.6, () => quilt(0, -22, 52, 20, 8.6, q.d, 0.7)); for (const x of [16, 33]) form(new Path2D(`M${x},-19 L${x + 4},-18.4 L${x + 4},15.4 L${x},16Z`), pal('#7a2f22'), 1.3, 1.1); }, shin(pl) { const q = pal('#c4b086'); form(P('M0,-13 C16,-15 34,-11.6 48,-10.4 L49,10 C36,13 22,16.4 10,15.6 L0,12Z'), q, 4.4, 1.6, () => quilt(-4, -18, 54, 18, 7.6, q.d, 0.7)); for (const x of [16, 28, 40]) form(new Path2D(`M${x},-15 h3.6 v30 h-3.6Z`), pal('#7a2f22'), 1.2, 1); boss(-1, -2, 12.4, pl, () => { line(circ(-1, -2, 9), pl.s, 1.4); specks(6, 4, -12, -12, 24, 22, '#4a8a6a', 0.5, 1.5); }, 1.8); boss(-1, -2, 4, pl, null, 1.2); } },
    splinted: { thigh(pl) { const q = pal('#4d2a1c'); form(P('M8,-17.6 C22,-18.6 35,-15 45,-12 L45,9.6 C34,13 22,15.4 8,15Z'), q, 4, 1.5); for (const y of [-12, -4, 4]) met(new Path2D(`M14,${y - 2.6} L42,${y * 0.8 - 2.2} L42,${y * 0.8 + 2.4} L14,${y + 3}Z`), pl, 5, 28, y, 1.1); }, shin(pl) { const q = pal('#8a2a26'); form(P('M1,-12 C16,-13.6 34,-10.4 48,-9.4 L49,9 C36,12 22,15.4 10,14.6 L1,11Z'), q, 4, 1.6); for (const [y, a, b] of [[-9, 6, 46], [-3, 4, 47], [3.4, 4, 47], [9.4, 9, 44]]) met(new Path2D(`M${a},${y - 2.7} L${b},${y * 0.78 - 2.2} L${b + 1.4},${y * 0.78} L${b},${y * 0.78 + 2.2} L${a},${y + 2.7}Z`), pl, 6, 26, y, 1.2, () => specks(4, y + 12, a, y - 3, 40, 6, pl.t, 0.5, 1.3)); for (const x of [12, 35]) { form(new Path2D(`M${x},-15 h4.6 v30 h-4.6Z`), pal('#4d2a18'), 1.4, 1.2); rivets([[x + 2.3, -7], [x + 2.3, 0], [x + 2.3, 7]], pl, 1.4); } met(P('M-12,-4 C-10,-14 1,-16 8,-11 L9,8 C1,12 -9,11 -12,4Z'), pl, 13, -1, -2, 1.7, () => line('M-8,-2 H8', pl.s, 1.4)); } },
    leon: { thigh() { fascia('#7d2430', GOLD); }, shin(pl) { // стальные поножи, на колене золотая львиная голова
      met(P('M4,-12 C18,-13.6 34,-10 48,-8.8 L49.4,0 L48,8 C36,10 24,14 13,13.6 L4,11Z'), pl, 15, 26, 0, 1.8, () => { br(pl.hi, 1.2, [[14, -4, 30, -7, 47, -4]]); line('M22,-1 C28,-8 34,-1 40,-5 M22,4 C28,-3 34,4 42,0', pl.s, 1.5); }); met(P('M41,-10 L47.6,-9.6 L47.6,9 L41,10Z'), GOLD, 9, 44, 0, 1.3); const g = GOLD, d = metPal('#a8661e', '#e8a94c', '#5f3310'), m = [];
      fr(0, -1, -H, 1, 1, () => { for (let i = 0; i < 26; i++) { const a = (i * PI) / 13, r = i % 2 ? 13.4 : 18; m.push([cos(a + (i % 2 ? 0 : 0.1)) * r * 0.96, 1 + sin(a + (i % 2 ? 0 : 0.1)) * r]); } met(poly(m), d, 18, 0, 0, 1.8, () => { const l = []; for (let i = 0; i < 13; i++) { const a = (i * TAU) / 13; l.push([cos(a) * 8, 1 + sin(a) * 8, cos(a + 0.1) * 12, 1 + sin(a + 0.1) * 12, cos(a + 0.05) * 16, 1 + sin(a + 0.05) * 16]); } br(d.d, 1.2, l, 0.8); }); for (const s of [-1, 1]) boss(s * 7.6, -8, 3.2, g, () => dot(s * 7.6, -8, 1.4, d.d), 1.2);
        met(P('M-9,-5 C-8,-11 8,-11 9,-5 C10,0 8,4 6,6 C5,11 -5,11 -6,6 C-8,4 -10,0 -9,-5Z'), g, 12, 0, 0, 1.5, () => { br(g.s, 1.3, [[-8, -5.6, -4, -6.4, -2, -2.6], [8, -5.6, 4, -6.4, 2, -2.6], [-2, -3, -2.4, 1, -3.4, 3], [2, -3, 2.4, 1, 3.4, 3]]); }); fill('M-7,-2.6 L-2.6,-1.4 L-5.6,-0.2Z M7,-2.6 L2.6,-1.4 L5.6,-0.2Z', '#170b1c'); fill('M-3.2,2 L3.2,2 L0,5Z', '#3a1a14'); line('M0,5 V6.6 M-4,8.4 Q-2,6 0,6.8 Q2,6 4,8.4', '#3a1a14', 1.1); line('M-5,8 a5.4,5.4 0 1,0 10,0', d.ln, 3.8); line('M-5,8 a5.4,5.4 0 1,0 10,0', g.l, 1.9); }); } },
    talaria: { ay: 24, thigh(pl) { fascia('#ece2ca', pl); }, shin(pl) { const l = pal('#8e1f2c'), d = 'M47,-7 L36,8 M47,7 L36,-8 M36,-8 L24,11 M36,8 L24,-10 M24,-10 L12,12 M24,11 L12,-11'; line(d, l.ln, 5); line(d, l.m, 3); line(d, '#f0a0a0', 0.8, 0.7); met(P('M8,-12 C16,-13.6 28,-10.4 42,-3.6 C44,-1 44,2 42,4 C28,10 18,12.6 10,12 C5,6 5,-6 8,-12Z'), pl, 13, 22, 0, 1.8, () => { br(pl.hi, 1.1, [[10, -5, 24, -7, 40, -1]]); line('M12,4 q5,-8 9,-1 t9,-2 t8,0', pl.s, 1.4); }); rosette(-1, -2, 11, pl); form(P('M24,-3.6 L28,0 L24,4 L20,0Z'), pal('#c01f3a'), 1.3, 1.1); },
      foot(pl) { for (const [x, y, a, L] of [[-6, 0, -2.86, 26], [-6, -2, -2.55, 31], [-5, -4, -2.24, 33], [-3, -5, -1.95, 29]]) quill(x, y, a, L, 10, a < -2.4 ? SILVER : pl); foot(S.K.pl, 6, 0); met(P('M-10,-11 L9,-12 L9.6,-6 L-10,-4.6Z'), pl, 9, 0, -8, 1.4); boss(-6, -2, 4.6, pl, () => dot(-6, -2, 2.4, '#c01f3a'), 1.3); } },
    cerber: { pl: NIGHT, ay: 8, thigh(pl) { for (const [a, b, u, v] of [[8, 24, 17.8, 15.8], [21, 35, 16.2, 14], [32, 46, 14.4, 12]]) met(new Path2D(`M${a},${-u} C${a + 5},${-u - 1} ${b - 2},${-v - 1} ${b},${-v} C${b + 3},-6 ${b + 3},4 ${b},${v - 2} L${a},${u - 3}Z`), pl, 15, (a + b) / 2, -3, 1.5, () => line(new Path2D(`M${b - 2},${-v - 2} C${b + 1},-6 ${b + 1},4 ${b - 2},${v}`), OLDG.m, 1.8)); }, shin(pl) { // оскаленная пёсья маска на колене, шипастый ошейник у щиколотки
      met(P('M4,-11 C18,-13.6 34,-10.6 48,-9.4 L50,0 L48,9 C36,11 24,15 12,14 L4,10Z'), pl, 15, 26, 0, 1.9, () => { br(pl.hi, 1.2, [[14, -4, 30, -7, 47, -4]]); scales(18, -14, 40, 16, 7, pl.d, 0.7); }); crack('M20,2 L26,-2 L31,3 L38,-1', 1); form(P('M39,-11 L47,-10.6 L47,10.4 L39,11.6Z'), pal('#4a1a1e'), 2, 1.5); for (const y of [-8, 0, 8]) fr(43, y, y < 0 ? -H : y ? H : 0, 1, 1, () => met(P(y ? 'M0,-3.4 L10,0 L0,3.4Z' : 'M-3,-3.4 L6,0 L-3,3.4Z'), OLDG, 4, 3, 0, 1.2));
      const g = metPal('#5a4f78', '#c4b6ea', '#221a34'); for (const [x, y, a] of [[-8, -8, -2.75], [-7, 7, 2.9]]) fr(x, y, a, 1, 1, () => { met(P('M-5,-6 L15,0 L-5,6Z'), g, 7, 3, 0, 1.5, () => fill('M-3,-3 L10,0 L-3,3Z', '#7c1026')); }); met(P('M-13,-6 C-10,-14 1,-15 7,-9 C12,-7 18,-8 23,-6 C27,-3 27,2 23,5 C18,7 12,6 7,8 C1,13 -10,12 -13,5Z'), g, 16, 2, 0, 1.9, () => { line('M-10,-0.6 H12', g.d, 1.6); br(g.s, 2, [[-7, -9, 1, -9, 6, -5], [-7, 8, 1, 8, 6, 4], [12, -5, 15, 0, 12, 4]]); }); met(P('M20,-4.6 C25,-5 28,-3 27,-0.4 C28,2.4 25,4.4 20,3.8Z'), pal('#1c1226'), 4, 23, 0, 1.2); for (const y of [-5, 5]) { fr(0, y * 0.95, y < 0 ? 0.28 : -0.28, 1, 1, () => fill('M-5,0 Q0,-3.6 5,0 Q0,2.4 -5,0Z', '#170b1c')); dot(0.6, y * 0.95, 1.7, EMB); glow(0, y, 7, EMB, 0.8); } for (const y of [-6.4, 5.4]) for (const x of [12, 18]) horn(x, y, y < 0 ? -0.8 : 0.8, 6, 3.8, 0, pal('#f0e4c4'), 0); },
      foot(pl) { met(P('M-9,-12 L9,-12 C10,-6 13,-3 18,-1 L25,4 L24,10 L-11,10 C-13,2 -11,-6 -9,-12Z'), pl, 14, 6, 0, 1.8, () => { for (const x of [9, 14, 19]) line(new Path2D(`M${x},${-8 + (x - 9) * 0.5} C${x + 3},-1 ${x + 2},6 ${x - 1},11`), pl.ln, 1.4); }); for (const [x, y] of [[13, 4], [18, 5.4], [23, 7]]) horn(x, y, 0.4, 9, 5, 0.4, OLDG, 0); fill('M-11,9 L25,9 L24,11 L-11,11Z', pl.ln); line('M-9,-8 L9,-8.4', OLDG.ln, 4.4); line('M-9,-8 L9,-8.4', OLDG.l, 2.4); } },
  };
  function star8(x, y, r1, r2) { const q = []; for (let i = 0; i < 16; i++) { const a = (i * PI) / 8, r = i % 2 ? r2 : r1; q.push([x + cos(a) * r, y + sin(a) * r]); } return poly(q); }
  // Звено цепи: side показывает, лицом или ребром; hot раскалено
  function link(x, y, side, pl, hot, k = 1) { c.save(); c.translate(x, y); c.scale(k, k); x = y = 0; const p = new Path2D(); if (side) { p.moveTo(x - 1, y - 3); p.lineTo(x + 1, y + 3); } else p.ellipse(x, y, 2.3, 3.9, -0.3, 0, TAU); line(p, pl.ln, side ? 5 : 4.2); line(p, hot ? EMB : '#8c86a6', side ? 2.8 : 2.1); if (!hot) line(new Path2D(side ? `M${x + 0.4},${y - 2.4} L${x + 1.4},${y + 1}` : `M${x + 0.6},${y - 3.9} Q${x + 3},${y - 2} ${x + 2.4},${y + 1.4}`), '#ddd6f6', 0.9); else glow(x, y, 7, EMB, 0.7); c.restore(); }
  const KILT = {};
  for (const s in SETS) for (let t = 1; t <= 7; t++) { const id = s + ':' + t, q = SETS[s]; TP[id] = q.pl || matPal(t); HE[id] = q.head; FORE[id] = q.fore; UPARM[id] = q.up; SHIN[id] = q.shin; if (q.thigh) THIGH[id] = q.thigh; CUIR[id] = q.body; PAUL[id] = q.paul; KILT[id] = q; }
  for (const k in WEAR) { const id = 'wear:' + k, q = WEAR[k]; if (!G.WEAR[k]) continue; TP[id] = q.pl || matPal(G.WEAR[k].tier); for (const [to, v] of [[HE, q.head], [FORE, q.fore], [UPARM, q.up], [SHIN, q.shin], [THIGH, q.thigh], [CUIR, q.body], [PAUL, q.paul]]) if (v) to[id] = v; KILT[id] = q; }
  // Уровень вещи ног для пояса и босая стопа у бедных обмоток
  const legLvl = (v) => (WEAR[String(v).slice(5)] ? G.WEAR[v.slice(5)].tier : lvl(v)), legLow = (t) => (KILT[t] && KILT[t].low ? 1 : lvl(t));

  // Пояс, набедренник и птеруги; t уровень
  function waist(v, K, col) {
    const id = typeof v === 'string', kl = KILT[v], t = kl && kl.loin ? 1 : id ? 4 : v, L = S.dyn, sw = (i) => L.bx * 9 + sin(T / 420 + i * 0.6) * 0.8 + (K.lean || 0) * -4, gl = K.look && K.look.gl;
    // балтеус: широкий пояс, главный признак гладиатора
    const belt = (m, lt) => { form(P('M-24,-12 C-8,-5 12,-5 25,-13 L26,3 C12,10 -8,10 -24,4Z'), pal(lt), 2.4, 1.6); for (const [x, y] of [[-19, -5], [-11.5, -3], [18, -5]]) met(new Path2D(`M${x - 3.4},${y - 4.4} h6.8 v10 h-6.8Z`), m, 7, x, y, 1.1, () => dot(x, y + 0.6, 1.2, m.ln)); met(P('M-5,-9 L12,-9.6 L13,6 L4,8.6 L-5,6.4Z'), m, 11, 4, -2, 1.5, () => { if (v === 7) { dot(4, -1, 3.4, EMB); dot(4, -1, 1.5, HOT); } else line('M0,-4 a4.4,4.4 0 1,0 8.4,0 a4.4,4.4 0 1,0 -8.4,0', m.ln, 1.1); }); };
    if (t < 3) { // набедренная повязка с узлом
      const q = pal(col || (kl && kl.kilt) || { murm: '#a83a30', thraex: '#b06a2c', retiar: '#3f7f86', secutor: '#6b5a8a', hoplo: '#3f6f8f' }[gl] || (t ? '#a83a30' : '#c2a878')), s = sw(0); if (t === 2) for (let i = 0; i < 7; i++) { const x = -24 + i * 6.9; form(new Path2D(`M${x},0 L${x + 7},0 L${x + 7.4 + sw(i)},22 L${x + 3.6 + sw(i)},27 L${x - 0.4 + sw(i)},22Z`), pal('#7a4526'), 2, 1.1); }
      form(new Path2D(`M-21,-4 L22,-5 C24,6 26,14 25,${t === 2 ? 14 : 21} C14,${t === 2 ? 18 : 27} -12,${t === 2 ? 18 : 27} -24,${t === 2 ? 14 : 20} C-24,10 -23,3 -21,-4Z`), q, 5, 1.6, () => br(q.d, 1.8, [[-19, 0, -8, 12, 4, 8], [-21, 6, -8, 20, 4, 12], [22, 0, 14, 10, 6, 8], [24, 8, 14, 18, 6, 12]], 0.65)); form(new Path2D(`M-4,2 L13,1 L${15 + s},30 L${9 + s},27 L${5 + s},35 L${-1 + s},28 L${-6 + s},31Z`), q, 4, 1.5, () => br(q.d, 1.6, [[1, 4, 0, 18, -1 + s, 28], [8, 4, 9, 18, 9 + s, 28]], 0.7));
      belt(kl ? matPal(v) : t ? BRASS : metPal('#9a7a50', '#d8b98a', '#5c4424'), t === 2 ? '#54301a' : '#5d3a24'); return;
    }
    const m = matPal(v), l = pal(col || (kl && kl.kilt) || (v === 7 ? '#2a1a2e' : { hook: '#7a1b28', laurel: '#5a1a86', forge: '#3a2026', stove: '#3a2420', boar: '#5c3420', frost: '#31598f', cobra: '#1f4a3c', viper: '#2c5a3e', net: '#2f6f78' }[v] || (t === 4 ? '#8e2a26' : '#a3162a'))), n = 7;
    for (const row of [0, 1]) for (let i = 0; i < n - row; i++) {
      const x = -24 + row * 3.4 + i * 6.9, s = sw(i) + (i - 3) * 1.3, y = row ? 22 : 31, q = v === 7 ? new Path2D(`M${x},-2 L${x + 7},-2 L${x + 7.4 + s},${y - 7} L${x + 5 + s * 1.2},${y + 6 - (i % 2) * 7} L${x + 3 + s},${y - 2} L${x - 0.4 + s},${y + 2 + (i % 3) * 2}Z`) : new Path2D(`M${x},-2 L${x + 7},-2 L${x + 7.4 + s},${y - 3} L${x + 3.6 + s},${y + 1.5} L${x - 0.4 + s},${y - 3}Z`);
      form(q, l, 2, 1.1); if (v !== 7) rivets([[x + 3.5 + s * 0.8, y - 5], [x + 3.5 + s * 0.45, y - 13]], m, 1.2);
    }
    if (v === 7) form(new Path2D(`M-3,0 L14,0 L${16 + sw(2) * 1.6},38 L${9 + sw(2) * 1.8},30 L${5 + sw(2) * 1.6},44 L${-1 + sw(2) * 1.4},32Z`), pal('#7c1026'), 3, 1.4);
    belt(m, v === 7 ? '#1a1022' : '#4d2a18');
  }

  // Плащ: тяжёлая ткань с запаздыванием
  function cape(col, K, ragged = 0, fur = 0) {
    const pl = pal(col), L = S.dyn, a = K.T(K.N + 4, -73), b = K.T(K.X - 6, -76), BK = [], FT = [], n = 6, len = K.capeLen || 118;
    for (let i = 0; i <= n; i++) { const k = i / n, w = Math.pow(k, 1.4), fl = sin(T / 520 - k * 3.4) * k * 4; BK.push([a[0] - 7 - k * 26 * (1 - (K.lie || 0)) + (K.lie || 0) * k * 14 + L.bx * w * 58 + fl, a[1] + k * (len + 6) * (1 - Math.abs(L.bx) * 0.16) + L.by * w * 26]); FT.push([lerp(b[0], a[0] + 30, k) + L.bx * w * 40 + fl * 0.6, b[1] + k * len * (1 - Math.abs(L.bx) * 0.1) + L.by * w * 18]); }
    const e = BK[n], g = FT[n], hem = []; for (let i = 1; i < 10; i++) { const k = i / 10; hem.push([lerp(e[0], g[0], k) + sin(T / 520 + i) * 1.2, lerp(e[1], g[1], k) + (i % 2 ? 4 + ragged * (6 + (i * 5) % 9) : -2 - ragged * 9)]); }
    form(sm(BK.concat(hem, FT.slice().reverse())), pl, 9, 2, () => {
      for (const k of [0.2, 0.42, 0.62, 0.82]) { const q = BK.map((p, i) => [lerp(p[0], FT[i][0], k + 0.05 * sin(i * 1.3 + k * 9)), lerp(p[1], FT[i][1], k)]); br(pl.d, 5, [[q[0][0], q[0][1], q[3][0], q[3][1], q[n][0], q[n][1]]], 0.6); br(pl.l, 2.2, [[q[0][0] + lx * 5, q[0][1], q[3][0] + lx * 6, q[3][1], q[n][0] + lx * 7, q[n][1]]], 0.5); }
      line(sm(BK.slice(1).concat([hem[1]]), true), pl.l, 1.4, 0.35);
    });
    K.fur = fur;
  }
  function fur(pts, col, r = 11) { const l = []; pts.forEach(([x, y, a], i) => { l.push([x, y, a, r * 1.7, r, 0.3], [x + 2, y + 1, a + 0.5, r * 1.5, r * 0.9, -0.2]); }); locks(l, pal(col), 0.25, 1.3); }
  // ---------- Запекание ----------
  // Боец собирается как кукла: каждая часть (рука при данном сгибе, торс, голова…) один раз рисуется в полном
  // качестве в свой canvas вместе с контровым светом, в кадре остаются только drawImage.
  // Ключ: облик бойца | плотность | часть, вариант: сгиб или фаза + направление света (12 шагов).
  const KITS = {};
  const BANK = new Map(), LN = 8; let ID = '', PX = 1, budget = 0, spare = 0, total = 0, stamp = 0, WARM = false, FLASH = false; // FLASH: вспышка от удара
  const R = document.createElement('canvas'), rc = R.getContext('2d');
  // Реликвии на поясе: до шести, висят на шнурках по обе стороны от пряжки
  const HUNG = [[20, 13, 23], [-14, 12, 22], [10, 21, 21], [-24, 17, 20], [27, 24, 19], [-6, 25, 19]], hung = (f) => (f.relics || []).filter((k) => G.RELIC_ART && G.RELIC_ART.includes(k)).slice(0, 6);
  function charms(f) { hung(f).map((k, i) => [k, ...HUNG[i]]).reverse().forEach(([k, x, y, s]) => { line(`M${x * 0.92},-1 L${x},${y - s * 0.34}`, '#241211', 3); line(`M${x * 0.92},-1 L${x},${y - s * 0.34}`, '#b07a48', 1.3); c.save(); c.translate(x, y); G.drawRelic(c, k, s); c.restore(); }); }
  function bake(b, far, K, l, fn) {
    const k = document.createElement('canvas'), w = (k.width = Math.max(2, Math.ceil((b[2] - b[0]) * PX))), h = (k.height = Math.max(2, Math.ceil((b[3] - b[1]) * PX))), o = [c, lx, ly, T, S];
    c = k.getContext('2d'); c.setTransform(PX, 0, 0, PX, -b[0] * PX, -b[1] * PX); c.lineJoin = c.lineCap = 'round'; const a = (l * TAU) / LN; lx = cos(a); ly = sin(a); T = 0; S = { dyn: REST, K }; fn();
    if (far) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(42,27,61,.3)'; c.fillRect(0, 0, w, h); }
    // контровой свет: тёплая полоса чуть внутри контура со стороны источника, холодная с обратной
    if (R.width < w || R.height < h) { R.width = Math.max(R.width, w); R.height = Math.max(R.height, h); } c.setTransform(1, 0, 0, 1, 0, 0);
    if (!K.noRim) for (const [s, col, al, i, u] of [[-1, K.rimW || '#ffe9bd', 0.55, 1.5, 3], [1, K.rimC || '#8ea2ff', 0.45, 1.5, 3]]) { const X = lx * s * PX, Y = ly * s * PX; rc.globalCompositeOperation = 'source-over'; rc.clearRect(0, 0, w, h); rc.drawImage(k, X * i, Y * i); rc.globalCompositeOperation = 'destination-out'; rc.drawImage(k, X * u, Y * u); rc.globalCompositeOperation = 'source-in'; rc.fillStyle = col; rc.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-atop'; c.globalAlpha = al; c.drawImage(R, 0, 0, w, h, 0, 0, w, h); }
    [c, lx, ly, T, S] = o; total++; return { k, b };
  }
  // Нарисовать часть: v номер варианта, box рамка в локальных единицах. Если бюджет кадра исчерпан, берём ближайший готовый вариант.
  // spare: запас на случай, когда ближайший вариант заметно отличается (в разгар удара budget = 0)
  function spr(name, v, box, K, fn, far) {
    const l = ((Math.round((Math.atan2(ly, lx) / TAU) * LN) % LN) + LN) % LN, key = ID + name + (far ? 'f' : ''); let m = BANK.get(key); if (!m) BANK.set(key, (m = new Map())); m.used = stamp;
    let s = m.get(v * 16 + l);
    if (!s) {
      let best = 1e9; if (budget <= 0) for (const q of m.values()) { const d = Math.abs(q.l - l), e = Math.abs(q.v - v) * 1.5 + Math.min(d, LN - d); if (e < best) { best = e; s = q; } }
      if (budget > 0 || !m.size || (best > 1.5 && spare > 0)) { if (budget > 0) budget--; else spare--; s = bake(typeof box === 'function' ? box() : box, far, K, l, fn); s.v = v; s.l = l; m.set(v * 16 + l, s); }
    }
    if (!WARM) {
      const w = s.k.width / PX, h = s.k.height / PX; c.drawImage(s.k, s.b[0], s.b[1], w, h);
      if (FLASH) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.85; c.drawImage(s.k, s.b[0], s.b[1], w, h); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    }
    return s;
  }
  // Старые облики выгружаются, когда частей становится слишком много
  function sweep() { if (total < 1400) return; const a = [...BANK].sort((x, y) => x[1].used - y[1].used); for (const [k, m] of a) { if (total < 900 || m.used > stamp - 240) break; total -= m.size; BANK.delete(k); WARMED.clear(); } }

  const DYN = new WeakMap();
  // Пружина запаздывания: ткань и волосы догоняют тело. Состояние живёт рядом с объектом позы
  function dynamics(p, x, y, time, dir, sh) {
    let s = DYN.get(p); if (!s) DYN.set(p, (s = { t: time, x, y, sx: sh[0], sy: sh[1], bx: 0, by: 0, hx: 0, hy: 0, vb: 0, vy: 0, vh: 0, vk: 0 }));
    let dt = clamp(time - s.t, 0, 60); if (time < s.t || time - s.t > 400) { dt = 0; s.bx = s.by = s.hx = s.hy = s.vb = s.vy = s.vh = s.vk = 0; s.x = x; s.y = y; s.sx = sh[0]; s.sy = sh[1]; } s.t = time;
    if (dt > 0) {
      const vx = clamp((((x - s.x) * dir + (sh[0] - s.sx) * 0.8) / dt) * 1.5, -1.1, 1.1), vy = clamp(((y - s.y + (sh[1] - s.sy) * 0.8) / dt) * 1.3, -1, 1); s.x = x; s.y = y; s.sx = sh[0]; s.sy = sh[1];
      const sp = (v, pos, to, w, z, h) => { const a = v + (w * w * (to - pos) - 2 * z * w * v) * h; return [a, pos + a * h]; }; let left = dt;
      while (left > 0) { const h = Math.min(8, left); left -= h; [s.vb, s.bx] = sp(s.vb, s.bx, -vx, 0.0085, 0.42, h); [s.vy, s.by] = sp(s.vy, s.by, -vy, 0.009, 0.5, h); [s.vh, s.hx] = sp(s.vh, s.hx, -vx, 0.013, 0.36, h); [s.vk, s.hy] = sp(s.vk, s.hy, -vy, 0.013, 0.45, h); }
    } return s;
  }
  const REST = { bx: 0, by: 0, hx: 0, hy: 0 };
  // Сгиб колена к опоре: бедро и голень фиксированной длины, стопа в точке ft
  function knee(h, ft, l1, l2) { const dx = ft[0] - h[0], dy = ft[1] - h[1], d = clamp(hyp(dx, dy), 6, l1 + l2 - 0.4), a = Math.atan2(dx, dy), q = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)); return [h[0] + sin(a + q) * l1, h[1] + cos(a + q) * l1]; }
  // Рука к точке t: углы плеча и локтя, локоть всегда смотрит назад
  function reach(s, t, l1, l2) { const dx = t[0] - s[0], dy = t[1] - s[1], d = clamp(hyp(dx, dy), 8, l1 + l2 - 0.3), a = Math.atan2(dx, dy), u = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), v = Math.acos(clamp((l2 * l2 + d * d - l1 * l1) / (2 * l2 * d), -1, 1)); return [a - u, u + v]; }
  const ang = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);

  const WARMED = new Map();
  const STEP = 0.14, statics = new Set(Object.values(G.POSES));

  // Сорванная броня: шлем, кираса и маника уже лежат на песке. Чемпионы теряют только то, что не приросло к телу
  const LOST = { human: ['head', 'body', 'arms'] }, stripped = (f, form) => { const lose = LOST[form] || LOST.human, armor = Object.assign({}, f.armor), worn = Object.assign({}, f.worn); for (const k of lose) { armor[k] = 0; delete worn[k]; } return Object.assign({}, f, { armor, worn }); };
  G.loses = (f) => (KITS[f.look.form] ? [] : LOST.human).filter((k) => (f.worn && f.worn[k]) || f.armor[k]);
  // Вмятины и рубцы поверх уже нарисованной части: [x, y, угол, длина]; вмятина, если длина отрицательна
  const dents = (list, al = 1) => { c.save(); c.globalCompositeOperation = 'source-atop'; for (const [x, y, a, l] of list) fr(x, y, a, 1, 1, () => { if (l < 0) { fill(ell(0, 0, -l, -l * 0.72), '#170d1c', 0.42 * al); fill(ell(1.2, 1.4, -l * 0.7, -l * 0.46), '#fff2d0', 0.2 * al); line(`M${l},0 Q0,${-l * 0.95} ${-l},0`, '#fff2d0', 1.1, 0.6 * al); } else { fill(`M${-l},0 Q0,-3.4 ${l},0 Q0,2.6 ${-l},0Z`, '#170d1c', 0.85 * al); line(`M${-l * 0.8},2 Q0,3.8 ${l * 0.8},2`, '#fff2d0', 1, 0.6 * al); } }); c.restore(); };
  const HURT = { torso: [[-14, -56, 0.7, 13], [12, -48, -0.9, 10], [-4, -26, 0.3, -8], [14, -24, 0.9, 8], [-22, -36, -0.5, -6]], head: [[-6, -40, 0.8, 12], [14, -38, -0.6, -6], [-24, -18, 0.3, -5], [22, -14, 1.1, 9]], leg: [[2, 62, 0.8, 8], [-3, 78, -0.5, -4.5]], arm: [[2, 46, 0.7, 7], [-3, 22, -0.4, -4]], paul: [[-8, -14, 0.7, 10], [6, -6, -0.8, -5]] };
  const ell = (x, y, rx, ry) => { const q = new Path2D(); q.ellipse(x, y, rx, ry, 0, 0, TAU); return q; };

  G.drawFighter = (ctx, f, p, o = {}) => {
    const form0 = f.look.form, BD = KITS[form0] ? null : G.BODY[f.look.body], wreck = o.wreck || 0; if (wreck > 1 && !KITS[form0]) f = stripped(f, form0);
    const isStill = statics.has(p); if (BD && p.st) { p = Object.assign({}, p); for (const k in BD.st) p[k] += BD.st[k] * p.st; }
    const look = f.look, A = Object.assign({ head: 0, body: 0, arms: 0, legs: 0, shield: 0 }, f.armor, f.worn), kit = KITS[look.form] || {}, special = !!KITS[look.form], dir = o.dir || 1, sc = (look.scale || 1) * (o.scale || 1), cr = look.corrupt || 0;
    const str = f.stats && f.stats.str != null ? f.stats.str : 4, b = kit.b != null ? kit.b : clamp((1 - Math.exp(-str / 9)) * (BD ? BD.b[1] : 1) + (BD ? BD.b[0] : 0), 0, 1), bx = (o.breath || 0) * 1.5, wt = o.noWeapon ? null : f.weapon, live = o.time != null && !isStill;
    const c0 = c, l0 = lx, l1o = ly; c = ctx; T = o.time || 0; lx = 0.8 * dir; ly = -0.6; stamp++; budget = o.bake != null ? o.bake : live ? 2 : 1e9; spare = o.bake === 0 && !WARM ? 1 : 0; if (!(stamp % 60)) sweep();
    const mt = ctx.getTransform(); PX = clamp(Math.ceil(hyp(mt.a, mt.b) * (ctx.canvas.qk || 1) * sc * 4) / 4, 0.5, 3); // qk: части не печём заново, когда main.js снижает чёткость холста
    ID = [look.body, wreck, look.form, look.skin, look.hair, look.hairCol, look.beard, cr, look.patch, look.gl, look.fem, look.noHorn, look.cape, b.toFixed(2), A.head, A.body, A.arms, A.legs, wt ? 1 : 0, PX].join() + '|';
    // тело облика: tw скрутка плеч
    const body = (tw) => { const K = Object.assign({ b, tw, bx: 0, N: -(16.5 + 23 * b) + 8 * tw, X: 15.5 + 19 * b - 4 * tw, T: (x, y) => [x, y], ga: 0.52 + 1.02 * b, gl: 0.63 + 0.74 * b, hs: 0.6 * (BD ? BD.hs : 1), fat: BD ? BD.fat : 0, hy: -1.5, cr, A, f, look, lean: 0, lie: 0, mood: o.mood }, kit); if (kit.setup) kit.setup(K); K.fem = look.fem ? 1 : 0; K.pl = K.skin ? pal(K.skin) : skinPal(look); K.tp = (e) => torsoPath(K.b, tw, 0, e, K.fem, K.fat || 0); return K; };
    const K = body(p.tw || 0), K0 = body(0), pl = K.pl;
    // ноги
    let { nl, nk, fl, fk } = p, gn = p.gn == null ? 1 : p.gn, gf = p.gf == null ? 1 : p.gf, ln = p.ln, na = p.na, fa = p.fa;
    if (o.walk) { const w = o.walk, s = sin(w), q = cos(w); nl = s * 0.72 + 0.06; fl = -s * 0.72 + 0.06; nk = Math.max(0, q) * 1.05 + 0.12; fk = Math.max(0, -q) * 1.05 + 0.12; gn = gf = 0; ln += 0.08 + Math.abs(s) * 0.04; na -= s * 0.32; fa += s * 0.4; }
    const L1 = 50, L2 = 48, hN = [-9, 0], hF = [9, 0]; let nK = J(hN, nl, L1), nF = J(nK, nl - nk, L2), fK = J(hF, fl, L1), fF = J(fK, fl - fk, L2); let gy = Math.max(nF[1], fF[1]);
    // опорная ступня не дальше длины ноги: в широкой стойке опускаем таз, а не отрываем стопу
    for (const [q, h, g] of [[nF, hN, gn], [fF, hF, gf]]) gy = lerp(gy, Math.min(gy, Math.sqrt(Math.max(400, (L1 + L2 - 1) ** 2 - (q[0] - h[0]) ** 2))), g);
    nF[1] = Math.min(nF[1], gy); fF[1] = Math.min(fF[1], gy); const nA = nF[1] < gy - 1 ? 1 - gn : 0, fA = fF[1] < gy - 1 ? 1 - gf : 0;
    nF = [nF[0], lerp(nF[1], gy, gn)]; fF = [fF[0], lerp(fF[1], gy, gf)]; nK = knee(hN, nF, L1, L2); fK = knee(hF, fF, L1, L2);
    const hip = -gy - 9.5, cs = cos(ln), sn = sin(ln), Tt = (x, y) => [x * cs - y * sn, x * sn + y * cs], hx = p.hx || 0, rot = p.rot || 0, lie = Math.abs(rot) / H, claws = cr > 0.55 ? (cr - 0.4) * 1.4 : 0;
    const nS = Tt(K.N + 5, -67 - bx), fS = Tt(K.X - 5, -68 - bx), ua = K.ua || 36, la = K.la || 34, two = G.twoHand(wt); let ne = p.ne, fe = p.fe, op = p.op == null ? 0.3 : p.op, wr = H - (na + ne + p.nw);
    if (two) { // большое оружие: обе руки тянутся к рукояти, щита нет
      wr = p.ga; const h = [p.gx, p.gy - bx]; [na, ne] = reach(nS, h, ua, la); const n = J(J(nS, na, ua), na + ne, la), r = reach(fS, [n[0] + cos(wr) * two, n[1] + sin(wr) * two], ua, la); fa = lerp(fa, r[0], p.g2); fe = lerp(fe, r[1], p.g2); op *= 1 - p.g2;
    }
    const nE = J(nS, na, ua), nH = J(nE, na + ne, la), fE = J(fS, fa, ua), fH = J(fE, fa + fe, la);
    const D = live ? dynamics(p, o.x || 0, p.y || 0, T, dir, nS) : REST; S = { dyn: D, K };

    // --- части ---
    const armS = (far, bend, oq) => {
      const v = Math.round(bend / STEP), a2 = v * STEP, el = [0, ua], ha = [sin(a2) * la, ua + cos(a2) * la], g = K.ga, mg = (kit.mg || 7) + 13 * g + ((KILT[A.arms] && KILT[A.arms].ax) || 0), hd = far ? 27 : 8;
      return spr('arm' + (far ? oq : ''), v, () => [Math.min(0, ha[0] - hd * 0.6) - mg, -mg - 4, Math.max(0, ha[0] + hd * Math.max(0, sin(a2))) + mg, Math.max(ua, ha[1] + hd * Math.max(0, cos(a2))) + mg], K0, () => { armPart(K0, { sh: [0, 0], el, ha, a1: 0, a2, far, g, op: oq * 0.25 }); if (wreck === 1 && A.arms) dents(HURT.arm.slice(1)); }, far);
    };
    const legS = (far, bend) => { const v = Math.round(bend / STEP), a2 = -v * STEP, k = [0, L1], ft = [sin(a2) * L2, L1 + cos(a2) * L2], g = K.gl, mg = (kit.mg ? 4 : 6) + 15 * g; return spr('leg', v, () => [Math.min(0, ft[0]) - mg, -mg - 2, mg, Math.max(L1, ft[1]) + mg * 0.6], K0, () => { legPart(K0, { h: [0, 0], k, ft, a1: 0, a2, far, g }); if (wreck && A.legs) bone([0, 0], 0, 1, () => dents(HURT.leg.map(([x, y, a, l]) => [x + sin(a2) * (y - L1), L1 + cos(a2) * (y - L1), a, l]))); }, far); };
    // спрайт поворачивается так, чтобы конец конечности точно попал в запястье или щиколотку
    const place = (q, end, a1, sprA2, u, l, fn) => { const e = Math.atan2(sin(sprA2) * l, u + cos(sprA2) * l), t = ang(q, end); fr(q[0], q[1], -(t - e), 1, 1, fn); };
    const arm = (far) => { const q = far ? fS : nS, h = far ? fH : nH, a1 = far ? fa : na, bd = far ? fe : ne; place(q, h, a1, Math.round(bd / STEP) * STEP, ua, la, () => armS(far, bd, far ? Math.round(clamp(op, 0, 1) * 4) : 0)); const pr = special ? ln * 0.65 - a1 * 0.15 : ln * 0.8 + clamp(a1, -1, 2.6) * -0.22; if (kit.paul || lvl(A.body) >= 2 || A.arms === 'net' || cr > 0.68) fr(q[0], q[1] - 1 + (wreck === 1 ? 2.5 : 0), pr + (wreck === 1 ? (far ? 0.12 : -0.26) : 0), 1, 1, () => spr('paul', 0, kit.pbox || (far ? [-26, -46, 40, 32] : [-44, -50, 28, 32]), K0, () => { if (kit.paul) kit.paul(K0, far); else paulPart(K0, far); if (wreck === 1) dents(HURT.paul); }, far)); };
    const over = kit.foot ? kit.footOver : legLow(A.legs) >= 2;
    const leg = (far) => {
      const h = far ? hF : hN, k = far ? fK : nK, ft = far ? fF : nF, air = far ? fA : nA, a1 = ang(h, k), a2 = ang(k, ft), ra = air ? clamp(-a2 * 0.8, -1.5, 0.7) : 0;
      const foo = () => { if (!(kit.noFoot && kit.noFoot(far))) fr(ft[0], ft[1], ra, 1, 1, () => { c.transform(1, 0, clamp(Math.tan(clamp(a2 + ra, -1, 1)) * 0.8, -0.8, 0.8), 1, 0, 0); spr('foot', 0, kit.fbox || (KILT[A.legs] && KILT[A.legs].ay ? [-24 - KILT[A.legs].ay, -15 - KILT[A.legs].ay, 42, 15] : [-24, -15, 38, 15]), K0, () => (kit.foot ? kit.foot(K0, far) : footPart(K0)), far); }); };
      if (!over) foo(); place(h, ft, a1, -Math.round((a1 - a2) / STEP) * STEP, L1, L2, () => legS(far, a1 - a2)); if (over) foo();
    };
    // --- сборка ---
    // фильтр яркости на каждой части стоил бы сотни миллисекунд, поэтому вспышку даёт сложение цвета
    ctx.save(); FLASH = !!ctx.filter && ctx.filter !== 'none'; if (FLASH) ctx.filter = 'none'; ctx.translate(o.x || 0, o.y || 0); const tu = p.sp ? cos(p.sp) : 1, li = Math.min(1, Math.abs(p.rot || 0) / H), gx = BD ? lerp(BD.sx, BD.sy, li) : 1, gyy = BD ? lerp(BD.sy, BD.sx, li) : 1; ctx.scale(sc * dir * gx * (Math.abs(tu) < 0.2 ? 0.2 * (Math.sign(tu) || 1) : tu), sc * gyy);
    if (!o.noShadow) { const s = 1 - clamp(-(p.y || 0) / 260, 0, 0.5); ctx.fillStyle = '#1c1030'; for (const [a, k] of [[0.2, 1.18], [0.3, 0.9]]) { ctx.globalAlpha = a * s; ctx.beginPath(); ctx.ellipse(hx + rot * 58 - dir * 5, 3, (52 + Math.abs(nF[0] - fF[0]) * 0.22 + lie * 48 + (kit.shadow || 0)) * k * s, 11 * k, 0, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1; }
    // rot поворачивает и свет: лёжа боец освещён с той же стороны экрана
    fr(hx, (p.y || 0) - lie * 24, rot, 1, 1, () => fr(0, hip, 0, 1, 1, () => {
      const V = { T: Tt, D, ln, lie, K, K0, sway: (n, y, k, fn, i = 0) => { const sh = clamp(D.bx * k + sin(T / 460 + i) * 0.02, -0.9, 0.9); c.save(); c.translate(0, y); c.transform(1, 0, -0 + sh, 1, 0, 0); c.translate(0, -y); fn(); c.restore(); } };
      if (kit.back) kit.back(V); if (!special && cr > 0.9) tailPart(V, null, 1, 11);
      const cp = K.cape !== undefined ? K.cape : look.cape || (KILT[A.body] && KILT[A.body].cape) || (A.body === 6 || A.body === 'laurel' ? '#a3162a' : A.body === 7 ? '#4a1230' : null);
      if (cp) { const a = Tt(K.N + 4, -73), ph = Math.floor(((T / 520 / TAU) % 1) * 20), Ln = (K.capeLen || 118) + 14; c.save(); c.translate(a[0], a[1]); c.transform(1 - lie * 0.7, 0, clamp(D.bx * 0.52, -1, 1), 1 - Math.abs(D.bx) * 0.12 + D.by * 0.1, 0, 0); c.translate(-(K0.N + 4), 73); spr('cape', ph, [K0.N - 44, -84, K0.X + 6, -73 + Ln + 12], K0, () => { T = (ph / 20) * TAU * 520; cape(cp, K0, (KILT[A.body] && KILT[A.body].rag) || (A.body === 7 || cr > 0.7 ? 1 : 0)); }); c.restore(); }
      arm(true); if (kit.farFx) kit.farFx(V, fH, fa + fe, op); leg(true); leg(false);
      const tq = Math.round((p.tw || 0) * 5);
      fr(0, 0, ln, 1, 1 + bx / 67, () => { spr('torso', tq, kit.tbox || [K0.N - 20, -97, K0.X + 20, 30], K0, () => { torsoPart(body(tq / 5)); if (wreck && (A.body || special)) dents(HURT.torso); }); if (kit.live) kit.live(K); else if (A.body === 7) glow(7.4, -61.6, 22, EMB, 0.35 * pulse()); });
      fr(0, 0, kit.waist ? 0 : ln * 0.35, 1, 1, () => V.sway('w', 0, 0.3, () => spr('waist' + (kit.waist ? '' : hung(f)), 0, kit.wbox || [-36, -18, 42, 50], K0, () => { if (kit.waist) return kit.waist(K0); waist(typeof A.body === 'string' ? A.body : typeof A.legs === 'string' && !A.legs.startsWith('wear:') && A.body < 5 ? A.legs : Math.max(A.body, legLvl(A.legs)), K0); charms(f); })));
      const mesh = typeof A.shield === 'string' && A.shield.startsWith('retiar') ? A.shield : look.gl === 'retiar' ? 4 : 0;
      if (two) ; else if (mesh && !K.noShield) fr(fH[0], fH[1], D.bx * 0.5 + sin(T / 520) * 0.03, 1, 1, () => spr('net' + mesh, 0, [-34, -12, 34, 92], K0, () => net(matPal(mesh)))); else if (A.shield && !K.noShield) fr(fH[0] + 3, fH[1], ln * 0.5, 1, 1, () => { G.drawShield(c, A.shield, T); if (wreck) for (const [x, y, a, l] of [[-9, -10, 0.8, 13], [8, 9, -0.7, 10], [2, -20, 0.1, 7]]) fr(x, y, a, 1, 1, () => { line(`M${-l},0 L${-l * 0.3},-2 L${l * 0.2},2 L${l},0`, '#170d1c', 2.6); line(`M${-l},2 L${l * 0.2},4 L${l},2`, '#fff2d0', 0.9, 0.5); }); });
      const nk0 = Tt(5, -78 - bx), hr = ln * 0.4 + p.hd, hp = [nk0[0] + sin(hr + ln * 0.4) * (25 + K.hy) + 2, nk0[1] - cos(hr) * (25 + K.hy)];
      if (!K.noNeck) fr(nk0[0], nk0[1], -ang(hp, nk0), 1, 1, () => spr('neck', 0, [-24, -24, 24, 12], { ...K0, noRim: 1 }, () => neckPart(K0)));
      if (kit.collar) fr(nk0[0], nk0[1], ln, 1, 1, () => spr('collar', 0, [-42, -42, 38, 28], K0, () => kit.collar(K0, [0, 0])));
      const sd = seedOf(look), shut = !o.mood && sin(T / 900 + sd) > 0.988, md = shut ? 'shut' : o.mood || '';
      fr(hp[0], hp[1], hr, K.hs, K.hs, () => {
        const hb = kit.hair || hairPart; if (hb) { c.save(); c.translate(0, -20); c.transform(1, 0, clamp(D.hx * 0.45 + sin(T / 430) * 0.025, -1, 1), 1 + D.hy * 0.12, 0, 0); c.translate(0, 20); spr('hair', 0, kit.hairBox || [-88, -104, 62, 72], K0, () => hb(f, K0)); c.restore(); }
        const ph = kit.phases ? Math.floor(T / 75) % kit.phases : 0; spr('head' + md, ph, kit.hbox || (A.head || cr > 0.35 ? [-66, -120, 72, 74] : [-64, -92, 50, 74]), K0, () => { T = ph * 75; SHUT = shut; const m = shut ? null : o.mood; kit.head ? kit.head(f, m, K0) : headHuman(f, m, true, K0.pl); SHUT = false; if (wreck && (special || helmOf(f))) dents(HURT.head); });
      });
      if (wt) { fr(nH[0], nH[1], wr, 1, 1, () => G.drawWeapon(c, wt, T)); fr(nH[0], nH[1], wr, 1, 1, () => spr('fist', 0, [-20, -20, 22, 24], K0, () => fistPart(K0))); if (two && p.g2 > 0.85) fr(fH[0], fH[1], wr, 1, 1, () => spr('fist', 0, [-20, -20, 22, 24], K0, () => fistPart(K0), true)); }
      else bone([nH[0] - sin(na + ne) * 3, nH[1] - cos(na + ne) * 3], na + ne, 1, () => spr('open', 0, [-8, -20, 36, 20], K0, () => { const g = gloves(K0); hand(g.pl, 0.2, g.gl, g.cl); }));
      arm(false);
      if (kit.front) kit.front(V, { fH, fa: fa + fe, op }); else if (cr > 0.75) embers(cr);
    }));
    ctx.restore(); FLASH = false; c = c0; lx = l0; ly = l1o; S = null;
  };
  let SHUT = false;
  // Слетевшая вещь отдельно от бойца: холст 176 на 176, центр вещи в центре
  G.gearSprite = (f, slot) => {
    const A = Object.assign({}, f.armor, f.worn), t = A[slot], k = document.createElement('canvas'), z = 2; k.width = k.height = 176 * z; const o = [c, lx, ly, T, S, PX], x = k.getContext('2d'), pl = matPal(t);
    c = x; lx = 0.8; ly = -0.6; T = 0; PX = z; x.scale(z, z); x.translate(88, 88); x.lineJoin = x.lineCap = 'round'; S = { dyn: REST, K: { pl: skinPal(f.look) } };
    try {
      if (slot === 'head') { const h = helmOf(f); x.scale(0.6, 0.6); x.translate(0, 16); if (h) { if (h.back) h.back(h.pl); fill(P('M-30,4 C-20,-20 20,-26 38,-16 L34,22 C20,32 -16,34 -28,22Z'), '#1a0f1e'); h.draw(h.pl, 0); dents(HURT.head); } }
      else if (slot === 'body') { const b = 0.6, K = { b, tw: 0, bx: 0, N: -(16.5 + 23 * b), X: 15.5 + 19 * b, T: (a, d) => [a, d], ga: 1, gl: 1, cr: 0, A, f, look: f.look, lean: 0, lie: 0, fem: f.look.fem ? 1 : 0 }; K.pl = skinPal(f.look); K.tp = (e) => torsoPath(b, 0, 0, e, K.fem); x.translate(0, 36); fill(K.tp(0), '#1a0f1e'); CUIR[t](pl, K); dents(HURT.torso); }
      else { x.translate(0, -8); if (UPARM[t]) fr(-14, -8, 0.5, 1, 1, () => UPARM[t](pl, false)); if (FORE[t]) FORE[t](pl, false); }
    } catch (e) { console.error(e); return null; } finally { [c, lx, ly, T, S, PX] = o; }
    return k;
  };
  // Прогрев: проигрываем все движения боя на невидимом холсте и печём недостающие части до того, как они понадобятся.
  // Состав движений повторяет playEv из main.js. Вызов печёт не больше n частей и возвращает true, когда всё готово.
  const MOVES = [
    ['quick', 'yell'], ['normal', 'yell'], [[[80, 'hit'], [170, 'hit']], 'hurt'], [null, null, 1], [null, null, -1],
    ['power', 'yell'], ['ult', 'yell'], [[[180, 'windKick'], [80, 'kick'], [140, 'kick']], 'yell'], [[], null, 0, 'guard'], [[[80, 'hit'], [200, 'hit']], 'hurt', 0, 'guard'],
    [[[200, 'castUp'], [120, 'cast'], [260, 'cast']]], ['jump', 'yell'], [[[200, 'taunt'], [700, 'taunt']], 'yell'], [[[250, 'rest'], [450, 'rest']]], [[[200, 'drink'], [350, 'drink']]], [[[100, 'stun'], [500, 'stun']], null, 0, 'stun'],
    [[[120, 'hit'], [380, 'ko']], 'hurt', 0, 'ko'], [[], 'win', 0, 'win'],
  ];
  G.warmFighter = (ctx, f, o, n = 1) => {
    const m = ctx.getTransform(), id = JSON.stringify([f.look, f.armor, f.worn, f.weapon, f.relics, f.stats && f.stats.str, o.dir, o.scale, o.wreck, m.a * (ctx.canvas.qk || 1)]); let w = WARMED.get(id);
    if (!w) { if (WARMED.size > 24) WARMED.clear(); WARMED.set(id, (w = { i: 0, t: 0, time: 0, rig: null })); }
    const from = total, t0 = performance.now(); WARM = true;
    try {
      while (w.i < MOVES.length && total - from < n && performance.now() - t0 < 3) {
        const [k0, mood, walk, base] = MOVES[w.i], keys = typeof k0 === 'string' ? (k0 === 'jump' ? [[170, 'jump'], [230, 'jump']] : []).concat(G.strike(f.weapon && f.weapon.type, k0).keys) : k0; if (!w.rig) { w.rig = new G.Rig(); if (keys) w.rig.play(keys, base); w.t = 0; w.walk = 0; w.dt = 0; }
        if (w.dt >= 0) { w.rig.update(w.dt, w.time); w.t += w.dt; w.time += w.dt; if (walk) w.walk += 0.21 * walk; }
        const had = total; G.drawFighter(ctx, f, w.rig.p, { x: 0, y: 0, dir: o.dir, scale: o.scale, time: w.time, breath: 0, mood, wreck: o.wreck, walk: walk ? w.walk || 0.01 : 0, bake: n - (total - from) });
        w.dt = total > had ? 0 : 16; // пока часть печётся, движение стоит на месте
        if (total === had && w.t > (walk ? 520 : (keys || []).reduce((a, k) => a + k[0], 0) + 420)) { w.i++; w.rig = null; }
      }
    } finally { WARM = false; }
    return w.i >= MOVES.length;
  };

  // ---------- Части обычного бойца ----------
  const gloves = (K) => { const t = K.A.arms, cr = K.cr; return { pl: charPal(K.pl, cr), gl: KILT[t] && KILT[t].glove ? pal(KILT[t].glove) : t === 7 ? pal('#3a2f4d') : t === 'frost' ? pal('#4a6f9c') : null, cl: t === 7 ? 1 : cr > 0.55 ? (cr - 0.4) * 1.4 : 0 }; };
  function fistPart(K) { const q = K.fist; if (q) { const h = q.s || 1; c.scale(h, h); fist(q.pl ? q.pl(K) : K.pl, 1, q.glove || null, q.claws || 0); } else { const g = gloves(K); fist(g.pl, 1, g.gl, g.cl); } }
  // Срез контура на конце конечности, чтобы стопа и кисть переходили в неё без шва
  const cut = (q, a, d) => bone(q, a, 1, () => c.clearRect(d, -30, 60, 60));
  function armPart(K, s) {
    const { sh, el, ha, a1, a2, far, g } = s, pl = K.pl, cr = K.cr, t = K.A.arms; s.path = limbPath(sh, el, ha, a1, a2, ARM_U, ARM_L, g); if (K.arm && K.arm(K, s)) return;
    form(s.path, pl, 4.4 * g, 1.8, () => { armMuscle(pl, sh, el, ha, a1, a2, g, K.b); char(el, ha, cr); if (K.tex) K.tex(K, s); }); if (cr > 0.1) armVeins(sh, el, ha, a1, a2, g, cr); if (cr > 0.6) bone(el, a2, g, () => horn(-3, 5, 2.6, 8 + cr * 12, 8, 0.5, pal('#3a2530'), 3));
    if (!far) cut(ha, a2, -4); if (UPARM[t]) bone(sh, a1, g, () => UPARM[t](matPal(t), far)); if (far) { const q = gloves(K); bone([ha[0] - sin(a2) * 3, ha[1] - cos(a2) * 3], a2, 0.92 + g * 0.1, () => hand(q.pl, s.op, q.gl, q.cl)); } if (FORE[t]) bone(el, a2, g, () => FORE[t](matPal(t), far));
  }
  function paulPart(K, far) { const t = K.A.body, g = K.ga, cr = K.cr, q = 0.82 + g * 0.2; if (PAUL[t]) fr(0, 0, 0, (far ? -0.92 : 1.06) * q, q, () => PAUL[t](matPal(t), !far)); if (K.A.arms === 'net' && !(KILT[t] && KILT[t].loin)) galerus(far); if (cr > 0.68 && t !== 7) fr(0, 0, 0, far ? -1 : 1, 1, () => { const h = pal('#3a2530'); horn(-7, -10, -2.2, 12 + cr * 12, 10, 0.6, h, 3); if (!far) horn(3, -13, -1.65, 8 + cr * 9, 8, 0.3, h, 2); }); }
  // Сеть ретиария свисает из дальней руки, по краю свинцовые грузила
  function net(pl) {
    const q = P('M-3,-4 C-12,10 -30,40 -31,68 C-14,84 12,86 31,70 C27,42 12,12 3,-4Z'), r = pal('#cdb98a'), g = new Path2D(), at = (n, u) => { const y = n / 6; return [u * (3 + 29 * Math.pow(y, 0.8)), -4 + y * (85 - u * u * 12)]; };
    for (let n = 0; n < 6; n++) for (let k = -4; k <= 4; k++) for (const e of [-1, 1]) { const u = (k + (n % 2 ? 0.5 : 0)) / 4, w = u + e / 8; if (Math.abs(u) > 1 || Math.abs(w) > 1.01) continue; g.moveTo(...at(n, u)); g.lineTo(...at(n + 1, w)); }
    c.save(); c.clip(q); fill(q, '#1c1220', 0.2); line(g, r.ln, 3); line(g, r.m, 1.5); c.restore(); line('M-31,68 C-14,84 12,86 31,70', r.ln, 5); line('M-31,68 C-14,84 12,86 31,70', r.m, 2.8); rivets([[-28, 71], [-18, 78], [-6, 82], [7, 82], [19, 78], [28, 72]], pl, 3); form(P('M-7,-7 h14 v9 h-14Z'), pal('#7a4526'), 1.6, 1.2);
  }
  // Галер ретиария: высокий щиток над плечом
  function galerus(far, pl = SEA) { if (!far) return; fr(0, 0, 0, 1, 1, () => met(P('M-15,12 C-20,-6 -14,-26 -2,-36 C10,-40 24,-34 28,-24 C20,-22 18,-10 17,12 C6,6 -6,6 -15,12Z'), pl, 24, 4, -14, 1.8, () => { if (pl === SEA) patina(18, -18, -38, 44, 48); line('M4,-28 v26 M-3,-22 L4,-28 L11,-22 M-3,-28 L-3,-20 M11,-28 L11,-20', pl.s, 2.2); line('M-11,8 C-14,-6 -10,-22 0,-30 C8,-34 18,-30 22,-24', pl.hi, 1); })); }
  function legPart(K, s) {
    const { h, k, ft, a1, a2, far, g } = s, pl = K.pl, cr = K.cr, t = K.A.legs; s.path = limbPath(h, k, ft, a1, a2, LEG_U, LEG_L, g); if (K.leg && K.leg(K, s)) return;
    form(s.path, pl, 5 * g, 1.8, () => { legMuscle(pl, h, k, ft, a1, a2, g, K.b); char(k, ft, cr); if (K.tex) K.tex(K, s); }); if (cr > 0.25) bone(k, a2, g, () => veins(P('M4,-4 C10,0 14,-3 20,4 C26,6 30,0 38,2 M20,4 C22,9 28,9 32,8'), cr, 0.9)); if (legLow(t) < 2) cut(ft, a2, 2.5);
    if (THIGH[t]) bone(h, a1, g, () => THIGH[t](matPal(t))); if (SHIN[t]) bone(k, a2, g, () => SHIN[t](matPal(t)));
  }
  function footPart(K) { if (K.footK) c.scale(K.footK, 1); const t = KILT[K.A.legs] && KILT[K.A.legs].low ? 1 : K.A.legs; if (lvl(t) < 2) { ink(P(FOOT), K.pl, 1.6); foot(charPal(K.pl, K.cr), t, K.cr); c.clearRect(-20, -20, 40, 15.5); if (t === 1) footTop(K.pl, 1, 0); } else if (KILT[t] && KILT[t].foot) KILT[t].foot(matPal(t)); else foot(K.pl, t, K.cr); }
  function torsoPart(K) {
    const { pl, cr, A } = K, sd = seedOf(K.look); if (K.torso) { K.torso(K); return; }
    const tp = K.tp(0); if (K.skinT) K.skinT(K); else form(tp, pl, 7, 1.9, () => { muscles(pl, K); if (cr < 0.6) scars(pl, sd); specks(14, sd, -30, -80, 60, 84, pl.d, 0.25, 0.8); if (cr > 0.1) bodyVeins(cr); });
    if (A.body) CUIR[A.body](matPal(A.body), K); else if (K.look.fem) strophium(K); else form(P(`M${K.N + 6},-73 L${K.N + 14},-77 L20,-12 L15,-4Z`), pal('#6b3f24'), 1.6, 1.3, () => line(`M${K.N + 12},-74 L18,-9`, '#c9a06a', 0.8, 0.7));
    if (cr > 0.45 && !K.skinT && A.body && A.body !== 7 && A.body !== 'laurel' && A.body !== 'forge') crack('M-20,-54 L-13,-48 L-15,-40 L-8,-34 M22,-52 L17,-46 L20,-38 M-14,-18 L-7,-14 L-9,-6', cr * 1.1); if (cr > 0.35 && !K.skinT && A.body && A.body !== 7 && A.body !== 'laurel' && A.body !== 'forge') veins(P('M-10,-80 C-14,-70 -20,-68 -22,-58 M14,-80 C16,-72 20,-70 22,-62'), cr, 1.2);
  }
  function neckPart(K) {
    const pl = K.pl, w = 6.5 + 7.5 * K.b, h = -(25 + K.hy) + 5, cr = K.cr; line(new Path2D(`M${-w - 1},-1 L${-w + 1},-6 L${-w + 1},${h} M${w - 1},${h} L${w - 1},-5 L${w + 1},-1`), pl.ln, 3.4);
    const q = sm([[-w - 4, 3], [-w + 1, -6], [-w + 1, h], [w - 1, h], [w - 1, -5], [w + 3, 3], [0, 7]]); form(q, pl, 3, 0, () => { fill(q, pl.s, 0.4); br(pl.ln, 1.1, [[-w + 2, -10, -5, -4, 0, 5], [w - 3, -12, 6, -3, 3, 5]], 0.75); if (cr > 0.1) veins(P('M-6,6 q-4,-7 1,-14 M5,5 q4,-6 0,-13'), cr); }); c.clearRect(-30, h - 6, 60, 5);
  }
  function hairPart(f) { const k = f.look, h = helmOf(f); HAIR.back(k, pal(k.hairCol || '#3b2418'), h && !h.hair); if (h && h.back) h.back(h.pl); }
  // Нагрудная повязка гладиаторш
  function strophium(K) { const q = pal('#a83a30'), { N, X } = K; form(sm([[N + 3, -64], [-8, -67], [6, -64], [20, -67], [X + 1, -64], [X + 3, -52], [19, -42], [4, -44], [-14, -42], [N - 1, -52]]), q, 4, 1.6, () => { br(q.d, 1.6, [[N, -58, -8, -46, 8, -54], [N + 2, -50, -4, -40, 14, -48], [X, -60, 16, -50, 6, -56]], 0.7); }); line('M-14,-65 L-8,-80 M20,-66 L14,-80', q.ln, 4.6); line('M-14,-65 L-8,-80 M20,-66 L14,-80', q.m, 2.8); }
  const tailPart = (V, col, len, w) => fr(0, 0, sin(T / 600) * 0.06 + V.D.bx * 0.2, 1 - V.lie * 0.9, 1, () => spr('tail', 0, [-112 * len, -26, 16, 92 * len], V.K0, () => tail(V.K0.pl, V.K0, col, len, w)));

  // Порча обугливает предплечья и голени от пальцев вверх
  const charPal = (pl, cr) => (cr > 0.55 ? pal(mx(pl.m, '#2a1822', (cr - 0.5) * 1.7)) : pl);
  function char(a, b, cr) { if (cr <= 0.55) return; const g = c.createLinearGradient(a[0], a[1], b[0], b[1]), k = clamp((cr - 0.5) * 1.7, 0, 0.85); g.addColorStop(0, 'rgba(42,24,34,0)'); g.addColorStop(0.75, `rgba(42,24,34,${k})`); c.fillStyle = g; c.fillRect(-300, -300, 600, 600); }
  function armMuscle(pl, sh, el, ha, a1, a2, g, b) {
    const m = 0.45 + 0.55 * b; bone(sh, a1, g, () => { fill('M-6,-9 C4,-13 12,-10 14,-4 C10,-2 0,0 -8,-1Z', pl.l, 0.4 * m); br(pl.ln, 1.2 * m, [[14, -9, 11, -1, 1, 5], [16, -4, 24, 1, 32, -2]], 0.65); fill('M14,2 C22,0 30,2 34,4 L32,10 L12,11Z', pl.s, 0.45); br(pl.l, 2.2 * m, [[17, -7, 23, -9, 29, -6]], 0.55); });
    bone(el, a2, g, () => { br(pl.ln, 1 * m, [[2, -4, 10, -1, 22, -2], [5, 5, 13, 3, 24, 3]], 0.55); br(pl.l, 2 * m, [[5, -5, 12, -7, 20, -4]], 0.55); br(pl.ln, 0.8, [[-3, 4, 0, 6, 3, 5]], 0.6); });
  }
  function legMuscle(pl, h, k, ft, a1, a2, g, b) {
    const m = 0.45 + 0.55 * b; bone(h, a1, g, () => { fill('M12,2 C24,0 36,2 46,3 L46,12 L8,17Z', pl.s, 0.45); br(pl.ln, 1.1 * m, [[14, -4, 28, 1, 42, -1], [28, -12, 38, -10, 43, -4], [26, 6, 36, 5, 44, 5]], 0.55); br(pl.l, 2.6 * m, [[14, -9, 26, -10, 37, -7]], 0.5); });
    bone(k, a2, g, () => { br(pl.ln, 1.1, [[-5, -7, 1, -2, 6, -7], [-5, -1, 1, 2, 7, -2]], 0.6); br(pl.l, 1.4, [[-3, -6, 0, -8, 4, -6]], 0.5); br(pl.ln, 1.1 * m, [[8, 3, 18, 1, 27, 6], [10, -4, 24, -3, 42, -2]], 0.5); br(pl.l, 2 * m, [[9, 6, 16, 8, 23, 6]], 0.45); });
  }
  function armVeins(sh, el, ha, a1, a2, g, cr) { bone(sh, a1, g, () => veins(P('M2,-6 C8,-2 10,-6 17,-2 C22,1 26,-4 33,-3 M10,-5 C12,2 18,4 22,3'), cr, 0.9)); bone(el, a2, g, () => veins(P('M0,-3 C6,0 9,-4 15,-1 C20,2 24,-2 31,0 M9,-3 C12,4 18,5 22,3'), cr, 0.9)); }
  const bodyVeins = (cr) => { veins(P('M-10,-80 C-14,-72 -8,-66 -14,-60 C-20,-54 -14,-48 -20,-42 M-14,-60 C-6,-56 -4,-50 2,-52 M14,-80 C18,-72 12,-66 18,-60 C24,-54 20,-48 24,-42 M-16,-22 C-10,-20 -10,-12 -4,-8 M18,-20 C12,-18 14,-10 9,-6'), cr, 1.1); if (cr > 0.7) { crack('M7,-60 L3,-53 L9,-46 L4,-38 M3,-53 L-4,-50 M9,-46 L15,-44', cr * 1.5); glow(6, -50, 26, EMB, (cr - 0.5) * 0.9 * pulse()); } };
  function tail(pl, K, col, len = 1, w = 11) { const s = sin(T / 600) * 9 + S.dyn.bx * 22, tip = K.look.form !== 'serpent', fold = 1 - (K.lie || 0) * 0.9, A = [], B = [], n = 9; for (let i = 0; i <= n; i++) { const k = i / n, x = (-8 - 74 * k * len + s * k * k) * fold, y = 2 + 66 * k * len * (1.35 - k * 0.72) - 34 * k * k * k * len, r = w * (1 - k * 0.8); A.push([x - r * 0.35, y - r * 0.8]); B.unshift([x + r * 0.35, y + r * 0.8]); if (i === n && tip) horn(x + 3, y, PI + 0.9, 22 * len, 14, -0.5, pal('#2a1a24'), 0); } form(sm(A.concat(B)), col || pl, 5, 1.7, () => { const l = []; for (let i = 1; i < n; i++) l.push([A[i][0], A[i][1], (A[i][0] + B[n - i][0]) / 2 - 3, (A[i][1] + B[n - i][1]) / 2, B[n - i][0], B[n - i][1]]); br((col || pl).d, 1, l, 0.7); }); }
  // Искры Бездны вокруг тела
  function embers(a, col = EMB) { for (let i = 0; i < 9; i++) { const k = (T / 1700 + i * 0.137) % 1, x = -46 + ((i * 47) % 92) + sin(T / 300 + i) * 5, y = 60 - k * 220; glow(x, y, 6 * (1 - k) + 2, col, a * (1 - k) * 0.8); dot(x, y, 1.3 * (1 - k) + 0.3, FLASH, 1 - k); } }

  G.drawHead = (ctx, f, time, mood) => { const pc0 = c, l0 = lx, l1 = ly, s0 = S; c = ctx; T = time || 0; lx = 0.8; ly = -0.6; S = s0 || { dyn: REST }; ctx.save(); ctx.lineJoin = ctx.lineCap = 'round'; const k = KITS[f.look.form]; headHuman(f, mood, false, k && k.skin ? pal(k.skin) : null); ctx.restore(); c = pc0; lx = l0; ly = l1; S = s0; };

  // ---------- Чемпионы ----------
  // Рука и нога с собственной кожей, без обычной брони
  function bareArm(K, s, o = {}) {
    const pl = o.pl || K.pl, g = s.g; form(s.path, pl, 4.4 * g, 1.9, () => { if (!o.plain) armMuscle(pl, s.sh, s.el, s.ha, s.a1, s.a2, g, K.b); if (o.tex) o.tex(); });
    if (!s.far) cut(s.ha, s.a2, -4); if (o.over) o.over(); if (s.far && !o.noHand) freeHand(pl, s, (K.fist && K.fist.s) || 1, o.glove, o.claws);
  }
  const freeHand = (pl, s, k, glove, claws) => bone([s.ha[0] - sin(s.a2) * 3, s.ha[1] - cos(s.a2) * 3], s.a2, 1, () => { c.scale(k, k); hand(pl, s.op, glove, claws || 0); });
  const bareLeg = (K, s, o = {}) => { const pl = o.pl || K.pl; form(s.path, pl, 5 * s.g, 1.9, () => { if (!o.plain) legMuscle(pl, s.h, s.k, s.ft, s.a1, s.a2, s.g, K.b); if (o.tex) o.tex(); }); if (!K.footOver) cut(s.ft, s.a2, 2.5); };
  const bareFoot = (pl, k = 1) => { c.scale(k, 1); ink(P(FOOT), pl, 1.6); foot(pl, 0, 1); c.clearRect(-20, -20, 40, 15.5); };
  const chain = (pts, r = 2.6) => { for (const [x, y] of pts) { c.lineWidth = r * 1.3; c.strokeStyle = IRON.ln; c.beginPath(); c.ellipse(x, y, r * 1.25, r, 0.6, 0, TAU); c.stroke(); c.lineWidth = r * 0.6; c.strokeStyle = IRON.l; c.stroke(); } };
  const boot = (h, col, trim) => { const q = pal(col); form(P(`M-8,${-h} C-6,-6 -12,1 -12,5 L-12,10 L24,10 C28,6 22,0 14,-2 C9,-4 8,-8 9,${-h}Z`), q, 3.6, 1.7, () => { br(q.d, 1.3, [[-7, -6, 0, -2, 7, -7], [-6, -1, 2, 3, 9, -2], [12, 0, 10, 4, 13, 9]], 0.8); fill('M-14,7.4 h44 v5 h-44Z', q.d); }); if (trim) form(new Path2D(`M-11,${-h - 3} L12,${-h - 4} L11,${-h + 4} L-10,${-h + 5}Z`), pal(trim), 2, 1.3); };

  const mxPal = (pl, h, t) => pal(mx(pl.m, h, t));
  // Чемпион собирается из тех же вещей, что и трофеи (look.worn в champs.js), а здесь только телосложение и то,
  // чего нет у обычного бойца. Чем дальше город, тем меньше в чемпионе человеческого, но он всегда гладиатор.

  // Громила Хряк: мурмиллон-тяжеловес, просто очень большой человек
  KITS.brute = {
    b: 1, hs: 0.76, hy: -7, ua: 35, noNeck: true, shadow: 16, capeLen: 78, fist: { s: 1.25 }, footK: 1.22, mg: 12, tbox: [-60, -97, 66, 34], wbox: [-50, -12, 56, 58], fbox: [-20, -24, 34, 16], pbox: [-46, -52, 46, 34],
    setup(K) { K.N = -39 + 8 * K.tw; K.X = 34 - 4 * K.tw; K.ga = 1.5; K.gl = 1.36; },
    torso(K) {
      const pl = K.pl, y = -K.bx, N = K.N, X = K.X, g = K.bx * 0.7;
      const tp = sm([[-10, -86 + y], [N + 8, -84 + y], [N - 3, -72 + y], [N - 3, -54 + y], [N + 1, -34], [-39 - g, -14], [-32, 6], [-14, 16], [12, 21 + g], [36, 15], [47 + g * 1.6, -4], [46 + g * 1.6, -22], [X + 7, -42 + y], [X + 5, -60 + y], [X, -76 + y], [14, -87 + y]]);
      form(tp, pl, 9, 2.1, () => {
        fill('M-44,-26 C-20,-14 -8,10 12,24 L-50,24Z', pl.s, 0.5); fill('M8,-36 C30,-40 44,-26 42,-8 C36,2 20,2 10,-8 C2,-18 0,-32 8,-36Z', pl.l, 0.5); br(pl.ln, 1.7, [[N + 2, -48, -14, -30, 6, -40], [8, -40, 24, -32, X + 5, -48], [6, -72, 8, -54, 7, -41]], 0.8);
        br(pl.s, 3, [[N + 4, -44, -14, -25, 8, -35], [10, -35, 26, -28, X + 6, -43]], 0.7); br(pl.d, 1.2, [[-36, -8, -8, 6, 24, 4], [-30, 2, 0, 14, 30, 11]], 0.55); fill('M17,-12 C20,-15 25,-14 25,-10 C24,-6 18,-7 17,-12Z', pl.ln, 0.85); br(pl.l, 1.1, [[16, -7, 21, -3, 27, -8]], 0.8);
        br(pl.d, 1.2, [[-30, -66, -20, -56, -22, -44], [28, -60, 32, -54, 30, -46], [-20, -18, -8, -12, 0, -14]], 0.65); br(pl.hi, 0.7, [[-29, -66, -19, -56, -21, -44], [-20, -17, -8, -11, 0, -13]], 0.8); specks(40, 3, -20, -72, 44, 26, '#7a3a1a', 0.5, 0.9);
      });
      const l = pal('#4d2a18'); form(P(`M${N + 2},-78 L${N + 12},-83 L44,-14 L42,-2Z`), l, 2, 1.5); form(P(`M${X - 2},-79 L${X - 12},-83 L-38,-20 L-36,-8Z`), l, 2, 1.5); rivets([[-22, -66], [-10, -52], [16, -31], [30, -16], [22, -66], [-8, -42], [-22, -28]], IRON, 1.9); met(P('M-8,-58 L8,-62 L17,-50 L10,-37 L-5,-36 L-13,-47Z'), IRON, 16, 2, -49, 1.7, () => { line('M-5,-54 L10,-41 M9,-56 L-6,-41', IRON.d, 2.4); specks(10, 3, -12, -62, 28, 26, IRON.t, 0.6, 1.8); });
    },
    waist(K) {
      const w = S.dyn.bx * 8, l = []; for (let i = 0; i < 9; i++) l.push([-28 + i * 7.4, 8, 1.62 - i * 0.02, 30 + (i % 3) * 5, 13, 0.1]); locks(l, pal('#5c4030'), 0.4, 1.5);
      form(P('M-35,2 C-12,20 22,24 45,6 L45,17 C22,32 -10,30 -35,14Z'), pal('#3c2216'), 3, 1.7); rivets([[-28, 11], [-18, 17], [36, 18]], IRON, 2);
      fr(12, 24, 0.05, 1.05, 1.05, () => { horn(-9, 6, -2.6, 17, 6, 1.4, pal('#efe2c0'), 0); horn(9, 6, -0.54, 17, 6, -1.4, pal('#efe2c0'), 0); met(P('M-12,-9 L-8,-14 L-4,-10 L4,-10 L8,-14 L12,-9 L10,2 L6,10 L-6,10 L-10,2Z'), IRON, 14, 0, 0, 1.7, () => { fill('M-7,-4 l5,2 l-1,3 l-4,-1Z M7,-4 l-5,2 l1,3 l4,-1Z', '#1a0f16'); dot(-2.4, 6, 1.3, '#1a0f16'); dot(2.4, 6, 1.3, '#1a0f16'); }); });
    },
  };

  // Капитан Ржавый Крюк: скиссор, у которого наруч с крюком вместо кисти
  KITS.corsair = {
    b: 0.58, noShield: true, hy: 1, mg: 22,
    arm(K, s) {
      if (!s.far) return false; bareArm(K, s, { noHand: true, tex: () => armVeins(s.sh, s.el, s.ha, s.a1, s.a2, s.g, 0.5) }); // труба скиссора от локтя
      bone(s.el, s.a2, s.g, () => { met(P('M-3,-12.6 C10,-14 24,-11.4 34,-9.6 L34,9.6 C24,11.4 10,13.6 -3,13Z'), SEA, 14, 16, 0, 1.8, () => { patina(16, -4, -12, 40, 26); }); for (const x of [1, 13, 26]) met(new Path2D(`M${x},-13 h4 v26 h-4Z`), IRON, 12, x, 0, 1); });
      bone(s.ha, s.a2, 1, () => { form(P('M-12,-8 L2,-9.6 L4,0 L2,9.6 L-12,8Z'), pal('#5a3220'), 3, 1.6); met(P('M2,-9 h5 v18 h-5Z'), IRON, 9, 4, 0, 1.4); const hk = P('M7,-3.4 L15,-3.6 C31,-5 38,8 32,19 C28,27 17,27 12,20 C20,22 26,18 27,11 C27,4 22,2 15,3 L7,3.4Z'); met(hk, metPal('#a0705a', '#e3c3ad', '#5a3028'), 18, 20, 8, 1.8, () => specks(26, 2, 6, -6, 32, 34, '#b5532a', 0.6, 2)); });
      return true;
    },
  };

  // Ледяной кристалл: x, y, угол, длина, ширина
  const ICE = { hi: '#ffffff', l: '#dff6ff', m: '#8fd3f2', s: '#4a86c4', d: '#33539a', ln: '#1c2c5c', rx: '#b9a8ff', t: '#ffffff' };
  const shard = (x, y, a, L, w) => fr(x, y, a, 1, 1, () => { met(new Path2D(`M-3,${-w * 0.42} L${L * 0.62},${-w * 0.5} L${L},0 L${L * 0.7},${w * 0.5} L-3,${w * 0.42}Z`), ICE, w * 0.9, L * 0.4, 0, 1.5, () => fill(new Path2D(`M-3,${w * 0.06} L${L * 0.66},${-w * 0.04} L${L},0 L${L * 0.7},${w * 0.5} L-3,${w * 0.42}Z`), ICE.s, 0.5)); line(new Path2D(`M0,${w * 0.04} L${L * 0.66},${-w * 0.04} L${L * 0.95},0`), '#fff', 0.8, 0.9); });
  // Ингрид Белая Буря: гопломах, наполовину изо льда
  KITS.frost = {
    b: 0.34, hs: 0.63, hy: 1, skin: '#b9d3ea', rimW: '#f2f8ff', rimC: '#7fc8ff', capeLen: 122, cape: '#31598f', mg: 14, wbox: [-34, -18, 38, 62], pbox: [-54, -62, 54, 38],
    live() { glow(3, -52, 18, '#7fdcff', 0.4 * pulse()); },
    setup(K) { K.N = -23 + 7 * K.tw; K.X = 20 - 4 * K.tw; K.ga = 0.92; K.gl = 0.98; },
    collar(K, nk) { const l = []; for (let i = 0; i < 9; i++) { const a = PI * 0.96 - (i / 8) * PI * 0.92; l.push([nk[0] + cos(a) * 20 - 1, nk[1] + 5 + sin(a) * 9, a * 0.85 + 0.22, 15, 12, 0.2]); } locks(l, pal('#e9eef6'), 0.2, 1.4); },
    waist(K) {
      const w = S.dyn.bx * 12, s = sin(T / 430) * 2, q = pal('#31598f'), x = w + s; form(new Path2D(`M-20,-3 L21,-4 L${27 + x * 0.4},26 L${18 + x},44 L${10 + x},34 L${2 + x},52 L${-8 + x},36 L${-18 + x},44 L-25,22Z`), q, 5, 1.7, () => { br(q.d, 2.2, [[-10, 0, -12, 20, -14 + x, 40], [4, 0, 5, 20, 2 + x, 46], [14, 0, 18, 18, 17 + x, 40]], 0.7); line(new Path2D(`M${-24},19 L${-18 + x},40 L${-8 + x},32 L${2 + x},47 L${10 + x},30 L${18 + x},40 L${26 + x * 0.4},23`), '#dff6ff', 1.8); });
      const l = []; for (let i = 0; i < 8; i++) l.push([-19 + i * 5.6, 0, 1.6, 13, 10, 0.1]); locks(l, pal('#e9eef6'), 0.2, 1.2); met(P('M-21,-8 C-8,-3 10,-3 22,-9 L22,-2 C10,4 -8,4 -21,-1Z'), metPal('#6f9cc4', '#d7efff', '#32548a'), 12, 0, -3, 1.5); form(P('M2,-9 L8,-3 L2,4 L-4,-3Z'), ICE, 2, 1.3);
    },
    tex(K, s) { if (s.k) return; bone(s.sh, s.a1, s.g, () => line('M6,-6 l6,3 l5,-4 l6,4 M12,-3 l1,6 M17,-7 l2,-4 M24,3 l6,-3 l4,4', '#f2fbff', 1, 0.8)); },
    front() { for (let i = 0; i < 8; i++) { const k = (T / 2600 + i * 0.13) % 1; dot(-54 + ((i * 53) % 108) + sin(T / 500 + i * 2) * 9, -150 + k * 240, 1.5, '#fff', 0.8 * sin(k * PI)); } },
  };

  // Чешуя узором внутри области
  const scales = (x0, y0, x1, y1, s, col, a = 0.6) => { const q = new Path2D(); let r = 0; for (let y = y0; y < y1; y += s * 0.8, r++) for (let x = x0 + (r % 2) * s * 0.5; x < x1; x += s) { q.moveTo(x, y); q.quadraticCurveTo(x + s * 0.5, y + s * 0.95, x + s, y); } line(q, col, 1, a); };
  // Верховный жрец Шшаар: фракиец с чешуёй вместо кожи под маской кобры
  KITS.serpent = {
    b: 0.42, hs: 0.68, hy: 2, cape: null, rimC: '#7fd0a8', fist: { claws: 0.7 }, mg: 10, wbox: [-44, -18, 46, 78],
    skin: '#7f9c5a', live() { glow(5, -43, 14, '#8fe04a', 0.4 * pulse()); }, setup(K) { K.ga = 0.98; K.gl = 1; },
    tex(K, s) { const d = K.pl.d; if (s.k) bone(s.h, s.a1, s.g, () => scales(-4, -18, 54, 18, 7, d, 0.7)); else { bone(s.sh, s.a1, s.g, () => scales(-10, -14, 40, 14, 6, d, 0.7)); bone(s.el, s.a2, s.g, () => scales(-4, -12, 38, 12, 5.4, d, 0.7)); } },
    waist(K) {
      const w = S.dyn.bx * 14 + sin(T / 470) * 2, q = pal('#1f4a3c'), g = pal('#d9b04a'); form(new Path2D(`M-21,-4 L22,-5 C28,20 ${30 + w},44 ${34 + w},62 L${20 + w},58 L18,30 L6,22 L-4,30 L${-10 + w},66 L${-34 + w},64 C-30,40 -26,18 -21,-4Z`), q, 6, 1.8, () => { br(q.d, 2.6, [[-14, 2, -20, 30, -24 + w, 62], [14, 2, 22, 30, 26 + w, 60]], 0.8); br(q.l, 1.6, [[-10, 2, -14, 30, -16 + w, 62]], 0.6); line(new Path2D(`M${-34 + w},58 L${-10 + w},60 M${20 + w},52 L${33 + w},56`), g.m, 3); });
      form(new Path2D(`M-3,-2 L14,-3 L${15 + w},48 L${6 + w},56 L${-3 + w},48Z`), pal('#e4d7a8'), 3, 1.6, () => line(new Path2D(`M${6 + w * 0.3},6 q-6,5 0,10 q6,5 0,10 q-6,5 ${w * 0.5},10`), '#1f7a6a', 2.4)); met(P('M-23,-9 C-8,-3 10,-3 24,-10 L24,0 C10,7 -8,7 -23,1Z'), GOLD, 14, 0, -3, 1.6); form(P('M5,-9 C11,-9 13,-2 5,5 C-3,-2 -1,-9 5,-9Z'), pal('#a3162a'), 2, 1.3);
    },
  };

  // Барг Магмовый Молот: провокатор, тело которого уже стало остывшей лавой
  const ROCK = pal('#5a4650');
  function rock(p, k = 6, sd = 1) { form(p, ROCK, k, 2, () => { wear(16, sd, -50, -90, 110, 130, ROCK.d, 0.8); wear(12, sd + 9, -50, -90, 110, 130, ROCK.l, 0.6); }); }
  const flame = (list, s = 1) => { for (const [col, k] of [['#b3122e', 1], ['#ff5a1f', 0.74], ['#ffc04a', 0.42]]) { const q = new Path2D(), L = S ? S.dyn : REST; list.forEach(([x, y, a, l, w], i) => { const h = l * k * (0.86 + 0.2 * sin(T / 95 + i * 1.9)), ex = x + cos(a) * h + L.hx * 14 * s + sin(T / 140 + i) * 3, ey = y + sin(a) * h, nx = -sin(a) * w * k * 0.5, ny = cos(a) * w * k * 0.5, mx1 = x + cos(a) * h * 0.45, my = y + sin(a) * h * 0.45, cv = sin(T / 120 + i * 2) * 4; q.moveTo(x + nx, y + ny); q.quadraticCurveTo(mx1 + nx * 1.5 + cv, my + ny * 1.5, ex, ey); q.quadraticCurveTo(mx1 - nx * 1.5 + cv, my - ny * 1.5, x - nx, y - ny); }); if (k === 1) line(q, '#4a0a1c', 2.6); fill(q, col); } };
  KITS.magma = {
    b: 1, hs: 0.74, hy: -4, noNeck: true, noShield: true, cape: null, shadow: 18, fist: { s: 1.35, pl: () => ROCK }, footK: 1.25, mg: 24, wbox: [-46, -18, 50, 56], tbox: [-66, -99, 66, 32], pbox: [-52, -62, 52, 34], fbox: [-24, -15, 36, 15],
    skin: '#5a4650', rimW: '#ffb46a', rimC: '#ff6a3a', live() { glow(6, -46, 40, EMB, 0.45 * pulse()); },
    setup(K) { K.N = -42 + 8 * K.tw; K.X = 37 - 4 * K.tw; K.ga = 1.5; K.gl = 1.38; },
    skinT(K) { const { N, X } = K; rock(poly([[-14, -88], [N + 6, -88], [N - 5, -70], [N - 3, -48], [N + 8, -30], [-28, -8], [-30, 8], [-10, 17], [14, 18], [30, 8], [29, -10], [X - 2, -30], [X + 7, -50], [X + 6, -72], [X - 4, -88], [16, -90]]), 9, 3); crack('M-26,-50 L-34,-46 L-42,-52 M-28,-30 L-20,-14 L-26,-6 M-20,-14 L-8,-10 L2,-16 L12,-8 L20,-14 L26,-8 M2,-16 L4,4 M34,-50 L41,-46 M-30,-74 L-38,-70', 1.9); },
    waist(K) { c.save(); c.scale(1.24, 1.08); waist('forge', K); c.restore(); chain([[-34, 6], [-31, 13], [-26, 18], [-20, 21]], 3); },
    arm(K, s) {
      const g = s.g, A2 = s.a2; bone(s.sh, s.a1, g, () => rock(P('M-10,-9 L4,-14 L18,-12 L30,-9 L38,-6 L37,8 L22,11 L6,12 L-10,8Z'), 5, 4)); bone(s.el, A2, g, () => { rock(P('M-7,-8 L4,-12 L18,-13 L30,-9 L33,0 L31,9 L16,12 L2,11 L-8,6Z'), 5, 6); crack('M-4,0 L5,-4 L10,3 L18,-3 L24,2 L32,-2 M10,3 L8,9 M18,-3 L20,-9', 1.3); }); bone(s.sh, s.a1, g, () => crack('M10,-4 L17,1 L24,-5 L32,1 M17,1 L15,9', 1.3));
      if (s.far) freeHand(ROCK, s, 1.35, null, 0.6); bone(s.el, A2, g, () => { c.translate(6, 0); FORE.forge(SOOT); }); if (!s.far) { const d = [sin(A2), cos(A2)]; chain([0, 1, 2, 3].map((i) => [s.ha[0] - d[0] * 9 - 3, s.ha[1] - d[1] * 9 + 12 + i * 6]), 2.8); } return true;
    },
    leg(K, s) {
      const g = s.g; bone(s.h, s.a1, g, () => { rock(P('M-6,-13 L10,-17 L26,-15 L42,-11 L50,-8 L48,8 L30,12 L10,16 L-6,14Z'), 6, 5); crack('M8,-2 L18,-7 L24,1 L34,-4 L44,1 M24,1 L20,9', 1.4); }); bone(s.k, s.a2, g, () => { rock(P('M-8,-8 L2,-13 L16,-10 L30,-8 L48,-8 L49,8 L32,9 L16,13 L2,11 L-8,6Z'), 6, 7); crack('M-2,-2 L8,-5 L15,2 L25,-2 L36,3 L46,-1', 1.4); });
      bone(s.h, s.a1, g, () => THIGH.forge()); bone(s.k, s.a2, g, () => SHIN.forge(SOOT)); return true;
    },
    hair() { flame([[-28, -14, -2.7, 40, 22], [-22, -30, -2.35, 52, 24], [-10, -42, -1.95, 56, 24], [4, -46, -1.6, 48, 22]]); }, hairBox: [-104, -124, 62, 72],
    front() { embers(1.1); },
  };

  // Император Аврелий: демон в золотой кирасе и лавровом венце
  const BLOOD = '#8c1f33';
  function wing(V, far) {
    const { D } = V, fl = sin(T / 640) * 0.05 - D.bx * 0.22 + D.by * 0.2, q = V.T(far ? 12 : -14, -70);
    fr(q[0], q[1], (far ? 0.12 : -0.05) + fl * (far ? -1 : 1) + V.ln * 0.6, far ? -0.82 : 1 - V.lie * 0.78, far ? 0.92 : 1, () => spr('wing', 0, [-142, -124, 14, 98], V.K0, () => {
      const tips = [[-128, -34], [-122, 26], [-92, 68], [-54, 88]], el = [-62, -86], m = pal('#5a1228'), b = pal('#33202a'); const p = new Path2D(`M0,0 C-14,-40 -38,-72 ${el[0]},${el[1]} C-92,-92 -116,-70 ${tips[0][0]},${tips[0][1]} C-112,-20 -110,4 ${tips[1][0]},${tips[1][1]} C-104,24 -92,40 ${tips[2][0]},${tips[2][1]} C-78,52 -62,62 ${tips[3][0]},${tips[3][1]} C-44,60 -22,40 0,34Z`);
      form(p, m, 9, 2.2, () => { for (const [x, y] of tips) br(m.d, 6, [[el[0], el[1], (el[0] + x) / 2 + 12, (el[1] + y) / 2, x + 14, y - 2]], 0.55); glow(-26, -20, 74, EMB, 0.4); const v = P('M-10,-6 C-34,-26 -46,-10 -70,-30 M-34,-20 C-44,6 -64,8 -72,30 M-70,-30 C-88,-34 -96,-20 -108,-24 M-12,10 C-28,24 -34,40 -46,52'); line(v, EMB, 1.2, 0.6 * pulse()); });
      for (const [x, y] of tips) { const s = P(`M${el[0]},${el[1]} Q${(el[0] + x) / 2 - 12},${(el[1] + y) / 2} ${x},${y}`); line(s, b.ln, 6); line(s, b.m, 3.4); line(s, b.l, 1, 0.6); } const a = P(`M0,0 C-14,-40 -38,-72 ${el[0]},${el[1]}`); line(a, b.ln, 13); line(a, b.m, 9.4); line(a, b.l, 2, 0.5); horn(el[0], el[1], -2.0, 26, 11, 0.7, GOLD, 0); met(P('M-24,-46 l12,-7 l5,8 l-12,8Z'), GOLD, 9, -16, -46, 1.4);
    }, far));
  }
  KITS.emperor = {
    b: 0.78, hs: 0.72, hy: 3, noShield: true, skin: BLOOD, cape: '#4a1470', capeLen: 128, shadow: 20, fist: { s: 1.1, claws: 1 }, mg: 18, wbox: [-38, -16, 40, 72], pbox: [-54, -62, 54, 38], rimC: '#c06aff', rimW: '#ffd08a',
    live() { glow(5, -48, 44, EMB, 0.5 * pulse()); }, setup(K) { K.ga = 1.18; K.gl = 1.16; }, back(V) { wing(V, true); wing(V, false); },
    tex(K, s) { if (s.k) bone(s.h, s.a1, s.g, () => crack('M10,-2 L20,-6 L27,1 L38,-3', 1.2)); else bone(s.sh, s.a1, s.g, () => crack('M6,-2 L13,2 L20,-4 L28,1', 1.1)); },
    farFx(V, q, a, op) { if (op < 0.05) return; const x = q[0] + sin(a) * 16, y = q[1] + cos(a) * 16; glow(x, y - 6, 30, EMB, 0.9 * pulse()); flame([[x - 5, y, -1.9, 20, 11], [x, y + 2, -1.55, 30, 14], [x + 6, y, -1.2, 20, 10]], 0.4); }, 
    waist(K) {
      const w = S.dyn.bx * 13 + sin(T / 460) * 2, q = pal('#5a1a86'); for (const [x, y, a] of [[-18, 0, 0.12], [-7, 2, 0.05], [15, 2, -0.05], [23, 0, -0.14]]) fr(x, y, a + S.dyn.bx * 0.1, 1, 1, () => met(P('M-7,-4 L7,-4 L8,20 L0,31 L-8,20Z'), GOLD, 14, 0, 10, 1.5, () => { line('M0,2 v20 M-4,8 l4,4 l4,-4', GOLD.s, 1.4); }));
      form(new Path2D(`M-5,-2 L15,-3 L${19 + w},50 L${12 + w},44 L${6 + w},60 L${0 + w},46 L${-8 + w},52Z`), q, 5, 1.7, () => { br(q.d, 2, [[0, 0, 0, 26, -2 + w, 48], [10, 0, 12, 26, 12 + w, 46]], 0.7); line(new Path2D(`M5,14 l5,7 l-5,7 l-5,-7Z`), GOLD.l, 1.8); }); met(P('M-25,-9 C-8,-3 12,-3 26,-10 L26,1 C12,8 -8,8 -25,2Z'), GOLD, 15, 0, -3, 1.7); form(P('M5,-11 L13,-3 L5,6 L-3,-3Z'), pal('#c01f3a'), 2.6, 1.6, () => dot(7, -5, 1.6, '#ffc0c0'));
    },
    front() { embers(1); },
  };

  // Иконки лавки: манекен с одной вещью, кадрированный по слоту
  G.iconArmor = (cv, slot, t, zoom) => {
    const x = cv.getContext('2d'), z = { head: [1.22, -4, 214], body: [1.05, 2, 146], arms: [1.7, 4, 122], legs: [1.02, -2, 56], shield: [1.05, 0, 0] }[slot], k = zoom || cv.width / 120;
    const f = { look: { skin: '#8d7a6c', hair: 0, beard: 0, hairCol: '#5c4b40' }, stats: { str: 8 }, armor: Object.assign({ head: 0, body: 0, arms: 0, legs: 0, shield: 0 }, { [slot]: t }) };
    x.clearRect(0, 0, cv.width, cv.height); x.save(); x.translate(cv.width / 2, cv.height / 2); x.scale(k, k);
    if (String(t).startsWith('retiar') && slot === 'shield') { const o = [c, lx, ly, T, S]; c = x; lx = 0.8; ly = -0.6; T = 0; S = { dyn: REST, K: {} }; c.lineJoin = c.lineCap = 'round'; x.scale(1.12, 1.12); x.translate(0, -39); net(matPal(t)); [c, lx, ly, T, S] = o; }
    else if (slot === 'shield') { const s = String(t).startsWith('wear:') ? 0.88 : z[0]; x.scale(s, s); G.drawShield(x, t, 0); } else { x.translate(z[1] * z[0], z[2] * z[0]); x.scale(z[0], z[0]); G.drawFighter(x, f, ICON[slot] || G.POSES.idle, { noShadow: true, noWeapon: true }); }
    x.restore();
  };
  const ICON = { arms: Object.assign({}, G.POSES.idle, { na: 0.15, ne: 1.35, fa: -0.5, fe: 0.2, ln: 0 }), body: Object.assign({}, G.POSES.idle, { na: -0.5, ne: 0.35, fa: 0.55, fe: 0.3, ln: 0.02 }), legs: Object.assign({}, G.POSES.idle, { nl: -0.3, nk: 0.15, fl: 0.4, fk: 0.2 }) };
})(globalThis.G);

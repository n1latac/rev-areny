// Арены: шесть мест, публика, погода. Всё неподвижное запекается один раз, в кадре только спрайты и простые пути.
(function (G) {
  const { PI, layer, seeded } = G.D, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs;
  // ---------- Набор художника (им же пользуется town.js через G.D.P) ----------
  let R = seeded(77), SS = 1.25;
  const seed = (n) => { R = seeded(n * 7919 + 13); for (let i = 0; i < 4; i++) R(); };
  const rr = (a, b) => a + (b - a) * R(), pick = (a) => a[Math.floor(R() * a.length)];
  const rgb = (h) => (h[0] === '#' ? [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] : h.match(/[\d.]+/g).slice(0, 3).map(Number));
  const hex = (v) => '#' + v.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
  const mx = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * t)); };
  const T = (col, k) => (k < 0 ? mx(col, '#1d1230', -k) : mx(col, '#ffeccb', k)); // тень холодная, свет тёплый
  const A = (col, a) => { const p = rgb(col); return `rgba(${p[0]},${p[1]},${p[2]},${a})`; };
  const bake = (w, h, fn) => layer(Math.ceil(w * SS), Math.ceil(h * SS), (c) => { c.scale(SS, SS); c.lineJoin = c.lineCap = 'round'; fn(c); });
  const lin = (c, x0, y0, x1, y1, st) => { const g = c.createLinearGradient(x0, y0, x1, y1); st.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (st.length - 1), s))); return g; };
  const halo = (c, x, y, r, col, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, A(col, a)); g.addColorStop(0.3, A(col, a * 0.5)); g.addColorStop(0.6, A(col, a * 0.15)); g.addColorStop(0.82, A(col, a * 0.035)); g.addColorStop(1, A(col, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
  function rough(pts, j = 1.3, close = true) {
    const p = new Path2D(), n = pts.length; p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < (close ? n : n - 1); i++) {
      const a = pts[i], b = pts[(i + 1) % n], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 26));
      for (let k = 1; k <= m; k++) { const t = k / m, e = k === m ? 0 : j; p.lineTo(a[0] + (b[0] - a[0]) * t + rr(-e, e), a[1] + (b[1] - a[1]) * t + rr(-e, e)); }
    }
    if (close) p.closePath(); return p;
  }
  function smooth(pts, close = true) {
    const p = new Path2D(), n = pts.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (close) { const s = m(pts[n - 1], pts[0]); p.moveTo(s[0], s[1]); for (let i = 0; i < n; i++) { const e = m(pts[i], pts[(i + 1) % n]); p.quadraticCurveTo(pts[i][0], pts[i][1], e[0], e[1]); } p.closePath(); }
    else { p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < n - 1; i++) { const e = i === n - 2 ? pts[n - 1] : m(pts[i], pts[i + 1]); p.quadraticCurveTo(pts[i][0], pts[i][1], e[0], e[1]); } }
    return p;
  }
  const box = (x, y, w, h, j) => rough([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], j);
  const oval = (x, y, a, b = a, t = 0) => { const p = new Path2D(); p.ellipse(x, y, a, b, t, 0, TAU); return p; };
  const arch = (x, y, w, h) => { const p = new Path2D(), r = w / 2; p.moveTo(x - r, y); p.lineTo(x - r, y - h + r); p.arc(x, y - h + r, r, PI, 0); p.lineTo(x + r, y); p.closePath(); return p; };
  const sym = (x, y, s, pts) => pts.map((p) => [x + p[0] * s, y + p[1] * s]).concat(pts.slice().reverse().filter((p) => p[0] !== 0).map((p) => [x - p[0] * s, y + p[1] * s]));
  // Форма: живой контур, четыре тона, штриховка, тёплая кромка справа сверху и холодная слева
  function form(c, p, col, b, o = {}) {
    const { lw = 2, lit = 0.3, dark = 0.42, hatch = 0, rim = 1 } = o, [x, y, w, h] = b;
    c.save(); c.lineJoin = 'round';
    if (lw) { c.strokeStyle = T(col, -0.8); c.lineWidth = lw * 1.7; c.stroke(p); c.translate(-lw * 0.35, lw * 0.5); c.stroke(p); c.translate(lw * 0.35, -lw * 0.5); }
    c.fillStyle = lin(c, x + w, y, x + w * 0.12, y + h, [[0, T(col, lit)], [0.36, col], [0.8, T(col, -dark)], [1, T(col, -dark * 0.78)]]); c.fill(p); c.clip(p);
    if (hatch) { c.strokeStyle = A(T(col, -0.75), 0.3); c.lineWidth = 1.1; c.beginPath(); for (let i = 0; i < hatch; i++) { const hx = x + w * rr(-0.05, 0.6) * rr(0.5, 1), hy = y + h * rr(0.15, 1.05), l = rr(6, 18); c.moveTo(hx, hy); c.lineTo(hx + l * 0.55, hy - l); } c.stroke(); }
    if (rim) { c.lineWidth = 2.2; c.strokeStyle = A('#ffe2ad', 0.42 * rim); c.translate(-1.5, 1.5); c.stroke(p); c.strokeStyle = A('#8e9be0', 0.26 * rim); c.translate(3.2, -2.4); c.stroke(p); }
    c.restore();
  }
  const line = (c, pts, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); };
  function dab(c, x, y, w, h, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x - w / 2, y); c.quadraticCurveTo(x + w * 0.1, y - h, x + w / 2, y + h * 0.2); c.quadraticCurveTo(x - w * 0.1, y + h, x - w / 2, y); c.fill(); }
  let taper = 0;
  function crack(c, x, y, len, a, col, w, d = 0) {
    const pts = [[x, y]]; let n = Math.max(3, Math.round(len / 16));
    for (let i = 0; i < n; i++) { a += rr(-0.5, 0.5); x += cos(a) * len / n; y += sin(a) * len / n * 0.75; pts.push([x, y]); if (d < 2 && R() < 0.3) crack(c, x, y, len * 0.42, a + pick([-0.9, 0.9]), col, w * 0.6, d + 1); }
    c.strokeStyle = col; for (let i = 0; i < n; i++) { c.lineWidth = Math.max(0.6, w * (taper && !d ? sin(PI * (i + 0.8) / (n + 0.8)) : 1 - i / n)); c.beginPath(); c.moveTo(pts[i][0], pts[i][1]); c.lineTo(pts[i + 1][0], pts[i + 1][1]); c.stroke(); }
  }
  function stone(c, x, y, w, h, col, j = 2) {
    const q = Math.min(w, h) * 0.18, p = rough([[x + q, y + rr(0, j)], [x + w - q, y + rr(0, j)], [x + w - rr(0, j), y + q], [x + w - rr(0, j), y + h - q], [x + w - q, y + h], [x + q, y + h - rr(0, j)], [x + rr(0, j), y + h - q], [x + rr(0, j), y + q]], 0.8);
    c.fillStyle = lin(c, x + w, y, x, y + h, [T(col, 0.16), col, T(col, -0.26)]); c.fill(p);
    line(c, [[x + q, y + 1.6], [x + w - q, y + 1.6], [x + w - 1.6, y + q + 1]], A('#ffe2ad', 0.3), 1.4); line(c, [[x + 1.4, y + q], [x + 1.6, y + h - q], [x + q, y + h - 1.2], [x + w - q, y + h - 1.2]], A('#1d1230', 0.28), 1.6);
    if (R() < 0.14) crack(c, x + w * rr(0.2, 0.8), y + 2, h * 0.8, rr(1, 2), A('#1d1230', 0.5), 1.6);
    if (w * h > 300) for (let i = 0; i < 3; i++) { c.fillStyle = A(R() < 0.6 ? '#1d1230' : '#ffeccb', 0.14); c.fillRect(x + rr(4, w - 5), y + rr(4, h - 5), rr(1, 3), rr(1, 2)); }
  }
  // Кладка рядами; yo(x) изгибает ряды
  function masonry(c, x, y, w, h, rh, col, o = {}) {
    const yo = o.yo || (() => 0), sw = o.sw || rh * 1.9; c.fillStyle = T(col, -0.46);
    c.beginPath(); for (let i = 0; i <= 16; i++) c.lineTo(x + w * i / 16, y + yo(x + w * i / 16)); for (let i = 16; i >= 0; i--) c.lineTo(x + w * i / 16, y + h + yo(x + w * i / 16)); c.fill();
    for (let j = 0, yy = y; yy < y + h - 3; j++, yy += rh) for (let xx = x - (j % 2) * sw * 0.5; xx < x + w;) { const ww = sw * rr(0.7, 1.35), a = Math.max(x, xx), e = Math.min(x + w, xx + ww); if (e - a > 5) stone(c, a + 0.8, yy + 0.8 + yo((a + e) / 2), e - a - 1.6, Math.min(rh, y + h - yy) - 1.6, T(mx(col, o.alt || col, R() * 0.5), rr(-0.16, 0.1))); xx += ww; }
  }
  function wood(c, x, y, w, h, col, o = {}) {
    const v = h > w, b = [x, y, w, h]; form(c, box(x, y, w, h, 0.9), col, b, { lw: o.lw || 1.5, lit: 0.24, dark: 0.36 });
    c.strokeStyle = A(T(col, -0.8), 0.34); c.lineWidth = 1; c.beginPath(); const n = Math.max(1, Math.round((v ? w : h) / 5));
    for (let i = 0; i < n; i++) { const q = (i + rr(0.3, 0.8)) / n, s = rr(0, 0.35), e = rr(0.6, 1); if (v) { c.moveTo(x + w * q, y + h * s); c.quadraticCurveTo(x + w * q + rr(-2, 2), y + h * 0.5, x + w * q, y + h * e); } else { c.moveTo(x + w * s, y + h * q); c.quadraticCurveTo(x + w * 0.5, y + h * q + rr(-2, 2), x + w * e, y + h * q); } } c.stroke();
    if (!o.bare) { c.fillStyle = T(col, -0.85); for (const [a, q] of v ? [[0.5, 5], [0.5, h - 5]] : [[5 / w, h / 2], [1 - 5 / w, h / 2]]) { c.beginPath(); c.arc(x + w * a, y + q, 1.5, 0, 7); c.fill(); } }
  }
  const beam = (c, x0, y0, x1, y1, w, col) => { c.save(); c.translate(x0, y0); c.rotate(Math.atan2(y1 - y0, x1 - x0)); wood(c, 0, -w / 2, Math.hypot(x1 - x0, y1 - y0), w, col, { bare: 1 }); c.restore(); };
  function rope(c, x0, y0, x1, y1, sag, col, w = 3) { for (const [k, q, d] of [[T(col, -0.7), w + 2, 0], [col, w, 0], [T(col, 0.35), w * 0.35, -w * 0.25]]) { c.strokeStyle = k; c.lineWidth = q; c.beginPath(); c.moveTo(x0, y0 + d); c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag * 2 + d, x1, y1 + d); c.stroke(); } }
  function chain(c, x0, y0, x1, y1, sag, s, col) {
    const L = Math.hypot(x1 - x0, y1 - y0) + sag, n = Math.round(L / (s * 1.5)), at = (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)];
    for (let i = 0; i < n; i++) { const p = at(i / n), q = at((i + 1) / n); c.save(); c.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); c.rotate(Math.atan2(q[1] - p[1], q[0] - p[0])); for (const [k, w, d] of [[T(col, -0.8), s * 0.5, 0], [col, s * 0.28, 0], [T(col, 0.5), s * 0.1, -s * 0.06]]) { c.strokeStyle = k; c.lineWidth = w; c.beginPath(); i % 2 ? c.ellipse(0, d, s, s * 0.5, 0, 0, 7) : (c.moveTo(-s, d), c.lineTo(s, d)); c.stroke(); } c.restore(); }
  }
  function cloud(c, x, y, s, col, a = 0.9, lit = T(col, 0.45)) {
    const P = []; for (let i = 0; i < 11; i++) { const t = i / 10 - 0.5; P.push([x + t * 150 * s + rr(-6, 6) * s, y - rr(0, 24) * s * (1 - 3 * t * t), rr(13, 27) * s * (1.15 - 1.5 * abs(t))]); }
    c.save(); c.globalAlpha = a; for (const [k, dx, dy, q] of [[T(col, -0.22), -3, 5, 1], [col, 0, 0, 0.98], [lit, 5, -5, 0.68]]) { c.fillStyle = k; for (const p of P) { c.beginPath(); c.ellipse(p[0] + dx * s, p[1] + dy * s, p[2] * q * 1.25, p[2] * q * 0.8, 0, 0, 7); c.fill(); } }
    for (let i = 0; i < 5; i++) dab(c, x + rr(-60, 60) * s, y + rr(8, 22) * s, rr(60, 150) * s, 4 * s, T(col, -0.12)); c.restore();
  }
  function sky(c, st, h, strokes = 40, col = '#ffffff') { c.fillStyle = lin(c, 0, 0, 0, h, st); c.fillRect(0, 0, 1280, h + 4); for (let i = 0; i < strokes; i++) dab(c, rr(-50, 1330), rr(10, h), rr(160, 460), rr(2, 9), A(col, rr(0.03, 0.1))); }
  // Хребет с гранями: свет справа, тень слева
  function ridge(c, y, amp, step, col, o = {}) {
    const P = []; for (let x = -60, i = 0; x < 1360; i++) { const pk = i % 2; P.push([x, y - (pk ? amp * rr(0.55, 1) : amp * rr(0.08, 0.32)) * (o.env ? o.env(x) : 1)]); x += step * rr(0.35, 0.7); }
    c.fillStyle = lin(c, 0, y - amp, 0, y + 40, [col, o.foot || T(col, 0.12)]); c.fill(rough([[-60, 800], ...P, [1360, 800]], o.j === undefined ? 4 : o.j));
    for (let i = 1; i < P.length - 1; i++) if (P[i][1] < P[i - 1][1] && P[i][1] < P[i + 1][1]) {
      const p = P[i], a = P[i - 1], b = P[i + 1], k = [p[0] - (p[0] - a[0]) * 0.1, Math.max(a[1], b[1]) + 12];
      c.fillStyle = A(T(col, -0.5), 0.34); c.fill(rough([p, [p[0] + rr(-3, 6), (p[1] + k[1]) / 2], k, a], 3)); c.fillStyle = A(o.lit || T(col, 0.5), 0.3); c.fill(rough([p, [p[0] + (b[0] - p[0]) * 0.55, p[1] + (b[1] - p[1]) * 0.5], [p[0] + 10, (p[1] + k[1]) / 2]], 3));
      if (o.snow) { const h = (k[1] - p[1]) * 0.42; c.fillStyle = A(o.snow, 0.85); c.fill(rough([p, [p[0] + (b[0] - p[0]) * 0.42, p[1] + (b[1] - p[1]) * 0.42], [p[0] + 9, p[1] + h * 0.7], [p[0] + 1, p[1] + h * 1.2], [p[0] - 6, p[1] + h * 0.6], [p[0] + (a[0] - p[0]) * 0.3, p[1] + (a[1] - p[1]) * 0.3]], 2)); }
    }
    return P;
  }
  function ground(c, y0, top, mid, bot, o = {}) {
    c.fillStyle = lin(c, 0, y0, 0, 720, [[0, top], [0.3, mid], [1, bot]]); c.fillRect(0, y0, 1280, 720 - y0);
    for (let i = 0; i < (o.n || 380); i++) { const y = y0 + 5 + Math.pow(R(), 1.25) * (720 - y0), s = (y - y0 + 34) / 150; dab(c, rr(-40, 1320), y, rr(26, 120) * s, rr(1.2, 5) * s, R() < 0.55 ? A(T(mid, -0.55), 0.13) : A(T(mid, 0.55), 0.12)); }
    for (let i = 0; i < (o.stones === undefined ? 90 : o.stones); i++) { const y = y0 + 8 + R() * (712 - y0), s = (y - y0 + 40) / 150, r = rr(1.5, 5.5) * s, x = rr(0, 1280); dab(c, x - r, y + r * 0.6, r * 5, r * 0.8, A('#2a1b3d', 0.25)); c.fillStyle = T(mid, -0.35); c.beginPath(); c.ellipse(x, y, r * 1.3, r * 0.8, 0, 0, 7); c.fill(); c.fillStyle = T(mid, 0.28); c.beginPath(); c.ellipse(x + r * 0.25, y - r * 0.25, r * 0.8, r * 0.4, 0, 0, 7); c.fill(); }
  }
  const base = (c, y, h = 30, a = 0.5) => { c.fillStyle = lin(c, 0, y, 0, y + h, [A('#1d1230', a), A('#1d1230', 0)]); c.fillRect(0, y, 1280, h); };
  const pool = (c, x, y, rx, ry, col, a) => { c.save(); c.translate(x, y); c.scale(1, ry / rx); halo(c, 0, 0, rx, col, a); c.restore(); };
  const mist = (c, y, h, col, a) => { c.fillStyle = lin(c, 0, y - h, 0, y + h, [A(col, 0), A(col, a), A(col, 0)]); c.fillRect(0, y - h, 1280, h * 2); };
  const stain = (c, x, y, s) => { c.fillStyle = 'rgba(96,20,28,.26)'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(x + rr(-46, 46) * s, y + rr(-6, 6) * s, rr(4, 26) * s, rr(1.5, 5) * s, 0, 0, 7); c.fill(); } };
  function leaf(c, x, y, len, a, w, col) { c.save(); c.translate(x, y); c.rotate(a); const p = new Path2D(`M0 0 Q${len * 0.35} ${-w} ${len} 0 Q${len * 0.35} ${w} 0 0Z`); form(c, p, col, [0, -w, len, w * 2], { lw: 1.2, lit: 0.28, dark: 0.5 }); line(c, [[2, 0], [len * 0.92, 0]], A(T(col, 0.5), 0.5), 1); c.restore(); }
  function fern(c, x, y, s, col, n = 9) { for (let i = 0; i < n; i++) leaf(c, x + rr(-4, 4), y, rr(46, 92) * s, -PI * (0.08 + 0.84 * (i + rr(0.2, 0.8)) / n), rr(6, 12) * s, T(col, rr(-0.3, 0.12))); }
  function palm(c, x, y, h, col, s = 1) { const tx = x + rr(6, 18) * s, ty = y - h; for (const [k, w] of [[T('#6a6040', -0.6), 10], ['#6a6a48', 6.5]]) { c.strokeStyle = k; c.lineWidth = w * s; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - 6 * s, y - h * 0.5, tx, ty); c.stroke(); } for (let i = 0; i < 10; i++) { const a = -PI * (0.02 + 0.96 * i / 9), l = rr(44, 62) * s, ex = tx + cos(a) * l, ey = ty + sin(a) * l * 0.62 + l * 0.34, mxx = tx + cos(a) * l * 0.55, my = ty + sin(a) * l * 0.75 - 8 * s; const p = new Path2D(`M${tx} ${ty} Q${mxx} ${my - 5 * s} ${ex} ${ey} Q${mxx - 2} ${my + 11 * s} ${tx} ${ty}Z`); form(c, p, T(col, rr(-0.3, 0.12)), [tx - l, ty - l, l * 2, l * 2], { lw: 1.1, rim: 0.6 }); } }
  const vine = (c, x, y, l, col) => { const e = x + rr(-14, 14); c.strokeStyle = T(col, -0.5); c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + rr(-14, 14), y + l / 2, e, y + l); c.stroke(); for (let i = 0; i < l / 9; i++) { const t = i / (l / 9), s = i % 2 ? 1 : -1; dab(c, x + (e - x) * t + s * 5, y + l * t, 12, 4, T(col, rr(-0.35, 0.2))); } };
  function skull(c, x, y, s, col = '#d8c9a4') { form(c, smooth(sym(x, y, s, [[0, -12], [10, -11], [12, -2], [8, 4], [6, 11], [0, 12]])), col, [x - 12 * s, y - 12 * s, 24 * s, 24 * s], { lw: 1.2 }); c.fillStyle = '#23162e'; for (const q of [-1, 1]) { c.beginPath(); c.ellipse(x + q * 5 * s, y - 1 * s, 3.2 * s, 3.8 * s, q * 0.3, 0, 7); c.fill(); } c.beginPath(); c.moveTo(x, y + 2 * s); c.lineTo(x + 2 * s, y + 6 * s); c.lineTo(x - 2 * s, y + 6 * s); c.fill(); }
  // ---------- Живые мелочи ----------
  const glows = {}, glow = (col) => glows[col] || (glows[col] = layer(96, 96, (c) => halo(c, 48, 48, 48, col, 1)));
  const shine = (c, x, y, r, col, a, ry = r) => { c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.max(0, Math.min(1, a)); c.drawImage(glow(col), x - r, y - ry, r * 2, ry * 2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; };
  const puffs = {}, puff = (col) => puffs[col] || (puffs[col] = layer(96, 96, (c) => { for (const [x, y, r] of [[40, 52, 34], [58, 44, 32], [48, 36, 26]]) halo(c, x, y, r, col, 0.55); }));
  function smoke(c, x, y, t, col, o = {}) { const { n = 5, h = 90, r = 16, dx = 24, a = 0.4, v = 0.00016 } = o; for (let i = 0; i < n; i++) { const k = (t * v + i / n) % 1, q = r * (0.5 + k * 1.7); c.globalAlpha = a * sin(k * PI); c.drawImage(puff(col), x + dx * k * k + sin(k * 6 + i) * 5 - q, y - h * k - q, q * 2, q * 2); } c.globalAlpha = 1; }
  const FIRE = ['#d8481c', '#ff9a2e', '#ffe9a0'], COLD = ['#2f6fd0', '#6fd0f0', '#e6ffff'], ABYSS = ['#8e1030', '#ff3a24', '#ffc06a'];
  // В кадре пути дороги (видеокарта растеризует каждый заново), поэтому движение запечено циклами кадров
  let loops = {}; // живёт вместе со сценой, см. scene()
  function loop(key, x, y, w, h, n, draw) { // спрайт-лента: draw(c, фаза 0..TAU) рисует вокруг (0,0), рамка x,y,w,h
    if (loops[key]) return loops[key]; const pw = Math.ceil(w * SS), ph = Math.ceil(h * SS);
    const img = layer(pw * n, ph, (c) => { for (let i = 0; i < n; i++) { c.save(); c.beginPath(); c.rect(pw * i, 0, pw, ph); c.clip(); c.translate(pw * i, 0); c.scale(SS, SS); c.translate(-x, -y); c.lineJoin = c.lineCap = 'round'; draw(c, TAU * i / n); c.restore(); } });
    return (loops[key] = { img, x, y, w, h, n, pw, ph });
  }
  const play = (c, l, ph, x, y, s = 1, sx = s) => { const i = ((Math.floor(ph / TAU * l.n) % l.n) + l.n) % l.n; c.drawImage(l.img, i * l.pw, 0, l.pw, l.ph, x + l.x * sx, y + l.y * s, l.w * sx, l.h * s); };
  const still = (key, x, y, w, h, draw) => loop(key, x, y, w, h, 1, draw);
  const dot = (col) => still('d' + col, -8, -8, 16, 16, (c) => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, 7, 0, 7); c.fill(); });
  const glint = (c, x, y, w, h, col) => play(c, still('g' + col, -32, -6, 64, 12, (k) => dab(k, 0, 0, 62, 9, col)), 0, x, y, h / 5, w / 62);
  const ring = (c, x, y, k, col) => play(c, still('r' + col, -18, -10, 36, 20, (q) => { q.strokeStyle = col; q.lineWidth = 2; q.beginPath(); q.ellipse(0, 0, 15, 7.5, 0, 0, 7); q.stroke(); }), 0, x, y, k);
  function flame(c, x, y, s, t, pal = FIRE) {
    play(c, loop('f' + pal[1], -40, -54, 80, 80, 16, (c, p) => {
      halo(c, 0, -14, 40, pal[1], 0.4);
      for (let q = 0; q < 3; q++) { const k = 1 - q * 0.3, h = (34 + sin(p * 2 + q * 2) * 6) * k, w = 10 * k, l = sin(p + q) * 5; c.fillStyle = pal[q]; c.beginPath(); c.moveTo(-w, 0); c.bezierCurveTo(-w * 1.5, -h * 0.45, -w * 0.2 + l, -h * 0.6, l, -h); c.bezierCurveTo(w * 0.5 + l, -h * 0.62, w * 1.6, -h * 0.4, w, 0); c.quadraticCurveTo(0, 5 * k, -w, 0); c.fill(); }
    }), t / 150 + x, x, y, s);
  }
  function flag(c, x, y, w, h, t, col, o = {}) { // полотнище от древка вправо, w<0: влево
    play(c, loop('w' + [w, h, col, o.torn, o.taper], w < 0 ? w * 1.1 - 4 : -4, -12, abs(w) * 1.1 + 8, h + 34, 20, (c, p) => {
      const n = 7, U = [], D = [], wv = (k) => sin(p - k * 4.6) * 7 * k + k * 4; for (let i = 0; i <= n; i++) { const k = i / n, d = wv(k); U.push([w * k, d]); D.push([w * k, h * (o.taper ? 1 - k * 0.75 : 1) + d + (o.torn ? (i % 2) * 6 * k : 0)]); }
      if (!o.taper) { D[n][0] += w * 0.05; U.push([w * 0.8, (U[n][1] + D[n][1]) / 2]); }
      c.beginPath(); U.concat(D.reverse()).forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.lineWidth = 3; c.strokeStyle = o.ink || '#2a1524'; c.stroke(); c.fillStyle = lin(c, 0, 0, w, 0, [T(col, 0.06), T(col, -0.2), T(col, 0.14), T(col, -0.12)]); c.fill();
      c.lineWidth = Math.max(3, h * 0.2); c.strokeStyle = 'rgba(29,18,48,.24)'; c.beginPath(); for (let i = 0; i <= n; i++) { const k = i / n, yy = h * (o.taper ? 0.7 - k * 0.45 : 0.78) + wv(k); i ? c.lineTo(w * k * 0.94, yy) : c.moveTo(0, yy); } c.stroke();
    }), t / 260 + x, x, y);
  }
  function drape(c, x0, y0, w, h, t, col, trim) { // вертикальный штандарт
    play(c, loop('v' + [w, h, col], -8, -3, w + 16, h + 6, 20, (c, ph) => {
      const x = 0, y = 0, s = sin(ph) * 4, p = [[x, y], [x + w, y], [x + w + s * 0.5, y + h * 0.5], [x + w + s, y + h - 10], [x + w / 2 + s, y + h], [x + s, y + h - 10], [x + s * 0.5, y + h * 0.5]];
      c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.strokeStyle = '#2a1524'; c.lineWidth = 3; c.stroke(); c.fillStyle = col; c.fill(); c.fillStyle = 'rgba(29,18,48,.26)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w * 0.3, y); c.lineTo(x + w * 0.24 + s, y + h - 8); c.lineTo(x + s, y + h - 10); c.fill();
      if (trim) { c.strokeStyle = trim; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 4 + s * 0.9, y + h - 17); c.lineTo(x + w / 2 + s, y + h - 7); c.lineTo(x + w - 4 + s * 0.9, y + h - 17); c.stroke(); c.beginPath(); c.arc(x + w / 2 + s * 0.4, y + h * 0.42, w * 0.2, 0, 7); c.stroke(); }
    }), t / 620 + x0, x0, y0);
  }
  const gull = (c, x, y, t, i) => play(c, loop('gull', -16, -12, 32, 24, 12, (k, p) => { const w = sin(p) * 6; k.strokeStyle = '#eef2ea'; k.lineWidth = 2.6; k.beginPath(); k.moveTo(-13, -3 - w); k.quadraticCurveTo(-5, -4, 0, 0); k.quadraticCurveTo(5, -4, 13, -3 - w); k.stroke(); }), t / 160 + i * 2, x, y);
  const rotor = (c, x, y, t, s) => { c.save(); c.translate(x, y); c.rotate(t / 2600); play(c, still('mill', -68, -68, 136, 136, (k) => { for (let i = 0; i < 4; i++) { const a = i * PI / 2, u = cos(a), v = sin(a); k.beginPath(); k.moveTo(u * 12, v * 12); k.lineTo(u * 13 - v * 12, v * 13 + u * 12); k.lineTo(u * 62 - v * 12, v * 62 + u * 12); k.lineTo(u * 62, v * 62); k.closePath(); k.lineWidth = 2; k.strokeStyle = '#7a5644'; k.stroke(); k.fillStyle = '#ecd4a8'; k.fill(); for (const q of [24, 36, 48]) line(k, [[u * q, v * q], [u * q - v * 12, v * q + u * 12]], '#b08c68', 1.4); line(k, [[0, 0], [u * 64, v * 64]], '#6a4236', 3); } }), 0, 0, 0, s); c.restore(); };
  // Погода: частицы без состояния, одна заливка на слой
  function drift(c, t, n, vx, vy, r0, r1, col, a, o = {}) {
    const y0 = o.y0 || 100, h = (o.y1 || 580) - y0, d = o.flat ? 0 : dot(col).img; c.fillStyle = col; c.globalAlpha = a;
    for (let i = 0; i < n; i++) { const q = (i * 0.61803) % 1, z = (i * 0.37 + 0.11) % 1, k = 0.6 + z * 0.8, x = ((((q * 1400 + t * vx * k + sin(t / 900 + i) * 22) % 1400) + 1400) % 1400) - 60, y = y0 + ((((z * 7.3 % 1) * h + t * vy * k) % h) + h) % h, r = (r0 + (r1 - r0) * z) * 1.14; d ? c.drawImage(d, x - r, y - r, r * 2, r * 2) : c.fillRect(x, y, r * 2.4, r); }
    c.globalAlpha = 1;
  }

  // ---------- Публика ----------
  const SKIN = ['#e8b48a', '#c98d62', '#a86f4a', '#f0c8a4', '#7d5238'];
  const FOLK = [
    { cloth: ['#a8683c', '#cbb890', '#b89a62', '#7d5a3e', '#9a4a34', '#6d7446'], hats: ['straw', 'bald', 'scarf', 'hair', 'cap', 'straw', 'bun'], haze: '#c08a5c', prop: 'fork' },
    { cloth: ['#4f7484', '#a8483c', '#d8d0ba', '#8a6a42', '#cfc4a8', '#2f4a52'], hats: ['band', 'bald', 'hair', 'knit', 'laurel', 'patch', 'bun'], haze: '#7d9698', prop: 'cloth' },
    { cloth: ['#6a5448', '#8494a8', '#c4c0b8', '#7a4440', '#77604a', '#a4b0bc'], hats: ['hoodf', 'fur', 'hair', 'braid', 'hood', 'fur', 'bald'], haze: '#5a76a2', prop: 'cloth' },
    { cloth: ['#d0c69c', '#7a6a34', '#4f7a52', '#a05238', '#c4b888', '#5a6a3c'], hats: ['laurel', 'hair', 'feather', 'bald', 'scarf', 'paint', 'bun'], haze: '#5a7a58', prop: 'cup', eye: '#d8f060', odd: 7 },
    { cloth: ['#7a3a34', '#9a7a62', '#4a3440', '#8a4a30', '#5c4a4c', '#a88a70'], hats: ['hood', 'bald', 'hair', 'mask', 'scarf', 'laurel', 'hood'], haze: '#5c2630', prop: 'torch', eye: '#ff9a3a', odd: 3 },
    { cloth: ['#e0d2b8', '#8a3a5a', '#d8c8c0', '#6a4488', '#a82c3c', '#d8b070'], hats: ['laurel', 'hair', 'gold', 'bald', 'tower', 'laurel', 'bun'], haze: '#744a72', prop: 'cup', eye: '#ff4a2a', odd: 2 },
  ];
  // Человек в рост 90: поза 0 спокоен, 1 руки вверх, 2 машет вещью
  function person(c, ci, i, pose) {
    seed(ci * 71 + i * 13 + 5); const F = FOLK[ci], fat = rr(0.75, 1.35), tall = rr(76, 92) * (i % 7 === 4 ? 0.82 : 1), k = 12.5 * fat, r = rr(7.6, 9.4), sk = pick(F.skin || SKIN), col = F.cloth[i % F.cloth.length], hat = F.hats[i % F.hats.length], sh = -tall + r * 2 + 5, hy = -tall + r, lean = rr(-2, 2), eye = F.eye && i % F.odd === 0 ? F.eye : 0;
    const arm = (s, p, bare) => { const a = p.map((q) => [s * q[0] + (q[2] || 0), q[1]]); for (const [cl, w] of [[T(col, -0.8), 8.6], [s > 0 ? T(col, 0.08) : T(col, -0.3), 5.8]]) line(c, a, cl, w); const h = a[2]; if (bare) line(c, [a[1], h], sk, 4.4); c.fillStyle = T(sk, -0.8); c.beginPath(); c.arc(h[0], h[1], 4.4, 0, 7); c.fill(); c.fillStyle = sk; c.beginPath(); c.arc(h[0], h[1], 3.2, 0, 7); c.fill(); return h; };
    if (pose === 1) { arm(-1, [[k * 0.8, sh + 4], [k + 7, sh - 9], [k + 3, sh - 27]], 1); }
    if (pose === 2) { const x = k + 8, y = sh - 24, m = '#8e97a0'; line(c, [[x, y + 26], [x + 3, y - 14]], '#3a2230', 4.6); line(c, [[x, y + 26], [x + 3, y - 14]], '#8a6238', 2.6); if (F.prop === 'cloth') { c.fillStyle = i % 2 ? '#e4dcc8' : '#b84038'; c.beginPath(); c.moveTo(x + 2, y - 14); c.quadraticCurveTo(x + 14, y - 24, x + 22, y - 12); c.lineTo(x + 18, y + 2); c.quadraticCurveTo(x + 10, y - 8, x + 3, y - 3); c.fill(); } else if (F.prop === 'fork') for (const d of [-5, 0, 5]) line(c, [[x + 3, y - 12], [x + 3 + d, y - 16], [x + 4 + d, y - 25]], m, 2); else if (F.prop === 'torch') { c.fillStyle = '#ff8a2a'; c.beginPath(); c.ellipse(x + 3, y - 18, 5, 9, 0, 0, 7); c.fill(); c.fillStyle = '#ffe08a'; c.beginPath(); c.ellipse(x + 3, y - 15, 2.5, 5, 0, 0, 7); c.fill(); } else if (F.prop === 'cup') { c.fillStyle = '#e8b848'; c.beginPath(); c.moveTo(x - 4, y - 20); c.lineTo(x + 10, y - 20); c.lineTo(x + 5, y - 9); c.lineTo(x + 1, y - 9); c.fill(); } else if (F.prop === 'snake') { c.strokeStyle = '#8fae4a'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(x - 2, y + 8); c.quadraticCurveTo(x + 12, y, x, y - 8); c.quadraticCurveTo(x - 4, y - 20, x + 9, y - 20); c.stroke(); } else if (F.prop === 'hook') { c.strokeStyle = m; c.lineWidth = 3; c.beginPath(); c.arc(x + 8, y - 17, 6, PI, 0.9); c.stroke(); } else { c.fillStyle = m; c.beginPath(); c.moveTo(x + 3, y - 14); c.quadraticCurveTo(x + 16, y - 20, x + 13, y - 2); c.lineTo(x + 3, y - 7); c.fill(); } }
    for (const s of [-1, 1]) { line(c, [[s * k * 0.42, -20], [s * k * 0.46, -3]], T(sk, -0.75), 7.4); line(c, [[s * k * 0.42, -20], [s * k * 0.46, -3]], T(sk, s > 0 ? -0.1 : -0.35), 4.6); line(c, [[s * k * 0.4, -1.5], [s * k * 0.46 + 5, -1.5]], '#38242c', 5); }
    form(c, rough([[-k * 1.12, -13], [-k * 0.98, -30], [-k * 0.8, sh + 27], [-k * 1.02, sh + 10], [-k * 0.8, sh], [0, sh - 4], [k * 0.8, sh], [k * 1.02, sh + 10], [k * 0.82, sh + 27], [k, -30], [k * 1.16, -12], [k * 0.6, -15], [k * 0.2, -11], [-k * 0.3, -15], [-k * 0.7, -11]], 0.5), col, [-k, sh, k * 2, -sh], { lw: 1.6, hatch: 7, dark: 0.5 });
    line(c, [[-k * 0.96, sh + 27], [0, sh + 30], [k * 0.98, sh + 27]], T(col, -0.55), 2.6); if (R() < 0.75) line(c, [[-k * 0.7, sh + 2], [k * 0.75, sh + 27]], T(F.cloth[(i + 2) % 6], -0.1), 4);
    // голова
    const x = lean, jaw = rr(0.72, 1), face = smooth([[x - r, hy - 3], [x - r * 0.8, hy - r], [x, hy - r * 1.15], [x + r * 0.8, hy - r], [x + r, hy - 2], [x + r * jaw, hy + r * 0.6], [x, hy + r * 1.15], [x - r * jaw, hy + r * 0.6]]), fb = [x - r, hy - r, r * 2, r * 2.2], hair = pick(['#4a2c20', '#7a4a28', '#2c2028', '#b08850', '#8a8078']);
    if (hat === 'braid' || hat === 'hair') form(c, oval(x, hy + 2, r * 1.25, r * 1.35), hair, fb, { lw: 1.4 });
    form(c, face, hat === 'gold' ? '#e0b04a' : hat === 'mask' ? '#75696a' : sk, fb, { lw: 1.5 });
    const open = pose ? 1 : 0; c.fillStyle = '#26151f';
    if (eye) { c.fillStyle = '#26151f'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * 3.5, hy - 1, 2.9, 2.4, s * 0.35, 0, 7); c.fill(); } c.fillStyle = eye; for (const s of [-1, 1]) { c.beginPath(); ci === 3 ? c.ellipse(x + s * 3.5, hy - 1, 1.1, 2, 0, 0, 7) : c.arc(x + s * 3.5, hy - 1, 1.5, 0, 7); c.fill(); } }
    else for (const s of [-1, 1]) { c.fillRect(x + s * 3.4 - 1, hy - 2.4, 2.2, open ? 1.6 : 2.8); line(c, [[x + s * 1.6, hy - 4 + (open ? 1 : 0)], [x + s * 5.4, hy - 5]], hair, 1.4); }
    c.fillStyle = '#4a1420';
    if (ci === 5 && eye) { c.beginPath(); c.moveTo(x - 6.4, hy + 2.2); c.quadraticCurveTo(x, hy + 5 + open * 6, x + 6.4, hy + 2.2); c.quadraticCurveTo(x, hy + 3.4, x - 6.4, hy + 2.2); c.fill(); if (open) line(c, [[x - 4.4, hy + 3.7], [x, hy + 4.6], [x + 4.4, hy + 3.7]], '#fff0d8', 1.3); } // слишком широкая улыбка
    else { c.beginPath(); open ? c.ellipse(x + 0.4, hy + 4.4, 2.9, 3.6, 0, 0, 7) : c.ellipse(x, hy + 4.4, 2.6, 0.9, 0, 0, 7); c.fill(); }
    if (hat !== 'mask' && hat !== 'gold') { c.fillStyle = T(sk, -0.3); c.fillRect(x - 0.6, hy - 1, 1.8, 3); }
    const top = hy - r * 0.55, cap = (h, w, cl) => form(c, smooth([[x - r * w, top + 2], [x - r * w, top - h * 0.6], [x, top - h * 1.2], [x + r * w, top - h * 0.6], [x + r * w, top + 2], [x, top]]), cl, [x - r, top - h, r * 2, h], { lw: 1.4 });
    if (hat === 'straw') { cap(8, 0.9, '#d0a850'); form(c, oval(x, top + 1, r * 2, 3.4, -0.06), '#d8b460', [x - r * 2, top - 3, r * 4, 7], { lw: 1.3 }); }
    if (hat === 'scarf') { cap(7, 1.15, pick(['#a8483c', '#c8a050', '#5a7a6a'])); }
    if (hat === 'cap' || hat === 'knit') { cap(9, 1.08, hat === 'knit' ? '#3f5870' : '#6d5236'); line(c, [[x - r, top + 1], [x + r, top + 1]], T('#8a7a5a', -0.2), 3); }
    if (hat === 'bun') { form(c, oval(x, top - 9, 5), hair, [x - 5, top - 14, 10, 10], { lw: 1.3 }); cap(6, 1.02, hair); }
    if (hat === 'hair' || hat === 'braid' || hat === 'patch') cap(6, 1.06, hair);
    if (hat === 'braid') { for (const s of [-1, 1]) line(c, [[x + s * r, hy + 4], [x + s * (r + 2), hy + 22]], hair, 4.5); form(c, smooth([[x - 7, hy + 5], [x, hy + 20], [x + 7, hy + 5], [x, hy + 8]]), hair, [x - 7, hy + 4, 14, 15], { lw: 1.2 }); }
    if (hat === 'patch') { line(c, [[x - r, hy - 5], [x + r, hy + 1]], '#1f1420', 1.6); c.fillStyle = '#1f1420'; c.beginPath(); c.arc(x + 3.6, hy - 1, 3, 0, 7); c.fill(); }
    if (hat === 'band') { cap(6, 1.08, '#a8382f'); line(c, [[x - r, top + 2], [x - r - 7, top + 9]], '#a8382f', 3); }
    if (hat === 'tric') form(c, rough([[x - r * 1.9, top - 3], [x - 4, top - 12], [x + 5, top - 12], [x + r * 1.9, top - 4], [x + r, top + 2], [x - r, top + 2]], 0.6), '#33303e', [x - 16, top - 12, 32, 14], { lw: 1.4 });
    if (hat === 'fur' || hat === 'hoodf') { cap(9, 1.2, '#7a6450'); c.strokeStyle = '#c0aa90'; c.lineWidth = 1.6; c.beginPath(); for (let q = -6; q <= 6; q++) { c.moveTo(x + q * 1.8, top + 2); c.lineTo(x + q * 2.1, top + rr(-5, -1)); } c.stroke(); c.beginPath(); for (let q = -6; q <= 6; q++) { c.moveTo(q * 2.2, sh + 1); c.lineTo(q * 2.6, sh + rr(5, 9)); } c.stroke(); }
    const horn = (cl, l) => { for (const s of [-1, 1]) form(c, smooth([[x + s * r * 0.7, top + 1], [x + s * (r + 6), top - 1], [x + s * (r + l), top - 14], [x + s * (r + 2), top - 6], [x + s * r * 0.5, top - 4]]), cl, [x - 18, top - 14, 36, 15], { lw: 1.2 }); };
    if (hat === 'horn') { horn('#d8c8a4', 7); cap(9, 1.1, '#75808e'); line(c, [[x, top - 9], [x, hy + 1]], '#a4b0bc', 2.4); }
    if (hat === 'horns') { horn(ci === 5 ? '#4a2436' : '#2f2028', 4); cap(5, 1.05, ci === 5 ? '#3a2030' : '#2a1a20'); }
    if (hat === 'cobra') { c.save(); const p = new Path2D(); p.addPath(smooth(sym(x, hy, 1, [[0, -r - 9], [9, -r - 6], [r + 9, 0], [r + 5, 12], [r, 16], [r - 1.6, 2], [6, -r + 3], [0, -r + 1]]))); form(c, p, T(col, 0.1), [x - r - 9, hy - r - 9, r * 2 + 18, 34], { lw: 1.5, hatch: 6 }); c.restore(); }
    if (hat === 'feather') { [-2, -1, 0, 1, 2].forEach((q) => leaf(c, x + q * 3, top - 1, 19 - abs(q) * 3, -PI / 2 + q * 0.34, 3.4, ['#a8483c', '#3f7a6a', '#c8a040'][(q + 2) % 3])); line(c, [[x - r, top + 1], [x + r, top + 1]], '#c8a040', 3.4); }
    if (hat === 'paint') { line(c, [[x - 6, hy + 1], [x - 3, hy + 6]], '#e0dcc0', 1.8); line(c, [[x + 6, hy + 1], [x + 3, hy + 6]], '#e0dcc0', 1.8); cap(5, 1.05, '#2c2028'); }
    if (hat === 'hood') form(c, smooth(sym(x, hy, 1, [[0, -r - 10], [8, -r - 3], [r + 3, 0], [r + 5, 14], [r - 1.4, 5], [6.4, -r + 3], [0, -r + 1]])), T(col, -0.15), [x - r - 5, hy - r - 10, r * 2 + 10, 28], { lw: 1.5, hatch: 5 });
    if (hat === 'mask') { cap(6, 1.06, '#2a1a20'); for (const q of [-3, 0, 3]) line(c, [[x + q, hy + 3.4], [x + q, hy + 7.6]], '#2a1a20', 1.3); }
    if (hat === 'laurel' || hat === 'gold') { cap(5, 1.05, '#5a3428'); for (let q = -3; q <= 3; q++) dab(c, x + q * 3, top - 2 + abs(q) * 0.8, 6, 3, '#e8c050'); }
    if (hat === 'tower') { form(c, smooth([[x - r * 1.1, top + 3], [x - r * 1.2, top - 8], [x - 5, top - 22], [x + 5, top - 22], [x + r * 1.2, top - 8], [x + r * 1.1, top + 3], [x, top]]), '#c8bcc4', [x - r, top - 22, r * 2, 24], { lw: 1.4, hatch: 6 }); c.fillStyle = '#e8c050'; for (const q of [-9, -15]) { c.beginPath(); c.arc(x, top + q, 1.8, 0, 7); c.fill(); } }
    if (pose === 1) arm(1, [[k * 0.8, sh + 4], [k + 7, sh - 8], [k + 3, sh - 26]], 1); else if (pose === 2) { arm(1, [[k * 0.8, sh + 4], [k + 9, sh - 2], [k + 9, sh - 18]], 1); arm(-1, [[k * 0.8, sh + 4], [k + 6, sh + 12], [k * 0.3, sh + 18]]); } else for (const s of [-1, 1]) arm(s, [[k * 0.82, sh + 4], [k + 3, sh + 18], [k * 0.4, sh + 25]]);
  }
  const FW = 72, FH = 132, NV = 14, crew = {};
  function folk(ci) { // [даль][вариант][поза]
    const key = ci; if (crew[key]) return crew[key]; const hz = FOLK[ci].haze, one = (i, p) => bake(FW, FH, (c) => { c.translate(FW / 2, FH - 3); person(c, ci, i, p); });
    // Один атлас: столбцы вариант×3+поза, строки даль. Одна текстура рисуется одной пачкой
    const w = Math.ceil(FW * SS), h = Math.ceil(FH * SS), lit = layer(w * NV * 3, h, (c) => { for (let i = 0; i < NV; i++) for (let p = 0; p < 3; p++) c.drawImage(one(i, p), (i * 3 + p) * w, 0); });
    const img = layer(lit.width, h * 3, (c) => [0.14, 0.27, 0.42].forEach((a, j) => { c.drawImage(layer(lit.width, h, (k) => { k.drawImage(lit, 0, 0); k.globalCompositeOperation = 'source-atop'; k.fillStyle = A(hz, a); k.fillRect(0, 0, lit.width, h); }), 0, j * h); }));
    return (crew[key] = { img, w, h });
  }
  // Ряд зрителей: yf(x) задаёт линию ступней, skip вырезает проёмы
  function row(out, x0, x1, step, yf, s, far, skip) { for (let x = x0 + rr(0, step * 0.5); x < x1; x += step * rr(0.82, 1.2)) { if (skip && skip(x)) continue; out.push({ x, y: (typeof yf === 'function' ? yf(x) : yf) + rr(-3, 3), s: s * rr(0.94, 1.06), far, v: Math.floor(R() * NV), q: R() * 100, p: R() * TAU, g: 1 + (R() < 0.5 ? 1 : 0) }); } }
  function crowd(c, list, F, t, hype) {
    const lim = hype * 1.05 + 3, amp = 2 + hype * 0.1, wave = hype * 0.13;
    for (const m of list) {
      const on = m.q < lim, w = sin(t * (on ? 0.0062 : 0.0012) + m.p), wv = sin(t * 0.0016 - m.x * 0.006), up = (on ? abs(w) * amp : w * 0.8) + (wv > 0.8 ? (wv - 0.8) * 5 * wave : 0);
      c.drawImage(F.img, (m.v * 3 + (on && hype > 18 ? m.g : 0)) * F.w, m.far * F.h, F.w, F.h, m.x - FW / 2 * m.s + (on ? w * 1.4 : 0), m.y - (FH - 3) * m.s - up * m.s, FW * m.s, FH * m.s);
    }
  }
  const toss = (c, t, hype, cols) => { if (hype < 55) return; const n = Math.round((hype - 50) * 0.7); c.globalAlpha = 0.8; for (let i = 0; i < n; i++) { const k = (t * 0.00028 + i * 0.381) % 1, x = (i * 211.7) % 1280 + sin(k * 9 + i) * 16, y = 250 - sin(k * PI) * 46 + k * k * 210; c.fillStyle = cols[i % cols.length]; c.fillRect(x, y, 5, 2 + 3 * abs(sin(t / 120 + i))); } c.globalAlpha = 1; };

  // ---------- Опасные края ----------
  const mirror = (c, fn) => { for (const s of [0, 1]) { c.save(); if (s) { c.translate(1280, 0); c.scale(-1, 1); } fn(c, s); c.restore(); } };
  function spike(c, x, y, l, a, w, col, tip) { c.save(); c.translate(x, y); c.rotate(a); const p = rough([[0, -w], [l * 0.62, -w * 0.52], [l, 0], [l * 0.62, w * 0.5], [0, w]], 0.7); form(c, p, col, [0, -w, l, w * 2], { lw: 2, lit: 0.55, dark: 0.55 }); line(c, [[4, -w * 0.3], [l * 0.86, -1]], A('#fff4dc', 0.6), 1.6); if (tip) { c.fillStyle = tip; c.fill(rough([[l * 0.7, -w * 0.42], [l, 0], [l * 0.74, w * 0.36], [l * 0.6, 1]], 1)); } c.restore(); }
  function spikes(c, col, wd, gold) {
    pool(c, 60, 522, 210, 74, '#1d1230', 0.5);
    for (const [y, k] of [[470, 0.8], [505, 0.95], [544, 1.1], [588, 1.25]]) {
      if (gold) masonry(c, -6, y - 12 * k, 116 * k, 22 * k, 22 * k, wd, { sw: 40 }); else { wood(c, -8, y - 11 * k, 122 * k, 22 * k, wd); for (const x of [18, 88]) { form(c, box(x * k, y - 13 * k, 9, 26 * k, 0.5), '#6a625e', [x * k, y - 13 * k, 9, 26 * k], { lw: 1.3 }); } }
      for (let i = 0; i < 4; i++) { const x = (6 + i * 30) * k; form(c, oval(x, y - 9 * k, 9 * k, 5 * k), T(col, -0.3), [x - 9 * k, y - 14 * k, 18 * k, 10 * k], { lw: 1.4 }); spike(c, x, y - 9 * k, (56 + (i % 2) * 14 + rr(-4, 4)) * k, -0.86 + rr(-0.12, 0.12), 6.4 * k, T(col, rr(-0.12, 0.08)), R() < 0.5 ? 'rgba(150,24,34,.85)' : 0); }
    }
    if (gold) { skull(c, 128, 556, 1.1); skull(c, 24, 616, 1.2); } else { skull(c, 134, 560, 1); }
    stain(c, 186, 526, 0.8);
  }
  const SHORE = [[-20, 448], [70, 450], [120, 462], [166, 474], [158, 492], [194, 508], [178, 526], [200, 548], [168, 566], [176, 590], [128, 612], [96, 640], [-20, 650]];
  function basin(c, deep, mid, rim, th) { // полынья или лавовый карман с толстой кромкой
    c.fillStyle = A('#1d1230', 0.3); c.fill(rough(SHORE.map((p) => [p[0] + 10, p[1] + 2]), 4)); const p = rough(SHORE, 3), q = rough(SHORE.map((v) => [v[0] - 7, v[1] + th]), 3);
    form(c, p, rim, [-20, 448, 220, 200], { lw: 2.4, lit: 0.5, dark: 0.2 }); c.save(); c.clip(p); c.fillStyle = T(rim, -0.45); c.fill(q); c.translate(-3, 4); c.fillStyle = lin(c, 0, 450, 0, 640, [deep, mid, deep]); c.fill(q); c.restore();
  }

  // ---------- Шесть арен ----------
  const gateDark = (c, x, y, w, h, glowCol) => { const p = arch(x, y, w, h); c.fillStyle = lin(c, 0, y - h, 0, y, ['#120b1c', '#2a1a30']); c.fill(p); c.save(); c.clip(p); if (glowCol) halo(c, x, y, w * 0.8, glowCol, 0.5); c.restore(); return p; };
  const grate = (c, x, y, w, h, col) => { c.save(); c.clip(arch(x, y, w, h)); for (let i = x - w / 2 + 9; i < x + w / 2; i += 15) { line(c, [[i, y - h], [i, y]], T(col, -0.75), 6); line(c, [[i + 0.6, y - h], [i + 0.6, y]], col, 3); } for (let j = y - h + 16; j < y; j += 22) { line(c, [[x - w / 2, j], [x + w / 2, j]], T(col, -0.75), 6); line(c, [[x - w / 2, j - 0.6], [x + w / 2, j - 0.6]], col, 3); } c.restore(); };
  function brazier(c, x, y, s, col) { for (const d of [-10, 0, 10]) line(c, [[x + d * 0.3 * s, y - 34 * s], [x + d * 1.4 * s, y]], T(col, -0.7), 5 * s), line(c, [[x + d * 0.3 * s, y - 34 * s], [x + d * 1.4 * s, y]], col, 2.6 * s); form(c, smooth([[x - 17 * s, y - 48 * s], [x - 13 * s, y - 32 * s], [x, y - 28 * s], [x + 13 * s, y - 32 * s], [x + 17 * s, y - 48 * s], [x, y - 45 * s]]), col, [x - 17 * s, y - 48 * s, 34 * s, 20 * s], { lw: 1.8 }); }
  const cy = (yc, k) => (x) => yc - k * Math.pow((x - 640) / 640, 2);
  function hut(c, x, y, w, h, wall, roof) { form(c, box(x, y - h, w, h, 1), wall, [x, y - h, w, h], { lw: 1.4, hatch: 12 }); form(c, rough([[x - w * 0.16, y - h + 4], [x + w * 0.2, y - h * 1.9], [x + w * 0.78, y - h * 1.95], [x + w * 1.16, y - h + 3]], 2.4), roof, [x - w * 0.16, y - h * 2, w * 1.32, h], { lw: 1.6, hatch: 26 }); c.fillStyle = '#ffcf70'; c.fillRect(x + w * 0.6, y - h * 0.7, w * 0.16, h * 0.28); c.fillStyle = T(wall, -0.8); c.fillRect(x + w * 0.22, y - h * 0.72, w * 0.2, h * 0.72); }
  function wheel(c, x, y, r, col) { c.lineWidth = r * 0.34; c.strokeStyle = T(col, -0.8); c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.lineWidth = r * 0.2; c.strokeStyle = col; c.stroke(); for (let i = 0; i < 8; i++) { const a = i * PI / 4 + 0.2; line(c, [[x, y], [x + cos(a) * r, y + sin(a) * r]], T(col, -0.75), r * 0.17); line(c, [[x, y], [x + cos(a) * r, y + sin(a) * r]], T(col, 0.05), r * 0.09); } form(c, oval(x, y, r * 0.24), col, [x - r * 0.24, y - r * 0.24, r * 0.5, r * 0.5], { lw: 1.4 }); }
  function hay(c, x, y, w, h) { form(c, smooth([[x, y], [x + w * 0.04, y - h * 0.7], [x + w * 0.4, y - h * 1.1], [x + w * 0.85, y - h * 0.85], [x + w, y], [x + w / 2, y + 3]]), '#c89a48', [x, y - h, w, h], { lw: 1.8 }); for (let i = 0; i < w * 0.9; i++) { const a = rr(0.05, 0.95), hx = x + w * a, hy = y - h * rr(0, 0.95) * (1 - Math.pow(abs(a - 0.5) * 2, 3)); line(c, [[hx, hy], [hx + rr(-10, 10), hy + rr(2, 9)]], R() < 0.5 ? '#ecca78' : '#8a6230', 1.2); } }
  function barrel(c, x, y, w, h, col = '#8a5c34') { const p = smooth([[x - w * 0.42, y], [x - w * 0.62, y - h / 2], [x - w * 0.42, y - h], [x, y - h * 1.04], [x + w * 0.42, y - h], [x + w * 0.62, y - h / 2], [x + w * 0.42, y], [x, y + h * 0.05]]); form(c, p, col, [x - w / 2, y - h, w, h], { lw: 1.8, hatch: 10 }); for (const k of [0.2, 0.78]) line(c, [[x - w * 0.47, y - h * k], [x, y - h * k + 3], [x + w * 0.47, y - h * k]], '#4a4450', 4); for (const k of [-0.2, 0.05, 0.28]) line(c, [[x + w * k, y - h * 0.95], [x + w * k * 1.25, y - h / 2], [x + w * k, y - 2]], A('#1d1230', 0.4), 1.2); }
  function mast(c, x, y, h, w, sail, o = {}) { beam(c, x, y, x + (o.tilt || 0), y - h, w, '#75553a'); for (const [k, l] of o.yards || [[0.45, 90], [0.8, 64]]) { const yy = y - h * k, xx = x + (o.tilt || 0) * k; beam(c, xx - l, yy + 3, xx + l, yy - 3, w * 0.6, '#6a4a34'); if (sail) { const p = smooth([[xx - l, yy + 2], [xx - l * 0.9, yy + 13], [xx - l * 0.45, yy + 15], [xx, yy + 10], [xx + l * 0.5, yy + 16], [xx + l * 0.92, yy + 12], [xx + l, yy - 2], [xx, yy - 3]]); form(c, p, sail, [xx - l, yy - 3, l * 2, 19], { lw: 1.6, hatch: 14 }); for (let q = -3; q <= 3; q++) line(c, [[xx + q * l / 4, yy - 3], [xx + q * l / 4 - 2, yy + 13]], T(sail, -0.6), 1.6); } } }
  const rig = (c, x0, y0, x1, y1) => { for (let i = 0; i < 4; i++) line(c, [[x0, y0], [x1 + i * 14, y1]], A('#2a1b2d', 0.7), 1.4); for (let k = 0.35; k < 1; k += 0.09) line(c, [[x0 + (x1 - x0) * k, y0 + (y1 - y0) * k], [x0 + (x1 + 42 - x0) * k, y0 + (y1 - y0) * k]], A('#2a1b2d', 0.6), 1.1); };
  function icicles(c, x0, x1, y, l) { for (let x = x0; x < x1; x += rr(5, 11)) { const h = l * rr(0.3, 1); c.fillStyle = lin(c, 0, y, 0, y + h, ['#e4f6ff', '#86b8dc']); c.beginPath(); c.moveTo(x - 3, y); c.lineTo(x + 3, y); c.lineTo(x + 0.4, y + h); c.fill(); } }
  function snowcap(c, x0, x1, y, h) { const P = [[x0, y + 3]]; for (let x = x0 + 8; x < x1 - 6; x += rr(12, 24)) P.push([x, y - h * rr(0.5, 1)]); P.push([x1, y + 3]); for (let x = x1 - 8; x > x0 + 6; x -= rr(14, 26)) P.push([x, y + h * rr(0, 0.6)]); form(c, smooth(P), '#dcebf6', [x0, y - h, x1 - x0, h * 1.6], { lw: 1.2, lit: 0.5, dark: 0.2 }); }
  const slab = (c, x, y, w, h, col, o = {}) => { const t = o.tilt || 0; form(c, rough([[x - w * 0.5, y + 4], [x - w * 0.42 + t, y - h * 0.94], [x - w * 0.05 + t, y - h], [x + w * 0.38 + t, y - h * 0.9], [x + w * 0.52, y + 4]], 2.4), col, [x - w / 2, y - h, w, h], { lw: 2.2, hatch: 26 }); c.fillStyle = A(T(col, -0.6), 0.3); c.fill(rough([[x - w * 0.42 + t, y - h * 0.94], [x - w * 0.16 + t, y - h * 0.9], [x - w * 0.1, y + 3], [x - w * 0.5, y + 3]], 2)); };
  // Базальтовые столбы
  function basalt(c, x0, x1, yf, bot, w, col, seam) { for (let x = x0; x < x1; x += w * rr(0.8, 1.1)) { const y = yf(x) + rr(-9, 9), ww = w * rr(0.95, 1.15), k = T(col, rr(-0.18, 0.1)); form(c, rough([[x, y + 5], [x + ww * 0.3, y], [x + ww * 0.8, y + 1], [x + ww, y + 6], [x + ww, bot], [x, bot]], 1), k, [x, y, ww, bot - y], { lw: 1.7, lit: 0.22, dark: 0.45 }); c.fillStyle = A(T(k, 0.35), 0.35); c.fill(rough([[x, y + 5], [x + ww * 0.3, y], [x + ww * 0.8, y + 1], [x + ww, y + 6], [x + ww * 0.6, y + 9]], 0.6)); c.fillStyle = A('#1d1230', 0.3); c.fillRect(x + 1, y + 8, ww * 0.34, bot - y); for (let q = y + rr(18, 50); q < bot; q += rr(26, 60)) line(c, [[x + 1, q], [x + ww * 0.4, q + 4], [x + ww, q]], A('#1d1230', 0.55), 1.6); if (seam && R() < seam) { crack(c, x + ww, bot, (bot - y) * rr(0.5, 1), -PI / 2, '#b3301e', 4); } } }
  // Ярус Колизея с арками по дуге
  function tier(c, y, h, k, n, col, o = {}) {
    const f = cy(y, k); masonry(c, -30, 0, 1350, h, h / 5, col, { yo: f, sw: 34 }); const st = 1300 / n;
    for (let i = 0; i < n; i++) { const x = -10 + st * (i + 0.5), b = f(x) + h - 5; if (o.skip && o.skip(x)) continue; const p = arch(x, b, st * 0.56, h * 0.74); c.strokeStyle = T(col, -0.65); c.lineWidth = 7; c.stroke(p); c.strokeStyle = T(col, 0.25); c.lineWidth = 3.4; c.stroke(p); gateDark(c, x, b, st * 0.56, h * 0.74, o.glow && R() < o.glow ? '#ff3a24' : 0); const px = x + st / 2; form(c, box(px - 5, f(px) + 4, 10, h - 6, 0.5), T(col, 0.12), [px - 5, f(px), 10, h], { lw: 1.4 }); }
    for (const [d, w, kcol] of [[2, 11, T(col, -0.7)], [0, 7, T(col, 0.18)], [-2, 2, T(col, 0.6)]]) { c.strokeStyle = kcol; c.lineWidth = w; c.beginPath(); for (let x = -10; x <= 1310; x += 40) c.lineTo(x, f(x) + d); c.stroke(); }
  }
  function statue(c, x, y, s, col, horns) { // император, чем дальше от людей, тем рогатее
    form(c, box(x - 11 * s, y - 8 * s, 22 * s, 9 * s, 0.4), T(col, -0.1), [x - 11 * s, y - 8 * s, 22 * s, 9 * s], { lw: 1.4 }); form(c, smooth([[x - 9 * s, y - 8 * s], [x - 8 * s, y - 34 * s], [x - 11 * s, y - 48 * s], [x, y - 54 * s], [x + 11 * s, y - 48 * s], [x + 8 * s, y - 32 * s], [x + 9 * s, y - 8 * s]]), col, [x - 11 * s, y - 54 * s, 22 * s, 46 * s], { lw: 1.6, hatch: 12 });
    line(c, [[x + 8 * s, y - 46 * s], [x + 17 * s, y - 56 * s], [x + 16 * s, y - 72 * s]], T(col, -0.8), 7 * s); line(c, [[x + 8 * s, y - 46 * s], [x + 17 * s, y - 56 * s], [x + 16 * s, y - 72 * s]], T(col, 0.2), 4.4 * s); line(c, [[x + 16 * s, y - 10 * s], [x + 16 * s, y - 88 * s]], '#c8963c', 2 * s); if (horns) for (const q of [-1, 1]) form(c, smooth([[x + q * 4 * s, y - 64 * s], [x + q * 13 * s, y - 68 * s], [x + q * 12 * s, y - 82 * s], [x + q * 7 * s, y - 72 * s]]), T(col, -0.25), [x - 13 * s, y - 82 * s, 26 * s, 20 * s], { lw: 1.2 }); form(c, oval(x, y - 61 * s, 6.4 * s, 7.6 * s), col, [x - 6 * s, y - 69 * s, 13 * s, 15 * s], { lw: 1.5 });
  }
  // Разлом с огнём Бездны: свет запечён, пульс добавляет кадр
  function rift(c, x, y, len, a, w) { const r0 = R; const s = Math.floor(R() * 1e6) + 7; taper = 1; for (const [col, k] of [[A('#1d1230', 0.75), 2.4], ['#7a1030', 1.5], ['#ff4a24', 0.8], ['#ffc27a', 0.3]]) { R = seeded(s); crack(c, x, y, len, a, col, w * k); } taper = 0; R = r0; }

  // ---------- Амфитеатр: общий каркас всех арен ----------
  const curve = (c, f, d, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let x = -20; x <= 1310; x += 30) c.lineTo(x, f(x) + d); c.stroke(); };
  const brim = cy(440, -22), rim = cy(350, 16); // кромка овального песка и верх стены
  function column(c, x, y0, y1, w, col, cap = T(col, 0.14)) { form(c, rough([[x - w * 0.42, y0 + 6], [x + w * 0.42, y0 + 6], [x + w * 0.5, y1 - 6], [x - w * 0.5, y1 - 6]], 0.6), T(col, 0.08), [x - w / 2, y0, w, y1 - y0], { lw: 1.9 }); for (const d of [-0.2, 0.08]) line(c, [[x + w * d, y0 + 12], [x + w * d, y1 - 10]], A('#2a1b3d', 0.3), 1.4); form(c, box(x - w * 0.68, y0, w * 1.36, 8, 0.5), cap, [x - w * 0.7, y0, w * 1.4, 8], { lw: 1.6 }); form(c, box(x - w * 0.64, y1 - 8, w * 1.28, 9, 0.5), col, [x - w * 0.7, y1 - 8, w * 1.4, 9], { lw: 1.6 }); }
  function galea(c, x, y, s, col = '#c89a4a', crest = '#a8302c') { // шлем гладиатора: гребень, поля, решётка
    form(c, smooth([[x - 4 * s, y - 14 * s], [x - 5 * s, y - 27 * s], [x, y - 32 * s], [x + 5 * s, y - 27 * s], [x + 4 * s, y - 14 * s]]), crest, [x - 6 * s, y - 32 * s, 12 * s, 20 * s], { lw: 1.5, hatch: 5 });
    form(c, smooth([[x - 13 * s, y + 2 * s], [x - 13 * s, y - 12 * s], [x, y - 21 * s], [x + 13 * s, y - 12 * s], [x + 13 * s, y + 2 * s], [x + 9 * s, y + 17 * s], [x, y + 22 * s], [x - 9 * s, y + 17 * s]]), col, [x - 13 * s, y - 20 * s, 26 * s, 42 * s], { lw: 1.7, lit: 0.45 });
    form(c, rough([[x - 21 * s, y - 2 * s], [x - 12 * s, y - 8 * s], [x + 12 * s, y - 8 * s], [x + 21 * s, y - 2 * s], [x + 12 * s, y - 2 * s], [x - 12 * s, y - 2 * s]], 0.4), T(col, 0.12), [x - 21 * s, y - 8 * s, 42 * s, 7 * s], { lw: 1.6 }); c.fillStyle = '#2a1826'; for (const q of [-1, 1]) for (const [dx, dy] of [[3, 3], [7, 3], [3, 8], [7, 8], [3, 13]]) c.fill(oval(x + q * dx * s, y + dy * s, 1.5 * s));
  }
  function vexillum(c, x, y, h, s, cloth, metal = '#d0a048') { // штандарт с орлом
    line(c, [[x, y], [x, y - h]], '#38242e', 6 * s); line(c, [[x + 0.6, y], [x + 0.6, y - h]], '#94704c', 3 * s); const t = y - h; line(c, [[x - 19 * s, t + 12 * s], [x + 19 * s, t + 12 * s]], '#38242e', 6 * s); line(c, [[x - 19 * s, t + 12 * s], [x + 19 * s, t + 12 * s]], metal, 3 * s);
    form(c, smooth([[x - 16 * s, t + 14 * s], [x + 16 * s, t + 14 * s], [x + 17 * s, t + 34 * s], [x + 15 * s, t + 54 * s], [x, t + 50 * s], [x - 15 * s, t + 55 * s], [x - 14 * s, t + 34 * s]]), cloth, [x - 17 * s, t + 14 * s, 34 * s, 40 * s], { lw: 1.8, hatch: 8 }); c.strokeStyle = metal; c.lineWidth = 2 * s; c.beginPath(); c.arc(x, t + 32 * s, 8 * s, -1.1, 4.2); c.stroke(); line(c, [[x - 12 * s, t + 46 * s], [x + 12 * s, t + 46 * s]], metal, 1.6 * s);
    form(c, smooth([[x, t - 2 * s], [x - 8 * s, t - 4 * s], [x - 21 * s, t - 17 * s], [x - 9 * s, t - 13 * s], [x - 3 * s, t - 18 * s], [x + 2 * s, t - 19 * s], [x + 9 * s, t - 13 * s], [x + 21 * s, t - 17 * s], [x + 8 * s, t - 4 * s]]), metal, [x - 21 * s, t - 19 * s, 42 * s, 18 * s], { lw: 1.6, lit: 0.5 });
  }
  function boss(c, x, y, col) { form(c, oval(x, y, 20), T(col, -0.12), [x - 20, y - 20, 40, 40], { lw: 2 }); form(c, oval(x, y, 14), col, [x - 14, y - 14, 28, 28], { lw: 1.2, lit: 0.42 }); for (let i = 0; i < 8; i++) { c.fillStyle = T(col, 0.45); c.fill(oval(x + cos(i * PI / 4) * 17, y + sin(i * PI / 4) * 17, 1.7)); } form(c, oval(x, y, 5), T(col, 0.15), [x - 5, y - 5, 10, 10], { lw: 1.3 }); }
  function seats(c, dk, lt, aisle) {
    for (let j = 0; j < 5; j++) { const f = cy(230 + j * 32, 30 - j * 2); c.fillStyle = mx(dk, lt, j / 4); c.beginPath(); c.moveTo(-10, 460); for (let x = -10; x <= 1310; x += 40) c.lineTo(x, f(x)); c.lineTo(1310, 460); c.fill(); curve(c, f, 3, 3, A('#1d1230', 0.22)); curve(c, f, 0, 2.4, A('#ffe2ad', 0.35)); }
    for (const x of [180, 390, 890, 1100]) for (let j = 0; j < 9; j++) { c.fillStyle = j % 2 ? T(aisle, -0.2) : aisle; c.fillRect(x - 11 - j * 0.6, cy(230 + j * 16, 28)(x), 22 + j * 1.2, 16); }
  }
  // Велариум: полотнища между мачтами по кромке
  function velarium(c, y, k, drop, a, b, zones, o = {}) {
    const f = cy(y, k); for (const [x0, x1] of zones) { const n = Math.round((x1 - x0) / 74), st = (x1 - x0) / n; for (let i = 0; i < n; i++) { const X = x0 + i * st, Y0 = f(X), Y1 = f(X + st), d = drop * (o.torn ? rr(0.55, 1.1) : 1), p = new Path2D(`M${X} ${Y0} Q${X + st / 2} ${(Y0 + Y1) / 2 + 9} ${X + st} ${Y1} L${X + st - 2} ${Y1 + d} Q${X + st * 0.75} ${(Y0 + Y1) / 2 + d + 13} ${X + st / 2} ${(Y0 + Y1) / 2 + d + 3} Q${X + st * 0.25} ${(Y0 + Y1) / 2 + d + 13} ${X + 2} ${Y0 + d} Z`);
      form(c, p, i % 2 ? a : b, [X, Y0, st, d + 12], { lw: 1.8, hatch: 7 }); c.save(); c.clip(p); for (const q of [0.3, 0.62]) { c.fillStyle = A(i % 2 ? b : a, 0.55); c.fillRect(X + st * q, Y0 - 12, st * 0.12, d + 40); } c.fillStyle = A('#1d1230', 0.22); c.fillRect(X, Math.max(Y0, Y1) + d - 7, st, 26); c.restore(); if (o.torn && R() < 0.4) form(c, box(X + st * 0.35, Y0 + d * 0.4, 17, 14, 1.4), T(a, -0.3), [X + st * 0.35, Y0 + d * 0.4, 17, 14], { lw: 1 }); }
      for (let i = 0; i <= n; i++) { const X = x0 + i * st, Y = f(X); line(c, [[X, Y + drop + 14], [X, Y - 24]], '#38242e', 6); line(c, [[X + 0.6, Y + drop + 14], [X + 0.6, Y - 24]], '#94704c', 3); } }
  }
  const HOLD = [275, 1005], SHIELDS = [48, 156, 394, 886, 1124, 1232], DRAPES = [90, 201, 322, 932, 1053, 1164];
  function podium(c, o) { // стена арены: кладка, карниз, боковые решётки, бронзовые щиты
    masonry(c, -30, 0, 1350, 126, 32, o.stone, { yo: rim, sw: 86, alt: o.alt }); c.fillStyle = A(o.paint || '#8e3a34', 0.34); c.beginPath(); for (let x = -20; x <= 1310; x += 30) c.lineTo(x, rim(x) + 66); for (let x = 1300; x >= -30; x -= 30) c.lineTo(x, 480); c.fill();
    curve(c, rim, 66, 3, A('#ffe2ad', 0.3)); curve(c, rim, 3, 15, T(o.stone, -0.7)); curve(c, rim, 0, 11, T(o.stone, 0.24)); curve(c, rim, -4, 2.4, T(o.stone, 0.62));
    for (const x of HOLD) { const y = brim(x) + 3; roundel(c, x, y, 72, 74, o); } for (const x of SHIELDS) boss(c, x, rim(x) + 42, o.metal);
  }
  function roundel(c, x, y, w, h, o) { const p = arch(x, y, w, h); for (const [k, q] of [[T(o.stone, -0.7), 15], [T(o.stone, 0.22), 10], [T(o.stone, 0.55), 1.8]]) { c.strokeStyle = k; c.lineWidth = q; c.stroke(p); } gateDark(c, x, y, w, h, o.glow); grate(c, x, y, w, h, o.iron || '#8a7c74'); }
  function lodge(c, ci, o) { // ложа распорядителя над главными воротами
    masonry(c, 512, 262, 256, 190, 30, T(o.stone, 0.08), { sw: 64 }); c.fillStyle = T(o.cloth, -0.72); c.fillRect(538, 184, 204, 84); for (let i = 0; i < 6; i++) { const x = 540 + i * 34; form(c, smooth([[x, 182], [x + 34, 182], [x + 30, 226], [x + 33, 268], [x + 4, 268], [x + 7, 226]]), T(o.cloth, -0.42), [x, 182, 34, 86], { lw: 1.2, rim: 0.4 }); }
    if (o.tent) { for (const x of [528, 752]) wood(c, x - 6, 158, 12, 108, '#8a6040'); const w = 288 / 8; for (let i = 0; i < 8; i++) { const x = 496 + i * w, p = new Path2D(`M${x + (4 - i) * 5} 134 L${x + w + (3 - i) * 5} 134 L${x + w} 176 Q${x + w / 2} 194 ${x} 176 Z`); form(c, p, i % 2 ? o.cloth2 : o.cloth, [x, 134, w, 54], { lw: 1.9, hatch: 6 }); } line(c, [[514, 134], [766, 134]], '#38242e', 6); line(c, [[514, 133], [766, 133]], o.metal, 3); }
    else { for (const x of [530, 750]) column(c, x, 170, 268, 21, o.stone, o.metal); form(c, rough([[498, 172], [640, 122], [782, 172]], 1.4), T(o.stone, 0.1), [498, 122, 284, 50], { lw: 2.6, hatch: 24 }); form(c, rough([[536, 167], [640, 131], [744, 167]], 1), T(o.cloth, -0.14), [536, 131, 208, 36], { lw: 1.4 }); c.strokeStyle = o.metal; c.lineWidth = 3.4; for (const q of [-1, 1]) for (let i = 0; i < 6; i++) dab(c, 640 + q * (8 + i * 3.4), 162 - i * 3.6, 9, 4, T(o.metal, 0.1)); galea(c, 640, 154, 0.44, o.metal, o.cloth); }
    // трон и распорядитель игр; в Столице император
    form(c, smooth([[612, 270], [610, 222], [618, 204], [640, 198], [662, 204], [670, 222], [668, 270]]), o.throne || '#8e2038', [610, 198, 60, 72], { lw: 2.2, hatch: 10 }); for (const x of [612, 668]) { line(c, [[x, 270], [x, 214]], T(o.metal, -0.7), 7); line(c, [[x, 270], [x, 214]], o.metal, 4); form(c, oval(x, 211, 5), o.metal, [x - 5, 206, 10, 10], { lw: 1.4 }); }
    c.save(); c.translate(640, 296); c.scale(0.86, 0.86); person(c, ci, ci === 5 ? 0 : 5, 0); c.restore(); if (ci === 5) for (let i = -2; i <= 2; i++) line(c, [[640 + i * 4, 219], [640 + i * 5.2, 211]], '#ffce50', 2.6);
    for (const [x, v] of [[574, 1], [706, 3]]) { c.save(); c.translate(x, 296); c.scale(0.78, 0.78); person(c, ci, v, 0); c.restore(); }
    form(c, box(500, 262, 280, 16, 0.8), T(o.stone, 0.26), [500, 262, 280, 16], { lw: 2.2 }); for (let i = 0; i < 5; i++) { const x = 516 + i * 50; form(c, smooth([[x, 278], [x + 48, 278], [x + 38, 296], [x + 24, 302], [x + 10, 296]]), i % 2 && o.tent ? o.cloth2 : o.cloth, [x, 278, 48, 24], { lw: 1.8, hatch: 6 }); }
    // главные ворота с подъёмной решёткой
    const p = arch(640, 445, 128, 119); for (const [k, w] of [[T(o.stone, -0.72), 21], [T(o.stone, 0.2), 14], [o.metal, 4], [T(o.metal, 0.5), 1.4]]) { c.strokeStyle = k; c.lineWidth = w; c.stroke(p); } gateDark(c, 640, 445, 128, 119, o.glow || '#c87a3a'); grate(c, 640, 445, 128, 119, o.iron || '#8a7c74'); galea(c, 640, 326, 0.86, o.metal, o.cloth);
  }
  function plinths(c, o) { for (const x of [500, 780]) { form(c, box(x - 18, 416, 36, 32, 0.8), T(o.stone, 0.06), [x - 18, 416, 36, 32], { lw: 2 }); statue(c, x, 418, 1.15, o.metal); vexillum(c, x + (x < 640 ? -40 : 40), 452, 128, 0.98, o.cloth, o.metal); } }
  // Песок внутри овала; тень от стены ложится по кромке
  function sand(c, a, b, d, o, more) { c.save(); c.beginPath(); c.moveTo(-20, 730); for (let x = -20; x <= 1310; x += 20) c.lineTo(x, brim(x)); c.lineTo(1310, 730); c.clip(); ground(c, 436, a, b, d, o); for (const [w, al] of [[46, 0.12], [28, 0.16], [12, 0.26]]) curve(c, brim, 0, w, A('#1d1230', al)); pool(c, 690, 560, 500, 112, '#ffe2ad', 0.24); if (more) more(); c.restore(); }
  function relics(c, o = {}) { // следы боёв: кровь, волок, брошенное оружие
    stain(c, 486, 560, 1); stain(c, 846, 470, 0.7); stain(c, 930, 574, 0.9); c.strokeStyle = 'rgba(96,20,28,.13)'; c.lineWidth = 15; c.beginPath(); c.moveTo(640, 452); c.quadraticCurveTo(700, 500, 850, 474); c.stroke(); for (let i = 0; i < 5; i++) { c.strokeStyle = A('#3a2230', 0.12); c.lineWidth = 2; c.beginPath(); const x = rr(300, 900), y = rr(560, 680); c.moveTo(x, y); c.quadraticCurveTo(x + rr(40, 90), y - 8, x + rr(110, 190), y + rr(-6, 6)); c.stroke(); }
    const bl = (x, y, a, l) => { dab(c, x + 8, y + 5, l * 1.2, 5, A('#1d1230', 0.3)); c.save(); c.translate(x, y); c.rotate(a); form(c, rough([[0, -2.6], [l * 0.8, -2.4], [l, 0], [l * 0.8, 2.4], [0, 2.6]], 0.4), '#a4aab0', [0, -3, l, 6], { lw: 1.4 }); line(c, [[0, -6], [0, 6]], '#a8803c', 3.4); line(c, [[-11, 0], [0, 0]], '#5a3a30', 4); c.restore(); }; bl(456, 466, 0.16, 40); bl(1010, 640, 2.9, 62);
    dab(c, 1006, 472, 50, 6, A('#1d1230', 0.34)); c.save(); c.translate(1000, 464); c.scale(1, 0.42); c.rotate(-0.3); form(c, box(-17, -24, 34, 48, 1), o.cloth || '#9a3430', [-17, -24, 34, 48], { lw: 2 }); form(c, oval(0, 0, 6), '#c89a4a', [-6, -6, 12, 12], { lw: 1.4 }); c.restore(); dab(c, 262, 650, 60, 8, A('#1d1230', 0.3)); c.save(); c.translate(258, 634); c.rotate(-1.2); galea(c, 0, 0, 0.95, '#a08458', o.cloth); c.restore();
    for (const [x, y] of [[436, 452], [806, 456]]) { line(c, [[x, y], [x + 7, y - 25]], '#5a3a30', 2.6); line(c, [[x + 5, y - 19], [x + 11, y - 28]], '#d8ccb0', 3); }
  }
  const ruin = (c, pts, fn) => { const p = rough(pts, 3.4); c.save(); c.clip(p); fn(); c.restore(); c.strokeStyle = '#33222e'; c.lineWidth = 3; c.stroke(p); };
  const stand = (o) => { const g = (x) => abs(x - 640) < 130, a = (x) => g(x) || [180, 390, 890, 1100].some((q) => abs(x - q) < 15); row(o, 0, 1280, 31, cy(268, 30), 0.52, 2, a); row(o, 6, 1280, 33, cy(300, 27), 0.58, 2, a); row(o, 0, 1280, 36, cy(336, 24), 0.67, 1, a); row(o, 8, 1280, 40, cy(376, 20), 0.77, 0, g); };
  const hung = (c, t, a, b, m) => DRAPES.forEach((x, i) => drape(c, x, rim(x) + 7, 26, 66, t, i % 2 ? a : b, m));
  const torches = (c, t, pal) => { flame(c, 518, 336, 0.55, t, pal); flame(c, 798, 336, 0.55, t + 200, pal); };

  const S = [
    { // Пыльная Яма: бедный деревянный амфитеатр среди полей
      y0: 236, y1: 410, toss: ['#ecca78', '#8a9a4a', '#c8583c'], o: { stone: '#b08a62', alt: '#9a7a5a', cloth: '#a84a38', cloth2: '#dcc698', metal: '#b08040', iron: '#7d6a5c', tent: 1, throne: '#7a5236' },
      back(c) {
        sky(c, ['#b9684a', '#e09a58', '#f6cf8c', '#f8e0ae'], 250, 46, '#fff0c8'); halo(c, 940, 146, 330, '#fff2c0', 0.85); c.fillStyle = '#fff6d6'; c.fill(oval(940, 146, 28)); cloud(c, 420, 140, 0.9, '#f2c08a'); cloud(c, 1160, 130, 0.9, '#eeb27c'); cloud(c, 90, 130, 1, '#dc9a6a');
        for (const [y, h, k, q] of [[222, 34, '#cb9c66', 1], [240, 28, '#a9904e', 5]]) { const Q = [[-20, 330]]; for (let x = -20; x <= 1300; x += 40) Q.push([x, y - h * (0.5 + 0.5 * sin(x / 150 + q))]); Q.push([1300, 330]); form(c, smooth(Q), k, [0, y - h, 1280, 100], { lw: 1.3, lit: 0.2, dark: 0.2 }); } for (let i = 0; i < 40; i++) { const x = rr(0, 1280), q = rr(7, 14), k = pick(['#7d8246', '#8f8a48', '#6d7440']); c.fillStyle = T(k, -0.3); c.fill(oval(x - 1, 233, q, q * 0.7)); c.fillStyle = k; c.fill(oval(x, 231, q, q * 0.65)); }
        form(c, rough([[298, 238], [310, 152], [338, 152], [350, 238]], 1), '#a8805a', [298, 152, 52, 86], { lw: 1.8, hatch: 24 }); form(c, rough([[304, 154], [324, 128], [344, 154]], 1), '#7a4a34', [304, 128, 40, 26], { lw: 1.8 }); hut(c, 420, 228, 40, 20, '#b08658', '#8a6838'); hut(c, 822, 230, 44, 21, '#b88a5c', '#94703c'); mist(c, 226, 26, '#f6d49a', 0.4);
        seats(c, '#6d4a38', '#94694a', '#b08a60');
        // деревянная галерея: столбы и подкосы складываются в арки
        const f = cy(176, 32); for (let i = 0; i <= 20; i++) { const x = -10 + i * 65; if (abs(x - 640) < 140) continue; for (const q of [-1, 1]) beam(c, x, f(x) + 34, x + q * 25, f(x + q * 25) + 6, 6, '#7d5638'); wood(c, x - 5, f(x), 10, 62, '#94683f', { bare: 1 }); } for (let i = 0; i < 20; i++) { const x = -10 + i * 65; if (abs(x + 32 - 640) < 130) continue; beam(c, x - 3, f(x), x + 68, f(x + 65), 10, '#a0744a'); beam(c, x - 3, f(x) + 52, x + 68, f(x + 65) + 52, 6, '#7d5638'); }
        velarium(c, 138, 16, 36, '#d0b888', '#b06a48', [[-20, 262], [1036, 1310]], { torn: 1 });
      },
      crowd: stand,
      front(c) {
        const o = this.o; podium(c, o); for (let x = -10; x < 1290; x += 62) if (abs(x - 640) > 150) wood(c, x, rim(x) + 2, 10, 122, '#8a6040', { bare: 1 }); lodge(c, 0, o); for (const x of [508, 772]) { form(c, box(x - 18, 416, 36, 34, 1), T(o.stone, -0.05), [x - 18, 416, 36, 34], { lw: 2 }); vexillum(c, x, 418, 98, 1, o.cloth, o.metal); }
        sand(c, '#b07c4a', '#d2a566', '#8a5c3a', { n: 480 }, () => { relics(c, o); for (let i = 0; i < 70; i++) { const x = rr(0, 1280), y = rr(456, 715); if (abs(x - 640) < 420 && y < 600 && R() < 0.7) continue; line(c, [[x, y], [x + rr(-11, 11), y + rr(-4, 4)]], A('#ecca78', 0.6), 1.5); } });
        wheel(c, 156, 436, 23, '#8a5e3c'); hay(c, 336, 462, 76, 22); barrel(c, 1090, 462, 32, 42); barrel(c, 1124, 466, 32, 40, '#94683f'); hay(c, -40, 612, 130, 46); barrel(c, 1258, 600, 66, 96, '#7d5236'); line(c, [[1196, 594], [1218, 440]], '#4a2c2c', 8); line(c, [[1196, 594], [1218, 440]], '#a87a4c', 4.4); for (const d of [-12, 0, 12]) line(c, [[1218, 444], [1218 + d, 432], [1221 + d, 402]], '#8e8a90', 3.4);
      },
      anim(c, t) { rotor(c, 324, 150, t, 0.66); },
      live(c, t, h) {
        hung(c, t, '#a84a38', '#c0a060', '#e8d098');
        for (const [x0, q] of [[430, 0], [870, 2]]) { const w = t / 3000 + q, x = x0 + sin(w) * 34, d = cos(w) > 0 ? 1 : -1, pk = sin(t / 230 + q) > 0.3 ? 5 : 0, run = h > 70 ? abs(sin(t / 80)) * 5 : 0; const hen = still('hen' + q + pk, -18, -28, 40, 36, (c) => { line(c, [[-2, -4], [-3, 3]], '#c88a3a', 1.8); line(c, [[3, -4], [4, 3]], '#c88a3a', 1.8); c.beginPath(); c.moveTo(-15, -19); c.quadraticCurveTo(-8, -9, 2, -13); c.lineTo(8, -20 + pk); c.quadraticCurveTo(13, -22 + pk, 13, -16 + pk); c.quadraticCurveTo(12, -2, 0, -2); c.quadraticCurveTo(-12, -2, -15, -19); c.lineWidth = 2.4; c.strokeStyle = '#4a2c30'; c.stroke(); c.fillStyle = q ? '#a85a38' : '#e4d6b8'; c.fill(); c.fillStyle = '#c03a30'; c.beginPath(); c.arc(10, -22 + pk, 2.8, 0, 7); c.fill(); c.fillStyle = '#e0a040'; c.beginPath(); c.moveTo(13, -19 + pk); c.lineTo(19, -17 + pk); c.lineTo(13, -15 + pk); c.fill(); }); c.save(); c.translate(x, 462 - run); c.scale(d, 1); play(c, hen, 0, 0, 0); c.restore(); }
        drift(c, t, 34, 0.012, -0.004, 0.8, 2, '#fff0c0', 0.5, { y0: 200 });
      },
    },
    { // Порт Крюк: просоленный амфитеатр у моря, велариум из парусов
      y0: 236, y1: 410, toss: ['#d0c8b0', '#a8483c', '#e0b84a'], o: { stone: '#9aa298', alt: '#a89c88', paint: '#3f6a74', cloth: '#3f6f80', cloth2: '#ddd4ba', metal: '#b08c50', iron: '#7a7470', tent: 1, throne: '#6a4a38' },
      back(c) {
        sky(c, ['#3d6a80', '#6fa3ac', '#b4cfc4', '#ecdfb8'], 190, 60, '#eef6ea'); halo(c, 900, 110, 300, '#fff0c4', 0.7); cloud(c, 420, 128, 1, '#c4d2c8'); cloud(c, 880, 140, 0.9, '#dcd8bc', 0.85); cloud(c, 120, 110, 1.3, '#7d9ea4', 0.9); ridge(c, 184, 22, 150, '#7fa3a4', { j: 2 }); c.fillStyle = lin(c, 0, 180, 0, 260, ['#9cc2ba', '#4d8890']); c.fillRect(0, 180, 1280, 100); for (let i = 0; i < 160; i++) { const y = rr(183, 236); dab(c, rr(250, 1030), y, rr(10, 40), 2, A(R() < 0.5 ? '#e4f0dc' : '#1f4a5a', 0.32)); }
        form(c, rough([[386, 196], [402, 184], [440, 182], [462, 196]], 2), '#6a7a78', [386, 182, 76, 14], { lw: 1.5 }); form(c, rough([[414, 186], [418, 128], [434, 128], [438, 186]], 0.8), '#d8cdb4', [414, 128, 24, 58], { lw: 1.6 }); for (const y of [138, 160]) { c.fillStyle = '#a8503f'; c.fillRect(417, y, 18, 10); } form(c, box(416, 114, 20, 15, 0.5), '#ffe9a8', [416, 114, 20, 15], { lw: 1.5 }); form(c, rough([[412, 115], [426, 103], [440, 115]], 0.6), '#8a4038', [412, 103, 28, 12], { lw: 1.4 });
        mast(c, 862, 206, 74, 4, '#d8d0b8', { yards: [[0.38, 24], [0.74, 17]] }); form(c, rough([[820, 200], [900, 200], [914, 193], [894, 216], [830, 216]], 0.6), '#5e5654', [820, 193, 94, 23], { lw: 1.6 });
        for (const x of [40, 208, 1072, 1240]) mast(c, x, 240, 210, 9, '#d0c4a4', { yards: [[0.62, 86]] });
        ruin(c, [[-20, 130], [240, 153], [256, 168], [296, 172], [312, 190], [346, 200], [360, 262], [-20, 262]], () => tier(c, 172, 60, 32, 19, '#a0a69a')); ruin(c, [[1300, 130], [1036, 153], [1020, 168], [984, 172], [966, 196], [934, 206], [918, 262], [1300, 262]], () => tier(c, 172, 60, 32, 19, '#a0a69a'));
        seats(c, '#4f5a62', '#7d8684', '#a8a89a'); velarium(c, 132, 14, 38, '#e0d8c0', '#b8c0b4', [[-20, 240], [1044, 1310]], { torn: 1 }); rig(c, 210, 40, 250, 170); rig(c, 1070, 40, 1000, 170);
      },
      crowd: stand,
      front(c) {
        const o = this.o; podium(c, o); for (let i = 0; i < 40; i++) dab(c, rr(0, 1280), rr(416, 446), rr(20, 60), 5, A('#4f7a62', 0.32)); lodge(c, 1, o); plinths(c, o);
        sand(c, '#947f64', '#c2aa80', '#7a644e', { n: 440 }, () => { for (const [x, y, w] of [[330, 606, 120], [900, 640, 150], [560, 672, 110], [760, 470, 70]]) { pool(c, x, y, w, w * 0.15, '#5a8e98', 0.75); dab(c, x + 10, y - 2, w * 0.8, 3, A('#e4f0dc', 0.4)); } relics(c, o); });
        mirror(c, () => spikes(c, '#9aa3a8', '#6d5040')); barrel(c, 340, 462, 30, 42, '#6d5444'); for (const [x, y, w, h] of [[940, 424, 40, 36], [1080, 434, 34, 30]]) { form(c, box(x, y, w, h, 1), '#a07c50', [x, y, w, h], { lw: 1.8, hatch: 10 }); beam(c, x + 4, y + h - 4, x + w - 4, y + 4, 6, '#866440'); }
      },
      live(c, t) {
        for (let i = 0; i < 22; i++) { const y = 186 + (i * 37 % 40), x = (i % 2 ? 366 : 786) + (i * 83 % 128) + sin(t / 900 + i) * 8; c.globalAlpha = 0.25 + 0.3 * sin(t / 500 + i * 2); if (c.globalAlpha > 0.05 && (x < 384 || x > 464) && (x < 818 || x > 912)) glint(c, x, y, 16, 2, '#f0f6e0'); } c.globalAlpha = 1;
        const a = sin(t / 1600); shine(c, 426, 121, 34 + 18 * abs(a), '#ffe9a8', 0.5 + 0.3 * a); for (const q of [-1, 1]) shine(c, 426 + q * a * 50, 121, 34 + 70 * abs(a), '#ffe9a8', 0.3, 11);
        for (let i = 0; i < 5; i++) gull(c, ((t * 0.02 * (1 + i * 0.15) + i * 290) % 1400) - 60, 122 + i * 12 + sin(t / 800 + i) * 10, t, i); hung(c, t, '#3f6f80', '#a8483c', '#e0d0a0'); torches(c, t); drift(c, t, 22, 0.05, 0.012, 0.7, 1.5, '#eaf6f0', 0.45, { y0: 200 });
      },
    },
    { // Стужгард: обледенелый амфитеатр под сиянием
      y0: 236, y1: 410, toss: ['#e4f6ff', '#9fc8e4', '#c8d8e4'], o: { stone: '#8498b2', alt: '#94a0b0', paint: '#4a5a8a', cloth: '#7a3448', cloth2: '#c4d0dc', metal: '#b8a06a', iron: '#6a7486', glow: '#5a8ac0', throne: '#4a4a78' },
      back(c) {
        sky(c, ['#141a3e', '#26386a', '#4a6a98', '#93b4cc'], 230, 30, '#9ac0e0'); c.fillStyle = '#e8f4ff'; for (let i = 0; i < 120; i++) { c.globalAlpha = rr(0.2, 0.9); c.fillRect(rr(0, 1280), rr(0, 150), rr(1, 2.2), rr(1, 2.2)); } c.globalAlpha = 1; halo(c, 900, 128, 110, '#d8ecff', 0.6); c.fillStyle = '#eef6ff'; c.fill(oval(900, 128, 17)); c.fillStyle = A('#a8c0dc', 0.6); c.fill(oval(895, 131, 4)); ridge(c, 232, 118, 170, '#5c78a4', { snow: '#dcecfa', lit: '#c8dcf2' }); mist(c, 200, 34, '#a4c2dc', 0.4);
        tier(c, 180, 54, 32, 21, '#8ea2ba', { skip: (x) => abs(x - 640) < 90 }); const f = cy(180, 32); for (let x = -20; x < 1300; x += 62) if (abs(x + 31 - 640) > 120) { snowcap(c, x, x + 66, f(x + 31) + 1, 11); icicles(c, x + 4, x + 58, f(x + 31) + 7, 17); }
        seats(c, '#56688c', '#8ea4c2', '#b4c4d6'); for (let j = 0; j < 5; j++) { const g = cy(230 + j * 32, 30 - j * 2); for (let i = 0; i < 16; i++) { const x = rr(0, 1280); dab(c, x, g(x) + 3, rr(30, 90), 5, A('#e8f4fc', 0.75)); } } velarium(c, 134, 14, 36, '#c4d0dc', '#7a5068', [[-20, 262], [1020, 1310]], { torn: 1 }); for (const [a, b] of [[-20, 262], [1020, 1310]]) for (let x = a; x < b; x += 72) snowcap(c, x + 6, x + 66, cy(134, 14)(x + 36) + 7, 8);
      },
      crowd: stand,
      front(c) {
        const o = this.o; podium(c, o); for (let x = -20; x < 1300; x += 60) if (abs(x + 30 - 640) > 140) { icicles(c, x, x + 56, rim(x + 30) + 7, 22); snowcap(c, x, x + 64, rim(x + 30) - 3, 8); } for (let i = 0; i < 26; i++) { const x = rr(0, 1280); if (abs(x - 640) < 150) continue; c.fillStyle = A('#d4ecfa', 0.4); c.fill(rough([[x, 372], [x + rr(20, 50), 368], [x + rr(10, 40), rr(400, 440)], [x + 4, 420]], 4)); }
        lodge(c, 2, o); snowcap(c, 500, 646, 142, 9); snowcap(c, 634, 780, 142, 9); snowcap(c, 604, 676, 126, 10); icicles(c, 504, 776, 176, 15); icicles(c, 506, 774, 279, 14); plinths(c, o); for (const x of [500, 780]) snowcap(c, x - 21, x + 21, 417, 6);
        sand(c, '#8fa4ba', '#c8d0d2', '#8298b0', { n: 220, stones: 10 }, () => { for (let i = 0; i < 90; i++) dab(c, 640 + rr(-1, 1) * rr(60, 420), rr(462, 650), rr(50, 190), rr(3, 9), A(pick(['#d8bc88', '#c4a878', '#e0cca0']), 0.3)); for (let i = 0; i < 40; i++) { const x = rr(0, 1280), y = rr(452, 640); c.fillStyle = A('#f0faff', 0.13); c.beginPath(); c.moveTo(x, y); c.lineTo(x + rr(30, 90), y - rr(4, 12)); c.lineTo(x + rr(60, 150), y + rr(2, 14)); c.fill(); }
          for (let i = 0; i < 15; i++) { const x = rr(200, 1080), y = rr(456, 700), l = rr(60, 160), a = rr(-0.4, 0.4) + (R() < 0.5 ? PI : 0), s = Math.floor(R() * 1e6) + 3, q = R; R = seeded(s); crack(c, x, y + 1.6, l, a, A('#2f5a88', 0.32), 2.2); R = seeded(s); crack(c, x, y, l, a, A('#f4fcff', 0.6), 1.4); R = q; } for (let i = 0; i < 22; i++) { const y = 452 + R() * R() * 250; dab(c, pick([rr(0, 380), rr(900, 1280)]), y, rr(90, 240), rr(4, 10), A('#f0f8ff', 0.55)); } relics(c, o); });
        mirror(c, () => { basin(c, '#0d2a4c', '#1f6a94', '#e4f4fc', 13); for (const [x, y, w] of [[60, 500, 44], [120, 552, 34], [36, 588, 50]]) form(c, rough([[x - w / 2, y], [x - w * 0.2, y - 7], [x + w * 0.4, y - 5], [x + w / 2, y + 3], [x, y + 8]], 1.4), '#dceefa', [x - w / 2, y - 7, w, 15], { lw: 1.8 }); for (const [x, y, h] of [[188, 506, 26], [196, 560, 30], [172, 478, 20]]) form(c, rough([[x - 9, y], [x - 2, y - h], [x + 9, y + 2]], 1), '#b4dcf2', [x - 9, y - h, 18, h], { lw: 1.8, lit: 0.6 }); }); brazier(c, 390, 462, 1, '#5a5a70'); brazier(c, 890, 462, 1, '#5a5a70');
      },
      anim(c, t) { // сияние: столбики с общей волной
        c.globalCompositeOperation = 'lighter'; const g = glow('#4ae8a8'), b = glow('#5a7af0'); for (let i = 0; i < 34; i++) { const x = 230 + i * 25, k = sin(i * 0.34 + t / 1900), y = 118 + k * 16 + sin(i * 0.13 - t / 2600) * 12, h = 60 + 22 * sin(i * 0.9 + t / 700), a = 0.34 + 0.16 * sin(i * 0.5 - t / 1100); if (abs(x - 640) < 70) continue; c.globalAlpha = Math.max(0, a) * Math.min(1, i / 6, (33 - i) / 6); c.drawImage(i % 5 === 2 ? b : g, x - 32, y - h * 1.2, 64, h * 2); } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      },
      live(c, t) {
        hung(c, t, '#7a3448', '#46588a', '#d8c890'); flame(c, 390, 416, 0.85, t); flame(c, 890, 416, 0.85, t + 400); torches(c, t);
        for (let i = 0; i < 12; i++) { const y = 490 + (i % 6) * 22, x = 26 + (i * 47 % 96) + sin(t / 800 + i) * 7; c.globalAlpha = 0.35 + 0.25 * sin(t / 600 + i); glint(c, i % 2 ? x : 1280 - x, y, 20 + (i * 13 % 26), 2.4, '#b4ecff'); } c.globalAlpha = 1; drift(c, t, 70, -0.035, 0.05, 1, 2.6, '#f4fbff', 0.75); drift(c, t, 16, -0.07, 0.1, 2.6, 4.4, '#ffffff', 0.4);
      },
    },
    { // Змеиный Храм: амфитеатр, который доедают джунгли
      y0: 236, y1: 410, toss: ['#c8583c', '#e0c050', '#8fc04a'], o: { stone: '#a09a70', alt: '#8a946a', paint: '#4f7048', cloth: '#5c7c40', cloth2: '#d8c890', metal: '#c09a48', iron: '#75785c', glow: '#7ac040', throne: '#5a6a34' },
      back(c) {
        sky(c, ['#1c4c46', '#4a8468', '#a8be80', '#ecdc9c'], 240, 40, '#e4f0a8'); halo(c, 900, 120, 320, '#fff0b0', 0.7); ridge(c, 226, 70, 170, '#6b9870', { j: 7 }); mist(c, 200, 34, '#dce8b0', 0.5);
        for (const [n, y, k, q0] of [[46, 206, '#4f8058', 24], [40, 232, '#3a6a4c', 30]]) for (let i = 0; i < n; i++) { const x = i / n * 1300 - 10 + rr(-14, 14), yy = y + rr(-18, 10), q = q0 * rr(0.7, 1.3); c.fillStyle = T(k, -0.25); c.fill(oval(x - 3, yy + 5, q, q * 0.8)); c.fillStyle = k; c.fill(oval(x, yy, q, q * 0.75)); for (let u = 0; u < 7; u++) dab(c, x + rr(-q, q) * 0.7, yy - rr(0, q * 0.6), rr(9, 18), 4, A(T(k, 0.3), 0.6)); } for (const [x, h] of [[330, 118], [452, 96], [826, 100], [968, 122]]) palm(c, x, 250, h, '#4a7c4a');
        const wall = () => tier(c, 174, 58, 32, 19, '#a29c74'); ruin(c, [[-20, 132], [150, 149], [162, 160], [238, 156], [250, 178], [330, 184], [342, 206], [420, 200], [440, 214], [500, 212], [506, 262], [-20, 262]], wall); ruin(c, [[1300, 132], [1080, 153], [1064, 174], [1010, 176], [998, 160], [930, 163], [916, 196], [840, 200], [828, 218], [774, 214], [772, 262], [1300, 262]], wall);
        seats(c, '#56684c', '#8c8e64', '#b0a878'); for (let i = 0; i < 70; i++) { const j = Math.floor(rr(0, 5)), x = rr(0, 1280); dab(c, x, cy(230 + j * 32, 30 - j * 2)(x) + 3, rr(20, 70), 6, A(pick(['#5a7c3c', '#75943f']), 0.75)); } for (let i = 0; i < 22; i++) { const x = rr(0, 1280); if (abs(x - 640) > 160) vine(c, x, cy(176, 32)(x) + rr(4, 26), rr(22, 50), '#5a7c40'); } velarium(c, 134, 14, 34, '#d8c890', '#6d8a4c', [[-20, 150], [1090, 1310]], { torn: 1 });
      },
      crowd: stand,
      front(c) {
        const o = this.o; podium(c, o); for (let i = 0; i < 70; i++) { const x = rr(0, 1280); if (abs(x - 640) > 150) dab(c, x, rim(x) + rr(-2, 6), rr(14, 44), rr(3, 7), pick(['#5a7c3c', '#75943f', '#3f6238'])); } for (let i = 0; i < 18; i++) { const x = rr(0, 1280); if (abs(x - 640) > 160) vine(c, x, rim(x) + 2, rr(24, 74), '#5a7c40'); } lodge(c, 3, o); plinths(c, o); for (const [x, y, l] of [[520, 280, 70], [762, 284, 84], [556, 172, 40], [728, 170, 34]]) vine(c, x, y, l, '#5a7c40');
        // змея только рельефом на щитах-медальонах
        for (const x of SHIELDS) { c.strokeStyle = '#4a5a30'; c.lineWidth = 3.4; const y = rim(x) + 42; c.beginPath(); c.moveTo(x - 9, y + 7); c.bezierCurveTo(x + 14, y + 10, x - 14, y - 4, x + 5, y - 9); c.stroke(); }
        sand(c, '#8a8254', '#c0ae74', '#6d6a44', { n: 420 }, () => { for (let i = 0; i < 26; i++) { const x = pick([rr(0, 300), rr(980, 1280), rr(0, 1280)]), y = pick([rr(456, 476), rr(600, 700)]), k = (y - 380) / 150; stone(c, x, y, 70 * k, 18 * k, T(mx('#a09a70', '#75845a', R()), rr(-0.14, 0.05)), 3); } for (let i = 0; i < 50; i++) dab(c, rr(0, 1280), pick([rr(450, 474), rr(590, 715)]), rr(20, 90), rr(2, 6), A(pick(['#5a7c3c', '#75943f']), 0.5)); relics(c, o); });
        for (const [x, y] of [[214, 468], [414, 460], [866, 460], [1074, 469]]) { pool(c, x, y + 2, 60, 18, '#9be34a', 0.6); form(c, smooth([[x - 30, y + 8], [x - 22, y - 7], [x, y - 10], [x + 22, y - 7], [x + 30, y + 8], [x, y + 13]]), '#8e8a5e', [x - 30, y - 10, 60, 22], { lw: 2, hatch: 10 }); c.fillStyle = '#213024'; c.fill(oval(x, y - 4, 16, 4.6)); c.fillStyle = '#a4e04e'; c.fill(oval(x, y - 3, 11, 2.8)); }
        fern(c, -6, 590, 1.6, '#3a6a40', 11); fern(c, 1288, 596, 1.6, '#3a6a40', 11); fern(c, 24, 466, 0.6, '#4a7a48'); fern(c, 1246, 466, 0.65, '#4a7a48');
      },
      live(c, t) {
        hung(c, t, '#5c7c40', '#b08a40', '#ecd890'); torches(c, t); [[214, 464], [414, 456], [866, 456], [1074, 465]].forEach(([x, y], i) => { const k = (t / 5200 + i * 0.27) % 1, b = k < 0.22 ? sin(k / 0.22 * PI) : 0; smoke(c, x, y, t + i * 900, '#c8e89a', { n: 5, h: 46 + b * 80, r: 10 + b * 9, dx: 12, a: 0.3 + b * 0.25, v: 0.0002 }); if (b > 0.1) shine(c, x, y - 20 * b, 30 * b, '#9be34a', 0.4 * b, 56 * b); });
        for (let i = 0; i < 16; i++) { const x = (i * 131 + sin(t / 1500 + i) * 60) % 1280, y = 250 + (i * 57 % 200) + sin(t / 1100 + i * 2) * 20; shine(c, x, y, 7, '#e0ff70', 0.35 + 0.45 * sin(t / 400 + i * 1.7)); } drift(c, t, 14, -0.014, 0.018, 1.2, 2.4, '#a8c060', 0.6, { flat: 1 });
      },
    },
    { // Огнегорье: амфитеатр из чёрного туфа на склоне вулкана
      y0: 134, y1: 410, toss: ['#ffb04a', '#ff6a2a', '#5a4a4c'], o: { stone: '#7a5a58', alt: '#684c50', paint: '#8e2c20', cloth: '#a03424', cloth2: '#4a3038', metal: '#b88444', iron: '#6a585a', glow: '#ff5a1f', throne: '#5a2028' },
      back(c) {
        sky(c, ['#1f0c24', '#4e1628', '#a8341f', '#f08a3a'], 240, 40, '#ff9a4a'); halo(c, 890, 130, 300, '#ff8a3a', 0.7); for (const [x, y, s, k] of [[240, 120, 1.6, '#3f1a2a'], [470, 124, 1.1, '#5a2028'], [1130, 116, 1.6, '#381828']]) cloud(c, x, y, s, k, 0.85, mx(k, '#c8482a', 0.3)); ridge(c, 236, 70, 130, '#5a2832', { lit: '#c8502a', j: 5 });
        const cone = rough([[690, 262], [800, 190], [852, 134], [874, 138], [906, 136], [930, 132], [980, 190], [1090, 262]], 4); form(c, cone, '#5a2832', [690, 130, 400, 130], { lw: 1.6, hatch: 40, lit: 0.12 }); c.save(); c.clip(cone); for (const [x, a] of [[868, 2.1], [912, 1.2]]) rift(c, x, 138, 90, a, 4); c.restore(); halo(c, 890, 134, 80, '#ffb04a', 0.85);
        tier(c, 176, 58, 32, 20, '#75565a', { glow: 0.55, skip: (x) => abs(x - 640) < 90 }); seats(c, '#4a2f38', '#785654', '#94706a'); velarium(c, 132, 14, 36, '#8e3428', '#4a3038', [[-20, 160], [1120, 1310]], { torn: 1 });
        for (const x of [196, 1084]) { c.fillStyle = '#2a1420'; c.fill(rough([[x - 19, 200], [x + 19, 200], [x + 26, 280], [x + 33, 400], [x - 33, 400], [x - 25, 280]], 4)); halo(c, x, 300, 120, '#ff5a1f', 0.45); }
      },
      crowd(o) { stand(o); for (let i = o.length - 1; i >= 0; i--) if (abs(o[i].x - 196) < 40 || abs(o[i].x - 1084) < 40) o.splice(i, 1); },
      front(c) {
        const o = this.o; podium(c, o); for (const x of [196, 1084]) { for (const [k, q] of [['#c23a18', 1], ['#f0701e', 0.72], ['#ffb040', 0.36]]) { c.fillStyle = k; c.beginPath(); c.moveTo(x - 12 * q, 200); c.quadraticCurveTo(x, 192, x + 12 * q, 200); c.bezierCurveTo(x + 15 * q, 260, x + 11 * q, 330, x + 24 * q, 446); c.lineTo(x - 24 * q, 446); c.bezierCurveTo(x - 12 * q, 340, x - 17 * q, 270, x - 12 * q, 200); c.fill(); } halo(c, x, 440, 100, '#ff6a1f', 0.7); form(c, rough([[x - 32, 190], [x - 22, 174], [x + 22, 174], [x + 32, 190], [x + 16, 206], [x - 16, 206]], 1.4), '#6a4c50', [x - 32, 174, 64, 32], { lw: 2 }); }
        lodge(c, 4, o); plinths(c, o); chain(c, 366, -10, 366, 176, 0, 8, '#6a5456'); form(c, box(340, 176, 52, 62, 1), '#3a2830', [340, 176, 52, 62], { lw: 2, dark: 0.3 }); for (let i = 0; i < 5; i++) line(c, [[344 + i * 11, 178], [344 + i * 11, 236]], '#8a7470', 2.4); skull(c, 366, 220, 0.8);
        sand(c, '#5a3a38', '#96685a', '#4a2c32', { n: 440, stones: 110 }, () => { for (const [x, y, l, a, w] of [[330, 468, 90, 0.2, 2.4], [930, 470, 100, 2.9, 2.4], [420, 622, 170, 0.1, 5], [860, 640, 180, 3, 5], [600, 690, 150, 0.2, 5]]) rift(c, x, y, l, a, w); pool(c, 60, 540, 330, 110, '#ff5a1f', 0.32); pool(c, 1220, 540, 330, 110, '#ff5a1f', 0.32); relics(c, o); });
        mirror(c, () => { basin(c, '#ff7a1f', '#ffc04a', '#3a2430', 12); for (let i = 0; i < 17; i++) { const x = rr(-10, 140), y = rr(480, 620); form(c, rough([[x - rr(8, 24), y], [x - 6, y - 5], [x + rr(6, 24), y - 2], [x + 5, y + 6]], 2), '#4a2430', [x - 20, y - 5, 40, 11], { lw: 1, lit: 0.1, rim: 0.4 }); } for (const [x, y, h] of [[186, 502, 34], [200, 556, 40], [166, 602, 36], [150, 474, 26]]) slab(c, x, y, h * 0.62, h, '#4c343c'); });
      },
      live(c, t, h) {
        for (const x of [196, 1084]) { c.fillStyle = '#ffe08a'; for (let i = 0; i < 9; i++) { const k = (t / 1300 + i / 9) % 1; c.fillRect(x + sin(i * 4.1) * (7 + k * 8), 206 + k * 214, 2.6, 14 + k * 14); } shine(c, x, 442, 54, '#ff8a2a', 0.5 + 0.1 * sin(t / 200)); smoke(c, x, 440, t, '#6a3c40', { h: 60, a: 0.35, r: 18 }); }
        const p = 0.3 + 0.14 * sin(t / 600) + h * 0.002; shine(c, 640, 420, 70, '#ff5a1f', p); for (const x of HOLD) shine(c, x, 430, 40, '#ff5a1f', p); for (const X of [80, 1200]) shine(c, X, 548, 150, '#ff6a1f', 0.26 + 0.07 * sin(t / 700 + X), 90);
        for (let i = 0; i < 14; i++) { const k = (t / 1700 + i * 0.29) % 1, x = 14 + (i * 41 % 128), y = 492 + (i * 29 % 116), X = i % 2 ? x : 1280 - x, r = 2 + k * 8; if (x > 110 && y > 580) continue; c.globalAlpha = 1 - k; ring(c, X, y, r / 10, '#fff0b0'); } c.globalAlpha = 1;
        [90, 322, 932, 1164].forEach((x, i) => drape(c, x, rim(x) + 7, 26, 66, t, i % 3 ? '#4a3038' : '#a03424', '#e0a050')); torches(c, t); smoke(c, 890, 134, t, '#4a2430', { n: 5, h: 90, r: 26, a: 0.5, v: 0.00007, dx: 60 }); drift(c, t, 46, 0.014, 0.03, 1, 2.6, '#9a8488', 0.55, { flat: 1 }); drift(c, t, 34, 0.02, -0.06, 0.9, 2.2, '#ffa040', 0.85);
      },
    },
    { // Вечная Столица: Большой Колизей, в трещинах тлеет Бездна
      y0: 236, y1: 410, toss: ['#e8c050', '#c03048', '#f0e4d0'], o: { stone: '#c4a88a', alt: '#d0b494', cloth: '#9a2440', cloth2: '#e0c890', metal: '#d8a040', iron: '#a8803c', glow: '#ff3a24' },
      back(c) {
        sky(c, ['#2c1a4c', '#6a3a74', '#cc6a6c', '#ffc890'], 190, 44, '#ffd8a0'); halo(c, 900, 110, 260, '#ffe2ad', 0.7); cloud(c, 440, 90, 1.2, '#8a4a78', 0.8); cloud(c, 850, 92, 1.3, '#d8886c', 0.8); tier(c, 126, 52, 32, 25, '#a8887e', { glow: 0.12 }); tier(c, 176, 56, 32, 21, '#a4847a', { glow: 0.16, skip: (x) => abs(x - 640) < 90 });
        for (const x of [400, 460, 820, 880]) statue(c, x, cy(124, 32)(x), 0.62, x % 100 ? '#c89a4a' : '#b49a8a'); seats(c, '#5c3c58', '#86606a', '#a88a84'); velarium(c, 108, 12, 40, '#e0c890', '#a83850', [[-20, 372], [908, 1310]]); rift(c, 420, 126, 104, 1.8, 4); rift(c, 972, 128, 110, 1.5, 4);
      },
      crowd: stand,
      front(c) {
        const o = this.o; podium(c, o); lodge(c, 5, o); plinths(c, o); sand(c, '#a87c5c', '#d4ac7a', '#8a5a4c', { n: 460, stones: 60 }, () => { for (const [q, w] of [[430, 5], [400, 2.4]]) { c.strokeStyle = A('#8e3040', 0.22); c.lineWidth = w; c.beginPath(); c.ellipse(640, 566, q, q * 0.24, 0, 0, 7); c.stroke(); } relics(c, o); for (const [x, y, l, a, w] of [[330, 466, 110, 0.15, 3], [960, 468, 110, 3, 3], [420, 640, 200, 0.12, 5.4], [900, 646, 210, 3, 5.4]]) rift(c, x, y, l, a, w); }); rift(c, 446, 360, 66, 1.7, 3.6); rift(c, 836, 360, 66, 1.4, 3.6); mirror(c, () => spikes(c, '#e0ac3c', '#a08474', 1));
      },
      live(c, t, h) {
        const p = 0.24 + 0.1 * sin(t / 760) + h * 0.004; for (const [x, y, r, q] of [[370, 470, 90, 22], [920, 470, 90, 22], [510, 646, 160, 34], [800, 650, 160, 34], [446, 392, 34, 40], [836, 392, 34, 40], [640, 418, 72, 60], [420, 180, 50, 60], [972, 184, 50, 60]]) shine(c, x, y, r, '#ff3a24', p, q); for (const x of HOLD) shine(c, x, 430, 40, '#ff3a24', p);
        hung(c, t, '#8e2038', '#5a3070', '#d8a848'); for (const x of [470, 806]) flag(c, x, 98, 44, 24, t, '#a82c40', { taper: 1 }); torches(c, t, ABYSS); drift(c, t, 40, 0.008, -0.045, 0.9, 2.4, '#ff6a34', 0.8, { y0: 230 }); drift(c, t, 22, 0.02, -0.02, 1, 2.2, '#3a1c34', 0.7, { flat: 1, y0: 230 });
      },
    },
  ];

  // ---------- Сборка: кэш не зависит от масштаба холста ----------
  // Чёткость слоёв только растёт: снижение качества в main.js ничего не перерисовывает
  const cache = new Map(); let top = 0;
  const density = (c) => { const m = c.getTransform(), a = Math.hypot(m.a, m.b), want = a > 1.5 ? 2 : a > 1.02 ? 1.5 : 1; if (want > top) top = want; return top; };
  function scene(kind, c, ci, make) { // храним по две последние сцены каждого вида
    const key = kind + ci, d = density(c); let k = cache.get(key);
    if (!k || k.d < d) { if (k && k.d < d && kind === 'a') delete crew[ci]; SS = d; loops = {}; k = make(ci); k.d = d; k.loops = loops; }
    SS = k.d; loops = k.loops; cache.delete(key); cache.set(key, k); const same = [...cache.keys()].filter((q) => q[0] === kind); if (same.length > 2) { cache.delete(same[0]); if (kind === 'a') delete crew[+same[0].slice(1)]; }
    return k;
  }
  // Фон без альфы: видеокарта копирует его без смешивания
  const solid = (fn) => { const k = document.createElement('canvas'); k.width = 1280 * SS; k.height = 720 * SS; const c = k.getContext('2d', { alpha: false }); c.scale(SS, SS); c.lineJoin = c.lineCap = 'round'; fn(c); return k; };
  function build(ci) {
    const s = S[ci], crop = (img, y0, y1) => layer(img.width, Math.round((y1 - y0) * SS), (c) => c.drawImage(img, 0, -Math.round(y0 * SS)));
    seed(ci * 101 + 1); const list = []; s.crowd(list); list.sort((a, b) => a.y - b.y); seed(ci * 101 + 2); const fr = bake(1280, 720, (c) => s.front(c)); seed(ci * 101 + 3);
    const bg = solid((c) => { s.back(c); c.drawImage(fr, 0, 0, 1280, 720); }); return { bg, rail: crop(fr, s.y0, s.y1), list, F: folk(ci) };
  }
  // hype: 0..100 рёв толпы
  G.drawArena = (c, ci, time, hype) => {
    const k = scene('a', c, ci, build), s = S[ci]; c.save(); c.lineJoin = c.lineCap = 'round';
    c.drawImage(k.bg, 0, 0, 1280, 720); if (s.anim) s.anim(c, time, hype); crowd(c, k.list, k.F, time, hype); c.drawImage(k.rail, 0, s.y0, 1280, k.rail.height / k.d); s.live(c, time, hype); toss(c, time, hype, s.toss); c.restore();
  };
  G.vignette = () => {}; // виньетка живёт в CSS (#vig), имя оставлено для старых вызовов

  G.D.P = { solid, play, still, dot, glint, gull, rotor, seed, rr, pick, mx, T, A, bake, lin, halo, rough, smooth, box, oval, arch, sym, form, line, dab, crack, stone, masonry, wood, beam, rope, chain, cloud, sky, ridge, ground, base, pool, mist, stain, leaf, fern, palm, vine, skull, shine, smoke, flame, flag, drape, drift, FIRE, COLD, ABYSS, person, scene, hut, wheel, hay, barrel, mast, rig, icicles, snowcap, slab, basalt, statue, column, galea, vexillum, velarium, ruin, boss, cy, tier, rift, gateDark, grate, brazier, R: () => R(), one: (ci, i, p) => bake(FW, FH, (c) => { c.translate(FW / 2, FH - 3); person(c, ci, i, p); }), FW, FH };
})(globalThis.G);

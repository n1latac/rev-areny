// Оружие, щиты и иконки оружия.
// Каждый предмет один раз рисуется с фактурами в offscreen-canvas (bake), в кадре идут drawImage и лёгкие живые эффекты.
// Оружие: рукоять в (0,0), вдоль +x. Режущая кромка смотрит в +y (вперёд при ударе), свет падает со стороны -y.
(function (G) {
  const { PI, layer, seeded } = G.D, TAU = PI * 2;

  // ---------- Палитры: [свет, полутон, тень, рефлекс, контур] ----------
  const R = {
    rust: ['#d99a68', '#93573a', '#4c2b2e', '#65456a', '#2a1518'],
    iron: ['#cfd6da', '#838c95', '#434a5a', '#676393', '#1d1b2a'],
    dark: ['#8e95a3', '#4d5160', '#262838', '#5a4f82', '#12111d'],
    steel: ['#fbfeff', '#b4c3cf', '#5e6d84', '#7d8cb4', '#232338'],
    bronze: ['#ffe2a0', '#d18d3e', '#7a4522', '#8f5648', '#351b1b'],
    gold: ['#fffad0', '#f2bd3c', '#a8641a', '#c4744a', '#401d16'],
    abyss: ['#8b76bd', '#3f3159', '#1a1224', '#7a1838', '#0b0710'],
    wood: ['#cb9460', '#8d5a33', '#4e2f25', '#5c3c4c', '#28150f'],
    pale: ['#f3d9a4', '#cba068', '#83583a', '#80586a', '#3a2016'],
    ebony: ['#7b6a70', '#40323b', '#1f1722', '#574a78', '#0f0a12'],
    leather: ['#bd714a', '#78402a', '#3d1f1f', '#543455', '#1f0f10'],
    red: ['#ef6a55', '#ad2430', '#58122a', '#6f3266', '#2a0916'],
    blue: ['#86b8ee', '#2f5fa8', '#1b2f63', '#5a4c9c', '#0f1534'],
    bone: ['#fff6dc', '#dfcaa2', '#937861', '#92749a', '#3a2a2a'],
    moon: ['#ffffff', '#d5cdf0', '#8276ae', '#b3122e', '#2a1f42'],
    sea: ['#e6fff6', '#6fb9b4', '#2a5f73', '#6a62ac', '#122a3a'],
    rag: ['#e0cda6', '#a58c69', '#5c4a44', '#6b5478', '#2c2020'],
  };
  const ELS = { fire: ['#ffe58a', '#ff8a2a', '#e2341a'], frost: ['#ffffff', '#a8ecff', '#4a9be0'], poison: ['#eaff9a', '#8fe04a', '#3f8f2a'], abyss: ['#ffd28a', '#ff5a1f', '#b3122e'], sun: ['#ffffff', '#ffe78a', '#ffb52e'] };
  const rgba = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  // ---------- Построение контуров ----------
  const n2 = (v) => Math.round(v * 100) / 100;
  // Замкнутый сплайн по точкам [x, y, s]; s = 1 оставляет острый угол
  const sp = (pts, open) => {
    const n = pts.length, at = (i) => pts[(i + n) % n]; let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 0; i < (open ? n - 1 : n); i++) {
      const a = at(i), b = at(i + 1), p = open && !i ? a : at(i - 1), q = open && i === n - 2 ? b : at(i + 2);
      const c1 = a[2] ? [a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3] : [a[0] + (b[0] - p[0]) / 6, a[1] + (b[1] - p[1]) / 6];
      const c2 = b[2] ? [b[0] - (b[0] - a[0]) / 3, b[1] - (b[1] - a[1]) / 3] : [b[0] - (q[0] - a[0]) / 6, b[1] - (q[1] - a[1]) / 6];
      d += `C${n2(c1[0])} ${n2(c1[1])} ${n2(c2[0])} ${n2(c2[1])} ${n2(b[0])} ${n2(b[1])}`;
    }
    return open ? d : d + 'Z';
  };
  const poly = (pts) => 'M' + pts.map((p) => p[0] + ' ' + p[1]).join('L') + 'Z';
  // Верхняя кромка от рукояти к острию, нижняя зеркалится
  const sym = (top) => top.map((p) => [p[0], -p[1], p[2]]).concat(top.filter((p) => p[1] > 0.01).reverse());
  const flip = (pts) => pts.map((p) => [p[0], -p[1], p[2]]);
  const ell = (x, y, rx, ry = rx) => { const k = 0.5523; return `M${n2(x + rx)} ${y}C${n2(x + rx)} ${n2(y + ry * k)} ${n2(x + rx * k)} ${n2(y + ry)} ${x} ${n2(y + ry)}C${n2(x - rx * k)} ${n2(y + ry)} ${n2(x - rx)} ${n2(y + ry * k)} ${n2(x - rx)} ${y}C${n2(x - rx)} ${n2(y - ry * k)} ${n2(x - rx * k)} ${n2(y - ry)} ${x} ${n2(y - ry)}C${n2(x + rx * k)} ${n2(y - ry)} ${n2(x + rx)} ${n2(y - ry * k)} ${n2(x + rx)} ${y}Z`; };
  const box = (x, y, w, h, r = 2) => sp([[x + r, y, 1], [x + w - r, y, 1], [x + w, y + r, 1], [x + w, y + h - r, 1], [x + w - r, y + h, 1], [x + r, y + h, 1], [x, y + h - r, 1], [x, y + r, 1]]);
  const star = (x, y, r1, r2, n, a0 = 0) => poly(Array.from({ length: n * 2 }, (_, i) => { const a = a0 + i * PI / n, r = i % 2 ? r2 : r1; return [n2(x + Math.cos(a) * r), n2(y + Math.sin(a) * r)]; }));
  const bounds = (d) => { const v = d.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number); let a = 1e9, b = 1e9, e = -1e9, f = -1e9; for (let i = 0; i < v.length; i += 2) { a = Math.min(a, v[i]); e = Math.max(e, v[i]); b = Math.min(b, v[i + 1]); f = Math.max(f, v[i + 1]); } return [a, b, e, f]; };

  // ---------- Набор художника ----------
  const kit = (c, seed) => {
    const rnd = seeded(seed), rr = (a, b) => a + rnd() * (b - a);
    const tex = {
      steel([x0, y0, x1, y1], r) {
        for (let i = 0; i < 26; i++) { const x = rr(x0, x1), y = rr(y0, y1), l = rr(4, 16); K.line(`M${x} ${y}L${x + l} ${y + rr(-1.2, 1.2)}`, rgba(i % 2 ? r[0] : r[2], 0.3), 0.6); }
        for (let i = 0; i < 5; i++) { const x = rr(x0, x1), y = rr(y0, y1); K.line(`M${x} ${y}l${rr(4, 9)} ${rr(-6, 6)}`, rgba(r[4], 0.4), 0.7); }
      },
      rust([x0, y0, x1, y1]) {
        for (let i = 0; i < 38; i++) { c.fillStyle = ['rgba(224,120,50,.45)', 'rgba(70,26,24,.45)', 'rgba(150,70,40,.5)', 'rgba(120,130,130,.3)'][i % 4]; c.beginPath(); c.ellipse(rr(x0, x1), rr(y0, y1), rr(0.6, 5), rr(0.5, 2.6), rr(0, 3), 0, 7); c.fill(); }
      },
      hammer([x0, y0, x1, y1], r) {
        const n = Math.min(70, (x1 - x0) * (y1 - y0) / 22);
        for (let i = 0; i < n; i++) { const x = rr(x0, x1), y = rr(y0, y1), s = rr(1.5, 3.4); c.fillStyle = rgba(r[2], 0.28); c.beginPath(); c.ellipse(x, y, s, s * 0.8, 0, 0, 7); c.fill(); c.strokeStyle = rgba(r[0], 0.3); c.lineWidth = 0.7; c.beginPath(); c.arc(x, y, s, 0.5, 2.6); c.stroke(); }
      },
      wood([x0, y0, x1, y1], r) {
        for (let i = 0; i < (x1 - x0) * (y1 - y0) / 34 + 6; i++) { const x = rr(x0, x1), y = rr(y0, y1), l = rr(8, 30); K.line(`M${x} ${y}q${l / 2} ${rr(-1.6, 1.6)} ${l} ${rr(-1, 1)}`, rgba(i % 3 ? r[2] : r[0], 0.5), rr(0.5, 1.1)); }
        for (let i = 0; i < (x1 - x0) / 45; i++) { const x = rr(x0, x1), y = rr(y0 + 2, y1 - 2); K.line(ell(x, y, 2.6, 1.5), rgba(r[4], 0.65), 0.8); c.fillStyle = rgba(r[4], 0.6); c.fill(new Path2D(ell(x, y, 1.2, 0.7))); }
      },
      stone([x0, y0, x1, y1], r) {
        for (let i = 0; i < 60; i++) { c.fillStyle = rgba(r[i % 3], 0.22); c.beginPath(); c.ellipse(rr(x0, x1), rr(y0, y1), rr(0.6, 3.6), rr(0.5, 2), rr(0, 3), 0, 7); c.fill(); }
      },
      cloth([x0, y0, x1, y1], r) { for (let x = x0 - 10; x < x1 + 10; x += 1.8) K.line(`M${x} ${y0}l6 ${y1 - y0}`, rgba(r[2], 0.22), 0.6); },
    };
    const K = {
      c, rr, rnd,
      line(d, col, w = 1.2) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D(d)); },
      fill(d, col) { c.fillStyle = col; c.fill(new Path2D(d)); },
      clip(d, fn) { c.save(); c.clip(new Path2D(d)); fn(c); c.restore(); },
      // Форма: живой контур, четыре тона, фактура, верхний блик, нижний рефлекс. o: tex, lw, low (теневая грань), diag, inner
      form(d, r, o = {}) {
        if (typeof d !== 'string') d = sp(d);
        const p = new Path2D(d), b = o.box || bounds(d), lw = o.lw || 1.9, h = Math.max(1, b[3] - b[1]);
        c.save(); c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = r[4]; c.lineWidth = lw * 2; c.stroke(p); c.translate(-0.5, 1); c.stroke(p); c.restore();
        c.save(); c.clip(p);
        const g = o.diag ? c.createLinearGradient(b[2], b[1], b[0], b[3]) : c.createLinearGradient(0, b[1], h * 0.12, b[3]);
        g.addColorStop(0, r[0]); g.addColorStop(0.36, r[1]); g.addColorStop(0.78, r[2]); g.addColorStop(1, r[3]);
        c.fillStyle = g; c.fillRect(b[0] - 9, b[1] - 9, b[2] - b[0] + 18, h + 18);
        if (o.tex) tex[o.tex](b, r);
        if (o.low) { c.fillStyle = rgba(r[2], 0.55); c.fill(new Path2D(typeof o.low === 'string' ? o.low : sp(o.low))); }
        if (o.inner) o.inner(c, b, r);
        const e = Math.min(2.4, h * 0.14 + 0.5); c.lineJoin = 'round';
        c.save(); c.translate(0, -e * 0.6); c.strokeStyle = rgba(r[2], 0.7); c.lineWidth = e * 1.3; c.stroke(p); c.translate(0, e * 0.15); c.strokeStyle = rgba(r[3], 0.75); c.lineWidth = e * 0.6; c.stroke(p); c.restore();
        c.save(); c.translate(o.diag ? -e * 0.4 : 0, e * 0.6); c.strokeStyle = rgba(r[0], 0.9); c.lineWidth = e * 0.75; c.stroke(p); c.restore();
        c.restore();
        return d;
      },
      // Гравировка: тёмный рез и светлая нижняя кромка
      cut(d, r, w = 1.1) { c.save(); c.translate(0, w * 0.75); K.line(d, rgba(r[0], 0.75), w * 0.7); c.restore(); K.line(d, rgba(r[4], 0.8), w); },
      shaft(x0, x1, h, r, o = {}) {
        const n = Math.max(4, Math.round((x1 - x0) / 20)), wob = o.wob === undefined ? 0.5 : o.wob, t = [], u = [];
        for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = (o.bend || 0) * Math.sin(i / n * PI), k = 1 + (o.swell || 0) * Math.pow(Math.abs(i / n - 0.45) * 2, 2); t.push([x, y - h * k + rr(-wob, wob)]); u.unshift([x, y + h * k + rr(-wob, wob)]); }
        return K.form(t.concat(u), r, { tex: 'wood', ...o });
      },
      // Рукоять с обмоткой: style = wrap | cord | wire | rag
      grip(x0, x1, h, r, style = 'wrap') {
        const m = (x0 + x1) / 2, d = sp([[x0, -h * 0.92, 1], [m, -h * 1.12], [x1, -h, 1], [x1, h, 1], [m, h * 1.12], [x0, h * 0.92, 1]]), st = { wrap: 5, cord: 3, wire: 2.2, rag: 6.5 }[style];
        K.form(d, r, { tex: style === 'rag' ? 'cloth' : null, inner: () => {
          for (let x = x0 - 4; x < x1 + 8; x += st) { K.line(`M${x + st * 0.7} ${-h * 1.3}Q${x + st * 0.2} 0 ${x - st * 0.4} ${h * 1.3}`, rgba(r[4], 0.8), style === 'wire' ? 0.8 : 1.2); K.line(`M${x + st * 0.7 + 1.1} ${-h * 1.3}Q${x + st * 0.2 + 1.1} 0 ${x - st * 0.4 + 1.1} ${h * 1.3}`, rgba(r[0], 0.5), 0.8); }
        } });
      },
      band(x, w, h, r, o) { K.form(sp([[x, -h, 1], [x + w, -h * 0.94, 1], [x + w, h * 0.94, 1], [x, h, 1]]), r, { lw: 1.6, ...o }); },
      ball(x, y, s, r, o) { K.form(ell(x, y, s, s), r, o); K.glint(x + s * 0.22, y - s * 0.42, s * 0.32); },
      glint(x, y, s) { const g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(255,250,230,.95)'); g.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2); },
      rivet(x, y, s, r) { K.fill(ell(x, y, s + 0.7, s + 0.7), r[4]); K.fill(ell(x, y, s, s), r[1]); K.fill(ell(x + s * 0.2, y - s * 0.3, s * 0.45, s * 0.4), r[0]); },
      gem(x, y, rx, ry, col) {
        K.fill(ell(x, y, rx + 1.4, ry + 1.4), '#2a1020'); const g = c.createRadialGradient(x - rx * 0.2, y + ry * 0.5, 0, x, y, Math.max(rx, ry) * 1.1); g.addColorStop(0, col[0]); g.addColorStop(0.5, col[1]); g.addColorStop(1, col[2]); K.fill(ell(x, y, rx, ry), g);
        K.fill(ell(x + rx * 0.25, y - ry * 0.42, rx * 0.28, ry * 0.2), 'rgba(255,255,255,.9)');
      },
      // Светящаяся трещина: ядро поверх ореола
      crack(d, w = 1.4, col = ELS.abyss) { c.save(); c.shadowColor = col[1]; c.shadowBlur = 9; K.line(d, col[2], w * 2.1); c.shadowBlur = 5; K.line(d, col[1], w * 1.2); c.shadowBlur = 0; K.line(d, col[0], w * 0.5); c.restore(); },
      // Кромка заточки: светлая полоса вдоль режущего края
      edge(d, w = 3) { K.line(d, 'rgba(255,255,255,.4)', w); K.line(d, 'rgba(255,255,255,.9)', w * 0.3); },
      hole(d, r) { c.save(); c.globalCompositeOperation = 'destination-out'; c.fill(new Path2D(d)); c.restore(); K.line(d, r[4], 1.8); },
      nick(x, y, s, r) { K.fill(poly([[x - s, y + 0.3], [x, y - s * 1.1], [x + s * 0.8, y + 0.3]]), r[4]); },
    };
    return K;
  };

  G.D.art = { R, ELS, rgba, sp, poly, ell, box, star, kit }; // этим же набором рисуются реликвии (relics.js)

  // ---------- Мечи ----------
  const wave = (L) => { const t = []; for (let x = 12; x <= L - 14; x += 6) t.push([x, -(7.6 - x * 0.018) + Math.sin(x / 5.4) * 2.5]); const b = []; for (let x = L - 14; x >= 12; x -= 6) b.push([x, (7.6 - x * 0.018) + Math.sin(x / 5.4) * 2.5]); return [[8, -8, 1], ...t, [L, 0, 1], ...b, [8, 8, 1]]; };
  const sword = [
    { name: 'Ржавый меч', hot: 14, draw(K) {
      K.form([[8, -6, 1], [27, -7.2, 1], [31, -3.6, 1], [35, -7.4, 1], [52, -8.4, 1], [55, -6, 1], [59, -8.8, 1], [70, -10, 1], [73, -5, 1], [71, -2, 1], [79, 0, 1], [73, 2.6, 1], [70, 6.6, 1], [63, 7, 1], [59, 3, 1], [54, 7, 1], [40, 6.4, 1], [37, 3.6, 1], [32, 6.6, 1], [8, 6, 1]], R.rust, { tex: 'rust', low: 'M8 0L72 -1L72 12L8 12Z' });
      K.cut('M16 -.5L40 -1.6M46 -1.4L60 -2', R.rust, 1.2); K.cut('M61 -8L58 -3L61 1L57 6', R.rust, 0.9);
      K.form([[3, -15, 1], [8, -17], [11, -13], [9.5, 0], [12, 12], [8, 18], [4, 13], [5, 0]], R.rust, { tex: 'rust' });
      K.grip(-14, 5, 4.6, R.rag, 'rag'); K.form([[-13, 3], [-17, 9], [-14, 15], [-19, 22, 1], [-11, 17], [-10, 10], [-8, 4]], R.rag, { lw: 1.4 });
      K.form(poly([[-21, -4], [-16, -6], [-12, -3], [-12, 4], [-17, 6], [-21, 3]]), R.rust, { tex: 'rust' });
    } },
    { name: 'Гладиус', hot: 14, draw(K) {
      K.form(sym([[8, 9.5, 1], [14, 9], [38, 7], [60, 10.5], [70, 9.4], [88, 0, 1]]), R.iron, { tex: 'steel', low: 'M8 0L88 0L88 14L8 14Z' });
      K.line('M14 0L82 0', R.iron[0], 1); K.nick(33, 7.4, 1.8, R.iron); K.nick(50, 9.3, 1.5, R.iron); K.edge('M42 -7.8Q58 -11 68 -9L84 -1.4', 1.6);
      K.form([[2, -13], [8, -14.5], [12, -9], [12.5, 9], [8, 14.5], [2, 13], [1, 0]], R.wood, { tex: 'wood' }); K.band(10, 3, 9.6, R.bronze);
      K.form([[-13, -4.6, 1], [-10, -5.4], [-7.5, -4], [-5, -5.6], [-2, -4], [1, -5.4], [3, -4.6, 1], [3, 4.6, 1], [1, 5.4], [-2, 4], [-5, 5.6], [-7.5, 4], [-10, 5.4], [-13, 4.6, 1]], R.bone); K.line('M-7.5 -4L-7.5 4M-2 -4L-2 4', R.bone[2], 1);
      K.ball(-19, 0, 8, R.wood, { tex: 'wood' }); K.rivet(-26, 0, 1.6, R.bronze);
    } },
    { name: 'Бронзовый клинок', hot: 30, draw(K) {
      const b = [[8, -5.5, 1], [32, -5.5], [45, -1], [58, 3.4], [72, 0.6], [82, -8], [88, -20, 1], [97, -13, 1], [96, 0], [85, 13.6], [64, 19.5], [45, 14.4], [32, 6.5], [8, 5.5, 1]];
      K.form(b, R.bronze, { tex: 'hammer', low: [[30, 1], [46, 7], [64, 11.5], [82, 5], [93, -10], [104, 0], [86, 26], [40, 24]] });
      K.edge('M40 12Q62 22 84 12.6Q95 4 96.2 -11', 2.4); K.cut('M12 0L34 0Q48 7 62 9Q76 7 86 -6', R.bronze, 1.2);
      K.cut('M16 -3l4 3l-4 3M23 -3l4 3l-4 3M30 -3l4 3l-4 3', R.bronze, 1); K.line('M10 5Q28 8 40 12', 'rgba(70,170,140,.55)', 1.6);
      K.form([[4, -9, 1], [10, -7.5], [13, 0], [10, 7.5], [4, 9, 1]], R.bronze); K.grip(-15, 5, 4.8, R.red, 'cord');
      K.form([[-13, -6, 1], [-18, -9], [-24, -5], [-25, 3], [-20, 8], [-13, 6, 1]], R.bronze); K.cut('M-18 -5Q-22 0 -18 5', R.bronze);
    } },
    { name: 'Спата', hot: 14, draw(K) {
      K.form(sym([[8, 7.2, 1], [82, 6.4], [93, 5, 1], [105, 0, 1]]), R.iron, { tex: 'steel' });
      K.fill(box(12, -2.9, 72, 5.8, 2.5), R.iron[2]); K.clip(box(12, -2.9, 72, 5.8, 2.5), () => { for (let x = 6; x < 86; x += 5) { K.line(`M${x} -3Q${x + 5} -1 ${x + 2} 0T${x + 6} 3.4`, 'rgba(225,232,238,.75)', 1); K.line(`M${x + 2.4} -3Q${x + 7} -1 ${x + 4.4} 0T${x + 8} 3.4`, 'rgba(30,28,48,.6)', 0.9); } });
      K.edge('M12 -6.6L82 -5.8L102 -1', 1.3); K.nick(63, 6.7, 1.6, R.iron); K.nick(28, 7.2, 1.3, R.iron);
      K.form(box(3, -13, 9, 26, 3), R.wood, { tex: 'wood' }); K.band(9.4, 3, 12, R.iron);
      K.grip(-15, 4, 4.4, R.leather, 'wrap'); K.form([[-14, -8], [-20, -8.4], [-24, 0], [-20, 8.4], [-14, 8], [-12, 0]], R.wood, { tex: 'wood' }); K.rivet(-18, 0, 2.4, R.bronze);
      K.line('M-19 7Q-26 14 -21 21', R.red[4], 3.4); K.line('M-19 7Q-26 14 -21 21', R.red[1], 1.8); K.form([[-23, 20, 1], [-19, 20, 1], [-17, 29], [-22, 27], [-26, 29]], R.red, { lw: 1.2 });
    } },
    { name: 'Фальката', hot: 16, draw(K) {
      K.form([[10, -6, 1], [48, -7.5], [73, -12.5, 1], [86, -7.5], [104, 3, 1], [97, 15], [79, 21], [56, 15.5], [30, 8.4], [10, 6.5, 1]], R.steel, { tex: 'steel', low: [[10, 2, 1], [32, 3.4], [58, 8.6], [80, 13], [104, 2, 1], [104, 30, 1], [10, 30, 1]] });
      K.edge('M34 9Q58 16.5 78 20.4Q94 18 103 4', 2.6); K.cut('M14 -3L46 -4.4L68 -8.4', R.steel, 1.4); K.nick(52, 14.7, 2.2, R.steel); K.nick(70, 19.6, 1.7, R.steel);
      for (const [x, y] of [[42, 1], [52, 2.6], [62, 4.2]]) K.hole(ell(x, y, 2.2, 2.2), R.steel);
      K.form([[4, -8, 1], [2, -16], [8, -21], [13, -17], [10, -10], [12, 0], [12, 11], [4, 17], [-9, 18], [-19, 11, 1], [-16, 8, 1], [-8, 13], [1, 11.5], [4, 6, 1]], R.bronze);
      K.grip(-15, 5, 4.6, R.ebony, 'wire'); K.form([[-13, -6, 1], [-19, -8], [-26, -2], [-23, 7], [-17, 8], [-13, 5, 1]], R.bronze); K.cut('M-17 -4Q-23 0 -18 5', R.bronze);
    } },
    { name: 'Меч легата', hot: 16, draw(K) { // гладий с долом, рукоять из слоновой кости, бронзовый орёл
      K.form(sym([[9, 9, 1], [18, 10], [44, 8], [72, 11], [86, 10], [106, 0, 1]]), R.steel, { tex: 'steel', low: 'M9 0L106 0L106 14L9 14Z' });
      K.fill(poly([[14, -1.8], [80, -1.4], [88, 0], [80, 1.4], [14, 1.8]]), R.steel[2]); K.line('M14 2.2L82 1.7', '#fff', 0.7); K.edge('M13 -8.6Q44 -6.8 72 -9.8L102 -1.4', 1.5);
      K.form([[1, -15, 1], [8, -16.5], [13, -11], [13.5, 0], [13, 11], [8, 16.5], [1, 15, 1], [3, 0]], R.gold, { tex: 'hammer' }); K.cut('M7 -12L7 12M4 -8L10 -8M4 8L10 8', R.gold, 1); K.gem(7.4, 0, 2.6, 3.2, ['#ffc0b0', '#e0243c', '#5a0a20']);
      K.form([[-15, -4.6, 1], [-11.5, -5.8], [-8.5, -4.2], [-5.5, -5.8], [-2.5, -4.2], [1, -5.4], [3, -4.6, 1], [3, 4.6, 1], [1, 5.4], [-2.5, 4.2], [-5.5, 5.8], [-8.5, 4.2], [-11.5, 5.8], [-15, 4.6, 1]], R.bone); K.line('M-8.5 -4L-8.5 4M-2.5 -4L-2.5 4', R.bone[2], 1);
      K.form([[-14, -5, 1], [-20, -10], [-29, -8, 1], [-25, -3], [-31, 1, 1], [-24, 4], [-19, 9], [-14, 5, 1]], R.gold, { lw: 1.6 }); K.fill(ell(-24, -4, 1.2, 1.2), R.gold[4]);
    } },
    { name: 'Солнечный клинок', hot: 18, halo: 'sun', draw(K) {
      K.form(wave(118), R.gold, { tex: 'hammer', low: 'M8 0L118 0L118 16L8 16Z' });
      K.crack('M22 0L96 0', 1.8, ELS.sun); K.cut('M28 -4l5 4l-5 4M42 -4l5 4l-5 4M56 -3.6l5 3.6l-5 3.6M70 -3.4l4 3.4l-4 3.4', R.gold, 0.9);
      K.edge('M100 -4L117 0', 1.6); K.form(star(9, 0, 22, 11.5, 11, 0.02), R.gold, { lw: 1.7 }); K.form(ell(9, 0, 11, 11), R.gold); K.gem(9, 0, 6.6, 6.6, ['#ffffff', '#ffc53a', '#d8511c']);
      K.grip(-17, -1, 4.8, R.red, 'wire'); K.form([[-15, -5, 1], [-21, -10], [-26, -6], [-34, 0, 1], [-26, 6], [-21, 10], [-15, 5, 1]], R.gold); K.gem(-22, 0, 3, 3, ['#ffd9c0', '#d8233a', '#5a0a20']);
    } },
    { name: 'Пожиратель света', hot: 18, halo: 'abyss', draw(K) {
      const b = [[8, -7, 1], [22, -9], [30, -8, 1], [27, -16, 1], [42, -10], [52, -9, 1], [50, -18, 1], [66, -11], [76, -10, 1], [76, -18, 1], [92, -11], [108, -8], [121, 1, 1], [104, 7], [98, 6, 1], [94, 13, 1], [88, 8, 1], [82, 15.5, 1], [75, 9, 1], [68, 17, 1], [61, 10, 1], [53, 17, 1], [47, 10, 1], [39, 15.5, 1], [34, 9, 1], [27, 13, 1], [22, 8, 1], [8, 7, 1]];
      K.form(b, R.abyss, { tex: 'stone' }); K.fill(sp([[20, 0, 1], [40, -4.4], [70, -5], [102, -1, 1], [72, 4], [42, 4]]), '#050208');
      K.crack('M20 0Q42 -5.4 70 -5.6Q88 -4.8 103 -1Q86 3 72 4.4Q44 5 20 0', 1.1);
      for (let i = 0; i < 9; i++) { const x = 32 + i * 7; K.fill(poly([[x, -5], [x + 4, -4.6], [x + 2.4, -0.4]]), R.bone[0]); K.fill(poly([[x + 2, 4.6], [x + 6, 4.4], [x + 3.6, 0.6]]), R.bone[1]); }
      K.crack('M97 -3l6 -4M58 -6l4 -5l6 -1M36 5l4 5M84 5l3 4', 0.7);
      K.form([[4, -9], [10, -19], [23, -27, 1], [18, -16], [15, -7], [17, 0], [15, 8], [20, 17], [27, 26, 1], [10, 20], [3, 9], [1, 0]], R.abyss); K.form(ell(8, 0, 8, 7), R.abyss);
      K.grip(-18, 1, 4.6, R.ebony, 'wrap'); K.form([[-15, -6, 1], [-22, -10], [-32, -11, 1], [-27, -3], [-34, 2, 1], [-26, 5], [-27, 12, 1], [-19, 9], [-15, 5, 1]], R.abyss); K.gem(-21, 0, 3, 3, ['#ffe0a0', '#ff5a1f', '#8a1020']);
    }, live(c, t) { eye(c, 8, 0, 6, 5, t); } },
  ];

  // ---------- Топоры ----------
  const moonShards = () => { const out = [], cuts = [-1.05, -0.32, 0.36, 1.02, 1.72, 2.6]; const P = (a, k) => { const th = Math.max(2, 25 * Math.pow(Math.cos((a - 0.72) / 2.1 * PI / 2), 0.8)), r = 50 - th * k; return [n2(76 + Math.cos(a) * r), n2(4 + Math.sin(a) * r)]; };
    for (let i = 0; i < 5; i++) { const a = cuts[i] + 0.04, b = cuts[i + 1] - 0.05, o = [], n = []; for (let j = 0; j <= 4; j++) { const q = a + (b - a) * j / 4; o.push([...P(q, 0), j % 4 ? 0 : 1]); n.unshift([...P(q + (j % 4 ? 0 : 0.06 * (j ? -1 : 1)), 1), j % 4 ? 0 : 1]); } n.splice(1, 1, [n[1][0] + 1.5, n[1][1] - 1.5, 1]); out.push(o.concat(n)); } return out; };
  const axe = [
    { name: 'Колун', hot: 56, draw(K) {
      K.shaft(-18, 86, 4.8, R.wood, { bend: 3, wob: 1.1 }); K.form([[34, 6, 1], [37, 13, 1], [41, 12, 1], [43, 5.5, 1]], R.wood, { lw: 1.4 });
      K.form([[60, -15, 1], [80, -16, 1], [84, -13, 1], [84, 2], [87, 17], [91, 29, 1], [86, 31, 1], [83, 28, 1], [79, 33, 1], [68, 32, 1], [65, 28.5, 1], [61, 31, 1], [55, 29, 1], [59, 14], [60, 0]], R.rust, { tex: 'rust', low: 'M50 18L96 18L96 40L50 40Z' });
      K.cut('M63 17L85 17M73 -14L70 -7L74 0', R.rust); K.edge('M56 29.4L82 32', 1.2);
      for (const x of [57, 62, 67, 72, 77, 82]) K.line(`M${x} -8L${x + 5} 9`, R.rag[4], 4), K.line(`M${x} -8L${x + 5} 9`, R.rag[1], 2.2); K.line('M58 9Q50 14 48 21M60 9Q55 16 56 23', R.rag[4], 3); K.line('M58 9Q50 14 48 21M60 9Q55 16 56 23', R.rag[0], 1.4);
      K.grip(-15, 9, 5.2, R.rag, 'rag');
    } },
    { name: 'Топорик', hot: 58, draw(K) {
      K.form([[-20, 5, 1], [-22, -3], [-14, -5], [10, -3], [40, -7], [66, -5], [92, -4.5, 1], [92, 4.5, 1], [66, 4], [40, 2], [12, 6], [-8, 5], [-16, 11, 1]], R.pale, { tex: 'wood' });
      K.form([[68, -10, 1], [86, -11, 1], [88, 0], [92, 12], [103, 22, 1], [98, 31], [82, 36], [62, 33, 1], [69, 21], [69, 8]], R.iron, { tex: 'steel', low: 'M58 22Q82 26 108 14L108 44L54 44Z' });
      K.edge('M63 33.4Q82 36.5 97 31L102.6 23', 2.2); K.nick(80, 36, 2, R.iron); K.cut('M72 14L84 13M72 17L85 16', R.iron); K.fill(poly([[90, -3.6], [94, -2.6], [94, 2.6], [90, 3.6]]), R.wood[2]);
      K.grip(-12, 8, 5.2, R.leather, 'wrap');
    } },
    { name: 'Бронзовая секира', hot: 46, draw(K) {
      K.shaft(-18, 104, 4.2, R.wood);
      K.form([[42, 3, 1], [38, 17, 1], [45, 32], [62, 42], [80, 42], [97, 33], [106, 17, 1], [100, 3, 1], [86, 9], [71, 11.5], [56, 9]], R.bronze, { tex: 'hammer', low: 'M34 27Q70 40 110 22L110 50L34 50Z' });
      K.hole(sp([[52, 14], [62, 17], [67, 24], [60, 30], [50, 25]]), R.bronze); K.hole(sp([[92, 14], [82, 17], [76, 24], [83, 30], [94, 24]]), R.bronze);
      K.edge('M40 21Q46 35 62 41.4Q80 43.4 96 33.4L104.6 20', 2.4); K.cut('M46 9L71 14.6L97 9', R.bronze); K.line('M46 34Q56 40 68 41', 'rgba(70,175,150,.5)', 3);
      for (const x of [42, 68, 94]) K.band(x, 7, 6.6, R.bronze); K.form([[102, -5.5, 1], [108, -6], [114, 0], [108, 6], [102, 5.5, 1]], R.bronze); K.grip(-15, 11, 5, R.red, 'cord'); K.ball(-20, 0, 6, R.bronze);
    } },
    { name: 'Железный топор', hot: 56, draw(K) {
      K.shaft(-20, 102, 4.6, R.wood);
      K.form([[74, -12, 1], [92, -12, 1], [95, 3], [102, 13], [118, 19, 1], [113, 37], [95, 48], [73, 50], [50, 43, 1], [64, 35], [73, 23], [74, 8]], R.iron, { tex: 'hammer', low: 'M48 34Q90 40 118 12L124 58L46 58Z' });
      K.edge('M52 43.6Q74 50.6 94 47.6Q112 38 117 21', 3); K.nick(84, 49, 2.3, R.iron);
      K.cut('M79 14C88 12 92 20 86 25S76 30 82 34S96 32 94 24S102 20 104 25M80 21C76 25 78 30 84 30', R.iron, 1.5); K.cut('M77 -7L89 -7M77 -4L90 -4', R.iron);
      for (const x of [58, 66]) K.rivet(x, 0, 1.9, R.iron); K.band(48, 6, 6.4, R.iron); K.grip(-16, 10, 5.4, R.leather, 'wrap'); K.form([[-18, -6, 1], [-24, -7], [-26, 0], [-24, 7], [-18, 6, 1]], R.iron);
    } },
    { name: 'Стальная секира', hot: 56, draw(K) {
      const b = [[76, 5, 1], [73, 18], [56, 34, 1], [70, 42], [90, 44], [110, 37], [121, 27, 1], [106, 17], [102, 5, 1]]; K.shaft(-20, 106, 4.4, R.ebony);
      K.form(flip(b).map((p) => [p[0], p[1] * 0.84, p[2]]), R.steel, { tex: 'steel' }); K.form(b, R.steel, { tex: 'steel', low: 'M54 31Q90 42 124 24L124 52L54 52Z' });
      K.edge('M58 35Q88 49 119 28', 3); K.edge('M58 -29.4Q88 -41 119 -23.4', 2.4); K.cut('M80 12Q82 22 72 31M98 12Q98 22 109 28M89 12L89 34', R.steel); K.cut('M80 -11Q82 -19 72 -26M98 -11Q98 -18 109 -23', R.steel); K.nick(78, 43.4, 2, R.steel);
      K.form([[74, -8, 1], [104, -8, 1], [108, -4, 1], [126, 0, 1], [108, 4, 1], [104, 8, 1], [74, 8, 1]], R.dark, { tex: 'steel' }); for (const x of [80, 89, 98]) K.rivet(x, 0, 2, R.bronze); K.band(62, 5, 6, R.bronze); K.grip(-17, 12, 5, R.leather, 'wrap'); K.ball(-23, 0, 6.6, R.steel);
    } },
    { name: 'Топор ликтора', hot: 44, draw(K) {
      K.shaft(-24, 106, 5, R.ebony);
      K.form([[76, -8, 1], [80, -22], [72, -36, 1], [90, -27], [97, -8, 1]], R.dark, { tex: 'steel' });
      K.form([[68, -10, 1], [104, -10, 1], [106, 5], [122, 18, 1], [118, 34], [122, 56, 1], [84, 59.5], [42, 57, 1], [49, 38], [46, 23, 1], [66, 12]], R.dark, { tex: 'hammer', low: 'M40 44L126 42L126 66L40 66Z' });
      K.fill(poly([[43.5, 56], [46.5, 48], [121, 46.5], [121, 55], [84, 58.6]]), 'rgba(205,216,226,.75)'); K.edge('M44 56.6Q84 60.4 121 55.6', 2); K.nick(66, 58.6, 3, R.dark); K.nick(99, 58, 2, R.dark);
      // череп
      K.hole(sp([[76, 20], [84, 14], [93, 17], [96, 25], [93, 31, 1], [92, 37, 1], [79, 37, 1], [78, 31, 1], [74, 27]]), R.dark); K.fill(ell(80.5, 25.5, 3, 3.6), R.dark[1]); K.fill(ell(90, 25.5, 3, 3.6), R.dark[1]); K.line('M82 32L82 37M85.5 32L85.5 37M89 32L89 37', R.dark[1], 1.6);
      for (const [x, y] of [[74, 0], [98, 0]]) K.rivet(x, y, 2.6, R.iron); K.fill(sp([[108, 46], [114, 40], [117, 47], [113, 55], [106, 53]]), 'rgba(130,14,30,.75)'); K.line('M56 48Q60 40 57 30', 'rgba(130,14,30,.6)', 2.4);
      K.form([[56, 4, 1], [64, 4, 1], [61, 16], [65, 28], [58, 40, 1], [57, 30], [50, 36, 1], [54, 20]], R.red, { tex: 'cloth', lw: 1.5 }); K.band(53, 13, 7, R.red, { tex: 'cloth' }); K.grip(-20, 14, 5.6, R.leather, 'wrap'); K.form(star(-28, 0, 9, 5, 4, 0), R.dark);
    } },
    { name: 'Золотая секира', hot: 50, halo: 'sun', draw(K) {
      const b = [[78, 6, 1], [76, 16], [66, 23, 1], [69, 28], [55, 33, 1], [62, 38], [52, 46, 1], [76, 53], [100, 51], [119, 40], [129, 24, 1], [114, 22], [104, 14], [102, 6, 1]]; K.shaft(-22, 110, 4.4, R.red, { tex: null }); for (let x = 18; x < 72; x += 9) K.line(`M${x} -5L${x + 8} 5`, R.gold[1], 1.8);
      K.form([[80, -6, 1], [76, -20], [62, -28, 1], [77, -30], [72, -42, 1], [88, -33], [96, -44, 1], [100, -31], [117, -35, 1], [106, -20], [100, -6, 1]], R.gold, { tex: 'hammer' }); K.cut('M84 -11L77 -25M90 -11L90 -31M95 -11L105 -25', R.gold);
      K.form(b, R.gold, { tex: 'hammer', low: 'M50 40Q90 48 132 22L132 60L48 60Z' }); K.edge('M54 46.6Q88 57 118 40L128 26', 3);
      K.cut('M80 18Q88 24 84 33Q78 40 70 36M96 18Q92 26 100 33Q108 36 114 29M88 22L90 42', R.gold, 1.3); K.cut('M66 45Q92 50 116 36', R.gold, 1);
      K.form(ell(90, 0, 14, 13), R.gold); K.form(star(90, 0, 11.5, 7, 10, 0.2), R.gold, { lw: 0.9 }); K.gem(90, 0, 5.8, 5.8, ['#ffd0c0', '#e0243c', '#5a0a20']);
      K.form(sym([[106, 5, 1], [114, 6], [130, 0, 1]]), R.gold); K.band(66, 6, 6.6, R.gold); K.grip(-17, 11, 5.2, R.ebony, 'wire'); K.form([[-15, -6, 1], [-22, -9], [-32, 0, 1], [-22, 9], [-15, 6, 1]], R.gold);
    } },
    { name: 'Расколотая луна', hot: 50, halo: 'abyss', draw(K) {
      K.shaft(-24, 100, 4.8, R.abyss, { tex: 'stone', wob: 1.6 }); for (const [x, s] of [[34, -1], [48, 1], [62, -1]]) K.form(poly([[x, s * 4], [x + 9, s * 13], [x + 9, s * 4]]), R.abyss, { lw: 1.4 }); K.crack('M18 1L30 -2L42 2L56 -1L70 2', 0.8);
      K.crack('M80 5Q100 8 104 24M82 8Q84 26 74 36M84 0Q98 -8 100 -20', 2.4);
      for (const s of moonShards()) K.form(s, R.moon, { tex: 'stone', diag: true });
      for (const [x, y, q] of [[112, 16, 4], [103, 34, 3], [88, 42, 4.4], [74, 45, 2.4], [113, 1, 2.2], [97, 30, 1.8]]) { K.fill(ell(x, y, q, q * 0.85), 'rgba(120,108,168,.6)'); K.line(`M${x - q} ${y + 0.4}Q${x} ${y + q * 1.5} ${x + q} ${y + 0.4}`, 'rgba(255,255,255,.85)', 0.9); }
      K.crack('M119 22l-7 -1l-4 5M92 52l-2 -7l4 -5', 0.7);
      K.form([[74, -9, 1], [70, -20, 1], [84, -12], [96, -15, 1], [94, -4], [104, 2, 1], [94, 6], [90, 16, 1], [82, 9], [72, 12, 1]], R.abyss, { tex: 'stone' }); K.gem(84, 0, 5.6, 5.6, ['#fff0c0', '#ff5a1f', '#8a1020']);
      K.grip(-18, 10, 5.2, R.ebony, 'wrap'); K.form([[-16, -6, 1], [-25, -12, 1], [-24, -3], [-36, 0, 1], [-24, 4], [-24, 12, 1], [-16, 6, 1]], R.abyss);
    }, live(c, t) { // осколки, которые луна всё ещё держит
      for (let i = 0; i < 4; i++) { const a = t / 900 + i * 1.6, x = 92 + Math.cos(a) * 17, y = 9 + Math.sin(a * 1.3) * 14, s = 2.4 + (i % 2); c.save(); c.translate(x, y); c.rotate(a * 2); c.beginPath(); c.moveTo(-s, 0); c.lineTo(0, -s * 1.5); c.lineTo(s * 1.1, 0.5); c.lineTo(0, s); c.closePath(); c.lineWidth = 2.2; c.strokeStyle = R.moon[4]; c.stroke(); c.fillStyle = i % 2 ? R.moon[0] : R.moon[1]; c.fill(); c.restore(); }
    } },
  ];

  // ---------- Булавы ----------
  const nail = (K, x, y, a, l, w = 2.6) => { const u = [Math.cos(a), Math.sin(a)], n = [-u[1], u[0]]; K.form(poly([[x + n[0] * w, y + n[1] * w], [x + u[0] * l, y + u[1] * l], [x - n[0] * w, y - n[1] * w]].map((p) => p.map(n2))), R.rust, { lw: 1.4 }); };
  const mace = [
    { name: 'Дубина', hot: 44, draw(K) {
      K.form([[-18, -4, 1], [6, -5.5], [30, -6], [48, -12], [60, -11], [70, -19], [84, -17], [92, -6], [95, 5], [86, 15], [74, 14], [66, 19], [55, 13], [44, 9], [36, 13, 1], [31, 11, 1], [28, 6.5], [6, 5.5], [-18, 5, 1]], R.wood, { tex: 'wood' });
      for (const [x, y, s] of [[76, -4, 6], [58, 3, 4.4], [84, 6, 3.4]]) { K.cut(ell(x, y, s, s * 0.75), R.wood, 1.4); K.cut(ell(x, y, s * 0.55, s * 0.38), R.wood, 1.1); K.fill(ell(x, y, s * 0.22, s * 0.18), R.wood[4]); }
      K.cut('M40 -5Q52 -9 62 -6M46 4Q50 8 60 11M66 -13Q74 -14 80 -11', R.wood, 1.3); K.fill(sp([[64, -15], [70, -19], [78, -18], [74, -14], [68, -11]]), 'rgba(110,150,70,.75)'); K.grip(-16, 10, 5.4, R.rag, 'rag');
    } },
    { name: 'Дубина с гвоздём', hot: 42, draw(K) {
      nail(K, 74, -8, -1.75, 21, 3); nail(K, 56, 8, 1.3, 19); nail(K, 84, 8, 1.75, 17); nail(K, 90, -3, -0.35, 19);
      K.form([[-18, -4.4, 1], [14, -5], [38, -11], [70, -14], [86, -14, 1], [83, -9, 1], [93, -7, 1], [88, -2, 1], [96, 2, 1], [87, 5, 1], [92, 12, 1], [70, 13], [40, 11], [14, 5.4], [-18, 4.4, 1]], R.pale, { tex: 'wood' });
      K.form(sp([[42, -13.4, 1], [50, -14.4, 1], [50, 14, 1], [42, 12.8, 1]]), R.rust, { tex: 'rust' }); K.form(sp([[64, -15.4, 1], [71, -15.6, 1], [71, 15, 1], [64, 14.6, 1]]), R.rust, { tex: 'rust' }); K.rivet(46, -3, 2, R.iron); K.rivet(67.5, 4, 2, R.iron);
      for (const [x, y] of [[58, -5], [80, 3], [56, 5]]) K.rivet(x, y, 2.6, R.iron); K.cut('M74 -4L90 -3M76 7L88 8', R.pale); K.fill(sp([[76, 6], [83, 3], [87, 8], [80, 11]]), 'rgba(140,20,30,.55)'); K.grip(-15, 11, 5.4, R.leather, 'wrap');
    } },
    { name: 'Бронзовая булава', hot: 52, draw(K) {
      K.shaft(-18, 72, 4.6, R.wood); const kn = []; for (const [x, n, r] of [[66, 2, 15], [77, 2, 20], [88, 2, 19], [98, 2, 13]]) kn.push([x, -r], [x, r]);
      for (const [x, y] of kn) K.form(poly([[x - 5, y * 0.75], [x + 1, y * 1.42], [x + 5, y * 0.75]].map((p) => p.map(n2))), R.bronze, { lw: 1.5 });
      K.form([[56, -7, 1], [64, -15], [78, -20], [92, -18], [102, -9], [105, 0], [102, 9], [92, 18], [78, 20], [64, 15], [56, 7, 1]], R.bronze, { tex: 'hammer' });
      for (const [x, y] of [[68, -7], [68, 7], [79, -11], [79, 0], [79, 11], [90, -7], [90, 7], [98, 0]]) { K.form(ell(x, y, 4, 4), R.bronze, { lw: 1.3 }); K.glint(x + 1, y - 1.6, 1.8); }
      K.fill(sp([[62, 9], [72, 14], [78, 18], [68, 16]]), 'rgba(80,185,155,.55)'); K.form([[100, -5, 1], [108, -3], [113, 0, 1], [108, 3], [100, 5, 1]], R.bronze); for (const x of [44, 51]) K.band(x, 5, 6.8, R.bronze); K.grip(-15, 11, 5, R.red, 'cord'); K.ball(-20, 0, 6.6, R.bronze);
    } },
    { name: 'Железный молот', hot: 56, draw(K) {
      K.shaft(-20, 104, 5, R.wood);
      K.form([[64, -14, 1], [61, -27, 1], [66, -32, 1], [94, -33, 1], [101, -27, 1], [98, -13], [98, 13], [103, 28, 1], [97, 35, 1], [80, 33, 1], [66, 35, 1], [59, 29, 1], [64, 14]], R.iron, { tex: 'hammer' });
      K.fill(poly([[60, 26], [102, 25], [97, 35], [66, 35]]), 'rgba(28,26,42,.35)'); K.cut('M62 24L101 23M62 -23L100 -23', R.iron, 1.6); K.cut('M72 34L75 27L72 22L77 15', R.iron, 1.1); K.nick(90, 34.6, 3, R.iron);
      K.form(box(68, -13, 26, 26, 2), R.dark, { tex: 'steel' }); K.cut('M74 -8L88 8M88 -8L74 8M81 -9L81 9', R.iron, 1.5); for (const [x, y] of [[71, -10], [91, -10], [71, 10], [91, 10]]) K.rivet(x, y, 1.7, R.iron);
      K.band(100, 6, 7, R.iron); K.band(50, 6, 6.8, R.iron); K.grip(-17, 12, 5.6, R.leather, 'wrap'); K.form([[-18, -6, 1], [-25, -6], [-27, 0], [-25, 6], [-18, 6, 1]], R.iron);
    } },
    { name: 'Шипастая палица', hot: 56, draw(K) {
      K.shaft(-20, 74, 4.8, R.ebony); const X = 92, S = 19, sk = (x, y, a, l, w) => { const u = [Math.cos(a), Math.sin(a)], n = [-u[1], u[0]]; K.form(poly([[x + n[0] * w, y + n[1] * w], [x + u[0] * l, y + u[1] * l], [x - n[0] * w, y - n[1] * w]].map((p) => p.map(n2))), R.steel, { lw: 1.6, tex: 'steel' }); };
      for (let i = 0; i < 9; i++) { const a = -2.6 + i * 0.65; sk(X + Math.cos(a) * 15, Math.sin(a) * 15, a, 23, 5.6); }
      K.form(ell(X, 0, S, S), R.iron, { tex: 'hammer' }); K.cut(`M${X - 18} -4Q${X} 5 ${X + 18} -4`, R.iron, 1.5);
      for (const [x, y] of [[-8, -8], [6, -10], [-10, 7], [4, 4], [12, 8]]) { const cx = X + x, cy = y; K.form(ell(cx, cy, 4.6, 4.4), R.steel, { lw: 1.2 }); K.fill(poly([[cx - 3.4, cy + 2], [cx + 2.6, cy - 6.4], [cx + 3.6, cy + 1.6]]), R.steel[4]); K.fill(poly([[cx - 2.2, cy + 1.4], [cx + 2.2, cy - 5], [cx + 0.8, cy + 1.8]]), R.steel[0]); K.fill(poly([[cx + 0.8, cy + 1.8], [cx + 2.2, cy - 5], [cx + 2.8, cy + 1.2]]), R.steel[2]); }
      K.fill(sp([[100, 12], [106, 9], [105, 16], [98, 18]]), 'rgba(140,16,32,.6)'); K.form([[54, -6, 1], [62, -9], [74, -7, 1], [74, 7, 1], [62, 9], [54, 6, 1]], R.steel); K.cut('M62 -8L62 8M67 -7L67 7', R.steel); K.band(38, 5, 6.4, R.steel); K.grip(-17, 12, 5.2, R.leather, 'wrap'); K.form(ell(-24, 0, 5, 6.4), R.steel);
    } },
    { name: 'Молот преторианца', hot: 58, draw(K) {
      K.shaft(-22, 102, 4.6, R.ebony); K.form([[48, -3, 1], [70, -7, 1], [70, 7, 1], [48, 3, 1], [40, 0, 1]], R.steel); K.rivet(56, 0, 1.6, R.gold); K.rivet(64, 0, 1.6, R.gold);
      K.form([[74, -8, 1], [73, -22], [62, -36], [46, -43, 1], [70, -44], [88, -34], [97, -20], [98, -8, 1]], R.steel, { tex: 'steel' }); K.cut('M84 -12Q84 -28 64 -39', R.steel, 1.4); K.edge('M50 -43Q74 -44 90 -31', 1.6);
      K.form([[74, 8, 1], [76, 18, 1], [66, 22, 1], [62, 40, 1], [70, 36, 1], [75, 43, 1], [82, 37, 1], [88, 44, 1], [95, 37, 1], [101, 43, 1], [108, 38, 1], [106, 22, 1], [96, 18, 1], [98, 8, 1]], R.steel, { tex: 'hammer' }); K.cut('M67 25L105 25M67 29L106 29', R.steel, 1.2);
      K.form(sym([[98, 6, 1], [106, 7, 1], [112, 4], [128, 0, 1]]), R.steel, { low: 'M98 0L128 0L128 8L98 8Z' });
      K.form(box(70, -11, 32, 22, 4), R.steel); K.form([[76, -8, 1], [96, -8, 1], [96, 0], [86, 9, 1], [76, 0]], R.blue, { lw: 1.2 }); K.line('M86 -6L86 6M79 -2.4L93 -2.4', '#ffe29a', 2);
      K.form([[36, 4, 1], [43, 4, 1], [41, 14], [45, 24], [38, 33, 1], [36, 25], [30, 30, 1], [34, 16]], R.blue, { tex: 'cloth', lw: 1.4 }); K.band(35, 9, 6.6, R.gold); K.grip(-18, 14, 5.2, R.blue, 'cord'); K.form([[-19, -6, 1], [-27, -7, 1], [-31, 0, 1], [-27, 7, 1], [-19, 6, 1]], R.steel);
    } },
    { name: 'Скипетр царей', hot: 58, halo: 'sun', draw(K) {
      K.shaft(-20, 76, 4.6, R.gold, { tex: 'hammer', wob: 0 }); for (let x = 16; x < 56; x += 7) { K.line(`M${x} -5Q${x + 6} 0 ${x + 6} 5`, R.gold[4], 1.4); K.line(`M${x + 1.5} -5Q${x + 7.5} 0 ${x + 7.5} 5`, R.gold[0], 0.9); }
      const f = [[62, 7, 1], [66, 20], [62, 34, 1], [77, 30], [90, 37, 1], [101, 26], [114, 27, 1], [109, 14], [106, 7, 1]]; K.form(flip(f), R.gold, { tex: 'hammer' }); K.form(f, R.gold, { tex: 'hammer' });
      K.cut('M70 12Q72 22 70 29M84 15L88 30M97 13L106 22M70 -12Q72 -22 70 -29M84 -15L88 -30M97 -13L106 -22', R.gold, 1.2);
      K.form(ell(85, 0, 17, 14.5), R.gold); K.gem(85, 0, 12.4, 10.4, ['#ff9a80', '#d3183a', '#4a0620']); K.line('M76 3L83 -7L94 -4M83 -7L86 8L94 -4M76 3L86 8', 'rgba(255,190,180,.55)', 0.8);
      K.form([[103, -10, 1], [108, -12, 1], [124, -13, 1], [116, -6, 1], [129, 0, 1], [116, 6, 1], [124, 13, 1], [108, 12, 1], [103, 10, 1]], R.gold); K.gem(109, 0, 2.6, 3.6, ['#d0f0ff', '#2f7fd8', '#14204f']); for (const y of [-12.6, 12.6]) K.ball(124, y, 2.6, R.bone, { lw: 1 }); K.ball(129, 0, 2.8, R.bone, { lw: 1 });
      for (const x of [56, 9]) K.band(x, 6, 7.4, R.gold); K.grip(-15, 9, 5.2, R.red, 'cord'); K.ball(-21, 0, 7.4, R.gold); K.gem(-21, 0, 3.2, 3.2, ['#d0f0ff', '#2f7fd8', '#14204f']);
    } },
    { name: 'Кулак титана', hot: 52, halo: 'abyss', draw(K) {
      K.shaft(-24, 62, 5.2, R.abyss, { tex: 'stone', wob: 1.4 }); K.crack('M16 -1L28 2L40 -2L52 1', 0.8);
      K.form([[52, -11, 1], [62, -16], [74, -22], [74, 22], [62, 16], [52, 11, 1]], R.abyss, { tex: 'stone' });
      K.form([[70, -23], [84, -28], [100, -26], [106, -10], [106, 14], [98, 27], [82, 28], [70, 22], [67, 0]], R.abyss, { tex: 'stone' });
      const fy = [-21, -7.5, 6, 19]; fy.forEach((y, i) => { const o = [2, 5, 4, 0][i]; K.form([[92, y - 6], [108 + o, y - 7], [117 + o, y - 3], [118 + o, y + 4], [109 + o, y + 7], [92, y + 6], [88, y]], R.abyss, { tex: 'stone' }); K.crack(`M${98 + o} ${y - 4}L${101 + o} ${y}L${98 + o} ${y + 4}`, 0.7); K.fill(ell(112 + o, y - 2, 3.6, 2.2), 'rgba(190,165,240,.4)'); });
      K.form([[70, 10], [80, 5], [96, 6], [104, 12], [102, 19], [92, 20], [80, 22], [70, 21]], R.abyss, { tex: 'stone' }); K.crack('M84 8L87 14L85 20', 0.7); K.crack('M74 -18L80 -10L76 -3L86 2M80 -10L90 -14L96 -9M86 2L98 0', 1.1);
      K.form([[52, -17, 1], [62, -20, 1], [64, 0], [62, 20, 1], [52, 17, 1], [54, 0]], R.dark, { tex: 'steel' }); for (const [y, l] of [[-19, -31], [19, 31]]) K.form(poly([[53, y], [58, l], [62, y]]), R.bone, { lw: 1.4 }); for (const y of [-10, 0, 10]) K.gem(58.4, y, 2.2, 2.6, ['#ffe6a0', '#ff5a1f', '#8a1020']);
      for (const [x, y] of [[50, 21], [45, 26], [41, 32]]) K.line(ell(x, y, 3.6, 2.6), R.dark[4], 3.6), K.line(ell(x, y, 3.6, 2.6), R.iron[1], 1.6);
      K.grip(-18, 10, 5.4, R.ebony, 'wrap'); K.form([[-17, -6, 1], [-25, -12, 1], [-28, -3], [-36, 1, 1], [-27, 5], [-23, 12, 1], [-17, 6, 1]], R.abyss);
    } },
  ];

  // ---------- Копья ----------
  const spear = [
    { name: 'Острая палка', hot: 116, draw(K) {
      K.form([[-52, -3, 1], [-30, -5], [-6, -2.4], [22, -5.4], [52, -2.6], [84, -6], [112, -4.6], [128, -5, 1], [156, 2, 1], [128, 5.4, 1], [110, 3.6], [84, 2.6], [52, 5.6], [22, 3], [-6, 5.6], [-30, 3.4], [-54, 5, 1]], R.wood, { tex: 'wood' });
      K.form(poly([[124, -5], [131, -4.6], [157, 2], [131, 5.4], [122, 4.6], [127, 1]]), R.pale, { tex: 'wood', lw: 1.6 }); K.fill(poly([[143, -1.4], [157, 2], [143, 4]]), 'rgba(30,18,24,.8)'); K.cut('M128 -1L142 1M130 3L140 3', R.pale, 0.8);
      K.form([[70, -4, 1], [78, -15], [86, -19, 1], [82, -11], [76, -4, 1]], R.wood, { lw: 1.4 }); const leaf = ['#cfe07a', '#7f9a3a', '#3f5a2a', '#56627a', '#1d2a16']; K.form([[84, -18, 1], [90, -28], [102, -28, 1], [97, -19]], leaf, { lw: 1.4 }); K.line('M85 -18L100 -27', leaf[2], 0.9); K.form([[82, -14, 1], [92, -16], [98, -10, 1], [88, -9]], leaf, { lw: 1.3 });
      K.cut(ell(38, 0, 3.4, 2), R.wood); K.cut(ell(104, -1, 3, 1.8), R.wood); K.grip(-11, 13, 5, R.rag, 'rag');
    } },
    { name: 'Рыбацкая острога', hot: 124, draw(K) {
      K.shaft(-52, 132, 3.9, R.pale, { bend: 1.5 });
      for (const s of [-1, 1]) K.form([[122, s * 3, 1], [132, s * 14], [146, s * 15.5], [168, s * 13, 1], [152, s * 19.5], [150, s * 25, 1], [144, s * 20], [134, s * 19.5], [120, s * 8, 1]], R.bone, { lw: 1.7 });
      K.form([[122, -4, 1], [148, -2.6], [152, -8, 1], [157, -2.4], [178, 0, 1], [150, 2.6], [122, 4, 1]], R.bone, { lw: 1.7 }); K.line('M130 0L168 0', R.bone[2], 0.9);
      for (let x = 112; x < 134; x += 4.4) { K.line(`M${x} -9L${x + 3} 9`, R.rag[4], 4.2); K.line(`M${x} -9L${x + 3} 9`, R.rag[1], 2.4); K.line(`M${x + 0.8} -8L${x + 2} -1`, R.rag[0], 1); }
      const rope = 'M114 7Q96 22 78 9T46 8'; K.line(rope, R.rag[4], 4); K.line(rope, R.rag[1], 2.2);
      K.form([[94, 14], [101, 15], [103, 23], [98, 30], [91, 27], [89, 19]], ['#ffb27a', '#d65a34', '#7a2624', '#7a4a7a', '#2f1214'], { lw: 1.5 }); K.line('M90 20Q97 24 103 22', '#fff0d0', 2.2);
      K.grip(-11, 13, 4.8, R.rag, 'cord'); K.band(44, 5, 5.4, R.rag);
    } },
    { name: 'Бронзовое копьё', hot: 128, draw(K) {
      K.shaft(-46, 130, 4, R.wood); K.form(sym([[134, 5, 1], [142, 15.5], [153, 17], [168, 10.5], [186, 0, 1]]), R.bronze, { tex: 'hammer', low: 'M130 0L186 0L186 22L130 22Z' });
      K.edge('M142 14.6Q156 17 170 9L184 1', 1.8); K.form(sym([[118, 5.6, 1], [134, 4.4], [172, 0, 1]]), R.bronze, { lw: 1.2 }); K.cut('M121 -5L121 5M125 -5L125 5', R.bronze);
      for (let i = 0; i < 9; i++) { const x = 96 + i * 2.6; K.line(`M${x} 2Q${x - 5} 14 ${x - 3 + (i % 3) * 3} ${22 + (i * 5) % 7}`, R.red[4], 4.4); } for (let i = 0; i < 9; i++) { const x = 96 + i * 2.6; K.line(`M${x} 2Q${x - 5} 14 ${x - 3 + (i % 3) * 3} ${21 + (i * 5) % 7}`, R.red[i % 3 ? 1 : 0], 2.2); }
      K.band(94, 26, 5.6, R.red, { tex: 'cloth' }); K.band(92, 4, 6.4, R.bronze); K.grip(-12, 14, 4.8, R.leather, 'wrap'); K.form([[-44, -5, 1], [-52, -5], [-62, 0, 1], [-52, 5], [-44, 5, 1]], R.bronze);
    } },
    { name: 'Пилум', hot: 108, draw(K) {
      K.shaft(-50, 98, 4.4, R.wood); K.form([[108, -3, 1], [140, -2, 1], [166, -2.2, 1], [166, 2.2, 1], [140, 2, 1], [108, 3, 1]], R.iron, { tex: 'steel' });
      K.form(poly([[162, 0], [159, -10], [170, -8], [192, 0], [170, 8], [159, 10]]), R.iron, { tex: 'steel', low: 'M158 0L192 0L192 12L158 12Z' }); K.edge('M171 -7L190 -.6', 1.4);
      K.form([[88, -6, 1], [94, -10, 1], [108, -9, 1], [114, -3, 1], [114, 3, 1], [108, 9, 1], [94, 10, 1], [88, 6, 1]], R.wood, { tex: 'wood' }); K.rivet(98, 0, 2.2, R.iron); K.rivet(106, 0, 2.2, R.iron); K.band(110, 4, 5, R.iron);
      K.ball(76, 0, 10.4, R.dark, { tex: 'hammer' }); K.cut('M67 -2Q76 3 86 -2', R.dark, 1.2); K.band(63, 4, 6, R.iron); K.grip(-13, 15, 5.2, R.leather, 'wrap'); K.cut('M28 -2h5M28 1h5M38 -2l4 4M42 -2l-4 4', R.wood, 1.1); K.form([[-48, -5, 1], [-60, 0, 1], [-48, 5, 1]], R.iron);
    } },
    { name: 'Стальная гаста', hot: 116, draw(K) {
      K.shaft(-50, 130, 4, R.ebony); const g = [[128, 5, 1], [127, 14], [116, 24, 1], [136, 23], [145, 12], [146, 5, 1]]; K.form(flip(g), R.steel, { tex: 'steel' }); K.form(g, R.steel, { tex: 'steel' });
      K.form(sym([[126, 6, 1], [142, 9.6], [160, 8], [200, 0, 1]]), R.steel, { tex: 'steel', low: 'M126 0L200 0L200 14L126 14Z' }); K.line('M130 0L196 0', '#fff', 1); K.edge('M142 -8.8Q160 -8 198 -.6', 1.4); K.nick(168, 6.6, 1.6, R.steel);
      K.form([[92, -2.4, 1], [128, -5, 1], [128, 5, 1], [92, 2.4, 1], [86, 0, 1]], R.steel, { lw: 1.4 }); for (const x of [98, 108, 118]) K.rivet(x, 0, 1.5, R.bronze); K.cut('M134 -3L134 3M138 -3L138 3', R.steel); K.band(76, 5, 5.6, R.bronze); K.grip(-13, 16, 4.8, R.leather, 'wrap'); K.form(sym([[-60, 0, 1], [-50, 5], [-42, 5, 1]]), R.steel);
    } },
    { name: 'Трезубец моря', hot: 122, draw(K) {
      K.shaft(-50, 132, 4.2, R.sea, { tex: 'hammer' }); for (let x = 22; x < 104; x += 11) K.line(`M${x} -5Q${x + 7} 0 ${x + 9} 5`, 'rgba(18,42,58,.75)', 1.6);
      for (const s of [-1, 1]) { K.form([[126, s * 3, 1], [132, s * 17], [148, s * 23.5], [168, s * 19], [190, s * 23, 1], [176, s * 27], [170, s * 34, 1], [162, s * 28], [142, s * 32], [123, s * 23], [118, s * 9, 1]], R.sea, { tex: 'steel' }); K.form([[122, s * 20], [112, s * 24], [106, s * 17, 1], [112, s * 32], [126, s * 29]], R.sea, { lw: 1.5 }); K.cut(`M132 ${s * 22}Q144 ${s * 29} 160 ${s * 24.5}`, R.sea, 1.2); }
      K.form([[124, -5, 1], [150, -3.6], [166, -4], [164, -12, 1], [178, -6], [203, 0, 1], [178, 6], [164, 12, 1], [166, 4], [150, 3.6], [124, 5, 1]], R.sea, { tex: 'steel', low: 'M124 0L203 0L203 14L124 14Z' }); K.edge('M168 -10L200 -.6', 1.4);
      K.form(sp([[114, -9], [122, -12], [131, -9], [135, 0], [131, 9], [122, 12], [114, 9], [118, 0]]), R.gold); K.cut('M118 0L130 -7M118 0L133 0M118 0L130 7', R.gold); K.ball(119, 0, 5, R.bone);
      K.band(104, 6, 6.4, R.gold); K.band(16, 4, 6, R.gold); K.grip(-14, 16, 5, R.blue, 'cord'); K.form([[-46, -5, 1], [-54, -8], [-60, -3], [-58, 5], [-50, 4], [-52, 0], [-46, 5, 1]], R.gold);
    } },
    { name: 'Копьё зари', hot: 122, halo: 'sun', draw(K) {
      K.shaft(-48, 132, 4.2, R.bone, { tex: null, wob: 0.2 }); for (let x = 24; x < 104; x += 16) { K.band(x, 3, 5.4, R.gold); K.cut(`M${x + 6} 0l3 -2.4l3 2.4l-3 2.4Z`, R.gold, 0.9); }
      const rays = []; for (let i = 0; i <= 14; i++) { const a = -PI / 2 - 1.05 + (PI + 2.1) * i / 14, r = i % 2 ? 17 : i % 4 ? 27 : 33; rays.push([n2(128 + Math.cos(a) * r), n2(Math.sin(a) * r)]); } K.form(poly([...rays, [118, 8], [118, -8]]), R.gold, { tex: 'hammer' }); K.form(ell(130, 0, 14.5, 14.5), R.gold); K.cut(ell(130, 0, 11, 11), R.gold, 1.1);
      K.form(sym([[134, 5, 1], [150, 11.5], [164, 11], [184, 5], [208, 0, 1]]), R.gold, { low: 'M134 0L208 0L208 14L134 14Z' }); K.crack('M146 0L194 0', 1.7, ELS.sun); K.edge('M150 -10.6Q170 -10.4 206 -.6', 1.8); K.cut('M152 -6l5 6l-5 6M163 -5.6l5 5.6l-5 5.6', R.gold); K.gem(130, 0, 6, 6, ['#ffffff', '#ff9a5a', '#c22a4a']);
      for (const [x, l] of [[107, 32], [102, 25]]) K.form([[x, 3, 1], [x - 7, l * 0.5], [x - 14, l, 1], [x - 2, l * 0.7], [x + 5, 4, 1]], l > 30 ? R.bone : R.red, { lw: 1.4 }); K.band(101, 8, 6.4, R.gold); K.grip(-14, 16, 5, R.red, 'cord'); K.form(sym([[-64, 0, 1], [-54, 6], [-44, 5, 1]]), R.gold); K.gem(-52, 0, 2.6, 2.6, ['#fff', '#ff9a5a', '#c22a4a']);
    } },
    { name: 'Жало Бездны', hot: 104, halo: 'abyss', draw(K) {
      K.shaft(-52, 100, 4.6, R.abyss, { tex: 'stone', wob: 1.3 }); K.crack('M22 0L34 -2L46 2L60 -1L76 1', 0.8);
      for (let i = 0; i < 5; i++) { const x = 88 + i * 12, h = 7 + i * 1.5, y = -i * i * 0.35; K.form(poly([[x + 2, y - h + 1], [x - 7, y - h - 8], [x + 9, y - h + 1]]), R.abyss, { lw: 1.4 }); K.form([[x, y - h * 0.7, 1], [x + 5, y - h], [x + 13, y - h * 0.8, 1], [x + 15, y], [x + 13, y + h * 0.8, 1], [x + 5, y + h], [x, y + h * 0.7, 1], [x + 3, y]], R.abyss, { tex: 'stone' }); K.crack(`M${x + 1} ${y - h * 0.4}Q${x + 3} ${y} ${x + 1} ${y + h * 0.5}`, 0.7); }
      K.form([[144, -14, 1], [156, -24], [172, -21], [180, -12], [193, -7], [208, 6, 1], [190, 1], [178, 4], [164, 8], [148, 4, 1]], R.abyss, { tex: 'stone' }); K.fill(sp([[152, -13], [161, -18], [170, -14], [168, -5], [158, -2], [151, -6]]), '#8a1020'); K.crack('M153 -7Q158 -14 168 -13M155 -4Q161 -9 169 -7M160 -16L163 -10L160 -4', 1.3); K.crack('M172 -10Q186 -7 200 2', 1); K.fill(poly([[196, -2.6], [209, 7], [193, 1]]), R.bone[0]);
      for (const s of [-1, 1]) K.form([[92, s * 6, 1], [84, s * 15], [92, s * 24, 1], [91, s * 14], [100, s * 7, 1]], R.abyss, { lw: 1.5 }); K.grip(-14, 16, 5.2, R.ebony, 'wrap'); K.form([[-48, -6, 1], [-58, -9, 1], [-55, -2], [-67, 0, 1], [-55, 3], [-58, 9, 1], [-48, 6, 1]], R.abyss);
    } },
  ];
  const W = { sword, axe, mace, spear };

  // Живой глаз: веко моргает, зрачок бродит
  function eye(c, x, y, rx, ry, t) {
    const bl = Math.sin(t / 1300) > 0.985 || Math.sin(t / 2170 + 1) > 0.99 ? 0.12 : 1, lx = Math.sin(t / 830) * Math.cos(t / 1900) * rx * 0.34, ly = Math.sin(t / 1270) * ry * 0.18, h = ry * bl;
    c.save(); c.translate(x, y); c.beginPath(); c.moveTo(-rx, 0); c.quadraticCurveTo(0, -h * 1.9, rx, 0); c.quadraticCurveTo(0, h * 1.9, -rx, 0); c.closePath(); c.lineWidth = 2; c.strokeStyle = '#0b0710'; c.stroke(); c.fillStyle = '#ffcf4a'; c.fill();
    if (bl > 0.5) { c.clip(); c.fillStyle = '#ff5a1f'; c.beginPath(); c.arc(lx, ly, ry * 0.8, 0, 7); c.fill(); c.fillStyle = '#b3122e'; c.beginPath(); c.arc(lx, ly, ry * 0.58, 0, 7); c.fill(); c.fillStyle = '#0b0710'; c.beginPath(); c.ellipse(lx, ly, ry * 0.2, ry * 0.72, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(lx + ry * 0.3, ly - ry * 0.32, ry * 0.16, 0, 7); c.fill(); }
    c.restore();
  }

  // ---------- Трофеи и деревянный меч ----------
  const TR = {
    // деревянный меч свободы
    rudis: { hot: 14, draw(K) {
      K.form(sym([[8, 7.6, 1], [20, 8.4], [48, 7], [66, 8.6], [84, 0, 1]]), R.pale, { tex: 'wood', low: 'M8 0L84 0L84 14L8 14Z' }); K.line('M16 0L74 0', R.pale[2], 1.2); K.nick(40, 7, 1.7, R.pale); K.nick(57, -7.6, 1.5, R.pale);
      K.form([[2, -13], [8, -14], [12, -9], [12, 9], [8, 14], [2, 13], [1, 0]], R.wood, { tex: 'wood' }); K.grip(-14, 3, 4.4, R.rag, 'rag'); K.ball(-19, 0, 6.6, R.wood, { tex: 'wood' }); K.line('M-14 5Q-22 14 -17 24M-13 5Q-12 16 -8 22', '#58122a', 3.4); K.line('M-14 5Q-22 14 -17 24M-13 5Q-12 16 -8 22', '#c9243a', 2);
    } },
    // палица Хряка: дубовый комель, в него вбиты кабаньи клыки
    tusk: { hot: 48, draw(K) {
      K.shaft(-22, 58, 5, R.wood, { swell: 0.3 }); for (const [x, y, s, l] of [[62, -14, -1, 19], [78, -17, -1, 23], [94, -14, -1, 20], [66, 14, 1, 20], [82, 17, 1, 24], [96, 13, 1, 19]]) K.form([[x - 5, y * 0.8, 1], [x + 1, y + s * l * 0.6], [x + 11, y + s * l, 1], [x + 7, y + s * l * 0.35], [x + 6, y * 0.8, 1]], R.bone, { lw: 1.5 });
      K.form([[46, -8], [58, -15], [78, -19], [98, -16], [108, -7], [109, 7], [98, 16], [78, 19], [58, 15], [46, 8]], R.wood, { tex: 'wood', lw: 2.2 }); K.band(54, 7, 14.6, R.iron, { tex: 'hammer' }); K.band(88, 7, 18, R.iron, { tex: 'hammer' }); for (const [x, y] of [[57, -9], [57, 0], [57, 9], [91, -11], [91, 0], [91, 11]]) K.rivet(x, y, 1.7, R.iron); K.cut('M66 -9Q74 -4 84 -8M66 6Q74 11 84 5', R.wood, 1.4); K.form([[107, -5], [122, -3], [130, 5, 1], [118, 5], [107, 6]], R.bone, { lw: 1.6 });
      K.grip(-16, 12, 5, R.leather, 'wrap'); K.ball(-24, 0, 6.6, R.iron);
    } },
    // сика Крюка: клинок загнут, как багор, сталь в морской зелени
    gaff: { hot: 16, draw(K) {
      K.form([[9, -6, 1], [40, -8], [66, -6], [84, 2], [98, 20, 1], [103, 34, 1], [90, 28], [74, 17], [52, 9], [30, 7], [9, 7, 1]], R.sea, { tex: 'steel', lw: 2 }); K.edge('M12 6Q40 6 60 11Q82 20 100 31', 1.8); K.cut('M16 -1Q46 -3 66 2Q80 7 90 19', R.sea, 1.3); K.form([[50, -8, 1], [56, -22, 1], [66, -18], [62, -13], [68, -5, 1]], R.sea, { lw: 1.6 }); K.nick(34, 7.4, 2, R.sea);
      K.form([[4, -9], [8, -17], [16, -15], [14, -5], [14, 7], [10, 20], [-4, 24], [-18, 16], [-20, 7], [-13, 9], [-3, 15], [4, 10]], R.bronze, { tex: 'hammer', lw: 1.8 }); K.grip(-16, 4, 4.4, R.rag, 'cord'); K.ball(-21, 0, 6.4, R.bronze); K.line('M-24 4Q-32 12 -28 22', R.rag[4], 3.2); K.line('M-24 4Q-32 12 -28 22', R.rag[0], 1.6); K.form(ell(-28, 26, 4.4, 4.4), R.gold, { lw: 1.4 });
    } },
    // копьё Ингрид: наконечник из одного куска льда
    storm: { hot: 104, draw(K) {
      const I = ['#ffffff', '#a9e2ff', '#4f93d6', '#8a86d8', '#1f3f74']; K.shaft(-62, 112, 4.2, R.pale); K.grip(-10, 16, 5, R.blue, 'cord'); K.band(98, 8, 6.4, R.steel); K.band(-40, 5, 5.4, R.steel); K.form(poly([[-62, -5], [-74, 0], [-62, 5]]), R.steel, { lw: 1.6 });
      for (const [x, s, l] of [[112, -1, 24], [112, 1, 24], [122, -1, 15], [122, 1, 15]]) K.form(poly([[x - 5, s * 4], [x + l * 0.55, s * l], [x + 9, s * 4]]), I, { lw: 1.5 }); K.form(sym([[106, 6, 1], [124, 12, 1], [146, 8, 1], [176, 0, 1]]), I, { lw: 2 }); K.fill(poly([[110, 0], [174, 0], [145, 7], [125, 10]]), 'rgba(50,110,190,.4)'); K.line('M108 0L172 0M124 -11L132 0L124 11M146 -7L150 0L146 7', '#fff', 1);
      for (const [x, c1] of [[92, 0], [88, 1]]) K.form([[x, 3], [x - 5, 14], [x - 2, 27, 1], [x + 3, 15], [x + 5, 3]], c1 ? R.blue : R.steel, { lw: 1.3 });
    } },
    // жезл кобры: копьё, на котором золотая змея раскрыла капюшон
    fang: { hot: 104, draw(K) {
      const g = ['#b9e08a', '#3f8f5a', '#1c4a3c', '#6a62ac', '#0f2a22']; K.shaft(-62, 116, 4, R.ebony); for (let x = -34; x < 92; x += 26) { K.line(`M${x} 5Q${x + 6} -9 ${x + 14} -5`, R.gold[4], 6); K.line(`M${x} 5Q${x + 6} -9 ${x + 14} -5`, R.gold[1], 3.6); K.line(`M${x + 1} 3Q${x + 7} -8 ${x + 13} -5`, R.gold[0], 1.2); } K.grip(-8, 14, 4.8, R.red, 'cord'); K.form(poly([[-62, -5], [-73, 0], [-62, 5]]), R.gold, { lw: 1.6 });
      K.form([[94, 0], [102, -14], [116, -21], [130, -16], [136, -6], [136, 6], [130, 16], [116, 21], [102, 14]], g, { lw: 2, tex: 'stone' }); for (const s of [-1, 1]) { K.form(ell(116, s * 11, 5.4, 4.2), R.gold, { lw: 1.2 }); K.fill(ell(116, s * 11, 2.2, 2), '#7c1026'); } K.form([[112, -7], [132, -8], [144, -5], [150, 0, 1], [144, 5], [132, 8], [112, 7]], R.gold, { lw: 1.7, tex: 'hammer' }); K.fill(ell(134, -4.4, 1.7, 1.4), '#c01f3a'); K.fill(ell(134, 4.4, 1.7, 1.4), '#c01f3a');
      for (const s of [-1, 1]) K.form([[142, s * 1, 1], [160, s * 4], [182, s * 11, 1], [164, s * 10], [142, s * 6, 1]], R.steel, { lw: 1.5 });
    } },
    // молот Барга: наковальня с жаром внутри
    anvil: { hot: 52, draw(K) {
      K.shaft(-24, 60, 5, R.ebony); K.band(38, 8, 7, R.dark); K.form([[52, -30, 1], [62, -34], [96, -34], [104, -28, 1], [102, -12], [94, -6], [94, 6], [102, 14], [104, 30, 1], [96, 36], [62, 36], [52, 32, 1], [56, 14], [62, 6], [62, -6], [56, -12]], R.dark, { tex: 'hammer', lw: 2.6 });
      K.form(poly([[50, -40], [106, -40], [108, -28], [48, -28]]), R.iron, { tex: 'hammer', lw: 2 }); K.form(poly([[48, 30], [108, 30], [104, 42], [52, 42]]), R.iron, { tex: 'hammer', lw: 2 }); K.crack('M60 -26L70 -14L66 -2L78 6L74 20L84 28M78 6L92 2M70 -14L84 -18L94 -26M66 -2L60 8', 2.4); K.form(ell(78, 0, 8.4, 8.4), R.dark, { lw: 1.6 }); K.fill(ell(78, 0, 5, 5), '#ff5a1f'); K.fill(ell(78, 0, 2.6, 2.6), '#ffe58a'); for (const [x, y] of [[56, -34], [100, -34], [56, 36], [100, 36]]) K.rivet(x, y, 2, R.iron);
      K.grip(-18, 14, 5.2, R.leather, 'wrap'); K.ball(-26, 0, 7, R.dark); K.crack('M-29 -2L-25 2L-22 -1', 1);
    } },
    // меч Аврелия: золотой гладий, внутри клинка горит уголь
    eternal: { hot: 20, halo: 'abyss', draw(K) {
      K.form(sym([[12, 10, 1], [22, 11.5], [48, 8.4], [78, 13], [94, 11.6], [122, 0, 1]]), R.gold, { tex: 'steel', lw: 2 }); K.fill(sp(sym([[18, 3, 1], [48, 2.6], [80, 4.4], [104, 0, 1]])), '#3d0c20'); K.crack('M20 0L34 -1.6L46 1.4L60 -1.8L74 2L88 -1L100 0M46 1.4L52 5M74 2L80 7M60 -1.8L66 -6', 1.6); K.edge('M16 -10.4Q48 -7 78 -11.6L116 -1.6', 1.5);
      for (const s of [-1, 1]) { K.form([[4, s * 5, 1], [10, s * 14], [6, s * 26], [-6, s * 33, 1], [16, s * 29], [20, s * 16], [15, s * 5, 1]], R.ebony, { lw: 1.8 }); } K.form(ell(8, 0, 10, 10), R.gold, { lw: 1.8, tex: 'hammer' }); K.gem(8, 0, 4.6, 5.4, ['#ffe58a', '#ff5a1f', '#7a1020']); K.grip(-18, 0, 4.8, ['#a86ad0', '#5a1a86', '#2a0c46', '#6f3266', '#160724'], 'wire'); K.form([[-17, -6, 1], [-24, -10], [-34, -7, 1], [-28, 0], [-34, 7, 1], [-24, 10], [-17, 6, 1]], R.gold, { lw: 1.6 });
    } },
    // топор Ульва: лезвие в форме волчьей пасти
    wolf: { hot: 50, draw(K) {
      K.shaft(-34, 96, 4.8, R.pale, { bend: 3 }); K.form([[56, -4, 1], [52, -16], [40, -24, 1], [58, -24], [66, -16], [76, -18, 1], [82, -4, 1]], R.steel, { tex: 'steel', lw: 1.9 });
      K.form([[56, 4, 1], [50, 18], [38, 34, 1], [46, 46], [68, 54], [92, 50], [108, 38, 1], [98, 30, 1], [92, 36, 1], [88, 26, 1], [82, 32, 1], [80, 18], [84, 4, 1]], R.steel, { tex: 'steel', lw: 2.2, low: [[40, 34], [68, 42], [104, 36], [100, 60], [40, 60]] }); K.edge('M41 35Q52 48 70 51Q92 50 105 39', 2.2); K.fill(poly([[64, 20], [74, 17], [70, 25]]), R.steel[4]); K.fill(ell(70, 20.6, 1.5, 1.3), '#ffd75a'); K.cut('M56 12Q60 26 54 34M62 32L78 34', R.steel, 1.4);
      K.band(58, 22, 7, R.dark, { tex: 'hammer' }); K.rivet(64, 0, 1.8, R.steel); K.rivet(74, 0, 1.8, R.steel); for (const [x, l] of [[48, 20], [44, 26], [40, 18]]) K.form([[x, 3], [x - 5, l * 0.6], [x - 3, l, 1], [x + 3, l * 0.6], [x + 3, 3]], ['#e6e2e6', '#9a94a0', '#55505c', '#7a6a92', '#29242e'], { lw: 1.3 }); K.grip(-28, 6, 5, R.leather, 'wrap'); K.form([[-34, -5], [-44, -3], [-50, 4, 1], [-40, 5], [-34, 5]], R.bone, { lw: 1.5 });
    } },
  };

  // ---------- Второе оружие уровня (G.ARMS) ----------
  const prongs = (K, x, m, o) => { for (const s of [-1, 1]) { K.form([[x, s * 3, 1], [x + 3, s * 14], [x + 13, s * 21], [x + 30, s * 20], [x + o, s * 17, 1], [x + 31, s * 14.4], [x + 17, s * 13.6], [x + 11, s * 4, 1]], m, { tex: 'steel', lw: 1.8 }); K.line(`M${x + 6} ${s * 14}Q${x + 14} ${s * 18.4} ${x + o - 6} ${s * 17.4}`, m[0], 2.2); K.form(poly([[x + o - 14, s * 19], [x + o - 24, s * 26], [x + o - 21, s * 17]]), m, { lw: 1.3 }); } K.form(sym([[x + 4, 4, 1], [x + 30, 3.2], [x + o - 10, 6.6, 1], [x + o + 13, 0, 1]]), m, { tex: 'steel' }); K.line(`M${x + 8} -.8L${x + o + 8} -.6`, m[0], 2.2); };
  const spike = (K, x, y, a, l, w, m) => { const u = [Math.cos(a), Math.sin(a)], n = [-u[1], u[0]]; K.form(poly([[x + n[0] * w, y + n[1] * w], [x + u[0] * l, y + u[1] * l], [x - n[0] * w, y - n[1] * w]].map((p) => p.map(n2))), m, { lw: 1.3 }); };
  const marble = ['#fffaf0', '#d9d0c4', '#8d8494', '#8a86b8', '#3a3040'];
  Object.assign(TR, {
    pugio: { hot: 14, draw(K) { // пугио: листовидный кинжал
      K.form(sym([[8, 9, 1], [20, 7.6], [40, 11], [54, 8.4], [70, 0, 1]]), R.bronze, { tex: 'hammer', low: 'M8 0L70 0L70 14L8 14Z' }); K.form(sym([[10, 2.6, 1], [44, 2.4], [60, 0, 1]]), R.bronze, { lw: 0.9 }); K.edge('M22 7.8Q40 11.4 54 8.4L68 .8', 1.8); K.nick(33, 9.4, 1.6, R.bronze);
      K.form([[1, -12, 1], [7, -13], [11, -9], [11, 9], [7, 13], [1, 12, 1]], R.bronze, { tex: 'hammer' }); for (const y of [-8, 0, 8]) K.rivet(6, y, 1.6, R.gold); K.grip(-14, 2, 4.4, R.leather, 'cord'); K.form(ell(-6, 0, 3.4, 6), R.bronze, { lw: 1.3 }); K.form([[-13, -9], [-19, -8], [-21, 0], [-19, 8], [-13, 9], [-11, 0]], R.bronze, { tex: 'hammer' });
    } },
    sica: { hot: 14, draw(K) { // сика: излом клинка, чтобы достать за щит
      const b = [[8, -6, 1], [34, -7.4], [50, -13, 1], [70, -25], [93, -43, 1], [90, -20], [76, -1], [58, 8.4], [34, 8], [8, 6.4, 1]];
      K.form(b, R.iron, { tex: 'steel', low: [[8, 1], [38, 1], [60, -5], [92, -40], [98, -10], [70, 16], [8, 16]] }); K.edge('M30 7.6Q58 9 75.4 -1.4Q89 -18 92.4 -40', 2.4); K.cut('M14 -2.6L38 -3.4Q58 -8 82 -29', R.iron, 1.4); K.nick(66, 5, 2, R.iron); K.nick(84, -11, 1.6, R.iron);
      K.form([[2, -12, 1], [8, -14], [12, -8], [12, 9], [8, 14], [2, 12, 1], [4, 0]], R.dark, { tex: 'hammer' }); K.rivet(7.4, 0, 1.8, R.gold); K.grip(-15, 3, 4.6, R.red, 'wrap'); K.form([[-13, -6, 1], [-19, -10], [-27, -8, 1], [-24, 0], [-27, 8, 1], [-19, 9], [-13, 6, 1]], R.dark, { tex: 'hammer' });
      K.line('M-24 5Q-31 11 -27 19', R.red[4], 3.4); K.line('M-24 5Q-31 11 -27 19', R.red[1], 1.8); K.form([[-29, 18, 1], [-25, 18, 1], [-22, 29], [-28, 26], [-32, 28]], R.red, { lw: 1.2 });
    } },
    romph: { hot: 34, draw(K) { // ромфея: клинок с рукоять длиной, чуть загнут вперёд
      const b = [[28, -6.5, 1], [66, -10], [104, -11], [140, -5], [172, 9], [190, 27, 1], [168, 25], [138, 15.4], [104, 9], [66, 7], [28, 6.5, 1]];
      K.form(b, R.steel, { tex: 'steel', low: [[28, 0], [70, -1], [108, 0], [142, 7], [188, 27], [160, 40], [28, 24]] });
      K.edge('M34 6.4Q86 6.6 120 11.4Q160 21 187 26.6', 2.6); K.fill(sp([[40, -4.6, 1], [80, -6.4], [116, -5.4], [146, 1, 1], [116, -1.8], [80, -2.6]]), R.steel[2]); K.line('M42 -2.8Q84 -3.4 116 -2.2Q134 .4 145 2', '#fff', 0.7);
      for (const x of [52, 64, 76]) K.cut(`M${x} 1.5l5 -3l5 3l-5 3Z`, R.gold, 1); K.nick(97, 8.6, 1.7, R.steel); K.nick(128, 13.2, 2, R.steel);
      K.form([[20, -12, 1], [27, -15], [33, -9], [30, 0], [34, 10], [27, 16], [20, 12, 1], [23, 0]], R.bronze, { tex: 'hammer' }); K.gem(26.4, 0, 2.6, 3.4, ['#ffc0b0', '#e0243c', '#5a0a20']);
      K.grip(-52, -20, 5, R.red, 'cord'); K.band(-20, 7, 6.4, R.bronze, { tex: 'hammer' }); K.grip(-12, 20, 5.2, R.red, 'cord'); K.form([[-51, -5, 1], [-58, -10], [-66, -7], [-70, 1, 1], [-65, 8], [-57, 9], [-51, 5, 1]], R.bronze, { tex: 'hammer' }); K.cut('M-57 -6Q-63 0 -57 6', R.bronze, 1.1);
    } },
    falx: { hot: 62, draw(K) { // фалькс: серп на длинном древке, режет внутренней кромкой
      K.shaft(-58, 74, 4.6, R.wood, { bend: 2 });
      const b = [[58, -8, 1], [86, -15], [116, -15], [141, -1], [153, 24], [150, 50, 1], [139, 32], [122, 16], [100, 9], [78, 8], [58, 8, 1]];
      K.form(b, R.iron, { tex: 'steel', low: [[58, 1], [90, -3], [118, 0], [138, 16], [149, 42], [140, 56], [100, 26], [58, 20]] });
      K.edge('M78 7Q103 8 122 15.4Q140 27 149 46', 2.6); K.cut('M66 -5Q92 -11 114 -10.4Q134 -4 145 18', R.iron, 1.4); K.nick(112, 11.6, 2.2, R.iron); K.nick(133, 25, 1.8, R.iron);
      K.fill(sp([[96, -12], [108, -14], [116, -9], [104, -7]]), 'rgba(170,86,40,.5)');
      for (const x of [56, 66]) K.band(x, 5, 8.4, R.rust, { tex: 'rust' }); K.rivet(58.5, 0, 1.6, R.iron); K.rivet(68.5, 0, 1.6, R.iron);
      K.grip(-48, -22, 5.3, R.rag, 'rag'); K.grip(-9, 14, 5.4, R.leather, 'wrap'); K.form([[-56, -6, 1], [-64, -5], [-67, 0], [-64, 5], [-56, 6, 1]], R.rust, { tex: 'rust' });
      K.form([[-60, 4], [-65, 14], [-61, 24], [-67, 33, 1], [-57, 25], [-55, 12]], R.red, { lw: 1.3 });
    } },
    fuscina: { hot: 100, draw(K) {
      K.shaft(-70, 112, 4.2, R.wood, { bend: 1.5 }); prongs(K, 108, R.bronze, 50); K.fill(sp([[116, 10], [126, 16], [134, 14], [122, 8]]), 'rgba(80,185,155,.55)'); K.line('M112 -14Q122 -19 138 -18', 'rgba(80,185,155,.5)', 2);
      K.form([[94, -5.4, 1], [104, -8], [113, -6, 1], [113, 6, 1], [104, 8], [94, 5.4, 1]], R.bronze, { tex: 'hammer' }); for (const x of [84, 88.6]) K.line(`M${x} -5.6L${x + 3} 5.6`, R.rag[4], 4), K.line(`M${x} -5.6L${x + 3} 5.6`, R.rag[1], 2.2); K.line('M88 6Q82 15 88 24M91 6Q93 14 98 19', R.rag[4], 3); K.line('M88 6Q82 15 88 24M91 6Q93 14 98 19', R.rag[0], 1.4);
      K.grip(-14, 14, 5, R.leather, 'wrap'); K.form(sym([[-73, 0, 1], [-66, 5], [-58, 5, 1]]), R.bronze, { lw: 1.5 });
    } },
    thresh: { hot: 40, draw(K) { K.shaft(-34, 56, 4.6, R.wood, { bend: 2, wob: 0.9 }); K.grip(-16, 12, 5.4, R.rag, 'rag'); K.band(48, 7, 6.6, R.rust, { tex: 'rust' }); K.line('M55 0a5 5 0 1 1 10 0a5 5 0 1 1 -10 0', R.rust[4], 4.4); K.line('M55 0a5 5 0 1 1 10 0a5 5 0 1 1 -10 0', R.rust[0], 2); }, chain: { x: 62, y: 0, n: 2, step: 8, m: R.rust, head: 'threshHead', at: 27 } },
    star: { hot: 40, draw(K) { K.shaft(-34, 56, 4.4, R.ebony); for (const x of [18, 32]) K.band(x, 4, 5.8, R.steel); K.form([[44, -5, 1], [52, -8], [60, -6, 1], [66, 0], [60, 6, 1], [52, 8], [44, 5, 1]], R.steel, { tex: 'hammer' }); K.cut('M51 -7L51 7', R.steel, 1.2); K.grip(-18, 12, 5.2, R.red, 'cord'); K.form([[-33, -5, 1], [-40, -7], [-44, 0, 1], [-40, 7], [-33, 5, 1]], R.steel); K.line('M64 0a4 4 0 1 1 8 0a4 4 0 1 1 -8 0', R.steel[4], 4); K.line('M64 0a4 4 0 1 1 8 0a4 4 0 1 1 -8 0', R.steel[1], 2); }, chain: { x: 69, y: 1, n: 6, step: 7.4, m: R.steel, head: 'starHead', at: 14 } },
    triumph: { hot: 18, draw(K) { // парадный клинок: воронёный дол, лавр у гарды, круглое навершие с камнем
      K.form(sym([[9, 10, 1], [24, 8.4], [60, 9], [92, 12], [104, 8], [120, 0, 1]]), R.steel, { tex: 'steel', low: 'M9 0L120 0L120 16L9 16Z' }); K.form(sym([[12, 4.4, 1], [64, 3.8], [90, 0, 1]]), R.gold, { lw: 1, tex: 'hammer' }); K.edge('M16 9Q60 9.4 92 12Q106 9 118 .8', 2.2);
      for (let x = 20; x < 78; x += 9) K.cut(`M${x} 0l6 -3M${x} 0l6 3`, R.gold, 0.9);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) K.form([[6 + i * 1.5, s * (5 + i * 5), 1], [13 + i * 2, s * (6 + i * 5)], [18 + i, s * (11 + i * 5), 1], [9 + i, s * (11 + i * 5)]], R.gold, { lw: 1.1 }); K.form(ell(7, 0, 6, 7), R.gold, { tex: 'hammer' }); K.gem(7, 0, 3, 3.6, ['#ffc0b0', '#e0243c', '#5a0a20']);
      K.grip(-16, 1, 4.7, R.bone, 'cord'); K.band(-19, 5, 6.4, R.gold); K.form(ell(-26, 0, 9, 9.6), R.gold, { tex: 'hammer', diag: true }); K.cut('M-32 -3Q-26 -8 -20 -3M-32 3Q-26 8 -20 3', R.gold, 1.2); K.gem(-26, 0, 3.4, 3.4, ['#ffc0b0', '#e0243c', '#5a0a20']);
    } },
    cleaver: { hot: 44, draw(K) { // тесак: широкий лоб, зазубрины, дыра под крюк
      K.shaft(-20, 48, 4.8, R.pale); K.form([[40, -9, 1], [104, -12, 1], [109, -7, 1], [107, 12], [110, 33, 1], [96, 37], [70, 36], [47, 31, 1], [44, 12], [38, 7, 1]], R.rust, { tex: 'rust', low: 'M38 18L114 16L114 42L38 42Z' }); K.fill(poly([[48, 27], [109, 28], [109, 32.4], [96, 36], [70, 35], [48, 30.4]]), 'rgba(200,205,212,.75)');
      K.edge('M49 30.6Q72 36 96 36L108.6 32.6', 2.2); K.nick(63, 34, 3, R.rust); K.nick(88, 36.4, 2.4, R.rust); K.nick(99, 35.6, 1.8, R.rust); K.hole(ell(98, -2, 4, 4), R.rust); K.cut('M52 -5L88 -7', R.rust, 1.4); K.fill(sp([[72, 24], [82, 18], [90, 25], [84, 33], [74, 33]]), 'rgba(140,16,32,.65)'); K.fill(sp([[92, 14], [97, 11], [100, 16], [95, 18]]), 'rgba(140,16,32,.6)');
      for (const x of [42, 50]) K.rivet(x, -1, 2, R.iron); K.grip(-17, 12, 5.4, R.rag, 'rag');
    } },
    beard: { hot: 54, draw(K) { // бородатый топор: нижний рог уходит к рукояти
      K.shaft(-26, 104, 4.4, R.wood, { bend: -2 }); K.form([[80, -11, 1], [97, -11, 1], [99, 4], [110, 13], [122, 14, 1], [121, 32], [106, 46], [80, 52], [50, 53, 1], [54, 41], [70, 34], [79, 23], [80, 8]], R.steel, { tex: 'steel', low: [[52, 44], [84, 40], [122, 16], [126, 50], [50, 60]] });
      K.edge('M52 51.6Q82 51.6 105 44.4Q119 32 121 16', 3); K.cut('M85 -6L94 -6M85 -2L95 -2', R.steel, 1.2); K.cut('M88 16Q98 18 98 26Q96 35 84 38Q74 40 72 44M98 26Q106 28 112 22', R.steel, 1.5); K.nick(70, 52, 2, R.steel); K.nick(111, 39, 1.8, R.steel);
      K.form([[80, -9, 1], [78, -17], [84, -21, 1], [94, -18], [97, -9, 1]], R.steel, { tex: 'steel' }); for (const x of [58, 66]) K.line(`M${x} -6L${x + 5} 6`, R.leather[4], 4.4), K.line(`M${x} -6L${x + 5} 6`, R.leather[0], 2.2); K.grip(-20, 14, 5.2, R.leather, 'wrap'); K.form(ell(-28, 0, 5, 6.6), R.bone, { lw: 1.6 });
    } },
    jove: { hot: 56, halo: 'sun', draw(K) { // топор Юпитера: молния вместо обуха, на щеке солнце
      K.shaft(-24, 108, 4.4, R.blue, { tex: null }); for (let x = 18; x < 70; x += 10) K.line(`M${x} 5L${x + 8} -5`, R.gold[1], 1.8);
      K.form(poly([[82, -6], [74, -20], [84, -19], [75, -36], [87, -32], [82, -54], [101, -26], [92, -27], [102, -6]]), R.gold, { tex: 'hammer' }); K.line('M89 -9L85 -24L92 -24L86 -42', '#fffbe0', 1.6);
      K.form([[78, 6, 1], [74, 18], [58, 27, 1], [56, 42], [68, 53, 1], [90, 56], [112, 50], [126, 36, 1], [122, 22, 1], [108, 17], [104, 6, 1]], R.gold, { tex: 'hammer', low: [[56, 38], [90, 42], [124, 28], [130, 60], [54, 64]] }); K.edge('M58 43L68 51.4Q90 55 111 48.4L124 35', 3); K.form(ell(91, 29, 9, 9), R.blue, { lw: 1.4 }); K.cut('M91 22L88 29L93 29L90 36', R.gold, 2);
      K.form(ell(92, 0, 13, 9), R.gold, { tex: 'hammer' }); K.gem(92, 0, 5, 4.6, ['#e8fbff', '#4aa8f0', '#143a7a']); K.band(70, 6, 6.4, R.gold); K.band(13, 5, 6.4, R.gold); K.form(sym([[104, 5, 1], [112, 6], [124, 0, 1]]), R.gold); K.grip(-18, 12, 5.2, R.red, 'wire'); K.form([[-16, -6, 1], [-23, -10], [-33, 0, 1], [-23, 10], [-16, 6, 1]], R.gold, { tex: 'hammer' });
    } },
    column: { hot: 50, draw(K) { // обломок мраморной колонны на жерди
      K.shaft(-22, 60, 5, R.wood, { wob: 1 }); K.form([[50, -15, 1], [96, -15, 1], [96, 15, 1], [50, 15, 1]], marble, { tex: 'stone' }); for (const y of [-10, -4, 2, 8]) { K.line(`M50 ${y + 1.6}L97 ${y + 1.6}`, marble[2], 2.6); K.line(`M50 ${y + 3.6}L97 ${y + 3.6}`, marble[0], 1.2); }
      K.form([[92, -17, 1], [99, -20], [106, -24, 1], [121, -24, 1], [118, -12, 1], [123, -5, 1], [117, 3, 1], [121, 13, 1], [116, 24, 1], [106, 24, 1], [99, 20], [92, 17, 1]], marble, { tex: 'stone' }); for (const s of [-1, 1]) { K.line(`M102 ${s * 5}Q112 ${s * 3} 112 ${s * 11}Q110 ${s * 17} 104 ${s * 14}Q102 ${s * 10} 107 ${s * 9.6}`, marble[4], 2.8); K.line(`M102 ${s * 5}Q112 ${s * 3} 112 ${s * 11}Q110 ${s * 17} 104 ${s * 14}Q102 ${s * 10} 107 ${s * 9.6}`, marble[0], 1.1); }
      K.form([[44, -17, 1], [53, -19, 1], [54, -6, 1], [51, 2, 1], [55, 9, 1], [53, 19, 1], [44, 17, 1]], marble, { tex: 'stone' }); K.cut('M68 -14L74 -4L70 4L78 14M86 -14L83 -6', marble, 1.4); K.fill(sp([[108, 14], [116, 10], [117, 20], [109, 22]]), 'rgba(140,16,32,.55)'); K.fill(sp([[58, 10], [70, 8], [74, 14], [60, 15]]), 'rgba(110,150,70,.45)');
      for (const x of [60, 82]) { K.line(`M${x} -17L${x + 3} 17`, R.rag[4], 6.4); K.line(`M${x} -17L${x + 3} 17`, R.rag[1], 4); K.line(`M${x - 1} -16L${x + 2} 16`, R.rag[0], 1); } K.grip(-18, 12, 5.6, R.leather, 'wrap'); K.band(34, 6, 7, R.rust, { tex: 'rust' });
    } },
    flange: { hot: 58, draw(K) { // пернач: перья-лопасти вокруг стержня
      K.shaft(-22, 70, 4.4, R.ebony); for (const s of [-1, 1]) { K.form([[64, s * 4, 1], [68, s * 13], [80, s * 25, 1], [87, s * 18], [98, s * 22, 1], [106, s * 11], [110, s * 4, 1]], R.steel, { tex: 'steel' }); K.hole(ell(84, s * 11.4, 2.6, 2.6), R.steel); K.edge(`M70 ${s * 14}L80 ${s * 24}L87 ${s * 17.4}L98 ${s * 21}L105 ${s * 11}`, 1.5); }
      K.form([[63, -3.4, 1], [78, -8], [90, -5], [102, -7.4], [112, -2, 1], [112, 2, 1], [102, 7.4], [90, 5], [78, 8], [63, 3.4, 1]], R.steel, { tex: 'steel' }); K.line('M66 0L110 0', '#fff', 1.1); K.cut('M66 1.6L110 1.6', R.steel, 1.2);
      K.form(sym([[108, 6, 1], [115, 7], [126, 0, 1]]), R.bronze, { tex: 'hammer' }); K.form([[54, -6, 1], [60, -9.4], [67, -7, 1], [67, 7, 1], [60, 9.4], [54, 6, 1]], R.bronze, { tex: 'hammer' }); for (const x of [30, 42]) K.band(x, 4, 5.8, R.bronze); K.grip(-18, 12, 5, R.red, 'cord'); K.form(ell(-25, 0, 6, 7), R.bronze, { tex: 'hammer' });
    } },
    fork: { hot: 104, draw(K) { // вилы: два рога из развилки, один короче, сено ещё не осыпалось
      K.shaft(-66, 112, 4, R.pale, { bend: 4, wob: 0.9 }); K.form([[104, -5, 1], [116, -7], [124, -15], [142, -17], [164, -12, 1], [142, -11.4], [129, -8], [124, 0], [128, 8], [138, 11.6], [152, 13, 1], [138, 17.4], [122, 14.6], [114, 7], [104, 5, 1]], R.rust, { tex: 'rust' }); K.line('M120 -11Q132 -15.6 154 -13', R.iron[0], 1.6); K.line('M121 11Q130 14.6 146 13.6', R.iron[1], 1.2);
      for (const x of [94, 100, 106]) { K.line(`M${x} -6L${x + 4} 6`, R.rag[4], 4.2); K.line(`M${x} -6L${x + 4} 6`, R.rag[1], 2.4); } for (const d of ['M122 2q8 8 4 20', 'M124 -4q12 2 20 10', 'M118 6q0 10 -8 18', 'M126 -9q6 8 18 6']) { K.line(d, '#5a4218', 2.6); K.line(d, '#e8c45a', 1.3); } K.grip(-13, 13, 4.9, R.rag, 'rag');
    } },
    boarspear: { hot: 100, draw(K) { // рогатина: лист и два крыла, не пускающие зверя по древку
      K.shaft(-70, 112, 4.3, R.wood); for (const s of [-1, 1]) K.form([[104, s * 4, 1], [103, s * 12], [94, s * 22, 1], [109, s * 19], [115, s * 10], [116, s * 4, 1]], R.iron, { tex: 'steel' }); K.form(sym([[112, 4, 1], [120, 11], [134, 13.4], [152, 9], [172, 0, 1]]), R.steel, { tex: 'steel', low: 'M112 0L172 0L172 18L112 18Z' }); K.line('M116 0L168 0', '#fff', 1.1); K.edge('M121 10.4Q134 14 151 9L170 .8', 2); K.nick(142, 12, 1.8, R.steel);
      K.form([[92, -5, 1], [104, -6.6], [115, -5, 1], [115, 5, 1], [104, 6.6], [92, 5, 1]], R.iron, { tex: 'hammer' }); K.rivet(98, 0, 1.7, R.bronze); for (const [x, l] of [[84, 24], [80, 18], [88, 16]]) K.form([[x, 3], [x - 4, l * 0.6], [x - 2, l + 4, 1], [x + 3, l * 0.6], [x + 3, 3]], ['#a5794e', '#6b4128', '#3a2220', '#543455', '#1f0f10'], { lw: 1.2 }); K.band(78, 12, 5.8, R.leather); K.grip(-15, 14, 4.9, R.leather, 'wrap'); K.form(sym([[-76, 0, 1], [-66, 5], [-58, 5, 1]]), R.iron, { lw: 1.5 });
    } },
    glaive: { hot: 92, draw(K) { // глефа: длинное изогнутое лезвие с шипом на обухе
      K.shaft(-72, 100, 4.3, R.ebony); K.form([[94, -6, 1], [112, -11], [120, -21, 1], [125, -11], [146, -9], [166, -2], [180, 12, 1], [162, 13], [140, 13.4], [118, 14], [106, 10], [94, 6, 1]], R.steel, { tex: 'steel', low: [[94, 2], [130, 3], [160, 4], [182, 12], [160, 24], [100, 20]] }); K.edge('M108 10.6Q138 14.6 178 12', 2.6); K.cut('M104 -2Q130 -6 154 -1', R.steel, 1.4); K.fill(ell(116, 1, 2.6, 2.6), R.steel[4]); K.nick(134, 13.4, 1.8, R.steel);
      K.form([[80, -5.4, 1], [90, -9], [99, -7, 1], [99, 7, 1], [90, 9], [80, 5.4, 1]], R.gold, { tex: 'hammer' }); K.gem(90, 0, 3, 3.6, ['#ffc0b0', '#e0243c', '#5a0a20']); K.form([[76, 4, 1], [84, 4, 1], [82, 18], [88, 30, 1], [78, 26], [72, 34, 1], [73, 18]], R.red, { tex: 'cloth', lw: 1.4 }); K.band(73, 10, 6, R.red, { tex: 'cloth' }); for (const x of [-34, 30, 50]) K.band(x, 4, 5.4, R.gold); K.grip(-15, 14, 4.9, R.red, 'cord'); K.form(sym([[-80, 0, 1], [-70, 6], [-60, 5, 1]]), R.gold, { lw: 1.5 });
    } },
    // боевая часть цепа и кистеня: отдельный спрайт, висит на звеньях
    threshHead: { hot: -30, draw(K) { K.form([[-28, -4, 1], [-10, -6], [14, -7.6], [27, -7], [30, 0], [27, 7], [14, 7.6], [-10, 6], [-28, 4, 1]], R.pale, { tex: 'wood' }); for (const x of [-27, 8, 21]) K.band(x, 5, 7.8, R.rust, { tex: 'rust' }); for (const x of [10.5, 23.5]) for (const y of [-6, 0, 6]) K.rivet(x, y, 1.6, R.iron); } },
    starHead: { hot: -30, draw(K) { for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + 0.2; spike(K, Math.cos(a) * 11, Math.sin(a) * 11, a, 15, 4.2, R.steel); } K.form(ell(0, 0, 14.5, 14.5), R.iron, { tex: 'hammer', diag: true }); K.cut('M-14 -3Q0 5 14 -3', R.iron, 1.4); for (const [x, y] of [[-6, -7], [5, -8], [0, 7], [9, 5], [-9, 6]]) spike(K, x, y + 2, -1.2, 8, 3, R.steel); K.fill(sp([[5, 9], [11, 6], [10, 12], [4, 14]]), 'rgba(140,16,32,.6)'); K.glint(4, -8, 5); } },
  });
  // ---------- Оружие 1.3: большое (big в G.ARMS, two: где лежит дальняя кисть) и оружие сетов ----------
  const BLK = ['#aab4cc', '#4b5268', '#1d2030', '#5a4a86', '#0b0b14'], CRIM = ['#ff8f7a', '#c01f34', '#5c0c20', '#6f3266', '#24060f'];
  const SILV = ['#ffffff', '#cfd4f2', '#7d86bd', '#6a7ce0', '#20224a'], SANDY = ['#ffe9b0', '#cf9a4e', '#744a26', '#6b5478', '#2a1a16'], WOLFY = ['#d8d6da', '#8b8893', '#4c4956', '#676393', '#1f1c28'], VIOL = ['#f0d0ff', '#9a3ad0', '#3a0a5a'], VIOLC = ['#b478e0', '#6b2496', '#350f52', '#8b3a6a', '#170622'];
  Object.assign(TR, {
    oath: { hot: 26, box: [-70, -62, 306, 124], two: -29, draw(K) { // двуручник Чёрного рыцаря: воронёная сталь, светлая заточка, алый дол
      const b = sym([[16, 10, 1], [44, 10.5], [50, 15.5, 1], [120, 14], [176, 15.5], [196, 12, 1], [218, 0, 1]]);
      K.form(b, BLK, { tex: 'steel', low: 'M16 0L218 0L218 20L16 20Z' });
      for (const s of [-1, 1]) { K.fill(sp([[50, s * 15, 1], [120, s * 13.4], [176, s * 15], [196, s * 11.6, 1], [216, 0, 1], [194, s * 7, 1], [174, s * 9.6], [120, s * 8.4], [52, s * 9.6, 1]]), s < 0 ? 'rgba(236,243,252,.95)' : 'rgba(158,172,198,.95)'); K.edge(s < 0 ? 'M52 -14.6Q120 -12.8 176 -14.6L195 -11.4L215 -.8' : 'M52 14.6Q120 12.8 176 14.6L195 11.4L215 .8', 1.4); K.form([[40, s * 9, 1], [46, s * 13], [44, s * 25, 1], [53, s * 17], [56, s * 13.6, 1]], BLK, { lw: 1.7, tex: 'steel' }); }
      K.form(sym([[24, 3.4, 1], [120, 3], [168, 0, 1]]), CRIM, { lw: 1.1 }); for (let x = 62; x < 150; x += 17) K.cut(`M${x} -2.4l4 2.4l-4 2.4M${x + 6} -2l0 4`, BLK, 0.9);
      K.nick(98, 14, 2.6, BLK); K.nick(151, 14.6, 2, BLK); K.nick(128, 13.4, 1.6, BLK);
      K.form([[6, -9, 1], [3, -23], [-5, -37, 1], [8, -39], [15, -46, 1], [18, -35], [15, -20], [20, -9, 1], [20, 9, 1], [15, 20], [18, 35], [15, 46, 1], [8, 39], [-5, 37, 1], [3, 23], [6, 9, 1]], BLK, { tex: 'hammer', lw: 2.2 });
      K.cut('M10 -14Q9 -25 12 -36M10 14Q9 25 12 36', BLK, 1.4); K.form(poly([[12, -11], [21, 0], [12, 11], [3, 0]]), BLK, { lw: 1.5 }); K.gem(12, 0, 4.4, 5.4, ['#ffc0b0', '#e0243c', '#4a0818']);
      K.grip(-46, 5, 5, R.ebony, 'cord'); K.band(-24, 5, 6.6, BLK); K.form([[-44, -6, 1], [-50, -11], [-58, -9], [-67, 0, 1], [-58, 9], [-50, 11], [-44, 6, 1]], BLK, { tex: 'hammer' }); K.gem(-53, 0, 3.6, 3.6, ['#ffc0b0', '#e0243c', '#4a0818']);
      K.form([[4, 6], [-4, 18], [1, 30], [-7, 44, 1], [5, 36], [8, 20], [9, 8]], CRIM, { tex: 'cloth', lw: 1.4 });
    } },
    sting: { hot: 18, draw(K) { // клинок скорпиона: долгий изгиб чёрной стали, на конце жало
      const b = [[8, -6, 1], [40, -8], [76, -14], [108, -28], [132, -50, 1], [130, -26], [112, -6], [84, 8], [46, 11], [8, 7, 1]];
      K.form(b, BLK, { tex: 'steel', low: [[8, 2, 1], [46, 4], [84, 0], [112, -14], [131, -40, 1], [134, -10], [90, 16], [8, 14, 1]] }); K.line('M14 7.4Q46 11 84 7Q113 -7 129.6 -27L131 -46', R.steel[1], 4); K.edge('M14 7.4Q46 11 84 7Q113 -7 129.6 -27L131 -46', 2);
      K.line('M20 -1.6Q64 -2.6 98 -18', SANDY[4], 4); K.line('M20 -1.6Q64 -2.6 98 -18', SANDY[1], 2.2); for (const [x, y, a] of [[52, -9, -1.9], [72, -13, -2], [92, -21, -2.15]]) spike(K, x, y, a, 13, 5, SANDY);
      K.form([[126, -38, 1], [130, -56], [122, -61, 1], [136, -60], [139, -46], [132, -30, 1]], SANDY, { lw: 1.5 }); K.line('M131 -54Q135 -47 132 -38', '#a6d84a', 1.8);
      for (const s of [-1, 1]) K.form([[4, s * 3, 1], [1, s * 12], [9, s * 22], [21, s * 21, 1], [13, s * 15], [12, s * 4, 1]], SANDY, { tex: 'hammer', lw: 1.8 }); K.form(ell(7, 0, 7, 8), SANDY, { tex: 'hammer' }); K.gem(7, 0, 3.4, 4, ['#f0ffb0', '#8fd04a', '#2f5a1a']);
      K.grip(-19, 1, 4.7, R.leather, 'cord'); K.form([[-17, -5, 1], [-24, -9], [-33, -4], [-37, 6, 1], [-28, 5], [-23, 9], [-17, 5, 1]], SANDY, { tex: 'hammer' });
    } },
    aquila: { hot: 16, draw(K) { // гладий преторианца: белая сталь, золотой дол, крылья орла вместо гарды
      K.form(sym([[9, 11, 1], [26, 10], [50, 9], [74, 13], [86, 12], [108, 0, 1]]), R.steel, { tex: 'steel', low: 'M9 0L108 0L108 16L9 16Z' }); K.form(sym([[14, 4, 1], [66, 3.4], [84, 0, 1]]), R.gold, { lw: 1, tex: 'hammer' }); K.edge('M14 10.4Q50 8.4 74 12.4Q88 11 106 1', 2.2); K.edge('M14 -10.4Q50 -8.4 74 -12.4Q88 -11 106 -1', 1.4); for (let x = 22; x < 64; x += 10) K.cut(`M${x} -2.4l4 2.4l-4 2.4`, R.gold, 1);
      for (const s of [-1, 1]) { K.form([[3, s * 3, 1], [2, s * 13], [8, s * 26], [22, s * 31, 1], [20, s * 25, 1], [25, s * 22, 1], [20, s * 18, 1], [23, s * 13, 1], [15, s * 11], [13, s * 3, 1]], R.gold, { lw: 1.8, tex: 'hammer' }); K.cut(`M7 ${s * 9}Q9 ${s * 20} 18 ${s * 27}M10 ${s * 8}Q13 ${s * 17} 21 ${s * 21}`, R.gold, 1.1); } K.form(ell(8, 0, 7.4, 8), R.gold, { tex: 'hammer' }); K.gem(8, 0, 3.8, 4.4, VIOL);
      K.grip(-16, 2, 4.8, R.bone, 'cord'); K.form([[-14, -7, 1], [-20, -10], [-28, -6], [-31, 0], [-28, 6], [-20, 10], [-14, 7, 1]], R.gold, { tex: 'hammer', diag: true }); K.gem(-22, 0, 3.6, 3.6, VIOL); K.line('M-28 5Q-34 14 -29 22', '#24083a', 4); K.line('M-28 5Q-34 14 -29 22', '#8b3ac0', 2.2); K.form([[-32, 20, 1], [-26, 20, 1], [-24, 34], [-29, 31], [-35, 34]], VIOLC, { lw: 1.3 });
    } },
    fenrir: { hot: 110, box: [-84, -66, 276, 132], two: -30, draw(K) { // секира Северного волка: два бородатых лезвия, руны, волчий хвост
      K.c.translate(14, 0); // лезвия дальше от лица
      K.shaft(-66, 146, 5, R.wood, { bend: -2 }); for (const s of [-1, 1]) { const o = [[98, s * 7, 1], [94, s * 22], [78, s * 42], [72, s * 56, 1], [96, s * 61], [124, s * 58], [148, s * 44], [158, s * 26, 1], [140, s * 22], [130, s * 14], [126, s * 7, 1]]; K.form(o, R.steel, { tex: 'steel', lw: 2.1 }); K.edge(`M75 ${s * 55.4}Q98 ${s * 59.4} 123 ${s * 56.4}Q146 ${s * 43} 156 ${s * 27.4}`, 3); K.cut(`M102 ${s * 12}Q100 ${s * 28} 88 ${s * 46}M124 ${s * 12}Q130 ${s * 23} 144 ${s * 30}`, R.steel, 1.4); K.crack(`M106 ${s * 22}v${s * 14}M106 ${s * 24}l6 ${s * 4}M106 ${s * 29}l6 ${s * 4}M120 ${s * 24}l-3 ${s * 7}l5 ${s * 7}M131 ${s * 28}v${s * 13}M131 ${s * 31}l5 ${s * 5}`, 1.1, ELS.frost); K.nick(s < 0 ? 104 : 116, s < 0 ? -58 : 58, 2.4, R.steel); }
      K.form([[92, -9, 1], [112, -11], [132, -9, 1], [132, 9, 1], [112, 11], [92, 9, 1]], R.iron, { tex: 'hammer' }); K.cut('M98 -6L104 6L110 -6L116 6L122 -6L128 6', R.iron, 1.5); K.form(sym([[134, 6, 1], [146, 7], [164, 0, 1]]), R.iron, { tex: 'hammer' });
      for (const x of [70, 80]) K.band(x, 5, 6.8, R.bronze); K.grip(-50, 14, 5.6, R.leather, 'wrap'); for (const [x, l, k] of [[62, 34, -5], [68, 40, 0], [74, 32, 6]]) K.form([[x - 4, 4], [x + k - 5, l * 0.6], [x + k - 1, l + 6, 1], [x + k + 5, l * 0.6], [x + 5, 4]], WOLFY, { lw: 1.4 }); K.form([[-62, -6, 1], [-70, -9], [-78, 0, 1], [-70, 9], [-62, 6, 1]], R.iron, { tex: 'hammer' });
    } },
    tides: { hot: 104, box: [-84, -62, 284, 124], draw(K) { // трезубец Морского охотника: зубья-волны, раковина, коралл
      K.shaft(-74, 112, 4.4, R.sea, { tex: 'hammer', wob: 0 }); for (let x = -20; x < 90; x += 22) if (x < -14 || x > 14) K.line(`M${x} -4L${x + 8} 4M${x + 8} -4L${x} 4`, 'rgba(18,42,58,.7)', 1.2);
      for (const s of [-1, 1]) { K.form([[106, s * 4, 1], [112, s * 20], [128, s * 31], [146, s * 28], [158, s * 34], [186, s * 25, 1], [164, s * 24], [148, s * 18], [130, s * 20], [122, s * 12], [120, s * 4, 1]], R.sea, { tex: 'steel', lw: 2 }); K.form(poly([[164, s * 31], [152, s * 43], [152, s * 30]]), R.sea, { lw: 1.4 }); K.line(`M116 ${s * 16}Q130 ${s * 27} 146 ${s * 23.6}Q158 ${s * 29} 178 ${s * 25.6}`, R.sea[0], 2); K.line(`M104 ${s * 7}q8 ${s * 5} 5 ${s * 13}M108 ${s * 13}l8 ${s * 3}`, '#4a1420', 4.4); K.line(`M104 ${s * 7}q8 ${s * 5} 5 ${s * 13}M108 ${s * 13}l8 ${s * 3}`, '#ea6a4e', 2.4); }
      K.form(sym([[114, 5, 1], [150, 4], [168, 9, 1], [194, 0, 1]]), R.sea, { tex: 'steel' }); K.line('M120 -1L190 -.4', '#fff', 1.2); K.edge('M168 8L191 1', 2);
      const f = []; for (let i = 0; i <= 8; i++) { const a = -1.25 + i * 0.3125; f.push([102 + Math.cos(a) * (i % 2 ? 23 : 20), Math.sin(a) * (i % 2 ? 19 : 17)]); } K.form([[94, 5], [94, -5], ...f], R.bone, { lw: 1.8, diag: true }); for (let i = 0; i < 7; i++) { const a = -1 + i / 3; K.line(`M98 0L${n2(102 + Math.cos(a) * 18)} ${n2(Math.sin(a) * 16)}`, R.bone[2], 1.3); } K.gem(97, 0, 3.6, 3.6, ['#ffffff', '#f6e6ea', '#b79ab0']);
      K.band(84, 6, 6, R.bronze); K.grip(-16, 15, 5, R.rag, 'cord'); K.form(sym([[-82, 0, 1], [-74, 6], [-62, 5.4, 1]]), R.bronze, { lw: 1.6 });
    } },
    dawn: { hot: 96, halo: 'sun', box: [-84, -62, 280, 124], draw(K) { // посох-копьё Жреца Солнца: лучистый диск, из него копейное жало
      K.shaft(-74, 104, 4.3, ['#fffdf4', '#efe2c6', '#a8916c', '#92749a', '#3a2a1c'], { wob: 0 }); for (const x of [-44, 28, 46, 64]) K.band(x, 5, 5.6, R.gold);
      K.form(star(122, 0, 38, 23, 14, 0.224), R.gold, { tex: 'hammer', lw: 2, diag: true }); K.form(ell(122, 0, 23, 23), R.gold, { tex: 'hammer', diag: true, lw: 1.8 }); K.form(ell(122, 0, 16, 16), ['#fffdf4', '#f1e4c8', '#b89a6a', '#c4744a', '#6a3a16'], { diag: true, lw: 1.3 }); K.form(star(122, 0, 14, 6, 8), R.gold, { lw: 1.1 }); K.gem(122, 0, 6, 6, ['#fff2b0', '#ff8a2a', '#b3221a']);
      K.form(sym([[150, 5, 1], [156, 11, 1], [170, 9], [192, 0, 1]]), R.gold, { tex: 'steel' }); K.line('M152 0L188 0', '#fffbe0', 1.4); K.edge('M157 10L170 8L189 .8', 1.8);
      K.form([[92, -4, 1], [84, -10, 1], [98, -8], [104, -4, 1], [104, 4, 1], [98, 8], [84, 10, 1], [92, 4, 1]], R.gold, { lw: 1.6 }); for (const [x, l] of [[80, 30], [87, 38]]) K.form([[x - 3, 4, 1], [x + 3, 4, 1], [x + 5, l * 0.6], [x + 1, l], [x - 5, l - 5], [x - 2, l * 0.5]], ['#fffdf4', '#efe2c6', '#a8916c', '#92749a', '#3a2a1c'], { tex: 'cloth', lw: 1.3 }); K.grip(-16, 15, 5, R.red, 'wire'); K.ball(-76, 0, 6.6, R.gold);
    } },
    // ---- мечи ----
    sawfish: { hot: 20, draw(K) { // рыло рыбы-пилы, примотанное к палке
      K.form(sym([[12, 7, 1], [40, 8], [80, 6.4], [108, 5.4], [117, 0]]), R.bone, { tex: 'stone' }); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const x = 24 + i * 10, y = 7.6 - i * 0.28; K.form(poly([[x - 3, s * (y - 1)], [x + 4, s * (y + 10 - i * 0.4)], [x + 4, s * (y - 1)]]), R.bone, { lw: 1.4 }); }
      K.line('M18 0Q60 -2 108 0', R.bone[2], 2); K.cut('M24 -3L52 -3.6M34 3L70 2.6', R.bone, 1); K.fill(sp([[70, 2], [86, 1], [88, 6], [72, 7]]), 'rgba(140,16,32,.5)'); K.shaft(-22, 20, 4.8, R.pale); for (const x of [6, 11, 16]) { K.line(`M${x} -7L${x + 4} 7`, R.rag[4], 4.6); K.line(`M${x} -7L${x + 4} 7`, R.rag[0], 2.6); } K.grip(-17, 4, 5, R.rag, 'rag'); K.form([[-20, 4], [-27, 12], [-23, 20], [-28, 27, 1], [-19, 22], [-15, 6]], R.blue, { lw: 1.3 });
    } },
    khopesh: { hot: 34, draw(K) { // хопеш: прямая пята и крутой серп
      const b = [[8, -4.6, 1], [40, -5], [52, -14], [70, -26], [94, -24], [110, -8], [113, 16, 1], [104, 10], [96, -2], [84, -9], [70, -7], [60, 3], [48, 7], [8, 5, 1]]; K.form(b, R.bronze, { tex: 'hammer' }); K.edge('M44 -7.4Q54 -16 70 -24.6Q94 -23 108.6 -7.6L112 13', 2.8); K.cut('M14 0L44 .6Q58 -2 70 -14Q92 -16 104 2', R.bronze, 1.4); K.hole(ell(108, 7, 1.9, 1.9), R.bronze); for (const x of [18, 27, 36]) K.cut(`M${x} -3l3 3l-3 3`, R.bronze, 1); K.line('M12 4Q34 6 48 6', 'rgba(70,170,140,.6)', 1.8);
      K.form([[3, -8, 1], [10, -8], [13, 0], [10, 8], [3, 8, 1]], R.gold); K.grip(-17, 4, 4.7, R.blue, 'wire'); K.band(-8, 4, 5.6, R.gold); K.form([[-15, -5, 1], [-22, -9], [-29, -9, 1], [-26, 0], [-29, 9, 1], [-22, 9], [-15, 5, 1]], R.gold, { tex: 'hammer' });
    } },
    serpent: { hot: 16, draw(K) { // раздвоенный клинок: два языка, между ними пустота
      for (const s of [-1, 1]) { K.form([[9, 0, 1], [9, s * 9, 1], [34, s * 10], [60, s * 14], [86, s * 13], [118, s * 21, 1], [100, s * 7], [78, s * 4.4], [58, s * 4], [44, 0, 1]], R.steel, { tex: 'steel', lw: 1.9 }); K.edge(`M14 ${s * 8.8}Q36 ${s * 9.6} 60 ${s * 13.2}Q88 ${s * 12} 113 ${s * 19.4}`, 2); K.cut(`M46 ${s * 4}Q66 ${s * 8.6} 94 ${s * 10}`, R.steel, 1); } K.cut('M14 0L42 0M16 -4L36 -4M16 4L36 4', R.steel, 1.2);
      const m = ['#d6f0a0', '#6d9440', '#33502a', '#4a5a86', '#142010']; K.form([[2, -8, 1], [4, -17], [-4, -24, 1], [10, -22], [16, -10], [20, 0], [16, 10], [10, 22], [-4, 24, 1], [4, 17], [2, 8, 1]], m, { tex: 'hammer' }); K.gem(11, -6, 2, 2.6, ['#fff3a0', '#f0a020', '#7a2a08']); K.gem(11, 6, 2, 2.6, ['#fff3a0', '#f0a020', '#7a2a08']); K.grip(-17, 3, 4.8, m, 'cord'); K.form([[-16, -5, 1], [-23, -7], [-31, 1], [-26, 10], [-33, 15, 1], [-20, 12], [-19, 5, 1]], m, { lw: 1.6 });
    } },
    lands: { hot: 40, box: [-70, -62, 296, 124], two: -30, draw(K) { // двуручник наёмника: волнистый клинок, клыки у пяты, кольца на гарде
      const t = [[18, -7, 1], [48, -7, 1]]; for (let x = 54; x <= 188; x += 6) t.push([x, -(10.4 - x * 0.012) + Math.sin((x - 54) / 8.5) * 2.6]); const u = [[48, 7, 1], [18, 7, 1]]; const l = []; for (let x = 188; x >= 54; x -= 6) l.push([x, 10.4 - x * 0.012 + Math.sin((x - 54) / 8.5) * 2.6]); K.form([...t, [210, 0, 1], ...l, ...u], R.steel, { tex: 'steel' });
      K.line('M56 0L196 0', R.steel[2], 3); K.line('M56 1.6L196 1', '#fff', 0.9); let e = ''; for (let x = 54; x <= 188; x += 6) e += (e ? 'L' : 'M') + x + ' ' + n2(9.6 - x * 0.012 + Math.sin((x - 54) / 8.5) * 2.6); K.edge(e, 2); K.form(sym([[18, 7.6, 1], [44, 7.4, 1], [46, 0, 1]]), R.leather, { tex: 'cloth', lw: 1.4 }); for (const s of [-1, 1]) K.form([[44, s * 6, 1], [48, s * 15], [60, s * 22, 1], [57, s * 12], [58, s * 6, 1]], R.steel, { tex: 'steel', lw: 1.6 });
      for (const s of [-1, 1]) { K.form([[6, s * 4, 1], [5, s * 20], [9, s * 36], [2, s * 44], [10, s * 48], [17, s * 40], [14, s * 20], [17, s * 4, 1]], R.iron, { tex: 'hammer' }); const r = `M18 ${s * 5}Q34 ${s * 14} 14 ${s * 24}`; K.line(r, R.iron[4], 6); K.line(r, R.iron[1], 3.4); K.line(r, R.iron[0], 1); }
      K.grip(-46, 6, 5, R.red, 'cord'); K.band(-22, 4, 6.4, R.bronze); K.form([[-44, -6, 1], [-51, -10], [-61, -6], [-61, 6], [-51, 10], [-44, 6, 1]], R.iron, { tex: 'hammer' }); K.form([[6, 5], [-2, 16], [3, 27], [-3, 38, 1], [8, 30], [11, 8]], ['#ffe28a', '#e0a02c', '#8a4a1a', '#6f3266', '#3a1a10'], { tex: 'cloth', lw: 1.3 });
    } },
    headsman: { hot: 28, box: [-66, -62, 290, 124], two: -28, draw(K) { // меч палача: широкая плаха без острия, три отверстия, алая кромка
      K.form([[16, -15, 1], [60, -18], [120, -20], [186, -24, 1], [192, -10], [190, 12], [184, 25, 1], [120, 21], [60, 18], [16, 15, 1]], R.dark, { tex: 'steel', low: 'M16 2L196 3L196 30L16 30Z' }); K.line('M20 15Q60 17.4 120 20.4L184 24', R.steel[1], 5.4); K.edge('M20 15.4Q60 17.8 120 20.8L184 24.4', 2.8); K.fill(sp([[28, -4, 1], [148, -5, 1], [152, 0], [148, 5, 1], [28, 4, 1]]), 'rgba(18,17,29,.75)'); K.line('M30 4.6L148 5.6', R.dark[0], 1.2);
      for (const [x, y] of [[164, -9], [164, 9], [178, 0]]) K.hole(ell(x, y, 4.2, 4.2), R.dark); K.cut('M40 -11l0 7M36 -9l8 0M58 -11l0 7M54 -9l8 0M76 -12l0 7M72 -10l8 0M94 -12l0 7M90 -10l8 0', R.dark, 1.4); K.nick(74, 18.6, 2.8, R.dark); K.nick(140, 21.6, 3.4, R.dark); K.fill(sp([[104, 13], [130, 10], [160, 16], [182, 13], [184, 23], [146, 21], [106, 19]]), 'rgba(140,16,32,.5)');
      K.form([[5, -27, 1], [14, -29, 1], [18, -20], [16, 0], [18, 20], [14, 29, 1], [5, 27, 1], [8, 0]], R.dark, { tex: 'hammer' }); K.form([[8, -8], [16, -8], [20, -2], [17, 5], [14, 9], [9, 9], [6, 5], [4, -2]], R.bone, { lw: 1.5 }); for (const y of [-3.4, 3]) K.fill(ell(12.5, y, 2.3, 2), R.bone[4]); K.grip(-44, 5, 5.2, R.ebony, 'wrap'); K.form([[-42, -6, 1], [-48, -12], [-58, -11], [-61, 0], [-58, 11], [-48, 12], [-42, 6, 1]], R.dark, { tex: 'hammer', diag: true }); K.cut('M-56 -5L-47 5M-47 -5L-56 5', R.dark, 1.6);
    } },
    colossus: { hot: 32, box: [-70, -66, 300, 132], two: -30, draw(K) { // меч Колосса: бронза статуи, обломанный край, золотой жар в трещинах
      const m = ['#e6d39a', '#7f8a5c', '#2f5a50', '#5a4a86', '#14241f']; K.form([[16, -19, 1], [60, -21], [110, -23], [150, -22, 1], [156, -17, 1], [164, -22, 1], [190, -17, 1], [198, -9, 1], [206, -10, 1], [218, 1, 1], [204, 6, 1], [199, 15, 1], [178, 18, 1], [172, 24, 1], [110, 23], [60, 21], [16, 19, 1]], m, { tex: 'hammer', lw: 2.6 });
      for (const s of [-1, 1]) { K.line(`M24 ${s * 13}Q90 ${s * 15.6} 188 ${s * 10}`, R.gold[4], 4); K.line(`M24 ${s * 13}Q90 ${s * 15.6} 188 ${s * 10}`, R.gold[1], 2.2); } for (let x = 34; x < 160; x += 25) { K.form(ell(x, 0, 7.4, 7.4), R.gold, { tex: 'hammer', lw: 1.3 }); K.cut(`M${x - 4} 0a4 4 0 1 1 8 0M${x + 11} -5L${x + 14} 0L${x + 11} 5`, m, 1.4); }
      K.crack('M96 -22L102 -13L98 -5L108 3L104 12M168 23L164 13L172 6L167 -3M52 20L57 12L50 5M198 -8L188 -2L190 7', 1.6, ELS.sun); K.form([[4, -40, 1], [16, -44, 1], [23, -30], [20, 0], [23, 30], [16, 44, 1], [4, 40, 1], [8, 20], [5, 0], [8, -20]], R.gold, { tex: 'hammer', lw: 2.3 }); for (const y of [-31, -20, 20, 31]) K.cut(`M8 ${y}h11`, R.gold, 1.5); K.gem(13, 0, 5.4, 6.6, ['#fffbe0', '#ffb52e', '#a8501a']);
      K.grip(-46, 5, 5.6, R.bronze, 'cord'); K.band(-24, 5, 7.2, R.gold); K.form([[-44, -7, 1], [-50, -13], [-61, -10], [-66, 0], [-61, 10], [-50, 13], [-44, 7, 1]], R.gold, { tex: 'hammer', diag: true });
    } },
    // ---- топоры ----
    pick: { hot: 70, draw(K) { // кирка каменотёса: два клюва поперёк черенка
      K.shaft(-26, 98, 4.7, R.pale); K.form([[80, -9, 1], [82, -26], [72, -44], [54, -56, 1], [82, -51], [98, -30], [101, 0], [98, 28], [86, 46], [66, 57, 1], [76, 42], [82, 26], [80, 9, 1]], R.iron, { tex: 'hammer', lw: 2.2 }); K.line('M58 -55Q82 -48 94 -28Q99 0 94 27Q86 43 72 54', R.iron[0], 1.8); K.band(78, 24, 9, R.rust, { tex: 'rust' }); K.rivet(84, 0, 2, R.iron); K.rivet(96, 0, 2, R.iron); K.nick(97, 20, 2.4, R.iron); K.fill(sp([[60, -55], [72, -50], [77, -42], [68, -47]]), 'rgba(240,230,210,.6)'); K.grip(-21, 13, 5.2, R.rag, 'rag');
    } },
    sagaris: { hot: 60, draw(K) { // скифский сагарис: узкий топорик, сзади соколиный клюв
      K.shaft(-26, 100, 4, R.wood, { bend: -2 }); K.form([[78, -5, 1], [76, -16], [66, -30], [50, -38, 1], [76, -39], [92, -25], [98, -5, 1]], R.bronze, { tex: 'hammer' }); K.fill(ell(82, -24, 2.4, 2.4), R.bronze[4]); K.line('M57 -37Q76 -35 88 -22', R.bronze[0], 1.6); K.form([[78, 5, 1], [77, 24], [70, 45, 1], [84, 49], [104, 44, 1], [99, 24], [98, 5, 1]], R.bronze, { tex: 'hammer', low: [[70, 34], [104, 32], [108, 52], [66, 52]] }); K.edge('M72 43.6Q85 47.4 102 43', 3); K.cut('M84 12Q82 24 80 36M92 12Q93 24 96 34M84 24Q88 20 92 24', R.bronze, 1.2);
      K.form(ell(88, 0, 13, 8.6), R.bronze, { tex: 'hammer' }); K.rivet(88, 0, 2.6, R.gold); for (let x = 18; x < 70; x += 11) K.line(`M${x} -4.4L${x + 6} 4.4`, R.gold[1], 2.2); K.grip(-20, 12, 5, R.red, 'wrap'); K.form([[-26, -4], [-34, -9], [-40, -2, 1], [-34, 5], [-26, 5]], R.gold, { lw: 1.6 }); K.form([[64, 4], [58, 18], [63, 34, 1], [68, 18], [70, 4]], ['#f3d9a4', '#b98a4e', '#6a4326', '#5c3c4c', '#28150f'], { lw: 1.2 });
    } },
    anchor: { hot: 62, box: [-76, -72, 296, 144], draw(K) { // топор из корабельного якоря
      K.shaft(-26, 72, 5, R.wood); K.form([[56, -6, 1], [100, -7, 1], [108, -22], [100, -40], [80, -52], [64, -50, 1], [58, -62, 1], [88, -62], [116, -46], [128, -20], [130, 0], [128, 20], [116, 46], [88, 62], [58, 62, 1], [64, 50, 1], [80, 52], [100, 40], [108, 22], [100, 7, 1], [56, 6, 1]], R.iron, { tex: 'rust', lw: 2.3 }); K.edge('M62 -60.4Q88 -60 114 -45Q128 -20 128.6 0Q128 20 114 45Q88 60 62 60.4', 3); for (const s of [-1, 1]) K.form(poly([[62, s * 46], [44, s * 50], [58, s * 64], [68, s * 58]]), R.iron, { tex: 'rust', lw: 1.7 });
      for (const x of [58, 72, 86]) K.band(x, 5, 8.4, R.rust, { tex: 'rust' }); for (const y of [-7, 0, 7]) { K.line(`M50 ${y}Q42 ${y + 5} 34 ${y + 1}`, R.rag[4], 0.1); } K.line('M24 -5L31 5M31 -5L38 5M38 -5L45 5', R.rag[4], 5); K.line('M24 -5L31 5M31 -5L38 5M38 -5L45 5', R.rag[0], 2.8); K.line('M40 5Q32 18 40 28T36 44', R.rag[4], 4); K.line('M40 5Q32 18 40 28T36 44', R.rag[1], 2.2); K.fill(sp([[108, 18], [120, 12], [121, 27], [111, 34]]), 'rgba(70,150,110,.5)'); K.grip(-20, 14, 5.4, R.leather, 'wrap'); K.form('M-24 0a8 8 0 1 1 -16 0a8 8 0 1 1 16 0', R.iron, { tex: 'rust' }); K.hole(ell(-32, 0, 3.6, 3.6), R.iron);
    } },
    bardiche: { hot: 70, box: [-84, -62, 284, 124], two: -34, draw(K) { // бердыш: лезвие-полумесяц во всю длину
      K.shaft(-70, 138, 4.7, R.wood); K.form([[80, 5, 1], [78, 14], [66, 22], [56, 34, 1], [84, 44], [122, 47], [160, 36], [190, 6, 1], [164, 13], [142, 13], [138, 5, 1], [130, 5, 1], [128, 14], [94, 14], [92, 5, 1]], R.steel, { tex: 'steel', lw: 2.1, low: [[56, 30], [100, 34], [150, 28], [190, 6], [180, 50], [60, 52]] }); K.edge('M59 34Q86 42.6 122 45.4Q158 35 187 9', 3.2); K.cut('M76 26Q120 32 166 19', R.steel, 1.4); for (const x of [90, 104, 118, 132]) K.hole(ell(x, 21, 2.2, 2.2), R.steel); K.nick(104, 45.4, 2.6, R.steel); K.nick(150, 40, 2, R.steel);
      for (const x of [82, 130]) K.band(x, 9, 7, R.iron, { tex: 'hammer' }); K.rivet(86.5, 0, 1.8, R.bronze); K.rivet(134.5, 0, 1.8, R.bronze); K.grip(-48, 14, 5.4, R.leather, 'wrap'); K.form(sym([[-80, 0, 1], [-70, 6], [-60, 5.4, 1]]), R.iron); K.form([[56, 4], [50, 20], [55, 32], [49, 44, 1], [61, 34], [63, 5]], R.red, { tex: 'cloth', lw: 1.4 });
    } },
    halberd: { hot: 96, box: [-86, -62, 310, 124], two: -36, draw(K) { // алебарда: пика, топор и крюк на одном древке
      K.shaft(-72, 156, 4.6, R.ebony); K.form([[112, 5, 1], [110, 18], [98, 36], [96, 47, 1], [122, 40], [148, 48, 1], [150, 34], [140, 18], [138, 5, 1]], R.steel, { tex: 'steel', lw: 2, low: [[92, 34], [124, 30], [152, 36], [152, 54], [92, 54]] }); K.edge('M98 45.4Q122 38.4 146 46', 3); K.hole(star(125, 22, 6, 2.4, 4), R.steel); K.form([[114, -5, 1], [112, -16], [98, -34], [78, -42, 1], [104, -42], [126, -28], [136, -5, 1]], R.steel, { tex: 'steel', lw: 1.9 }); K.line('M86 -41Q106 -38 122 -25', R.steel[0], 1.8);
      K.form(sym([[148, 5, 1], [156, 10, 1], [164, 5], [212, 0, 1]]), R.steel, { tex: 'steel' }); K.line('M158 0L206 0', '#fff', 1.1); K.form([[106, -8, 1], [126, -9.4], [148, -7, 1], [148, 7, 1], [126, 9.4], [106, 8, 1]], R.gold, { tex: 'hammer' }); for (const x of [113, 127, 141]) K.rivet(x, 0, 2, R.steel); for (const s of [-1, 1]) K.form([[86, s * 4, 1], [96, s * 4, 1], [94, s * 18], [97, s * 27, 1], [88, s * 22], [82, s * 28, 1], [83, s * 14]], s < 0 ? R.red : R.blue, { tex: 'cloth', lw: 1.3 }); K.band(84, 14, 6.6, R.gold); K.grip(-50, 14, 5.3, R.red, 'cord'); K.form(sym([[-82, 0, 1], [-72, 6], [-62, 5.4, 1]]), R.gold, { lw: 1.6 });
    } },
    labrys: { hot: 96, box: [-80, -68, 276, 136], two: -30, draw(K) { // лабрис Минотавра: два полумесяца, бычья голова между ними
      K.c.translate(14, 0);
      K.shaft(-62, 150, 5.2, R.ebony); for (const s of [-1, 1]) { K.form([[110, s * 6, 1], [106, s * 22], [86, s * 36], [70, s * 60, 1], [98, s * 64], [140, s * 64], [168, s * 60, 1], [152, s * 36], [134, s * 22], [130, s * 6, 1]], R.gold, { tex: 'hammer', lw: 2.2 }); K.form([[80, s * 52, 1], [118, s * 45], [158, s * 52, 1], [166, s * 59.4, 1], [140, s * 63], [98, s * 63], [72, s * 59.4, 1]], R.steel, { tex: 'steel', lw: 1.2 }); K.edge(`M74 ${s * 59.4}Q119 ${s * 65} 165 ${s * 59.4}`, 2.8); K.cut(`M112 ${s * 26}h16v${s * 10}h-10v${s * -5}h4M100 ${s * 40}h-4M140 ${s * 40}h5`, R.gold, 1.6); }
      for (const s of [-1, 1]) K.form([[126, s * 6, 1], [136, s * 15], [152, s * 16], [166, s * 7, 1], [154, s * 25], [134, s * 25], [120, s * 12, 1]], R.bone, { lw: 1.7 }); K.form([[140, -8], [132, -12], [120, -11], [104, -7], [96, -5], [94, 0], [96, 5], [104, 7], [120, 11], [132, 12], [140, 8], [142, 0]], R.dark, { tex: 'hammer', lw: 2 }); for (const s of [-1, 1]) { K.gem(121, s * 5.6, 2.5, 2, ['#ffe0a0', '#ff5a1f', '#7a0a18']); K.fill(ell(98, s * 2.4, 1.6, 1.3), R.dark[4]); } K.line('M95 -3a5 5 0 1 0 0 6', R.gold[4], 4); K.line('M95 -3a5 5 0 1 0 0 6', R.gold[0], 2);
      for (const x of [62, 74]) K.band(x, 5, 7, R.gold); K.grip(-48, 14, 5.8, R.red, 'wrap'); K.form([[-58, -6, 1], [-66, -10], [-75, 0, 1], [-66, 10], [-58, 6, 1]], R.gold, { tex: 'hammer' });
    } },
    leviathan: { hot: 74, halo: 'abyss', box: [-82, -66, 280, 132], two: -34, draw(K) { // челюсть левиафана на позвоночнике: зубы вместо лезвия
      K.shaft(-62, 96, 5, R.abyss, { tex: 'stone', wob: 1 }); K.form([[78, -12, 1], [104, -17], [138, -12], [168, 6], [190, 34, 1], [168, 27], [140, 20], [112, 20], [88, 28], [70, 24, 1], [76, 8]], R.bone, { tex: 'stone', lw: 2.4 }); for (let i = 0; i < 8; i++) { const x = 76 + i * 14, y = [24, 25, 20, 18, 18, 21, 26, 30][i], l = [20, 30, 24, 36, 26, 33, 22, 15][i]; K.form([[x - 6, y - 3, 1], [x - 3, y + l * 0.55], [x - 7 + i * 0.6, y + l, 1], [x + 5, y + l * 0.5], [x + 7, y - 2, 1]], R.bone, { lw: 1.5 }); }
      K.crack('M84 0L98 -4L108 3L124 -3L140 6L158 10M108 3L112 13M140 6L144 16', 1.7); for (const [x, l] of [[94, 14], [112, 17], [130, 15], [148, 12]]) spike(K, x, x < 120 ? -14 : -10 + (x - 130) * 0.25, -1.9, l, 5, R.abyss); K.form([[70, -11, 1], [80, -16], [94, -13, 1], [92, 12, 1], [80, 16], [70, 11, 1]], R.abyss, { tex: 'stone', lw: 2 }); K.gem(82, 0, 5.4, 6.4, ELS.abyss); for (let x = 20; x < 68; x += 11) K.form([[x, -6, 1], [x + 4, -9], [x + 8, -6, 1], [x + 7, 6, 1], [x + 4, 9], [x + 1, 6, 1]], R.bone, { lw: 1.4 }); K.grip(-48, 14, 5.4, ['#c0506a', '#6b1c34', '#2f0c1c', '#7a1838', '#14060f'], 'wrap'); K.form([[-58, -5, 1], [-66, -9], [-79, -3, 1], [-68, 1], [-76, 9, 1], [-64, 8], [-58, 5, 1]], R.bone, { lw: 1.6 });
    } },
    // ---- булавы ----
    oar: { hot: 46, draw(K) { // обломок весла: широкая лопасть, сколотый край
      K.shaft(-26, 60, 4.6, R.pale); K.form([[46, -5, 1], [54, -12], [66, -17], [80, -18], [140, -17, 1], [133, -11, 1], [136, -5, 1], [124, 1, 1], [127, 6, 1], [112, 12, 1], [114, 18, 1], [80, 18], [66, 17], [54, 12], [46, 5, 1]], R.pale, { tex: 'wood', lw: 2.1 }); K.clip(poly([[46, -5], [60, -16], [139, -16], [132, -11], [135, -5], [123, 1], [126, 6], [111, 12], [113, 17], [60, 16], [46, 5]]), () => { K.fill(poly([[86, -30], [100, -30], [100, 30], [86, 30]]), 'rgba(47,95,168,.75)'); K.fill(poly([[106, -30], [111, -30], [111, 30], [106, 30]]), 'rgba(173,36,48,.75)'); }); K.cut('M58 0L116 -1M70 -9L98 -11M76 10L108 11', R.pale, 1.3); K.line('M50 0L122 -1', R.pale[4], 4.4); K.line('M50 -.6L122 -1.4', R.pale[0], 2.2); K.fill(sp([[94, 6], [106, 5], [108, 13], [96, 15]]), 'rgba(140,16,32,.5)'); for (const x of [38, 44, 50]) { K.line(`M${x} -6L${x + 4} 6`, R.rag[4], 4.4); K.line(`M${x} -6L${x + 4} 6`, R.rag[1], 2.5); } K.grip(-20, 13, 5.2, R.rag, 'rag');
    } },
    femur: { hot: 56, draw(K) { // бедренная кость великана
      K.form([[-20, -5], [10, -5.4], [50, -7], [78, -10], [92, -22], [106, -24], [115, -14], [111, -2], [119, 6], [116, 20], [102, 25], [90, 17], [76, 10], [48, 7], [10, 5.4], [-20, 5]], R.bone, { tex: 'stone', lw: 2.3 }); K.cut('M28 -2L60 -3M44 3L78 4M96 -12Q104 -14 108 -8M98 14Q106 16 109 10', R.bone, 1.3); K.crack('M72 -9L76 -2L71 3', 0.1, ['#3a2a2a', '#3a2a2a', '#3a2a2a']); K.cut('M66 -8L71 -1L66 4L70 9', R.bone, 1.7); K.fill(sp([[104, 6], [116, 8], [112, 20], [102, 20]]), 'rgba(140,16,32,.5)'); for (const [x, l] of [[24, 18], [29, 24], [34, 16]]) { K.form([[x - 2, 4], [x - 3, l], [x, l + 7, 1], [x + 3, l], [x + 2, 4]], x === 29 ? R.red : R.blue, { lw: 1.2 }); } K.band(20, 18, 6.8, R.leather); K.grip(-17, 14, 5.4, R.leather, 'wrap'); K.form([[-17, -6], [-24, -11], [-31, -8], [-29, 0], [-32, 7], [-25, 11], [-17, 6]], R.bone, { lw: 1.8 });
    } },
    bell: { hot: 60, draw(K) { // храмовый колокол на рукояти, языком наружу
      K.shaft(-26, 66, 4.8, R.wood); K.ball(128, 2, 8, R.iron, { tex: 'hammer' }); K.form([[64, -7, 1], [70, -16], [84, -19], [102, -22], [114, -30], [122, -36, 1], [127, -32], [127, 32], [122, 36, 1], [114, 30], [102, 22], [84, 19], [70, 16], [64, 7, 1]], R.bronze, { tex: 'hammer', lw: 2.3 }); K.fill(ell(125.4, 0, 3.8, 30), R.bronze[4]); K.line('M113 -29Q118 0 113 29M80 -18Q84 0 80 18', R.bronze[4], 3.6); K.line('M113 -29Q118 0 113 29M80 -18Q84 0 80 18', R.bronze[0], 1.6); K.cut('M94 -13l4 5l-4 5l-4 -5zM95 -1l4 5l-4 5l-4 -5zM94 10l4 4l-4 4l-4 -4z', R.bronze, 1.3); K.line('M88 15Q98 19 108 23', 'rgba(70,170,140,.65)', 3); K.cut('M126 -22L116 -14L119 -7', R.bronze, 1.8); for (const x of [42, 56]) K.band(x, 5, 6.6, R.bronze); K.grip(-20, 13, 5.2, R.red, 'cord'); K.form(ell(-28, 0, 5.6, 7), R.bronze);
    } },
    wheel: { hot: 56, draw(K) { // колесо от колесницы, насаженное на ось
      K.shaft(-26, 124, 4.8, R.wood); const o = 'M130 0a37 37 0 1 1 -74 0a37 37 0 1 1 74 0', r = 'M123 0a30 30 0 1 1 -60 0a30 30 0 1 1 60 0'; for (let i = 0; i < 4; i++) { const a = i * PI / 4 + PI / 8, x = Math.cos(a) * 31, y = Math.sin(a) * 31; if (i === 2) K.line(`M93 0L${n2(93 + x)} ${n2(y)}`, R.wood[4], 7), K.line(`M93 0L${n2(93 + x)} ${n2(y)}`, R.wood[1], 4); else K.line(`M${n2(93 - x)} ${n2(-y)}L${n2(93 + x)} ${n2(y)}`, R.wood[4], 7), K.line(`M${n2(93 - x)} ${n2(-y)}L${n2(93 + x)} ${n2(y)}`, R.wood[0], 4); }
      K.line(r, R.wood[4], 12); K.line(r, R.wood[1], 8.4); K.line(r, R.wood[0], 2); K.line(o, R.iron[4], 8); K.line(o, R.iron[1], 4.8); K.line('M58 -14A37 37 0 0 1 116 -29', '#fff', 1.6); for (let i = 0; i < 10; i++) { const a = i * PI / 5 + 0.1; if (i !== 3) spike(K, 93 + Math.cos(a) * 38, Math.sin(a) * 38, a, 14, 5, R.iron); K.rivet(93 + Math.cos(a + 0.3) * 30, Math.sin(a + 0.3) * 30, 1.8, R.iron); } K.form(ell(93, 0, 11, 11), R.bronze, { tex: 'hammer', diag: true, lw: 2 }); K.form(star(93, 0, 8, 4, 6), R.gold, { lw: 1 }); K.grip(-20, 13, 5.3, R.leather, 'wrap'); K.band(40, 6, 6.6, R.iron);
    } },
    kanabo: { hot: 46, box: [-72, -62, 280, 124], two: -30, draw(K) { // шипастый столп: гранёное бревно в железе
      K.form([[-50, -5, 1], [14, -6], [40, -10], [90, -17], [170, -23, 1], [178, -16, 1], [178, 16, 1], [170, 23, 1], [90, 17], [40, 10], [14, 6], [-50, 5, 1]], R.ebony, { tex: 'wood', lw: 2.4 }); for (const s of [-1, 0, 1]) K.form([[46, s * 7 - 2, 1], [172, s * 15 - 4, 1], [172, s * 15 + 4, 1], [46, s * 7 + 2, 1]], R.iron, { tex: 'steel', lw: 1.4 }); for (let i = 0; i < 6; i++) { const x = 66 + i * 20, y = 12.6 + i * 1.8; for (const s of [-1, 1]) spike(K, x, s * y, s * 1.45, 13 + i * 1.4, 5.4, R.steel); K.form(poly([[x - 5, 0], [x, -6], [x + 6, 0], [x, 6]]), R.steel, { lw: 1.4 }); } for (const [x, h] of [[42, 11], [170, 24]]) K.band(x, 7, h, R.iron, { tex: 'hammer' }); spike(K, 178, 0, 0, 18, 9, R.steel); K.grip(-48, 14, 5.8, R.red, 'cord'); K.form('M-52 0a7.4 7.4 0 1 1 -14.8 0a7.4 7.4 0 1 1 14.8 0', R.iron); K.hole(ell(-59.4, 0, 3.4, 3.4), R.iron); K.band(16, 6, 7.6, R.iron);
    } },
    maul: { hot: 92, box: [-80, -66, 260, 132], two: -34, draw(K) { // осадный молот: дубовая чурка в обручах, с одной стороны бронзовый баран
      K.shaft(-62, 146, 5.4, R.wood); K.form([[96, -40, 1], [142, -40, 1], [146, 0], [142, 36, 1], [96, 36, 1], [93, 0]], R.wood, { tex: 'wood', lw: 2.4 }); for (const y of [-34, -13, 14]) { K.form([[92, y - 4, 1], [146, y - 4, 1], [147, y + 5, 1], [92, y + 5, 1]], R.iron, { tex: 'hammer', lw: 1.6 }); for (const x of [98, 119, 140]) K.rivet(x, y + 0.5, 2.1, R.iron); } K.form([[92, -39, 1], [96, -50, 1], [142, -50, 1], [146, -39, 1]], R.iron, { tex: 'hammer', lw: 2 });
      K.form([[96, 28, 1], [142, 28, 1], [137, 40], [129, 50], [128, 60], [119, 64], [110, 60], [109, 50], [101, 40]], R.bronze, { tex: 'hammer', lw: 2.2 }); for (const s of [-1, 1]) { const x = 119 + s * 21, d = `M${119 + s * 12} 30Q${119 + s * 34} 25 ${119 + s * 32} 42Q${119 + s * 28} 54 ${119 + s * 19} 49Q${119 + s * 16} 42 ${119 + s * 23} 40`; K.line(d, R.gold[4], 10); K.line(d, R.gold[1], 6.6); K.line(d, R.gold[0], 1.8); K.fill(poly([[119 + s * 5, 39], [119 + s * 13, 35], [119 + s * 11, 41]]), R.bronze[4]); K.fill(ell(119 + s * 4, 58, 1.8, 1.4), R.bronze[4]); } K.cut('M119 30V52M112 47l5 4M126 47l-5 4', R.bronze, 1.5); K.form([[142, -8, 1], [156, -8, 1], [158, 0], [156, 8, 1], [142, 8, 1]], R.iron); for (const x of [58, 74]) K.band(x, 6, 7.4, R.iron); K.grip(-48, 14, 6, R.leather, 'wrap'); K.form(ell(-66, 0, 7, 8), R.iron, { tex: 'hammer' });
    } },
    idol: { hot: 84, box: [-80, -66, 270, 132], two: -34, draw(K) { // голова истукана на жерди: базальт, золотые глаза и губы
      const m = ['#b9bcc4', '#6e6f80', '#37364a', '#6a5a96', '#15131f']; K.shaft(-62, 100, 5.4, R.ebony); K.form([[84, -26, 1], [96, -34], [128, -36], [160, -32, 1], [174, -22, 1], [177, 8, 1], [168, 28, 1], [148, 36], [140, 30, 1], [118, 38, 1], [96, 33], [84, 26, 1], [88, 0]], m, { tex: 'stone', lw: 2.6 });
      K.form([[152, -33, 1], [166, -36, 1], [180, -24, 1], [183, 10, 1], [172, 31, 1], [158, 34, 1], [161, 0]], R.gold, { tex: 'hammer', lw: 2 }); for (const y of [-20, -7, 7, 20]) K.cut(`M163 ${y}h14`, R.gold, 1.6); K.form([[146, -5, 1], [128, -7], [113, -9, 1], [109, 0], [113, 9, 1], [128, 7], [146, 5, 1]], m, { tex: 'stone', lw: 1.8 }); for (const s of [-1, 1]) { K.fill(sp([[142, s * 9, 1], [139, s * 26, 1], [128, s * 25], [126, s * 12]]), m[4]); K.gem(133.6, s * 17.6, 5, 5.4, ['#fff2b0', '#ffae2a', '#a8401a']); K.line(`M146 ${s * 8}L143 ${s * 27}`, m[0], 2); K.cut(`M118 ${s * 20}L108 ${s * 25}M118 ${s * 26}L110 ${s * 31}`, m, 1.7); } K.form([[103, -17, 1], [106, 0], [103, 17, 1], [93, 14], [95, 0], [93, -14]], R.gold, { lw: 1.6, tex: 'hammer' }); K.line('M99 -12Q101 0 99 12', R.gold[4], 1.8);
      K.cut('M176 -8L160 -12L155 -22M168 26L158 18', m, 1.6); K.fill(sp([[88, 18], [104, 24], [118, 32], [98, 32]]), 'rgba(100,150,70,.5)'); for (const x of [58, 72]) K.band(x, 6, 7.4, R.gold); K.form([[78, 5], [72, 22], [76, 40, 1], [84, 24], [86, 6]], R.red, { tex: 'cloth', lw: 1.3 }); K.grip(-48, 14, 6, R.red, 'wrap'); K.form(ell(-66, 0, 7, 8), R.gold, { tex: 'hammer' });
    } },
    meteor: { hot: 82, halo: 'abyss', box: [-82, -66, 280, 132], two: -34, draw(K) { // упавшая звезда: оплавленный камень в цепях, внутри жар
      const m = ['#9a8494', '#4a3a4c', '#1f1722', '#7a1838', '#0b0710']; K.shaft(-62, 104, 5.4, R.dark, { tex: 'steel', wob: 0 }); for (const [a, l] of [[-0.35, 22], [0.45, 25], [1.2, 19], [-1.15, 23], [2.1, 19], [-2.05, 18]]) spike(K, 128 + Math.cos(a) * 31, Math.sin(a) * 31, a, l, 11, m); K.form([[92, -14, 1], [100, -31, 1], [118, -40, 1], [140, -36, 1], [158, -24, 1], [167, -2, 1], [161, 20, 1], [146, 36, 1], [122, 40, 1], [101, 30, 1], [91, 12, 1]], m, { tex: 'stone', diag: true, lw: 2.7 });
      for (const [x, y, r] of [[116, -20, 7], [146, 12, 8], [112, 16, 5.4], [142, -20, 5]]) { K.fill(ell(x, y, r, r * 0.85), m[4]); K.line(`M${x - r} ${y}a${r} ${r * 0.85} 0 0 0 ${r * 2} 0`, m[0], 1.4); } K.crack('M96 -8L110 -4L122 -12L130 -2L148 -6L164 4M130 -2L126 14L136 24L132 38M122 -12L126 -26L120 -38M110 -4L104 8', 2.4, ELS.fire); K.gem(130, -2, 6, 6, ['#fffbe0', '#ffb52e', '#e2341a']); for (const s of [-1, 1]) { K.form([[84, s * 5, 1], [94, s * 20], [106, s * 33, 1], [101, s * 35, 1], [86, s * 24], [78, s * 6, 1]], R.dark, { tex: 'hammer', lw: 1.7 }); K.rivet(91, s * 19, 2, R.gold); } K.band(76, 14, 9, R.dark, { tex: 'hammer' }); K.band(56, 6, 7.4, R.gold); K.grip(-48, 14, 6, R.red, 'wire'); K.form([[-58, -6, 1], [-66, -10], [-77, 0, 1], [-66, 10], [-58, 6, 1]], R.dark, { tex: 'hammer' });
    } },
    // ---- копья ----
    boathook: { hot: 100, draw(K) { // багор портовика: прямое жало и крюк назад
      K.shaft(-68, 114, 4.3, R.pale, { wob: 0.9 }); K.form([[104, 4, 1], [112, 18], [106, 32], [88, 36, 1], [98, 42], [118, 38], [128, 20], [126, 3, 1]], R.rust, { tex: 'rust', lw: 2 }); K.line('M116 8Q121 22 112 34Q104 39 94 37', R.iron[0], 1.6); K.form(sym([[108, 5, 1], [130, 5.4], [168, 0, 1]]), R.rust, { tex: 'rust' }); K.line('M118 -1L162 -.4', R.iron[0], 1.4); K.band(98, 14, 6.4, R.iron, { tex: 'hammer' }); K.rivet(105, 0, 1.8, R.iron); for (const d of ['M92 4Q80 18 88 28T82 46', 'M88 4Q74 14 78 26']) { K.line(d, R.rag[4], 4); K.line(d, R.rag[0], 2.2); } for (const x of [78, 84, 90]) { K.line(`M${x} -6L${x + 4} 6`, R.rag[4], 4.4); K.line(`M${x} -6L${x + 4} 6`, R.rag[1], 2.5); } K.grip(-16, 14, 5, R.rag, 'rag');
    } },
    twin: { hot: 96, box: [-152, -62, 342, 124], draw(K) { // двуострое копьё: равные листья на обоих концах
      K.shaft(-84, 112, 4.4, R.ebony); for (const s of [-1, 1]) { const f = (p) => p.map(([x, y, a]) => [s < 0 ? -x + 26 : x, y, a]); K.form(f(sym([[108, 5, 1], [116, 12], [134, 14], [150, 9], [172, 0, 1]])), R.steel, { tex: 'steel' }); const X = (x) => (s < 0 ? -x + 26 : x); K.line(`M${X(114)} 0L${X(167)} 0`, '#fff', 1.2); K.edge(`M${X(117)} 11.4Q${X(136)} 14 ${X(150)} 8.4L${X(169)} 1`, 2.2); K.form(f([[94, -5.4, 1], [103, -8], [112, -6, 1], [112, 6, 1], [103, 8], [94, 5.4, 1]]), R.bronze, { tex: 'hammer' }); K.form(f([[90, 4, 1], [97, 4, 1], [98, 18], [93, 30, 1], [89, 17]]), R.red, { tex: 'cloth', lw: 1.3 }); } for (const x of [-34, 30, 52]) K.band(x, 4, 5.6, R.bronze); K.grip(-18, 16, 5, R.red, 'cord');
    } },
    sarissa: { hot: 150, box: [-92, -40, 330, 80], two: 46, draw(K) { // сарисса: очень длинное древко, муфта, узкий лист
      K.shaft(-78, 184, 4.6, R.pale, { wob: 0.3 }); K.form(sym([[180, 5, 1], [188, 10], [202, 8], [228, 0, 1]]), R.steel, { tex: 'steel' }); K.line('M184 0L224 0', '#fff', 1.2); K.edge('M187 9.4L202 7.4L226 .8', 2); K.form([[164, -5.4, 1], [174, -8], [184, -6, 1], [184, 6, 1], [174, 8], [164, 5.4, 1]], R.bronze, { tex: 'hammer' }); K.band(88, 18, 6.8, R.bronze, { tex: 'hammer' }); K.cut('M92 -5V5M102 -5V5', R.bronze, 1.2); for (let x = 112; x < 160; x += 12) K.line(`M${x} -5L${x + 7} 5`, R.blue[1], 2.6); K.form([[150, 4, 1], [160, 4, 1], [162, 18], [156, 32, 1], [152, 24], [145, 30, 1], [147, 14]], R.blue, { tex: 'cloth', lw: 1.4 }); K.grip(-16, 16, 5.2, R.leather, 'wrap'); K.grip(34, 60, 5.2, R.leather, 'wrap'); K.form(sym([[-90, 0, 1], [-78, 6], [-64, 5.6, 1]]), R.bronze);
    } },
    crescent: { hot: 128, box: [-90, -62, 320, 124], two: 44, draw(K) { // лунная пика: полумесяц рогами вперёд
      K.shaft(-74, 156, 4.6, ['#8a9ad0', '#3c4a80', '#1b2348', '#5a4c9c', '#0c1026'], { wob: 0 }); K.form([[150, -7, 1], [146, -24], [156, -44], [184, -56, 1], [174, -38], [170, -18], [172, 0], [170, 18], [174, 38], [184, 56, 1], [156, 44], [146, 24], [150, 7, 1]], SILV, { tex: 'steel', lw: 2.2 }); K.edge('M181 -53Q170 -36 168.6 -18Q170.6 0 168.6 18Q170 36 181 53', 2.8); K.cut('M156 -10Q152 -26 164 -42M156 10Q152 26 164 42', SILV, 1.3); K.form(sym([[170, 4, 1], [178, 7], [206, 0, 1]]), SILV, { tex: 'steel' }); K.line('M173 0L202 0', '#fff', 1.1); K.form(ell(150, 0, 11, 11), R.steel, { tex: 'hammer', diag: true }); K.gem(150, 0, 5.6, 5.6, ['#ffffff', '#a9b8ff', '#3a3f9a']); for (const [x, l] of [[134, 28], [128, 36]]) { K.line(`M${x} 5V${l - 8}`, R.steel[4], 2.6); K.line(`M${x} 5V${l - 8}`, R.steel[0], 1.1); K.form(star(x, l, 7, 2.8, 5, -PI / 2), SILV, { lw: 1.2 }); } for (const x of [86, 108]) K.band(x, 5, 6, R.steel); K.grip(-16, 16, 5.2, R.blue, 'cord'); K.grip(32, 58, 5.2, R.blue, 'cord'); K.form(sym([[-86, 0, 1], [-76, 6.4], [-64, 5.4, 1]]), R.steel);
    } },
    partisan: { hot: 132, box: [-90, -62, 326, 124], two: 44, draw(K) { // протазан дворцовой стражи: широкий лист с крыльями, кисть
      K.shaft(-74, 150, 4.7, R.red, { tex: null, wob: 0 }); for (let x = 66; x < 126; x += 12) K.line(`M${x} -5L${x + 8} 5`, R.gold[1], 2.4); for (const s of [-1, 1]) K.form([[150, s * 5, 1], [150, s * 16], [158, s * 27], [176, s * 36, 1], [172, s * 24], [176, s * 14, 1], [170, s * 5, 1]], R.gold, { tex: 'hammer', lw: 1.9 }); K.form(sym([[154, 6, 1], [162, 17], [176, 16], [194, 10], [228, 0, 1]]), R.steel, { tex: 'steel', lw: 2, low: 'M154 0L228 0L228 24L154 24Z' }); K.edge('M163 16Q178 15.4 194 9.4L225 .9', 2.2); K.form(sym([[158, 5, 1], [176, 5.4], [198, 0, 1]]), R.gold, { lw: 1.1, tex: 'hammer' }); K.gem(168, 0, 3.4, 3.2, ['#ffc0b0', '#e0243c', '#5a0a20']);
      K.form([[134, -6, 1], [144, -10], [155, -7, 1], [155, 7, 1], [144, 10], [134, 6, 1]], R.gold, { tex: 'hammer' }); for (let i = 0; i < 6; i++) K.form([[128 + i * 2.4, 3], [122 + i * 3.6, 20], [120 + i * 4.4, 34 + (i % 2) * 5, 1], [127 + i * 3.6, 20], [131 + i * 2.4, 3]], i % 2 ? R.gold : R.red, { lw: 1.1 }); K.band(126, 18, 7.4, R.red, { tex: 'cloth' }); K.grip(-16, 16, 5.3, R.ebony, 'wire'); K.grip(32, 58, 5.3, R.ebony, 'wire'); K.form([[-62, -5, 1], [-70, -8], [-86, 0, 1], [-70, 8], [-62, 5, 1]], R.gold, { tex: 'hammer' });
    } },
    pluto: { hot: 128, halo: 'abyss', box: [-92, -62, 326, 124], two: 44, draw(K) { // двузубец Плутона: чёрные рога, череп в развилке
      K.shaft(-74, 150, 5, R.abyss, { tex: 'stone', wob: 0.8 }); for (const s of [-1, 1]) { K.form([[142, s * 5, 1], [144, s * 24], [160, s * 38], [184, s * 36], [226, s * 22, 1], [186, s * 25], [168, s * 24], [160, s * 14], [160, s * 5, 1]], R.abyss, { tex: 'steel', lw: 2.3 }); K.line(`M150 ${s * 22}Q162 ${s * 33} 184 ${s * 31}L216 ${s * 23.4}`, R.abyss[0], 2.2); K.crack(`M152 ${s * 14}L158 ${s * 24}L170 ${s * 28}L180 ${s * 31}L196 ${s * 27}`, 1.4); spike(K, 156, s * 33, s * 2.3, 15, 5, R.abyss); spike(K, 180, s * 35, s * 2.2, 11, 4, R.abyss); }
      K.form([[140, -10], [152, -14], [166, -12], [174, -4], [174, 4], [166, 12], [152, 14], [140, 10], [131, 7, 1], [130, -7, 1]], R.bone, { tex: 'stone', lw: 2 }); for (const s of [-1, 1]) { K.fill(ell(154, s * 6, 4.4, 4), R.bone[4]); K.gem(154, s * 6, 1.8, 1.8, ELS.abyss); } K.fill(poly([[146, 0], [141, -2.4], [141, 2.4]]), R.bone[4]); K.cut('M137 -5V5M133 -5V5M131 -2h7M131 2h7', R.bone, 1); for (const x of [78, 100, 120]) K.form([[x, -7, 1], [x + 4, -11, 1], [x + 8, -7, 1], [x + 8, 7, 1], [x + 4, 11, 1], [x, 7, 1]], R.dark, { tex: 'hammer', lw: 1.6 }); K.grip(-16, 16, 5.4, R.red, 'wrap'); K.grip(32, 58, 5.4, R.red, 'wrap'); K.form(sym([[-90, 0, 1], [-78, 7], [-64, 5.6, 1]]), R.dark, { tex: 'hammer' });
    } },
  });
  // Цепь: звенья запечены, висит по тяжести, на замахе её вытягивает вдоль рукояти. swing помнит угол рукояти между кадрами
  const links = new Map(), swing = new WeakMap();
  const link = (m, flat) => { const id = m[1] + flat; let cv = links.get(id); if (!cv) links.set(id, cv = layer(80, 48, (k) => { k.scale(4, 4); k.translate(10, 6); for (const [col, w] of [[m[4], 4.2], [m[1], 2.3], [m[0], 0.8]]) { k.strokeStyle = col; k.lineWidth = w; k.beginPath(); k.ellipse(0, w < 1 ? -0.7 : 0, 4.8, flat ? 1.2 : 3.2, 0, 0, 7); k.stroke(); } })); return cv; };
  function hang(c, w, C, t) {
    const u = upOf(c), M = c.getTransform(), h = Math.atan2(M.b, M.a), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); let s = swing.get(w);
    if (!s) swing.set(w, s = { t, h, k: 0 }); const dt = t - s.t;
    if (dt > 0) { s.k = dt > 200 ? 0 : Math.max(s.k * Math.exp(-dt / 130), Math.min(1, Math.abs(wrap(h - s.h)) / dt / 0.009)); s.t = t; s.h = h; }
    const a0 = Math.atan2(-u[1], -u[0]) * (1 - 0.85 * s.k) + Math.sin(t / 430) * 0.1; let x = C.x, y = C.y, a = a0;
    for (let i = 0; i < C.n; i++) { a = a0 + Math.sin(t / 430 - i * 0.35) * 0.05 * i; const dx = Math.cos(a) * C.step, dy = Math.sin(a) * C.step; c.save(); c.translate(x + dx / 2, y + dy / 2); c.rotate(a); c.drawImage(link(C.m, i % 2), -10, -6, 20, 12); c.restore(); x += dx; y += dy; }
    c.save(); c.translate(x + Math.cos(a) * C.at, y + Math.sin(a) * C.at); c.rotate(a); G.drawWeapon(c, { type: w.type, tier: w.tier, el: w.el, v: C.head }, t); c.restore();
  }

  // ---------- Запекание ----------
  const BOX0 = [-76, -62, 296, 132], LV = [1.5, 2.5, 4], cache = new Map(); // BOX: x, y, ширина, высота; у большого оружия своя рамка, поле box в описании рисунка
  const base1 = {}; // профиль силуэта по предмету
  function profile(cv, k, hot, BOX) { // верхний и нижний края силуэта рабочей части
    const s = document.createElement('canvas'); s.width = BOX[2]; s.height = BOX[3]; const sc = s.getContext('2d', { willReadFrequently: true }); sc.drawImage(cv, 0, 0, BOX[2], BOX[3]); const d = sc.getImageData(0, 0, BOX[2], BOX[3]).data, pts = [];
    for (let x = 0; x < BOX[2]; x++) { let a = -1, b = -1; for (let y = 0; y < BOX[3]; y++) if (d[(y * BOX[2] + x) * 4 + 3] > 120) { if (a < 0) a = y; b = y; } if (a >= 0) pts.push([x + BOX[0], a + BOX[1], b + BOX[1]]); }
    return { all: pts, hot: pts.filter((p) => p[0] >= hot) };
  }
  function coat(c, K, el, pr, hot, BOX) { // стихия, въевшаяся в металл
    const end = pr[pr.length - 1][0], H = BOX[3], mask = (a, b) => { const g = c.createLinearGradient(hot - 6, 0, end, 0); g.addColorStop(0, a); g.addColorStop(0.35, b); g.addColorStop(1, b); return g; };
    const at = (k) => pr[Math.min(pr.length - 1, Math.max(0, Math.round(k * (pr.length - 1))))], C = ELS[el], z = rgba(C[1], 0);
    c.save(); c.globalCompositeOperation = 'source-atop';
    c.fillStyle = mask(z, rgba(el === 'fire' ? '#7a1a10' : C[2], el === 'frost' ? 0.3 : 0.42)); c.fillRect(hot - 6, BOX[1], end, H);
    if (el === 'fire') for (let i = 0; i < 9; i++) { const p = at(0.08 + i / 10), h = p[2] - p[1], y = p[1] + h * K.rr(0.2, 0.8); K.crack(`M${p[0]} ${y}l${K.rr(3, 8)} ${K.rr(-5, 5)}l${K.rr(2, 7)} ${K.rr(-4, 4)}`, K.rr(0.7, 1.4), ELS.fire); }
    if (el === 'frost') for (let i = 0; i < 70; i++) { const p = at(K.rnd()), y = p[1] + (p[2] - p[1]) * Math.pow(K.rnd(), 1.8); c.fillStyle = `rgba(255,255,255,${K.rr(0.2, 0.75)})`; c.beginPath(); c.ellipse(p[0], y, K.rr(0.5, 3), K.rr(0.4, 1.5), 0, 0, 7); c.fill(); }
    if (el === 'poison') for (let i = 0; i < 22; i++) { const p = at(K.rnd()), y = p[1] + (p[2] - p[1]) * K.rnd(), s = K.rr(1, 3); K.fill(ell(p[0], y, s, s), rgba(C[1], 0.6)); K.fill(ell(p[0] + s * 0.3, y - s * 0.3, s * 0.35, s * 0.35), rgba(C[0], 0.9)); }
    c.restore();
    if (el === 'frost') for (let i = 0; i < 11; i++) { const p = at(0.1 + i / 11.5), up = i % 2, y = up ? p[1] + 2 : p[2] - 2, s = up ? -1 : 1, l = K.rr(6, 13), w = K.rr(1.8, 3.2), q = K.rr(-2, 6); K.form(poly([[p[0] - w, y], [p[0] + q, y + s * l], [p[0] + w, y]].map((v) => v.map(n2))), ['#ffffff', '#bdf0ff', '#5fa8e0', '#8a86d8', '#25467a'], { lw: 1 }); K.line(`M${p[0]} ${y}L${p[0] + q} ${y + s * l}`, '#fff', 0.7); }
    if (el === 'poison') { const t = [], b = []; for (let i = 0; i <= 14; i++) { const p = at(0.06 + i / 15), y = p[2]; t.push([p[0], y - 2.5]); b.unshift([p[0], y + (i % 3 === 1 ? K.rr(5, 9) : 1.5)]); } K.form(t.concat(b), ['#e6ff8a', '#8fe04a', '#3f8f2a', '#4a7a6a', '#17351a'], { lw: 1.2 }); }
  }
  function sprite(type, tier, el, k, tr) {
    if (!TR[tr]) tr = ''; const id = tr + type + tier + (el || '') + '@' + k; let s = cache.get(id); if (s) return s;
    const def = tr ? TR[tr] : W[type][tier], BOX = def.box || BOX0, seed = 97 + tier * 131 + type.length * 977 + type.charCodeAt(0) * 31, K0 = (c) => { c.scale(k, k); c.translate(-BOX[0], -BOX[1]); };
    const cv = layer(BOX[2] * k, BOX[3] * k, (c) => { K0(c); def.draw(kit(c, seed)); });
    const key = tr + type + tier, pr = base1[key] || (base1[key] = profile(cv, k, def.hot, BOX)), c = cv.getContext('2d');
    // общая зернистость, чтобы не было «пластика»
    c.save(); c.globalCompositeOperation = 'source-atop'; const r = seeded(seed + 5); for (let i = 0; i < (def.box ? BOX[2] * BOX[3] / 43 : 900); i++) { c.fillStyle = i % 2 ? 'rgba(255,240,210,.13)' : 'rgba(35,18,50,.17)'; c.fillRect(BOX[0] + r() * BOX[2], BOX[1] + r() * BOX[3], 0.5 + r() * 1.6, 0.4 + r() * 0.7); } c.restore();
    if (el) coat(c, kit(c, seed + 9), el, pr.hot, def.hot, BOX);
    const gl = el || def.halo; let halo = null;
    if (gl) { const q = 1; halo = layer(BOX[2] * q, BOX[3] * q, (h) => { h.shadowColor = ELS[gl][gl === 'sun' ? 2 : 1]; h.shadowOffsetX = 2000; for (const b of [6, 14]) { h.shadowBlur = b; h.drawImage(cv, -2000, 0, BOX[2] * q, BOX[3] * q); } h.shadowColor = 'transparent'; h.globalCompositeOperation = 'destination-in'; const g = h.createLinearGradient((def.hot - 26 - BOX[0]) * q, 0, (def.hot + 8 - BOX[0]) * q, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); h.fillStyle = g; h.fillRect(0, 0, BOX[2] * q, BOX[3] * q); }); }
    const X = pr.all.map((p) => p[0]), crop = (m) => { const x0 = Math.max(BOX[0], Math.floor(Math.min(...X) - m)), y0 = Math.max(BOX[1], Math.floor(Math.min(...pr.all.map((p) => p[1])) - m)), x1 = Math.min(BOX[0] + BOX[2], Math.ceil(Math.max(...X) + m)), y1 = Math.min(BOX[1] + BOX[3], Math.ceil(Math.max(...pr.all.map((p) => p[2])) + m)); return [x0, y0, x1 - x0, y1 - y0]; };
    s = { BOX, cv, halo, gl, pr, def, k, box: crop(el ? 16 : 3), hbox: crop(24) }; s.hbox[2] += s.hbox[0]; s.hbox[0] = Math.max(s.hbox[0], def.hot - 26); s.hbox[2] -= s.hbox[0]; cache.set(id, s); return s;
  }
  // рисуем только занятую часть спрайта: пустые поля тоже стоят заливки
  const blit = (c, cv, k, b, BOX) => c.drawImage(cv, (b[0] - BOX[0]) * k, (b[1] - BOX[1]) * k, b[2] * k, b[3] * k, b[0], b[1], b[2], b[3]);
  const level = (c, extra = 1) => { const m = c.getTransform(), s = Math.hypot(m.a, m.b) * (c.canvas.qk || 1) * extra; return LV.find((l) => l >= s * 0.92) || LV[2]; };

  // ---------- Живые стихии ----------
  // Язык пламени: основание (x,y), вверх по (ux,uy)
  const tongue = (c, x, y, ux, uy, h, w, s) => { const px = -uy, py = ux, tx = x + ux * h + px * s, ty = y + uy * h + py * s; c.moveTo(x - px * w, y - py * w); c.quadraticCurveTo(x - px * w * 1.1 + ux * h * 0.5, y - py * w * 1.1 + uy * h * 0.5, tx, ty); c.quadraticCurveTo(x + px * w * 1.2 + ux * h * 0.35 + px * s * 0.4, y + py * w * 1.2 + uy * h * 0.35 + py * s * 0.4, x + px * w, y + py * w); c.quadraticCurveTo(x - ux * w, y - uy * w, x - px * w, y - py * w); };
  const FR = (v) => v - Math.floor(v), hs = (i) => FR(Math.sin(i * 127.1 + 3.7) * 43758.5);
  function upOf(c) { const m = c.getTransform(), d = m.a * m.d - m.b * m.c; if (!d) return [0, -1]; const x = m.c / d, y = -m.a / d, l = Math.hypot(x, y) || 1; return [x / l, y / l]; } // «вверх» экрана в координатах оружия
  // Языки запечены: 0 внешний слой, 1 внутренний, 2 цельный язычок для лицевой стороны
  const FL = []; const flame = (i) => FL[i] || (FL[i] = layer(72, 132, (c) => { c.translate(36, 104); c.scale(3, 3); const l = [[['#d92a14', 1.12], ['#ff8420', 0.84]], [['#ffb03a', 0.72], ['#ffe07a', 0.52]], [['#e2461a', 1.05], ['#ff9428', 0.8], ['#ffe58a', 0.45]]][i]; for (const [col, k] of l) { c.fillStyle = col; c.beginPath(); tongue(c, 0, 0, 0, -1, 28 * k, 6.4 * k, 3); c.fill(); } }));
  const lick = (c, i, x, y, u, h, w, s) => { const px = -u[1], py = u[0], k = h / 28; c.save(); c.transform(px * w, py * w, -u[0] * k + px * s, -u[1] * k + py * s, x, y); c.drawImage(flame(i), -12, -34.7, 24, 44); c.restore(); };
  function elBack(c, el, pr, t, u) {
    if (el !== 'fire') return; const n = pr.length;
    for (const l of [0, 1]) for (let i = 0; i < 12; i++) { const p = pr[Math.floor((i + 0.5) / 12 * n)], f = 0.6 + 0.4 * Math.sin(t / 90 + i * 2.4) * Math.cos(t / 143 + i), al = Math.max(0, Math.abs(u[0]) - 0.5) * 2, sd = al && i % 2 ? (u[1] < 0 ? 1 : -1) : u[1] < 0 ? -1 : 1, e = sd < 0 ? p[1] : p[2], y = e + ((p[1] + p[2]) / 2 - e) * (0.5 - al * 0.3), vy = u[1] + sd * al * 0.62, vl = Math.hypot(u[0], vy) || 1; lick(c, l, p[0], y, [u[0] / vl, vy / vl], 17 + 14 * hs(i) + 8 * f, (i % 2 ? -1 : 1) * (0.95 + hs(i + 9) * 0.35), Math.sin(t / 110 + i * 1.9) * 0.16); }
  }
  function elFront(c, el, pr, t, u) {
    const n = pr.length, P = (k) => pr[Math.min(n - 1, Math.floor(k * n))];
    if (el === 'fire') {
      c.globalAlpha = 0.92; for (let i = 0; i < 6; i++) { const p = P((i + 0.4) / 6), y = p[1] + (p[2] - p[1]) * (0.35 + 0.4 * hs(i + 4)); lick(c, 2, p[0], y, u, 10 + 5 * Math.sin(t / 80 + i * 2), i % 2 ? -0.5 : 0.5, Math.sin(t / 100 + i) * 0.2); }
      c.fillStyle = '#ffd75a'; c.beginPath(); for (let i = 0; i < 7; i++) { const q = FR(t / 900 + hs(i)), p = P(hs(i + 20)), h = 8 + q * 38, s = Math.sin(t / 130 + i * 3) * 5, r = 1.8 * (1 - q), x = p[0] + u[0] * h - u[1] * s, y = (p[1] + p[2]) / 2 + u[1] * h + u[0] * s; c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); } c.fill(); c.globalAlpha = 1;
    } else if (el === 'frost') {
      for (let i = 0; i < 5; i++) { const q = FR(t / 2100 + hs(i)), p = P(hs(i + 30)), h = -4 - q * 24, s = Math.sin(t / 420 + i * 2) * 6, x = p[0] + u[0] * h - u[1] * s, y = (p[1] + p[2]) / 2 + u[1] * h + u[0] * s; c.globalAlpha = Math.sin(q * PI) * 0.26; c.fillStyle = '#d4f6ff'; c.beginPath(); c.ellipse(x, y, 10 + q * 8, 4 + q * 3, Math.atan2(u[0], -u[1]), 0, 7); c.fill(); }
      c.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { const q = FR(t / 1300 + hs(i + 3)), p = P(hs(i + 11 + Math.floor(t / 1300 + hs(i + 3)))), r = Math.sin(q * PI) * 6.5, y = p[1] + (p[2] - p[1]) * hs(i + 6); c.globalAlpha = Math.sin(q * PI); c.beginPath(); for (let j = 0; j < 8; j++) { const a = j * PI / 4 + 0.3, l = j % 2 ? r * 0.16 : r; c.lineTo(p[0] + Math.cos(a) * l, y + Math.sin(a) * l); } c.fill(); } c.globalAlpha = 1;
    } else {
      for (let i = 0; i < 4; i++) { // капли: набухают, срываются
        const q = FR(t / 1500 + hs(i)), p = P((i + 0.6) / 4.3), y0 = u[1] < 0 ? p[2] + 3 : p[1] - 3, fall = Math.max(0, q - 0.45) / 0.55, h = -(fall * fall * 46 + 3), r = Math.min(1, q / 0.4) * 3.1, x = p[0] + u[0] * h, y = y0 + u[1] * h; c.globalAlpha = 1 - Math.max(0, fall - 0.6) / 0.4;
        for (const [col, k] of [['#17351a', 1.4], ['#8fe04a', 1]]) { c.fillStyle = col; c.beginPath(); tongue(c, x, y, u[0], u[1], r * 2.7, r * k, 0); c.fill(); } c.fillStyle = '#f3ffc0'; c.beginPath(); c.arc(x + r * 0.2, y - r * 0.1, r * 0.35, 0, 7); c.fill();
      }
      c.lineWidth = 1.1; for (let i = 0; i < 6; i++) { const q = FR(t / 1150 + hs(i + 8)), p = P(hs(i + 15)), h = q * 20, r = 1.4 + q * 2.6, x = p[0] + u[0] * h + Math.sin(t / 200 + i) * 2, y = (p[1] * 2 + p[2]) / 3 + u[1] * h; c.globalAlpha = q > 0.9 ? (1 - q) * 9 : 0.85; c.strokeStyle = '#d8ff8a'; c.fillStyle = 'rgba(143,224,74,.35)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); } c.globalAlpha = 1;
    }
  }

  // Большое оружие держат двумя руками: на каком месте рукояти лежит дальняя кисть. 0, если оружие обычное
  G.twoHand = (w) => (w && !w.tr && G.ARMS[w.v] && G.ARMS[w.v].big && TR[w.v] ? TR[w.v].two || -28 : 0);
  G.drawWeapon = (c, w, time = 0) => {
    const C = (TR[w.tr || w.v] || 0).chain, el = C ? null : w.el || null, s = sprite(w.type, w.tier, el, level(c), w.tr || w.v), u = el ? upOf(c) : null; // у цепа стихия горит на боевой части
    c.save();
    if (s.halo) { const a = c.globalAlpha; c.globalAlpha = a * (0.62 + 0.24 * Math.sin(time / 210) + 0.08 * Math.sin(time / 67)); blit(c, s.halo, 1, s.hbox, s.BOX); c.globalAlpha = a; }
    if (el) elBack(c, el, s.pr.hot, time, u);
    c.imageSmoothingQuality = s.k > 3 ? 'high' : 'medium'; blit(c, s.cv, s.k, s.box, s.BOX);
    if (s.def.live) s.def.live(c, time);
    if (C) hang(c, w, C, time);
    if (el) elFront(c, el, s.pr.hot, time, u);
    else if (s.def.halo === 'abyss') { c.fillStyle = '#ff7a2a'; const v = upOf(c), p = s.pr.hot; c.beginPath(); for (let i = 0; i < 6; i++) { const q = FR(time / 1400 + hs(i)), e = p[Math.floor(hs(i + 2) * p.length)], r = 1.7 * Math.sin(q * PI), x = e[0] + v[0] * q * 30 + Math.sin(time / 260 + i) * 3, y = (e[1] + e[2]) / 2 + v[1] * q * 30; c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); } c.fill(); }
    else if (s.def.halo === 'sun') { const q = FR(time / 2200), p = s.pr.hot, e = p[Math.min(p.length - 1, Math.floor(q * p.length))], r = Math.sin(q * PI) * 11, y = e[1] + 3; c.fillStyle = '#fffbe0'; c.beginPath(); for (let j = 0; j < 8; j++) { const a = j * PI / 4, l = j % 2 ? r * 0.2 : r; c.lineTo(e[0] + Math.cos(a) * l, y + Math.sin(a) * l); } c.fill(); }
    c.restore();
  };

  // ---------- Щиты ----------
  const SB = 64; // половина стороны спрайта
  const ring = (n, fn) => Array.from({ length: n }, (_, i) => fn(i / n * TAU, i));
  const shields = [null,
    (K) => { // крышка от бочки: доски, обруч, выбитая щепа, чужая стрела
      const o = [[-8, -33], [8, -34], [20, -28, 1], [17, -21, 1], [25, -22, 1], [29, -8], [29, 9], [21, 25], [8, 33], [-9, 33, 1], [-10, 27, 1], [-15, 30, 1], [-25, 20], [-29, 4], [-27, -14], [-19, -27]];
      K.form(o, R.wood, { tex: null, diag: true, lw: 2.6 });
      K.clip(sp(o), (c) => { [-30, -18, -6, 7, 19, 31].forEach((x, i, a) => { if (i > 4) return; c.save(); c.translate(x + 6, 0); c.rotate(PI / 2); c.globalAlpha = 0.9; K.form(poly([[-40, -6 - (i % 2)], [40, -6], [40, 6], [-40, 6.5]]), i % 2 ? R.pale : R.wood, { tex: 'wood', lw: 0.9 }); c.restore(); }); });
      const hoop = ell(0, 0, 25.5, 29.5); K.line(hoop, R.rust[4], 7.4); K.line(hoop, R.rust[1], 4.6); K.line('M4 -29.4Q22 -26 25 -4', R.rust[0], 1.6); for (let i = 0; i < 7; i++) K.rivet(Math.cos(i * 0.9 + 0.3) * 25.5, Math.sin(i * 0.9 + 0.3) * 29.5, 1.8, R.iron);
      K.c.save(); K.c.rotate(-0.34); K.form(poly([[-21, -5.5], [22, -5], [21, 5.5], [-22, 5]]), R.pale, { tex: 'wood', lw: 2 }); K.rivet(-16, 0, 2.2, R.rust); K.rivet(16, 0, 2.2, R.rust); K.c.restore();
      K.fill(ell(-9, 17, 4.6, 4.2), R.wood[4]); K.line('M-13.6 17a4.6 4.2 0 0 0 9.2 0', R.wood[0], 1); K.cut('M8 13L14 24M10 24L6 17', R.wood, 1.4);
      K.line('M11 -13L31 -33', R.wood[4], 4.4); K.line('M11 -13L31 -33', R.pale[0], 2.2); K.form(poly([[25, -30], [30, -40], [36, -39], [31, -32]]), R.red, { lw: 1.2 }); K.form(poly([[29, -26], [39, -30], [39, -36], [32, -32]]), R.red, { lw: 1.2 });
    },
    (K) => { // шкура на раме: шов, пятна, следы когтей
      K.c.save(); K.c.rotate(0.2); K.form([[-3, -48, 1], [3, -48, 1], [4, 47, 1], [-3, 48, 1]], R.wood, { tex: 'wood' }); K.c.restore(); for (const [x, y] of [[9, -44], [-9, 44]]) K.line(`M${x - 4} ${y}L${x + 4} ${y + 1}`, R.rag[1], 3);
      const o = [[1, -37], [16, -33], [27, -21], [25, -7], [30, 9], [23, 27], [7, 37], [-8, 35], [-25, 25], [-29, 7], [-25, -7], [-28, -22], [-15, -34]], hide = ['#d99a63', '#94592f', '#4f2b22', '#6a4262', '#28130f'];
      K.form(o, hide, { diag: true, lw: 2.6, tex: 'stone', inner: () => { for (const q of [[[-28, -30], [-10, -32], [-6, -18], [-16, -10], [-30, -8]], [[8, 6], [22, 2], [32, 14], [24, 30], [10, 24]], [[-14, 20], [-4, 24], [-6, 36], [-18, 36]]]) K.fill(sp(q), 'rgba(48,24,24,.75)'); for (let i = 0; i < 150; i++) { const x = K.rr(-30, 30), y = K.rr(-38, 38); K.line(`M${x} ${y}l${K.rr(-1.5, 0.5)} ${K.rr(2.5, 5)}`, i % 2 ? 'rgba(255,205,150,.3)' : 'rgba(40,16,16,.35)', 0.7); } } });
      const st = o.map((p) => [p[0] * 0.84, p[1] * 0.86]); K.line(sp(st), 'rgba(40,18,18,.7)', 1.2); ring(26, (a, i) => { const x = Math.cos(a) * 23.4, y = Math.sin(a) * 30.6; K.line(`M${n2(x * 0.93)} ${n2(y * 0.93)}L${n2(x * 1.1)} ${n2(y * 1.1)}`, i % 2 ? R.rag[0] : R.rag[1], 1.7); });
      for (const x of [-13, -6, 1]) { K.line(`M${x + 9} -22Q${x + 2} -8 ${x - 5} 7`, hide[4], 3); K.line(`M${x + 10} -21Q${x + 3} -7 ${x - 4} 7`, hide[0], 1); }
      K.form(ell(5, 4, 11, 11.5), R.leather, { diag: true }); for (let i = 0; i < 6; i++) K.rivet(5 + Math.cos(i * 1.05) * 8, 4 + Math.sin(i * 1.05) * 8.4, 1.4, R.gold); K.ball(5, 4, 4.4, R.bronze);
      K.line('M-3 36Q-9 44 -5 52', R.leather[4], 3); K.form(poly([[-8, 48], [-2, 49], [-6, 59]]), R.bone, { lw: 1.2 });
    },
    (K) => { // гоплон с головой быка
      const m = R.bronze; K.form(ell(0, 0, 33, 38), m, { tex: 'hammer', diag: true, lw: 2.8 }); ring(28, (a, i) => { const x = Math.cos(a), y = Math.sin(a); K.line(`M${n2(x * 28.6)} ${n2(y * 33)}L${n2(Math.cos(a + 0.12) * 31.6)} ${n2(Math.sin(a + 0.12) * 36.4)}`, m[4], 1.3); });
      K.cut(ell(0, 0, 27.4, 31.6), m, 1.7); K.form(ell(0, 0, 25, 29), ['#d9583f', '#8f2229', '#4c1226', '#6f3266', '#2a0916'], { diag: true, tex: 'stone', lw: 1 });
      K.form([[-4, -9], [-14, -11], [-19, -20, 1], [-21, -9], [-14, -2], [-12, 4], [-8, 15], [-5, 21], [5, 21], [8, 15], [12, 4], [14, -2], [21, -9], [19, -20, 1], [14, -11], [4, -9]], m, { lw: 1.6, tex: 'hammer' }); K.form([[-12, -1], [-19, 1], [-15, 6]], m, { lw: 1.2 }); K.form([[12, -1], [19, 1], [15, 6]], m, { lw: 1.2 });
      K.fill(poly([[-9, 0], [-3, 4], [-8, 5]]), m[4]); K.fill(poly([[9, 0], [3, 4], [8, 5]]), m[4]); K.fill(ell(-3, 16, 1.6, 1.2), m[4]); K.fill(ell(3, 16, 1.6, 1.2), m[4]); K.line('M-4 19a4 4.4 0 0 0 8 0', R.gold[4], 3); K.line('M-4 19a4 4.4 0 0 0 8 0', R.gold[0], 1.5); K.cut('M0 -7L0 9M-4 -3L0 1L4 -3', m, 1);
      K.fill(ell(17, -24, 6.6, 5), 'rgba(60,26,24,.55)'); K.line('M11 -23Q17 -16 23 -23', m[0], 1.4); K.cut('M-28 12L-14 24M-25 8L-17 14', m, 1.1); K.line('M-26 -18Q-22 -28 -12 -34', 'rgba(80,185,155,.45)', 3);
    },
    (K) => { // железный скутум: полосы, шип, заплаты
      const m = R.iron, o = [[-23, -48, 1], [0, -52], [23, -48, 1], [29, -41, 1], [31, 0], [29, 41, 1], [23, 48, 1], [0, 52], [-23, 48, 1], [-29, 41, 1], [-31, 0], [-29, -41, 1]];
      K.form(o, m, { tex: 'hammer', diag: true, lw: 3 }); K.form(o.map((p) => [p[0] * 0.8, p[1] * 0.86, p[2]]), R.dark, { diag: true, lw: 1.3, tex: 'steel' });
      for (const s of [-1, 1]) { K.form([[s * 5, -10, 1], [s * 21, -36, 1], [s * 13, -37, 1], [0, -17, 1]], ['#d9674a', '#96362c', '#521a26', '#6f3266', '#2a0916'], { lw: 1, tex: 'rust' }); K.form([[s * 5, 10, 1], [s * 21, 36, 1], [s * 13, 37, 1], [0, 17, 1]], ['#d9674a', '#96362c', '#521a26', '#6f3266', '#2a0916'], { lw: 1, tex: 'rust' }); }
      K.form(poly([[-30, -6], [30, -6], [30, 6], [-30, 6]]), m, { tex: 'steel', lw: 1.8 }); K.form(poly([[-4.5, -50], [4.5, -50], [4.5, 50], [-4.5, 50]]), m, { tex: 'steel', lw: 1.8, diag: true });
      for (const [x, y] of [[-26, 0], [26, 0], [-17, 0], [17, 0], [0, -44], [0, 44], [0, -31], [0, 31], [-25, -40], [25, -40], [-25, 40], [25, 40], [-28, -20], [28, -20], [-28, 20], [28, 20]]) K.rivet(x, y, 2, m);
      K.form(ell(0, 0, 14, 14), m, { diag: true, tex: 'hammer' }); K.form(star(0, 0, 11, 6, 8), R.dark, { lw: 1, diag: true }); K.form(poly([[-5, 4], [4, -11], [6, 5]]), R.steel, { lw: 1.6 }); K.fill(poly([[3.8, -9], [5, 4], [1, 4]]), R.steel[2]);
      for (const x of [0, 6, 12]) { K.line(`M${-24 + x} 19L${-14 + x} 39`, m[4], 2.6); K.line(`M${-23 + x} 19L${-13 + x} 39`, m[0], 0.9); } K.fill(sp([[14, 42], [24, 38], [27, 45], [18, 48]]), 'rgba(170,86,40,.6)'); K.fill(sp([[-28, -30], [-22, -34], [-20, -26], [-27, -22]]), 'rgba(170,86,40,.55)');
    },
    (K) => { // стальной скутум легиона с волчьей маской
      const m = R.steel, o = [[-24, -52, 1], [0, -56], [24, -52, 1], [31, -45, 1], [33, 0], [31, 45, 1], [24, 52, 1], [0, 56], [-24, 52, 1], [-31, 45, 1], [-33, 0], [-31, -45, 1]], q = o.map((p) => [p[0] * 0.84, p[1] * 0.89, p[2]]);
      K.form(o, m, { tex: 'steel', diag: true, lw: 3 }); K.form(q, R.red, { diag: true, lw: 1.5, tex: 'stone' });
      for (const s of [-1, 1]) for (const t of [-1, 1]) { K.line(`M${s * 5} ${t * 30}L${s * 21} ${t * 43}M${s * 9} ${t * 26}L${s * 24} ${t * 35}`, R.gold[4], 4); K.line(`M${s * 5} ${t * 30}L${s * 21} ${t * 43}M${s * 9} ${t * 26}L${s * 24} ${t * 35}`, R.gold[1], 2.2); }
      K.form([[-15, -28, 1], [-8, -17], [0, -19], [8, -17], [15, -28, 1], [17, -8], [21, 3, 1], [14, 5], [15, 13, 1], [8, 13], [4, 24], [0, 27], [-4, 24], [-8, 13], [-15, 13, 1], [-14, 5], [-21, 3, 1], [-17, -8]], m, { lw: 1.8, tex: 'steel', diag: true });
      K.fill(sp([[0, -14, 1], [4, 6], [3, 20], [0, 24], [-3, 20], [-4, 6]]), 'rgba(255,255,255,.6)'); K.fill(poly([[-12, -3], [-3, 3], [-9, 4]]), '#151a38'); K.fill(poly([[12, -3], [3, 3], [9, 4]]), '#151a38'); K.fill(ell(-7, 1.7, 1.3, 1.1), '#ffd75a'); K.fill(ell(7, 1.7, 1.3, 1.1), '#ffd75a'); K.fill(sp([[-3.6, 18], [3.6, 18], [0, 23]]), '#151a38'); K.cut('M-12 -21L-10 -12M12 -21L10 -12M-13 8L-8 7M13 8L8 7', m, 1);
      for (const [x, y] of [[-28, -42], [28, -42], [0, -51], [-30, -14], [30, -14], [-30, 14], [30, 14], [-28, 42], [28, 42], [0, 51]]) K.rivet(x, y, 1.9, R.gold); K.line('M12 32L24 -28', 'rgba(255,240,220,.35)', 2.4); K.nick(-31, 9, 3, m);
    },
    (K) => { // золотое солнце с орлом
      const m = R.gold, o = []; ring(16, (a, i) => { const r = 1; o.push([n2(Math.cos(a) * 47), n2(Math.sin(a) * 52), 1]); const b = a + PI / 16; o.push([n2(Math.cos(b) * 37), n2(Math.sin(b) * 42), 1]); }); K.form(poly(o), m, { diag: true, lw: 2.8, tex: 'hammer' }); ring(16, (a) => K.cut(`M${n2(Math.cos(a) * 34)} ${n2(Math.sin(a) * 38)}L${n2(Math.cos(a) * 43)} ${n2(Math.sin(a) * 48)}`, m, 1.1));
      K.form(ell(0, 0, 34, 38), m, { diag: true, tex: 'hammer' }); ring(24, (a) => K.rivet(n2(Math.cos(a) * 31), n2(Math.sin(a) * 35), 1.3, m)); K.form(ell(0, 0, 27.6, 31.6), R.red, { diag: true, lw: 1.4, tex: 'stone', inner: () => ring(16, (a) => K.line(`M0 0L${n2(Math.cos(a) * 30)} ${n2(Math.sin(a) * 34)}`, 'rgba(255,205,110,.28)', 1.4)) });
      for (const s of [-1, 1]) { K.form([[s * 4, -7, 1], [s * 12, -19], [s * 21, -23, 1], [s * 20, -15, 1], [s * 25, -13, 1], [s * 21, -6, 1], [s * 24, -1, 1], [s * 18, 3, 1], [s * 18, 9, 1], [s * 11, 8, 1], [s * 5, 8, 1]], m, { lw: 1.6 }); K.cut(`M${s * 7} -6L${s * 18} -17M${s * 8} -2L${s * 20} -9M${s * 8} 3L${s * 18} -1`, m, 1); }
      K.form([[-5, -8], [0, -12], [5, -8], [7, 4], [4, 13], [9, 25, 1], [3, 22, 1], [0, 27, 1], [-3, 22, 1], [-9, 25, 1], [-4, 13], [-7, 4]], m, { lw: 1.6 }); K.form([[-5, -12], [-3, -20], [3, -20], [11, -15, 1], [4, -12], [3, -8], [-3, -8]], m, { lw: 1.4 }); K.fill(ell(3, -16.4, 1.2, 1.2), m[4]); K.gem(0, 3, 4.4, 5.2, ['#d0f0ff', '#2f7fd8', '#14204f']);
      for (const [x, y] of [[0, -35], [0, 35], [31, 0], [-31, 0]]) K.gem(x, y, 3.4, 3.4, ['#ffc0b0', '#e0243c', '#5a0a20']); K.fill(ell(-17, 20, 5.6, 4.2), 'rgba(70,20,20,.5)'); K.line('M-22 21Q-17 27 -12 21', m[0], 1.3); K.glint(17, -25, 11);
    },
    (K) => { // Око Бездны: рогатая плоть, зубы вокруг живого глаза
      const m = R.abyss, o = [[0, -44], [13, -40], [24, -50], [33, -61, 1], [35, -43], [32, -28], [42, -20, 1], [36, -10], [36, 6], [45, 14, 1], [34, 20], [28, 33], [29, 46, 1], [16, 41], [6, 47], [0, 60, 1], [-6, 47], [-16, 41], [-29, 46, 1], [-28, 33], [-34, 20], [-45, 14, 1], [-36, 6], [-36, -10], [-42, -20, 1], [-32, -28], [-35, -43], [-33, -61, 1], [-24, -50], [-13, -40]];
      K.form(o, m, { tex: 'stone', diag: true, lw: 3 }); K.crack('M0 -42L3 -34L-2 -27M27 -36L22 -27L25 -20M-27 -36L-22 -26M33 14L26 18L24 26M-33 14L-26 17L-25 26M2 44L-2 36L3 29M-14 38L-11 30M15 37L11 31', 1);
      for (const s of [-1, 1]) for (const [x, y] of [[29, -44], [31, -52]]) K.line(`M${s * (x - 4)} ${y + 3}L${s * (x + 4)} ${y + 1}`, m[0], 1.2);
      const lid = [[-29, 0, 1], [-18, -16], [0, -22], [18, -16], [29, 0, 1], [18, 16], [0, 22], [-18, 16]]; K.form(lid.map((p) => [p[0] * 1.12, p[1] * 1.2, p[2]]), ['#e0606a', '#8a1c34', '#3d0c20', '#b3122e', '#14060f'], { diag: true, lw: 1.6, tex: 'stone' }); K.fill(sp(lid), '#0b0408');
      for (let i = 0; i < 8; i++) { const x = -21 + i * 6, y = 20 * Math.sqrt(1 - (x / 29) ** 2) + 2; K.form(poly([[x - 2.6, -y - 3], [x + 2.6, -y - 3], [x * 0.94, -y + 5]].map((p) => p.map(n2))), R.bone, { lw: 0.8 }); K.form(poly([[x - 2.6, y + 3], [x + 2.6, y + 3], [x * 0.94, y - 5]].map((p) => p.map(n2))), R.bone, { lw: 0.8 }); }
    },
  ];
  shields.bull = (K) => { // бронзовый скутум Тавра: бычья голова, рога выходят за край
    const m = R.bronze, o = [[-24, -52, 1], [0, -56], [24, -52, 1], [31, -45, 1], [33, 0], [31, 45, 1], [24, 52, 1], [0, 56], [-24, 52, 1], [-31, 45, 1], [-33, 0], [-31, -45, 1]]; K.form(o, m, { tex: 'hammer', diag: true, lw: 3 }); K.form(o.map((p) => [p[0] * 0.83, p[1] * 0.89, p[2]]), ['#a86a48', '#6b3526', '#38181c', '#543455', '#1f0f10'], { diag: true, lw: 1.4, tex: 'stone' });
    for (const t of [-1, 1]) { K.line(`M-22 ${t * 40}Q0 ${t * 30} 22 ${t * 40}`, m[4], 5); K.line(`M-22 ${t * 40}Q0 ${t * 30} 22 ${t * 40}`, m[1], 3); } for (const s of [-1, 1]) K.form([[s * 9, -14, 1], [s * 24, -15], [s * 36, -26], [s * 37, -44, 1], [s * 45, -24], [s * 34, -6], [s * 12, -4, 1]], R.bone, { lw: 1.8 });
    K.form([[-10, -17], [0, -20], [10, -17], [17, -6], [13, 6], [10, 20], [5, 28], [-5, 28], [-10, 20], [-13, 6], [-17, -6]], m, { lw: 2, tex: 'hammer', diag: true }); K.fill(poly([[-12, -3], [-4, 2], [-10, 4]]), m[4]); K.fill(poly([[12, -3], [4, 2], [10, 4]]), m[4]); K.fill(ell(-4, 21, 2, 1.6), m[4]); K.fill(ell(4, 21, 2, 1.6), m[4]); K.line('M-5 24a5 5.4 0 0 0 10 0', R.gold[4], 3.6); K.line('M-5 24a5 5.4 0 0 0 10 0', R.gold[0], 1.8); K.cut('M0 -16L0 10M-6 -12L0 -6L6 -12', m, 1.1); for (const [x, y] of [[-28, -42], [28, -42], [-30, 12], [30, 12], [-28, 42], [28, 42]]) K.rivet(x, y, 2, m);
  };
  shields.eagle = (K) => { // чёрный скутум преторианцев: золотой орёл и молнии
    const m = R.gold, o = [[-24, -52, 1], [0, -56], [24, -52, 1], [31, -45, 1], [33, 0], [31, 45, 1], [24, 52, 1], [0, 56], [-24, 52, 1], [-31, 45, 1], [-33, 0], [-31, -45, 1]]; K.form(o, m, { tex: 'hammer', diag: true, lw: 3 }); K.form(o.map((p) => [p[0] * 0.84, p[1] * 0.9, p[2]]), ['#5a4a68', '#2a2034', '#120c1a', '#5a4f82', '#08060d'], { diag: true, lw: 1.5, tex: 'stone' });
    for (const s of [-1, 1]) for (const t of [-1, 1]) K.form(poly([[s * 5, t * 24], [s * 14, t * 32], [s * 11, t * 35], [s * 24, t * 46], [s * 17, t * 36], [s * 20, t * 33], [s * 8, t * 23]]), m, { lw: 1 }); for (const s of [-1, 1]) { K.form([[s * 4, -6, 1], [s * 12, -17], [s * 26, -23, 1], [s * 25, -13, 1], [s * 28, -8, 1], [s * 24, -2, 1], [s * 25, 5, 1], [s * 18, 7, 1], [s * 16, 13, 1], [s * 5, 9, 1]], m, { lw: 1.6 }); K.cut(`M${s * 8} -5L${s * 23} -16M${s * 8} 0L${s * 23} -6M${s * 8} 4L${s * 20} 3`, m, 1); }
    K.form([[-6, -8], [0, -12], [6, -8], [7, 5], [4, 14], [8, 24, 1], [0, 21], [-8, 24, 1], [-4, 14], [-7, 5]], m, { lw: 1.6 }); K.form([[-5, -11], [-3, -19], [3, -20], [11, -14, 1], [4, -11], [3, -7], [-3, -7]], m, { lw: 1.4 }); K.fill(ell(3, -15.4, 1.2, 1.2), m[4]); K.gem(0, 2, 4.4, 5, ['#ffc0b0', '#e0243c', '#5a0a20']); for (const [x, y] of [[-28, -44], [28, -44], [0, -52], [-31, 0], [31, 0], [-28, 44], [28, 44], [0, 52]]) K.rivet(x, y, 1.9, m); K.glint(20, -36, 8);
  };
  shields.parma = (K) => { // малый круглый щит Ингрид: лёд на синей стали
    const m = R.steel; K.form(ell(0, 0, 27, 29), m, { tex: 'hammer', diag: true, lw: 2.8 }); K.form(ell(0, 0, 21, 23), R.blue, { diag: true, lw: 1.4, tex: 'stone' }); ring(6, (a) => { const x = Math.cos(a), y = Math.sin(a); K.line(`M0 0L${n2(x * 19)} ${n2(y * 21)}M${n2(x * 11)} ${n2(y * 12)}L${n2(Math.cos(a + 0.35) * 17)} ${n2(Math.sin(a + 0.35) * 18)}M${n2(x * 11)} ${n2(y * 12)}L${n2(Math.cos(a - 0.35) * 17)} ${n2(Math.sin(a - 0.35) * 18)}`, '#e6f8ff', 1.7); }); K.form(ell(0, 0, 7.4, 7.8), m, { lw: 1.6 }); K.glint(3, -3, 4);
    ring(5, (a, i) => { const b = 0.7 + i * 0.4, x = Math.cos(b) * 25, y = Math.sin(b) * 27; K.form(poly([[x - 3, y - 1], [x + 1, y + 10 + (i % 2) * 5], [x + 4, y - 1]]), ['#ffffff', '#bdf0ff', '#5fa8e0', '#8a86d8', '#25467a'], { lw: 1 }); });
  };
  // Щиты школ: рисунок один, металл от уровня. Ключ «школа:уровень», как в hero.worn
  const TIER = [null, R.pale, R.leather, R.bronze, R.iron, R.steel, R.gold, R.abyss], FIN = ['#d9674a', '#96362c', '#521a26', '#6f3266', '#2a0916'], GREEN = ['#8fc79a', '#3b7350', '#1c4034', '#4a5a86', '#0e211c'];
  const SCH = {
    thraex(K, m) { // пармула: малый выпуклый прямоугольник, зелёное поле, ветви и острый умбон
      const o = [[-25, -30, 1], [0, -34], [25, -30, 1], [30, -24, 1], [32, 0], [30, 24, 1], [25, 30, 1], [0, 34], [-25, 30, 1], [-30, 24, 1], [-32, 0], [-30, -24, 1]], q = (k, l) => o.map((p) => [p[0] * k, p[1] * l, p[2]]);
      K.form(o, m, { tex: 'hammer', diag: true, lw: 3 }); K.form(q(0.83, 0.84), GREEN, { diag: true, lw: 1.4, tex: 'stone' }); K.line(sp(q(0.7, 0.71)), m[4], 2.8); K.line(sp(q(0.7, 0.71)), m[1], 1.5);
      for (const s of [-1, 1]) for (const t of [-1, 1]) { K.line(`M${s * 3} ${t * 20}Q${s * 16} ${t * 19} ${s * 19} ${t * 5}`, m[4], 2.6); K.line(`M${s * 3} ${t * 20}Q${s * 16} ${t * 19} ${s * 19} ${t * 5}`, m[1], 1.3); for (const [x, y, a] of [[7, 19, 0.5], [13, 16.5, 0.1], [17, 11.5, -0.5]]) K.form([[s * x, t * y, 1], [s * (x + 3 * Math.cos(a) - 1), t * (y - 5)], [s * (x - 3), t * (y - 7), 1], [s * (x - 2.4), t * (y - 2)]], m, { lw: 0.8 }); }
      K.form(ell(0, 0, 11, 11.6), m, { diag: true, tex: 'hammer', lw: 2 }); K.form(star(0, 0, 9, 5, 8), GREEN, { lw: 0.9 }); K.form(poly([[-4.6, 3.6], [3.4, -9.6], [5.4, 4.4]]), m, { lw: 1.5 }); for (const s of [-1, 1]) for (const t of [-1, 1]) K.rivet(s * 26, t * 25.4, 2.1, m);
    },
    murm(K, m) { // скутум: морская синева, рыба-мормир и волны, алые углы
      const o = [[-25, -52, 1], [0, -56], [25, -52, 1], [31, -46, 1], [34, 0], [31, 46, 1], [25, 52, 1], [0, 56], [-25, 52, 1], [-31, 46, 1], [-34, 0], [-31, -46, 1]], f = o.map((p) => [p[0] * 0.84, p[1] * 0.9, p[2]]);
      K.form(o, m, { tex: 'steel', diag: true, lw: 3 }); K.form(f, R.blue, { diag: true, lw: 1.5, tex: 'stone' });
      K.clip(sp(f), () => { for (const s of [-1, 1]) for (const t of [-1, 1]) K.form(poly([[s * 30, t * 52], [s * 5, t * 52], [s * 30, t * 27]]), FIN, { lw: 1.3 }); for (const y of [-27, 25, 33]) { const w = `M-32 ${y}q5.4 -8 10.7 0t10.7 0t10.7 0t10.7 0t10.7 0t10.7 0`; K.line(w, m[4], 4); K.line(w, m[1], 2.2); } });
      K.form([[-25, 1, 1], [-15, -13], [2, -15], [13, -5], [26, -17, 1], [23, 0], [27, 15, 1], [13, 6], [2, 15], [-15, 13]], m, { lw: 2, diag: true, tex: 'steel' }); K.form([[-8, -14, 1], [0, -23, 1], [9, -20, 1], [8, -9, 1]], FIN, { lw: 1.3 });
      for (const x of [-4, 2, 8]) K.cut(`M${x} -11Q${x + 5} 0 ${x} 11`, m, 1.2); K.cut('M-12 -12Q-7 0 -12 12M16 -5L23 -11M16 1L22 1M16 6L23 11', m, 1.3); K.fill(ell(-17.5, -3, 2.3, 2.3), m[4]); K.fill(ell(-17, -3.6, 0.8, 0.8), '#fff');
      for (const [x, y] of [[-28, -44], [28, -44], [0, -52], [-31, -20], [31, -20], [-31, 20], [31, 20], [-28, 44], [28, 44], [0, 52]]) K.rivet(x, y, 1.9, m);
    },
    secutor(K, m) { // высокий щит с покатым верхом: голый металл, ребро, толстый обод
      const o = [[0, -60], [19, -53], [30, -34], [32, 0], [30, 40, 1], [24, 52, 1], [0, 57], [-24, 52, 1], [-30, 40, 1], [-32, 0], [-30, -34], [-19, -53]], f = o.map((p) => [p[0] * 0.8, p[1] * 0.86, p[2]]);
      K.form(o, m, { tex: 'steel', diag: true, lw: 3.4 }); K.form(f, m, { tex: 'hammer', diag: true, lw: 2 }); K.line(sp(o.map((p) => [p[0] * 0.9, p[1] * 0.93, p[2]])), FIN[4], 4); K.line(sp(o.map((p) => [p[0] * 0.9, p[1] * 0.93, p[2]])), FIN[1], 2.2);
      for (const y of [-26, 26]) { K.form(poly([[-26, y - 4], [26, y - 4], [26, y + 4], [-26, y + 4]]), m, { tex: 'steel', lw: 1.6 }); for (const x of [-20, 20]) K.rivet(x, y, 2.2, m); } K.form([[-4.6, -52, 1], [4.6, -52, 1], [5.6, 50, 1], [-5.6, 50, 1]], m, { tex: 'steel', lw: 1.8, diag: true });
      K.form([[0, -17, 1], [10, -9], [12, 0], [10, 9], [0, 17, 1], [-10, 9], [-12, 0], [-10, -9]], m, { lw: 2.2, diag: true, tex: 'steel' }); K.cut('M0 -14L0 14', m, 1.4); K.fill(sp([[2, -10], [7, -5], [7, 3], [3, 5]]), 'rgba(255,255,255,.4)'); K.cut('M-22 8L-9 19M13 -16L22 -8M10 35L20 42', m, 1.3); K.nick(31, 14, 3, m);
    },
  };
  Object.assign(SCH, {
    knight(K) { // треугольный рыцарский щит: чёрное поле, алый клин и расколотая корона, следы ударов
      const m = BLK, o = [[-33, -50, 1], [-16, -47], [0, -53], [16, -47], [33, -50, 1], [35, -22], [31, 10], [18, 38], [0, 57, 1], [-18, 38], [-31, 10], [-35, -22]], q = (k, d) => o.map((p) => [p[0] * k, (p[1] + 2) * k + d, p[2]]);
      K.form(o, m, { tex: 'steel', diag: true, lw: 3.2 }); K.form(q(0.84, -2), ['#5a5a6e', '#2a2a3a', '#14131f', '#4a3f78', '#07070d'], { diag: true, lw: 1.6, tex: 'stone' });
      K.clip(sp(q(0.84, -2)), () => { K.form(poly([[-40, -22], [0, 14], [40, -22], [40, -4], [0, 34], [-40, -4]]), CRIM, { lw: 1.6, tex: 'cloth' }); });
      const g = R.steel; K.form(poly([[-17, -12], [-20, -35], [-10, -24], [-5, -39], [0, -27], [2, -20], [-2, -12]]), g, { lw: 1.6 }); K.form(poly([[3, -11], [6, -20], [4, -28], [9, -38], [12, -23], [21, -33], [18, -10]]), g, { lw: 1.6 }); for (const [x, y] of [[-12, -16.4], [-5, -16.4], [11, -15.4]]) K.gem(x, y, 1.5, 1.5, ['#ffc0b0', '#e0243c', '#4a0818']);
      K.line(sp(q(0.93, -1)), m[0], 1.1); K.cut('M-24 6L-9 24M14 -44L27 -30M8 40L16 28', m, 1.6); K.nick(33, 2, 3.4, m); for (const [x, y] of [[-28, -44], [28, -44], [-31, -16], [31, -16], [-24, 20], [24, 20], [0, 50]]) K.rivet(x, y, 2, m);
    },
    wolf(K) { // круглый северный щит: крашеные доски, белый волк вокруг железного умбона
      const w = ['#8fb0cf', '#3d5f86', '#1f3354', '#5a4c9c', '#0f1a30']; K.form(ell(0, 0, 48, 50), R.iron, { tex: 'hammer', diag: true, lw: 3 }); K.form(ell(0, 0, 43, 45), w, { tex: null, diag: true, lw: 1.6 }); K.clip(ell(0, 0, 43, 45), () => { for (const x of [-30, -15, 0, 15, 30]) { K.line(`M${x} -46V46`, w[4], 2); K.line(`M${x + 1.4} -46V46`, w[0], 0.7); } for (let i = 0; i < 46; i++) { const x = K.rr(-44, 44), y = K.rr(-44, 30); K.line(`M${x} ${y}l${K.rr(-1, 1)} ${K.rr(5, 16)}`, 'rgba(15,26,48,.4)', 0.8); } });
      const p = R.bone; K.form([[-6, -14], [-20, -13], [-31, -3], [-33, 13], [-26, 27], [-10, 36], [10, 36], [26, 26], [33, 10, 1], [23, 19], [10, 25], [-6, 24], [-16, 15], [-18, 4], [-8, -4]], p, { lw: 1.6 }); K.form([[-12, -14, 1], [-9, -27], [-12, -39, 1], [-1, -32], [5, -40, 1], [9, -30], [22, -25], [35, -19, 1], [32, -12], [20, -10, 1], [28, -5, 1], [14, -5], [4, -9], [-6, -6]], p, { lw: 1.7 }); K.fill(poly([[10, -25], [17, -22], [10, -21]]), '#b3221a'); K.cut('M20 -14L33 -16M-24 8l6 2M-22 18l6 -1M-8 28l1 -5M8 30l-1 -5M22 24l-3 -4', p, 1.4);
      K.form(ell(-1, 5, 13, 13), R.iron, { tex: 'hammer', diag: true, lw: 2.2 }); K.glint(3, 0, 6); K.cut('M-11 5a10 10 0 0 0 20 0', R.iron, 1.2); for (let i = 0; i < 12; i++) K.rivet(Math.cos(i * PI / 6 + 0.2) * 45.4, Math.sin(i * PI / 6 + 0.2) * 47.4, 1.9, R.iron); K.cut('M28 -32L18 -42M-38 -8L-26 -16', w, 1.8); K.nick(-20, 47, 3.6, R.iron);
    },
    scorpion(K) { // малый щит: чёрный хитин лепестками, песочный скорпион
      K.form(star(0, 0, 39, 31, 10, 0.31), SANDY, { tex: 'hammer', diag: true, lw: 2.8 }); K.form(ell(0, 0, 29, 30), BLK, { tex: 'steel', diag: true, lw: 1.8 }); for (let i = 0; i < 10; i++) { const a = i * PI / 5; K.line(`M${n2(Math.cos(a) * 12)} ${n2(Math.sin(a) * 12)}L${n2(Math.cos(a) * 28)} ${n2(Math.sin(a) * 29)}`, BLK[4], 1.8); }
      const d = 'M-4 -8Q-17 -9 -17 -20Q-12 -26 -6 -22M4 -8Q17 -9 17 -20Q12 -26 6 -22M-4 -2L-16 -4L-21 3M-4 3L-15 5L-19 13M4 -2L16 -4L21 3M4 3L15 5L19 13M0 8Q0 25 12 23Q20 19 14 12L8 13'; K.line(d, SANDY[4], 6); K.line(d, SANDY[1], 3.4); K.line(d, SANDY[0], 1); K.form([[0, -13], [7, -8], [6, 4], [0, 12], [-6, 4], [-7, -8]], SANDY, { tex: 'hammer', lw: 1.8 }); K.cut('M-6 -4h12M-5 1h10M-4 6h8', SANDY, 1.1); K.gem(-2.8, -8.4, 1.3, 1.3, ['#f0ffb0', '#8fd04a', '#2f5a1a']); K.gem(2.8, -8.4, 1.3, 1.3, ['#f0ffb0', '#8fd04a', '#2f5a1a']); for (let i = 0; i < 10; i++) K.rivet(Math.cos(i * PI / 5 + 0.31) * 33, Math.sin(i * PI / 5 + 0.31) * 33, 1.8, BLK);
    },
    sea(K) { // створка гребешка: веер рёбер, бронза в патине, жемчужина у замка
      const m = R.sea, o = [[-14, 47, 1], [-24, 40, 1], [-20, 32]]; for (let i = 0; i <= 12; i++) { const a = PI + 0.12 - i * 0 + i * (PI - 0.24) / 12, r = i % 2 ? 47 : 42; o.push([n2(Math.cos(a) * r), n2(Math.sin(a) * r * 1.08 - 2)]); } o.push([20, 32], [24, 40, 1], [14, 47, 1]); K.form(o, m, { tex: 'hammer', diag: true, lw: 3 });
      K.clip(sp(o), () => { for (let i = 0; i < 12; i++) { const a = PI + 0.24 + i * (PI - 0.48) / 11, x = n2(Math.cos(a) * 50), y = n2(Math.sin(a) * 54); K.line(`M${n2(Math.cos(a) * 6)} 38Q${n2(x * 0.7)} ${n2(y * 0.2 + 12)} ${x} ${y}`, m[4], 3); K.line(`M${n2(Math.cos(a) * 6 + 2)} 38Q${n2(x * 0.7 + 2)} ${n2(y * 0.2 + 12)} ${x + 2} ${y}`, m[0], 1.3); } for (const r of [22, 36]) K.line(`M${-r} ${28 - r * 0.6}Q0 ${28 - r * 2.1} ${r} ${28 - r * 0.6}`, 'rgba(226,150,90,.75)', 3); });
      K.form([[-22, 34, 1], [0, 28], [22, 34, 1], [15, 46, 1], [-15, 46, 1]], R.bronze, { tex: 'hammer', lw: 1.9 }); K.gem(0, 37, 6, 6, ['#ffffff', '#f6e6ea', '#b79ab0']); K.rivet(-13, 39, 1.8, R.bronze); K.rivet(13, 39, 1.8, R.bronze); for (const d of ['M-34 20q-7 4 -5 14M-37 27l-8 2', 'M35 18q8 5 5 15M39 26l7 3']) { K.line(d, '#4a1420', 5); K.line(d, '#ea6a4e', 2.8); } K.cut('M10 -34L18 -18L12 -8', m, 1.8);
    },
    praetor(K) { // большой пурпурный скутум: золотой орёл, венок и молнии
      const m = R.gold, o = [[-34, -57, 1], [0, -62], [34, -57, 1], [40, -50, 1], [43, 0], [40, 50, 1], [34, 57, 1], [0, 62], [-34, 57, 1], [-40, 50, 1], [-43, 0], [-40, -50, 1]], q = (a, b) => o.map((p) => [p[0] * a, p[1] * b, p[2]]); K.form(o, m, { tex: 'hammer', diag: true, lw: 3 }); K.form(q(0.86, 0.9), VIOLC, { diag: true, lw: 1.6, tex: 'cloth' }); K.line(sp(q(0.78, 0.83)), m[4], 2.8); K.line(sp(q(0.78, 0.83)), m[1], 1.5);
      for (const s of [-1, 1]) for (const t of [-1, 1]) K.form(poly([[s * 6, t * 28], [s * 17, t * 36], [s * 13, t * 39], [s * 29, t * 48], [s * 20, t * 38], [s * 24, t * 35], [s * 9, t * 26]]), m, { lw: 1.1 }); for (const s of [-1, 1]) { K.form([[s * 4, -8, 1], [s * 13, -22], [s * 31, -29, 1], [s * 30, -18, 1], [s * 34, -12, 1], [s * 29, -5, 1], [s * 31, 3, 1], [s * 23, 6, 1], [s * 21, 14, 1], [s * 5, 11, 1]], m, { lw: 1.8, tex: 'hammer' }); K.cut(`M${s * 9} -7L${s * 28} -22M${s * 9} -1L${s * 30} -9M${s * 9} 4L${s * 27} 1M${s * 8} 8L${s * 20} 9`, m, 1.2); }
      K.form([[-8, -11], [0, -16], [8, -11], [9, 6], [5, 17], [10, 29, 1], [0, 25], [-10, 29, 1], [-5, 17], [-9, 6]], m, { lw: 1.8 }); K.form([[-6, -14], [-4, -25], [4, -26], [14, -18, 1], [5, -14], [3, -9], [-3, -9]], m, { lw: 1.6 }); K.fill(ell(3.6, -19.6, 1.5, 1.5), m[4]); K.gem(0, 3, 5, 5.8, VIOL); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = PI / 2 + s * (0.3 + i * 0.3); K.form(ell(n2(Math.cos(a) * 21), n2(20 + Math.sin(a) * 18), 3.6, 2), m, { lw: 0.8 }); } for (const [x, y] of [[-37, -48], [37, -48], [0, -57.6], [-40, 0], [40, 0], [-37, 48], [37, 48], [0, 57.6]]) K.rivet(x, y, 2.1, m); K.glint(28, -44, 9);
    },
    sun(K) { // солнечный диск: лучи по кругу, белая эмаль, лик
      const m = R.gold, w = ['#ffffff', '#f3e8d0', '#b8a078', '#c4744a', '#5a3a1c']; K.form(star(0, 0, 53, 38, 16, 0.196), m, { tex: 'hammer', diag: true, lw: 2.8 }); K.form(ell(0, 0, 39, 39), m, { tex: 'hammer', diag: true, lw: 2 }); K.form(ell(0, 0, 33.4, 33.4), w, { diag: true, lw: 1.6 }); for (let i = 0; i < 24; i++) { const a = i * PI / 12; K.line(`M${n2(Math.cos(a) * 25)} ${n2(Math.sin(a) * 25)}L${n2(Math.cos(a) * 31)} ${n2(Math.sin(a) * 31)}`, i % 2 ? '#2f7fa8' : '#d8452a', 2.4); } K.form(star(0, 0, 25, 16, 12), m, { lw: 1.6, tex: 'hammer' }); K.form(ell(0, 0, 16.4, 16.4), m, { lw: 1.7, tex: 'hammer', diag: true });
      K.line('M-10 -4Q-6 -8 -2.6 -4M2.6 -4Q6 -8 10 -4', m[4], 1.9); for (const x of [-6, 6]) K.fill(ell(x, -2.4, 2.4, 1.4), m[4]); K.cut('M0 -4L-1.6 4H2', m, 1.3); K.line('M-6 8Q0 12 6 8', m[4], 1.8); for (let i = 0; i < 8; i++) K.rivet(Math.cos(i * PI / 4) * 36.2, Math.sin(i * PI / 4) * 36.2, 1.7, R.red); K.glint(14, -20, 8);
    },
  });
  for (const s in SCH) for (let t = 1; t <= 7; t++) shields[s + ':' + t] = (K) => SCH[s](K, TIER[t]);
  // Щиты второй брони (G.WEAR), ключ «wear:ключ»
  const SHELLG = ['#d8c987', '#8a7a3e', '#454524', '#5c5a6a', '#1c1b10'], OCHRE = ['#f6d489', '#c98f35', '#7a4a1c', '#80586a', '#2f1a10'], IVORY = ['#ffffff', '#ece0c6', '#a8967a', '#92749a', '#3a2a2a'];
  const WEARS = {
    wicker(K) { // ивовая плетёнка: прутья, лыковая кайма, кожаная заплата
      const o = [[-25, -45, 1], [0, -48], [25, -45, 1], [29, -38], [30, 0], [29, 38], [25, 45, 1], [0, 48], [-25, 45, 1], [-29, 38], [-30, 0], [-29, -38]], w = ['#e6c07a', '#b3843f', '#6a4522', '#6b5478', '#2a1810']; K.form(o, w, { lw: 2.8, diag: true });
      K.clip(sp(o), () => { K.fill('M-40 -60H40V60H-40Z', '#3a2416'); for (let r = 0, y = -48; y < 50; y += 6.4, r++) for (let x = -36 + (r % 2) * 9; x < 40; x += 18) K.form([[x - 8.6, y - 1], [x, y - 3.4], [x + 8.6, y - 1], [x + 8.6, y + 2], [x, y + 3.6], [x - 8.6, y + 2]], (r + (x > 0 ? 1 : 0)) % 5 ? w : R.pale, { lw: 0.9 }); });
      K.line(sp(o), w[4], 8); K.line(sp(o), w[1], 5); const e = [...Array(44)].map((_, i) => i / 44 * TAU); for (const a of e) { const x = Math.max(-28, Math.min(28, Math.cos(a) * 42)), y = Math.max(-46, Math.min(46, Math.sin(a) * 60)); K.line(`M${n2(x * 0.92)} ${n2(y * 0.95)}L${n2(x * 1.06)} ${n2(y * 1.02 + 2)}`, w[2], 1.4); }
      K.form([[-13, -14, 1], [12, -15, 1], [14, 13, 1], [-12, 15, 1]], R.leather, { lw: 1.6, diag: true }); K.line('M-10 -11L9 -12L11 10L-9 12Z', R.rag[0], 1); K.ball(0, 0, 6, R.wood); K.line('M20 -46L33 -54M22 -43L35 -45', w[4], 3.4); K.line('M20 -46L33 -54M22 -43L35 -45', w[0], 1.6);
    },
    hatch(K) { // дверца звериной клетки: доски, кованые полосы, решётка и обрывок цепи
      const o = poly([[-29, -47], [29, -48], [30, 47], [-28, 48]]); K.form(o, R.wood, { lw: 3 }); K.clip(o, (c) => { [-24, -12, 0, 12, 24].forEach((x, i) => { c.save(); c.translate(x, 0); c.rotate(PI / 2); K.form(poly([[-54, -6.2], [54, -6], [54, 6], [-54, 6.2]]), i % 2 ? R.pale : R.wood, { tex: 'wood', lw: 1 }); c.restore(); }); });
      K.form(poly([[-15, -36], [15, -36], [15, -12], [-15, -12]]), R.dark, { lw: 2, tex: 'rust' }); K.fill(poly([[-11, -32], [11, -32], [11, -16], [-11, -16]]), '#140c14'); for (const x of [-7, 0, 7]) { K.line(`M${x} -33V-15`, R.dark[4], 4.4); K.line(`M${x} -33V-15`, R.rust[0], 2); }
      for (const y of [2, 32]) { K.form([[-30, y - 5, 1], [18, y - 4.4, 1], [26, y - 8], [28, y, 1], [26, y + 8], [18, y + 4.4, 1], [-30, y + 5, 1]], R.dark, { lw: 1.7, tex: 'rust' }); for (const x of [-23, -9, 5, 17]) K.rivet(x, y, 1.9, R.rust); }
      K.line('M-20 -44L-6 -39M9 12L16 24M-19 13L-8 25M-16 12L-5 24M-13 11L-3 22', R.wood[4], 1.7); for (let i = 0; i < 4; i++) { const x = 31 + (i % 2) * 2, y = 14 + i * 6.6; K.line(ell(x, y, i % 2 ? 2 : 3.6, 4.4), R.dark[4], 4); K.line(ell(x, y, i % 2 ? 2 : 3.6, 4.4), R.iron[1], 2); }
    },
    turtle(K) { // панцирь черепахи: щитки, выемка у шеи, ремни
      const m = SHELLG, o = [[-9, -47, 1], [0, -43], [9, -47, 1], [22, -39], [31, -22], [35, 2], [31, 26], [20, 42], [6, 47], [0, 53, 1], [-6, 47], [-20, 42], [-31, 26], [-35, 2], [-31, -22], [-22, -39]]; K.form(o, m, { lw: 3, diag: true, tex: 'stone' }); const P5 = [[0, -29, 9], [0, -11, 10.6], [0, 9, 10.6], [0, 28, 9]];
      K.clip(sp(o), () => { for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; K.line(`M${n2(Math.cos(a) * 26)} ${n2(Math.sin(a) * 37)}L${n2(Math.cos(a) * 40)} ${n2(Math.sin(a) * 56)}`, m[4], 1.7); } }); const sc = (pts) => { K.form(poly(pts.map((p) => p.map(n2))), m, { lw: 1.5, diag: true }); const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length; for (const k of [0.72, 0.46]) K.line(poly(pts.map((p) => [n2(cx + (p[0] - cx) * k), n2(cy + (p[1] - cy) * k)])), k > 0.6 ? 'rgba(28,27,16,.55)' : 'rgba(240,226,160,.6)', 1.1); };
      for (const s of [-1, 1]) for (const [y0, y1, xa, xb] of [[-36, -17, 18, 24], [-17, 3, 25, 28], [3, 21, 28, 25], [21, 38, 24, 16]]) sc([[s * 9, y0 + 3], [s * xa, y0 + 1], [s * xb, y1 - 1], [s * 10, y1 - 1], [s * 13, (y0 + y1) / 2 + 1]]); for (const [x, y, r] of P5) sc([[x - r * 0.62, y - r], [x + r * 0.62, y - r], [x + r * 1.18, y], [x + r * 0.62, y + r], [x - r * 0.62, y + r], [x - r * 1.18, y]]);
      for (const y of [-19, 19]) { K.line(`M-33 ${y}Q0 ${y + 7} 33 ${y}`, R.leather[4], 6); K.line(`M-33 ${y}Q0 ${y + 7} 33 ${y}`, R.leather[1], 3.6); } for (const [x, y] of [[-24, -17], [24, -17], [-24, 21], [24, 21], [0, -15.6], [0, 22.6]]) K.rivet(x, y, 2.2, R.bronze); K.cut('M14 -34L22 -24L20 -16', m, 1.6);
    },
    pelta(K) { // пелта: полумесяц, рога вверх, алая кожа и бронзовая кайма
      const m = R.bronze, o = [[-40, -40, 1], [-28, -30], [-17, -14], [-7, -7], [0, -15, 1], [7, -7], [17, -14], [28, -30], [40, -40, 1], [45, -14], [38, 14], [21, 33], [0, 40], [-21, 33], [-38, 14], [-45, -14]], f = [[-37, -28, 1], [-26, -15], [-14, -2], [0, 2], [14, -2], [26, -15], [37, -28, 1], [38, -10], [32, 11], [18, 26], [0, 32], [-18, 26], [-32, 11], [-38, -10]]; K.form(o, m, { tex: 'hammer', diag: true, lw: 3 }); K.form(f, R.red, { tex: 'stone', diag: true, lw: 1.5 });
      const p = R.bone; for (const s of [-1, 1]) { K.line(`M${s * 34} -18Q${s * 30} 2 ${s * 15} 14`, OCHRE[4], 4); K.line(`M${s * 34} -18Q${s * 30} 2 ${s * 15} 14`, OCHRE[0], 2); for (const [x, y] of [[32, -10], [28, 0], [22, 8]]) K.form(ell(s * x, y, 3.2, 3.2), OCHRE, { lw: 1 }); } K.form(ell(0, 15, 10.6, 10.6), m, { tex: 'hammer', diag: true, lw: 1.9 }); K.form(star(0, 15, 8.4, 3.6, 8), p, { lw: 1 }); K.rivet(0, 15, 2.4, m);
      for (const [x, y] of [[-41, -14], [41, -14], [-35, 14], [35, 14], [-19, 31], [19, 31], [0, 36.4]]) K.rivet(x, y, 2, m); for (const [x, c1] of [[-6, '#e8dcc4'], [0, '#2c5a96'], [6, '#e8dcc4']]) K.form([[x - 2, 38, 1], [x + 2, 38, 1], [x + 4, 52], [x, 60, 1], [x - 3, 52]], x ? R.bone : R.blue, { lw: 1.1 });
    },
    thureos(K) { // высокий овал кельтов: веретено умбона, охра и чёрный трискель
      const m = R.iron, o = ell(0, 0, 32, 58), W1 = ['#5a4a52', '#2c2030', '#171019', '#4a3f78', '#0b0710']; K.form(o, m, { tex: 'hammer', diag: true, lw: 3 }); K.form(ell(0, 0, 27.4, 53), OCHRE, { diag: true, lw: 1.5, tex: 'wood' });
      for (const t of [-1, 1]) for (let i = 0; i < 3; i++) { const a = -PI / 2 + i * TAU / 3 + (t > 0 ? PI : 0), x = Math.cos(a), y = Math.sin(a), px = -y, py = x, C = [0, t * 31], q = (u, v) => `${n2(C[0] + x * u + px * v)} ${n2(C[1] + y * u + py * v)}`; const d = `M${q(0, 0)}C${q(5, 8)} ${q(15, 7)} ${q(15, 0)}C${q(15, -5)} ${q(8, -5)} ${q(8.6, 0.4)}`; K.line(d, W1[2], 5); K.line(d, '#7d2a22', 1.6); }
      for (const s of [-1, 1]) { K.line(`M${s * 25} -20Q${s * 13} 0 ${s * 25} 20`, W1[2], 4.4); K.line(`M${s * 25} -20Q${s * 13} 0 ${s * 25} 20`, '#7d2a22', 1.4); }
      K.form([[-2.6, -54, 1], [2.6, -54, 1], [4, -18], [11, 0], [4, 18], [2.6, 54, 1], [-2.6, 54, 1], [-4, 18], [-11, 0], [-4, -18]], m, { lw: 2, tex: 'steel', diag: true }); K.form([[-24, -5, 1], [-9, -7], [9, -7], [24, -5, 1], [24, 5, 1], [9, 7], [-9, 7], [-24, 5, 1]], m, { lw: 1.9, tex: 'steel', diag: true }); K.form([[0, -15], [8, 0], [0, 15], [-8, 0]], m, { lw: 1.7, diag: true, tex: 'hammer' }); K.glint(3, -5, 6); for (const [x, y] of [[-19, 0], [19, 0], [0, -46], [0, 46]]) K.rivet(x, y, 2, R.bronze); ring(12, (a) => K.rivet(n2(Math.cos(a + 0.26) * 29.6), n2(Math.sin(a + 0.26) * 55.4), 1.6, m)); K.cut('M12 -44L20 -30M-20 34L-13 44', OCHRE, 1.6);
    },
    mirror(K) { // зеркальный щит Персея: в полировке небо, песок и трибуны, кайма из змей
      const s1 = R.steel, g = R.gold; K.form(ell(0, 0, 46, 46), s1, { tex: 'steel', diag: true, lw: 3 }); K.form(ell(0, 0, 41, 41), g, { tex: 'hammer', diag: true, lw: 1.6 }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = a + 0.36; K.line(`M${n2(Math.cos(a) * 37)} ${n2(Math.sin(a) * 37)}Q${n2(Math.cos(a + 0.13) * 42)} ${n2(Math.sin(a + 0.13) * 42)} ${n2(Math.cos(a + 0.24) * 37)} ${n2(Math.sin(a + 0.24) * 37)}T${n2(Math.cos(b) * 39)} ${n2(Math.sin(b) * 39)}`, g[4], 2); K.fill(ell(n2(Math.cos(b) * 39), n2(Math.sin(b) * 39), 2, 2), g[0]); }
      const d = ell(0, 0, 33, 33); K.form(d, s1, { lw: 2 }); K.clip(d, (c) => { const q = c.createLinearGradient(0, -33, 0, 33); q.addColorStop(0, '#5f8fc4'); q.addColorStop(0.42, '#e6f4ff'); q.addColorStop(0.5, '#fffaf0'); q.addColorStop(0.52, '#a87f52'); q.addColorStop(0.72, '#e6c48c'); q.addColorStop(1, '#8a6a58'); c.fillStyle = q; c.fillRect(-40, -40, 80, 80); K.line('M-34 0Q0 -8 34 0L34 4Q0 -3 -34 4Z', 'rgba(90,60,60,.75)', 3); for (let x = -30; x < 32; x += 6) K.line(`M${x} ${n2(1 - 5 * (1 - (x / 34) ** 2))}v4`, 'rgba(60,36,44,.8)', 2);
        K.fill(sp([[-11, 36, 1], [-12, 18], [-8, 9], [-3, 6], [3, 6], [8, 9], [12, 18], [11, 36, 1]]), 'rgba(58,36,52,.55)'); K.fill(ell(0, -1, 5.4, 6.6), 'rgba(58,36,52,.6)'); K.line('M-6 -6Q0 -14 6 -6', 'rgba(150,30,40,.65)', 3); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill(new Path2D('M-34 -4L-6 -40L8 -40L-34 14Z')); c.fillStyle = 'rgba(255,255,255,.35)'; c.fill(new Path2D('M-30 24L22 -40L27 -36L-24 30Z')); }); K.line(d, g[4], 3.4); K.line(d, g[1], 1.8); K.glint(17, -20, 13); for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; K.gem(n2(Math.cos(a) * 43.4), n2(Math.sin(a) * 43.4), 2.6, 2.6, ['#d0f0ff', '#2f7fd8', '#14204f']); }
    },
    ancile(K) { // священный щит Марса: восьмёрка, золото и багрец, молния посередине
      const m = R.gold, o = [[0, -60], [22, -55], [35, -38], [33, -19], [21, -5], [19, 0], [21, 5], [33, 19], [35, 38], [22, 55], [0, 60], [-22, 55], [-35, 38], [-33, 19], [-21, 5], [-19, 0], [-21, -5], [-33, -19], [-35, -38], [-22, -55]]; K.form(o, m, { tex: 'hammer', diag: true, lw: 3.2 }); K.form(o.map((p) => [p[0] * 0.8, p[1] * 0.87]), R.red, { tex: 'stone', diag: true, lw: 1.6 }); K.line(sp(o.map((p) => [p[0] * 0.9, p[1] * 0.935])), m[4], 1.4);
      for (const t of [-1, 1]) { K.form(ell(0, t * 31, 17, 17), m, { tex: 'hammer', diag: true, lw: 1.8 }); K.form(ell(0, t * 31, 12.4, 12.4), R.red, { lw: 1.2, diag: true }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; K.line(`M${n2(Math.cos(a) * 13.6)} ${n2(t * 31 + Math.sin(a) * 13.6)}L${n2(Math.cos(a) * 16)} ${n2(t * 31 + Math.sin(a) * 16)}`, m[4], 1.2); } }
      K.form(star(0, -31, 11, 5, 8), m, { lw: 1.3 }); K.form(star(0, 31, 11, 5, 8), m, { lw: 1.3 }); for (const y of [-31, 31]) K.gem(0, y, 3, 3, ['#ffc0b0', '#e0243c', '#5a0a20']);
      K.form(poly([[-4, -24], [6, -17], [1, -9], [9, -4], [2, 6], [8, 12], [-3, 23], [-1, 12], [-8, 6], [-1, -4], [-7, -10], [-1, -16]]), IVORY, { lw: 1.7 }); for (const [x, y] of [[-31, -38], [31, -38], [-31, 38], [31, 38], [0, -56], [0, 56]]) K.gem(x, y, 3, 3, ['#ffc0b0', '#e0243c', '#5a0a20']); for (const s of [-1, 1]) for (const t of [-1, 1]) K.rivet(s * 26, t * 17, 1.9, m); K.glint(20, -46, 10);
    },
    gates(K) { // створки подземного царства: чёрная бронза, цепь крест-накрест, в щели огонь
      const m = ['#8f84ac', '#3a3350', '#191226', '#7a1838', '#0b0710'], g = ['#ffe6a8', '#bd8a34', '#5f3a14', '#7a1838', '#241008'], o = [[0, -61, 1], [17, -55], [30, -42], [36, -26, 1], [37, 48, 1], [31, 57, 1], [-31, 57, 1], [-37, 48, 1], [-36, -26, 1], [-30, -42], [-17, -55]]; K.form(o, g, { tex: 'hammer', diag: true, lw: 3.2 });
      const h = (s) => [[s * 1.8, -53, 1], [s * 15, -47], [s * 25, -36], [s * 31, -23, 1], [s * 31.6, 51, 1], [s * 1.8, 51, 1]]; K.fill('M-3 -54H3V52H-3Z', '#ff5a1f'); for (const s of [-1, 1]) { K.form(h(s), m, { tex: 'hammer', diag: true, lw: 1.7 }); for (const [y0, y1] of [[-24, -2], [4, 24], [30, 46]]) { K.form(poly([[s * 7, y0], [s * 26, y0], [s * 26, y1], [s * 7, y1]]), m, { lw: 1.3, tex: 'steel' }); } K.form([[s * 7, -30, 1], [s * 7, -44, 1], [s * 16, -40], [s * 24, -30, 1]], m, { lw: 1.2 });
        for (const y of [-13, 38]) K.form(star(s * 16.5, y, 6.4, 3, 6), g, { lw: 1 }); K.line(ell(s * 12, 17, 4.4, 5), g[4], 5); K.line(ell(s * 12, 17, 4.4, 5), g[1], 2.6); K.fill(ell(s * 12, 11.4, 2.6, 2.6), g[0]); }
      for (const [x0, y0, x1, y1] of [[-32, -20, 32, 28], [32, -20, -32, 28]]) for (let i = 0; i <= 11; i++) { const x = n2(x0 + (x1 - x0) * i / 11), y = n2(y0 + (y1 - y0) * i / 11); K.line(ell(x, y, i % 2 ? 2 : 3.8, i % 2 ? 2 : 3.2), '#0b0710', 4.6); K.line(ell(x, y, i % 2 ? 2 : 3.8, i % 2 ? 2 : 3.2), '#a8a2bc', 1.9); }
      K.form([[-8, -5, 1], [-9, 2], [-6, 9], [-5, 14, 1], [5, 14, 1], [6, 9], [9, 2], [8, -5, 1], [0, -9]], R.bone, { lw: 1.9 }); for (const x of [-3.8, 3.8]) { K.fill(ell(x, 2, 2.6, 2.8), '#140810'); K.fill(ell(x, 2.2, 1.2, 1.3), '#ff7a2a'); } K.line('M-2.6 10V14M0 10V14M2.6 10V14', R.bone[4], 1.1); K.fill(poly([[0, 5], [1.4, 8], [-1.4, 8]]), '#140810');
      K.crack('M0 -51V-10', 1.5); K.crack('M0 16V50', 1.5); for (const [x, y] of [[-34, -20], [34, -20], [-34, 14], [34, 14], [-34, 50], [34, 50], [0, -57]]) K.rivet(x, y, 1.9, g);
    },
  };
  for (const k in WEARS) shields['wear:' + k] = WEARS[k];
  const LIT = { 'wear:ancile': '#ffc83a', 'wear:gates': '#ff5a1f' }; // мягкое сияние вокруг поздних щитов
  const shCache = new Map();
  const iris = () => iris.cv || (iris.cv = layer(120, 120, (c) => { c.translate(60, 60); const g = c.createRadialGradient(0, 0, 8, 0, 0, 56); g.addColorStop(0, '#fff2a0'); g.addColorStop(0.45, '#ff9a2a'); g.addColorStop(0.8, '#c22018'); g.addColorStop(1, '#3a0614'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 56, 0, 7); c.fill(); const r = seeded(77); for (let i = 0; i < 64; i++) { const a = i / 64 * TAU + r() * 0.06; c.strokeStyle = i % 2 ? 'rgba(255,235,140,.55)' : 'rgba(90,8,20,.55)'; c.lineWidth = 1 + r() * 2; c.beginPath(); c.moveTo(Math.cos(a) * 16, Math.sin(a) * 16); c.lineTo(Math.cos(a + 0.05) * (34 + r() * 20), Math.sin(a + 0.05) * (34 + r() * 20)); c.stroke(); } }));
  function bigEye(c, t) {
    const b = FR(t / 4300), bl = b > 0.955 ? Math.abs((b - 0.9775) / 0.0225) : 1, sac = Math.floor(t / 1100), mv = Math.min(1, FR(t / 1100) * 7), ease = mv * mv * (3 - 2 * mv);
    const at = (i) => [(hs(i) - 0.5) * 17, (hs(i + 50) - 0.5) * 9], p0 = at(sac), p1 = at(sac + 1), x = p0[0] + (p1[0] - p0[0]) * ease, y = p0[1] + (p1[1] - p0[1]) * ease, h = 1.36 * 17 * bl;
    c.save(); c.beginPath(); c.moveTo(-26, 0); c.quadraticCurveTo(0, -h, 26, 0); c.quadraticCurveTo(0, h, -26, 0); c.closePath(); c.fillStyle = '#f2c98a'; c.fill();
    if (bl > 0.08) { c.clip(); c.strokeStyle = 'rgba(179,18,46,.7)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-26, 0); c.lineTo(-17, -3); c.lineTo(-13, 0); c.moveTo(-20, 3); c.lineTo(-14, 5); c.moveTo(26, 0); c.lineTo(17, 3); c.lineTo(14, 1); c.moveTo(21, -3); c.lineTo(15, -5); c.stroke();
      c.drawImage(iris(), x - 11.5, y - 11.5, 23, 23); const pw = 2.2 + Math.sin(t / 370) * 0.7 + (1 - mv) * 1.2; c.fillStyle = '#0b0408'; c.beginPath(); c.ellipse(x, y, pw, 9.4, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.92)'; c.beginPath(); c.ellipse(x + 4, y - 4.6, 2.3, 1.7, 0.5, 0, 7); c.fill();
      c.strokeStyle = 'rgba(30,4,20,.45)'; c.lineWidth = 6; c.beginPath(); c.moveTo(-26, -1); c.quadraticCurveTo(0, -h - 1, 26, -1); c.stroke(); }
    c.restore();
  }
  function shieldSprite(t, k) {
    const id = t + '@' + k; let s = shCache.get(id); if (s) return s;
    const cv = layer(SB * 2 * k, SB * 2 * k, (c) => { c.scale(k, k); c.translate(SB, SB); shields[t](kit(c, 311 + (t * 57 || String(t).charCodeAt(0)))); c.globalCompositeOperation = 'source-atop'; const r = seeded((t * 91 || 455) + 3); for (let i = 0; i < 700; i++) { c.fillStyle = i % 2 ? 'rgba(255,240,210,.13)' : 'rgba(35,18,50,.18)'; c.fillRect(-SB + r() * SB * 2, -SB + r() * SB * 2, 0.5 + r() * 1.5, 0.4 + r() * 0.8); }
      const g = c.createLinearGradient(34, -46, -34, 46); g.addColorStop(0, 'rgba(255,226,173,.22)'); g.addColorStop(0.5, 'rgba(42,27,61,0)'); g.addColorStop(1, 'rgba(42,27,61,.42)'); c.fillStyle = g; c.fillRect(-SB, -SB, SB * 2, SB * 2); });
    let halo = null; if (t >= 6 || LIT[t]) halo = layer(SB * 3, SB * 3, (h) => { h.shadowColor = LIT[t] || (t === 7 ? '#ff5a1f' : '#ffc83a'); h.shadowOffsetX = 2000; h.shadowBlur = 20; for (let i = 0; i < 2; i++) h.drawImage(cv, SB / 2 - 2000, SB / 2, SB * 2, SB * 2); });
    s = { cv, halo }; shCache.set(id, s); return s;
  }
  G.drawShield = (c, t, time = 0) => {
    if (!shields[t]) return; const s = shieldSprite(t, level(c)); c.save();
    if (s.halo) { const a = c.globalAlpha; c.globalAlpha = a * (t === 7 ? 0.7 + 0.25 * Math.sin(time / 260) : 0.38 + 0.1 * Math.sin(time / 500)); c.drawImage(s.halo, -SB * 1.5, -SB * 1.5, SB * 3, SB * 3); c.globalAlpha = a; }
    c.imageSmoothingQuality = 'high'; c.drawImage(s.cv, -SB, -SB, SB * 2, SB * 2); if (t === 7) bigEye(c, time); c.restore();
  };

  // ---------- Иконки: предмет вписан в карточку по реальному силуэту ----------
  const chained = new Map();
  function chainIcon(cv, w) { // цепь висит, поэтому силуэт снимаем с готового рисунка
    const S = 640, id = w.v + (w.el || ''); let o = chained.get(id);
    if (!o) {
      const t = layer(S, S, (c) => { c.translate(130, 390); c.scale(1.7, 1.7); c.rotate(-0.75); G.drawWeapon(c, Object.assign({}, w), 0); }), s = layer(S / 4, S / 4, (c) => c.drawImage(t, 0, 0, S / 4, S / 4)), d = s.getContext('2d').getImageData(0, 0, S / 4, S / 4).data; let a = S, b = S, e = 0, f = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 40) { const x = (i >> 2) % (S / 4) * 4, y = ((i >> 2) / (S / 4) | 0) * 4; a = Math.min(a, x); e = Math.max(e, x + 4); b = Math.min(b, y); f = Math.max(f, y + 4); }
      chained.set(id, o = { t, a, b, w: e - a, h: f - b });
    }
    const c = cv.getContext('2d'), k = Math.min((cv.width - 24) / o.w, (cv.height - 24) / o.h); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.save(); c.shadowColor = 'rgba(42,27,61,.55)'; c.shadowBlur = 7; c.shadowOffsetX = -4; c.shadowOffsetY = 6; c.imageSmoothingQuality = 'high'; c.drawImage(o.t, o.a, o.b, o.w, o.h, (cv.width - o.w * k) / 2, (cv.height - o.h * k) / 2, o.w * k, o.h * k); c.restore();
  }
  G.iconWeapon = (cv, w) => {
    if (!cv.dataset.hd) { cv.dataset.hd = '1'; const cw = cv.width, ch = cv.height; cv.style.width = cw + 'px'; cv.style.height = ch + 'px'; cv.width = cw * 2; cv.height = ch * 2; } // двойная плотность для чётких экранов
    if ((TR[w.tr || w.v] || 0).chain) return chainIcon(cv, w);
    const c = cv.getContext('2d'), W0 = cv.width, H0 = cv.height, pad = 14, pr = sprite(w.type, w.tier, null, LV[2], w.tr || w.v).pr.all; let best = null;
    for (let a = 0.3; a < 0.95; a += 0.05) { const cs = Math.cos(-a), sn = Math.sin(-a); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of pr) for (const y of [p[1], p[2]]) { const X = p[0] * cs - y * sn, Y = p[0] * sn + y * cs; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } const s = Math.min((W0 - pad * 2) / (x1 - x0), (H0 - pad * 2) / (y1 - y0)); if (!best || s > best.s) best = { s, a, x: (x0 + x1) / 2, y: (y0 + y1) / 2 }; }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W0, H0); c.save(); c.translate(W0 / 2, H0 / 2); c.scale(best.s, best.s); c.translate(-best.x, -best.y); c.rotate(-best.a);
    c.shadowColor = 'rgba(42,27,61,.55)'; c.shadowBlur = 7; c.shadowOffsetX = -4; c.shadowOffsetY = 6; c.imageSmoothingQuality = 'high'; const s = sprite(w.type, w.tier, w.el || null, LV[2], w.tr || w.v); c.drawImage(s.cv, ...s.BOX); c.shadowColor = 'transparent'; if (s.def.live) s.def.live(c, 0); c.restore();
  };
})(globalThis.G);

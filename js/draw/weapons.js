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
  const BOX = [-76, -62, 296, 132], LV = [1.5, 2.5, 4], cache = new Map(); // BOX: x, y, ширина, высота
  const base1 = {}; // профиль силуэта по предмету
  function profile(cv, k, hot) { // верхний и нижний края силуэта рабочей части
    const s = document.createElement('canvas'); s.width = BOX[2]; s.height = BOX[3]; const sc = s.getContext('2d', { willReadFrequently: true }); sc.drawImage(cv, 0, 0, BOX[2], BOX[3]); const d = sc.getImageData(0, 0, BOX[2], BOX[3]).data, pts = [];
    for (let x = 0; x < BOX[2]; x++) { let a = -1, b = -1; for (let y = 0; y < BOX[3]; y++) if (d[(y * BOX[2] + x) * 4 + 3] > 120) { if (a < 0) a = y; b = y; } if (a >= 0) pts.push([x + BOX[0], a + BOX[1], b + BOX[1]]); }
    return { all: pts, hot: pts.filter((p) => p[0] >= hot) };
  }
  function coat(c, K, el, pr, hot) { // стихия, въевшаяся в металл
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
    const def = tr ? TR[tr] : W[type][tier], seed = 97 + tier * 131 + type.length * 977 + type.charCodeAt(0) * 31, K0 = (c) => { c.scale(k, k); c.translate(-BOX[0], -BOX[1]); };
    const cv = layer(BOX[2] * k, BOX[3] * k, (c) => { K0(c); def.draw(kit(c, seed)); });
    const key = tr + type + tier, pr = base1[key] || (base1[key] = profile(cv, k, def.hot)), c = cv.getContext('2d');
    // общая зернистость, чтобы не было «пластика»
    c.save(); c.globalCompositeOperation = 'source-atop'; const r = seeded(seed + 5); for (let i = 0; i < 900; i++) { c.fillStyle = i % 2 ? 'rgba(255,240,210,.13)' : 'rgba(35,18,50,.17)'; c.fillRect(BOX[0] + r() * BOX[2], BOX[1] + r() * BOX[3], 0.5 + r() * 1.6, 0.4 + r() * 0.7); } c.restore();
    if (el) coat(c, kit(c, seed + 9), el, pr.hot, def.hot);
    const gl = el || def.halo; let halo = null;
    if (gl) { const q = 1; halo = layer(BOX[2] * q, BOX[3] * q, (h) => { h.shadowColor = ELS[gl][gl === 'sun' ? 2 : 1]; h.shadowOffsetX = 2000; for (const b of [6, 14]) { h.shadowBlur = b; h.drawImage(cv, -2000, 0, BOX[2] * q, BOX[3] * q); } h.shadowColor = 'transparent'; h.globalCompositeOperation = 'destination-in'; const g = h.createLinearGradient((def.hot - 26 - BOX[0]) * q, 0, (def.hot + 8 - BOX[0]) * q, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); h.fillStyle = g; h.fillRect(0, 0, BOX[2] * q, BOX[3] * q); }); }
    const X = pr.all.map((p) => p[0]), crop = (m) => { const x0 = Math.max(BOX[0], Math.floor(Math.min(...X) - m)), y0 = Math.max(BOX[1], Math.floor(Math.min(...pr.all.map((p) => p[1])) - m)), x1 = Math.min(BOX[0] + BOX[2], Math.ceil(Math.max(...X) + m)), y1 = Math.min(BOX[1] + BOX[3], Math.ceil(Math.max(...pr.all.map((p) => p[2])) + m)); return [x0, y0, x1 - x0, y1 - y0]; };
    s = { cv, halo, gl, pr, def, k, box: crop(el ? 16 : 3), hbox: crop(24) }; s.hbox[2] += s.hbox[0]; s.hbox[0] = Math.max(s.hbox[0], def.hot - 26); s.hbox[2] -= s.hbox[0]; cache.set(id, s); return s;
  }
  // рисуем только занятую часть спрайта: пустые поля тоже стоят заливки
  const blit = (c, cv, k, b) => c.drawImage(cv, (b[0] - BOX[0]) * k, (b[1] - BOX[1]) * k, b[2] * k, b[3] * k, b[0], b[1], b[2], b[3]);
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

  G.drawWeapon = (c, w, time = 0) => {
    const C = (TR[w.tr || w.v] || 0).chain, el = C ? null : w.el || null, s = sprite(w.type, w.tier, el, level(c), w.tr || w.v), u = el ? upOf(c) : null; // у цепа стихия горит на боевой части
    c.save();
    if (s.halo) { const a = c.globalAlpha; c.globalAlpha = a * (0.62 + 0.24 * Math.sin(time / 210) + 0.08 * Math.sin(time / 67)); blit(c, s.halo, 1, s.hbox); c.globalAlpha = a; }
    if (el) elBack(c, el, s.pr.hot, time, u);
    c.imageSmoothingQuality = s.k > 3 ? 'high' : 'medium'; blit(c, s.cv, s.k, s.box);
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
  for (const s in SCH) for (let t = 1; t <= 7; t++) shields[s + ':' + t] = (K) => SCH[s](K, TIER[t]);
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
    let halo = null; if (t >= 6) halo = layer(SB * 3, SB * 3, (h) => { h.shadowColor = t === 7 ? '#ff5a1f' : '#ffc83a'; h.shadowOffsetX = 2000; h.shadowBlur = 20; for (let i = 0; i < 2; i++) h.drawImage(cv, SB / 2 - 2000, SB / 2, SB * 2, SB * 2); });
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
    c.shadowColor = 'rgba(42,27,61,.55)'; c.shadowBlur = 7; c.shadowOffsetX = -4; c.shadowOffsetY = 6; c.imageSmoothingQuality = 'high'; const s = sprite(w.type, w.tier, w.el || null, LV[2], w.tr || w.v); c.drawImage(s.cv, BOX[0], BOX[1], BOX[2], BOX[3]); c.shadowColor = 'transparent'; if (s.def.live) s.def.live(c, 0); c.restore();
  };
})(globalThis.G);

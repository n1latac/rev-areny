// Общие примитивы рисования. Подключается первым, остальные модули берут их из G.D.
(function (G) {
  const INK = '#22130f', PI = Math.PI;
  const shade = (hex, k) => {
    const n = parseInt(hex.slice(1), 16), f = (v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  G.lerp = lerp;

  // ---------- Примитивы ----------
  function shape(c, fill, lw = 3.5) { c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = lw * 2; c.stroke(); c.fillStyle = fill; c.fill(); }
  function capsule(c, a, r1, b, r2) {
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
    c.moveTo(a[0] + Math.cos(t + PI / 2) * r1, a[1] + Math.sin(t + PI / 2) * r1);
    c.arc(a[0], a[1], r1, t + PI / 2, t + PI * 1.5);
    c.arc(b[0], b[1], r2, t - PI / 2, t + PI / 2);
    c.closePath();
  }
  function limb(c, pts, rs, col) {
    c.beginPath(); for (let i = 0; i < pts.length - 1; i++) capsule(c, pts[i], rs[i], pts[i + 1], rs[i + 1]);
    c.strokeStyle = INK; c.lineWidth = 7; c.lineJoin = 'round'; c.stroke();
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], t = Math.atan2(b[1] - a[1], b[0] - a[0]), r = Math.max(rs[i], rs[i + 1]);
      const nx = Math.cos(t + PI / 2) * r, ny = Math.sin(t + PI / 2) * r, g = c.createLinearGradient(a[0] - nx, a[1] - ny, a[0] + nx, a[1] + ny);
      g.addColorStop(0, shade(col, 0.22)); g.addColorStop(0.45, col); g.addColorStop(1, shade(col, -0.34));
      c.beginPath(); capsule(c, a, rs[i], b, rs[i + 1]); c.fillStyle = g; c.fill();
    }
  }
  const metal = (c, m, x0, y0, x1, y1) => { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, m[1]); g.addColorStop(0.4, m[0]); g.addColorStop(1, m[2]); return g; };
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const rad = (c, x, y, r, col) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); return g; };

  const layer = (w, h, fn) => { const k = document.createElement('canvas'); k.width = w; k.height = h; fn(k.getContext('2d')); return k; };
  const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
  G.W = 1280; G.H = 720; G.GROUND = 520;
  G.cellX = (p) => 140 + p * 100;
  G.D = { INK, PI, shade, lerp, shape, capsule, limb, metal, mix, rad, layer, seeded };
})(globalThis.G);

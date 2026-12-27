// Позы и проигрыватель анимаций (Rig).
(function (G) {
  const { PI, lerp } = G.D;
  // ---------- Позы ----------
  // Углы: 0 вниз, + вперёд, PI/2 горизонтально вперёд, PI вверх.
  // ln наклон корпуса, hd голова, na/ne/nw ближняя рука (плечо, локоть, оружие), fa/fe дальняя рука,
  // nl/nk fl/fk ноги (бедро, сгиб колена), rot поворот тела, y высота,
  // hx сдвиг веса вперёд, tw скрутка плеч (− замах, + удар), gn/gf прижать стопу к земле (0..1), op раскрытая дальняя ладонь
  const P0 = { ln: 0.09, hd: -0.02, na: -0.42, ne: 1.42, nw: 0.92, fa: 0.5, fe: 1.15, nl: -0.4, nk: 0.32, fl: 0.52, fk: 0.4, rot: 0, y: 0, hx: 0, tw: 0, gn: 1, gf: 1, op: 0.2 };
  const P = (o) => Object.assign({}, P0, o);
  G.POSES = {
    idle: P0,
    wind: P({ ln: -0.24, hd: 0.14, na: 2.75, ne: 0.95, nw: 0.75, nl: -0.62, nk: 0.62, fl: 0.6, fk: 0.35, fa: 1.25, fe: 0.7, hx: -14, tw: -0.8, op: 0.8 }),
    chop: P({ ln: 0.46, hd: -0.12, na: 0.95, ne: 0.12, nw: 0.42, nl: -0.92, nk: 0.18, fl: 0.92, fk: 0.86, fa: -0.55, fe: 0.7, hx: 20, tw: 1 }),
    windBig: P({ ln: -0.44, hd: 0.24, na: 3.05, ne: 1.25, nw: 0.75, nl: -0.75, nk: 0.95, fl: 0.72, fk: 0.4, fa: 1.75, fe: 0.45, hx: -24, tw: -1, op: 1 }),
    slam: P({ ln: 0.72, hd: -0.26, na: 0.62, ne: 0.06, nw: 0.45, nl: -1.1, nk: 0.3, fl: 1.18, fk: 1.32, fa: -0.95, fe: 0.5, hx: 30, tw: 1 }),
    windThrust: P({ ln: -0.16, hd: 0.1, na: -1.05, ne: 2.05, nw: 0.5, nl: -0.6, nk: 0.62, fl: 0.55, fk: 0.3, fa: 1.2, fe: 0.45, hx: -14, tw: -0.9, op: 0.7 }),
    thrust: P({ ln: 0.4, hd: -0.18, na: 1.36, ne: 0.1, nw: 0.12, nl: -0.98, nk: 0.08, fl: 0.95, fk: 0.9, fa: -0.6, fe: 0.6, hx: 26, tw: 1 }),
    windKick: P({ ln: -0.18, hd: 0.12, nl: 1.35, nk: 1.95, fl: 0.08, fk: 0.22, na: -0.7, ne: 1.5, fa: 0.9, hx: -6, tw: -0.3, gn: 0 }),
    kick: P({ ln: -0.5, hd: 0.32, nl: 1.62, nk: 0.06, fl: -0.22, fk: 0.16, fa: 1.15, fe: 0.8, na: -1.0, ne: 1.0, hx: 14, tw: 0.5, gn: 0, op: 0.8 }),
    guard: P({ ln: 0.02, hd: 0.14, na: 0.35, ne: 2.05, nw: 0.75, fa: 1.05, fe: 0.95, nl: -0.62, nk: 0.72, fl: 0.78, fk: 0.86, hx: -4, tw: -0.35 }),
    hit: P({ ln: -0.46, hd: -0.42, na: -0.85, ne: 0.75, nw: 0.9, fa: -0.15, fe: 0.8, nl: -0.75, nk: 0.55, fl: 0.32, fk: 0.5, hx: -18, tw: -0.6, op: 0.9 }),
    taunt: P({ ln: -0.16, hd: -0.12, na: 2.55, ne: 0.42, nw: 0.3, fa: 1.5, fe: 0.75, nl: -0.42, nk: 0.2, fl: 0.5, fk: 0.3, tw: -0.2, op: 1 }),
    cast: P({ ln: 0.28, hd: -0.1, fa: 1.62, fe: 0.06, na: -0.95, ne: 1.05, nl: -0.82, nk: 0.15, fl: 0.82, fk: 0.7, hx: 14, tw: -0.9, op: 1 }),
    castUp: P({ ln: -0.2, hd: -0.22, fa: 2.75, fe: 0.35, na: -0.6, ne: 1.2, nl: -0.5, nk: 0.4, hx: -8, op: 1 }),
    rest: P({ ln: 0.56, hd: 0.2, na: 0.15, ne: 0.35, nw: 0.15, fa: 0.55, fe: 0.35, nl: -0.42, nk: 0.62, fl: 0.82, fk: 1.0, hx: -4, op: 0 }),
    drink: P({ ln: -0.2, hd: -0.45, fa: 1.55, fe: 2.0, na: -0.3, ne: 0.7, nw: 0.6, op: 0 }),
    jump: P({ ln: 0.34, hd: -0.18, na: 2.75, ne: 0.85, nw: 0.7, nl: -0.85, nk: 1.25, fl: 1.35, fk: 1.55, fa: 0.9, fe: 0.4, y: -92, hx: 6, tw: -0.7, gn: 0, gf: 0, op: 1 }),
    win: P({ ln: -0.14, hd: -0.24, na: 2.95, ne: 0.12, nw: 0.12, fa: 2.7, fe: 0.35, nl: -0.4, nk: 0.12, fl: 0.4, fk: 0.12, op: 0.1 }),
    ko: P({ rot: -PI / 2, ln: -0.04, na: 2.95, ne: 0.14, nw: 0.02, fa: 2.75, fe: 0.75, nl: 0.02, nk: 0.1, fl: 0.85, fk: 1.55, hd: -0.12, gn: 0, gf: 0, op: 0.7 }),
    stun: P({ ln: 0.2, hd: 0.42, na: 0.12, ne: 0.2, nw: 0.25, fa: 0.25, fe: 0.2, nl: -0.3, nk: 0.5, fl: 0.4, fk: 0.62, hx: -4, op: 0.5 }),
  };
  // Хват большого оружия (G.ARMS, big: 1), Rig ведёт эти поля вместе с остальными:
  // gx, gy ближний кулак от таза, ga угол оружия на экране (0 вперёд, −PI/2 вверх), g2 дальняя рука на рукояти (1) или свободна (0).
  // Углы подобраны так, чтобы у края арены оружие оставалось в кадре и не проходило перед лицом
  const BIG = {
    idle: [40, -32, -1.16], wind: [44, -72, -1.74], chop: [62, -38, 0.1], windBig: [46, -86, -1.72], slam: [56, -22, 0.4], windThrust: [-18, -32, -0.12], thrust: [52, -38, -0.05],
    windKick: [22, -42, -1.14], kick: [4, -42, -1.4], guard: [46, -40, -0.98], hit: [18, -36, -1.3], taunt: [-22, -30, -1.95, 0], cast: [-20, -28, -1.95, 0], castUp: [-24, -30, -1.95, 0],
    rest: [36, -26, 0.56], drink: [-22, -30, -1.95, 0], jump: [-28, -66, -1.95], win: [-22, -30, -1.95, 0], ko: [-16, -44, 1.5, 0], stun: [30, -26, 0.5],
  };
  for (const k in BIG) { const [gx, gy, ga, g2 = 1] = BIG[k]; Object.assign(G.POSES[k], { gx, gy, ga, g2 }); }
  // Проводка: если та же поза стоит в очереди второй раз, тело не замирает, а доигрывает инерцию
  const FOLLOW = {
    chop: { ln: 0.12, na: -0.42, nw: -0.35, fa: -0.25, hx: 5, ga: 0.3, gy: 14 }, slam: { ln: 0.08, na: -0.12, nw: -0.12, fa: -0.2, fk: 0.14, hx: 5, ga: 0.08, gy: 6 }, thrust: { ln: 0.05, na: 0.05, hx: 6, gx: 5 },
    kick: { ln: 0.06, nl: -0.16, nk: 0.35 }, hit: { ln: 0.2, hd: 0.34, na: 0.3, hx: 6 }, cast: { ln: -0.05, fa: 0.12, hx: 4 }, taunt: { na: 0.3, fa: 0.28, ln: -0.06, hd: -0.12 },
    rest: { ln: 0.07, hd: 0.08 }, drink: { hd: -0.12, ln: -0.06, fa: 0.15 }, jump: { na: 0.35, nl: -0.25, fl: 0.2 }, stun: { ln: 0.08, hd: -0.3, hx: 7 },
  };
  // Характер движения в позу
  const back = (k) => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2), out = (k) => 1 - Math.pow(1 - k, 3), inn = (k) => k * k * (0.35 + 0.65 * k), io = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  const fall = (k) => (k < 0.72 ? Math.pow(k / 0.72, 2.2) : 1 - Math.sin(((k - 0.72) / 0.28) * PI) * 0.055);
  const EASE = { wind: out, windBig: out, windThrust: out, windKick: out, castUp: out, chop: inn, slam: inn, thrust: inn, kick: inn, cast: back, hit: out, taunt: back, ko: fall, guard: back };

  class Rig {
    constructor() { this.p = Object.assign({}, P0); this.q = []; this.t = 0; this.base = 'idle'; this.walk = 0; this.v = {}; this.last = null; this.breath = 0; }
    // keys: [[длительность мс, поза], ...]
    play(keys, base) { this.q = keys.slice(); this.t = 0; this.from = Object.assign({}, this.p); this.v = {}; this.last = null; this.base = base || 'idle'; }
    update(dt, time) {
      if (this.q.length) {
        const [d, name] = this.q[0], hold = this.last === name, to = G.POSES[name], f = hold && FOLLOW[name]; this.t += dt;
        const k = Math.min(1, this.t / d), e = (hold ? out : EASE[name] || io)(k), old = this.p.na;
        for (const i in to) this.p[i] = lerp(this.from[i], to[i] + ((f && f[i]) || 0), e);
        // ноги и таз начинают раньше руки: удар идёт от земли
        if (!hold && (name === 'chop' || name === 'slam' || name === 'thrust')) for (const i of ['hx', 'fl', 'fk', 'nl', 'nk', 'tw', 'ln']) this.p[i] = lerp(this.from[i], to[i], Math.min(1, out(Math.min(1, k * 1.15))));
        this.v = { na: (this.p.na - old) / Math.max(1, dt) };
        if (k >= 1) { this.q.shift(); this.t = 0; this.last = name; this.from = Object.assign({}, this.p); }
      } else {
        // пружина к базовой позе: лёгкий перелёт вместо резкой остановки
        const to = G.POSES[this.base], still = this.base === 'ko'; let left = Math.min(dt, 60);
        while (left > 0) {
          const h = Math.min(8, left); left -= h;
          for (const i in to) {
            const soft = i === 'gn' || i === 'gf' || i === 'rot' || i === 'y' || i === 'op', w = soft || still ? 0.014 : i === 'nw' || i === 'fe' || i === 'hd' ? 0.0125 : 0.0155, z = soft || still ? 1 : 0.68;
            const v = (this.v[i] || 0) + (w * w * (to[i] - this.p[i]) - 2 * z * w * (this.v[i] || 0)) * h; this.v[i] = v; this.p[i] += v * h;
          }
        }
        this.p.gn = Math.max(0, Math.min(1, this.p.gn)); this.p.gf = Math.max(0, Math.min(1, this.p.gf));
      }
      const tired = this.base === 'stun' || this.last === 'rest'; this.breath = this.base === 'ko' ? 0 : Math.sin(time / (tired ? 260 : 460)) * (tired ? 1.6 : 1);
    }
  }
  G.Rig = Rig;
})(globalThis.G);

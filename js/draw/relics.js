// Реликвии: каждая нарисована предметом в квадрате от −50 до 50. Крупно на выборе награды и в лудусе, мелко на поясе героя.
(function (G) {
  const { PI, layer } = G.D, { R, ELS, sp, poly, ell, star, kit } = G.D.art, TAU = PI * 2, n2 = (v) => Math.round(v * 100) / 100;
  const ring = (n, fn, a0 = 0) => { for (let i = 0; i < n; i++) fn(a0 + i / n * TAU, i); };
  const turn = (K, x, y, a, fn, s = 1) => { K.c.save(); K.c.translate(x, y); K.c.rotate(a); K.c.scale(s, s); fn(); K.c.restore(); };
  const HIDE = ['#e0a066', '#a4642f', '#5a3020', '#6a4262', '#28130f'], FIRE = ['#fff0a0', '#ff9a2a', '#c4281a', '#8a1a3a', '#3a0c14'], SKY = ['#eaf6ff', '#5b9be8', '#2747a0', '#6a4cb0', '#12153a'], FLESH = ['#ff8a72', '#c22a30', '#650f26', '#7a2a5a', '#2c0714'], PAPER = ['#fff4d2', '#e6cb90', '#a57c48', '#93749a', '#3a2418'];
  // Перо вдоль +x: стержень, опахало с разрывами
  const feather = (K, l, w, r) => { K.form([[0, 0, 1], [l * 0.2, -w * 0.8], [l * 0.6, -w], [l, -w * 0.15, 1], [l * 0.72, w * 0.75], [l * 0.62, w * 0.45, 1], [l * 0.5, w * 0.85], [l * 0.2, w * 0.6]], r, { lw: 1.5 }); K.line(`M-${n2(l * 0.12)} 0Q${n2(l * 0.5)} ${n2(-w * 0.15)} ${n2(l * 0.92)} ${n2(-w * 0.1)}`, r[0], 1.5); for (let i = 1; i < 6; i++) { const x = l * i / 7; K.line(`M${n2(x)} 0L${n2(x + l * 0.11)} ${n2(-w * 0.7)}M${n2(x)} 0L${n2(x + l * 0.1)} ${n2(w * 0.55)}`, r[2], 0.8); } };
  const cord = (K, d, w = 3.4) => { K.line(d, R.leather[4], w + 2.6); K.line(d, R.leather[1], w); K.line(d, R.leather[0], w * 0.3); };
  const ART = {
    vamp(K) { // клык в серебре с крыльями нетопыря
      cord(K, 'M-18 -25C-26 -52 26 -52 18 -25');
      for (const s of [-1, 1]) { K.c.save(); K.c.scale(s, 1); K.form([[4, -22, 1], [22, -36], [44, -30, 1], [38, -18, 1], [40, -4, 1], [28, -9, 1], [20, 2, 1], [12, -7, 1]], R.dark, { lw: 1.9 }); K.cut('M8 -19Q24 -26 42 -29M10 -16Q26 -14 38 -6M9 -12Q16 -8 20 0', R.dark, 1.1); K.c.restore(); }
      K.form([[-12, -20, 1], [12, -20, 1], [14, 2], [8, 26], [-5, 46, 1], [-3, 24], [-10, 4]], R.bone, { lw: 2.4 }); K.line('M-5 -8Q-2 14 1 26M4 -10Q7 8 6 18', R.bone[2], 1.1);
      K.clip(sp([[-12, -20, 1], [12, -20, 1], [14, 2], [8, 26], [-5, 46, 1], [-3, 24], [-10, 4]]), () => K.fill('M-20 50L-20 32Q-8 26 -4 33Q2 22 16 28L16 50Z', 'rgba(178,18,36,.9)'));
      K.form([[-15, -29, 1], [15, -29, 1], [14, -15], [6, -19], [0, -11], [-6, -19], [-14, -15]], R.steel, { lw: 2 }); K.gem(0, -22, 4.4, 4, ['#ff9a8a', '#d01830', '#5a0818']); K.fill('M-5 48q-4 7 0 8q4 -1 0 -8', '#b01226');
    },
    thorns(K) { // пряжка, ощетинившаяся иглами
      ring(16, (a, i) => turn(K, Math.cos(a) * 24, Math.sin(a) * 24, a + (i % 2 ? 0.12 : -0.08), () => K.form(poly([[-2, -5], [i % 2 ? 24 : 19, 0], [-2, 5]]), i % 2 ? R.iron : R.dark, { lw: 1.6 })));
      K.form(ell(0, 0, 29, 29), R.bronze, { tex: 'hammer', lw: 2.4, diag: true }); K.form(ell(0, 0, 17, 17), R.leather, { diag: true }); ring(8, (a) => K.rivet(Math.cos(a) * 23, Math.sin(a) * 23, 2, R.gold), 0.2);
      turn(K, 0, 0, -0.5, () => { K.form([[-27, -3.4, 1], [22, -3, 1], [32, 0, 1], [22, 3, 1], [-27, 3.4, 1]], R.steel, { lw: 1.7 }); K.band(-29, 7, 6, R.gold); });
    },
    boot(K) { // тяжёлый сапог, подбитый подковой
      K.form([[-20, -42, 1], [10, -44, 1], [12, -12], [18, 4], [38, 10], [44, 24], [42, 31, 1], [-24, 31, 1], [-22, 6], [-18, -12]], R.leather, { lw: 2.6, diag: true, inner: () => { K.fill('M-24 34L-24 10Q-14 16 -10 34Z', 'rgba(40,18,24,.45)'); K.line('M14 2Q4 8 -6 6M20 6Q14 14 2 16', R.leather[4], 1.4); } });
      for (const y of [-30, -14, 2]) { K.form(`M-22 ${y - 4}Q-4 ${y + 1} 14 ${y - 5}L15 ${y + 2}Q-4 ${y + 8} -23 ${y + 3}Z`, HIDE, { lw: 1.3 }); K.rivet(7, y + 0.5, 2.6, R.gold); }
      K.form([[-24, -47], [-4, -50], [13, -49], [14, -40], [-4, -37], [-23, -39]], R.bone, { lw: 2, tex: 'cloth' });
      K.form('M-27 30L45 30Q48 41 36 41L30 41L30 36L-12 36L-12 42L-24 42Q-31 40 -27 30Z', R.iron, { lw: 2, tex: 'steel' }); for (const x of [-18, 0, 16, 37]) K.rivet(x, 33.4, 1.6, R.steel);
    },
    idol(K) { // золотая маска актёра на лентах
      for (const s of [-1, 1]) K.form([[s * 24, -20], [s * 40, -8], [s * 37, 12], [s * 46, 40, 1], [s * 36, 34, 1], [s * 32, 42, 1], [s * 28, 10]], R.red, { lw: 1.8, tex: 'cloth' });
      K.form([[-28, -36], [0, -45], [28, -36], [32, -8], [24, 22], [0, 44], [-24, 22], [-32, -8]], R.gold, { lw: 2.6, diag: true });
      ring(9, (a, i) => K.ball(Math.cos(a) * 30, -20 + Math.sin(a) * 22, 6.4, i % 2 ? R.gold : R.bronze, { lw: 1.4 }), PI * 1.06);
      K.form([[-27, -26], [0, -33], [27, -26], [29, -4], [22, 20], [0, 40], [-22, 20], [-29, -4]], R.gold, { lw: 1.5, diag: true });
      for (const s of [-1, 1]) { K.fill(`M${s * 5} -5Q${s * 14} -20 ${s * 24} -6Q${s * 14} -10 ${s * 5} -5Z`, R.gold[4]); K.line(`M${s * 4} -14Q${s * 14} -27 ${s * 25} -15`, R.gold[4], 2.6); K.fill(ell(s * 17, 7, 5, 3.6), 'rgba(224,80,40,.5)'); }
      K.form([[-3, -8, 1], [3, -8, 1], [6, 6], [0, 9], [-6, 6]], R.gold, { lw: 1.1 }); K.form('M-19 11Q0 20 19 11Q14 35 0 35Q-14 35 -19 11Z', ['#5a1a1a', '#2c0a12', '#16040a', '#3a0c1a', '#16040a'], { lw: 1.6 }); K.fill('M-15 13.500Q0 21 15 13.500L13.500 19Q0 25 -13.500 19Z', '#fff2cf');
    },
    phoenix(K) { // перо: у основания уголь, на конце живой огонь
      turn(K, -31, 40, -0.93, () => {
        K.form([[0, 0, 1], [20, -9], [52, -19], [84, -14], [104, -4, 1], [90, 4], [82, 2, 1], [70, 17], [62, 9, 1], [44, 18], [36, 8, 1], [18, 10]], FIRE, { lw: 2.4 });
        K.form([[56, -2], [70, -12], [88, -7], [92, 0], [76, 8], [62, 6]], ['#fff8c0', '#ffc83a', '#e2621a', '#b3303a', '#7a1c14'], { lw: 1.2 }); K.gem(75, -1.500, 6, 5, ['#c8fff0', '#1fa8a0', '#0c3a5a']);
        for (let i = 1; i < 8; i++) K.line(`M${i * 9} ${-i * 0.3}l12 ${-6 - i * 0.7}M${i * 9} ${-i * 0.3}l11 ${6 + i * 0.4}`, 'rgba(110,16,22,.65)', 1.1); K.line('M-12 1Q40 -4 100 -4', FIRE[4], 4); K.line('M-12 1Q40 -4 98 -4', '#ffe08a', 1.8); K.grip(-10, 6, 3.4, R.gold, 'wire');
      });
      for (const [x, y, r] of [[24, -40, 3], [38, -18, 2.4], [-2, -34, 2.2], [42, -42, 2], [16, 8, 2]]) { K.glint(x, y, r * 2.6); K.fill(star(x, y, r, r * 0.4, 4), '#ffb02a'); }
    },
    scholar(K) { // свиток с печатью
      turn(K, 0, 0, -0.16, () => {
        K.form([[-25, -30, 1], [25, -30, 1], [24, 0], [26, 30, 1], [-25, 30, 1], [-24, 4]], PAPER, { lw: 2.2, tex: 'cloth' }); for (let i = 0; i < 6; i++) K.line(`M-17 ${-18 + i * 7}q${8 + i % 3 * 3} -2 ${i === 5 ? 18 : 33 - i % 2 * 5} 0`, 'rgba(70,34,24,.75)', 1.6);
        for (const y of [-33, 33]) { K.form(`M-32 ${y - 7}L32 ${y - 7}Q37 ${y} 32 ${y + 7}L-32 ${y + 7}Q-37 ${y} -32 ${y - 7}Z`, PAPER, { lw: 2.1 }); for (const s of [-1, 1]) { K.form(ell(s * 37, y, 5, 5.6), R.wood, { lw: 1.6 }); K.ball(s * 43, y, 3.4, R.gold, { lw: 1.2 }); } K.line(`M-28 ${y + 2}L28 ${y + 2}`, PAPER[2], 1.2); }
        K.form([[8, 16], [16, 34, 1], [11, 32, 1], [8, 44, 1], [0, 18]], R.red, { lw: 1.4 }); K.form([[14, 16], [26, 32, 1], [20, 32, 1], [20, 42, 1], [8, 20]], R.red, { lw: 1.4 }); K.form(star(11, 16, 12, 10, 11), R.red, { lw: 1.9 }); K.cut('M6 16l4 5l7 -10', R.red, 2);
      });
    },
    midas(K) { // золотая рука, касающаяся указательным пальцем: от него расходится блеск
      turn(K, 4, 6, -0.95, () => {
        K.form([[-24, 40, 1], [-23, 14], [-21, -6], [-19, -44], [-12, -50], [-5, -44], [-4, -12], [4, -19], [11, -16], [13, -11], [20, -15], [26, -11], [27, -5], [33, -6], [37, 0], [35, 18], [26, 32], [22, 40, 1]], R.gold, { lw: 2.8, diag: true });
        K.cut('M-4 -12Q-3 2 -6 8M12 -11Q14 2 10 10M27 -5Q28 6 24 13M-19 -24Q-12 -21 -5 -24M-20 -33Q-12 -30 -5 -33', R.gold, 1.5); K.form([[-17, -45], [-12, -48], [-8, -44], [-8, -37], [-16, -37]], ['#fffdf0', '#ffe9a0', '#e0a838', '#c4744a', '#8a4a14'], { lw: 0.9 });
        K.form([[-20, 20], [-12, 8], [6, 4], [20, 8], [21, 16], [8, 19], [-4, 22], [-12, 30]], R.gold, { lw: 1.7, diag: true }); K.form('M-22 -13Q-13 -9 -3 -13L-3 -5Q-13 0 -22 -5Z', R.bronze, { lw: 1.5 }); K.gem(-12.500, -8, 5.2, 4.8, ['#d8ffb0', '#2fa850', '#0c4428']);
        K.form('M-28 33Q0 41 27 33L27 45Q0 52 -28 45Z', R.ebony, { lw: 2 }); for (const x of [-18, -6, 6, 17]) K.rivet(x, 41, 2, R.gold);
      });
      for (const [x, y, s] of [[-42, -30, 8], [-22, -44, 6], [-46, -6, 5]]) K.fill(star(x, y, s, s * 0.2, 4), '#fff3b0');
    },
    iron(K) { // шкура из железных чешуй
      cord(K, 'M-26 -36Q0 -22 26 -36'); const o = [[-22, -36, 1], [-40, -40, 1], [-44, -22], [-32, -12], [-33, 12], [-42, 28, 1], [-28, 38], [-14, 30], [0, 44, 1], [14, 30], [28, 38], [42, 28, 1], [33, 12], [32, -12], [44, -22], [40, -40, 1], [22, -36, 1], [0, -29]]; K.form(o, R.leather, { lw: 2.8 });
      K.clip(sp(o.map((p) => [p[0] * 0.88, p[1] * 0.88, p[2]])), () => { for (let r = 7; r >= 0; r--) for (let i = -5; i <= 5; i++) { const x = i * 11 + (r % 2 ? 5.5 : 0), y = -37 + r * 10; K.form(`M${x - 5.8} ${y - 3}L${x + 5.8} ${y - 3}L${x + 5.4} ${y + 6}Q${x} ${y + 15} ${x - 5.4} ${y + 6}Z`, (i * 7 + r * 5) % 9 === 0 ? R.bronze : (i + r) % 3 ? R.iron : R.steel, { lw: 0.9 }); K.fill(ell(x, y + 1, 1.2, 1.2), R.iron[4]); } });
      for (const s of [-1, 1]) K.rivet(s * 33, -33, 3.4, R.gold);
    },
    wind(K) { // сандалия с крылом
      K.form([[-34, 26], [-16, 22], [10, 24], [36, 26], [44, 31], [38, 38], [0, 40], [-32, 38], [-39, 32]], R.wood, { lw: 2.4, tex: 'wood' }); K.line('M-34 34Q0 38 40 33', R.wood[4], 1.6);
      cord(K, 'M26 27Q24 10 10 12Q2 14 4 26', 4.6); cord(K, 'M-28 26Q-34 0 -24 -12', 4.8); cord(K, 'M12 13Q-8 2 -26 4', 4.8); cord(K, 'M16 16Q0 -14 -24 -12Q-6 -22 -8 -30', 4.4); cord(K, 'M-28 -14Q-30 -26 -22 -34Q-8 -36 -7 -26Q-14 -18 -28 -14', 4);
      K.rivet(11, 13, 3.4, R.gold); const W = ['#ffffff', '#dfe6f4', '#93a4cc', '#8a7ac0', '#2c2a4a'];
      for (const [a, l, w] of [[-0.12, 44, 8], [-0.42, 50, 8.5], [-0.74, 52, 8.5], [-1.06, 48, 8]]) turn(K, -18, 3, a, () => feather(K, l, w, W)); K.form([[-26, 0], [-16, -10], [-2, -7], [0, 3], [-12, 11], [-24, 9]], W, { lw: 1.8 }); K.ball(-17, 2, 5, R.gold, { lw: 1.4 });
    },
    eye(K) { // янтарный глаз в золотых веках, под ним перья
      cord(K, 'M-30 -18C-24 -50 24 -50 30 -18'); for (const [x, a] of [[-15, 1.85], [15, 1.29], [0, 1.57]]) { turn(K, x, 16, a, () => feather(K, x ? 28 : 34, 6.4, x ? HIDE : R.bone)); K.ball(x, 18, 3.6, R.blue, { lw: 1.2 }); }
      K.form([[-44, -4, 1], [-24, -23], [0, -28], [24, -23], [44, -4, 1], [24, 15], [0, 21], [-24, 15]], R.gold, { lw: 2.6 }); const e = sp([[-36, -4, 1], [-18, -16], [0, -19], [18, -16], [36, -4, 1], [18, 8], [0, 12], [-18, 8]]); K.fill(e, '#1c0c12');
      K.clip(e, () => { const g = K.c.createRadialGradient(0, -4, 2, 0, -4, 18); g.addColorStop(0, '#fff0a0'); g.addColorStop(0.45, '#ffb02a'); g.addColorStop(0.85, '#c4541a'); g.addColorStop(1, '#4a1410'); K.fill(ell(0, -4, 17, 17), g); ring(20, (a) => K.line(`M${n2(Math.cos(a) * 8)} ${n2(-4 + Math.sin(a) * 8)}L${n2(Math.cos(a) * 15)} ${n2(-4 + Math.sin(a) * 15)}`, 'rgba(120,40,12,.55)', 1.2)); K.fill(ell(0, -4, 6.4, 8), '#160608'); K.fill(ell(4, -10, 3.6, 2.8), '#fffbe8'); K.fill('M-40 -26L40 -26L40 -14Q0 -22 -40 -10Z', 'rgba(20,6,14,.5)'); });
      for (const s of [-1, 1]) K.gem(s * 36, -4, 3, 3, ['#bff4ff', '#2f8fc0', '#123a68']); K.cut('M-26 -19Q0 -27 26 -19M-24 13Q0 20 24 13', R.gold, 1.2);
    },
    lotus(K) { // синий цветок с золотой сердцевиной
      for (const s of [-1, 1]) K.form([[0, 34], [s * 22, 27], [s * 44, 30, 1], [s * 30, 42], [s * 8, 43]], ['#b8e08a', '#4f8a4a', '#1f4a3a', '#4a4c7a', '#0f241c'], { lw: 1.8 });
      const pet = (a, l, w) => turn(K, 0, 30, a, () => { K.form([[-w * 0.4, 0, 1], [-w, -l * 0.45], [0, -l, 1], [w, -l * 0.45], [w * 0.4, 0, 1]], SKY, { lw: 2 }); K.line(`M0 -4L0 ${n2(-l * 0.82)}M${n2(-w * 0.2)} -6Q${n2(-w * 0.6)} ${n2(-l * 0.4)} ${n2(-w * 0.2)} ${n2(-l * 0.74)}M${n2(w * 0.2)} -6Q${n2(w * 0.6)} ${n2(-l * 0.4)} ${n2(w * 0.2)} ${n2(-l * 0.74)}`, 'rgba(16,24,80,.4)', 1.1); });
      for (const [a, l, w] of [[-0.42, 74, 11], [0.42, 74, 11], [0, 80, 13], [-1.12, 56, 11], [1.12, 56, 11], [-0.76, 64, 12], [0.76, 64, 12]]) pet(a, l, w); K.glint(0, 8, 24); for (let i = -4; i <= 4; i++) { const x = i * 4.4, y = 4 + Math.abs(i) * 2.6; K.line(`M${x * 0.4} 28L${x} ${y}`, R.gold[2], 1.8); K.ball(x, y, 2.8, R.gold, { lw: 0.9 }); }
      for (const [a, l, w] of [[-0.62, 38, 11], [0.62, 38, 11], [0, 32, 13]]) pet(a, l, w);
    },
    mirror(K) { // клинок, отполированный до зеркала
      turn(K, -26, 30, -0.86, () => {
        const b = sp([[8, -9, 1], [50, -12, 1], [80, 0, 1], [50, 12, 1], [8, 9, 1]]); K.form(b, R.steel, { lw: 2.6 });
        K.clip(b, () => { const g = K.c.createLinearGradient(8, -10, 62, 14); g.addColorStop(0, '#dff4ff'); g.addColorStop(0.3, '#6fa8d8'); g.addColorStop(0.5, '#f6fdff'); g.addColorStop(0.62, '#f0c48a'); g.addColorStop(0.8, '#7a4a7a'); g.addColorStop(1, '#cfeaff'); K.fill(b, g); K.fill('M18 -16L28 -16L16 16L6 16Z M44 -16L49 -16L37 16L32 16Z', 'rgba(255,255,255,.75)'); K.line(b, 'rgba(40,30,70,.6)', 3); }); K.edge('M10 -8L50 -11L78 -1', 1.8);
        K.form([[1, -20], [8, -22], [12, -12], [11, 0], [12, 12], [8, 22], [1, 20], [4, 0]], R.gold, { lw: 2 }); K.gem(6.5, 0, 4, 5, ['#e8d0ff', '#8a4cd0', '#2c1258']); K.grip(-15, 4, 5, R.blue, 'wire'); K.ball(-21, 0, 7, R.gold);
      });
      for (const [x, y, s] of [[24, -34, 11], [2, -10, 7]]) K.fill(star(x, y, s, s * 0.14, 4), '#ffffff');
    },
    quiver(K) { // колчан, полный дротиков
      turn(K, 0, 0, 0.3, () => {
        for (const [x, t, r] of [[-11, -44, 0], [10, -46, 1], [-1, -52, 2]]) { K.form(poly([[x - 1.8, t], [x + 1.8, t], [x + 1.8, -8], [x - 1.8, -8]]), R.pale, { lw: 1.5 }); for (const s of [-1, 1]) K.form(poly([[x, t + 1], [x + s * 7, t + 5], [x + s * 7, t + 18], [x, t + 14]]), [R.red, R.blue, R.bone][r], { lw: 1.4 }); }
        K.form([[-20, -20, 1], [20, -20, 1], [16, 20], [12, 44], [0, 48], [-12, 44], [-16, 20]], R.leather, { lw: 2.7, diag: true }); K.form('M-23 -25Q0 -32 23 -25L22 -13Q0 -6 -22 -13Z', R.gold, { lw: 2 }); K.cut('M-18 -18q4.500 -6 9 0t9 0t9 0t9 0', R.gold, 1.4); K.form('M-15 24Q0 30 15 24L13.500 33Q0 39 -13.500 33Z', R.bronze, { lw: 1.6 });
        K.c.save(); K.c.translate(0, 6); K.line(star(0, 0, 11, 4.6, 8), R.gold[4], 3); K.fill(star(0, 0, 11, 4.6, 8), R.gold[1]); K.gem(0, 0, 3.4, 3.4, ['#ffc0a0', '#d8302a', '#5a0c18']); K.c.restore(); cord(K, 'M19 -16Q38 6 14 30', 3.6);
      });
    },
    rage(K) { // сердце в железных обручах, трещины светятся
      K.form([[4, -50, 1], [14, -48, 1], [14, -26], [2, -24]], FLESH, { lw: 2 }); K.form([[-16, -44, 1], [-6, -48, 1], [-2, -26], [-12, -22]], R.blue, { lw: 2 }); K.form([[17, -40, 1], [26, -34, 1], [18, -20], [8, -24]], FLESH, { lw: 1.8 });
      K.form([[-4, -28], [14, -32], [33, -22], [37, 0], [22, 26], [-6, 47], [-26, 26], [-36, 0], [-28, -24]], FLESH, { lw: 2.8, diag: true }); K.line('M-24 -14Q-12 -4 -16 14M28 -12Q18 0 22 14', 'rgba(70,8,30,.55)', 2.4);
      K.crack('M4 -26L-3 -10L8 0L-4 16L2 30L-6 42', 2.6, ELS.fire); K.crack('M8 0L22 6L26 16', 1.8, ELS.fire); K.crack('M-3 -10L-18 -14M-4 16L-18 20', 1.6, ELS.fire);
      K.form('M-37 -9Q0 7 38 -9L38 1Q0 18 -36 1Z', R.iron, { lw: 2.1, tex: 'steel' }); for (const x of [-26, -9, 9, 26]) K.rivet(x, 1.6 - Math.abs(x) * 0.14 + 2, 2.4, R.steel);
    },
  };
  const cache = new Map();
  const baked = (k, px) => { const id = k + px; let s = cache.get(id); if (!s) { s = layer(px, px, (c) => { c.scale(px / 116, px / 116); c.translate(58, 58); ART[k](kit(c, 97 + k.length * 31 + k.charCodeAt(0))); }); cache.set(id, s); } return s; };
  G.RELIC_ART = Object.keys(ART);
  // size: сторона квадрата в единицах холста, центр в (0, 0)
  G.drawRelic = (c, k, size) => { if (!ART[k]) return; const m = c.getTransform(), px = Math.hypot(m.a, m.b) * size, s = baked(k, px > 200 ? 360 : px > 90 ? 200 : 96); c.save(); c.imageSmoothingQuality = 'high'; c.drawImage(s, -size / 2, -size / 2, size, size); c.restore(); };
  G.iconRelic = (cv, k) => { if (!cv.dataset.hd) { cv.dataset.hd = 1; const w = cv.width, h = cv.height; cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = w * 2; cv.height = h * 2; } const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.translate(cv.width / 2, cv.height / 2); c.shadowColor = 'rgba(42,27,61,.5)'; c.shadowBlur = 6; c.shadowOffsetX = -3; c.shadowOffsetY = 5; G.drawRelic(c, k, Math.min(cv.width, cv.height) - 8); };
})(globalThis.G);

// README の図をページの中で組み立てる。どの図も本物のレンダラーの出力を切り貼りしているだけ。
(() => {
  const L = window.lab, FONT = "'DotGothic16', monospace"; L.manual(true);
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#0d0a15'; g.fillRect(0, 0, w, h); return [c, g]; };
  const label = (g, s, x, y, col = '#ffe7c4', size = 18, align = 'left') => { g.font = `${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; const w = g.measureText(s).width, x0 = align === 'center' ? x - w / 2 : x; g.fillStyle = '#0b0812d9'; g.fillRect(x0 - 8, y - size * 0.75, w + 16, size * 1.5); g.fillStyle = col; g.fillText(s, x, y); };
  const DEF = { mode: 2, cover: 0, opacity: 1, compare: false, wipe: false, lights: true, halo: true, smooth: false, smokeAdd: false, auto: false, view: 0, cam: 40, camTo: 40, pan: 0.1, panTo: 0.1 };
  /** 舞台を決まった乱数で最初からやり直す */
  const setup = (stage, S = {}, pre = 60) => { Object.assign(L.S, DEF); L.world.reset(5); L.setStage(stage); Object.assign(L.S, S); L.step(pre); };
  const size = (k) => { L.canvas.width = 640 * k; L.canvas.height = 360 * k; };
  const shot = (k = 2) => { size(k); L.world.shakeXY = [0, 0]; L.draw(); const [c, g] = cv(640 * k, 360 * k); g.drawImage(L.canvas, 0, 0); return c; };
  const at = (stage, spell, t, S, o = {}) => { setup(stage, S); if (spell) L.world.cast(spell, o.to || null, { shield: o.shield }); L.step(t); };

  const F = {
    hero: () => { at('ruins', 'clash', 138); return shot(2); },
    'stage-ruins': () => { at('ruins', 'stream', 88, {}, { shield: true }); return shot(2); },
    'stage-hall': () => { at('hall', 'meteor', 116); return shot(2); },
    'stage-sky': () => { at('sky', 'clash', 120); return shot(2); },
    // 同じ場所・同じ粒子を 3 通りで
    'compare-3': () => { const [c, g] = cv(1280, 1080); [['ruins', 0], ['hall', 0.35], ['sky', 0.6]].forEach(([s, k], i) => { at(s, 'stream', 90, { compare: true, pan: 0.26, panTo: 0.26 }); L.S.cover = k; const im = shot(2); g.drawImage(im, 0, 190, 1280, 350, 0, i * 360 + 5, 1280, 350); ['NORMAL', 'ADDITIVE', `COVER ${k}`].forEach((t, j) => label(g, t, 213 + j * 427, i * 360 + 26, j === 1 ? '#ffcf6b' : '#ffe7c4', 20, 'center')); }); return c; },
    // 色ランプ：何色が「熱く」なれるか
    ramps: () => { const [c, g] = cv(1280, 420), { R, lab } = L, rows = [['#ff0000  (1, 0, 0)', [1, 0, 0]], ['#ff6612  (1, 0.40, 0.07)', [1, 0.4, 0.07]], ['#1a59ff  (0.1, 0.35, 1)', [0.1, 0.35, 1]], ['#8c26ff  (0.55, 0.15, 1)', [0.55, 0.15, 1]]];
      rows.forEach(([t, col], r) => { g.font = `18px ${FONT}`; g.fillStyle = `rgb(${col.map((v) => v * 255)})`; g.fillRect(20, r * 98 + 44, 20, 20); g.fillStyle = '#ffe7c4'; g.textBaseline = 'middle'; g.fillText(t, 50, r * 98 + 55); for (let i = 0; i < 8; i++) { const p = lab.pixel(col, 0.5, i + 1, [0.05, 0.07, 0.11], 1), h = [...p].slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join(''); g.fillStyle = `#${h}`; g.fillRect(330 + i * 117, r * 98 + 20, 112, 58); g.fillStyle = '#cbbfd6'; g.font = `15px ${FONT}`; g.textAlign = 'center'; g.fillText(`×${i + 1}  ${h}`, 386 + i * 117, r * 98 + 92); g.textAlign = 'left'; } }); void R; return c; },
    // 綿毛 1 個 → 炎：粒子を少しずつ増やす
    anatomy: () => { const [c, g] = cv(1280, 330), { R, lab, world } = L; setup('ruins', {}, 70); const B = lab.b.constructor, all = new B(4096), du = new B(16); const P = lab.camp; for (let i = 0; i < 40; i++) lab.campStep(); du.clear(); P.write(all, du, () => [1, 1, 1]); const N = all.n; void world;
      [1, 6, 24, 80, N].forEach((n, i) => { R.labBegin([0.05, 0.07, 0.11]); R.labDraw(all, 1, { off: [42, 84], from: N - n, count: n }); const d = R.labRead(0, 0, 84, 100); lab.blit(g, d, 84, 100, i * 257, 0, 3); g.strokeStyle = '#7fd8ff'; g.lineWidth = 1.5; if (i < 3) for (let k = N - n; k < N; k++) { const x = all.data[k * 12], y = all.data[k * 12 + 1], r = all.data[k * 12 + 2]; g.beginPath(); g.arc((x + 42) * 3 + i * 257, (y + 84) * 3, r * 3, 0, 7); g.stroke(); } label(g, n === 1 ? '1 puff' : `${n} puffs`, i * 257 + 126, 312, '#ffcf6b', 18, 'center'); }); return c; },
    // 爆発の合成順：煙(通常) + 光(加算)
    explosion: () => { const [c, g] = cv(1280, 380); const run = (f) => { at('ruins', 'meteor', 124); f(); return shot(2); }; const w = L.world;
      [['SMOKE + DEBRIS (normal)', () => { w.P.list = w.P.list.filter((p) => p.solid); w.extra = []; }], ['FIRE + SPARKS (additive)', () => { w.P.list = w.P.list.filter((p) => !p.solid); }], ['BOTH', () => {}]].forEach(([t, f], i) => { const im = run(f); g.drawImage(im, 700, 330, 420, 370, i * 430, 5, 420, 370); label(g, t, i * 430 + 210, 26, i === 2 ? '#ffcf6b' : '#ffe7c4', 18, 'center'); }); return c; },
    // 稲妻：太さの違う 3 層
    bolt: () => { const [c, g] = cv(1280, 206), { R, lab } = L; setup('ruins', {}, 20); L.world.cast('bolt', null); L.step(36); const B = lab.b.constructor, b = new B(4096); const bl = L.world.bolts, W = [[9, 0.13], [4.2, 0.34], [1.7, 0.85]];
      [[0], [1], [2], [0, 1, 2]].forEach((ls, i) => { b.clear(); for (const o of bl) for (let k = 0; k < o.pts.length - 1; k++) { const [ax, ay] = o.pts[k], [bx, by] = o.pts[k + 1]; for (const l of ls) b.push((ax + bx) / 2, (ay + by) / 2, Math.hypot(bx - ax, by - ay) / 2 + W[l][0] * o.k * 0.5, W[l][0] * o.k, 0.3, 0.42, 1, W[l][1], Math.atan2(by - ay, bx - ax), 7, 0, 0); }
        R.labBegin([0.03, 0.04, 0.09]); R.labDraw(b, 1, { off: [-270, -226] }); lab.blit(g, R.labRead(0, 0, 157, 80), 157, 80, i * 322, 4, 2); label(g, ['WIDE α.13', 'MIDDLE α.34', 'CORE α.85', 'SUM'][i], i * 322 + 156, 186, i === 3 ? '#ffcf6b' : '#ffe7c4', 18, 'center'); }); return c; },
    // 途中のバッファ
    buffers: () => { const [c, g] = cv(1280, 720); at('ruins', 'stream', 84, {}, { shield: true }); ['COLOR', 'NORMALS', 'LIGHTS', 'GLOW ONLY', 'HALO OFF', 'FINAL'].forEach((t, i) => { L.S.view = i < 4 ? i + 1 : 0; L.S.halo = i !== 4; const im = shot(2); const x = (i % 3) * 427, y = Math.floor(i / 3) * 360; g.imageSmoothingEnabled = true; g.drawImage(im, 160, 60, 760, 640, x, y, 423, 356); label(g, `${i + 1}. ${t}`, x + 16, y + 22, i === 5 ? '#ffcf6b' : '#ffe7c4', 18); }); L.S.view = 0; return c; },
    // 加算は光源ではない
    lights: () => { const [c, g] = cv(1280, 400); [false, true].forEach((on, i) => { at('ruins', 'meteor', 112, { lights: on }); g.drawImage(shot(2), 640, 312, 636, 400, i * 644, 0, 636, 400); label(g, on ? 'ADDITIVE + REAL LIGHTS' : 'ADDITIVE ONLY', i * 644 + 16, 24, on ? '#ffcf6b' : '#ffe7c4', 20); }); return c; },
    // ドット絵の綿毛（3 段）と、なめらかな綿毛
    fluff: () => { const [c, g] = cv(1280, 330), { R, lab } = L, B = lab.b.constructor, b = new B(64); const du = new B(8), camp = new B(4096); lab.camp.write(camp, du, () => [1, 1, 1]);
      [0, 1].forEach((sm) => { b.clear(); b.push(20, 20, 17, 17, 1, 1, 1, 1, 0, 0, 0.3, 0); R.labBegin([0.05, 0.07, 0.11]); R.labDraw(b, 1, { smooth: sm }); lab.blit(g, R.labRead(0, 0, 40, 40), 40, 40, sm * 644, 5, 7.9); R.labBegin([0.05, 0.07, 0.11]); R.labDraw(camp, 1, { smooth: sm, off: [38, 84] }); lab.blit(g, R.labRead(0, 0, 78, 100), 78, 100, sm * 644 + 330, 5, 3.16); label(g, sm ? 'SMOOTH  α = (1 - d²)²' : 'PIXEL  α = 1 / 0.56 / 0.22', sm * 644 + 16, 24, '#ffcf6b', 18); }); return c; },
    void: () => { const [c, g] = cv(1280, 380); const cap = (f) => { at('ruins', 'void', 108); f(); return shot(2); }; [['NO BLACK CORE', () => { L.world.core = []; }], ['CORE = NORMAL BLEND', () => {}]].forEach(([t, f], i) => { const im = cap(f); g.drawImage(im, 40, 330, 560, 380, i * 644 + 38, 0, 560, 380); label(g, t, i * 644 + 54, 24, i ? '#ffcf6b' : '#ffe7c4', 20); }); return c; },
  };
  // 文字入りの実験カードは日本語・英語の両方を書き出す
  const card = (id, f) => () => { f(); const s = document.querySelector(id), [c, g] = cv(s.width, s.height); g.drawImage(s, 0, 0); return c; };
  const { lab } = L; Object.assign(F, {
    stack: card('#stack', () => lab.drawStack(document.querySelector('#stack'), 'fire', 6, 0.5)), graph: card('#graph', () => lab.drawGraph(document.querySelector('#graph'), 'fire', 0.5, 6)),
    matrix: card('#matrix', () => { for (let i = 0; i < 60; i++) lab.campStep(); lab.drawMatrix(document.querySelector('#matrix')); }), wrong: card('#wrong', () => { setup('ruins', {}, 20); lab.drawWrong(document.querySelector('#wrong'), L.world.casters[0].r.alb); }), order: card('#order', () => lab.drawOrder(document.querySelector('#order'), 77)),
  });

  // GIF：本物の 640×360 をそのまま（拡大縮小なし）で切り出す
  const G = {
    hero: { n: 273, every: 3, crop: [0, 60, 640, 300], init: () => { setup('ruins', {}, 40); L.world.cast('fireball', null); L.step(24); }, on: (t) => { if (t === 57) L.world.request('clash', null); } },
    fireball: { n: 96, every: 3, crop: [100, 130, 480, 210], init: () => at('ruins', 'fireball', 22) },
    stream: { n: 129, every: 3, crop: [100, 130, 480, 210], init: () => at('hall', 'stream', 24, {}, { shield: true }) },
    meteor: { n: 111, every: 3, crop: [160, 20, 480, 330], init: () => at('ruins', 'meteor', 50) },
    arcane: { n: 111, every: 3, crop: [100, 130, 480, 210], init: () => at('sky', 'arcane', 22) },
    void: { n: 144, every: 3, crop: [40, 150, 300, 200], init: () => at('ruins', 'void', 36) },
    bolt: { n: 72, every: 3, crop: [100, 150, 480, 190], init: () => at('ruins', 'bolt', 18) },
    compare: { n: 111, every: 3, crop: [0, 100, 640, 240], labels: () => ['NORMAL', 'ADDITIVE', `COVER ${L.S.cover}`], init: () => at('hall', 'stream', 28, { compare: true, pan: 0.3, panTo: 0.3 }) },
    // cover を 0 → 1 → 0 と動かす。粒子は止めたまま
    sweep: { n: 80, every: 2, crop: [200, 110, 330, 200], init: () => { at('sky', 'stream', 86, {}); L.S.mode = 2; }, on: (t) => { L.S.cover = 0.5 - 0.5 * Math.cos((t / 80) * Math.PI * 2); }, frozen: true, text: () => `cover = ${L.S.cover.toFixed(2)}` },
  };
  window.figs = { names: Object.keys(F), gifs: Object.keys(G), png: (n) => F[n]().toDataURL('image/png'),
    gifInit: (n) => { size(1); const o = G[n]; o.init(); o.t = 0; return { w: o.crop[2], h: o.crop[3], frames: Math.floor(o.n / o.every), every: o.every }; },
    gifFrame: (n) => { const o = G[n]; o.on?.(o.t); if (!o.frozen) for (let i = 0; i < o.every; i++) { if (i) o.on?.(o.t + i); L.step(1); } o.t += o.every; L.world.shakeXY = [0, 0]; L.draw(); const [x, y, w, h] = o.crop, [c, g] = cv(w, h); g.drawImage(L.canvas, x, y, w, h, 0, 0, w, h); if (o.labels) o.labels().forEach((t, j) => label(g, t, 107 + j * 213, 14, j === 1 ? '#ffcf6b' : '#ffe7c4', 12, 'center')); if (o.text) label(g, o.text(), 14, 16, '#ffcf6b', 14); const d = g.getImageData(0, 0, w, h).data; let s = ''; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode.apply(null, d.subarray(i, i + 0x8000)); return btoa(s); } };
})();

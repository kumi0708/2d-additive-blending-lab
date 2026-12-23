// 実験カードと GPU の自己テスト。
// どれも本編と同じ drawBatch() で描き、readPixels() で読み戻した画素を使う。
import { Batch, MODE } from './renderer.js';
import { RAMPS, Particles, FIRE, flame, spark } from './particles.js';
import { Rng, toHex, clamp } from './math.js';
import { t } from './i18n.js';

const PUFF = [1, 0.40, 0.07], BG = [0.05, 0.07, 0.11];
export const SWATCH = { fire: PUFF, blue: [0.1, 0.35, 1], purple: [0.55, 0.15, 1], red: [1, 0, 0] };

export class Lab {
  constructor(renderer, stages) { this.r = renderer; this.stages = stages; this.b = new Batch(2048); }
  /** 読み戻した画素を 2D キャンバスへ */
  blit(ctx, d, w, h, x = 0, y = 0, k = 1) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer), w, h), 0, 0);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(c, x, y, w * k, h * k);
  }
  /** 単色の板を n 枚重ねたときの 1 画素 */
  pixel(col, a, n, bg, mode, cover = 0) {
    const { r, b } = this; b.clear(); for (let i = 0; i < n; i++) b.push(8, 8, 9, 9, col[0], col[1], col[2], a, 0, 8, 0, 0);
    // 形 8 は上下で明るさが変わるので、明暗のない点（形 9）を使う
    for (let i = 0; i < n; i++) b.data[i * 12 + 9] = 9;
    r.labBegin(bg); r.labDraw(b, mode, { cover }); return r.labRead(8, 8, 1, 1);
  }

  drawStack(cv, key, n, a) {
    const ctx = cv.getContext('2d'), { r, b } = this, col = SWATCH[key], CW = 320, H = 82; ctx.fillStyle = '#0b0812'; ctx.fillRect(0, 0, cv.width, cv.height);
    const show = Math.min(n, 6), cell = CW / 6; this.stackHex = {};
    [MODE.NORMAL, MODE.ADD].forEach((mode, row) => {
      r.labBegin(BG);
      for (let i = 0; i < 6; i++) { const q = i < show ? Math.max(1, Math.round(((i + 1) / show) * n)) : 0; b.clear(); for (let j = 0; j < q; j++) b.push(cell * (i + 0.5), 20, 17, 17, ...col, a, 0, 0, 0.3, 0); r.labDraw(b, mode, {}); }
      this.blit(ctx, r.labRead(0, 0, CW, 40), CW, 40, 0, row * 118 + 18, 2);
      ctx.font = "12px 'DotGothic16', monospace"; ctx.textBaseline = 'top';
      for (let i = 0; i < show; i++) { const q = Math.max(1, Math.round(((i + 1) / show) * n)), p = this.pixel(col, a, q, BG, mode); const h = toHex(p[0], p[1], p[2]); ctx.fillStyle = '#cbbfd6'; ctx.textAlign = 'center'; ctx.fillText(`×${q}  ${h}`, cell * 2 * (i + 0.5), row * 118 + 100); if (i === show - 1) this.stackHex[row ? 'add' : 'normal'] = h; }
      ctx.textAlign = 'left'; ctx.fillStyle = row ? '#ffcf6b' : '#a898b8'; ctx.fillText(t(row ? 'add' : 'normal'), 6, row * 118 + 3);
    }); void H;
  }
  drawGraph(cv, key, a, n) {
    const c = cv.getContext('2d'), W = cv.width, H = cv.height, col = SWATCH[key]; c.fillStyle = '#0b0812'; c.fillRect(0, 0, W, H); c.font = "12px 'DotGothic16', monospace"; c.textBaseline = 'middle';
    [MODE.NORMAL, MODE.ADD].forEach((mode, k) => {
      const x0 = 36 + k * 318, w = 250, y0 = 186, h = 146; c.strokeStyle = '#352a48'; c.lineWidth = 1; for (const v of [0, 0.5, 1]) { c.beginPath(); c.moveTo(x0, y0 - v * h + 0.5); c.lineTo(x0 + w, y0 - v * h + 0.5); c.stroke(); c.fillStyle = '#a898b8'; c.textAlign = 'right'; c.fillText(String(Math.round(v * 255)), x0 - 5, y0 - v * h); }
      c.textAlign = 'left'; c.fillStyle = k ? '#ffcf6b' : '#a898b8'; c.fillText(t(k ? 'add' : 'normal'), x0, 16);
      const v = [...Array(13)].map((_, i) => (i ? this.pixel(col, a, i, BG, mode) : BG.map((q) => q * 255)));
      const last = [];
      [['#ff6a5a', 'R'], ['#6fdc7c', 'G'], ['#6aa8ff', 'B']].forEach(([s, name], ch) => { c.strokeStyle = s; c.lineWidth = 2; c.beginPath(); v.forEach((p, i) => { const x = x0 + (i / 12) * w, y = y0 - (p[ch] / 255) * h; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); last.push({ s, name, y: y0 - (v[12][ch] / 255) * h }); });
      last.sort((p, q) => p.y - q.y); let py = -99; for (const l of last) { const y = Math.max(l.y, py + 13); py = y; c.fillStyle = l.s; c.fillText(l.name, x0 + w + 6, y); }
      c.strokeStyle = '#fff6'; c.setLineDash([3, 3]); c.lineWidth = 1; const x = x0 + (n / 12) * w; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y0 - h); c.stroke(); c.setLineDash([]);
      for (let i = 1; i <= 12; i++) { c.fillStyle = `rgb(${v[i][0]},${v[i][1]},${v[i][2]})`; c.fillRect(x0 + ((i - 0.5) / 12) * w, y0 + 10, w / 12, 12); } c.fillStyle = '#a898b8'; c.textAlign = 'center'; c.fillText(`×${n}`, x, y0 + 30);
    });
  }

  /** cover の表：同じ焚き火を 3 背景 × 5 段階で */
  drawMatrix(cv) {
    const { r, b } = this, ctx = cv.getContext('2d'), CW = 128, CH = 112, cov = [0, 0.15, 0.35, 0.6, 1];
    if (!this.camp) { this.camp = new Particles(3); this.dummy = new Batch(8); for (let i = 0; i < 80; i++) this.campStep(); } this.campStep();
    b.clear(); this.dummy.clear(); this.camp.write(b, this.dummy, () => [1, 1, 1]);
    r.labBegin(); const src = [['ruins', 297, 112], ['hall', 116, 118], ['sky', 445, 92]];
    src.forEach(([id, sx, sy], row) => cov.forEach((c, i) => { const st = this.stages[id], x = i * CW, y = row * CH; if (!st) return;
      for (const l of st.layers) this.copyLayer(l, sx, sy, x, y, CW, CH); }));
    src.forEach((_, row) => cov.forEach((c, i) => r.labDraw(b, MODE.COVER, { cover: c, off: [i * CW + CW / 2, row * CH + CH - 14], clip: [i * CW, row * CH, CW, CH] })));
    ctx.fillStyle = '#0b0812'; ctx.fillRect(0, 0, cv.width, cv.height); this.blit(ctx, r.labRead(0, 0, 640, 336), 640, 336, 0, 32, 2); ctx.font = "20px 'DotGothic16', monospace"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    cov.forEach((c, i) => { ctx.fillStyle = '#ffcf6b'; ctx.fillText(c === 0 ? `0 = ${t('add')}` : c === 1 ? `1 = ${t('normal')}` : String(c), i * CW * 2 + 128, 16); });
    [[0, 0], [2, 1], [3, 2]].forEach(([i, row]) => { ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 4; ctx.strokeRect(i * CW * 2 + 3, 32 + row * CH * 2 + 3, CW * 2 - 6, CH * 2 - 6); }); ctx.fillStyle = '#ffcf6b'; ctx.fillText(`□ = ${t('recMark')}`, 640, 720);
  }
  copyLayer(l, sx, sy, x, y, w, h) { // 透明部分を抜いて貼る（前景用シェーダーを流用）
    const gl = this.r.gl, u = this.r.use(this.r.p.front); gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h); this.r.tex(0, l.tex.alb, u.uAlb); gl.uniform2f(u.uSrc, sx - x, sy - y); const k = l.dim ?? 1; gl.uniform3f(u.uMul, k, k, k * (k < 1 ? 1.25 : 1)); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
  }
  campStep() { const P = this.camp; for (let i = 0; i < 5; i++) flame(P, 0, 0, { w: 12, h: 2, s: 11, s1: 1.2, life: 52, vy: -1.15, grav: -0.02, a: 0.24 }); if (P.rng.next() < 0.2) spark(P, P.rng.tri() * 9, -8, -Math.PI / 2 + P.rng.tri() * 0.5, 1.6, { grav: -0.012, bounce: 0, s: 1 }); P.update(); }

  /** 加算してはいけないもの：煙・影・黒い輪郭 */
  drawWrong(cv, chara) {
    const { r, b } = this, ctx = cv.getContext('2d'), rng = new Rng(4), bg = [0.24, 0.27, 0.36]; ctx.fillStyle = '#0b0812'; ctx.fillRect(0, 0, 420, 280);
    [MODE.NORMAL, MODE.ADD].forEach((mode, row) => {
      r.labBegin(bg); b.clear(); const q = new Rng(4); for (let i = 0; i < 26; i++) b.push(35 + q.tri() * 17, 56 - i * 1.5 + q.tri() * 5, 8 + i * 0.22, 8 + i * 0.22, 0.4, 0.38, 0.43, 0.7, 0, 4, q.next(), 0); r.labDraw(b, mode);
      b.clear(); for (const k of [1, 0.8]) b.push(105, 44, 26 * k, 8 * k, 0, 0, 0, 0.5, 0, 9, 0, 0); r.labDraw(b, mode); b.clear(); for (const [y, s, v] of [[34, 11, 0.62], [32, 8, 0.8]]) b.push(105, y, s, s, v, v * 0.82, v * 0.55, 1, 0, 9, 0, 0); r.labDraw(b, MODE.NORMAL);
      this.blit(ctx, r.labRead(0, 0, 210, 64), 210, 64, 0, row * 134 + 2, 2);
      const c = document.createElement('canvas'); c.width = c.height = 128; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(chara), 128, 128), 0, 0);
      ctx.save(); ctx.globalCompositeOperation = row ? 'lighter' : 'source-over'; ctx.imageSmoothingEnabled = false; ctx.drawImage(c, 14, 0, 100, 127, 300, row * 134 + 3, 100, 127); ctx.restore();
      ctx.font = "13px 'DotGothic16', monospace"; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = row ? '#ffcf6b' : '#ffffff'; ctx.fillText(t(row ? 'add' : 'normal'), 8, row * 134 + 7);
    }); void rng;
  }

  orderSets(seed) { const g = new Rng(9), s = []; for (let i = 0; i < 324; i++) s.push([52 + g.tri() * 40, 52 + g.tri() * 36, 5 + g.next() * 8, FIRE[Math.floor(g.next() * 4)], g.next()]); if (seed) { const q = new Rng(seed); for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(q.next() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; } } return s; }
  orderImage(seed, mode) { const { r, b } = this; b.clear(); for (const [x, y, s, c, k] of this.orderSets(seed)) b.push(x, y, s, s, ...c, 0.3, 0, 0, k, 0); r.labBegin(BG); r.labDraw(b, mode); return r.labRead(0, 0, 105, 105); }
  static diff(a, b) { let m = 0; for (let i = 0; i < a.length; i++) if (i % 4 < 3) m = Math.max(m, Math.abs(a[i] - b[i])); return m; }
  drawOrder(cv, seed) {
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#0b0812'; ctx.fillRect(0, 0, 420, 210); const out = [MODE.NORMAL, MODE.ADD].map((m, k) => { const base = this.orderImage(0, m), img = this.orderImage(seed, m); this.blit(ctx, img, 105, 105, k * 210, 0, 2); ctx.font = "13px 'DotGothic16', monospace"; ctx.fillStyle = k ? '#ffcf6b' : '#fff'; ctx.textBaseline = 'top'; ctx.fillText(t(k ? 'add' : 'normal'), k * 210 + 8, 7); return Lab.diff(base, img); });
    return out;
  }

  /** 記事の主張を画素で確かめる */
  selfTest() {
    const near = (p, want, tol) => p.every((v, i) => i > 2 || Math.abs(v - want[i]) <= tol), res = [], hx = (p) => toHex(p[0], p[1], p[2]);
    const n6 = this.pixel(PUFF, 0.5, 6, BG, MODE.NORMAL), a6 = this.pixel(PUFF, 0.5, 6, BG, MODE.ADD); res.push({ k: 't1', a: hx(n6), ok: near([...n6], [0xfc, 0x65, 0x12], 4), c: hx(n6) }, { k: 't2', a: hx(a6), ok: near([...a6], [0xff, 0xff, 0x52], 4), c: hx(a6) });
    const scene = (mode, cover, col) => { const { r, b } = this, g = new Rng(5); b.clear(); for (let i = 0; i < 90; i++) { const c = col || FIRE[i % 4]; b.push(48 + g.tri() * 34, 48 + g.tri() * 34, 6 + g.next() * 9, 6 + g.next() * 9, ...c, 0.35, 0, 0, g.next(), 0); } r.labBegin([0.35, 0.42, 0.5]); if (mode !== null) r.labDraw(b, mode, { cover }); return r.labRead(0, 0, 96, 96); };
    const push = (k, d, tol) => res.push({ k, a: d, ok: d <= tol });
    // 8bit の丸めが 1 枚ごとに入るので、重ね枚数ぶんの小さな誤差は許す
    push('t3', Lab.diff(scene(MODE.ADD, 0), scene(MODE.COVER, 0)), 8); push('t4', Lab.diff(scene(MODE.NORMAL, 0), scene(MODE.COVER, 1)), 8); push('t5', Lab.diff(scene(null), scene(MODE.ADD, 0, [0, 0, 0])), 0); push('t6', Lab.diff(this.orderImage(0, MODE.ADD), this.orderImage(77, MODE.ADD)), 1);
    const rd = this.pixel([1, 0, 0], 0.5, 12, [0, 0, 0], MODE.ADD), bl = this.pixel(SWATCH.blue, 0.5, 6, BG, MODE.ADD); res.push({ k: 't7', a: hx(rd), ok: hx(rd) === 'ff0000', c: hx(rd) }, { k: 't8', a: hx(bl), ok: bl[2] === 255 && bl[1] === 255 && bl[0] < 140, c: hx(bl) });
    return res;
  }

  /** 魔法ボタンの絵。本物の粒子を加算で描いただけ */
  icon(name, cv) {
    const { r, b } = this, g = new Rng(name.length * 7 + 3); b.clear(); const F = (x, y, s, c, a = 0.5, k = 0, rot = 0, sy = s, p = 0) => b.push(x, y, s, sy, ...c, a, rot, k, g.next(), p);
    const blob = (x, y, s, ramp, n) => { for (let i = 0; i < n; i++) { const q = i / n, R = RAMPS[ramp]; F(x + g.tri() * s * 0.6 * (1 - q * 0.5), y + g.tri() * s * 0.6 * (1 - q * 0.5), s * (1 - q * 0.55), R[Math.min(R.length - 1, Math.floor((1 - q) * R.length))], 0.42); } };
    if (name === 'fireball') { for (let i = 0; i < 16; i++) F(6 + i * 2, 19 - i * 0.2 + g.tri() * 3, 2 + i * 0.36, FIRE[3 - Math.min(3, i >> 2)], 0.45); blob(42, 16, 11, 'fire', 14); }
    if (name === 'stream') for (let i = 0; i < 46; i++) { const q = g.next(); F(6 + q * 52, 17 + g.tri() * 13 * q, 3 + q * 8, FIRE[Math.min(3, Math.floor(q * 4.2))], 0.4); }
    if (name === 'meteor') { for (let i = 0; i < 26; i++) { const q = i / 26; F(8 + q * 32, -3 + q * 25 + g.tri() * 4, 3 + q * 5, FIRE[3 - Math.min(3, Math.floor(q * 4))], 0.42); } blob(44, 25, 13, 'fire', 14); for (let i = 0; i < 9; i++) { const a = -0.3 - g.next() * 2.5; F(44 + Math.cos(a) * 18, 25 + Math.sin(a) * 15, 3.4, FIRE[0], 0.9, 1, a, 1.2); } }
    if (name === 'arcane') [[14, 8], [30, 24], [47, 10]].forEach(([x, y]) => { for (let i = 0; i < 9; i++) F(x - 11 + i * 1.4, y + Math.sin(i * 0.5) * 3 - 2, 1 + i * 0.5, RAMPS.blue[0], 0.55); blob(x, y, 7, 'blue', 6); F(x, y, 9, RAMPS.blue[0], 1, 3); });
    if (name === 'void') { for (let i = 0; i < 44; i++) { const a = g.next() * 6.28, d = 11 + g.next() * 5; F(32 + Math.cos(a) * d, 16 + Math.sin(a) * d * 0.85, 4, RAMPS.purple[0], 0.42); } F(32, 16, 27, RAMPS.purple[0], 0.9, 2, -0.25, 6, 0.24); }
    if (name === 'bolt') { let x = 6, y = 10; while (x < 58) { const nx = x + 6 + g.next() * 5, ny = 16 + g.tri() * 12; for (const [w, al] of [[7, 0.18], [3.2, 0.4], [1.3, 0.95]]) F((x + nx) / 2, (y + ny) / 2, Math.hypot(nx - x, ny - y) / 2 + w * 0.5, RAMPS.volt[0], al, 7, Math.atan2(ny - y, nx - x), w); x = nx; y = ny; } }
    if (name === 'clash') { for (const [w, al] of [[8, 0.35], [5, 0.45], [2.4, 0.7]]) { F(15, 16, 18, [1, 0.4, 0.07], al, 7, 0, w); F(49, 16, 18, [0.34, 0.24, 1], al, 7, 0, w); } blob(32, 16, 10, 'fire', 7); blob(32, 16, 10, 'purple', 7); F(32, 16, 17, FIRE[0], 0.9, 3); }
    if (name === 'brush') for (let i = 0; i < 40; i++) { const q = i / 40; const R = [FIRE[1], RAMPS.purple[0], RAMPS.blue[0]][Math.min(2, Math.floor(q * 3))]; F(7 + q * 50, 16 + Math.sin(q * 6.6) * 8, 5.5, R, 0.42); }
    r.labBegin([0.07, 0.05, 0.11]); if (name === 'void') { r.labDraw(b, MODE.ADD, { count: 44 }); const c = new Batch(4); c.push(32, 16, 9, 9, 0.02, 0, 0.05, 1, 0, 10, 0, 0); r.labDraw(c, MODE.NORMAL); r.labDraw(b, MODE.ADD, { from: 44, count: b.n - 44 }); } else r.labDraw(b, MODE.ADD);
    cv.width = 64; cv.height = 32; this.blit(cv.getContext('2d'), r.labRead(0, 0, 64, 32), 64, 32);
  }
}
export { clamp };

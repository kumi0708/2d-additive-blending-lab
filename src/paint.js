// CPU 側の「絵筆」。色・高さ・発光・つやを 1 画素ずつ置いていき、
// 最後に高さの傾きから法線マップを作る。画像アセットは使わない。
import { clamp, lerp, hex, hash2, noise2, fbm, bayer, Rng, TAU } from './math.js';

/** 暗→明の色ランプ */
export const R = (...cols) => cols.map(hex);

export class Layer {
  constructor(w, h) {
    this.w = w; this.h = h; const n = w * h;
    this.rgb = new Float32Array(n * 3); this.a = new Uint8Array(n);
    this.hgt = new Float32Array(n); this.emi = new Float32Array(n);
    this.gls = new Float32Array(n); this.tilt = new Float32Array(n);
  }
  inside(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  set(x, y, c, hgt = 0, emi = 0, gls = 0, tilt = 0) {
    x |= 0; y |= 0; if (!this.inside(x, y)) return;
    const i = y * this.w + x;
    this.rgb[i * 3] = c[0]; this.rgb[i * 3 + 1] = c[1]; this.rgb[i * 3 + 2] = c[2];
    this.a[i] = 1; this.hgt[i] = hgt; this.emi[i] = emi; this.gls[i] = gls; this.tilt[i] = tilt;
  }
  /** ランプ上の位置 t（0〜1）をディザ付きで段に落として置く */
  put(x, y, ramp, t, o = {}) {
    x |= 0; y |= 0; if (!this.inside(x, y)) return;
    const n = ramp.length - 1, d = o.dither ?? 0.75;
    const k = clamp(Math.floor(t * n + 0.5 + (bayer(x, y) - 0.5) * d), 0, n);
    let c = ramp[k];
    if (o.tint) c = [lerp(c[0], o.tint[0], o.tk), lerp(c[1], o.tint[1], o.tk), lerp(c[2], o.tint[2], o.tk)];
    this.set(x, y, c, o.h || 0, o.e || 0, o.g || 0, o.tilt || 0);
  }
  mul(x, y, k) {
    x |= 0; y |= 0; if (!this.inside(x, y)) return;
    const i = (y * this.w + x) * 3; this.rgb[i] *= k; this.rgb[i + 1] *= k; this.rgb[i + 2] *= k;
  }
  mix(x, y, c, k) {
    x |= 0; y |= 0; if (!this.inside(x, y)) return;
    const i = (y * this.w + x) * 3;
    for (let j = 0; j < 3; j++) this.rgb[i + j] = lerp(this.rgb[i + j], c[j], k);
  }
  get(x, y) { const i = (y * this.w + x) * 3; return [this.rgb[i], this.rgb[i + 1], this.rgb[i + 2]]; }
  each(x0, y0, x1, y1, fn) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(this.w, Math.ceil(x1)); y1 = Math.min(this.h, Math.ceil(y1));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) fn(x, y);
  }
  finish(bump = 1) {
    const { w, h, a, hgt } = this, n = w * h;
    const alb = new Uint8Array(n * 4), nrm = new Uint8Array(n * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!a[i]) continue;
      const at = (xx, yy) => { const j = clamp(yy, 0, h - 1) * w + clamp(xx, 0, w - 1); return a[j] ? hgt[j] : hgt[i]; };
      let nx = (at(x - 1, y) - at(x + 1, y)) * 0.5 * bump, ny = (at(x, y - 1) - at(x, y + 1)) * 0.5 * bump + this.tilt[i];
      const l = Math.hypot(nx, ny, 1); nx /= l; ny /= l;
      for (let j = 0; j < 3; j++) alb[i * 4 + j] = clamp(this.rgb[i * 3 + j]) * 255 + 0.5;
      alb[i * 4 + 3] = 255;
      nrm[i * 4] = (nx * 0.5 + 0.5) * 255; nrm[i * 4 + 1] = (ny * 0.5 + 0.5) * 255;
      nrm[i * 4 + 2] = clamp(this.emi[i]) * 255; nrm[i * 4 + 3] = clamp(this.gls[i]) * 255;
    }
    return { w, h, alb, nrm };
  }
}

// ── 部品 ─────────────────────────────────────────────────────
/** 積み石。戻り値: 石ごとの乱数 id と、縁までの距離 e、石の中の位置 */
export function brick(x, y, bw, bh, seed) {
  const row = Math.floor(y / bh), ox = (row & 1) * bw * 0.5 + hash2(row, 7, seed) * bw * 0.35;
  const col = Math.floor((x + ox) / bw), u = (x + ox) - col * bw, v = y - row * bh;
  return { id: hash2(col, row, seed), u, v, e: Math.min(u, bw - u, v, bh - v), row, col };
}
/** 石壁の 1 画素の明るさと高さ。上と左の縁を明るく、下と右を暗く */
export function stone(x, y, bw, bh, seed, base, vary = 0.16) {
  const b = brick(x, y, bw, bh, seed);
  let t = base + (b.id - 0.5) * vary + (fbm(x * 0.13, y * 0.13, 3, seed + 3) - 0.5) * 0.26, h;
  if (b.u < 1 || b.v < 1) { t -= 0.24; h = 0; }
  else {
    h = Math.min(b.e, 2.5) * 0.8 + noise2(x * 0.4, y * 0.4, seed) * 0.9;
    if (b.v < 2) t += 0.12; else if (b.u < 2) t += 0.06;
    if (b.v > bh - 2 || b.u > bw - 1.5) t -= 0.11;
  }
  return { t, h, id: b.id };
}
/** アーチの符号付き距離（内側が負）。pointed = 尖頭アーチ */
export function arch(x, y, cx, w, spring, pointed) {
  const r = w / 2;
  if (y >= spring) return Math.abs(x - cx) - r;
  if (pointed) return Math.max(Math.hypot(x - cx + r, y - spring), Math.hypot(x - cx - r, y - spring)) - w;
  return Math.hypot(x - cx, y - spring) - r;
}
export function column(L, cx, y0, y1, hw, ramp, o = {}) {
  const fl = o.flutes ?? 5, seed = o.seed || 0, brk = o.broken;
  L.each(cx - hw - 6, y0 - 12, cx + hw + 7, y1 + 1, (x, y) => {
    if (brk && y < y0 + 8 + fbm(x * 0.16, 3, 3, seed) * brk - Math.abs(x - cx) * 0.2) return;
    if (!brk && y < y0) return;
    let w = hw, cap = 0;
    const dt = y - y0, db = y1 - y;
    if (!brk && dt < 5) { w = hw + 6; cap = 1; } else if (!brk && dt < 14) { w = hw + 5 - (dt - 5) * 0.5; cap = 2; } else if (!brk && dt < 17) { w = hw + 2; cap = 3; }
    if (db < 6) { w = hw + 6; cap = 1; } else if (db < 11) { w = hw + 4 - Math.abs(db - 8.5) * 0.4; cap = 3; }
    const u = (x - cx) / w; if (Math.abs(u) > 1) return;
    const dome = Math.sqrt(1 - u * u);
    let t = 0.56 - u * 0.34 - (1 - dome) * 0.25, h = dome * w * 0.7;
    if (!cap) { const f = Math.cos(u * Math.PI * fl); t += f * 0.09; h += f * 0.8; }
    if (cap === 1) t += (dt < 1 || db === 5) ? 0.22 : 0.05;
    if (cap === 2) { const leaf = Math.sin((x - cx) * 0.95) * Math.cos(dt * 0.7); t += leaf * 0.17; h += leaf; }
    t += (fbm(x * 0.12, y * 0.09, 3, seed + 5) - 0.5) * (o.rough ?? 0.16);
    if (!cap && (y - y0) % 46 === 30) t -= 0.18;
    L.put(x, y, cap && o.capRamp ? o.capRamp : ramp, t, { h, g: o.g || 0, dither: o.dither ?? 0.5, tint: o.tint, tk: o.tk });
  });
}
/** 積雲。円の集まりを奥から手前へ重ね、球として陰影をつける */
export function cumulus(L, cx, base, w, hgt, ramp, seed, o = {}) {
  const r = new Rng(seed), cs = [];
  const n = o.n || 26;
  for (let i = 0; i < n; i++) {
    const u = r.range(-1, 1), env = Math.pow(1 - Math.abs(u) ** 1.7, 0.8);
    const rr = lerp(0.1, 0.3, r.next()) * hgt * (0.45 + env * 0.75);
    cs.push({ x: cx + u * w * 0.5, y: base - rr * 0.5 - r.next() * env * (hgt - rr), r: rr });
  }
  cs.sort((a, b) => a.y - b.y);
  const sx = o.sx ?? 0.5, sy = o.sy ?? -0.75;
  for (const c of cs) L.each(c.x - c.r - 3, c.y - c.r - 3, c.x + c.r + 4, Math.min(base, c.y + c.r + 3), (x, y) => {
    const dx = x - c.x, dy = y - c.y;
    const rr = c.r * (0.9 + 0.2 * noise2(x * 0.17, y * 0.17, seed)), d = Math.hypot(dx, dy) / rr;
    if (d > 1) return;
    if (y > base - 3 && noise2(x * 0.12, 1, seed) * 6 > base - y) return;
    const nz = Math.sqrt(1 - d * d);
    let t = 0.5 + (dx / rr * sx + dy / rr * sy) * 0.42 + nz * 0.12;
    t += (1 - (base - y) / hgt) * -0.26 + 0.1 + (noise2(x * 0.22, y * 0.22, seed + 9) - 0.5) * 0.16;
    L.put(x, y, ramp, t, { e: o.e ?? 1, dither: 0.5, tint: o.tint, tk: o.tk });
  });
}
/** 葉や花のかたまり */
export function foliage(L, cx, cy, r, ramp, seed, o = {}) {
  L.each(cx - r - 4, cy - r - 4, cx + r + 5, cy + r + 5, (x, y) => {
    const dx = x - cx, dy = (y - cy) * (o.squash || 1.15), d = Math.hypot(dx, dy);
    const rr = r * (0.72 + 0.5 * noise2(x * 0.31, y * 0.31, seed));
    if (d > rr) return;
    const n = noise2(x * 0.55, y * 0.55, seed + 5);
    const t = 0.52 - (dx * 0.35 + dy * 0.65) / rr * 0.4 + (n - 0.5) * 0.62;
    L.put(x, y, ramp, t, { h: Math.sqrt(Math.max(0, 1 - (d / rr) ** 2)) * r * 0.5 + n * 2, dither: 0.25, e: o.e || 0, tint: o.tint, tk: o.tk });
  });
}
export function tuft(L, x, y, n, hgt, ramp, rng) {
  for (let i = 0; i < n; i++) {
    const bx = x + rng.range(-n * 0.8, n * 0.8), h = rng.range(0.5, 1) * hgt, k = rng.range(-0.5, 0.5);
    for (let j = 0; j < h; j++) { const q = j / h; L.put(bx + k * q * q * h, y - j, ramp, 0.2 + q * 0.75 + rng.range(-0.1, 0.1), { h: 2, dither: 0.2 }); }
  }
}
/** 上から垂れるつた */
export function ivy(L, x, y, len, ramp, rng, flower) {
  let px = x;
  for (let i = 0; i < len; i++) {
    px += rng.range(-0.7, 0.7);
    L.put(px, y + i, ramp, 0.12, { h: 2 });
    if (i % 3 === 0 || rng.next() < 0.3) {
      const s = rng.sign(), lx = px + s * 2, ly = y + i;
      for (const [ox, oy, t] of [[0, 0, 0.75], [s, 0, 0.55], [0, 1, 0.4], [s, -1, 0.9]]) L.put(lx + ox, ly + oy, ramp, t + rng.range(-0.15, 0.15), { h: 3, dither: 0.1 });
      if (flower && rng.next() < 0.22) for (const [ox, oy, t] of [[0, 0, 0.9], [1, 0, 0.6], [0, 1, 0.5], [-1, 0, 0.7], [0, -1, 1]]) L.put(lx + ox, ly + oy, flower, t, { h: 4, dither: 0.1 });
    }
  }
}
export function thickLine(L, x0, y0, x1, y1, r0, r1, ramp, seed = 0, o = {}) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
  const px = -(y1 - y0) / n, py = (x1 - x0) / n;
  for (let i = 0; i <= n; i++) {
    const q = i / n, r = lerp(r0, r1, q), cx = lerp(x0, x1, q), cy = lerp(y0, y1, q);
    for (let j = -r; j <= r; j += 0.5) {
      const u = r ? j / r : 0; const x = cx + px * j, y = cy + py * j;
      L.put(x, y, ramp, 0.55 - (px * u * 0.3 + py * u * 0.4) + (noise2(x * 0.5, y * 0.15, seed) - 0.5) * 0.4, { h: Math.sqrt(1 - u * u) * r, dither: 0.3, ...o });
    }
  }
}
/** 炎をのせる火皿。top = 炎の出る高さ */
export function brazier(L, cx, top, base, ramp, o = {}) {
  L.each(cx - 16, top - 2, cx + 17, base + 1, (x, y) => {
    const dy = y - top, u = x - cx; let w;
    if (dy < 3) w = 14; else if (dy < 12) w = 13 * Math.sqrt(1 - ((dy - 3) / 10) ** 2) + 1.5;
    else if (y > base - 4) w = 11; else if (y > base - 7) w = 7; else w = 2.4 + (Math.abs(dy - 24) < 3 ? 2.2 : 0);
    if (Math.abs(u) > w) return;
    const k = u / w; let t = 0.5 - k * 0.42;
    if (dy < 1) t += 0.3; else if (dy === 2) t -= 0.25;
    if (dy > 3 && dy < 9 && ((x - cx + 32) % 6) < 1) t -= 0.18;
    L.put(x, y, ramp, t, { h: Math.sqrt(1 - k * k) * w * 0.8 + 6, dither: 0.3 });
  });
}
/** 奥行きのある床のタイル座標 */
export function floorUV(x, y, cx, vy) {
  const k = y - vy; return { u: (x - cx) / k, v: 90 / k, k };
}
export { TAU };

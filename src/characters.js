// 炎の魔女 Ember と、虚空の魔導士 Nox。どちらも右向きで描き、必要なら反転する。
// ポーズは数値の束。目標値へバネで寄せるだけで、溜め・放つ・ひるむがつながる。
import { Raster } from './raster.js';
import { clamp, lerp, noise2 } from './math.js';

const POSES = {
  //        体の傾き, 沈み, 杖の手(x,y), 杖の角度, もう片方の手(x,y), 風, 口
  idle:   { lean: 0, crouch: 0, hx: 22, hy: -36, rot: 0.1, fx: -9, fy: -32, wind: 0.25, mouth: 0 },
  charge: { lean: -4, crouch: 3, hx: 23, hy: -48, rot: -0.12, fx: -13, fy: -44, wind: 1.0, mouth: 0 },
  cast:   { lean: 6, crouch: 1, hx: 25, hy: -46, rot: 0.95, fx: -15, fy: -40, wind: 1.5, mouth: 1 },
  raise:  { lean: -1, crouch: 0, hx: 21, hy: -58, rot: 0.08, fx: -14, fy: -52, wind: 1.3, mouth: 1 },
  guard:  { lean: -3, crouch: 4, hx: 23, hy: -42, rot: 0.02, fx: 15, fy: -38, wind: 0.8, mouth: 0 },
  hit:    { lean: -9, crouch: 4, hx: 19, hy: -30, rot: 0.5, fx: -14, fy: -28, wind: -0.8, mouth: 2 },
};

class Caster {
  constructor(x, dir, palettes) {
    this.x = x; this.y = 306; this.dir = dir; this.r = new Raster(palettes);
    this.pose = 'idle'; this.p = { ...POSES.idle }; this.v = Object.fromEntries(Object.keys(this.p).map((k) => [k, 0]));
    this.t = 0; this.flash = 0; this.push = 0; this.tip = { x: 0, y: 0 }; this.eyes = []; this.charge = 0;
  }
  setPose(p) { this.pose = p; }
  hit(k = 1) { this.flash = 1; this.push = -7 * k; this.pose = 'hit'; this.hitT = 26; }
  update() {
    this.t += 1 / 60; const to = POSES[this.pose];
    for (const k in to) { this.v[k] = (this.v[k] + (to[k] - this.p[k]) * 0.075) * 0.74; this.p[k] += this.v[k]; }
    this.flash *= 0.86; this.push *= 0.9;
    if (this.hitT > 0 && --this.hitT === 0) this.pose = 'idle';
  }
  /** キャラクター座標 → ワールド座標 */
  world(x, y) { return { x: this.x + this.push * this.dir + x * this.dir, y: this.y + y }; }
  draw() {
    this.r.clear(); this.paint(this.r, this.p, this.t); this.r.resolve({ flip: this.dir < 0 });
    this.tip = this.world(...this.tipL); this.eyes = (this.eyesL || []).map((e) => this.world(...e));
  }
  get sprite() { const c = this.flash; return { x: this.x + this.push * this.dir, y: this.y, shadow: this.shadow, tint: [1, 0.96, 0.9, c > 0.08 ? Math.min(0.55, c) : 0] }; }
}

export class Ember extends Caster {
  constructor(x, dir = 1) {
    super(x, dir, {
      robe: ['#2b0a18', '#5a1222', '#93202a', '#c93a32', '#ee6a48', '#ffa27a'], cape: ['#1a0a1c', '#33122e', '#561c3c', '#7f2c48', '#a84654'],
      gold: ['#40210f', '#85501c', '#c98a2c', '#f2c052', '#fff0ae'], skin: ['#7c3a34', '#bb6a52', '#eaa583', '#fccfae', '#ffeedd'],
      hair: ['#4e1710', '#8f3014', '#cf5a1c', '#f48d34', '#ffc266', '#ffe9ae'], hat: ['#1d0a20', '#3a1430', '#642042', '#93304e', '#c04f5c'],
      wood: ['#23120e', '#4a2a1c', '#7a4c2e', '#ab7746'], boot: ['#1c0f12', '#3b2220', '#663c2c', '#925e3e'], white: ['#8a7480', '#c4b0b0', '#efe2d8', '#ffffff'],
      eye: ['#2a0f14', '#2a0f14', '#5c1f18'], iris: ['#e8622a', '#ffb347'], blush: ['#f08a72', '#f08a72'], gem: ['#ff7a22', '#ffb04a', '#ffe9a6'],
    });
    this.shadow = 25;
  }
  paint(r, p, t) {
    const b = Math.sin(t * 2.1) * 0.8, L = p.lean, C = p.crouch, w = p.wind;
    const wave = (k, ph) => Math.sin(t * (3 + w * 2.2) - k * 3.2 + ph) * (0.8 + Math.abs(w) * 1.5) * k;
    const hx = L * 1.15 + 2, hy = -63 + b + C, sh = -52 + b + C;
    // マント（奥）
    r.next(); const cb = (k) => -10 - k * (9 + w * 13) + wave(k, 0);
    r.cloth([[sh, L - 9, L + 5], [sh + 14, L * 0.7 + cb(0.28), L * 0.6 + 6], [-22, L * 0.3 + cb(0.62), 8], [-6 - Math.max(0, w) * 3, cb(1), 6]], 'cape', { folds: (u, v) => Math.sin(u * 8 + v * 3 + t * 2) * 0.5 * v, hem: (u) => -6 - Math.max(0, w) * 3 + Math.sin(u * 7 + t * 3) * 1.6 });
    // 後ろ髪
    r.next(); const hr = []; for (let i = 0; i <= 7; i++) { const k = i / 7; hr.push([hx - 6 - k * (7 + w * 10) + wave(k, 1), hy - 2 + k * (31 - Math.max(0, w) * 7)]); }
    r.chain(hr, 8.5, 1.4, 'hair', { fn: (q, d, x, y) => Math.sin((x * 0.9 - y * 0.35) * 1.3) * 0.16 });
    r.next(); const h2 = hr.map(([x, y], i) => [x + 5 - i * 0.4, y - 1 + wave(i / 7, 2) * 0.4]); r.chain(h2.slice(0, 6), 7, 1, 'hair', { fn: (q, d, x, y) => Math.sin((x * 0.9 - y * 0.35) * 1.3) * 0.16 });
    // 奥の腕
    const arm = (sx, ex, ey) => {
      const mx = (sx + ex) / 2 - 1, my = (sh + 4 + ey) / 2 + 4;
      r.next(); r.capsule(sx, sh + 4, mx, my, 4, 4, 'robe'); r.capsule(mx, my, ex, ey, 4, 6.2, 'robe', { fn: (q) => (q > 0.95 ? -0.1 : 0) });
      const dx = ex - mx, dy = ey - my, l = Math.hypot(dx, dy) || 1; r.capsule(ex - dy / l * 5, ey + dx / l * 5, ex + dy / l * 5, ey - dx / l * 5, 1.3, 1.3, 'gold');
      r.capsule(ex + dx / l * 1, ey + dy / l * 1, ex + dx / l * 3.5, ey + dy / l * 3.5, 2.6, 2.4, 'skin');
    };
    arm(L - 6, L * 0.6 + p.fx, p.fy + b);
    // 靴
    for (const [bx, k] of [[-6, 0], [5, 1]]) { r.next(); r.capsule(bx, -9, bx, -3, 3.6, 3.6, 'boot'); r.capsule(bx, -2.4, bx + 5, -2, 2.9, 2.5, 'boot'); r.capsule(bx - 3, -9.5, bx + 3, -9.5, 1, 1, 'gold'); }
    // スカート
    r.next(); const s1 = wave(1, 0.6) * 0.9, sk = [[-36 + C, L * 0.45 - 8, L * 0.45 + 8], [-26 + C * 0.6, L * 0.2 - 12, L * 0.2 + 12], [-7, -18 - w * 3 + s1, 17 - w * 1.6 + s1 * 0.6]];
    const hem = (u) => -7.5 + Math.sin(u * 6 + t * 2.6) * 1.1 + u * u * -1.5;
    r.cloth(sk, 'robe', { folds: (u, v) => Math.sin(u * 7.5 + Math.sin(t * 1.7) * 0.5) * (0.25 + v * 0.75), hem, mat: (u, v, x, y) => (y > hem(u) - 2.4 ? 'gold' : Math.abs(u - 0.32) < 0.17 * v + 0.05 ? 'white' : Math.abs(u - 0.32) < 0.17 * v + 0.13 ? 'gold' : null) });
    // 胴とベルト
    r.next(); r.cloth([[sh, L - 7, L + 7], [sh + 8, L * 0.8 - 8.5, L * 0.8 + 9.5], [-36 + C, L * 0.45 - 7.5, L * 0.45 + 7.5]], 'robe', { folds: (u) => Math.sin(u * 5) * 0.25, mat: (u, v) => (Math.abs(u - 0.3) < 0.1 ? 'gold' : null) });
    r.next(); r.cloth([[-39 + C, L * 0.5 - 8.5, L * 0.5 + 8.5], [-34 + C, L * 0.45 - 9, L * 0.45 + 9]], 'boot', { base: 0.5 }); r.ellipse(L * 0.48 + 3, -36.5 + C, 3, 3, 'gold'); r.ellipse(L * 0.48 + 3, -36.5 + C, 1.4, 1.4, 'gem', { e: 1, base: 0.8 });
    // ケープ
    r.next(); r.cloth([[sh - 3, L - 5, L + 6], [sh + 3, L - 11, L + 11], [sh + 9, L * 0.9 - 13.5, L * 0.9 + 12.5]], 'hat', { folds: (u) => Math.sin(u * 9) * 0.4, mat: (u, v) => (v > 0.84 ? 'gold' : null) });
    // 頭
    r.next(); r.capsule(L + 1, sh - 3, hx, hy + 6, 3, 3, 'skin', { base: 0.25 });
    r.next(); r.ellipse(hx, hy, 10.5, 10.5, 'skin', { base: 0.52, con: 0.55 }); r.ellipse(hx + 2.5, hy + 5.5, 7.5, 5.6, 'skin', { base: 0.55, con: 0.4 });
    // 顔：目は縦長、まばたきあり
    const blink = (t % 3.7) < 0.12 || p.mouth > 1.4; const ey = Math.round(hy + 1);
    for (const [ex, ew] of [[hx + 1.2, 3], [hx + 7.6, 2]]) {
      const x0 = Math.round(ex); r.next();
      if (blink) { for (let i = 0; i < ew + 1; i++) r.px(x0 + i, ey + 2 - (p.mouth > 1.4 && i === 1 ? 1 : 0), 'eye', 0); continue; }
      for (let y = 0; y < 5; y++) for (let x = 0; x < ew; x++) r.px(x0 + x, ey - 1 + y, y < 1 ? 'eye' : y < 3 ? 'eye' : 'iris', y > 3 ? 1 : 0.2, 0, 0, y > 2 ? 0.5 : 0);
      r.px(x0 + ew - 1, ey, 'white', 1, 0, 0, 0.8); if (ew > 2) r.px(x0 - 1, ey - 1, 'eye', 0);
      for (let i = -1; i < ew; i++) r.px(x0 + i, ey - 4, 'hair', 0.1);
    }
    for (const x of [-0.6, 0.4, 9.2]) r.px(hx + x, hy + 6, 'blush', 0.5);
    if (p.mouth > 0.5) { r.px(hx + 5, hy + 7.6, 'eye', 0.6); r.px(hx + 6, hy + 7.6, 'eye', 0.6); r.px(hx + 5, hy + 8.6, 'blush', 1); r.px(hx + 6, hy + 8.6, 'blush', 1); } else { r.px(hx + 5, hy + 7.6, 'skin', 0.05); r.px(hx + 6, hy + 7.9, 'skin', 0.05); }
    // 前髪と横髪
    const str = { fn: (q, d, x, y) => Math.sin((x * 1.1 - y * 0.3) * 1.25) * 0.15 };
    r.next(); r.chain([[hx - 7, hy - 5], [hx - 8.5, hy + 3], [hx - 7.5 + wave(0.5, 0) * 0.6, hy + 12], [hx - 9 + wave(1, 0) * 0.8 - w * 2, hy + 21]], 4.6, 1, 'hair', str);
    r.next(); r.chain([[hx + 9, hy - 7], [hx + 11, hy - 1], [hx + 10.2 + wave(0.3, 0) * 0.4, hy + 6]], 2.6, 0.8, 'hair', str);
    r.next(); r.ellipse(hx, hy - 3.5, 11.5, 8.5, 'hair', { clip: (x, y) => y < hy - 4 + Math.abs(((x - hx + 30) % 6) - 3) * 1.25 + (x < hx - 5 ? 5 : 0), fn: (u, v, x, y) => Math.sin((x * 1.1 - y * 0.2) * 1.25) * 0.13 });
    // 帽子
    const bx = hx - 1, by = hy - 9.6, tw = wave(1, 0) * 0.9, a = -0.1 - L * 0.012;
    r.next(); r.chain([[bx, by - 2], [bx - 1.5, by - 11], [bx - 6, by - 20], [bx - 13 - w * 2, by - 26 + tw * 0.4], [bx - 21 - w * 3, by - 24 + tw]], 11, 1.5, 'hat', { fn: (q, d, x, y) => (Math.sin(y * 0.8 + x * 0.35) > 0.8 ? -0.12 : 0) });
    r.ellipse(bx - 22 - w * 3, by - 23 + tw, 2.6, 2.6, 'gold');
    r.next(); r.ellipse(bx, by, 22, 5.4, 'hat', { rot: a, base: 0.36, fn: (u, v) => (u * u + v * v > 0.8 ? 0.26 : v > 0.1 ? -0.12 : 0.05) });
    r.next(); r.cloth([[by - 7, bx - 10.8, bx + 9.4], [by - 1.5, bx - 11.6, bx + 11]], 'gold', { base: 0.4, folds: (u) => Math.sin(u * 3) * 0.2 }); r.ellipse(bx + 5, by - 4.4, 3, 3, 'gold', { base: 0.6 }); r.ellipse(bx + 5, by - 4.4, 1.8, 1.8, 'gem', { e: 1, base: 0.7 });
    // 杖
    const gx = L * 0.6 + p.hx, gy = p.hy + b, c = Math.cos(p.rot), s = Math.sin(p.rot), at = (d) => [gx + s * d, gy - c * d];
    r.next(); r.capsule(...at(-30), ...at(26), 1.3, 1.6, 'wood', { fn: (q) => (Math.sin(q * 46) > 0.6 ? 0.25 : 0) }); r.capsule(...at(-31), ...at(-29), 1.8, 1.8, 'gold'); r.capsule(...at(19), ...at(22), 2.4, 2.4, 'gold');
    const o = at(33); for (let i = -13; i <= 13; i++) { const an = -Math.PI / 2 + p.rot + (i / 13) * 2.45 + Math.PI; const q = 7.6; r.capsule(o[0] + Math.cos(an) * q, o[1] + Math.sin(an) * q, o[0] + Math.cos(an) * q, o[1] + Math.sin(an) * q, 1.9 - Math.abs(i) * 0.085, 1.9 - Math.abs(i) * 0.085, 'gold'); }
    r.next(); r.ellipse(o[0], o[1], 3.4, 4.6, 'gem', { rot: p.rot, e: 1, base: 0.55, con: 1.5 });
    this.tipL = [o[0], o[1]];
    // 手前の腕
    arm(L + 5, gx - 3.4 * Math.sign(gx - L - 2), gy + 0.5); r.next(); r.ellipse(gx, gy, 2.8, 2.6, 'skin');
  }
}

export class Nox extends Caster {
  constructor(x, dir = -1) {
    super(x, dir, {
      cloak: ['#0c0a22', '#17143a', '#262159', '#3b3580', '#5a55ad', '#8b88d8'], inner: ['#1d0c33', '#38185a', '#5b2a88', '#8646b8', '#b980e2'],
      silver: ['#2b3050', '#565f86', '#8f9abb', '#c6d0e4', '#ffffff'], dark: ['#05040f', '#080616', '#0c0a22'], hand: ['#3d3f6e', '#6a72a6', '#a2b0d8', '#dbe6fa'],
      gem: ['#7a3cff', '#b67aff', '#efd8ff'], eye: ['#7fd8ff', '#d8f4ff'], star: ['#8f8cf0', '#ffffff'], page: ['#7f7898', '#b9b2c8', '#e8e2ea', '#ffffff'], book: ['#250c30', '#4a1a4c', '#7a2f66', '#a84e80'],
    });
    this.shadow = 21;
  }
  paint(r, p, t) {
    const f = -7 + Math.sin(t * 1.7) * 2, b = f + p.crouch * 0.6, L = p.lean, w = p.wind;
    const wave = (k, ph) => Math.sin(t * (2.4 + w * 2) - k * 3 + ph) * (1 + Math.abs(w) * 1.6) * k;
    const hx = L * 1.1 + 1, hy = -65 + b, sh = -54 + b;
    const orb = [0, 1, 2].map((i) => { const a = t * 1.5 + (i / 3) * Math.PI * 2; return [L * 0.5 + Math.cos(a) * 31, -44 + b + Math.sin(a) * 7 + Math.sin(t * 2 + i) * 2, Math.sin(a)]; });
    const crystal = ([x, y]) => { r.next(); r.poly([[x, y - 6], [x + 3, y - 1], [x, y + 6], [x - 3, y - 1]], 'gem', { e: 1, base: 0.5, con: 1.4 }); };
    orb.filter((o) => o[2] < 0).forEach(crystal);
    // 外套（奥）。裾は霧のように裂けている
    r.next(); const back = (k) => -13 - k * (7 + w * 11) + wave(k, 0), hem = (u) => 1 + b * 0.4 - 9 * noise2(u * 5 + 9, t * 0.8, 4) - Math.max(0, w) * 3 * (1 - u);
    r.cloth([[sh, L - 10, L + 9], [sh + 9, L * 0.9 - 17, L * 0.8 + 14], [-26 + b, L * 0.4 + back(0.45), 14], [4, back(1) - 1, 14 + wave(1, 1) * 0.5]], 'cloak', { folds: (u, v) => Math.sin(u * 8 + Math.sin(t + v * 2) * 0.6) * (0.3 + v * 0.6), hem, mat: (u, v, x, y) => (y > hem(u) - 1.6 ? 'inner' : null) });
    // 奥の袖と、浮かぶ魔導書
    const sleeve = (sx, ex, ey) => {
      r.next(); r.capsule(sx, sh + 7, (sx + ex) / 2, (sh + ey) / 2 + 7, 5, 6, 'cloak'); r.capsule((sx + ex) / 2, (sh + ey) / 2 + 7, ex, ey, 6, 7.4, 'cloak', { fn: (q, d) => (q > 0.97 && d > 0.75 ? 0.35 : 0) });
      r.next(); r.ellipse(ex + 2, ey + 0.6, 4.6, 5.6, 'dark'); for (const k of [-0.7, -0.1, 0.5]) r.capsule(ex + 2, ey, ex + 2 + Math.cos(k) * 7.5, ey + Math.sin(k) * 7.5, 1.6, 0.7, 'hand', { base: 0.6 });
    };
    sleeve(L - 8, L * 0.5 + p.fx * 0.9, p.fy - 6 + b);
    // 内側の法衣
    r.next(); r.cloth([[sh + 3, L - 6, L + 9], [-30 + b, L * 0.4 - 6, L * 0.4 + 11], [0, -8 + wave(0.7, 0.5), 13 + wave(0.7, 0.5)]], 'inner', { folds: (u, v) => Math.sin(u * 7) * (0.3 + v * 0.5), hem: (u) => -1 + b * 0.4 - 7 * noise2(u * 4 + 3, t * 0.7, 9), mat: (u, v) => (Math.abs(u - 0.2) < 0.07 || Math.abs(Math.abs(u - 0.2) - 0.36) < 0.05 ? 'silver' : null) });
    for (let i = 0; i < 4; i++) { const y = -40 + b + i * 9, x = L * 0.45 + 3.6 + i * 0.3; r.ellipse(x, y, 2.2, 2.2, 'silver'); r.px(x - 0.5, y - 0.5, 'gem', 1, 0, 0, 1); }
    // 外套の前身頃（星をちりばめる）
    const stars = (x, y) => { const h = noise2(Math.floor(x - L) * 3.7 + 50, Math.floor(y - b) * 5.3 + 90, 2); return h > 0.9 && Math.sin(t * 2 + h * 300) > -0.5; };
    r.next(); r.cloth([[sh, L - 10, L - 1], [sh + 9, L * 0.8 - 17, L * 0.7 - 3], [-26 + b, L * 0.4 + back(0.4) + 1, -5], [3, back(0.95) + 1, -8 + wave(0.6, 1)]], 'cloak', { base: 0.46, folds: (u, v) => Math.sin(u * 6 + 1) * (0.35 + v * 0.5), hem: (u) => hem(u * 0.5 - 0.5), mat: (u, v, x, y) => (u > 0.82 ? 'silver' : stars(x, y) ? 'star' : null) });
    r.next(); r.cloth([[sh, L + 6, L + 10], [sh + 9, L * 0.8 + 9, L * 0.8 + 15], [-26 + b, 11, 16], [-2, 13 + wave(0.6, 1), 17 + wave(0.8, 1)]], 'cloak', { base: 0.4, folds: (u) => Math.sin(u * 4) * 0.4, mat: (u) => (u < -0.6 ? 'silver' : null) });
    // 肩当て
    for (const [x, k] of [[L - 11, 1], [L + 11, 0.85]]) { r.next(); r.ellipse(x, sh + 4, 7.5 * k, 5.6, 'silver', { rot: x < L ? -0.35 : 0.35, fn: (u, v) => (Math.abs(v - 0.35) < 0.14 ? -0.25 : 0) }); r.ellipse(x, sh + 2.6, 1.8, 1.8, 'gem', { e: 1, base: 0.7 }); }
    // 頭巾：とがった先が後ろへ垂れる
    r.next(); r.chain([[hx - 2, hy - 4], [hx - 7, hy - 12], [hx - 15 - w * 2, hy - 15 + wave(0.6, 0)], [hx - 23 - w * 4, hy - 11 + wave(1, 0) * 1.4]], 12, 1.4, 'cloak', { base: 0.44 });
    r.next(); r.ellipse(hx, hy, 13, 13.5, 'cloak', { base: 0.46, fn: (u, v, x, y) => Math.sin(Math.atan2(y - hy, x - hx) * 6) * 0.07 }); r.ellipse(hx + 3.8, hy + 1.2, 9.4, 10.6, 'silver', { rot: -0.12 });
    r.next(); r.ellipse(hx + 4.6, hy + 1.6, 8.2, 9.4, 'dark', { rot: -0.12, base: 0.35, con: 0.7 });
    const blink = (t % 4.3) < 0.1 || p.mouth > 1.4, ey = Math.round(hy + 0.5), ex = Math.round(hx + 3); r.next(); this.eyesL = [];
    for (const [x, n] of [[ex - 1, 4], [ex + 6, 3]]) { for (let i = 0; i < n; i++) { const up = blink ? 1 : 0; for (let j = up; j < 3 - up; j++) { if (j === 0 && (x === ex - 1 ? i === 0 : i === n - 1) === false && i !== (x === ex - 1 ? 0 : n - 1)) { /* つり目 */ } if (j === 0 && i === (x < ex + 2 ? n - 1 : 0)) continue; r.px(x + i, ey + j, 'eye', j === 1 ? 1 : 0, 0, 0, 1); } } if (!blink) this.eyesL.push([x + n / 2, ey + 1.5]); }
    r.next(); r.cloth([[sh - 3, L - 8, L + 10], [sh + 3, L - 11, L + 12]], 'silver', { base: 0.34, folds: (u) => Math.sin(u * 12) * 0.35 }); r.ellipse(L + 3, sh + 1, 3, 3.4, 'silver', { base: 0.6 }); r.ellipse(L + 3, sh + 1, 1.9, 2.2, 'gem', { e: 1, base: 0.65 });
    // 魔導書と前の手
    const gx = L * 0.6 + p.hx, gy = p.hy - 1 + b, bk = [gx + 11, gy + 5 + Math.sin(t * 2.3) * 1.5], fl = Math.sin(t * 5) * 0.5 + 0.5;
    r.next(); r.poly([[bk[0] - 9, bk[1] - 2], [bk[0], bk[1] + 1.5], [bk[0] + 9, bk[1] - 2], [bk[0] + 9, bk[1] + 4], [bk[0], bk[1] + 7.5], [bk[0] - 9, bk[1] + 4]], 'book');
    r.next(); r.poly([[bk[0] - 8, bk[1] - 4], [bk[0], bk[1] - 1], [bk[0], bk[1] + 5], [bk[0] - 8, bk[1] + 2]], 'page', { base: 0.75 }); r.poly([[bk[0], bk[1] - 1], [bk[0] + 8, bk[1] - 4], [bk[0] + 8, bk[1] + 2], [bk[0], bk[1] + 5]], 'page', { base: 0.6 });
    r.poly([[bk[0], bk[1] - 1], [bk[0] + 4 - fl * 5, bk[1] - 8], [bk[0] + 5 - fl * 6, bk[1] - 3], [bk[0], bk[1] + 5]], 'page', { base: 0.85 });
    for (let i = 0; i < 3; i++) { r.px(bk[0] - 6 + i * 2, bk[1] - 1 + i * 0.7, 'gem', 0.2, 0, 0, 1); r.px(bk[0] + 2 + i * 2, bk[1] + 1.4 - i * 0.7, 'gem', 0.2, 0, 0, 1); }
    sleeve(L + 7, gx - 4, gy);
    orb.filter((o) => o[2] >= 0).forEach(crystal);
    this.tipL = [bk[0] + 2, bk[1] - 11];
  }
}
export { POSES, clamp, lerp };

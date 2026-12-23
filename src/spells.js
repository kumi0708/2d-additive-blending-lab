// 魔法。それぞれは「毎フレーム粒子を出す小さな台本」で、update() が false を返したら終わり。
import { TAU, clamp, lerp, smooth, Rng } from './math.js';
import { FIRE, BLUE, PURPLE, VOLT, flame, spark, smoke, glint, ring } from './particles.js';

export const LCOL = { fire: [1, 0.5, 0.18], blue: [0.22, 0.5, 1], purple: [0.62, 0.28, 1], volt: [0.5, 0.62, 1], white: [1, 0.9, 0.75] };
/** 誰がどの魔法を使うか */
export const SPELLS = {
  fireball: { who: 0, charge: 34 }, stream: { who: 0, charge: 30 }, meteor: { who: 0, charge: 52, pose: 'raise' },
  arcane: { who: 1, charge: 30 }, void: { who: 1, charge: 40, pose: 'raise' }, bolt: { who: 1, charge: 26 }, clash: { who: 2, charge: 46 },
};

/** 使う前の溜め。足元に魔法陣、杖先へ粒子を吸い込む */
export class Charge {
  constructor(w, who, frames, ramp, col) { Object.assign(this, { w, who, n: frames, ramp, col, t: 0 }); }
  update() {
    const { w, t, n, ramp, col } = this, c = w.casters[this.who], P = w.P, r = P.rng, k = t / n;
    const tip = c.tip; c.magic = { k: Math.min(1, k * 2.4), ramp, t: 0 };
    for (let i = 0; i < 3; i++) { const a = r.range(0, TAU), d = r.range(22, 46); P.emit({ x: tip.x + Math.cos(a) * d, y: tip.y + Math.sin(a) * d, tx: tip.x, ty: tip.y, pull: 0.22, swirl: 0.13, drag: 0.94, life: 40, s0: r.range(1.4, 3.6), s1: 1, ramp, a: 0.7, fadeIn: 8 }); }
    for (let i = 0; i < 2; i++) flame(P, tip.x, tip.y, { ramp, s: 3 + k * 6, w: 2, life: 14, vy: -0.2, a: 0.5 });
    if (t % 5 === 0) { const a = r.range(0, TAU); P.emit({ x: c.x + Math.cos(a) * 34, y: 306 + Math.sin(a) * 8, vy: -r.range(0.6, 1.6), life: 34, s0: 1.8, s1: 0.8, ramp, a: 0.8, drag: 1 }); }
    w.light(tip.x, tip.y, 90 + k * 70, col, 0.6 + k * 0.9); w.light(c.x, 300, 90, col, 0.7 * k, 16);
    return ++this.t < n;
  }
}

/** 着弾・爆発。火花は加算、煙と破片は通常。1 つの爆発の中で合成を使い分ける */
export function burst(w, x, y, k, ramp, col, o = {}) {
  const P = w.P, r = P.rng, isFire = ramp === FIRE;
  const n = Math.round(26 * k); for (let i = 0; i < n; i++) { const a = r.range(0, TAU), s = Math.sqrt(r.next()) * 3.1 * Math.sqrt(k); flame(P, x, y, { vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.85 - 0.3, sx: 0.2, sy: 0.2, drag: 0.9, s: 10 * Math.sqrt(k), s1: 2, life: 34 + k * 8, ramp, w: 4 * k, h: 4 * k, a: 0.32, grav: isFire ? -0.03 : 0 }); }
  for (let i = 0; i < 18 * k; i++) spark(P, x, y, r.range(-Math.PI, 0.25) + r.tri() * 0.4, r.range(1.4, 5.4) * Math.sqrt(k), { ramp: isFire ? [FIRE[0], FIRE[0], FIRE[1], FIRE[2]] : ramp });
  ring(P, x, y, 6 * k, 44 * Math.sqrt(k), isFire ? [FIRE[1], FIRE[2]] : ramp, 20, { a: 0.6 }); glint(P, x, y, 24 * Math.sqrt(k), isFire ? [FIRE[0]] : ramp, 10);
  if (y > 262) ring(P, x, 308, 8, 78 * Math.sqrt(k), isFire ? [FIRE[1], FIRE[3]] : ramp, 26, { asp: 0.24, a: 0.6, w0: 0.4 });
  if (isFire && !o.noSmoke) for (let i = 0; i < 9 * k; i++) smoke(P, x + r.tri() * 12 * k, y + r.tri() * 9 * k, { sp: 1.5 * k, vy: -0.55, s: 6 * k, s1: 15 + 6 * k, c: [0.42, 0.38, 0.43], a: 0.62 });
  if (o.debris) for (let i = 0; i < 16 * k; i++) { const a = r.range(-2.7, -0.4), s = r.range(1.8, 5); P.emit({ x, y: 302, vx: Math.cos(a) * s, vy: Math.sin(a) * s, grav: 0.17, drag: 0.99, life: r.range(50, 100), s0: r.range(1, 3), s1: 1, vr: r.tri() * 0.4, kind: 8, solid: true, lit: true, ramp: [[0.52, 0.5, 0.58]], a: 1.6, bounce: 0.35, floor: 306 + r.range(-6, 24) }); }
  w.flashLight(x, y, 190 + 90 * k, col, 2.1 * Math.min(1.5, k), 24); w.shake = Math.max(w.shake, 2.4 * k);
}

/** 盾。受け手が防ぐときに出る六角格子 */
export class Shield {
  constructor(w, who, life = 60) { this.w = w; this.who = who; this.t = 0; this.life = life; this.hit = -9; w.casters[who].setPose('guard'); }
  pulse() { this.hit = this.t; this.life = Math.max(this.life, this.t + 22); }
  update() {
    const c = this.w.casters[this.who], a = Math.min(1, this.t / 8, (this.life - this.t) / 12), ramp = this.who ? PURPLE : FIRE; this.t++;
    const q = this.who ? PURPLE[0] : [1, 0.5, 0.12];
    this.w.extra.push([c.x + c.dir * 7, 264, 47, 53, q[0], q[1], q[2], 0.75 * a, 0, 6, 0, clamp((this.t - this.hit) / 16)]);
    this.w.light(c.x + c.dir * 30, 262, 90, this.who ? LCOL.purple : LCOL.fire, 0.5 * a);
    if (this.t >= this.life) { if (c.pose === 'guard') c.setPose('idle'); return false; } return true;
  }
}

export class Fireball {
  constructor(w, from, to) { Object.assign(this, { w, x: from.x, y: from.y, to, t: 0 }); const d = Math.hypot(to.x - from.x, to.y - from.y); this.n = Math.max(16, Math.round(d / 5.2)); this.from = { ...from }; this.arc = Math.min(26, d * 0.08); w.casters[0].setPose('cast'); }
  update() {
    const { w, from, to, n } = this, k = ++this.t / n, px = this.x, py = this.y; this.x = lerp(from.x, to.x, k); this.y = lerp(from.y, to.y, k) - Math.sin(k * Math.PI) * this.arc;
    const vx = this.x - px, vy = this.y - py, P = w.P, r = P.rng;
    for (let i = 0; i < 7; i++) flame(P, this.x - vx * r.next(), this.y - vy * r.next(), { w: 5, h: 5, vx: -vx * 0.12, vy: -vy * 0.1 - 0.15, s: 10, s1: 1.5, life: 26, a: 0.27 });
    for (let i = 0; i < 3; i++) flame(P, this.x, this.y, { w: 5, h: 5, vx: vx * 0.86, vy: vy * 0.86, s: 13, s1: 6, life: 9, a: 0.24, drag: 0.99 });
    if (r.next() < 0.6) spark(P, this.x, this.y, Math.atan2(-vy, -vx) + r.tri() * 0.9, r.range(0.8, 2.4)); if (this.t % 4 === 0) smoke(P, this.x - vx * 5, this.y, { s: 3, s1: 9, a: 0.3, lk: 0.6 });
    w.light(this.x, this.y, 175, LCOL.fire, 1.7);
    if (k >= 1) { burst(w, to.x, to.y, 1.05, FIRE, LCOL.fire); w.impact(to, 1); w.casters[0].setPose('idle'); return false; } return true;
  }
}
export class Stream {
  constructor(w, to) { this.w = w; this.to = to; this.t = 0; w.casters[0].setPose('cast'); }
  update() {
    const { w, to } = this, c = w.casters[0], P = w.P, r = P.rng, t = ++this.t, on = t < 96, dx = to.x - c.tip.x, dy = to.y - c.tip.y, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + Math.sin(t * 0.11) * 0.05, sp = d / 36;
    if (on) for (let i = 0; i < 10; i++) { const b = a + r.tri() * 0.13, s = sp * r.range(0.85, 1.25); P.emit({ x: c.tip.x + r.tri() * 3, y: c.tip.y + r.tri() * 3, vx: Math.cos(b) * s, vy: Math.sin(b) * s, grav: -0.02, drag: 0.992, life: r.range(26, 44), s0: r.range(3, 5), s1: r.range(12, 19), ramp: FIRE, a: 0.24, wob: 0.03, rot: r.range(0, TAU) }); }
    if (on && t % 2) spark(P, c.tip.x, c.tip.y, a + r.tri() * 0.25, sp * 1.1, { grav: 0.03 }); if (t > 24 && t % 3 === 0 && t < 120) smoke(P, to.x + r.tri() * 26, to.y - 22, { s: 5, s1: 16, a: 0.4 });
    const g = on ? 1 : clamp(1 - (t - 96) / 26); for (const q of [0.12, 0.45, 0.8]) w.light(c.tip.x + dx * q, c.tip.y + dy * q, 130 + q * 50, LCOL.fire, (1 + 0.25 * Math.sin(t * 0.9 + q * 9)) * g * Math.min(1, t / 14));
    if (t === 34) w.impact(to, 0.5); if (t > 34 && t % 12 === 0 && on) w.pulse(1); if (!on) c.setPose('idle'); return t < 124;
  }
}
/** 青の魔弾。単色だけで、重なったところが勝手に淡いシアンになる */
export class Arcane {
  constructor(w, to) { this.w = w; this.t = 0; const c = w.casters[1]; c.setPose('cast'); this.b = [...Array(7)].map((_, i) => { const a = Math.PI / 2 + (i - 3) * 0.55; return { i, x: c.tip.x, y: c.tip.y, vx: Math.cos(a) * -c.dir * -2.2 - c.dir * 1.6 * Math.abs(Math.cos(a)) , vy: -Math.sin(a) * 3.4 * (i % 2 ? 1 : 0.62), d: i * 5, to: { x: to.x + w.P.rng.tri() * 14, y: to.y + w.P.rng.tri() * 18 }, on: true }; }); }
  update() {
    const { w } = this, P = w.P, r = P.rng; this.t++; let live = 0;
    for (const b of this.b) { if (!b.on) continue; live++; if (this.t < b.d) continue; const q = this.t - b.d, dx = b.to.x - b.x, dy = b.to.y - b.y, d = Math.hypot(dx, dy) || 1, h = smooth(8, 44, q) * 0.62; b.vx = (b.vx + dx / d * h) * 0.965; b.vy = (b.vy + dy / d * h) * 0.965; const sp = Math.hypot(b.vx, b.vy); if (sp > 7.5) { b.vx *= 7.5 / sp; b.vy *= 7.5 / sp; } b.x += b.vx; b.y += b.vy;
      for (let i = 0; i < 4; i++) P.emit({ x: b.x - b.vx * i / 4 + r.tri() * 1.4, y: b.y - b.vy * i / 4 + r.tri() * 1.4, vx: b.vx * 0.04, vy: b.vy * 0.04, life: r.range(14, 26), s0: r.range(4, 6.4), s1: 0.8, ramp: BLUE, a: 0.6 });
      P.emit({ x: b.x, y: b.y, life: 3, s0: 10, s1: 7, kind: 3, ramp: BLUE, a: 1 }); if (r.next() < 0.3) spark(P, b.x, b.y, r.range(0, TAU), 0.8, { ramp: BLUE, grav: 0.02 }); w.light(b.x, b.y, 85, LCOL.blue, 0.85);
      if (d < 9 || q > 130) { b.on = false; burst(w, b.x, b.y, 0.36, BLUE, LCOL.blue); w.impact(this.b[3].to, 0.3); } }
    if (this.t === 30) w.casters[1].setPose('idle'); return live > 0;
  }
}
/** 虚空の重力球。黒い核は加算では描けないので通常合成、縁の光だけ加算 */
export class Void {
  constructor(w, to) { this.w = w; this.x = to.x; this.y = Math.min(to.y - 6, 250); this.to = to; this.t = 0; w.casters[1].setPose('raise'); }
  update() {
    const { w, x, y } = this, P = w.P, r = P.rng, t = ++this.t, N = 118, k = smooth(0, 40, t) * (1 - smooth(N - 14, N, t)), R = 21 * k + Math.sin(t * 0.5) * 0.8;
    if (t < N - 6) for (let i = 0; i < 8; i++) { const a = r.range(0, TAU), d = r.range(50, 104); P.emit({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.8, vx: -Math.sin(a) * 1.9, vy: Math.cos(a) * 1.5, tx: x, ty: y, pull: 0.17, swirl: 0.085, drag: 0.965, life: 54, s0: r.range(2, 5.5), s1: 2, ramp: PURPLE, a: 0.5, fadeIn: 12 }); }
    for (let i = 0; i < 7; i++) { const a = r.range(0, TAU); P.emit({ x: x + Math.cos(a) * (R + 2), y: y + Math.sin(a) * (R + 2), vx: -Math.sin(a) * 1.2, vy: Math.cos(a) * 1.2, life: 15, s0: 7.5 * k + 1, s1: 1, ramp: PURPLE, a: 0.5 }); }
    if (R > 2) { w.core.push([x, y, R, R, 0.02, 0.0, 0.05, 1, 0, 10, 0, 0]); w.extra.push([x, y, R * 2.7, R * 0.62, 0.55, 0.15, 1, 0.8, -0.28 + Math.sin(t * 0.03) * 0.1, 2, 0.4, 0.2]); }
    if (t % 9 === 0 && t < N - 20) { const a = r.range(0, TAU); bolt(w, x + Math.cos(a) * 70, y + Math.sin(a) * 50, x + Math.cos(a) * R, y + Math.sin(a) * R, PURPLE, 0.7, 5); }
    w.light(x, y, 210, LCOL.purple, 1.5 * k); if (t === 60) w.impact(this.to, 0.6); if (t > 30 && t % 8 === 0) w.shake = Math.max(w.shake, 0.9);
    if (t === N) { burst(w, x, y, 1.7, PURPLE, LCOL.purple); ring(P, x, y, 6, 120, PURPLE, 30, { a: 0.8, w0: 0.5 }); w.impact(this.to, 1); w.casters[1].setPose('idle'); return false; } return true;
  }
}
/** 稲妻 1 本。中点をずらして折れ線を作り、太く薄い線と細く濃い線を重ねる */
export function bolt(w, x0, y0, x1, y1, ramp, k = 1, life = 6) {
  const r = w.P.rng, pts = [[x0, y0], [x1, y1]]; let disp = Math.hypot(x1 - x0, y1 - y0) * 0.11;
  while (disp > 2.2) { for (let i = pts.length - 1; i > 0; i--) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay) || 1, o = r.range(-1, 1) * disp; pts.splice(i, 0, [(ax + bx) / 2 - (by - ay) / l * o, (ay + by) / 2 + (bx - ax) / l * o]); } disp *= 0.6; }
  w.bolts.push({ pts, ramp, k, t: 0, life });
  return pts;
}
export class Lightning {
  constructor(w, to) { this.w = w; this.to = to; this.t = 0; w.casters[1].setPose('cast'); }
  update() {
    const { w, to } = this, c = w.casters[1], r = w.P.rng, t = this.t++;
    if (t < 44 && t % 4 === 0) { const x = to.x + r.tri() * 9, y = to.y + r.tri() * 14, p = bolt(w, c.tip.x, c.tip.y, x, y, VOLT, 1, 7); for (let i = 0; i < 3; i++) { const q = p[r.int(4, p.length - 8)], a = Math.atan2(y - c.tip.y, x - c.tip.x) + r.tri() * 1.1, l = r.range(24, 62); bolt(w, q[0], q[1], q[0] + Math.cos(a) * l, q[1] + Math.sin(a) * l, VOLT, 0.5, 6); }
      for (let i = 0; i < 7; i++) spark(w.P, x, y, r.range(-Math.PI, 0.4), r.range(1, 4.4), { ramp: VOLT }); glint(w.P, x, y, 26, VOLT, 7); for (let i = 0; i < 5; i++) flame(w.P, x, y, { ramp: VOLT, s: 11, s1: 3, life: 16, w: 8, h: 8, a: 0.4, vy: 0 }); w.shake = Math.max(w.shake, 1.7); }
    const g = t < 48 ? 0.75 + 0.35 * r.next() : clamp(1 - (t - 48) / 14); w.light(to.x, to.y, 210, LCOL.volt, 1.7 * g); w.light((to.x + c.tip.x) / 2, to.y - 10, 200, LCOL.volt, 0.9 * g); w.light(c.tip.x, c.tip.y, 130, LCOL.volt, g);
    if (t === 4) w.impact(to, 0.9); if (t > 8 && t % 10 === 0 && t < 44) w.pulse(0); if (t === 46) c.setPose('idle'); return t < 64;
  }
}
/** 隕石 → 大爆発 */
export class Meteor {
  constructor(w, to) { this.w = w; this.to = to; this.t = 0; this.from = { x: to.x - 210, y: -50 }; w.casters[0].setPose('raise'); }
  update() {
    const { w, to, from } = this, P = w.P, r = P.rng, n = 50, k = ++this.t / n; const gy = Math.max(to.y, 286);
    if (k < 1) { const e = k * k * 0.4 + k * 0.6, x = lerp(from.x, to.x, e), y = lerp(from.y, gy, e), vx = (to.x - from.x) / n, vy = (gy - from.y) / n;
      for (let i = 0; i < 13; i++) flame(P, x - vx * r.range(0, 1.4), y - vy * r.range(0, 1.4), { w: 9, h: 9, vx: -vx * 0.1, vy: -vy * 0.1, s: 15, s1: 3, life: 30, a: 0.22 }); w.core.push([x, y, 8.5, 7.5, 0.3, 0.16, 0.12, 1, k * 9, 8, 0, 0]);
      for (let i = 0; i < 2; i++) spark(P, x, y, Math.atan2(-vy, -vx) + r.tri() * 0.8, r.range(1, 4)); if (this.t % 2) smoke(P, x - vx * 8, y - vy * 8, { s: 6, s1: 16, a: 0.45, lk: 0.7 }); w.light(x, y, 240, LCOL.fire, 1.8); w.extra.push([to.x, 308, 40 * k, 9 * k, 1, 0.3, 0.05, 0.5 * k, 0, 2, 0.2, 0.2]); return true; }
    burst(w, to.x, gy, 2.5, FIRE, LCOL.fire, { debris: true }); ring(P, to.x, gy, 10, 130, [FIRE[1], FIRE[3]], 26, { a: 0.6, w0: 0.35 }); w.impact(to, 1.6); w.embers = { x: to.x, y: 308, t: 150 }; w.casters[0].setPose('idle'); return false;
  }
}
/** 撃ち合い。赤と青紫の光がぶつかる場所は、足し算だけで白く焼ける */
export class Clash {
  constructor(w) { this.w = w; this.t = 0; w.casters[0].setPose('cast'); w.casters[1].setPose('cast'); }
  update() {
    const { w } = this, [A, B] = w.casters, P = w.P, r = P.rng, t = ++this.t, N = 190, g = smooth(0, 16, t) * (1 - smooth(N - 6, N, t)), mx = lerp(A.tip.x, B.tip.x, 0.5 + Math.sin(t * 0.045) * 0.13 + Math.sin(t * 0.021) * 0.07), my = lerp(A.tip.y, B.tip.y, 0.5) + Math.sin(t * 0.07) * 3;
    for (const [c, ramp, base, s] of [[A, FIRE, [1, 0.4, 0.07], 1], [B, PURPLE, [0.34, 0.24, 1], -1]]) { const x0 = c.tip.x, y0 = c.tip.y, L = Math.abs(mx - x0) * Math.min(1, t / 14);
      const x1 = x0 + s * L, y1 = lerp(y0, my, L / Math.abs(mx - x0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, an = Math.atan2(y1 - y0, x1 - x0), h = Math.hypot(x1 - x0, y1 - y0) / 2;
      for (const [wd, al] of [[15, 0.3], [9.5, 0.42], [5.4, 0.5], [2.6, 0.7]]) w.extra.push([cx, cy, h + wd * 0.6, wd * (0.92 + 0.12 * Math.sin(t * 0.8 + wd)), ...base, al * g, an, 7, 0, 0]);
      for (let i = 0; i < 6; i++) { const q = r.next(), sp = r.range(2, 5); P.emit({ x: lerp(x0, x1, q), y: lerp(y0, y1, q) + r.tri() * 9, vx: s * sp, vy: r.tri() * 0.4, life: r.range(10, 24), s0: r.range(2.4, 6), s1: 1, ramp, a: 0.5 }); } w.light(x0, y0, 130, s > 0 ? LCOL.fire : LCOL.purple, 1.1 * g); w.light(cx, cy, 170, s > 0 ? LCOL.fire : LCOL.purple, 1 * g); }
    if (t > 14) { for (let i = 0; i < 5; i++) { const a = r.range(0, TAU); flame(P, mx, my, { ramp: i & 1 ? FIRE : PURPLE, vx: Math.cos(a) * 1.7, vy: Math.sin(a) * 1.7, s: 13, s1: 3, life: 18, w: 5, h: 7, a: 0.36, drag: 0.93 }); }
      for (let i = 0; i < 3; i++) spark(P, mx, my, r.pick([-1, 1]) * Math.PI / 2 + r.tri() * 1.1, r.range(2, 6), { ramp: r.next() < 0.5 ? [FIRE[0], FIRE[1]] : PURPLE }); if (t % 12 === 0) ring(P, mx, my, 8, 46, t % 24 ? PURPLE : [FIRE[1]], 14, { a: 0.5 }); w.light(mx, my, 230, LCOL.white, 1.5 * g); w.shake = Math.max(w.shake, 1.3); }
    if (t === N) { burst(w, mx, my, 1.7, FIRE, LCOL.fire); burst(w, mx, my, 1.4, PURPLE, LCOL.purple); A.hit(0.7); B.hit(0.7); return false; } return true;
  }
}
export { Rng };

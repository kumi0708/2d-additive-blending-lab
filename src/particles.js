// 粒子の動き。ここでは色と α と大きさを決めるだけで、
// 「どう重ねるか」はレンダラーのブレンド設定に任せる。
import { Rng, clamp, lerp, hex, TAU } from './math.js';

// 炎の 4 色。粒子の「生まれたて」から「消えぎわ」の順（中心 → 縁）
export const FIRE = ['#ffa838', '#ff6612', '#cc290a', '#8c120a'].map(hex);
export const BLUE = [[0.1, 0.35, 1.0]];            // 重なると淡いシアンへ
export const PURPLE = [[0.55, 0.15, 1.0]];         // 重なるとピンクへ
export const VOLT = [[0.3, 0.42, 1.0]];
export const GREEN = [[0.25, 0.85, 0.22]];
export const PURE_RED = [[1, 0, 0]];               // 何枚重ねても赤のまま
export const RAMPS = { fire: FIRE, blue: BLUE, purple: PURPLE, volt: VOLT, green: GREEN, red: PURE_RED };

/** 寿命 t（0〜1）での色 */
export function rampAt(ramp, t) {
  const n = ramp.length - 1; if (!n) return ramp[0];
  const k = clamp(t) * n, i = Math.min(n - 1, Math.floor(k)), f = k - i, a = ramp[i], b = ramp[i + 1];
  return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
}

const DEF = { x: 0, y: 0, vx: 0, vy: 0, life: 40, s0: 6, s1: 0, asp: 1, ramp: FIRE, a: 0.6, kind: 0, grav: 0, drag: 0.98, rot: 0, vr: 0, bounce: 0, swirl: 0, solid: false, fadeIn: 0, stretch: 0, par: 0, par1: null, wob: 0, tx: null, ty: 0, pull: 0, floor: 306, lit: false };

export class Particles {
  constructor(seed = 1) { this.rng = new Rng(seed); this.list = []; this.max = 4200; }
  emit(o) { if (this.list.length >= this.max) return null; const p = { ...DEF, ...o, t: 0, seed: this.rng.next() }; this.list.push(p); return p; }
  update() {
    const L = this.list; let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; if (++p.t >= p.life) continue;
      p.vy += p.grav; p.vx *= p.drag; p.vy *= p.drag;
      if (p.wob) p.vx += Math.sin(p.t * 0.21 + p.seed * 40) * p.wob;
      if (p.tx !== null) { const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy) || 1; p.vx += (dx / d) * p.pull - (dy / d) * p.swirl; p.vy += (dy / d) * p.pull + (dx / d) * p.swirl; if (d < 5 && p.pull > 0) continue; }
      p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      if (p.bounce && p.y > p.floor) { p.y = p.floor; p.vy *= -p.bounce; p.vx *= 0.7; p.vr *= 0.6; }
      L[n++] = p;
    }
    L.length = n;
  }
  /** glow = ブレンドを切り替える粒子 / solid = 煙や破片（常に通常合成） */
  write(glow, solid, lightAt) {
    for (const p of this.list) {
      const t = p.t / p.life, s = lerp(p.s0, p.s1, t); if (s < 0.4) continue;
      let c = rampAt(p.ramp, t), a = p.a * (p.fadeIn ? Math.min(1, p.t / p.fadeIn) : 1) * (t > 0.6 ? 1 - ((t - 0.6) / 0.4) * 0.75 : 1);
      let rot = p.rot, rx = s, ry = s * p.asp;
      if (p.stretch) { const v = Math.hypot(p.vx, p.vy); rot = Math.atan2(p.vy, p.vx); rx = s + v * p.stretch; }
      if (p.solid && p.lit) { const l = lightAt(p.x, p.y); c = [c[0] * l[0], c[1] * l[1], c[2] * l[2]]; a = p.a * (1 - t) ** 0.8; }
      (p.solid ? solid : glow).push(p.x, p.y, rx, ry, c[0], c[1], c[2], a, rot, p.kind, p.seed, p.par1 === null ? p.par : lerp(p.par, p.par1, t));
    }
  }
}

// ── 炎の素。焚き火も火炎放射も爆発も、この関数の数と向きを変えているだけ ──────
/** 1 粒の炎。大きく生まれて、上へ加速しながら縮む */
export function flame(P, x, y, o = {}) {
  const r = P.rng, k = o.k ?? 1;
  P.emit({ x: x + r.tri() * (o.w ?? 5), y: y + r.tri() * (o.h ?? 2), vx: (o.vx ?? 0) + r.tri() * (o.sx ?? 0.35), vy: (o.vy ?? -0.7) + r.tri() * (o.sy ?? 0.35), grav: o.grav ?? -0.028, drag: o.drag ?? 0.985, wob: o.wob ?? 0.03, life: (o.life ?? 34) * r.range(0.6, 1.15), s0: (o.s ?? 7) * r.range(0.7, 1.25) * k, s1: (o.s1 ?? 1.2) * k, ramp: o.ramp ?? FIRE, a: o.a ?? 0.5, rot: r.range(0, TAU) });
}
export function spark(P, x, y, ang, sp, o = {}) {
  const r = P.rng; P.emit({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, grav: o.grav ?? 0.09, drag: o.drag ?? 0.975, life: r.range(22, 58) * (o.lk ?? 1), s0: o.s ?? 1.8, s1: 0.8, asp: 0.7, kind: 1, stretch: 1.5, ramp: o.ramp ?? FIRE, a: o.a ?? 0.95, bounce: o.bounce ?? 0.42, floor: 306 + r.range(-8, 22) });
}
/** 煙は「光」ではないので加算しない。solid 側（通常合成）へ */
export function smoke(P, x, y, o = {}) {
  const r = P.rng; P.emit({ x, y, vx: (o.vx ?? 0) + r.tri() * (o.sp ?? 0.5), vy: (o.vy ?? -0.45) + r.tri() * 0.25, grav: -0.004, drag: 0.972, life: r.range(60, 120) * (o.lk ?? 1), s0: (o.s ?? 7) * r.range(0.7, 1.2), s1: (o.s1 ?? 19) * r.range(0.8, 1.2), ramp: [o.c ?? [0.46, 0.43, 0.5]], a: o.a ?? 0.6, kind: 4, solid: true, lit: true, rot: r.range(-0.4, 0.4), vr: r.tri() * 0.01 });
}
export function glint(P, x, y, s, ramp, life = 14, a = 0.9) { P.emit({ x, y, s0: s, s1: s * 0.3, life, kind: 3, ramp, a, drag: 1 }); }
export function ring(P, x, y, s0, s1, ramp, life = 20, o = {}) { P.emit({ x, y, s0, s1, asp: o.asp ?? 1, life, kind: 2, ramp, a: o.a ?? 0.8, par: o.w0 ?? 0.3, par1: o.w1 ?? 0.06, drag: 1 }); }

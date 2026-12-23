// 舞台・2 人の術者・魔法・ライトをまとめて 60fps 固定で進める。
import { Ember, Nox } from './characters.js';
import { Particles, FIRE, BLUE, PURPLE, GREEN, VOLT, RAMPS, flame, spark, smoke } from './particles.js';
import { SPELLS, LCOL, Charge, Shield, Fireball, Stream, Arcane, Void, Lightning, Meteor, Clash, bolt } from './spells.js';
import { Rng, TAU, clamp, smooth } from './math.js';

const MAKE = { fireball: (w, to) => new Fireball(w, w.casters[0].tip, to), stream: (w, to) => new Stream(w, to), arcane: (w, to) => new Arcane(w, to), void: (w, to) => new Void(w, to), bolt: (w, to) => new Lightning(w, to), meteor: (w, to) => new Meteor(w, to), clash: (w) => new Clash(w) };
const RAMP_OF = { fireball: FIRE, stream: FIRE, meteor: FIRE, arcane: BLUE, void: PURPLE, bolt: VOLT };
const COL_OF = { fireball: 'fire', stream: 'fire', meteor: 'fire', arcane: 'blue', void: 'purple', bolt: 'volt' };
const SCRIPT = ['fireball', 'arcane', 'stream', 'bolt', 'clash', 'void', 'meteor'];

export class World {
  constructor(stage, seed = 7) { this.stage = stage; this.reset(seed); }
  reset(seed = 7) {
    this.rng = new Rng(seed); this.P = new Particles(seed * 31 + 5); this.amb = new Particles(seed * 17 + 3);
    this.casters = [new Ember(188, 1), new Nox(532, -1)]; this.casters.forEach((c) => { c.draw(); });
    this.spells = []; this.bolts = []; this.flashes = []; this.lights = []; this.extra = []; this.core = [];
    this.t = 0; this.shake = 0; this.auto = true; this.wait = 50; this.step_ = 0; this.embers = null; this.brush = null; this.shakeXY = [0, 0]; this.fires = true; this.queue = null;
  }
  setStage(s) { this.stage = s; this.amb.list.length = 0; }
  light(x, y, r, c, i, z = 26) { this.lights.push({ x, y, r, c, i, z }); }
  flashLight(x, y, r, c, i, life) { this.flashes.push({ x, y, r, c, i, life, t: 0 }); }
  shieldOf(who) { return this.spells.find((s) => s instanceof Shield && s.who === who); }
  pulse(who) { this.shieldOf(who)?.pulse(); }
  impact(to, k) { this.casters.forEach((c, i) => { if (Math.abs(to.x - c.x) > 48) return; const s = this.shieldOf(i); if (s) s.pulse(); else if (k > 0.45) c.hit(Math.min(1.4, k)); }); }

  /** プレイヤーの操作から呼ぶ。術者がふさがっていたら予約する */
  request(name, to) { this.wait = 170; if (!this.cast(name, to, { quick: true })) this.queue = { name, to }; }
  /** 魔法を使う。to を省くと相手を狙う */
  cast(name, to, { quick = false, shield = false } = {}) {
    const d = SPELLS[name], whos = d.who === 2 ? [0, 1] : [d.who]; if (whos.some((i) => this.casters[i].busy)) return false;
    whos.forEach((i) => {
      const c = this.casters[i], foe = this.casters[1 - i], tgt = to && d.who !== 2 ? to : { x: foe.x - foe.dir * -4, y: 258 };
      c.busy = true; c.dir = tgt.x >= c.x ? 1 : -1; if (d.who === 2) c.dir = i ? -1 : 1; c.setPose(d.pose || 'charge');
      const fire = i === 0, ramp = d.who === 2 ? (fire ? FIRE : PURPLE) : RAMP_OF[name], col = LCOL[d.who === 2 ? (fire ? 'fire' : 'purple') : COL_OF[name]];
      const ch = new Charge(this, i, quick ? Math.min(16, d.charge) : d.charge, ramp, col);
      this.spells.push({ update: () => { if (ch.update()) return true; if (d.who === 2 && i === 1) return false; if (shield) this.spells.push(new Shield(this, 1 - i, name === 'stream' ? 120 : 74)); const s = MAKE[name](this, tgt); this.spells.push({ update: () => { if (s.update()) return true; whos.forEach((q) => { this.casters[q].busy = false; }); return false; } }); return false; } });
    });
    return true;
  }

  step() {
    this.t++; this.lights = []; this.extra = []; this.core = [];
    const { P, rng, stage } = this;
    // 発動中に頼まれた魔法は 1 つだけ覚えておき、手が空いたら使う
    if (this.queue && this.cast(this.queue.name, this.queue.to, { quick: true })) this.queue = null;
    // 自動対戦の進行
    if (this.auto && !this.casters.some((c) => c.busy) && !this.brush && --this.wait <= 0) {
      const n = SCRIPT[this.step_ % SCRIPT.length], sh = n === 'stream' || (this.step_ % 3 === 1);
      this.casters[0].dir = 1; this.casters[1].dir = -1; this.cast(n, null, { shield: sh && n !== 'clash' && n !== 'meteor' }); this.step_++; this.wait = 46;
    }
    for (const c of this.casters) { c.update(); c.draw(); }
    // 常設の火
    if (this.fires) for (const [x, y, k] of stage.fires) {
      for (let i = 0; i < 3; i++) flame(P, x, y, { w: 9 * k, h: 1.5, s: 8.5 * k, s1: 1, vy: -0.8, life: 42, a: 0.3 });
      if (rng.next() < 0.13) spark(P, x + rng.tri() * 7, y - 6, -Math.PI / 2 + rng.tri() * 0.6, rng.range(0.6, 1.7), { grav: -0.012, bounce: 0, lk: 1.5, s: 1 });
      const f = 1 + 0.12 * Math.sin(this.t * 0.31 + x) + 0.09 * Math.sin(this.t * 0.73 + x * 2);
      this.light(x, y - 12, 200, LCOL.fire, 1.35 * f, 34);
    }
    if (this.embers) { const e = this.embers, k = e.t / 150; for (let i = 0; i < 5 * k + 1; i++) flame(P, e.x + rng.tri() * 58, e.y + rng.tri() * 4, { s: 7 * k + 2, life: 26, a: 0.3 }); if (e.t % 5 === 0) smoke(P, e.x + rng.tri() * 45, e.y - 14, { s: 5, s1: 15, a: 0.34 }); this.light(e.x, e.y - 12, 190, LCOL.fire, 1.2 * k); if (--e.t <= 0) this.embers = null; }
    if (this.brush) { // 綿毛ブラシ：押しているあいだ粒子を置くだけ
      const { x, y, px, py, ramp } = this.brush, d = Math.hypot(x - px, y - py), n = clamp(Math.ceil(d / 3), 4, 24), R = RAMPS[ramp];
      for (let i = 0; i < n; i++) { const k = i / n; flame(P, px + (x - px) * k, py + (y - py) * k, { ramp: R, w: 5, h: 5, s: 10, s1: 2, life: 40, a: 0.3, vy: -0.35 }); } if (rng.next() < 0.5) spark(P, x, y, rng.range(0, TAU), rng.range(0.6, 2.4), { ramp: R });
      this.light(x, y, 170, ramp === 'fire' || ramp === 'red' ? LCOL.fire : ramp === 'green' ? [0.35, 1, 0.35] : LCOL[ramp === 'volt' ? 'volt' : ramp], 1.5); this.brush.px = x; this.brush.py = y;
    }
    const n = this.spells.length, keep = []; for (let i = 0; i < this.spells.length; i++) if (this.spells[i].update()) keep.push(this.spells[i]); this.spells = keep; void n;
    this.bolts = this.bolts.filter((b) => ++b.t < b.life);
    this.flashes = this.flashes.filter((f) => { const k = 1 - f.t / f.life; this.light(f.x, f.y, f.r * (0.7 + 0.3 * k), f.c, f.i * k * k); return ++f.t < f.life; });
    // 術者まわりの光
    const [A, B] = this.casters;
    this.light(A.tip.x, A.tip.y, 74, LCOL.fire, 0.75); this.light(B.tip.x, B.tip.y, 74, LCOL.purple, 0.75);
    this.extra.push([A.tip.x, A.tip.y, 9, 9, 1, 0.4, 0.07, 0.5, 0, 0, 0.3, 0], [B.tip.x, B.tip.y + 3, 10, 7, 0.55, 0.15, 1, 0.4, 0, 0, 0.6, 0]);
    for (const e of B.eyes) this.extra.push([e.x, e.y, 6, 4.4, 0.1, 0.45, 1, 0.55, 0, 0, 0.1, 0], [e.x, e.y, 11, 2, 0.1, 0.35, 1, 0.4, 0, 7, 0, 0]);
    if (this.t % 4 === 0) P.emit({ x: B.x + rng.tri() * 17, y: 303 + rng.tri() * 3, vx: rng.tri() * 0.4, vy: -0.25, life: 34, s0: 5, s1: 1, ramp: PURPLE, a: 0.3 });
    for (const c of this.casters) if (c.magic) { const m = c.magic; m.t++; const a = m.k * (m.t < 2 ? 1 : 1 - (m.t - 2) / 26); if (a <= 0) { c.magic = null; continue; } const q = m.ramp[Math.min(1, m.ramp.length - 1)]; for (const s of [1, 0.985]) this.extra.push([c.x, 309, 50 * s * (0.6 + 0.4 * m.k), 14 * s * (0.6 + 0.4 * m.k), q[0], q[1], q[2], 0.8 * a, 0, 5, 0.37, this.t * 0.02]); }
    P.update(); this.motes();
    this.shake *= 0.86; const s = this.shake > 0.25 ? this.shake : 0; this.shakeXY = [Math.round(rng.tri() * s * 1.4), Math.round(rng.tri() * s * 1.4)];
  }
  /** 空気感：蛍・ほこり・花びら */
  motes() {
    const A = this.amb, r = A.rng, k = this.stage.motes; if (this.t === 1) for (let i = 0; i < 260; i++) this.mote(A, r, k, true) || A.update();
    this.mote(A, r, k); A.update();
  }
  mote(A, r, k) {
    if (k === 'firefly' && r.next() < 0.09) A.emit({ x: r.range(0, 720), y: r.range(180, 340), vx: r.tri() * 0.4, vy: r.tri() * 0.2, wob: 0.02, drag: 0.995, life: r.range(140, 320), s0: 3.6, s1: 2.4, ramp: [[0.42, 0.75, 0.14]], a: 0.7, fadeIn: 40 });
    if (k === 'dust' && r.next() < 0.22) A.emit({ x: r.range(60, 720), y: r.range(70, 330), vx: 0.12 + r.tri() * 0.12, vy: 0.05 + r.tri() * 0.08, wob: 0.006, drag: 0.997, life: r.range(160, 340), s0: 1, s1: 1, kind: 9, solid: true, ramp: [[1, 0.93, 0.72]], a: 0.55, fadeIn: 50 });
    if (k === 'petal' && r.next() < 0.17) A.emit({ x: r.range(-60, 660), y: r.next() < 0.6 ? r.range(-10, 90) : -8, vx: r.range(0.35, 0.9), vy: r.range(0.35, 0.7), wob: 0.035, drag: 0.998, grav: 0.0012, life: r.range(260, 480), s0: 1.7, s1: 1.7, asp: 0.62, kind: 9, solid: true, ramp: [r.next() < 0.5 ? [0.97, 0.6, 0.74] : [1, 0.8, 0.87]], a: 1, vr: 0.05 + r.tri() * 0.06 });
  }
  /** 今の状態を 2 つの束に書き出す。glow = ブレンド対象、solid = 常に通常合成 */
  compose(glow, solid) {
    glow.clear(); solid.clear();
    const st = this.stage, base = st.ambient.map((v, i) => v + st.dirCol[i] * 0.55), g = st.lightGain, on = this.lightsOn !== false;
    const at = (x, y) => { const c = [...base]; if (on) for (const l of this.lights) { const q = ((l.x - x) ** 2 + (l.y - y) ** 2) / (l.r * l.r); if (q < 1) { const k = (1 - q) ** 2 * l.i * 0.75 * g; c[0] += l.c[0] * k; c[1] += l.c[1] * k; c[2] += l.c[2] * k; } } return c.map((v) => Math.min(v, 1.7)); };
    this.amb.write(glow, solid, at); this.P.write(glow, solid, at);
    for (const e of this.core) { const l = e[9] === 8 ? at(e[0], e[1]) : [1, 1, 1]; solid.push(e[0], e[1], e[2], e[3], e[4] * l[0], e[5] * l[1], e[6] * l[2], ...e.slice(7)); }
    for (const e of this.extra) glow.push(...e);
    for (const b of this.bolts) { const f = 1 - b.t / b.life, c = b.ramp[0]; for (let i = 0; i < b.pts.length - 1; i++) { const [ax, ay] = b.pts[i], [bx, by] = b.pts[i + 1], x = (ax + bx) / 2, y = (ay + by) / 2, h = Math.hypot(bx - ax, by - ay) / 2, an = Math.atan2(by - ay, bx - ax); for (const [wd, al] of [[9, 0.13], [4.2, 0.34], [1.7, 0.85]]) glow.push(x, y, h + wd * b.k * 0.5, wd * b.k, c[0], c[1], c[2], al * f, an, 7, 0, 0); } }
  }
}
export { smooth, bolt };

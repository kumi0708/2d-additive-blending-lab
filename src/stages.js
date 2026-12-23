// 3 つの舞台。暗い・明るい・とても明るい、で加算合成の効き方が変わる。
//   ruins : 月夜の廃神殿   … cover 0 （素の加算でよい）
//   hall  : 昼の大広間     … cover 0.35
//   sky   : 天空のテラス   … cover 0.6
import { Layer, R, brick, stone, arch, column, cumulus, foliage, tuft, ivy, thickLine, brazier, floorUV } from './paint.js';
import { clamp, lerp, smooth, hash2, noise2, fbm, Rng } from './math.js';

export const SW = 720, SH = 360, WALL = 256, FEET = 306;
const LEAF = R('#12241f', '#1c3a2a', '#2c5636', '#477a42', '#74a352', '#a9c96a');
const GOLD = R('#3a2016', '#6b3f1c', '#a56a22', '#d79a35', '#f4cc62', '#fff0b0');
const IRON = R('#0d0d16', '#1b1c2a', '#2f3144', '#4b4e66', '#75798f', '#a9adbd');

// ═══ 1. 月夜の廃神殿 ═══════════════════════════════════════════════
function ruins() {
  const rng = new Rng(11);
  // 空と月
  const sky = new Layer(SW, SH);
  const SKY = R('#060716', '#090b20', '#0e1230', '#161c45', '#212b5e', '#323f7c', '#4b5897', '#6c75b0', '#9393c4');
  const MOON = R('#8c93b4', '#b0b5cc', '#cfd3e0', '#e9eaee', '#fbf9f0');
  const mx = 372, my = 92, mr = 36;
  sky.each(0, 0, SW, SH, (x, y) => {
    const dm = Math.hypot(x - mx, y - my);
    let t = (y / 250) ** 1.5 * 0.62 + (fbm(x * 0.009 + 4, y * 0.02, 5, 3) - 0.5) * 0.34;
    t += 0.42 * Math.exp(-Math.max(0, dm - mr) / 46);
    // 月に照らされた薄雲
    const c = fbm(x * 0.012 + 9, y * 0.045, 5, 21), cc = smooth(0.52, 0.72, c) * smooth(20, 90, y);
    t += cc * (0.16 + 0.42 * Math.exp(-dm / 120));
    sky.put(x, y, SKY, t, { e: 1 });
    const h = hash2(x, y, 5);
    if (h > 0.9972 && dm > 60 && cc < 0.4 && y < 220) {
      const b = (h - 0.9972) / 0.0028; const col = b > 0.7 ? [1, 0.95, 0.85] : b > 0.35 ? [0.72, 0.8, 1] : [0.45, 0.5, 0.78];
      sky.set(x, y, col, 0, 1);
      if (b > 0.9) for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sky.mix(x + a, y + d, [0.6, 0.68, 0.95], 0.6);
    }
    if (dm < mr) {
      const u = (x - mx) / mr, v = (y - my) / mr; let m = 0.88 - (1 - Math.sqrt(1 - u * u - v * v)) * 0.32;
      for (const [cx, cy, cr] of [[-0.35, -0.2, 0.27], [0.25, 0.3, 0.34], [0.38, -0.4, 0.16], [-0.25, 0.5, 0.15], [0.05, -0.62, 0.12], [-0.62, 0.18, 0.1]]) {
        const d = Math.hypot(u - cx, v - cy) / cr; if (d < 1) m -= 0.24 * (1 - d * d * 0.6); else if (d < 1.2) m += 0.07;
      }
      m += (fbm(x * 0.12, y * 0.12, 3, 8) - 0.5) * 0.24;
      sky.put(x, y, MOON, m, { e: 1, dither: 0.5 });
    }
  });
  // 遠景：山なみと古城
  const far = new Layer(SW, SH);
  const M1 = R('#1a2150', '#222b62', '#2f3a78', '#414d8e'), M2 = R('#0f1436', '#161c46', '#1f2756', '#2c3668');
  const ridge = (x, s, a, b) => a - fbm(x * 0.012, s, 5, s) * b;
  far.each(0, 100, SW, SH, (x, y) => {
    const r1 = ridge(x, 31, 232, 92), r2 = ridge(x + 200, 77, 252, 66);
    if (y > r2) far.put(x, y, M2, 0.6 - (y - r2) / 60 + smooth(210, 256, y) * 0.7 + (noise2(x * 0.3, y * 0.3, 2) - 0.5) * 0.4, { e: 1 });
    else if (y > r1) far.put(x, y, M1, 0.8 - (y - r1) / 70 + smooth(200, 250, y) * 0.4 + (fbm(x * 0.08, y * 0.16, 3, 4) - 0.5) * 0.7, { e: 1 });
  });
  const CAS = R('#0c102c', '#131840', '#1d2452', '#2d3668');
  const tower = (x, top, w, base, roof) => {
    far.each(x - w - 3, top - roof, x + w + 3, base, (px, py) => {
      const u = px - x;
      if (py < top) { if (Math.abs(u) > (w + 2) * (1 - (top - py) / roof)) return; far.put(px, py, CAS, u > 0 ? 0.75 : 0.25, { e: 1, dither: 0.3 }); return; }
      if (Math.abs(u) > w + (py < top + 4 ? 2 : 0)) return;
      if (py < top + 2 && (px & 3) < 2) return;
      const win = Math.abs(u) < 1.2 && (py - top) % 15 > 8 && (py - top) % 15 < 12 && hash2(x, Math.floor((py - top) / 15), 3) > 0.35;
      if (win) far.set(px, py, [1, 0.78, 0.38], 0, 1); else far.put(px, py, CAS, 0.2 + (u / w) * 0.4, { e: 1, dither: 0.4 });
    });
  };
  tower(300, 172, 9, 250, 26); tower(322, 190, 14, 250, 0); tower(342, 158, 7, 250, 32); tower(362, 196, 13, 250, 0); tower(384, 178, 8, 250, 22); tower(404, 200, 10, 250, 14);

  // 近景：崩れた石壁・列柱・床
  const near = new Layer(SW, SH);
  const ST = R('#191a2c', '#272941', '#393c58', '#515571', '#70748d', '#9296a8', '#b8bac4');
  const MOSS = R('#16281f', '#22402b', '#36603a', '#56834a', '#83a95e');
  const top = (x) => {
    const m = Math.abs(x - 360) / 360; const base = lerp(224, 16, smooth(0.26, 0.66, m));
    return Math.floor((base + (fbm(x * 0.03, 2, 3, 12) - 0.5) * 46) / 13) * 13 + (hash2(Math.floor(x / 13), 4, 2) > 0.6 ? 6 : 0);
  };
  const wins = [[92, 62, 122], [628, 62, 122]];
  near.each(0, 0, SW, WALL, (x, y) => {
    if (y < top(x)) return;
    let d = 99; for (const [cx, w, sp] of wins) if (y < 214) d = Math.min(d, arch(x, y, cx, w, sp, true));
    if (d < 0) { // 石の窓枠（トレーサリー）
      const cx = x < 360 ? 92 : 628, u = Math.abs(x - cx);
      const o1 = Math.abs(arch(x, y, cx - 15.5, 29, 134, true)), o2 = Math.abs(arch(x, y, cx + 15.5, 29, 134, true)), c = Math.abs(Math.hypot(x - cx, y - 96) - 10);
      const broken = x > 360 ? y < 150 && x > 628 : y > 160 && x < 92;
      if (!broken && (u < 2 && y > 122 || o1 < 1.7 && y > 100 || o2 < 1.7 && y > 100 || c < 2)) near.put(x, y, ST, 0.45 + (x < cx ? 0.12 : -0.08), { h: 3 });
      return;
    }
    const s = stone(x, y, 26, 13, 5, 0.42);
    let t = s.t, h = s.h, ramp = ST;
    if (d < 8) { const a = Math.floor(Math.atan2(y - 150, x - (x < 360 ? 92 : 628)) * 7); t = 0.55 + (hash2(a, 1, 1) - 0.5) * 0.16 - (d < 1 ? 0.2 : 0) + (d > 6.5 ? -0.2 : 0) + (noise2(x * 0.3, y * 0.3, 2) - 0.5) * 0.2; h = 4.5 - Math.abs(d - 4) * 0.6; }
    else if (d < 10) t -= 0.16;
    if (y - top(x) < 2) t += 0.24;
    // 欠けと苔
    const mo = fbm(x * 0.045, y * 0.06, 4, 33) + smooth(190, 256, y) * 0.16 + smooth(16, 0, y - top(x)) * 0.16;
    if (mo > 0.64) { ramp = MOSS; t = 0.4 + (noise2(x * 0.6, y * 0.6, 8) - 0.5) * 0.9 + (mo - 0.64); h += 1.2; }
    t -= smooth(216, 256, y) * 0.14;
    near.put(x, y, ramp, t, { h });
  });
  // 破れた旗
  const flag = (x0, ramp, seed) => near.each(x0, 58, x0 + 30, 178, (x, y) => {
    const u = (x - x0) / 30, end = 146 + noise2(x * 0.32, 1, seed) * 34;
    if (y > end || (fbm(x * 0.11, y * 0.09, 3, seed) > 0.7 && y > 90)) return;
    const f = Math.sin(u * 9 + y * 0.03); let t = 0.45 + f * 0.24 - (y - 58) / 420;
    const d = Math.hypot((x - x0 - 15), (y - 98) * 0.9); let rr = ramp;
    if (Math.abs(d - 10) < 1.2 || (d < 7 && Math.abs((x - x0 - 15) * (y - 98)) < 6)) { rr = GOLD; t = 0.5 + f * 0.2; }
    if (u < 0.07 || u > 0.93) { rr = GOLD; t = 0.42; }
    near.put(x, y, rr, t, { h: 4 + f * 2.2, dither: 0.4 });
  });
  flag(146, R('#24060f', '#430b18', '#6f1422', '#9c2430', '#c44a45'), 3); flag(544, R('#100a2c', '#1d1550', '#30247a', '#4a3aa4', '#7462cc'), 9);
  near.each(142, 55, 180, 59, (x, y) => near.put(x, y, IRON, 0.7 - (y - 55) * 0.18, { h: 6 }));
  near.each(540, 55, 578, 59, (x, y) => near.put(x, y, IRON, 0.7 - (y - 55) * 0.18, { h: 6 }));
  column(near, 212, 30, WALL + 6, 15, ST, { seed: 4 }); column(near, 508, 106, WALL + 6, 15, ST, { seed: 9, broken: 26 });
  column(near, 24, 0, WALL + 6, 17, ST, { seed: 14 }); column(near, 696, 0, WALL + 6, 17, ST, { seed: 19 });
  for (const [x, y, l] of [[60, 0, 90], [124, 30, 70], [196, 46, 88], [228, 48, 60], [596, 0, 74], [660, 0, 96], [520, 128, 70], [500, 126, 46], [12, 0, 120], [708, 0, 130], [182, 60, 52]]) ivy(near, x, y, l, LEAF, rng);
  // 床：割れた敷石
  const FL = R('#12131f', '#1d1f30', '#2c2f45', '#41455e', '#5d6179', '#7f8397', '#a2a5b2');
  near.each(0, WALL, SW, SH, (x, y) => {
    const f = floorUV(x, y, 360, 196); const tv = f.v / 0.128, row = Math.floor(tv), tu = f.u / 0.3 + (row & 1) * 0.5, col = Math.floor(tu);
    const fu = tu - col, fv = tv - row, id = hash2(col, row, 6);
    const eu = Math.min(fu, 1 - fu) * 0.3 * f.k, ev = Math.min(fv, 1 - fv) * 12;
    let t = 0.4 + (id - 0.5) * 0.22 + (fbm(x * 0.09, y * 0.16, 4, 14) - 0.5) * 0.32, h = 2, g = 0.1, ramp = FL;
    if (eu < 0.9 || ev < 0.8) { t -= 0.26; h = 0; g = 0; } else if (fv > 0.8) t += 0.13;
    const crack = Math.abs(fbm(x * 0.03, y * 0.07, 4, 40) - 0.5); if (crack < 0.008 && id > 0.35) { t -= 0.26; h = 0.4; }
    const wet = fbm(x * 0.013 + 3, y * 0.05, 3, 51);
    if (wet > 0.57) { g = smooth(0.57, 0.64, wet) * 0.95; t = lerp(t, 0.22, g * 0.7); h = 1; if (g > 0.05 && g < 0.35) t += 0.05; }
    const mo = fbm(x * 0.04, y * 0.09, 4, 61); if (mo > 0.63 && g < 0.2) { ramp = MOSS; t = 0.34 + (noise2(x * 0.6, y * 0.8, 8) - 0.5) * 0.7; h = 3; g = 0; }
    t += smooth(WALL, 330, y) * 0.08 - smooth(WALL + 9, WALL, y) * 0.26;
    near.put(x, y, ramp, t, { h, g, tilt: -0.55 });
  });
  for (let i = 0; i < 34; i++) { const x = rng.range(0, SW), y = rng.next() < 0.6 ? WALL + rng.range(1, 6) : rng.range(326, 358); tuft(near, x, y, rng.int(3, 7), rng.range(5, 11), LEAF, rng); }
  // がれき
  for (const [cx, cy, r] of [[488, 262, 11], [534, 266, 8], [472, 268, 6], [236, 266, 7], [250, 270, 4], [600, 264, 7]]) near.each(cx - r, cy - r, cx + r, cy + r * 0.7, (x, y) => {
    const u = (x - cx) / r, v = (y - cy) / r; if (Math.abs(u) + Math.abs(v) * 0.9 > 0.95 + noise2(x * 0.3, y * 0.3, 3) * 0.35) return;
    near.put(x, y, ST, v < -0.3 ? 0.72 : u < 0 ? 0.5 : 0.32, { h: 6 - Math.abs(u) * 4 - Math.abs(v) * 4, dither: 0.5 });
  });
  brazier(near, 282, 224, 270, IRON); brazier(near, 438, 224, 270, IRON);

  // 前景の影絵
  const front = new Layer(900, SH); const DK = R('#04050c', '#070816', '#0b0d20', '#12152e');
  front.each(0, 0, 900, SH, (x, y) => {
    const pw = 164 + fbm(3, y * 0.03, 3, 5) * 10 + (y > 330 ? 7 : 0);
    if (x < pw && y > 150 + fbm(x * 0.07, 1, 3, 9) * 46) front.put(x, y, DK, 0.2 + (x > pw - 4 ? 0.7 : 0) + Math.cos(x * 0.55) * 0.12 + (noise2(x * 0.2, y * 0.2, 1) - 0.5) * 0.5);
    else if (y > 352 - fbm(x * 0.02, 5, 3, 7) * 14 * smooth(0, 300, Math.abs(x - 450))) front.put(x, y, DK, 0.3);
  });
  for (let i = 0; i < 90; i++) { const x = rng.next() < 0.5 ? rng.range(90, 330) : rng.range(570, 810); tuft(front, x, 359, rng.int(3, 6), rng.range(12, 34) * smooth(130, 340, Math.abs(x - 450)) + 4, DK, rng); }
  for (const [x, l] of [[738, 96], [752, 150], [764, 90], [779, 190], [796, 150], [722, 44], [708, 30]]) ivy(front, x, 0, l, DK, rng);
  return {
    id: 'ruins', cover: 0, wall: WALL, feet: FEET, vignette: 0.55, bump: 1, lightGain: 1, steps: 14,
    ambient: [0.36, 0.40, 0.66], dir: norm([0.15, -0.62, 0.62]), dirCol: [0.22, 0.27, 0.42], shafts: null,
    src: [[sky, 0.12, 24], [far, 0.35, 20], [near, 1, 0]], frontSrc: [front, 1.35, 76],
    fires: [[282, 222, 1], [438, 222, 1]], motes: 'firefly',
  };
}

// ═══ 2. 昼の大広間 ═════════════════════════════════════════════════
function hall() {
  const rng = new Rng(23);
  const out = new Layer(SW, SH);
  const SKY = R('#7fb6e6', '#98c8ee', '#b4daf4', '#d0eaf9', '#e8f6fc'), CL = R('#a9c4e2', '#c6d9ee', '#dfebf7', '#f3f8fd', '#ffffff');
  out.each(0, 0, SW, SH, (x, y) => out.put(x, y, SKY, y / 210, { e: 1 }));
  cumulus(out, 200, 190, 190, 104, CL, 5); cumulus(out, 400, 200, 240, 126, CL, 6, { n: 34 }); cumulus(out, 580, 186, 190, 92, CL, 8);
  const HL = R('#4f8a6a', '#6ba57a', '#8cc08e', '#b3d9a8');
  out.each(0, 150, SW, SH, (x, y) => { const r = 200 - fbm(x * 0.012, 3, 4, 3) * 34; if (y > r) out.put(x, y, HL, 0.75 - (y - r) / 60 + (noise2(x * 0.4, y * 0.4, 2) - 0.5) * 0.5, { e: 1 }); });

  const L = new Layer(SW, SH);
  const LIME = R('#6b5a58', '#8d7a70', '#b09c88', '#cdbca2', '#e4d6bb', '#f4ead4', '#fffaea');
  const WOOD = R('#2a1714', '#45261c', '#673c28', '#8b5737', '#b07a4c', '#d2a271');
  const wx = [180, 360, 540], ww = 92, sp = 92, wb = 200;
  // 石のアーチと窓（窓の奥は抜いて、外の空を見せる）
  L.each(0, 0, SW, WALL, (x, y) => {
    let d = 999, cx = 0; for (const c of wx) { const k = y <= wb ? arch(x, y, c, ww, sp, false) : 999; if (k < d) { d = k; cx = c; } }
    if (d < 0) {
      const u = x - cx, rad = Math.hypot(u, y - sp); let frame = false, glass = null;
      if (y < sp) { // 上のばら窓：色ガラス
        const a = Math.atan2(y - sp, u), k = Math.floor((a + Math.PI) / (Math.PI / 8)), fr = ((a + Math.PI) / (Math.PI / 8)) - k;
        frame = Math.abs(rad - 40) < 1 || Math.abs(rad - 24) < 1 || Math.abs(rad - 10) < 1 || (rad > 10 && Math.min(fr, 1 - fr) * rad * 0.39 < 0.8);
        const pal = rad > 40 ? ['#ffd873', '#ffbf5a'] : rad > 24 ? ['#e8674f', '#5b9de0', '#f0b54a', '#62b58c'] : rad > 10 ? ['#8f7be0', '#f08a6a'] : ['#fff3b8'];
        glass = pal[(k + (rad > 24 ? 1 : 0)) % pal.length];
      } else frame = Math.abs(u) < 1.6 || Math.abs(Math.abs(u) - 23) < 0.9 || (y - sp) % 27 < 1.6 || y > wb - 4;
      if (d > -3) frame = true;
      if (frame) L.put(x, y, GOLD, 0.42 + (u < 0 ? 0.14 : 0), { h: 2, dither: 0.2 });
      else if (glass) { const c = R(glass)[0], n = 0.84 + noise2(x * 0.3, y * 0.3, 3) * 0.26; L.set(x, y, [c[0] * n + 0.06, c[1] * n + 0.06, c[2] * n + 0.06], 0, 1); }
      else if ((x + y * 2 + cx) % 57 < 5) L.set(x, y, [0.93, 0.98, 1], 0, 1); // ガラスの反射
      return;
    }
    let s = stone(x, y, 36, 18, 7, 0.68, 0.1), t = s.t, h = s.h * 0.7;
    if (d < 12) { // 窓枠の石
      const a = y < sp ? Math.floor(Math.atan2(y - sp, x - cx) * 6.05) : Math.floor(y / 16) + 40;
      t = 0.74 + (hash2(a, cx, 1) - 0.5) * 0.12; const f = y < sp ? (Math.atan2(y - sp, x - cx) * 6.05) % 1 : (y % 16) / 16;
      if (Math.abs(f) < 0.07) t -= 0.2; if (d < 2) t -= 0.3; else if (d > 10) t += 0.1; h = 5 - Math.abs(d - 6) * 0.4;
    } else if (d < 15) t -= 0.18;
    if (y > wb + 1 && y < wb + 8 && Math.abs(x - cx) < 60) { t = y < wb + 3 ? 0.95 : 0.6; h = 6; }
    if (y < 30) { // 天井近くの飾り縁
      t = [0.5, 0.62, 0.72, 0.9, 0.55][Math.floor(y / 6)] ?? 0.5; h = y * 0.3; if (y > 17 && y < 24 && x % 12 < 6) t = 0.42;
    }
    t -= smooth(80, 0, y) * 0.12;
    L.put(x, y, LIME, t, { h, dither: 0.4 });
  });
  // 腰板
  L.each(0, 214, SW, WALL, (x, y) => {
    const p = x % 40, q = y - 214; let t = 0.5 + (fbm(x * 0.05, y * 0.4, 3, 4) - 0.5) * 0.4, h = 2;
    if (q < 4) { t = q < 1 ? 0.95 : 0.62; h = 5; } else if (q > 36) { t = 0.36; h = 4; }
    else { const e = Math.min(p - 5, 35 - p, q - 9, 33 - q); if (e < 0) { t += 0.05; h = 4; } else if (e < 2) { t += p < 20 && q < 24 ? -0.28 : 0.2; h = 3 - e; } else { t -= 0.08; h = 1.5; } }
    L.put(x, y, WOOD, t, { h, g: 0.1, dither: 0.5 });
  });
  for (const c of [90, 270, 450, 630]) column(L, c, 26, WALL + 4, 16, LIME, { capRamp: GOLD, seed: c, rough: 0.1 });
  // 紋章の旗
  const RED = R('#4d0f1d', '#7a1a28', '#a92a33', '#cf4640', '#ea7660');
  for (const c of [90, 270, 450, 630]) L.each(c - 14, 58, c + 15, 178, (x, y) => {
    const u = x - c, end = 164 - Math.abs(u) * 0.95 + 8; if (y > end) return;
    const f = Math.sin(u * 0.42 + 0.6); let t = 0.52 + f * 0.2 - (y - 58) / 500, r = RED;
    const a = Math.atan2(y - 100, u), d = Math.hypot(u, y - 100);
    if (d < 5.5 || (d < 11 && Math.cos(a * 8) > 0.35 && d > 6.5)) { r = GOLD; t = 0.72 + f * 0.12; }
    if (Math.abs(u) > 12 || y > end - 3) { r = GOLD; t = 0.6 + f * 0.12; } if (y < 61) { r = GOLD; t = 0.85 - (y - 58) * 0.2; }
    L.put(x, y, r, t, { h: 7 + f * 1.6, dither: 0.4 });
  });
  // シャンデリア
  const chand = (cx, cy, rx) => {
    for (let y = 0; y < cy - 14; y++) if (y % 4 < 3) L.put(cx + (y % 8 < 4 ? 0 : 1), y, GOLD, 0.55, { h: 5 });
    L.each(cx - rx - 2, cy - 18, cx + rx + 3, cy + 12, (x, y) => {
      const u = (x - cx) / rx, e = Math.hypot(u, (y - cy) / 6.5);
      if (Math.abs(e - 0.94) < 0.12) L.put(x, y, GOLD, y > cy ? 0.72 - u * 0.25 : 0.32, { h: 7 });
      else if (Math.abs(Math.abs(x - cx) - (y - cy + 16) * (rx / 17)) < 1 && y < cy) L.put(x, y, GOLD, 0.5, { h: 6 });
    });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.2, x = cx + Math.cos(a) * rx * 0.94, y = cy + Math.sin(a) * 6; for (let j = 0; j < 7; j++) { L.put(x, y - j, LIME, 0.9 - j * 0.02, { h: 8 }); L.put(x + 1, y - j, LIME, 0.6, { h: 8 }); } L.set(x, y - 8, [1, 0.93, 0.6], 8, 1); L.set(x, y - 9, [1, 0.75, 0.32], 8, 1); L.set(x + 1, y - 8, [1, 0.82, 0.42], 8, 1); }
  };
  chand(225, 52, 26); chand(495, 52, 26);
  // 大理石の床。壁の絵を折り返して映り込みを焼き込む
  const MA = R('#8a7c80', '#a99b98', '#c6b9ae', '#ddd2c2', '#efe7d8', '#fdf8ee'), MB = R('#5a4350', '#7a5a62', '#9c7674', '#bd9688', '#d8b6a2', '#ecd3c0');
  L.each(0, WALL, SW, SH, (x, y) => {
    const f = floorUV(x, y, 360, 196), tu = f.u / 0.27, tv = f.v / 0.13, c = Math.floor(tu), r = Math.floor(tv), fu = tu - c, fv = tv - r;
    const dark = (c + r) & 1; const e = Math.min(Math.min(fu, 1 - fu) * 0.27 * f.k, Math.min(fv, 1 - fv) * 11);
    const vein = Math.abs(fbm(x * 0.022 + r * 3, y * 0.05 + c * 5, 5, 70 + dark) - 0.5);
    let t = 0.62 + (hash2(c, r, 3) - 0.5) * 0.1 + (vein < 0.018 ? (dark ? 0.18 : -0.2) : 0) + (fbm(x * 0.05, y * 0.1, 3, 6) - 0.5) * 0.2;
    if (e < 0.8) t -= 0.22;
    t += smooth(WALL, 340, y) * 0.08 - smooth(WALL + 10, WALL, y) * 0.22;
    L.put(x, y, dark ? MB : MA, t, { h: e < 0.8 ? 0.6 : 1, g: 0.95, tilt: -0.55, dither: 0.4 });
    const ry = Math.floor(WALL - (y - WALL) * 1.9); if (ry > 0) {
      const src = L.a[ry * SW + x] ? L.get(x, ry) : out.get(x, ry); L.mix(x, y, src, 0.26 * (1 - smooth(WALL, SH, y) * 0.75));
    }
  });
  const BR = R('#3a2016', '#6b3f1c', '#a56a22', '#d79a35', '#f4cc62', '#fff0b0');
  brazier(L, 300, 220, 270, BR); brazier(L, 420, 220, 270, BR);
  // 鉢植え
  for (const cx of [45, 675]) { foliage(L, cx, 206, 24, LEAF, cx); foliage(L, cx - 9, 188, 16, LEAF, cx + 1); foliage(L, cx + 10, 190, 15, LEAF, cx + 2);
    L.each(cx - 16, 226, cx + 17, 268, (x, y) => { const w = 15 - (y - 226) * 0.13, u = (x - cx) / w; if (Math.abs(u) > 1) return; L.put(x, y, LIME, (y < 230 ? 0.85 : 0.6) - u * 0.32 + ((y === 240 || y === 241) ? -0.25 : 0), { h: Math.sqrt(1 - u * u) * 10 }); }); }

  // 前景：深紅のカーテン
  const front = new Layer(900, SH); const CU = R('#1d0610', '#34091a', '#541325', '#7c2233', '#a43c44');
  front.each(0, 0, 900, SH, (x, y) => {
    const e = x < 450 ? x : 899 - x, tie = Math.abs(y - 214) / 100, w = 142 + Math.min(1, tie * tie) * 34 + Math.sin(y * 0.03) * 2;
    if (y < 9 + Math.abs(Math.sin(x * 0.0349)) * 9) { front.put(x, y, y > 6 + Math.abs(Math.sin(x * 0.0349)) * 9 ? GOLD : CU, 0.42 + Math.sin(x * 0.0698 * 2) * 0.16 + (y > 6 + Math.abs(Math.sin(x * 0.0349)) * 9 ? 0.05 : 0), { dither: 0.4 }); return; }
    if (e > w) return;
    if (Math.abs(y - 214) < 4) { front.put(x, y, GOLD, 0.6 - Math.abs(y - 213) * 0.1); return; }
    front.put(x, y, e > w - 3 ? GOLD : CU, 0.4 + Math.sin((e / w) * 52 + y * 0.004) * 0.3 - (e > w - 3 ? 0 : 0.05), { dither: 0.5 });
  });
  return {
    id: 'hall', cover: 0.35, wall: WALL, feet: FEET, vignette: 0.3, bump: 0.9, lightGain: 0.3, steps: 30,
    ambient: [0.76, 0.745, 0.76], dir: norm([-0.35, -0.62, 0.7]), dirCol: [0.27, 0.25, 0.2],
    shafts: { x: [130, 310, 490], w: 40, k: 1, c: [0.17, 0.145, 0.09] },
    src: [[out, 0.4, 24], [L, 1, 0]], frontSrc: [front, 1.3, 78], fires: [[300, 218, 1.3], [420, 218, 1.3]], motes: 'dust',
  };
}

// ═══ 3. 天空のテラス ════════════════════════════════════════════════
function skyTerrace() {
  const rng = new Rng(37);
  const sky = new Layer(SW, SH);
  const SKY = R('#8cc4ee', '#a2d2f3', '#b9e0f6', '#cfebf8', '#e2f4f7', '#f3f8ee', '#fdf6e2');
  const CL = R('#a6bfe0', '#c3d6ee', '#dde8f6', '#f2f6fb', '#ffffff'), CP = R('#a9abd6', '#c4bfe2', '#dfd0e8', '#f3e2ec', '#fffaf4');
  const sx = 520, sy = 70;
  sky.each(0, 0, SW, SH, (x, y) => {
    const d = Math.hypot(x - sx, y - sy); let t = y / 270 + 0.62 * Math.exp(-d / 70);
    t += smooth(0.55, 0.72, fbm(x * 0.008, y * 0.05, 4, 15)) * 0.2;
    if (d < 21) sky.set(x, y, [1, 0.99, 0.92], 0, 1); else sky.put(x, y, SKY, t, { e: 1 });
  });
  cumulus(sky, 140, 238, 330, 170, CP, 41, { n: 44 }); cumulus(sky, 600, 244, 330, 148, CP, 47, { n: 42, sx: -0.3 }); cumulus(sky, 370, 252, 300, 88, CL, 44, { n: 34 });
  const isl = new Layer(SW, SH);
  const ROCK = R('#5c5878', '#7a7390', '#9a8fa3', '#bdaeb4', '#dccbc6'), GRS = R('#4b8a5c', '#66a765', '#8cc474', '#b8dc8c', '#dff0ac');
  const island = (cx, cy, w, seed, tk) => {
    const tint = [0.76, 0.88, 0.96];
    isl.each(cx - w, cy - 6, cx + w, cy + w * 1.3, (x, y) => {
      const u = (x - cx) / w, topY = cy - Math.cos(u * 1.5) * 3; const dep = w * 1.05 * Math.pow(1 - Math.abs(u), 0.75) * (0.45 + 0.85 * fbm(x * 0.09, 1, 3, seed));
      if (y < topY || y > topY + dep) return;
      const g = 4 + noise2(x * 0.4, 2, seed) * 5;
      if (y < topY + g) isl.put(x, y, GRS, 0.9 - (y - topY) / g * 0.55 - u * 0.12, { e: 1, tint, tk, dither: 0.3 });
      else isl.put(x, y, ROCK, 0.6 - u * 0.36 - (y - topY) / dep * 0.35 + (fbm(x * 0.2, y * 0.07, 3, seed + 2) - 0.5) * 0.7, { e: 1, tint, tk, dither: 0.4 });
    });
  };
  const temple = (cx, by, s, tk) => {
    const WH = R('#a7b0cc', '#c9cfe2', '#e6eaf3', '#ffffff'), tint = [0.8, 0.9, 0.97];
    isl.each(cx - 12 * s, by - 20 * s, cx + 12 * s, by, (x, y) => {
      const u = (x - cx) / s, v = (by - y) / s; if (v > 12) { if (Math.abs(u) > 11 * (1 - (v - 12) / 6)) return; isl.put(x, y, WH, 0.85 - (u > 0 ? 0.2 : 0), { e: 1, tint, tk, dither: 0.2 }); return; }
      if (v > 10 || v < 1.6) { if (Math.abs(u) < 11) isl.put(x, y, WH, 0.72, { e: 1, tint, tk, dither: 0.2 }); return; }
      if (((u + 30) % 4.4) < 1.9 && Math.abs(u) < 10.4) isl.put(x, y, WH, 0.92 - ((u + 30) % 4.4) * 0.25, { e: 1, tint, tk, dither: 0.2 }); else if (Math.abs(u) < 9.5) isl.put(x, y, WH, 0.05, { e: 1, tint, tk });
    });
  };
  const fall = (x0, y0, len, w, tk) => isl.each(x0, y0, x0 + w, y0 + len, (x, y) => {
    const q = (y - y0) / len; if (hash2(x, Math.floor(y / 5), 3) < q * 0.85) return; isl.put(x, y, CL, 0.72 + (hash2(x, 1, 2) - 0.5) * 0.6, { e: 1, tint: [0.85, 0.94, 1], tk });
  });
  island(505, 150, 58, 3, 0.34); temple(512, 147, 1.35, 0.28); foliage(isl, 474, 140, 9, GRS, 3, { e: 1, tint: [0.8, 0.9, 0.97], tk: 0.3 }); foliage(isl, 540, 141, 8, GRS, 5, { e: 1, tint: [0.8, 0.9, 0.97], tk: 0.3 }); fall(488, 152, 86, 6, 0.1);
  island(330, 118, 32, 8, 0.52); foliage(isl, 324, 110, 9, GRS, 9, { e: 1, tint: [0.82, 0.92, 0.98], tk: 0.45 }); fall(340, 120, 52, 3, 0.3);
  island(632, 88, 26, 12, 0.56); temple(632, 86, 0.8, 0.5); island(412, 196, 24, 17, 0.45); foliage(isl, 412, 190, 8, GRS, 19, { e: 1, tint: [0.82, 0.92, 0.98], tk: 0.4 });
  for (const [x, y] of [[250, 92], [264, 86], [280, 95], [440, 70], [452, 76]]) for (const [dx, dy] of [[-3, -1], [-2, -2], [-1, -1], [0, 0], [1, -1], [2, -2], [3, -1]]) isl.set(x + dx, y + dy, [0.42, 0.5, 0.68], 0, 1);

  const L = new Layer(SW, SH);
  const MAR = R('#777ba0', '#979cbc', '#b6bad2', '#d0d4e3', '#e8ebf2', '#ffffff'), BLO = R('#a64a78', '#cc6c96', '#e892b2', '#f8b9cd', '#ffdbe4', '#fff3f4'), BARK = R('#2e1f2a', '#4a3138', '#6d4a49', '#93695d', '#b98d77');
  // 桜の木（欄干の奥）
  thickLine(L, 128, 262, 116, 176, 13, 9, BARK, 1); thickLine(L, 116, 178, 70, 116, 8, 5, BARK, 2); thickLine(L, 117, 180, 168, 122, 7, 4, BARK, 3); thickLine(L, 114, 170, 112, 96, 5, 3, BARK, 4); thickLine(L, 160, 130, 214, 104, 4, 2, BARK, 5); thickLine(L, 80, 126, 26, 104, 4, 2, BARK, 6);
  for (const [x, y, r, s] of [[60, 70, 34, 1], [112, 52, 40, 2], [166, 66, 34, 3], [26, 96, 28, 4], [212, 92, 25, 5], [86, 100, 25, 6], [142, 98, 25, 7], [192, 60, 24, 8], [38, 48, 28, 9], [236, 108, 14, 10], [186, 112, 16, 11], [14, 122, 18, 12]]) foliage(L, x, y, r, BLO, s);
  // 欄干
  L.each(0, 206, SW, WALL + 2, (x, y) => {
    const q = y - 206;
    if (q < 9) { L.put(x, y, MAR, q < 2 ? 1 : q < 6 ? 0.78 : 0.42, { h: 6 - Math.abs(q - 4) }); return; }
    if (q > 42) { L.put(x, y, MAR, q < 44 ? 0.95 : 0.66, { h: 5 }); return; }
    const u = ((x + 6) % 16) - 8, v = (q - 9) / 33, w = 2.4 + Math.sin(v * Math.PI) ** 2 * 3.1 * (v < 0.62 ? 1 : 0.55) + (Math.abs(v - 0.07) < 0.06 || v > 0.92 ? 1.6 : 0);
    if (Math.abs(u) <= w) { const k = u / (w + 0.5); L.put(x, y, MAR, 0.68 - k * 0.42, { h: Math.sqrt(1 - k * k) * 5, dither: 0.4 }); }
  });
  const post = (cx) => L.each(cx - 14, 196, cx + 15, WALL + 5, (x, y) => { const u = Math.abs(x - cx), w = y < 202 || y > WALL ? 14 : 11; if (u > w) return; let t = x < cx - w + 3 ? 0.98 : x > cx + w - 3 ? 0.45 : 0.76; if (y < 198) t = 1; if (y > 212 && y < 244 && u < 7) t = (y === 213 || x === cx - 6) ? 0.4 : 0.66; L.put(x, y, MAR, t, { h: Math.min(4, (w - u)) + 5, dither: 0.4 }); });
  for (const c of [292, 428, 574]) post(c);
  // 門柱
  for (const c of [646, 700]) column(L, c, 40, WALL + 6, 13, MAR, { capRamp: GOLD, seed: c, rough: 0.08 });
  L.each(622, 14, SW, 42, (x, y) => { const q = y - 14; let t = q < 3 ? 1 : q < 8 ? 0.7 : q < 22 ? 0.82 : 0.52; let r = MAR; if (q > 9 && q < 20) { const m = Math.abs(((x + q * 0.6) % 14) - 7) + Math.abs(q - 14.5); if (m < 5.5 && m > 3.6) { r = GOLD; t = 0.65; } } if (x < 624) t -= 0.2; L.put(x, y, r, t, { h: 7, dither: 0.4 }); });
  const ROSE = R('#8d2a50', '#c04870', '#e87a98', '#ffc0ce');
  for (const [x, y, l] of [[628, 40, 96], [640, 40, 60], [662, 42, 84], [686, 42, 70], [710, 42, 100], [674, 42, 40], [560, 214, 34], [310, 214, 30], [410, 214, 28], [462, 215, 26], [350, 215, 22]]) ivy(L, x, y, l, GRS, rng, ROSE);
  // 白い石のテラス（中央に円形のモザイク）
  const T1 = R('#a4a3bd', '#bdbdd0', '#d3d5e0', '#e6e8ec', '#f5f6f4', '#ffffff'), T2 = R('#7f9ec4', '#9cb8d6', '#bad0e4', '#d6e4ee', '#edf4f6'), TG = R('#a37c4a', '#c9a262', '#e4c486', '#f6e2b2');
  L.each(0, WALL + 2, SW, SH, (x, y) => {
    const f = floorUV(x, y, 360, 196), tu = f.u / 0.31, tv = f.v / 0.14, c = Math.floor(tu), r = Math.floor(tv), fu = tu - c, fv = tv - r;
    let t = 0.7 + (hash2(c, r, 8) - 0.5) * 0.14 + (fbm(x * 0.06, y * 0.12, 4, 9) - 0.5) * 0.24, ramp = T1, g = 0.3;
    if (Math.min(fu, 1 - fu) * 0.31 * f.k < 0.8 || Math.min(fv, 1 - fv) * 11 < 0.7) t -= 0.26;
    const mu = (x - 360) / 150, mv = (y - 309) / 41, md = Math.hypot(mu, mv), ma = Math.atan2(mv, mu);
    if (md < 1) { g = 0.5; const st = Math.abs(((ma * 8 / Math.PI + 32) % 2) - 1);
      if (md > 0.95 || Math.abs(md - 0.8) < 0.02 || Math.abs(md - 0.3) < 0.03) { ramp = TG; t = 0.62; }
      else if (md > 0.82) { ramp = T2; t = ((ma * 24 / Math.PI + 96) % 2) < 1 ? 0.75 : 0.35; }
      else if (md > 0.3 && st > 0.25 + md * 0.75) { ramp = T2; t = 0.45 + (hash2(x >> 1, y, 2) - 0.5) * 0.2; }
      else if (md < 0.27) { ramp = TG; t = 0.8; } }
    t += -smooth(WALL + 10, WALL, y) * 0.3;
    L.put(x, y, ramp, t, { h: 1, g, tilt: -0.55, dither: 0.4 });
  });
  for (let i = 0; i < 260; i++) { const x = rng.range(0, 330) * (rng.next() < 0.6 ? 1 : 2.1), y = rng.range(WALL + 4, SH); L.put(x, y, BLO, rng.range(0.5, 1), { dither: 0 }); if (rng.next() < 0.5) L.put(x + 1, y, BLO, 0.4, { dither: 0 }); }
  for (let i = 0; i < 22; i++) { const x = rng.range(0, SW); if (Math.abs(x - 360) < 130) continue; tuft(L, x, rng.next() < 0.7 ? WALL + 5 : 358, rng.int(3, 7), rng.range(5, 10), GRS, rng); }
  brazier(L, 292, 184, 199, GOLD); brazier(L, 428, 184, 199, GOLD);

  const front = new Layer(900, SH); const F1 = R('#8a3f68', '#b45a84', '#d67fa2', '#f0a8c0', '#ffd2de'), FB = R('#2a1c28', '#432b36', '#604049');
  thickLine(front, 899, 4, 662, 50, 9, 2, FB, 3); thickLine(front, 760, 32, 716, 92, 4, 1, FB, 4);
  for (const [x, y, r, s] of [[800, 14, 36, 1], [752, 24, 26, 2], [708, 36, 20, 3], [668, 48, 14, 4], [714, 86, 14, 5], [792, 58, 20, 6], [738, 62, 13, 7], [726, 8, 18, 8], [690, 14, 12, 9]]) foliage(front, x, y, r, F1, s);
  const FG = R('#2f5f52', '#437c5c', '#639c64', '#8cbc74');
  for (let i = 0; i < 80; i++) { const x = rng.next() < 0.6 ? rng.range(90, 330) : rng.range(570, 810); tuft(front, x, 359, rng.int(3, 6), rng.range(8, 28) * smooth(140, 340, Math.abs(x - 450)) + 3, FG, rng); }
  return {
    id: 'sky', cover: 0.6, wall: WALL + 2, feet: FEET, vignette: 0.12, bump: 0.8, lightGain: 0.24, steps: 34,
    ambient: [0.79, 0.81, 0.89], dir: norm([0.45, -0.62, 0.64]), dirCol: [0.2, 0.18, 0.12], shafts: null,
    src: [[sky, 0.1, 30], [isl, 0.3, 24], [L, 1, 0]], frontSrc: [front, 1.3, 78], fires: [[292, 182, 1.15], [428, 182, 1.15]], motes: 'petal',
  };
}

function norm(v) { const l = Math.hypot(...v); return v.map((c) => c / l); }
export const STAGE_IDS = ['ruins', 'hall', 'sky'];
const PAINTERS = { ruins, hall, sky: skyTerrace };

/** 描いて GPU へ送る（1 回だけ） */
export function buildStage(id, renderer) {
  const s = PAINTERS[id]();
  const fin = s.src.map(([l, par, base]) => ({ ...l.finish(s.bump), par, base }));
  // ボタン用の縮小画像
  s.thumb = new Uint8ClampedArray(128 * 72 * 4);
  for (let y = 0; y < 72; y++) for (let x = 0; x < 128; x++) for (const l of fin) { const j = (y * 5 * l.w + Math.round(l.base + 40 * l.par) + x * 5) * 4; if (l.alb[j + 3]) for (let c = 0; c < 4; c++) s.thumb[(y * 128 + x) * 4 + c] = l.alb[j + c] * (c < 3 && id === 'ruins' ? 0.72 : 1); }
  s.layers = fin.map((l) => ({ tex: renderer.upload(l), par: l.par, base: l.base }));
  s.front = { tex: renderer.upload(s.frontSrc[0].finish(1)), par: s.frontSrc[1], base: s.frontSrc[2] };
  s.src = s.frontSrc = null;
  return s;
}

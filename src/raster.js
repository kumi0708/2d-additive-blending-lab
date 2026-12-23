// キャラクター用の小さなソフトウェアラスタライザー（128×128）。
// 形を置くたびに「素材・明るさ・法線・部位番号」を記録し、最後にランプで色を引く。
// 毎フレーム関節から描き直すので、回転や布の揺れでドットが崩れない。
import { clamp, hex, bayer } from './math.js';

const N = 128;
export class Raster {
  constructor(palettes) {
    this.mats = Object.keys(palettes); this.pal = this.mats.map((k) => palettes[k].map(hex));
    this.id = Object.fromEntries(this.mats.map((k, i) => [k, i + 1]));
    this.m = new Uint8Array(N * N); this.s = new Float32Array(N * N); this.nx = new Float32Array(N * N); this.ny = new Float32Array(N * N);
    this.pt = new Uint8Array(N * N); this.e = new Float32Array(N * N);
    this.alb = new Uint8Array(N * N * 4); this.nrm = new Uint8Array(N * N * 4);
    this.part = 0;
  }
  clear() { this.m.fill(0); this.e.fill(0); this.pt.fill(0); this.part = 0; }
  /** 以後の図形を新しい部位として扱う（部位の境目に自動で影が入る） */
  next() { this.part++; return this; }
  /** 足元の中心を (64,120) とした座標で 1 画素置く */
  px(x, y, mat, shade = 0.5, nx = 0, ny = 0, e = 0) {
    x = Math.floor(x + 64); y = Math.floor(y + 120); if (x < 1 || y < 1 || x > N - 2 || y > N - 2) return;
    const i = y * N + x; this.m[i] = this.id[mat]; this.s[i] = shade; this.nx[i] = nx; this.ny[i] = ny; this.pt[i] = this.part; this.e[i] = e;
  }
  shade(nx, ny, o) { const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)); return (o.base ?? 0.42) + (nx * (o.lx ?? 0.28) - ny * 0.42 + nz * 0.16) * (o.con ?? 1); }
  ellipse(cx, cy, rx, ry, mat, o = {}) {
    const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0), r = Math.max(rx, ry) + 1;
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry, d = u * u + v * v;
      if (d > 1 || (o.clip && !o.clip(x + 0.5, y + 0.5))) continue;
      const nx = u * c - v * s, ny = u * s + v * c;
      this.px(x, y, mat, this.shade(nx * 0.95, ny * 0.95, o) + (o.fn ? o.fn(u, v, x, y) : 0), nx * 0.8, ny * 0.8, o.e || 0);
    }
  }
  capsule(x0, y0, x1, y1, r0, r1, mat, o = {}) {
    const r = Math.max(r0, r1) + 1, dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
    for (let y = Math.floor(Math.min(y0, y1) - r); y <= Math.max(y0, y1) + r; y++) for (let x = Math.floor(Math.min(x0, x1) - r); x <= Math.max(x0, x1) + r; x++) {
      const px = x + 0.5 - x0, py = y + 0.5 - y0, t = clamp((px * dx + py * dy) / l2), rr = r0 + (r1 - r0) * t;
      const ex = px - dx * t, ey = py - dy * t, d = Math.hypot(ex, ey); if (d > rr) continue;
      const nx = ex / rr, ny = ey / rr;
      this.px(x, y, mat, this.shade(nx * 0.95, ny * 0.95, o) + (o.fn ? o.fn(t, d / rr, x, y) : 0), nx * 0.8, ny * 0.8, o.e || 0);
    }
  }
  /** 上下に並んだ断面 [y, 左, 右] をつないだ布。u=−1〜1 が横位置、folds がひだ */
  cloth(rows, mat, o = {}) {
    for (let k = 0; k < rows.length - 1; k++) {
      const [ya, la, ra] = rows[k], [yb, lb, rb] = rows[k + 1];
      for (let y = Math.floor(ya); y < yb; y++) {
        const t = clamp((y + 0.5 - ya) / (yb - ya)), l = la + (lb - la) * t, r = ra + (rb - ra) * t, w = r - l; if (w <= 0) continue;
        const v = (y - rows[0][0]) / (rows[rows.length - 1][0] - rows[0][0]);
        for (let x = Math.ceil(l - 0.5); x < r - 0.5; x++) {
          const u = clamp(((x + 0.5 - l) / w) * 2 - 1, -1, 1); if (o.hem && y > o.hem(u)) continue;
          const f = o.folds ? o.folds(u, v) : 0, nx = clamp(u * 0.75 + f * 0.5, -0.95, 0.95);
          const mt = o.mat ? o.mat(u, v, x, y) || mat : mat;
          this.px(x, y, mt, this.shade(nx, -0.12, o) + f * (o.fk ?? 0.22) - v * (o.fade ?? 0.1), nx, -0.1, o.e || 0);
        }
      }
    }
  }
  poly(pts, mat, o = {}) {
    let y0 = 1e9, y1 = -1e9; for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let y = Math.floor(y0); y <= y1; y++) {
      const xs = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], yy = y + 0.5; if ((a[1] <= yy) !== (b[1] <= yy)) xs.push(a[0] + ((yy - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k] - 0.5); x < xs[k + 1] - 0.5; x++) {
        const u = ((x + 0.5 - xs[k]) / Math.max(1, xs[k + 1] - xs[k])) * 2 - 1, nx = u * 0.7;
        this.px(x, y, mat, this.shade(nx, 0, o) + (o.fn ? o.fn(u, (y - y0) / (y1 - y0), x, y) : 0), nx, 0, o.e || 0);
      }
    }
  }
  /** 点列を太さ付きでつなぐ（髪・布の端など） */
  chain(pts, r0, r1, mat, o) { for (let i = 0; i < pts.length - 1; i++) { const n = pts.length - 1; this.capsule(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r0 + (r1 - r0) * (i / n), r0 + (r1 - r0) * ((i + 1) / n), mat, o); } }

  /** 記録した値から色と法線を書き出す。flip で左右反転、flash で被弾の白 */
  resolve({ flip = false } = {}) {
    const { m, s, nx, ny, pt, e, alb, nrm, pal } = this; alb.fill(0); nrm.fill(0);
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = y * N + x, j = (y * N + (flip ? N - 1 - x : x)) * 4; let mi = m[i], c, a = 1, en = 0, vx = nx[i], vy = ny[i];
      if (!mi) { // 外側の輪郭：隣の素材の一番暗い色
        const k = m[i - 1] ? i - 1 : m[i + 1] ? i + 1 : m[i + N] ? i + N : m[i - N] ? i - N : -1; if (k < 0 || e[k] > 0.5) continue;
        c = pal[m[k] - 1][0]; const f = 0.55; alb[j] = c[0] * f * 255; alb[j + 1] = c[1] * f * 255; alb[j + 2] = c[2] * f * 255; alb[j + 3] = 255;
        vx = k === i - 1 ? 0.7 : k === i + 1 ? -0.7 : 0; vy = k === i + N ? -0.7 : k === i - N ? 0.7 : 0;
        nrm[j] = ((flip ? -vx : vx) * 0.5 + 0.5) * 255; nrm[j + 1] = (vy * 0.5 + 0.5) * 255; nrm[j + 3] = 255; continue;
      }
      let t = s[i];
      if (e[i] < 0.5) {
        const p = pt[i]; // 手前の部位に接する画素は暗く（自動の落ち影）
        if (pt[i - N] > p) t -= 0.26; else if (pt[i - 1] > p || pt[i + 1] > p) t -= 0.16;
        if (!m[i - N] || (!m[i + 1] && vx > 0)) t += 0.12;
      }
      const R = pal[mi - 1], n = R.length - 1; c = R[clamp(Math.floor(t * n + 0.5 + (bayer(x, y) - 0.5) * 0.35), 0, n)]; en = e[i];
      alb[j] = c[0] * 255; alb[j + 1] = c[1] * 255; alb[j + 2] = c[2] * 255; alb[j + 3] = a * 255;
      nrm[j] = ((flip ? -vx : vx) * 0.5 + 0.5) * 255; nrm[j + 1] = (vy * 0.5 + 0.5) * 255; nrm[j + 2] = en * 255; nrm[j + 3] = 255;
    }
  }
}

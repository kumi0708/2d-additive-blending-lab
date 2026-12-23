// WebGL2 レンダラー。1 フレームの流れ:
//   G バッファ(色 + 法線) → ライティング → 煙など(通常合成) → 光る粒子(選んだブレンド)
//   → 前景 → ハロー用のぼかし → 640×360 を整数ドットのまま画面へ
import * as S from './shaders.js';

export const W = 640, H = 360;
export const MODE = { NORMAL: 0, ADD: 1, COVER: 2 };
const FLOATS = 12;

/** 粒子 1 つ = float 12 個。形(kind)は FS_PART を参照 */
export class Batch {
  constructor(max = 8192) { this.max = max; this.data = new Float32Array(max * FLOATS); this.n = 0; }
  clear() { this.n = 0; }
  push(x, y, rx, ry, r, g, b, a, rot = 0, kind = 0, seed = 0, param = 0) {
    if (this.n >= this.max) return;
    const d = this.data; let i = this.n++ * FLOATS;
    d[i++] = x; d[i++] = y; d[i++] = rx; d[i++] = ry;
    d[i++] = r; d[i++] = g; d[i++] = b; d[i++] = a;
    d[i++] = rot; d[i++] = kind; d[i++] = seed; d[i] = param;
  }
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl; this.canvas = canvas;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('OES_texture_float_linear');
    gl.disable(gl.DEPTH_TEST);
    this.vao0 = gl.createVertexArray();
    this.p = {
      sprite: this.program(S.VS_SPRITE, S.FS_SPRITE), light: this.program(S.VS_FULL, S.FS_LIGHT),
      part: this.program(S.VS_PART, S.FS_PART), blur: this.program(S.VS_FULL, S.FS_BLUR),
      final: this.program(S.VS_FULL, S.FS_FINAL), copy: this.program(S.VS_FULL, S.FS_COPY),
      front: this.program(S.VS_FULL, S.FS_FRONT),
    };
    this.gAlb = this.texture(W, H); this.gNrm = this.texture(W, H);
    this.gbuf = this.fbo([this.gAlb, this.gNrm]);
    this.scene = [0, 1, 2].map(() => this.target(W, H));
    const fmt = this.hdr ? gl.RGBA16F : gl.RGBA8;
    this.glow = this.target(W, H, fmt, gl.LINEAR);
    this.h1 = [this.target(W / 2, H / 2, fmt, gl.LINEAR), this.target(W / 2, H / 2, fmt, gl.LINEAR)];
    this.h2 = [this.target(W / 8, H / 8, fmt, gl.LINEAR), this.target(W / 8, H / 8, fmt, gl.LINEAR)];
    this.lab = this.target(W, 480);
    // インスタンスバッファ
    this.ibo = gl.createBuffer(); this.vaoP = gl.createVertexArray();
    gl.bindVertexArray(this.vaoP); gl.bindBuffer(gl.ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ARRAY_BUFFER, 8192 * FLOATS * 4, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(this.vao0);
    this.charTex = [0, 1].map(() => ({ alb: this.texture(128, 128), nrm: this.texture(128, 128) }));
  }

  // ── GL の下働き ──────────────────────────────────────────────
  program(vs, fs) {
    const gl = this.gl, pr = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(pr, s);
    }
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    const u = {};
    const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(pr, i).name.replace('[0]', '');
      u[name] = gl.getUniformLocation(pr, name);
    }
    return { pr, u };
  }
  texture(w, h, fmt = this.gl.RGBA8, filter = this.gl.NEAREST, data = null) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    t.w = w; t.h = h;
    return t;
  }
  fbo(texs) {
    const gl = this.gl, f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    texs.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(texs.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    f.w = texs[0].w; f.h = texs[0].h;
    return f;
  }
  target(w, h, fmt, filter) { const tex = this.texture(w, h, fmt, filter); return { tex, fbo: this.fbo([tex]), w, h }; }
  bind(f) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (f) gl.viewport(0, 0, f.w, f.h); }
  use(p) { this.gl.useProgram(p.pr); return p.u; }
  tex(unit, t, loc) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); }

  /** CPU で描いたレイヤー({w,h,alb,nrm}) をテクスチャにする */
  upload(l) { return { w: l.w, h: l.h, alb: this.texture(l.w, l.h, undefined, undefined, l.alb), nrm: l.nrm && this.texture(l.w, l.h, undefined, undefined, l.nrm) }; }

  // ── ブレンドの設定。この 3 行がこのラボの主役 ─────────────────────────
  setBlend(mode) {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    if (mode === MODE.NORMAL) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); // 背景×(1−α) + 色×α
    else if (mode === MODE.ADD) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);               // 背景 + 色×α
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);                            // 背景×(1−α×cover) + 色×α
  }

  drawBatch(batch, mode, { cover = 0, opacity = 1, smooth = 0, time = 0, off = [0, 0], res = [W, H], mirror = 0, from = 0, count = batch.n } = {}) {
    if (!count) return;
    const gl = this.gl, u = this.use(this.p.part);
    this.setBlend(mode);
    gl.uniform2f(u.uRes, res[0], res[1]); gl.uniform2f(u.uOff, off[0], off[1]);
    gl.uniform1i(u.uOut, mode); gl.uniform1f(u.uCover, cover); gl.uniform1f(u.uOpacity, opacity);
    gl.uniform1f(u.uSmooth, smooth); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uMirror, mirror);
    this.tex(0, this.gNrm, u.uNrm);
    gl.bindVertexArray(this.vaoP); gl.bindBuffer(gl.ARRAY_BUFFER, this.ibo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.data, from * FLOATS, count * FLOATS);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.bindVertexArray(this.vao0);
    gl.disable(gl.BLEND);
  }

  sprite(tex, x, y, sx, sy, isChar, tint = [0, 0, 0, 0]) {
    const gl = this.gl, u = this.use(this.p.sprite);
    gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uChar, isChar ? 1 : 0); gl.uniform4fv(u.uTint, tint);
    this.tex(0, tex.alb, u.uAlb); this.tex(1, tex.nrm, u.uNrm);
    if (isChar) { gl.uniform4f(u.uRect, x, y, 128, 128); gl.uniform2f(u.uSrc, 0, 0); }
    else { gl.uniform4f(u.uRect, 0, 0, W, H); gl.uniform2f(u.uSrc, sx, sy); }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  setChar(i, alb, nrm) {
    const gl = this.gl, t = this.charTex[i];
    for (const [tx, d] of [[t.alb, alb], [t.nrm, nrm]]) {
      gl.bindTexture(gl.TEXTURE_2D, tx);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 128, 128, gl.RGBA, gl.UNSIGNED_BYTE, d);
    }
  }

  /** f: 1 フレームぶんの描画内容（main.js が組み立てる） */
  render(f) {
    const gl = this.gl, st = f.stage, cam = Math.round(f.cam);
    gl.disable(gl.BLEND); gl.bindVertexArray(this.vao0);
    // 1) G バッファ
    this.bind(this.gbuf);
    st.layers.forEach((l) => this.sprite(l.tex, 0, 0, Math.round(l.base + cam * l.par), 0, false));
    f.chars.forEach((c, i) => c.visible !== false && this.sprite(this.charTex[i], Math.round(c.x - cam - 64), Math.round(c.y - 120), 0, 0, true, c.tint));

    // 2) ライティング
    this.bind(this.scene[0].fbo);
    {
      const u = this.use(this.p.light), n = f.lightsOn ? Math.min(f.lights.length, S.MAX_LIGHTS) : 0;
      this.tex(0, this.gAlb, u.uAlb); this.tex(1, this.gNrm, u.uNrm);
      gl.uniform3fv(u.uAmb, st.ambient); gl.uniform3fv(u.uDir, st.dir); gl.uniform3fv(u.uDirCol, st.dirCol);
      gl.uniform1i(u.uN, n);
      const a = new Float32Array(S.MAX_LIGHTS * 4), b = new Float32Array(S.MAX_LIGHTS * 3);
      for (let i = 0; i < n; i++) {
        const l = f.lights[i];
        a.set([l.x - cam, l.y, l.z ?? 26, l.r], i * 4);
        const k = l.i * st.lightGain; b.set([l.c[0] * k, l.c[1] * k, l.c[2] * k], i * 3);
      }
      gl.uniform4fv(u.uL, a); gl.uniform3fv(u.uLC, b);
      gl.uniform1f(u.uFeet, st.feet); gl.uniform1f(u.uWall, st.wall); gl.uniform1f(u.uCam, cam); gl.uniform1f(u.uTime, f.time);
      const sh = new Float32Array(8);
      f.chars.forEach((c, i) => sh.set([c.x - cam, st.feet + 1, c.shadow ?? 24, (c.shadow ?? 24) * 0.26], i * 4));
      gl.uniform4fv(u.uShadow, sh);
      const s = st.shafts;
      gl.uniform4f(u.uShafts, ...(s ? [...s.x, s.k] : [0, 0, 0, 0])); gl.uniform3fv(u.uShaftCol, s ? s.c : [0, 0, 0]); gl.uniform1f(u.uShaftW, s ? s.w : 1);
      gl.uniform1f(u.uView, f.view || 0); gl.uniform1f(u.uSteps, st.steps);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    const buffersOnly = f.view > 0 && f.view < 4;
    // 3) 粒子。比較モードでは同じ粒子を 3 枚の画面へ、ブレンドだけ変えて描く
    const jobs = f.compare ? [[MODE.NORMAL, 0], [MODE.ADD, 0], [MODE.COVER, f.cover]] : [[f.mode, f.cover]];
    if (f.compare) for (let i = 1; i < 3; i++) this.blit(this.scene[0], this.scene[i]);
    if (!buffersOnly) jobs.forEach(([mode, cover], i) => {
      this.bind(this.scene[i].fbo);
      if (f.view === 4) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
      const o = { cover, opacity: f.opacity, smooth: f.smooth, time: f.time, off: [-cam, 0] };
      this.drawBatch(f.glow, mode, { ...o, mirror: st.feet });
      this.drawBatch(f.solid, f.smokeAdd ? MODE.ADD : MODE.NORMAL, { ...o, opacity: 1 });
      this.drawBatch(f.glow, mode, o);
      if (st.front && f.view !== 4) {
        const u = this.use(this.p.front);
        this.tex(0, st.front.tex.alb, u.uAlb);
        gl.uniform2f(u.uSrc, Math.round(st.front.base + cam * st.front.par), 0);
        gl.uniform3f(u.uMul, 1, 1, 1);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    });
    // 4) ハロー：光る粒子だけを黒地に加算 → 縮小しながらぼかす
    if (f.halo > 0) {
      this.bind(this.glow.fbo); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      this.drawBatch(f.glow, MODE.ADD, { opacity: f.opacity * 0.5, smooth: f.smooth, time: f.time, off: [-cam, 0] });
      this.blur(this.glow.tex, this.h1, 1); this.blur(this.h1[0].tex, this.h2, 1.3);
    }
    this.present(f);
  }

  blit(a, b) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b.fbo);
    gl.blitFramebuffer(0, 0, a.w, a.h, 0, 0, b.w, b.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }
  blur(src, [a, b], k) {
    const gl = this.gl, u = this.use(this.p.blur);
    gl.uniform2f(u.uInv, 1 / a.w, 1 / a.h);
    const pass = (from, to, x, y) => { this.bind(to.fbo); this.tex(0, from, u.uTex); gl.uniform2f(u.uStep, x / a.w, y / a.h); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    pass(src, b, k, 0); pass(b.tex, a, 0, k); pass(a.tex, b, k * 1.8, 0); pass(b.tex, a, 0, k * 1.8);
  }

  present(f) {
    const gl = this.gl, c = this.canvas, u = this.use(this.p.final);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, c.width, c.height);
    this.tex(0, this.scene[0].tex, u.uA); this.tex(1, this.scene[1].tex, u.uB); this.tex(2, this.scene[2].tex, u.uC);
    this.tex(3, this.h1[0].tex, u.uHaloN); this.tex(4, this.h2[0].tex, u.uHaloW);
    gl.uniform2f(u.uOutRes, c.width, c.height); gl.uniform2f(u.uSplit, f.split[0], f.split[1]);
    gl.uniform1f(u.uHalo, f.view ? 0 : f.halo); gl.uniform1i(u.uMode, f.mode); gl.uniform1f(u.uCover, f.cover);
    gl.uniform2f(u.uShake, f.shake[0], f.shake[1]); gl.uniform1f(u.uVig, f.view ? 0 : f.stage.vignette); gl.uniform1f(u.uCompare, f.compare || 0); gl.uniform1f(u.uPan, f.pan || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ── 実験カードと自己テスト用。小さな画面に描いて画素をそのまま読み戻す ─────────
  labBegin(bg = [0, 0, 0]) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao0); gl.disable(gl.BLEND);
    this.bind(this.lab.fbo); gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT);
  }
  /** 背景レイヤーの一部を貼る */
  labCopy(tex, sx, sy, x, y, w, h) {
    const gl = this.gl, u = this.use(this.p.copy);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h);
    this.tex(0, tex, u.uTex); gl.uniform2f(u.uSrc, sx - x, sy - y); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
  }
  labFill(x, y, w, h, c) {
    const gl = this.gl; gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h);
    gl.clearColor(c[0], c[1], c[2], 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST);
  }
  labDraw(batch, mode, o = {}) {
    const gl = this.gl; this.bind(this.lab.fbo);
    if (o.clip) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...o.clip); }
    this.drawBatch(batch, mode, { ...o, res: [this.lab.w, this.lab.h] });
    gl.disable(gl.SCISSOR_TEST);
  }
  labRead(x, y, w, h) {
    const gl = this.gl, d = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.lab.fbo);
    gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d);
    return d;
  }
  readScene(i = 0) {
    const gl = this.gl, d = new Uint8Array(W * H * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene[i].fbo);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
    return d;
  }
}

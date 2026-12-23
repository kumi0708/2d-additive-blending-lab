// GLSL ES 3.00。FBO の中は「y が下向き」で統一し、最後の画面出力でだけ上下を戻す。

export const VS_FULL = `#version 300 es
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// ── 背景レイヤーとキャラクターを G バッファ（色 + 法線）へ ─────────────────
export const VS_SPRITE = `#version 300 es
uniform vec2 uRes; uniform vec4 uRect;           // x, y, w, h（ピクセル）
flat out vec2 vOrg;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vOrg = uRect.xy;
  gl_Position = vec4((uRect.xy + c * uRect.zw) / uRes * 2.0 - 1.0, 0.0, 1.0);
}`;
export const FS_SPRITE = `#version 300 es
precision highp float;
uniform sampler2D uAlb, uNrm; uniform vec2 uSrc; uniform float uChar; uniform vec4 uTint;
flat in vec2 vOrg;
layout(location=0) out vec4 oAlb; layout(location=1) out vec4 oNrm;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy - vOrg + uSrc);
  ivec2 s = textureSize(uAlb, 0);
  if (p.x < 0 || p.y < 0 || p.x >= s.x || p.y >= s.y) discard;
  vec4 a = texelFetch(uAlb, p, 0);
  if (a.a < 0.5) discard;                         // ピクセルアートなので半透明は使わない
  vec4 n = texelFetch(uNrm, p, 0);
  oAlb = vec4(mix(a.rgb, uTint.rgb, uTint.a), 1.0);
  oNrm = vec4(n.rgb, uChar > 0.5 ? 1.0 : n.a * 0.8);
}`;

// ── ライティング。加算合成は「光源」ではないので、本物のライトは別に計算する ───
export const MAX_LIGHTS = 24;
export const FS_LIGHT = `#version 300 es
precision highp float;
uniform sampler2D uAlb, uNrm;
uniform vec3 uAmb, uDir, uDirCol; uniform vec3 uShaftCol; uniform vec4 uShafts; uniform float uShaftW;
uniform int uN; uniform vec4 uL[${MAX_LIGHTS}]; uniform vec3 uLC[${MAX_LIGHTS}];
uniform float uFeet, uWall, uCam, uTime; uniform vec4 uShadow[2]; uniform float uView, uSteps;
out vec4 o;
float bayer4(ivec2 p){
  int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
  return (float(m[(p.y & 3) * 4 + (p.x & 3)]) + 0.5) / 16.0;
}
vec3 light(vec2 p, vec3 N, bool floorPx){
  vec3 L = uAmb + uDirCol * max(dot(N, uDir), 0.0);
  for (int i = 0; i < uN; i++) {
    vec2 d = uL[i].xy - p;
    if (floorPx) d.y *= 1.9;                      // 床は寝ているので光だまりを楕円にする
    float q = dot(d, d) / (uL[i].w * uL[i].w);
    if (q >= 1.0) continue;
    float att = (1.0 - q) * (1.0 - q);
    float ndl = dot(N, normalize(vec3(d, uL[i].z)));
    L += uLC[i] * att * max(ndl * 0.85 + 0.15, 0.0);
  }
  return L;
}
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy); vec2 p = gl_FragCoord.xy;
  vec4 al = texelFetch(uAlb, ip, 0), n = texelFetch(uNrm, ip, 0);
  bool isChar = n.a > 0.9; float gloss = isChar ? 0.0 : n.a / 0.8;
  bool floorPx = !isChar && p.y > uWall;
  vec3 N = vec3(n.rg * 2.0 - 1.0, 0.0); N.z = sqrt(max(0.0, 1.0 - dot(N.xy, N.xy)));
  vec3 L = light(p, N, floorPx);
  // 段をつけてディザ。滑らかなライトがドット絵から浮かないようにする
  float b = bayer4(ip) - 0.5;
  vec3 Lq = floor(L * uSteps + 0.5 + b * 0.9) / uSteps;
  vec3 c = al.rgb * mix(Lq, vec3(1.0), n.b);
  if (floorPx) {
    // 接地影（影は加算では作れない。ここでは掛け算で暗くする）
    for (int i = 0; i < 2; i++) {
      vec2 d = (p - uShadow[i].xy) / uShadow[i].zw;
      float s = 1.0 - smoothstep(0.35, 1.0, length(d) + b * 0.25);
      c *= 1.0 - 0.5 * s;
    }
    // 磨いた床への映り込み：足元の高さで折り返して、キャラクターの画素だけ拾う
    if (gloss > 0.0 && p.y > uFeet) {
      float dy = p.y - uFeet;
      float wob = floor(sin(p.y * 0.9 + uTime * 1.6) * min(dy * 0.05, 1.4) + 0.5);
      ivec2 q = ivec2(int(p.x + wob), int(uFeet - dy));
      vec4 rn = texelFetch(uNrm, q, 0);
      if (rn.a > 0.9) {
        vec3 rc = texelFetch(uAlb, q, 0).rgb * mix(light(vec2(q), vec3(0,0,1), false), vec3(1.0), rn.b);
        c = mix(c, rc, gloss * 0.55 * (1.0 - smoothstep(0.0, 70.0, dy)));
      }
    }
  }
  // 窓からの光の筋
  if (uShafts.w > 0.0) {
    float wx = p.x + uCam, sum = 0.0;
    for (int i = 0; i < 3; i++) {
      float u = (wx - (p.y - 60.0) * 0.62 - uShafts[i]) / uShaftW;
      sum += smoothstep(1.0, 0.72, abs(u)) * (0.75 + 0.25 * sin(u * 9.0 + float(i) * 2.0 + uTime * 0.25));
    }
    float s = sum * smoothstep(40.0, 110.0, p.y) * smoothstep(350.0, 210.0, p.y) * uShafts.w;
    c += uShaftCol * floor(s * 10.0 + 0.5 + b * 0.8) / 10.0;
  }
  if (uView > 0.5) {                               // 解説用：途中のバッファをのぞく
    if (uView < 1.5) c = al.rgb;
    else if (uView < 2.5) c = vec3(n.rg, N.z * 0.5 + 0.5);
    else c = Lq * 0.6;
  }
  o = vec4(c, 1.0);
}`;

// ── 粒子（インスタンス描画）─────────────────────────────────────────
// 出力の仕方は uOut で 3 通り。ブレンド関数と必ず組で使う。
//   0: 通常   rgb = c, a = α          blendFunc(SRC_ALPHA, ONE_MINUS_SRC_ALPHA)
//   1: 加算   rgb = c, a = α          blendFunc(SRC_ALPHA, ONE)
//   2: cover  rgb = c·α, a = α·cover  blendFunc(ONE, ONE_MINUS_SRC_ALPHA)
export const VS_PART = `#version 300 es
layout(location=0) in vec4 aPos;                  // x, y, 半径x, 半径y
layout(location=1) in vec4 aCol;
layout(location=2) in vec4 aEx;                   // 回転, 形, 乱数, 追加パラメータ
uniform vec2 uRes; uniform vec2 uOff; uniform float uMirror; uniform float uSmooth;
out vec2 vP; flat out vec4 vCol; flat out vec4 vEx; flat out vec2 vR;
void main(){
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec2 r = aPos.zw + 1.0;
  vec2 c = aPos.xy + uOff;
  if (uSmooth < 0.5) c = floor(c) + 0.5;          // 中心をドットに揃える
  vec2 l = q * r;
  float s = sin(aEx.x), k = cos(aEx.x);
  vec2 w = vec2(l.x * k - l.y * s, l.x * s + l.y * k);
  if (uMirror > 0.0) { w.y = -w.y; c.y = 2.0 * uMirror - c.y; }
  vP = l; vCol = aCol; vEx = aEx; vR = aPos.zw;
  gl_Position = vec4((c + w) / uRes * 2.0 - 1.0, 0.0, 1.0);
}`;
export const FS_PART = `#version 300 es
precision highp float;
in vec2 vP; flat in vec4 vCol; flat in vec4 vEx; flat in vec2 vR;
uniform int uOut; uniform float uCover, uOpacity, uSmooth, uTime, uMirror; uniform sampler2D uNrm;
out vec4 o;
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float n1(float x, float s){ float i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(h1(i + s), h1(i + 1.0 + s), f); }
// 角度方向のノイズ。n 個で一周するので継ぎ目が出ない。中心では atan が不定なので 0 とみなす
float nAng(vec2 u, float n, float s){
  float x = (dot(u, u) < 1e-6 ? 0.5 : atan(u.y, u.x) / 6.2831853 + 0.5) * n, i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(h1(mod(i, n) + s), h1(mod(i + 1.0, n) + s), f);
}
float n2(vec2 p, float s){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  float a = h1(i.x + i.y * 57.0 + s), b = h1(i.x + 1.0 + i.y * 57.0 + s);
  float c = h1(i.x + (i.y + 1.0) * 57.0 + s), d = h1(i.x + 1.0 + (i.y + 1.0) * 57.0 + s);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
// 綿毛の減衰。ドット絵では α を中心から縁へ 3 段、なめらかモードでは連続
float fall(float d){
  if (uSmooth > 0.5) { float k = max(0.0, 1.0 - d * d); return k * k; }
  return d < 0.42 ? 1.0 : d < 0.72 ? 0.56 : d < 1.0 ? 0.22 : 0.0;
}
float seg(vec2 p, float a){                       // n 角形の辺までの距離（魔法陣の星に使う）
  float t = atan(p.y, p.x), k = 6.2831853 / a;
  t = mod(t + k * 0.5, k) - k * 0.5; return cos(t) * length(p);
}
void main(){
  int kind = int(vEx.y + 0.5);
  vec2 u = vP / max(vR, vec2(0.001)); float d = length(u);
  float a = 0.0; vec3 c = vCol.rgb;
  if (kind == 0) {                                // 綿毛：ふちを乱数でゆがませる
    float w = (nAng(u, 8.0, vEx.z * 91.0) - 0.5) * 0.34 * step(4.0, vR.x);
    a = fall(d + w * smoothstep(0.2, 0.8, d));
  } else if (kind == 1) {                         // 火花の筋：先端が明るく尾が消える
    float t = u.x * 0.5 + 0.5;
    a = step(abs(vP.y), max(0.6, vR.y * t)) * step(0.0, t) * step(t, 1.0) * (t > 0.66 ? 1.0 : t > 0.33 ? 0.55 : 0.25);
  } else if (kind == 2) {                         // 衝撃波の輪
    float w = vEx.w; float e = abs(d - (1.0 - w)) / w;
    a = fall(e) * (0.75 + 0.25 * nAng(u, 32.0, vEx.z * 37.0));
  } else if (kind == 3) {                         // 4 方向のきらめき
    float k = abs(u.x * u.y) * 26.0 + d * 0.95; a = fall(k);
  } else if (kind == 4) {                         // 煙：明暗つき。必ず通常合成で描く
    float w = n2(u * 2.3 + vEx.z * 20.0, 3.0) - 0.5;
    float e = d + w * 0.62;
    a = e < 0.62 ? 1.0 : e < 0.82 ? 0.7 : e < 1.0 ? 0.32 : 0.0;
    float l = -u.y * 0.55 - u.x * 0.3 + w * 0.9;
    c *= l > 0.32 ? 1.34 : l > 0.0 ? 1.08 : l > -0.35 ? 0.86 : 0.66;
  } else if (kind == 5) {                         // 魔法陣
    float t0 = d < 0.001 ? 0.0 : atan(u.y, u.x), t = t0 + vEx.w; vec2 r = vec2(cos(t), sin(t)) * d;
    float px = 0.8 * length(vec2(cos(t0) / vR.x, sin(t0) / vR.y)); // つぶれた円でも線が 1 ドット残る太さ
    float line = 0.0;
    line = max(line, step(abs(d - 0.95), px)); line = max(line, step(abs(d - 0.76), px * 0.8));
    line = max(line, step(abs(d - 0.36), px * 0.8));
    float s1 = seg(r, 3.0), s2 = seg(-r, 3.0);
    line = max(line, step(abs(s1 - 0.37), px * 0.7) * step(d, 0.75));
    line = max(line, step(abs(s2 - 0.37), px * 0.7) * step(d, 0.75));
    float cell = floor((t + 6.2831853) * 24.0 / 6.2831853), f = fract((t + 6.2831853) * 24.0 / 6.2831853);
    float row = floor((d - 0.79) / 0.13 * 4.0);
    float glyph = step(0.45, h1(cell * 7.0 + row + floor(f * 4.0) * 3.1 + vEx.z * 11.0)) * step(0.12, f) * step(f, 0.88);
    line = max(line, glyph * step(0.79, d) * step(d, 0.915) * 0.9);
    a = line + 0.10 * step(d, 0.95) * (1.0 - d * 0.5);
  } else if (kind == 6) {                         // 盾：六角形の格子
    vec2 q = vP / 7.0; q.x *= 1.1547; q.y += mod(floor(q.x), 2.0) * 0.5;
    vec2 g = abs(fract(q) - 0.5); float hx = abs(max(g.x * 1.5 + g.y, g.y * 2.0) - 1.0);
    float rim = smoothstep(0.74, 0.98, d) * step(d, 1.0);
    float hit = exp(-6.0 * abs(d - vEx.w));
    a = step(d, 1.0) * (rim * 0.85 + step(hx, 0.13) * (0.22 + 0.7 * hit) * smoothstep(0.05, 0.9, d) + 0.07);
  } else if (kind == 7) {                         // 稲妻・ビームの線分
    float e = abs(vP.y) / vR.y; float cap = max(0.0, abs(vP.x) - (vR.x - vR.y)) / vR.y;
    a = fall(length(vec2(e, cap)));
  } else if (kind == 8) {                         // 破片
    a = step(max(abs(u.x), abs(u.y)), 1.0); c *= u.y < -0.2 ? 1.35 : 0.8;
  } else if (kind == 9) {                         // 単純な点（花びら・ほこり・蛍）
    a = step(d, 1.05);
  } else if (kind == 10) {                        // 虚空の核：黒は加算では描けない
    float e = d < 0.01 ? 0.0 : d + 0.05 * sin(atan(u.y, u.x) * 5.0 + uTime * 6.0);
    a = e < 0.86 ? 1.0 : e < 1.0 ? 0.6 : 0.0;
  } else if (kind == 11) {                        // 炎の舌（上がとがったしずく形）
    vec2 q = u; float k = (1.0 - q.y) * 0.5;      // 0 = 下, 1 = 先端
    float wob = (n1(k * 3.0 - uTime * 3.0 + vEx.z * 9.0, vEx.z * 5.0) - 0.5) * 0.7 * k;
    float half_ = sqrt(max(0.0, 1.0 - pow(abs(q.y * 0.5 - 0.5 + 0.38) / 0.62, 2.0))) * (1.0 - k * 0.45);
    a = fall(length(vec2((q.x + wob) / max(half_, 0.05), max(0.0, q.y) * 0.9 + max(0.0, k - 0.55) * 1.3)));
  }
  a *= vCol.a * uOpacity;
  if (uMirror > 0.0) {                            // 床への映り込みは、つやのある画素だけ
    vec4 n = texelFetch(uNrm, ivec2(gl_FragCoord.xy), 0);
    a *= n.a > 0.9 ? 0.0 : n.a / 0.8 * 0.42;
  }
  if (a <= 0.002) discard;
  a = min(a, 1.0);
  o = uOut == 2 ? vec4(c * a, a * uCover) : vec4(c, a);
}`;

// ── 縮小とぼかし（光のにじみ＝ハロー）──────────────────────────────
export const FS_BLUR = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uStep; uniform vec2 uInv;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy * uInv; vec4 s = texture(uTex, uv) * 0.196;
  s += (texture(uTex, uv + uStep * 1.41) + texture(uTex, uv - uStep * 1.41)) * 0.297;
  s += (texture(uTex, uv + uStep * 3.29) + texture(uTex, uv - uStep * 3.29)) * 0.094;
  s += (texture(uTex, uv + uStep * 5.2) + texture(uTex, uv - uStep * 5.2)) * 0.011;
  o = s;
}`;

// ── 画面へ。拡大・ハロー・比較の仕切り線 ─────────────────────────────
export const FS_FINAL = `#version 300 es
precision highp float;
uniform sampler2D uA, uB, uC, uHaloN, uHaloW;
uniform vec2 uOutRes; uniform vec2 uSplit; uniform float uHalo; uniform int uMode; uniform float uCover;
uniform vec2 uShake; uniform float uVig; uniform float uCompare, uPan; // 比較: 1 = 同じ場所を 3 枚, 2 = ワイプ
out vec4 o;
float h(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  vec2 uv = vec2(gl_FragCoord.x, uOutRes.y - gl_FragCoord.y) / uOutRes;
  int mode = uMode; float cover = uCover;
  vec2 vp = uv;
  if (uCompare > 1.5) mode = uv.x < uSplit.x ? 0 : uv.x < uSplit.y ? 1 : 2;
  else if (uCompare > 0.5) { float k = uv.x * 3.0; mode = min(int(k), 2); vp.x = (k - float(mode)) / 3.0 + uPan; }
  vec2 su = clamp(vp + uShake / vec2(640.0, 360.0), vec2(0.001), vec2(0.999));
  ivec2 ip = ivec2(su * vec2(640.0, 360.0));
  vec3 c;
  if (uCompare > 0.5) c = mode == 0 ? texelFetch(uA, ip, 0).rgb : mode == 1 ? texelFetch(uB, ip, 0).rgb : texelFetch(uC, ip, 0).rgb;
  else c = texelFetch(uA, ip, 0).rgb;
  // ハロー（にじみ）も「もう 1 枚の大きな綿毛」。だから粒子と同じ規則で重ねる
  vec3 g = (texture(uHaloN, su).rgb * 0.55 + texture(uHaloW, su).rgb * 0.75) * uHalo;
  if (mode == 1) c = c + g;
  else if (mode == 2) { float a = clamp(max(g.r, max(g.g, g.b)), 0.0, 1.0); c = c * (1.0 - a * cover) + g; }
  vec2 v = uv - 0.5; c *= 1.0 - uVig * smoothstep(0.32, 0.85, length(v * vec2(1.0, 0.86)));
  c += (h(gl_FragCoord.xy) - 0.5) / 255.0;
  if (uCompare > 0.5) {
    float w = 1.5 / uOutRes.x;
    vec2 sp = uCompare > 1.5 ? uSplit : vec2(1.0, 2.0) / 3.0;
    if (abs(uv.x - sp.x) < w || abs(uv.x - sp.y) < w) c = vec3(1.0, 0.96, 0.86);
  }
  o = vec4(c, 1.0);
}`;

export const FS_COPY = `#version 300 es
precision highp float; uniform sampler2D uTex; uniform vec2 uSrc; out vec4 o;
void main(){ o = vec4(texelFetch(uTex, ivec2(gl_FragCoord.xy + uSrc), 0).rgb, 1.0); }`;

// 前景の影絵（粒子より手前。通常のアルファ抜き）
export const FS_FRONT = `#version 300 es
precision highp float; uniform sampler2D uAlb; uniform vec2 uSrc; uniform vec3 uMul; out vec4 o;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy + uSrc), s = textureSize(uAlb, 0);
  if (p.x < 0 || p.x >= s.x) discard;
  vec4 a = texelFetch(uAlb, p, 0); if (a.a < 0.5) discard; o = vec4(a.rgb * uMul, 1.0);
}`;

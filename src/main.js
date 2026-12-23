// 画面と入力。状態(S) → World を進める → 粒子を束ねる → Renderer へ、の順に流す。
import { Renderer, Batch, MODE, W, H } from './renderer.js';
import { buildStage, STAGE_IDS } from './stages.js';
import { World } from './world.js';
import { Lab, SWATCH } from './lab.js';
import { setLang, lang, t } from './i18n.js';
import { clamp, lerp } from './math.js';

const $ = (s) => document.querySelector(s), Q = new URLSearchParams(location.search);
const SPELL_LIST = ['fireball', 'stream', 'meteor', 'arcane', 'void', 'bolt', 'clash', 'brush'];
const S = { stage: 'ruins', mode: MODE.COVER, cover: 0, opacity: 1, compare: false, wipe: false, pan: 0.1, panTo: 0.1, lights: true, halo: true, smooth: false, smokeAdd: false, auto: true, slow: false, pause: false, view: 0, spell: 'fireball', brush: 'fire', split: [1 / 3, 2 / 3], cam: 40, camTo: 40 };
const stages = {}; let R, world, lab, glow, solid, last = 0, acc = 0, manual = false;

const canvas = $('#view');
function resize() { const k = clamp(Math.ceil((canvas.clientWidth * Math.min(devicePixelRatio, 2)) / W), 1, 4); if (canvas.width !== W * k) { canvas.width = W * k; canvas.height = H * k; } }

function draw() {
  world.lightsOn = S.lights; world.compose(glow, solid);
  R.setChar(0, world.casters[0].r.alb, world.casters[0].r.nrm); R.setChar(1, world.casters[1].r.alb, world.casters[1].r.nrm);
  R.render({ stage: stages[S.stage], cam: S.cam, chars: world.casters.map((c) => c.sprite), lights: world.lights, lightsOn: S.lights, solid, glow, smokeAdd: S.smokeAdd, mode: S.mode, cover: S.mode === MODE.COVER || S.compare || S.wipe ? S.cover : 0, opacity: S.opacity, smooth: S.smooth ? 1 : 0, halo: S.halo ? 0.5 : 0, compare: S.compare ? 1 : S.wipe ? 2 : 0, pan: S.pan, split: S.split, shake: world.shakeXY, time: world.t / 60, view: S.view });
}
function step(n = 1) { for (let i = 0; i < n; i++) { world.auto = S.auto; world.step(); S.cam = lerp(S.cam, S.camTo, 0.04); S.pan = lerp(S.pan, S.panTo, 0.08); } }
function frame(now) {
  requestAnimationFrame(frame); if (manual) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!S.pause) { acc += dt * (S.slow ? 15 : 60); const n = Math.min(4, Math.floor(acc)); acc -= Math.floor(acc); step(n); }
  draw(); labTick();
}

// ── 操作パネル ────────────────────────────────────────────────
const btn = (cls, html, on) => { const b = document.createElement('button'); b.className = cls; b.innerHTML = html; b.onclick = on; return b; };
function setStage(id) { S.stage = id; S.cover = stages[id].cover; world.setStage(stages[id]); for (let i = 0; i < 200; i++) world.mote(world.amb, world.amb.rng, stages[id].motes); world.amb.list.forEach((p) => { p.t = Math.floor(p.seed * p.life * 0.7); p.x += p.vx * p.t; p.y += p.vy * p.t; }); ui(); }
function setMode(m) { S.mode = m; if (m === MODE.COVER && S.cover === 0) S.cover = stages[S.stage].cover; S.compare = S.wipe = false; ui(); }
function pick(name) { S.spell = name; if (name === 'clash') world.request('clash', null); ui(); }

function toggle(k) { S[k] = !S[k]; if (S[k] && k === 'compare') S.wipe = false; if (S[k] && k === 'wipe') S.compare = false; ui(); }
const TOG = ['compare', 'wipe', 'lights', 'halo', 'smooth', 'smokeAdd', 'auto', 'slow', 'pause'], BUF = ['bFinal', 'bAlb', 'bNrm', 'bLight', 'bGlow'];
function build() {
  SPELL_LIST.forEach((n) => { const b = btn('spell', `<canvas></canvas><span data-t="${n}"></span>`, () => pick(n)); b.dataset.k = n; lab.icon(n, b.firstChild); $('#spells').append(b); });
  Object.entries({ fire: '#ff6612', blue: '#1a59ff', purple: '#8c26ff', green: '#40d938', red: '#ff0000' }).forEach(([k, c]) => { const b = btn('chip', `<i class="sw" style="background:${c}"></i><span data-t="${k}"></span>`, () => { S.brush = k; ui(); }); b.dataset.k = k; $('#brushRow').append(b); });
  STAGE_IDS.forEach((id) => { const b = btn('stagebtn', `<canvas width="128" height="72"></canvas><span data-t="${id}"></span><small data-t="${id}S"></small>`, () => setStage(id)); b.dataset.k = id; b.firstChild.getContext('2d').putImageData(new ImageData(stages[id].thumb, 128, 72), 0, 0); $('#stages').append(b); });
  [['normal', 0], ['add', 1], ['coverB', 2]].forEach(([k, m]) => { const b = btn('', `<span data-t="${k}"></span>`, () => setMode(m)); b.dataset.k = m; $('#modes').append(b); });
  TOG.forEach((k) => { const b = btn('chip', `<span data-t="${k}"></span>`, () => toggle(k)); b.dataset.k = k; $('#toggles').append(b); });
  BUF.forEach((k, i) => { const b = btn('chip', `<span data-t="${k}"></span>`, () => { S.view = i; ui(); }); b.dataset.k = i; $('#buffers').append(b); });
  Object.keys(SWATCH).forEach((k) => { const b = btn('chip', `<i class="sw" style="background:rgb(${SWATCH[k].map((v) => v * 255)})"></i><span data-t="${k}"></span>`, () => { L1.key = k; stackCard(); }); b.dataset.k = k; $('#stackColors').append(b); });
  $('#cover').oninput = (e) => { S.cover = +e.target.value; if (!cmp()) S.mode = MODE.COVER; ui(); };
  $('#opacity').oninput = (e) => { S.opacity = +e.target.value; ui(); };
  $('#rec').onclick = () => { S.compare = S.wipe = false; S.mode = MODE.COVER; S.cover = stages[S.stage].cover; S.opacity = 1; ui(); };
  $('#lang').onclick = () => { const l = lang() === 'ja' ? 'en' : 'ja'; try { localStorage.setItem('abl-lang', l); } catch { /* 保存できなくても動く */ } setLang(l); ui(); labAll(); };
  $('#sLayers').oninput = $('#sAlpha').oninput = stackCard; $('#shuffle').onclick = () => orderCard(++L1.seed); $('#runTests').onclick = tests;
}
const cmp = () => S.compare || S.wipe;
function ui() {
  const on = (sel, f) => document.querySelectorAll(sel).forEach((b) => { const v = f(b.dataset.k); b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); });
  on('#spells button', (k) => k === S.spell); on('#brushRow button', (k) => k === S.brush); on('#stages button', (k) => k === S.stage); on('#modes button', (k) => !cmp() && +k === S.mode); on('#toggles button', (k) => S[k]); on('#buffers button', (k) => +k === S.view);
  $('#brushRow').hidden = S.spell !== 'brush'; $('#cover').value = S.cover; $('#coverOut').textContent = S.cover.toFixed(2); $('#opacity').value = S.opacity; $('#opOut').textContent = `×${S.opacity.toFixed(1)}`;
  $('#readme').href = `https://github.com/kumi0708/2d-additive-blending-lab${lang() === 'en' ? '/blob/main/README.en.md' : '#readme'}`;
  const c = S.cover.toFixed(2), bright = S.stage !== 'ruins', m = cmp() ? -1 : S.mode;
  $('#hint').textContent = !S.lights && !bright ? t('hintDark') : m < 0 ? t(S.wipe ? 'hintWipe' : 'hintCompare') : m === 0 ? t('hintNormal') : m === 1 ? t(bright ? 'hintAddBright' : 'hintAddDark') : S.cover === 0 ? t('hintCover0') : S.cover === 1 ? t('hintCover1') : t('hintCover', { c });
  $('#formula').textContent = [`out = dst × (1 − α) + src × α\ngl.blendFunc(SRC_ALPHA, ONE_MINUS_SRC_ALPHA)`, `out = dst + src × α\ngl.blendFunc(SRC_ALPHA, ONE)`, `out = dst × (1 − α × ${c}) + src × α\nfragColor = vec4(rgb * a, a * ${c})\ngl.blendFunc(ONE, ONE_MINUS_SRC_ALPHA)`][m < 0 ? 2 : m];
  $('#labels').hidden = !cmp(); $('#lblCover').textContent = `cover ${c}`; const [a, b] = S.wipe ? S.split : [1 / 3, 2 / 3], xs = [a / 2, (a + b) / 2, (b + 1) / 2]; [...$('#labels').children].forEach((e, i) => { e.style.left = `${xs[i] * 100}%`; });
}

// ── 舞台の入力 ────────────────────────────────────────────────
let grab = -1;
function pos(e) { const r = canvas.getBoundingClientRect(), u = clamp((e.clientX - r.left) / r.width), v = clamp((e.clientY - r.top) / r.height); const q = S.compare ? ((u * 3) % 1) / 3 + S.pan : u; return { u, x: q * W + S.cam, y: v * H }; }
canvas.addEventListener('pointerdown', (e) => {
  const p = pos(e); canvas.setPointerCapture(e.pointerId);
  if (S.wipe) { grab = S.split.findIndex((s) => Math.abs(s - p.u) < 0.022); if (grab >= 0) return; }
  if (S.spell === 'brush') { world.brush = { x: p.x, y: p.y, px: p.x, py: p.y, ramp: S.brush }; return; }
  world.request(S.spell, { x: p.x, y: clamp(p.y, 40, 300) });
});
canvas.addEventListener('pointermove', (e) => { const p = pos(e); S.camTo = 40 + (p.u - 0.5) * 44; if (S.compare) S.panTo = p.u * (2 / 3); if (grab >= 0) { S.split[grab] = grab ? clamp(p.u, S.split[0] + 0.08, 0.96) : clamp(p.u, 0.04, S.split[1] - 0.08); ui(); } else if (world?.brush) { world.brush.x = p.x; world.brush.y = p.y; } canvas.style.cursor = S.wipe && S.split.some((s) => Math.abs(s - p.u) < 0.022) ? 'ew-resize' : 'crosshair'; });
const release = () => { grab = -1; if (world?.brush) { world.brush = null; world.wait = 120; } }; canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release); canvas.addEventListener('pointerleave', () => { S.camTo = 40; });
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName) || !world) return; const k = e.key.toLowerCase();
  if (k >= '1' && k <= '8') { const n = SPELL_LIST[k - 1]; pick(n); if (n !== 'brush' && n !== 'clash') world.request(n, null); } else if (k === 'b') setMode((S.mode + 1) % 3); else if (k === 'g') setStage(STAGE_IDS[(STAGE_IDS.indexOf(S.stage) + 1) % 3]);
  else if (k === '[' || k === ']') { S.cover = clamp(Math.round((S.cover + (k === ']' ? 0.05 : -0.05)) * 20) / 20); if (!cmp()) S.mode = MODE.COVER; ui(); }
  else { const m = { c: 'compare', w: 'wipe', l: 'lights', h: 'halo', a: 'auto', ' ': 'pause' }[k]; if (!m || (k === ' ' && e.target.tagName === 'BUTTON')) return; e.preventDefault(); toggle(m); }
});

// ── 実験カード ────────────────────────────────────────────────
const L1 = { key: 'fire', seed: 1, seen: false, n: 0 };
function stackCard() { const n = +$('#sLayers').value, a = +$('#sAlpha').value; $('#sLayers').previousElementSibling.textContent = n; $('#sAlpha').previousElementSibling.textContent = a.toFixed(2); document.querySelectorAll('#stackColors button').forEach((b) => b.classList.toggle('on', b.dataset.k === L1.key)); lab.drawStack($('#stack'), L1.key, n, a); lab.drawGraph($('#graph'), L1.key, a, n); }
function orderCard(seed) { const [n, a] = lab.drawOrder($('#order'), seed); $('#orderOut').textContent = `${t('diffN')} ${n} ／ ${t('diffA')} ${a}`; }
function tests() { const res = lab.selfTest(); $('#tests').innerHTML = ''; for (const r of res) { const li = document.createElement('li'); li.className = r.ok ? '' : 'ng'; li.innerHTML = `<b>${t(r.ok ? 'pass' : 'fail')}</b>${t(r.k, { a: r.a })}${r.c ? `<i style="background:#${r.c}"></i>` : ''}`; $('#tests').append(li); } return res; }
function labAll() { stackCard(); lab.drawWrong($('#wrong'), world.casters[0].r.alb); orderCard(L1.seed); tests(); lab.drawMatrix($('#matrix')); }
function labTick() { if (L1.seen && ++L1.n % 2 === 0 && !S.pause) lab.drawMatrix($('#matrix')); }

// ── 起動 ─────────────────────────────────────────────────────
async function boot() {
  let l = Q.get('lang'); try { l ??= localStorage.getItem('abl-lang'); } catch { /* 読めなければ既定値 */ } setLang(l === 'en' ? 'en' : 'ja');
  try { R = new Renderer(canvas); } catch (e) { console.error(e); $('#loading').textContent = t('nogl'); return; }
  await new Promise((r) => setTimeout(r, 30));
  for (const id of STAGE_IDS) { stages[id] = buildStage(id, R); await new Promise((r) => setTimeout(r)); }
  stages.ruins.layers[2].dim = 0.55;
  glow = new Batch(8192); solid = new Batch(4096); world = new World(stages.ruins); lab = new Lab(R, stages);
  build(); if (STAGE_IDS.includes(Q.get('stage'))) setStage(Q.get('stage')); setLang(lang()); ui(); resize(); addEventListener('resize', resize); step(40); labAll();
  new IntersectionObserver((es) => { L1.seen = es[0].isIntersecting; }).observe($('#matrix'));
  document.fonts?.ready.then(labAll); $('#loading').hidden = true;
  // 撮影・検証用の窓口
  window.lab = { S, R, get world() { return world; }, stages, lab, step, draw, ui, setStage, setMode, tests, manual: (v) => { manual = v; }, canvas };
  window.ready = true; last = performance.now(); requestAnimationFrame(frame);
}
boot();

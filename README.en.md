# 2D Additive Blending Lab: heating up fire, magic and glow by addition

[日本語](README.md) | **English**

▶ **Play in your browser: https://kumi0708.github.io/2d-additive-blending-lab/?lang=en**

![A fire witch and a void mage dueling](docs/images/hero.gif)

When 2D fire looks like cut-out orange paper, the problem is how its colors are layered.
Switch the overlaps to **addition** and the very same particles heat up from the edge inward: red → orange → yellow → white.

This is a playable demo of the technique described in SpriteCook's article [*Additive blending for 2D fire, magic & glow*](https://www.spritecook.ai/blog/additive-blending-2d-fire-magic-glow), built with plain JavaScript and WebGL2 and no engine.
It draws **the same place and the same particles with three blend rules side by side**. The backgrounds, characters and effects are all generated in code, with no image assets.

| 🌙 Moonlit ruins (dark) | ☀️ Sunlit hall (bright) | 🌸 Sky terrace (very bright) |
|---|---|---|
| ![ruins](docs/images/stage-ruins.png) | ![hall](docs/images/stage-hall.png) | ![sky](docs/images/stage-sky.png) |
| cover 0 (plain additive) | cover 0.35 | cover 0.6 |

## Controls

| Input | Action |
|---|---|
| Click / tap the stage | Cast the selected spell there |
| `1`–`7` | Fireball / Flames / Meteor / Arcane / Void orb / Lightning / Clash |
| `8` + drag | Puff brush: paint with fire, blue, purple, green or pure red |
| `B` | Blending: normal → additive → cover |
| `C` / `W` | Same place in three panels / wipe with draggable dividers |
| `[` `]` | Lower / raise cover |
| `G` | Next stage |
| `L` / `H` | Toggle lights / halo |
| `A` / `Space` | Auto duel / pause |

The "Experiments" section at the bottom of the page lets you change layer counts and opacity and read the resulting pixel values.

---

# How it works

> Every figure is output from the demo's own renderer, assembled by [`tools/figures.js`](tools/figures.js).

**Contents**: [1 Addition](#1-additive-blending-overlaps-get-brighter) / [2 Colors](#2-pick-colors-that-can-heat-up) / [3 Fire](#3-fire-is-one-puff-many-times) / [4 Bright backdrops and cover](#4-bright-backdrops-wash-it-out-cover-fixes-it) / [5 What not to add](#5-what-not-to-add) / [6 The spells](#6-the-spells) / [7 Not a light](#7-additive-blending-is-not-a-light) / [8 Frame pipeline](#8-one-frame-step-by-step) / [9 The art](#9-the-art-is-code-too) / [10 Verification](#10-checked-on-the-gpu)

## 1. Additive blending: overlaps get brighter

![1 to 6 layers with normal and additive blending](docs/images/stack.en.png)

One to six layers of the same orange puff, `(1, 0.40, 0.07)` at opacity 0.5. Only the formula differs.

| | Formula | WebGL state | After 6 layers |
|---|---|---|---|
| **Normal** | `dst × (1 − α) + src × α` | `blendFunc(SRC_ALPHA, ONE_MINUS_SRC_ALPHA)` | `#fb6512`, still the same orange |
| **Additive** | `dst + src × α` | `blendFunc(SRC_ALPHA, ONE)` | `#ffff52`, bright yellow |

The **hue shifts** because each channel clips at 255 on its own.

![RGB values against layer count](docs/images/graph.en.png)

In the additive graph (right), R hits the ceiling first. G then catches up, which makes yellow, and B climbs last toward white.
Normal blending (left) only approaches the source color and can never pass it.

Addition has another useful property: **draw order does not matter**, so particles need no depth sorting.

![324 puffs drawn in random order](docs/images/order.en.png)

After shuffling 324 puffs, normal blending changes visibly, while the additive result differs by at most 1 (8-bit rounding).

## 2. Pick colors that can heat up

![How each color stacks](docs/images/ramps.png)

With additive blending, you choose a source color for what it becomes after overlapping. **Leave white out of the source and let the overlaps make it.**

- **Pure red `(1, 0, 0)`** has no G or B, so it stays red forever. Mix a little green into fire.
- **Orange** turns yellow, **blue `(0.1, 0.35, 1)`** turns pale cyan and **purple `(0.55, 0.15, 1)`** turns pink. One color is enough for each kind of magic.

Fire particles walk through four colors over their lifetime ([`src/particles.js`](src/particles.js)):

| Newborn (core) | | | Dying (edge) |
|---|---|---|---|
| `#ffa838` | `#ff6612` | `#cc290a` | `#8c120a` |

## 3. Fire is one puff, many times

![From a single puff to a flame](docs/images/anatomy.png)

A flame here is roughly 200 soft discs. Each is born large, accelerates upward and shrinks away.
The base is crowded, so it burns white. The tip is sparse, so it stays dark red. **Nobody painted that temperature gradient; density produces it.**

If the core turns into a flat white blob, **lower the opacity** before touching the colors. Flame puffs in this demo use 0.22–0.32. The article suggests around 0.6, and this demo goes lower because it draws more particles.

![Three-step puff and smooth puff](docs/images/fluff.png)

Puffs are not images. The fragment shader computes them from distance. For pixel art, alpha has **three steps, 1 / 0.56 / 0.22**, and centers snap to whole pixels. Overlapping steps become bands of color that read like hand-drawn fire.

```glsl
float fall(float d) {                             // d = distance from center, 1 at the rim
  if (uSmooth > 0.5) { float k = max(0.0, 1.0 - d * d); return k * k; }
  return d < 0.42 ? 1.0 : d < 0.72 ? 0.56 : d < 1.0 ? 0.22 : 0.0;
}
```

## 4. Bright backdrops wash it out: cover fixes it

Addition can only brighten. Over a backdrop that is already bright, it hits the ceiling at once and the fire loses both its color and its shape.

![Three stages by three blend rules](docs/images/compare-3.png)

Follow the middle column (additive) downward: the brighter the backdrop, the less fire is left. The left column (normal) keeps the shape but has no heat.
The fix is to **hide a little of the backdrop first, then add**. How much you hide is the **cover** value.

```
out = dst × (1 − α × cover) + src × α
```

With premultiplied-alpha blending, that is a one-line change to the shader output:

```glsl
fragColor = vec4(rgb * a, a * cover);             // add all of the light, hide only cover's share
```
```js
gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
```

**Cover = 0 is exactly additive and cover = 1 is exactly normal.** The two modes are the ends of a single knob.

| Sweeping cover 0 → 1 → 0 (particles frozen) | Three panels in the sunlit hall |
|---|---|
| ![sweep](docs/images/sweep.gif) | ![compare](docs/images/compare.gif) |

![Three backdrops by five cover values](docs/images/matrix.en.png)

Set it per stage. If a stage mixes light and dark areas, tune for the brightest one.

| Stage | Cover |
|---|---|
| Dark (night, caves) | 0 |
| Bright interior | start at 0.35 |
| Pale sky, snow | 0.5–0.7 |

> With cover above 0, the formula hides some of the backdrop, so strict order independence no longer holds.

## 5. What not to add

![Smoke, shadow and a character, normal and additive](docs/images/wrong.en.png)

Black is 0, so **adding it does nothing**. Smoke becomes a glowing cloud, shadows vanish and black outlines drop out. **Add only what glows** and draw everything else with normal blending.

A single explosion uses both:

![Explosion breakdown](docs/images/explosion.png)

Smoke and debris go down first with normal blending, then fire and sparks are added on top. Keeping two batches, `solid` (always normal) and `glow` (switchable), guarantees that order.
Turn on "Additive smoke (wrong)" in the demo to see the mistake for yourself.

## 6. The spells

The code is in [`src/spells.js`](src/spells.js). Each spell is a small script that emits particles every frame.

| | How it is made |
|---|---|
| ![fireball](docs/images/fireball.gif) | **Fireball**: ten puffs per frame from a moving point. Head puffs are large and short-lived; tail puffs drift backward. The impact splits into fire, sparks, a shockwave and smoke. |
| ![stream](docs/images/stream.gif) | **Flames**: thin and dense at the staff, wide and sparse further out. Density alone gives the white → yellow → red gradient. The shield is a hexagon grid drawn in the shader. |
| ![meteor](docs/images/meteor.gif) | **Meteor**: the rock is normal, the tail additive. Smoke and embers follow the impact. Smoke puffs are multiplied by nearby lights, so they glow red from below. |
| ![arcane](docs/images/arcane.gif) | **Arcane**: a single blue. Seven bolts curve toward the target. Blue is close to the color of the sky, which is where cover 0.6 pays off. |
| ![void](docs/images/void.gif) | **Void orb**: particles are pulled inward with a sideways force added, which makes a vortex. |
| ![bolt](docs/images/bolt.gif) | **Lightning**: repeatedly offset the midpoint of a segment to get a jagged line, and redraw it every four frames. |

**Lightning is three lines.** The same blue-violet, from wide and faint to thin and strong, gives a white-hot core.

![The three layers of lightning](docs/images/bolt.png)

**The black core of the void orb cannot be additive.** Added black is invisible, so the core is painted first with normal blending and only its rim is added.

![With and without the black core](docs/images/void.png)

## 7. Additive blending is not a light

![With and without lights](docs/images/lights.png)

Addition only brightens the pixels directly under a particle. However bright the explosion, the walls, floor and characters stay unlit (left).
The demo computes **real lights** separately (right): up to 24 point lights shade a normal map, and their intensity is quantized and dithered to sit well with the pixel art. Press `L` to toggle them.

## 8. One frame, step by step

![Intermediate buffers](docs/images/buffers.png)

```mermaid
flowchart LR
  A["Background layers<br/>+ characters"] --> G["G-buffer<br/>color + normals"]
  G --> L["Lighting<br/>≤24 point lights, shadows, floor reflections"]
  L --> S["Smoke, debris, black core<br/>normal blending"]
  S --> P["Glowing particles<br/>normal / additive / cover"]
  P --> F["Foreground silhouettes"]
  P -. glow only .-> H["Downsample + blur<br/>halo"]
  F --> O["640×360 → screen<br/>nearest-neighbor"]
  H --> O
```

- **Internal resolution is 640×360**, scaled up at the end with pixels kept crisp.
- **Particles are instanced.** Each is 12 floats, and shapes such as streaks, rings, hex grids and magic circles are computed in the shader.
- **The halo follows the same rule.** Glowing particles are drawn on black and blurred, and the result is treated as one more big puff, blended with additive or cover.
- **The three-panel view** draws the same particles into three targets and changes only the blending. The simulation runs once.
- **Blending uses sRGB values directly.** Linear-light blending (HDR 2D, for example) looks different, so decide which one you use before tuning colors.

Lighting, halo and floor reflections are additions of this demo and are not part of the article.

## 9. The art is code too

| File | What it does |
|---|---|
| [`src/paint.js`](src/paint.js) | The brushes. Paints with color ramps and 8×8 Bayer dithering, and derives the normal map from a height value stored with each pixel. Includes masonry, columns, clouds, foliage and ivy. |
| [`src/stages.js`](src/stages.js) | The three stages, split into far, middle, near and front layers for parallax. Generated once at startup. |
| [`src/raster.js`](src/raster.js) | A small rasterizer for characters. Ellipses, capsules and cloth record shade and normals; outlines and contact shadows between parts are automatic. |
| [`src/characters.js`](src/characters.js) | The two casters. A pose is a set of numbers that springs toward its target. Characters are redrawn every frame, so rotation never breaks the pixels. |

## 10. Checked on the GPU

The "GPU self-test" at the bottom of the page draws small scenes with the demo's own draw call and checks the values returned by `readPixels`.

| Claim | Result in Chrome on a Mac |
|---|---|
| 6 orange layers, normal (article: `#fc6512`) | `#fb6512` |
| 6 orange layers, additive (article: `#ffff52`) | `#ffff52` |
| Cover 0 = additive | max diff 0 |
| Cover 1 = normal | max diff 0 |
| Adding black changes nothing | max diff 0 |
| Additive ignores draw order (324 puffs) | max diff 1 |

All randomness is seeded, so the same actions produce the same picture.

## In other engines

| | Additive | Cover version |
|---|---|---|
| Godot 4 | `CanvasItemMaterial` with Blend Mode set to Add | `render_mode blend_premul_alpha;` plus the shader line above |
| Unity | `Blend SrcAlpha One` | `Blend One OneMinusSrcAlpha` |
| GameMaker | `gpu_set_blendmode(bm_add)`, then back to `bm_normal` | — |
| Phaser | `setBlendMode(Phaser.BlendModes.ADD)` | — |
| Canvas 2D | `globalCompositeOperation = 'lighter'` | — |

Only WebGL2 and Canvas 2D were tested in this repository. The rest comes from the article.

## Common pitfalls

| Symptom | Fix |
|---|---|
| The core is flat white | Keep white out of the source and lower the opacity |
| Fire disappears in daylight | Raise cover, starting at 0.35 |
| Red fire never turns yellow | Mix a little green into the source color |
| Smoke glows, outlines vanish | Use normal blending for anything that does not glow |
| Edges look dark or too thin | Check that premultiplied art is not multiplied by alpha again |
| The room does not light up | Use a light, not additive blending |

The demo has no full-screen white flashes, because they can trigger photosensitive seizures.

## Run it locally

There is no build step. The page uses ES modules, so serve it instead of opening the file directly.

```bash
python3 -m http.server 8000
```

To regenerate the README images (needs Google Chrome and Node.js):

```bash
node tools/serve.mjs 8791
```
```bash
cd tools && npm install && node capture.mjs
```

## License

[MIT](LICENSE). Technique from [Additive blending for 2D fire, magic & glow — SpriteCook](https://www.spritecook.ai/blog/additive-blending-2d-fire-magic-glow). The code and art here are original; no images or demo files from the article are used.

export const T = {
  ja: {
    title: '2D 加算合成ラボ', sub: '炎・魔法・グローは「足し算」で熱くなる', readme: '技術解説 (README)', langBtn: 'English',
    stage: '舞台', ruins: '月夜の廃神殿', hall: '昼の大広間', sky: '天空のテラス', ruinsS: '暗い', hallS: '明るい', skyS: 'とても明るい',
    blend: '重ね方', normal: '通常', add: '加算', coverB: 'cover', cover: 'cover（背景を隠す量）', opacity: '粒子の不透明度', rec: 'おすすめに戻す', recMark: 'おすすめ',
    spells: '魔法', spellsHint: '選んでから画面をクリック／タップ。ブラシは押したままなぞる',
    fireball: '火球', stream: '火炎放射', meteor: '隕石', arcane: '魔弾', void: '虚空球', bolt: '雷', clash: '激突', brush: 'ブラシ',
    fire: '炎', blue: '青', purple: '紫', green: '緑', red: '純赤',
    view: '表示', compare: '3 枚で比較', wipe: 'ワイプ比較', lights: 'ライト', halo: 'にじみ', smooth: 'なめらか粒子', smokeAdd: '煙も加算（失敗例）', auto: '自動対戦', slow: 'スロー', pause: '一時停止', buffer: '途中の絵', bFinal: '完成', bAlb: '色', bNrm: '法線', bLight: 'ライト', bGlow: '光る粒子だけ',
    keys: 'キー：1–8 魔法 ／ B 重ね方 ／ G 舞台 ／ C 3 枚比較 ／ W ワイプ ／ [ ] cover ／ L ライト ／ H にじみ ／ A 自動対戦 ／ Space 一時停止',
    hintNormal: '通常合成：何枚重ねても元の色より明るくならない。炎が色紙のように平たく見える。', hintAddDark: '加算：重なるほど 赤→橙→黄→白 と熱くなる。暗い舞台ならこのままで完成。', hintAddBright: '加算のまま明るい舞台に出すと、白く飛んで形も色も消える。cover に切り替えてみよう。', hintCover0: 'cover = 0 は加算とまったく同じ。暗い舞台ではこれでよい。', hintCover: 'cover = {c}：背景を少し隠してから足すので、明るい場所でも炎の色と形が残る。', hintCover1: 'cover = 1 は通常合成とまったく同じ。', hintCompare: '同じ場所・同じ粒子を 3 通りで重ねている。マウスを左右に動かすと見る場所が変わる。', hintWipe: '仕切り線をドラッグして、同じ炎を 3 通りで見比べる。', hintDark: '加算は光源ではない。ライトを切ると、炎は明るいのに壁や床や人物は照らされない。',
    labTitle: '実験室', labSub: 'カードの絵はすべて、上の舞台と同じ WebGL の粒子を描いて画素を読み戻したもの',
    c1: '重ねると熱くなる', c1p: '同じ色の綿毛を同じ場所に重ねていく。通常合成は元の色で止まり、加算は R が 255 で頭打ちになったあと G・B が追いかけて色が変わる。', layers: '枚数', alpha: '不透明度', bg: '背景',
    c2: 'cover のつまみ', c2p: '同じ焚き火を、暗さの違う 3 つの背景に 5 段階の cover で重ねる。暗い背景は 0、昼の広間は 0.35、淡い空は 0.6 あたりがちょうどよい。',
    c3: '加算してはいけないもの', c3p: '黒を足しても 0 のまま。だから煙は光る雲になり、影と黒い輪郭は消える。光らないものは通常合成で描く。', smoke: '煙', shadow: '影', chara: '人物',
    c4: '描く順番を混ぜる', c4p: '324 枚の綿毛をランダムな順で描き直し、画素を比べる。足し算は順番を入れ替えても答えが同じ（8bit の丸めで最大 1 だけずれることがある）。', shuffle: '順番を混ぜる', diffN: '通常：最大の差', diffA: '加算：最大の差',
    c5: 'GPU の自己テスト', c5p: '記事の主張を、この端末の GPU で描いた画素で確かめる。', run: 'もう一度実行', pass: '合格', fail: '不合格',
    t1: '橙を 6 枚：通常 → #{a}', t2: '橙を 6 枚：加算 → #{a}', t3: 'cover 0 ＝ 加算（最大の差 {a}）', t4: 'cover 1 ＝ 通常（最大の差 {a}）', t5: '黒を加算しても変化なし（最大の差 {a}）', t6: '加算は順番によらない（最大の差 {a}）', t7: '純赤は 12 枚重ねても #{a} のまま', t8: '青 (0.1, 0.35, 1) は淡いシアン #{a} へ',
    foot: '参考記事', footNote: '絵・動き・エフェクトはすべてコードで生成（画像アセットなし）。画面全体が白く光る演出は入れていません。', loading: '舞台を描いています…', nogl: 'このブラウザでは WebGL2 が使えません。',
  },
  en: {
    title: '2D Additive Blending Lab', sub: 'Fire, magic and glow heat up by simple addition', readme: 'How it works (README)', langBtn: '日本語',
    stage: 'Stage', ruins: 'Moonlit ruins', hall: 'Sunlit hall', sky: 'Sky terrace', ruinsS: 'dark', hallS: 'bright', skyS: 'very bright',
    blend: 'Blending', normal: 'Normal', add: 'Additive', coverB: 'Cover', cover: 'Cover (how much backdrop is hidden)', opacity: 'Particle opacity', rec: 'Use recommended', recMark: 'recommended',
    spells: 'Spells', spellsHint: 'Pick one, then click or tap the stage. Hold and drag for the brush',
    fireball: 'Fireball', stream: 'Flames', meteor: 'Meteor', arcane: 'Arcane', void: 'Void orb', bolt: 'Lightning', clash: 'Clash', brush: 'Brush',
    fire: 'Fire', blue: 'Blue', purple: 'Purple', green: 'Green', red: 'Pure red',
    view: 'View', compare: 'Compare ×3', wipe: 'Wipe', lights: 'Lights', halo: 'Halo', smooth: 'Smooth particles', smokeAdd: 'Additive smoke (wrong)', auto: 'Auto duel', slow: 'Slow', pause: 'Pause', buffer: 'Buffers', bFinal: 'Final', bAlb: 'Color', bNrm: 'Normals', bLight: 'Lights', bGlow: 'Glow only',
    keys: 'Keys: 1–8 spells / B blending / G stage / C compare / W wipe / [ ] cover / L lights / H halo / A auto duel / Space pause',
    hintNormal: 'Normal: stacking never gets brighter than the source color, so fire looks like flat colored paper.', hintAddDark: 'Additive: overlaps heat up from red to orange to yellow to white. On a dark stage, this is all you need.', hintAddBright: 'Plain additive on a bright stage blows out to white and loses its shape. Try switching to Cover.', hintCover0: 'Cover = 0 is exactly additive. That is right for a dark stage.', hintCover: 'Cover = {c}: hide a little backdrop first, then add. Fire keeps its color and shape in daylight.', hintCover1: 'Cover = 1 is exactly normal blending.', hintCompare: 'Same place, same particles, blended three ways. Move the pointer to pan.', hintWipe: 'Drag the dividers to sweep the three blends over the same fire.', hintDark: 'Additive blending is not a light. With lights off the fire is bright, but nothing around it is lit.',
    labTitle: 'Experiments', labSub: 'Every picture here is drawn with the same WebGL particles as the stage, then read back pixel by pixel',
    c1: 'Overlap makes heat', c1p: 'Stack the same puff in the same place. Normal blending stops at the source color. Additive clips R at 255, then G and B catch up and the hue shifts.', layers: 'Layers', alpha: 'Opacity', bg: 'Backdrop',
    c2: 'The cover knob', c2p: 'One campfire over three backdrops at five cover values. Around 0 suits the dark one, 0.35 the hall, 0.6 the pale sky.',
    c3: 'What not to add', c3p: 'Adding black adds nothing. Smoke turns into a glowing cloud, and shadows and black outlines vanish. If it does not glow, draw it with normal blending.', smoke: 'Smoke', shadow: 'Shadow', chara: 'Character',
    c4: 'Shuffle the draw order', c4p: 'Draw 324 puffs in a random order and compare pixels. Sums do not care about order (8-bit rounding can differ by 1).', shuffle: 'Shuffle', diffN: 'Normal: max diff', diffA: 'Additive: max diff',
    c5: 'GPU self-test', c5p: 'Checks the claims with pixels rendered on your own GPU.', run: 'Run again', pass: 'PASS', fail: 'FAIL',
    t1: '6 orange layers, normal → #{a}', t2: '6 orange layers, additive → #{a}', t3: 'Cover 0 equals additive (max diff {a})', t4: 'Cover 1 equals normal (max diff {a})', t5: 'Adding black changes nothing (max diff {a})', t6: 'Additive ignores draw order (max diff {a})', t7: 'Pure red stays #{a} after 12 layers', t8: 'Blue (0.1, 0.35, 1) becomes pale cyan #{a}',
    foot: 'Based on', footNote: 'All art, animation and effects are generated in code, with no image assets. There are no full-screen white flashes.', loading: 'Painting the stages…', nogl: 'WebGL2 is not available in this browser.',
  },
};
let cur = 'ja';
export const t = (k, v = {}) => (T[cur][k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n]);
export const lang = () => cur;
export function setLang(l) {
  cur = l; document.documentElement.lang = l; document.title = t('title');
  document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
}

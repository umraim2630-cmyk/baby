// 赤ちゃんの状態と、1時間ごとの成長(変異)ロジック。
// 外見は appearance オブジェクトで表現し、クライアントがSVGとして描画する。

import { emptyVector, NUTRIENT_KEYS, dominantKey, nutrientLabel } from './analyze.js';

const EYE_STYLES = ['round', 'sparkle', 'sleepy', 'slit', 'spiral', 'hollow', 'multi_pupil'];
const MOUTH_TYPES = ['smile', 'open', 'tiny', 'wavy', 'fangs', 'zigzag', 'multi', 'stitched', 'drool'];
const BODY_TYPES = ['round', 'blob', 'lumpy', 'elongated', 'melty'];
const APPENDAGES = [
  'horns', 'halo', 'antenna', 'wings', 'tail',
  'tentacles', 'extra_arms', 'mushrooms', 'third_eye', 'spider_legs', 'spikes',
];
const AURAS = ['none', 'sparkle', 'dark', 'miasma', 'rainbow'];
const PATTERNS = ['none', 'spots', 'stars', 'veins', 'scales'];

const STAGES = [
  { minAge: 0, name: 'うまれたて' },
  { minAge: 3, name: 'ねんね期' },
  { minAge: 8, name: 'はいはい期' },
  { minAge: 16, name: 'あんよ期' },
  { minAge: 28, name: 'おしゃべり期' },
  { minAge: 44, name: 'へんよう期' },
  { minAge: 64, name: 'かくせい期' },
  { minAge: 96, name: '「なにか」' },
];

export function initialState(now = Date.now()) {
  return {
    bornAt: now,
    age: 0, // 経過ティック数(=時間)
    lastTickIndex: null,
    lonelyStreak: 0,
    stats: { cuteness: 60, creepiness: 5, vitality: 70, chaos: 5 },
    appearance: {
      seed: 1,
      sizeScale: 0.85,
      hue: 350,
      bodyType: 'round',
      eyeCount: 2,
      eyeStyle: 'round',
      mouthType: 'smile',
      cheeks: true,
      appendages: [],
      aura: 'none',
      pattern: 'none',
    },
    mood: 'うまれたばかりで、きょとんとしている。',
    lastChanges: ['あかちゃんが うまれた!'],
    history: [],
  };
}

// 決定的な疑似乱数(mulberry32)。同じseedなら同じ変異になる。
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

export function stageFor(age) {
  let current = STAGES[0];
  for (const s of STAGES) if (age >= s.minAge) current = s;
  return current.name;
}

function sumVectors(posts) {
  const total = emptyVector();
  for (const post of posts) {
    const v = post.analysis?.vector;
    if (!v) continue;
    for (const key of NUTRIENT_KEYS) total[key] += v[key] ?? 0;
  }
  return total;
}

// 1ティック(1時間)ぶんの成長を適用する
export function applyTick(state, posts, tickIndex, now = Date.now()) {
  const nutrients = sumVectors(posts);
  const fed = posts.length > 0;
  const changes = [];

  state.age += 1;
  state.lastTickIndex = tickIndex;
  state.lonelyStreak = fed ? 0 : state.lonelyStreak + 1;

  // --- ステータス更新 ---
  const s = state.stats;
  const n = nutrients;
  s.cuteness += n.love * 2.2 + n.joy * 1.2 + n.food * 0.4 - n.fear * 0.8 - n.anger * 0.8 - n.weird * 0.5;
  s.creepiness += n.fear * 2.4 + n.weird * 1.8 + n.sadness * 0.7 + n.anger * 0.5 - n.love * 0.9 - n.joy * 0.5;
  s.vitality += n.energy * 1.8 + n.joy * 0.8 + n.food * 1.2 - n.sleepy * 1.5 - n.sadness * 1.0;
  s.chaos += n.weird * 2.0 + n.anger * 1.4 + n.fear * 0.6 - n.sleepy * 0.5;

  if (!fed) {
    // 誰にも話しかけられなかった時間。さみしさは、少しずつ「別のもの」に変わる。
    s.creepiness += 2.5;
    s.cuteness -= 1.5;
    s.vitality -= 2;
    changes.push('だれも きてくれなかった…');
  }

  // ゆるやかに中庸へ戻る(放置しても振り切れっぱなしにならない)
  for (const key of Object.keys(s)) {
    s[key] = clamp(s[key] + (50 - s[key]) * 0.03, 0, 100);
  }

  // --- 外見の変異 ---
  const rng = mulberry32((state.appearance.seed * 31 + tickIndex) >>> 0);
  const a = state.appearance;
  a.seed = Math.floor(rng() * 2 ** 31);

  const creepDrive = s.creepiness / 100 + n.fear * 0.05 + n.weird * 0.05;
  const cuteDrive = s.cuteness / 100 + n.love * 0.05;
  const chaosDrive = s.chaos / 100;

  // 体型: 食べ物で育ち、混沌で歪む
  a.sizeScale = clamp(a.sizeScale + n.food * 0.02 + (fed ? 0.01 : -0.015) + (rng() - 0.5) * 0.04, 0.7, 1.6);
  if (rng() < 0.15 + chaosDrive * 0.35) {
    const prev = a.bodyType;
    const pool = s.creepiness > 55 ? ['lumpy', 'elongated', 'melty', 'blob'] : BODY_TYPES;
    a.bodyType = pick(rng, pool);
    if (a.bodyType !== prev) changes.push(bodyChangeMessage(a.bodyType));
  }

  // 目: 怪異ドライブが強いほど増えたり渦を巻いたりする
  if (rng() < 0.2 + creepDrive * 0.45) {
    const prevCount = a.eyeCount;
    if (creepDrive > 0.5 && rng() < 0.6) {
      a.eyeCount = clamp(a.eyeCount + (rng() < 0.75 ? 1 : 2), 0, 9);
    } else if (cuteDrive > creepDrive) {
      a.eyeCount = 2;
    } else {
      a.eyeCount = clamp(a.eyeCount + (rng() < 0.5 ? -1 : 1), 0, 9);
    }
    if (a.eyeCount > prevCount) changes.push(`めが ふえて ${a.eyeCount}こに なった`);
    if (a.eyeCount < prevCount) changes.push(a.eyeCount === 0 ? 'めが きえた' : 'めが へった');
  }
  if (rng() < 0.25 + chaosDrive * 0.3) {
    let pool;
    if (n.sleepy > 1) pool = ['sleepy'];
    else if (creepDrive > 0.55) pool = ['spiral', 'hollow', 'slit', 'multi_pupil'];
    else if (cuteDrive > 0.6) pool = ['round', 'sparkle'];
    else pool = EYE_STYLES;
    const prev = a.eyeStyle;
    a.eyeStyle = pick(rng, pool);
    if (a.eyeStyle !== prev) changes.push(eyeStyleMessage(a.eyeStyle));
  }

  // 口: 怒りで牙、混沌でギザギザや複数口
  if (rng() < 0.2 + chaosDrive * 0.35 + n.anger * 0.05) {
    let pool;
    if (n.anger > 1.5) pool = ['fangs', 'zigzag'];
    else if (creepDrive > 0.6) pool = ['zigzag', 'multi', 'stitched', 'drool', 'fangs'];
    else if (cuteDrive > 0.6) pool = ['smile', 'tiny', 'open'];
    else pool = MOUTH_TYPES;
    const prev = a.mouthType;
    a.mouthType = pick(rng, pool);
    if (a.mouthType !== prev) changes.push(mouthChangeMessage(a.mouthType));
  }

  // 付属物: 生えたり抜けたりする
  if (rng() < 0.2 + creepDrive * 0.3 + chaosDrive * 0.2) {
    if (a.appendages.length >= 5 || (a.appendages.length > 0 && rng() < 0.3)) {
      const removed = a.appendages.splice(Math.floor(rng() * a.appendages.length), 1)[0];
      changes.push(`${appendageName(removed)}が ぽろりと とれた`);
    } else {
      const cutePool = ['halo', 'wings', 'antenna', 'tail', 'horns'];
      const creepPool = ['tentacles', 'extra_arms', 'mushrooms', 'third_eye', 'spider_legs', 'spikes'];
      const pool = (creepDrive > cuteDrive ? creepPool : cutePool).filter((x) => !a.appendages.includes(x));
      if (pool.length > 0) {
        const grown = pick(rng, pool);
        a.appendages.push(grown);
        changes.push(`${appendageName(grown)}が はえてきた`);
      }
    }
  }

  // 肌の色: 栄養の混ざりぐあいで色相が流れていく
  const hueShift =
    n.joy * 4 + n.love * 6 - n.fear * 10 - n.weird * 8 - n.sadness * 5 + (rng() - 0.5) * 20;
  a.hue = ((a.hue + hueShift) % 360 + 360) % 360;

  // オーラと模様
  if (rng() < 0.18 + creepDrive * 0.25) {
    const prev = a.aura;
    if (creepDrive > 0.6) a.aura = pick(rng, ['dark', 'miasma']);
    else if (cuteDrive > 0.6) a.aura = pick(rng, ['sparkle', 'rainbow', 'none']);
    else a.aura = pick(rng, AURAS);
    if (a.aura !== prev && a.aura !== 'none') changes.push(auraMessage(a.aura));
  }
  if (rng() < 0.15 + chaosDrive * 0.25) {
    a.pattern = creepDrive > 0.55 ? pick(rng, ['veins', 'spots', 'scales']) : pick(rng, PATTERNS);
  }
  a.cheeks = cuteDrive >= 0.35;

  // --- 気分メッセージ ---
  const dom = dominantKey(nutrients);
  state.mood = moodMessage(state, dom, fed);
  if (changes.length === 0) changes.push('きょうも すこしだけ おおきくなった');
  state.lastChanges = changes;

  // --- 成長アルバムに記録 ---
  state.history.push({
    time: now,
    age: state.age,
    stage: stageFor(state.age),
    appearance: JSON.parse(JSON.stringify(a)),
    stats: { ...s },
    changes: [...changes],
    postCount: posts.length,
    dominant: dom ? nutrientLabel(dom) : null,
  });
  if (state.history.length > 96) state.history.splice(0, state.history.length - 96);

  return changes;
}

function bodyChangeMessage(type) {
  return {
    round: 'からだが まんまるに なった',
    blob: 'からだが ぷにぷにに なった',
    lumpy: 'からだが ごつごつと ふくらんだ',
    elongated: 'からだが にゅるりと のびた',
    melty: 'からだが とろけはじめた',
  }[type];
}

function eyeStyleMessage(style) {
  return {
    round: 'ひとみが まんまるに すんだ',
    sparkle: 'ひとみが きらきら かがやいた',
    sleepy: 'ねむそうな めに なった',
    slit: 'ひとみが すうっと ほそくなった',
    spiral: 'ひとみが ぐるぐる うずをまいた',
    hollow: 'めが うつろに なった',
    multi_pupil: 'ひとつのめに ひとみが ふたつ うかんだ',
  }[style];
}

function mouthChangeMessage(type) {
  return {
    smile: 'にっこり わらうように なった',
    open: 'くちを あんぐり あけている',
    tiny: 'くちが ちいさく すぼまった',
    wavy: 'くちが なみなみに なった',
    fangs: 'きばが はえた',
    zigzag: 'くちが ギザギザに さけた',
    multi: 'くちが もうひとつ ふえた',
    stitched: 'くちが ぬいあわされた',
    drool: 'よだれが とまらなくなった',
  }[type];
}

function appendageName(key) {
  return {
    horns: 'ちいさなツノ',
    halo: 'てんしのわっか',
    antenna: 'ふしぎなアンテナ',
    wings: 'ちいさなつばさ',
    tail: 'しっぽ',
    tentacles: 'しょくしゅ',
    extra_arms: 'あたらしいうで',
    mushrooms: 'キノコ',
    third_eye: 'ひたいのめ',
    spider_legs: 'ほそながいあし',
    spikes: 'トゲ',
  }[key];
}

function auraMessage(aura) {
  return {
    sparkle: 'きらきらした ひかりを まといはじめた',
    rainbow: 'にじいろの オーラが でている',
    dark: 'くらい なにかが まとわりついている',
    miasma: 'あやしい けむりが たちのぼっている',
  }[aura];
}

function moodMessage(state, dom, fed) {
  const s = state.stats;
  if (!fed) {
    return state.lonelyStreak >= 3
      ? 'ずっと ひとりぼっち。くらやみの ほうを じっと みている。'
      : 'すこし さみしそうに、みんなを まっている。';
  }
  const domMoods = {
    joy: 'ごきげんで きゃっきゃと わらっている。',
    love: 'あまえんぼうモード。だっこを ねだっている。',
    sadness: 'もらいなきして、めが うるうるしている。',
    anger: 'ぷんすかしている。ちかづくと ちょっと あぶない。',
    fear: 'くらい ことばを のみこんで、ひとみの おくが ざわめいている。',
    weird: 'なにかが たいないで うごめいている きがする。',
    food: 'おなかいっぱいで まんぞくそう。',
    sleepy: 'うとうと。ゆめと うつつの あいだに いる。',
    energy: 'げんきいっぱい! へやじゅうを ころがりまわっている。',
  };
  let msg = domMoods[dom] ?? 'きょうも みんなの ことばを たべて そだっている。';
  if (s.creepiness > 70) msg += ' …でも、その わらいかたは にんげんの ものではない。';
  else if (s.creepiness > 45 && s.cuteness > 45) msg += ' かわいい。かわいいけど、なんだか きもちわるい。';
  return msg;
}

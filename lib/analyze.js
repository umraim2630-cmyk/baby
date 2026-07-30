// 投稿テキストを解析して「栄養素ベクトル」に変換する。
// 栄養素は赤ちゃんの成長方向(可愛い/元気/不気味/異形...)を決める。

const DICTIONARIES = {
  joy: {
    words: [
      '嬉しい', 'うれしい', '楽しい', 'たのしい', '最高', 'さいこう', '幸せ', 'しあわせ',
      'ありがとう', 'やった', 'わーい', 'ハッピー', 'いい天気', '晴れ', 'ラッキー',
      '笑', 'www', '草', 'にこにこ', 'ワクワク', 'わくわく', 'ご機嫌', '面白',
    ],
    label: 'よろこび',
  },
  love: {
    words: [
      '好き', 'すき', '愛', 'だいすき', '大好き', 'かわいい', '可愛い', 'カワイイ',
      '推し', '尊い', 'ぎゅっ', 'なでなで', 'よしよし', 'ちゅき', '恋', 'いとしい', '愛しい',
    ],
    label: 'あいじょう',
  },
  sadness: {
    words: [
      '悲しい', 'かなしい', 'つらい', '辛い', '泣', 'なける', '涙', '寂しい', 'さみしい', 'さびしい',
      '疲れた', 'つかれた', 'しんどい', 'はぁ', 'ため息', '憂鬱', 'ゆううつ', '孤独', 'へこむ', '凹む',
      'だるい', 'むなしい', '虚しい',
    ],
    label: 'かなしみ',
  },
  anger: {
    words: [
      'ムカつく', 'むかつく', '怒', 'いらいら', 'イライラ', '嫌い', 'きらい', 'クソ', 'くそ',
      '許せない', 'ふざけ', 'うるさい', 'キレ', '腹立', 'ぶち', '最悪',
    ],
    label: 'いかり',
  },
  fear: {
    words: [
      '怖い', 'こわい', '恐', '闇', 'やみ', '呪', 'のろい', '死', '幽霊', 'おばけ', 'お化け',
      '血', '骨', '墓', '深夜', '真夜中', '悪夢', 'ホラー', '影', '地獄', '悪魔', '亡霊',
      '不気味', 'ぞっと', 'ざわ', '心霊', '怪',
    ],
    label: 'おそれ',
  },
  weird: {
    words: [
      'ぬるぬる', 'ねばねば', 'ぐにゃ', 'うねうね', 'ざわざわ', '触手', '目玉', 'めだま',
      'キノコ', 'きのこ', '粘液', '蠢', 'うごめ', '虫', 'ミミズ', 'ナメクジ', '軟体',
      '異次元', '宇宙', 'エイリアン', '変', 'へんな', '奇妙', '謎', 'なぞ', 'どろどろ', '溶け',
    ],
    label: 'きみょう',
  },
  food: {
    words: [
      '腹減', 'はらへ', 'お腹すいた', 'おなかすいた', '食べ', 'たべ', 'うまい', '美味',
      'おいしい', 'ラーメン', 'カレー', '寿司', 'ケーキ', '甘い', 'あまい', 'チョコ', 'パン',
      'ごはん', 'ご飯', '肉', '野菜', 'おやつ', 'ぺこぺこ', 'もぐもぐ', 'ミルク',
    ],
    label: 'えいよう',
  },
  sleepy: {
    words: [
      '眠い', 'ねむい', '寝たい', 'ねたい', 'おやすみ', 'ふとん', '布団', 'うとうと',
      'すやすや', '昼寝', '睡眠', ' zzz', 'ぐっすり',
    ],
    label: 'ねむけ',
  },
  energy: {
    words: [
      '元気', 'げんき', '頑張', 'がんば', 'ファイト', '走', 'ダッシュ', '筋トレ', '運動',
      'よっしゃ', 'いくぞ', 'うおお', '燃え', 'やる気', '気合',
    ],
    label: 'げんき',
  },
};

const EMOJI_RULES = [
  { pattern: /[😀😁😂🤣😊😄😆🥰😍✨🎉💖❤️🧡💛💚💙💜🩷]/u, key: 'joy', weight: 1.5 },
  { pattern: /[😢😭😞😔💧🌧]/u, key: 'sadness', weight: 1.5 },
  { pattern: /[😡💢👿🤬]/u, key: 'anger', weight: 1.5 },
  { pattern: /[👻💀🩸🕷🕸🦴⚰️🌑]/u, key: 'fear', weight: 2 },
  { pattern: /[👁🐙🦑🍄🪱🛸👽🦠]/u, key: 'weird', weight: 2 },
  { pattern: /[🍚🍜🍰🍫🍞🍖🥛🍙🍣]/u, key: 'food', weight: 1.5 },
  { pattern: /[😴💤🛌]/u, key: 'sleepy', weight: 1.5 },
  { pattern: /[💪🔥⚡🏃]/u, key: 'energy', weight: 1.5 },
];

export const NUTRIENT_KEYS = Object.keys(DICTIONARIES);

export function emptyVector() {
  const v = {};
  for (const key of NUTRIENT_KEYS) v[key] = 0;
  return v;
}

export function analyzePost(text) {
  const vector = emptyVector();
  const matched = [];

  for (const [key, dict] of Object.entries(DICTIONARIES)) {
    for (const word of dict.words) {
      let idx = text.indexOf(word);
      while (idx !== -1) {
        vector[key] += 1;
        if (!matched.includes(word)) matched.push(word);
        idx = text.indexOf(word, idx + word.length);
      }
    }
  }

  for (const rule of EMOJI_RULES) {
    const hits = [...text].filter((ch) => rule.pattern.test(ch)).length;
    if (hits > 0) vector[rule.key] += hits * rule.weight;
  }

  // 「!」の勢いは元気に、「…」の沈黙は悲しみと不気味さに流れる
  const bangs = (text.match(/[!!]/g) || []).length;
  if (bangs) vector.energy += Math.min(bangs, 4) * 0.5;
  const dots = (text.match(/…|\.\.\./g) || []).length;
  if (dots) {
    vector.sadness += dots * 0.5;
    vector.weird += dots * 0.25;
  }

  // 深夜(0〜4時)の投稿はどこか怪しい養分になる
  const hour = new Date().getHours();
  if (hour >= 0 && hour < 4) vector.fear += 0.75;

  // 何にも当てはまらない言葉も、赤ちゃんにとっては「未知のことば」
  const total = Object.values(vector).reduce((a, b) => a + b, 0);
  if (total === 0) {
    vector.weird += 0.5;
    vector.energy += 0.25;
  }

  // 長文はそれだけ栄養が濃い
  const lengthBoost = Math.min(text.length / 60, 1.5);
  for (const key of NUTRIENT_KEYS) vector[key] *= 1 + lengthBoost * 0.3;

  return { vector, matched, dominant: dominantKey(vector) };
}

export function dominantKey(vector) {
  let best = null;
  let bestValue = 0;
  for (const [key, value] of Object.entries(vector)) {
    if (value > bestValue) {
      best = key;
      bestValue = value;
    }
  }
  return best;
}

export function nutrientLabel(key) {
  return DICTIONARIES[key]?.label ?? 'なにか';
}

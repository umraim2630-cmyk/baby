import express from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { analyzePost, nutrientLabel } from './lib/analyze.js';
import { initialState, applyTick, stageFor } from './lib/baby.js';
import * as store from './lib/store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

// 成長間隔。本番仕様は60分。動作確認用に TICK_MINUTES=1 などで短縮できる。
const TICK_MINUTES = Number(process.env.TICK_MINUTES || 60);
const TICK_MS = TICK_MINUTES * 60 * 1000;
// サーバーが長時間止まっていた場合に、さかのぼって処理するティック数の上限
const MAX_CATCHUP_TICKS = 8;
const MAX_POSTS = 500;

const app = express();
app.use(express.json());
// ネイティブアプリ(Expo)からのアクセスを許可する
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.static(path.join(__dirname, 'public')));

// --- 状態の読み込み ---
let db = store.load();
if (!db) {
  db = { baby: initialState(), posts: [] };
  db.baby.lastTickIndex = currentTickIndex();
  store.save(db);
}

function currentTickIndex(now = Date.now()) {
  return Math.floor(now / TICK_MS);
}

function nextTickAt(now = Date.now()) {
  return (currentTickIndex(now) + 1) * TICK_MS;
}

// --- 成長ティック ---
function runPendingTicks() {
  const nowIndex = currentTickIndex();
  let last = db.baby.lastTickIndex ?? nowIndex;
  if (nowIndex <= last) return false;

  // 止まっていた期間が長すぎる場合は直近だけ処理する(暴走防止)
  if (nowIndex - last > MAX_CATCHUP_TICKS) last = nowIndex - MAX_CATCHUP_TICKS;

  for (let tickIndex = last + 1; tickIndex <= nowIndex; tickIndex++) {
    const windowStart = tickIndex * TICK_MS - TICK_MS;
    const windowEnd = tickIndex * TICK_MS;
    const postsInWindow = db.posts.filter((p) => p.time >= windowStart && p.time < windowEnd);
    const changes = applyTick(db.baby, postsInWindow, tickIndex, windowEnd);
    console.log(
      `[tick ${new Date(windowEnd).toISOString()}] posts=${postsInWindow.length} age=${db.baby.age} ` +
        `changes=${changes.join(' / ')}`
    );
  }
  store.save(db);
  return true;
}

runPendingTicks();
setInterval(runPendingTicks, 15 * 1000);

// --- API ---
app.get('/api/state', (req, res) => {
  const baby = db.baby;
  res.json({
    baby: {
      age: baby.age,
      stage: stageFor(baby.age),
      stats: baby.stats,
      appearance: baby.appearance,
      mood: baby.mood,
      lastChanges: baby.lastChanges,
      lonelyStreak: baby.lonelyStreak,
      bornAt: baby.bornAt,
    },
    nextTickAt: nextTickAt(),
    tickMinutes: TICK_MINUTES,
    serverTime: Date.now(),
  });
});

app.get('/api/posts', (req, res) => {
  res.json({ posts: db.posts.slice(-60).reverse() });
});

app.get('/api/history', (req, res) => {
  res.json({ history: db.baby.history.slice(-48).reverse() });
});

app.post('/api/posts', (req, res) => {
  const name = String(req.body?.name ?? '').trim().slice(0, 20) || 'ななしさん';
  const text = String(req.body?.text ?? '').trim().slice(0, 200);
  if (!text) {
    return res.status(400).json({ error: 'ことばを いれてください' });
  }

  const analysis = analyzePost(text);
  const post = {
    id: crypto.randomUUID(),
    name,
    text,
    time: Date.now(),
    analysis,
  };
  db.posts.push(post);
  if (db.posts.length > MAX_POSTS) db.posts.splice(0, db.posts.length - MAX_POSTS);
  store.save(db);

  const dom = analysis.dominant;
  res.json({
    post,
    feedback: dom
      ? `あかちゃんに「${nutrientLabel(dom)}」の えいようが とどいた…`
      : 'あかちゃんは みみを すませている…',
  });
});

app.listen(PORT, () => {
  console.log(`みんなのあかちゃん: http://localhost:${PORT} (tick: ${TICK_MINUTES}分ごと)`);
});

// フロントエンド: 状態の取得・描画・投稿・カウントダウン

const $ = (id) => document.getElementById(id);

let nextTickAt = null;
let serverTimeOffset = 0;
let lastAppearanceJson = null;

async function fetchJson(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'つうしんエラー');
  return res.json();
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---- 赤ちゃんの描画 ----
async function loadState() {
  try {
    const data = await fetchJson('/api/state');
    const { baby } = data;
    nextTickAt = data.nextTickAt;
    serverTimeOffset = data.serverTime - Date.now();

    $('stage').textContent = baby.stage;
    $('age').textContent = `せいご ${baby.age} じかん`;
    $('mood').textContent = baby.mood;

    $('changes').innerHTML = (baby.lastChanges || [])
      .map((c) => `<span class="change-item">✧ ${escapeHtml(c)}</span>`)
      .join('');

    for (const [key, id] of [
      ['cuteness', 'stat-cuteness'],
      ['creepiness', 'stat-creepiness'],
      ['vitality', 'stat-vitality'],
      ['chaos', 'stat-chaos'],
    ]) {
      $(id).style.width = `${Math.round(baby.stats[key])}%`;
    }

    const appearanceJson = JSON.stringify(baby.appearance);
    if (appearanceJson !== lastAppearanceJson) {
      const container = $('babyContainer');
      const changed = lastAppearanceJson !== null;
      lastAppearanceJson = appearanceJson;
      if (changed) {
        container.classList.remove('morph');
        void container.offsetWidth; // アニメーション再トリガー
        container.classList.add('morph');
        setTimeout(() => { container.innerHTML = renderBaby(baby.appearance); }, 500);
        loadHistory();
      } else {
        container.innerHTML = renderBaby(baby.appearance);
      }
    }
  } catch (e) {
    console.error(e);
  }
}

// ---- タイムライン ----
async function loadPosts() {
  try {
    const { posts } = await fetchJson('/api/posts');
    $('postList').innerHTML = posts
      .map((p) => {
        const time = new Date(p.time).toLocaleString('ja-JP', {
          month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
        });
        const tags = (p.analysis?.matched || [])
          .slice(0, 5)
          .map((w) => `<span class="tag">${escapeHtml(w)}</span>`)
          .join('');
        return `<li class="post-item">
          <div class="post-head"><span>${escapeHtml(p.name)}</span><span>${time}</span></div>
          <div class="post-text">${escapeHtml(p.text)}</div>
          ${tags ? `<div class="post-tags">${tags}</div>` : ''}
        </li>`;
      })
      .join('');
  } catch (e) {
    console.error(e);
  }
}

// ---- 成長アルバム ----
async function loadHistory() {
  try {
    const { history } = await fetchJson('/api/history');
    const album = $('album');
    if (!history.length) {
      album.innerHTML = '<p class="album-empty">まだ きろくは ない。さいしょの 1じかんを まとう。</p>';
      return;
    }
    album.innerHTML = history
      .map((h) => {
        const time = new Date(h.time).toLocaleString('ja-JP', {
          month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
        });
        return `<div class="album-item">
          ${renderBaby(h.appearance)}
          <div class="album-caption">${time}<br>${escapeHtml(h.stage)} / ${h.postCount}こ のことば</div>
        </div>`;
      })
      .join('');
  } catch (e) {
    console.error(e);
  }
}

// ---- カウントダウン ----
setInterval(() => {
  if (!nextTickAt) return;
  const remain = nextTickAt - (Date.now() + serverTimeOffset);
  if (remain <= 0) {
    $('countdown').textContent = 'へんかちゅう…';
    loadState();
    return;
  }
  const m = Math.floor(remain / 60000);
  const s = Math.floor((remain % 60000) / 1000);
  $('countdown').textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}, 1000);

// ---- 投稿フォーム ----
$('nameInput').value = localStorage.getItem('babyName') || '';

$('postForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('nameInput').value.trim();
  const text = $('textInput').value.trim();
  if (!text) return;

  const button = e.target.querySelector('button');
  button.disabled = true;
  try {
    localStorage.setItem('babyName', name);
    const result = await fetchJson('/api/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, text }),
    });
    $('textInput').value = '';
    $('feedback').textContent = result.feedback;
    setTimeout(() => { $('feedback').textContent = ''; }, 6000);
    loadPosts();
  } catch (err) {
    $('feedback').textContent = err.message;
  } finally {
    button.disabled = false;
  }
});

// ---- 初期化 & ポーリング ----
loadState();
loadPosts();
loadHistory();
setInterval(loadState, 20 * 1000);
setInterval(loadPosts, 30 * 1000);

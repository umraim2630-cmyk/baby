// appearance オブジェクトから「リアルテイスト」な赤ちゃんのSVGを生成する。
// 肌のグラデーション陰影・虹彩のある目・鼻・耳・産毛を持つ乳児を描き、
// 変異(目の増殖・裂けた口・触手…)はリアルな質感のまま起きる。
// 同じ appearance からは常に同じ姿が描画される(seedで決定的)。

(function (global) {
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

  // ---------- 色ユーティリティ ----------
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s /= 100; l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r, g, b;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
  }
  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex([r, g, b]) {
    const c = (v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
    return `#${c(r)}${c(g)}${c(b)}`;
  }
  function mix(hexA, rgbB, t) {
    const a = hexToRgb(hexA);
    return rgbToHex([0, 1, 2].map((i) => a[i] * (1 - t) + rgbB[i] * t));
  }
  function shade(hex, f) {
    return rgbToHex(hexToRgb(hex).map((v) => v * f));
  }

  let svgCounter = 0;

  function renderBaby(app) {
    const rng = mulberry32(app.seed || 1);
    const uid = 'b' + ((app.seed >>> 0).toString(36)) + (svgCounter++ % 1000);

    // ---- 肌色: 健康な肌色をベースに、育ち方(hue)で血色が変わる ----
    const tint = hslToRgb(app.hue, 48, 72);
    const skin = mix('#f6d7c2', tint, 0.30);
    const skinLight = mix('#fbe9db', tint, 0.20);
    const skinShadow = shade(skin, 0.78);
    const skinDeep = shade(skin, 0.58);
    const lip = mix('#c97f77', tint, 0.25);
    const iris = mix('#7d94a8', tint, 0.45);
    const hairColor = mix('#6b4a33', tint, 0.35);

    // ---- 体格 ----
    const k = 0.85 + ((app.sizeScale - 0.7) / 0.9) * 0.28; // 全身スケール
    const w = 0.9 + (app.sizeScale - 0.7) * 0.45;          // ぽっちゃり度

    const type = app.bodyType;
    const hg = { cx: 200, cy: 140, rx: 76, ry: 78 };       // 頭のジオメトリ
    let torso = { cx: 200, cy: 302, rx: 90 * w, ry: 92 };
    let limb = 30 * w;
    let neck = '';

    if (type === 'blob') {
      torso = { cx: 200, cy: 296, rx: 112 * w, ry: 100 };
      hg.cy = 152; hg.rx = 80; hg.ry = 74;
      limb = 34 * w;
    } else if (type === 'elongated') {
      hg.cy = 96; hg.rx = 62; hg.ry = 88;
      torso = { cx: 200, cy: 306, rx: 74 * w, ry: 90 };
      limb = 22 * w;
      neck = `<path d="M 186 ${hg.cy + hg.ry * 0.8} q -4 40 -8 62 h 44 q -4 -22 -8 -62 Z"
        fill="url(#skin-${uid})"/>`;
    } else if (type === 'lumpy') {
      torso = { cx: 200, cy: 300, rx: 96 * w, ry: 95 };
    } else if (type === 'melty') {
      hg.ry = 84; torso = { cx: 200, cy: 300, rx: 98 * w, ry: 90 };
    }

    const head = headPath(hg);
    const defs = makeDefs(uid, { skin, skinLight, skinShadow, skinDeep, iris, head, torso, type });

    // ---- レイヤー組み立て ----
    const auraLayer = drawAura(app, rng, uid);
    const backParts = drawAppendages(app, hg, torso, rng, 'back', { skin, skinShadow, skinDeep, uid });
    const bodyLayer = drawBody(hg, torso, limb, neck, type, rng, { skin, skinShadow, skinDeep, uid });
    const patternLayer = `<g clip-path="url(#clip-${uid})">${drawPattern(app, hg, torso, rng, skinDeep)}</g>`;
    const hairLayer = drawHair(hg, rng, hairColor, type);
    const faceLayer = drawFace(app, hg, rng, { skin, skinShadow, skinDeep, lip, iris, uid });
    const frontParts = drawAppendages(app, hg, torso, rng, 'front', { skin, skinShadow, skinDeep, uid });

    // 体格スケールは足元(y=406)を基準に適用する
    return `<svg viewBox="0 0 400 430" xmlns="http://www.w3.org/2000/svg" class="baby-svg">
      <defs>${defs}</defs>
      <ellipse cx="200" cy="404" rx="${110 * k * w}" ry="14" fill="#000" opacity="0.22"/>
      <g class="aura">${auraLayer}</g>
      <g transform="translate(200 406) scale(${k.toFixed(3)}) translate(-200 -406)">
        <g class="back">${backParts}</g>
        ${bodyLayer}
        ${patternLayer}
        ${hairLayer}
        ${faceLayer}
        <g class="front">${frontParts}</g>
      </g>
    </svg>`;
  }

  // 乳児の頭蓋: 広い額・ふくらんだ頬・小さな顎
  function headPath(hg) {
    const { cx, cy, rx, ry } = hg;
    return `M ${cx - rx} ${cy - ry * 0.05}
      C ${cx - rx} ${cy - ry * 0.78} ${cx - rx * 0.58} ${cy - ry} ${cx} ${cy - ry}
      C ${cx + rx * 0.58} ${cy - ry} ${cx + rx} ${cy - ry * 0.78} ${cx + rx} ${cy - ry * 0.05}
      C ${cx + rx} ${cy + ry * 0.42} ${cx + rx * 0.72} ${cy + ry * 0.78} ${cx + rx * 0.4} ${cy + ry * 0.92}
      C ${cx + rx * 0.18} ${cy + ry * 1.03} ${cx - rx * 0.18} ${cy + ry * 1.03} ${cx - rx * 0.4} ${cy + ry * 0.92}
      C ${cx - rx * 0.72} ${cy + ry * 0.78} ${cx - rx} ${cy + ry * 0.42} ${cx - rx} ${cy - ry * 0.05} Z`;
  }

  function makeDefs(uid, c) {
    return `
      <radialGradient id="skin-${uid}" gradientUnits="userSpaceOnUse" cx="172" cy="118" r="380">
        <stop offset="0%" stop-color="${c.skinLight}"/>
        <stop offset="48%" stop-color="${c.skin}"/>
        <stop offset="100%" stop-color="${c.skinShadow}"/>
      </radialGradient>
      <radialGradient id="iris-${uid}" cx="38%" cy="35%" r="70%">
        <stop offset="0%" stop-color="${shade(c.iris, 1.35)}"/>
        <stop offset="65%" stop-color="${c.iris}"/>
        <stop offset="100%" stop-color="${shade(c.iris, 0.55)}"/>
      </radialGradient>
      <radialGradient id="socket-${uid}" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="#0a0608"/>
        <stop offset="70%" stop-color="#241017"/>
        <stop offset="100%" stop-color="${c.skinDeep}"/>
      </radialGradient>
      <radialGradient id="darkAura-${uid}" cx="50%" cy="50%" r="50%">
        <stop offset="50%" stop-color="rgba(24,8,36,0)"/>
        <stop offset="80%" stop-color="rgba(24,8,36,0.55)"/>
        <stop offset="100%" stop-color="rgba(24,8,36,0)"/>
      </radialGradient>
      <filter id="soft-${uid}" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="5"/>
      </filter>
      <filter id="soft2-${uid}" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="9"/>
      </filter>
      <clipPath id="clip-${uid}">
        <path d="${c.head}"/>
        <ellipse cx="${c.torso.cx}" cy="${c.torso.cy}" rx="${c.torso.rx}" ry="${c.torso.ry}"/>
      </clipPath>`;
  }

  // ---------- 身体 ----------
  function drawBody(hg, torso, limb, neck, type, rng, c) {
    const { uid } = c;
    const g = `url(#skin-${uid})`;
    const armY = torso.cy - torso.ry * 0.5;
    const parts = [];

    // 脚(おすわり姿勢・胴の手前)
    for (const dir of [-1, 1]) {
      const hipX = torso.cx + dir * torso.rx * 0.28;
      const hipY = torso.cy + torso.ry * 0.5;
      const footX = torso.cx + dir * (torso.rx * 0.72 + 26);
      const footY = torso.cy + torso.ry * 0.72;
      parts.push(`<path d="M ${hipX} ${hipY} Q ${torso.cx + dir * torso.rx * 0.62} ${hipY + 26}
          ${footX} ${footY}" fill="none" stroke="url(#skin-${c.uid})" stroke-width="${limb * 1.25}"
          stroke-linecap="round"/>
        <ellipse cx="${footX + dir * 8}" cy="${footY}" rx="${limb * 0.62}" ry="${limb * 0.48}"
          transform="rotate(${dir * 22} ${footX + dir * 8} ${footY})" fill="url(#skin-${c.uid})"/>
        <path d="M ${footX + dir * 2} ${footY + limb * 0.28} q ${dir * 10} 4 ${dir * 18} 2"
          fill="none" stroke="${c.skinShadow}" stroke-width="2" opacity="0.7"/>`);
    }

    // 胴体
    parts.push(`<ellipse cx="${torso.cx}" cy="${torso.cy}" rx="${torso.rx}" ry="${torso.ry}" fill="${g}"/>`);

    // 腕
    for (const dir of [-1, 1]) {
      const sx = torso.cx + dir * torso.rx * 0.7;
      const hx = torso.cx + dir * (torso.rx * 0.94 + 8);
      const hy = torso.cy + torso.ry * 0.32;
      parts.push(`<path d="M ${sx} ${armY} Q ${torso.cx + dir * (torso.rx + 20)} ${armY + 30}
          ${hx} ${hy}" fill="none" stroke="url(#skin-${c.uid})" stroke-width="${limb}"
          stroke-linecap="round"/>
        <circle cx="${hx}" cy="${hy}" r="${limb * 0.55}" fill="url(#skin-${c.uid})"/>
        <path d="M ${hx - dir * 4} ${hy - limb * 0.3} q ${dir * 8} 6 ${dir * 6} 14"
          fill="none" stroke="${c.skinShadow}" stroke-width="1.8" opacity="0.6"/>`);
      // 二の腕のむちむち折り目
      parts.push(`<path d="M ${sx + dir * 10} ${armY + 14} q ${dir * 10} 6 ${dir * 6} 16"
        fill="none" stroke="${c.skinShadow}" stroke-width="2.4" opacity="0.55"/>`);
    }

    if (neck) parts.push(neck);

    // 頭
    parts.push(`<path d="${headPath(hg)}" fill="${g}"/>`);

    // 耳
    for (const dir of [-1, 1]) {
      const ex = hg.cx + dir * hg.rx * 0.98;
      const ey = hg.cy + hg.ry * 0.08;
      parts.push(`<ellipse cx="${ex}" cy="${ey}" rx="${hg.rx * 0.14}" ry="${hg.ry * 0.2}" fill="url(#skin-${c.uid})"/>
        <path d="M ${ex - dir * 3} ${ey - hg.ry * 0.1} q ${dir * 7} 7 ${dir * 2} 16"
          fill="none" stroke="${c.skinShadow}" stroke-width="2.2" opacity="0.75"/>`);
    }

    // 陰影(クリップ内・ぼかし)
    const sh = [];
    sh.push(`<ellipse cx="${hg.cx}" cy="${hg.cy + hg.ry * 1.05}" rx="${hg.rx * 0.55}" ry="12"
      fill="${c.skinDeep}" opacity="0.5" filter="url(#soft-${uid})"/>`); // あご下
    sh.push(`<ellipse cx="${torso.cx - torso.rx * 0.62}" cy="${torso.cy + torso.ry * 0.2}"
      rx="22" ry="${torso.ry * 0.55}" fill="${c.skinShadow}" opacity="0.5" filter="url(#soft2-${uid})"/>`);
    sh.push(`<ellipse cx="${torso.cx + torso.rx * 0.66}" cy="${torso.cy + torso.ry * 0.28}"
      rx="18" ry="${torso.ry * 0.5}" fill="${c.skinShadow}" opacity="0.4" filter="url(#soft2-${uid})"/>`);
    // おなかのハイライトとおへそ
    sh.push(`<ellipse cx="${torso.cx}" cy="${torso.cy - torso.ry * 0.1}" rx="${torso.rx * 0.5}"
      ry="${torso.ry * 0.42}" fill="#fff" opacity="0.14" filter="url(#soft2-${uid})"/>`);
    sh.push(`<path d="M ${torso.cx - 4} ${torso.cy + torso.ry * 0.18} q 4 5 9 1"
      fill="none" stroke="${c.skinDeep}" stroke-width="2.6" opacity="0.7"/>`);
    // 額のハイライト
    sh.push(`<ellipse cx="${hg.cx - hg.rx * 0.15}" cy="${hg.cy - hg.ry * 0.45}" rx="${hg.rx * 0.45}"
      ry="${hg.ry * 0.3}" fill="#fff" opacity="0.2" filter="url(#soft2-${uid})"/>`);

    if (type === 'lumpy') {
      for (let i = 0; i < 6; i++) {
        const ang = rng() * Math.PI * 2;
        const onHead = rng() < 0.4;
        const bx = onHead ? hg.cx + Math.cos(ang) * hg.rx * 0.85 : torso.cx + Math.cos(ang) * torso.rx * 0.85;
        const by = onHead ? hg.cy + Math.sin(ang) * hg.ry * 0.85 : torso.cy + Math.sin(ang) * torso.ry * 0.8;
        parts.push(`<circle cx="${bx}" cy="${by}" r="${10 + rng() * 16}" fill="url(#skin-${c.uid})"/>
          <circle cx="${bx - 4}" cy="${by - 4}" r="${5 + rng() * 6}" fill="${c.skinShadow}" opacity="0.35"
            filter="url(#soft-${uid})"/>`);
      }
    }
    if (type === 'melty') {
      // 皮膚がとろけて垂れる
      for (let i = 0; i < 5; i++) {
        const dx = hg.cx - hg.rx * 0.7 + rng() * hg.rx * 1.4;
        const dy = hg.cy + hg.ry * (0.75 + rng() * 0.2);
        const len = 22 + rng() * 38;
        parts.push(`<path d="M ${dx - 7} ${dy} q 7 ${len} 7 ${len + 8} q 0 8 -3 0 q -7 -${len * 0.5} -4 -${len + 8} Z"
          fill="url(#skin-${c.uid})"/>`);
      }
      sh.push(`<path d="M ${hg.cx - hg.rx * 0.55} ${hg.cy + hg.ry * 0.55}
        q ${hg.rx * 0.2} 18 ${hg.rx * 0.5} 20 q ${hg.rx * 0.35} 2 ${hg.rx * 0.6} -16"
        fill="none" stroke="${c.skinShadow}" stroke-width="3" opacity="0.6"/>`);
    }

    return parts.join('\n') + `<g clip-path="url(#clip-${uid})">${sh.join('\n')}</g>`;
  }

  // ---------- 産毛 ----------
  function drawHair(hg, rng, hairColor, type) {
    if (type === 'melty' && rng() < 0.5) return '';
    const out = [];
    const n = 4 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const bx = hg.cx - hg.rx * 0.35 + (i / (n - 1)) * hg.rx * 0.7 + (rng() - 0.5) * 8;
      const by = hg.cy - hg.ry * (0.93 + rng() * 0.05);
      const cx1 = bx + (rng() - 0.5) * 16;
      const len = 14 + rng() * 16;
      out.push(`<path d="M ${bx} ${by} q ${cx1 - bx} ${-len * 0.7} ${(rng() - 0.3) * 14} ${-len}"
        fill="none" stroke="${hairColor}" stroke-width="2" stroke-linecap="round" opacity="0.85"/>`);
    }
    return out.join('\n');
  }

  // ---------- 顔 ----------
  function drawFace(app, hg, rng, c) {
    const parts = [];
    const eyeY = hg.cy + hg.ry * 0.02;
    const gap = hg.rx * 0.44;
    const eyeScale = hg.rx / 76;

    // 眉(うっすら)
    for (const dir of [-1, 1]) {
      parts.push(`<path d="M ${hg.cx + dir * gap - dir * 14} ${eyeY - 24}
        q ${dir * 13} -7 ${dir * 26} -2" fill="none" stroke="${shade(c.skinDeep, 0.85)}"
        stroke-width="3" stroke-linecap="round" opacity="0.5"/>`);
    }

    // 目
    const positions = eyePositions(app.eyeCount, hg, eyeY, gap, rng);
    for (const [x, y, sc] of positions) {
      parts.push(drawEye(x, y, sc * eyeScale, app.eyeStyle, rng, c));
    }
    if (app.eyeCount === 0) {
      // 目のない顔: 皮膚がなめらかに覆っている窪みだけが残る
      for (const dir of [-1, 1]) {
        parts.push(`<ellipse cx="${hg.cx + dir * gap}" cy="${eyeY}" rx="17" ry="10"
          fill="${c.skinShadow}" opacity="0.55" filter="url(#soft-${c.uid})"/>`);
      }
    }

    // 鼻
    const noseY = hg.cy + hg.ry * 0.36;
    parts.push(`
      <ellipse cx="${hg.cx}" cy="${noseY - 5}" rx="8" ry="6" fill="#fff" opacity="0.16"
        filter="url(#soft-${c.uid})"/>
      <path d="M ${hg.cx - 7} ${noseY} q 7 6 14 0" fill="none"
        stroke="${c.skinShadow}" stroke-width="2.4" opacity="0.8" stroke-linecap="round"/>
      <circle cx="${hg.cx - 4}" cy="${noseY + 1}" r="1.5" fill="${c.skinDeep}" opacity="0.6"/>
      <circle cx="${hg.cx + 4}" cy="${noseY + 1}" r="1.5" fill="${c.skinDeep}" opacity="0.6"/>`);

    // 頬の血色
    if (app.cheeks) {
      for (const dir of [-1, 1]) {
        parts.push(`<ellipse cx="${hg.cx + dir * hg.rx * 0.58}" cy="${hg.cy + hg.ry * 0.38}"
          rx="16" ry="10" fill="#e8707c" opacity="0.28" filter="url(#soft-${c.uid})"/>`);
      }
    }

    // 口
    parts.push(drawMouth(app, hg, rng, c));
    return parts.join('\n');
  }

  function eyePositions(count, hg, eyeY, gap, rng) {
    if (count === 0) return [];
    if (count === 1) return [[hg.cx, eyeY, 1.2]];
    const pts = [[hg.cx - gap, eyeY, 1], [hg.cx + gap, eyeY, 1]];
    for (let i = 2; i < count; i++) {
      // 増えた目は額や頬に「開いて」いく
      const x = hg.cx + (rng() - 0.5) * hg.rx * 1.5;
      const y = hg.cy - hg.ry * 0.55 + rng() * hg.ry * 1.15;
      pts.push([x, y, 0.4 + rng() * 0.5]);
    }
    return pts;
  }

  // リアルな目: アーモンド形の白目・虹彩・瞳孔・キャッチライト・瞼の影
  function drawEye(x, y, sc, style, rng, c) {
    const w2 = 17 * sc;
    const h2 = 11 * sc;
    const uid = c.uid;
    const lidShade = `<path d="M ${x - w2} ${y - 1} Q ${x} ${y - h2 - 3} ${x + w2} ${y - 1}"
      fill="none" stroke="rgba(40,20,25,0.55)" stroke-width="${2.6 * sc}" stroke-linecap="round"/>`;
    const lowerLid = `<path d="M ${x - w2 * 0.8} ${y + h2 * 0.75} Q ${x} ${y + h2 + 2} ${x + w2 * 0.8} ${y + h2 * 0.75}"
      fill="none" stroke="rgba(120,70,70,0.3)" stroke-width="${1.6 * sc}"/>`;
    const sclera = `<path d="M ${x - w2} ${y} Q ${x} ${y - h2 * 1.25} ${x + w2} ${y}
      Q ${x} ${y + h2 * 1.05} ${x - w2} ${y} Z" fill="#f8f2e9"/>`;

    switch (style) {
      case 'sleepy':
        return `<path d="M ${x - w2} ${y} Q ${x} ${y + h2 * 0.9} ${x + w2} ${y}"
            fill="none" stroke="rgba(45,25,28,0.8)" stroke-width="${2.8 * sc}" stroke-linecap="round"/>
          <path d="M ${x - w2 * 0.5} ${y + 5 * sc} l -2 4 M ${x} ${y + 6.5 * sc} l 0 4
            M ${x + w2 * 0.5} ${y + 5 * sc} l 2 4"
            stroke="rgba(45,25,28,0.5)" stroke-width="${1.4 * sc}" stroke-linecap="round"/>`;
      case 'hollow':
        return `<ellipse cx="${x}" cy="${y}" rx="${w2 * 0.95}" ry="${h2 * 1.15}"
            fill="url(#socket-${uid})"/>
          <path d="M ${x - w2} ${y - 2} Q ${x} ${y - h2 - 4} ${x + w2} ${y - 2}"
            fill="none" stroke="rgba(20,8,12,0.7)" stroke-width="${2.4 * sc}"/>`;
      case 'slit': {
        const ir = 9.5 * sc;
        return `${sclera}
          <circle cx="${x}" cy="${y}" r="${ir}" fill="#cfae5f"/>
          <circle cx="${x}" cy="${y}" r="${ir}" fill="url(#iris-${uid})" opacity="0.35"/>
          <ellipse cx="${x}" cy="${y}" rx="${2.1 * sc}" ry="${ir * 0.92}" fill="#120a0c"/>
          <circle cx="${x - ir * 0.35}" cy="${y - ir * 0.4}" r="${1.6 * sc}" fill="#fff" opacity="0.9"/>
          ${lidShade}`;
      }
      case 'spiral': {
        const ir = 9 * sc;
        let d = `M ${x + ir * 0.9} ${y}`;
        let rr = ir * 0.9;
        for (let i = 0; i < 3; i++) {
          d += ` A ${rr} ${rr} 0 1 1 ${x - rr} ${y}`; rr *= 0.55;
          d += ` A ${rr} ${rr} 0 1 1 ${x + rr} ${y}`; rr *= 0.55;
        }
        return `${sclera}
          <circle cx="${x}" cy="${y}" r="${ir}" fill="#ddd3c6"/>
          <path d="${d}" fill="none" stroke="#2c1a22" stroke-width="${1.8 * sc}"/>
          ${lidShade}`;
      }
      case 'multi_pupil': {
        const ir = 10 * sc;
        return `${sclera}
          <circle cx="${x}" cy="${y}" r="${ir}" fill="url(#iris-${uid})"/>
          <circle cx="${x - ir * 0.38}" cy="${y - ir * 0.08}" r="${ir * 0.3}" fill="#120a0c"/>
          <circle cx="${x + ir * 0.4}" cy="${y + ir * 0.15}" r="${ir * 0.26}" fill="#120a0c"/>
          <circle cx="${x + ir * 0.05}" cy="${y - ir * 0.45}" r="${ir * 0.17}" fill="#120a0c"/>
          <circle cx="${x - ir * 0.5}" cy="${y - ir * 0.35}" r="${1.7 * sc}" fill="#fff" opacity="0.9"/>
          ${lidShade}${lowerLid}`;
      }
      case 'sparkle': {
        const ir = 10.5 * sc;
        return `${sclera}
          <circle cx="${x}" cy="${y}" r="${ir}" fill="url(#iris-${uid})"/>
          <circle cx="${x}" cy="${y}" r="${ir * 0.42}" fill="#150d10"/>
          <circle cx="${x - ir * 0.35}" cy="${y - ir * 0.38}" r="${ir * 0.24}" fill="#fff" opacity="0.95"/>
          <circle cx="${x + ir * 0.4}" cy="${y + ir * 0.3}" r="${ir * 0.13}" fill="#fff" opacity="0.8"/>
          <circle cx="${x + ir * 0.15}" cy="${y - ir * 0.55}" r="${ir * 0.08}" fill="#fff"/>
          ${lidShade}${lowerLid}`;
      }
      default: { // round
        const ir = 9 * sc;
        return `${sclera}
          <circle cx="${x}" cy="${y}" r="${ir}" fill="url(#iris-${uid})"/>
          <circle cx="${x}" cy="${y}" r="${ir * 0.45}" fill="#150d10"/>
          <circle cx="${x - ir * 0.32}" cy="${y - ir * 0.35}" r="${ir * 0.2}" fill="#fff" opacity="0.95"/>
          ${lidShade}${lowerLid}`;
      }
    }
  }

  // ---------- 口(リアルな唇) ----------
  function drawMouth(app, hg, rng, c) {
    const x = hg.cx;
    const y = hg.cy + hg.ry * 0.62;
    const mw = hg.rx * 0.4;
    const lipDark = shade(c.lip, 0.7);

    switch (app.mouthType) {
      case 'open':
        return `<ellipse cx="${x}" cy="${y}" rx="${mw * 0.5}" ry="${mw * 0.55}" fill="#5a2028"/>
          <ellipse cx="${x}" cy="${y + mw * 0.28}" rx="${mw * 0.3}" ry="${mw * 0.2}" fill="#a4535e"/>
          <path d="M ${x - mw * 0.5} ${y - mw * 0.1} Q ${x} ${y - mw * 0.55} ${x + mw * 0.5} ${y - mw * 0.1}"
            fill="none" stroke="${lipDark}" stroke-width="2.5"/>`;
      case 'tiny':
        return `<path d="M ${x - 6} ${y} q 6 5 12 0" fill="none" stroke="${lipDark}"
            stroke-width="3" stroke-linecap="round"/>
          <path d="M ${x - 4} ${y + 5} q 4 3 8 0" fill="none" stroke="${c.lip}"
            stroke-width="2" opacity="0.7"/>`;
      case 'wavy': {
        let d = `M ${x - mw} ${y}`;
        for (let i = 1; i <= 4; i++) {
          d += ` Q ${x - mw + (i - 0.5) * (mw / 2)} ${y + (i % 2 ? 8 : -8)} ${x - mw + i * (mw / 2)} ${y}`;
        }
        return `<path d="${d}" fill="none" stroke="${lipDark}" stroke-width="3.2" stroke-linecap="round"/>`;
      }
      case 'fangs':
        return `<path d="M ${x - mw} ${y - 2} Q ${x} ${y + mw * 0.7} ${x + mw} ${y - 2}
            Q ${x} ${y + mw * 0.15} ${x - mw} ${y - 2} Z" fill="#481722" stroke="${lipDark}" stroke-width="2"/>
          <path d="M ${x - mw * 0.55} ${y + 1} l 5.5 13 l 6 -11 Z" fill="#efe8d8"/>
          <path d="M ${x + mw * 0.32} ${y + 2} l 5.5 12 l 6 -10 Z" fill="#efe8d8"/>
          <path d="M ${x - mw * 0.15} ${y + mw * 0.45} q 4 3 8 0" fill="#8c4550" opacity="0.8"/>`;
      case 'zigzag': {
        // 裂けた口: 端が耳元まで届く
        const zw = hg.rx * 0.78;
        let d = `M ${x - zw} ${y - 6}`;
        const steps = 9;
        for (let i = 1; i <= steps; i++) {
          d += ` L ${x - zw + (i * 2 * zw) / steps} ${y + (i % 2 ? 10 : -7)}`;
        }
        return `<path d="${d}" fill="none" stroke="#3d1018" stroke-width="4"
            stroke-linejoin="round" stroke-linecap="round"/>
          <path d="${d}" fill="none" stroke="#7e2f3c" stroke-width="1.6"
            stroke-linejoin="round" transform="translate(0 2)" opacity="0.8"/>`;
      }
      case 'multi': {
        let out = drawMouthSimpleSmile(x, y, mw, lipDark, c);
        const n = 1 + Math.floor(rng() * 2);
        for (let i = 0; i < n; i++) {
          const mx2 = x + (rng() - 0.5) * hg.rx * 1.2;
          const my2 = hg.cy + (rng() - 0.15) * hg.ry * 0.85;
          const w2 = mw * (0.35 + rng() * 0.35);
          out += `<path d="M ${mx2 - w2} ${my2} Q ${mx2} ${my2 + w2 * 0.7} ${mx2 + w2} ${my2}
              Q ${mx2} ${my2 + w2 * 0.15} ${mx2 - w2} ${my2} Z"
              fill="#481722" stroke="${lipDark}" stroke-width="1.8"/>
            <path d="M ${mx2 - w2 * 0.4} ${my2 + w2 * 0.28} q ${w2 * 0.4} ${w2 * 0.25} ${w2 * 0.8} 0"
              fill="none" stroke="#8c4550" stroke-width="1.6" opacity="0.85"/>`;
        }
        return out;
      }
      case 'stitched': {
        let out = `<path d="M ${x - mw} ${y} Q ${x} ${y + 7} ${x + mw} ${y}"
          fill="none" stroke="#3d1018" stroke-width="3"/>`;
        for (let i = 0; i <= 4; i++) {
          const sx = x - mw + (i * 2 * mw) / 4;
          const sy = y + 3.5 - Math.abs(i - 2) * 1.4;
          out += `<line x1="${sx - 1}" y1="${sy - 8}" x2="${sx + 1}" y2="${sy + 8}"
            stroke="#4a3226" stroke-width="2.2"/>
            <circle cx="${sx - 1}" cy="${sy - 8}" r="1.3" fill="#4a3226"/>
            <circle cx="${sx + 1}" cy="${sy + 8}" r="1.3" fill="#4a3226"/>`;
        }
        return out;
      }
      case 'drool':
        return `<ellipse cx="${x}" cy="${y}" rx="${mw * 0.42}" ry="${mw * 0.48}" fill="#5a2028"/>
          <ellipse cx="${x}" cy="${y + mw * 0.24}" rx="${mw * 0.25}" ry="${mw * 0.17}" fill="#a4535e"/>
          <path d="M ${x + mw * 0.22} ${y + mw * 0.38} q 3 16 -2 27 q -4 9 -7 -2 q -2 -12 3 -25 Z"
            fill="#cfe9f2" opacity="0.85"/>
          <ellipse cx="${x + mw * 0.16}" cy="${y + mw * 0.9}" rx="2.2" ry="3.4" fill="#cfe9f2" opacity="0.8"/>`;
      default:
        return drawMouthSimpleSmile(x, y, mw, lipDark, c);
    }
  }

  function drawMouthSimpleSmile(x, y, mw, lipDark, c) {
    return `<path d="M ${x - mw * 0.8} ${y - 3} Q ${x} ${y + mw * 0.5} ${x + mw * 0.8} ${y - 3}"
        fill="none" stroke="${lipDark}" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M ${x - mw * 0.45} ${y + mw * 0.28} q ${mw * 0.45} ${mw * 0.3} ${mw * 0.9} 0"
        fill="none" stroke="${c.lip}" stroke-width="2.4" opacity="0.75" stroke-linecap="round"/>`;
  }

  // ---------- 付属物 ----------
  function drawAppendages(app, hg, torso, rng, layer, c) {
    const parts = [];
    const topY = hg.cy - hg.ry;
    const has = (k) => app.appendages.includes(k);

    if (layer === 'back') {
      if (has('halo')) {
        parts.push(`<ellipse cx="${hg.cx}" cy="${topY - 30}" rx="46" ry="11" fill="none"
            stroke="#e8c25a" stroke-width="6" opacity="0.9"/>
          <ellipse cx="${hg.cx}" cy="${topY - 30}" rx="46" ry="11" fill="none"
            stroke="#fff0b8" stroke-width="2" opacity="0.9"/>`);
      }
      if (has('wings')) {
        for (const dir of [-1, 1]) {
          const wx = torso.cx + dir * torso.rx * 0.85;
          const wy = torso.cy - torso.ry * 0.45;
          parts.push(`<path d="M ${wx} ${wy}
              q ${dir * 46} -52 ${dir * 72} -22 q ${dir * 6} 20 ${-dir * 18} 26
              q ${dir * 12} 12 ${-dir * 4} 22 q ${-dir * 26} 12 ${-dir * 50} -26 Z"
              fill="#f3ede2" stroke="#c9bda8" stroke-width="2.5"/>
            <path d="M ${wx + dir * 14} ${wy - 18} q ${dir * 22} -16 ${dir * 40} -12
              M ${wx + dir * 10} ${wy - 4} q ${dir * 20} -6 ${dir * 36} 0"
              fill="none" stroke="#c9bda8" stroke-width="1.6" opacity="0.8"/>`);
        }
      }
      if (has('tentacles')) {
        const n = 4 + Math.floor(rng() * 2);
        for (let i = 0; i < n; i++) {
          const bx = torso.cx - torso.rx * 0.7 + (i / (n - 1)) * torso.rx * 1.4;
          const sway = (rng() - 0.5) * 66;
          const len = 55 + rng() * 50;
          const width = 12 - i * 0.8;
          parts.push(`<path d="M ${bx} ${torso.cy + torso.ry * 0.6}
              q ${sway * 0.4} ${len * 0.5} ${sway} ${len}
              q ${sway * 0.35} 16 ${sway * 0.1 + 7} 24"
              fill="none" stroke="url(#skin-${c.uid})" stroke-width="${width}" stroke-linecap="round"/>
            <path d="M ${bx} ${torso.cy + torso.ry * 0.6}
              q ${sway * 0.4} ${len * 0.5} ${sway} ${len}"
              fill="none" stroke="${c.skinShadow}" stroke-width="${width * 0.35}"
              stroke-linecap="round" stroke-dasharray="3 7" opacity="0.7"/>`);
        }
      }
      if (has('spider_legs')) {
        for (let i = 0; i < 3; i++) {
          for (const dir of [-1, 1]) {
            const by = torso.cy - torso.ry * 0.3 + i * torso.ry * 0.3;
            const bx = torso.cx + dir * torso.rx * 0.8;
            parts.push(`<path d="M ${bx} ${by}
                l ${dir * (44 + i * 9)} ${-24 + i * 7} l ${dir * 18} ${48 + i * 8}"
                fill="none" stroke="${shade(c.skin, 0.75)}" stroke-width="5" stroke-linecap="round"/>
              <circle cx="${bx + dir * (44 + i * 9)}" cy="${by - 24 + i * 7}" r="3.4"
                fill="${c.skinDeep}"/>`);
          }
        }
      }
      if (has('tail')) {
        parts.push(`<path d="M ${torso.cx + torso.rx * 0.75} ${torso.cy + torso.ry * 0.45}
          q 52 10 54 -28 q 2 -28 -20 -32"
          fill="none" stroke="url(#skin-${c.uid})" stroke-width="11" stroke-linecap="round"/>`);
      }
      return parts.join('\n');
    }

    // front layer
    if (has('horns')) {
      for (const dir of [-1, 1]) {
        const hx = hg.cx + dir * hg.rx * 0.45;
        parts.push(`<path d="M ${hx - dir * 11} ${topY + 16}
            q ${dir * 8} -30 ${dir * 26} -36 q ${-dir * 3} 22 ${-dir * 9} 40 Z"
            fill="#ddc6a4" stroke="#a8905f" stroke-width="2"/>
          <path d="M ${hx + dir * 4} ${topY - 6} q ${dir * 3} 8 ${dir * 1} 16"
            fill="none" stroke="#a8905f" stroke-width="1.4" opacity="0.7"/>`);
      }
    }
    if (has('antenna')) {
      parts.push(`<path d="M ${hg.cx} ${topY + 8} q -5 -30 13 -43"
          fill="none" stroke="${c.skinShadow}" stroke-width="4" stroke-linecap="round"/>
        <circle cx="${hg.cx + 14}" cy="${topY - 38}" r="8" fill="#e8b0b8"/>
        <circle cx="${hg.cx + 11.5}" cy="${topY - 41}" r="2.6" fill="#fff" opacity="0.8"/>`);
    }
    if (has('mushrooms')) {
      for (let i = 0; i < 3; i++) {
        const mx = hg.cx + (rng() - 0.5) * hg.rx * 1.3;
        const my = topY + 14 + rng() * hg.ry * 0.45;
        const ms = 0.55 + rng() * 0.6;
        parts.push(`<g transform="translate(${mx},${my}) scale(${ms})">
          <rect x="-4.5" y="-5" width="9" height="17" rx="4" fill="#e9dcc4"/>
          <path d="M -17 -3 q 17 -24 34 0 Z" fill="#b8555c" stroke="#7e3a40" stroke-width="1.6"/>
          <circle cx="-6.5" cy="-10" r="2.4" fill="#f1e2e2"/>
          <circle cx="5.5" cy="-12" r="2" fill="#f1e2e2"/>
          <path d="M -4 4 q 4 3 8 0" fill="none" stroke="#c7b592" stroke-width="1.4"/>
        </g>`);
      }
    }
    if (has('extra_arms')) {
      // もう一対の、本物そっくりの赤ちゃんの腕
      for (const dir of [-1, 1]) {
        const sx = torso.cx + dir * torso.rx * 0.62;
        const sy = torso.cy + torso.ry * 0.1;
        const hx = torso.cx + dir * (torso.rx * 0.8 + 18);
        const hy = sy + 44;
        parts.push(`<path d="M ${sx} ${sy} Q ${torso.cx + dir * (torso.rx + 26)} ${sy + 16} ${hx} ${hy}"
            fill="none" stroke="url(#skin-${c.uid})" stroke-width="22" stroke-linecap="round"/>
          <circle cx="${hx}" cy="${hy}" r="12" fill="url(#skin-${c.uid})"/>
          <path d="M ${hx - dir * 3} ${hy - 7} q ${dir * 6} 5 ${dir * 4} 11"
            fill="none" stroke="${c.skinShadow}" stroke-width="1.6" opacity="0.6"/>
          <path d="M ${sx + dir * 8} ${sy + 8} q ${dir * 8} 5 ${dir * 5} 13"
            fill="none" stroke="${c.skinShadow}" stroke-width="2" opacity="0.5"/>`);
      }
    }
    if (has('third_eye')) {
      const fy = hg.cy - hg.ry * 0.5;
      parts.push(`
        <path d="M ${hg.cx - 15} ${fy} Q ${hg.cx} ${fy - 13} ${hg.cx + 15} ${fy}
          Q ${hg.cx} ${fy + 11} ${hg.cx - 15} ${fy} Z" fill="#f8f2e9"/>
        <circle cx="${hg.cx}" cy="${fy}" r="7.5" fill="url(#iris-${c.uid})"/>
        <ellipse cx="${hg.cx}" cy="${fy}" rx="2" ry="6" fill="#120a0c"/>
        <path d="M ${hg.cx - 15} ${fy - 1} Q ${hg.cx} ${fy - 14} ${hg.cx + 15} ${fy - 1}"
          fill="none" stroke="rgba(40,20,25,0.5)" stroke-width="2.2"/>`);
    }
    if (has('spikes')) {
      // 背骨から突き出た骨のトゲ
      for (let i = 0; i < 7; i++) {
        const ang = -Math.PI * 0.9 + (i / 6) * Math.PI * 0.8;
        const sx = hg.cx + Math.cos(ang) * hg.rx * 0.95;
        const sy = hg.cy + Math.sin(ang) * hg.ry * 0.95;
        const ex = hg.cx + Math.cos(ang) * (hg.rx + 22);
        const ey = hg.cy + Math.sin(ang) * (hg.ry + 22);
        parts.push(`<path d="M ${sx - 6} ${sy} L ${ex} ${ey} L ${sx + 6} ${sy} Z"
          fill="#d8cbb2" stroke="#a8905f" stroke-width="1.4"/>`);
      }
    }
    return parts.join('\n');
  }

  // ---------- オーラ ----------
  function drawAura(app, rng, uid) {
    switch (app.aura) {
      case 'sparkle': {
        let out = '';
        for (let i = 0; i < 10; i++) {
          const ang = rng() * Math.PI * 2;
          const x = 200 + Math.cos(ang) * (130 + rng() * 50);
          const y = 215 + Math.sin(ang) * (140 + rng() * 40);
          const s = 3.5 + rng() * 5;
          out += `<path d="M ${x} ${y - s} L ${x + s * 0.35} ${y - s * 0.35} L ${x + s} ${y}
            L ${x + s * 0.35} ${y + s * 0.35} L ${x} ${y + s} L ${x - s * 0.35} ${y + s * 0.35}
            L ${x - s} ${y} L ${x - s * 0.35} ${y - s * 0.35} Z" fill="#ffe89a" class="tw"
            style="animation-delay:${(rng() * 2).toFixed(2)}s"/>`;
        }
        return out;
      }
      case 'rainbow': {
        let out = '';
        const cols = ['#ff9aa2', '#ffd97a', '#9ef0b8', '#9ad5ff', '#d0a6ff'];
        cols.forEach((c2, i) => {
          out += `<ellipse cx="200" cy="220" rx="${150 + i * 12}" ry="${165 + i * 12}"
            fill="none" stroke="${c2}" stroke-width="5" opacity="0.3"/>`;
        });
        return out;
      }
      case 'dark':
        return `<ellipse cx="200" cy="215" rx="185" ry="200" fill="url(#darkAura-${uid})"/>`;
      case 'miasma': {
        let out = '';
        for (let i = 0; i < 6; i++) {
          const x = 90 + rng() * 220;
          out += `<path d="M ${x} 190 q -13 -28 4 -52 q 15 -21 6 -47"
            fill="none" stroke="#6d5280" stroke-width="${5 + rng() * 5}" opacity="0.35"
            stroke-linecap="round" class="smoke" style="animation-delay:${(rng() * 3).toFixed(2)}s"/>`;
        }
        return out;
      }
      default:
        return '';
    }
  }

  // ---------- 皮膚の模様 ----------
  function drawPattern(app, hg, torso, rng, skinDeep) {
    switch (app.pattern) {
      case 'spots': {
        // あざのような斑点
        let out = '';
        for (let i = 0; i < 7; i++) {
          const onHead = rng() < 0.45;
          const x = (onHead ? hg.cx : torso.cx) + (rng() - 0.5) * (onHead ? hg.rx : torso.rx) * 1.5;
          const y = (onHead ? hg.cy : torso.cy) + (rng() - 0.4) * (onHead ? hg.ry : torso.ry) * 1.3;
          out += `<ellipse cx="${x}" cy="${y}" rx="${5 + rng() * 11}" ry="${4 + rng() * 8}"
            fill="${skinDeep}" opacity="0.3" transform="rotate(${rng() * 60} ${x} ${y})"/>`;
        }
        return out;
      }
      case 'stars': {
        let out = '';
        for (let i = 0; i < 6; i++) {
          const x = torso.cx + (rng() - 0.5) * torso.rx * 1.4;
          const y = torso.cy + (rng() - 0.5) * torso.ry * 1.1;
          out += `<text x="${x}" y="${y}" font-size="${10 + rng() * 9}"
            fill="#fff" opacity="0.4">✦</text>`;
        }
        return out;
      }
      case 'veins': {
        // 皮膚の下に透ける静脈
        let out = '';
        for (let i = 0; i < 8; i++) {
          const onHead = rng() < 0.5;
          const x = (onHead ? hg.cx : torso.cx) + (rng() - 0.5) * (onHead ? hg.rx : torso.rx) * 1.4;
          const y = (onHead ? hg.cy : torso.cy) + (rng() - 0.3) * (onHead ? hg.ry : torso.ry) * 1.1;
          out += `<path d="M ${x} ${y}
              q ${(rng() - 0.5) * 26} ${14 + rng() * 14} ${(rng() - 0.5) * 38} ${28 + rng() * 20}
              m ${-(rng() - 0.5) * 20} ${-18} q ${(rng() - 0.5) * 24} 10 ${(rng() - 0.5) * 30} 22"
            fill="none" stroke="#5f6e9e" stroke-width="1.6" opacity="0.4"/>`;
        }
        return out;
      }
      case 'scales': {
        let out = '';
        for (let row = 0; row < 4; row++) {
          for (let col = 0; col < 6; col++) {
            const x = torso.cx - torso.rx * 0.75 + col * torso.rx * 0.3 + (row % 2) * torso.rx * 0.15;
            const y = torso.cy - torso.ry * 0.25 + row * torso.ry * 0.24;
            out += `<path d="M ${x - 10} ${y} q 10 13 20 0" fill="none"
              stroke="${skinDeep}" stroke-width="1.8" opacity="0.4"/>`;
          }
        }
        return out;
      }
      default:
        return '';
    }
  }

  global.renderBaby = renderBaby;
})(typeof window !== 'undefined' ? window : globalThis);

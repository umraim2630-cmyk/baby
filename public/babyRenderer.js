// appearance オブジェクトから赤ちゃんのSVGを生成する。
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

  const CX = 200;
  const CY = 215;

  function hsl(h, s, l, a = 1) {
    return `hsla(${Math.round(h)},${s}%,${l}%,${a})`;
  }

  // 中心から放射状に点を打ち、滑らかに繋いだ「ぷにぷにボディ」のパスを作る
  function blobPath(rng, rx, ry, jitter, lumps, drips) {
    const N = 24;
    const pts = [];
    for (let i = 0; i < N; i++) {
      const t = (i / N) * Math.PI * 2 - Math.PI / 2;
      let r = 1 + (rng() - 0.5) * jitter;
      if (lumps) r += Math.sin(t * lumps + rng() * 2) * 0.09;
      let x = CX + Math.cos(t) * rx * r;
      let y = CY + Math.sin(t) * ry * r;
      if (drips && Math.sin(t) > 0.55 && rng() < 0.45) {
        y += 18 + rng() * 30; // 下側にとろけた雫
      }
      pts.push([x, y]);
    }
    let d = '';
    for (let i = 0; i < N; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % N];
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      if (i === 0) d += `M ${mx.toFixed(1)} ${my.toFixed(1)} `;
      else {
        const [px, py] = pts[i];
        d += `Q ${px.toFixed(1)} ${py.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)} `;
      }
    }
    const [qx, qy] = pts[0];
    d += `Q ${qx.toFixed(1)} ${qy.toFixed(1)} ${d.split(' ')[1]} ${d.split(' ')[2]} Z`;
    return d;
  }

  function bodyGeometry(app, rng) {
    const s = app.sizeScale;
    switch (app.bodyType) {
      case 'round':
        return { rx: 105 * s, ry: 100 * s, jitter: 0.05, lumps: 0, drips: false };
      case 'blob':
        return { rx: 112 * s, ry: 95 * s, jitter: 0.12, lumps: 0, drips: false };
      case 'lumpy':
        return { rx: 108 * s, ry: 100 * s, jitter: 0.1, lumps: 7, drips: false };
      case 'elongated':
        return { rx: 78 * s, ry: 135 * s, jitter: 0.08, lumps: 0, drips: false };
      case 'melty':
        return { rx: 110 * s, ry: 92 * s, jitter: 0.14, lumps: 0, drips: true };
      default:
        return { rx: 105 * s, ry: 100 * s, jitter: 0.05, lumps: 0, drips: false };
    }
  }

  // ---------- 目 ----------
  function eyePositions(count, geo, rng) {
    if (count === 0) return [];
    const fy = CY - geo.ry * 0.25;
    const gap = Math.min(geo.rx * 0.42, 46);
    if (count === 1) return [[CX, fy, 1.15]];
    if (count === 2) return [[CX - gap, fy, 1], [CX + gap, fy, 1]];
    // 3個以上: 2個は定位置、残りは顔まわりに散らばる
    const pts = [[CX - gap, fy, 1], [CX + gap, fy, 1]];
    for (let i = 2; i < count; i++) {
      const ang = rng() * Math.PI * 2;
      const rr = 0.35 + rng() * 0.5;
      pts.push([
        CX + Math.cos(ang) * geo.rx * rr,
        CY - geo.ry * 0.05 + Math.sin(ang) * geo.ry * rr * 0.8,
        0.5 + rng() * 0.6,
      ]);
    }
    return pts;
  }

  function drawEye(x, y, sc, style, rng) {
    const r = 13 * sc;
    switch (style) {
      case 'sparkle':
        return `
          <circle cx="${x}" cy="${y}" r="${r}" fill="#231626"/>
          <circle cx="${x - r * 0.3}" cy="${y - r * 0.35}" r="${r * 0.32}" fill="#fff"/>
          <circle cx="${x + r * 0.35}" cy="${y + r * 0.3}" r="${r * 0.16}" fill="#fff" opacity="0.9"/>
          <circle cx="${x + r * 0.15}" cy="${y - r * 0.55}" r="${r * 0.1}" fill="#fff"/>`;
      case 'sleepy':
        return `<path d="M ${x - r} ${y} Q ${x} ${y + r * 0.9} ${x + r} ${y}"
          fill="none" stroke="#231626" stroke-width="${3.5 * sc}" stroke-linecap="round"/>`;
      case 'slit':
        return `
          <ellipse cx="${x}" cy="${y}" rx="${r * 0.95}" ry="${r * 1.05}" fill="#f5efd8"/>
          <ellipse cx="${x}" cy="${y}" rx="${r * 0.22}" ry="${r * 0.95}" fill="#1a0f1e"/>`;
      case 'spiral': {
        let d = `M ${x + r * 0.85} ${y}`;
        let rr = r * 0.85;
        for (let i = 0; i < 4; i++) {
          d += ` A ${rr} ${rr} 0 1 1 ${x - rr} ${y}`;
          rr *= 0.55;
          d += ` A ${rr} ${rr} 0 1 1 ${x + rr} ${y}`;
          rr *= 0.55;
        }
        return `
          <circle cx="${x}" cy="${y}" r="${r}" fill="#efe6ef"/>
          <path d="${d}" fill="none" stroke="#3a1f45" stroke-width="${2.2 * sc}"/>`;
      }
      case 'hollow':
        return `
          <circle cx="${x}" cy="${y}" r="${r}" fill="#0d0a12"/>
          <circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#463b52" stroke-width="${1.5 * sc}"/>`;
      case 'multi_pupil':
        return `
          <ellipse cx="${x}" cy="${y}" rx="${r * 1.15}" ry="${r}" fill="#f5efd8"/>
          <circle cx="${x - r * 0.4}" cy="${y - r * 0.1}" r="${r * 0.34}" fill="#231626"/>
          <circle cx="${x + r * 0.42}" cy="${y + r * 0.12}" r="${r * 0.3}" fill="#231626"/>
          <circle cx="${x + r * 0.05}" cy="${y - r * 0.45}" r="${r * 0.18}" fill="#231626"/>`;
      default: // round
        return `
          <circle cx="${x}" cy="${y}" r="${r}" fill="#231626"/>
          <circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.3}" fill="#fff"/>`;
    }
  }

  // ---------- 口 ----------
  function drawMouth(app, geo, rng) {
    const x = CX;
    const y = CY + geo.ry * 0.22;
    const w = Math.min(geo.rx * 0.5, 52);
    const stroke = '#231626';
    switch (app.mouthType) {
      case 'open':
        return `<ellipse cx="${x}" cy="${y}" rx="${w * 0.4}" ry="${w * 0.45}" fill="#5e2333"/>
          <ellipse cx="${x}" cy="${y + w * 0.18}" rx="${w * 0.22}" ry="${w * 0.16}" fill="#b0506a"/>`;
      case 'tiny':
        return `<circle cx="${x}" cy="${y}" r="${w * 0.12}" fill="${stroke}"/>`;
      case 'wavy': {
        let d = `M ${x - w} ${y}`;
        for (let i = 1; i <= 4; i++) {
          d += ` Q ${x - w + (i - 0.5) * (w / 2)} ${y + (i % 2 ? 10 : -10)} ${x - w + i * (w / 2)} ${y}`;
        }
        return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="4" stroke-linecap="round"/>`;
      }
      case 'fangs':
        return `<path d="M ${x - w} ${y} Q ${x} ${y + w * 0.55} ${x + w} ${y}"
            fill="#4a1a28" stroke="${stroke}" stroke-width="3"/>
          <path d="M ${x - w * 0.55} ${y + 2} l 8 16 l 8 -14 Z" fill="#fffdf2"/>
          <path d="M ${x + w * 0.35} ${y + 3} l 8 15 l 8 -13 Z" fill="#fffdf2"/>`;
      case 'zigzag': {
        let d = `M ${x - w} ${y}`;
        const steps = 7;
        for (let i = 1; i <= steps; i++) {
          d += ` L ${x - w + (i * 2 * w) / steps} ${y + (i % 2 ? 13 : -6)}`;
        }
        return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="4.5"
          stroke-linejoin="round" stroke-linecap="round"/>`;
      }
      case 'multi': {
        let out = '';
        const n = 2 + Math.floor(rng() * 2);
        for (let i = 0; i < n; i++) {
          const mx = x + (rng() - 0.5) * geo.rx * 1.1;
          const my = y + (rng() - 0.4) * geo.ry * 0.6;
          const mw = w * (0.3 + rng() * 0.4);
          out += `<path d="M ${mx - mw} ${my} Q ${mx} ${my + mw * 0.8} ${mx + mw} ${my}"
            fill="#4a1a28" stroke="${stroke}" stroke-width="2.5"/>`;
        }
        return out;
      }
      case 'stitched': {
        let out = `<path d="M ${x - w} ${y} Q ${x} ${y + 8} ${x + w} ${y}"
          fill="none" stroke="${stroke}" stroke-width="3.5"/>`;
        for (let i = 0; i <= 4; i++) {
          const sx = x - w + (i * 2 * w) / 4;
          const sy = y + 4 - Math.abs(i - 2) * 1.5;
          out += `<line x1="${sx}" y1="${sy - 9}" x2="${sx}" y2="${sy + 9}"
            stroke="${stroke}" stroke-width="3"/>`;
        }
        return out;
      }
      case 'drool':
        return `<ellipse cx="${x}" cy="${y}" rx="${w * 0.35}" ry="${w * 0.4}" fill="#5e2333"/>
          <path d="M ${x + w * 0.2} ${y + w * 0.3} q 4 18 -2 30 q -5 10 -8 -2 q -2 -14 4 -28 Z"
            fill="#bfe6f5" opacity="0.9"/>`;
      default: // smile
        return `<path d="M ${x - w * 0.8} ${y - 4} Q ${x} ${y + w * 0.5} ${x + w * 0.8} ${y - 4}"
          fill="none" stroke="${stroke}" stroke-width="4.5" stroke-linecap="round"/>`;
    }
  }

  // ---------- 付属物 ----------
  function drawAppendages(app, geo, rng, layer, skin, dark) {
    const parts = [];
    const topY = CY - geo.ry;
    const has = (k) => app.appendages.includes(k);

    if (layer === 'back') {
      if (has('halo')) {
        parts.push(`<ellipse cx="${CX}" cy="${topY - 34}" rx="52" ry="13" fill="none"
          stroke="#ffd76a" stroke-width="7" opacity="0.95"/>`);
      }
      if (has('wings')) {
        for (const dir of [-1, 1]) {
          const wx = CX + dir * geo.rx * 0.92;
          parts.push(`<path d="M ${wx} ${CY - 20}
            q ${dir * 55} -55 ${dir * 78} -18 q ${dir * 8} 26 ${-dir * 24} 30
            q ${dir * 14} 16 ${-dir * 8} 26 q ${-dir * 30} 10 ${-dir * 46} -38 Z"
            fill="#f4f0ff" stroke="${dark}" stroke-width="3" opacity="0.95"/>`);
        }
      }
      if (has('tentacles')) {
        const n = 4 + Math.floor(rng() * 2);
        for (let i = 0; i < n; i++) {
          const bx = CX - geo.rx * 0.7 + (i / (n - 1)) * geo.rx * 1.4;
          const sway = (rng() - 0.5) * 70;
          const len = 60 + rng() * 55;
          parts.push(`<path d="M ${bx} ${CY + geo.ry * 0.7}
            q ${sway * 0.4} ${len * 0.5} ${sway} ${len}
            q ${sway * 0.35} ${18} ${sway * 0.1 + 8} ${26}"
            fill="none" stroke="${skin}" stroke-width="${13 - i}" stroke-linecap="round"/>`);
        }
      }
      if (has('spider_legs')) {
        for (let i = 0; i < 3; i++) {
          for (const dir of [-1, 1]) {
            const by = CY + geo.ry * (0.1 + i * 0.22);
            const bx = CX + dir * geo.rx * 0.85;
            parts.push(`<path d="M ${bx} ${by}
              l ${dir * (48 + i * 10)} ${-26 + i * 8} l ${dir * 20} ${52 + i * 8}"
              fill="none" stroke="${dark}" stroke-width="4.5" stroke-linecap="round"/>`);
          }
        }
      }
      if (has('tail')) {
        parts.push(`<path d="M ${CX + geo.rx * 0.8} ${CY + geo.ry * 0.55}
          q 55 12 58 -30 q 2 -30 -22 -34"
          fill="none" stroke="${skin}" stroke-width="12" stroke-linecap="round"/>`);
      }
      return parts.join('\n');
    }

    // front layer
    if (has('horns')) {
      for (const dir of [-1, 1]) {
        const hx = CX + dir * geo.rx * 0.45;
        parts.push(`<path d="M ${hx - dir * 12} ${topY + 14}
          q ${dir * 10} -34 ${dir * 30} -40 q ${-dir * 4} 24 ${-dir * 10} 44 Z"
          fill="#e8c9a0" stroke="${dark}" stroke-width="3"/>`);
      }
    }
    if (has('antenna')) {
      parts.push(`<path d="M ${CX} ${topY + 6} q -6 -34 14 -48"
        fill="none" stroke="${dark}" stroke-width="4"/>
        <circle cx="${CX + 15}" cy="${topY - 44}" r="9" fill="#ffe07a" stroke="${dark}" stroke-width="3"/>`);
    }
    if (has('mushrooms')) {
      const n = 3;
      for (let i = 0; i < n; i++) {
        const mx = CX + (rng() - 0.5) * geo.rx * 1.2;
        const my = topY + 20 + rng() * geo.ry * 0.5;
        const ms = 0.6 + rng() * 0.7;
        parts.push(`<g transform="translate(${mx},${my}) scale(${ms})">
          <rect x="-5" y="-6" width="10" height="18" rx="4" fill="#f2e6cf"/>
          <path d="M -18 -4 q 18 -26 36 0 Z" fill="#c95d63" stroke="${dark}" stroke-width="2"/>
          <circle cx="-7" cy="-11" r="2.6" fill="#f6e7e7"/>
          <circle cx="6" cy="-13" r="2.2" fill="#f6e7e7"/>
        </g>`);
      }
    }
    if (has('extra_arms')) {
      for (let i = 0; i < 2; i++) {
        for (const dir of [-1, 1]) {
          const by = CY + geo.ry * (0.0 + i * 0.3);
          const bx = CX + dir * geo.rx * 0.88;
          parts.push(`<path d="M ${bx} ${by} q ${dir * 34} ${8 + i * 10} ${dir * 30} ${34}"
              fill="none" stroke="${skin}" stroke-width="14" stroke-linecap="round"/>
            <circle cx="${bx + dir * 30}" cy="${by + 34}" r="9" fill="${skin}"/>`);
        }
      }
    }
    if (has('third_eye')) {
      const fy = CY - geo.ry * 0.55;
      parts.push(`
        <ellipse cx="${CX}" cy="${fy}" rx="16" ry="11" fill="#f5efd8" stroke="${dark}" stroke-width="2.5"/>
        <ellipse cx="${CX}" cy="${fy}" rx="4" ry="9" fill="#1a0f1e"/>`);
    }
    if (has('spikes')) {
      for (let i = 0; i < 9; i++) {
        const ang = -Math.PI * 0.95 + (i / 8) * Math.PI * 0.9;
        const sx = CX + Math.cos(ang) * geo.rx * 1.0;
        const sy = CY + Math.sin(ang) * geo.ry * 1.0;
        const ex = CX + Math.cos(ang) * (geo.rx + 26);
        const ey = CY + Math.sin(ang) * (geo.ry + 26);
        parts.push(`<path d="M ${sx - 8} ${sy} L ${ex} ${ey} L ${sx + 8} ${sy} Z"
          fill="${dark}" opacity="0.85"/>`);
      }
    }
    return parts.join('\n');
  }

  // ---------- オーラ ----------
  function drawAura(app, geo, rng) {
    switch (app.aura) {
      case 'sparkle': {
        let out = '';
        for (let i = 0; i < 10; i++) {
          const ang = rng() * Math.PI * 2;
          const rr = 1.15 + rng() * 0.35;
          const x = CX + Math.cos(ang) * geo.rx * rr;
          const y = CY + Math.sin(ang) * geo.ry * rr;
          const s = 4 + rng() * 6;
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
        cols.forEach((c, i) => {
          out += `<ellipse cx="${CX}" cy="${CY}" rx="${geo.rx + 30 + i * 12}"
            ry="${geo.ry + 30 + i * 12}" fill="none" stroke="${c}" stroke-width="5" opacity="0.35"/>`;
        });
        return out;
      }
      case 'dark':
        return `<ellipse cx="${CX}" cy="${CY}" rx="${geo.rx + 45}" ry="${geo.ry + 45}"
          fill="url(#darkAura)"/>`;
      case 'miasma': {
        let out = '';
        for (let i = 0; i < 6; i++) {
          const x = CX - geo.rx + rng() * geo.rx * 2;
          const y0 = CY - geo.ry * 0.4;
          out += `<path d="M ${x} ${y0} q -14 -30 4 -55 q 16 -22 6 -50"
            fill="none" stroke="#7a5c8f" stroke-width="${5 + rng() * 5}" opacity="0.4"
            stroke-linecap="round" class="smoke" style="animation-delay:${(rng() * 3).toFixed(2)}s"/>`;
        }
        return out;
      }
      default:
        return '';
    }
  }

  // ---------- 模様 ----------
  function drawPattern(app, geo, rng, dark) {
    switch (app.pattern) {
      case 'spots': {
        let out = '';
        for (let i = 0; i < 7; i++) {
          out += `<circle cx="${CX + (rng() - 0.5) * geo.rx * 1.6}"
            cy="${CY + (rng() - 0.2) * geo.ry * 1.4}" r="${6 + rng() * 12}"
            fill="${dark}" opacity="0.25"/>`;
        }
        return out;
      }
      case 'stars': {
        let out = '';
        for (let i = 0; i < 6; i++) {
          const x = CX + (rng() - 0.5) * geo.rx * 1.5;
          const y = CY + (rng() - 0.2) * geo.ry * 1.3;
          out += `<text x="${x}" y="${y}" font-size="${12 + rng() * 10}"
            fill="#fff" opacity="0.5">✦</text>`;
        }
        return out;
      }
      case 'veins': {
        let out = '';
        for (let i = 0; i < 6; i++) {
          const x = CX + (rng() - 0.5) * geo.rx * 1.4;
          const y = CY + (rng() - 0.1) * geo.ry * 1.2;
          out += `<path d="M ${x} ${y} q ${(rng() - 0.5) * 40} ${20 + rng() * 20}
            ${(rng() - 0.5) * 60} ${40 + rng() * 30}"
            fill="none" stroke="#6b3a6e" stroke-width="2" opacity="0.45"/>`;
        }
        return out;
      }
      case 'scales': {
        let out = '';
        for (let row = 0; row < 4; row++) {
          for (let col = 0; col < 6; col++) {
            const x = CX - geo.rx * 0.8 + col * geo.rx * 0.32 + (row % 2) * geo.rx * 0.16;
            const y = CY + geo.ry * 0.1 + row * geo.ry * 0.22;
            out += `<path d="M ${x - 12} ${y} q 12 16 24 0" fill="none"
              stroke="${dark}" stroke-width="2" opacity="0.35"/>`;
          }
        }
        return out;
      }
      default:
        return '';
    }
  }

  function renderBaby(app) {
    const rng = mulberry32(app.seed || 1);
    const geo = bodyGeometry(app, rng);

    const skin = hsl(app.hue, 62, 80);
    const skinDeep = hsl(app.hue, 55, 68);
    const dark = hsl(app.hue, 45, 30);
    const body = blobPath(rng, geo.rx, geo.ry, geo.jitter, geo.lumps, geo.drips);

    const eyes = eyePositions(app.eyeCount, geo, rng)
      .map(([x, y, sc]) => drawEye(x, y, sc, app.eyeStyle, rng))
      .join('\n');

    const cheeks = app.cheeks
      ? `<ellipse cx="${CX - geo.rx * 0.62}" cy="${CY + geo.ry * 0.05}" rx="15" ry="9"
           fill="#ff8fa3" opacity="0.55"/>
         <ellipse cx="${CX + geo.rx * 0.62}" cy="${CY + geo.ry * 0.05}" rx="15" ry="9"
           fill="#ff8fa3" opacity="0.55"/>`
      : '';

    return `<svg viewBox="0 0 400 430" xmlns="http://www.w3.org/2000/svg" class="baby-svg">
      <defs>
        <radialGradient id="skinGrad" cx="42%" cy="36%" r="75%">
          <stop offset="0%" stop-color="${hsl(app.hue, 68, 88)}"/>
          <stop offset="70%" stop-color="${skin}"/>
          <stop offset="100%" stop-color="${skinDeep}"/>
        </radialGradient>
        <radialGradient id="darkAura" cx="50%" cy="50%" r="50%">
          <stop offset="55%" stop-color="rgba(30,10,45,0)"/>
          <stop offset="80%" stop-color="rgba(30,10,45,0.5)"/>
          <stop offset="100%" stop-color="rgba(30,10,45,0)"/>
        </radialGradient>
        <clipPath id="bodyClip"><path d="${body}"/></clipPath>
      </defs>
      <g class="aura">${drawAura(app, geo, rng)}</g>
      <g class="back">${drawAppendages(app, geo, rng, 'back', skin, dark)}</g>
      <path d="${body}" fill="url(#skinGrad)" stroke="${dark}" stroke-width="4"/>
      <g clip-path="url(#bodyClip)">${drawPattern(app, geo, rng, dark)}</g>
      <g class="front">${drawAppendages(app, geo, rng, 'front', skin, dark)}</g>
      <g class="face">
        ${cheeks}
        ${eyes}
        ${drawMouth(app, geo, rng)}
      </g>
    </svg>`;
  }

  global.renderBaby = renderBaby;
})(typeof window !== 'undefined' ? window : globalThis);

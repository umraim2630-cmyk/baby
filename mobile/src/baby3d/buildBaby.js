// appearance オブジェクトから3Dの赤ちゃん(THREE.Group)を手続き生成する。
// three.js のプリミティブ(球・カプセル・チューブ・円錐…)だけで構成し、
// 同じ appearance からは常に同じ姿になる(seedで決定的)。
// 単位: 身長約2。足元が y=0、正面が +z。

import * as THREE from 'three';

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

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- 素材 ----------
function makeMaterials(app) {
  const tint = new THREE.Color().setHSL((((app.hue % 360) + 360) % 360) / 360, 0.48, 0.62);
  const skinColor = new THREE.Color('#f0c9b0').lerp(tint, 0.32);
  const skin = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.62 });
  const skinDeep = new THREE.MeshStandardMaterial({
    color: skinColor.clone().multiplyScalar(0.72), roughness: 0.7,
  });
  return {
    skin,
    skinDeep,
    sclera: new THREE.MeshStandardMaterial({ color: '#f3ebdd', roughness: 0.25 }),
    iris: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#7d94a8').lerp(tint, 0.45), roughness: 0.2,
    }),
    pupil: new THREE.MeshStandardMaterial({ color: '#120a0c', roughness: 0.15 }),
    highlight: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    hollow: new THREE.MeshBasicMaterial({ color: '#070409' }),
    lip: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#a4535e').lerp(tint, 0.2), roughness: 0.5,
    }),
    mouthDark: new THREE.MeshStandardMaterial({ color: '#43121c', roughness: 0.6 }),
    tooth: new THREE.MeshStandardMaterial({ color: '#efe8d8', roughness: 0.35 }),
    hair: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5d4030').lerp(tint, 0.3), roughness: 0.85,
    }),
    bone: new THREE.MeshStandardMaterial({ color: '#d8c6a2', roughness: 0.55 }),
    gold: new THREE.MeshStandardMaterial({
      color: '#e8c25a', roughness: 0.25, metalness: 0.6,
      emissive: '#8a6a1a', emissiveIntensity: 0.5,
    }),
    wing: new THREE.MeshStandardMaterial({ color: '#f3ede2', roughness: 0.8 }),
    shroomCap: new THREE.MeshStandardMaterial({ color: '#b8555c', roughness: 0.6 }),
    shroomStem: new THREE.MeshStandardMaterial({ color: '#e9dcc4', roughness: 0.7 }),
    drool: new THREE.MeshStandardMaterial({
      color: '#bfe3f0', roughness: 0.1, transparent: true, opacity: 0.75,
    }),
    stitch: new THREE.MeshStandardMaterial({ color: '#4a3226', roughness: 0.8 }),
    vein: new THREE.MeshStandardMaterial({ color: '#5f6e9e', roughness: 0.6 }),
    blush: new THREE.MeshStandardMaterial({
      color: '#e8707c', transparent: true, opacity: 0.35, roughness: 0.6,
    }),
  };
}

// ---------- 汎用ヘルパー ----------
function sphere(r, mat, seg = 24) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg), mat);
}

function capsuleBetween(a, b, r, mat) {
  const dir = V(0, 0, 0).subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
  return mesh;
}

function tube(points, r, mat, closedTip = true) {
  const curve = new THREE.CatmullRomCurve3(points);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, r, 10, false), mat);
  if (closedTip) {
    const tip = sphere(r, mat, 10);
    tip.position.copy(points[points.length - 1]);
    const g = new THREE.Group();
    g.add(mesh, tip);
    return g;
  }
  return mesh;
}

// 頭表面上の点(azimuth: 0=正面+z / elevation: 上+)と外向き法線
function headSurface(head, azimuth, elevation, push = 0) {
  const dir = V(
    Math.sin(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    Math.cos(azimuth) * Math.cos(elevation)
  );
  const pos = V(
    dir.x * head.r * head.sx,
    dir.y * head.r * head.sy,
    dir.z * head.r * head.sz
  ).multiplyScalar(1 + push);
  return { pos, dir };
}

function placeOnHead(headGroup, obj, head, azimuth, elevation, push = 0) {
  const { pos, dir } = headSurface(head, azimuth, elevation, push);
  obj.position.copy(pos);
  obj.lookAt(pos.clone().add(dir));
  headGroup.add(obj);
  return obj;
}

// ---------- 目 ----------
function makeEye(style, sc, m) {
  const g = new THREE.Group();
  const add = (mesh) => { g.add(mesh); return mesh; };

  if (style === 'sleepy') {
    // 閉じた瞼: 細いアーチ
    const lash = new THREE.Mesh(
      new THREE.TorusGeometry(0.055 * sc, 0.011 * sc, 8, 20, Math.PI), m.pupil);
    lash.rotation.z = Math.PI; // 口の逆、下向きアーチ
    add(lash);
    return g;
  }
  if (style === 'hollow') {
    // 落ち窪んだ真っ黒な眼窩
    const rim = sphere(0.07 * sc, m.skinDeep ?? m.pupil, 16);
    rim.scale.set(1.35, 1.1, 0.35);
    rim.position.z = -0.008 * sc;
    add(rim);
    const socket = sphere(0.06 * sc, m.hollow, 18);
    socket.scale.set(1.25, 1.0, 0.45);
    socket.position.z = 0.012 * sc;
    add(socket);
    return g;
  }

  const sclera = add(sphere(0.062 * sc, m.sclera, 20));
  sclera.scale.set(1.2, 1, 0.62);

  if (style === 'slit') {
    const irisMat = new THREE.MeshStandardMaterial({ color: '#cfae5f', roughness: 0.2 });
    const iris = add(sphere(0.042 * sc, irisMat, 18));
    iris.scale.set(1, 1, 0.5);
    iris.position.z = 0.028 * sc;
    const pupil = add(sphere(0.03 * sc, m.pupil, 12));
    pupil.scale.set(0.28, 1.15, 0.4);
    pupil.position.z = 0.042 * sc;
  } else if (style === 'spiral') {
    const irisMat = new THREE.MeshStandardMaterial({ color: '#ddd3c6', roughness: 0.3 });
    const iris = add(sphere(0.045 * sc, irisMat, 18));
    iris.scale.set(1, 1, 0.5);
    iris.position.z = 0.026 * sc;
    for (const [rr, tr] of [[0.034, 0.005], [0.018, 0.0045]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rr * sc, tr * sc, 6, 22), m.pupil);
      ring.position.z = 0.045 * sc;
      add(ring);
    }
    const dot = add(sphere(0.007 * sc, m.pupil, 8));
    dot.position.z = 0.048 * sc;
  } else if (style === 'multi_pupil') {
    const iris = add(sphere(0.048 * sc, m.iris, 18));
    iris.scale.set(1, 1, 0.55);
    iris.position.z = 0.024 * sc;
    const offs = [[-0.018, 0.004], [0.02, 0.01], [0.002, -0.02]];
    for (const [ox, oy] of offs) {
      const p = add(sphere(0.014 * sc, m.pupil, 10));
      p.position.set(ox * sc, oy * sc, 0.047 * sc);
    }
  } else {
    // round / sparkle
    const iris = add(sphere(style === 'sparkle' ? 0.05 * sc : 0.044 * sc, m.iris, 18));
    iris.scale.set(1, 1, 0.55);
    iris.position.z = 0.026 * sc;
    const pupil = add(sphere(0.022 * sc, m.pupil, 12));
    pupil.position.z = 0.047 * sc;
    const hi = add(sphere(0.009 * sc, m.highlight, 8));
    hi.position.set(-0.016 * sc, 0.016 * sc, 0.058 * sc);
    if (style === 'sparkle') {
      const hi2 = add(sphere(0.006 * sc, m.highlight, 8));
      hi2.position.set(0.018 * sc, -0.012 * sc, 0.058 * sc);
    }
  }
  return g;
}

// ---------- 口 ----------
function makeMouth(type, sc, m, rng) {
  const g = new THREE.Group();
  const add = (mesh) => { g.add(mesh); return mesh; };

  const smileArc = (radius, tubeR, mat) => {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(radius, tubeR, 8, 24, Math.PI * 0.85), mat);
    arc.rotation.z = Math.PI + Math.PI * 0.075; // 下向きの弧 = にっこり
    return arc;
  };

  switch (type) {
    case 'open': {
      const hole = add(sphere(0.075 * sc, m.mouthDark, 16));
      hole.scale.set(1, 1.15, 0.45);
      const tongue = add(sphere(0.04 * sc, m.lip, 12));
      tongue.scale.set(1.1, 0.6, 0.5);
      tongue.position.set(0, -0.035 * sc, 0.02 * sc);
      break;
    }
    case 'tiny': {
      const dot = add(sphere(0.02 * sc, m.mouthDark, 10));
      dot.scale.set(1.4, 0.8, 0.5);
      break;
    }
    case 'wavy': {
      for (let i = 0; i < 3; i++) {
        const seg = new THREE.Mesh(
          new THREE.TorusGeometry(0.026 * sc, 0.008 * sc, 6, 14, Math.PI), m.mouthDark);
        seg.position.x = (i - 1) * 0.048 * sc;
        seg.rotation.z = i % 2 ? 0 : Math.PI;
        add(seg);
      }
      break;
    }
    case 'fangs': {
      const hole = add(sphere(0.08 * sc, m.mouthDark, 16));
      hole.scale.set(1.35, 0.9, 0.45);
      for (const dx of [-0.05, 0.045]) {
        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.018 * sc, 0.055 * sc, 8), m.tooth);
        fang.position.set(dx * sc, 0.005 * sc, 0.03 * sc);
        fang.rotation.x = Math.PI; // 上顎から下向き
        add(fang);
      }
      break;
    }
    case 'zigzag': {
      // 耳元まで裂けたギザギザの口
      const steps = 8;
      const width = 0.36 * sc;
      for (let i = 0; i < steps; i++) {
        const x0 = -width / 2 + (i / steps) * width;
        const x1 = -width / 2 + ((i + 1) / steps) * width;
        const y0 = (i % 2 ? 0.028 : -0.02) * sc;
        const y1 = (i % 2 ? -0.02 : 0.028) * sc;
        const a = V(x0, y0, 0);
        const b = V(x1, y1, 0);
        add(capsuleBetween(a, b, 0.011 * sc, m.mouthDark));
      }
      break;
    }
    case 'stitched': {
      const seam = add(smileArc(0.085 * sc, 0.01 * sc, m.mouthDark));
      seam.scale.set(1, 0.45, 1);
      for (let i = -2; i <= 2; i++) {
        const x = i * 0.038 * sc;
        const st = capsuleBetween(
          V(x - 0.004 * sc, -0.032 * sc, 0.004 * sc),
          V(x + 0.004 * sc, 0.028 * sc, 0.004 * sc),
          0.006 * sc, m.stitch);
        add(st);
      }
      break;
    }
    case 'drool': {
      const hole = add(sphere(0.06 * sc, m.mouthDark, 16));
      hole.scale.set(1, 1.1, 0.45);
      const drop = add(sphere(0.02 * sc, m.drool, 12));
      drop.scale.set(1, 2.6, 1);
      drop.position.set(0.03 * sc, -0.085 * sc, 0.01 * sc);
      const drop2 = add(sphere(0.012 * sc, m.drool, 10));
      drop2.position.set(0.03 * sc, -0.15 * sc, 0.01 * sc);
      break;
    }
    default: { // smile
      add(smileArc(0.075 * sc, 0.011 * sc, m.lip));
    }
  }
  return g;
}

// ---------- 本体 ----------
export function buildBaby(app) {
  const rng = mulberry32(app.seed || 1);
  const m = makeMaterials(app);
  const root = new THREE.Group();

  const w = 0.9 + (app.sizeScale - 0.7) * 0.34; // ぽっちゃり度
  const k = 0.8 + ((app.sizeScale - 0.7) / 0.9) * 0.24; // 全体スケール
  const type = app.bodyType;

  // --- 体型パラメータ ---
  let torso = { c: V(0, 0.66, 0), r: 0.62 * w, sx: 1, sy: 1.05, sz: 0.88 };
  let head = { c: V(0, 1.58, 0.02), r: 0.5, sx: 1, sy: 1.05, sz: 0.96 };
  let limbR = 0.13 * w;
  let legR = 0.16 * w;

  if (type === 'blob') {
    torso = { c: V(0, 0.6, 0), r: 0.68 * w, sx: 1.22, sy: 0.95, sz: 1.08 };
    head = { c: V(0, 1.42, 0.05), r: 0.54, sx: 1.04, sy: 0.95, sz: 0.98 };
    limbR *= 1.15; legR *= 1.15;
  } else if (type === 'elongated') {
    torso = { c: V(0, 0.7, 0), r: 0.52 * w, sx: 0.85, sy: 1.2, sz: 0.78 };
    head = { c: V(0, 1.95, 0.02), r: 0.46, sx: 0.85, sy: 1.28, sz: 0.9 };
    limbR *= 0.62; legR *= 0.68;
  } else if (type === 'melty') {
    torso = { c: V(0, 0.58, 0), r: 0.64 * w, sx: 1.08, sy: 0.88, sz: 0.98 };
    head = { c: V(0, 1.4, 0.04), r: 0.52, sx: 1.08, sy: 0.9, sz: 1.0 };
  }

  // --- 地面の影(擬似) ---
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(torso.r * 1.7, 32),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.28 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  root.add(shadow);

  // --- 胴体 ---
  const torsoMesh = sphere(torso.r, m.skin, 32);
  torsoMesh.scale.set(torso.sx, torso.sy, torso.sz);
  torsoMesh.position.copy(torso.c);
  root.add(torsoMesh);

  // おへそ
  const navel = sphere(0.02, m.skinDeep, 8);
  navel.position.set(0, torso.c.y - torso.r * 0.25, torso.r * torso.sz * 0.95);
  root.add(navel);

  // --- 脚(おすわり) ---
  for (const dir of [-1, 1]) {
    const hip = V(dir * torso.r * 0.38, 0.32, torso.r * 0.4);
    const foot = V(dir * torso.r * (type === 'elongated' ? 1.35 : 0.92), legR * 0.95, torso.r * 0.72);
    root.add(capsuleBetween(hip, foot, legR * 1.12, m.skin));
    const footMesh = sphere(legR * 1.1, m.skin, 16);
    footMesh.scale.set(1.05, 0.8, 1.35);
    footMesh.position.copy(foot).add(V(dir * 0.03, -0.02, 0.07));
    root.add(footMesh);
  }

  // --- 腕 ---
  const armDrop = type === 'elongated' ? 0.62 : 0.42;
  for (const dir of [-1, 1]) {
    const shoulder = V(dir * torso.r * torso.sx * 0.78, torso.c.y + torso.r * 0.42, 0.08);
    const hand = V(
      dir * torso.r * torso.sx * (type === 'elongated' ? 1.45 : 1.12),
      torso.c.y - armDrop, 0.24);
    root.add(capsuleBetween(shoulder, hand, limbR, m.skin));
    const handMesh = sphere(limbR * 1.15, m.skin, 14);
    handMesh.position.copy(hand);
    root.add(handMesh);
  }

  // --- 首(elongatedのみ見える) ---
  if (type === 'elongated') {
    root.add(capsuleBetween(
      V(0, torso.c.y + torso.r * 0.8, 0), V(0, head.c.y - head.r * 0.6, 0.02),
      0.13, m.skin));
  }

  // --- 頭 ---
  const headGroup = new THREE.Group();
  headGroup.position.copy(head.c);
  root.add(headGroup);

  const headMesh = sphere(head.r, m.skin, 32);
  headMesh.scale.set(head.sx, head.sy, head.sz);
  headGroup.add(headMesh);

  // ふくらんだ頬
  for (const dir of [-1, 1]) {
    const cheek = sphere(head.r * 0.34, m.skin, 18);
    cheek.position.set(dir * head.r * head.sx * 0.52, -head.r * 0.28, head.r * 0.42);
    headGroup.add(cheek);
  }
  // 小さな顎
  const chin = sphere(head.r * 0.3, m.skin, 16);
  chin.position.set(0, -head.r * head.sy * 0.72, head.r * 0.3);
  headGroup.add(chin);

  // 耳
  for (const dir of [-1, 1]) {
    const ear = sphere(head.r * 0.16, m.skin, 12);
    ear.scale.set(0.45, 1, 0.7);
    ear.position.set(dir * head.r * head.sx * 0.97, -head.r * 0.05, 0);
    headGroup.add(ear);
  }

  // 産毛
  if (type !== 'melty' || rng() < 0.5) {
    const n = 4 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const az = (rng() - 0.5) * 0.9;
      const { pos, dir } = headSurface(head, az, 1.15 + rng() * 0.25);
      const tip = pos.clone().add(dir.clone().multiplyScalar(0.14 + rng() * 0.1))
        .add(V((rng() - 0.5) * 0.12, 0.02, (rng() - 0.5) * 0.06));
      const mid = pos.clone().add(dir.clone().multiplyScalar(0.07)).add(V(0, 0.03, 0));
      headGroup.add(tube([pos, mid, tip], 0.008, m.hair, false));
    }
  }

  // --- 顔 ---
  const mainEyeAz = 0.42;
  const eyeEl = 0.1;
  const positions = [];
  if (app.eyeCount === 1) positions.push([0, eyeEl + 0.05, 1.2]);
  else if (app.eyeCount >= 2) {
    positions.push([-mainEyeAz, eyeEl, 1], [mainEyeAz, eyeEl, 1]);
    for (let i = 2; i < app.eyeCount; i++) {
      // 増えた目は額や頬に開く(正面〜側頭部)
      positions.push([(rng() - 0.5) * 2.2, -0.35 + rng() * 1.05, 0.45 + rng() * 0.45]);
    }
  }
  for (const [az, el, sc] of positions) {
    placeOnHead(headGroup, makeEye(app.eyeStyle, sc, m), head, az, el, -0.015);
  }
  if (app.eyeCount === 0) {
    // 目のあった場所には浅い窪みだけが残る
    for (const dir of [-1, 1]) {
      const dent = sphere(0.075, m.skinDeep, 14);
      dent.scale.set(1.3, 1, 0.3);
      placeOnHead(headGroup, dent, head, dir * mainEyeAz, eyeEl, -0.045);
    }
  }

  // 眉(うっすら盛り上がり)
  for (const dir of [-1, 1]) {
    const brow = sphere(0.05, m.skinDeep, 10);
    brow.scale.set(1.6, 0.35, 0.4);
    placeOnHead(headGroup, brow, head, dir * mainEyeAz, eyeEl + 0.32, -0.02);
  }

  // 鼻
  const nose = sphere(0.055, m.skin, 14);
  nose.scale.set(1.1, 0.85, 0.8);
  placeOnHead(headGroup, nose, head, 0, -0.18, -0.01);
  for (const dir of [-1, 1]) {
    const nostril = sphere(0.011, m.skinDeep, 8);
    placeOnHead(headGroup, nostril, head, dir * 0.08, -0.26, 0.008);
  }

  // 頬の血色
  if (app.cheeks) {
    for (const dir of [-1, 1]) {
      const blush = sphere(0.085, m.blush, 14);
      blush.scale.set(1.3, 0.9, 0.3);
      placeOnHead(headGroup, blush, head, dir * 0.75, -0.28, 0.012);
    }
  }

  // 口
  placeOnHead(headGroup, makeMouth(app.mouthType, 1, m, rng), head, 0, -0.52, -0.005);
  if (app.mouthType === 'multi') {
    placeOnHead(headGroup, makeMouth('smile', 1, m, rng), head, 0, -0.52, -0.005);
    const n = 1 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++) {
      const az = (rng() - 0.5) * 2.0;
      const el = -0.6 + rng() * 1.1;
      placeOnHead(headGroup, makeMouth(rng() < 0.5 ? 'open' : 'fangs', 0.6, m, rng), head, az, el, -0.005);
    }
  }

  // --- 体型ごとの追加造形 ---
  if (type === 'lumpy') {
    for (let i = 0; i < 8; i++) {
      const onHead = rng() < 0.4;
      const az = rng() * Math.PI * 2;
      const el = (rng() - 0.35) * 1.6;
      const bump = sphere(0.07 + rng() * 0.1, m.skin, 14);
      if (onHead) {
        placeOnHead(headGroup, bump, head, az, el, -0.02);
      } else {
        const { pos } = headSurface(torso, az, el, -0.03);
        bump.position.copy(pos).add(torso.c);
        root.add(bump);
      }
    }
  }
  if (type === 'melty') {
    // 顎や腕から皮膚が滴る
    for (let i = 0; i < 5; i++) {
      const az = (rng() - 0.5) * 2.4;
      const { pos } = headSurface(head, az, -0.75 + rng() * 0.25);
      const drip = sphere(0.045 + rng() * 0.02, m.skin, 10);
      drip.scale.set(0.8, 2.2 + rng() * 2, 0.8);
      drip.position.copy(pos).add(V(0, -0.12 - rng() * 0.1, 0));
      headGroup.add(drip);
    }
    // たるんだ頬肉
    for (const dir of [-1, 1]) {
      const jowl = sphere(head.r * 0.3, m.skin, 14);
      jowl.scale.set(1, 1.4, 0.8);
      jowl.position.set(dir * head.r * 0.55, -head.r * 0.62, head.r * 0.3);
      headGroup.add(jowl);
    }
  }

  // --- 付属物 ---
  addAppendages(root, headGroup, app, { head, torso, w }, m, rng);

  // --- 皮膚の模様 ---
  addPattern(root, headGroup, app, { head, torso }, m, rng);

  // --- オーラ ---
  addAura(root, app, m, rng);

  root.scale.setScalar(k);
  return root;
}

// ---------- 付属物 ----------
function addAppendages(root, headGroup, app, geo, m, rng) {
  const { head, torso } = geo;
  const has = (x) => app.appendages.includes(x);
  const headTopY = head.c.y + head.r * head.sy;

  if (has('halo')) {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 12, 40), m.gold);
    halo.position.set(0, headTopY + 0.22, 0);
    halo.rotation.x = Math.PI / 2 - 0.12;
    halo.userData.anim = { type: 'halo' };
    root.add(halo);
  }
  if (has('horns')) {
    for (const dir of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 10), m.bone);
      const { pos, dir: n } = headSurface(head, dir * 0.55, 0.85);
      horn.position.copy(pos);
      horn.quaternion.setFromUnitVectors(V(0, 1, 0), n);
      headGroup.add(horn);
    }
  }
  if (has('antenna')) {
    const base = headSurface(head, 0.1, 1.25).pos;
    const tip = base.clone().add(V(0.12, 0.3, 0.05));
    headGroup.add(tube([base, base.clone().add(V(-0.03, 0.16, 0)), tip], 0.016, m.skinDeep, false));
    const bulb = sphere(0.05, new THREE.MeshStandardMaterial({
      color: '#e8a0ac', emissive: '#b04a5e', emissiveIntensity: 0.55, roughness: 0.3,
    }), 12);
    bulb.position.copy(tip);
    headGroup.add(bulb);
  }
  if (has('wings')) {
    for (const dir of [-1, 1]) {
      const wing = new THREE.Group();
      for (const [len, y, tilt] of [[0.42, 0.1, 0.5], [0.34, -0.02, 0.15], [0.26, -0.12, -0.15]]) {
        const feather = sphere(0.1, m.wing, 12);
        feather.scale.set(len / 0.1, 0.32, 0.7);
        feather.position.set(dir * len * 0.8, y, 0);
        feather.rotation.z = dir * tilt;
        wing.add(feather);
      }
      wing.position.set(dir * torso.r * 0.7, torso.c.y + torso.r * 0.35, -torso.r * 0.7);
      wing.rotation.y = dir * 0.5;
      wing.userData.anim = { type: 'wing', phase: dir };
      root.add(wing);
    }
  }
  if (has('tail')) {
    const base = V(0, torso.c.y - torso.r * 0.3, -torso.r * 0.85);
    const g = new THREE.Group();
    g.position.copy(base);
    g.add(tube([
      V(0, 0, 0), V(0.1, -0.15, -0.3), V(0.35, 0.05, -0.45), V(0.4, 0.35, -0.4),
    ], 0.05, m.skin));
    g.userData.anim = { type: 'sway', phase: 0.5, amp: 0.25 };
    root.add(g);
  }
  if (has('tentacles')) {
    const n = 5 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++) {
      const az = (i / n) * Math.PI * 2 + rng() * 0.4;
      const bx = Math.sin(az) * torso.r * 0.75;
      const bz = Math.cos(az) * torso.r * 0.75;
      const g = new THREE.Group();
      g.position.set(bx, 0.28, bz);
      const len = 0.5 + rng() * 0.4;
      const outX = Math.sin(az) * (0.3 + rng() * 0.3);
      const outZ = Math.cos(az) * (0.3 + rng() * 0.3);
      g.add(tube([
        V(0, 0, 0),
        V(outX * 0.5, -0.18, outZ * 0.5),
        V(outX, -0.24, outZ),
        V(outX * 1.4, -0.26 + len * 0.25, outZ * 1.4),
      ], 0.055 + rng() * 0.02, m.skinDeep));
      g.userData.anim = { type: 'sway', phase: rng() * 6, amp: 0.18 };
      root.add(g);
    }
  }
  if (has('extra_arms')) {
    // もう一対、本物そっくりの腕が下から生えている
    for (const dir of [-1, 1]) {
      const shoulder = V(dir * torso.r * torso.sx * 0.7, torso.c.y - torso.r * 0.15, 0.12);
      const hand = V(dir * torso.r * torso.sx * 1.05, torso.c.y - torso.r * 0.75, 0.3);
      root.add(capsuleBetween(shoulder, hand, 0.1 * geo.w, m.skin));
      const handMesh = sphere(0.115 * geo.w, m.skin, 14);
      handMesh.position.copy(hand);
      root.add(handMesh);
    }
  }
  if (has('mushrooms')) {
    for (let i = 0; i < 3; i++) {
      const az = (rng() - 0.5) * 2.4;
      const el = 0.5 + rng() * 0.7;
      const { pos, dir } = headSurface(head, az, el);
      const g = new THREE.Group();
      const s = 0.5 + rng() * 0.6;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * s, 0.04 * s, 0.14 * s, 10), m.shroomStem);
      stem.position.y = 0.07 * s;
      const cap = sphere(0.09 * s, m.shroomCap, 14);
      cap.scale.set(1, 0.62, 1);
      cap.position.y = 0.15 * s;
      g.add(stem, cap);
      for (let d = 0; d < 3; d++) {
        const dot = sphere(0.014 * s, m.highlight, 6);
        const da = rng() * Math.PI * 2;
        dot.position.set(Math.sin(da) * 0.055 * s, 0.17 * s + rng() * 0.02, Math.cos(da) * 0.055 * s);
        g.add(dot);
      }
      g.position.copy(pos);
      g.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
      headGroup.add(g);
    }
  }
  if (has('third_eye')) {
    placeOnHead(headGroup, makeEye('slit', 1.1, m), head, 0, 0.62, -0.01);
  }
  if (has('spider_legs')) {
    for (let i = 0; i < 3; i++) {
      for (const dir of [-1, 1]) {
        const legMat = m.skinDeep;
        const base = V(dir * torso.r * 0.5, torso.c.y + torso.r * 0.3 - i * 0.18, -torso.r * 0.6);
        const knee = base.clone().add(V(dir * (0.5 + i * 0.08), 0.35 - i * 0.06, -0.15));
        const foot = V(knee.x + dir * 0.18, 0.02, knee.z - 0.08);
        root.add(capsuleBetween(base, knee, 0.028, legMat));
        root.add(capsuleBetween(knee, foot, 0.022, legMat));
        const joint = sphere(0.035, legMat, 8);
        joint.position.copy(knee);
        root.add(joint);
      }
    }
  }
  if (has('spikes')) {
    for (let i = 0; i < 7; i++) {
      const el = 1.35 - i * 0.28;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 8), m.bone);
      const { pos, dir: n } = headSurface(head, 0, el, -0.01);
      pos.z -= 0.02;
      spike.position.copy(pos);
      spike.quaternion.setFromUnitVectors(V(0, 1, 0), n);
      headGroup.add(spike);
    }
  }
}

// ---------- 皮膚の模様 ----------
function addPattern(root, headGroup, app, geo, m, rng) {
  const { head, torso } = geo;
  if (app.pattern === 'spots') {
    for (let i = 0; i < 8; i++) {
      const onHead = rng() < 0.45;
      const az = rng() * Math.PI * 2;
      const el = (rng() - 0.3) * 1.4;
      const spot = sphere(0.05 + rng() * 0.07, m.skinDeep, 10);
      spot.scale.set(1, 1, 0.15);
      if (onHead) {
        placeOnHead(headGroup, spot, head, az, el, -0.005);
      } else {
        const { pos, dir } = headSurface(torso, az, el, -0.005);
        spot.position.copy(pos).add(torso.c);
        spot.lookAt(spot.position.clone().add(dir));
        root.add(spot);
      }
    }
  } else if (app.pattern === 'stars') {
    const starMat = new THREE.MeshStandardMaterial({
      color: '#fff6d8', emissive: '#c8b878', emissiveIntensity: 0.6, roughness: 0.4,
    });
    for (let i = 0; i < 6; i++) {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), starMat);
      const az = rng() * Math.PI * 2;
      const el = (rng() - 0.3) * 1.2;
      const { pos } = headSurface(torso, az, el, -0.01);
      star.position.copy(pos).add(torso.c);
      star.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      root.add(star);
    }
  } else if (app.pattern === 'veins') {
    // 皮膚の下に透ける静脈
    for (let i = 0; i < 7; i++) {
      const onHead = rng() < 0.5;
      const body = onHead ? head : torso;
      const az = (rng() - 0.5) * 2.6;
      const el = (rng() - 0.2) * 1.2;
      const { pos, dir } = headSurface(body, az, el, 0.002);
      const p1 = headSurface(body, az + (rng() - 0.5) * 0.5, el - 0.3 - rng() * 0.2, 0.002).pos;
      const p2 = headSurface(body, az + (rng() - 0.5) * 0.8, el - 0.6 - rng() * 0.2, 0.002).pos;
      const v = tube([pos, p1, p2], 0.008, m.vein, false);
      if (onHead) headGroup.add(v);
      else { v.position.copy(torso.c); root.add(v); }
    }
  } else if (app.pattern === 'scales') {
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) {
        const az = (col - 2) * 0.4 + (row % 2) * 0.2;
        const el = 0.3 - row * 0.28;
        const scale = new THREE.Mesh(
          new THREE.TorusGeometry(0.05, 0.01, 6, 12, Math.PI), m.skinDeep);
        const { pos, dir } = headSurface(torso, az, el, -0.004);
        scale.position.copy(pos).add(torso.c);
        scale.lookAt(scale.position.clone().add(dir));
        scale.rotation.z = Math.PI;
        root.add(scale);
      }
    }
  }
}

// ---------- オーラ ----------
function addAura(root, app, m, rng) {
  if (app.aura === 'sparkle') {
    const starMat = new THREE.MeshBasicMaterial({ color: '#ffe89a' });
    for (let i = 0; i < 14; i++) {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.03 + rng() * 0.025), starMat);
      const az = rng() * Math.PI * 2;
      const r = 1.0 + rng() * 0.5;
      star.position.set(Math.sin(az) * r, 0.3 + rng() * 1.7, Math.cos(az) * r * 0.7);
      star.userData.anim = { type: 'twinkle', phase: rng() * 6 };
      root.add(star);
    }
  } else if (app.aura === 'rainbow') {
    const cols = ['#ff9aa2', '#ffd97a', '#9ef0b8', '#9ad5ff', '#d0a6ff'];
    cols.forEach((c, i) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.15 + i * 0.12, 0.016, 8, 48),
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.4 }));
      ring.position.y = 1.0;
      ring.userData.anim = { type: 'ring', phase: i };
      root.add(ring);
    });
  } else if (app.aura === 'dark') {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(1.7, 24, 24),
      new THREE.MeshBasicMaterial({
        color: '#180824', transparent: true, opacity: 0.4, side: THREE.BackSide,
      }));
    shell.position.y = 1.0;
    shell.scale.y = 1.25;
    root.add(shell);
  } else if (app.aura === 'miasma') {
    const fogMat = new THREE.MeshBasicMaterial({
      color: '#6d5280', transparent: true, opacity: 0.22,
    });
    for (let i = 0; i < 7; i++) {
      const puff = sphere(0.1 + rng() * 0.12, fogMat.clone(), 10);
      const az = rng() * Math.PI * 2;
      const r = 0.5 + rng() * 0.6;
      puff.position.set(Math.sin(az) * r, 0.3 + rng() * 1.2, Math.cos(az) * r);
      puff.userData.anim = { type: 'rise', y0: puff.position.y, phase: rng(), speed: 0.12 + rng() * 0.08 };
      root.add(puff);
    }
  }
}

// リソース解放(姿が変わるたびに古いジオメトリを破棄する)
export function disposeBaby(group) {
  group.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) mat.dispose();
    }
  });
}

// 3D赤ちゃんの表示。ゆっくり回転しながら浮遊し、
// 姿が変わるときはぽんっと生え変わる。
//
// 以前は @react-three/fiber を使っていたが、環境によって描画結果が
// 画面に反映されない(真っ黒のまま)ことがあったため、Expo公式の
// 方式 — expo-gl の GLView に three.js で直接描き、毎フレーム
// gl.endFrameEXP() で画面へ送る — に置き換えた。

import React, { useEffect, useRef } from 'react';
import { GLView } from 'expo-gl';
import * as THREE from 'three';
import { buildBaby, disposeBaby } from './buildBaby';

// expo-gl は、本来空文字を返すべき箇所で undefined を返すことがある。
// three.js はその戻り値に .trim() を呼ぶため、そのままだと描画時に落ちる。
// GLコンテキストのメソッドをラップして、undefined/null を空文字に正規化する。
function hardenGl(gl) {
  const stringMethods = ['getProgramInfoLog', 'getShaderInfoLog'];
  for (const name of stringMethods) {
    const original = gl[name];
    if (typeof original !== 'function') continue;
    gl[name] = (...args) => {
      const result = original.apply(gl, args);
      return result == null ? '' : result;
    };
  }
}

// 付属パーツのゆらゆらアニメーション(buildBabyが userData.anim を仕込んでいる)
function animateParts(baby, t) {
  baby.traverse((obj) => {
    const a = obj.userData.anim;
    if (!a) return;
    switch (a.type) {
      case 'halo':
        obj.rotation.z = t * 0.5;
        break;
      case 'sway':
        obj.rotation.x = Math.sin(t * 1.6 + a.phase) * (a.amp ?? 0.2) * 0.5;
        obj.rotation.z = Math.cos(t * 1.3 + a.phase) * (a.amp ?? 0.2);
        break;
      case 'wing':
        obj.rotation.z = Math.sin(t * 3 + a.phase) * 0.12 * a.phase;
        break;
      case 'twinkle': {
        const s = 0.7 + Math.abs(Math.sin(t * 2 + a.phase)) * 0.6;
        obj.scale.setScalar(s);
        obj.rotation.y = t * 0.8 + a.phase;
        break;
      }
      case 'ring':
        obj.rotation.x = Math.sin(t * 0.4 + a.phase * 0.7) * 0.25;
        obj.rotation.y = t * 0.15 + a.phase * 0.4;
        break;
      case 'rise': {
        const cycle = (t * a.speed + a.phase) % 1;
        obj.position.y = a.y0 + cycle * 0.9;
        obj.material.opacity = 0.25 * (1 - cycle);
        break;
      }
      default:
        break;
    }
  });
}

export default function BabyView({ appearance }) {
  // 描画ループから常に最新の外見を参照できるよう ref に持つ
  const world = useRef({ appearance, dirty: true, raf: 0, alive: true });
  world.current.appearance = appearance;

  useEffect(() => {
    world.current.dirty = true;
  }, [appearance]);

  useEffect(() => {
    const w = world.current;
    w.alive = true;
    return () => {
      w.alive = false;
      if (w.raf) cancelAnimationFrame(w.raf);
    };
  }, []);

  const onContextCreate = (gl) => {
    hardenGl(gl);
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;

    // GLViewには<canvas>が無いので、three.jsが要求する最低限のダミーを渡す
    const renderer = new THREE.WebGLRenderer({
      context: gl,
      canvas: {
        width,
        height,
        style: {},
        clientWidth: width,
        clientHeight: height,
        addEventListener: () => {},
        removeEventListener: () => {},
        getContext: () => gl,
      },
    });
    renderer.debug.checkShaderErrors = false;
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);

    const scene = new THREE.Scene();
    // アプリ背景よりわずかに明るい紫。描画が画面に届いているかの目印にもなる
    scene.background = new THREE.Color('#1e1830');
    scene.fog = new THREE.Fog('#1e1830', 6, 12);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.3, 4.2);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(3, 5, 4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x9a86c8, 0.4);
    fill.position.set(-3, 2, -2);
    scene.add(fill);
    const front = new THREE.PointLight(0xffd9e5, 0.5);
    front.position.set(0, 1, 3);
    scene.add(front);

    console.log('[baby3d] 3D描画コンテキストの準備ができました');

    const w = world.current;
    const t0 = Date.now();
    let baby = null;
    let bornAt = 0;
    let frames = 0;

    const frame = () => {
      if (!w.alive) return;
      w.raf = requestAnimationFrame(frame);
      const t = (Date.now() - t0) / 1000;

      // 外見が変わっていたら赤ちゃんを生え変わらせる
      if (w.dirty) {
        w.dirty = false;
        if (baby) {
          scene.remove(baby);
          disposeBaby(baby);
        }
        baby = buildBaby(w.appearance);
        baby.position.set(0, -1.02, 0);
        scene.add(baby);
        bornAt = t;
        let meshCount = 0;
        baby.traverse((o) => { if (o.isMesh) meshCount += 1; });
        console.log(`[baby3d] あかちゃんのモデルを生成しました (メッシュ数: ${meshCount})`);
      }

      if (baby) {
        // 出現アニメーション(ぽよんと弾む)
        const dt = t - bornAt;
        const pop = Math.min(1, dt / 0.9);
        const overshoot = 1 + Math.sin(Math.min(dt, 1.4) * 7) * 0.06 * Math.max(0, 1 - dt / 1.4);
        baby.scale.setScalar((1 - Math.pow(1 - pop, 3)) * overshoot);
        // ゆらゆら首振り・浮遊
        baby.rotation.y = Math.sin(t * 0.32) * 0.45;
        baby.position.y = -1.02 + Math.sin(t * 1.1) * 0.03;
        animateParts(baby, t);
      }

      renderer.render(scene, camera);
      gl.endFrameEXP();

      frames += 1;
      if (frames === 1) {
        console.log('[baby3d] 1フレーム目を画面に送りました');
      } else if (frames === 60) {
        console.log(`[baby3d] 60フレーム描画ずみ (draw calls: ${renderer.info.render.calls})`);
      }
    };
    frame();
  };

  return <GLView style={{ flex: 1 }} onContextCreate={onContextCreate} />;
}

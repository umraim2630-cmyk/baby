// 3D赤ちゃんの表示。ゆっくり回転しながら浮遊し、
// 姿が変わるときはぽんっと生え変わる。

import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber/native';
import { buildBaby, disposeBaby } from './buildBaby';

function BabyModel({ appearance }) {
  const ref = useRef();
  const bornAt = useRef(null);

  const appearKey = JSON.stringify(appearance);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const baby = useMemo(() => buildBaby(appearance), [appearKey]);

  useEffect(() => {
    bornAt.current = null;
    // 動作診断: 3Dモデルが組み上がったことをMetroのログに出す
    let meshCount = 0;
    baby.traverse((o) => { if (o.isMesh) meshCount += 1; });
    console.log(`[baby3d] あかちゃんのモデルを生成しました (メッシュ数: ${meshCount})`);
    return () => disposeBaby(baby);
  }, [baby]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (bornAt.current === null) bornAt.current = t;
    const dt = t - bornAt.current;

    if (ref.current) {
      // 出現アニメーション(ぽよんと弾む)
      const pop = Math.min(1, dt / 0.9);
      const overshoot = 1 + Math.sin(Math.min(dt, 1.4) * 7) * 0.06 * Math.max(0, 1 - dt / 1.4);
      const ease = (1 - Math.pow(1 - pop, 3)) * overshoot;
      ref.current.scale.setScalar(ease);
      // ゆらゆら首振り・浮遊
      ref.current.rotation.y = Math.sin(t * 0.32) * 0.45;
      ref.current.position.y = -1.02 + Math.sin(t * 1.1) * 0.03;
    }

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
  });

  return <primitive ref={ref} object={baby} position={[0, -1.02, 0]} />;
}

// Expo(expo-gl)は、本来空文字を返すべき箇所で undefined を返すことがある。
// three.js はその戻り値に .trim() を呼ぶため、そのままだと描画時に落ちる。
// GLコンテキストのメソッドをラップして、undefined/null を空文字に正規化する。
function hardenGl(renderer) {
  const gl = renderer?.getContext?.();
  if (!gl) return;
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

export default function BabyView({ appearance }) {
  return (
    <Canvas
      style={{ flex: 1 }}
      camera={{ position: [0, 0.3, 4.2], fov: 42 }}
      gl={{ antialias: true }}
      onCreated={({ gl, camera }) => {
        // three.js のシェーダーエラーチェックは info-log を読んで .trim() する。
        // expo-gl はそこで undefined を返すため、チェック自体を無効化して回避する
        // (描画には影響しない)。あわせてGLコンテキストにもガードを掛ける。
        if (gl.debug) gl.debug.checkShaderErrors = false;
        hardenGl(gl);
        camera.lookAt(0, 0, 0);
        console.log('[baby3d] 3D描画コンテキストの準備ができました');
      }}
    >
      <color attach="background" args={['#17131f']} />
      <fog attach="fog" args={['#17131f', 6, 12]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 5, 4]} intensity={1.35} />
      <directionalLight position={[-3, 2, -2]} intensity={0.4} color="#9a86c8" />
      <pointLight position={[0, 1, 3]} intensity={0.5} color="#ffd9e5" />
      <BabyModel appearance={appearance} />
    </Canvas>
  );
}

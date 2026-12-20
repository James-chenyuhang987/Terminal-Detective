/* eslint-disable react/no-unknown-property -- React Three Fiber uses Three.js JSX attributes. */
import React, { Suspense, useEffect, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createAvatarAnimation, updateAvatarAnimation } from '@/game/theaterMotion.js';
import { fieldMaterial } from '@/game/theaterMaterials.js';
import { usePresentationMotion } from '@/components/ui/usePresentationMotion';

const MODEL_URL = `${import.meta.env.BASE_URL}assets/theater/detective.glb`;

function DetectiveMesh() {
  const { motionEnabled } = usePresentationMotion();
  const gltf = useGLTF(MODEL_URL);
  const model = useMemo(() => {
    const clone = cloneSkeleton(gltf.scene);
    clone.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      node.castShadow = true;
      node.receiveShadow = true;
      const source = Array.isArray(node.material) ? node.material : [node.material];
      const styled = source.map(material => {
        const copy = fieldMaterial(material, '', true);
        copy.color?.multiplyScalar(1.18);
        copy.roughness = Math.min(1, (copy.roughness ?? .62) + .08);
        copy.metalness = Math.max(0, (copy.metalness ?? .12) - .06);
        if ('emissive' in copy && copy.emissive?.set) {
          copy.emissive.set('#332b27');
          copy.emissiveIntensity = .2;
        }
        return copy;
      });
      node.material = Array.isArray(node.material) ? styled : styled[0];
    });
    return clone;
  }, [gltf.scene]);
  const animation = useMemo(() => createAvatarAnimation(new THREE.AnimationMixer(model), gltf.animations), [gltf.animations, model]);

  useEffect(() => {
    animation.actions.Idle?.setEffectiveWeight(1).play();
    return () => {
      animation.mixer.stopAllAction();
      model.traverse(node => {
        if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose();
        if (node instanceof THREE.Mesh) {
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          materials.forEach(material => material.dispose());
        }
      });
    };
  }, [animation]);

  useFrame(({ clock }, delta) => {
    updateAvatarAnimation(animation, delta, { talking: true, reducedMotion: !motionEnabled });
    model.rotation.y = Math.sin(clock.elapsedTime * .18) * .045;
    model.position.y = -1.55 + Math.sin(clock.elapsedTime * .62) * .012;
  });

  return <primitive object={model} position={[0, -1.55, 0]} rotation={[0, .45, 0]} scale={1} dispose={null} />;
}

export default function LandingDetectiveModel() {
  return (
    <Canvas
      className="td-cinematic-character-canvas"
      frameloop="always"
      dpr={[1, 1.35]}
      camera={{ position: [0, .62, 4.7], fov: 31, near: .1, far: 20 }}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      shadows
      aria-hidden="true"
    >
      <ambientLight intensity={1.25} color="#b9c9cc" />
      <hemisphereLight intensity={1.15} color="#9bb5bf" groundColor="#0a0d12" />
      <spotLight position={[1.7, 3.5, 2.7]} angle={.48} penumbra={.75} intensity={3.6} color="#f6c77d" castShadow />
      <directionalLight position={[-1.2, 2.4, 4.5]} intensity={2.8} color="#d9e6e8" />
      <pointLight position={[-1.8, 1.2, 1.1]} intensity={1.25} color="#8fb4c1" />
      <Suspense fallback={null}><DetectiveMesh /></Suspense>
    </Canvas>
  );
}

useGLTF.preload(MODEL_URL);


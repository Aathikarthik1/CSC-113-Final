import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

const loader = new FBXLoader();

export async function loadCharacter({ modelUrl, clips, position, rotationY }) {
  const model = await loader.loadAsync(modelUrl);

  model.scale.setScalar(0.01);          // Mixamo exports in centimeters
  model.position.set(...position);
  model.rotation.y = rotationY;
  model.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};

  for (const [name, url] of Object.entries(clips)) {
    const fbx = await loader.loadAsync(url);
    const clip = fbx.animations[0];
    clip.name = name;
    actions[name] = mixer.clipAction(clip);
  }

  let current = null;
  function play(name, fade = 0.3) {
    const next = actions[name];
    if (!next || next === current) return;
    next.reset().fadeIn(fade).play();
    if (current) current.fadeOut(fade);
    current = next;
  }

  return { model, mixer, play };
}
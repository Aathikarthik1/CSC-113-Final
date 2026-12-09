import * as THREE from 'three';
import { createStage } from './three/renderer.js';
import { loadCharacter } from './three/character.js';
import { bus } from './bus.js';
import { createBubble } from './three/bubble.js';
import { setupInputBar } from './ui/inputbar.js';

async function boot() {
  const stage = createStage(document.getElementById('stage'));
  const clock = new THREE.Clock();
  stage.renderer.render(stage.scene, stage.camera);

  const clips = {
    idle: '/animations/idle.fbx',
    talk: '/animations/talk.fbx',
  };

  // Mixamo characters face +Z by default. We turn each toward the other,
  // angled slightly toward the camera.
  const npc = await loadCharacter({
    modelUrl: '/models/npc.fbx',
    clips,
    position: [1.2, 0, 0],
    rotationY: -(Math.PI / 2 - 0.35),
  });
  const user = await loadCharacter({
    modelUrl: '/models/user.fbx',
    clips,
    position: [-1.2, 0, 0],
    rotationY: Math.PI / 2 - 0.35,
  });

  stage.scene.add(npc.model, user.model);
  const npcBubble = createBubble(npc.model);
  const userBubble = createBubble(user.model);
  setupInputBar();
  
  bus.on('user:text', (text) => {
    userBubble.show(text);
    userBubble.hideAfter(4000);
  });

window.npcBubble = npcBubble; // for testing from the Console
  npc.play('idle');
  user.play('idle');

  stage.renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    npc.mixer.update(dt);
    user.mixer.update(dt);
    stage.renderer.render(stage.scene, stage.camera);
    stage.labelRenderer.render(stage.scene, stage.camera);
  });

  // Console access for testing
  window.npc = npc;
  window.user = user;
}

boot();
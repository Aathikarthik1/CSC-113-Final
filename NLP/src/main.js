import * as THREE from 'three';
import { createStage } from './three/renderer.js';
import { loadCharacter } from './three/character.js';
import { bus } from './bus.js';
import { createBubble } from './three/bubble.js';
import { setupInputBar } from './ui/inputbar.js';
import { setupChat } from './ai/chat.js';
import { loadModel } from './ai/llm.js';
import { setupSpeech } from './ai/speech.js';
import { loadTTS } from './ai/tts.js';
import { getLevel } from './ai/audio.js';
import { createLipSync } from './three/lipsync.js';
import { setupMic } from './ai/mic.js';
import { loadSTT } from './ai/stt.js';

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
  const npcLipSync = createLipSync(npc.model);
  const userBubble = createBubble(user.model);
  setupInputBar();
  
  bus.on('user:text', (text) => {
    userBubble.show(text);
    userBubble.hideAfter(4000);
    user.play('talk');
    setTimeout(() => user.play('idle'), Math.max(1500, text.length * 55));
  });

window.npcBubble = npcBubble; // for testing from the Console
  npc.play('idle');
  user.play('idle');

  setupChat();

  const input = document.getElementById('textInput');
  input.disabled = true;
  input.placeholder = 'NPC is waking up...';
  
  bus.on('llm:progress', (p) => {
    if (p.status === 'progress') {
      input.placeholder = `Downloading NPC brain... ${Math.round(p.progress)}%`;
    }
  });
  
  bus.on('llm:ready', () => {
    input.disabled = false;
    input.placeholder = 'Say something...';
    input.focus();
    loadTTS();
  });
  
  bus.on('llm:error', (msg) => {
    console.error('LLM error:', msg);
    input.placeholder = 'AI error (see Console)';
  });

  setupSpeech();
  setupMic();
  bus.on('tts:ready', () => loadSTT());

  bus.on('npc:start', () => {
    input.disabled = true;
    npcBubble.show('...');
  });
  
  bus.on('npc:speaking-start', () => {
    npcBubble.show('');
    npc.play('talk');
  });
  
  bus.on('npc:line', (text) => {
    npcBubble.append(text + ' ');
  });
  
  bus.on('npc:speaking-end', () => {
    npc.play('idle');
    npcBubble.hideAfter(3000);
    input.disabled = false;
    input.focus();
  });
  
  bus.on('llm:error', () => {
    input.disabled = false;
  });
  
  bus.on('tts:error', (msg) => console.error('TTS error:', msg));
  
  loadModel();

  stage.renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    npc.mixer.update(dt);
    user.mixer.update(dt);
    npcLipSync.update(getLevel());
    stage.renderer.render(stage.scene, stage.camera);
    stage.labelRenderer.render(stage.scene, stage.camera);
  });

  // Console access for testing
  window.npc = npc;
  window.user = user;
}

boot();
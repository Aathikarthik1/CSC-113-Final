
import * as THREE from 'three';
import { createStage } from './three/renderer.js';
import { loadCharacter } from './three/character.js';
import { createBubble } from './three/bubble.js';
import { createLipSync } from './three/lipsync.js';
import { bus } from './bus.js';
import { getState, setupState } from './state.js';
import { setupInputBar } from './ui/inputbar.js';
import { setupChat } from './ai/chat.js';
import { setupSpeech } from './ai/speech.js';
import { setupMic } from './ai/mic.js';
import { loadModel } from './ai/llm.js';
import { loadTTS } from './ai/tts.js';
import { loadSTT } from './ai/stt.js';
import { getLevel } from './ai/audio.js';

const HINTS = {
  idle: 'Say something...',
  listening: 'Listening...',
  transcribing: 'Transcribing...',
  thinking: 'Thinking... (you can interrupt)',
  speaking: 'Speaking... (you can interrupt)',
};

async function boot() {
  const BASE = import.meta.env.BASE_URL;
  const stage = createStage(document.getElementById('stage'));
  const clock = new THREE.Clock();

  let npc = null;
  let user = null;
  let npcLip = null;

  // Start rendering immediately
  stage.renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();

    if (npc) npc.mixer.update(dt);
    if (user) user.mixer.update(dt);
    if (npcLip) npcLip.update(getLevel());

    stage.renderer.render(stage.scene, stage.camera);
    stage.labelRenderer.render(stage.scene, stage.camera);
  });

  const clips = {
    idle: `${BASE}animations/idle.fbx`,
    talk: `${BASE}animations/talk.fbx`,
  };

  npc = await loadCharacter({
    modelUrl: `${BASE}models/npc.fbx`,
    clips,
    position: [1.2, 0, 0],
    rotationY: -(Math.PI / 2 - 0.35),
  });

  user = await loadCharacter({
    modelUrl: `${BASE}models/user.fbx`,
    clips,
    position: [-1.2, 0, 0],
    rotationY: Math.PI / 2 - 0.35,
  });

  stage.scene.add(npc.model, user.model);
  npc.play('idle');
  user.play('idle');

  const npcBubble = createBubble(npc.model);
  const userBubble = createBubble(user.model);
  npcLip = createLipSync(npc.model);

  // Console access for testing
  window.npc = npc;
  window.user = user;
  window.npcBubble = npcBubble;

  const input = document.getElementById('textInput');
  input.disabled = true;
  input.placeholder = 'NPC is waking up...';

  setupInputBar();
  setupChat();
  setupSpeech();
  setupMic();
  setupState();

  // ---- The UI follows the state ----
  bus.on('state:change', ({ state, prev }) => {
    input.disabled = state === 'loading';
    if (HINTS[state]) input.placeholder = HINTS[state];

    if (state === 'listening') {
      user.play('talk');
      userBubble.show('🎤 ...');
    }
    if (prev === 'listening') user.play('idle');
    if ((prev === 'listening' || prev === 'transcribing') && state === 'idle') {
      userBubble.hide();
    }

    if (state === 'thinking') npcBubble.show('...');
    if (state !== 'speaking') npc.play('idle');
    if (state === 'idle' && (prev === 'speaking' || prev === 'thinking')) {
      npcBubble.hideAfter(3000);
    }
    if (state === 'idle' && prev !== 'listening' && prev !== 'transcribing') {
      input.focus();
    }
  });

  // ---- What the user says ----
  bus.on('user:text', (text) => {
    userBubble.show(text);
    userBubble.hideAfter(4000);
    user.play('talk');
    setTimeout(() => {
      if (getState() !== 'listening') user.play('idle');
    }, Math.max(1500, text.length * 55));
  });

  // ---- What the NPC says ----
  bus.on('npc:speaking-start', () => {
    npcBubble.show('');
    npc.play('talk');
  });
  bus.on('npc:line', (text) => npcBubble.append(text + ' '));
  bus.on('interrupt', () => {
    npcBubble.hide();
    npc.play('idle');
  });

  // ---- Errors always lead back to idle ----
  bus.on('llm:error', (msg) => {
    console.error('LLM error:', msg);
    if (getState() === 'loading') {
      input.placeholder = 'AI failed to load (see Console)';
    } else {
      bus.emit('interrupt');
      npcBubble.show('(The NPC lost their train of thought.)');
      npcBubble.hideAfter(4000);
    }
  });

  bus.on('state:timeout', () => {
    bus.emit('interrupt');
    npcBubble.show('(No response. Try again.)');
    npcBubble.hideAfter(4000);
  });

  bus.on('tts:error', (msg) => console.error('TTS error:', msg));

  // ---- Model loading progress ----
  bus.on('llm:progress', (p) => {
    if (getState() === 'loading' && p.status === 'progress') {
      input.placeholder = `Downloading NPC brain... ${Math.round(p.progress)}%`;
    }
  });

  // Load the models one after another to avoid a memory spike
  bus.on('llm:ready', () => loadTTS());
  bus.on('tts:ready', () => loadSTT());
  loadModel();
}

boot();

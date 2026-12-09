import { bus } from '../bus.js';
import { mara } from './persona.js';
import { synthesize, cancelTTS } from './tts.js';
import { playSamples, stopAudio } from './audio.js';

let ttsReady = false;
let epoch = 0;        // increases on every interrupt; old work is ignored
let active = false;   // an NPC reply is in progress
let llmDone = true;
let started = false;
let playing = false;
let pending = 0;      // sentences sent to the voice, not yet returned
let queue = [];

function checkEnd() {
  if (active && llmDone && pending === 0 && queue.length === 0 && !playing) {
    active = false;
    started = false;
    bus.emit('npc:speaking-end');
  }
}

function playNext() {
  if (playing || queue.length === 0) return;
  playing = true;
  const clip = queue.shift();
  const myEpoch = epoch;

  if (!started) {
    started = true;
    bus.emit('npc:speaking-start');
  }
  bus.emit('npc:line', clip.text);

  const done = () => {
    if (myEpoch !== epoch) return; // interrupted meanwhile
    playing = false;
    if (queue.length) playNext();
    else checkEnd();
  };

  if (clip.samples) playSamples(clip.samples, clip.rate, done);
  else setTimeout(done, Math.max(800, clip.text.length * 55)); // text-only fallback
}

export function setupSpeech() {
  bus.on('tts:ready', () => { ttsReady = true; });

  bus.on('npc:start', () => {
    active = true;
    llmDone = false;
    started = false;
  });

  bus.on('npc:sentence', (text) => {
    if (!active) return;
    if (ttsReady) {
      pending++;
      synthesize(text, mara.voice, epoch);
    } else {
      queue.push({ text, samples: null });
      playNext();
    }
  });

  bus.on('tts:audio', (clip) => {
    if (!active || clip.epoch !== epoch) return;
    pending--;
    queue.push(clip);
    playNext();
  });

  bus.on('npc:reply-complete', () => {
    llmDone = true;
    checkEnd();
  });

  bus.on('interrupt', () => {
    epoch++;
    cancelTTS(epoch);
    stopAudio();
    queue = [];
    pending = 0;
    playing = false;
    started = false;
    active = false;
    llmDone = true;
  });
}
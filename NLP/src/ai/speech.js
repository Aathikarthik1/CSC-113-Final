import { bus } from '../bus.js';
import { mara } from './persona.js';
import { synthesize } from './tts.js';
import { playSamples } from './audio.js';

let ttsReady = false;
let pending = 0;        // sentences sent to the voice worker, not yet returned
const queue = [];       // clips waiting to play
let playing = false;
let llmDone = true;
let started = false;

function checkEnd() {
  if (llmDone && pending === 0 && queue.length === 0 && !playing && started) {
    started = false;
    bus.emit('npc:speaking-end');
  }
}

function playNext() {
  if (playing || queue.length === 0) return;
  playing = true;
  const clip = queue.shift();

  if (!started) {
    started = true;
    bus.emit('npc:speaking-start');
  }
  bus.emit('npc:line', clip.text);

  const done = () => {
    playing = false;
    if (queue.length) playNext();
    else checkEnd();
  };

  if (clip.samples) {
    playSamples(clip.samples, clip.rate, done);
  } else {
    setTimeout(done, Math.max(800, clip.text.length * 55)); // text-only fallback
  }
}

export function setupSpeech() {
  bus.on('tts:ready', () => { ttsReady = true; });

  bus.on('npc:start', () => {
    llmDone = false;
    started = false;
  });

  bus.on('npc:sentence', (text) => {
    if (ttsReady) {
      pending++;
      synthesize(text, mara.voice);
    } else {
      queue.push({ text, samples: null });
      playNext();
    }
  });

  bus.on('tts:audio', (clip) => {
    pending--;
    queue.push(clip);
    playNext();
  });

  bus.on('llm:done', () => {
    llmDone = true;
    checkEnd();
  });

  bus.on('llm:error', () => {
    llmDone = true;
    checkEnd();
  });
}
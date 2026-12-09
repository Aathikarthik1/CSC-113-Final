import { bus } from '../bus.js';
import { getState } from '../state.js';
import { transcribe } from './stt.js';
import { unlockAudio } from './audio.js';
import { interruptIfActive } from './chat.js';

let recorder = null;
let stream = null;
let chunks = [];
let startedAt = 0;
let sttReady = false;
let holding = false;
let starting = false;

const btn = () => document.getElementById('micBtn');
const input = () => document.getElementById('textInput');

function refresh() {
  const s = getState();
  btn().disabled = !sttReady || s === 'loading' || s === 'transcribing';
  btn().title = !sttReady ? 'Voice input is loading...' : 'Hold to talk';
  btn().textContent = s === 'listening' ? '🔴' : s === 'transcribing' ? '⏳' : '🎤';
}

async function toMono16k(blob) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  await ctx.close();
  return decoded.getChannelData(0).slice();
}

async function start() {
  if (recorder || starting || btn().disabled) return;
  starting = true;
  holding = true;
  unlockAudio();

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch {
    starting = false;
    holding = false;
    input().placeholder = 'Microphone blocked. Allow it in the address bar.';
    return;
  }
  starting = false;

  if (!holding) { // released before the mic was ready
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
    return;
  }

  chunks = [];
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (e) => chunks.push(e.data);
  recorder.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop());
    const heldMs = performance.now() - startedAt;
    recorder = null;

    if (heldMs < 400 || chunks.length === 0) {
      bus.emit('mic:cancel');
      return;
    }
    bus.emit('mic:stop');
    try {
      transcribe(await toMono16k(new Blob(chunks)));
    } catch (err) {
      console.error('Audio decode error:', err);
      bus.emit('mic:cancel');
    }
  };

  interruptIfActive();   // pressing the mic cuts the NPC off
  recorder.start();
  startedAt = performance.now();
  bus.emit('mic:start');
}

function stop() {
  holding = false;
  if (recorder && recorder.state === 'recording') recorder.stop();
}

export function setupMic() {
  const b = btn();
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); start(); });
  b.addEventListener('pointerup', stop);
  b.addEventListener('pointerleave', stop);
  b.addEventListener('pointercancel', stop);
  refresh();

  bus.on('stt:ready', () => { sttReady = true; refresh(); });
  bus.on('state:change', refresh);

  bus.on('stt:text', (raw) => {
    // Whisper prints tags like [BLANK_AUDIO] or (music) for silence and noise
    const text = raw.replace(/\[.*?\]|\(.*?\)/g, '').trim();
    if (text) bus.emit('user:text', text);
    else bus.emit('mic:cancel');
  });

  bus.on('stt:error', (msg) => {
    console.error('STT error:', msg);
    bus.emit('mic:cancel');
  });
}
import { bus } from '../bus.js';
import { transcribe } from './stt.js';
import { unlockAudio } from './audio.js';

let recorder = null;
let stream = null;
let chunks = [];
let startedAt = 0;
let sttReady = false;
let locked = false; // true while the NPC is thinking or speaking

const btn = () => document.getElementById('micBtn');
const input = () => document.getElementById('textInput');

function refresh() {
  const b = btn();
  b.disabled = !sttReady || locked;
  b.title = !sttReady ? 'Voice input is loading...' : 'Hold to talk';
}

async function toMono16k(blob) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  await ctx.close();
  return decoded.getChannelData(0).slice(); // Float32Array, 16 kHz mono
}

async function start() {
  if (recorder || btn().disabled) return;
  unlockAudio();
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch {
    input().placeholder = 'Microphone blocked. Allow it in the address bar.';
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
      btn().textContent = '🎤';
      input().placeholder = 'Hold the mic button and speak';
      return;
    }
    btn().textContent = '⏳';
    input().placeholder = 'Transcribing...';
    try {
      transcribe(await toMono16k(new Blob(chunks)));
    } catch (err) {
      console.error('Audio decode error:', err);
      btn().textContent = '🎤';
      input().placeholder = 'Could not read the recording. Try again.';
    }
  };
  recorder.start();
  startedAt = performance.now();
  btn().textContent = '🔴';
  input().placeholder = 'Listening...';
}

function stop() {
  if (recorder && recorder.state === 'recording') recorder.stop();
}

export function setupMic() {
  const b = btn();
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); start(); });
  b.addEventListener('pointerup', stop);
  b.addEventListener('pointerleave', stop);
  refresh();

  bus.on('stt:ready', () => { sttReady = true; refresh(); });

  bus.on('stt:text', (raw) => {
    btn().textContent = '🎤';
    input().placeholder = 'Say something...';
    // Whisper prints tags like [BLANK_AUDIO] or (music) for silence and noise
    const text = raw.replace(/\[.*?\]|\(.*?\)/g, '').trim();
    if (text) bus.emit('user:text', text);
  });

  bus.on('stt:error', (msg) => {
    console.error('STT error:', msg);
    btn().textContent = '🎤';
    input().placeholder = 'Speech recognition error (see Console)';
  });

  bus.on('npc:start', () => { locked = true; refresh(); });
  bus.on('npc:speaking-end', () => { locked = false; refresh(); });
  bus.on('llm:error', () => { locked = false; refresh(); });
}
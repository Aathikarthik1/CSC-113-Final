import { bus } from '../bus.js';
import { TTS } from './config.js';

const worker = new Worker(new URL('./tts.worker.js', import.meta.url), {
  type: 'module',
});

worker.onmessage = ({ data }) => {
  if (data.type === 'progress') bus.emit('tts:progress', data.p);
  if (data.type === 'ready') bus.emit('tts:ready');
  if (data.type === 'audio') bus.emit('tts:audio', data);
  if (data.type === 'error') bus.emit('tts:error', data.message);
};

export function loadTTS() {
  worker.postMessage({ type: 'load', cfg: TTS });
}

export function synthesize(text, voice, epoch) {
  worker.postMessage({ type: 'speak', text, voice, epoch });
}

export function cancelTTS(epoch) {
  worker.postMessage({ type: 'epoch', epoch });
}
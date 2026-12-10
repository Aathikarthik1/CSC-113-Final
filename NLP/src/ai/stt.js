import { bus } from '../bus.js';
import { STT } from './config.js';

const worker = new Worker(new URL('./stt.worker.js', import.meta.url), {
  type: 'module',
});

worker.onmessage = ({ data }) => {
  if (data.type === 'progress') bus.emit('stt:progress', data.p);
  if (data.type === 'ready') bus.emit('stt:ready');
  if (data.type === 'text') bus.emit('stt:text', data.text);
  if (data.type === 'error') bus.emit('stt:error', data.message);
};

export function loadSTT() {
  worker.postMessage({ type: 'load', cfg: STT });
}

export function transcribe(audio) {
  worker.postMessage({ type: 'transcribe', audio }, [audio.buffer]);
}
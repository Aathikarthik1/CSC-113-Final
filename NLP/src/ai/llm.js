import { bus } from '../bus.js';
import { MODEL } from './config.js';

const worker = new Worker(new URL('./llm.worker.js', import.meta.url), {
  type: 'module',
});

worker.onmessage = ({ data }) => {
  if (data.type === 'progress') bus.emit('llm:progress', data.p);
  if (data.type === 'ready') bus.emit('llm:ready');
  if (data.type === 'token') bus.emit('llm:token', data.t);
  if (data.type === 'done') bus.emit('llm:done');
  if (data.type === 'error') bus.emit('llm:error', data.message);
};

export function loadModel() {
  worker.postMessage({ type: 'load', model: MODEL });
}

export function generate(messages) {
  worker.postMessage({ type: 'generate', messages });
}
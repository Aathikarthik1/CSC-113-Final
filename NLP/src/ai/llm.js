import { bus } from '../bus.js';
import { MODEL } from './config.js';

const worker = new Worker(new URL('./llm.worker.js', import.meta.url), {
  type: 'module',
});

let currentId = 0;

worker.onmessage = ({ data }) => {
  if (data.type === 'progress') return bus.emit('llm:progress', data.p);
  if (data.type === 'ready') return bus.emit('llm:ready');
  if (data.type === 'error') return bus.emit('llm:error', data.message);

  if (data.id !== currentId) return; // leftovers from an interrupted reply
  if (data.type === 'token') bus.emit('llm:token', data.t);
  if (data.type === 'done') bus.emit('llm:done');
};

export function loadModel() {
  worker.postMessage({ type: 'load', model: MODEL });
}

export function generate(messages) {
  currentId++;
  worker.postMessage({ type: 'generate', id: currentId, messages });
}

bus.on('interrupt', () => {
  currentId++;
  worker.postMessage({ type: 'interrupt' });
});
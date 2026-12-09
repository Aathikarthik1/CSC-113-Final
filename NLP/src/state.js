import { bus } from './bus.js';

let state = 'loading';
let timer = null;

export function getState() {
  return state;
}

function setState(next) {
  if (next === state) return;
  const prev = state;
  state = next;
  console.log(`state: ${prev} -> ${next}`);

  // Watchdog: if we wait too long, something is stuck.
  clearTimeout(timer);
  if (next === 'thinking' || next === 'transcribing') {
    timer = setTimeout(() => {
      if (state === next) bus.emit('state:timeout', next);
    }, 60000);
  }

  bus.emit('state:change', { state: next, prev });
}

export function setupState() {
  bus.on('llm:ready', () => { if (state === 'loading') setState('idle'); });
  bus.on('mic:start', () => setState('listening'));
  bus.on('mic:stop', () => { if (state === 'listening') setState('transcribing'); });
  bus.on('mic:cancel', () => {
    if (state === 'listening' || state === 'transcribing') setState('idle');
  });
  bus.on('npc:start', () => setState('thinking'));
  bus.on('npc:speaking-start', () => setState('speaking'));
  bus.on('npc:speaking-end', () => setState('idle'));
  bus.on('interrupt', () => { if (state !== 'loading') setState('idle'); });
  bus.on('llm:error', () => { if (state !== 'loading') setState('idle'); });
}
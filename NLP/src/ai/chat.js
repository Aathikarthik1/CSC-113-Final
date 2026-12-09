import { bus } from '../bus.js';
import { getState } from '../state.js';
import { generate } from './llm.js';
import { mara } from './persona.js';

const MAX_HISTORY = 8;
const history = [];
let reply = '';
let buffer = '';
let busy = false; // the model is still generating

function flushSentences(final = false) {
  const re = /^([\s\S]*?[.!?…]+["')\]]*)\s+/;
  let m;
  while ((m = re.exec(buffer))) {
    const s = m[1].trim();
    if (s) bus.emit('npc:sentence', s);
    buffer = buffer.slice(m[0].length);
  }
  if (final && buffer.trim()) {
    bus.emit('npc:sentence', buffer.trim());
    buffer = '';
  }
}

// Cuts the NPC off if it is thinking or speaking. Safe to call anytime.
export function interruptIfActive() {
  const s = getState();
  if (s !== 'thinking' && s !== 'speaking') return;

  if (busy) {
    const partial = reply.trim();
    if (partial) history.push({ role: 'assistant', content: partial });
    busy = false;
  }
  reply = '';
  buffer = '';
  bus.emit('interrupt');
}

export function setupChat() {
  bus.on('user:text', (text) => {
    if (getState() === 'loading') return;
    interruptIfActive();

    busy = true;
    reply = '';
    buffer = '';
    history.push({ role: 'user', content: text });

    const messages = [
      { role: 'system', content: mara.system },
      ...mara.fewShot,
      ...history.slice(-MAX_HISTORY),
    ];

    bus.emit('npc:start');
    generate(messages);
  });

  bus.on('llm:token', (t) => {
    reply += t;
    buffer += t;
    flushSentences();
  });

  bus.on('llm:done', () => {
    flushSentences(true);
    if (reply.trim()) history.push({ role: 'assistant', content: reply.trim() });
    busy = false;
    bus.emit('npc:reply-complete');
  });

  bus.on('llm:error', () => {
    busy = false;
  });
}
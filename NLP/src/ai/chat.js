import { bus } from '../bus.js';
import { generate } from './llm.js';
import { mara } from './persona.js';

const MAX_HISTORY = 8;
const history = [];
let reply = '';
let buffer = '';
let busy = false;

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

export function setupChat() {
  bus.on('user:text', (text) => {
    if (busy) return;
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
    history.push({ role: 'assistant', content: reply.trim() });
    busy = false;
  });

  bus.on('llm:error', () => {
    busy = false;
  });
}
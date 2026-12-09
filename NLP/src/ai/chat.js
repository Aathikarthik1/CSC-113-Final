import { bus } from '../bus.js';
import { generate } from './llm.js';
import { mara } from './persona.js';

const MAX_HISTORY = 8;
const history = [];
let reply = '';
let busy = false;

export function setupChat() {
  bus.on('user:text', (text) => {
    if (busy) return;
    busy = true;
    reply = '';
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
    bus.emit('npc:token', t);
  });

  bus.on('llm:done', () => {
    const text = reply.trim();
    history.push({ role: 'assistant', content: text });
    busy = false;
    bus.emit('npc:reply-complete', text);
  });

  bus.on('llm:error', () => {
    busy = false;
  });
}
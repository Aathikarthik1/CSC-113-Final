import { bus } from '../bus.js';
import { unlockAudio } from '../ai/audio.js';

export function setupInputBar() {
  const form = document.getElementById('inputBar');
  const input = document.getElementById('textInput');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    unlockAudio();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    bus.emit('user:text', text);
  });
}
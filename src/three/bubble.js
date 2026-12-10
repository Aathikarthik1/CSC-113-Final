import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

export function createBubble(parent, { y = 205 } = {}) {
  const el = document.createElement('div');
  el.className = 'bubble';

  const label = new CSS2DObject(el);
  label.position.set(0, y, 0); // parent is scaled 0.01, so 205 ≈ 2 meters up
  parent.add(label);

  let hideTimer;

  return {
    show(text) {
      clearTimeout(hideTimer);
      el.textContent = text;
      el.classList.add('visible');
    },
    append(text) {
      clearTimeout(hideTimer);
      el.textContent += text;
      el.classList.add('visible');
    },
    hide() {
      el.classList.remove('visible');
    },
    hideAfter(ms) {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => el.classList.remove('visible'), ms);
    },
  };
}
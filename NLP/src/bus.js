const listeners = {};

export const bus = {
  on(event, fn) {
    (listeners[event] ??= []).push(fn);
  },
  emit(event, data) {
    (listeners[event] || []).forEach((fn) => fn(data));
  },
};
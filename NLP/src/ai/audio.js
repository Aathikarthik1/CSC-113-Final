let ctx = null;
let analyser = null;
let data = null;
let level = 0;
let current = null;

function ensure() {
  if (ctx) return;
  ctx = new AudioContext();
  analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.connect(ctx.destination);
  data = new Uint8Array(analyser.fftSize);
}

// Browsers only allow audio after a user gesture.
export function unlockAudio() {
  ensure();
  if (ctx.state === 'suspended') ctx.resume();
}

export function playSamples(samples, rate, onEnd) {
  ensure();
  const buffer = ctx.createBuffer(1, samples.length, rate);
  buffer.copyToChannel(samples, 0);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(analyser);
  src.onended = () => {
    if (current === src) current = null;
    onEnd();
  };
  current = src;
  src.start();
}

export function stopAudio() {
  if (!current) return;
  current.onended = null;
  try { current.stop(); } catch {}
  current = null;
}

// Returns 0..1 for how loud the audio is right now (smoothed).
export function getLevel() {
  if (!analyser) return 0;
  analyser.getByteTimeDomainData(data);
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    const v = (data[i] - 128) / 128;
    sum += v * v;
  }
  const rms = Math.sqrt(sum / data.length);
  level = level * 0.6 + Math.min(1, rms * 5) * 0.4;
  return level;
}
import { KokoroTTS } from 'kokoro-js';

let tts = null;
let latestEpoch = 0;
let chain = Promise.resolve();

const report = (err) =>
  self.postMessage({ type: 'error', message: String(err?.message || err) });

async function load(cfg) {
  tts = await KokoroTTS.from_pretrained(cfg.id, {
    device: cfg.device,
    dtype: cfg.dtype,
    progress_callback: (p) => self.postMessage({ type: 'progress', p }),
  });
  self.postMessage({ type: 'ready' });
}

function trimSilence(samples, rate) {
    const threshold = 0.01;
    let start = 0;
    let end = samples.length;
    while (start < end && Math.abs(samples[start]) < threshold) start++;
    while (end > start && Math.abs(samples[end - 1]) < threshold) end--;
    const pad = Math.floor(rate * 0.04); // keep 40 ms so words aren't clipped
    start = Math.max(0, start - pad);
    end = Math.min(samples.length, end + pad);
    return samples.slice(start, end);
  }
  
  async function speak({ text, voice, epoch }) {
    if (epoch < latestEpoch) return; // belongs to an interrupted reply
    try {
      const t0 = performance.now();
      const out = await tts.generate(text, { voice, speed: 1.3 });
      const samples = trimSilence(out.audio, out.sampling_rate);
      const ms = Math.round(performance.now() - t0);
      const secs = (samples.length / out.sampling_rate).toFixed(1);
      console.log(`TTS: ${ms} ms to make ${secs} s of audio`);
  
      self.postMessage(
        { type: 'audio', text, epoch, samples, rate: out.sampling_rate },
        [samples.buffer]
      );
    } catch (err) {
      console.error('TTS error:', err);
      self.postMessage({ type: 'audio', text, epoch, samples: null, rate: 24000 });
    }
  }

self.onmessage = ({ data }) => {
  if (data.type === 'epoch') {
    latestEpoch = data.epoch;
    return;
  }
  if (data.type === 'load') chain = chain.then(() => load(data.cfg)).catch(report);
  if (data.type === 'speak') chain = chain.then(() => speak(data)).catch(report);
};
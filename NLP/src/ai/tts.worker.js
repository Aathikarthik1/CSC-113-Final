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

async function speak({ text, voice, epoch }) {
  if (epoch < latestEpoch) return; // belongs to an interrupted reply
  try {
    const out = await tts.generate(text, { voice });
    const samples = out.audio;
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
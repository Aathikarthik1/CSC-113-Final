import { KokoroTTS } from 'kokoro-js';

let tts = null;

async function load(cfg) {
  tts = await KokoroTTS.from_pretrained(cfg.id, {
    device: cfg.device,
    dtype: cfg.dtype,
    progress_callback: (p) => self.postMessage({ type: 'progress', p }),
  });
  self.postMessage({ type: 'ready' });
}

async function speak({ text, voice }) {
  try {
    const out = await tts.generate(text, { voice });
    const samples = out.audio; // Float32Array
    self.postMessage(
      { type: 'audio', text, samples, rate: out.sampling_rate },
      [samples.buffer]
    );
  } catch (err) {
    console.error('TTS error:', err);
    self.postMessage({ type: 'audio', text, samples: null, rate: 24000 });
  }
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') await load(data.cfg);
    if (data.type === 'speak') await speak(data);
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err?.message || err) });
  }
};
import { pipeline } from '@huggingface/transformers';

let transcriber = null;

async function load(cfg) {
  transcriber = await pipeline('automatic-speech-recognition', cfg.id, {
    device: cfg.device,
    dtype: cfg.dtype,
    progress_callback: (p) => self.postMessage({ type: 'progress', p }),
  });
  self.postMessage({ type: 'ready' });
}

async function transcribe(audio) {
  const out = await transcriber(audio);
  self.postMessage({ type: 'text', text: out.text });
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') await load(data.cfg);
    if (data.type === 'transcribe') await transcribe(data.audio);
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err?.message || err) });
  }
};
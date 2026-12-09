import { pipeline, TextStreamer } from '@huggingface/transformers';

let generator = null;

async function load(model) {
  generator = await pipeline('text-generation', model.id, {
    device: model.device,
    dtype: model.dtype,
    progress_callback: (p) => self.postMessage({ type: 'progress', p }),
  });
  self.postMessage({ type: 'ready' });
}

async function generate(messages) {
  const streamer = new TextStreamer(generator.tokenizer, {
    skip_prompt: true,
    skip_special_tokens: true,
    callback_function: (t) => self.postMessage({ type: 'token', t }),
  });

  await generator(messages, {
    max_new_tokens: 120,
    do_sample: true,
    temperature: 0.5,
    repetition_penalty: 1.1,
    streamer,
  });

  self.postMessage({ type: 'done' });
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') await load(data.model);
    if (data.type === 'generate') await generate(data.messages);
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err?.message || err) });
  }
};
import {
    pipeline,
    TextStreamer,
    InterruptableStoppingCriteria,
  } from '@huggingface/transformers';
  
  let generator = null;
  const stopping = new InterruptableStoppingCriteria();
  let chain = Promise.resolve(); // runs jobs one at a time
  
  const report = (err) =>
    self.postMessage({ type: 'error', message: String(err?.message || err) });
  
  async function load(model) {
    generator = await pipeline('text-generation', model.id, {
      device: model.device,
      dtype: model.dtype,
      progress_callback: (p) => self.postMessage({ type: 'progress', p }),
    });
    self.postMessage({ type: 'ready' });
  }
  
  async function generate({ id, messages }) {
    stopping.reset();
    const streamer = new TextStreamer(generator.tokenizer, {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function: (t) => self.postMessage({ type: 'token', id, t }),
    });
  
    await generator(messages, {
      max_new_tokens: 120,
      do_sample: true,
      temperature: 0.5,
      repetition_penalty: 1.1,
      streamer,
      stopping_criteria: stopping,
    });
  
    self.postMessage({ type: 'done', id });
  }
  
  self.onmessage = ({ data }) => {
    if (data.type === 'interrupt') {
      stopping.interrupt();
      return;
    }
    if (data.type === 'load') chain = chain.then(() => load(data.model)).catch(report);
    if (data.type === 'generate') chain = chain.then(() => generate(data)).catch(report);
  };
import { config } from "../config.js";

const post = async (path, body, signal) => {
  const res = await fetch(config.ai.baseUrl + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.ai.key}` },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw Object.assign(new Error(`AI provider ${path} returned ${res.status}`), { status: res.status });
  return res;
};

// Overloaded, out of quota, model retired, or no reply in time. A bad key (400, 401, 403) is not
// here: another model would fail the same way.
const worthAnotherTry = (error) => !error.status || error.status === 404 || error.status === 429 || error.status >= 500;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export const aiEnabled = () => Boolean(config.ai.key);

// Returns one vector per text, or null when embeddings are off or the provider fails.
// Search falls back to keywords, so a provider outage never blocks posting or asking.
export async function embed(texts) {
  if (!aiEnabled() || !config.ai.embedModel || !texts.length) return null;
  try {
    const vectors = [];
    for (let i = 0; i < texts.length; i += 50) {
      const send = () => post("/embeddings", {
        model: config.ai.embedModel, input: texts.slice(i, i + 50), dimensions: config.ai.embedDim,
      }, AbortSignal.timeout(8_000));
      const res = await send().catch(async (error) => {
        if (!(error.status >= 500 || error.status === 429)) throw error;
        await wait(700);
        return send();
      });
      vectors.push(...(await res.json()).data.map((d) => d.embedding));
    }
    return vectors.length === texts.length ? vectors : null;
  } catch (error) {
    console.warn("Embeddings unavailable:", error.message);
    return null;
  }
}

async function* readStream(body) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const bytes of body) {
    buffer += decoder.decode(bytes, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      const data = line.replace(/^data:\s*/, "").trim();
      if (!line.startsWith("data:") || !data || data === "[DONE]") continue;
      const text = JSON.parse(data).choices?.[0]?.delta?.content;
      if (text) yield text;
    }
  }
}

// Tries each model until one starts to answer. A model that is busy, slow to start or silent is
// skipped, but once text has been sent we stay with that model.
export async function* streamChat(messages) {
  const models = [...new Set([config.ai.model, ...config.ai.fallbacks])];
  for (const [i, model] of models.entries()) {
    const control = new AbortController();
    let timer = setTimeout(() => control.abort(), config.ai.firstTokenMs);
    let started = false;
    try {
      const res = await post("/chat/completions", { model, messages, stream: true }, control.signal);
      for await (const text of readStream(res.body)) {
        if (!started) {
          started = true;
          clearTimeout(timer);
          timer = setTimeout(() => control.abort(), 30_000);
        }
        yield text;
      }
      if (started) return;
      throw new Error("empty reply");
    } catch (error) {
      if (started || i === models.length - 1 || !worthAnotherTry(error)) throw error;
      console.warn(`${model} is unavailable (${error.status || error.message}), trying ${models[i + 1]}`);
    } finally {
      clearTimeout(timer);
    }
  }
}

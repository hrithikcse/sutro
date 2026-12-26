export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || "Can't reach the server. Check your connection and try again.");
    this.status = status;
    this.fields = body?.fields || {};
  }
}

async function send(method, path, body) {
  const form = body instanceof FormData;
  let res;
  try {
    res = await fetch("/api" + path, {
      method,
      headers: body && !form ? { "Content-Type": "application/json" } : undefined,
      body: form ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0);
  }
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null));
  return res.status === 204 ? null : res.json();
}

export const api = {
  get: (path) => send("GET", path),
  post: (path, body) => send("POST", path, body),
  patch: (path, body) => send("PATCH", path, body),
  delete: (path) => send("DELETE", path),
};

// Reads the newline-delimited events that /api/ask streams
export async function streamAsk(input, onEvent, signal) {
  let res;
  try {
    res = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), signal });
  } catch (error) {
    if (error.name === "AbortError") return;
    throw new ApiError(0);
  }
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null));
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "", finished = false;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines.filter(Boolean)) {
        const event = JSON.parse(line);
        if (event.type === "error") throw new ApiError(500, event);
        finished ||= event.type === "done";
        onEvent(event);
      }
    }
  } catch (error) {
    if (error.name === "AbortError") return;
    throw error;
  }
  if (!finished) throw new ApiError(0);
}

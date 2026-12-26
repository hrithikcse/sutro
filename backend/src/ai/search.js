import { config } from "../config.js";
import { Chunk } from "../models/index.js";
import { split, tokenize } from "./text.js";
import { embed } from "./provider.js";

/* ---------- indexing ---------- */

export async function indexDocument({ kind, refId, questionId, course, topic = "", title, url, text }) {
  const parts = split(text || title);
  const vectors = await embed(parts.map((p) => `${title}\n${topic}\n${p}`));
  const docs = parts.map((part, i) => {
    const tokens = tokenize(`${title} ${title} ${topic} ${course} ${part}`);
    return { kind, refId, questionId, course, topic, title, url, text: part, tokens, length: tokens.length, embedding: vectors?.[i] };
  });
  await Chunk.deleteMany({ refId });
  await Chunk.insertMany(docs);
}
export const removeDocument = (refId) => Chunk.deleteMany({ refId });

/* ---------- retrieval ---------- */

// BM25. Also returns coverage: the share of the query's information (by idf) that a passage
// contains. BM25 scores have no fixed scale, so coverage is what decides "do we know this?".
async function keywordSearch(query, filter, limit) {
  const terms = [...new Set(tokenize(query))].slice(0, 24);
  if (!terms.length) return [];
  const [stats] = await Chunk.aggregate([{ $match: filter }, { $group: { _id: null, n: { $sum: 1 }, avg: { $avg: "$length" } } }]);
  if (!stats) return [];
  const docs = await Chunk.find({ ...filter, tokens: { $in: terms } }).select("-embedding").limit(1000).lean();
  const df = terms.map((t) => docs.reduce((n, d) => n + d.tokens.includes(t), 0));
  const idf = Object.fromEntries(terms.map((t, i) => [t, Math.log(1 + (stats.n - df[i] + 0.5) / (df[i] + 0.5))]));
  const total = terms.reduce((sum, t) => sum + idf[t], 0);
  return docs.map((doc) => {
    let score = 0, matched = 0;
    for (const t of terms) {
      const tf = doc.tokens.reduce((n, x) => n + (x === t), 0);
      if (!tf) continue;
      matched += idf[t];
      score += (idf[t] * tf * 2.2) / (tf + 1.2 * (0.25 + (0.75 * doc.length) / stats.avg));
    }
    return { ...doc, score, coverage: matched / total };
  }).sort((a, b) => b.score - a.score).slice(0, limit);
}

const cosine = (a, b) => {
  let dot = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return dot / (Math.sqrt(x * y) || 1);
};

async function vectorSearch(query, filter, limit) {
  const vector = (await embed([query]))?.[0];
  if (!vector) return [];
  if (config.ai.atlasIndex) {
    try {
      const hits = await Chunk.aggregate([
        { $vectorSearch: { index: config.ai.atlasIndex, path: "embedding", queryVector: vector, numCandidates: limit * 15, limit, filter } },
        { $set: { atlasScore: { $meta: "vectorSearchScore" } } },
        { $unset: ["embedding", "tokens"] },
      ]);
      // Atlas reports (1 + cosine) / 2
      return hits.map((h) => ({ ...h, similarity: h.atlasScore * 2 - 1 }));
    } catch (error) {
      console.warn("Atlas vector search failed, comparing in Node:", error.message);
    }
  }
  const docs = await Chunk.find({ ...filter, embedding: { $exists: true } }).select("-tokens").limit(3000).lean();
  return docs.filter((d) => d.embedding.length === vector.length)
    .map(({ embedding, ...d }) => ({ ...d, similarity: cosine(vector, embedding) }))
    .sort((a, b) => b.similarity - a.similarity).slice(0, limit);
}

// Runs both searches and merges them with reciprocal rank fusion, which needs only
// ranks and so avoids comparing two unrelated score scales.
export async function search(query, { kinds, course, limit = 6 }) {
  const filter = { kind: { $in: kinds }, ...(course && { course }) };
  const [keyword, vector] = await Promise.all([keywordSearch(query, filter, 20), vectorSearch(query, filter, 20)]);
  const merged = new Map();
  for (const list of [keyword, vector]) {
    list.forEach((doc, rank) => {
      const key = String(doc._id);
      const entry = merged.get(key) || { coverage: 0, similarity: 0, fused: 0 };
      merged.set(key, { ...entry, ...doc, fused: entry.fused + 1 / (60 + rank) });
    });
  }
  const seen = new Map();
  return [...merged.values()].sort((a, b) => b.fused - a.fused).filter((d) => {
    const n = seen.get(String(d.refId)) || 0;
    seen.set(String(d.refId), n + 1);
    return n < 2;
  }).slice(0, limit);
}

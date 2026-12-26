// Rebuilds every search passage. Run it after adding an AI key or changing EMBED_MODEL.
import mongoose from "mongoose";
import { config } from "../src/config.js";
import { indexDocument } from "../src/ai/search.js";
import { Answer, Chunk, Question, Resource } from "../src/models/index.js";

export async function reindex() {
  for (const r of await Resource.find({ status: { $ne: "held" } }).lean()) {
    await indexDocument({ kind: "resource", refId: r._id, course: r.course, topic: r.topic, title: r.title, url: r.url, text: r.notes });
  }
  for (const q of await Question.find().lean()) {
    const base = { questionId: q._id, course: q.course, topic: q.topic, title: q.title };
    await indexDocument({ ...base, kind: "question", refId: q._id, text: q.body });
    const accepted = q.acceptedAnswer && (await Answer.findById(q.acceptedAnswer).lean());
    if (accepted) await indexDocument({ ...base, kind: "answer", refId: accepted._id, text: accepted.body });
  }
  return { passages: await Chunk.countDocuments(), withVectors: await Chunk.countDocuments({ embedding: { $exists: true } }) };
}

if (process.argv[1]?.endsWith("reindex.js")) {
  await mongoose.connect(config.mongoUri);
  console.log(await reindex());
  await mongoose.disconnect();
}

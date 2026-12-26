import { Router } from "express";
import { z } from "zod";
import { answer } from "../ai/answer.js";
import { aiEnabled } from "../ai/provider.js";
import { HttpError, limiter, parse, requireModerator, validId } from "../lib/http.js";
import { Answer, AskLog, Image, Question, Resource } from "../models/index.js";

export const ask = Router();
ask.param("id", validId);

const schema = z.object({
  question: z.string().trim().min(3, "Type a question first.").max(500, "Keep the question under 500 characters."),
  course: z.string().max(20).optional(),
  history: z.array(z.object({ question: z.string().max(500), answer: z.string().max(4000) })).max(6).default([]),
});

// Streams newline-delimited JSON events
ask.post("/", limiter(15), async (req, res) => {
  const input = parse(schema, req.body);
  res.set({ "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
  try {
    for await (const event of answer({ ...input, user: req.user })) {
      if (res.destroyed) return;
      res.write(JSON.stringify(event) + "\n");
    }
  } catch (error) {
    console.error(error);
    res.write(JSON.stringify({ type: "error", error: "Something broke while searching the library. Try again." }) + "\n");
  }
  res.end();
});

ask.post("/:id/feedback", limiter(30), async (req, res) => {
  const { helpful } = parse(z.object({ helpful: z.boolean() }), req.body);
  // The unguessable log id was only given to the person who asked. One rating each.
  await AskLog.updateOne({ _id: req.params.id, helpful: null }, { helpful });
  res.status(204).end();
});

export const misc = Router();
misc.param("id", validId);

misc.get("/images/:id", async (req, res) => {
  const image = await Image.findById(req.params.id);
  if (!image) throw new HttpError(404, "Image not found.");
  res.set({ "Content-Type": image.type, "Cache-Control": "public, max-age=31536000, immutable" }).send(image.data);
});

misc.get("/moderation", requireModerator, async (_req, res) => {
  const since = new Date(Date.now() - 30 * 864e5);
  const [held, questions, answers, modes, ratings, missed] = await Promise.all([
    Resource.find({ status: "held" }).populate("addedBy", "username").sort("createdAt").lean(),
    Question.find({ "reports.0": { $exists: true } }).populate("author", "username").lean(),
    Answer.find({ "reports.0": { $exists: true } }).populate("author", "username").lean(),
    AskLog.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: "$mode", n: { $sum: 1 } } }]),
    AskLog.aggregate([{ $match: { createdAt: { $gte: since }, helpful: { $ne: null } } }, { $group: { _id: "$helpful", n: { $sum: 1 } } }]),
    AskLog.aggregate([
      { $match: { createdAt: { $gte: since }, mode: "missing" } },
      { $group: { _id: { $toLower: "$question" }, n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } }, { $limit: 10 },
    ]),
  ]);
  const item = (type) => (d) => ({ type, _id: d._id, questionId: d.question || d._id, text: d.title || d.body.slice(0, 240), author: d.author?.username, reports: d.reports.length });
  res.json({
    reported: [...questions.map(item("questions")), ...answers.map(item("answers"))].sort((a, b) => b.reports - a.reports),
    held: held.map((r) => ({ _id: r._id, title: r.title, url: r.url, course: r.course, topic: r.topic, notes: r.notes, note: r.note, author: r.addedBy?.username })),
    asks: Object.fromEntries(modes.map((m) => [m._id, m.n])),
    helpful: ratings.find((r) => r._id === true)?.n || 0, unhelpful: ratings.find((r) => r._id === false)?.n || 0,
    missed: missed.map((m) => ({ question: m._id, count: m.n })),
    ai: aiEnabled(),
  });
});

misc.post("/moderation/:type/:id/dismiss", requireModerator, async (req, res) => {
  const Model = { questions: Question, answers: Answer }[req.params.type];
  if (!Model) throw new HttpError(404, "Not found.");
  await Model.updateOne({ _id: req.params.id }, { reports: [] });
  res.status(204).end();
});

misc.get("/stats", async (_req, res) => {
  const [sources, answered, open] = await Promise.all([
    Resource.countDocuments({ status: { $ne: "held" } }), Question.countDocuments({ acceptedAnswer: { $ne: null } }), Question.countDocuments({ acceptedAnswer: null }),
  ]);
  res.json({ sources, answered, open, ai: aiEnabled() });
});

import { Router } from "express";
import { z } from "zod";
import { review } from "../ai/review.js";
import { indexDocument, removeDocument } from "../ai/search.js";
import { HttpError, canEdit, limiter, parse, requireModerator, requireUser, toggle, validId } from "../lib/http.js";
import { Course, Question, Resource } from "../models/index.js";

export const courses = Router();

courses.get("/", async (_req, res) => {
  const [list, sources, answers, open] = await Promise.all([
    Course.find().sort("code").lean(),
    Resource.aggregate([{ $match: { status: { $ne: "held" } } }, { $group: { _id: { course: "$course", topic: "$topic" }, n: { $sum: 1 } } }]),
    Question.aggregate([{ $match: { acceptedAnswer: { $ne: null } } }, { $group: { _id: { course: "$course", topic: "$topic" }, n: { $sum: 1 } } }]),
    Question.aggregate([{ $match: { acceptedAnswer: null } }, { $group: { _id: "$course", n: { $sum: 1 } } }]),
  ]);
  // An accepted answer is a source too, so filling a gap puts a book on the shelf
  const count = new Map();
  for (const { _id, n } of [...sources, ...answers]) count.set(`${_id.course}|${_id.topic}`, (count.get(`${_id.course}|${_id.topic}`) || 0) + n);
  const waiting = new Map(open.map((o) => [o._id, o.n]));
  res.json(list.map((c) => ({
    code: c.code, title: c.title, summary: c.summary, openQuestions: waiting.get(c.code) || 0,
    topics: c.topics.map((name) => ({ name, sources: count.get(`${c.code}|${name}`) || 0 })),
  })));
});

courses.get("/:code/resources", async (req, res) => {
  const visible = req.user?.role === "moderator" ? {} : { $or: [{ status: { $ne: "held" } }, ...(req.user ? [{ addedBy: req.user._id }] : [])] };
  const list = await Resource.find({ course: String(req.params.code), ...visible }).populate("addedBy", "username").sort("-createdAt").lean();
  res.json(list.map(({ helpful, ...r }) => ({
    ...r, helpful: helpful.length, canEdit: canEdit(req.user, r.addedBy?._id, r.createdAt), markedHelpful: helpful.some((id) => String(id) === String(req.user?._id)),
  })).sort((a, b) => b.helpful - a.helpful));
});

export const resources = Router();
resources.param("id", validId);

const schema = z.object({
  course: z.string().max(20),
  topic: z.string().max(80),
  title: z.string().trim().min(4, "Give the source a title.").max(140, "Keep the title under 140 characters."),
  url: z.string().trim().max(500).refine((u) => { try { return ["http:", "https:"].includes(new URL(u).protocol); } catch { return false; } }, "Enter a full link that starts with https://"),
  kind: z.enum(["article", "video", "docs", "interactive", "notes"]),
  notes: z.string().trim().min(80, "Write at least 80 characters on what it teaches. Ask can only answer from these notes.").max(4000, "Keep the notes under 4,000 characters."),
});

resources.post("/", requireUser, limiter(20, 10), async (req, res) => {
  const data = parse(schema, req.body);
  if (!(await Course.exists({ code: data.course, topics: data.topic }))) throw new HttpError(400, "Pick a topic from this course.");
  let resource;
  try {
    const check = req.user.role === "moderator" ? { verdict: "ok" } : await review({ kind: "source", ...data, text: data.notes });
    if (check.verdict === "spam") throw new HttpError(400, `Not added. ${check.reason}`, { notes: `Not added. ${check.reason}` });
    const held = check.verdict !== "ok";
    resource = await Resource.create({ ...data, addedBy: req.user._id, status: held ? "held" : "approved", note: held ? check.reason : "" });
  } catch (error) {
    if (error.code === 11000) throw new HttpError(409, "That link is already on this topic.", { url: "That link is already on this topic." });
    throw error;
  }
  if (resource.status === "approved") await indexDocument({ ...data, kind: "resource", refId: resource._id, text: data.notes });
  res.status(201).json(resource);
});

resources.post("/:id/helpful", requireUser, async (req, res) => {
  const { on, count } = await toggle(Resource, req.params.id, "helpful", req.user._id);
  res.json({ markedHelpful: on, helpful: count });
});

resources.post("/:id/approve", requireModerator, async (req, res) => {
  const resource = await Resource.findByIdAndUpdate(req.params.id, { status: "approved", note: "" }, { returnDocument: "after" }).lean();
  if (!resource) throw new HttpError(404, "That source is already gone.");
  await indexDocument({ ...resource, kind: "resource", refId: resource._id, text: resource.notes });
  res.status(204).end();
});

resources.delete("/:id", requireUser, async (req, res) => {
  const resource = await Resource.findById(req.params.id);
  if (!resource) throw new HttpError(404, "That source is already gone.");
  if (!canEdit(req.user, resource.addedBy, resource.createdAt)) throw new HttpError(403, "Only the person who added this, or a moderator, can remove it.");
  await resource.deleteOne();
  await removeDocument(resource._id);
  res.status(204).end();
});

import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { similarQuestions } from "../ai/answer.js";
import { review } from "../ai/review.js";
import { indexDocument, removeDocument, search } from "../ai/search.js";
import { HttpError, canEdit, limiter, parse, requireUser, toggle, validId } from "../lib/http.js";
import { Answer, Course, Image, Notification, Question, User } from "../models/index.js";

// Vercel rejects request bodies over 4.5 MB, so three images must fit inside that
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 1_400_000, files: 3 } });

// Trust the bytes, not the file name or the declared type
function imageType(b) {
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

const questionSchema = z.object({
  title: z.string().trim().min(12, "Write the question in at least 12 characters.").max(160, "Keep the question under 160 characters. Put the rest in details."),
  body: z.string().trim().max(5000, "Keep the details under 5,000 characters.").default(""),
  course: z.string().max(20),
  topic: z.string().max(80).default(""),
});
const answerSchema = z.object({ body: z.string().trim().min(20, "Write at least 20 characters so the answer can stand on its own.").max(8000, "Keep the answer under 8,000 characters.") });

const indexQuestion = (q) => indexDocument({ kind: "question", refId: q._id, questionId: q._id, course: q.course, topic: q.topic, title: q.title, text: q.body });
const indexAccepted = (q, a) => indexDocument({ kind: "answer", refId: a._id, questionId: q._id, course: q.course, topic: q.topic, title: q.title, text: a.body });

const has = (list, user) => Boolean(user && list?.some((id) => String(id) === String(user._id)));
const summary = (q, user) => ({
  _id: q._id, title: q.title, body: q.body, course: q.course, topic: q.topic, createdAt: q.createdAt, author: q.author?.username,
  votes: q.votes.length, voted: has(q.votes, user), waiting: q.waiting.length, isWaiting: has(q.waiting, user),
  answerCount: q.answerCount, answered: Boolean(q.acceptedAnswer), images: q.images,
});

async function checkTopic({ course, topic }) {
  if (!(await Course.exists({ code: course, ...(topic && { topics: topic }) }))) throw new HttpError(400, "Pick a course from the list.", { course: "Pick a course from the list." });
}
const find = async (Model, id, what) => {
  const doc = await Model.findById(id);
  if (!doc) throw new HttpError(404, `That ${what} no longer exists.`);
  return doc;
};
const ownOnly = (req, doc) => {
  if (!canEdit(req.user, doc.author, doc.createdAt)) {
    throw new HttpError(403, req.user.username === "demo_student" ? "The demo account can only change posts from the last hour." : "You can only change your own posts.");
  }
};

// The demo account can fill an open gap, but not undo an accepted answer on older sample questions
const mayAccept = (user, q) => canEdit(user, q.author?._id ?? q.author, q.acceptedAnswer ? q.createdAt : new Date());

// Spam is refused outright. Returns the AI's doubt about the facts, if any.
async function check(user, post) {
  if (user.role === "moderator") return "";
  const { verdict, reason } = await review(post);
  if (verdict === "spam") throw new HttpError(400, `Not posted. ${reason}`);
  return verdict === "wrong" || verdict === "offtopic" ? reason : "";
}

export const questions = Router();
questions.param("id", validId);

questions.get("/", async (req, res) => {
  const { status, course, topic, q, page } = parse(z.object({
    status: z.enum(["all", "open", "answered"]).default("all"),
    course: z.string().max(20).optional(), topic: z.string().max(80).optional(), q: z.string().max(200).optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
  }), req.query);
  const filter = { ...(course && { course }), ...(topic && { topic }), ...(status === "open" && { acceptedAnswer: null }), ...(status === "answered" && { acceptedAnswer: { $ne: null } }) };
  const size = 15;
  if (q?.trim()) {
    const hits = await search(q, { kinds: ["question"], course, limit: 40 });
    const order = [...new Set(hits.map((h) => String(h.refId)))];
    const found = await Question.find({ ...filter, _id: { $in: order } }).populate("author", "username").lean();
    found.sort((a, b) => order.indexOf(String(a._id)) - order.indexOf(String(b._id)));
    return res.json({ items: found.map((x) => summary(x, req.user)), total: found.length, pages: 1 });
  }
  // Open questions: the ones most people are waiting on come first
  const [items, total] = await Promise.all([
    Question.aggregate([
      { $match: filter }, { $set: { demand: status === "open" ? { $size: "$waiting" } : 0 } },
      { $sort: { demand: -1, createdAt: -1, _id: -1 } }, { $skip: (page - 1) * size }, { $limit: size },
    ]),
    Question.countDocuments(filter),
  ]);
  await Question.populate(items, { path: "author", select: "username" });
  res.json({ items: items.map((x) => summary(x, req.user)), total, pages: Math.max(1, Math.ceil(total / size)) });
});

questions.get("/similar", limiter(40), async (req, res) => {
  const { q } = parse(z.object({ q: z.string().max(200) }), req.query);
  res.json(await similarQuestions(q));
});

questions.post("/", requireUser, limiter(10, 10), upload.array("images", 3), async (req, res) => {
  const data = parse(questionSchema, req.body);
  await checkTopic(data);
  const files = (req.files || []).map((f) => ({ data: f.buffer, type: imageType(f.buffer), owner: req.user._id }));
  if (files.some((f) => !f.type)) throw new HttpError(400, "Images must be PNG, JPEG or WebP.", { images: "Images must be PNG, JPEG or WebP." });
  await check(req.user, { kind: "question", ...data, text: data.body });
  const images = files.length ? await Image.insertMany(files) : [];
  const question = await Question.create({ ...data, author: req.user._id, images: images.map((i) => i._id), waiting: [req.user._id] });
  await indexQuestion(question);
  res.status(201).json({ _id: question._id });
});

questions.get("/:id", async (req, res) => {
  const q = await Question.findById(req.params.id).populate("author", "username").lean();
  if (!q) throw new HttpError(404, "That question no longer exists.");
  const answers = await Answer.find({ question: q._id }).populate("author", "username").lean();
  const accepted = String(q.acceptedAnswer);
  res.json({
    ...summary(q, req.user), canEdit: canEdit(req.user, q.author?._id, q.createdAt), bookmarked: has(req.user?.bookmarks, { _id: q._id }),
    canAccept: mayAccept(req.user, q),
    answers: answers.map((a) => ({
      _id: a._id, body: a.body, createdAt: a.createdAt, author: a.author?.username, votes: a.votes.length, voted: has(a.votes, req.user),
      accepted: String(a._id) === accepted, canEdit: canEdit(req.user, a.author?._id, a.createdAt), doubt: a.doubt,
    })).sort((a, b) => b.accepted - a.accepted || b.votes - a.votes || a.createdAt - b.createdAt),
  });
});

questions.patch("/:id", requireUser, async (req, res) => {
  const question = await find(Question, req.params.id, "question");
  ownOnly(req, question);
  const data = parse(questionSchema.pick({ title: true, body: true }), req.body);
  await check(req.user, { kind: "question", course: question.course, topic: question.topic, title: data.title, text: data.body });
  question.set(data);
  await question.save();
  await indexQuestion(question);
  if (question.acceptedAnswer) await indexAccepted(question, await find(Answer, question.acceptedAnswer, "answer"));
  res.json({ ok: true });
});

questions.delete("/:id", requireUser, async (req, res) => {
  const question = await find(Question, req.params.id, "question");
  ownOnly(req, question);
  const answers = await Answer.find({ question: question._id }).select("_id");
  await question.deleteOne();
  await Promise.all([
    Answer.deleteMany({ question: question._id }),
    ...[question, ...answers].map((d) => removeDocument(d._id)),
    Image.deleteMany({ _id: { $in: question.images } }),
    Notification.deleteMany({ question: question._id }),
    User.updateMany({ bookmarks: question._id }, { $pull: { bookmarks: question._id } }),
  ]);
  res.status(204).end();
});

for (const [path, field] of [["vote", "votes"], ["wait", "waiting"], ["report", "reports"]]) {
  questions.post(`/:id/${path}`, requireUser, async (req, res) => res.json(await toggle(Question, req.params.id, field, req.user._id)));
}
questions.post("/:id/bookmark", requireUser, async (req, res) => {
  const question = await find(Question, req.params.id, "question");
  const { on } = await toggle(User, req.user._id, "bookmarks", question._id);
  res.json({ on });
});

questions.post("/:id/answers", requireUser, limiter(20, 10), async (req, res) => {
  const { body } = parse(answerSchema, req.body);
  const question = await find(Question, req.params.id, "question");
  const doubt = await check(req.user, { kind: "answer", course: question.course, topic: question.topic, title: question.title, text: body });
  const answer = await Answer.create({ question: question._id, body, doubt, author: req.user._id });
  await Question.updateOne({ _id: question._id }, { $inc: { answerCount: 1 } });
  if (String(question.author) !== String(req.user._id)) {
    await Notification.create({ user: question.author, question: question._id, text: `${req.user.username} answered “${question.title}”` });
  }
  res.status(201).json({ _id: answer._id, doubt });
});

export const answers = Router();
answers.param("id", validId);

answers.patch("/:id", requireUser, async (req, res) => {
  const answer = await find(Answer, req.params.id, "answer");
  ownOnly(req, answer);
  const { body } = parse(answerSchema, req.body);
  const question = await find(Question, answer.question, "question");
  const doubt = await check(req.user, { kind: "answer", course: question.course, topic: question.topic, title: question.title, text: body });
  answer.set({ body, doubt });
  await answer.save();
  if (String(question.acceptedAnswer) === String(answer._id)) {
    if (doubt) {
      // An accepted answer can't be edited into a wrong one: it leaves the library until fixed
      await Question.updateOne({ _id: question._id }, { acceptedAnswer: null });
      await removeDocument(answer._id);
    } else await indexAccepted(question, answer);
  }
  res.json({ ok: true });
});

answers.delete("/:id", requireUser, async (req, res) => {
  const answer = await find(Answer, req.params.id, "answer");
  ownOnly(req, answer);
  await answer.deleteOne();
  await Question.updateOne({ _id: answer.question }, { $inc: { answerCount: -1 } });
  await Question.updateOne({ _id: answer.question, acceptedAnswer: answer._id }, { acceptedAnswer: null });
  await removeDocument(answer._id);
  res.status(204).end();
});

for (const [path, field] of [["vote", "votes"], ["report", "reports"]]) {
  answers.post(`/:id/${path}`, requireUser, async (req, res) => res.json(await toggle(Answer, req.params.id, field, req.user._id)));
}

// Accepting is what adds an answer to the library, so Ask can cite it from now on.
// Accepting the current answer again takes it back out.
answers.post("/:id/accept", requireUser, async (req, res) => {
  const answer = await find(Answer, req.params.id, "answer");
  const question = await find(Question, answer.question, "question");
  if (!mayAccept(req.user, question)) throw new HttpError(403, "Only the person who asked, or a moderator, can accept an answer.");
  const previous = question.acceptedAnswer;
  const undo = String(previous) === String(answer._id);
  if (!undo && answer.doubt && req.user.role !== "moderator") {
    throw new HttpError(409, "The AI check doubts this answer, so only a moderator can accept it. The author can also fix it.");
  }
  question.acceptedAnswer = undo ? null : answer._id;
  await question.save();
  if (previous) await removeDocument(previous);
  if (!undo) {
    await indexAccepted(question, answer);
    if (!previous) {
      const people = new Set([...question.waiting, answer.author].map(String));
      people.delete(String(req.user._id));
      await Notification.insertMany([...people].map((user) => ({
        user, question: question._id,
        text: user === String(answer.author) ? `Your answer to “${question.title}” was accepted. Ask now cites it.` : `“${question.title}” has an accepted answer`,
      })));
    }
  }
  res.json({ accepted: !undo });
});

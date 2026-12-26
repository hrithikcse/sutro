import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { config } from "../config.js";
import { HttpError, endSession, limiter, parse, requireUser, startSession } from "../lib/http.js";
import { Answer, Notification, Question, User } from "../models/index.js";

export const auth = Router();

const credentials = z.object({
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,20}$/, "Use 3 to 20 letters, numbers or underscores for the username."),
  password: z.string().min(8, "Use at least 8 characters for the password.").max(72, "Use at most 72 characters for the password."),
});
const me = (u) => ({ id: String(u._id), username: u.username, role: u.role, bio: u.bio, bookmarks: u.bookmarks.map(String) });
const DUMMY_HASH = bcrypt.hashSync("no-such-user", 10);

auth.get("/session", (req, res) => res.json({ user: req.user ? me(req.user) : null, demoLogin: config.demoLogin }));

auth.post("/signup", limiter(10, 15), async (req, res) => {
  const { username, password } = parse(credentials, req.body);
  try {
    const user = await User.create({ username, passwordHash: await bcrypt.hash(password, 10) });
    startSession(res, user);
    res.status(201).json({ user: me(user) });
  } catch (error) {
    if (error.code === 11000) throw new HttpError(409, "That username is taken.", { username: "That username is taken." });
    throw error;
  }
});

auth.post("/login", limiter(10, 15), async (req, res) => {
  const { username, password } = parse(z.object({ username: z.string().trim().toLowerCase().max(100), password: z.string().max(200) }), req.body);
  const user = await User.findOne({ username }).select("+passwordHash");
  // Compare even when the user is missing, so timing does not reveal which usernames exist
  const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, "Wrong username or password.");
  startSession(res, user);
  res.json({ user: me(user) });
});

auth.post("/demo", limiter(20, 15), async (_req, res) => {
  const user = config.demoLogin && (await User.findOne({ username: "demo_student", role: "student" }));
  if (!user) throw new HttpError(404, "The demo account is not available.");
  startSession(res, user);
  res.json({ user: me(user) });
});

auth.post("/logout", (_req, res) => {
  endSession(res);
  res.status(204).end();
});

export const users = Router();

users.patch("/me", requireUser, async (req, res) => {
  const { bio } = parse(z.object({ bio: z.string().trim().max(280, "Keep the bio under 280 characters.") }), req.body);
  req.user.bio = bio;
  await req.user.save();
  res.json({ user: me(req.user) });
});

users.get("/me/bookmarks", requireUser, async (req, res) => {
  res.json(await Question.find({ _id: { $in: req.user.bookmarks } }).select("title course acceptedAnswer answerCount createdAt").sort("-createdAt").lean());
});

users.get("/me/notifications", requireUser, async (req, res) => {
  res.json(await Notification.find({ user: req.user._id }).sort("-createdAt").limit(20).lean());
});
users.post("/me/notifications/read", requireUser, async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.status(204).end();
});

users.get("/:username", async (req, res) => {
  const user = await User.findOne({ username: String(req.params.username).toLowerCase() });
  if (!user) throw new HttpError(404, "No one here has that username.");
  const [questions, answers] = await Promise.all([
    Question.find({ author: user._id }).select("title course acceptedAnswer answerCount createdAt").sort("-createdAt").limit(50).lean(),
    Answer.find({ author: user._id }).populate("question", "title course acceptedAnswer").sort("-createdAt").limit(50).lean(),
  ]);
  const live = answers.filter((a) => a.question);
  res.json({
    username: user.username, role: user.role, bio: user.bio, joined: user.createdAt, questions,
    answers: live.map((a) => ({ _id: a._id, body: a.body.slice(0, 200), createdAt: a.createdAt, votes: a.votes.length, question: a.question, accepted: String(a.question.acceptedAnswer) === String(a._id) })),
  });
});

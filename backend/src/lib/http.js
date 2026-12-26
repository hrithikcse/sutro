import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { rateLimit } from "express-rate-limit";
import { config } from "../config.js";
import { RateHit, User } from "../models/index.js";

export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export const parse = (schema, data) => {
  const result = schema.safeParse(data ?? {});
  if (result.success) return result.data;
  const fields = {};
  for (const issue of result.error.issues) fields[issue.path.join(".")] ??= issue.message;
  throw new HttpError(400, Object.values(fields)[0], fields);
};

const COOKIE = "sutro_session";
const cookieOptions = { httpOnly: true, sameSite: "lax", secure: config.production, path: "/" };

export const startSession = (res, user) =>
  res.cookie(COOKIE, jwt.sign({ sub: String(user._id) }, config.jwtSecret, { expiresIn: "7d", algorithm: "HS256" }), {
    ...cookieOptions,
    maxAge: 7 * 24 * 3600 * 1000,
  });
export const endSession = (res) => res.clearCookie(COOKIE, cookieOptions);

export async function loadUser(req, _res, next) {
  const token = req.cookies?.[COOKIE];
  if (token) {
    let id;
    try {
      id = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] }).sub;
    } catch { /* expired or forged: treat as signed out */ }
    if (id) req.user = await User.findById(id);
  }
  next();
}

export const requireUser = (req, _res, next) =>
  next(req.user ? undefined : new HttpError(401, "Sign in to do that."));
export const requireModerator = (req, _res, next) =>
  next(req.user?.role === "moderator" ? undefined : new HttpError(403, "Only moderators can do that."));

// Anyone can press the demo button, so the demo account may only change what it posted in the last hour.
// That keeps the sample content safe while visitors can still try editing and deleting.
export const canEdit = (user, ownerId, createdAt) => Boolean(user && (user.role === "moderator" || (
  String(ownerId) === String(user._id) && (user.username !== "demo_student" || Date.now() - new Date(createdAt) < 3600_000))));

export const validId = (req, _res, next, id) =>
  next(mongoose.isValidObjectId(id) ? undefined : new HttpError(404, "Not found."));

// Counts live in MongoDB because each serverless instance has its own memory
class MongoStore {
  constructor(name) { this.name = name; }
  init({ windowMs }) { this.windowMs = windowMs; }
  async increment(key) {
    const now = new Date(), fresh = { $gt: ["$expires", now] };
    const hit = await RateHit.findOneAndUpdate({ _id: `${this.name}:${key}` }, [{ $set: {
      count: { $cond: [fresh, { $add: ["$count", 1] }, 1] },
      expires: { $cond: [fresh, "$expires", new Date(+now + this.windowMs)] },
    } }], { upsert: true, returnDocument: "after", updatePipeline: true });
    return { totalHits: hit.count, resetTime: hit.expires };
  }
  decrement(key) { return RateHit.updateOne({ _id: `${this.name}:${key}` }, { $inc: { count: -1 } }); }
  resetKey(key) { return RateHit.deleteOne({ _id: `${this.name}:${key}` }); }
}

let limiters = 0;
export const limiter = (limit, minutes = 1) =>
  rateLimit({
    limit,
    store: new MongoStore(++limiters),
    passOnStoreError: true,
    windowMs: minutes * 60_000,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" && !process.env.TEST_RATE_LIMITS,
    handler: (_req, res) => res.status(429).json({ error: `Too many requests. Try again in ${minutes === 1 ? "a minute" : minutes + " minutes"}.` }),
  });

// Adds or removes the user from an array field in one atomic update
export async function toggle(Model, id, field, userId) {
  const added = await Model.findOneAndUpdate({ _id: id, [field]: { $ne: userId } }, { $addToSet: { [field]: userId } }, { returnDocument: "after" });
  if (added) return { on: true, count: added[field].length };
  const removed = await Model.findByIdAndUpdate(id, { $pull: { [field]: userId } }, { returnDocument: "after" });
  if (!removed) throw new HttpError(404, "Not found.");
  return { on: false, count: removed[field].length };
}

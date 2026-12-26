import mongoose from "mongoose";
const { Schema, model } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });

export const User = model("User", new Schema({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ["student", "moderator"], default: "student" },
  bio: { type: String, default: "" },
  bookmarks: [ref("Question")],
}, { timestamps: true }));

export const Course = model("Course", new Schema({
  code: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  summary: { type: String, default: "" },
  topics: [String],
}));

export const Resource = model("Resource", new Schema({
  course: { type: String, required: true, index: true },
  topic: { type: String, required: true },
  title: { type: String, required: true },
  url: { type: String, required: true },
  kind: { type: String, enum: ["article", "video", "docs", "interactive", "notes"], default: "article" },
  notes: { type: String, required: true },
  addedBy: ref("User"),
  // Held sources are hidden from everyone but the author and moderators, and Ask never sees them
  status: { type: String, enum: ["approved", "held"], default: "approved" },
  note: { type: String, default: "" },
  helpful: [ref("User")],
}, { timestamps: true }).index({ course: 1, url: 1, topic: 1 }, { unique: true }));

export const Question = model("Question", new Schema({
  title: { type: String, required: true },
  body: { type: String, default: "" },
  course: { type: String, required: true, index: true },
  topic: { type: String, default: "" },
  author: ref("User", { required: true, index: true }),
  images: [ref("Image")],
  votes: [ref("User")],
  // People who want to be told when this gets an accepted answer
  waiting: [ref("User")],
  answerCount: { type: Number, default: 0 },
  acceptedAnswer: ref("Answer", { default: null }),
  reports: [ref("User")],
}, { timestamps: true }).index({ acceptedAnswer: 1, createdAt: -1 }));

export const Answer = model("Answer", new Schema({
  question: ref("Question", { required: true, index: true }),
  body: { type: String, required: true },
  // Why the AI check doubted this answer. Empty when it did not.
  doubt: { type: String, default: "" },
  author: ref("User", { required: true }),
  votes: [ref("User")],
  reports: [ref("User")],
}, { timestamps: true }));

export const Image = model("Image", new Schema({
  data: { type: Buffer, required: true },
  type: { type: String, required: true },
  owner: ref("User"),
}, { timestamps: true }));

// One searchable passage. kind "question" is only used to find similar questions,
// never as evidence for an answer.
export const Chunk = model("Chunk", new Schema({
  kind: { type: String, enum: ["resource", "answer", "question"], required: true },
  refId: { type: Schema.Types.ObjectId, required: true, index: true },
  questionId: { type: Schema.Types.ObjectId },
  course: String,
  topic: String,
  title: String,
  url: String,
  text: String,
  tokens: [String],
  length: Number,
  embedding: { type: [Number], default: undefined },
}).index({ kind: 1, tokens: 1 }));

export const AskLog = model("AskLog", new Schema({
  user: ref("User"),
  question: String,
  mode: { type: String, enum: ["ai", "quoted", "missing"] },
  confidence: Number,
  sources: Number,
  helpful: { type: Boolean, default: null },
}, { timestamps: true }).index({ createdAt: 1 }, { expireAfterSeconds: 90 * 86400 }));

export const Notification = model("Notification", new Schema({
  user: ref("User", { required: true, index: true }),
  text: { type: String, required: true },
  question: ref("Question"),
  read: { type: Boolean, default: false },
}, { timestamps: true }));

export const RateHit = model("RateHit", new Schema({
  _id: String, count: Number, expires: Date,
}, { versionKey: false }).index({ expires: 1 }, { expireAfterSeconds: 0 }));

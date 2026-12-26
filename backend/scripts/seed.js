// Fills an empty database with sample content. Add --reset to wipe it first.
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { config } from "../src/config.js";
import { Answer, Course, Question, Resource, User } from "../src/models/index.js";
import * as data from "./seed-data.js";
import { reindex } from "./reindex.js";

export async function seed({ reset = false, password = process.env.DEMO_PASSWORD } = {}) {
  // Empties our own collections. Dropping the database needs rights a normal Atlas user lacks.
  if (reset) await Promise.all(Object.values(mongoose.models).map((m) => m.deleteMany({})));
  else if (await Course.exists({})) throw new Error("This database already has data. Use `npm run seed -- --reset` to wipe it and start again.");
  await Promise.all(Object.values(mongoose.models).map((m) => m.init().then(() => m.createIndexes())));

  const plain = password || randomBytes(9).toString("base64url");
  const passwordHash = await bcrypt.hash(plain, 10);
  await User.create({ username: "demo_moderator", role: "moderator", passwordHash });
  const users = await User.insertMany(data.people.map((username) => ({ username, passwordHash })));
  const id = (i) => users[i]._id;

  await Course.insertMany(data.courses);
  await Resource.insertMany(data.resources.map((x, i) => ({ ...x, addedBy: id(i % 4), helpful: users.slice(0, (i * 7) % 5).map((u) => u._id) })));

  for (const [i, q] of data.questions.entries()) {
    const createdAt = new Date(Date.now() - (i * 19 + 5) * 3600e3);
    const question = await Question.create({ ...q, answers: undefined, author: id(q.by), waiting: [q.by, ...q.waiting].map(id), votes: q.waiting.map(id), answerCount: q.answers.length, createdAt });
    for (const a of q.answers) {
      const answer = await Answer.create({ question: question._id, body: a.body, author: id(a.by), votes: a.votes.map(id), createdAt: new Date(+createdAt + 2 * 3600e3) });
      if (a.accepted) await Question.updateOne({ _id: question._id }, { acceptedAnswer: answer._id });
    }
  }
  return { password: plain, ...(await reindex()) };
}

if (process.argv[1]?.endsWith("seed.js")) {
  await mongoose.connect(config.mongoUri);
  try {
    const { password, passages, withVectors } = await seed({ reset: process.argv.includes("--reset") });
    console.log(`Seeded ${passages} passages (${withVectors} with vectors).`);
    console.log(`Sign in as demo_student or demo_moderator, password: ${password}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
  await mongoose.disconnect();
}

// Gives every demo account the DEMO_PASSWORD from backend/.env. Touches nothing else.
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { config } from "../src/config.js";
import { User } from "../src/models/index.js";
import { people } from "./seed-data.js";

const password = process.env.DEMO_PASSWORD?.trim() || "";
if (password.length < 8 || password.length > 72) {
  console.error("Set DEMO_PASSWORD in backend/.env to 8 to 72 characters, save the file, and run this again.");
  process.exit(1);
}
await mongoose.connect(config.mongoUri);
const { matchedCount } = await User.updateMany(
  { username: { $in: ["demo_moderator", ...people] } },
  { passwordHash: await bcrypt.hash(password, 10) },
);
console.log(`Password updated for ${matchedCount} demo accounts.`);
await mongoose.disconnect();

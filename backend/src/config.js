import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const envFile = fileURLToPath(new URL("../.env", import.meta.url));
if (process.env.NODE_ENV !== "test" && existsSync(envFile)) process.loadEnvFile(envFile);

const env = process.env;
const GEMINI = "https://generativelanguage.googleapis.com/v1beta/openai";
const aiBase = (env.AI_BASE_URL || GEMINI).replace(/\/$/, "");
const production = env.NODE_ENV === "production" || Boolean(env.VERCEL);

if (production && (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || !env.MONGODB_URI)) {
  throw new Error("Production needs MONGODB_URI and a JWT_SECRET of at least 32 characters.");
}

export const config = {
  production,
  port: Number(env.PORT) || 5000,
  mongoUri: env.MONGODB_URI || "mongodb://127.0.0.1:27017/sutro",
  jwtSecret: env.JWT_SECRET || "development-only-secret",
  // Vercel puts exactly one proxy in front of the function
  trustProxy: Number(env.TRUST_PROXY) || (env.VERCEL ? 1 : 0),
  demoLogin: env.DEMO_LOGIN === "true",
  ai: {
    key: env.AI_API_KEY || "",
    baseUrl: aiBase,
    model: env.AI_MODEL || "gemini-3.5-flash-lite",
    // Tried in order when the main model is overloaded, out of quota or gone
    fallbacks: (env.AI_FALLBACK_MODELS ?? (aiBase === GEMINI ? "gemini-3.1-flash-lite,gemini-3.8-flash" : ""))
      .split(",").map((m) => m.trim()).filter(Boolean),
    firstTokenMs: 10_000,
    embedModel: env.EMBED_MODEL ?? "gemini-embedding-001",
    embedDim: Number(env.EMBED_DIM) || 768,
    dailyLimit: Number(env.AI_DAILY_LIMIT) || 300,
    atlasIndex: env.ATLAS_VECTOR_INDEX || "",
  },
};

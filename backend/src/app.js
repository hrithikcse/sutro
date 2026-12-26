import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { config } from "./config.js";
import { connect } from "./db.js";
import { loadUser } from "./lib/http.js";
import { ask, misc } from "./routes/ask.js";
import { auth, users } from "./routes/auth.js";
import { courses, resources } from "./routes/library.js";
import { answers, questions } from "./routes/questions.js";

export function createApp() {
  const app = express();
  app.set("trust proxy", config.trustProxy);
  app.use(helmet({ contentSecurityPolicy: { directives: {
    "img-src": ["'self'", "data:", "blob:"], "style-src": ["'self'", "'unsafe-inline'"], "font-src": ["'self'", "data:"],
    "upgrade-insecure-requests": null,
  } } }));

  // Also called once a day by the Vercel cron job. The ping counts as activity,
  // which stops Atlas from pausing a free cluster that has had no visitors.
  app.get("/api/health", async (_req, res) => {
    try {
      await connect();
      await mongoose.connection.db.command({ ping: 1 });
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  app.use("/api", async (_req, _res, next) => { await connect(); next(); });
  app.use("/api", express.json({ limit: "64kb" }), cookieParser(), loadUser);
  app.use("/api/auth", auth);
  app.use("/api/users", users);
  app.use("/api/courses", courses);
  app.use("/api/resources", resources);
  app.use("/api/questions", questions);
  app.use("/api/answers", answers);
  app.use("/api/ask", ask);
  app.use("/api", misc);
  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found." }));

  // One service in production: the API also serves the built frontend
  const dist = fileURLToPath(new URL("../../frontend/dist", import.meta.url));
  if (existsSync(dist)) {
    app.use(express.static(dist, { index: false, setHeaders: (res, path) => {
      if (path.includes("/assets/")) res.set("Cache-Control", "public, max-age=31536000, immutable");
    } }));
    app.get("/{*path}", (_req, res) => res.sendFile("index.html", { root: dist }));
  }

  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.name === "MulterError") {
      const message = error.code === "LIMIT_FILE_SIZE" ? "Each image must be under 1.4 MB." : "Attach at most 3 images.";
      return res.status(400).json({ error: message, fields: { images: message } });
    }
    const status = error.status || 500;
    if (status >= 500) console.error(error);
    res.status(status).json({ error: status >= 500 ? "Something went wrong on our side. Try again." : error.message, fields: error.fields });
  });
  return app;
}

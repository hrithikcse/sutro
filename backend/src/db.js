import { attachDatabasePool } from "@vercel/functions";
import mongoose from "mongoose";
import { config } from "./config.js";

let connecting;

// Serverless instances are reused between requests, so the connection is shared.
// A failed attempt is forgotten so the next request can try again.
export function connect() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  connecting ??= mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 5 })
    .then(() => { if (process.env.VERCEL) attachDatabasePool(mongoose.connection.getClient()); })
    .finally(() => { connecting = null; });
  return connecting;
}

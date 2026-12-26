import mongoose from "mongoose";
import { createApp } from "./app.js";
import { connect } from "./db.js";
import { aiEnabled } from "./ai/provider.js";
import { config } from "./config.js";

await connect();
const server = createApp().listen(config.port, () => {
  console.log(`Sutro is running on http://localhost:${config.port}`);
  console.log(aiEnabled() ? `Ask writes answers with ${config.ai.model}` : "No AI_API_KEY: Ask will quote sources instead of writing answers");
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(async () => {
    await mongoose.disconnect();
    process.exit(0);
  }));
}

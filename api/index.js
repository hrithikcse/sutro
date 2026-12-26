// Vercel runs this file as one function. Every /api/* request is rewritten here (see vercel.json).
import { createApp } from "../backend/src/app.js";

export default createApp();

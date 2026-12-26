// Creates the Atlas Vector Search index. Atlas only; optional until the library is large.
import mongoose from "mongoose";
import { config } from "../src/config.js";
import { Chunk } from "../src/models/index.js";

await mongoose.connect(config.mongoUri);
await Chunk.createCollection();
await Chunk.collection.createSearchIndex({
  name: "passages", type: "vectorSearch",
  definition: { fields: [
    { type: "vector", path: "embedding", numDimensions: config.ai.embedDim, similarity: "cosine" },
    { type: "filter", path: "kind" }, { type: "filter", path: "course" },
  ] },
});
console.log("Atlas is building the index. When it shows as Active, set ATLAS_VECTOR_INDEX=passages.");
await mongoose.disconnect();

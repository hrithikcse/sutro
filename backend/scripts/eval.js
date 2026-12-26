// Measures Ask on the sample library: does it find the right source, and does it stay quiet
// when the library has nothing? Run after `npm run seed`. Uses the AI provider if a key is set.
import mongoose from "mongoose";
import { config } from "../src/config.js";
import { answer } from "../src/ai/answer.js";
import { AskLog } from "../src/models/index.js";

const known = [
  ["how does an AVL tree stay balanced?", "Trees"], ["what happens when two keys collide in a hash table?", "Hash tables"],
  ["why does dijkstra fail with negative edges?", "Shortest paths"], ["difference between BFS and DFS", "Graph traversal"],
  ["what is a transitive dependency?", "Normalization"], ["dirty read vs phantom read", "Transactions"],
  ["left join vs inner join", "Joins"], ["when should I embed documents in mongodb", "Document databases"],
  ["three way handshake keno lage", "TCP"], ["is PUT idempotent?", "HTTP"], ["git rebase or merge?", "Git workflow"],
  ["memoization vs tabulation", "Dynamic programming"], ["why is heap construction linear", "Heaps"],
  ["worst case of quick sort", "Sorting"], ["what does the scrum master do", "Agile"], ["mutable default argument python", "Functions"],
  ["unit test vs integration test", "Testing"], ["when does an index slow down writes", "Indexing"],
  ["array ar linked list er parthokko", "Linked lists"], ["what does the controller do in MVC", "Design patterns"],
];
const unknown = [
  "how does a convolutional neural network work?", "what is the capital of France?", "explain RSA encryption", "how do I deploy to kubernetes?",
  "who won the 2022 world cup?", "what is a monad in haskell?", "how does paging work in an operating system?", "how to center a div in css",
  "what is the ohm's law formula", "how does a compiler do lexical analysis", "best biryani in Dhaka", "what is quantum entanglement",
];

const run = async (question) => {
  let last;
  for await (const event of answer({ question })) last = event;
  await AskLog.deleteOne({ _id: last.id });
  return last;
};

await mongoose.connect(config.mongoUri);
let right = 0, refused = 0;
for (const [question, topic] of known) {
  const { mode, sources } = await run(question);
  const ok = sources.some((s) => s.topic === topic);
  right += ok;
  if (!ok) console.log(`  missed   "${question}" expected ${topic}, got ${mode} ${sources.map((s) => s.topic)}`);
}
for (const question of unknown) {
  const { mode, sources } = await run(question);
  refused += mode === "missing";
  if (mode !== "missing") console.log(`  answered "${question}" from ${sources.map((s) => s.topic)}`);
}
console.log(`Cited the right topic: ${right}/${known.length}`);
console.log(`Stayed quiet when it should: ${refused}/${unknown.length}`);
await mongoose.disconnect();

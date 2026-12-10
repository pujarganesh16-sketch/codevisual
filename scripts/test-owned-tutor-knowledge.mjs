import assert from "node:assert/strict";
import {
  getOwnedKnowledgePackCatalog,
  getOwnedKnowledgeRuntimeStats,
  isOwnedKnowledgeDomainQuery,
  loadAllOwnedKnowledgeForTraining,
  retrieveOwnedKnowledge,
  selectOwnedKnowledgePacks,
} from "../src/ownedTutorKnowledgePacks.ts";
import { askOwnedTutor } from "../src/ownedTutorEngine.ts";

const catalog = getOwnedKnowledgePackCatalog();
assert.equal(catalog.length, 9, "the library should expose Python plus eight subject packs");
assert.ok(catalog.some((pack) => pack.id === "python" && pack.topicCount >= 30));
assert.ok(catalog.every((pack) => pack.topicCount > 0));

const all = await loadAllOwnedKnowledgeForTraining();
assert.ok(all.length >= 145, `expected at least 145 authored lessons, found ${all.length}`);
assert.equal(new Set(all.map((entry) => entry.title)).size, all.length, "lesson titles must be unique across packs");
assert.ok(all.every((entry) => entry.definition && entry.mechanism && entry.example && entry.expectedOutput), "each lesson must contain instructional content and an example");

const javascript = await retrieveOwnedKnowledge("Explain JavaScript promises and how then catch work", 5);
assert.ok(javascript.length > 0);
assert.match(javascript[0].title, /Promises/i);
assert.equal(javascript[0].codeLanguage, "javascript");

const css = await retrieveOwnedKnowledge("Explain the CSS box model with an example", 5);
assert.match(css[0]?.title ?? "", /box model/i);
assert.equal(css[0]?.codeLanguage, "css");

const sql = await retrieveOwnedKnowledge("How do SQL left joins work?", 5);
assert.match(sql[0]?.title ?? "", /JOIN/i);
assert.equal(sql[0]?.codeLanguage, "sql");

const algorithm = await retrieveOwnedKnowledge("Walk me through binary search complexity", 5);
assert.match(algorithm[0]?.title ?? "", /Binary search/i);

const structures = await retrieveOwnedKnowledge("Explain stack and queue data structures", 8);
assert.ok(structures.some((entry) => /Stacks/i.test(entry.title)));
assert.ok(structures.some((entry) => /Queues/i.test(entry.title)));

const computerScience = await retrieveOwnedKnowledge("What is the difference between a process and a thread?", 5);
assert.match(computerScience[0]?.title ?? "", /Processes and threads/i);

const software = await retrieveOwnedKnowledge("Explain Git rebase versus merge", 5);
assert.match(software[0]?.title ?? "", /Git rebase/i);

const machineLearning = await retrieveOwnedKnowledge("What is overfitting in machine learning?", 5);
assert.match(machineLearning[0]?.title ?? "", /Overfitting/i);

assert.ok(selectOwnedKnowledgePacks("Explain SQL joins").includes("sql"));
assert.ok(selectOwnedKnowledgePacks("Explain Python for loops").includes("python"));
assert.deepEqual(selectOwnedKnowledgePacks("Explain a for loop in JavaScript"), ["javascript"], "a JavaScript loop question must not load the Python pack");
assert.deepEqual(selectOwnedKnowledgePacks("Compare CSS grid and SQL joins").sort(), ["sql", "web"].sort());
assert.equal(isOwnedKnowledgeDomainQuery("What is a JavaScript closure?"), true);
assert.equal(isOwnedKnowledgeDomainQuery("What will the weather be tomorrow?"), false);
assert.equal(getOwnedKnowledgeRuntimeStats().topicCount, all.length);

const context = { code: "", output: "", status: "Ready", workspace: "AI Tutor" };
const javascriptAnswer = await askOwnedTutor({
  message: "Explain JavaScript promises with an example and output",
  history: [], level: "beginner", includeCode: false,
}, context);
assert.match(javascriptAnswer.reply, /Promises and asynchronous results/i);
assert.match(javascriptAnswer.reply, /```javascript/);

const sqlAnswer = await askOwnedTutor({
  message: "Explain SQL joins with a simple example",
  history: [], level: "beginner", includeCode: false,
}, context);
assert.match(sqlAnswer.reply, /JOIN types/i);
assert.match(sqlAnswer.reply, /```sql/);

const cssAnswer = await askOwnedTutor({
  message: "Explain CSS flexbox with an example",
  history: [], level: "beginner", includeCode: false,
}, context);
assert.match(cssAnswer.reply, /Flexbox layout/i);
assert.match(cssAnswer.reply, /```css/);

const unsupportedAnswer = await askOwnedTutor({
  message: "What will the weather be tomorrow?",
  history: [], level: "beginner", includeCode: false,
}, context);
assert.match(unsupportedAnswer.reply, /programming education/i);

console.log("CODEVISUAL scalable owned knowledge tests passed.");
console.log(`Knowledge library: ${catalog.length} subject packs, ${all.length} authored topics.`);
console.log("JavaScript, CSS, SQL, algorithms, data structures, CS, software engineering, and ML retrieval passed.");
console.log("On-demand pack loading, offline training loader, domain-aware routing, and end-to-end JavaScript/SQL/CSS answers passed.");

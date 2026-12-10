import assert from "node:assert/strict";
import {
  addOwnedKnowledgeDuplicateIndexEntry,
  createOwnedKnowledgeDuplicateIndex,
  findOwnedKnowledgeDuplicate,
  findOwnedKnowledgeDuplicateInIndex,
  fingerprintOwnedKnowledgeEntry,
  listOwnedKnowledgeEntries,
  normalizeOwnedKnowledgeEntry,
  parseOwnedKnowledgeBundle,
  OWNED_KNOWLEDGE_IMPORT_LIMITS,
} from "../src/ownedKnowledgeManager.ts";

const validEntry = {
  category: "JavaScript Fundamentals",
  title: "Promise basics",
  keywords: ["promise", "async", "then", "JavaScript"],
  definition: "A Promise represents the eventual completion or failure of an asynchronous operation.",
  purpose: "Promises let code coordinate asynchronous work without deeply nested callbacks.",
  problem: "An operation may finish after the function that started it has returned.",
  mechanism: "A promise starts pending and eventually becomes fulfilled or rejected; handlers observe its result.",
  syntax: "const result = fetchData();\nresult.then(value => console.log(value));",
  example: "Promise.resolve(3).then(value => console.log(value));",
  expectedOutput: "3",
  applications: "Network requests, file operations, timers, and asynchronous workflows.",
  commonMistakes: "Forgetting to return a promise from a handler or failing to handle rejection.",
  related: "async/await, event loop, microtasks, error handling.",
  advanced: "Promise chaining flattens returned thenables and schedules reactions as microtasks.",
  codeLanguage: "javascript",
};

const normalized = normalizeOwnedKnowledgeEntry({
  ...validEntry,
  title: "  Promise basics  ",
  example: "Promise.resolve(3).then(value => console.log(value));\r\n",
  keywords: ["promise", "async", "promise", "then"],
});
assert.equal(normalized.title, "Promise basics");
assert.equal(normalized.example.endsWith("\n"), false);
assert.equal(normalized.keywords.length, 3, "keywords must be deduplicated");
assert.match(fingerprintOwnedKnowledgeEntry(normalized), /^[a-f0-9]{16}$/);

assert.throws(() => normalizeOwnedKnowledgeEntry({ ...validEntry, title: "" }), /title cannot be empty/i);
assert.throws(() => normalizeOwnedKnowledgeEntry({ ...validEntry, keywords: [] }), /keywords must contain/i);
assert.throws(() => normalizeOwnedKnowledgeEntry({ ...validEntry, codeLanguage: "powershell" }), /Unsupported codeLanguage/i);
assert.throws(() => normalizeOwnedKnowledgeEntry({ ...validEntry, definition: "<script>alert(1)</script>" }), /raw HTML/i);
assert.throws(() => normalizeOwnedKnowledgeEntry({ ...validEntry, applications: "javascript:alert(1)" }), /unsafe script or data URL/i);
assert.throws(() => normalizeOwnedKnowledgeEntry({ ...validEntry, definition: "<p>Raw markup is not allowed in lesson prose.</p>" }), /raw HTML/i);
assert.doesNotThrow(() => normalizeOwnedKnowledgeEntry({
  ...validEntry,
  definition: "A comparison such as x < y and y > z checks two relational conditions.",
}), "ordinary comparison operators in prose must not be mistaken for HTML tags");
assert.throws(() => normalizeOwnedKnowledgeEntry({ ...validEntry, example: "x".repeat(7_100) }), /character limit/i);
assert.throws(() => normalizeOwnedKnowledgeEntry({ ...validEntry, example: "```javascript\nalert(1)\n```" }), /code-fence markers/i, "stored code must not inject formatter fences");

const htmlEntry = normalizeOwnedKnowledgeEntry({
  ...validEntry,
  category: "HTML Fundamentals",
  title: "Semantic HTML elements",
  keywords: ["html", "semantic", "main", "article"],
  definition: "Semantic HTML elements describe the meaning and structure of page content.",
  syntax: "<main>\n  <article>Lesson</article>\n</main>",
  example: "<main>\n  <article>Welcome</article>\n</main>",
  expectedOutput: "<main><article>Welcome</article></main>",
  codeLanguage: "html",
});
assert.match(htmlEntry.example, /<article>/, "HTML code examples must allow markup inside code fields");
assert.equal(htmlEntry.codeLanguage, "html");

assert.deepEqual(
  findOwnedKnowledgeDuplicate(normalized, [{ entry: normalized }]),
  { kind: "exact", title: "Promise basics", similarity: 1 },
);
const similar = normalizeOwnedKnowledgeEntry({
  ...normalized,
  title: "Promise basic concepts",
  definition: normalized.definition.replace("eventual completion", "eventual result"),
});
const nearDuplicate = findOwnedKnowledgeDuplicate(similar, [{ entry: normalized }]);
assert.ok(nearDuplicate?.kind === "near", "similar lessons should be flagged for review");
assert.ok(nearDuplicate.similarity >= 0.84);
assert.equal(findOwnedKnowledgeDuplicate(validEntry, []), null);

const duplicateIndex = createOwnedKnowledgeDuplicateIndex([{ entry: normalized }]);
assert.equal(findOwnedKnowledgeDuplicateInIndex(normalized, duplicateIndex)?.kind, "exact");
assert.equal(findOwnedKnowledgeDuplicateInIndex(similar, duplicateIndex)?.kind, "near");
const distinctEntry = normalizeOwnedKnowledgeEntry({
  ...validEntry,
  title: "JavaScript event delegation",
  keywords: ["event delegation", "DOM", "listener"],
  definition: "Event delegation handles events through a shared ancestor instead of attaching a handler to every child.",
});
assert.equal(findOwnedKnowledgeDuplicateInIndex(distinctEntry, duplicateIndex), null);
addOwnedKnowledgeDuplicateIndexEntry(distinctEntry, duplicateIndex);
assert.equal(findOwnedKnowledgeDuplicateInIndex(distinctEntry, duplicateIndex)?.kind, "exact");

const bundle = {
  format: "codevisual-owned-knowledge",
  schemaVersion: 1,
  entries: [{ subjectId: "javascript", entry: validEntry, provenance: { sourceName: "CODEVISUAL authored", license: "Original" } }],
};
const parsed = parseOwnedKnowledgeBundle(JSON.stringify(bundle));
assert.equal(parsed.length, 1);
assert.equal(parsed[0].subjectId, "javascript");
assert.equal(parsed[0].provenance.sourceName, "CODEVISUAL authored");
assert.equal(parsed[0].entry.title, "Promise basics");

assert.throws(() => parseOwnedKnowledgeBundle("not json"), /not valid JSON/i);
assert.throws(() => parseOwnedKnowledgeBundle(JSON.stringify({ ...bundle, schemaVersion: 2 })), /schema version/i);
assert.throws(() => parseOwnedKnowledgeBundle(JSON.stringify({ ...bundle, entries: [{ subjectId: "ollama", entry: validEntry }] })), /unsupported subjectId/i);
assert.throws(() => parseOwnedKnowledgeBundle(JSON.stringify({ ...bundle, entries: [{ subjectId: "javascript", entry: validEntry, provenance: { referenceUrl: "https://user:secret@example.com" } }] })), /embedded credentials/i);
assert.throws(() => parseOwnedKnowledgeBundle(JSON.stringify({ ...bundle, entries: [{ subjectId: "javascript", entry: validEntry }, { subjectId: "javascript", entry: validEntry }] })), /duplicates an earlier lesson/i);
assert.deepEqual(await listOwnedKnowledgeEntries("python"), [], "Node-side corpus validation must not require IndexedDB");
assert.equal(OWNED_KNOWLEDGE_IMPORT_LIMITS.maxEntries, 5_000, "browser import/export capacity must match the managed library record cap");
assert.equal(OWNED_KNOWLEDGE_IMPORT_LIMITS.maxBundleBytes, 45 * 1024 * 1024);
assert.equal(OWNED_KNOWLEDGE_IMPORT_LIMITS.maxManagedBytes, 40 * 1024 * 1024);

console.log("CODEVISUAL knowledge manager validation tests passed.");
console.log("Schema validation, safe HTML code examples, formatter-fence rejection, unsafe-content rejection, indexed exact/near duplicate detection, byte-accurate limits, provenance validation, and serverless fallback passed.");

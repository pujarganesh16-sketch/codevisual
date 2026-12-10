import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const training = path.join(root, "training");
const readJsonl = (name) => fs.readFileSync(path.join(training, name), "utf8").trim().split(/\r?\n/).map((line) => JSON.parse(line));
const train = readJsonl("owned-tutor-dialogue-train.jsonl");
const evaluation = readJsonl("owned-tutor-dialogue-eval.jsonl");
const tokenizer = JSON.parse(fs.readFileSync(path.join(training, "owned-tutor-tokenizer.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(training, "owned-tutor-corpus-manifest.json"), "utf8"));

assert.ok(train.length >= 150, "training corpus needs at least 150 supervised examples");
assert.ok(evaluation.length >= 30, "evaluation corpus needs at least 30 examples");
assert.ok(train.every((item) => item.prompt.trim() && item.response.trim() && item.topic && item.task), "every record must have prompt, response, topic, and task");
assert.equal(new Set([...train, ...evaluation].map((item) => item.id)).size, train.length + evaluation.length, "dialogue IDs must be unique");
assert.equal(new Set(train.map((item) => item.topic)).size + new Set(evaluation.map((item) => item.topic)).size, manifest.sourceTopics, "topic-level train/evaluation split must remain disjoint");
assert.ok(evaluation.every((item) => !train.some((candidate) => candidate.topic === item.topic)), "held-out topics must not appear in training data");
assert.equal(tokenizer.format, "codevisual-byte-bpe-v1");
assert.equal(tokenizer.baseVocabularySize, 260);
assert.ok(tokenizer.merges.length >= 100, "tokenizer should learn frequent byte-pair merges");
assert.equal(tokenizer.vocabularySize, tokenizer.baseVocabularySize + tokenizer.merges.length);
assert.equal(manifest.trainingExamples, train.length);
assert.equal(manifest.evaluationExamples, evaluation.length);
assert.ok(train.some((item) => item.task === "worked_example" && item.response.includes("Expected output")));
assert.ok(train.some((item) => item.task === "common_mistakes"));

console.log("CODEVISUAL owned dialogue corpus tests passed.");
console.log(`Supervised dialogue pairs: ${train.length + evaluation.length}; topic-isolated evaluation pairs: ${evaluation.length}.`);
console.log(`First-party tokenizer vocabulary: ${tokenizer.vocabularySize}; learned merges: ${tokenizer.merges.length}.`);
console.log("No held-out topic leakage detected.");

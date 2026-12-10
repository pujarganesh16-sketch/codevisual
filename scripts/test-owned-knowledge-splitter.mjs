import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseOwnedKnowledgeBundle } from "../src/ownedKnowledgeManager.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "codevisual-owned-knowledge-splitter-"));
const splitter = path.join(root, "scripts", "split-owned-knowledge-bundle.mjs");
const inputPath = path.join(tempRoot, "large-export.json");
const outputPath = path.join(tempRoot, "split-output");
const run = (input, output) => spawnSync(process.execPath, ["--experimental-strip-types", splitter, input, output], {
  cwd: root, encoding: "utf8", timeout: 30_000,
});

try {
  const entries = Array.from({ length: 501 }, (_, index) => ({
    subjectId: "javascript",
    provenance: { sourceName: "CODEVISUAL splitter test", license: "Original test content" },
    entry: {
      category: "JavaScript Testing",
      title: `Splitter Test ${index + 1}: Unique Lesson`,
      keywords: [`splitter-${index + 1}`, "batching", "knowledge publishing"],
      definition: `This unique lesson ${index + 1} explains a deterministic technique for organizing and publishing a large programming knowledge library.`,
      purpose: "It validates that larger knowledge exports can be split into bounded reviewable release bundles.",
      problem: "A single export may exceed the repository publisher's per-operation entry limit.",
      mechanism: "The splitter fills a batch until it reaches the configured entry or UTF-8 byte boundary, then starts another batch.",
      syntax: "const batch = lessons.slice(start, end);",
      example: `const lessonNumber = ${index + 1};\nconsole.log(lessonNumber);`,
      expectedOutput: String(index + 1),
      applications: "Offline knowledge publishing and dataset curation.",
      commonMistakes: "Assuming a large export can be published in one operation.",
      related: "Knowledge bundles, release batches, JSON validation, checksums.",
      advanced: "A manifest records batch sizes, topic counts, and SHA-256 hashes for integrity checks.",
      codeLanguage: "javascript",
    },
  }));
  fs.writeFileSync(inputPath, JSON.stringify({ format: "codevisual-owned-knowledge", schemaVersion: 1, entries }));

  const result = run(inputPath, outputPath);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /Split 501 lessons into 2 publishable knowledge batches/);
  const manifest = JSON.parse(fs.readFileSync(path.join(outputPath, "manifest.json"), "utf8"));
  assert.equal(manifest.sourceEntries, 501);
  assert.equal(manifest.batchCount, 2);
  assert.equal(manifest.batches[0].entries, 500);
  assert.equal(manifest.batches[1].entries, 1);

  let recovered = 0;
  for (const batch of manifest.batches) {
    const file = path.join(outputPath, batch.filename);
    const content = fs.readFileSync(file, "utf8");
    assert.ok(Buffer.byteLength(content, "utf8") <= 3 * 1024 * 1024);
    assert.equal(crypto.createHash("sha256").update(content, "utf8").digest("hex"), batch.sha256);
    const parsed = parseOwnedKnowledgeBundle(content);
    assert.equal(parsed.length, batch.entries);
    recovered += parsed.length;
  }
  assert.equal(recovered, 501);

  const noOverwrite = run(inputPath, outputPath);
  assert.notEqual(noOverwrite.status, 0);
  assert.match(noOverwrite.stderr, /Refusing to overwrite an existing output folder/i);
  assert.equal(JSON.parse(fs.readFileSync(path.join(outputPath, "manifest.json"), "utf8")).sourceEntries, 501);

  const bySizeInput = path.join(tempRoot, "size-boundary-export.json");
  const longEntries = Array.from({ length: 160 }, (_, index) => ({
    subjectId: "javascript",
    provenance: { sourceName: "CODEVISUAL splitter size test", license: "Original test content" },
    entry: {
      category: "JavaScript Scale Testing",
      title: `Large Lesson ${index + 1}: UTF-8 Batch Size Boundary`,
      keywords: [`large-lesson-${index + 1}`, "batch-size", "utf8", "publishing"],
      definition: "D".repeat(2_400),
      purpose: "P".repeat(1_600),
      problem: "B".repeat(1_600),
      mechanism: "M".repeat(2_400),
      syntax: "S".repeat(2_400),
      example: "E".repeat(2_400),
      expectedOutput: "O".repeat(1_600),
      applications: "A".repeat(1_600),
      commonMistakes: "C".repeat(1_600),
      related: "R".repeat(900),
      advanced: "V".repeat(2_400),
      codeLanguage: "javascript",
    },
  }));
  fs.writeFileSync(bySizeInput, JSON.stringify({ format: "codevisual-owned-knowledge", schemaVersion: 1, entries: longEntries }));
  const bySizeOutput = path.join(tempRoot, "size-split-output");
  const sizeSplit = run(bySizeInput, bySizeOutput);
  assert.equal(sizeSplit.status, 0, sizeSplit.stderr || sizeSplit.stdout);
  const sizeManifest = JSON.parse(fs.readFileSync(path.join(bySizeOutput, "manifest.json"), "utf8"));
  assert.ok(sizeManifest.batchCount > 1, "the byte-size cap should split a bundle before the 500-entry cap");
  assert.ok(sizeManifest.batches.every((batch) => batch.entries < 500 && batch.bytes <= 3 * 1024 * 1024));
  assert.equal(sizeManifest.batches.reduce((sum, batch) => sum + batch.entries, 0), 160);

  const help = spawnSync(process.execPath, ["--experimental-strip-types", splitter, "--help"], {
    cwd: root, encoding: "utf8", timeout: 30_000,
  });
  assert.equal(help.status, 0, help.stderr || help.stdout);
  assert.match(help.stdout, /500 lessons and 3 MiB/);

  console.log("CODEVISUAL owned knowledge splitter tests passed.");
  console.log("501-entry count split, independent 3 MiB byte-boundary split, output bundle revalidation, SHA-256 verification, no-overwrite protection, and help exit status passed.");
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}

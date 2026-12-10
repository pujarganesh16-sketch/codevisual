import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "codevisual-owned-knowledge-publisher-"));
const cliSource = path.join(sourceRoot, "scripts", "ingest-owned-knowledge.mjs");
const cliTarget = path.join(tempRoot, "scripts", "ingest-owned-knowledge.mjs");
const subjectModulesSource = path.join(sourceRoot, "src", "ownedKnowledgePacks");
const subjectModulesTarget = path.join(tempRoot, "src", "ownedKnowledgePacks");
const unique = `${process.pid}-${Date.now()}`;
const topicTitle = `CODEVISUAL Publisher Test ${unique}: Async Generator Backpressure`;
const baseEntry = {
  category: "JavaScript Testing",
  title: topicTitle,
  keywords: [`publisher-fixture-${unique}`, "async generator backpressure", "bounded queue", "demand driven stream"],
  definition: "Backpressure lets a consumer control the rate at which an asynchronous producer supplies values.",
  purpose: "It keeps streaming pipelines from accumulating unlimited pending work.",
  problem: "When a producer is faster than its consumer, queued items can consume increasing amounts of memory.",
  mechanism: "An async generator yields one item and pauses until the consumer requests the next item, so production follows demand.",
  syntax: "async function* values() {\n  yield await loadNext();\n}",
  example: "async function* values() {\n  yield 1;\n  yield 2;\n}\n\nfor await (const value of values()) {\n  console.log(value);\n}",
  expectedOutput: "1\n2",
  applications: "Streaming pipelines, paginated APIs, bounded queues, and resource-aware data processing.",
  commonMistakes: "Collecting every value into an unbounded array before yielding it defeats demand-driven flow control.",
  related: "Async iterators, async generators, streams, queues, cancellation, and demand-driven processing.",
  advanced: "Robust stream consumers combine bounded buffering with cancellation and explicit error propagation.",
  codeLanguage: "javascript",
};

function writeBundle(filename, entries, provenance = { sourceName: "Publisher integration test", license: "Original test content" }) {
  const file = path.join(tempRoot, filename);
  fs.writeFileSync(file, JSON.stringify({
    format: "codevisual-owned-knowledge",
    schemaVersion: 1,
    entries: entries.map((entry) => ({
      subjectId: "javascript",
      provenance,
      entry,
    })),
  }, null, 2));
  return file;
}

function runCli(bundle, extraArgs = []) {
  return spawnSync(process.execPath, ["--experimental-strip-types", cliTarget, bundle, ...extraArgs], {
    cwd: tempRoot,
    encoding: "utf8",
    timeout: 30_000,
  });
}

try {
  fs.mkdirSync(path.join(tempRoot, "src"), { recursive: true });
  fs.mkdirSync(path.join(tempRoot, "scripts"), { recursive: true });
  fs.copyFileSync(cliSource, cliTarget);
  fs.copyFileSync(path.join(sourceRoot, "src", "ownedKnowledgeManager.ts"), path.join(tempRoot, "src", "ownedKnowledgeManager.ts"));
  fs.copyFileSync(path.join(sourceRoot, "src", "ownedTutorKnowledge.ts"), path.join(tempRoot, "src", "ownedTutorKnowledge.ts"));
  fs.copyFileSync(path.join(sourceRoot, "src", "ownedTutorKnowledgePacks.ts"), path.join(tempRoot, "src", "ownedTutorKnowledgePacks.ts"));
  fs.cpSync(subjectModulesSource, subjectModulesTarget, { recursive: true });

  const registryPath = path.join(subjectModulesTarget, "imported.ts");
  const originalRegistry = fs.readFileSync(registryPath, "utf8");
  const importedDirectory = path.join(subjectModulesTarget, "imported");
  const originalShardNames = fs.existsSync(importedDirectory) ? fs.readdirSync(importedDirectory).sort() : [];
  const originalJavascriptCount = Number(originalRegistry.match(/\bjavascript:\s*(\d+),/)?.[1] ?? 0);
  const initialFixture = writeBundle("one-lesson.json", [baseEntry]);

  const validation = runCli(initialFixture);
  assert.equal(validation.status, 0, validation.stderr || validation.stdout);
  assert.match(validation.stdout, /Validation only\. No project knowledge files were changed\./);
  assert.equal(fs.readFileSync(registryPath, "utf8"), originalRegistry, "validation-only mode must not mutate the registry");

  const publication = runCli(initialFixture, ["--publish"]);
  assert.equal(publication.status, 0, publication.stderr || publication.stdout);
  assert.match(publication.stdout, /Published 1 first-party lessons into 1 lazy-loaded TypeScript shard/);
  const publishedRegistry = fs.readFileSync(registryPath, "utf8");
  assert.notEqual(publishedRegistry, originalRegistry);
  const publishedShardNames = fs.readdirSync(importedDirectory).sort();
  const addedShardNames = publishedShardNames.filter((name) => !originalShardNames.includes(name));
  assert.equal(addedShardNames.length, 1, "a single small lesson batch should create exactly one lazy-loaded shard");
  assert.ok(publishedRegistry.includes(addedShardNames[0]), "registry must reference the newly published shard");
  assert.match(publishedRegistry, new RegExp(`javascript:\\s*${originalJavascriptCount + 1},`));

  const runtimeScript = `import { retrieveOwnedKnowledge, loadAllOwnedKnowledgeForTraining } from "./src/ownedTutorKnowledgePacks.ts";\nconst expected = ${JSON.stringify(topicTitle)};\nconst found = await retrieveOwnedKnowledge(${JSON.stringify(`publisher-fixture-${unique} async generator backpressure bounded queue`)}, 5);\nif (!found.some((item) => item.title === expected)) process.exit(3);\nconst all = await loadAllOwnedKnowledgeForTraining();\nif (!all.some((item) => item.title === expected)) process.exit(4);\nconsole.log("Published knowledge loaded and retrieved; total=" + all.length + ".");`;
  const runtimeCheck = spawnSync(process.execPath, [
    "--experimental-strip-types", "--input-type=module", "-e", runtimeScript,
  ], { cwd: tempRoot, encoding: "utf8", timeout: 30_000 });
  assert.equal(runtimeCheck.status, 0, runtimeCheck.stderr || runtimeCheck.stdout);
  assert.match(runtimeCheck.stdout, /Published knowledge loaded and retrieved/);

  const registryBeforeRejectedPublish = fs.readFileSync(registryPath, "utf8");
  const shardNamesBeforeRejectedPublish = fs.readdirSync(importedDirectory).sort();
  const noLicenseBundle = writeBundle("no-license.json", [{ ...baseEntry, title: `${topicTitle} Without License` }], { sourceName: "Unspecified source" });
  const noLicenseResult = runCli(noLicenseBundle, ["--publish"]);
  assert.notEqual(noLicenseResult.status, 0);
  assert.match(noLicenseResult.stderr, /requires an explicit license or permission note/i);
  assert.equal(fs.readFileSync(registryPath, "utf8"), registryBeforeRejectedPublish, "publishing without license metadata must not change the registry");
  assert.deepEqual(fs.readdirSync(importedDirectory).sort(), shardNamesBeforeRejectedPublish, "publishing without license metadata must not create shards");

  const sameTitleDifferentContent = { ...baseEntry, definition: `${baseEntry.definition} This sentence is additional test wording.` };
  const duplicateTitleBundle = writeBundle("duplicate-title.json", [sameTitleDifferentContent]);
  const duplicateTitleResult = runCli(duplicateTitleBundle, ["--publish"]);
  assert.notEqual(duplicateTitleResult.status, 0);
  assert.match(duplicateTitleResult.stderr, /already exists/);
  assert.equal(fs.readFileSync(registryPath, "utf8"), registryBeforeRejectedPublish, "rejected publication must not change the registry");
  assert.deepEqual(fs.readdirSync(importedDirectory).sort(), shardNamesBeforeRejectedPublish, "rejected publication must not create shards");

  const nearEntry = { ...baseEntry, title: `${topicTitle} Patterns` };
  const nearBundle = writeBundle("near-duplicate.json", [nearEntry]);
  const nearRejected = runCli(nearBundle, ["--publish"]);
  assert.notEqual(nearRejected.status, 0);
  assert.match(nearRejected.stderr, /Possible near-duplicate/);
  assert.equal(fs.readFileSync(registryPath, "utf8"), registryBeforeRejectedPublish);

  const nearAllowed = runCli(nearBundle, ["--publish", "--allow-near-duplicates"]);
  assert.equal(nearAllowed.status, 0, nearAllowed.stderr || nearAllowed.stdout);
  assert.match(nearAllowed.stdout, /Published 1 first-party lessons/);

  const help = spawnSync(process.execPath, ["--experimental-strip-types", cliTarget, "--help"], {
    cwd: tempRoot, encoding: "utf8", timeout: 30_000,
  });
  assert.equal(help.status, 0, help.stderr || help.stdout);
  assert.match(help.stdout, /Usage:/);

  console.log("CODEVISUAL offline knowledge publisher integration tests passed.");
  console.log("Validation-only mode, lazy shard publishing, runtime retrieval, training loader, license/provenance enforcement, duplicate rejection, opt-in near-duplicate publishing, and help exit status passed.");
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}

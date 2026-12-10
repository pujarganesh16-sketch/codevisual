import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseOwnedKnowledgeBundle } from "../src/ownedKnowledgeManager.ts";

const MAX_INPUT_BYTES = 45 * 1024 * 1024;
const MAX_BATCH_BYTES = 3 * 1024 * 1024;
const MAX_BATCH_ENTRIES = 500;
const args = process.argv.slice(2);

function showHelp() {
  process.stdout.write([
    "CODEVISUAL Owned Knowledge — split one browser export into publishable offline batches",
    "",
    "Usage:",
    '  npm.cmd run knowledge:split -- "path\\to\\export.json" "path\\to\\output-folder"',
    "",
    "Each output bundle is capped at 500 lessons and 3 MiB. Existing output folders are never overwritten.",
  ].join("\n"));
}

if (args.includes("--help") || args.includes("-h")) {
  showHelp();
  process.exit(0);
}

if (args.length !== 2 || args.some((value) => value.startsWith("--"))) {
  showHelp();
  process.exit(2);
}

const inputPath = path.resolve(args[0]);
const outputPath = path.resolve(args[1]);
if (!fs.existsSync(inputPath) || !fs.statSync(inputPath).isFile()) {
  throw new Error(`Input bundle not found: ${inputPath}`);
}
if (inputPath === outputPath || outputPath.startsWith(`${inputPath}${path.sep}`)) {
  throw new Error("The output folder must be separate from the input file.");
}
if (fs.existsSync(outputPath)) {
  throw new Error(`Refusing to overwrite an existing output folder: ${outputPath}`);
}
const inputBytes = fs.statSync(inputPath).size;
if (inputBytes > MAX_INPUT_BYTES) {
  throw new Error("The input bundle exceeds the 45 MiB browser export limit.");
}

const sourceItems = parseOwnedKnowledgeBundle(fs.readFileSync(inputPath, "utf8"));
const exportedAt = new Date().toISOString();
const header = `{"format":"codevisual-owned-knowledge","schemaVersion":1,"exportedAt":${JSON.stringify(exportedAt)},"entries":[`;
const footer = "]}\n";
const emptyBundleBytes = Buffer.byteLength(header + footer, "utf8");

const batches = [];
let currentItems = [];
let currentSerialized = [];
let currentBytes = emptyBundleBytes;

function finishBatch() {
  if (!currentItems.length) return;
  const serialized = `${header}${currentSerialized.join(",")}${footer}`;
  const bytes = Buffer.byteLength(serialized, "utf8");
  if (bytes > MAX_BATCH_BYTES || currentItems.length > MAX_BATCH_ENTRIES) {
    throw new Error("Internal batch sizing check failed; no output files were written.");
  }
  const subjectCounts = {};
  for (const item of currentItems) subjectCounts[item.subjectId] = (subjectCounts[item.subjectId] ?? 0) + 1;
  const digest = crypto.createHash("sha256").update(serialized, "utf8").digest("hex");
  batches.push({ serialized, entries: currentItems.length, bytes, subjectCounts, sha256: digest });
  currentItems = [];
  currentSerialized = [];
  currentBytes = emptyBundleBytes;
}

for (const item of sourceItems) {
  const serializedItem = JSON.stringify(item);
  const itemBytes = Buffer.byteLength(serializedItem, "utf8");
  const separatorBytes = currentItems.length ? 1 : 0;
  const wouldExceedCount = currentItems.length >= MAX_BATCH_ENTRIES;
  const wouldExceedBytes = currentBytes + separatorBytes + itemBytes > MAX_BATCH_BYTES;
  if (currentItems.length && (wouldExceedCount || wouldExceedBytes)) finishBatch();
  const freshSeparatorBytes = currentItems.length ? 1 : 0;
  if (currentBytes + freshSeparatorBytes + itemBytes > MAX_BATCH_BYTES) {
    throw new Error(`Lesson '${item.entry.title}' cannot fit into a 3 MiB publish batch.`);
  }
  currentItems.push(item);
  currentSerialized.push(serializedItem);
  currentBytes += freshSeparatorBytes + itemBytes;
}
finishBatch();

const outputParent = path.dirname(outputPath);
fs.mkdirSync(outputParent, { recursive: true });
const tempDirectory = fs.mkdtempSync(path.join(outputParent, `.${path.basename(outputPath)}.tmp-`));
try {
  const manifest = {
    format: "codevisual-owned-knowledge-batch-manifest",
    schemaVersion: 1,
    sourceFile: path.basename(inputPath),
    sourceEntries: sourceItems.length,
    batchCount: batches.length,
    maximumBatchEntries: MAX_BATCH_ENTRIES,
    maximumBatchBytes: MAX_BATCH_BYTES,
    batches: [],
  };

  batches.forEach((batch, index) => {
    const filename = `knowledge-batch-${String(index + 1).padStart(3, "0")}.json`;
    fs.writeFileSync(path.join(tempDirectory, filename), batch.serialized, { encoding: "utf8", flag: "wx" });
    manifest.batches.push({
      filename,
      entries: batch.entries,
      bytes: batch.bytes,
      sha256: batch.sha256,
      subjectCounts: batch.subjectCounts,
    });
  });
  fs.writeFileSync(path.join(tempDirectory, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  fs.renameSync(tempDirectory, outputPath);
} catch (error) {
  fs.rmSync(tempDirectory, { recursive: true, force: true });
  throw error;
}

process.stdout.write(`\nSplit ${sourceItems.length} lessons into ${batches.length} publishable knowledge batches.\n`);
process.stdout.write(`Output folder: ${outputPath}\n`);
process.stdout.write("Every batch is at most 500 lessons / 3 MiB and includes a SHA-256 checksum in manifest.json.\n");
process.stdout.write("No existing files were overwritten; no network request or dependency was used.\n");
process.stdout.write("Next: npm.cmd run knowledge:publish -- \"<batch-file>\" for each reviewed batch.\n");

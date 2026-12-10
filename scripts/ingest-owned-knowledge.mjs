import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  addOwnedKnowledgeDuplicateIndexEntry,
  createOwnedKnowledgeDuplicateIndex,
  findOwnedKnowledgeDuplicateInIndex,
  parseOwnedKnowledgeBundle,
} from "../src/ownedKnowledgeManager.ts";
import {
  loadAllOwnedKnowledgeForTraining,
  loadOwnedKnowledgePackForTraining,
} from "../src/ownedTutorKnowledgePacks.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const inputPath = args.find((value) => !value.startsWith("--"));
const publish = args.includes("--publish");
const allowNearDuplicates = args.includes("--allow-near-duplicates");
const normalizeIndex = args.indexOf("--normalize");
const normalizedOutput = normalizeIndex >= 0 ? args[normalizeIndex + 1] : null;
const publishOptions = new Set(["--publish", "--allow-near-duplicates", "--normalize", "--help", "-h"]);
const unknownOptions = args.filter((value) => value.startsWith("--") && !publishOptions.has(value));
if (unknownOptions.length) throw new Error(`Unknown option(s): ${unknownOptions.join(", ")}`);
if (normalizeIndex >= 0 && !normalizedOutput) throw new Error("--normalize requires an output JSON path.");

function replaceRegistryFile(tempPath, targetPath) {
  try {
    fs.renameSync(tempPath, targetPath);
    return;
  } catch (error) {
    if (!error || !["EEXIST", "EPERM", "EACCES"].includes(error.code)) throw error;
  }

  // Windows filesystems may refuse to rename a file over an existing target.
  // Move the prior registry aside, install the new one, and restore on failure.
  const backupPath = `${targetPath}.${process.pid}.${Date.now()}.bak`;
  fs.renameSync(targetPath, backupPath);
  try {
    fs.renameSync(tempPath, targetPath);
  } catch (error) {
    try {
      fs.renameSync(backupPath, targetPath);
    } catch (restoreError) {
      const installFailure = new Error(
        `Could not install the new knowledge registry (${error instanceof Error ? error.message : String(error)}).`,
        { cause: error },
      );
      throw new Error(
        `${installFailure.message} The previous registry remains preserved at '${backupPath}' because automatic restoration also failed (${restoreError instanceof Error ? restoreError.message : String(restoreError)}).`,
        { cause: restoreError },
      );
    }
    throw error;
  }
  try { fs.rmSync(backupPath, { force: true }); } catch { /* Keep the backup rather than fail a successful publish. */ }
}

function showHelp() {
  process.stdout.write([
    "CODEVISUAL Owned Knowledge — validate and publish a first-party knowledge bundle",
    "",
    "Usage:",
    "  npm.cmd run knowledge:validate -- <bundle.json>",
    "  npm.cmd run knowledge:validate -- <bundle.json> --normalize <normalized.json>",
    "  npm.cmd run knowledge:publish -- <bundle.json>",
    "  npm.cmd run knowledge:publish -- <bundle.json> --allow-near-duplicates",
    "",
    "Validation is offline. Publishing creates lazy-loaded, first-party TypeScript knowledge shards in src/ownedKnowledgePacks/imported/.",
  ].join("\n"));
}

if (args.includes("--help") || args.includes("-h")) {
  showHelp();
  process.exit(0);
}
if (!inputPath) {
  showHelp();
  process.exit(2);
}

const absoluteInput = path.resolve(inputPath);
if (!fs.existsSync(absoluteInput) || !fs.statSync(absoluteInput).isFile()) {
  throw new Error(`Input file not found: ${absoluteInput}`);
}
const bundleBytes = fs.statSync(absoluteInput).size;
const maxBytes = publish ? 3 * 1024 * 1024 : 45 * 1024 * 1024;
if (bundleBytes > maxBytes) {
  if (publish) throw new Error("Repository publishing batches are limited to 3 MB. Split the local knowledge export into smaller subject batches before publishing.");
  throw new Error("Knowledge validation bundles are limited to 45 MB.");
}
const items = parseOwnedKnowledgeBundle(fs.readFileSync(absoluteInput, "utf8"));
if (publish && items.length > 500) {
  throw new Error("Repository publishing batches are limited to 500 lessons. Split the export into smaller batches.");
}
const bySubject = new Map();
for (const item of items) bySubject.set(item.subjectId, (bySubject.get(item.subjectId) ?? 0) + 1);

process.stdout.write("\nCODEVISUAL knowledge bundle validated.\n");
process.stdout.write(`New entries in bundle: ${items.length}\n`);
for (const [subject, count] of [...bySubject.entries()].sort(([left], [right]) => left.localeCompare(right))) {
  process.stdout.write(`  ${subject}: ${count}\n`);
}

if (normalizedOutput) {
  const absoluteOutput = path.resolve(normalizedOutput);
  if (absoluteInput === absoluteOutput) throw new Error("Input and output paths must be different.");
  if (fs.existsSync(absoluteOutput)) throw new Error(`Refusing to overwrite existing output: ${absoluteOutput}`);
  fs.mkdirSync(path.dirname(absoluteOutput), { recursive: true });
  const normalizedBundle = {
    format: "codevisual-owned-knowledge",
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    entries: items,
  };
  fs.writeFileSync(absoluteOutput, `${JSON.stringify(normalizedBundle, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  process.stdout.write(`Normalized bundle: ${absoluteOutput}\n`);
}

if (!publish) {
  process.stdout.write("Validation only. No project knowledge files were changed.\n");
  process.exit(0);
}

const allExisting = await loadAllOwnedKnowledgeForTraining();
const globalTitles = new Set(allExisting.map((entry) => entry.title.toLocaleLowerCase().normalize("NFKC").replace(/\s+/g, " ").trim()));
const duplicateIndexes = new Map();
for (const subjectId of bySubject.keys()) {
  const entries = await loadOwnedKnowledgePackForTraining(subjectId);
  duplicateIndexes.set(subjectId, createOwnedKnowledgeDuplicateIndex(entries.map((entry) => ({ entry }))));
}
const acceptedBySubject = new Map();
for (const item of items) {
  if (!item.provenance.license?.trim()) {
    throw new Error(`Publishing '${item.entry.title}' requires an explicit license or permission note in provenance. Use 'Original' for content you created yourself. No packs were published.`);
  }
  const titleKey = item.entry.title.toLocaleLowerCase().normalize("NFKC").replace(/\s+/g, " ").trim();
  if (globalTitles.has(titleKey)) throw new Error(`A knowledge topic with the title '${item.entry.title}' already exists. Rename it or update the existing authored lesson instead.`);
  const duplicateIndex = duplicateIndexes.get(item.subjectId) ?? createOwnedKnowledgeDuplicateIndex([]);
  duplicateIndexes.set(item.subjectId, duplicateIndex);
  const duplicate = findOwnedKnowledgeDuplicateInIndex(item.entry, duplicateIndex);
  if (duplicate?.kind === "exact") {
    throw new Error(`Duplicate lesson '${item.entry.title}' matches existing subject content '${duplicate.title}'. No packs were published.`);
  }
  if (duplicate?.kind === "near" && !allowNearDuplicates) {
    throw new Error(`Possible near-duplicate '${item.entry.title}' overlaps '${duplicate.title}' (${Math.round(duplicate.similarity * 100)}%). Review the content or explicitly pass --allow-near-duplicates. No packs were published.`);
  }
  if (!acceptedBySubject.has(item.subjectId)) acceptedBySubject.set(item.subjectId, []);
  acceptedBySubject.get(item.subjectId).push(item.entry);
  addOwnedKnowledgeDuplicateIndexEntry(item.entry, duplicateIndex);
  globalTitles.add(titleKey);
}

const importRoot = path.join(root, "src", "ownedKnowledgePacks", "imported");
const registryPath = path.join(root, "src", "ownedKnowledgePacks", "imported.ts");
const registryOriginal = fs.readFileSync(registryPath, "utf8");
if (!registryOriginal.includes("CODEVISUAL_GENERATED_IMPORTED_KNOWLEDGE_REGISTRY")) {
  throw new Error("The generated imported-knowledge registry was modified manually. Refusing to overwrite it.");
}
fs.mkdirSync(importRoot, { recursive: true });

const subjectIds = ["python", "javascript", "web", "sql", "algorithms", "dataStructures", "computerScience", "softwareEngineering", "machineLearning"];
const addedFiles = [];
const registryTemp = `${registryPath}.${process.pid}.${Date.now()}.tmp`;
try {
  const shardsBySubject = new Map();
  for (const subjectId of subjectIds) {
    const files = fs.readdirSync(importRoot)
      .filter((name) => new RegExp(`^${subjectId}-batch-\\d{3}\\.ts$`).test(name))
      .sort();
    shardsBySubject.set(subjectId, files);
  }

  for (const [subjectId, entries] of acceptedBySubject) {
    const existingFiles = shardsBySubject.get(subjectId) ?? [];
    let batchNumber = existingFiles.length + 1;
    for (let offset = 0; offset < entries.length; offset += 100) {
      const batch = entries.slice(offset, offset + 100);
      let filename;
      do {
        filename = `${subjectId}-batch-${String(batchNumber).padStart(3, "0")}.ts`;
        batchNumber += 1;
      } while (fs.existsSync(path.join(importRoot, filename)));
      const source = [
        "// Generated by scripts/ingest-owned-knowledge.mjs. Edit the source bundle and republish instead.",
        'import type { PythonKnowledgeEntry } from "../../ownedTutorKnowledge.ts";',
        `export const KNOWLEDGE_PACK: PythonKnowledgeEntry[] = ${JSON.stringify(batch, null, 2)};`,
        "",
      ].join("\n");
      const destination = path.join(importRoot, filename);
      fs.writeFileSync(destination, source, { encoding: "utf8", flag: "wx" });
      addedFiles.push(destination);
      existingFiles.push(filename);
    }
    shardsBySubject.set(subjectId, existingFiles.sort());
  }

  const registry = [
    "// CODEVISUAL_GENERATED_IMPORTED_KNOWLEDGE_REGISTRY",
    "// Generated by scripts/ingest-owned-knowledge.mjs. Do not edit manually.",
    'import type { PythonKnowledgeEntry } from "../ownedTutorKnowledge.ts";',
    'export type PublishedKnowledgeSubjectId = "python" | "javascript" | "web" | "sql" | "algorithms" | "dataStructures" | "computerScience" | "softwareEngineering" | "machineLearning";',
    "",
    "export type PublishedKnowledgeLoader = () => Promise<PythonKnowledgeEntry[]>;",
    "export const IMPORTED_KNOWLEDGE_LOADERS: Record<PublishedKnowledgeSubjectId, PublishedKnowledgeLoader[]> = {",
    ...subjectIds.map((subjectId) => {
      const loaders = (shardsBySubject.get(subjectId) ?? []).map((filename) =>
        `    () => import("./imported/${filename}").then((module) => module.KNOWLEDGE_PACK),`
      );
      return `  ${subjectId}: [\n${loaders.join("\n")}\n  ],`;
    }),
    "};",
    "",
    "export const IMPORTED_KNOWLEDGE_COUNTS: Record<PublishedKnowledgeSubjectId, number> = {",
    ...subjectIds.map((subjectId) => {
      const count = (shardsBySubject.get(subjectId) ?? []).reduce((sum, filename) => {
        const source = fs.readFileSync(path.join(importRoot, filename), "utf8");
        const match = source.match(/KNOWLEDGE_PACK: PythonKnowledgeEntry\[\] = ([\s\S]*);\s*$/);
        if (!match) throw new Error(`Could not read generated shard: ${filename}`);
        return sum + JSON.parse(match[1]).length;
      }, 0);
      return `  ${subjectId}: ${count},`;
    }),
    "};",
    "",
  ].join("\n");

  fs.writeFileSync(registryTemp, registry, { encoding: "utf8", flag: "wx" });
  replaceRegistryFile(registryTemp, registryPath);
} catch (error) {
  if (fs.existsSync(registryTemp)) fs.rmSync(registryTemp, { force: true });
  for (const file of addedFiles) if (fs.existsSync(file)) fs.rmSync(file, { force: true });
  throw error;
}

process.stdout.write(`\nPublished ${items.length} first-party lessons into ${addedFiles.length} lazy-loaded TypeScript shard(s).\n`);
process.stdout.write("The shards are loaded only when a matching subject is requested. No external request or new dependency was used.\n");
process.stdout.write("Next run: npm.cmd run build:owned-tutor-corpus; then the knowledge, corpus, tutor, model, lint, and production-build tests.\n");

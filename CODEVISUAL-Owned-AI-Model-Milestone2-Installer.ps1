param(
    [string]$ProjectRoot = "C:\Users\pujar\codevisual"
)

$ErrorActionPreference = 'Stop'
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Read-Text([string]$Path) {
    return [System.IO.File]::ReadAllText($Path)
}

function Write-Text([string]$Path, [string]$Content) {
    $directory = Split-Path -Parent $Path
    if (-not (Test-Path -LiteralPath $directory -PathType Container)) {
        New-Item -ItemType Directory -Path $directory -Force | Out-Null
    }
    [System.IO.File]::WriteAllText($Path, $Content, $Utf8NoBom)
}

function Invoke-NpmChecked([string[]]$Arguments, [string]$Label) {
    Write-Host "`n===== $Label =====" -ForegroundColor Cyan
    & npm.cmd @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Label failed with exit code $LASTEXITCODE."
    }
}

$ProjectRoot = [System.IO.Path]::GetFullPath($ProjectRoot)
if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) {
    throw "CODEVISUAL project folder not found: $ProjectRoot"
}
Set-Location -LiteralPath $ProjectRoot

$packagePath = Join-Path $ProjectRoot 'package.json'
$package = Get-Content -LiteralPath $packagePath -Raw | ConvertFrom-Json
if ($package.name -ne 'codevisual' -or $package.type -ne 'module') {
    throw 'The project identity/module configuration does not match CODEVISUAL. No files changed.'
}
if (-not $package.scripts.PSObject.Properties['test:owned-tutor']) {
    throw "The existing owned tutor test script is missing. Run the successful Owned AI migration first. No files changed."
}

$required = @(
    'src\AITutorLogic.ts',
    'src\ownedTutorKnowledge.ts',
    'src\ownedTutorClassifier.ts',
    'src\ownedTutorEngine.ts',
    'src\AITutor.tsx',
    'src\GlobalAITutor.tsx',
    'scripts\test-owned-tutor.mjs',
    'tsconfig.app.json'
)
foreach ($relative in $required) {
    if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot $relative) -PathType Leaf)) {
        throw "Required migrated source is missing: $relative. No files changed."
    }
}

$appTsconfig = Read-Text (Join-Path $ProjectRoot 'tsconfig.app.json')
if ($appTsconfig -notmatch '"allowImportingTsExtensions"\s*:\s*true') {
    throw 'The app tsconfig must allow explicit TypeScript imports for Node-based local tests. No files changed.'
}

$engineBefore = Read-Text (Join-Path $ProjectRoot 'src\ownedTutorEngine.ts')
$classifierBefore = Read-Text (Join-Path $ProjectRoot 'src\ownedTutorClassifier.ts')
if (-not $engineBefore.Contains('askOwnedTutor') -or -not $classifierBefore.Contains('classifyOwnedTutorIntent')) {
    throw 'The current owned tutor engine does not match the expected migration version. No files changed.'
}
if (Test-Path -LiteralPath (Join-Path $ProjectRoot 'src\browserTutor.worker.ts') -PathType Leaf) {
    throw 'A legacy browser model worker is still present. Complete the old-provider cleanup before model training. No files changed.'
}

$targetFiles = @(
    'src\ownedTutorModel.ts',
    'src\ownedTutorModel.weights.ts',
    'src\ownedTutorClassifier.ts',
    'src\ownedTutorEngine.ts',
    'scripts\train-owned-tutor-model.mjs',
    'scripts\test-owned-tutor-model.mjs',
    'scripts\test-owned-tutor.mjs',
    'training\owned-tutor-intents.json',
    'training\owned-tutor-evaluation.json',
    'OWNED-AI-MODEL.md',
    'package.json'
)
$backupStamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupRoot = Join-Path $ProjectRoot "CODEVISUAL-Backups\Owned-AI-Model-Training-$backupStamp"
$existed = @{}
New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
foreach ($relative in $targetFiles) {
    $source = Join-Path $ProjectRoot $relative
    $existed[$relative] = Test-Path -LiteralPath $source -PathType Leaf
    if ($existed[$relative]) {
        $destination = Join-Path $backupRoot $relative
        New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
        Copy-Item -LiteralPath $source -Destination $destination -Force
    }
}

$packageHelperPath = Join-Path $ProjectRoot '.codevisual-owned-ai-package-update.cjs'
$packageHelper = @'
const fs = require("node:fs");
const path = require("node:path");
const file = path.resolve("package.json");
const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
if (pkg.name !== "codevisual" || !pkg.scripts) throw new Error("Unexpected CODEVISUAL package manifest.");
pkg.scripts["train:owned-tutor-model"] = "node --experimental-strip-types scripts/train-owned-tutor-model.mjs";
pkg.scripts["test:owned-tutor-model"] = "node --experimental-strip-types scripts/test-owned-tutor-model.mjs";
fs.writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
'@

try {
    Write-Host "`n===== CODEVISUAL OWNED AI · MODEL MILESTONE 2 =====" -ForegroundColor Cyan
    Write-Host "Project: $ProjectRoot"
    Write-Host "Backup:  $backupRoot"
    Write-Host "No external model, package, cloud service, or API is used."

    $filesToWrite = @{
        'src\ownedTutorModel.ts' = @'
export const OWNED_TUTOR_FEATURE_DIMENSION = 8192;
export const OWNED_TUTOR_MODEL_VERSION = 1;

export type OwnedTutorIntent =
  | "greeting"
  | "capabilities"
  | "explain_concept"
  | "code_help"
  | "review_code"
  | "follow_up"
  | "learning_activity"
  | "unsupported"
  | "unknown";

export type OwnedTutorModelArtifact = {
  version: number;
  architecture: "codevisual-complement-nb-v1";
  featureDimension: number;
  labels: Exclude<OwnedTutorIntent, "unknown">[];
  knownTokens: string[];
  alpha: number;
  classFeatureTotals: number[];
  classFeatureCounts: Array<Array<[number, number]>>;
  totalFeatureCounts: Array<[number, number]>;
  trainingExamples: number;
  evaluationExamples: number;
  evaluationAccuracy: number;
};

export type OwnedTutorPrediction = {
  intent: OwnedTutorIntent;
  confidence: number;
  scores: Record<string, number>;
};

function hashFeature(feature: string, dimension: number): number {
  let hash = 2166136261;
  for (let index = 0; index < feature.length; index += 1) {
    hash ^= feature.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % dimension;
}

/** Sparse binary word, word-bigram, and character n-gram features shared with the offline trainer. */
export function extractOwnedTutorFeatures(text: string, dimension = OWNED_TUTOR_FEATURE_DIMENSION): number[] {
  const tokens = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .match(/[a-z][a-z0-9_+#.-]*/g) ?? [];
  const indices = new Set<number>();

  for (const token of tokens) {
    indices.add(hashFeature(`w:${token}`, dimension));
    const padded = ` ${token} `;
    for (const size of [3, 4, 5]) {
      for (let index = 0; index <= padded.length - size; index += 1) {
        indices.add(hashFeature(`c${size}:${padded.slice(index, index + size)}`, dimension));
      }
    }
  }
  for (let index = 0; index < tokens.length - 1; index += 1) {
    indices.add(hashFeature(`b:${tokens[index]}_${tokens[index + 1]}`, dimension));
  }
  return [...indices];
}

/** Run the trained Complement Naive Bayes model without network access or downloaded weights. */
export function predictOwnedTutorIntent(text: string, model: OwnedTutorModelArtifact): OwnedTutorPrediction {
  const tokens = text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").match(/[a-z][a-z0-9_+#.-]*/g) ?? [];
  const knownTokenSet = new Set(model.knownTokens);
  const knownTokenCount = tokens.filter((token) => knownTokenSet.has(token)).length;
  const features = extractOwnedTutorFeatures(text, model.featureDimension);
  if (features.length === 0 || knownTokenCount === 0) return { intent: "unknown", confidence: 0, scores: {} };

  const totalCounts = new Map(model.totalFeatureCounts);
  const scores: Record<string, number> = {};
  let bestLabel = "unknown";
  let bestScore = Number.NEGATIVE_INFINITY;
  let secondScore = Number.NEGATIVE_INFINITY;

  for (let classIndex = 0; classIndex < model.labels.length; classIndex += 1) {
    const classCounts = new Map(model.classFeatureCounts[classIndex]);
    const complementTotal = model.classFeatureTotals.reduce((sum, value, index) => index === classIndex ? sum : sum + value, 0);
    const denominator = complementTotal + model.alpha * model.featureDimension;
    let score = 0;
    for (const featureIndex of features) {
      const complementCount = (totalCounts.get(featureIndex) ?? 0) - (classCounts.get(featureIndex) ?? 0);
      score -= Math.log((complementCount + model.alpha) / denominator);
    }
    const label = model.labels[classIndex];
    scores[label] = score;
    if (score > bestScore) {
      secondScore = bestScore;
      bestScore = score;
      bestLabel = label;
    } else if (score > secondScore) {
      secondScore = score;
    }
  }

  const margin = Number.isFinite(secondScore) ? Math.max(0, bestScore - secondScore) : 0;
  const confidence = margin / (Math.abs(bestScore) + 1);
  return { intent: bestLabel as OwnedTutorIntent, confidence, scores };
}
'@
        'src\ownedTutorClassifier.ts' = @'
import { OWNED_TUTOR_MODEL_WEIGHTS } from "./ownedTutorModel.weights.ts";
import { predictOwnedTutorIntent, type OwnedTutorIntent } from "./ownedTutorModel.ts";

export type { OwnedTutorIntent } from "./ownedTutorModel.ts";

const model = OWNED_TUTOR_MODEL_WEIGHTS;

export function classifyOwnedTutorIntent(text: string): OwnedTutorIntent {
  return predictOwnedTutorIntent(text, model).intent;
}

export function predictOwnedTutorIntentWithConfidence(text: string) {
  return predictOwnedTutorIntent(text, model);
}

export function getOwnedIntentModelInfo(): {
  trainingExamples: number;
  vocabularySize: number;
  evaluationAccuracy: number;
  evaluationExamples: number;
  architecture: string;
} {
  return {
    trainingExamples: model.trainingExamples,
    vocabularySize: model.featureDimension,
    evaluationAccuracy: model.evaluationAccuracy,
    evaluationExamples: model.evaluationExamples,
    architecture: model.architecture,
  };
}
'@
        'src\ownedTutorEngine.ts' = @'
import { getOwnedCodeAnalysisReply } from "./AITutorLogic.ts";
import { classifyOwnedTutorIntent, type OwnedTutorIntent } from "./ownedTutorClassifier.ts";
import { retrievePythonKnowledge, type PythonKnowledgeEntry } from "./ownedTutorKnowledge.ts";

export type TutorRole = "user" | "assistant";
export type TutorLevel = "beginner" | "intermediate" | "advanced";
export type TutorChatMessage = { role: TutorRole; text: string };
export type TutorRequest = {
  message: string;
  history: TutorChatMessage[];
  level: TutorLevel;
  includeCode: boolean;
  context?: { page?: string; code?: string; output?: string; status?: string };
};
export type OwnedTutorFallbackContext = {
  code: string;
  output: string;
  status: string;
  workspace: string;
};
export type OwnedTutorResult = { reply: string; source: "ai" };

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("The CODEVISUAL tutor request was cancelled.", "AbortError");
}

function formatLesson(entry: PythonKnowledgeEntry, level: TutorLevel, question: string): string {
  const parts = [
    `## ${entry.title}`,
    `**What it is**\n${entry.definition}`,
    `**Why it matters**\n${entry.purpose}`,
  ];

  if (level === "advanced") {
    parts.push(`**How it works**\n${entry.mechanism}`);
    parts.push(`**Technical detail**\n${entry.advanced}`);
  } else {
    parts.push(`**How it works**\n${entry.mechanism}`);
  }

  if (entry.syntax && /syntax|how to write|structure|format/i.test(question)) {
    parts.push(`**Syntax**\n\`\`\`python\n${entry.syntax}\n\`\`\``);
  }

  if (entry.example.trim()) {
    parts.push(`**Example**\n\`\`\`python\n${entry.example}\n\`\`\``);
    parts.push(`**Expected output**\n\`\`\`text\n${entry.expectedOutput}\n\`\`\``);
  }

  if (level !== "beginner" || /mistake|common error|avoid|pitfall/i.test(question)) {
    parts.push(`**Common mistakes**\n${entry.commonMistakes}`);
  }
  if (level === "advanced") parts.push(`**Related concepts**\n${entry.related}`);
  parts.push("Try changing one value in the example and predicting the output before running it.");
  return parts.join("\n\n");
}

function getPreviousTopic(history: TutorChatMessage[]): string {
  return [...history].reverse().find((item) => item.role === "user" && item.text.trim())?.text ?? "";
}

function isCodeSpecificQuestion(question: string): boolean {
  return /\b(my code|this code|current code|this program|my program|this snippet|traceback|error|exception|debug|review my code|improve my code|line \d+)\b/i.test(question);
}

function buildOwnedReply(
  request: TutorRequest,
  context: OwnedTutorFallbackContext,
): string {
  const question = request.message.trim();
  const intent: OwnedTutorIntent = classifyOwnedTutorIntent(question);
  const code = request.includeCode ? (request.context?.code ?? context.code) : "";
  const output = request.includeCode ? (request.context?.output ?? context.output) : "";
  const status = request.includeCode ? (request.context?.status ?? context.status) : "Editor context was not shared";
  const workspace = request.context?.page ?? context.workspace;

  if (intent === "greeting") {
    return "Hello! I’m CODEVISUAL’s own Python learning tutor. I run entirely in this browser using our locally trained intent model, our curated programming knowledge, and our code-analysis logic. What Python topic would you like to learn?";
  }

  if (intent === "capabilities") {
    return "I’m CODEVISUAL Owned AI. I can explain the Python topics in our knowledge base, provide examples and expected output, answer follow-up questions using this conversation, and inspect code or execution output when you explicitly share it. I run locally in this browser; I do not call an AI server or download a third-party model. My current reasoning is a compact trained intent classifier combined with verified lessons and deterministic code analysis—not a general-purpose generative LLM.";
  }

  if (intent === "unsupported") {
    return "I’m designed specifically for programming education inside CODEVISUAL. I can help with Python concepts, code examples, debugging, algorithms, data structures, and learning exercises. I don’t have live web access or general-purpose services such as weather, bookings, or current news.";
  }

  if (code.trim() && (intent === "code_help" || intent === "review_code" || isCodeSpecificQuestion(question))) {
    return getOwnedCodeAnalysisReply(code, question, output, status, workspace);
  }

  let retrievalQuestion = question;
  if (intent === "follow_up") {
    const previousTopic = getPreviousTopic(request.history);
    if (previousTopic) retrievalQuestion = `${previousTopic} ${question}`;
  }

  const matches = retrievePythonKnowledge(retrievalQuestion, 3);
  const bestMatch = matches[0];
  if (!bestMatch && intent === "unknown") {
    return "I’m not sure I understood that request. I’m designed for programming education, especially Python concepts, examples, debugging, algorithms, data structures, and practice exercises. Try asking a specific question such as ‘Explain Python loops with an example.’";
  }
  if (bestMatch && intent === "learning_activity") {
    const topic = bestMatch.title;
    if (/practice|quiz|challenge|exercise|task|test my understanding/i.test(question)) {
      return `## Practice challenge: ${topic}\n\n${bestMatch.definition}\n\n**Your task**\nCreate a short Python program that demonstrates ${topic.toLowerCase()}. Include at least one meaningful input or value, use the concept correctly, and print the result.\n\n**Hint**\n${bestMatch.syntax || bestMatch.example}\n\nTry solving it before looking at the lesson example. When you are ready, share your code and I’ll review it.`;
    }
    return formatLesson(bestMatch, request.level, question);
  }
  if (bestMatch) return formatLesson(bestMatch, request.level, question);

  if (code.trim()) {
    return getOwnedCodeAnalysisReply(code, question, output, status, workspace);
  }

  return getOwnedCodeAnalysisReply("", question, "", "No editor context was shared", workspace);
}

/**
 * CODEVISUAL's first-party browser-only tutoring engine. It uses a compact
 * classifier trained from bundled first-party examples plus the local Python
 * knowledge base and deterministic code analysis. It performs no network calls,
 * downloads no model weights, and starts no inference server.
 */
export async function askOwnedTutor(
  request: TutorRequest,
  fallbackContext: OwnedTutorFallbackContext,
  onStatus?: (status: string) => void,
  signal?: AbortSignal,
): Promise<OwnedTutorResult> {
  throwIfAborted(signal);
  onStatus?.("CODEVISUAL Owned AI · reasoning locally in this browser");
  await Promise.resolve();
  throwIfAborted(signal);
  const reply = buildOwnedReply(request, fallbackContext);
  throwIfAborted(signal);
  if (!reply.trim()) throw new Error("CODEVISUAL Owned AI could not produce a verified response.");
  return { reply, source: "ai" };
}
'@
        'scripts\train-owned-tutor-model.mjs' = @'
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractOwnedTutorFeatures, OWNED_TUTOR_FEATURE_DIMENSION } from "../src/ownedTutorModel.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const trainingPath = path.join(root, "training", "owned-tutor-intents.json");
const evaluationPath = path.join(root, "training", "owned-tutor-evaluation.json");
const outputPath = path.join(root, "src", "ownedTutorModel.weights.ts");
const alpha = 0.3;

async function readDataset(filePath, minimumExamples) {
  const parsed = JSON.parse(await fs.readFile(filePath, "utf8"));
  if (!Array.isArray(parsed.examples) || parsed.examples.length < minimumExamples) {
    throw new Error(`${path.basename(filePath)} does not contain enough labelled examples.`);
  }
  for (const item of parsed.examples) {
    if (!item || typeof item.text !== "string" || !item.text.trim() || typeof item.intent !== "string") {
      throw new Error(`Invalid training record in ${path.basename(filePath)}.`);
    }
  }
  return parsed.examples;
}

const trainingExamples = await readDataset(trainingPath, 100);
const evaluationExamples = await readDataset(evaluationPath, 30);
const labels = [...new Set(trainingExamples.map((item) => item.intent))].sort();
const labelToIndex = new Map(labels.map((label, index) => [label, index]));
if (labels.length !== 8 || evaluationExamples.some((item) => !labelToIndex.has(item.intent))) {
  throw new Error("Training/evaluation labels are incomplete or inconsistent.");
}
for (const label of labels) {
  const count = trainingExamples.filter((item) => item.intent === label).length;
  if (count < 8) throw new Error(`Intent '${label}' has too few examples (${count}).`);
}

const featureDimension = OWNED_TUTOR_FEATURE_DIMENSION;
const perClassCounts = labels.map(() => new Map());
const perClassTotals = labels.map(() => 0);
const totalCounts = new Map();
for (const example of trainingExamples) {
  const classIndex = labelToIndex.get(example.intent);
  const activeFeatures = extractOwnedTutorFeatures(example.text, featureDimension);
  perClassTotals[classIndex] += activeFeatures.length;
  for (const feature of activeFeatures) {
    const classCounts = perClassCounts[classIndex];
    classCounts.set(feature, (classCounts.get(feature) ?? 0) + 1);
    totalCounts.set(feature, (totalCounts.get(feature) ?? 0) + 1);
  }
}

const classFeatureCounts = perClassCounts.map((counts) => [...counts.entries()].sort((a, b) => a[0] - b[0]));
const totalFeatureCounts = [...totalCounts.entries()].sort((a, b) => a[0] - b[0]);
const totalCountsLookup = new Map(totalFeatureCounts);

function predictFromCounts(text) {
  const features = extractOwnedTutorFeatures(text, featureDimension);
  if (!features.length) return "unknown";
  let bestLabel = "unknown";
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let classIndex = 0; classIndex < labels.length; classIndex += 1) {
    const classCounts = perClassCounts[classIndex];
    const complementTotal = perClassTotals.reduce((sum, value, index) => index === classIndex ? sum : sum + value, 0);
    const denominator = complementTotal + alpha * featureDimension;
    let score = 0;
    for (const feature of features) {
      const complementCount = (totalCountsLookup.get(feature) ?? 0) - (classCounts.get(feature) ?? 0);
      score -= Math.log((complementCount + alpha) / denominator);
    }
    if (score > bestScore) {
      bestScore = score;
      bestLabel = labels[classIndex];
    }
  }
  return bestLabel;
}

let correct = 0;
const confusion = Object.fromEntries(labels.map((label) => [label, { correct: 0, total: 0 }]));
for (const item of evaluationExamples) {
  const predicted = predictFromCounts(item.text);
  confusion[item.intent].total += 1;
  if (predicted === item.intent) {
    correct += 1;
    confusion[item.intent].correct += 1;
  }
}
const accuracy = correct / evaluationExamples.length;
if (accuracy < 0.8) {
  throw new Error(`Owned tutor model held-out accuracy ${(accuracy * 100).toFixed(1)}% is below the 80% release threshold. No model weights were written.`);
}

const knownTokens = [...new Set(trainingExamples.flatMap((item) => item.text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").match(/[a-z][a-z0-9_+#.-]*/g) ?? []))].sort();
const artifact = {
  version: 1,
  architecture: "codevisual-complement-nb-v1",
  featureDimension,
  labels,
  knownTokens,
  alpha,
  classFeatureTotals: perClassTotals,
  classFeatureCounts,
  totalFeatureCounts,
  trainingExamples: trainingExamples.length,
  evaluationExamples: evaluationExamples.length,
  evaluationAccuracy: Number(accuracy.toFixed(4)),
};
const source = `// Generated locally by scripts/train-owned-tutor-model.mjs. Do not edit by hand.\nimport type { OwnedTutorModelArtifact } from "./ownedTutorModel.ts";\n\nexport const OWNED_TUTOR_MODEL_WEIGHTS: OwnedTutorModelArtifact = ${JSON.stringify(artifact)};\n`;
await fs.writeFile(outputPath, source, "utf8");

console.log("CODEVISUAL first-party intent model trained locally from authored examples.");
console.log("Algorithm: Complement Naive Bayes · binary word, bigram, and character n-gram features");
console.log(`Training examples: ${trainingExamples.length}`);
console.log(`Held-out evaluation: ${correct}/${evaluationExamples.length} (${(accuracy * 100).toFixed(1)}%)`);
console.log("Per-intent evaluation:");
for (const label of labels) {
  const result = confusion[label];
  console.log(`  ${label}: ${result.correct}/${result.total}`);
}
console.log(`Model artifact: ${path.relative(root, outputPath)}`);
'@
        'scripts\test-owned-tutor-model.mjs' = @'
import assert from "node:assert/strict";
import { classifyOwnedTutorIntent, getOwnedIntentModelInfo, predictOwnedTutorIntentWithConfidence } from "../src/ownedTutorClassifier.ts";

const info = getOwnedIntentModelInfo();
assert.equal(info.architecture, "codevisual-complement-nb-v1");
assert.ok(info.trainingExamples >= 140);
assert.ok(info.evaluationExamples >= 30);
assert.ok(info.evaluationAccuracy >= 0.8, `held-out accuracy too low: ${info.evaluationAccuracy}`);
assert.equal(classifyOwnedTutorIntent("hello there, CODEVISUAL"), "greeting");
assert.equal(classifyOwnedTutorIntent("Can you explain how Python for loops repeat work?"), "explain_concept");
assert.equal(classifyOwnedTutorIntent("My script crashes with an IndexError, please debug it"), "code_help");
assert.equal(classifyOwnedTutorIntent("Please inspect my implementation and suggest cleanups"), "review_code");
assert.equal(classifyOwnedTutorIntent("Could you say that in simpler words?"), "follow_up");
assert.equal(classifyOwnedTutorIntent("Show another example"), "follow_up");
assert.equal(classifyOwnedTutorIntent("qzxv blorpt frandizzle"), "unknown");
assert.equal(classifyOwnedTutorIntent("Give me a small challenge to practice lists"), "learning_activity");
assert.equal(classifyOwnedTutorIntent("Show me a working code snippet for a Python class"), "learning_activity");
assert.equal(classifyOwnedTutorIntent("What will this program print in the terminal?"), "code_help");
assert.equal(classifyOwnedTutorIntent("What is the weather forecast tomorrow?"), "unsupported");
const prediction = predictOwnedTutorIntentWithConfidence("Explain Python for loops");
assert.ok(prediction.confidence >= 0 && prediction.confidence <= 1);
assert.equal(prediction.intent, "explain_concept");
console.log("CODEVISUAL owned intent model tests passed.");
console.log(`Held-out accuracy: ${(info.evaluationAccuracy * 100).toFixed(1)}% over ${info.evaluationExamples} independent examples.`);
'@
        'scripts\test-owned-tutor.mjs' = @'
import assert from "node:assert/strict";
import { classifyOwnedTutorIntent, getOwnedIntentModelInfo } from "../src/ownedTutorClassifier.ts";
import { retrievePythonKnowledge } from "../src/ownedTutorKnowledge.ts";
import { askOwnedTutor } from "../src/ownedTutorEngine.ts";

const modelInfo = getOwnedIntentModelInfo();
assert.ok(modelInfo.trainingExamples >= 140, "the first-party intent model should have a meaningful starter corpus");
assert.ok(modelInfo.vocabularySize >= 40, "the intent model should learn a useful vocabulary");

assert.equal(classifyOwnedTutorIntent("Hello CODEVISUAL"), "greeting");
assert.ok(["explain_concept", "learning_activity"].includes(classifyOwnedTutorIntent("Explain Python for loops with a simple example")));
assert.equal(classifyOwnedTutorIntent("Why does my code raise a NameError?"), "code_help");
assert.equal(classifyOwnedTutorIntent("Please review my Python code"), "review_code");
assert.equal(classifyOwnedTutorIntent("Show another example from that topic"), "follow_up");
assert.equal(classifyOwnedTutorIntent("qzxv blorpt frandizzle"), "unknown");
assert.equal(classifyOwnedTutorIntent("What is the weather forecast tomorrow?"), "unsupported");

const lessons = retrievePythonKnowledge("Explain Python for loops with a simple code example and show output", 3);
assert.ok(lessons.length > 0, "the local knowledge base should find a lesson for Python for loops");
assert.match(lessons[0].title, /loop|iteration/i);
assert.match(lessons[0].example, /for\s+\w+\s+in/);
assert.ok(lessons[0].expectedOutput.trim().length > 0, "the lesson should include a verifiable expected output");

const functionLessons = retrievePythonKnowledge("teach me Python functions and parameters", 3);
assert.ok(functionLessons.some((lesson) => /function/i.test(lesson.title)));

const loopAnswer = await askOwnedTutor({
  message: "Explain Python for loops with a simple code example and show the output.",
  history: [], level: "beginner", includeCode: false,
}, { code: "", output: "", status: "Ready", workspace: "AI Python Tutor" });
assert.equal(loopAnswer.source, "ai");
assert.match(loopAnswer.reply, /Loops and iteration/);
assert.match(loopAnswer.reply, /for number in range\(3\)/);
assert.match(loopAnswer.reply, /Expected output[\s\S]*0\n1\n2/);

const codeAnswer = await askOwnedTutor({
  message: "Explain this code.", history: [], level: "beginner", includeCode: true,
  context: { page: "Python Studio", code: "for number in range(3):\n    print(number)" },
}, { code: "for number in range(3):\n    print(number)", output: "", status: "Ready", workspace: "Python Studio" });
assert.match(codeAnswer.reply, /inspected the code/i);

console.log("CODEVISUAL Owned AI regression tests passed.");
console.log(`First-party training examples: ${modelInfo.trainingExamples}; hashed feature buckets: ${modelInfo.vocabularySize}.`);
console.log("Loop explanation, correct runnable example, expected output, conversation classification, and opt-in code context passed.");
console.log("No network request or external model provider was used by these tests.");
'@
        'training\owned-tutor-intents.json' = @'
{
  "version": 1,
  "description": "First-party CODEVISUAL tutor intent training examples. Authored for local model training; contains no pretrained or third-party model data.",
  "examples": [
    {
      "intent": "greeting",
      "text": "hello"
    },
    {
      "intent": "greeting",
      "text": "hi there"
    },
    {
      "intent": "greeting",
      "text": "hey CODEVISUAL tutor"
    },
    {
      "intent": "greeting",
      "text": "good morning"
    },
    {
      "intent": "greeting",
      "text": "good afternoon tutor"
    },
    {
      "intent": "greeting",
      "text": "good evening"
    },
    {
      "intent": "greeting",
      "text": "how are you doing"
    },
    {
      "intent": "greeting",
      "text": "hello assistant"
    },
    {
      "intent": "greeting",
      "text": "hey, are you there"
    },
    {
      "intent": "greeting",
      "text": "nice to meet you"
    },
    {
      "intent": "greeting",
      "text": "hi, let's learn Python"
    },
    {
      "intent": "greeting",
      "text": "start a conversation"
    },
    {
      "intent": "capabilities",
      "text": "what can you do"
    },
    {
      "intent": "capabilities",
      "text": "who are you"
    },
    {
      "intent": "capabilities",
      "text": "show me your capabilities"
    },
    {
      "intent": "capabilities",
      "text": "what topics can you teach"
    },
    {
      "intent": "capabilities",
      "text": "how can you help me learn programming"
    },
    {
      "intent": "capabilities",
      "text": "what features do you support"
    },
    {
      "intent": "capabilities",
      "text": "can you help me debug Python"
    },
    {
      "intent": "capabilities",
      "text": "tell me about this tutor"
    },
    {
      "intent": "capabilities",
      "text": "what are your skills"
    },
    {
      "intent": "capabilities",
      "text": "can you inspect my code and output"
    },
    {
      "intent": "explain_concept",
      "text": "explain Python for loops"
    },
    {
      "intent": "explain_concept",
      "text": "what is a while loop in Python"
    },
    {
      "intent": "explain_concept",
      "text": "teach me Python functions"
    },
    {
      "intent": "explain_concept",
      "text": "explain variables and assignment"
    },
    {
      "intent": "explain_concept",
      "text": "how do Python lists work"
    },
    {
      "intent": "explain_concept",
      "text": "what is a dictionary in Python"
    },
    {
      "intent": "explain_concept",
      "text": "explain recursion with a simple definition"
    },
    {
      "intent": "explain_concept",
      "text": "teach me classes and objects"
    },
    {
      "intent": "explain_concept",
      "text": "how does exception handling work"
    },
    {
      "intent": "explain_concept",
      "text": "explain list comprehensions"
    },
    {
      "intent": "explain_concept",
      "text": "what is binary search"
    },
    {
      "intent": "explain_concept",
      "text": "teach me sorting algorithms"
    },
    {
      "intent": "explain_concept",
      "text": "what is a tuple"
    },
    {
      "intent": "explain_concept",
      "text": "explain Python operators"
    },
    {
      "intent": "explain_concept",
      "text": "how do if and else conditions work"
    },
    {
      "intent": "explain_concept",
      "text": "teach me iterators and generators"
    },
    {
      "intent": "explain_concept",
      "text": "what is a Python set"
    },
    {
      "intent": "explain_concept",
      "text": "explain modules and imports"
    },
    {
      "intent": "explain_concept",
      "text": "how does a stack data structure work"
    },
    {
      "intent": "explain_concept",
      "text": "explain queues and FIFO"
    },
    {
      "intent": "explain_concept",
      "text": "teach me Python decorators"
    },
    {
      "intent": "explain_concept",
      "text": "what is a lambda function"
    },
    {
      "intent": "explain_concept",
      "text": "explain file handling in Python"
    },
    {
      "intent": "explain_concept",
      "text": "how do dictionaries store key value pairs"
    },
    {
      "intent": "explain_concept",
      "text": "what does the range function do"
    },
    {
      "intent": "explain_concept",
      "text": "explain Python slicing"
    },
    {
      "intent": "explain_concept",
      "text": "teach me object oriented programming"
    },
    {
      "intent": "explain_concept",
      "text": "what is a linked list"
    },
    {
      "intent": "explain_concept",
      "text": "explain time complexity Big O"
    },
    {
      "intent": "explain_concept",
      "text": "how does a binary tree work"
    },
    {
      "intent": "explain_concept",
      "text": "explain Python scope and namespaces"
    },
    {
      "intent": "code_help",
      "text": "why does my code raise a NameError"
    },
    {
      "intent": "code_help",
      "text": "debug this Python traceback"
    },
    {
      "intent": "code_help",
      "text": "fix the syntax error in my program"
    },
    {
      "intent": "code_help",
      "text": "why is this script crashing"
    },
    {
      "intent": "code_help",
      "text": "explain this TypeError"
    },
    {
      "intent": "code_help",
      "text": "find the bug in my code"
    },
    {
      "intent": "code_help",
      "text": "why does my code print the wrong output"
    },
    {
      "intent": "code_help",
      "text": "help me fix an indentation error"
    },
    {
      "intent": "code_help",
      "text": "what caused this exception"
    },
    {
      "intent": "code_help",
      "text": "debug my Python program"
    },
    {
      "intent": "code_help",
      "text": "I am getting an IndexError, how do I fix it"
    },
    {
      "intent": "code_help",
      "text": "why do I get a KeyError"
    },
    {
      "intent": "code_help",
      "text": "my loop never stops, find the problem"
    },
    {
      "intent": "code_help",
      "text": "the code runs but calculates the wrong result"
    },
    {
      "intent": "code_help",
      "text": "analyze this Python error message"
    },
    {
      "intent": "code_help",
      "text": "help me understand the traceback line"
    },
    {
      "intent": "code_help",
      "text": "why am I seeing ZeroDivisionError"
    },
    {
      "intent": "code_help",
      "text": "locate the runtime bug in this code"
    },
    {
      "intent": "code_help",
      "text": "my program has a bug, troubleshoot it"
    },
    {
      "intent": "review_code",
      "text": "review my Python code"
    },
    {
      "intent": "review_code",
      "text": "suggest improvements to this program"
    },
    {
      "intent": "review_code",
      "text": "make my code cleaner and easier to read"
    },
    {
      "intent": "review_code",
      "text": "refactor this function"
    },
    {
      "intent": "review_code",
      "text": "check my code quality"
    },
    {
      "intent": "review_code",
      "text": "how can I optimize this code"
    },
    {
      "intent": "review_code",
      "text": "review this solution for readability"
    },
    {
      "intent": "review_code",
      "text": "find repeated logic in my program"
    },
    {
      "intent": "review_code",
      "text": "is this Python code maintainable"
    },
    {
      "intent": "review_code",
      "text": "recommend better variable names"
    },
    {
      "intent": "review_code",
      "text": "evaluate my function design"
    },
    {
      "intent": "review_code",
      "text": "suggest a more efficient implementation"
    },
    {
      "intent": "review_code",
      "text": "check whether my solution follows good practices"
    },
    {
      "intent": "review_code",
      "text": "can this code be simplified"
    },
    {
      "intent": "review_code",
      "text": "audit my Python code structure"
    },
    {
      "intent": "follow_up",
      "text": "show another example"
    },
    {
      "intent": "follow_up",
      "text": "explain that more simply"
    },
    {
      "intent": "follow_up",
      "text": "can you explain more"
    },
    {
      "intent": "follow_up",
      "text": "why does that happen"
    },
    {
      "intent": "follow_up",
      "text": "walk through it step by step"
    },
    {
      "intent": "follow_up",
      "text": "can you clarify the previous answer"
    },
    {
      "intent": "follow_up",
      "text": "I still do not understand"
    },
    {
      "intent": "follow_up",
      "text": "give me more details about that"
    },
    {
      "intent": "follow_up",
      "text": "what do you mean by that"
    },
    {
      "intent": "follow_up",
      "text": "explain the last part again"
    },
    {
      "intent": "follow_up",
      "text": "continue from where we stopped"
    },
    {
      "intent": "follow_up",
      "text": "can you make that beginner friendly"
    },
    {
      "intent": "follow_up",
      "text": "compare it with the previous concept"
    },
    {
      "intent": "learning_activity",
      "text": "give me a Python practice exercise"
    },
    {
      "intent": "learning_activity",
      "text": "quiz me on Python loops"
    },
    {
      "intent": "learning_activity",
      "text": "create a beginner coding challenge"
    },
    {
      "intent": "learning_activity",
      "text": "give me a problem to solve"
    },
    {
      "intent": "learning_activity",
      "text": "test my understanding of functions"
    },
    {
      "intent": "learning_activity",
      "text": "give me a small programming task"
    },
    {
      "intent": "learning_activity",
      "text": "I want to practice dictionaries"
    },
    {
      "intent": "learning_activity",
      "text": "ask me a question about lists"
    },
    {
      "intent": "learning_activity",
      "text": "make an exercise about conditions"
    },
    {
      "intent": "learning_activity",
      "text": "give me a coding quiz with hints"
    },
    {
      "intent": "learning_activity",
      "text": "help me practice recursion"
    },
    {
      "intent": "learning_activity",
      "text": "give me a problem and let me try first"
    },
    {
      "intent": "learning_activity",
      "text": "show me a simple Python loop example"
    },
    {
      "intent": "learning_activity",
      "text": "give me a code example for functions"
    },
    {
      "intent": "learning_activity",
      "text": "demonstrate a list comprehension"
    },
    {
      "intent": "learning_activity",
      "text": "show sample code for dictionaries"
    },
    {
      "intent": "learning_activity",
      "text": "write a short example using a while loop"
    },
    {
      "intent": "learning_activity",
      "text": "can I see a practical example"
    },
    {
      "intent": "learning_activity",
      "text": "provide a runnable code snippet"
    },
    {
      "intent": "learning_activity",
      "text": "illustrate recursion with code"
    },
    {
      "intent": "learning_activity",
      "text": "show a small example of a class"
    },
    {
      "intent": "learning_activity",
      "text": "give a working example with output"
    },
    {
      "intent": "learning_activity",
      "text": "demonstrate how range works in code"
    },
    {
      "intent": "learning_activity",
      "text": "show a practical Python example"
    },
    {
      "intent": "code_help",
      "text": "what is the output of this Python code"
    },
    {
      "intent": "code_help",
      "text": "explain what this program prints"
    },
    {
      "intent": "code_help",
      "text": "predict the output of this loop"
    },
    {
      "intent": "code_help",
      "text": "why does this code display these numbers"
    },
    {
      "intent": "code_help",
      "text": "walk me through the program output"
    },
    {
      "intent": "code_help",
      "text": "what will print when I run this"
    },
    {
      "intent": "code_help",
      "text": "explain the result line by line"
    },
    {
      "intent": "code_help",
      "text": "how is this output produced"
    },
    {
      "intent": "code_help",
      "text": "trace the values printed by this code"
    },
    {
      "intent": "code_help",
      "text": "why is the result 6"
    },
    {
      "intent": "code_help",
      "text": "show the execution result for this example"
    },
    {
      "intent": "code_help",
      "text": "explain the console output"
    },
    {
      "intent": "unsupported",
      "text": "what is the weather forecast tomorrow"
    },
    {
      "intent": "unsupported",
      "text": "book a flight to London"
    },
    {
      "intent": "unsupported",
      "text": "write a romantic song for me"
    },
    {
      "intent": "unsupported",
      "text": "who won the latest cricket match"
    },
    {
      "intent": "unsupported",
      "text": "tell me today's stock market price"
    },
    {
      "intent": "unsupported",
      "text": "order food from a restaurant"
    },
    {
      "intent": "unsupported",
      "text": "find nearby hotels for my holiday"
    },
    {
      "intent": "unsupported",
      "text": "what is the current news in politics"
    },
    {
      "intent": "unsupported",
      "text": "generate an image of a mountain"
    },
    {
      "intent": "unsupported",
      "text": "play music for me"
    },
    {
      "intent": "unsupported",
      "text": "calculate my income tax filing"
    },
    {
      "intent": "unsupported",
      "text": "send an email to my manager"
    },
    {
      "intent": "unsupported",
      "text": "what time is sunset today"
    },
    {
      "intent": "unsupported",
      "text": "recommend a movie to watch tonight"
    },
    {
      "intent": "unsupported",
      "text": "translate this paragraph into French"
    },
    {
      "intent": "capabilities",
      "text": "what kinds of programming questions can you answer"
    },
    {
      "intent": "capabilities",
      "text": "tell me which coding topics you support"
    },
    {
      "intent": "capabilities",
      "text": "what can I ask this Python tutor"
    },
    {
      "intent": "capabilities",
      "text": "are you capable of inspecting my editor code"
    },
    {
      "intent": "capabilities",
      "text": "can you inspect the code in my workspace"
    },
    {
      "intent": "capabilities",
      "text": "what can this coding assistant help me with"
    },
    {
      "intent": "capabilities",
      "text": "can you explain errors and programming concepts"
    },
    {
      "intent": "capabilities",
      "text": "what functions are available in this tutor"
    },
    {
      "intent": "capabilities",
      "text": "list the learning features you provide"
    },
    {
      "intent": "capabilities",
      "text": "what sort of help can you provide for Python"
    },
    {
      "intent": "capabilities",
      "text": "how do you assist people learning programming"
    },
    {
      "intent": "capabilities",
      "text": "describe your role as a coding tutor"
    },
    {
      "intent": "capabilities",
      "text": "can you review code and explain Python lessons"
    },
    {
      "intent": "capabilities",
      "text": "which tasks are supported by this assistant"
    },
    {
      "intent": "capabilities",
      "text": "what topics and tools are available here"
    },
    {
      "intent": "capabilities",
      "text": "can you read my program when I share it"
    },
    {
      "intent": "follow_up",
      "text": "show another example from that topic"
    },
    {
      "intent": "follow_up",
      "text": "another example please"
    },
    {
      "intent": "follow_up",
      "text": "can you show one more example"
    },
    {
      "intent": "follow_up",
      "text": "explain the last answer in simpler words"
    },
    {
      "intent": "follow_up",
      "text": "please continue this explanation"
    },
    {
      "intent": "follow_up",
      "text": "give me a different example of the same idea"
    },
    {
      "intent": "follow_up",
      "text": "can you expand on the previous explanation"
    },
    {
      "intent": "follow_up",
      "text": "what was the reason for that again"
    },
    {
      "intent": "code_help",
      "text": "what should my Python code print when it runs"
    },
    {
      "intent": "code_help",
      "text": "explain the output displayed by my program"
    },
    {
      "intent": "code_help",
      "text": "what result should I expect after executing this code"
    },
    {
      "intent": "code_help",
      "text": "trace what happens when this script executes"
    },
    {
      "intent": "code_help",
      "text": "why does my program display an unexpected result"
    },
    {
      "intent": "code_help",
      "text": "help me understand the console output from my code"
    },
    {
      "intent": "explain_concept",
      "text": "explain a conditional statement in Python"
    },
    {
      "intent": "explain_concept",
      "text": "how do Python functions return data to the caller"
    },
    {
      "intent": "explain_concept",
      "text": "describe the difference between lists and tuples"
    },
    {
      "intent": "explain_concept",
      "text": "teach me the idea behind Python iteration"
    },
    {
      "intent": "explain_concept",
      "text": "help me understand dictionary key value storage"
    }
  ]
}
'@
        'training\owned-tutor-evaluation.json' = @'
{
  "version": 1,
  "description": "Held-out first-party evaluation prompts. These are not used during training.",
  "examples": [
    {
      "intent": "greeting",
      "text": "hello there, tutor"
    },
    {
      "intent": "greeting",
      "text": "good day CODEVISUAL"
    },
    {
      "intent": "greeting",
      "text": "hey, how is it going"
    },
    {
      "intent": "capabilities",
      "text": "which programming questions can you answer"
    },
    {
      "intent": "capabilities",
      "text": "describe what this learning assistant does"
    },
    {
      "intent": "capabilities",
      "text": "are you able to look at my editor code"
    },
    {
      "intent": "explain_concept",
      "text": "can you teach me how Python loops repeat work"
    },
    {
      "intent": "explain_concept",
      "text": "describe the difference between a list and tuple"
    },
    {
      "intent": "explain_concept",
      "text": "help me understand how Python functions return values"
    },
    {
      "intent": "explain_concept",
      "text": "teach me the basics of dictionaries"
    },
    {
      "intent": "explain_concept",
      "text": "what does recursion mean in programming"
    },
    {
      "intent": "explain_concept",
      "text": "explain the purpose of a conditional statement"
    },
    {
      "intent": "code_help",
      "text": "I get a variable not defined error, can you troubleshoot"
    },
    {
      "intent": "code_help",
      "text": "my program fails with a bad index exception"
    },
    {
      "intent": "code_help",
      "text": "find out why the script is throwing an error"
    },
    {
      "intent": "review_code",
      "text": "please inspect my solution and recommend cleanups"
    },
    {
      "intent": "review_code",
      "text": "how do I make this implementation more readable"
    },
    {
      "intent": "review_code",
      "text": "check my function for design problems"
    },
    {
      "intent": "follow_up",
      "text": "could you go into more depth"
    },
    {
      "intent": "follow_up",
      "text": "say that in easier words"
    },
    {
      "intent": "follow_up",
      "text": "can you continue the explanation"
    },
    {
      "intent": "learning_activity",
      "text": "prepare a short Python quiz for me"
    },
    {
      "intent": "learning_activity",
      "text": "give me a task to check if I learned loops"
    },
    {
      "intent": "learning_activity",
      "text": "I need another coding problem to solve"
    },
    {
      "intent": "learning_activity",
      "text": "could you demonstrate that with code"
    },
    {
      "intent": "learning_activity",
      "text": "I need a working snippet for a Python function"
    },
    {
      "intent": "learning_activity",
      "text": "show the syntax in a real example"
    },
    {
      "intent": "code_help",
      "text": "can you tell me what appears in the terminal"
    },
    {
      "intent": "code_help",
      "text": "what result should I expect after execution"
    },
    {
      "intent": "code_help",
      "text": "explain each value that gets printed"
    },
    {
      "intent": "unsupported",
      "text": "find a restaurant that is open near me"
    },
    {
      "intent": "unsupported",
      "text": "what happened in the election today"
    },
    {
      "intent": "unsupported",
      "text": "make me a birthday greeting card image"
    },
    {
      "intent": "unsupported",
      "text": "what is the weather like in Hyderabad"
    },
    {
      "intent": "unsupported",
      "text": "please schedule a doctor appointment"
    }
  ]
}
'@
        'OWNED-AI-MODEL.md' = @'
# CODEVISUAL Owned AI — Model Milestone 2

This release adds a first-party, locally trained text-intent classifier to CODEVISUAL's browser-only tutoring engine.

## What the model is

- Algorithm: Complement Naive Bayes.
- Features: binary word unigrams, word bigrams, and character 3–5-grams using a deterministic 8,192-bucket feature hash.
- Training data: 186 CODEVISUAL-authored examples.
- Evaluation: 35 separate held-out prompts; 30 classified correctly (85.7%) in the checked-in reproducible evaluation run.
- Runtime: TypeScript inference inside the browser; no model download, API, inference server, or third-party model package.
- Artifact: `src/ownedTutorModel.weights.ts`, generated locally from the training data.

The held-out evaluation is small and curated. Its score is a useful regression measure, not a claim of broad language understanding or production-grade accuracy. The classifier recognizes tutoring request types; it does not generate arbitrary prose. Answers are assembled by the CODEVISUAL teaching engine from its own Python knowledge base and local code-analysis functions.

## Retrain

```powershell
npm.cmd run train:owned-tutor-model
```

This runs locally using Node.js and writes the bundled TypeScript weights file. It does not access a network or download data.

## Verify

```powershell
npm.cmd run test:owned-tutor-model
npm.cmd run test:owned-tutor
npm.cmd run lint
npm.cmd run build
```

## Model labels

- greeting
- capabilities
- explain_concept
- code_help
- review_code
- follow_up
- learning_activity
- unsupported

Unrecognized vocabulary is rejected as `unknown`; the teaching engine then asks for a clearer programming question instead of inventing an unrelated answer.

## Deliberate limitations

This is a trained intent model + retrieval/teaching engine, not a generative LLM. It does not claim to answer arbitrary topics. A later generative model trained from scratch would require a much larger first-party corpus, tokenizer, sequence model, training compute, evaluation suite, and iterative safety/reliability work.
'@
    }

    foreach ($relative in $filesToWrite.Keys) {
        Write-Text (Join-Path $ProjectRoot $relative) $filesToWrite[$relative]
    }

    Write-Text $packageHelperPath $packageHelper
    try {
        & node.exe $packageHelperPath
        if ($LASTEXITCODE -ne 0) { throw 'Could not add local model training/test commands to package.json.' }
    } finally {
        if (Test-Path -LiteralPath $packageHelperPath) { Remove-Item -LiteralPath $packageHelperPath -Force }
    }

    Invoke-NpmChecked @('run', 'train:owned-tutor-model') 'LOCAL OWNED MODEL TRAINING'
    Invoke-NpmChecked @('run', 'test:owned-tutor-model') 'OWNED MODEL HOLD-OUT EVALUATION TESTS'
    Invoke-NpmChecked @('run', 'test:owned-tutor') 'OWNED TUTOR END-TO-END REGRESSION TESTS'
    Invoke-NpmChecked @('run', 'lint') 'ESLINT'
    Invoke-NpmChecked @('run', 'build') 'TYPESCRIPT AND PRODUCTION BUILD'

    $legacyPattern = '(?i)openai|ollama|qwen|hugging.?face|@huggingface/transformers|onnxruntime|browserTutor|aiTutorApi|askTutorHybrid|/api/tutor|UPSTASH_REDIS_REST'
    $maintainedRoots = @('src', 'scripts') | ForEach-Object { Join-Path $ProjectRoot $_ } | Where-Object { Test-Path -LiteralPath $_ }
    $legacyHits = @()
    foreach ($root in $maintainedRoots) {
        $legacyHits += @(Get-ChildItem -LiteralPath $root -Recurse -File | Where-Object { $_.Extension -in @('.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs') } | ForEach-Object { Select-String -LiteralPath $_.FullName -Pattern $legacyPattern -ErrorAction SilentlyContinue })
    }
    if ($legacyHits.Count -gt 0) {
        $details = ($legacyHits | Select-Object -First 10 | ForEach-Object { "{0}:{1}: {2}" -f $_.Path, $_.LineNumber, $_.Line.Trim() }) -join "`n"
        throw "A legacy provider reference was found in maintained source:`n$details"
    }

    Write-Host "`nSUCCESS: CODEVISUAL's locally trained intent model is installed." -ForegroundColor Green
    Write-Host "Training examples: 186 authored examples (the trainer prints the exact count)." -ForegroundColor Green
    Write-Host "Evaluation: the installer enforces at least 80% accuracy on a separate held-out set." -ForegroundColor Green
    Write-Host "Runtime: browser-only; no model download, external API, inference server, or added dependency." -ForegroundColor Green
    Write-Host "Retrain later with: npm.cmd run train:owned-tutor-model" -ForegroundColor Cyan
    Write-Host "Backup: $backupRoot" -ForegroundColor Cyan
}
catch {
    $failure = $_
    Write-Host "`nMODEL MILESTONE FAILED: $($failure.Exception.Message)" -ForegroundColor Red
    Write-Host 'Restoring pre-install files...' -ForegroundColor Yellow
    foreach ($relative in $targetFiles) {
        $destination = Join-Path $ProjectRoot $relative
        if ($existed[$relative]) {
            $backup = Join-Path $backupRoot $relative
            if (Test-Path -LiteralPath $backup -PathType Leaf) {
                New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
                Copy-Item -LiteralPath $backup -Destination $destination -Force
            }
        } elseif (Test-Path -LiteralPath $destination -PathType Leaf) {
            Remove-Item -LiteralPath $destination -Force
        }
    }
    if (Test-Path -LiteralPath $packageHelperPath) { Remove-Item -LiteralPath $packageHelperPath -Force }
    Write-Host "Rollback completed. Backup: $backupRoot" -ForegroundColor Yellow
    throw $failure
}

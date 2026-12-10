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
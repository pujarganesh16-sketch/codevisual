import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadAllOwnedKnowledgeForTraining } from "../src/ownedTutorKnowledgePacks.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OWNED_KNOWLEDGE = await loadAllOwnedKnowledgeForTraining();
const trainingDirectory = path.join(root, "training");
const corpusPath = (name) => path.join(trainingDirectory, name);

function slug(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function makeRecords(entry) {
  const topic = entry.title;
  const key = slug(topic);
  const language = entry.codeLanguage ?? "python";
  return [
    {
      id: `${key}-definition`, topic, task: "definition",
      prompt: `What is ${topic}?`,
      response: `## ${topic}\n\n${entry.definition}\n\n**Why it matters**\n${entry.purpose}`,
    },
    {
      id: `${key}-mechanism`, topic, task: "mechanism",
      prompt: `Explain how ${topic} works in ${language}.`,
      response: `## How ${topic} works\n\n${entry.mechanism}\n\n**Problem it helps solve**\n${entry.problem}`,
    },
    {
      id: `${key}-example`, topic, task: "worked_example",
      prompt: `Show me a ${language} example of ${topic} and its output.`,
      response: `## ${topic}: worked example\n\n\`\`\`${language}\n${entry.example}\n\`\`\`\n\n**Expected output**\n\`\`\`text\n${entry.expectedOutput}\n\`\`\``,
    },
    {
      id: `${key}-mistakes`, topic, task: "common_mistakes",
      prompt: `What common mistakes should I avoid with ${topic}?`,
      response: `## Common mistakes: ${topic}\n\n${entry.commonMistakes}\n\n**Safer approach**\nUse the documented syntax, test normal and edge-case inputs, and compare actual output with the expected behavior.`,
    },
    {
      id: `${key}-applications`, topic, task: "applications",
      prompt: `When should I use ${topic}? Give practical programming situations.`,
      response: `## When to use ${topic}\n\n${entry.applications}\n\n**Related concepts**\n${entry.related}`,
    },
    {
      id: `${key}-advanced`, topic, task: "advanced_detail",
      prompt: `Give me an advanced explanation of ${topic}.`,
      response: `## Advanced detail: ${topic}\n\n${entry.mechanism}\n\n${entry.advanced}\n\n**Related concepts**\n${entry.related}`,
    },
  ];
}

const allRecords = OWNED_KNOWLEDGE.flatMap(makeRecords);
if (OWNED_KNOWLEDGE.length < 120 || allRecords.length < 720) {
  throw new Error("The first-party multi-domain knowledge library is too small to build the dialogue corpus.");
}

// Hold out complete topics, not random paraphrases of the same topic, to reduce leakage.
const evaluationTopicIndexes = new Set(OWNED_KNOWLEDGE.map((_, index) => index).filter((index) => index % 5 === 0));
const evaluationTopics = new Set([...evaluationTopicIndexes].map((index) => OWNED_KNOWLEDGE[index].title));
const train = allRecords.filter((record) => !evaluationTopics.has(record.topic));
const evaluation = allRecords.filter((record) => evaluationTopics.has(record.topic));

const encoder = new TextEncoder();
const byteSequences = train.map((record) => Array.from(encoder.encode(`${record.prompt}\n${record.response}`), (byte) => byte + 4));
const merges = [];
const baseVocabularySize = 260;
const mergeTarget = 384;

for (let step = 0; step < mergeTarget; step += 1) {
  const pairCounts = new Map();
  for (const sequence of byteSequences) {
    for (let position = 0; position < sequence.length - 1; position += 1) {
      const left = sequence[position];
      const right = sequence[position + 1];
      const key = `${left},${right}`;
      const item = pairCounts.get(key);
      if (item) item.count += 1;
      else pairCounts.set(key, { left, right, count: 1 });
    }
  }

  let best = null;
  for (const item of pairCounts.values()) {
    if (!best || item.count > best.count) best = item;
  }
  if (!best || best.count < 2) break;

  const id = baseVocabularySize + merges.length;
  merges.push({ left: best.left, right: best.right, id, count: best.count });
  for (let sequenceIndex = 0; sequenceIndex < byteSequences.length; sequenceIndex += 1) {
    const sequence = byteSequences[sequenceIndex];
    const rewritten = [];
    for (let position = 0; position < sequence.length; position += 1) {
      if (position < sequence.length - 1 && sequence[position] === best.left && sequence[position + 1] === best.right) {
        rewritten.push(id);
        position += 1;
      } else {
        rewritten.push(sequence[position]);
      }
    }
    byteSequences[sequenceIndex] = rewritten;
  }
}

await fs.mkdir(trainingDirectory, { recursive: true });
await fs.writeFile(corpusPath("owned-tutor-dialogue-train.jsonl"), train.map((record) => JSON.stringify(record)).join("\n") + "\n", "utf8");
await fs.writeFile(corpusPath("owned-tutor-dialogue-eval.jsonl"), evaluation.map((record) => JSON.stringify(record)).join("\n") + "\n", "utf8");

const tokenizer = {
  format: "codevisual-byte-bpe-v1",
  source: "CODEVISUAL first-party multi-domain programming knowledge packs",
  specialTokens: { pad: 0, bos: 1, eos: 2, unknown: 3 },
  byteTokenOffset: 4,
  baseVocabularySize,
  vocabularySize: baseVocabularySize + merges.length,
  merges,
  trainingTopics: [...new Set(train.map((record) => record.topic))],
  heldOutTopics: [...evaluationTopics],
};
await fs.writeFile(corpusPath("owned-tutor-tokenizer.json"), JSON.stringify(tokenizer, null, 2) + "\n", "utf8");

const wordCount = (records) => records.reduce((sum, record) => sum + `${record.prompt} ${record.response}`.trim().split(/\s+/).length, 0);
const manifest = {
  format: "codevisual-owned-dialogue-corpus-v1",
  sourceTopics: OWNED_KNOWLEDGE.length,
  totalExamples: allRecords.length,
  trainingExamples: train.length,
  evaluationExamples: evaluation.length,
  trainingTopics: [...new Set(train.map((record) => record.topic))].length,
  heldOutTopics: evaluationTopics.size,
  approximateTrainingWords: wordCount(train),
  approximateEvaluationWords: wordCount(evaluation),
  tokenizerVocabularySize: tokenizer.vocabularySize,
  tokenizerMergeCount: merges.length,
  note: "Evaluation topics are held out in full. These are compact supervised tutoring pairs, not enough data by themselves to train a capable general-purpose LLM.",
};
await fs.writeFile(corpusPath("owned-tutor-corpus-manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");

console.log("CODEVISUAL first-party multi-domain dialogue corpus and byte-BPE tokenizer built locally.");
console.log(`Topics: ${manifest.sourceTopics}; supervised examples: ${manifest.totalExamples}`);
console.log(`Train: ${manifest.trainingExamples} examples / ${manifest.trainingTopics} topics`);
console.log(`Held out: ${manifest.evaluationExamples} examples / ${manifest.heldOutTopics} complete topics`);
console.log(`Tokenizer: ${manifest.tokenizerVocabularySize} tokens (${manifest.tokenizerMergeCount} learned merges)`);
console.log("No external corpus, package, model, API, or network request was used.");

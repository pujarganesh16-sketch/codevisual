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
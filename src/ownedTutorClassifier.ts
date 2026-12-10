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
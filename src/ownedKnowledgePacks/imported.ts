import type { PythonKnowledgeEntry } from "../ownedTutorKnowledge.ts";

export type PublishedKnowledgeSubjectId =
  | "python" | "javascript" | "web" | "sql" | "algorithms"
  | "dataStructures" | "computerScience" | "softwareEngineering" | "machineLearning";
export type PublishedKnowledgeLoader = () => Promise<PythonKnowledgeEntry[]>;

// CODEVISUAL_GENERATED_IMPORTED_KNOWLEDGE_REGISTRY
// The offline publisher regenerates this small registry. Individual subject
// batches remain dynamic imports and are not added to the initial app bundle.
export const IMPORTED_KNOWLEDGE_LOADERS: Record<PublishedKnowledgeSubjectId, PublishedKnowledgeLoader[]> = {
  python: [],
  javascript: [],
  web: [],
  sql: [],
  algorithms: [],
  dataStructures: [],
  computerScience: [],
  softwareEngineering: [],
  machineLearning: [],
};

export const IMPORTED_KNOWLEDGE_COUNTS: Record<PublishedKnowledgeSubjectId, number> = {
  python: 0,
  javascript: 0,
  web: 0,
  sql: 0,
  algorithms: 0,
  dataStructures: 0,
  computerScience: 0,
  softwareEngineering: 0,
  machineLearning: 0,
};

import {
  PYTHON_KNOWLEDGE,
  type PythonKnowledgeEntry,
} from "./ownedTutorKnowledge.ts";
import { listOwnedKnowledgeEntries, OWNED_KNOWLEDGE_UPDATED_EVENT } from "./ownedKnowledgeManager.ts";
import { IMPORTED_KNOWLEDGE_COUNTS, IMPORTED_KNOWLEDGE_LOADERS } from "./ownedKnowledgePacks/imported.ts";

export type OwnedKnowledgePackId =
  | "python"
  | "javascript"
  | "web"
  | "sql"
  | "algorithms"
  | "dataStructures"
  | "computerScience"
  | "softwareEngineering"
  | "machineLearning";

export type OwnedKnowledgePackInfo = {
  id: OwnedKnowledgePackId;
  title: string;
  topicCount: number;
  loading: "bundled" | "on-demand";
};

const KNOWLEDGE_SCHEMA_VERSION = 2;
const DATABASE_NAME = "codevisual-owned-ai-knowledge";
const STORE_NAME = "subject-packs";

type PackModule = { KNOWLEDGE_PACK: PythonKnowledgeEntry[]; PACK_TITLE: string };
type PackLoader = () => Promise<PackModule>;
type CachedPack = { version: number; entries: PythonKnowledgeEntry[] };

type IndexedDocument = {
  entry: PythonKnowledgeEntry;
  fields: Array<{ tokens: string[]; weight: number }>;
  termFrequency: Map<string, number>;
  length: number;
};
type SearchIndex = {
  documents: IndexedDocument[];
  documentFrequency: Map<string, number>;
  averageLength: number;
};

const PACK_LOADERS: Record<Exclude<OwnedKnowledgePackId, "python">, PackLoader> = {
  javascript: () => import("./ownedKnowledgePacks/javascript.ts"),
  web: () => import("./ownedKnowledgePacks/web.ts"),
  sql: () => import("./ownedKnowledgePacks/sql.ts"),
  algorithms: () => import("./ownedKnowledgePacks/algorithms.ts"),
  dataStructures: () => import("./ownedKnowledgePacks/dataStructures.ts"),
  computerScience: () => import("./ownedKnowledgePacks/computerScience.ts"),
  softwareEngineering: () => import("./ownedKnowledgePacks/softwareEngineering.ts"),
  machineLearning: () => import("./ownedKnowledgePacks/machineLearning.ts"),
};

const PACK_RULES: Array<{ id: Exclude<OwnedKnowledgePackId, "python">; pattern: RegExp }> = [
  { id: "javascript", pattern: /\b(javascript|typescript|node\.?js|promise|promises|async\s*\/\s*await|async|await|closure|closures|event loop|microtask|fetch api|dom event|map\(.*=>|strict equality|type coercion)\b/i },
  { id: "web", pattern: /\b(html|css|flexbox|flex\s+box|css grid|grid layout|box model|media quer(?:y|ies)|responsive design|semantic markup|accessibility|aria|dom|browser storage|indexeddb|localstorage|web worker|web workers|web accessibility)\b/i },
  { id: "sql", pattern: /\b(sql|database|databases|query|queries|select statement|join|inner join|left join|group by|having|primary key|foreign key|transaction|acid|normalization|indexing|sql injection|cte)\b/i },
  { id: "algorithms", pattern: /\b(algorithm|algorithms|big o|time complexity|space complexity|linear search|binary search|bubble sort|insertion sort|merge sort|quicksort|quick sort|two pointers|sliding window|breadth first|bfs|depth first|dfs|dijkstra|dynamic programming|greedy|backtracking|topological sort)\b/i },
  { id: "dataStructures", pattern: /\b(data structure|data structures|array|arrays|linked list|stack|stacks|queue|queues|hash table|hash map|heap|heaps|priority queue|binary search tree|balanced tree|graph|graphs|trie|union.find|deque|dynamic array|adjacency list|tree traversal)\b/i },
  { id: "computerScience", pattern: /\b(compiler|interpreter|bytecode|jit|stack memory|heap memory|process|processes|thread|threads|concurrency|parallelism|operating system|kernel|virtual memory|dns|http|https|tls|cpu cache|cache invalidation|address space|rest api|restful)\b/i },
  { id: "softwareEngineering", pattern: /\b(git|commit|branch|merge conflict|rebase|unit test|unit testing|integration test|end.to.end test|e2e|tdd|test.driven|continuous integration|continuous delivery|ci\/cd|code review|solid|debugging|logging|observability|dependency|lockfile|input validation|authentication|authorization|xss|cross.site scripting)\b/i },
  { id: "machineLearning", pattern: /\b(machine learning|supervised learning|unsupervised learning|overfitting|underfitting|precision|recall|f1 score|embedding|embeddings|naive bayes|tokenization|tokenizer|byte.pair|bpe|language model|next.token prediction|neural network|gradient descent|learning rate|held.out evaluation|data leakage)\b/i },
];

const PYTHON_TERMS = /\b(python|pyodide|pandas|numpy|pip|list comprehension|set comprehension|decorator|generator|iterator|traceback|indentation|range\s*\(|def\s+\w+)\b/i;
const PYTHON_CONCEPT_TERMS = /\b(for loop|while loop|dictionary|dict|tuple|exception|python list|python function)\b/i;

const PACK_MEMORY_CACHE = new Map<OwnedKnowledgePackId, Promise<PythonKnowledgeEntry[]>>();
const PACK_INDEX_CACHE = new Map<OwnedKnowledgePackId, SearchIndex>();
let databasePromise: Promise<IDBDatabase | null> | null = null;

// Device-local lesson changes invalidate loaded pack data and their BM25 indexes.
if (typeof window !== "undefined") {
  window.addEventListener(OWNED_KNOWLEDGE_UPDATED_EVENT, () => {
    PACK_MEMORY_CACHE.clear();
    PACK_INDEX_CACHE.clear();
  });
}

const STOP_WORDS = new Set([
  "a", "about", "after", "again", "all", "also", "am", "an", "and", "any", "are", "as", "at",
  "be", "because", "been", "before", "being", "but", "by", "can", "could", "did", "do", "does",
  "doing", "down", "during", "each", "explain", "for", "from", "get", "give", "had", "has", "have",
  "he", "her", "here", "hers", "him", "his", "how", "i", "if", "in", "into", "is", "it", "its",
  "just", "me", "more", "most", "my", "of", "on", "one", "or", "our", "please", "show", "so",
  "some", "such", "than", "that", "the", "their", "them", "then", "there", "these", "they", "this",
  "those", "through", "to", "too", "under", "up", "us", "very", "want", "was", "we", "were", "what",
  "when", "where", "which", "while", "who", "why", "will", "with", "would", "you", "your", "vs", "versus",
]);

function tokenize(value: string): string[] {
  return (value.toLowerCase().match(/[a-z][a-z0-9_+#.-]*/g) ?? [])
    .map((token) => {
      if (token.length > 5 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
      if (token.length > 4 && token.endsWith("sses")) return token.slice(0, -2);
      if (token.length > 4 && token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
      return token;
    })
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

export function selectOwnedKnowledgePacks(query: string): OwnedKnowledgePackId[] {
  const selected: OwnedKnowledgePackId[] = PACK_RULES.filter((rule) => rule.pattern.test(query)).map((rule) => rule.id);
  if (PYTHON_TERMS.test(query) || (selected.length === 0 && PYTHON_CONCEPT_TERMS.test(query))) {
    selected.unshift("python");
  }
  if (!selected.length) selected.push("python");
  return [...new Set(selected)].slice(0, 3);
}

export function isOwnedKnowledgeDomainQuery(query: string): boolean {
  return PYTHON_TERMS.test(query) || PYTHON_CONCEPT_TERMS.test(query) || PACK_RULES.some((rule) => rule.pattern.test(query));
}

function openKnowledgeDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DATABASE_NAME, 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return databasePromise;
}

async function readCachedPack(packId: OwnedKnowledgePackId): Promise<PythonKnowledgeEntry[] | null> {
  const database = await openKnowledgeDatabase();
  if (!database) return null;
  return new Promise((resolve) => {
    try {
      const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(packId);
      request.onsuccess = () => {
        const record = request.result as CachedPack | undefined;
        resolve(record?.version === KNOWLEDGE_SCHEMA_VERSION && Array.isArray(record.entries) ? record.entries : null);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeCachedPack(packId: OwnedKnowledgePackId, entries: PythonKnowledgeEntry[]): Promise<void> {
  const database = await openKnowledgeDatabase();
  if (!database) return;
  await new Promise<void>((resolve) => {
    try {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).put({ version: KNOWLEDGE_SCHEMA_VERSION, entries } satisfies CachedPack, packId);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => resolve();
      transaction.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function loadPack(packId: OwnedKnowledgePackId): Promise<PythonKnowledgeEntry[]> {
  const existing = PACK_MEMORY_CACHE.get(packId);
  if (existing) return existing;
  const loading = (async () => {
    let builtInEntries: PythonKnowledgeEntry[];
    if (packId === "python") {
      builtInEntries = PYTHON_KNOWLEDGE;
    } else {
      const cached = await readCachedPack(packId);
      if (cached) {
        builtInEntries = cached;
      } else {
        const module = await PACK_LOADERS[packId]();
        builtInEntries = module.KNOWLEDGE_PACK;
        await writeCachedPack(packId, builtInEntries);
      }
    }
    const publishedEntries = await Promise.all((IMPORTED_KNOWLEDGE_LOADERS[packId] ?? []).map((load) => load()));
    const locallyManagedEntries = await listOwnedKnowledgeEntries(packId);
    return [...builtInEntries, ...publishedEntries.flat(), ...locallyManagedEntries];
  })();
  PACK_MEMORY_CACHE.set(packId, loading);
  try {
    return await loading;
  } catch (error) {
    PACK_MEMORY_CACHE.delete(packId);
    throw error;
  }
}

function buildSearchIndex(entries: PythonKnowledgeEntry[]): SearchIndex {
  const documentFrequency = new Map<string, number>();
  const documents = entries.map((entry): IndexedDocument => {
    const fields = [
      { text: entry.title, weight: 6 },
      { text: entry.keywords.join(" "), weight: 5 },
      { text: entry.category, weight: 1.2 },
      { text: entry.definition, weight: 1.6 },
      { text: entry.purpose, weight: 0.9 },
      { text: entry.problem, weight: 0.8 },
      { text: entry.mechanism, weight: 1.4 },
      { text: entry.syntax, weight: 0.7 },
      { text: entry.example, weight: 0.7 },
      { text: entry.expectedOutput, weight: 0.4 },
      { text: entry.applications, weight: 0.9 },
      { text: entry.commonMistakes, weight: 0.8 },
      { text: entry.related, weight: 1.1 },
      { text: entry.advanced, weight: 0.8 },
    ].map((field) => ({ tokens: tokenize(field.text), weight: field.weight }));
    const termFrequency = new Map<string, number>();
    for (const field of fields) {
      for (const token of field.tokens) termFrequency.set(token, (termFrequency.get(token) ?? 0) + 1);
    }
    for (const token of termFrequency.keys()) documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    return { entry, fields, termFrequency, length: [...termFrequency.values()].reduce((sum, count) => sum + count, 0) };
  });
  const averageLength = documents.reduce((sum, document) => sum + document.length, 0) / Math.max(1, documents.length);
  return { documents, documentFrequency, averageLength };
}

function getSearchIndex(packId: OwnedKnowledgePackId, entries: PythonKnowledgeEntry[]): SearchIndex {
  const cached = PACK_INDEX_CACHE.get(packId);
  if (cached) return cached;
  const index = buildSearchIndex(entries);
  PACK_INDEX_CACHE.set(packId, index);
  return index;
}

function rankEntries(index: SearchIndex, query: string): Array<{ entry: PythonKnowledgeEntry; score: number }> {
  const queryTokens = [...new Set(tokenize(query))];
  if (!queryTokens.length) return [];
  const normalizedQuery = query.toLowerCase().replace(/[^a-z0-9+#.]+/g, " ").trim();
  const k1 = 1.35;
  const b = 0.72;
  return index.documents.map((document) => {
    let score = 0;
    for (const token of queryTokens) {
      const df = index.documentFrequency.get(token) ?? 0;
      if (!df) continue;
      const idf = Math.log(1 + (index.documents.length - df + 0.5) / (df + 0.5));
      for (const field of document.fields) {
        let frequency = 0;
        for (const fieldToken of field.tokens) if (fieldToken === token) frequency += 1;
        if (!frequency) continue;
        const lengthNorm = 1 - b + b * (document.length / Math.max(1, index.averageLength));
        const bm25 = (frequency * (k1 + 1)) / (frequency + k1 * lengthNorm);
        score += idf * bm25 * field.weight;
      }
    }
    const title = document.entry.title.toLowerCase();
    if (normalizedQuery && title.includes(normalizedQuery)) score += 14;
    for (const phrase of document.entry.keywords) {
      const normalizedPhrase = phrase.toLowerCase();
      if (normalizedPhrase.length > 3 && normalizedQuery.includes(normalizedPhrase)) score += 6;
    }
    return { entry: document.entry, score };
  }).filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score || left.entry.title.localeCompare(right.entry.title));
}

export async function retrieveOwnedKnowledge(query: string, limit = 8): Promise<PythonKnowledgeEntry[]> {
  const packIds = selectOwnedKnowledgePacks(query);
  const packs = await Promise.all(packIds.map(async (packId) => {
    const entries = await loadPack(packId);
    return rankEntries(getSearchIndex(packId, entries), query);
  }));
  return packs.flat().sort((left, right) => right.score - left.score || left.entry.title.localeCompare(right.entry.title))
    .slice(0, Math.max(1, limit)).map((item) => item.entry);
}

/** Build-time loader for one complete subject, including published first-party shards. */
export async function loadOwnedKnowledgePackForTraining(packId: OwnedKnowledgePackId): Promise<PythonKnowledgeEntry[]> {
  let builtInEntries: PythonKnowledgeEntry[];
  if (packId === "python") {
    builtInEntries = PYTHON_KNOWLEDGE;
  } else {
    const module = await PACK_LOADERS[packId]();
    builtInEntries = module.KNOWLEDGE_PACK;
  }
  const publishedEntries = await Promise.all((IMPORTED_KNOWLEDGE_LOADERS[packId] ?? []).map((load) => load()));
  return [...builtInEntries, ...publishedEntries.flat()];
}

/** Training-only loader includes all built-in and repository-published lessons. */
export async function loadAllOwnedKnowledgeForTraining(): Promise<PythonKnowledgeEntry[]> {
  const packIds: OwnedKnowledgePackId[] = ["python", ...Object.keys(PACK_LOADERS) as Array<Exclude<OwnedKnowledgePackId, "python">>];
  const packs = await Promise.all(packIds.map((packId) => loadOwnedKnowledgePackForTraining(packId)));
  return packs.flat();
}

export function getOwnedKnowledgePackCatalog(): OwnedKnowledgePackInfo[] {
  return [
    { id: "python", title: "Python", topicCount: PYTHON_KNOWLEDGE.length + IMPORTED_KNOWLEDGE_COUNTS.python, loading: "bundled" },
    { id: "javascript", title: "JavaScript and TypeScript", topicCount: 16 + IMPORTED_KNOWLEDGE_COUNTS.javascript, loading: "on-demand" },
    { id: "web", title: "HTML, CSS, and Browser Platform", topicCount: 14 + IMPORTED_KNOWLEDGE_COUNTS.web, loading: "on-demand" },
    { id: "sql", title: "SQL and Relational Databases", topicCount: 14 + IMPORTED_KNOWLEDGE_COUNTS.sql, loading: "on-demand" },
    { id: "algorithms", title: "Algorithms and Complexity", topicCount: 16 + IMPORTED_KNOWLEDGE_COUNTS.algorithms, loading: "on-demand" },
    { id: "dataStructures", title: "Data Structures", topicCount: 13 + IMPORTED_KNOWLEDGE_COUNTS.dataStructures, loading: "on-demand" },
    { id: "computerScience", title: "Computer Science Fundamentals", topicCount: 12 + IMPORTED_KNOWLEDGE_COUNTS.computerScience, loading: "on-demand" },
    { id: "softwareEngineering", title: "Software Engineering and Testing", topicCount: 15 + IMPORTED_KNOWLEDGE_COUNTS.softwareEngineering, loading: "on-demand" },
    { id: "machineLearning", title: "Machine Learning Fundamentals", topicCount: 11 + IMPORTED_KNOWLEDGE_COUNTS.machineLearning, loading: "on-demand" },
  ];
}

export function getOwnedKnowledgeRuntimeStats(): { packCount: number; topicCount: number; loadedPackCount: number; cache: "IndexedDB when available" } {
  const catalog = getOwnedKnowledgePackCatalog();
  return {
    packCount: catalog.length,
    topicCount: catalog.reduce((sum, pack) => sum + pack.topicCount, 0),
    loadedPackCount: PACK_MEMORY_CACHE.size,
    cache: "IndexedDB when available",
  };
}

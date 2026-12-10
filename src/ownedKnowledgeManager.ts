import type { PythonKnowledgeEntry } from "./ownedTutorKnowledge.ts";

export const OWNED_KNOWLEDGE_SCHEMA_VERSION = 1;
export const OWNED_KNOWLEDGE_UPDATED_EVENT = "codevisual:owned-knowledge-updated";

export type OwnedKnowledgeSubjectId =
  | "python"
  | "javascript"
  | "web"
  | "sql"
  | "algorithms"
  | "dataStructures"
  | "computerScience"
  | "softwareEngineering"
  | "machineLearning";

export type OwnedKnowledgeProvenance = {
  sourceName: string;
  referenceUrl?: string;
  license?: string;
};

export type OwnedKnowledgeRecord = {
  id: string;
  subjectId: OwnedKnowledgeSubjectId;
  entry: PythonKnowledgeEntry;
  fingerprint: string;
  createdAt: string;
  updatedAt: string;
  provenance: OwnedKnowledgeProvenance;
};

export type OwnedKnowledgeBundleItem = {
  subjectId: OwnedKnowledgeSubjectId;
  entry: PythonKnowledgeEntry;
  provenance?: OwnedKnowledgeProvenance;
};

export type OwnedKnowledgeBundle = {
  format: "codevisual-owned-knowledge";
  schemaVersion: number;
  exportedAt?: string;
  entries: OwnedKnowledgeBundleItem[];
};

export type OwnedKnowledgeDuplicate = {
  kind: "exact" | "near";
  title: string;
  similarity: number;
};

export type OwnedKnowledgeIngestResult = {
  added: number;
  skippedExactDuplicates: number;
  skippedNearDuplicates: number;
  records: OwnedKnowledgeRecord[];
  warnings: string[];
};

const SUBJECT_IDS: readonly OwnedKnowledgeSubjectId[] = [
  "python", "javascript", "web", "sql", "algorithms", "dataStructures",
  "computerScience", "softwareEngineering", "machineLearning",
];

const REQUIRED_TEXT_FIELDS = [
  "category", "title", "definition", "purpose", "problem", "mechanism",
  "syntax", "example", "expectedOutput", "applications", "commonMistakes",
  "related", "advanced",
] as const;

type RequiredTextField = typeof REQUIRED_TEXT_FIELDS[number];

const FIELD_LIMITS: Record<RequiredTextField, number> = {
  category: 120,
  title: 180,
  definition: 3_500,
  purpose: 2_500,
  problem: 2_500,
  mechanism: 3_500,
  syntax: 5_000,
  example: 7_000,
  expectedOutput: 3_000,
  applications: 2_500,
  commonMistakes: 2_500,
  related: 1_500,
  advanced: 3_500,
};

const MAX_ENTRY_CHARACTERS = 30_000;
const MAX_MANAGED_RECORDS = 5_000;
const MAX_MANAGED_BYTES = 40 * 1024 * 1024;
// Browser-local export/import supports the full bounded library. The repository
// publisher applies a smaller 3 MB / 500-entry release-batch limit separately.
const MAX_BUNDLE_ENTRIES = MAX_MANAGED_RECORDS;
const MAX_BUNDLE_BYTES = 45 * 1024 * 1024;
const ALLOWED_CODE_LANGUAGES = new Set(["python", "javascript", "typescript", "html", "css", "sql", "text"]);
const DB_NAME = "codevisual-owned-ai-managed-knowledge";
const DB_VERSION = 2;
const RAW_HTML_TAG_PATTERN = /<\s*\/?\s*(?:!--|!doctype\b|(?:a|abbr|address|article|aside|audio|b|base|blockquote|body|br|button|canvas|caption|code|col|data|dd|details|dialog|div|dl|dt|em|embed|fieldset|figcaption|figure|footer|form|h[1-6]|head|header|hr|html|iframe|img|input|label|legend|li|link|main|map|math|meta|nav|object|ol|optgroup|option|output|p|picture|pre|progress|q|script|section|select|small|source|span|strong|style|summary|svg|table|tbody|td|template|textarea|tfoot|th|thead|time|title|tr|track|u|ul|video|wbr)\b|[a-z][a-z0-9]*-[a-z0-9-]*\b)[^>]*>/i;
const STORE_NAME = "entries";
const SUBJECT_INDEX = "by-subject";

let databasePromise: Promise<IDBDatabase> | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function ownedKnowledgeRecordByteLength(record: Pick<OwnedKnowledgeRecord, "subjectId" | "entry" | "provenance">): number {
  return utf8ByteLength(JSON.stringify(record));
}

function normalizeText(value: unknown, field: string, maxLength: number, options: { allowMarkup?: boolean } = {}): string {
  if (typeof value !== "string") throw new Error(`${field} must be text.`);
  const normalized = value
    .replace(/\r\n?/g, "\n")
    .split(String.fromCharCode(0)).join("")
    .trim();
  if (!normalized) throw new Error(`${field} cannot be empty.`);
  if (normalized.length > maxLength) throw new Error(`${field} exceeds the ${maxLength.toLocaleString()} character limit.`);
  if (!options.allowMarkup && RAW_HTML_TAG_PATTERN.test(normalized)) {
    throw new Error(`${field} contains raw HTML. Store prose as plain text or Markdown; markup is allowed only inside an HTML/JS/TS code example.`);
  }
  if (/\b(?:javascript|vbscript|data)\s*:/i.test(normalized)) {
    throw new Error(`${field} contains an unsafe script or data URL.`);
  }
  return normalized;
}

export function normalizeOwnedKnowledgeEntry(value: unknown): PythonKnowledgeEntry {
  if (!isRecord(value)) throw new Error("Each lesson entry must be a JSON object.");

  const codeLanguage = value.codeLanguage === undefined
    ? undefined
    : normalizeText(value.codeLanguage, "codeLanguage", 24).toLowerCase();
  if (codeLanguage && !ALLOWED_CODE_LANGUAGES.has(codeLanguage)) {
    throw new Error(`Unsupported codeLanguage '${codeLanguage}'. Allowed: ${[...ALLOWED_CODE_LANGUAGES].join(", ")}.`);
  }

  const codeMayContainMarkup = codeLanguage === "html" || codeLanguage === "javascript" || codeLanguage === "typescript";
  const codeFields = new Set<RequiredTextField>(["syntax", "example", "expectedOutput"]);
  const normalized = {} as Record<RequiredTextField, string>;
  for (const field of REQUIRED_TEXT_FIELDS) {
    const text = normalizeText(value[field], field, FIELD_LIMITS[field], {
      allowMarkup: codeMayContainMarkup && codeFields.has(field),
    });
    if (codeFields.has(field) && text.includes("```")) {
      throw new Error(`${field} must contain only the code/output itself, without Markdown code-fence markers.`);
    }
    normalized[field] = text;
  }

  if (!Array.isArray(value.keywords) || value.keywords.length < 1 || value.keywords.length > 24) {
    throw new Error("keywords must contain between 1 and 24 items.");
  }
  const keywords = [...new Set(value.keywords.map((keyword, index) => {
    const text = normalizeText(keyword, `keywords[${index}]`, 64);
    if (text.length < 2) throw new Error(`keywords[${index}] must contain at least two characters.`);
    return text;
  }))];
  if (keywords.length === 0) throw new Error("At least one unique keyword is required.");

  const totalCharacters = Object.values(normalized).reduce((sum, field) => sum + field.length, 0)
    + keywords.reduce((sum, keyword) => sum + keyword.length, 0);
  if (totalCharacters > MAX_ENTRY_CHARACTERS) {
    throw new Error(`The lesson is too large (${totalCharacters.toLocaleString()} characters; maximum ${MAX_ENTRY_CHARACTERS.toLocaleString()}).`);
  }

  return { ...normalized, keywords, ...(codeLanguage ? { codeLanguage } : {}) };
}

export function isOwnedKnowledgeSubjectId(value: unknown): value is OwnedKnowledgeSubjectId {
  return typeof value === "string" && SUBJECT_IDS.includes(value as OwnedKnowledgeSubjectId);
}

function normalizeProvenance(value: unknown): OwnedKnowledgeProvenance {
  if (value === undefined || value === null) return { sourceName: "CODEVISUAL authored" };
  if (!isRecord(value)) throw new Error("provenance must be an object.");
  const sourceName = typeof value.sourceName === "string" && value.sourceName.trim()
    ? normalizeText(value.sourceName, "provenance.sourceName", 160)
    : "User-provided source";
  let referenceUrl: string | undefined;
  if (value.referenceUrl !== undefined && value.referenceUrl !== "") {
    referenceUrl = normalizeText(value.referenceUrl, "provenance.referenceUrl", 2_000);
    let parsed: URL;
    try { parsed = new URL(referenceUrl); } catch { throw new Error("provenance.referenceUrl must be a valid HTTP or HTTPS URL."); }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("provenance.referenceUrl must use HTTP or HTTPS.");
    }
    if (parsed.username || parsed.password) {
      throw new Error("provenance.referenceUrl must not contain embedded credentials.");
    }
  }
  let license: string | undefined;
  if (value.license !== undefined && value.license !== "") {
    license = normalizeText(value.license, "provenance.license", 160);
  }
  return { sourceName, ...(referenceUrl ? { referenceUrl } : {}), ...(license ? { license } : {}) };
}

function normalizeTokenText(value: string): string {
  return value.toLocaleLowerCase().normalize("NFKC")
    .replace(/[^\p{L}\p{N}+#._-]+/gu, " ").replace(/\s+/g, " ").trim();
}

function hashString(value: string, seed: number): string {
  let hash = seed >>> 0;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function fingerprintOwnedKnowledgeEntry(entry: PythonKnowledgeEntry): string {
  const canonical = [
    entry.category, entry.title, ...entry.keywords, entry.definition, entry.purpose,
    entry.problem, entry.mechanism, entry.syntax, entry.example, entry.expectedOutput,
    entry.applications, entry.commonMistakes, entry.related, entry.advanced,
    entry.codeLanguage ?? "python",
  ].map(normalizeTokenText).join("\n");
  return `${hashString(canonical, 2_166_136_261)}${hashString(canonical, 2_654_435_761)}`;
}

function getSimilarityTokens(entry: PythonKnowledgeEntry): Set<string> {
  const text = [entry.title, ...entry.keywords, entry.definition, entry.purpose, entry.mechanism]
    .join(" ").toLocaleLowerCase().normalize("NFKC");
  return new Set((text.match(/[\p{L}\p{N}+#._-]{2,}/gu) ?? []).map((token) => token.trim()).filter(Boolean));
}

type DuplicateIndexRecord = { title: string; tokens: Set<string> };
export type OwnedKnowledgeDuplicateIndex = {
  exactTitles: Map<string, string>;
  exactFingerprints: Map<string, string>;
  records: Map<number, DuplicateIndexRecord>;
  postings: Map<string, Set<number>>;
  nextId: number;
};

export function createOwnedKnowledgeDuplicateIndex(
  existing: Array<{ entry: PythonKnowledgeEntry; fingerprint?: string }>,
): OwnedKnowledgeDuplicateIndex {
  const index: OwnedKnowledgeDuplicateIndex = {
    exactTitles: new Map(),
    exactFingerprints: new Map(),
    records: new Map(),
    postings: new Map(),
    nextId: 0,
  };
  for (const record of existing) {
    addOwnedKnowledgeDuplicateIndexEntry(record.entry, index, record.fingerprint);
  }
  return index;
}

export function addOwnedKnowledgeDuplicateIndexEntry(
  entry: PythonKnowledgeEntry,
  index: OwnedKnowledgeDuplicateIndex,
  knownFingerprint?: string,
): void {
  const id = index.nextId++;
  const title = normalizeTokenText(entry.title);
  const fingerprint = knownFingerprint ?? fingerprintOwnedKnowledgeEntry(entry);
  const tokens = getSimilarityTokens(entry);
  if (!index.exactTitles.has(title)) index.exactTitles.set(title, entry.title);
  if (!index.exactFingerprints.has(fingerprint)) index.exactFingerprints.set(fingerprint, entry.title);
  index.records.set(id, { title: entry.title, tokens });
  for (const token of tokens) {
    let posting = index.postings.get(token);
    if (!posting) {
      posting = new Set<number>();
      index.postings.set(token, posting);
    }
    posting.add(id);
  }
}

export function findOwnedKnowledgeDuplicateInIndex(
  candidate: PythonKnowledgeEntry,
  index: OwnedKnowledgeDuplicateIndex,
): OwnedKnowledgeDuplicate | null {
  const candidateFingerprint = fingerprintOwnedKnowledgeEntry(candidate);
  const candidateTitle = normalizeTokenText(candidate.title);
  const exactTitle = index.exactTitles.get(candidateTitle);
  if (exactTitle) return { kind: "exact", title: exactTitle, similarity: 1 };
  const exactFingerprint = index.exactFingerprints.get(candidateFingerprint);
  if (exactFingerprint) return { kind: "exact", title: exactFingerprint, similarity: 1 };

  const candidateTokens = getSimilarityTokens(candidate);
  if (!candidateTokens.size) return null;
  const sharedCounts = new Map<number, number>();
  for (const token of candidateTokens) {
    for (const id of index.postings.get(token) ?? []) {
      sharedCounts.set(id, (sharedCounts.get(id) ?? 0) + 1);
    }
  }

  let bestNear: OwnedKnowledgeDuplicate | null = null;
  for (const [id, shared] of sharedCounts) {
    const record = index.records.get(id);
    if (!record) continue;
    // Jaccard >= 0.84 requires this many shared tokens. Skip impossible
    // candidates before calculating unions to keep large imports responsive.
    const minimumShared = Math.ceil((0.84 * (candidateTokens.size + record.tokens.size)) / 1.84 - 1e-9);
    if (shared < minimumShared) continue;
    const similarity = shared / (candidateTokens.size + record.tokens.size - shared);
    if (similarity >= 0.84 && (!bestNear || similarity > bestNear.similarity)) {
      bestNear = { kind: "near", title: record.title, similarity };
    }
  }
  return bestNear;
}

export function findOwnedKnowledgeDuplicate(
  candidate: PythonKnowledgeEntry,
  existing: Array<{ entry: PythonKnowledgeEntry; fingerprint?: string }>,
): OwnedKnowledgeDuplicate | null {
  return findOwnedKnowledgeDuplicateInIndex(candidate, createOwnedKnowledgeDuplicateIndex(existing));
}

export function parseOwnedKnowledgeBundle(raw: string): OwnedKnowledgeBundleItem[] {
  if (utf8ByteLength(raw) > MAX_BUNDLE_BYTES) {
    throw new Error(`Import file exceeds ${MAX_BUNDLE_BYTES / (1024 * 1024)} MB.`);
  }
  let parsed: unknown;
  try { parsed = JSON.parse(raw) as unknown; } catch { throw new Error("The selected file is not valid JSON."); }
  if (!isRecord(parsed)) throw new Error("The import must be a CODEVISUAL knowledge bundle object.");
  if (parsed.format !== "codevisual-owned-knowledge") throw new Error("Unrecognized bundle format. Export a CODEVISUAL knowledge bundle first.");
  if (parsed.schemaVersion !== OWNED_KNOWLEDGE_SCHEMA_VERSION) {
    throw new Error(`Unsupported knowledge schema version '${String(parsed.schemaVersion)}'. Expected ${OWNED_KNOWLEDGE_SCHEMA_VERSION}.`);
  }
  if (!Array.isArray(parsed.entries) || parsed.entries.length === 0 || parsed.entries.length > MAX_BUNDLE_ENTRIES) {
    throw new Error(`entries must contain between 1 and ${MAX_BUNDLE_ENTRIES} lessons.`);
  }

  const normalized: OwnedKnowledgeBundleItem[] = [];
  const fingerprints = new Set<string>();
  for (let index = 0; index < parsed.entries.length; index += 1) {
    const item = parsed.entries[index];
    if (!isRecord(item)) throw new Error(`Entry ${index + 1} must be an object.`);
    const subjectId = item.subjectId ?? item.packId;
    if (!isOwnedKnowledgeSubjectId(subjectId)) {
      throw new Error(`Entry ${index + 1} has an unsupported subjectId.`);
    }
    const entry = normalizeOwnedKnowledgeEntry(item.entry);
    const fingerprint = `${subjectId}:${fingerprintOwnedKnowledgeEntry(entry)}`;
    if (fingerprints.has(fingerprint)) throw new Error(`Entry ${index + 1} duplicates an earlier lesson in this import file: '${entry.title}'.`);
    fingerprints.add(fingerprint);
    normalized.push({ subjectId, entry, provenance: normalizeProvenance(item.provenance) });
  }
  return normalized;
}

function makeRecordId(subjectId: OwnedKnowledgeSubjectId, entry: PythonKnowledgeEntry): string {
  const slug = normalizeTokenText(entry.title).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "lesson";
  return `${subjectId}:${slug}:${fingerprintOwnedKnowledgeEntry(entry)}`;
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("This browser does not provide IndexedDB. Knowledge management requires local browser storage."));
  if (databasePromise) return databasePromise;
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest;
    let settled = false;
    try { request = indexedDB.open(DB_NAME, DB_VERSION); }
    catch (error) { reject(error); return; }
    request.onupgradeneeded = () => {
      const database = request.result;
      const transaction = request.transaction;
      const store = database.objectStoreNames.contains(STORE_NAME)
        ? transaction?.objectStore(STORE_NAME)
        : database.createObjectStore(STORE_NAME, { keyPath: "id" });
      if (store && !store.indexNames.contains(SUBJECT_INDEX)) {
        store.createIndex(SUBJECT_INDEX, "subjectId", { unique: false });
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      if (settled) {
        database.close();
        return;
      }
      database.onversionchange = () => {
        database.close();
        databasePromise = null;
      };
      settled = true;
      resolve(database);
    };
    request.onerror = () => {
      if (settled) return;
      settled = true;
      reject(request.error ?? new Error("Could not open local knowledge storage."));
    };
    request.onblocked = () => {
      if (settled) return;
      settled = true;
      reject(new Error("Knowledge storage upgrade is blocked by another open CODEVISUAL tab. Close other CODEVISUAL tabs and retry."));
    };
  }).catch((error: unknown) => {
    databasePromise = null;
    throw error;
  });
  databasePromise = opening;
  return opening;
}

function notifyKnowledgeChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OWNED_KNOWLEDGE_UPDATED_EVENT));
}

export async function listOwnedKnowledgeRecords(subjectId?: OwnedKnowledgeSubjectId): Promise<OwnedKnowledgeRecord[]> {
  const database = await openDatabase();
  const records = await new Promise<OwnedKnowledgeRecord[]>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const store = transaction.objectStore(STORE_NAME);
    const request = subjectId && store.indexNames.contains(SUBJECT_INDEX)
      ? store.index(SUBJECT_INDEX).getAll(subjectId)
      : store.getAll();
    request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result as OwnedKnowledgeRecord[] : []);
    request.onerror = () => reject(request.error ?? new Error("Could not read the local knowledge library."));
  });
  return records
    .filter((record) => !subjectId || record.subjectId === subjectId)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

export async function listOwnedKnowledgeEntries(subjectId: OwnedKnowledgeSubjectId): Promise<PythonKnowledgeEntry[]> {
  // Retrieval remains available in restricted/private browsing contexts where
  // IndexedDB is unavailable; only user-managed additions are omitted there.
  if (typeof indexedDB === "undefined") return [];
  try {
    const records = await listOwnedKnowledgeRecords(subjectId);
    return records.map((record) => record.entry);
  } catch {
    return [];
  }
}

export async function ingestOwnedKnowledgeBundle(
  items: OwnedKnowledgeBundleItem[],
  options: { allowNearDuplicates?: boolean } = {},
): Promise<OwnedKnowledgeIngestResult> {
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_BUNDLE_ENTRIES) {
    throw new Error(`Provide between 1 and ${MAX_BUNDLE_ENTRIES} lessons to import.`);
  }
  const existingRecords = await listOwnedKnowledgeRecords();
  const staged: OwnedKnowledgeRecord[] = [];
  const warnings: string[] = [];
  const duplicateIndexes = new Map<OwnedKnowledgeSubjectId, OwnedKnowledgeDuplicateIndex>();
  for (const subjectId of SUBJECT_IDS) {
    duplicateIndexes.set(subjectId, createOwnedKnowledgeDuplicateIndex(
      existingRecords.filter((record) => record.subjectId === subjectId)
        .map((record) => ({ entry: record.entry, fingerprint: record.fingerprint })),
    ));
  }
  let skippedExactDuplicates = 0;
  let skippedNearDuplicates = 0;
  const now = new Date().toISOString();

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    if (!isOwnedKnowledgeSubjectId(item.subjectId)) throw new Error(`Entry ${index + 1} has an unsupported subject.`);
    const entry = normalizeOwnedKnowledgeEntry(item.entry);
    const duplicateIndex = duplicateIndexes.get(item.subjectId)!;
    const duplicate = findOwnedKnowledgeDuplicateInIndex(entry, duplicateIndex);
    if (duplicate?.kind === "exact") {
      skippedExactDuplicates += 1;
      warnings.push(`Skipped '${entry.title}': same title or identical content already exists.`);
      continue;
    }
    if (duplicate?.kind === "near" && !options.allowNearDuplicates) {
      skippedNearDuplicates += 1;
      warnings.push(`Skipped '${entry.title}': it may overlap '${duplicate.title}' (${Math.round(duplicate.similarity * 100)}% token similarity). Review the lesson or explicitly allow near-duplicates.`);
      continue;
    }
    const fingerprint = fingerprintOwnedKnowledgeEntry(entry);
    staged.push({
      id: makeRecordId(item.subjectId, entry),
      subjectId: item.subjectId,
      entry,
      fingerprint,
      createdAt: now,
      updatedAt: now,
      provenance: normalizeProvenance(item.provenance),
    });
    addOwnedKnowledgeDuplicateIndexEntry(entry, duplicateIndex, fingerprint);
  }

  if (staged.length) {
    const nextRecordCount = existingRecords.length + staged.length;
    if (nextRecordCount > MAX_MANAGED_RECORDS) {
      throw new Error(`The local knowledge library is at its ${MAX_MANAGED_RECORDS.toLocaleString()} lesson limit. Export your library or remove unused custom lessons before importing more.`);
    }
    const currentBytes = existingRecords.reduce((sum, record) => sum + ownedKnowledgeRecordByteLength(record), 0);
    const addedBytes = staged.reduce((sum, record) => sum + ownedKnowledgeRecordByteLength(record), 0);
    if (currentBytes + addedBytes > MAX_MANAGED_BYTES) {
      throw new Error(`The local knowledge library is at its ${Math.round(MAX_MANAGED_BYTES / (1024 * 1024))} MB storage limit. Export the library and curate a smaller set.`);
    }
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      const store = transaction.objectStore(STORE_NAME);
      for (const record of staged) store.put(record);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not save imported knowledge."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Knowledge import was rolled back."));
    });
    notifyKnowledgeChanged();
  }

  return {
    added: staged.length,
    skippedExactDuplicates,
    skippedNearDuplicates,
    records: staged,
    warnings,
  };
}

export async function addOwnedKnowledgeEntry(
  subjectId: OwnedKnowledgeSubjectId,
  rawEntry: unknown,
  provenance: OwnedKnowledgeProvenance,
): Promise<OwnedKnowledgeIngestResult> {
  const entry = normalizeOwnedKnowledgeEntry(rawEntry);
  return ingestOwnedKnowledgeBundle([{ subjectId, entry, provenance }]);
}

export async function deleteOwnedKnowledgeRecord(id: string): Promise<void> {
  if (!id.trim()) throw new Error("A knowledge record ID is required.");
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not delete the knowledge record."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Knowledge deletion was rolled back."));
  });
  notifyKnowledgeChanged();
}

export async function exportOwnedKnowledgeBundle(): Promise<OwnedKnowledgeBundle> {
  const entries = await listOwnedKnowledgeRecords();
  const bundle: OwnedKnowledgeBundle = {
    format: "codevisual-owned-knowledge",
    schemaVersion: OWNED_KNOWLEDGE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    entries: entries.map(({ subjectId, entry, provenance }) => ({ subjectId, entry, provenance })),
  };
  if (utf8ByteLength(JSON.stringify(bundle)) > MAX_BUNDLE_BYTES) {
    throw new Error(`The exported knowledge bundle exceeds the ${Math.round(MAX_BUNDLE_BYTES / (1024 * 1024))} MB import/export limit. Remove or split some local lessons before exporting.`);
  }
  return bundle;
}

export function getOwnedKnowledgeSubjectOptions(): Array<{ id: OwnedKnowledgeSubjectId; label: string; codeLanguage: string }> {
  return [
    { id: "python", label: "Python", codeLanguage: "python" },
    { id: "javascript", label: "JavaScript / TypeScript", codeLanguage: "javascript" },
    { id: "web", label: "HTML / CSS / Browser", codeLanguage: "html" },
    { id: "sql", label: "SQL / Databases", codeLanguage: "sql" },
    { id: "algorithms", label: "Algorithms", codeLanguage: "python" },
    { id: "dataStructures", label: "Data Structures", codeLanguage: "python" },
    { id: "computerScience", label: "Computer Science", codeLanguage: "text" },
    { id: "softwareEngineering", label: "Software Engineering", codeLanguage: "text" },
    { id: "machineLearning", label: "Machine Learning", codeLanguage: "python" },
  ];
}

export const OWNED_KNOWLEDGE_IMPORT_LIMITS = {
  maxBundleBytes: MAX_BUNDLE_BYTES,
  maxEntries: MAX_BUNDLE_ENTRIES,
  maxEntryCharacters: MAX_ENTRY_CHARACTERS,
  maxManagedRecords: MAX_MANAGED_RECORDS,
  maxManagedBytes: MAX_MANAGED_BYTES,
} as const;

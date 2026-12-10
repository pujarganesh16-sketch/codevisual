import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ChangeEvent } from "react";
import {
  addOwnedKnowledgeEntry,
  deleteOwnedKnowledgeRecord,
  exportOwnedKnowledgeBundle,
  getOwnedKnowledgeSubjectOptions,
  ingestOwnedKnowledgeBundle,
  listOwnedKnowledgeRecords,
  OWNED_KNOWLEDGE_IMPORT_LIMITS,
  parseOwnedKnowledgeBundle,
  type OwnedKnowledgeRecord,
  type OwnedKnowledgeSubjectId,
} from "./ownedKnowledgeManager";
import "./OwnedKnowledgeStudio.css";

type Props = { onClose: () => void };
type LessonDraft = {
  title: string;
  category: string;
  keywords: string;
  definition: string;
  purpose: string;
  problem: string;
  mechanism: string;
  syntax: string;
  example: string;
  expectedOutput: string;
  applications: string;
  commonMistakes: string;
  related: string;
  advanced: string;
  codeLanguage: string;
  sourceName: string;
  referenceUrl: string;
  license: string;
};

const EMPTY_DRAFT: LessonDraft = {
  title: "", category: "Programming Fundamentals", keywords: "", definition: "", purpose: "",
  problem: "", mechanism: "", syntax: "", example: "", expectedOutput: "", applications: "",
  commonMistakes: "", related: "", advanced: "", codeLanguage: "python",
  sourceName: "CODEVISUAL authored", referenceUrl: "", license: "",
};

const SUBJECT_OPTIONS = getOwnedKnowledgeSubjectOptions();
const LIBRARY_PAGE_SIZE = 60;

function bytesLabel(value: number): string {
  if (value < 1_024) return `${value} B`;
  if (value < 1_048_576) return `${(value / 1_024).toFixed(1)} KB`;
  return `${(value / 1_048_576).toFixed(2)} MB`;
}

export default function OwnedKnowledgeStudio({ onClose }: Props) {
  const [subjectId, setSubjectId] = useState<OwnedKnowledgeSubjectId>("python");
  const [draft, setDraft] = useState<LessonDraft>(EMPTY_DRAFT);
  const [records, setRecords] = useState<OwnedKnowledgeRecord[]>([]);
  const [filter, setFilter] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const [allowNearDuplicates, setAllowNearDuplicates] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await listOwnedKnowledgeRecords();
      setRecords(next);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not open local knowledge storage.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    void listOwnedKnowledgeRecords().then((next) => {
      if (!active) return;
      setRecords(next);
      setError("");
    }).catch((loadError: unknown) => {
      if (!active) return;
      setError(loadError instanceof Error ? loadError.message : "Could not open local knowledge storage.");
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [busy, onClose]);

  const filteredRecords = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return records;
    // Search compact metadata only; do not scan every paragraph on each keystroke.
    return records.filter((record) => [
      record.entry.title,
      record.entry.category,
      record.entry.keywords.join(" "),
      record.subjectId,
      record.provenance.sourceName,
    ].some((value) => value.toLowerCase().includes(query)));
  }, [filter, records]);
  const pageCount = Math.max(1, Math.ceil(filteredRecords.length / LIBRARY_PAGE_SIZE));
  const activePageIndex = Math.min(pageIndex, pageCount - 1);
  const visibleRecords = useMemo(() => filteredRecords.slice(
    activePageIndex * LIBRARY_PAGE_SIZE,
    (activePageIndex + 1) * LIBRARY_PAGE_SIZE,
  ), [activePageIndex, filteredRecords]);
  const managedTextBytes = useMemo(() => {
    const encoder = new TextEncoder();
    return records.reduce((sum, record) => sum + encoder.encode(JSON.stringify({
      subjectId: record.subjectId,
      entry: record.entry,
      provenance: record.provenance,
    })).byteLength, 0);
  }, [records]);

  const subjectCounts = useMemo(() => records.reduce<Record<string, number>>((counts, record) => {
    counts[record.subjectId] = (counts[record.subjectId] ?? 0) + 1;
    return counts;
  }, {}), [records]);

  function updateDraft<K extends keyof LessonDraft>(key: K, value: LessonDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const entry = {
        category: draft.category,
        title: draft.title,
        keywords: draft.keywords.split(",").map((value) => value.trim()).filter(Boolean),
        definition: draft.definition,
        purpose: draft.purpose,
        problem: draft.problem,
        mechanism: draft.mechanism,
        syntax: draft.syntax,
        example: draft.example,
        expectedOutput: draft.expectedOutput,
        applications: draft.applications,
        commonMistakes: draft.commonMistakes,
        related: draft.related,
        advanced: draft.advanced,
        codeLanguage: draft.codeLanguage,
      };
      const result = await addOwnedKnowledgeEntry(subjectId, entry, {
        sourceName: draft.sourceName || "User-authored",
        ...(draft.referenceUrl.trim() ? { referenceUrl: draft.referenceUrl.trim() } : {}),
        ...(draft.license.trim() ? { license: draft.license.trim() } : {}),
      });
      if (!result.added) {
        throw new Error(result.warnings[0] ?? "The lesson was not added. Check whether it duplicates an existing entry.");
      }
      setDraft({ ...EMPTY_DRAFT, codeLanguage: SUBJECT_OPTIONS.find((item) => item.id === subjectId)?.codeLanguage ?? "text" });
      setPageIndex(0);
      setNotice(`Added “${result.records[0].entry.title}” to ${SUBJECT_OPTIONS.find((item) => item.id === subjectId)?.label ?? subjectId}. The tutor can retrieve it immediately.`);
      await refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not add this lesson.");
    } finally {
      setBusy(false);
    }
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (file.size > OWNED_KNOWLEDGE_IMPORT_LIMITS.maxBundleBytes) {
        throw new Error(`The selected file is too large. Maximum import size is ${bytesLabel(OWNED_KNOWLEDGE_IMPORT_LIMITS.maxBundleBytes)}.`);
      }
      const raw = await file.text();
      const items = parseOwnedKnowledgeBundle(raw);
      const result = await ingestOwnedKnowledgeBundle(items, { allowNearDuplicates });
      setPageIndex(0);
      const parts = [`Imported ${result.added} lesson${result.added === 1 ? "" : "s"}.`];
      if (result.skippedExactDuplicates) parts.push(`${result.skippedExactDuplicates} exact duplicate(s) skipped`);
      if (result.skippedNearDuplicates) parts.push(`${result.skippedNearDuplicates} possible duplicate(s) skipped`);
      setNotice(parts.join(" "));
      if (result.warnings.length) setError(result.warnings.slice(0, 4).join("\n"));
      await refresh();
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "The knowledge bundle could not be imported.");
    } finally {
      setBusy(false);
    }
  }

  async function handleExport() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const bundle = await exportOwnedKnowledgeBundle();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `codevisual-owned-knowledge-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setNotice(`Exported ${bundle.entries.length} locally managed lessons (${bytesLabel(blob.size)}).`);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Could not export the local knowledge library.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(record: OwnedKnowledgeRecord) {
    if (busy) return;
    const confirmed = window.confirm(`Delete the locally imported lesson “${record.entry.title}”? This does not remove built-in CODEVISUAL lessons.`);
    if (!confirmed) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await deleteOwnedKnowledgeRecord(record.id);
      setPageIndex(0);
      setNotice(`Removed “${record.entry.title}” from the local knowledge library.`);
      await refresh();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete this lesson.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cv-owned-knowledge-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="cv-owned-knowledge-dialog" role="dialog" aria-modal="true" aria-labelledby="cv-owned-knowledge-title">
        <header className="cv-owned-knowledge-header">
          <div>
            <span className="cv-owned-knowledge-eyebrow">FIRST-PARTY KNOWLEDGE SYSTEM</span>
            <h2 id="cv-owned-knowledge-title">Knowledge Studio</h2>
            <p>Curate, validate, import, and export lessons stored on this device.</p>
          </div>
          <button type="button" className="cv-owned-knowledge-close" onClick={onClose} disabled={busy} aria-label="Close Knowledge Studio">×</button>
        </header>

        <div className="cv-owned-knowledge-summary">
          <div><strong>{records.length.toLocaleString()}</strong><span>Managed lessons</span></div>
          <div><strong>{Object.keys(subjectCounts).length}/9</strong><span>Subjects represented</span></div>
          <div><strong>{bytesLabel(managedTextBytes)}</strong><span>Managed content size</span></div>
        </div>

        <div className="cv-owned-knowledge-toolbar">
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={busy}>Import knowledge JSON</button>
          <input ref={fileInputRef} type="file" accept="application/json,.json" onChange={(event) => void handleImport(event)} hidden />
          <button type="button" className="is-secondary" onClick={() => void handleExport()} disabled={busy || records.length === 0}>Export my lessons</button>
          <label className="cv-owned-knowledge-near-duplicate"><input type="checkbox" checked={allowNearDuplicates} onChange={(event) => setAllowNearDuplicates(event.target.checked)} /> Allow possible near-duplicates during import</label>
        </div>

        {error && <div className="cv-owned-knowledge-message is-error" role="alert">{error}</div>}
        {notice && <div className="cv-owned-knowledge-message is-success" role="status">{notice}</div>}

        <div className="cv-owned-knowledge-body">
          <form className="cv-owned-knowledge-form" onSubmit={(event) => void handleAdd(event)}>
            <div className="cv-owned-knowledge-section-title"><div><h3>Add a lesson</h3><p>New lessons are stored locally and become searchable by the tutor.</p></div></div>
            <label>Subject
              <select value={subjectId} onChange={(event) => {
                const next = event.target.value as OwnedKnowledgeSubjectId;
                setSubjectId(next);
                updateDraft("codeLanguage", SUBJECT_OPTIONS.find((item) => item.id === next)?.codeLanguage ?? "text");
              }}>
                {SUBJECT_OPTIONS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <div className="cv-owned-knowledge-two-column">
              <label>Lesson title<input value={draft.title} onChange={(event) => updateDraft("title", event.target.value)} maxLength={180} required placeholder="e.g. JavaScript event bubbling" /></label>
              <label>Category<input value={draft.category} onChange={(event) => updateDraft("category", event.target.value)} maxLength={120} required /></label>
            </div>
            <label>Keywords <span>comma separated</span><input value={draft.keywords} onChange={(event) => updateDraft("keywords", event.target.value)} required placeholder="event, propagation, DOM, listener" /></label>
            <label>Definition<textarea value={draft.definition} onChange={(event) => updateDraft("definition", event.target.value)} required rows={2} /></label>
            <label>Purpose<textarea value={draft.purpose} onChange={(event) => updateDraft("purpose", event.target.value)} required rows={2} /></label>
            <label>Problem this concept solves<textarea value={draft.problem} onChange={(event) => updateDraft("problem", event.target.value)} required rows={2} /></label>
            <label>How it works<textarea value={draft.mechanism} onChange={(event) => updateDraft("mechanism", event.target.value)} required rows={3} /></label>
            <label>Syntax<textarea value={draft.syntax} onChange={(event) => updateDraft("syntax", event.target.value)} required rows={3} /></label>
            <label>Worked example<textarea value={draft.example} onChange={(event) => updateDraft("example", event.target.value)} required rows={4} /></label>
            <label>Expected output<textarea value={draft.expectedOutput} onChange={(event) => updateDraft("expectedOutput", event.target.value)} required rows={2} /></label>
            <label>Applications<textarea value={draft.applications} onChange={(event) => updateDraft("applications", event.target.value)} required rows={2} /></label>
            <label>Common mistakes<textarea value={draft.commonMistakes} onChange={(event) => updateDraft("commonMistakes", event.target.value)} required rows={2} /></label>
            <label>Related concepts<textarea value={draft.related} onChange={(event) => updateDraft("related", event.target.value)} required rows={2} /></label>
            <label>Advanced detail<textarea value={draft.advanced} onChange={(event) => updateDraft("advanced", event.target.value)} required rows={2} /></label>
            <div className="cv-owned-knowledge-two-column">
              <label>Example language
                <select value={draft.codeLanguage} onChange={(event) => updateDraft("codeLanguage", event.target.value)}>
                  {(["python", "javascript", "typescript", "html", "css", "sql", "text"] as const).map((language) => <option key={language} value={language}>{language}</option>)}
                </select>
              </label>
              <label>Source / author<input value={draft.sourceName} onChange={(event) => updateDraft("sourceName", event.target.value)} maxLength={160} /></label>
            </div>
            <div className="cv-owned-knowledge-two-column">
              <label>Reference URL <span>optional</span><input type="url" value={draft.referenceUrl} onChange={(event) => updateDraft("referenceUrl", event.target.value)} placeholder="https://..." /></label>
              <label>License / permission <span>required to publish</span><input value={draft.license} onChange={(event) => updateDraft("license", event.target.value)} maxLength={160} placeholder="Original, CC BY 4.0, etc." /></label>
            </div>
            <div className="cv-owned-knowledge-form-actions">
              <button type="submit" disabled={busy}>{busy ? "Saving…" : "Validate and add lesson"}</button>
              <button type="button" className="is-secondary" onClick={() => setDraft({ ...EMPTY_DRAFT, codeLanguage: SUBJECT_OPTIONS.find((item) => item.id === subjectId)?.codeLanguage ?? "text" })} disabled={busy}>Clear form</button>
            </div>
            <p className="cv-owned-knowledge-footnote">Entries are validated for required fields, size, unsafe markup in prose, and duplicate content. A license/permission note is required before website publication. They remain in this browser until exported or deleted.</p>
          </form>

          <aside className="cv-owned-knowledge-library">
            <div className="cv-owned-knowledge-section-title"><div><h3>My local lessons</h3><p>{records.length} imported or authored entries</p></div></div>
            <input className="cv-owned-knowledge-filter" value={filter} onChange={(event) => { setFilter(event.target.value); setPageIndex(0); }} placeholder="Search my lessons…" aria-label="Search managed lessons" />
            <div className="cv-owned-knowledge-record-list">
              {filteredRecords.length === 0
                ? <p className="cv-owned-knowledge-empty">{records.length ? "No lessons match this search." : "No custom lessons yet. Add a lesson or import a knowledge bundle."}</p>
                : visibleRecords.map((record) => (
                  <article className="cv-owned-knowledge-record" key={record.id}>
                    <div><span>{SUBJECT_OPTIONS.find((item) => item.id === record.subjectId)?.label ?? record.subjectId}</span><h4>{record.entry.title}</h4><p>{record.entry.definition}</p><small>{record.provenance.sourceName} · Updated {new Date(record.updatedAt).toLocaleDateString()}</small></div>
                    <button type="button" onClick={() => void handleDelete(record)} disabled={busy} aria-label={`Delete ${record.entry.title}`}>Delete</button>
                  </article>
                ))}
            </div>
            {filteredRecords.length > LIBRARY_PAGE_SIZE && (
              <nav className="cv-owned-knowledge-pagination" aria-label="Knowledge library pages">
                <span>Page {(activePageIndex + 1).toLocaleString()} of {pageCount.toLocaleString()} · {filteredRecords.length.toLocaleString()} matching lessons</span>
                <div>
                  <button type="button" className="is-secondary" onClick={() => setPageIndex((current) => Math.max(0, current - 1))} disabled={activePageIndex === 0 || busy}>
                    Previous
                  </button>
                  <button type="button" className="is-secondary" onClick={() => setPageIndex((current) => Math.min(pageCount - 1, current + 1))} disabled={activePageIndex >= pageCount - 1 || busy}>
                    Next
                  </button>
                </div>
              </nav>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}

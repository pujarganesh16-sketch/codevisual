import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Copy,
  Download,
  FileCode2,
  GitCompareArrows,
  Info,
  LoaderCircle,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import PythonCodeEditor from "./PythonCodeEditor";
import {
  countReviewFindings,
  createPythonReviewDiff,
  createRuntimeFinding,
  type CodeReviewFinding,
  type CodeReviewSeverity,
  type PythonReviewAnalysis,
  type PythonReviewDiffLine,
  type RuntimeEvidence,
} from "./pythonCodeReviewEngine";

type Props = {
  filename: string;
  projectFileCount?: number;
  code: string;
  runtimeEvidence: RuntimeEvidence | null;
  onClose: () => void;
  onAnalyze: (
    source: string,
    filename: string,
    signal: AbortSignal,
    onProgress: (message: string) => void,
  ) => Promise<PythonReviewAnalysis>;
  onApply: (correctedCode: string) => void;
  onJumpToLine: (line: number) => void;
};

const severityOrder: CodeReviewSeverity[] = [
  "critical",
  "error",
  "warning",
  "suggestion",
  "information",
];

const severityLabels: Record<CodeReviewSeverity, string> = {
  critical: "Critical",
  error: "Error",
  warning: "Warning",
  suggestion: "Suggestion",
  information: "Information",
};

function severityIcon(severity: CodeReviewSeverity) {
  if (severity === "critical" || severity === "error") {
    return <AlertCircle size={15} aria-hidden="true" />;
  }
  if (severity === "warning") {
    return <AlertTriangle size={15} aria-hidden="true" />;
  }
  if (severity === "suggestion") {
    return <ShieldCheck size={15} aria-hidden="true" />;
  }
  return <Info size={15} aria-hidden="true" />;
}

const DiffRow = memo(function DiffRow({
  line,
}: {
  line: PythonReviewDiffLine;
}) {
  const marker = line.kind === "added" ? "+" : line.kind === "removed" ? "−" : " ";
  return (
    <div className={`cvcr-diff-row ${line.kind}`}>
      <span className="cvcr-diff-number">{line.oldLine ?? ""}</span>
      <span className="cvcr-diff-number">{line.newLine ?? ""}</span>
      <span className="cvcr-diff-marker" aria-hidden="true">{marker}</span>
      <code>{line.text || " "}</code>
    </div>
  );
});

export default function PythonCodeReview({
  filename,
  projectFileCount = 1,
  code,
  runtimeEvidence,
  onClose,
  onAnalyze,
  onApply,
  onJumpToLine,
}: Props) {
  const [analysis, setAnalysis] = useState<PythonReviewAnalysis | null>(null);
  const [reviewedSource, setReviewedSource] = useState(code);
  const [reviewedFilename, setReviewedFilename] = useState(filename);
  const [correctedCode, setCorrectedCode] = useState(code);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [progress, setProgress] = useState("Preparing Python review...");
  const [reviewError, setReviewError] = useState("");
  const [isReviewing, setIsReviewing] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verification, setVerification] = useState<PythonReviewAnalysis | null>(null);
  const [showDiff, setShowDiff] = useState(false);
  const [mobileCodeTab, setMobileCodeTab] = useState<"original" | "corrected">("original");
  const [actionMessage, setActionMessage] = useState("");
  const controllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const runtimeFinding = useMemo(() => {
    if (
      !runtimeEvidence ||
      runtimeEvidence.code !== reviewedSource ||
      runtimeEvidence.filename !== reviewedFilename
    ) {
      return null;
    }
    return createRuntimeFinding(runtimeEvidence);
  }, [reviewedSource, reviewedFilename, runtimeEvidence]);

  const findings = useMemo(() => {
    if (!analysis) return [];
    const combined = [...analysis.findings];
    if (runtimeFinding) {
      const duplicateIndex = runtimeFinding.line === null
        ? -1
        : combined.findIndex((item) =>
          item.line === runtimeFinding.line &&
          (item.source === "syntax" || item.source === "static")
        );
      if (duplicateIndex >= 0) {
        // An observed traceback at this exact line is stronger evidence than
        // a static prediction for the same source location.
        combined.splice(duplicateIndex, 1, runtimeFinding);
      } else if (!combined.some((item) => item.id === runtimeFinding.id)) {
        combined.push(runtimeFinding);
      }
    }
    return combined.sort((left, right) => {
      const severityDifference =
        severityOrder.indexOf(left.severity) -
        severityOrder.indexOf(right.severity);
      if (severityDifference !== 0) return severityDifference;
      if (left.line === null) return 1;
      if (right.line === null) return -1;
      return left.line - right.line;
    });
  }, [analysis, runtimeFinding]);

  const counts = useMemo(() => countReviewFindings(findings), [findings]);
  const selectedFinding = findings.find((item) => item.id === selectedFindingId) ?? findings[0] ?? null;
  const sourceChanged =
    code !== reviewedSource || filename !== reviewedFilename;

  const verificationErrors = verification?.findings.filter(
    (item) => item.severity === "critical" || item.severity === "error",
  ) ?? [];
  const correctedVerified =
    Boolean(verification?.sourceSyntaxValid) && verificationErrors.length === 0;

  const diff = useMemo(
    () => showDiff ? createPythonReviewDiff(reviewedSource, correctedCode) : null,
    [showDiff, reviewedSource, correctedCode],
  );

  const runReview = useCallback(async () => {
    if (isReviewing || isVerifying) return;
    const snapshot = { code, filename };
    if (!snapshot.code.trim()) {
      setReviewedSource(snapshot.code);
      setReviewedFilename(snapshot.filename);
      setCorrectedCode(snapshot.code);
      setAnalysis({
        filename: snapshot.filename,
        sourceSyntaxValid: true,
        correctedSyntaxValid: true,
        staticAnalysisCompleted: false,
        findings: [{
          id: "empty-editor",
          title: "No code provided",
          severity: "information",
          source: "static",
          line: 1,
          column: 1,
          snippet: "",
          what: "The active Python file is empty.",
          why: "There is no source code for the Python parser or static checks to inspect.",
          fix: "Enter Python code in the Studio editor and run Code Review again.",
        }],
        correctedCode: snapshot.code,
        autoFixes: [],
        notes: ["Enter code before requesting syntax or static analysis."],
      });
      setSelectedFindingId("empty-editor");
      setReviewError("");
      return;
    }
    if (snapshot.code.length > 500 * 1024) {
      setReviewError("This file exceeds the 500 KB review limit. Split it into smaller modules and review the active file again.");
      return;
    }

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setIsReviewing(true);
    setProgress("Starting review...");
    setReviewError("");
    setActionMessage("");
    setAnalysis(null);
    setVerification(null);
    setReviewedSource(snapshot.code);
    setReviewedFilename(snapshot.filename);
    setCorrectedCode(snapshot.code);

    try {
      const result = await onAnalyze(
        snapshot.code,
        snapshot.filename,
        controller.signal,
        (message) => {
          if (!controller.signal.aborted && mountedRef.current) setProgress(message);
        },
      );
      if (!mountedRef.current || controller.signal.aborted) return;
      setAnalysis(result);
      setCorrectedCode(result.correctedCode);
      setSelectedFindingId(result.findings[0]?.id ?? null);
      setProgress(
        result.staticAnalysisCompleted
          ? "Python syntax and static analysis completed."
          : "Python syntax could not be parsed; see the first reported parser error.",
      );
    } catch (error) {
      if (!mountedRef.current || controller.signal.aborted) return;
      setReviewError(
        error instanceof Error ? error.message : "The Python review could not be completed.",
      );
      setProgress("Review could not be completed.");
    } finally {
      if (mountedRef.current && controllerRef.current === controller) {
        controllerRef.current = null;
        setIsReviewing(false);
      }
    }
  }, [code, filename, isReviewing, isVerifying, onAnalyze]);

  useEffect(() => {
    mountedRef.current = true;
    let effectActive = true;
    // Defer the first request to a microtask so React StrictMode's development
    // setup/cleanup replay cannot start and immediately cancel a real review.
    Promise.resolve().then(() => {
      if (effectActive && mountedRef.current) void runReview();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isReviewing && !isVerifying) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      effectActive = false;
      mountedRef.current = false;
      controllerRef.current?.abort();
      window.removeEventListener("keydown", onKeyDown);
    };
    // The review is intentionally started once when this panel is mounted.
    // Further reviews are triggered explicitly by the Review Again control.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cancelReview = () => {
    controllerRef.current?.abort();
    setProgress("Cancelling review and discarding its result...");
    setActionMessage("The original Python execution worker is being allowed to finish its safe, non-executing analysis.");
  };

  const verifyCorrected = async () => {
    if (isReviewing || isVerifying || sourceChanged || !correctedCode.trim()) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setIsVerifying(true);
    setProgress("Checking the corrected version with Python...");
    setReviewError("");
    setActionMessage("");
    try {
      const result = await onAnalyze(
        correctedCode,
        reviewedFilename,
        controller.signal,
        (message) => {
          if (!controller.signal.aborted && mountedRef.current) {
            setProgress(message);
          }
        },
      );
      if (!mountedRef.current || controller.signal.aborted) return;
      setVerification(result);
        setProgress(
        result.sourceSyntaxValid && !result.findings.some(
          (item) => item.severity === "critical" || item.severity === "error",
        )
          ? "Corrected code passed syntax and selected static checks."
          : "The corrected version still has findings to inspect.",
      );
    } catch (error) {
      if (!mountedRef.current || controller.signal.aborted) return;
      setReviewError(error instanceof Error ? error.message : "Corrected code verification failed.");
      setProgress("Verification could not be completed.");
    } finally {
      if (mountedRef.current && controllerRef.current === controller) {
        controllerRef.current = null;
        setIsVerifying(false);
      }
    }
  };

  const copyCorrected = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is not available in this browser context.");
      }
      await navigator.clipboard.writeText(correctedCode);
      setActionMessage("Corrected code copied to the clipboard.");
    } catch (error) {
      setActionMessage(error instanceof Error ? error.message : "Could not copy corrected code.");
    }
  };

  const downloadCorrected = () => {
    try {
      const blob = new Blob([correctedCode], { type: "text/x-python;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `corrected-${reviewedFilename.split("/").pop() || "main.py"}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setActionMessage("Corrected Python file downloaded.");
    } catch {
      setActionMessage("The corrected file could not be downloaded.");
    }
  };

  const applyCorrected = () => {
    if (sourceChanged) {
      setActionMessage("The active file changed after this review. Review the latest source before applying a correction.");
      return;
    }
    if (correctedCode !== reviewedSource && !correctedVerified) {
      setActionMessage("Verify the corrected version with Python syntax and static checks before applying it.");
      return;
    }
    if (!analysis?.correctedSyntaxValid && !correctedVerified) {
      setActionMessage("The corrected version has not passed syntax validation. Verify it before applying.");
      return;
    }
    if (correctedCode === reviewedSource) {
      setActionMessage("There are no code changes to apply.");
      return;
    }
    const accepted = window.confirm(
      `Apply the corrected version to ${reviewedFilename}?\n\nYour current source will be preserved by the editor's undo history.`
    );
    if (!accepted) return;
    onApply(correctedCode);
    setActionMessage("The corrected version was applied to the active Python editor.");
  };

  const navigateFinding = (direction: -1 | 1) => {
    if (findings.length < 1 || !selectedFinding) return;
    const index = findings.findIndex((item) => item.id === selectedFinding.id);
    const next = (index + direction + findings.length) % findings.length;
    setSelectedFindingId(findings[next]?.id ?? null);
  };

  const jumpToSelected = () => {
    if (!selectedFinding?.line) return;
    onJumpToLine(selectedFinding.line);
  };

  const statusForFinding = (finding: CodeReviewFinding) => {
    if (!verification) return null;
    const persists = verification.findings.some(
      (candidate) =>
        candidate.title === finding.title ||
        (candidate.source === finding.source && candidate.line === finding.line && candidate.severity === finding.severity),
    );
    return persists ? "Still detected" : "Not detected in corrected check";
  };

  return (
    <div className="cvcr-backdrop" role="presentation">
      <section
        className="cvcr-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cvcr-title"
      >
        <header className="cvcr-header">
          <div className="cvcr-title-group">
            <span className="cvcr-icon"><ClipboardCheck size={20} aria-hidden="true" /></span>
            <div>
              <span className="cvcr-eyebrow">PYTHON CODE STUDIO / ANALYSIS</span>
              <h2 id="cvcr-title">Code Review</h2>
              <p>Current project · {projectFileCount} file{projectFileCount === 1 ? "" : "s"} · {reviewedFilename} · original source is protected</p>
            </div>
          </div>
          <button className="cvcr-icon-button" type="button" onClick={onClose} aria-label="Close Code Review">
            <X size={19} aria-hidden="true" />
          </button>
        </header>

        {sourceChanged && (
          <div className="cvcr-stale-banner" role="status">
            <AlertTriangle size={16} aria-hidden="true" />
            The active file has changed since this review started. Review the latest source before applying these corrections.
          </div>
        )}

        <section className="cvcr-summary" aria-label="Review summary">
          <div className="cvcr-summary-main">
            <div>
              <span className="cvcr-summary-label">FINDINGS</span>
              <strong>{findings.length}</strong>
            </div>
            <p>
              {findings.length === 0 && analysis
                ? "No significant issues detected in the current review."
                : analysis
                  ? "Findings are grouped by severity and source."
                  : "The Python parser and static checks will report results here."}
            </p>
          </div>
          <div className="cvcr-severity-counts">
            {severityOrder.map((severity) => (
              <div className={`cvcr-count ${severity}`} key={severity}>
                <strong>{counts[severity]}</strong>
                <span>{severityLabels[severity]}</span>
              </div>
            ))}
          </div>
        </section>

        <div className="cvcr-status-line" role="status" aria-live="polite">
          {(isReviewing || isVerifying) && <LoaderCircle size={15} className="cvcr-spinner" aria-hidden="true" />}
          <span>{progress}</span>
          {isReviewing && (
            <button type="button" className="cvcr-text-button" onClick={cancelReview}>Cancel</button>
          )}
        </div>

        {reviewError && <div className="cvcr-error-banner" role="alert">{reviewError}</div>}

        <div className="cvcr-main-layout">
          <aside className="cvcr-findings-panel">
            <div className="cvcr-panel-heading">
              <div>
                <strong>Issues & suggestions</strong>
                <small>{findings.length} item{findings.length === 1 ? "" : "s"}</small>
              </div>
              <button type="button" className="cvcr-text-button" onClick={() => void runReview()} disabled={isReviewing || isVerifying}>Review Again</button>
            </div>
            {isReviewing && findings.length === 0 ? (
              <div className="cvcr-empty-state">
                <LoaderCircle size={22} className="cvcr-spinner" aria-hidden="true" />
                <strong>Reviewing your Python code</strong>
                <p>{progress}</p>
              </div>
            ) : findings.length > 0 ? (
              <div className="cvcr-finding-list">
                {severityOrder.map((severity) => {
                  const grouped = findings.filter((item) => item.severity === severity);
                  if (grouped.length === 0) return null;
                  return (
                    <section className="cvcr-finding-group" key={severity}>
                      <h3>{severityLabels[severity]} <span>{grouped.length}</span></h3>
                      {grouped.map((finding) => (
                        <button
                          type="button"
                          key={finding.id}
                          className={`cvcr-finding-item ${selectedFinding?.id === finding.id ? "selected" : ""}`}
                          onClick={() => setSelectedFindingId(finding.id)}
                        >
                          <span className={`cvcr-severity-icon ${finding.severity}`}>
                            {severityIcon(finding.severity)}
                          </span>
                          <span className="cvcr-finding-item-copy">
                            <strong>{finding.title}</strong>
                            <small>
                              {finding.line ? `Line ${finding.line}` : "Location unavailable"}
                              {finding.column ? ` · Column ${finding.column}` : ""}
                            </small>
                            {statusForFinding(finding) && (
                              <em className={statusForFinding(finding) === "Still detected" ? "pending" : "resolved"}>
                                {statusForFinding(finding)}
                              </em>
                            )}
                          </span>
                        </button>
                      ))}
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="cvcr-empty-state">
                {analysis ? <CheckCircle2 size={22} aria-hidden="true" /> : <Code2 size={22} aria-hidden="true" />}
                <strong>{analysis ? "No significant issues detected" : "Your analysis will appear here"}</strong>
                <p>{analysis ? "The current checks did not find a reportable issue. This does not prove the program is free of logical or runtime defects." : "The current active file is submitted directly from the Studio editor."}</p>
              </div>
            )}
          </aside>

          <section className="cvcr-detail-panel" aria-label="Selected finding details">
            <div className="cvcr-panel-heading">
              <div>
                <strong>Finding explanation</strong>
                <small>{selectedFinding ? `${selectedFinding.source.toUpperCase()} ANALYSIS` : "Select an issue"}</small>
              </div>
              <div className="cvcr-issue-nav">
                <button type="button" aria-label="Previous issue" onClick={() => navigateFinding(-1)} disabled={findings.length < 2}>‹</button>
                <button type="button" aria-label="Next issue" onClick={() => navigateFinding(1)} disabled={findings.length < 2}>›</button>
              </div>
            </div>
            {selectedFinding ? (
              <div className="cvcr-detail-content">
                <div className={`cvcr-detail-title ${selectedFinding.severity}`}>
                  {severityIcon(selectedFinding.severity)}
                  <div>
                    <strong>{selectedFinding.title}</strong>
                    <span>{severityLabels[selectedFinding.severity]}</span>
                  </div>
                </div>
                <div className="cvcr-location">
                  <FileCode2 size={15} aria-hidden="true" />
                  <span>{reviewedFilename}</span>
                  <b>{selectedFinding.line ? `Line ${selectedFinding.line}` : "Line unavailable"}</b>
                  {selectedFinding.column ? <b>Column {selectedFinding.column}</b> : null}
                </div>
                {selectedFinding.snippet && (
                  <pre className="cvcr-snippet"><code>{selectedFinding.snippet}</code></pre>
                )}
                <div className="cvcr-explanation-block">
                  <strong>What went wrong?</strong>
                  <p>{selectedFinding.what}</p>
                </div>
                <div className="cvcr-explanation-block">
                  <strong>Why does it matter?</strong>
                  <p>{selectedFinding.why}</p>
                </div>
                <div className="cvcr-explanation-block">
                  <strong>How to fix it</strong>
                  <p>{selectedFinding.fix}</p>
                  {selectedFinding.correctedExample && (
                    <pre className="cvcr-correction-example"><code>{selectedFinding.correctedExample}</code></pre>
                  )}
                </div>
                {selectedFinding.line && (
                  <button type="button" className="cvcr-secondary-button" onClick={jumpToSelected}>
                    <Code2 size={15} aria-hidden="true" /> Jump to this line in Studio
                  </button>
                )}
              </div>
            ) : (
              <div className="cvcr-empty-state">
                <Info size={22} aria-hidden="true" />
                <strong>Nothing selected</strong>
                <p>Select a finding to see the beginner-friendly explanation and suggested fix.</p>
              </div>
            )}
          </section>
        </div>

        <section className="cvcr-code-section">
          <div className="cvcr-code-heading">
            <div>
              <strong>Code comparison</strong>
              <small>Original source is read-only. The corrected version is a separate editable document.</small>
            </div>
            <div className="cvcr-code-tools">
              <div className="cvcr-mobile-tabs" role="tablist" aria-label="Code comparison editor">
                <button type="button" role="tab" aria-selected={mobileCodeTab === "original"} className={mobileCodeTab === "original" ? "active" : ""} onClick={() => setMobileCodeTab("original")}>Original</button>
                <button type="button" role="tab" aria-selected={mobileCodeTab === "corrected"} className={mobileCodeTab === "corrected" ? "active" : ""} onClick={() => setMobileCodeTab("corrected")}>Corrected</button>
              </div>
              <button type="button" className="cvcr-secondary-button" onClick={() => setShowDiff((value) => !value)} disabled={!analysis}>
                <GitCompareArrows size={15} aria-hidden="true" /> {showDiff ? "Hide Changes" : "Compare Changes"}
              </button>
            </div>
          </div>

          <div className="cvcr-editor-grid">
            <section className={`cvcr-editor-card ${mobileCodeTab === "original" ? "mobile-visible" : "mobile-hidden"}`}>
              <div className="cvcr-editor-toolbar">
                <span><Code2 size={14} aria-hidden="true" /> Original Code</span>
                <small>{reviewedFilename}</small>
                <span className="cvcr-readonly">READ ONLY</span>
              </div>
              <div className="cvcr-editor-host">
                <PythonCodeEditor
                  value={reviewedSource}
                  onChange={() => undefined}
                  readOnly
                />
              </div>
            </section>

            <section className={`cvcr-editor-card ${mobileCodeTab === "corrected" ? "mobile-visible" : "mobile-hidden"}`}>
              <div className="cvcr-editor-toolbar corrected">
                <span><ShieldCheck size={14} aria-hidden="true" /> Corrected Code</span>
                <small>{correctedCode.split(/\r?\n/).length} lines</small>
                <span className="cvcr-editable">EDITABLE</span>
              </div>
              <div className="cvcr-editor-host">
                <PythonCodeEditor
                  value={correctedCode}
                  onChange={(nextCode) => {
                    setCorrectedCode(nextCode);
                    setVerification(null);
                    setActionMessage("");
                  }}
                />
              </div>
            </section>
          </div>

          {showDiff && (
            <section className="cvcr-diff-panel">
              <div className="cvcr-diff-heading">
                <strong>Line-by-line changes</strong>
                <span>Removed lines are red · added lines are green</span>
              </div>
              {diff?.truncated && (
                <p className="cvcr-diff-note">This file is too large for a full matrix diff. The preview shows the unchanged edges and an omitted middle section; use the side-by-side editors for the full source.</p>
              )}
              <div className="cvcr-diff-rows">
                {diff?.lines.map((line, index) => <DiffRow line={line} key={`${line.kind}-${line.oldLine}-${line.newLine}-${index}`} />)}
              </div>
            </section>
          )}
        </section>

        <section className="cvcr-verification">
          <div>
            <span className="cvcr-eyebrow">VERIFICATION</span>
            <strong>Check the corrected version</strong>
            <p>
              Syntax parsing and selected static checks do not execute your program or prove its logic is correct.
              Runtime behavior still needs representative tests.
            </p>
            {verification && (
              <div className={`cvcr-verification-result ${correctedVerified ? "passed" : "failed"}`} role="status">
                {correctedVerified ? <CheckCircle2 size={16} aria-hidden="true" /> : <AlertTriangle size={16} aria-hidden="true" />}
                {correctedVerified
                  ? "Corrected source passed Python syntax and selected static checks. Program behavior has not been executed."
                  : `The corrected version has ${verificationErrors.length} critical/error finding(s), or did not parse successfully.`}
              </div>
            )}
          </div>
          <button type="button" className="cvcr-secondary-button" onClick={() => void verifyCorrected()} disabled={!analysis || isReviewing || isVerifying || sourceChanged || !correctedCode.trim()}>
            {isVerifying ? <LoaderCircle size={15} className="cvcr-spinner" aria-hidden="true" /> : <ShieldCheck size={15} aria-hidden="true" />}
            Verify Corrected Code
          </button>
        </section>

        {analysis && (
          <div className="cvcr-fix-notes">
            {analysis.autoFixes.length > 0 ? (
              <p><CheckCircle2 size={15} aria-hidden="true" /> {analysis.autoFixes.join(" ")}</p>
            ) : findings.length > 0 ? (
              <p><Info size={15} aria-hidden="true" /> No safe automatic rewrite was inferred. The complete source is preserved in the corrected editor so you can edit it without losing the original.</p>
            ) : (
              <p><CheckCircle2 size={15} aria-hidden="true" /> No significant issues detected by the available checks. Logic and behavior have not been proven.</p>
            )}
            {analysis.notes.map((note) => <small key={note}>{note}</small>)}
          </div>
        )}

        {actionMessage && <div className="cvcr-action-message" role="status">{actionMessage}</div>}

        <footer className="cvcr-footer">
          <div className="cvcr-footer-actions">
            <button type="button" className="cvcr-secondary-button" onClick={() => void copyCorrected()} disabled={!analysis}>
              <Copy size={15} aria-hidden="true" /> Copy Corrected Code
            </button>
            <button type="button" className="cvcr-secondary-button" onClick={downloadCorrected} disabled={!analysis}>
              <Download size={15} aria-hidden="true" /> Download Corrected Code
            </button>
          </div>
          <div className="cvcr-footer-actions">
            <button type="button" className="cvcr-secondary-button" onClick={onClose}>Close Review</button>
            <button
              type="button"
              className="cvcr-apply-button"
              onClick={applyCorrected}
              disabled={
                !analysis ||
                sourceChanged ||
                correctedCode === reviewedSource ||
                (correctedCode !== reviewedSource && !correctedVerified) ||
                (!analysis.correctedSyntaxValid && !correctedVerified)
              }
            >
              <ClipboardCheck size={15} aria-hidden="true" /> Apply Corrected Code
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}

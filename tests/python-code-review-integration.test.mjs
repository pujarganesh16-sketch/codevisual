import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createRuntimeFinding,
  createPythonReviewDiff,
  countReviewFindings,
} from "../src/pythonCodeReviewEngine.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const listSourceFiles = (directory, prefix = "") => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
  const absolute = resolve(directory, entry.name);
  return entry.isDirectory() ? listSourceFiles(absolute, relative) : [relative];
});
const read = (relative) => readFileSync(resolve(root, relative), "utf8");
const app = read("src/App.tsx");
const worker = read("src/python.worker.ts");
const editor = read("src/PythonCodeEditor.tsx");
const panel = read("src/PythonCodeReview.tsx");
const nav = read("src/pythonAcademyNavigation.ts");
const dashboard = read("src/WorkspaceDashboard.tsx");
const tutor = read("src/GlobalAITutor.tsx");
const glyph = read("src/CommandGlyph.tsx");
const release = read("src/ReleaseCenter.tsx");
const codeReviewEngine = read("src/pythonCodeReviewEngine.ts");

// Windows treats paths case-insensitively. Keep the React component and the
// pure analyzer helper on genuinely distinct file names, and guard all source
// file paths against case-only collisions.
assert.match(app, /from "\.\/pythonCodeReviewEngine"/);
assert.match(panel, /from "\.\/pythonCodeReviewEngine"/);
assert.match(panel, /export default function PythonCodeReview/);
assert.match(app, /lazy\(\(\) => import\("\.\/PythonCodeReview"\)\)/);
assert.ok(codeReviewEngine.includes("export function createRuntimeFinding"));
assert.equal(existsSync(resolve(root, "src/pythonCodeReview.ts")), false);
const normalizedSourcePaths = new Map();
for (const sourcePath of listSourceFiles(resolve(root, "src")).filter((path) => /\.(?:ts|tsx|js|jsx)$/i.test(path))) {
  const normalized = sourcePath.toLowerCase();
  assert.equal(normalizedSourcePaths.has(normalized), false, `Case-insensitive source path collision: ${sourcePath} and ${normalizedSourcePaths.get(normalized)}`);
  normalizedSourcePaths.set(normalized, sourcePath);
}
console.log("PASS: Windows-safe case-distinct source paths and imports");

// The analysis is parsed by Python's AST in the existing Studio Pyodide worker.
assert.match(worker, /const PYTHON_REVIEW_SCRIPT = String\.raw`/);
assert.match(worker, /import ast/);
assert.match(worker, /ast\.parse\(__cv_review_source/);
assert.match(worker, /compile\(__cv_review_tree/);
assert.match(worker, /type: "review-result"/);
assert.match(worker, /executionInProgress \|\| reviewInProgress/);
assert.match(worker, /source\.length > MAX_CODE_SIZE/);
assert.match(worker, /__cv_review_python_column/);
assert.match(worker, /ast\.ExceptHandler/);
assert.match(worker, /ast\.MatchAs/);
assert.doesNotMatch(panel, /loadPyodide|new Worker\s*\(/);

// Review and normal execution share the same pythonWorkerRef/worker.
assert.match(app, /const pythonWorkerRef = useRef<Worker \| null>\(null\)/);
assert.match(app, /pythonWorkerRef\.current/);
assert.match(app, /type: "review"/);
assert.match(app, /type: "run"/);
assert.match(app, /setRuntimeEvidence\(evidence\)/);
assert.match(app, /runtimeEvidence=\{runtimeEvidence\}/);
assert.doesNotMatch(app, /disabled=\{running \|\| reviewLockRef\.current\}/);

// Source protection, separate CodeMirror editors, and apply safety.
assert.match(panel, /Original Code/);
assert.match(panel, /Corrected Code/);
assert.match(panel, /readOnly/);
assert.match(panel, /onApply\(correctedCode\)/);
assert.match(panel, /window\.confirm/);
assert.match(panel, /Verify the corrected version with Python syntax and static checks before applying it/);
assert.match(panel, /Copy Corrected Code/);
assert.match(panel, /Download Corrected Code/);
assert.match(panel, /Review Again/);
assert.match(panel, /sourceChanged/);
assert.match(panel, /Promise\.resolve\(\)\.then\(\(\) =>/);
assert.match(panel, /const snapshot = \{ code, filename \}/);
assert.doesNotMatch(panel, /latestSourceRef\.current\s*=/);
assert.match(editor, /readOnly\?: boolean/);
assert.match(editor, /focusLine\?: number \| null/);
assert.match(editor, /EditorView\.scrollIntoView/);
assert.match(editor, /history\(\)/);
assert.match(app, /className="cvcr-launcher"/);
assert.match(app, /projectFileCount=\{projectFiles\.length\}/);
assert.match(app, /onAnalyze=\{analyzePythonCode\}/);
assert.match(app, /onJumpToLine=\{jumpToReviewedLine\}/);
assert.match(app, /saveProjectNow\(\)/);

// Legacy URLs are compatibility redirects, not independent directory tools.
assert.match(app, /page === "review" \|\| page === "debugging"/);
assert.match(nav, /page === "review" \|\| page === "debugging"\) return \{ page: "studio" \}/);
assert.doesNotMatch(nav, /"debugging",\s*"review"/);
assert.doesNotMatch(dashboard, /Debugging Center|Code Review/);
const workspaceArray = dashboard.match(/const workspaces: Workspace\[\] = \[([\s\S]*?)\n\];/);
assert.ok(workspaceArray, "Workspace directory array should exist");
assert.equal((workspaceArray[1].match(/\{ name:/g) ?? []).length, 16);
assert.doesNotMatch(tutor, /debugging: "Debugging Center"|review: "Code Review"/);
assert.doesNotMatch(glyph, /^\s*(debugging|review):/m);
assert.match(release, /Integrated Python Code Review & Debugging/);
assert.doesNotMatch(app, /CodeReviewCenter|DebuggingCenter|activePage === "review"|activePage === "debugging"/);
assert.equal(existsSync(resolve(root, "src/CodeReviewCenter.tsx")), false);
assert.equal(existsSync(resolve(root, "src/DebuggingCenter.tsx")), false);

// The Python Code Studio debugger controls remain present.
assert.match(app, /\bDebug\s*<\/button>/);
assert.match(app, /sendDebugCommand/);
assert.match(app, /setBreakpoints/);

// Runtime evidence is accepted only for the exact source/file that was reviewed.
const evidence = {
  filename: "main.py",
  code: "items = [10, 20]\nprint(items[4])",
  message: 'Traceback (most recent call last):\n  File "<codevisual>", line 2, in <module>\nIndexError: list index out of range',
};
const finding = createRuntimeFinding(evidence);
assert.ok(finding);
assert.equal(finding.line, 2);
assert.equal(finding.severity, "error");
assert.equal(finding.source, "runtime");
assert.equal(createRuntimeFinding({ ...evidence, message: "Some unrelated browser failure" }), null);

const diff = createPythonReviewDiff("alpha\nold\nomega", "alpha\nnew\nomega");
assert.ok(diff.lines.some((line) => line.kind === "removed" && line.text === "old"));
assert.ok(diff.lines.some((line) => line.kind === "added" && line.text === "new"));
const counts = countReviewFindings([finding, {
  ...finding, id: "warning-test", severity: "warning",
}]);
assert.equal(counts.error, 1);
assert.equal(counts.warning, 1);

console.log("PASS: Python Code Review integration static checks");
console.log("PASS: shared Pyodide worker and runtime-evidence contract");
console.log("PASS: source protection, separate editors, apply/verify controls");
console.log("PASS: legacy workspace consolidation and debugger preservation");
console.log("PASS: traceback, diff and severity helper tests");

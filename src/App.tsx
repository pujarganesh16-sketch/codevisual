import GlobalAITutor from "./GlobalAITutor";
import WorkspaceErrorBoundary from "./WorkspaceErrorBoundary";
import type { ProjectFile } from "./pythonStudioProject";
import type { PythonReviewAnalysis, RuntimeEvidence } from "./pythonCodeReviewEngine";
import {
  canTransitionExecutionState,
  createExecutionWatchdog,
  type ExecutionWatchdog,
  type PythonExecutionState,
} from "./pythonStudioExecution";
import {
  getTerminalPreview,
  parseProjectDocument,
  serializeStoredProject,
  validateProjectFiles,
} from "./pythonStudioProject";

import { lazy, memo, startTransition, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useState, useRef } from "react";
import {
  ArrowLeft,
  Play,
  RotateCcw,
  Terminal,
  Code2,
  FileCode,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Eye,
  Menu,
  BookOpen,
  ClipboardCheck,
} from "lucide-react";
import "./App.css";


// CODEVISUAL_STAGE9_ADVANCED_VISUALIZER
type StructuredValue = {
  kind: "primitive" | "sequence" | "mapping" | "object" | "reference" | "truncated";
  type: string;
  repr: string;
  objectId?: string;
  referenceTo?: string;
  items?: StructuredValue[];
  entries?: Array<{ key: StructuredValue; value: StructuredValue }>;
  attributes?: Record<string, StructuredValue>;
  truncated?: boolean;
};

type TraceFrame = {
  function: string;
  line: number;
};

type TraceStep = {
  line: number;
  sequence?: number;
  timestamp?: number;
  variables: Record<string, string>;
  variableDetails?: Record<string, StructuredValue>;
  kind?: "line" | "call" | "return" | "exception";
  function?: string;
  changed?: Record<string, { before: string | null; after: string }>;
  returnValue?: string;
  exceptionType?: string;
  exceptionMessage?: string;
  branch?: "condition-true" | "condition-false";
  callStack?: TraceFrame[];
  stackDepth?: number;
  lineVisit?: number | null;
};

type ActivePythonExecution = {
  runId: number;
  worker: Worker;
  inputBuffer: SharedArrayBuffer | null;
  debugControlBuffer: SharedArrayBuffer | null;
  watchdog: ExecutionWatchdog | null;
  settle: (() => void) | null;
};

const StructuredValueView = memo(function StructuredValueView({
  value,
  depth = 0
}: {
  value: StructuredValue;
  depth?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const itemCount =
    (value.items?.length ?? 0) +
    (value.entries?.length ?? 0) +
    (value.attributes ? Object.keys(value.attributes).length : 0);

  const hasChildren = itemCount > 0 && depth < 4;

  return (
    <div className="cv9-value-node">
      {value.kind === "reference" ? (
        <div className="cv9-reference">
          <span aria-hidden="true">â†—</span>
          Reference to <strong>{value.referenceTo || "an existing object"}</strong>
        </div>
      ) : (
        <>
          <div className="cv9-value-summary">
            <span className="cv9-value-type">{value.type}</span>
            <code>{value.repr}</code>
          </div>
          {value.objectId && (
            <span className="cv9-object-id">Object ID Â· {value.objectId}</span>
          )}
        </>
      )}

      {value.truncated && (
        <small className="cv9-truncated-note">
          Preview limited to keep large structures responsive.
        </small>
      )}

      {hasChildren && (
        <details className="cv9-value-details" onToggle={(event) => setExpanded(event.currentTarget.open)}>
          <summary>Inspect {itemCount} nested value{itemCount === 1 ? "" : "s"}</summary>

          {expanded && value.items && value.items.length > 0 && (
            <div className="cv9-nested-items">
              {value.items.map((item, index) => (
                <div className="cv9-nested-item" key={`${value.objectId || value.type}-item-${index}`}>
                  <span className="cv9-nested-index">[{index}]</span>
                  <StructuredValueView value={item} depth={depth + 1} />
                </div>
              ))}
            </div>
          )}

          {expanded && value.entries && value.entries.length > 0 && (
            <div className="cv9-nested-items">
              {value.entries.map((entry, index) => (
                <div className="cv9-map-entry" key={`${value.objectId || value.type}-entry-${index}`}>
                  <div>
                    <span className="cv9-nested-label">KEY</span>
                    <StructuredValueView value={entry.key} depth={depth + 1} />
                  </div>
                  <div>
                    <span className="cv9-nested-label">VALUE</span>
                    <StructuredValueView value={entry.value} depth={depth + 1} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {expanded && value.attributes && Object.entries(value.attributes).length > 0 && (
            <div className="cv9-nested-items">
              {Object.entries(value.attributes).map(([name, child]) => (
                <div className="cv9-nested-item" key={`${value.objectId || value.type}-attr-${name}`}>
                  <span className="cv9-nested-index">{name}</span>
                  <StructuredValueView value={child} depth={depth + 1} />
                </div>
              ))}
            </div>
          )}
        </details>
      )}
    </div>
  );
});
// END CODEVISUAL_STAGE9_ADVANCED_VISUALIZER

const starterCode = `# Welcome to CODEVISUAL!

name = "Learner"
age = 20

print("Hello,", name)
print("Welcome to CODEVISUAL!")
print("Your age is:", age)

for i in range(1, 6):
    print("Learning Python:", i)
`;

import CommandGlyph from "./CommandGlyph";
import WorkspaceDashboard from "./WorkspaceDashboard";
import { resolveWorkspaceNavigation, type PythonAcademySection } from "./pythonAcademyNavigation";
// CODEVISUAL PERFORMANCE: load editor-only dependencies when Studio is opened.
const PythonCodeEditor = lazy(() => import("./PythonCodeEditor"));
const ProjectWorkspace = lazy(() => import("./ProjectWorkspace"));
const PythonCodeReview = lazy(() => import("./PythonCodeReview"));

// CODEVISUAL STAGE 81 LAZY WORKSPACES
const ReleaseCenter = lazy(() => import("./ReleaseCenter"));
const PersonalizationSettings = lazy(() => import("./PersonalizationSettings"));
const AccountProgress = lazy(() => import("./AccountProgress"));
const WebDevelopmentAcademy = lazy(() => import("./WebDevelopmentAcademy"));
const DatabaseStudio = lazy(() => import("./DatabaseStudio"));
const CodeExecutionHistory = lazy(() => import("./CodeExecutionHistory"));
const AdvancedPythonAcademy = lazy(() => import("./AdvancedPythonAcademy"));
const InterviewPrep = lazy(() => import("./InterviewPrep"));
const Portfolio = lazy(() => import("./Portfolio"));
const ProjectBuilder = lazy(() => import("./ProjectBuilder"));
const CourseManagement = lazy(() => import("./CourseManagement"));
const StudentDashboard = lazy(() => import("./StudentDashboard"));
const DataStructureVisualizer = lazy(() => import("./DataStructureVisualizer"));
const AlgorithmVisualizer = lazy(() => import("./AlgorithmVisualizer"));
const MathematicsVisualizer = lazy(() => import("./MathematicsVisualizer"));
const OperatingSystemVisualizer = lazy(() => import("./OperatingSystemVisualizer"));


function App() {
  const [activePage, setActivePage] = useState('home');
  const [academySection, setAcademySection] = useState<PythonAcademySection>("dashboard");
  const [isCodeReviewOpen, setIsCodeReviewOpen] = useState(false);
  const [reviewFocusLine, setReviewFocusLine] = useState<number | null>(null);
  const [isCodeReviewBusy, setIsCodeReviewBusy] = useState(false);
  const [runtimeEvidence, setRuntimeEvidence] = useState<RuntimeEvidence | null>(null);

  // Legacy Code Review and Debugging Center destinations now lead to Studio.
  function navigateWorkspace(page: string) {
    if (page === "review" || page === "debugging") {
      setActivePage("studio");
      if (page === "review") setIsCodeReviewOpen(true);
      return;
    }
    if (page === "tutor") {
      setActivePage("home");
      window.dispatchEvent(new Event("codevisual:open-ai-tutor"));
      return;
    }
    const target = resolveWorkspaceNavigation(page);
    if (target.page === "academy") {
      if (target.section) setAcademySection(target.section);
      setActivePage("academy");
      return;
    }
    setActivePage(target.page);
  }
  const [studioView, setStudioView] = useState<"editor" | "visualizer">("editor");
  const [studioMobileTab, setStudioMobileTab] = useState<"editor" | "terminal">("editor");
  const [splitPercent, setSplitPercent] = useState(75);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const [isNavOpen, setIsNavOpen] = useState(false);

  // CODEVISUAL STAGE 80 NAVIGATION ACCESSIBILITY
  useEffect(() => {
    if (!isNavOpen) return;

    const previousOverflow = document.body.style.overflow;

    const handleNavigationKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsNavOpen(false);
      }
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleNavigationKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleNavigationKey);
    };
  }, [isNavOpen]);
  const [projectFiles, setProjectFiles] = useState<ProjectFile[]>(() => {
    try {
      const raw = window.localStorage.getItem("codevisual.project.v1");
      if (raw) return parseProjectDocument(JSON.parse(raw));
    } catch { /* Recover with the legacy single-file editor snapshot. */ }
    try {
      return [{ path: "main.py", content: window.localStorage.getItem("codevisual.python-studio.code.v1") ?? starterCode }];
    } catch {
      return [{ path: "main.py", content: starterCode }];
    }
  });
  const [activeFilePath, setActiveFilePath] = useState(() => {
    try {
      const saved = window.localStorage.getItem("codevisual.project.active.v1");
      return saved && projectFiles.some((file) => file.path === saved) ? saved : (projectFiles[0]?.path ?? "main.py");
    } catch { return projectFiles[0]?.path ?? "main.py"; }
  });
  const [code, setCode] = useState(() => projectFiles.find((file) => file.path === activeFilePath)?.content ?? starterCode);
  const projectFilesRef = useRef<ProjectFile[]>(projectFiles);
  const activeFilePathRef = useRef(activeFilePath);
  const codeRef = useRef(code);
  const [saveStatus, setSaveStatus] = useState("Saved");

  function updateProjectFiles(next: ProjectFile[]) {
    projectFilesRef.current = next;
    setProjectFiles(next);
    setSaveStatus("Saving…");
  }

  const handleCodeChange = useCallback((nextCode: string) => {
    codeRef.current = nextCode;
    setCode(nextCode);
    const nextFiles = projectFilesRef.current.map((file) =>
      file.path === activeFilePathRef.current ? { ...file, content: nextCode } : file
    );
    projectFilesRef.current = nextFiles;
    setProjectFiles(nextFiles);
    setSaveStatus("Saving…");
  }, []);

  const saveProjectNow = useCallback(() => {
    try {
      const latestCode = codeRef.current;
      const current = projectFilesRef.current.map((file) =>
        file.path === activeFilePathRef.current ? { ...file, content: latestCode } : file
      );
      const serialized = serializeStoredProject(current);
      window.localStorage.setItem("codevisual.project.v1", serialized);
      window.localStorage.setItem("codevisual.python-studio.code.v1", latestCode);
      projectFilesRef.current = current;
      setSaveStatus("Saved");
    } catch {
      setSaveStatus("Save failed · export project");
    }
  }, []);

  function selectProjectFile(path: string) {
    const target = projectFilesRef.current.find((file) => file.path === path);
    if (!target) return;
    activeFilePathRef.current = path;
    codeRef.current = target.content;
    setActiveFilePath(path);
    setCode(target.content);
    try { window.localStorage.setItem("codevisual.project.active.v1", path); } catch { /* Storage is optional. */ }
  }

  function createProjectFile(path: string) {
    const current = projectFilesRef.current;
    if (current.some((file) => file.path === path)) return;
    const next = [...current, { path, content: "" }];
    updateProjectFiles(next);
    activeFilePathRef.current = path;
    codeRef.current = "";
    setActiveFilePath(path);
    setCode("");
    try { window.localStorage.setItem("codevisual.project.active.v1", path); } catch { /* Optional. */ }
  }

  function renameProjectFile(oldPath: string, newPath: string) {
    const next = projectFilesRef.current.map((file) => file.path === oldPath ? { ...file, path: newPath } : file);
    updateProjectFiles(next);
    if (activeFilePathRef.current === oldPath) {
      activeFilePathRef.current = newPath;
      setActiveFilePath(newPath);
      try { window.localStorage.setItem("codevisual.project.active.v1", newPath); } catch { /* Optional. */ }
    }
  }

  function deleteProjectFile(path: string) {
    const current = projectFilesRef.current;
    if (current.length <= 1) return;
    const next = current.filter((file) => file.path !== path);
    updateProjectFiles(next);
    if (activeFilePathRef.current === path) {
      selectProjectFile(next[0].path);
    }
  }

  function importProjectFiles(files: ProjectFile[]) {
    const validated = validateProjectFiles(files);
    updateProjectFiles(validated);
    const entry = validated.find((file) => file.path === "main.py") ?? validated[0];
    activeFilePathRef.current = entry.path;
    codeRef.current = entry.content;
    setActiveFilePath(entry.path);
    setCode(entry.content);
    try { window.localStorage.setItem("codevisual.project.active.v1", entry.path); } catch { /* Optional. */ }
  }

  // Persist one validated snapshot after edits settle. Save status changes to
  // "Saved" only after both writes complete without throwing.
  useEffect(() => {
    const saveTimer = window.setTimeout(() => {
      // Read refs at commit time so a delayed save cannot overwrite a newer
      // file switch or edit with the values captured by an older render.
      saveProjectNow();
    }, 450);

    return () => window.clearTimeout(saveTimer);
  }, [code, projectFiles, activeFilePath, saveProjectNow]);

  useEffect(() => {
    const handlePageHide = () => saveProjectNow();
    window.addEventListener("pagehide", handlePageHide);
    return () => window.removeEventListener("pagehide", handlePageHide);
  }, [saveProjectNow]);

  const [output, setOutput] = useState("Your program output will appear here.");
  const terminalPreview = useMemo(() => getTerminalPreview(output), [output]);
  const outputBufferRef = useRef<string[]>([]);
  const outputFrameRef = useRef<number | null>(null);
  const terminalBodyRef = useRef<HTMLDivElement | null>(null);
  const terminalAtBottomRef = useRef(true);

  function flushTerminalOutput() {
    if (outputBufferRef.current.length === 0) return;

    const batch = outputBufferRef.current.join("");
    outputBufferRef.current = [];

    setOutput((previous) => previous + batch);
  }

  function queueTerminalOutput(text: string) {
    outputBufferRef.current.push(text);

    if (outputFrameRef.current === null) {
      outputFrameRef.current = window.requestAnimationFrame(() => {
        outputFrameRef.current = null;
        flushTerminalOutput();
      });
    }
  }

  function clearTerminalOutput() {
    outputBufferRef.current = [];

    if (outputFrameRef.current !== null) {
      window.cancelAnimationFrame(outputFrameRef.current);
      outputFrameRef.current = null;
    }

    setOutput("");
  }

  useEffect(() => {
    return () => {
      if (outputFrameRef.current !== null) {
        window.cancelAnimationFrame(outputFrameRef.current);
      }
      outputBufferRef.current = [];
    };
  }, []);

  useEffect(() => {
    const terminal = terminalBodyRef.current;

    if (terminal && terminalAtBottomRef.current) {
      terminal.scrollTop = terminal.scrollHeight;
    }
  }, [output]);

  const [status, setStatus] = useState("Ready");
  const [executionState, setExecutionState] = useState<PythonExecutionState>("idle");
  const transitionExecutionState = (next: PythonExecutionState) => {
    setExecutionState((current) =>
      canTransitionExecutionState(current, next) ? next : current
    );
  };
  const [running, setRunning] = useState(false);
  const [terminalInput, setTerminalInput] = useState("");
  const [inputRequested, setInputRequested] = useState(false);
  const inputBufferRef = useRef<SharedArrayBuffer | null>(null);
  const debugControlBufferRef = useRef<SharedArrayBuffer | null>(null);
  const pythonSessionRef = useRef<string | null>(null);
  const pythonWorkerRef = useRef<Worker | null>(null);
  const activeExecutionRef = useRef<ActivePythonExecution | null>(null);
  const inputSubmittedRef = useRef(false);
  const reviewLockRef = useRef(false);
  const reviewRequestCounterRef = useRef(0);
  // CODEVISUAL_STAGE62_PERFORMANCE_GUARD
  const runLockRef = useRef(false);
  const runGenerationRef = useRef(0);

  useEffect(() => () => {
    runGenerationRef.current += 1;
    const activeRun = activeExecutionRef.current;
    if (activeRun) {
      if (activeRun.inputBuffer) {
        const inputState = new Int32Array(activeRun.inputBuffer, 0, 2);
        Atomics.store(inputState, 0, 2);
        Atomics.notify(inputState, 0);
      }
      activeRun.watchdog?.dispose();
      activeRun.settle?.();
      if (pythonWorkerRef.current === activeRun.worker) {
        pythonWorkerRef.current = null;
      }
      activeRun.worker.terminate();
    }
    const warmWorker = pythonWorkerRef.current;
    if (warmWorker) warmWorker.terminate();
    pythonWorkerRef.current = null;
    inputBufferRef.current = null;
    debugControlBufferRef.current = null;
  }, []);
  const [steps, setSteps] = useState<TraceStep[]>([]);
  const traceCountRef = useRef(0);
  const [currentStep, setCurrentStep] = useState(0);

  // CODEVISUAL STAGE 5B LIVE DEBUGGER
  const [debugEnabled, setDebugEnabled] = useState(false);
  const [debugPaused, setDebugPaused] = useState(false);
  const [debugLine, setDebugLine] = useState<number | null>(null);
  const [debugVariables, setDebugVariables] = useState<Record<string, string>>({});
  const [breakpoints, setBreakpoints] = useState<number[]>([]);
  const [pauseOnExceptions, setPauseOnExceptions] = useState(true);
  const toggleBreakpoint = useCallback((line: number) => {
    setBreakpoints((previous) =>
      previous.includes(line)
        ? previous.filter((item) => item !== line)
        : [...previous, line].sort((a, b) => a - b)
    );
  }, []);

  const activeStep = steps[currentStep];
  const deferredEditorCode = useDeferredValue(code);
const codeLines = useMemo(
  () => deferredEditorCode.split("\n"),
  [deferredEditorCode]
);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(900);
  const [traceSearch, setTraceSearch] = useState("");
  const [traceEventFilter, setTraceEventFilter] = useState<"all" | "line" | "call" | "return" | "exception">("all");

  useEffect(() => {
    if (!isPlaying || steps.length === 0) return;

    const timer = window.setInterval(() => {
      setCurrentStep((step) => {
        if (step >= steps.length - 1) {
          setIsPlaying(false);
          return step;
        }
        return step + 1;
      });
    }, playbackSpeed);

    return () => window.clearInterval(timer);
  }, [isPlaying, playbackSpeed, steps.length]);

  const deferredTraceSearch = useDeferredValue(traceSearch);
  const filteredTraceIndices = useMemo(() => {
    const query = deferredTraceSearch.trim().toLowerCase();
    const matches: number[] = [];

    for (let index = 0; index < steps.length; index++) {
      const step = steps[index];

      if (
        traceEventFilter !== "all" &&
        (step.kind || "line") !== traceEventFilter
      ) {
        continue;
      }

      if (query) {
        const variableText = Object.entries(step.variables || {})
          .flatMap(([name, value]) => [name, value])
          .join(" ");
        const changeText = Object.entries(step.changed || {})
          .flatMap(([name, change]) => [name, change.before || "", change.after])
          .join(" ");
        const stackText = (step.callStack || [])
          .map(frame => frame.function)
          .join(" ");
        const searchable = [
          step.line,
          step.function || "",
          step.kind || "line",
          variableText,
          changeText,
          stackText
        ].join(" ").toLowerCase();

        if (!searchable.includes(query)) continue;
      }

      matches.push(index);
    }

    return matches;
  }, [steps, deferredTraceSearch, traceEventFilter]);

  const currentTraceMatchPosition = filteredTraceIndices.indexOf(currentStep);

  const activeLineText = activeStep
    ? (codeLines[activeStep.line - 1] || "").trim()
    : "";

  function getStepExplanation(step: TraceStep, line: string): string {
    const kind = step.kind || "line";
    const functionName = step.function || "<module>";
    const changes = Object.entries(step.changed || {});

    if (kind === "call") {
      return functionName === "<module>"
        ? "Python has started executing your program."
        : `Function "${functionName}" was called. Python entered the function with its arguments and local variables.`;
    }

    if (kind === "return") {
      return functionName === "<module>"
        ? "Python has finished executing the main program."
        : `Function "${functionName}" returned ${step.returnValue ?? "a value"} to the calling code.`;
    }

    if (kind === "exception") {
      return `Python raised ${step.exceptionType || "an exception"}: ${step.exceptionMessage || "No additional message"}. Inspect the line and traceback to understand the failure.`;
    }

    if (step.branch === "condition-true") {
      return "The previous condition evaluated as True. Python entered its indented block.";
    }

    if (step.branch === "condition-false") {
      return "The previous condition evaluated as False. Python skipped its indented block.";
    }

    if (/^\s*#/.test(line)) {
      return "This is a comment. Python ignores comments when executing your program.";
    }

    if (/^\s*(if|elif|while)\b/.test(line)) {
      return "Python is evaluating this condition. The next executed line helps reveal which path was taken.";
    }

    if (/^\s*else\s*:/.test(line)) {
      return "Python reached an alternative branch. This block runs when the preceding conditions were not satisfied.";
    }

    if (/^\s*for\b/.test(line)) {
      return "Python is processing a for-loop. It takes the next item from the iterable and executes the loop body.";
    }

    if (/^\s*def\b/.test(line)) {
      return "Python is defining a function. Its body runs when the function is called.";
    }

    if (/^\s*return\b/.test(line)) {
      return "Python is evaluating a return statement and preparing a value for the caller.";
    }

    if (/^\s*import\b|^\s*from\b/.test(line)) {
      return "Python is loading a module or selected names for your program.";
    }

    if (changes.length > 0) {
      const descriptions = changes.slice(0, 5).map(([name, value]) => {
        if (value.before === null) {
          return `${name} was created with value ${value.after}`;
        }
        return `${name} changed from ${value.before} to ${value.after}`;
      });

      return "Actual execution data shows: " + descriptions.join("; ") + ".";
    }

    if (/^\s*print\s*\(/.test(line)) {
      return "Python executed a print statement and sent information to the output terminal.";
    }

    if (/^\s*[A-Za-z_]\w*\s*\+=/.test(line)) {
      return "Python updated an existing variable using an augmented assignment.";
    }

    if (/^\s*[A-Za-z_]\w*\s*=/.test(line)) {
      return "Python executed an assignment. Inspect the variable snapshot to see the stored value.";
    }

    if (!line) {
      return "Python is processing an execution step.";
    }

    return `Python executed this instruction inside "${functionName}". Inspect the variable snapshots to understand its effect.`;
  }

  const stepExplanation = activeStep
    ? getStepExplanation(activeStep, activeLineText)
    : "";
  function sendPythonInput() {
    if (!running || !inputRequested || inputSubmittedRef.current) return;

    const buffer = inputBufferRef.current;
    if (!buffer) {
      queueTerminalOutput(
        "\n[CODEVISUAL] Interactive input requires browser cross-origin isolation. Restart the development server or redeploy with the Stage 3 security headers.\n"
      );
      flushTerminalOutput();
      return;
    }

    const bytes = new TextEncoder().encode(terminalInput);
    const state = new Int32Array(buffer, 0, 2);
    const destination = new Uint8Array(buffer, 8);

    if (bytes.length > destination.length) {
      setStatus("Input is too long");
      queueTerminalOutput(
        "\n[CODEVISUAL] Input exceeds the 64 KB terminal input limit. Shorten your response and try again.\n"
      );
      flushTerminalOutput();
      return;
    }

    // This synchronous guard prevents a rapid double-submit from overwriting
    // the first value before React has rendered inputRequested=false.
    if (Atomics.load(state, 0) !== 0) return;
    inputSubmittedRef.current = true;
    destination.set(bytes);
    Atomics.store(state, 1, bytes.length);
    Atomics.store(state, 0, 1);
    Atomics.notify(state, 0, 1);

    queueTerminalOutput(terminalInput + "\n");
    flushTerminalOutput();
    transitionExecutionState("running");
    activeExecutionRef.current?.watchdog?.resume();
    setInputRequested(false);
    setTerminalInput("");
    setStatus("Executing Python...");
  }

  function stopPythonExecution() {
    transitionExecutionState("interrupted");
    setStatus("Stopping browser Python...");
    runGenerationRef.current += 1;

    const activeRun = activeExecutionRef.current;
    if (activeRun?.inputBuffer) {
      const inputState = new Int32Array(activeRun.inputBuffer, 0, 2);
      Atomics.store(inputState, 0, 2);
      Atomics.notify(inputState, 0);
    }

    if (activeRun) {
      // Settle this exact run before termination. Its timer and listeners are
      // disposed with it, so no stale timeout can target a replacement worker.
      activeRun.watchdog?.dispose();
      activeRun.settle?.();
      if (pythonWorkerRef.current === activeRun.worker) {
        pythonWorkerRef.current = null;
      }
      activeRun.worker.terminate();
    } else if (pythonWorkerRef.current) {
      pythonWorkerRef.current.terminate();
      pythonWorkerRef.current = null;
    }

    pythonSessionRef.current = null;
    inputBufferRef.current = null;
    debugControlBufferRef.current = null;
    inputSubmittedRef.current = false;
    setInputRequested(false);
    runLockRef.current = false;
    setDebugPaused(false);
    setRunning(false);
    setStatus("Stopped · runtime will reload on next run");
    queueTerminalOutput("\n[CODEVISUAL] Python execution stopped. The next run will create a fresh worker and reload Pyodide.\n");
    flushTerminalOutput();
  }

  function sendDebugCommand(command: string) {
    if (!debugPaused) return;

    const buffer = debugControlBufferRef.current;
    if (!buffer) {
      queueTerminalOutput(
        "\n[CODEVISUAL] The live debugger control channel is unavailable. Stop and restart the debug session.\n"
      );
      flushTerminalOutput();
      return;
    }

    const commands: Record<string, number> = {
      continue: 1,
      stepInto: 2,
      stepOver: 3,
      stepOut: 4
    };
    const commandCode = commands[command];
    if (!commandCode) return;

    transitionExecutionState("running");
    activeExecutionRef.current?.watchdog?.resume();
    const control = new Int32Array(buffer);
    Atomics.store(control, 0, commandCode);
    Atomics.notify(control, 0, 1);
    setDebugPaused(false);
    setStatus("Executing Python...");
  }

  async function runCode(debugMode = false) {
    if (reviewLockRef.current) {
      setStatus("Code Review is using the Python runtime. Wait for the review to finish or cancel it before running code.");
      return;
    }
    if (runLockRef.current) {
      setStatus("A Python program is already running. Stop it before starting another run.");
      return;
    }

    runLockRef.current = true;
    const runId = ++runGenerationRef.current;
    const sourceCode = codeRef.current;
    const sourceEntryFile = activeFilePathRef.current;
    const sourceProjectFiles = projectFilesRef.current.map((file) => ({
      path: file.path,
      content: file.path === sourceEntryFile ? sourceCode : file.content
    }));
    setRuntimeEvidence(null);

    setIsPlaying(false);
    setRunning(true);
    setTerminalInput("");
    setInputRequested(false);
    inputSubmittedRef.current = false;
    inputBufferRef.current = null;
    debugControlBufferRef.current = null;
    transitionExecutionState("initializing");
    setStatus("Starting browser Python...");
    clearTerminalOutput();

    traceCountRef.current = 0;
    setSteps([]);
    setCurrentStep(0);
    setTraceSearch("");
    setTraceEventFilter("all");
    setDebugEnabled(debugMode);
    setDebugPaused(false);
    setDebugLine(null);
    setDebugVariables({});

    let completed = false;
    let success = false;

    try {
      let worker = pythonWorkerRef.current;
      if (!worker) {
        worker = new Worker(
          new URL("./python.worker.ts", import.meta.url),
          { type: "module", name: "codevisual-python-studio" }
        );
        pythonWorkerRef.current = worker;
      }

      setStatus("Loading browser Python runtime...");
      const debugControlBuffer = debugMode
        ? typeof SharedArrayBuffer !== "undefined" && window.crossOriginIsolated
          ? new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT)
          : null
        : null;

      if (debugMode && !debugControlBuffer) {
        throw new Error(
          "The live debugger requires SharedArrayBuffer and browser cross-origin isolation. Check the COOP and COEP security headers."
        );
      }

      debugControlBufferRef.current = debugControlBuffer;

      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const activeRun: ActivePythonExecution = {
          runId,
          worker: worker!,
          inputBuffer: null,
          debugControlBuffer,
          watchdog: null,
          settle: null
        };
        activeExecutionRef.current = activeRun;

        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          activeRun.watchdog?.dispose();
          activeRun.settle = null;
          worker!.onmessage = null;
          worker!.onerror = null;
          worker!.onmessageerror = null;

          if (inputBufferRef.current === activeRun.inputBuffer) {
            inputBufferRef.current = null;
          }
          if (debugControlBufferRef.current === activeRun.debugControlBuffer) {
            debugControlBufferRef.current = null;
          }
          if (activeExecutionRef.current === activeRun) {
            activeExecutionRef.current = null;
          }

          if (error) reject(error);
          else resolve();
        };
        activeRun.settle = () => finish();

        activeRun.watchdog = createExecutionWatchdog({
          timeoutMs: debugMode ? 30 * 60 * 1000 : 120_000,
          schedule: (callback, delayMs) => window.setTimeout(callback, delayMs),
          cancel: (handle) => window.clearTimeout(handle as number),
          now: () => window.performance.now(),
          onTimeout: () => {
            if (settled || runId !== runGenerationRef.current) return;

            const pendingInput = activeRun.inputBuffer;
            if (pendingInput) {
              const inputState = new Int32Array(pendingInput, 0, 2);
              Atomics.store(inputState, 0, 2);
              Atomics.notify(inputState, 0);
            }

            if (inputBufferRef.current === pendingInput) inputBufferRef.current = null;
            if (debugControlBufferRef.current === activeRun.debugControlBuffer) {
              debugControlBufferRef.current = null;
            }
            setInputRequested(false);
            inputSubmittedRef.current = false;

            // Only this execution's worker may be terminated by its watchdog.
            if (pythonWorkerRef.current === activeRun.worker) {
              pythonWorkerRef.current = null;
            }
            activeRun.worker.terminate();
            finish(new Error(
              debugMode
                ? "The debug session exceeded 30 minutes of active execution. The worker was restarted."
                : "Python startup, execution or workspace saving exceeded 120 seconds of active time. The worker was restarted."
            ));
          }
        });

        const recoverWorker = (reason: Error) => {
          if (pythonWorkerRef.current === activeRun.worker) {
            pythonWorkerRef.current = null;
          }
          activeRun.worker.terminate();
          finish(reason);
        };

        worker!.onmessage = (event: MessageEvent) => {
          if (
            runId !== runGenerationRef.current ||
            activeExecutionRef.current !== activeRun
          ) {
            finish();
            return;
          }

          const rawMessage = typeof event.data === "string"
            ? (() => {
                try {
                  return JSON.parse(event.data);
                } catch {
                  return { type: "output", value: event.data };
                }
              })()
            : event.data;
          const message = rawMessage as {
            type: string;
            value?: unknown;
            success?: boolean;
            workspaceSaved?: boolean;
            workspacePersistenceAvailable?: boolean;
          };

          if (message.type === "input-request") {
            transitionExecutionState("waiting-for-input");
            activeRun.watchdog?.pause();
            inputSubmittedRef.current = false;
            setInputRequested(true);
            setStatus("Waiting for Python input...");
          }

          if (message.type === "status") {
            const nextStatus = String(message.value);
            if (/Executing Python|Preparing Python execution tracing|Saving Python workspace/i.test(nextStatus)) {
              transitionExecutionState("running");
            }
            setStatus(nextStatus);
          }

          if (message.type === "output") {
            queueTerminalOutput(String(message.value));
          }

          if (message.type === "error") {
            const errorText = String(message.value);
            const evidence: RuntimeEvidence = {
              filename: sourceEntryFile,
              code: sourceCode,
              message: errorText,
            };
            setRuntimeEvidence(evidence);
            queueTerminalOutput("\n[Python error] " + errorText + "\n");
            success = false;
          }

          if (message.type === "workspace-warning") {
            queueTerminalOutput("\n[CODEVISUAL WORKSPACE WARNING] " + String(message.value) + "\n");
            flushTerminalOutput();
          }

          if (message.type === "trace" || message.type === "trace-batch") {
            const receivedTraces = message.type === "trace-batch"
              ? message.value as TraceStep[]
              : [message.value as TraceStep];
            const validTraces = receivedTraces.filter(
              (trace): trace is TraceStep => Boolean(
                trace &&
                Number.isInteger(trace.line) &&
                trace.line > 0 &&
                trace.variables &&
                typeof trace.variables === "object"
              )
            );
            const remaining = Math.max(0, 5000 - traceCountRef.current);
            const acceptedTraces = validTraces.slice(0, remaining);

            if (acceptedTraces.length > 0) {
              traceCountRef.current += acceptedTraces.length;
              const latestTrace = acceptedTraces[acceptedTraces.length - 1];
              startTransition(() => {
                setSteps(previous => [...previous, ...acceptedTraces].slice(-5000));
                setDebugLine(latestTrace.line);
                setDebugVariables(latestTrace.variables);
              });
            }
          }

          if (message.type === "debug-paused") {
            const pausedTrace = message.value as TraceStep;
            if (
              pausedTrace &&
              Number.isInteger(pausedTrace.line) &&
              pausedTrace.line > 0 &&
              pausedTrace.variables &&
              typeof pausedTrace.variables === "object"
            ) {
              // A human reviewing a paused frame should not consume the
              // execution watchdog's active-computation budget.
              transitionExecutionState("paused");
              activeRun.watchdog?.pause();
              setDebugLine(pausedTrace.line);
              setDebugVariables(pausedTrace.variables);
              setDebugPaused(true);
              setStatus(`Paused at line ${pausedTrace.line}`);
            }
          }

          if (message.type === "done") {
            completed = true;
            success = message.success === true;
            transitionExecutionState(success ? "completed" : "error");
            inputSubmittedRef.current = false;
            setInputRequested(false);
            setDebugPaused(false);
            flushTerminalOutput();
            setStatus(
              success
                ? message.workspacePersistenceAvailable === false
                  ? "Completed · Pyodide · Temporary workspace"
                  : message.workspaceSaved === false
                    ? "Completed · Pyodide · Workspace not saved"
                    : "Completed · Pyodide"
                : "Error · Pyodide"
            );
            finish();
          }
        };

        worker!.onerror = (event: ErrorEvent) => {
          event.preventDefault();
          recoverWorker(new Error(event.message || "Python worker failed unexpectedly. The worker will be recreated on the next run."));
        };

        worker!.onmessageerror = () => {
          recoverWorker(new Error("Python worker returned an unreadable message. The worker will be recreated on the next run."));
        };

        const inputBuffer =
          typeof SharedArrayBuffer !== "undefined" && window.crossOriginIsolated
            ? new SharedArrayBuffer(8 + 64 * 1024)
            : null;
        activeRun.inputBuffer = inputBuffer;
        inputBufferRef.current = inputBuffer;

        try {
          worker!.postMessage({
            type: "run",
            code: sourceCode,
            entryFile: sourceEntryFile,
            projectFiles: sourceProjectFiles,
            debug: debugMode,
            inputBuffer,
            debugBuffer: debugControlBuffer,
            breakpoints,
            pauseOnExceptions
          });
        } catch (error) {
          recoverWorker(
            error instanceof Error
              ? error
              : new Error("Could not send the program to the Python worker.")
          );
        }
      });

    } catch (error) {
      if (runId === runGenerationRef.current) {
        transitionExecutionState("error");
        queueTerminalOutput("\n[CODEVISUAL] " + String(error) + "\n");
        flushTerminalOutput();
        setStatus("Error · Pyodide");
      }
    } finally {
      flushTerminalOutput();
      if (runId === runGenerationRef.current) {
        pythonSessionRef.current = null;
        inputBufferRef.current = null;
        debugControlBufferRef.current = null;
        inputSubmittedRef.current = false;
        setInputRequested(false);
        runLockRef.current = false;
        setRunning(false);
        if (!completed && success) setStatus("Completed · Pyodide");
      }
    }
  }

  async function analyzePythonCode(
    source: string,
    filename: string,
    signal: AbortSignal,
    onProgress: (message: string) => void,
  ): Promise<PythonReviewAnalysis> {
    if (runLockRef.current) {
      throw new Error("Stop the running Python program before starting Code Review.");
    }
    if (reviewLockRef.current) {
      throw new Error("A Python review is already running. Wait for it to finish.");
    }
    if (signal.aborted) {
      throw new DOMException("Python review cancelled.", "AbortError");
    }

    reviewLockRef.current = true;
    setIsCodeReviewBusy(true);
    const requestId = `${Date.now()}-${++reviewRequestCounterRef.current}`;

    try {
      let worker = pythonWorkerRef.current;
      if (!worker) {
        worker = new Worker(
          new URL("./python.worker.ts", import.meta.url),
          { type: "module", name: "codevisual-python-studio" },
        );
        pythonWorkerRef.current = worker;
      }

      return await new Promise<PythonReviewAnalysis>((resolve, reject) => {
        let settled = false;
        let cancelled = signal.aborted;

        const cleanup = () => {
          worker!.onmessage = null;
          worker!.onerror = null;
          worker!.onmessageerror = null;
          signal.removeEventListener("abort", handleAbort);
        };

        const settle = (error?: Error, result?: PythonReviewAnalysis) => {
          if (settled) return;
          settled = true;
          cleanup();
          if (cancelled || signal.aborted) {
            reject(new DOMException("Python review cancelled. Its result was discarded.", "AbortError"));
          } else if (error) {
            reject(error);
          } else if (result) {
            resolve(result);
          } else {
            reject(new Error("Python review returned an empty result."));
          }
        };

        const handleAbort = () => {
          // Pyodide AST parsing is non-executing. Let the shared worker finish
          // its current parser task, then discard the response; do not terminate
          // the Studio worker and risk losing its warm runtime/workspace state.
          cancelled = true;
          onProgress("Cancelling review and discarding its result...");
        };

        signal.addEventListener("abort", handleAbort, { once: true });

        worker!.onmessage = (event: MessageEvent) => {
          const message = event.data as {
            type?: string;
            requestId?: string;
            value?: unknown;
          };
          if (message.requestId !== requestId) return;

          if (message.type === "review-status") {
            if (!cancelled && !signal.aborted) onProgress(String(message.value ?? ""));
            return;
          }

          if (message.type === "review-result") {
            settle(undefined, message.value as PythonReviewAnalysis);
          } else if (message.type === "review-error") {
            settle(new Error(String(message.value ?? "Python review failed.")));
          }
        };

        worker!.onerror = (event: ErrorEvent) => {
          event.preventDefault();
          if (pythonWorkerRef.current === worker) pythonWorkerRef.current = null;
          worker!.terminate();
          settle(new Error(event.message || "The Python review worker failed. The runtime will reload on the next Studio action."));
        };

        worker!.onmessageerror = () => {
          if (pythonWorkerRef.current === worker) pythonWorkerRef.current = null;
          worker!.terminate();
          settle(new Error("The Python review worker returned an unreadable result. The runtime will reload on the next Studio action."));
        };

        try {
          worker!.postMessage({
            type: "review",
            requestId,
            code: source,
            filePath: filename,
          });
        } catch (error) {
          settle(error instanceof Error ? error : new Error("Could not send code to the Python review worker."));
        }
      });
    } finally {
      reviewLockRef.current = false;
      setIsCodeReviewBusy(false);
    }
  }

  function applyReviewedCode(nextCode: string) {
    if (runLockRef.current || reviewLockRef.current) return;
    handleCodeChange(nextCode);
    saveProjectNow();
    setIsCodeReviewOpen(false);
  }

  function jumpToReviewedLine(line: number) {
    setIsCodeReviewOpen(false);
    setStudioView("editor");
    setStudioMobileTab("editor");
    setReviewFocusLine(null);
    window.requestAnimationFrame(() => setReviewFocusLine(line));
  }

  function resetCode() {
    if (runLockRef.current || reviewLockRef.current) return;

    setIsPlaying(false);
    codeRef.current = starterCode;
    activeFilePathRef.current = "main.py";
    setCode(starterCode);
    setActiveFilePath("main.py");
    updateProjectFiles([{ path: "main.py", content: starterCode }]);
    clearTerminalOutput();
    setOutput("Your program output will appear here.");
    setSteps([]);
    setCurrentStep(0);
    setDebugEnabled(false);
    setDebugPaused(false);
    setDebugLine(null);
    setDebugVariables({});
    setBreakpoints([]);
    transitionExecutionState("idle");
    setStatus("Ready");
  }
  return (
    <div data-execution-state={executionState} className={(activePage === "studio" ? "studio studio-python-focus" : "studio") + (isNavOpen ? " cv-nav-open" : "") + (activePage === "studio" ? ` studio-view-${studioView}` : "") + (activePage === "studio" && studioMobileTab === "terminal" ? " studio-mobile-terminal" : "")}>
      <header className="studio-header">
  <button
    type="button"
    className="cv-menu-toggle"
    onClick={() => setIsNavOpen(!isNavOpen)}
    aria-label={isNavOpen ? "Close navigation menu" : "Open navigation menu"}
    aria-expanded={isNavOpen}
    aria-controls="codevisual-main-navigation"
    title="Open navigation menu"
  >
    <Menu size={21} aria-hidden="true" />
  </button>
  <div className="studio-brand">
    <div className="brand-icon">
      <Code2 size={22} />
    </div>
    <div>
      <h1>CODEVISUAL</h1>
      <p>Interactive Code Learning</p>
    </div>
  </div>
  <div className="studio-header-right">
    <span className="status-indicator">Online</span>

    <button
      className="back-button"
      onClick={() => setActivePage("home")}
      title="Return to the CODEVISUAL tools dashboard"
    >
      <ArrowLeft size={16} />
      All Tools
    </button>

    <button
      className="back-button"
      onClick={() => {
        const confirmed = window.confirm(
          "Restart CODEVISUAL? Unsaved work in open tools will be lost. Saved progress and settings will remain."
        );
        if (confirmed) window.location.reload();
      }}
      title="Restart the current CODEVISUAL session"
    >
      <RotateCcw size={15} aria-hidden="true" /> Reset Session
    </button>
</div>
</header>
<button
        type="button"
        className="cv-drawer-backdrop"
        aria-label="Close navigation menu"
        tabIndex={isNavOpen ? 0 : -1}
        onClick={() => setIsNavOpen(false)}
      />
      <aside
        id="codevisual-main-navigation"
        className="cv-sidebar"
        aria-label="Main navigation"
        aria-hidden={!isNavOpen}
        onClick={(event) => {
          const target = event.target as HTMLElement;
          if (target.closest(".cv-nav-item")) setIsNavOpen(false);
        }}
      >
        <button
          type="button"
          className="cv-drawer-close"
          onClick={() => setIsNavOpen(false)}
          aria-label="Close navigation menu"
          title="Close menu"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <div className="cv-sidebar-heading">
          <div className="cv-sidebar-logo">CV</div>
          <div><strong>CODEVISUAL</strong><small>Interactive Learning</small></div>
        </div>
        <nav className="cv-navigation">
          <div className="cv-nav-group">MAIN</div>
          <button className={"cv-nav-item " + (activePage === "home" ? "cv-nav-active" : "")} onClick={() => setActivePage("home")}><CommandGlyph name="home" /><span>Home</span></button>
          <button className={"cv-nav-item " + (activePage === "studio" ? "cv-nav-active" : "")} onClick={() => setActivePage("studio")}><CommandGlyph name="studio" /><span>Python Code Studio</span></button>
          <div className="cv-nav-group">LEARN</div>
          <button className={"cv-nav-item " + (activePage === "academy" ? "cv-nav-active" : "")} onClick={() => navigateWorkspace("academy")}><BookOpen size={17} aria-hidden="true" /> Python Learning Academy</button>
          <button className={"cv-nav-item " + (activePage === "interview" ? "cv-nav-active" : "")} onClick={() => setActivePage("interview")}><CommandGlyph name="interview" /><span>Interview Preparation</span></button>
          
          <div className="cv-nav-group">VISUALIZE</div>
          <button className={"cv-nav-item " + (activePage === "algorithms" ? "cv-nav-active" : "")} onClick={() => setActivePage("algorithms")}><CommandGlyph name="algorithms" /><span>Algorithm Visualizer</span></button>
          <button className={"cv-nav-item " + (activePage === "mathematics" ? "cv-nav-active" : "")} onClick={() => setActivePage("mathematics")}><span aria-hidden="true" style={{ fontSize: "19px", width: "17px", lineHeight: 1 }}>âˆ‘</span><span>Mathematics</span></button>
          <button className={"cv-nav-item " + (activePage === "structures" ? "cv-nav-active" : "")} onClick={() => setActivePage("structures")}><CommandGlyph name="structures" /><span>Data Structures</span></button>
          <button className={"cv-nav-item " + (activePage === "os" ? "cv-nav-active" : "")} onClick={() => setActivePage("os")}><Terminal size={17} aria-hidden="true" /><span>Operating Systems Lab</span></button>
          <div className="cv-nav-group">BUILD</div>
          <button className={"cv-nav-item " + (activePage === "projects" ? "cv-nav-active" : "")} onClick={() => setActivePage("projects")}><CommandGlyph name="projects" /><span>Project Builder</span></button>
          <button className={"cv-nav-item " + (activePage === "portfolio" ? "cv-nav-active" : "")} onClick={() => setActivePage("portfolio")}><CommandGlyph name="portfolio" /><span>Portfolio</span></button>
          <button className={"cv-nav-item " + (activePage === "database" ? "cv-nav-active" : "")} onClick={() => setActivePage("database")}><CommandGlyph name="database" /><span>Database Studio</span></button>
          <button className={"cv-nav-item " + (activePage === "web" ? "cv-nav-active" : "")} onClick={() => setActivePage("web")}><CommandGlyph name="web" /><span>Web Development</span></button>
          <div className="cv-nav-group">DEVELOPER TOOLS</div>
          <button className={"cv-nav-item " + (activePage === "history" ? "cv-nav-active" : "")} onClick={() => setActivePage("history")}><CommandGlyph name="history" /><span>Execution History</span></button>
          <div className="cv-nav-group">MORE</div>
          <button className={"cv-nav-item " + (activePage === "courses" ? "cv-nav-active" : "")} onClick={() => setActivePage("courses")}><CommandGlyph name="courses" /><span>Course Management</span></button>
          <button className={"cv-nav-item " + (activePage === "students" ? "cv-nav-active" : "")} onClick={() => setActivePage("students")}><CommandGlyph name="students" /><span>Student Dashboard</span></button>
          <button className={"cv-nav-item " + (activePage === "progress" ? "cv-nav-active" : "")} onClick={() => setActivePage("progress")}><CommandGlyph name="progress" /><span>Account Progress</span></button>
          <div className="cv-nav-group">SYSTEM</div>
          <button className={"cv-nav-item " + (activePage === "settings" ? "cv-nav-active" : "")} onClick={() => setActivePage("settings")}><CommandGlyph name="settings" /><span>Settings</span></button>
          <button className={"cv-nav-item " + (activePage === "release" ? "cv-nav-active" : "")} onClick={() => setActivePage("release")}><CommandGlyph name="release" /><span>Release Center</span></button>
        </nav>
        <div className="cv-sidebar-footer">CODEVISUAL READY</div>
      </aside>
<nav
        className="cv-mobile-nav"
        aria-label="Mobile workspace navigation"
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("button")) {
            setIsNavOpen(false);
          }
        }}
      >
        {/* CODEVISUAL STAGE 45 MOBILE NAVIGATION */}
        <button className={activePage === "home" ? "cv-mobile-active" : ""} onClick={() => setActivePage("home")}><CommandGlyph name="home" /><span>Home</span></button>
        <button className={activePage === "studio" ? "cv-mobile-active" : ""} onClick={() => setActivePage("studio")}><CommandGlyph name="studio" /><span>Studio</span></button>
        <button className={activePage === "academy" ? "cv-mobile-active" : ""} onClick={() => navigateWorkspace("academy")}><CommandGlyph name="academy" /><span>Learn</span></button>
        <button className={activePage === "projects" ? "cv-mobile-active" : ""} onClick={() => setActivePage("projects")}><CommandGlyph name="projects" /><span>Build</span></button>
        <button className={activePage === "settings" ? "cv-mobile-active" : ""} onClick={() => setActivePage("settings")}><CommandGlyph name="settings" /><span>Settings</span></button>
      </nav>

      <main className="studio-main">
        <WorkspaceErrorBoundary>
        <Suspense fallback={<div className="workspace-loading" role="status" aria-live="polite"><span className="workspace-loading-spinner" aria-hidden="true" />Loading workspace...</div>}>
        {activePage === "home" && <WorkspaceDashboard onNavigate={navigateWorkspace} />}
        {activePage === "studio" && (
<>
<section className="welcome-section">
          <div>
            <span className="eyebrow">
              <Sparkles size={14} /> YOUR LEARNING SPACE
            </span>
            <h2>Python Code Studio</h2>
            <p>Write code, experiment, and watch Python work step by step.</p>
          </div>
        </section>


        
</>
)}{/* CODEVISUAL_STAGE9_ACADEMY */}
        {activePage === "academy" && <AdvancedPythonAcademy initialSection={academySection} onSectionChange={setAcademySection} />}{/* CODEVISUAL_STAGE10_ALGORITHM */}
        {activePage === "algorithms" && <AlgorithmVisualizer />}
        {activePage === "mathematics" && <MathematicsVisualizer />}

        {/* CODEVISUAL_STAGE11_DATA_STRUCTURES */}
        {activePage === "structures" && <DataStructureVisualizer />}
        {activePage === "os" && <OperatingSystemVisualizer />}

        {activePage === "projects" && <ProjectBuilder />}
      
      {activePage === "database" && <DatabaseStudio />}
      {activePage === "web" && <WebDevelopmentAcademy />}
      
      {activePage === "settings" && <PersonalizationSettings />}
      {activePage === "release" && <ReleaseCenter />}
{activePage === "progress" && <AccountProgress />}
{activePage === "history" && <CodeExecutionHistory />}
      {activePage === "interview" && <InterviewPrep />}
      {activePage === "portfolio" && <Portfolio />}
          {activePage === "courses" && <CourseManagement />}
          {activePage === "students" && <StudentDashboard />}
      

        {activePage === "studio" && (
<>
<div className="studio-mobile-tabs" role="tablist" aria-label="Python Studio panels">
          <button type="button" role="tab" aria-selected={studioMobileTab === "editor"} className={studioMobileTab === "editor" ? "active" : ""} onClick={() => setStudioMobileTab("editor")}>Editor</button>
          <button type="button" role="tab" aria-selected={studioMobileTab === "terminal"} className={studioMobileTab === "terminal" ? "active" : ""} onClick={() => setStudioMobileTab("terminal")}>Terminal</button>
        </div>
        <section className="workspace" ref={workspaceRef} style={{ "--studio-editor-width": `${splitPercent}%` } as import("react").CSSProperties}>
          <div className="editor-panel">
            <div className="panel-header">
              <div className="panel-title">
                <FileCode size={17} />
                <span>{activeFilePath}</span>
              </div>
              <span className="language-tag">PYTHON</span>
            </div>

            <ProjectWorkspace
              files={projectFiles}
              activePath={activeFilePath}
              onSelect={selectProjectFile}
              onCreate={createProjectFile}
              onRename={renameProjectFile}
              onDelete={deleteProjectFile}
              onImport={importProjectFiles}
            >
<div className="editor-body">
  <div className="code-editor-wrapper">
    <PythonCodeEditor
      value={code}
      onChange={handleCodeChange}
      onSave={saveProjectNow}
      breakpoints={breakpoints}
      onToggleBreakpoint={toggleBreakpoint}
      activeLine={debugLine ?? activeStep?.line ?? null}
      focusLine={reviewFocusLine}
    />
  </div>
</div>

<div className="editor-footer">
              <button
                type="button"
                className="cvcr-launcher"
                onClick={() => setIsCodeReviewOpen(true)}
                disabled={running || isCodeReviewBusy}
                title="Analyze the current active Python file without replacing your source"
              >
                <ClipboardCheck size={15} aria-hidden="true" /> Code Review
              </button>
              <span className="studio-save-status" role="status" aria-live="polite">
                {saveStatus}
              </span>
              <span>Python 3</span>
              <span>{codeLines.length} lines</span>
            </div>
            </ProjectWorkspace>
          </div>

          <div
            className="studio-resize-handle" style={{ left: `${splitPercent}%` }}
            role="separator"
            aria-label="Resize editor and output panels"
            aria-orientation="vertical"
            aria-valuenow={splitPercent}
            aria-valuemin={20}
            aria-valuemax={98}
            tabIndex={0}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
              const bounds = workspaceRef.current?.getBoundingClientRect();
              if (!bounds || bounds.width <= 0) return;
              const next = ((event.clientX - bounds.left) / bounds.width) * 100;
              setSplitPercent(Math.max(20, Math.min(98, next)));
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                setSplitPercent((value) => Math.max(20, value - 2));
              }
              if (event.key === "ArrowRight") {
                event.preventDefault();
                setSplitPercent((value) => Math.min(98, value + 2));
              }
            }}
          />

          <div className="visualizer-panel">
            <div className="panel-header">
              <div className="panel-title">
                <Eye size={17} />
                <span>Live Visualizer</span>
              </div>
              <div className="visualizer-header-actions">
                <span className="language-tag">TRACE</span>
                <button type="button" className="studio-view-back" onClick={() => setStudioView("editor")}>
                  <ArrowLeft size={15} /> Back to Studio
                </button>
              </div>
            </div>

            <div className="visualizer-body">
              <div className="visualizer-intro">
                <Sparkles size={18} />
                <div>
                  <strong>Execution Journey</strong>
                  <p>Explore how your variables change.</p>
                </div>
              </div>

              {steps.length > 0 && activeStep ? (
                <>
                  <div className="step-counter">
                    <span>EXECUTION STEP</span>
                    <strong>
                      {currentStep + 1} / {steps.length}
                    </strong>
                  </div>

                  <div className="current-line-card">
                    <span>Current Python line</span>
                    <strong>Line {activeStep.line}</strong>
                  </div>
                  <div className="cv51-explanation">
                    <div className="cv51-explanation-icon">
                      <Sparkles size={17} />
                    </div>
                    <div>
                      <span>PLAIN ENGLISH EXPLANATION</span>
                      <p>{stepExplanation}</p>
                      <small>Current instruction: {activeLineText || "Program execution"}</small>
                    </div>
                  </div>

                  <div className="variable-heading">
                    <strong>Variables</strong>
                    <span>{Object.keys(activeStep.variables).length} found</span>
                  </div>

                  {Object.entries(activeStep.variables).length > 0 ? (
                    
<div className="variable-list">
  {Object.entries(activeStep.variables).map(
    ([name, value]) => {
      const previousValue =
        currentStep > 0
          ? steps[currentStep - 1].variables[name]
          : undefined;

      const isNew = previousValue === undefined;
      const hasChanged =
        !isNew && previousValue !== value;

      return (
        <div
          className={`variable-card ${
            isNew
              ? "variable-new"
              : hasChanged
                ? "variable-updated"
                : ""
          }`}
          key={name}
        >
          <div className="variable-card-top">
            <span>{name}</span>

            {isNew ? (
              <small className="variable-badge new-badge">
                NEW
              </small>
            ) : hasChanged ? (
              <small className="variable-badge updated-badge">
                UPDATED
              </small>
            ) : (
              <small className="variable-badge same-badge">
                UNCHANGED
              </small>
            )}
          </div>

          {hasChanged && (
            <div className="variable-old-value">
              Previous: {previousValue}
            </div>
          )}

          <strong>{value}</strong>
        </div>
      );
    }
  )}
</div>

                  ) : (
                    <div className="empty-variables">
                      No variables created at this step yet.
                    </div>
                  )}


              {/* CODEVISUAL_MEMORY_VIEW */}
              <div className="memory-panel">
                <div className="memory-heading">
                  <div>
                    <strong>Memory View</strong>
                    <p>Live variable storage snapshot</p>
                  </div>
                  <span className="memory-live-badge">LIVE</span>
                </div>

                <div className="memory-grid">
                  {Object.entries(activeStep.variables).map(
                    ([name, value], index) => (
                      <div className="memory-cell" key={`memory-${name}`}>
                        <div className="memory-cell-top">
                          <span>MEMORY SLOT</span>
                          <span className="memory-slot">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                        </div>
                        <strong className="memory-variable-name">
                          {name}
                        </strong>
                        <div className="memory-value">
                          {value}
                        </div>
                      </div>
                    )
                  )}
                </div>

                <div className="memory-explanation">
                  <span className="memory-dot" />
                  <p>
                    Each box represents a variable in the current execution
                    snapshot, not a physical RAM address. Move between steps to
                    see its value change.
                  </p>
                </div>
              </div>

                  {/* CODEVISUAL_STAGE9_ADVANCED_VISUALIZER */}
                  <div className="cv9-inspector-grid">
                    <section className="cv9-context-panel" aria-label="Execution context">
                      <div className="cv9-panel-heading">
                        <div>
                          <strong>Execution Context</strong>
                          <p>Function activity and Python call stack</p>
                        </div>
                        <span className={`cv9-event-badge cv9-event-${activeStep.kind || "line"}`}>
                          {(activeStep.kind || "line").toUpperCase()}
                        </span>
                      </div>

                      <div className="cv9-context-stats">
                        <span>Function <strong>{activeStep.function || "<module>"}</strong></span>
                        <span>Stack depth <strong>{activeStep.stackDepth ?? activeStep.callStack?.length ?? 1}</strong></span>
                        {typeof activeStep.lineVisit === "number" && (
                          <span>Line visits <strong>{activeStep.lineVisit}</strong></span>
                        )}
                      </div>

                      {typeof activeStep.lineVisit === "number" && activeStep.lineVisit > 1 && (
                        <p className="cv9-repeat-note">
                          This source line has been reached {activeStep.lineVisit} times in this function during the current run.
                          Repeated visits can reveal loop activity; this is a line-visit count, not a guaranteed loop-iteration count.
                        </p>
                      )}

                      {activeStep.kind === "return" && activeStep.returnValue !== undefined && (
                        <div className="cv9-return-value">
                          <span>RETURN VALUE</span>
                          <code>{activeStep.returnValue}</code>
                        </div>
                      )}

                      {activeStep.kind === "exception" && (
                        <div className="cv9-exception-value">
                          <strong>{activeStep.exceptionType || "Exception"}</strong>
                          <span>{activeStep.exceptionMessage || "No exception message was captured."}</span>
                        </div>
                      )}

                      <div className="cv9-stack-heading">CALL STACK</div>
                      {activeStep.callStack && activeStep.callStack.length > 0 ? (
                        <ol className="cv9-call-stack">
                          {activeStep.callStack.map((frame, index) => (
                            <li
                              key={`${frame.function}-${frame.line}-${index}`}
                              className={index === (activeStep.callStack?.length ?? 0) - 1 ? "cv9-stack-current" : ""}
                            >
                              <span className="cv9-stack-index">{index + 1}</span>
                              <span className="cv9-stack-function">{frame.function}</span>
                              <span className="cv9-stack-line">line {frame.line}</span>
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p className="cv9-empty-note">Call-stack details are not available for this trace event.</p>
                      )}
                      <p className="cv9-footnote">
                        These are Python frames from your program, not operating-system threads or physical memory locations.
                      </p>
                    </section>

                    <section className="cv9-structure-panel" aria-label="Structured data explorer">
                      <div className="cv9-panel-heading">
                        <div>
                          <strong>Data Structure Explorer</strong>
                          <p>Bounded previews of lists, tuples, sets, dictionaries and object fields</p>
                        </div>
                        <span className="cv9-structure-count">
                          {Object.keys(activeStep.variableDetails || {}).length} tracked
                        </span>
                      </div>

                      {Object.entries(activeStep.variableDetails || {}).length > 0 ? (
                        <div className="cv9-structure-list">
                          {Object.entries(activeStep.variableDetails || {}).map(([name, detail]) => (
                            <div className="cv9-structure-card" key={name}>
                              <div className="cv9-structure-variable">
                                <strong>{name}</strong>
                                <span>{detail.type}</span>
                              </div>
                              <StructuredValueView value={detail} />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="cv9-empty-note">
                          No structured values were captured for this event. Primitive values remain available in the Variables panel.
                        </p>
                      )}
                      <p className="cv9-footnote">
                        Object IDs show shared references within this snapshot. They are logical identifiers, not real RAM addresses.
                        Large or deeply nested values are intentionally shortened to keep tracing responsive.
                      </p>
                    </section>
                  </div>

                  <div className="cv9-trace-tools" aria-label="Trace search and filters">
                    <div className="cv9-trace-tools-heading">
                      <div>
                        <strong>Find an execution event</strong>
                        <p>Search source lines, functions, variable names and captured values</p>
                      </div>
                      <span>{filteredTraceIndices.length} match{filteredTraceIndices.length === 1 ? "" : "es"}</span>
                    </div>
                    <div className="cv9-trace-filter-row">
                      <input
                        type="search"
                        value={traceSearch}
                        onChange={event => setTraceSearch(event.target.value)}
                        placeholder="Search line, function, variable or value..."
                        aria-label="Search execution trace"
                      />
                      <select
                        value={traceEventFilter}
                        onChange={event => setTraceEventFilter(event.target.value as typeof traceEventFilter)}
                        aria-label="Filter execution event type"
                      >
                        <option value="all">All events</option>
                        <option value="line">Line</option>
                        <option value="call">Function calls</option>
                        <option value="return">Function returns</option>
                        <option value="exception">Exceptions</option>
                      </select>
                    </div>
                    <div className="cv9-match-navigation">
                      <button
                        type="button"
                        disabled={filteredTraceIndices.length === 0}
                        onClick={() => {
                          const position = filteredTraceIndices.indexOf(currentStep);
                          const target = position === -1
                            ? filteredTraceIndices.length - 1
                            : (position - 1 + filteredTraceIndices.length) % filteredTraceIndices.length;
                          setIsPlaying(false);
                          setCurrentStep(filteredTraceIndices[target]);
                        }}
                      >
                        Previous match
                      </button>
                      <button
                        type="button"
                        disabled={filteredTraceIndices.length === 0}
                        onClick={() => {
                          const position = filteredTraceIndices.indexOf(currentStep);
                          const target = position === -1
                            ? 0
                            : (position + 1) % filteredTraceIndices.length;
                          setIsPlaying(false);
                          setCurrentStep(filteredTraceIndices[target]);
                        }}
                      >
                        Next match
                      </button>
                      <span>
                        {currentTraceMatchPosition >= 0
                          ? `Match ${currentTraceMatchPosition + 1} of ${filteredTraceIndices.length}`
                          : "Current step is outside the filtered results"}
                      </span>
                    </div>
                  </div>
                  {/* END CODEVISUAL_STAGE9_ADVANCED_VISUALIZER */}

                  <div className="cv51-timeline">
                    <div className="cv51-timeline-heading">
                      <strong>Execution timeline</strong>
                      <span>Step {currentStep + 1} of {steps.length}</span>
                    </div>
                  
                    <input
                      className="cv51-timeline-range"
                      type="range"
                      min={0}
                      max={Math.max(0, steps.length - 1)}
                      value={currentStep}
                      onChange={(event) => {
                        setIsPlaying(false);
                        setCurrentStep(Number(event.target.value));
                      }}
                      aria-label="Execution timeline"
                    />
                  
                    <div className="cv51-timeline-labels">
                      <span>START</span>
                      <span>{Math.round(((currentStep + 1) / steps.length) * 100)}% COMPLETE</span>
                      <span>END</span>
                    </div>
                  
                    <div className="cv51-playback-row">
                      <button
                        className="cv51-play-button"
                        onClick={() => {
                          if (currentStep >= steps.length - 1) {
                            setCurrentStep(0);
                          }
                          setIsPlaying(!isPlaying);
                        }}
                      >
                        {isPlaying ? "Pause playback" : "Auto Play"}
                      </button>
                  
                      <label>
                        Speed
                        <select
                          value={playbackSpeed}
                          onChange={(event) => setPlaybackSpeed(Number(event.target.value))}
                        >
                          <option value={1600}>Slow</option>
                          <option value={900}>Normal</option>
                          <option value={400}>Fast</option>
                        </select>
                      </label>
                    </div>
                  </div>
                                    <div className="step-controls">
                    <button
                      onClick={() =>
                        setCurrentStep((step) => Math.max(0, step - 1))
                      }
                      disabled={currentStep === 0}
                    >
                      <ChevronLeft size={16} />
                      Previous
                    </button>

                    <button
                      onClick={() =>
                        setCurrentStep((step) =>
                          Math.min(steps.length - 1, step + 1)
                        )
                      }
                      disabled={currentStep === steps.length - 1}
                    >
                      Next
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </>
              ) : (
                <div className="visualizer-empty">
                  <div className="empty-icon">
                    <Eye size={28} />
                  </div>
                  <strong>Waiting for your program</strong>
                  <p>
                    Click Run Code to see your Python variables and execution
                    steps here.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="output-panel">
            <div className="panel-header">
              <div className="panel-title">
                <Terminal size={17} />
                <span>Output Terminal</span>
              </div>
              <span className="terminal-status">{status}</span>
            </div>

            {debugEnabled && (
              <div
                style={{
                  padding: 12,
                  margin: "10px 12px",
                  border: "1px solid rgba(139,121,255,0.35)",
                  borderRadius: 10,
                  background: "rgba(139,121,255,0.07)"
                }}
              >
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                  marginBottom: 10
                }}>
                  <strong>Live Python Debugger</strong>
                  <span style={{ fontSize: 12, opacity: 0.8 }}>
                    {debugPaused
                      ? `Paused at line ${debugLine ?? "?"}`
                      : running ? "Executing" : "Finished"}
                  </span>
                </div>

                <div style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 7,
                  marginBottom: 12
                }}>
                  {[
                    ["Continue", "continue"],
                    ["Step Into", "stepInto"],
                    ["Step Over", "stepOver"],
                    ["Step Out", "stepOut"]
                  ].map(([label, command]) => (
                    <button
                      key={command}
                      type="button"
                      disabled={!debugPaused}
                      onClick={() => void sendDebugCommand(command)}
                      style={{
                        padding: "7px 10px",
                        borderRadius: 7,
                        border: "1px solid rgba(139,121,255,0.4)",
                        background: debugPaused
                          ? "rgba(139,121,255,0.18)"
                          : "rgba(128,128,128,0.08)",
                        color: "inherit",
                        opacity: debugPaused ? 1 : 0.45,
                        cursor: debugPaused ? "pointer" : "not-allowed"
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <label style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 9, fontSize: 12, cursor: "pointer" }}>
                  <input type="checkbox" checked={pauseOnExceptions} disabled={running} onChange={(event) => setPauseOnExceptions(event.target.checked)} />
                  Pause on Python exceptions <span style={{ opacity: 0.65 }}>(next debug run)</span>
                </label>

                <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 7 }}>
                  Breakpoints: {breakpoints.length
                    ? breakpoints.join(", ")
                    : "None"}
                  {" Â· Click editor line numbers to toggle"}
                </div>

                <div style={{
                  fontWeight: 700,
                  fontSize: 12,
                  marginBottom: 6
                }}>
                  Variables at the paused line
                </div>

                {Object.keys(debugVariables).length === 0 ? (
                  <div style={{ fontSize: 12, opacity: 0.65 }}>
                    {debugPaused
                      ? "No local variables at this point."
                      : "Variables appear when execution pauses."}
                  </div>
                ) : (
                  <div style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(80px, 0.7fr) minmax(0, 1.3fr)",
                    gap: "5px 10px",
                    fontFamily: "monospace",
                    fontSize: 12,
                    overflowWrap: "anywhere"
                  }}>
                    {Object.entries(debugVariables).map(([name, value]) => (
                      <div key={name} style={{ display: "contents" }}>
                        <strong>{name}</strong>
                        <span>{value}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="terminal-body" ref={terminalBodyRef} onScroll={(event) => { const element = event.currentTarget; terminalAtBottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 48; }}>
              <div className="terminal-welcome">
                <span className="terminal-prompt">$</span>
                CODEVISUAL Python Console
              </div>
              {terminalPreview.omittedChars > 0 && (
                <div className="cv-terminal-output-note" role="status">
                  Earlier output is hidden in this view ({terminalPreview.omittedChars.toLocaleString()} characters). Copy output copies all captured output, up to the 1 MB execution limit.
                </div>
              )}
              <pre>{terminalPreview.text}</pre>

              {running && inputRequested && (
                <form className="cv-python-input" onSubmit={(event) => {
                  event.preventDefault();
                  void sendPythonInput();
                }}>
                  <span className="terminal-prompt">&gt;</span>
                  <input
                    value={terminalInput}
                    onChange={(event) => setTerminalInput(event.target.value)}
                    placeholder="Enter Python input and press Enter..."
                    aria-label="Python program input"
                    autoComplete="off"
                  />
                  <button type="submit">Send</button>
                </form>
              )}
            </div>

            <div className="terminal-footer">
              <span>CONSOLE</span>
              {running && <button type="button" onClick={() => void stopPythonExecution()}>Stop</button>}
              <button type="button" onClick={() => {
                void navigator.clipboard?.writeText(output).catch(() => {
                  setStatus("Clipboard unavailable");
                });
              }} title="Copy all captured output (up to 1 MB)">Copy output</button>
              <button onClick={clearTerminalOutput}>Clear output</button>
            </div>
          </div>
        </section>

        <div className="action-bar">
          <div className="action-hint">
            <span className="ready-dot" />
            {steps.length > 0
              ? `${steps.length} execution steps captured`
              : "Ready to experiment?"}
          </div>

          <div className="action-buttons">
            <button
              type="button"
              onClick={() => runCode(true)}
              disabled={running}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                padding: "10px 15px",
                borderRadius: 9,
                border: "1px solid #8b79ff",
                background: "rgba(139,121,255,0.14)",
                color: "inherit",
                cursor: running ? "not-allowed" : "pointer",
                fontWeight: 700
              }}
            >
              Debug
            </button>
            <button type="button" className="studio-visualizer-launch" onClick={() => setStudioView("visualizer")}>
              <Eye size={16} /> Live Visualizer
              {steps.length > 0 && <span className="studio-trace-count">{steps.length}</span>}
            </button>
            <button className="reset-button" onClick={resetCode} disabled={running}>
              <RotateCcw size={16} />
              Reset code
            </button>

            <button
              className="run-button"
              onClick={() => runCode(false)}
              disabled={running}
            >
              <Play size={16} fill="currentColor" />
              {running ? "Running..." : "Run Code"}
            </button>
          </div>
        </div>

        <div className="next-step-card">
          <Sparkles size={20} />
          <div>
            <h3>Python execution visualizer</h3>
            <p>Run your code and explore its execution trace one step at a time.</p>
          </div>
        </div>
      

      {isCodeReviewOpen && (
        <PythonCodeReview
          filename={activeFilePath}
          projectFileCount={projectFiles.length}
          code={code}
          runtimeEvidence={runtimeEvidence}
          onClose={() => setIsCodeReviewOpen(false)}
          onAnalyze={analyzePythonCode}
          onApply={applyReviewedCode}
          onJumpToLine={jumpToReviewedLine}
        />
      )}

</>
)}
        </Suspense>
        </WorkspaceErrorBoundary>
      </main>
      <GlobalAITutor code={code} output={output} status={status} activePage={activePage} />
    </div>
  );
}

export default App;






















































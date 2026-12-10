import GlobalAITutor from "./GlobalAITutor";
import WorkspaceErrorBoundary from "./WorkspaceErrorBoundary";

import { lazy, Suspense, memo, useDeferredValue, useEffect, useMemo, useState, useRef } from "react";
import Prism from "prismjs";
import "prismjs/components/prism-python";
import "prismjs/themes/prism-tomorrow.css";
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
} from "lucide-react";
import "./App.css";


type TraceStep = {
  line: number;
  sequence?: number;
  timestamp?: number;
  variables: Record<string, string>;
  kind?: "line" | "call" | "return" | "exception";
  function?: string;
  changed?: Record<string, { before: string | null; after: string }>;
  returnValue?: string;
  exceptionType?: string;
  exceptionMessage?: string;
  branch?: "condition-true" | "condition-false";
};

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
// CODEVISUAL STAGE 81 LAZY WORKSPACES
const ReleaseCenter = lazy(() => import("./ReleaseCenter"));
const PersonalizationSettings = lazy(() => import("./PersonalizationSettings"));
const AccountProgress = lazy(() => import("./AccountProgress"));
const WebDevelopmentAcademy = lazy(() => import("./WebDevelopmentAcademy"));
const DatabaseStudio = lazy(() => import("./DatabaseStudio"));
const AlgorithmPlayground = lazy(() => import("./AlgorithmPlayground"));
const DebuggingCenter = lazy(() => import("./DebuggingCenter"));
const CodeExecutionHistory = lazy(() => import("./CodeExecutionHistory"));
const CodeReviewCenter = lazy(() => import("./CodeReviewCenter"));
const AdvancedPythonAcademy = lazy(() => import("./AdvancedPythonAcademy"));
const InterviewPrep = lazy(() => import("./InterviewPrep"));
const Portfolio = lazy(() => import("./Portfolio"));
const ProjectBuilder = lazy(() => import("./ProjectBuilder"));
const CourseManagement = lazy(() => import("./CourseManagement"));
const StudentDashboard = lazy(() => import("./StudentDashboard"));
const DataStructureVisualizer = lazy(() => import("./DataStructureVisualizer"));
const AlgorithmVisualizer = lazy(() => import("./AlgorithmVisualizer"));


const DeferredCodeHighlight = memo(function DeferredCodeHighlight({
  code,
  activeLine,
  highlightRef,
}: {
  code: string;
  activeLine: number | undefined;
  highlightRef: { current: HTMLPreElement | null };
}) {
  const MAX_HIGHLIGHT_CHARS = 100_000;
  const MAX_HIGHLIGHT_LINES = 2_000;

  const highlightedLines = useMemo(() => {
    const lines = code.split("\n");

    const shouldHighlight =
      code.length <= MAX_HIGHLIGHT_CHARS &&
      lines.length <= MAX_HIGHLIGHT_LINES;

    return lines.map((line) => {
      if (!shouldHighlight) {
        return line
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;") || " ";
      }

      return line
        ? Prism.highlight(
            line,
            Prism.languages.python,
            "python"
          )
        : " ";
    });
  }, [code]);

  return (
    <pre ref={highlightRef} className="code-highlight" aria-hidden="true">
      {highlightedLines.map((html, index) => (
        <div
          key={index}
          className={
            activeLine === index + 1
              ? "highlighted-code-line"
              : ""
          }
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ))}
    </pre>
  );
});
function App() {
  const [activePage, setActivePage] = useState('home');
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
    const [code, setCode] = useState(() => {
    try {
      return window.localStorage.getItem("codevisual.python-studio.code.v1") ?? starterCode;
    } catch {
      return starterCode;
    }
  });
  const [saveStatus, setSaveStatus] = useState("Saved");

  useEffect(() => {
    const saveTimer = window.setTimeout(() => {
      try {
        window.localStorage.setItem("codevisual.python-studio.code.v1", code);
        setSaveStatus("Saved");
      } catch {
        setSaveStatus("Not saved");
      }
    }, 450);

    return () => window.clearTimeout(saveTimer);
  }, [code]);
  const lineNumbersRef = useRef<HTMLDivElement | null>(null);
  const highlightLayerRef = useRef<HTMLPreElement | null>(null);
  const [output, setOutput] = useState("Your program output will appear here.");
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
  const [running, setRunning] = useState(false);
  const [terminalInput, setTerminalInput] = useState("");
  const [inputRequested, setInputRequested] = useState(false);
  const inputBufferRef = useRef<SharedArrayBuffer | null>(null);
  const pythonSessionRef = useRef<string | null>(null);
  const pythonWorkerRef = useRef<Worker | null>(null);
  // CODEVISUAL_STAGE62_PERFORMANCE_GUARD
  const runLockRef = useRef(false);
  const runGenerationRef = useRef(0);
  const [steps, setSteps] = useState<TraceStep[]>([]);
  const traceCountRef = useRef(0);
  const [currentStep, setCurrentStep] = useState(0);

  // CODEVISUAL STAGE 5B LIVE DEBUGGER
  const [debugEnabled, setDebugEnabled] = useState(false);
  const [debugPaused, setDebugPaused] = useState(false);
  const [debugLine, setDebugLine] = useState<number | null>(null);
  const [debugVariables, setDebugVariables] = useState<Record<string, string>>({});
  const [breakpoints, setBreakpoints] = useState<number[]>([]);

  const activeStep = steps[currentStep];
  const deferredEditorCode = useDeferredValue(code);
const codeLines = useMemo(
  () => deferredEditorCode.split("\n"),
  [deferredEditorCode]
);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(900);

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
    if (!running || !inputRequested) return;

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

    destination.set(bytes);
    queueTerminalOutput(terminalInput + "\n");
    flushTerminalOutput();
    Atomics.store(state, 1, bytes.length);
    Atomics.store(state, 0, 1);
    Atomics.notify(state, 0, 1);

    setInputRequested(false);
    setTerminalInput("");
    setStatus("Executing Python...");
  }

  async function stopPythonExecution() {
    setStatus("Stopping browser Python...");

    runGenerationRef.current += 1;

    const pendingInput = inputBufferRef.current;
    if (pendingInput) {
      const inputState = new Int32Array(pendingInput, 0, 2);
      Atomics.store(inputState, 0, 2);
      Atomics.notify(inputState, 0);
    }

    inputBufferRef.current = null;
    setInputRequested(false);

    if (pythonWorkerRef.current) {
      pythonWorkerRef.current.terminate();
      pythonWorkerRef.current = null;
    }

    pythonSessionRef.current = null;
    runLockRef.current = false;
    setDebugPaused(false);
    setRunning(false);
    setStatus("Stopped");
    queueTerminalOutput("\n[CODEVISUAL] Python execution stopped.\n");
    flushTerminalOutput();
  }

  async function sendDebugCommand(
    _command: string,
    _extra: Record<string, unknown> = {}
  ) {
    void _extra;
    queueTerminalOutput(
      "\n[CODEVISUAL] Browser execution currently supports recorded execution snapshots, not live debugger pause/step controls.\n"
    );
    flushTerminalOutput();
  }

  async function runCode(debugMode = false) {
    if (runLockRef.current) return;

    runLockRef.current = true;
    const runId = ++runGenerationRef.current;

    setIsPlaying(false);
    setRunning(true);
    setTerminalInput("");
    setInputRequested(false);
    inputBufferRef.current = null;
    setStatus("Starting browser Python...");
    clearTerminalOutput();

    traceCountRef.current = 0;
    setSteps([]);
    setCurrentStep(0);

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
          { type: "module" }
        );

        pythonWorkerRef.current = worker;
      }

      setStatus("Loading browser Python runtime...");

      await new Promise<void>((resolve, reject) => {
        let settled = false;

        const timeout = window.setTimeout(() => {
          if (settled) return;
          settled = true;

          const pendingInput = inputBufferRef.current;
          if (pendingInput) {
            const inputState = new Int32Array(pendingInput, 0, 2);
            Atomics.store(inputState, 0, 2);
            Atomics.notify(inputState, 0);
          }

          inputBufferRef.current = null;
          setInputRequested(false);

          if (pythonWorkerRef.current) {
            pythonWorkerRef.current.terminate();
            pythonWorkerRef.current = null;
          }

          reject(
            new Error(
              "Execution or workspace saving exceeded 120 seconds. The worker was restarted."
            )
          );
        }, 120000);

        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timeout);

          if (error) reject(error);
          else resolve();
        };

        worker!.onmessage = (event: MessageEvent) => {
          if (runId !== runGenerationRef.current) {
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
            setInputRequested(true);
            setStatus("Waiting for Python input...");
          }

          if (message.type === "status") {
            setStatus(String(message.value));
          }

          if (message.type === "output") {
            queueTerminalOutput(String(message.value));
          }

          if (message.type === "error") {
            queueTerminalOutput(
              "\n[Python error] " + String(message.value) + "\n"
            );
            success = false;
          }

          if (message.type === "workspace-warning") {
            queueTerminalOutput(
              "\n[CODEVISUAL WORKSPACE WARNING] " + String(message.value) + "\n"
            );
            flushTerminalOutput();
          }

          if (message.type === "trace" || message.type === "trace-batch") {
            const receivedTraces = message.type === "trace-batch"
              ? message.value as TraceStep[]
              : [message.value as TraceStep];

            const validTraces = receivedTraces.filter(
              (trace): trace is TraceStep =>
                Boolean(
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

              setSteps(previous =>
                [...previous, ...acceptedTraces].slice(-5000)
              );

              const latestTrace = acceptedTraces[acceptedTraces.length - 1];
              setDebugLine(latestTrace.line);
              setDebugVariables(latestTrace.variables);
            }
          }

          if (message.type === "done") {
            completed = true;
            success = message.success === true;

            setInputRequested(false);
            inputBufferRef.current = null;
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
          finish(new Error(event.message || "Python worker failed."));
        };

        const inputBuffer =
          typeof SharedArrayBuffer !== "undefined" &&
          window.crossOriginIsolated
            ? new SharedArrayBuffer(8 + 64 * 1024)
            : null;

        inputBufferRef.current = inputBuffer;

        worker!.postMessage({
          type: "run",
          code,
          debug: debugMode,
          inputBuffer
        });
      });

    } catch (error) {
      if (runId === runGenerationRef.current) {
        queueTerminalOutput(
          "\n[CODEVISUAL] " + String(error) + "\n"
        );

        flushTerminalOutput();
        setStatus("Error · Pyodide");
      }
    } finally {
      flushTerminalOutput();

      if (runId === runGenerationRef.current) {
        pythonSessionRef.current = null;
        inputBufferRef.current = null;
        setInputRequested(false);
        runLockRef.current = false;
        setRunning(false);

        if (!completed && success) {
          setStatus("Completed · Pyodide");
        }
      }
    }
  }

  function resetCode() {
    if (runLockRef.current) return;

    setIsPlaying(false);
    setCode(starterCode);
    clearTerminalOutput();
    setOutput("Your program output will appear here.");
    setSteps([]);
    setCurrentStep(0);
    setDebugEnabled(false);
    setDebugPaused(false);
    setDebugLine(null);
    setDebugVariables({});
    setBreakpoints([]);
    setStatus("Ready");
  }
  return (
    <div className={(activePage === "studio" ? "studio studio-python-focus" : "studio") + (isNavOpen ? " cv-nav-open" : "") + (activePage === "studio" ? ` studio-view-${studioView}` : "") + (activePage === "studio" && studioMobileTab === "terminal" ? " studio-mobile-terminal" : "")}>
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
          <button className={"cv-nav-item " + (activePage === "academy" ? "cv-nav-active" : "")} onClick={() => setActivePage("academy")}><BookOpen size={17} aria-hidden="true" /> Python Academy</button>
          <button className={"cv-nav-item " + (activePage === "interview" ? "cv-nav-active" : "")} onClick={() => setActivePage("interview")}><CommandGlyph name="interview" /><span>Interview Preparation</span></button>
          
          <div className="cv-nav-group">VISUALIZE</div>
          <button className={"cv-nav-item " + (activePage === "algorithms" ? "cv-nav-active" : "")} onClick={() => setActivePage("algorithms")}><CommandGlyph name="algorithms" /><span>Algorithm Visualizer</span></button>
          <button className={"cv-nav-item " + (activePage === "structures" ? "cv-nav-active" : "")} onClick={() => setActivePage("structures")}><CommandGlyph name="structures" /><span>Data Structures</span></button>
          <button className={"cv-nav-item " + (activePage === "playground" ? "cv-nav-active" : "")} onClick={() => setActivePage("playground")}><CommandGlyph name="playground" /><span>Algorithm Playground</span></button>
          <div className="cv-nav-group">BUILD</div>
          <button className={"cv-nav-item " + (activePage === "projects" ? "cv-nav-active" : "")} onClick={() => setActivePage("projects")}><CommandGlyph name="projects" /><span>Project Builder</span></button>
          <button className={"cv-nav-item " + (activePage === "portfolio" ? "cv-nav-active" : "")} onClick={() => setActivePage("portfolio")}><CommandGlyph name="portfolio" /><span>Portfolio</span></button>
          <button className={"cv-nav-item " + (activePage === "database" ? "cv-nav-active" : "")} onClick={() => setActivePage("database")}><CommandGlyph name="database" /><span>Database Studio</span></button>
          <button className={"cv-nav-item " + (activePage === "web" ? "cv-nav-active" : "")} onClick={() => setActivePage("web")}><CommandGlyph name="web" /><span>Web Development</span></button>
          <div className="cv-nav-group">DEVELOPER TOOLS</div>
          <button className={"cv-nav-item " + (activePage === "debugging" ? "cv-nav-active" : "")} onClick={() => setActivePage("debugging")}><CommandGlyph name="debugging" /><span>Debugging Center</span></button>
          <button className={"cv-nav-item " + (activePage === "review" ? "cv-nav-active" : "")} onClick={() => setActivePage("review")}><CommandGlyph name="review" /><span>Code Review</span></button>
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
        <button className={activePage === "academy" ? "cv-mobile-active" : ""} onClick={() => setActivePage("academy")}><CommandGlyph name="academy" /><span>Learn</span></button>
        <button className={activePage === "projects" ? "cv-mobile-active" : ""} onClick={() => setActivePage("projects")}><CommandGlyph name="projects" /><span>Build</span></button>
        <button className={activePage === "settings" ? "cv-mobile-active" : ""} onClick={() => setActivePage("settings")}><CommandGlyph name="settings" /><span>Settings</span></button>
      </nav>

      <main className="studio-main">
        <WorkspaceErrorBoundary>
        <Suspense fallback={<div className="workspace-loading" role="status" aria-live="polite"><span className="workspace-loading-spinner" aria-hidden="true" />Loading workspace...</div>}>
        {activePage === "home" && <WorkspaceDashboard onNavigate={setActivePage} onOpenTutor={() => window.dispatchEvent(new Event("codevisual:open-ai-tutor"))} />}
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
        {["academy", "advanced", "learning", "challenges"].includes(activePage) && <AdvancedPythonAcademy />}{/* CODEVISUAL_STAGE10_ALGORITHM */}
        {activePage === "algorithms" && <AlgorithmVisualizer />}

        {/* CODEVISUAL_STAGE11_DATA_STRUCTURES */}
        {activePage === "structures" && <DataStructureVisualizer />}

        {activePage === "projects" && <ProjectBuilder />}
      
      {activePage === "debugging" && <DebuggingCenter />}
      {activePage === "playground" && <AlgorithmPlayground />}

      {activePage === "database" && <DatabaseStudio />}
      {activePage === "web" && <WebDevelopmentAcademy />}
      
      {activePage === "settings" && <PersonalizationSettings />}
      {activePage === "release" && <ReleaseCenter />}
{activePage === "progress" && <AccountProgress />}
{activePage === "history" && <CodeExecutionHistory />}
      {activePage === "review" && <CodeReviewCenter />}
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
                <span>main.py</span>
              </div>
              <span className="language-tag">PYTHON</span>
            </div>

           
<div className="editor-body">
  <div className="line-numbers" ref={lineNumbersRef}>
    {codeLines.map((_, index) => (
      <div
        key={index}
        className={
          activeStep?.line === index + 1 || debugLine === index + 1
            ? "active-line-number"
            : ""
        }
        onClick={() => setBreakpoints(previous =>
          previous.includes(index + 1)
            ? previous.filter(line => line !== index + 1)
            : [...previous, index + 1].sort((a, b) => a - b)
        )}
        title={breakpoints.includes(index + 1)
          ? "Remove breakpoint"
          : "Add breakpoint"}
        style={{
          cursor: "pointer",
          color: breakpoints.includes(index + 1) ? "#ff6262" : undefined,
          fontWeight: breakpoints.includes(index + 1) ? 800 : undefined
        }}
      >
        {breakpoints.includes(index + 1) ? "â— " : ""}{index + 1}
      </div>
    ))}
  </div>

  <div className="code-editor-wrapper">
    <DeferredCodeHighlight code={deferredEditorCode} activeLine={debugLine ?? activeStep?.line} highlightRef={highlightLayerRef} />

    <textarea
      className="code-editor"
      onScroll={(event) => {
        const editor = event.currentTarget;

        if (lineNumbersRef.current) {
          lineNumbersRef.current.style.transform =
            `translateY(${-editor.scrollTop}px)`;
        }

        if (highlightLayerRef.current) {
          highlightLayerRef.current.style.transform =
            `translate(${-editor.scrollLeft}px, ${-editor.scrollTop}px)`;
        }
      }}
      value={code}
      onChange={(event) => setCode(event.target.value)}
      onKeyDown={(event) => {
        const textarea = event.currentTarget;
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;

        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
          event.preventDefault();
          try {
            window.localStorage.setItem("codevisual.python-studio.code.v1", code);
            setSaveStatus("Saved");
          } catch {
            setSaveStatus("Not saved");
          }
          return;
        }

        if (event.key === "Tab") {
          event.preventDefault();
          const updated = code.slice(0, start) + "    " + code.slice(end);
          setCode(updated);
          requestAnimationFrame(() => {
            textarea.setSelectionRange(start + 4, start + 4);
          });
          return;
        }

        if (event.key === "Enter") {
          event.preventDefault();

          const beforeCursor = code.slice(0, start);
          const currentLine = beforeCursor.split("\n").pop() || "";
          const indentation = currentLine.match(/^\s*/)?.[0] || "";
          const extraIndent = currentLine.trimEnd().endsWith(":") ? "    " : "";
          const insertion = "\n" + indentation + extraIndent;
          const updated = code.slice(0, start) + insertion + code.slice(end);
          const newCursor = start + insertion.length;

          setCode(updated);
          requestAnimationFrame(() => {
            textarea.setSelectionRange(newCursor, newCursor);
          });
        }
      }}
      spellCheck={false}
      aria-label="Python code editor"
    />
  </div>
</div>


            <div className="editor-footer">
              <span className="studio-save-status" role="status" aria-live="polite">
                {saveStatus}
              </span>
              <span>Python 3</span>
              <span>{codeLines.length} lines</span>
            </div>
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
                    snapshot. Move between steps to see its value change.
                  </p>
                </div>
              </div>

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
              <pre>{output}</pre>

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
              }}>Copy output</button>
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
              â—‰ Debug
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






















































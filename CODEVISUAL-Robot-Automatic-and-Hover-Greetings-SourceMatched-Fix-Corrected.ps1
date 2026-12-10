# CODEVISUAL combined automatic + hover greeting correction
# Source-matched to the user's uploaded CODEVISUAL current-source bundle.
$ErrorActionPreference = "Stop"

$projectRoot = (Get-Location).Path
$targetPath = Join-Path $projectRoot "src\GlobalAITutor.tsx"
$robotPath = Join-Path $projectRoot "src\RobotCompanion.tsx"
$cssPath = Join-Path $projectRoot "src\App.css"

if (-not (Test-Path -LiteralPath $targetPath)) {
    throw "src\GlobalAITutor.tsx was not found. Run this from the CODEVISUAL project root."
}
if (-not (Test-Path -LiteralPath $robotPath) -or -not (Test-Path -LiteralPath $cssPath)) {
    throw "Required robot component or stylesheet is missing. No files were changed."
}

function Get-NormalizedSha256 {
    param([Parameter(Mandatory = $true)][string]$Path)
    $content = [System.IO.File]::ReadAllText($Path)
    $content = $content.Replace("`r`n", "`n").Replace("`r", "`n")
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($content)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $hashBytes = $sha.ComputeHash($bytes)
        return ([System.BitConverter]::ToString($hashBytes)).Replace("-", "").ToLowerInvariant()
    }
    finally {
        $sha.Dispose()
    }
}

# Exact normalized hash of GlobalAITutor.tsx from the source ZIP uploaded by the user.
$expectedCurrentHash = "ced5e164b86e54027d47c6a08ba36f3495bb087a313f7b3eeb2b0189e061f253"
$expectedNewHash = "52863c33548ba12c4fdf34b5a553443d9f080b012d1f6836f90551358202d5cf"

$currentHash = Get-NormalizedSha256 -Path $targetPath
if ($currentHash -ne $expectedCurrentHash) {
    throw "GlobalAITutor.tsx differs from the exact inspected source snapshot. No files were changed. Do not run another patch; provide a fresh source bundle."
}

$robotSource = [System.IO.File]::ReadAllText($robotPath)
$cssSource = [System.IO.File]::ReadAllText($cssPath)

$robotChecks = @(
    'codevisual-robot-raised-static.webp',
    'codevisual-robot-raised-hand.webp',
    'phase === "greeting"'
)
foreach ($marker in $robotChecks) {
    if (-not $robotSource.Contains($marker)) {
        throw "RobotCompanion.tsx is missing expected hand-only rig marker '$marker'. No files were changed."
    }
}

$cssChecks = @(
    '.cv-ai-robot-companion.cv-ai-robot-static.is-greeting .cv-ai-robot-hand-overlay',
    '@keyframes cv-ai-hand-only-wave'
)
foreach ($marker in $cssChecks) {
    if (-not $cssSource.Contains($marker)) {
        throw "App.css is missing expected hand-only animation marker '$marker'. No files were changed."
    }
}

$newContent = @'
/* CODEVISUAL_HOVER_GREETING_V2 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { X, Minus, Maximize2, Minimize2, Send, Sparkles, BookOpen, RotateCcw, ShieldCheck, RefreshCw, Laptop } from "lucide-react";
import RobotCompanion, { type RobotPhase } from "./RobotCompanion";
import { askTutorStream, checkTutorAvailability, type TutorLevel, type TutorRequest } from "./aiTutorApi";
const TutorMessage = lazy(() => import("./TutorMessage"));
const AITutor = lazy(() => import("./AITutor"));

type Message = {
  id: number;
  role: "assistant" | "user";
  text: string;
  source?: "ai" | "local" | "error";
  streaming?: boolean;
};
type Props = { code: string; output: string; status: string; activePage: string };
type PendingRequest = {
  request: TutorRequest;
  localCode: string;
  localOutput: string;
  localStatus: string;
  workspace: string;
  errorMessageId?: number;
};

const pageLabels: Record<string, string> = {
  home: "Home dashboard", studio: "Python Code Studio", academy: "Python Academy",
  advanced: "Advanced Python", learning: "Learning Center", challenges: "Coding Challenges",
  interview: "Interview Preparation", tutor: "AI Tutor", algorithms: "Algorithm Visualizer", structures: "Data Structures",
  playground: "Algorithm Playground", projects: "Project Builder", portfolio: "Portfolio",
  database: "Database Studio", web: "Web Development", debugging: "Debugging Center",
  review: "Code Review", history: "Execution History", courses: "Course Management",
  students: "Student Dashboard", progress: "Account Progress", settings: "Settings", release: "Release Center",
};

const welcomeMessage = "Hi! I'm your AI Tutor, your CODEVISUAL Python learning companion. Ask me about Python concepts, algorithms, debugging, or programming techniques. Your question and recent chat are sent to the configured AI service when available. Studio code and execution output stay in your browser unless you explicitly enable code sharing below.";



export default function GlobalAITutor({ code, output, status, activePage }: Props) {
  const [open, setOpen] = useState(false);
  const [robotHovered, setRobotHovered] = useState(false);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const [panelMounted, setPanelMounted] = useState(false);
  const [robotPhase, setRobotPhase] = useState<RobotPhase>("entering");
  const [greetingStep, setGreetingStep] = useState<"hi" | "closing" | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [fullTutor, setFullTutor] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const [shareCode, setShareCode] = useState(false);
  const [level, setLevel] = useState<TutorLevel>("beginner");
  const [messages, setMessages] = useState<Message[]>([{ id: 1, role: "assistant", text: welcomeMessage, source: "ai" }]);
  const [failedRequest, setFailedRequest] = useState<PendingRequest | null>(null);
  const idRef = useRef(2);
  const listRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const robotButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const generationRef = useRef(0);
  const robotHoveredRef = useRef(false);
  const greetingOwnerRef = useRef<"automatic" | "hover" | null>(null);
  const greetingTimersRef = useRef<Set<number>>(new Set());

  useEffect(() => () => {
    greetingTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    greetingTimersRef.current.clear();
    greetingOwnerRef.current = null;
    robotHoveredRef.current = false;
  }, []);


  const stopRobotGreeting = useCallback((owner?: "automatic" | "hover") => {
    const activeOwner = greetingOwnerRef.current;
    if (owner && activeOwner !== owner) return;

    greetingTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    greetingTimersRef.current.clear();
    greetingOwnerRef.current = null;
    setGreetingStep(null);
    setRobotPhase("idle");
  }, []);

  const startRobotGreeting = useCallback((owner: "automatic" | "hover") => {
    // One shared lock prevents the automatic loop and hover loop from overlapping.
    if (open || !pageVisible || greetingOwnerRef.current !== null) return false;
    if (owner === "hover" && !robotHoveredRef.current) return false;

    greetingOwnerRef.current = owner;
    setRobotPhase("greeting");
    setGreetingStep("hi");

    const schedule = (callback: () => void, delay: number) => {
      const timer = window.setTimeout(() => {
        greetingTimersRef.current.delete(timer);
        callback();
      }, delay);
      greetingTimersRef.current.add(timer);
    };

    schedule(() => {
      if (greetingOwnerRef.current === owner) setGreetingStep("closing");
    }, 4_100);

    schedule(() => {
      if (greetingOwnerRef.current !== owner) return;
      greetingOwnerRef.current = null;
      greetingTimersRef.current.clear();
      setGreetingStep(null);
      setRobotPhase("idle");
    }, 4_500);

    return true;
  }, [open, pageVisible]);

  const settleRobotGreeting = useCallback(() => {
    stopRobotGreeting();
    robotHoveredRef.current = false;
    setRobotHovered(false);
  }, [stopRobotGreeting]);

  // The transparent hit area covers the entire robot, so its head, torso, raised
  // arm, legs, and platform all trigger the hover greeting without a click.
  useEffect(() => {
    const target = robotButtonRef.current;
    if (!target) return;

    const handlePointerEnter = () => {
      robotHoveredRef.current = true;
      setRobotHovered(true);
    };
    const handlePointerLeave = () => {
      robotHoveredRef.current = false;
      setRobotHovered(false);
      // Do not interrupt an automatic greeting just because the pointer left.
      stopRobotGreeting("hover");
    };
    const handlePointerCancel = handlePointerLeave;

    target.addEventListener("pointerenter", handlePointerEnter);
    target.addEventListener("pointerleave", handlePointerLeave);
    target.addEventListener("pointercancel", handlePointerCancel);

    return () => {
      target.removeEventListener("pointerenter", handlePointerEnter);
      target.removeEventListener("pointerleave", handlePointerLeave);
      target.removeEventListener("pointercancel", handlePointerCancel);
    };
  }, [stopRobotGreeting]);

  useEffect(() => {
    const updateVisibility = () => {
      const visible = !document.hidden;
      if (!visible) {
        stopRobotGreeting();
        robotHoveredRef.current = false;
        setRobotHovered(false);
      }
      setPageVisible(visible);
    };
    const handlePageHide = () => {
      stopRobotGreeting();
      robotHoveredRef.current = false;
      setRobotHovered(false);
      setPageVisible(false);
    };
    const handlePageShow = () => setPageVisible(!document.hidden);

    document.addEventListener("visibilitychange", updateVisibility);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      document.removeEventListener("visibilitychange", updateVisibility);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [stopRobotGreeting]);

  // Automatic greeting: first after 5 seconds, then every 15 seconds.
  // It works independently of mouse hover and shares the same single-greeting lock.
  useEffect(() => {
    if (open || !pageVisible) return;

    let disposed = false;
    let timer = 0;
    const tick = () => {
      if (disposed) return;
      startRobotGreeting("automatic");
      timer = window.setTimeout(tick, 15_000);
    };

    timer = window.setTimeout(tick, 5_000);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [open, pageVisible, startRobotGreeting]);

  // Hover greeting: immediate on pointer entry, then every 6 seconds while
  // the pointer remains over the robot. Leaving cancels the hover-owned greeting.
  useEffect(() => {
    if (!robotHovered || open || !pageVisible) return;

    let disposed = false;
    let timer = 0;
    const tick = () => {
      if (disposed) return;
      startRobotGreeting("hover");
      timer = window.setTimeout(tick, 6_000);
    };

    timer = window.setTimeout(tick, 0);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [robotHovered, open, pageVisible, startRobotGreeting]);

  useEffect(() => {
    if (open || !panelMounted) return;
    const timer = window.setTimeout(() => setPanelMounted(false), 190);
    return () => window.clearTimeout(timer);
  }, [open, panelMounted]);

  useEffect(() => {
    let active = true;
    void checkTutorAvailability().then((available) => {
      if (active) setAiAvailable(available);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const openAssistant = () => { settleRobotGreeting(); setPanelMounted(true); setOpen(true); setExpanded(false); setFullTutor(false); };
    window.addEventListener("codevisual:open-ai-tutor", openAssistant);
    return () => window.removeEventListener("codevisual:open-ai-tutor", openAssistant);
  }, [settleRobotGreeting]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); setExpanded(false); setFullTutor(false); settleRobotGreeting(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, settleRobotGreeting]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, sending, fullTutor]);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      if (!fullTutor) {
        const frame = window.requestAnimationFrame(() => composerInputRef.current?.focus());
        return () => window.cancelAnimationFrame(frame);
      }
      return;
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      robotButtonRef.current?.focus({ preventScroll: true });
    }
  }, [open, fullTutor]);

  useEffect(() => () => {
    generationRef.current += 1;
    abortRef.current?.abort();
  }, []);

  async function sendToAI(pending: PendingRequest) {
    const generation = ++generationRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 45_000);
    const assistantMessageId = idRef.current++;
    setFailedRequest(null);
    setSending(true);
    setMessages((current) => [...current, {
      id: assistantMessageId, role: "assistant", text: "", source: "ai", streaming: true,
    }]);

    try {
      const answer = await askTutorStream(pending.request, (token) => {
        if (generation !== generationRef.current) return;
        setMessages((current) => current.map((message) => message.id === assistantMessageId
          ? { ...message, text: message.text + token }
          : message));
      }, controller.signal);
      if (generation !== generationRef.current) return;
      setAiAvailable(true);
      setMessages((current) => current.map((message) => message.id === assistantMessageId
        ? { ...message, text: answer, streaming: false }
        : message));
    } catch (error) {
      if (generation !== generationRef.current || (controller.signal.aborted && !timedOut)) return;
      setMessages((current) => current.filter((message) => message.id !== assistantMessageId));
      setAiAvailable(false);
      const message = timedOut
        ? "The AI tutor request timed out. Your question is preserved; please retry or use local CodeBot."
        : error instanceof Error ? error.message : "The AI service could not complete this request.";
      const errorMessageId = idRef.current++;
      setFailedRequest({ ...pending, errorMessageId });
      setMessages((current) => [...current, {
        id: errorMessageId,
        role: "assistant",
        source: "error",
        text: `${message}\n\nYour question is preserved. You can retry the AI request or deliberately use the local, rule-based CodeBot fallback.`,
      }]);
    } finally {
      window.clearTimeout(timeout);
      if (generation === generationRef.current) {
        setSending(false);
        abortRef.current = null;
      }
    }
  }


  function sendMessage(event?: FormEvent) {
    event?.preventDefault();
    const question = draft.trim();
    if (!question || sending) return;

    const workspace = pageLabels[activePage] || "CODEVISUAL";
    const request: TutorRequest = {
      message: question,
      history: messages.filter((message) => message.source !== "error").slice(-80).map(({ role, text }, index, history) => ({
        role,
        text: text.slice(0, index < Math.max(0, history.length - 12) ? 180 : 2_500),
      })),
      level,
      includeCode: activePage === "studio" && shareCode,
      context: {
        page: workspace,
        ...(activePage === "studio" && shareCode ? { code: code.slice(0, 12_000), output: output.slice(-4_500), status } : {}),
      },
    };
    const pending: PendingRequest = {
      request,
      localCode: activePage === "studio" ? code : "",
      localOutput: activePage === "studio" ? output : "",
      localStatus: activePage === "studio" ? status : "Not running in this workspace",
      workspace,
    };

    setMessages((current) => [...current, { id: idRef.current++, role: "user", text: question }]);
    setDraft("");
    setFullTutor(false);
    void sendToAI(pending);
  }

  function retryFailedRequest() {
    if (!failedRequest || sending) return;
    void sendToAI(failedRequest);
  }

  async function runLocalFallback() {
    if (!failedRequest || sending) return;
    const pending = failedRequest;
    const generation = ++generationRef.current;
    setFailedRequest(null);
    setSending(true);
    try {
      const { getLocalTutorReply } = await import("./AITutorLogic");
      const answer = getLocalTutorReply(
        pending.localCode,
        pending.request.message,
        pending.localOutput,
        pending.localStatus,
        pending.workspace,
      );
      if (generation !== generationRef.current) return;
      setMessages((current) => [...current, {
        id: idRef.current++,
        role: "assistant",
        source: "local",
        text: `**Local CodeBot fallback (rule-based; not a generative AI response)**\n\n${answer}`,
      }]);
    } catch {
      if (generation !== generationRef.current) return;
      setMessages((current) => [...current, {
        id: idRef.current++, role: "assistant", source: "error",
        text: "The local CodeBot fallback could not load. Please retry the AI request when the service is available.",
      }]);
    } finally {
      if (generation === generationRef.current) setSending(false);
    }
  }

  function clearChat() {
    generationRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
    setFailedRequest(null);
    setShareCode(false);
    setMessages([{ id: idRef.current++, role: "assistant", text: "New conversation started. What Python topic would you like to explore?", source: "ai" }]);
  }

  function activateRobot() {
    settleRobotGreeting();
    setPanelMounted(true);
    setFullTutor(false);
    setExpanded(false);
    setOpen(true);
  }

  const isStudio = activePage === "studio";
  const statusText = aiAvailable === true
    ? "AI service configured"
    : aiAvailable === false
      ? "AI unavailable Ã‚Â· local fallback available"
      : "Checking AI service...";

  return (
    <div className="cv-global-ai-root">
      {panelMounted && <section id="cv-global-ai-dialog" className={`cv-global-ai-panel${expanded ? " is-expanded" : ""}${open ? " is-open" : " is-closing"}`} role="dialog" aria-label="CODEVISUAL AI Tutor" aria-modal="false" aria-hidden={!open}>
        <header className="cv-global-ai-header">
          <div className="cv-global-ai-avatar"><img src="/codevisual-tutor-avatar.webp" alt="" /></div>
          <div className="cv-global-ai-heading">
            <strong>AI Tutor</strong>
            <small className={aiAvailable === false ? "is-offline" : ""}><i /> {statusText}</small>
          </div>
          <div className="cv-global-ai-header-actions">
            <button type="button" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? "Restore chat size" : "Expand chat"}>{expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
            <button type="button" onClick={() => setOpen(false)} aria-label="Minimize AI Tutor"><Minus size={17} /></button>
            <button type="button" onClick={() => { setOpen(false); setFullTutor(false); }} aria-label="Close AI Tutor"><X size={17} /></button>
          </div>
        </header>
        <div className="cv-global-ai-toolbar">
          <button type="button" className={!fullTutor ? "active" : ""} onClick={() => setFullTutor(false)}><Sparkles size={14} /> Chat</button>
          <button type="button" className={fullTutor ? "active" : ""} onClick={() => setFullTutor(true)}><BookOpen size={14} /> Tutor tools</button>
          {!fullTutor && <button type="button" className="cv-global-ai-clear" onClick={clearChat} title="Start a new conversation"><RotateCcw size={13} /></button>}
        </div>
        {fullTutor ? <div className="cv-global-ai-full-tutor">
          <Suspense fallback={<div className="workspace-loading" role="status">Loading tutor tools...</div>}>
            <AITutor code={code} />
          </Suspense>
        </div> : <>
          <div className="cv-global-ai-context">
            <span className="cv-global-ai-context-dot" />
            <span>{isStudio ? "Studio is active. Code and output are not shared by default." : `Current workspace: ${pageLabels[activePage] || "CODEVISUAL"}`}</span>
          </div>
          <div className="cv-global-ai-messages cv-global-ai-has-robot-bg" ref={listRef} aria-live="polite" aria-relevant="additions">
            {messages.map((message) => <div key={message.id} className={`cv-global-ai-message ${message.role}${message.source === "error" ? " is-error" : ""}`}>
              {message.role === "assistant" && <span className="cv-global-ai-message-avatar"><img src="/codevisual-tutor-avatar.webp" alt="" /></span>}
              <div className="cv-global-ai-message-body">
                {message.source === "local" && <span className="cv-global-ai-source-label"><Laptop size={11} /> Local fallback</span>}
                <div className="cv-global-ai-message-bubble">
                  {message.streaming && !message.text ? <p className="cv-global-ai-typing"><i /><i /><i /></p> : <Suspense fallback={<p>{message.text}</p>}><TutorMessage text={message.text} /></Suspense>}
                </div>
                {message.id === failedRequest?.errorMessageId && <div className="cv-global-ai-recovery-actions">
                  <button type="button" onClick={retryFailedRequest} disabled={sending}><RefreshCw size={12} /> Retry AI</button>
                  <button type="button" onClick={() => { void runLocalFallback(); }} disabled={sending}><Laptop size={12} /> Use local CodeBot</button>
                </div>}
              </div>
            </div>)}
            {sending && !messages.some((message) => message.streaming) && <div className="cv-global-ai-message assistant"><span className="cv-global-ai-message-avatar"><img src="/codevisual-tutor-avatar.webp" alt="" /></span><div className="cv-global-ai-message-bubble"><p className="cv-global-ai-typing"><i /><i /><i /></p></div></div>}
          </div>
          <div className="cv-global-ai-options">
            <label className="cv-global-ai-level-label" htmlFor="cv-global-ai-level">Teaching level</label>
            <select id="cv-global-ai-level" value={level} onChange={(event) => setLevel(event.target.value as TutorLevel)}>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
            {isStudio && <label className="cv-global-ai-consent">
              <input type="checkbox" checked={shareCode} onChange={(event) => setShareCode(event.target.checked)} />
              <span><ShieldCheck size={13} /> Share current Studio code and latest output with AI</span>
            </label>}
          </div>
          <form className="cv-global-ai-composer" onSubmit={sendMessage}>
            <input ref={composerInputRef} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask your Python tutor..." aria-label="Message AI Tutor" maxLength={4000} />
            <button type="submit" disabled={!draft.trim() || sending} aria-label="Send message"><Send size={17} /></button>
          </form>
          <div className="cv-global-ai-disclaimer">Your question and chat history are sent to the configured AI provider. {isStudio ? "Editor code and output are sent only when sharing is enabled." : "Studio code is not sent from this workspace."}</div>
        </>}
      </section>}
      {!open && pageVisible && greetingStep !== null && (
        <aside
          className={"cv-ai-robot-greeting is-" + greetingStep}
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <strong>Hi! 👋 I'm your AI Tutor.</strong>
          <p>Ready to learn Python?</p>
        </aside>
      )}      <RobotCompanion phase={robotPhase} chatOpen={open} onActivate={activateRobot} buttonRef={robotButtonRef} />
    </div>
  );
}

'@

$newContent = $newContent -replace '[\r\n]+$', ''

$tempPath = "$targetPath.combined-greeting.tmp"
$backupRoot = Join-Path $projectRoot "CODEVISUAL-Backups"
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupPath = Join-Path $backupRoot "Robot-Automatic-Hover-Combined-$timestamp"
$backupFile = Join-Path $backupPath "GlobalAITutor.tsx"

if (Test-Path -LiteralPath $tempPath) {
    Remove-Item -LiteralPath $tempPath -Force
}

$encoding = New-Object System.Text.UTF8Encoding($false)
try {
    [System.IO.File]::WriteAllText($tempPath, $newContent, $encoding)

    $preparedHash = Get-NormalizedSha256 -Path $tempPath
    if ($preparedHash -ne $expectedNewHash) {
        throw "Prepared replacement failed its integrity check. The project has not been changed."
    }

    [System.IO.Directory]::CreateDirectory($backupPath) | Out-Null
    Copy-Item -LiteralPath $targetPath -Destination $backupFile -ErrorAction Stop
    Move-Item -LiteralPath $tempPath -Destination $targetPath -Force -ErrorAction Stop

    $installedHash = Get-NormalizedSha256 -Path $targetPath
    if ($installedHash -ne $expectedNewHash) {
        throw "Installed file did not match the verified replacement."
    }

    $verify = [System.IO.File]::ReadAllText($targetPath)
    $requiredMarkers = @(
        'Automatic greeting: first after 5 seconds, then every 15 seconds.',
        'Hover greeting: immediate on pointer entry, then every 6 seconds',
        'setRobotPhase("greeting")',
        'greetingOwnerRef.current',
        '!open && pageVisible && greetingStep !== null'
    )
    foreach ($marker in $requiredMarkers) {
        if (-not $verify.Contains($marker)) {
            throw "Post-install verification failed for '$marker'."
        }
    }

    if ($verify.Contains('!open && robotHovered && pageVisible && greetingStep !== null')) {
        throw "Bubble is still incorrectly restricted to hover-only mode."
    }

    Write-Host "`n===== CODEVISUAL AUTOMATIC + HOVER GREETINGS INSTALLED =====" -ForegroundColor Green
    Write-Host "Automatic: first greeting after 5 seconds; subsequent starts every 15 seconds."
    Write-Host "Hover: immediate greeting on pointer entry; repeats every 6 seconds while hovering."
    Write-Host "Bubble: displays for 4.5 seconds with a fade-out."
    Write-Host "Hand: the fixed raised arm stays still; only the hand overlay waves while the greeting is active."
    Write-Host "Coordination: one shared lock prevents overlapping automatic and hover greetings."
    Write-Host "Hover exit: cancels only a hover-owned greeting, never an automatic greeting."
    Write-Host "Pause: both triggers pause while chat is open or the page is hidden."
    Write-Host "Changed file: src\GlobalAITutor.tsx only."
    Write-Host "Backup: $backupFile"
    Write-Host "RobotCompanion.tsx, App.css, robot images, and all other modules were preserved."
}
catch {
    if (Test-Path -LiteralPath $backupFile) {
        Copy-Item -LiteralPath $backupFile -Destination $targetPath -Force
        Write-Host "The original GlobalAITutor.tsx has been restored from backup." -ForegroundColor Yellow
    }
    if (Test-Path -LiteralPath $tempPath) {
        Remove-Item -LiteralPath $tempPath -Force
    }
    throw
}

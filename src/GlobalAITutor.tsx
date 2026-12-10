/* CODEVISUAL_HOVER_GREETING_V2 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { X, Minus, Maximize2, Minimize2, Send, Sparkles, BookOpen, RotateCcw, ShieldCheck, RefreshCw, Laptop } from "lucide-react";
import RobotCompanion, { type RobotPhase } from "./RobotCompanion";
import { askOwnedTutor, type TutorLevel, type TutorRequest } from "./ownedTutorEngine";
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

const welcomeMessage = "Hi! I'm your CODEVISUAL Python learning companion. Ask me about Python concepts, algorithms, debugging, or programming techniques. CODEVISUAL Owned AI runs entirely in this browser. It uses our locally trained intent model, curated subject knowledge, and first-party teaching logic. No third-party model download or remote AI server is used. Studio code and output are included only when you explicitly enable sharing.";



export default function GlobalAITutor({ code, output, status, activePage }: Props) {
  const initialOwnedTutorReady = true;
  const [open, setOpen] = useState(false);
  const [robotHovered, setRobotHovered] = useState(false);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const [panelMounted, setPanelMounted] = useState(false);
  const [robotPhase, setRobotPhase] = useState<RobotPhase>("idle");
  const [greetingStep, setGreetingStep] = useState<"hi" | "closing" | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [fullTutor, setFullTutor] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(initialOwnedTutorReady);
  const [modelStatus, setModelStatus] = useState("CODEVISUAL Owned AI ready · browser-only execution");
  const [shareCode, setShareCode] = useState(false);
  const [level, setLevel] = useState<TutorLevel>("beginner");
  const [messages, setMessages] = useState<Message[]>([{ id: 1, role: "assistant", text: welcomeMessage, source: "ai" }]);
  const [failedRequest, setFailedRequest] = useState<PendingRequest | null>(null);
  const idRef = useRef(2);
  const listRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const robotButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);
  const greetingSourceRef = useRef<"automatic" | "hover" | null>(null);
  const greetingCloseTimerRef = useRef<number | null>(null);
  const greetingFinishTimerRef = useRef<number | null>(null);
  const autoGreetingRemainingRef = useRef<number | null>(5_000);
  const autoGreetingDeadlineRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const generationRef = useRef(0);


  const clearRobotGreetingTimers = useCallback(() => {
    if (greetingCloseTimerRef.current !== null) {
      window.clearTimeout(greetingCloseTimerRef.current);
      greetingCloseTimerRef.current = null;
    }
    if (greetingFinishTimerRef.current !== null) {
      window.clearTimeout(greetingFinishTimerRef.current);
      greetingFinishTimerRef.current = null;
    }
  }, []);

  const finishRobotGreeting = useCallback((source?: "automatic" | "hover") => {
    if (source && greetingSourceRef.current !== source) return;
    clearRobotGreetingTimers();
    greetingSourceRef.current = null;
    setGreetingStep(null);
    setRobotPhase("idle");
  }, [clearRobotGreetingTimers]);

  const startRobotGreeting = useCallback((source: "automatic" | "hover") => {
    if (open || !pageVisible || greetingSourceRef.current !== null) return false;

    clearRobotGreetingTimers();
    greetingSourceRef.current = source;
    setRobotPhase("greeting");
    setGreetingStep("hi");

    greetingCloseTimerRef.current = window.setTimeout(() => {
      if (greetingSourceRef.current === source) setGreetingStep("closing");
    }, 4_150);
    greetingFinishTimerRef.current = window.setTimeout(() => {
      if (greetingSourceRef.current === source) finishRobotGreeting(source);
    }, 4_500);
    return true;
  }, [clearRobotGreetingTimers, finishRobotGreeting, open, pageVisible]);

  const settleRobotGreeting = useCallback(() => {
    finishRobotGreeting();
    setRobotHovered(false);
  }, [finishRobotGreeting]);

  // The full robot hit area responds to pointer entry anywhere over the image.
  // Hover starts a greeting immediately; leaving only cancels a hover-owned greeting.
  useEffect(() => {
    const target = robotButtonRef.current;
    if (!target) return;

    const handlePointerEnter = () => {
      setRobotHovered(true);
      startRobotGreeting("hover");
    };
    const handlePointerLeave = () => {
      setRobotHovered(false);
      finishRobotGreeting("hover");
    };
    const handlePointerCancel = () => {
      setRobotHovered(false);
      finishRobotGreeting("hover");
    };

    target.addEventListener("pointerenter", handlePointerEnter);
    target.addEventListener("pointerleave", handlePointerLeave);
    target.addEventListener("pointercancel", handlePointerCancel);

    return () => {
      target.removeEventListener("pointerenter", handlePointerEnter);
      target.removeEventListener("pointerleave", handlePointerLeave);
      target.removeEventListener("pointercancel", handlePointerCancel);
    };
  }, [finishRobotGreeting, startRobotGreeting]);

  // Automatic greeting: first after 5 seconds, then every 15 seconds.
  // Keep the remaining delay while chat is open or the browser page is hidden.
  useEffect(() => {
    if (open || !pageVisible) return;

    let disposed = false;
    let timer: number | null = null;
    const scheduleNext = (delay: number) => {
      const safeDelay = Math.max(0, delay);
      autoGreetingDeadlineRef.current = Date.now() + safeDelay;
      autoGreetingRemainingRef.current = safeDelay;
      timer = window.setTimeout(() => {
        if (disposed) return;
        scheduleNext(15_000);
        startRobotGreeting("automatic");
      }, safeDelay);
    };

    scheduleNext(autoGreetingRemainingRef.current ?? 5_000);
    return () => {
      disposed = true;
      if (timer !== null) window.clearTimeout(timer);
      if (autoGreetingDeadlineRef.current !== null) {
        autoGreetingRemainingRef.current = Math.max(0, autoGreetingDeadlineRef.current - Date.now());
      }
      autoGreetingDeadlineRef.current = null;
    };
  }, [open, pageVisible, startRobotGreeting]);

  // Hover repeats every 6 seconds while the pointer remains over the robot.
  // The first hover greeting is triggered by pointerenter above.
  useEffect(() => {
    if (!robotHovered || open || !pageVisible) return;
    const timer = window.setInterval(() => startRobotGreeting("hover"), 6_000);
    return () => window.clearInterval(timer);
  }, [robotHovered, open, pageVisible, startRobotGreeting]);

  useEffect(() => {
    const updateVisibility = () => {
      const visible = !document.hidden;
      setPageVisible(visible);
      if (!visible) {
        finishRobotGreeting();
        setRobotHovered(false);
      }
    };
    const handlePageHide = () => {
      setPageVisible(false);
      finishRobotGreeting();
      setRobotHovered(false);
    };
    const handlePageShow = () => updateVisibility();

    document.addEventListener("visibilitychange", updateVisibility);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      document.removeEventListener("visibilitychange", updateVisibility);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [finishRobotGreeting]);

  useEffect(() => {
    if (open || !panelMounted) return;
    const timer = window.setTimeout(() => setPanelMounted(false), 190);
    return () => window.clearTimeout(timer);
  }, [open, panelMounted]);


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
    clearRobotGreetingTimers();
    generationRef.current += 1;
    abortRef.current?.abort();
  }, [clearRobotGreetingTimers]);

  async function sendToAI(pending: PendingRequest) {
    const generation = ++generationRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 7 * 60_000);
    const assistantMessageId = idRef.current++;
    setFailedRequest(null);
    setSending(true);
    setMessages((current) => [...current, {
      id: assistantMessageId, role: "assistant", text: "", source: "ai", streaming: true,
    }]);

    try {
      const result = await askOwnedTutor(
        pending.request,
        {
          code: pending.localCode,
          output: pending.localOutput,
          status: pending.localStatus,
          workspace: pending.workspace,
        },
        setModelStatus,
        controller.signal,
      );
      if (generation !== generationRef.current) return;
      setAiAvailable(result.source === "ai");
      setModelStatus("CODEVISUAL Owned AI ready · running locally in this browser");
      setMessages((current) => current.map((message) => message.id === assistantMessageId
        ? { ...message, text: result.reply, source: result.source, streaming: false }
        : message));
    } catch (error) {
      if (generation !== generationRef.current || (controller.signal.aborted && !timedOut)) return;
      setMessages((current) => current.filter((message) => message.id !== assistantMessageId));
      setAiAvailable(false);
      const message = timedOut
        ? "The CODEVISUAL tutor request timed out. Your question is preserved; please retry or use local CODEVISUAL Owned AI."
        : error instanceof Error ? error.message : "The CODEVISUAL tutor could not complete this request.";
      const errorMessageId = idRef.current++;
      setFailedRequest({ ...pending, errorMessageId });
      setMessages((current) => [...current, {
        id: errorMessageId,
        role: "assistant",
        source: "error",
        text: `${message}\n\nYour question is preserved. You can retry or use CODEVISUAL local code analysis.`,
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
      const { getOwnedCodeAnalysisReply } = await import("./AITutorLogic");
      const answer = getOwnedCodeAnalysisReply(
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
        text: `**Local CODEVISUAL Owned AI fallback (rule-based; not a generative AI response)**\n\n${answer}`,
      }]);
    } catch {
      if (generation !== generationRef.current) return;
      setMessages((current) => [...current, {
        id: idRef.current++, role: "assistant", source: "error",
        text: "The local CODEVISUAL Owned AI fallback could not load. Please retry the AI request when the service is available.",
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
  const statusText = modelStatus;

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
            <button type="button" onClick={() => { setOpen(false); }} aria-label="Minimize AI Tutor"><Minus size={17} /></button>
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
                {message.source === "local" && <span className="cv-global-ai-source-label"><Laptop size={11} /> CODEVISUAL local analysis</span>}
                {message.source === "ai" && message.id !== 1 && <span className="cv-global-ai-source-label"><Sparkles size={11} /> CODEVISUAL Owned AI</span>}
                <div className="cv-global-ai-message-bubble">
                  {message.streaming && !message.text ? <p className="cv-global-ai-typing"><i /><i /><i /></p> : <Suspense fallback={<p>{message.text}</p>}><TutorMessage text={message.text} /></Suspense>}
                </div>
                {message.id === failedRequest?.errorMessageId && <div className="cv-global-ai-recovery-actions">
                  <button type="button" onClick={retryFailedRequest} disabled={sending}><RefreshCw size={12} /> Retry AI</button>
                  <button type="button" onClick={() => { void runLocalFallback(); }} disabled={sending}><Laptop size={12} /> Use CODEVISUAL analysis</button>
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
          <div className="cv-global-ai-disclaimer">CODEVISUAL Owned AI runs locally in this browser. No third-party model files are downloaded and no remote AI inference server is contacted. {isStudio ? "Studio code and output are included only when you enable sharing." : "Studio code and output are shared only when you explicitly enable sharing."}</div>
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
      )}
      <RobotCompanion phase={robotPhase} chatOpen={open} onActivate={activateRobot} buttonRef={robotButtonRef} />
    </div>
  );
}

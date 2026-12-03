import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, X, Minus, Maximize2, Minimize2, Send, Sparkles, BookOpen, RotateCcw } from "lucide-react";

const AITutor = lazy(() => import("./AITutor"));

type Message = { id: number; role: "assistant" | "user"; text: string };
type Props = { code: string; output: string; status: string; activePage: string };

const pageLabels: Record<string, string> = {
  home: "Home dashboard", studio: "Python Code Studio", academy: "Python Academy",
  advanced: "Advanced Python", learning: "Learning Center", challenges: "Coding Challenges",
  interview: "Interview Preparation", tutor: "AI Tutor", algorithms: "Algorithm Visualizer", structures: "Data Structures",
  playground: "Algorithm Playground", projects: "Project Builder", portfolio: "Portfolio",
  database: "Database Studio", web: "Web Development", debugging: "Debugging Center",
  review: "Code Review", history: "Execution History", courses: "Course Management",
  students: "Student Dashboard", progress: "Account Progress", settings: "Settings", release: "Release Center"
};

export default function GlobalAITutor({ code, output, status, activePage }: Props) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [fullTutor, setFullTutor] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<Message[]>([{
    id: 1, role: "assistant",
    text: "Hi! I'm CodeBot, your CODEVISUAL local tutor. I can explain Python concepts, inspect your current Studio code, point out common mistakes, and guide you through your workspace. Your questions are processed locally in this browser."
  }]);
  const idRef = useRef(2);
  const listRef = useRef<HTMLDivElement | null>(null);
  const replyTimerRef = useRef<number | null>(null);
  const replyGenerationRef = useRef(0);

  useEffect(() => {
    const openAssistant = () => { setOpen(true); setFullTutor(false); };
    window.addEventListener("codevisual:open-ai-tutor", openAssistant);
    return () => window.removeEventListener("codevisual:open-ai-tutor", openAssistant);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); setExpanded(false); setFullTutor(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, sending, fullTutor]);

  useEffect(() => () => {
    replyGenerationRef.current += 1;
    if (replyTimerRef.current !== null) window.clearTimeout(replyTimerRef.current);
  }, []);

  function sendMessage(event?: FormEvent) {
    event?.preventDefault();
    const question = draft.trim();
    if (!question || sending) return;

    const userMessage: Message = { id: idRef.current++, role: "user", text: question };
    setMessages((current) => [...current, userMessage]);
    setDraft("");
    setFullTutor(false);
    setSending(true);

    const tutorCode = activePage === "studio" ? code : "";
    const tutorOutput = activePage === "studio" ? output : "";
    const tutorStatus = activePage === "studio" ? status : "Not running in this workspace";
    const page = pageLabels[activePage] || "CODEVISUAL";

    const replyGeneration = ++replyGenerationRef.current;
    replyTimerRef.current = window.setTimeout(() => {
      // Keep the tutor's rule engine out of the initial application bundle.
      // It is downloaded once, only when a user sends the first question.
      void import("./AITutorLogic")
        .then(({ getLocalTutorReply }) => {
          if (replyGeneration !== replyGenerationRef.current) return;
          const answer = getLocalTutorReply(tutorCode, question, tutorOutput, tutorStatus, page);
          setMessages((current) => [...current, { id: idRef.current++, role: "assistant", text: answer }]);
        })
        .catch(() => {
          if (replyGeneration !== replyGenerationRef.current) return;
          setMessages((current) => [...current, {
            id: idRef.current++,
            role: "assistant",
            text: "The local tutor could not load. Please try again."
          }]);
        })
        .finally(() => {
          if (replyGeneration === replyGenerationRef.current) {
            setSending(false);
            replyTimerRef.current = null;
          }
        });
    }, 90);
  }

  function clearChat() {
    replyGenerationRef.current += 1;
    if (replyTimerRef.current !== null) window.clearTimeout(replyTimerRef.current);
    replyTimerRef.current = null;
    setSending(false);
    setMessages([{ id: idRef.current++, role: "assistant", text: "Chat cleared. I'm ready to help with Python, programming concepts, or your current workspace." }]);
  }

  return (
    <div className="cv-global-ai-root">
      {open && <section className={`cv-global-ai-panel${expanded ? " is-expanded" : ""}`} role="dialog" aria-label="CODEVISUAL AI Tutor">
        <header className="cv-global-ai-header">
          <div className="cv-global-ai-avatar"><Bot size={23} /></div>
          <div className="cv-global-ai-heading">
            <strong>CodeBot <span>AI Tutor</span></strong>
            <small><i /> Local tutor ready · Works offline</small>
          </div>
          <div className="cv-global-ai-header-actions">
            <button type="button" onClick={() => setExpanded((v) => !v)} aria-label={expanded ? "Restore chat size" : "Expand chat"}>{expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
            <button type="button" onClick={() => setOpen(false)} aria-label="Minimize AI Tutor"><Minus size={17} /></button>
            <button type="button" onClick={() => { setOpen(false); setFullTutor(false); }} aria-label="Close AI Tutor"><X size={17} /></button>
          </div>
        </header>
        <div className="cv-global-ai-toolbar">
          <button type="button" className={!fullTutor ? "active" : ""} onClick={() => setFullTutor(false)}><Sparkles size={14} /> Chat</button>
          <button type="button" className={fullTutor ? "active" : ""} onClick={() => setFullTutor(true)}><BookOpen size={14} /> Tutor tools</button>
          {!fullTutor && <button type="button" className="cv-global-ai-clear" onClick={clearChat} title="Clear conversation"><RotateCcw size={13} /></button>}
        </div>
        {fullTutor ? <div className="cv-global-ai-full-tutor">
          <Suspense fallback={<div className="workspace-loading" role="status">Loading tutor tools...</div>}>
            <AITutor code={code} />
          </Suspense>
        </div> : <>
          <div className="cv-global-ai-context">
            <span className="cv-global-ai-context-dot" />
            <span>{activePage === "studio" ? "Current Python code and latest execution details are available" : `Current workspace: ${pageLabels[activePage] || "CODEVISUAL"}`}</span>
          </div>
          <div className="cv-global-ai-messages cv-global-ai-has-robot-bg" ref={listRef} aria-live="polite">
            {messages.map((message) => <div key={message.id} className={`cv-global-ai-message ${message.role}`}>
              {message.role === "assistant" && <span className="cv-global-ai-message-avatar"><Bot size={15} /></span>}
              <p>{message.text}</p>
            </div>)}
            {sending && <div className="cv-global-ai-message assistant"><span className="cv-global-ai-message-avatar"><Bot size={15} /></span><p className="cv-global-ai-typing"><i /><i /><i /></p></div>}
          </div>
          <form className="cv-global-ai-composer" onSubmit={sendMessage}>
            <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask your programming tutor..." aria-label="Message AI Tutor" maxLength={3000} />
            <button type="submit" disabled={!draft.trim() || sending} aria-label="Send message"><Send size={17} /></button>
          </form>
          <div className="cv-global-ai-disclaimer">Local rule-based tutor · No OpenAI API, API key, or internet connection required.</div>
        </>}
      </section>}
      <button type="button" className={`cv-global-ai-launcher${open ? " is-open" : ""}`} onClick={() => setOpen((v) => !v)} aria-label={open ? "Hide AI Tutor" : "Ask AI Tutor"} aria-expanded={open}>
        <span className="cv-global-ai-launcher-icon"><Bot size={22} /></span><span>Ask AI Tutor</span><i className="cv-global-ai-launcher-dot" />
      </button>
    </div>
  );
}


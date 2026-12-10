import { useEffect, useRef, useState } from "react";
import { RefreshCw, RotateCcw, ShieldCheck, Sparkles, Laptop } from "lucide-react";
import { analyze, concepts, type Mode } from "./AITutorLogic";
import { askOwnedTutor, type TutorChatMessage, type TutorLevel, type TutorRequest } from "./ownedTutorEngine";
import TutorMessage from "./TutorMessage";
import OwnedKnowledgeStudio from "./OwnedKnowledgeStudio";

type Props = { code?: string };
type PendingTutorRequest = {
  request: TutorRequest;
  code: string;
  mode: Mode;
  question: string;
};
type ConversationItem = TutorChatMessage & { id: number; source?: "ai" | "local" | "error"; streaming?: boolean };

export default function AITutor({ code: initialCode = "" }: Props) {
  const initialOwnedTutorReady = true;
  const [code, setCode] = useState(initialCode);
  const [mode, setMode] = useState<Mode>("Explain Code");
  const [question, setQuestion] = useState("");
  const [selectedConcept, setSelectedConcept] = useState(0);
  const [conversation, setConversation] = useState<ConversationItem[]>([]);
  const [level, setLevel] = useState<TutorLevel>("beginner");
  const [shareCode, setShareCode] = useState(false);
  const [sending, setSending] = useState(false);
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(initialOwnedTutorReady);
  const [modelStatus, setModelStatus] = useState("CODEVISUAL Owned AI is ready. It runs entirely in this browser.");
  const [error, setError] = useState("");
  const [failedRequest, setFailedRequest] = useState<PendingTutorRequest | null>(null);
  const [localAnswer, setLocalAnswer] = useState("");
  const [showKnowledgeStudio, setShowKnowledgeStudio] = useState(false);
  const idRef = useRef(1);
  const generationRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);


  useEffect(() => () => {
    generationRef.current += 1;
    abortRef.current?.abort();
  }, []);

  function resetTutor() {
    generationRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
    setCode(initialCode);
    setMode("Explain Code");
    setQuestion("");
    setSelectedConcept(0);
    setConversation([]);
    setShareCode(false);
    setError("");
    setFailedRequest(null);
    setLocalAnswer("");
    idRef.current = 1;
  }

  function buildQuestion(): string {
    const typedQuestion = question.trim();
    if (mode === "Ask About My Program") return typedQuestion;
    if (typedQuestion) return `${mode}: ${typedQuestion}`;
    if (mode === "Explain Code") return "Explain the Python code I have provided. Describe its purpose and walk through the important parts in execution order.";
    if (mode === "Find Errors") return "Review the Python code I have provided for syntax, runtime, and logical errors. Explain confirmed issues separately from possible concerns.";
    return "Suggest practical, behavior-preserving improvements to the Python code I have provided. Explain why each change helps.";
  }

  async function sendRequest(pending: PendingTutorRequest) {
    const generation = ++generationRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 7 * 60_000);
    const assistantMessageId = idRef.current++;
    setSending(true);
    setError("");
    setFailedRequest(null);
    setLocalAnswer("");
    setConversation((current) => [...current, {
      id: assistantMessageId, role: "assistant", text: "", source: "ai", streaming: true,
    }]);
    try {
      const result = await askOwnedTutor(
        pending.request,
        {
          code: pending.code,
          output: "",
          status: "AI Python Tutor workspace",
          workspace: "AI Python Tutor",
        },
        setModelStatus,
        controller.signal,
      );
      if (generation !== generationRef.current) return;
      setAiAvailable(result.source === "ai");
      setModelStatus("CODEVISUAL Owned AI ready · running locally in this browser");
      setConversation((current) => current.map((item) => item.id === assistantMessageId
        ? { ...item, text: result.reply, source: result.source, streaming: false }
        : item));
    } catch (requestError) {
      if (generation !== generationRef.current || (controller.signal.aborted && !timedOut)) return;
      setConversation((current) => current.filter((item) => item.id !== assistantMessageId));
      const message = timedOut
        ? "The CODEVISUAL tutor request timed out. Please retry, or use local analysis."
        : requestError instanceof Error ? requestError.message : "The on-device tutor could not complete this request.";
      setError(message);
      setFailedRequest(pending);
      setAiAvailable(false);
      setConversation((current) => [...current, {
        id: idRef.current++,
        role: "assistant",
        source: "error",
        text: "The CODEVISUAL Owned AI request did not complete. The question is preserved below so you can retry or use local analysis.",
      }]);
    } finally {
      window.clearTimeout(timeout);
      if (generation === generationRef.current) {
        setSending(false);
        abortRef.current = null;
      }
    }
  }


  function runTutor() {
    if (sending) return;
    const prompt = buildQuestion();
    if (!prompt) {
      setError("Enter a question about your program before sending.");
      return;
    }

    const contextMessages = conversation.filter((item) => item.source !== "error").slice(-80);
    const history = contextMessages.map(({ role, text }, index, items) => ({
      role,
      text: text.slice(0, index < Math.max(0, items.length - 12) ? 180 : 2_500),
    }));
    const request: TutorRequest = {
      message: prompt,
      history,
      level,
      includeCode: shareCode,
      context: {
        page: "AI Python Tutor",
        ...(shareCode ? { code: code.slice(0, 12_000) } : {}),
      },
    };
    const pending: PendingTutorRequest = { request, code, mode, question };
    const userItem: ConversationItem = { id: idRef.current++, role: "user", text: prompt };
    setConversation((current) => [...current, userItem]);
    setQuestion("");
    void sendRequest(pending);
  }

  function runLocalAnalysis() {
    setLocalAnswer(analyze(code, mode, question));
    setError("");
  }

  function retryAI() {
    if (!failedRequest || sending) return;
    void sendRequest(failedRequest);
  }

  function useLocalFallback() {
    if (!failedRequest) return;
    setLocalAnswer(analyze(failedRequest.code, failedRequest.mode, failedRequest.question));
    setError("");
    setFailedRequest(null);
  }

  const statusText = aiAvailable === true ? "CODEVISUAL OWN AI READY" : aiAvailable === false ? "CODEVISUAL LOCAL ENGINE" : "CODEVISUAL OWN AI READY";

  return (
    <div className="cv50-workspace">
      <div className="cv50-heading">
        <div>
          <span className="cv50-eyebrow">LEARNING ASSISTANT</span>
          <h1>AI Python Tutor</h1>
          <p>Ask natural-language questions, explore Python concepts, and learn with context-aware explanations.</p>
          <p className="cv50-tutor-privacy" role="status">{modelStatus}</p>
          <button className="cv50-secondary" onClick={resetTutor} type="button"><RotateCcw size={13} /> Reset Tutor</button>
          <button className="cv50-secondary" onClick={() => setShowKnowledgeStudio(true)} type="button">Manage Knowledge</button>
          {showKnowledgeStudio && <OwnedKnowledgeStudio onClose={() => setShowKnowledgeStudio(false)} />}
        </div>
        <span className="cv50-tag">{statusText}</span>
      </div>

      {/* CODEVISUAL_AI_TUTOR_ROBOT */}
      <section className="cv50-robot-card">
        <div className="cv50-robot-art cv50-robot-approved-art">
          <img src="/codevisual-tutor-card.webp" alt="CODEVISUAL AI Tutor robot" loading="eager" decoding="async" />
        </div>
        <div className="cv50-robot-message">
          <span className="cv50-robot-status"><span></span> PYTHON LEARNING ASSISTANT</span>
          <h2>Let's solve it together.</h2>
          <p>Ask follow-up questions, request simpler explanations, or explore the technical details behind Python behavior.</p>
          <div className="cv50-robot-chips"><span>Understand</span><span>Debug</span><span>Build</span></div>
        </div>
      </section>

      <div className="cv50-grid">
        <section className="cv50-panel">
          <h2>Your Python Code</h2>
          <textarea
            className="cv50-editor"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder={"def greet(name):\n    print('Hello', name)\n\ngreet('Alex')"}
            spellCheck={false}
          />
          <label className="cv50-label" htmlFor="cv50-tutor-mode">Choose tutor mode</label>
          <select id="cv50-tutor-mode" value={mode} onChange={(event) => setMode(event.target.value as Mode)} className="cv50-select">
            <option>Explain Code</option>
            <option>Find Errors</option>
            <option>Suggest Fixes</option>
            <option>Ask About My Program</option>
          </select>
          <input
            className="cv50-input"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder={mode === "Ask About My Program" ? "What does this function do?" : "Optional: focus on a specific question or line..."}
            maxLength={4000}
          />
          <label className="cv50-label" htmlFor="cv50-tutor-level">Explanation level</label>
          <select id="cv50-tutor-level" value={level} onChange={(event) => setLevel(event.target.value as TutorLevel)} className="cv50-select">
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced / technical</option>
          </select>
          <label className="cv50-tutor-consent">
            <input type="checkbox" checked={shareCode} onChange={(event) => setShareCode(event.target.checked)} />
            <span><ShieldCheck size={14} /> Allow CODEVISUAL to inspect the current editor code.</span>
          </label>
          <p className="cv50-tutor-privacy">Your question and chat history stay in this browser. Editor code is included only when you enable the option above. CODEVISUAL uses its own bundled knowledge and local teaching engine; no model weights are downloaded and no AI server is contacted.</p>
          <div className="cv50-tutor-actions">
            <button className="cv50-primary" onClick={runTutor} type="button" disabled={sending}><Sparkles size={14} /> {sending ? "Thinking..." : "Ask AI Tutor"}</button>
            <button className="cv50-secondary" onClick={runLocalAnalysis} type="button" disabled={sending}><Laptop size={14} /> Analyze locally</button>
          </div>
          {error && <div className="cv-tutor-error-box" role="alert">
            <p>{error}</p>
            {failedRequest && <div className="cv-tutor-recovery-actions">
              <button type="button" onClick={retryAI} disabled={sending}><RefreshCw size={13} /> Retry AI</button>
              <button type="button" onClick={useLocalFallback}><Laptop size={13} /> Use local analysis</button>
            </div>}
          </div>}
          {localAnswer && <div className="cv50-answer"><strong>CODEVISUAL local code analysis</strong><TutorMessage text={localAnswer} /></div>}
        </section>

        <section className="cv50-panel">
          <h2>Python Concept Library</h2>
          <div className="cv50-concept-list">
            {concepts.map((concept, index) => (
              <button key={concept.title} type="button" className={selectedConcept === index ? "cv50-concept active" : "cv50-concept"} onClick={() => setSelectedConcept(index)}>
                {concept.title}
              </button>
            ))}
          </div>
          <div className="cv50-concept-detail">
            <h3>{concepts[selectedConcept].title}</h3>
            <p>{concepts[selectedConcept].description}</p>
            <pre>{concepts[selectedConcept].example}</pre>
            <button className="cv50-secondary" type="button" onClick={() => { setCode(concepts[selectedConcept].example); setMode("Explain Code"); setQuestion("Explain this example and its output."); setLocalAnswer(""); }}>
              Load example into tutor
            </button>
          </div>
        </section>
      </div>

      <section className="cv50-panel cv50-tutor-conversation">
        <div className="cv50-tutor-conversation-heading">
          <div><h2>Conversation</h2><p>Follow-up questions use the recent messages in this session for context.</p></div>
          <button type="button" className="cv50-secondary" onClick={() => { generationRef.current += 1; abortRef.current?.abort(); abortRef.current = null; setSending(false); setConversation([]); setError(""); setFailedRequest(null); }} disabled={sending}><RotateCcw size={13} /> Clear conversation</button>
        </div>
        {conversation.length === 0 && <p className="cv50-tutor-empty">Your AI tutor conversation will appear here.</p>}
        <div className="cv50-tutor-conversation-list" aria-live="polite">
          {conversation.map((item) => <div key={item.id} className={`cv50-tutor-turn ${item.role}${item.source === "error" ? " is-error" : ""}`}>
            {item.role === "assistant" && <span className="cv50-tutor-turn-avatar"><img src="/codevisual-tutor-avatar.webp" alt="" /></span>}
            <div className="cv50-tutor-turn-content">
              {item.source === "ai" && <span className="cv50-tutor-source-label">CODEVISUAL Owned AI</span>}
              {item.source === "local" && <span className="cv50-tutor-source-label">Local CODEVISUAL Owned AI · rule-based fallback</span>}
              {item.streaming && !item.text ? <div className="cv50-tutor-thinking" role="status"><span></span><span></span><span></span> Loading or running the on-device tutor...</div> : <TutorMessage text={item.text} />}
            </div>
          </div>)}
          {sending && !conversation.some((item) => item.streaming) && <div className="cv50-tutor-thinking" role="status"><span></span><span></span><span></span> Loading or running the on-device tutor...</div>}
        </div>
      </section>
      <p className="cv50-note">AI responses come from the configured server-side model. Local analysis remains available without the AI service. Code execution still happens in CODEVISUAL's browser-based Python runtime.</p>
    </div>
  );
}

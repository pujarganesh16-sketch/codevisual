import { useState } from "react";
import { analyze, concepts, type Mode } from "./AITutorLogic";

type Props = {
  code?: string;
};

export default function AITutor({ code: initialCode = "" }: Props) {
  const [code, setCode] = useState(initialCode);
  const [mode, setMode] = useState<Mode>("Explain Code");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [selectedConcept, setSelectedConcept] = useState(0);

  const runTutor = () => setAnswer(analyze(code, mode, question));

  function resetTutor() {
    setCode(initialCode);
    setMode("Explain Code");
    setQuestion("");
    setAnswer("");
    setSelectedConcept(0);
  }

  return (
    <div className="cv50-workspace">
      <div className="cv50-heading">
        <div>
          <span className="cv50-eyebrow">LEARNING ASSISTANT</span>
          <h1>AI Python Tutor</h1>
          <p>Explore Python concepts, inspect code, and get guided explanations.</p>
          <button className="cv50-secondary" onClick={resetTutor}>Reset Tutor</button>
        </div>
        <span className="cv50-tag">GUIDED TUTOR</span>
      </div>

      {/* CODEVISUAL_AI_TUTOR_ROBOT */}
      <section className="cv50-robot-card">
        <div className="cv50-robot-art">
          <div className="cv50-robot-orbit cv50-orbit-one"></div>
          <div className="cv50-robot-orbit cv50-orbit-two"></div>
          <div className="cv50-robot">
            <div className="cv50-robot-antenna">
              <span></span>
            </div>
            <div className="cv50-robot-head">
              <div className="cv50-robot-ear left"></div>
              <div className="cv50-robot-ear right"></div>
              <div className="cv50-robot-face">
                <span className="cv50-robot-eye"></span>
                <span className="cv50-robot-eye"></span>
                <div className="cv50-robot-smile"></div>
              </div>
            </div>
            <div className="cv50-robot-neck"></div>
            <div className="cv50-robot-body">
              <div className="cv50-robot-core"></div>
              <div className="cv50-robot-light"></div>
            </div>
            <div className="cv50-robot-arm left"></div>
            <div className="cv50-robot-arm right"></div>
            <div className="cv50-robot-leg left"></div>
            <div className="cv50-robot-leg right"></div>
          </div>
          <div className="cv50-robot-shadow"></div>
        </div>
        <div className="cv50-robot-message">
          <span className="cv50-robot-status"><span></span> TUTOR ONLINE</span>
          <h2>Hey there, learner!</h2>
          <p>I'm CodeBot, your friendly coding companion. Let's explore Python and solve problems together!</p>
          <div className="cv50-robot-chips">
            <span>Learn</span><span>Explore</span><span>Build</span>
          </div>
        </div>
      </section>

      <div className="cv50-grid">
        <section className="cv50-panel">
          <h2>Your Python Code</h2>
          <textarea
            className="cv50-editor"
            value={code}
            onChange={event => setCode(event.target.value)}
            placeholder={"def greet(name):\n    print('Hello', name)\n\ngreet('Alex')"}
            spellCheck={false}
          />
          <label className="cv50-label">Choose tutor mode</label>
          <select value={mode} onChange={event => setMode(event.target.value as Mode)} className="cv50-select">
            <option>Explain Code</option>
            <option>Find Errors</option>
            <option>Suggest Fixes</option>
            <option>Ask About My Program</option>
          </select>
          {mode === "Ask About My Program" && (
            <input className="cv50-input" value={question} onChange={event => setQuestion(event.target.value)} placeholder="What does this function do?" />
          )}
          <button className="cv50-primary" onClick={runTutor}>Analyze My Code</button>
          {answer && <pre className="cv50-answer">{answer}</pre>}
        </section>

        <section className="cv50-panel">
          <h2>Python Concept Library</h2>
          <div className="cv50-concept-list">
            {concepts.map((concept, index) => (
              <button key={concept.title} className={selectedConcept === index ? "cv50-concept active" : "cv50-concept"} onClick={() => setSelectedConcept(index)}>
                {concept.title}
              </button>
            ))}
          </div>
          <div className="cv50-concept-detail">
            <h3>{concepts[selectedConcept].title}</h3>
            <p>{concepts[selectedConcept].description}</p>
            <pre>{concepts[selectedConcept].example}</pre>
            <button className="cv50-secondary" onClick={() => { setCode(concepts[selectedConcept].example); setMode("Explain Code"); setAnswer(""); }}>
              Load example into tutor
            </button>
          </div>
        </section>
      </div>
      <p className="cv50-note">Tutor analysis is rule-based and runs locally. It is a learning aid, not a full compiler or connected AI service.</p>
    </div>
  );
}




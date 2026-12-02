import { useEffect, useState } from "react";

type Stats = {
  xp: number;
  completed: number;
  correct: number;
  streak: number;
  lastDate: string;
};

type Question = {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
};

const STORAGE_KEY = "codevisual-stage14-progress";

const questions: Question[] = [
  {
    question: "Which function displays output in Python?",
    options: ["input()", "print()", "show()", "display()"],
    answer: 1,
    explanation: "print() displays information in the output or console."
  },
  {
    question: "Which symbol is used to assign a value to a variable?",
    options: ["==", ":", "=", "!="],
    answer: 2,
    explanation: "The equals sign (=) assigns a value to a variable."
  },
  {
    question: "What does range(3) produce in a for loop?",
    options: ["1, 2, 3", "0, 1, 2", "0, 1, 2, 3", "3, 2, 1"],
    answer: 1,
    explanation: "range(3) produces 0, 1 and 2. The ending number is not included."
  },
  {
    question: "Which keyword defines a Python function?",
    options: ["function", "define", "fun", "def"],
    answer: 3,
    explanation: "Python uses the def keyword to define a function."
  },
  {
    question: "What will print(2 + 3) display?",
    options: ["23", "2 + 3", "5", "Error"],
    answer: 2,
    explanation: "Python calculates 2 + 3 first, then print() displays 5."
  },
  {
    question: "Which data type stores True or False?",
    options: ["str", "bool", "int", "list"],
    answer: 1,
    explanation: "The bool data type stores Boolean values: True and False."
  },
  {
    question: "Which keyword starts a conditional statement?",
    options: ["if", "when", "check", "for"],
    answer: 0,
    explanation: "The if keyword checks whether a condition is true."
  },
  {
    question: "Which method adds an item to the end of a list?",
    options: ["add()", "insertEnd()", "append()", "push()"],
    answer: 2,
    explanation: "The append() method adds an item to the end of a Python list."
  },
  {
    question: "Which loop repeats while a condition is true?",
    options: ["for", "while", "repeat", "loop"],
    answer: 1,
    explanation: "A while loop continues running as long as its condition is true."
  },
  {
    question: "How do you start a comment in Python?",
    options: ["//", "/*", "#", "--"],
    answer: 2,
    explanation: "Python uses # to begin a single-line comment."
  }
];

function todayString() {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}

function yesterdayString() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}

function loadStats(): Stats {
  const fallback: Stats = {
    xp: 0,
    completed: 0,
    correct: 0,
    streak: 0,
    lastDate: ""
  };

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return fallback;

    const parsed = JSON.parse(saved);
    return {
      xp: Number(parsed.xp) || 0,
      completed: Number(parsed.completed) || 0,
      correct: Number(parsed.correct) || 0,
      streak: Number(parsed.streak) || 0,
      lastDate: typeof parsed.lastDate === "string" ? parsed.lastDate : ""
    };
  } catch {
    return fallback;
  }
}

const achievements = [
  {
    name: "First Steps",
    description: "Earn your first 10 XP points.",
    icon: "🌱",
    unlocked: (stats: Stats) => stats.xp >= 10
  },
  {
    name: "Python Explorer",
    description: "Earn 50 XP points.",
    icon: "🐍",
    unlocked: (stats: Stats) => stats.xp >= 50
  },
  {
    name: "Quiz Champion",
    description: "Complete your first quiz.",
    icon: "🏆",
    unlocked: (stats: Stats) => stats.completed >= 1
  },
  {
    name: "Knowledge Builder",
    description: "Earn 100 XP points.",
    icon: "📚",
    unlocked: (stats: Stats) => stats.xp >= 100
  },
  {
    name: "Consistency Star",
    description: "Build a 3-day learning streak.",
    icon: "🔥",
    unlocked: (stats: Stats) => stats.streak >= 3
  },
  {
    name: "Python Master",
    description: "Earn 200 XP points.",
    icon: "👑",
    unlocked: (stats: Stats) => stats.xp >= 200
  }
];

export default function LearningCenter() {
  const [stats, setStats] = useState<Stats>(loadStats);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [answered, setAnswered] = useState(false);
  const [finished, setFinished] = useState(false);
  const [sessionScore, setSessionScore] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    } catch {
      // The quiz remains usable if browser storage is unavailable.
    }
  }, [stats]);

  const current = questions[questionIndex];
  const percentage = stats.completed > 0
    ? Math.round((stats.correct / (stats.completed * questions.length)) * 100)
    : 0;

  function checkAnswer() {
    if (selected === null || answered) return;

    setAnswered(true);

    if (selected === current.answer) {
      setFeedback("Correct! Excellent work. You earned 10 XP.");
      setSessionScore(value => value + 1);

      setStats(previous => {
        const today = todayString();
        let nextStreak = previous.streak;

        if (previous.lastDate !== today) {
          nextStreak = previous.lastDate === yesterdayString()
            ? previous.streak + 1
            : 1;
        }

        return {
          ...previous,
          xp: previous.xp + 10,
          correct: previous.correct + 1,
          streak: nextStreak,
          lastDate: today
        };
      });
    } else {
      setFeedback("Not quite. " + current.explanation);
    }
  }

  function nextQuestion() {
    if (questionIndex === questions.length - 1) {
      setFinished(true);
      setStats(previous => ({
        ...previous,
        completed: previous.completed + 1
      }));
      return;
    }

    setQuestionIndex(value => value + 1);
    setSelected(null);
    setFeedback("");
    setAnswered(false);
  }

  function restartQuiz() {
    setQuestionIndex(0);
    setSelected(null);
    setFeedback("");
    setAnswered(false);
    setFinished(false);
    setSessionScore(0);
  }

  function downloadCertificate() {
    const certificate = `CODEVISUAL
CERTIFICATE OF LEARNING

This certificate recognizes the learning progress of

PYTHON LEARNER

for completing the CODEVISUAL Python Quiz.

Quiz score: ${sessionScore} out of ${questions.length}
Total XP earned: ${stats.xp}
Quizzes completed: ${stats.completed}

Keep learning. Keep building. Keep coding.

CODEVISUAL - Interactive Code Learning
`;

    const blob = new Blob([certificate], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "CODEVISUAL-Learning-Certificate.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="learning-center">
      <div className="learning-center-header">
        <div>
          <span className="learning-center-eyebrow">STAGE 14 • YOUR PROGRESS</span>
          <h2>Learning & Achievement Center</h2>
          <p>Practice Python, earn XP and celebrate your progress.</p>
        </div>
        <span className="learning-center-status">● PROGRESS SAVED</span>
      </div>

      <div className="learning-stats-grid">
        <div className="learning-stat-card">
          <span>⭐</span>
          <strong>{stats.xp}</strong>
          <small>TOTAL XP</small>
        </div>
        <div className="learning-stat-card">
          <span>🏆</span>
          <strong>{stats.completed}</strong>
          <small>QUIZZES COMPLETED</small>
        </div>
        <div className="learning-stat-card">
          <span>🔥</span>
          <strong>{stats.streak}</strong>
          <small>DAY STREAK</small>
        </div>
        <div className="learning-stat-card">
          <span>🎯</span>
          <strong>{percentage}%</strong>
          <small>ANSWER ACCURACY</small>
        </div>
      </div>

      <div className="learning-quiz-card">
        <div className="learning-quiz-heading">
          <div>
            <span className="learning-center-eyebrow">PYTHON KNOWLEDGE CHECK</span>
            <h3>Interactive Python Quiz</h3>
          </div>
          {!finished && (
            <span className="learning-question-count">
              {questionIndex + 1} / {questions.length}
            </span>
          )}
        </div>

        {!finished ? (
          <>
            <div className="learning-progress-track">
              <div
                className="learning-progress-fill"
                style={{ width: `${((questionIndex + 1) / questions.length) * 100}%` }}
              />
            </div>

            <h3 className="learning-question">{current.question}</h3>

            <div className="learning-options">
              {current.options.map((option, index) => (
                <button
                  key={option}
                  type="button"
                  disabled={answered}
                  className={[
                    "learning-option",
                    selected === index ? "selected" : "",
                    answered && index === current.answer ? "correct" : "",
                    answered && selected === index && index !== current.answer ? "incorrect" : ""
                  ].join(" ")}
                  onClick={() => setSelected(index)}
                >
                  <span>{String.fromCharCode(65 + index)}</span>
                  {option}
                </button>
              ))}
            </div>

            {feedback && (
              <div className={answered && selected === current.answer
                ? "learning-feedback correct"
                : "learning-feedback incorrect"}>
                {feedback}
              </div>
            )}

            {!answered ? (
              <button
                type="button"
                className="learning-primary-button"
                disabled={selected === null}
                onClick={checkAnswer}
              >
                Check Answer
              </button>
            ) : (
              <button
                type="button"
                className="learning-primary-button"
                onClick={nextQuestion}
              >
                {questionIndex === questions.length - 1 ? "Finish Quiz" : "Next Question"}
              </button>
            )}
          </>
        ) : (
          <div className="learning-quiz-finished">
            <div className="learning-finished-icon">🎉</div>
            <h3>Quiz Completed!</h3>
            <p>You answered {sessionScore} out of {questions.length} questions correctly.</p>
            <p>You earned {sessionScore * 10} XP in this quiz.</p>
            <button type="button" className="learning-primary-button" onClick={restartQuiz}>
              Try Again
            </button>
            <button type="button" className="learning-secondary-button" onClick={downloadCertificate}>
              Download Learning Certificate
            </button>
          </div>
        )}
      </div>

      <div className="learning-achievements">
        <div className="learning-section-heading">
          <div>
            <span className="learning-center-eyebrow">REWARDS & MILESTONES</span>
            <h3>Your Achievements</h3>
          </div>
          <span>{achievements.filter(item => item.unlocked(stats)).length} / {achievements.length} unlocked</span>
        </div>

        <div className="learning-achievement-grid">
          {achievements.map(item => {
            const unlocked = item.unlocked(stats);
            return (
              <div
                key={item.name}
                className={unlocked ? "learning-achievement unlocked" : "learning-achievement locked"}
              >
                <span className="learning-achievement-icon">
                  {unlocked ? item.icon : "🔒"}
                </span>
                <strong>{item.name}</strong>
                <small>{item.description}</small>
                <span className="learning-achievement-state">
                  {unlocked ? "UNLOCKED" : "LOCKED"}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="learning-center-footer">
        <span>Progress is saved in this browser on this device.</span>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Reset all Stage 14 XP, quiz results and achievements?")) {
              const fresh: Stats = {
                xp: 0,
                completed: 0,
                correct: 0,
                streak: 0,
                lastDate: ""
              };
              setStats(fresh);
              restartQuiz();
            }
          }}
        >
          Reset Progress
        </button>
      </div>
    </section>
  );
}
import { useEffect, useState } from "react";
import {
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  RotateCcw,
  Trophy,
  Code2,
  Lightbulb,
  Target
} from "lucide-react";

type Question = {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
  topic: string;
};

const questions: Question[] = [
  {
    topic: "Python Basics",
    question: "Which keyword is used to define a function in Python?",
    options: ["function", "define", "def", "fun"],
    answer: 2,
    explanation: "Python uses the def keyword to define a function."
  },
  {
    topic: "Data Types",
    question: "Which Python data type is immutable?",
    options: ["List", "Dictionary", "Set", "Tuple"],
    answer: 3,
    explanation: "Tuples cannot be modified after creation, so they are immutable."
  },
  {
    topic: "Lists",
    question: "What does [1, 2, 3].append(4) do?",
    options: [
      "Removes 4",
      "Adds 4 to the end",
      "Sorts the list",
      "Creates a new tuple"
    ],
    answer: 1,
    explanation: "append() adds one item to the end of an existing list."
  },
  {
    topic: "Loops",
    question: "Which statement immediately exits a loop?",
    options: ["continue", "pass", "break", "return"],
    answer: 2,
    explanation: "break immediately terminates the nearest enclosing loop."
  },
  {
    topic: "Dictionaries",
    question: "How do you access the value for key 'name' in person?",
    options: [
      "person.name",
      "person['name']",
      "person(name)",
      "person->name"
    ],
    answer: 1,
    explanation: "Dictionary values are accessed using their keys in square brackets."
  },
  {
    topic: "Functions",
    question: "What does a function return if it has no return statement?",
    options: ["0", "False", "None", "An error"],
    answer: 2,
    explanation: "A Python function returns None when no return value is specified."
  },
  {
    topic: "OOP",
    question: "Which method initializes a new class instance?",
    options: ["__start__", "__init__", "__newclass__", "__main__"],
    answer: 1,
    explanation: "__init__ initializes an instance after it has been created."
  },
  {
    topic: "Exceptions",
    question: "Which block handles an exception?",
    options: ["catch", "except", "error", "handle"],
    answer: 1,
    explanation: "Python uses except after try to handle matching exceptions."
  },
  {
    topic: "Comprehensions",
    question: "What does [x * 2 for x in range(3)] produce?",
    options: ["[0, 2, 4]", "[2, 4, 6]", "[0, 1, 2]", "[1, 2, 3]"],
    answer: 0,
    explanation: "range(3) produces 0, 1, 2. Each value is multiplied by 2."
  },
  {
    topic: "Advanced Basics",
    question: "What is the purpose of a Python decorator?",
    options: [
      "To delete a function",
      "To modify or extend a function's behavior",
      "To create a loop",
      "To convert Python into HTML"
    ],
    answer: 1,
    explanation: "A decorator wraps a function to add or modify behavior without directly changing its original code."
  }
];

const interviewQuestions = [
  {
    title: "What is Python?",
    answer: "Python is a high-level, general-purpose programming language known for readable syntax and a large ecosystem of libraries."
  },
  {
    title: "What is the difference between a list and a tuple?",
    answer: "Lists are mutable, meaning their contents can change. Tuples are immutable after creation."
  },
  {
    title: "What is a dictionary?",
    answer: "A dictionary stores key-value pairs. Keys are used to look up their associated values."
  },
  {
    title: "What is object-oriented programming?",
    answer: "OOP organizes code around objects created from classes. It commonly uses encapsulation, inheritance, and polymorphism."
  },
  {
    title: "What is exception handling?",
    answer: "Exception handling manages runtime errors using try, except, else, and finally blocks."
  },
  {
    title: "What is a Python module?",
    answer: "A module is a Python file containing reusable code such as functions, classes, and variables. It can be imported into another file."
  }
];

const codingChallenges = [
  {
    level: "BEGINNER",
    title: "Reverse a String",
    task: "Write a function reverse_text(text) that returns the input string in reverse order.",
    example: "reverse_text('python') should return 'nohtyp'.",
    hint: "Try Python's slicing syntax with a step of -1.",
    solution: "def reverse_text(text):\n    return text[::-1]"
  },
  {
    level: "BEGINNER",
    title: "Find the Largest Number",
    task: "Write a function largest_number(numbers) that returns the largest number in a list.",
    example: "largest_number([4, 9, 2, 7]) should return 9.",
    hint: "You can compare values in a loop or use a built-in function.",
    solution: "def largest_number(numbers):\n    return max(numbers)"
  },
  {
    level: "INTERMEDIATE",
    title: "Count Vowels",
    task: "Write a function count_vowels(text) that counts a, e, i, o, and u regardless of case.",
    example: "count_vowels('Education') should return 5.",
    hint: "Convert the text to lowercase and check each character against a collection of vowels.",
    solution: "def count_vowels(text):\n    vowels = 'aeiou'\n    return sum(1 for char in text.lower() if char in vowels)"
  },
  {
    level: "INTERMEDIATE",
    title: "Remove Duplicates",
    task: "Write a function unique_items(items) that returns a list without duplicate values, preserving their original order.",
    example: "unique_items([1, 2, 1, 3, 2]) should return [1, 2, 3].",
    hint: "Build a new list and only add values you have not seen before.",
    solution: "def unique_items(items):\n    result = []\n    for item in items:\n        if item not in result:\n            result.append(item)\n    return result"
  }
];

export default function InterviewPrep() {
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [finished, setFinished] = useState(false);
  const [bestScore, setBestScore] = useState(() => {
    return Number(localStorage.getItem("codevisual-stage20-best") || 0);
  });
  const [openAnswers, setOpenAnswers] = useState<number[]>([]);
  const [openHints, setOpenHints] = useState<number[]>([]);
  const [openSolutions, setOpenSolutions] = useState<number[]>([]);

  const score = questions.reduce(
    (total, question, index) =>
      total + (answers[index] === question.answer ? 1 : 0),
    0
  );

  const readiness = Math.round((bestScore / questions.length) * 100);

  useEffect(() => {
    localStorage.setItem("codevisual-stage20-best", String(bestScore));
  }, [bestScore]);

  function chooseAnswer(optionIndex: number) {
    if (finished) return;
    setAnswers(previous => ({
      ...previous,
      [current]: optionIndex
    }));
  }

  function finishQuiz() {
    if (Object.keys(answers).length !== questions.length) return;
    setFinished(true);
    setBestScore(previous => Math.max(previous, score));
  }

  function restartQuiz() {
    setCurrent(0);
    setAnswers({});
    setFinished(false);
  }

  function toggleItem(
    index: number,
    values: number[],
    setter: (next: number[]) => void
  ) {
    setter(
      values.includes(index)
        ? values.filter(value => value !== index)
        : [...values, index]
    );
  }

  return (
    <section className="interview-stage">
      <div className="interview-hero">
        <div>
          <span className="interview-eyebrow">CAREER DEVELOPMENT CENTER</span>
          <h2><BrainCircuit size={27} /> Python Interview Preparation</h2>
          <p>Practice Python concepts, prepare for technical interviews, and measure your readiness.</p>
        </div>
        <div className="interview-hero-icon">
          <Target size={42} />
        </div>
      </div>

      <div className="interview-stats">
        <div className="interview-stat">
          <BrainCircuit size={21} />
          <strong>{questions.length}</strong>
          <span>Assessment Questions</span>
        </div>
        <div className="interview-stat">
          <Trophy size={21} />
          <strong>{bestScore}/{questions.length}</strong>
          <span>Best Quiz Score</span>
        </div>
        <div className="interview-stat">
          <Target size={21} />
          <strong>{readiness}%</strong>
          <span>Readiness Score</span>
        </div>
      </div>

      <div className="interview-section-title">
        <div>
          <h3><CheckCircle2 size={20} /> Python Knowledge Assessment</h3>
          <p>Answer all ten questions to see your result and explanations.</p>
        </div>
        <span>{Object.keys(answers).length}/{questions.length} ANSWERED</span>
      </div>

      <div className="interview-quiz">
        {!finished ? (
          <>
            <div className="interview-progress-track">
              <div
                className="interview-progress-fill"
                style={{ width: `${((current + 1) / questions.length) * 100}%` }}
              />
            </div>

            <div className="interview-question-meta">
              <span>QUESTION {current + 1} OF {questions.length}</span>
              <span>{questions[current].topic}</span>
            </div>

            <h3 className="interview-question">
              {questions[current].question}
            </h3>

            <div className="interview-options">
              {questions[current].options.map((option, index) => (
                <button
                  key={option}
                  className={`interview-option ${answers[current] === index ? "selected" : ""}`}
                  onClick={() => chooseAnswer(index)}
                >
                  <span className="interview-option-letter">
                    {String.fromCharCode(65 + index)}
                  </span>
                  {option}
                  {answers[current] === index && <CheckCircle2 size={18} />}
                </button>
              ))}
            </div>

            <div className="interview-quiz-actions">
              <button
                className="interview-secondary"
                disabled={current === 0}
                onClick={() => setCurrent(value => Math.max(0, value - 1))}
              >
                Previous
              </button>

              {current < questions.length - 1 ? (
                <button
                  className="interview-primary"
                  onClick={() => setCurrent(value => value + 1)}
                >
                  Next Question <ChevronRight size={17} />
                </button>
              ) : (
                <button
                  className="interview-primary"
                  disabled={Object.keys(answers).length !== questions.length}
                  onClick={finishQuiz}
                >
                  Finish Assessment <CheckCircle2 size={17} />
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="interview-results">
            <Trophy size={42} />
            <span className="interview-eyebrow">ASSESSMENT COMPLETED</span>
            <h3>{score} out of {questions.length}</h3>
            <p>
              {score >= 8
                ? "Excellent work! You have a strong understanding of these Python fundamentals."
                : score >= 5
                  ? "Good effort! Review the explanations and keep practicing."
                  : "Keep learning! Review the explanations and try again."}
            </p>
            <div className="interview-result-bar">
              <div style={{ width: `${(score / questions.length) * 100}%` }} />
            </div>
            <strong>{Math.round((score / questions.length) * 100)}% SCORE</strong>
            <button className="interview-primary" onClick={restartQuiz}>
              <RotateCcw size={17} /> Try Again
            </button>
          </div>
        )}
      </div>

      {finished && (
        <div className="interview-review">
          <h3>Answer Explanations</h3>
          {questions.map((question, index) => (
            <div className="interview-review-item" key={question.question}>
              <div className="interview-review-question">
                <span>{index + 1}. {question.question}</span>
                <span className={answers[index] === question.answer ? "review-correct" : "review-wrong"}>
                  {answers[index] === question.answer ? "Correct" : "Review"}
                </span>
              </div>
              <p>Your answer: {question.options[answers[index]]}</p>
              <p>Correct answer: <strong>{question.options[question.answer]}</strong></p>
              <p className="interview-explanation">{question.explanation}</p>
            </div>
          ))}
        </div>
      )}

      <div className="interview-content-grid">
        <div className="interview-content-panel">
          <h3><Lightbulb size={20} /> Common Interview Questions</h3>
          <p className="interview-panel-description">
            Review frequently asked Python interview questions and answers.
          </p>

          {interviewQuestions.map((item, index) => (
            <div className="interview-faq" key={item.title}>
              <button
                onClick={() => toggleItem(index, openAnswers, setOpenAnswers)}
                aria-expanded={openAnswers.includes(index)}
              >
                {item.title}
                <span>{openAnswers.includes(index) ? "−" : "+"}</span>
              </button>
              {openAnswers.includes(index) && <p>{item.answer}</p>}
            </div>
          ))}
        </div>

        <div className="interview-content-panel">
          <h3><Code2 size={20} /> Coding Interview Practice</h3>
          <p className="interview-panel-description">
            Work through these programming problems before looking at the hints and solutions.
          </p>

          {codingChallenges.map((challenge, index) => (
            <article className="interview-coding-card" key={challenge.title}>
              <span className="interview-level">{challenge.level}</span>
              <h4>{challenge.title}</h4>
              <p>{challenge.task}</p>
              <p className="interview-example">{challenge.example}</p>

              <button
                className="interview-reveal"
                onClick={() => toggleItem(index, openHints, setOpenHints)}
              >
                <Lightbulb size={15} /> {openHints.includes(index) ? "Hide hint" : "Show hint"}
              </button>
              {openHints.includes(index) && (
                <p className="interview-hint">{challenge.hint}</p>
              )}

              <button
                className="interview-reveal"
                onClick={() => toggleItem(index, openSolutions, setOpenSolutions)}
              >
                <Code2 size={15} /> {openSolutions.includes(index) ? "Hide solution" : "Reveal solution"}
              </button>
              {openSolutions.includes(index) && (
                <pre className="interview-solution">{challenge.solution}</pre>
              )}
            </article>
          ))}
        </div>
      </div>

      <p className="interview-footer-note">
        Your best assessment score is saved in this browser. The readiness score reflects your best quiz result, not a formal job-readiness evaluation.
      </p>
    </section>
  );
}

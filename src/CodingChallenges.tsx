import { useEffect, useState } from "react";
import { loadPythonRuntime } from "./pythonRuntime";import {
  Code2,
  Play,
  Lightbulb,
  Trophy,
  CheckCircle2,
  Terminal,
  Star,
  RotateCcw,
  ChevronRight,
  Lock,
  Zap
} from "lucide-react";

type Challenge = {
  id: string;
  title: string;
  level: "Beginner" | "Intermediate" | "Advanced";
  points: number;
  description: string;
  example: string;
  starter: string;
  tests: string[];
  hints: string[];
  solution: string;
};

const CHALLENGES: Challenge[] = [
  {
    id: "add-numbers",
    title: "Add Two Numbers",
    level: "Beginner",
    points: 10,
    description: "Create a function named add_numbers that accepts two numbers and returns their sum.",
    example: "add_numbers(4, 6) should return 10.",
    starter: "def add_numbers(a, b):\n    # Write your code here\n    pass",
    tests: [
      "add_numbers(4, 6) == 10",
      "add_numbers(-2, 5) == 3",
      "add_numbers(0, 0) == 0"
    ],
    hints: [
      "A function can receive two parameters.",
      "Use the + operator to add the values.",
      "Return the result using the return keyword."
    ],
    solution: "def add_numbers(a, b):\n    return a + b"
  },
  {
    id: "even-number",
    title: "Find Even Numbers",
    level: "Beginner",
    points: 10,
    description: "Create a function named is_even that returns True when a number is even and False otherwise.",
    example: "is_even(8) should return True.",
    starter: "def is_even(number):\n    # Write your code here\n    pass",
    tests: [
      "is_even(8) is True",
      "is_even(7) is False",
      "is_even(0) is True"
    ],
    hints: [
      "Even numbers can be divided by 2 without a remainder.",
      "The modulo operator is %.",
      "Check whether number % 2 equals 0."
    ],
    solution: "def is_even(number):\n    return number % 2 == 0"
  },
  {
    id: "reverse-string",
    title: "Reverse a String",
    level: "Beginner",
    points: 15,
    description: "Write a function named reverse_text that returns a string in reverse order.",
    example: "reverse_text('python') should return 'nohtyp'.",
    starter: "def reverse_text(text):\n    # Write your code here\n    pass",
    tests: [
      "reverse_text('python') == 'nohtyp'",
      "reverse_text('hello') == 'olleh'",
      "reverse_text('a') == 'a'"
    ],
    hints: [
      "Python supports slicing strings.",
      "A slice can use a step value.",
      "Try text[::-1]."
    ],
    solution: "def reverse_text(text):\n    return text[::-1]"
  },
  {
    id: "largest-number",
    title: "Find the Largest Number",
    level: "Intermediate",
    points: 20,
    description: "Create a function named find_largest that returns the largest value in a list of numbers.",
    example: "find_largest([3, 9, 2]) should return 9.",
    starter: "def find_largest(numbers):\n    # Write your code here\n    pass",
    tests: [
      "find_largest([3, 9, 2]) == 9",
      "find_largest([-5, -1, -9]) == -1",
      "find_largest([7]) == 7"
    ],
    hints: [
      "Python has a built-in function for finding the largest item.",
      "The function is max().",
      "Return max(numbers)."
    ],
    solution: "def find_largest(numbers):\n    return max(numbers)"
  },
  {
    id: "count-vowels",
    title: "Count the Vowels",
    level: "Intermediate",
    points: 20,
    description: "Create a function named count_vowels that counts the vowels in a string. Treat uppercase and lowercase letters equally.",
    example: "count_vowels('Education') should return 5.",
    starter: "def count_vowels(text):\n    # Write your code here\n    pass",
    tests: [
      "count_vowels('Education') == 5",
      "count_vowels('PYTHON') == 1",
      "count_vowels('xyz') == 0"
    ],
    hints: [
      "The vowels are a, e, i, o, and u.",
      "Convert the text to lowercase.",
      "Loop through the characters and count those found in 'aeiou'."
    ],
    solution: "def count_vowels(text):\n    return sum(1 for char in text.lower() if char in 'aeiou')"
  },
  {
    id: "factorial",
    title: "Calculate Factorial",
    level: "Advanced",
    points: 30,
    description: "Create a function named factorial that returns the factorial of a non-negative integer.",
    example: "factorial(5) should return 120.",
    starter: "def factorial(n):\n    # Write your code here\n    pass",
    tests: [
      "factorial(5) == 120",
      "factorial(0) == 1",
      "factorial(3) == 6"
    ],
    hints: [
      "Factorial multiplies all positive integers up to n.",
      "Start with a result of 1.",
      "Use a loop from 1 through n and multiply the result."
    ],
    solution: "def factorial(n):\n    result = 1\n    for number in range(1, n + 1):\n        result *= number\n    return result"
  }
];

const STORAGE_KEY = "codevisual-stage17-progress";

type SavedProgress = {
  solved: string[];
  xp: number;
};

function loadProgress(): SavedProgress {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        solved: Array.isArray(parsed.solved) ? parsed.solved : [],
        xp: typeof parsed.xp === "number" ? parsed.xp : 0
      };
    }
  } catch {
    // Start fresh if saved progress is invalid.
  }
  return { solved: [], xp: 0 };
}

let pyodidePromise: ReturnType<typeof loadPythonRuntime> | null = null;

function getPythonRuntime() {
  if (!pyodidePromise) {
    pyodidePromise = loadPythonRuntime();
  }
  return pyodidePromise;
}

export default function CodingChallenges() {
  const [progress, setProgress] = useState<SavedProgress>(loadProgress);
  const [selectedId, setSelectedId] = useState(CHALLENGES[0].id);
  const [code, setCode] = useState(CHALLENGES[0].starter);
  const [output, setOutput] = useState("");
  const [running, setRunning] = useState(false);
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [, setRuntimeError] = useState("");
  const [hintIndex, setHintIndex] = useState(-1);
  const [showSolution, setShowSolution] = useState(false);
  const [filter, setFilter] = useState("All");

  const challenge =
    CHALLENGES.find((item) => item.id === selectedId) || CHALLENGES[0];

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  }, [progress]);

  const filteredChallenges = CHALLENGES.filter(
    (item) => filter === "All" || item.level === filter
  );

  function chooseChallenge(item: Challenge) {
    setSelectedId(item.id);
    setCode(item.starter);
    setOutput("");
    setHintIndex(-1);
    setShowSolution(false);
  }

  async function runTests() {
    if (running) return;

    setRunning(true);
    setOutput("Starting Python runtime...\n");
    setRuntimeError("");

    try {
      const pyodide = await getPythonRuntime();
      setRuntimeReady(true);

      const testLines = challenge.tests.map(
        (test, index) =>
          `try:\n    assert ${test}\n    print("TEST ${index + 1}: PASS")\nexcept Exception as error:\n    print("TEST ${index + 1}: FAIL - " + str(error))`
      );

      const program = `
${code}

print("\\n--- TEST RESULTS ---")
${testLines.join("\n")}
`;

      const result = await pyodide.runPythonAsync(program);
      const resultText = String(result ?? "");
      const passed = (resultText.match(/TEST \d+: PASS/g) || []).length;
      const failed = challenge.tests.length - passed;

      const summary =
        resultText +
        `\n\n${passed} of ${challenge.tests.length} tests passed.`;

      if (passed === challenge.tests.length) {
        if (!progress.solved.includes(challenge.id)) {
          setProgress((old) => ({
            solved: [...old.solved, challenge.id],
            xp: old.xp + challenge.points
          }));
          setOutput(summary + `\n\nSUCCESS! +${challenge.points} XP earned.`);
        } else {
          setOutput(summary + "\n\nChallenge already completed. No extra XP awarded.");
        }
      } else {
        setOutput(summary + `\n\n${failed} test(s) need attention. Keep trying!`);
      }
    } catch (error) {
      setOutput(
        "Python execution error:\n" +
        (error instanceof Error ? error.message : String(error)) +
        "\n\nCheck your syntax and try again."
      );
    } finally {
      setRunning(false);
    }
  }

  function resetCode() {
    setCode(challenge.starter);
    setOutput("");
    setHintIndex(-1);
    setShowSolution(false);
  }

  function nextHint() {
    setHintIndex((old) => Math.min(old + 1, challenge.hints.length - 1));
  }

  return (
    <section className="challenge-arena">
      <div className="challenge-heading">
        <div>
          <span className="challenge-eyebrow">
            <Code2 size={15} /> PRACTICE YOUR SKILLS
          </span>
          <h2>Coding Challenges</h2>
          <p>Solve Python problems, pass test cases, and earn experience points.</p>
        </div>
        <div className="challenge-xp-card">
          <Trophy size={20} />
          <div>
            <strong>{progress.xp} XP</strong>
            <span>Your total score</span>
          </div>
        </div>
      </div>

      <div className="challenge-stats">
        <div>
          <Code2 size={19} />
          <strong>{CHALLENGES.length}</strong>
          <span>Available challenges</span>
        </div>
        <div>
          <CheckCircle2 size={19} />
          <strong>{progress.solved.length}</strong>
          <span>Challenges solved</span>
        </div>
        <div>
          <Star size={19} />
          <strong>{Math.round((progress.solved.length / CHALLENGES.length) * 100)}%</strong>
          <span>Completion rate</span>
        </div>
      </div>

      <div className="challenge-layout">
        <aside className="challenge-sidebar">
          <div className="challenge-sidebar-heading">
            <h3>Challenge Library</h3>
            <span>{filteredChallenges.length} problems</span>
          </div>

          <div className="challenge-filters">
            {["All", "Beginner", "Intermediate", "Advanced"].map((item) => (
              <button
                key={item}
                className={filter === item ? "active" : ""}
                onClick={() => setFilter(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="challenge-list">
            {filteredChallenges.map((item, index) => {
              const solved = progress.solved.includes(item.id);
              return (
                <button
                  key={item.id}
                  className={`challenge-list-item ${selectedId === item.id ? "selected" : ""}`}
                  onClick={() => chooseChallenge(item)}
                >
                  <span className="challenge-list-number">
                    {solved ? <CheckCircle2 size={17} /> : <span>{index + 1}</span>}
                  </span>
                  <span className="challenge-list-text">
                    <strong>{item.title}</strong>
                    <small>{item.level} · {item.points} XP</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              );
            })}
          </div>
        </aside>

        <div className="challenge-workspace">
          <div className="challenge-problem">
            <div className="challenge-problem-top">
              <span className={`challenge-level ${challenge.level.toLowerCase()}`}>
                {challenge.level}
              </span>
              <span className="challenge-points">
                <Zap size={14} /> {challenge.points} XP
              </span>
              {progress.solved.includes(challenge.id) && (
                <span className="challenge-solved-label">
                  <CheckCircle2 size={14} /> Solved
                </span>
              )}
            </div>

            <h3>{challenge.title}</h3>
            <p>{challenge.description}</p>

            <div className="challenge-example">
              <strong>Example</strong>
              <code>{challenge.example}</code>
            </div>

            <div className="challenge-editor-heading">
              <span><Code2 size={16} /> solution.py</span>
              <button onClick={resetCode}>
                <RotateCcw size={14} /> Reset code
              </button>
            </div>

            <textarea
              className="challenge-code-editor"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label="Python solution editor"
            />

            <div className="challenge-actions">
              <button
                className="challenge-run-button"
                onClick={runTests}
                disabled={running}
              >
                <Play size={16} />
                {running ? "Running tests..." : "Run test cases"}
              </button>
              <button
                className="challenge-hint-button"
                onClick={nextHint}
                disabled={hintIndex >= challenge.hints.length - 1}
              >
                <Lightbulb size={16} /> Get a hint
              </button>
            </div>

            {hintIndex >= 0 && (
              <div className="challenge-hint">
                <Lightbulb size={17} />
                <div>
                  <strong>Hint {hintIndex + 1}</strong>
                  <p>{challenge.hints[hintIndex]}</p>
                </div>
              </div>
            )}

            <div className="challenge-output">
              <div className="challenge-output-heading">
                <span><Terminal size={15} /> Test Output</span>
                <span className={runtimeReady ? "runtime-ready" : ""}>
                  {running ? "RUNNING" : runtimeReady ? "PYTHON READY" : "PYTHON RUNTIME"}
                </span>
              </div>
              <pre>{output || "Your test results will appear here after you run your solution."}</pre>
            </div>

            <button
              className="challenge-solution-toggle"
              onClick={() => setShowSolution((old) => !old)}
            >
              {showSolution ? "Hide solution" : "Show example solution"}
            </button>

            {showSolution && (
              <pre className="challenge-solution-code">{challenge.solution}</pre>
            )}
          </div>
        </div>
      </div>

      <div className="challenge-footer-note">
        <Lock size={15} />
        Python runs locally in your browser using Pyodide. Your XP and solved challenges are saved in this browser.
      </div>
    </section>
  );
}




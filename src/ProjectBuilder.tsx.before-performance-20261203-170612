import { useEffect, useState } from "react";
import { loadPythonRuntime } from "./pythonRuntime";import {
  FolderCode,
  Play,
  Lightbulb,
  Trophy,
  CheckCircle2,
  RotateCcw,
  LoaderCircle,
  BookOpen
} from "lucide-react";

type Project = {
  id: string;
  title: string;
  level: string;
  description: string;
  goal: string;
  starter: string;
  tests: string;
  hint: string;
  steps: string[];
  xp: number;
};

type SavedProgress = {
  completed: string[];
  xp: number;
};

const projects: Project[] = [
  {
    id: "calculator",
    title: "Build a Calculator",
    level: "Beginner",
    description: "Create a calculator that performs basic arithmetic.",
    goal: "Create calculate(a, b, operator). Support +, -, *, and /.",
    starter: `def calculate(a, b, operator):
    # Add your calculator logic here
    pass`,
    tests: `assert calculate(10, 5, "+") == 15
assert calculate(10, 5, "-") == 5
assert calculate(10, 5, "*") == 50
assert calculate(10, 5, "/") == 2
print("Calculator tests passed!")`,
    hint: "Use if, elif and else to check the operator. Return the calculated answer.",
    steps: [
      "Create a function named calculate.",
      "Check which operator was provided.",
      "Perform the correct mathematical operation.",
      "Return the result."
    ],
    xp: 20
  },
  {
    id: "guessing",
    title: "Number Guessing Game",
    level: "Beginner",
    description: "Build the logic behind a number guessing game.",
    goal: "Create check_guess(secret, guess). Return Correct, Too low, or Too high.",
    starter: `def check_guess(secret, guess):
    # Compare the two numbers
    pass`,
    tests: `assert check_guess(7, 7) == "Correct"
assert check_guess(7, 3) == "Too low"
assert check_guess(7, 9) == "Too high"
print("Guessing game tests passed!")`,
    hint: "Compare guess with secret using ==, < and >.",
    steps: [
      "Create the check_guess function.",
      "Compare the guess with the secret number.",
      "Return Correct when the numbers match.",
      "Return Too low or Too high when they do not."
    ],
    xp: 20
  },
  {
    id: "todo",
    title: "To-Do List Manager",
    level: "Intermediate",
    description: "Create a simple task manager using a Python class.",
    goal: "Create a TodoList class with add_task, remove_task and list_tasks methods.",
    starter: `class TodoList:
    def __init__(self):
        self.tasks = []

    def add_task(self, task):
        # Add a task
        pass

    def remove_task(self, task):
        # Remove a task
        pass

    def list_tasks(self):
        # Return all tasks
        pass`,
    tests: `todo = TodoList()
todo.add_task("Study Python")
todo.add_task("Build a project")
assert todo.list_tasks() == ["Study Python", "Build a project"]
todo.remove_task("Study Python")
assert todo.list_tasks() == ["Build a project"]
print("To-Do list tests passed!")`,
    hint: "Use list.append() to add an item, list.remove() to remove it, and return self.tasks.",
    steps: [
      "Create the TodoList class.",
      "Initialize an empty list in __init__.",
      "Implement add_task using append.",
      "Implement remove_task using remove.",
      "Return the task list from list_tasks."
    ],
    xp: 30
  },
  {
    id: "password",
    title: "Password Generator",
    level: "Intermediate",
    description: "Generate a random password with letters and numbers.",
    goal: "Create generate_password(length). Return a string of the requested length containing letters and digits.",
    starter: `import random
import string

def generate_password(length):
    # Generate your password here
    pass`,
    tests: `password = generate_password(12)
assert isinstance(password, str)
assert len(password) == 12
assert all(c in string.ascii_letters + string.digits for c in password)
assert len(generate_password(8)) == 8
print("Password generator tests passed!")`,
    hint: "Combine string.ascii_letters and string.digits, then use random.choice in a loop.",
    steps: [
      "Import random and string.",
      "Create a collection of allowed characters.",
      "Choose random characters repeatedly.",
      "Join the characters into one string.",
      "Return the password."
    ],
    xp: 35
  },
  {
    id: "quiz",
    title: "Quiz Application",
    level: "Intermediate",
    description: "Build a quiz scoring function.",
    goal: "Create calculate_score(answers, correct_answers). Return the number of correct answers.",
    starter: `def calculate_score(answers, correct_answers):
    # Count the correct answers
    pass`,
    tests: `assert calculate_score(["A", "B", "C"], ["A", "B", "D"]) == 2
assert calculate_score(["A", "A"], ["B", "A"]) == 1
assert calculate_score([], []) == 0
print("Quiz application tests passed!")`,
    hint: "Loop through the answers and increase a score when both answers match.",
    steps: [
      "Create calculate_score.",
      "Start a score counter at zero.",
      "Compare each submitted answer with its correct answer.",
      "Increase the score for each match.",
      "Return the final score."
    ],
    xp: 35
  },
  {
    id: "grades",
    title: "Student Grade Manager",
    level: "Advanced",
    description: "Convert student marks into letter grades.",
    goal: "Create get_grade(score). Return A for 90+, B for 80+, C for 70+, D for 60+, otherwise F.",
    starter: `def get_grade(score):
    # Determine the letter grade
    pass`,
    tests: `assert get_grade(95) == "A"
assert get_grade(85) == "B"
assert get_grade(75) == "C"
assert get_grade(65) == "D"
assert get_grade(40) == "F"
assert get_grade(90) == "A"
print("Grade manager tests passed!")`,
    hint: "Check the highest threshold first, then use elif for the lower thresholds.",
    steps: [
      "Create the get_grade function.",
      "Check whether the score is at least 90.",
      "Add conditions for 80, 70 and 60.",
      "Return F when none of the conditions match."
    ],
    xp: 40
  }
];

const STORAGE_KEY = "codevisual-stage18-progress";

function loadProgress(): SavedProgress {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        completed: Array.isArray(parsed.completed) ? parsed.completed : [],
        xp: Number(parsed.xp) || 0
      };
    }
  } catch {
    // Start with fresh progress if saved data is invalid.
  }
  return { completed: [], xp: 0 };
}

let runtimePromise: ReturnType<typeof loadPythonRuntime> | null = null;

async function getRuntime() {
  if (!runtimePromise) {
    runtimePromise = loadPythonRuntime();
  }
  return runtimePromise;
}

export default function ProjectBuilder() {
  const [selectedId, setSelectedId] = useState("calculator");
  const [filter, setFilter] = useState("All");
  const [code, setCode] = useState(projects[0].starter);
  const [output, setOutput] = useState("");
  const [running, setRunning] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);
  const [stepsVisible, setStepsVisible] = useState(true);
  const [progress, setProgress] = useState<SavedProgress>(loadProgress);

  const selected = projects.find(project => project.id === selectedId);
  const visibleProjects = projects.filter(project =>
    filter === "All" || project.level === filter
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Progress remains available for this session.
    }
  }, [progress]);

  function selectProject(project: Project) {
    setSelectedId(project.id);
    setCode(project.starter);
    setOutput("");
    setHintVisible(false);
    setStepsVisible(true);
  }

  function resetEditor() {
    if (!selected) return;
    setCode(selected.starter);
    setOutput("");
  }

  async function runProject() {
    if (!selected || running) return;

    setRunning(true);
    setOutput("Loading Python runtime...");

    try {
      const pyodide = await getRuntime();

      const userCode = code
        .split("\n")
        .map(line => "    " + line)
        .join("\n");

      const testCode = selected.tests
        .replace(/print\(".*"\)\s*$/, "")
        .split("\n")
        .map(line => "    " + line)
        .join("\n");

      const program = `
import io
import sys
import traceback

_cv_output = io.StringIO()
_cv_old_stdout = sys.stdout
sys.stdout = _cv_output

try:
${userCode}
${testCode}
    print("PROJECT TESTS PASSED!")
except Exception as _cv_error:
    traceback.print_exc(file=_cv_output)
    print("PROJECT TEST FAILED:", str(_cv_error))
finally:
    sys.stdout = _cv_old_stdout

_cv_output.getvalue()
`;

      setOutput("Running your project tests...");

      const result = await pyodide.runPythonAsync(program);
      const resultText = String(result ?? "");

      setOutput(resultText || "Execution completed.");

      if (
        resultText.includes("PROJECT TESTS PASSED!") &&
        !progress.completed.includes(selected.id)
      ) {
        setProgress(previous => ({
          completed: [...previous.completed, selected.id],
          xp: previous.xp + selected.xp
        }));
      }
    } catch (error) {
      setOutput(
        "Python execution error:\n" +
        (error instanceof Error ? error.message : String(error))
      );
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="cv18-project-builder" id="project-builder">
      <div className="cv18-header">
        <div>
          <span className="cv18-eyebrow">STAGE 18 · PROJECT-BASED LEARNING</span>
          <h2><FolderCode size={25} /> Python Project Builder</h2>
          <p>Build practical Python projects one step at a time.</p>
        </div>

        <div className="cv18-xp">
          <Trophy size={23} />
          <div>
            <strong>{progress.xp} XP</strong>
            <span>Project experience</span>
          </div>
        </div>
      </div>

      <div className="cv18-summary">
        <div>
          <strong>{progress.completed.length}/{projects.length}</strong>
          <span>Projects completed</span>
        </div>
        <div>
          <strong>{Math.round(progress.completed.length / projects.length * 100)}%</strong>
          <span>Overall progress</span>
        </div>
        <div>
          <strong>{projects.length}</strong>
          <span>Available projects</span>
        </div>
      </div>

      <div className="cv18-progress">
        <div style={{ width: `${progress.completed.length / projects.length * 100}%` }} />
      </div>

      <div className="cv18-layout">
        <aside className="cv18-sidebar">
          <div className="cv18-sidebar-title">
            <h3>Project Library</h3>
            <select value={filter} onChange={event => setFilter(event.target.value)}>
              <option value="All">All levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>

          {visibleProjects.map(project => (
            <button
              type="button"
              key={project.id}
              onClick={() => selectProject(project)}
              className={`cv18-project-item ${selectedId === project.id ? "active" : ""}`}
            >
              <span className="cv18-project-icon">
                {progress.completed.includes(project.id)
                  ? <CheckCircle2 size={18} />
                  : <FolderCode size={18} />}
              </span>
              <span>
                <strong>{project.title}</strong>
                <small>{project.level} · {project.xp} XP</small>
              </span>
            </button>
          ))}
        </aside>

        <main className="cv18-main">
          {selected && (
            <>
              <div className="cv18-project-heading">
                <div>
                  <span className={`cv18-level ${selected.level.toLowerCase()}`}>
                    {selected.level}
                  </span>
                  <h3>{selected.title}</h3>
                  <p>{selected.description}</p>
                </div>
                <span className="cv18-reward">+{selected.xp} XP</span>
              </div>

              <div className="cv18-goal">
                <strong>PROJECT GOAL</strong>
                <p>{selected.goal}</p>
              </div>

              <div className="cv18-guide-heading">
                <strong><BookOpen size={17} /> Project steps</strong>
                <button type="button" onClick={() => setStepsVisible(value => !value)}>
                  {stepsVisible ? "Hide steps" : "Show steps"}
                </button>
              </div>

              {stepsVisible && (
                <ol className="cv18-steps">
                  {selected.steps.map((step, index) => (
                    <li key={index}>{step}</li>
                  ))}
                </ol>
              )}

              <div className="cv18-editor-title">
                <strong>main.py</strong>
                <button type="button" onClick={resetEditor}>
                  <RotateCcw size={14} /> Reset
                </button>
              </div>

              <textarea
                className="cv18-editor"
                value={code}
                onChange={event => setCode(event.target.value)}
                spellCheck={false}
                aria-label="Python project code editor"
              />

              <div className="cv18-controls">
                <button
                  type="button"
                  className="cv18-run"
                  onClick={runProject}
                  disabled={running}
                >
                  {running
                    ? <><LoaderCircle size={17} className="cv18-spin" /> Running...</>
                    : <><Play size={17} /> Run project tests</>}
                </button>

                <button
                  type="button"
                  className="cv18-hint-button"
                  onClick={() => setHintVisible(value => !value)}
                >
                  <Lightbulb size={17} />
                  {hintVisible ? "Hide hint" : "Get a hint"}
                </button>
              </div>

              {hintVisible && (
                <div className="cv18-hint">
                  <Lightbulb size={18} />
                  <p>{selected.hint}</p>
                </div>
              )}

              <div className="cv18-console">
                <div className="cv18-console-title">
                  <span>PROJECT TEST RESULTS</span>
                  {output.includes("PROJECT TESTS PASSED!") && (
                    <span className="cv18-passed">
                      <CheckCircle2 size={15} /> Passed
                    </span>
                  )}
                </div>
                <pre>{output || "Run your project tests to see the results here."}</pre>
              </div>

              {progress.completed.includes(selected.id) && (
                <div className="cv18-complete">
                  <CheckCircle2 size={18} />
                  Project completed! Your progress and XP have been saved.
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <div className="cv18-footer">
        <span>Learn by building. Improve by practising.</span>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Reset all Stage 18 project progress and XP?")) {
              setProgress({ completed: [], xp: 0 });
              setOutput("");
            }
          }}
        >
          Reset project progress
        </button>
      </div>
    </section>
  );
}



import { lazy, Suspense, useEffect, useState } from "react";
import {
  BookOpen, CheckCircle2, ChevronRight, Code2, GraduationCap,
  Lightbulb, Play, RotateCcw, Trophy, Flame, Clock3, Zap,
  Terminal, LayoutDashboard, Brain, ListChecks, Braces
} from "lucide-react";
import { runPythonTask } from "./pythonRuntime";
import { PYTHON_ACADEMY_PROGRESS_KEYS, readPythonAcademyPracticeSummary, type PythonAcademySection } from "./pythonAcademyNavigation";
// Keep the lesson dashboard lightweight; load embedded quiz/challenge tools
// only when the learner opens those tabs.
const LearningCenter = lazy(() => import("./LearningCenter"));
const CodingChallenges = lazy(() => import("./CodingChallenges"));

type Lesson = {
  id: string;
  module: string;
  level: string;
  duration: number;
  overview: string;
  explanation: string;
  code: string;
  exercise: string;
  hint: string;
};

const LESSONS: Lesson[] = [
  {
    id: "basics", module: "Python Basics", level: "Beginner", duration: 10,
    overview: "Understand Python programs and write your first instructions.",
    explanation: "Python executes instructions from top to bottom. The print() function displays information. Comments beginning with # are ignored by Python.",
    code: 'print("Hello, Python!")\nprint("Welcome to CODEVISUAL")',
    exercise: "Run the example, then change the message to introduce yourself.",
    hint: "Edit the text inside the quotation marks."
  },
  {
    id: "variables", module: "Variables", level: "Beginner", duration: 12,
    overview: "Store, update, and reuse information.",
    explanation: "Variables are names referring to values. Python determines the type dynamically. Use meaningful names and the assignment operator =.",
    code: 'name = "Python Learner"\nage = 18\nprint(name)\nprint(age)',
    exercise: "Create a variable for your favorite programming language and print it.",
    hint: "Create a variable such as language = 'Python'."
  },
  {
    id: "operators", module: "Operators", level: "Beginner", duration: 12,
    overview: "Perform calculations and comparisons.",
    explanation: "Arithmetic operators include +, -, *, /, //, %, and **. Comparison operators return Boolean values. Logical operators combine conditions.",
    code: 'a = 17\nb = 5\nprint(a + b)\nprint(a // b)\nprint(a % b)\nprint(a > b)',
    exercise: "Calculate the remainder when 29 is divided by 6.",
    hint: "Use the modulo operator %."
  },
  {
    id: "conditions", module: "Conditions", level: "Beginner", duration: 15,
    overview: "Make decisions using if, elif, and else.",
    explanation: "Conditional statements execute different blocks depending on whether an expression is true. Indentation defines each block.",
    code: 'score = 82\nif score >= 90:\n    print("Excellent")\nelif score >= 60:\n    print("Passed")\nelse:\n    print("Try again")',
    exercise: "Change the score and observe how the result changes.",
    hint: "Try values below 60, between 60 and 89, and 90 or above."
  },
  {
    id: "loops", module: "Loops", level: "Beginner", duration: 15,
    overview: "Repeat instructions using for and while loops.",
    explanation: "A for loop iterates over a sequence. A while loop repeats while its condition remains true. Use break and continue to control execution.",
    code: 'for number in range(1, 6):\n    print(number)\n\ncount = 3\nwhile count > 0:\n    print("Countdown:", count)\n    count -= 1',
    exercise: "Print all even numbers from 2 to 20.",
    hint: "Use range(2, 21, 2)."
  },
  {
    id: "strings", module: "Strings", level: "Beginner", duration: 15,
    overview: "Work with text, indexing, slicing, and string methods.",
    explanation: "Strings are immutable sequences of characters. Use indexing, slicing, f-strings, and methods such as upper(), lower(), strip(), and replace().",
    code: 'message = "learn python"\nprint(message.upper())\nprint(message.title())\nprint(message[0:5])\nprint(f"Length: {len(message)}")',
    exercise: "Create a string and print its reversed version.",
    hint: "Try text[::-1]."
  },
  {
    id: "lists", module: "Lists", level: "Beginner", duration: 18,
    overview: "Store ordered, changeable collections.",
    explanation: "Lists support indexing, slicing, appending, removing, sorting, and iteration. They can contain values of different types.",
    code: 'scores = [75, 90, 82]\nscores.append(95)\nscores.sort()\nprint(scores)\nprint("Highest:", scores[-1])',
    exercise: "Create a list of five numbers and calculate their sum.",
    hint: "Use sum(your_list)."
  },
  {
    id: "tuples", module: "Tuples", level: "Beginner", duration: 12,
    overview: "Understand immutable ordered collections.",
    explanation: "Tuples are ordered sequences that cannot be changed after creation. They are useful for fixed records and multiple-value returns.",
    code: 'coordinates = (10, 20)\nx, y = coordinates\nprint("X:", x)\nprint("Y:", y)\nprint("First:", coordinates[0])',
    exercise: "Create a tuple containing three colors and print each color.",
    hint: "Use a for loop to iterate over the tuple."
  },
  {
    id: "sets", module: "Sets", level: "Beginner", duration: 12,
    overview: "Work with unique values and set operations.",
    explanation: "Sets contain unique elements. They support union, intersection, difference, and membership testing.",
    code: 'first = {1, 2, 3, 4}\nsecond = {3, 4, 5, 6}\nprint(first | second)\nprint(first & second)\nprint(first - second)',
    exercise: "Find the common values in two sets of your choice.",
    hint: "Use the intersection operator &."
  },
  {
    id: "dictionaries", module: "Dictionaries", level: "Beginner", duration: 18,
    overview: "Store information using key-value pairs.",
    explanation: "Dictionaries map unique keys to values. Access values by key, update entries, and iterate through items().",
    code: 'student = {\n    "name": "Alex",\n    "score": 92\n}\nstudent["grade"] = "A"\nfor key, value in student.items():\n    print(key, value)',
    exercise: "Create a dictionary for a book with title, author, and year.",
    hint: "Use string keys and access them with dictionary[key]."
  },
  {
    id: "functions", module: "Functions", level: "Intermediate", duration: 20,
    overview: "Create reusable blocks of code.",
    explanation: "Functions are defined using def. Parameters receive input, return sends a result back, and default arguments provide fallback values.",
    code: 'def calculate_total(price, quantity=1):\n    return price * quantity\n\nprint(calculate_total(100, 3))\nprint(calculate_total(50))',
    exercise: "Write a function that accepts two numbers and returns their average.",
    hint: "Return (a + b) / 2."
  },
  {
    id: "recursion", module: "Recursion", level: "Intermediate", duration: 20,
    overview: "Solve problems by having functions call themselves.",
    explanation: "A recursive function needs a base case to stop and a recursive case that reduces the problem. Without a base case, recursion can continue indefinitely.",
    code: 'def factorial(n):\n    if n <= 1:\n        return 1\n    return n * factorial(n - 1)\n\nprint(factorial(5))',
    exercise: "Create a recursive function that calculates the sum from 1 to n.",
    hint: "The base case can return n when n is 0 or 1."
  },
  {
    id: "oop", module: "Object-Oriented Programming", level: "Intermediate", duration: 25,
    overview: "Model programs using classes and objects.",
    explanation: "Classes define object structure and behavior. __init__ initializes an instance. self refers to the current object. Inheritance enables reuse.",
    code: 'class Student:\n    def __init__(self, name, score):\n        self.name = name\n        self.score = score\n\n    def introduce(self):\n        print(self.name, self.score)\n\nstudent = Student("Alex", 95)\nstudent.introduce()',
    exercise: "Create a Car class with a brand property and a method that prints it.",
    hint: "Define __init__(self, brand) and store self.brand."
  },
  {
    id: "files", module: "File Handling", level: "Intermediate", duration: 20,
    overview: "Read and write files safely.",
    explanation: "The open() function works with files. The with statement automatically closes a file. Common modes include r, w, and a.",
    code: 'from pathlib import Path\n\nfile = Path("academy_demo.txt")\nfile.write_text("Learning Python")\ncontent = file.read_text()\nprint(content)',
    exercise: "Write a different message to a file and read it back.",
    hint: "Use Path.write_text() and Path.read_text()."
  },
  {
    id: "exceptions", module: "Exception Handling", level: "Intermediate", duration: 18,
    overview: "Handle errors without unexpectedly stopping programs.",
    explanation: "Use try for risky operations, except for handling errors, else for successful execution, and finally for cleanup.",
    code: 'try:\n    number = int("42")\n    print(number)\nexcept ValueError:\n    print("Invalid number")\nelse:\n    print("Conversion successful")\nfinally:\n    print("Finished")',
    exercise: "Handle an invalid integer conversion using ValueError.",
    hint: "Try converting the text 'hello' to an integer."
  },
  {
    id: "modules", module: "Modules", level: "Intermediate", duration: 18,
    overview: "Organize code and reuse existing functionality.",
    explanation: "Modules are Python files or built-in libraries. import makes their functionality available. Aliases and selective imports help organize code.",
    code: 'import math\nimport random\n\nprint(math.sqrt(81))\nprint(math.pi)\nprint(random.randint(1, 10))',
    exercise: "Import math and calculate the square root of 144.",
    hint: "Use math.sqrt(144)."
  },
  {
    id: "libraries", module: "Python Libraries", level: "Advanced", duration: 25,
    overview: "Explore reusable libraries for practical programming.",
    explanation: "The Python ecosystem includes libraries for web development, automation, data processing, visualization, and machine learning. Availability depends on the runtime environment.",
    code: 'from collections import Counter\n\nwords = ["python", "code", "python", "data"]\ncounts = Counter(words)\nprint(counts)\nprint(counts.most_common(1))',
    exercise: "Use Counter to count repeated items in a list.",
    hint: "Import Counter from collections."
  },
  {
    id: "iterators", module: "Iterators and Generators", level: "Advanced", duration: 25,
    overview: "Process sequences lazily and efficiently.",
    explanation: "Iterators provide values one at a time. Generators use yield to produce values lazily, often reducing memory usage.",
    code: 'def countdown(start):\n    while start > 0:\n        yield start\n        start -= 1\n\nfor value in countdown(5):\n    print(value)',
    exercise: "Create a generator that yields the first five square numbers.",
    hint: "Use a for loop and yield number * number."
  },
  {
    id: "datascience", module: "Data Science and Machine Learning", level: "Advanced", duration: 30,
    overview: "Explore the foundations of data analysis and machine learning.",
    explanation: "Data science involves collecting, cleaning, analyzing, and interpreting data. Machine learning uses data to train models. This introductory example calculates statistics using core Python; specialized libraries may require installation in the runtime.",
    code: 'values = [12, 15, 18, 20, 25]\nmean = sum(values) / len(values)\nminimum = min(values)\nmaximum = max(values)\n\nprint("Mean:", mean)\nprint("Minimum:", minimum)\nprint("Maximum:", maximum)',
    exercise: "Calculate the mean of a dataset of your choice.",
    hint: "Divide sum(values) by len(values)."
  }
];

const STORAGE_KEY = PYTHON_ACADEMY_PROGRESS_KEYS.curriculum;

type Progress = {
  completed: string[];
  current: string;
  xp: number;
  streak: number;
  lastDate: string;
  minutes: number;
};

function today() {
  return new Date().toLocaleDateString("en-CA");
}

function loadProgress(): Progress {
  const fallback: Progress = {
    completed: [],
    current: "basics",
    xp: 0,
    streak: 0,
    lastDate: "",
    minutes: 0
  };

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return fallback;
    const parsed = JSON.parse(saved);
    return {
      ...fallback,
      ...parsed,
      completed: Array.isArray(parsed.completed) ? parsed.completed : [],
      xp: Number(parsed.xp) || 0,
      streak: Number(parsed.streak) || 0,
      minutes: Number(parsed.minutes) || 0
    };
  } catch {
    return fallback;
  }
}

type Tab = PythonAcademySection;
type Props = {
  initialSection?: PythonAcademySection;
  onSectionChange?: (section: PythonAcademySection) => void;
};

const ADVANCED_LESSONS = LESSONS.filter(item => item.level === "Advanced");

export default function AdvancedPythonAcademy({ initialSection = "dashboard", onSectionChange }: Props) {
  const [progress, setProgress] = useState<Progress>(loadProgress);
  const [tab, setTab] = useState<Tab>(initialSection);
  const [practiceSummary, setPracticeSummary] = useState(() => {
    try {
      return readPythonAcademyPracticeSummary(window.localStorage);
    } catch {
      return { quizzesCompleted: 0, quizCorrectAnswers: 0, quizXp: 0, challengesSolved: 0, challengeXp: 0 };
    }
  });
  const [code, setCode] = useState(LESSONS[0].code);
  const [output, setOutput] = useState("");
  const [running, setRunning] = useState(false);
  const [hasRun, setHasRun] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);

  const lesson = LESSONS.find(item => item.id === progress.current) ?? LESSONS[0];
  const visibleLessons = tab === "advanced" ? ADVANCED_LESSONS : LESSONS;
  const percent = Math.round(progress.completed.length / LESSONS.length * 100);

  function changeTab(nextTab: Tab) {
    if (nextTab === "advanced" && lesson.level !== "Advanced") {
      const firstAdvanced = ADVANCED_LESSONS[0];
      if (firstAdvanced) setProgress(old => ({ ...old, current: firstAdvanced.id }));
    }
    setTab(nextTab);
    onSectionChange?.(nextTab);
  }

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Academy remains usable when browser storage is unavailable.
    }
  }, [progress]);

  useEffect(() => {
    if (initialSection === "advanced") {
      setProgress(old => {
        const current = LESSONS.find(item => item.id === old.current);
        return current?.level === "Advanced" || !ADVANCED_LESSONS[0]
          ? old
          : { ...old, current: ADVANCED_LESSONS[0].id };
      });
    }
    setTab(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (tab !== "dashboard") return;
    try {
      setPracticeSummary(readPythonAcademyPracticeSummary(window.localStorage));
    } catch {
      // The original quiz and challenge workspaces remain usable without storage.
    }
  }, [tab]);

  useEffect(() => {
    setCode(lesson.code);
    setOutput("");
    setHasRun(false);
    setHintVisible(false);
  }, [lesson.id, lesson.code]);

  function selectLesson(id: string, destination?: "curriculum" | "advanced") {
    const selectedLesson = LESSONS.find(item => item.id === id);
    const nextTab = destination ?? (selectedLesson?.level === "Advanced" ? "advanced" : "curriculum");
    setProgress(old => ({ ...old, current: id }));
    setTab(nextTab);
    onSectionChange?.(nextTab);
  }

  async function runCode() {
    if (running) return;
    setRunning(true);
    setOutput("Starting Python runtime...\n");
    setHasRun(false);
    const chunks: string[] = [];

    try {
      const resultText = await runPythonTask(code, {
        onOutput: (value) => chunks.push(value)
      });
      const combined = chunks.join("") + (resultText ? resultText + "\n" : "");

      setOutput(combined || "Code executed successfully. No output was produced.");
      setHasRun(true);
    } catch (error) {
      setOutput(chunks.join("") + String(error));
    } finally {
      setRunning(false);
    }
  }

  function completeLesson() {
    if (!hasRun || progress.completed.includes(lesson.id)) return;

    const date = today();
    const yesterday = new Date(Date.now() - 86400000).toLocaleDateString("en-CA");
    const nextStreak = progress.lastDate === date
      ? progress.streak
      : progress.lastDate === yesterday
        ? progress.streak + 1
        : 1;

    setProgress(old => ({
      ...old,
      completed: [...old.completed, lesson.id],
      xp: old.xp + 25,
      streak: nextStreak,
      lastDate: date,
      minutes: old.minutes + lesson.duration
    }));
  }

  function continueLearning() {
    const next = LESSONS.find(item => !progress.completed.includes(item.id));
    selectLesson(next?.id ?? LESSONS[0].id);
  }

  const achievements = [
    { name: "First Steps", description: "Complete your first module", unlocked: progress.completed.length >= 1 },
    { name: "Python Explorer", description: "Complete five modules", unlocked: progress.completed.length >= 5 },
    { name: "Dedicated Learner", description: "Complete ten modules", unlocked: progress.completed.length >= 10 },
    { name: "Python Specialist", description: "Complete all 19 modules", unlocked: progress.completed.length === LESSONS.length },
    { name: "Consistency", description: "Build a three-day streak", unlocked: progress.streak >= 3 }
  ];

  return (
    <section className="academy-v2">
      <header className="academy-v2-hero">
        <div>
          <span className="academy-v2-eyebrow">CODEVISUAL LEARNING EXPERIENCE</span>
          <h2><GraduationCap size={29} /> Python Learning Academy</h2>
          <p>Learn Python, run real code, solve challenges, and track your progress.</p>
        </div>
        <div className="academy-v2-hero-icon"><Code2 size={42} /></div>
      </header>

      <nav className="academy-v2-tabs" aria-label="Python Academy sections">
        <button className={tab === "dashboard" ? "active" : ""} onClick={() => changeTab("dashboard")}><LayoutDashboard size={17} /> Dashboard</button>
        <button className={tab === "curriculum" ? "active" : ""} onClick={() => changeTab("curriculum")}><BookOpen size={17} /> Curriculum</button>
        <button className={tab === "quiz" ? "active" : ""} onClick={() => changeTab("quiz")}><Brain size={17} /> Quizzes</button>
        <button className={tab === "challenges" ? "active" : ""} onClick={() => changeTab("challenges")}><ListChecks size={17} /> Coding Challenges</button>
        <button className={tab === "advanced" ? "active" : ""} onClick={() => changeTab("advanced")}><Braces size={17} /> Advanced Python</button>
      </nav>

      {tab === "dashboard" && (
        <div className="academy-v2-dashboard">
          <div className="academy-v2-welcome">
            <div>
              <span className="academy-v2-eyebrow">YOUR LEARNING JOURNEY</span>
              <h3>Keep building your Python skills.</h3>
              <p>{progress.completed.length} of {LESSONS.length} modules completed</p>
              <p className="academy-v2-muted">Current module: {lesson.module} · {lesson.level}</p>
            </div>
            <button onClick={continueLearning}>Continue Learning <ChevronRight size={17} /></button>
          </div>

          <div className="academy-v2-progress">
            <div><strong>Overall completion</strong><strong>{percent}%</strong></div>
            <div className="academy-v2-track"><span style={{ width: `${percent}%` }} /></div>
          </div>

          <div className="academy-v2-stats">
            <article><Zap /><strong>{progress.xp}</strong><span>Total XP</span></article>
            <article><Flame /><strong>{progress.streak}</strong><span>Day streak</span></article>
            <article><CheckCircle2 /><strong>{progress.completed.length}</strong><span>Completed modules</span></article>
            <article><Clock3 /><strong>{progress.minutes}</strong><span>Learning minutes</span></article>
          </div>

          <div className="academy-v2-stats" aria-label="Quiz and coding challenge progress">
            <article><Brain /><strong>{practiceSummary.quizzesCompleted}</strong><span>Quizzes completed</span></article>
            <article><CheckCircle2 /><strong>{practiceSummary.quizCorrectAnswers}</strong><span>Correct quiz answers</span></article>
            <article><ListChecks /><strong>{practiceSummary.challengesSolved}</strong><span>Challenges solved</span></article>
            <article><Trophy /><strong>{practiceSummary.quizXp + practiceSummary.challengeXp}</strong><span>Practice XP</span></article>
          </div>

          <div className="academy-v2-columns">
            <section className="academy-v2-panel">
              <h3><BookOpen size={19} /> Learning modules</h3>
              {LESSONS.map((item, index) => (
                <button className="academy-v2-module-row" key={item.id} onClick={() => selectLesson(item.id, item.level === "Advanced" ? "advanced" : "curriculum")}>
                  <span className="academy-v2-module-number">{progress.completed.includes(item.id) ? <CheckCircle2 size={18} /> : String(index + 1).padStart(2, "0")}</span>
                  <span><strong>{item.module}</strong><small>{item.level} · {item.duration} min</small></span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </section>
            <section className="academy-v2-panel">
              <h3><Trophy size={19} /> Achievements</h3>
              {achievements.map(item => (
                <div className={`academy-v2-achievement ${item.unlocked ? "unlocked" : ""}`} key={item.name}>
                  <Trophy size={19} />
                  <span><strong>{item.name}</strong><small>{item.description}</small></span>
                  <span>{item.unlocked ? "Unlocked" : "Locked"}</span>
                </div>
              ))}
              <h3 className="academy-v2-recent-title">Recently completed</h3>
              {LESSONS.filter(item => progress.completed.includes(item.id)).slice(-5).reverse().map(item => (
                <p className="academy-v2-recent" key={item.id}><CheckCircle2 size={15} /> {item.module}</p>
              ))}
              {progress.completed.length === 0 && <p className="academy-v2-muted">Your completed lessons will appear here.</p>}
            </section>
          </div>
        </div>
      )}

      {(tab === "curriculum" || tab === "advanced") && (
        <div className="academy-v2-learning">
          <aside className="academy-v2-sidebar">
            <h3>{tab === "advanced" ? `${ADVANCED_LESSONS.length} Advanced Python Topics` : `${LESSONS.length} Learning Modules`}</h3>
            {visibleLessons.map((item, index) => (
              <button key={item.id} className={lesson.id === item.id ? "selected" : ""} onClick={() => selectLesson(item.id, tab === "advanced" ? "advanced" : "curriculum")}>
                <span>{progress.completed.includes(item.id) ? <CheckCircle2 size={17} /> : String(index + 1).padStart(2, "0")}</span>
                <span><strong>{item.module}</strong><small>{item.level} · {item.duration} min</small></span>
              </button>
            ))}
          </aside>

          <div className="academy-v2-lesson">
            <div className="academy-v2-lesson-meta"><span>{lesson.level}</span><span>{lesson.duration} minutes</span></div>
            <h3>{lesson.module}</h3>
            <p>{lesson.overview}</p>
            <div className="academy-v2-explanation">
              <strong><Lightbulb size={17} /> Understand the concept</strong>
              <p>{lesson.explanation}</p>
            </div>

            <div className="academy-v2-exercise">
              <strong>Practice objective</strong>
              <p>{lesson.exercise}</p>
              <button onClick={() => setHintVisible(value => !value)}>
                <Lightbulb size={15} /> {hintVisible ? "Hide hint" : "Show hint"}
              </button>
              {hintVisible && <p className="academy-v2-hint">{lesson.hint}</p>}
            </div>

            <div className="academy-v2-editor">
              <div className="academy-v2-editor-header">
                <span><Code2 size={16} /> lesson.py</span>
                <span>PYTHON</span>
              </div>
              <div className="academy-v2-code-area">
                <div className="academy-v2-line-numbers" aria-hidden="true">
                  {code.split("\n").map((_, index) => <span key={index}>{index + 1}</span>)}
                </div>
                <textarea
                  aria-label="Python lesson code editor"
                  spellCheck={false}
                  value={code}
                  onChange={event => { setCode(event.target.value); setHasRun(false); }}
                />
              </div>
              <div className="academy-v2-editor-actions">
                <button onClick={runCode} disabled={running}><Play size={16} /> {running ? "Running..." : "Run Code"}</button>
                <button onClick={() => { setCode(lesson.code); setOutput(""); setHasRun(false); }}><RotateCcw size={15} /> Reset Code</button>
                <button onClick={() => setOutput("")}>Clear Output</button>
              </div>
              <div className="academy-v2-terminal">
                <div><Terminal size={16} /> Output Terminal</div>
                <pre>{output || "Run your Python code to see the output here."}</pre>
              </div>
            </div>

            <div className="academy-v2-complete-row">
              <span>{progress.completed.includes(lesson.id) ? "Module completed" : hasRun ? "Code executed successfully. You can complete this module." : "Run your code to unlock completion."}</span>
              <button onClick={completeLesson} disabled={!hasRun || progress.completed.includes(lesson.id)}>
                <CheckCircle2 size={17} /> {progress.completed.includes(lesson.id) ? "Completed" : "Complete Module · +25 XP"}
              </button>
            </div>
            <div className="academy-v2-next">
              <button onClick={() => {
                const index = visibleLessons.findIndex(item => item.id === lesson.id);
                if (index > 0) selectLesson(visibleLessons[index - 1].id, tab === "advanced" ? "advanced" : "curriculum");
              }} disabled={visibleLessons.findIndex(item => item.id === lesson.id) <= 0}>Previous Module</button>
              <button onClick={() => {
                const index = visibleLessons.findIndex(item => item.id === lesson.id);
                if (index >= 0 && index < visibleLessons.length - 1) selectLesson(visibleLessons[index + 1].id, tab === "advanced" ? "advanced" : "curriculum");
              }} disabled={visibleLessons.findIndex(item => item.id === lesson.id) < 0 || visibleLessons.findIndex(item => item.id === lesson.id) >= visibleLessons.length - 1}>Next Module <ChevronRight size={16} /></button>
            </div>
          </div>
        </div>
      )}

      {tab === "quiz" && (
        <Suspense fallback={<div className="workspace-loading" role="status">Loading quiz workspace...</div>}>
          <div className="academy-v2-embedded"><LearningCenter /></div>
        </Suspense>
      )}
      {tab === "challenges" && (
        <Suspense fallback={<div className="workspace-loading" role="status">Loading coding challenges...</div>}>
          <div className="academy-v2-embedded"><CodingChallenges /></div>
        </Suspense>
      )}
    </section>
  );
}

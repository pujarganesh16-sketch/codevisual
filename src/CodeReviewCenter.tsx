import { useState } from "react";
import {
  Code2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  RotateCcw,
  Search
} from "lucide-react";

type Finding = {
  title: string;
  detail: string;
  severity: "error" | "warning" | "success" | "info";
  line: number;
};

const sampleCode = `def calculate_average(numbers):
    total = 0
    for number in numbers:
        total += number
    average = total / len(numbers)
    print("Average:", average)
    return average

scores = [80, 90, 75, 95]
calculate_average(scores)`;

function reviewPython(code: string): Finding[] {
  const findings: Finding[] = [];
  const lines = code.split("\n");

  const add = (
    title: string,
    detail: string,
    severity: Finding["severity"],
    line: number
  ) => findings.push({ title, detail, severity, line });

  if (!code.trim()) {
    add("No code provided", "Enter some Python code to begin your review.", "info", 1);
    return findings;
  }

  if (!code.includes("\n") && code.trim().length > 0) {
    add("Single-line code", "Consider organizing longer programs into readable lines.", "info", 1);
  }

  lines.forEach((line, index) => {
    const number = index + 1;
    const trimmed = line.trim();

    if (trimmed.length > 100) {
      add("Long line", "Consider breaking this line into smaller, readable sections.", "warning", number);
    }

    if (/\bprint\s*\(/.test(line)) {
      add("Print statement found", "Useful for debugging. Consider using logging in larger applications.", "info", number);
    }

    if (/\beval\s*\(/.test(line) || /\bexec\s*\(/.test(line)) {
      add("Dynamic code execution", "eval() and exec() can execute unsafe code. Avoid them with untrusted input.", "error", number);
    }

    if (/\bexcept\s*:\s*$/.test(trimmed)) {
      add("Bare except clause", "Catch specific exceptions instead of hiding every possible error.", "warning", number);
    }

    if (/^\s*import\s+\*/.test(line) || /^\s*from\s+\S+\s+import\s+\*/.test(line)) {
      add("Wildcard import", "Import only the names you need to keep code clear.", "warning", number);
    }

    if (/^\s*#/.test(line) && line.length > 100) {
      add("Long comment", "Consider shortening this comment.", "info", number);
    }
  });

  if (/\bdef\s+\w+\s*\(/.test(code)) {
    add("Function detected", "Good practice: functions help organize reusable code.", "success", 1);
  } else {
    add("Consider using functions", "Break your program into functions when logic becomes reusable.", "info", 1);
  }

  if (/\b(input|sys\.argv|argparse)\b/.test(code)) {
    add("Input handling detected", "Check that user input is validated before processing.", "info", 1);
  }

  if (/\btry\s*:/.test(code)) {
    add("Exception handling detected", "Good: your code includes a try block. Ensure exceptions are handled appropriately.", "success", 1);
  }

  if (/\bfor\b|\bwhile\b/.test(code)) {
    add("Loop detected", "Check loop conditions and make sure they terminate as expected.", "info", 1);
  }

  if (!findings.some(item => item.severity === "error" || item.severity === "warning")) {
    add("No major style concerns detected", "This basic review did not find common high-priority issues.", "success", 1);
  }

  return findings;
}

export default function CodeReviewCenter() {
  const [code, setCode] = useState(sampleCode);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [reviewed, setReviewed] = useState(false);

  const runReview = () => {
    setFindings(reviewPython(code));
    setReviewed(true);
  };

  const resetReview = () => {
    setCode(sampleCode);
    setFindings([]);
    setReviewed(false);
  };

  const errors = findings.filter(item => item.severity === "error").length;
  const warnings = findings.filter(item => item.severity === "warning").length;
  const score = reviewed
    ? Math.max(0, Math.min(100, 100 - errors * 25 - warnings * 10))
    : 0;

  return (
    <section className="cv-review">
      <div className="cv-review-heading">
        <div>
          <span className="cv-review-eyebrow">STAGE 22 · DEVELOPER TOOLS</span>
          <h2><ShieldCheck size={25} /> Python Code Review Center</h2>
          <p>Review your Python code and discover opportunities to improve it.</p>
        </div>
        <span className="cv-review-status">LOCAL ANALYSIS</span>
      </div>

      <div className="cv-review-layout">
        <div className="cv-review-editor">
          <div className="cv-review-toolbar">
            <span><Code2 size={16} /> main.py</span>
            <span>PYTHON</span>
          </div>

          <textarea
            value={code}
            onChange={event => {
              setCode(event.target.value);
              setReviewed(false);
            }}
            spellCheck={false}
            aria-label="Python code to review"
            placeholder="Write or paste your Python code here..."
          />

          <div className="cv-review-actions">
            <button className="cv-review-primary" onClick={runReview}>
              <Search size={16} /> Review My Code
            </button>
            <button className="cv-review-secondary" onClick={resetReview}>
              <RotateCcw size={16} /> Reset
            </button>
          </div>
        </div>

        <div className="cv-review-results">
          <div className="cv-review-score">
            <div>
              <span className="cv-review-eyebrow">CODE QUALITY SCORE</span>
              <h3>{reviewed ? `${score}/100` : "--/100"}</h3>
              <p>{reviewed ? "Based on detected review findings" : "Run a review to see your score"}</p>
            </div>
            <ShieldCheck size={38} />
          </div>

          <div className="cv-review-stats">
            <div><strong>{errors}</strong><span>Errors</span></div>
            <div><strong>{warnings}</strong><span>Warnings</span></div>
            <div><strong>{findings.filter(item => item.severity === "success").length}</strong><span>Good practices</span></div>
          </div>

          <h3 className="cv-review-findings-title">Review Findings</h3>

          {!reviewed ? (
            <div className="cv-review-empty">
              <Search size={28} />
              <p>Your review results will appear here.</p>
            </div>
          ) : (
            <div className="cv-review-findings">
              {findings.map((item, index) => (
                <div className="cv-review-finding" key={`${item.title}-${index}`}>
                  <div className={`cv-review-finding-icon ${item.severity}`}>
                    {item.severity === "error" || item.severity === "warning"
                      ? <AlertTriangle size={17} />
                      : item.severity === "success"
                        ? <CheckCircle2 size={17} />
                        : <Lightbulb size={17} />}
                  </div>
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.detail}</p>
                    <span>Line {item.line}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <p className="cv-review-disclaimer">
        Note: This is a lightweight local code-quality review, not a full Python compiler,
        security audit, or AI-powered code reviewer. Run your code and tests to verify correctness.
      </p>
    </section>
  );
}

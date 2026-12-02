import { useState } from "react";

type Finding = {
  line: number;
  title: string;
  detail: string;
  fix: string;
  severity: "error" | "warning" | "info";
};

const starterCode = `def greet(name)
    print("Hello", name)

greet("Python")`;

export default function DebuggingCenter() {
  const [code, setCode] = useState(starterCode);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [checked, setChecked] = useState(false);

  function analyzeCode() {
    const lines = code.split("\n");
    const results: Finding[] = [];

    lines.forEach((line, index) => {
      const trimmed = line.trim();
      const number = index + 1;

      if (/^(if|elif|else|for|while|def|class|try|except|finally|with)\b/.test(trimmed) &&
          !trimmed.endsWith(":") && !trimmed.startsWith("#")) {
        results.push({
          line: number,
          title: "Possible missing colon",
          detail: "This Python statement usually needs a colon at the end.",
          fix: "Add : to the end of the statement.",
          severity: "error"
        });
      }

      if (/\bprint\s*\(/.test(trimmed) && !trimmed.startsWith("#")) {
        results.push({
          line: number,
          title: "Print statement found",
          detail: "This line prints information to the output.",
          fix: "This is allowed. Remove it only if you do not need the output.",
          severity: "info"
        });
      }

      if (/\beval\s*\(|\bexec\s*\(/.test(trimmed)) {
        results.push({
          line: number,
          title: "Dynamic code execution",
          detail: "eval() or exec() can execute dynamically supplied code.",
          fix: "Avoid these functions when possible. Use safer, explicit logic.",
          severity: "warning"
        });
      }

      if (/^\s*except\s*:/.test(line)) {
        results.push({
          line: number,
          title: "Broad exception handler",
          detail: "A bare except can hide unexpected programming errors.",
          fix: "Catch a specific exception, such as ValueError or TypeError.",
          severity: "warning"
        });
      }

      if (line.length > 100) {
        results.push({
          line: number,
          title: "Long line",
          detail: "This line contains more than 100 characters.",
          fix: "Consider splitting the expression into smaller, readable lines.",
          severity: "info"
        });
      }

      if (/^\s*import\s+\*/.test(line)) {
        results.push({
          line: number,
          title: "Wildcard import",
          detail: "Wildcard imports can make it unclear where names come from.",
          fix: "Import only the names your program needs.",
          severity: "warning"
        });
      }
    });

    if (!code.trim()) {
      results.push({
        line: 1,
        title: "No code provided",
        detail: "The editor is empty.",
        fix: "Enter some Python code and analyze it again.",
        severity: "warning"
      });
    }

    setFindings(results);
    setChecked(true);
  }

  const errors = findings.filter(item => item.severity === "error").length;
  const warnings = findings.filter(item => item.severity === "warning").length;

  return (
    <section className="cv24-panel">
      <div className="cv24-heading">
        <div>
          <span className="cv24-kicker">STAGE 24</span>
          <h2>Python Debugging Center</h2>
          <p>Inspect your code and learn how to improve it.</p>
        </div>
        <span className="cv24-icon">⌕</span>
      </div>

      <div className="cv24-layout">
        <div className="cv24-editor">
          <div className="cv24-editor-top">
            <span>PYTHON EDITOR</span>
            <button onClick={() => { setCode(starterCode); setFindings([]); setChecked(false); }}>
              Reset example
            </button>
          </div>
          <textarea
            spellCheck={false}
            value={code}
            onChange={event => { setCode(event.target.value); setChecked(false); }}
            aria-label="Python code to debug"
          />
          <button className="cv24-primary" onClick={analyzeCode}>
            Analyze Python Code
          </button>
        </div>

        <div className="cv24-results">
          <h3>Analysis results</h3>
          {!checked ? (
            <div className="cv24-empty">
              <span>⌕</span>
              <p>Your code analysis will appear here.</p>
              <small>This is a lightweight rule-based checker, not a full Python compiler.</small>
            </div>
          ) : (
            <>
              <div className="cv24-stats">
                <div><strong>{errors}</strong><small>Errors</small></div>
                <div><strong>{warnings}</strong><small>Warnings</small></div>
                <div><strong>{findings.length}</strong><small>Findings</small></div>
              </div>
              {findings.length === 0 ? (
                <div className="cv24-success">✓ No issues detected by these checks.</div>
              ) : (
                <div className="cv24-findings">
                  {findings.map((item, index) => (
                    <article className="cv24-finding" key={`${item.line}-${index}`}>
                      <div className="cv24-finding-title">
                        <strong>{item.title}</strong>
                        <span className={`cv24-tag ${item.severity}`}>{item.severity}</span>
                      </div>
                      <small>Line {item.line}</small>
                      <p>{item.detail}</p>
                      <p className="cv24-fix"><b>Suggested fix:</b> {item.fix}</p>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

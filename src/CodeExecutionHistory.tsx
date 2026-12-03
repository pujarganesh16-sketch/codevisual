import { useDeferredValue, useMemo, useState } from "react";
import { runPythonTask } from "./pythonRuntime";
import {
  History,
  Play,
  Search,
  Trash2,
  Clock3,
  CheckCircle2,
  XCircle,
  Code2,
  RotateCcw,
  Terminal
} from "lucide-react";

type RunRecord = {
  id: number;
  code: string;
  output: string;
  success: boolean;
  createdAt: number;
};

const STORAGE_KEY = "codevisual-stage23-history";

const starterCode = `name = "CODEVISUAL"
numbers = [10, 20, 30, 40]

total = sum(numbers)
average = total / len(numbers)

print("Welcome to", name)
print("Total:", total)
print("Average:", average)`;

function readHistory(): RunRecord[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed as RunRecord[];
    }
  } catch (error) {
    console.warn("Could not load Stage 23 history.", error);
  }
  return [];
}

export default function CodeExecutionHistory() {
  const [code, setCode] = useState(starterCode);
  const [history, setHistory] = useState<RunRecord[]>(readHistory);
  const [search, setSearch] = useState("");
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState("Your Python output will appear here.");
  const [status, setStatus] = useState("Ready");
  const [selectedId, setSelectedId] = useState<number | null>(null);


  const saveHistory = (records: RunRecord[]) => {
    setHistory(records);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      setOutput("Could not save history. Browser storage may be full.");
    }
  };

  const runCode = async () => {
    if (!code.trim() || running) return;

    setRunning(true);
    setStatus("Running Python...");
    setOutput("Starting Python runtime...");

    let resultText = "";
    let success: boolean;

    try {
      const result = await runPythonTask(code, {
        onOutput: (text) => {
          resultText += text;
        }
      });

      if (result) resultText += result + "\n";

      if (!resultText.trim()) {
        resultText = "Program completed successfully with no printed output.";
      }

      success = true;
      setStatus("Execution successful");
    } catch (error) {
      resultText += String(error);
      success = false;
      setStatus("Execution failed");
    }

    const record: RunRecord = {
      id: Date.now(),
      code,
      output: resultText.trim(),
      success,
      createdAt: Date.now()
    };

    const updated = [record, ...history].slice(0, 50);
    saveHistory(updated);
    setSelectedId(record.id);
    setOutput(resultText.trim());
    setRunning(false);
  };

  const reopenRecord = (record: RunRecord) => {
    setCode(record.code);
    setOutput(record.output);
    setStatus(record.success ? "Previous run successful" : "Previous run failed");
    setSelectedId(record.id);
  };

  const deleteRecord = (id: number) => {
    saveHistory(history.filter(item => item.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const clearHistory = () => {
    if (!window.confirm("Delete all saved execution history?")) return;
    saveHistory([]);
    setSelectedId(null);
    setOutput("History cleared.");
    setStatus("Ready");
  };

  const deferredSearch = useDeferredValue(search);
  const normalizedSearch = deferredSearch.trim().toLowerCase();
  const filteredHistory = useMemo(() => {
    if (!normalizedSearch) return history;
    return history.filter(item =>
      item.code.toLowerCase().includes(normalizedSearch) ||
      item.output.toLowerCase().includes(normalizedSearch)
    );
  }, [history, normalizedSearch]);

  const { successfulRuns, failedRuns, successRate } = useMemo(() => {
    const successful = history.filter(item => item.success).length;
    return {
      successfulRuns: successful,
      failedRuns: history.length - successful,
      successRate: history.length
        ? Math.round((successful / history.length) * 100)
        : 0
    };
  }, [history]);

  return (
    <section className="cv-history">
      <div className="cv-history-heading">
        <div>
          <span className="cv-history-eyebrow">STAGE 23 · DEVELOPER ANALYTICS</span>
          <h2><History size={25} /> Execution History & Analytics</h2>
          <p>Run Python, review previous executions and track your coding activity.</p>
        </div>
        <span className="cv-history-status">LOCAL STORAGE</span>
      </div>

      <div className="cv-history-stats">
        <div><Code2 /><strong>{history.length}</strong><span>Total executions</span></div>
        <div><CheckCircle2 /><strong>{successfulRuns}</strong><span>Successful runs</span></div>
        <div><XCircle /><strong>{failedRuns}</strong><span>Failed runs</span></div>
        <div><Clock3 /><strong>{successRate}%</strong><span>Success rate</span></div>
      </div>

      <div className="cv-history-layout">
        <div className="cv-history-editor">
          <div className="cv-history-toolbar">
            <span><Code2 size={16} /> main.py</span>
            <span>PYTHON</span>
          </div>

          <textarea
            value={code}
            onChange={event => setCode(event.target.value)}
            spellCheck={false}
            aria-label="Python execution editor"
          />

          <div className="cv-history-actions">
            <button
              className="cv-history-run"
              onClick={runCode}
              disabled={running || !code.trim()}
            >
              <Play size={16} /> {running ? "Running..." : "Run Python"}
            </button>
            <button
              className="cv-history-reset"
              onClick={() => {
                setCode(starterCode);
                setOutput("Editor reset.");
                setStatus("Ready");
              }}
            >
              <RotateCcw size={16} /> Reset editor
            </button>
          </div>

          <div className="cv-history-output">
            <div className="cv-history-output-heading">
              <span><Terminal size={16} /> OUTPUT</span>
              <span>{status}</span>
            </div>
            <pre>{output}</pre>
          </div>
        </div>

        <div className="cv-history-list">
          <div className="cv-history-list-heading">
            <h3><History size={18} /> Previous executions</h3>
            <button onClick={clearHistory} disabled={!history.length}>
              <Trash2 size={15} /> Clear all
            </button>
          </div>

          <div className="cv-history-search">
            <Search size={16} />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search code or output..."
              aria-label="Search execution history"
            />
          </div>

          {filteredHistory.length === 0 ? (
            <div className="cv-history-empty">
              <History size={30} />
              <p>{history.length ? "No matching executions." : "No executions saved yet."}</p>
              <span>Run your Python code to create your first history record.</span>
            </div>
          ) : (
            <div className="cv-history-items">
              {filteredHistory.map(record => (
                <div
                  className={`cv-history-item ${selectedId === record.id ? "selected" : ""}`}
                  key={record.id}
                >
                  <button
                    className="cv-history-item-main"
                    onClick={() => reopenRecord(record)}
                  >
                    <span className={record.success ? "cv-history-success" : "cv-history-failed"}>
                      {record.success ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
                    </span>
                    <span className="cv-history-item-info">
                      <strong>{record.success ? "Successful execution" : "Failed execution"}</strong>
                      <small>{new Date(record.createdAt).toLocaleString()}</small>
                      <code>{record.code.trim().split("\n")[0].slice(0, 55)}</code>
                    </span>
                  </button>
                  <button
                    className="cv-history-delete"
                    onClick={() => deleteRecord(record.id)}
                    aria-label="Delete execution"
                    title="Delete execution"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <p className="cv-history-note">
        Your latest 50 executions are stored in this browser. Clearing browser storage
        can remove this history. Avoid running untrusted or potentially infinite code.
      </p>
    </section>
  );
}

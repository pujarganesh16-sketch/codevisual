import { useState } from "react";

type Kind = "bubble" | "selection" | "insertion" | "linear" | "binary";
type Step = { values: number[]; active: number[]; message: string; comparisons: number; moves: number };

export default function AlgorithmPlayground() {
  const [input, setInput] = useState("8, 3, 6, 1, 9, 4");
  const [target, setTarget] = useState("6");
  const [kind, setKind] = useState<Kind>("bubble");
  const [steps, setSteps] = useState<Step[]>([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const current = steps[index];
  const displayValues = current?.values ?? input.split(",").map(Number).filter(Number.isFinite);
  const displayMax = Math.max(1, ...displayValues.map(Math.abs));

  function resetPlayground() {
    setInput("8, 3, 6, 1, 9, 4");
    setTarget("6");
    setKind("bubble");
    setSteps([]);
    setIndex(0);
    setError("");
  }

  function run() {
    const parsed = input.split(",").map(v => Number(v.trim()));
    if (!input.trim() || parsed.some(v => !Number.isFinite(v)) || parsed.length > 16) {
      setError("Enter 1 to 16 valid numbers separated by commas.");
      return;
    }
    if ((kind === "linear" || kind === "binary") && !Number.isFinite(Number(target))) {
      setError("Enter a valid search target.");
      return;
    }

    setError("");
    const a = kind === "binary" ? [...parsed].sort((x, y) => x - y) : [...parsed];
    let comparisons = 0;
    let moves = 0;
    const history: Step[] = [];

    const add = (active: number[], message: string) => {
      history.push({ values: [...a], active, message, comparisons, moves });
    };

    add([], kind === "binary" ? "Binary Search uses a sorted copy of your input." : "Input loaded. Follow the execution one step at a time.");

    if (kind === "bubble") {
      for (let i = 0; i < a.length - 1; i++) {
        for (let j = 0; j < a.length - i - 1; j++) {
          comparisons++;
          add([j, j + 1], `Compare ${a[j]} with ${a[j + 1]}.`);
          if (a[j] > a[j + 1]) {
            [a[j], a[j + 1]] = [a[j + 1], a[j]];
            moves++;
            add([j, j + 1], "Swap neighboring values.");
          }
        }
      }
      add([], "Bubble Sort completed.");
    } else if (kind === "selection") {
      for (let i = 0; i < a.length - 1; i++) {
        let min = i;
        for (let j = i + 1; j < a.length; j++) {
          comparisons++;
          add([min, j], `Compare ${a[min]} with ${a[j]}.`);
          if (a[j] < a[min]) min = j;
        }
        if (min !== i) {
          [a[i], a[min]] = [a[min], a[i]];
          moves++;
          add([i, min], `Move ${a[i]} to sorted position ${i}.`);
        }
      }
      add([], "Selection Sort completed.");
    } else if (kind === "insertion") {
      for (let i = 1; i < a.length; i++) {
        const key = a[i];
        let j = i - 1;
        while (j >= 0) {
          comparisons++;
          add([j, j + 1], `Compare ${a[j]} with ${key}.`);
          if (a[j] <= key) break;
          a[j + 1] = a[j];
          moves++;
          add([j, j + 1], "Shift the larger value right.");
          j--;
        }
        a[j + 1] = key;
        add([j + 1], `Insert ${key} into its sorted position.`);
      }
      add([], "Insertion Sort completed.");
    } else {
      let low = 0;
      let high = a.length - 1;
      let found = false;
      while (low <= high) {
        const mid = kind === "binary" ? Math.floor((low + high) / 2) : low;
        comparisons++;
        add([mid], `Check ${a[mid]} against target ${target}.`);
        if (a[mid] === Number(target)) {
          found = true;
          add([mid], `Target ${target} found at index ${mid}.`);
          break;
        }
        if (kind === "linear") low++;
        else if (a[mid] < Number(target)) low = mid + 1;
        else high = mid - 1;
      }
      if (!found) add([], `Target ${target} was not found.`);
    }

    setSteps(history);
    setIndex(0);
  }

  return (
    <section className="cv49-page">
      <header className="cv49-heading">
        <div><span className="cv49-kicker">EXPERIMENT • TEST • COMPARE</span><h1>Algorithm Playground</h1><p>Run algorithms with your own data and inspect every operation.</p></div>
        <span className="cv49-live">● EXPERIMENT MODE</span>
      </header>

      <div className="cv49-panel cv49-play-controls">
        <div className="cv49-inputs">
          <label>Algorithm
            <select value={kind} onChange={e => { setKind(e.target.value as Kind); setSteps([]); setIndex(0); }}>
              <option value="bubble">Bubble Sort</option>
              <option value="selection">Selection Sort</option>
              <option value="insertion">Insertion Sort</option>
              <option value="linear">Linear Search</option>
              <option value="binary">Binary Search</option>
            </select>
          </label>
          <label className="cv49-wide-input">Custom data
            <input value={input} onChange={e => setInput(e.target.value)} placeholder="8, 3, 6, 1, 9" />
          </label>
          {(kind === "linear" || kind === "binary") && (
            <label>Target<input value={target} onChange={e => setTarget(e.target.value)} /></label>
          )}
          <button className="cv49-primary" onClick={run}>▶ Run algorithm</button>
        </div>
        {error && <p className="cv49-error">{error}</p>}
      </div>

      <div className="cv49-grid">
        <div className="cv49-panel">
          <div className="cv49-panel-head">
            <div><span className="cv49-kicker">STEP INSPECTOR</span><h2>Execution timeline</h2></div>
            <span className="cv49-step-count">{steps.length ? `${index + 1} / ${steps.length}` : "NOT STARTED"}</span>
          </div>

          <div className="cv49-bars">
            {displayValues.map((value, i) => (
              <div className="cv49-bar-column" key={i}>
                <strong>{value}</strong>
                <div className={`cv49-bar ${current?.active.includes(i) ? "active" : ""}`} style={{ height: `${Math.max(12, Math.abs(value) / displayMax * 155)}px` }} />
                <small>{i}</small>
              </div>
            ))}
          </div>

          <div className="cv49-message">
            <span>EXECUTION TRACE</span>
            <p>{current?.message ?? "Run an algorithm to generate the execution trace."}</p>
          </div>

          <div className="cv49-controls">
            <button disabled={!steps.length || index === 0} onClick={() => setIndex(v => v - 1)}>← Previous</button>
            <button className="cv49-primary" disabled={!steps.length || index >= steps.length - 1} onClick={() => setIndex(v => v + 1)}>Next Step →</button>
            <button onClick={resetPlayground}>Reset Workspace</button>
          </div>

          <div className="cv49-progress"><div style={{ width: `${steps.length ? ((index + 1) / steps.length) * 100 : 0}%` }} /></div>
        </div>

        <aside className="cv49-panel cv49-side-panel">
          <span className="cv49-kicker">LIVE METRICS</span>
          <h2>Performance counters</h2>
          <div className="cv49-metrics">
            <div><strong>{current?.comparisons ?? 0}</strong><span>Comparisons</span></div>
            <div><strong>{current?.moves ?? 0}</strong><span>Moves</span></div>
          </div>
          <h3>Experiment notes</h3>
          <p>Comparisons count value checks. Moves count swaps or shifts performed during sorting.</p>
          <p className="cv49-tip">Try the same input with Bubble Sort, Selection Sort, and Insertion Sort. Compare the operations needed to finish.</p>
        </aside>
      </div>
    </section>
  );
}



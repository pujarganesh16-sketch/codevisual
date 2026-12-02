import { useState } from "react";

type Kind = "bubble" | "selection" | "insertion" | "linear" | "binary";
type Step = {
  values: number[];
  active: number[];
  sorted: number[];
  message: string;
  comparisons: number;
  swaps: number;
};

const descriptions: Record<Kind, { title: string; idea: string; best: string; average: string; worst: string; space: string }> = {
  bubble: { title: "Bubble Sort", idea: "Repeatedly compare neighboring values and swap them when they are out of order.", best: "O(n)", average: "O(n²)", worst: "O(n²)", space: "O(1)" },
  selection: { title: "Selection Sort", idea: "Find the smallest remaining value and move it into its final position.", best: "O(n²)", average: "O(n²)", worst: "O(n²)", space: "O(1)" },
  insertion: { title: "Insertion Sort", idea: "Build a sorted section by inserting each new value into its correct position.", best: "O(n)", average: "O(n²)", worst: "O(n²)", space: "O(1)" },
  linear: { title: "Linear Search", idea: "Check each element from left to right until the target is found.", best: "O(1)", average: "O(n)", worst: "O(n)", space: "O(1)" },
  binary: { title: "Binary Search", idea: "Check the middle value and repeatedly eliminate half of the search range. The input must be sorted.", best: "O(1)", average: "O(log n)", worst: "O(log n)", space: "O(1)" }
};

function createSteps(kind: Kind, source: number[], target: number): Step[] {
  const a = [...source];
  const steps: Step[] = [];
  let comparisons = 0;
  let swaps = 0;

  const add = (active: number[], sorted: number[], message: string) => {
    steps.push({
      values: [...a],
      active: [...active],
      sorted: [...sorted],
      message,
      comparisons,
      swaps
    });
  };

  add([], [], "Ready. Move forward one step at a time.");

  if (kind === "bubble") {
    const done: number[] = [];
    for (let i = 0; i < a.length - 1; i++) {
      for (let j = 0; j < a.length - i - 1; j++) {
        comparisons++;
        add([j, j + 1], done, `Compare ${a[j]} and ${a[j + 1]}.`);
        if (a[j] > a[j + 1]) {
          [a[j], a[j + 1]] = [a[j + 1], a[j]];
          swaps++;
          add([j, j + 1], done, "Swap the two values. The larger value moves right.");
        }
      }
      done.push(a.length - 1 - i);
      add([], done, "The largest remaining value has reached its final position.");
    }
  } else if (kind === "selection") {
    const done: number[] = [];
    for (let i = 0; i < a.length - 1; i++) {
      let min = i;
      for (let j = i + 1; j < a.length; j++) {
        comparisons++;
        add([min, j], done, `Compare ${a[min]} with ${a[j]}.`);
        if (a[j] < a[min]) {
          min = j;
          add([min], done, `${a[min]} is the new minimum.`);
        }
      }
      if (min !== i) {
        [a[i], a[min]] = [a[min], a[i]];
        swaps++;
        add([i, min], done, `Place ${a[i]} into sorted position ${i}.`);
      }
      done.push(i);
    }
  } else if (kind === "insertion") {
    for (let i = 1; i < a.length; i++) {
      const key = a[i];
      let j = i - 1;
      add([i], [], `Take ${key} as the next value to insert.`);
      while (j >= 0) {
        comparisons++;
        add([j, j + 1], [], `Compare ${a[j]} with ${key}.`);
        if (a[j] <= key) break;
        a[j + 1] = a[j];
        swaps++;
        add([j, j + 1], [], "Shift the larger value one position right.");
        j--;
      }
      a[j + 1] = key;
      add([j + 1], [], `Insert ${key} at index ${j + 1}.`);
    }
  } else {
    if (kind === "binary") {
      a.sort((x, y) => x - y);
      add([], [], "Binary Search needs sorted data. The array has been sorted.");
    }

    let low = 0;
    let high = a.length - 1;
    let found = false;

    while (low <= high) {
      const mid = kind === "binary" ? Math.floor((low + high) / 2) : low;
      comparisons++;
      add([mid], [], `Check ${a[mid]} against target ${target}.`);

      if (a[mid] === target) {
        found = true;
        add([mid], [mid], `Found ${target} at index ${mid}!`);
        break;
      }

      if (kind === "linear") low++;
      else if (a[mid] < target) low = mid + 1;
      else high = mid - 1;
    }

    if (!found) add([], [], `${target} was not found.`);
  }

  if (kind === "bubble" || kind === "selection" || kind === "insertion") {
    add([], a.map((_, i) => i), `${descriptions[kind].title} completed. The array is sorted.`);
  }

  return steps;
}

export default function AlgorithmVisualizer() {
  const [kind, setKind] = useState<Kind>("bubble");
  const [input, setInput] = useState("8, 3, 6, 1, 9, 2, 5");
  const [target, setTarget] = useState("6");
  const [steps, setSteps] = useState<Step[]>([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");

  const current = steps[index];
  const info = descriptions[kind];
  const values = current?.values ?? [8, 3, 6, 1, 9, 2, 5];

  function start() {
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
    setSteps(createSteps(kind, parsed, Number(target)));
    setIndex(0);
  }

  function resetVisualizer() {
    setKind("bubble");
    setInput("8, 3, 6, 1, 9, 2, 5");
    setTarget("6");
    setSteps([]);
    setIndex(0);
    setError("");
  }

  function choose(value: Kind) {
    setKind(value);
    setSteps([]);
    setIndex(0);
    setError("");
  }

  return (
    <section className="cv49-page">
      <header className="cv49-heading">
        <div>
          <span className="cv49-kicker">INTERACTIVE COMPUTER SCIENCE LAB</span>
          <h1>Algorithm Visualizer</h1>
          <p>Explore algorithms through animated, step-by-step execution.</p>
        </div>
        <span className="cv49-live">● LIVE SIMULATION</span>
      </header>

      <div className="cv49-tabs">
        {(["bubble", "selection", "insertion", "linear", "binary"] as Kind[]).map(k =>
          <button key={k} className={kind === k ? "active" : ""} onClick={() => choose(k)}>
            {descriptions[k].title}
          </button>
        )}
      </div>

      <div className="cv49-grid">
        <div className="cv49-panel">
          <div className="cv49-panel-head">
            <div><span className="cv49-kicker">VISUAL SIMULATION</span><h2>{info.title}</h2></div>
            <span className="cv49-step-count">{current ? `STEP ${index + 1} / ${steps.length}` : "READY"}</span>
          </div>

          <div className="cv49-inputs">
            <label>Array values
              <input value={input} onChange={e => setInput(e.target.value)} placeholder="8, 3, 6, 1, 9" />
            </label>
            {(kind === "linear" || kind === "binary") && (
              <label>Search target
                <input value={target} onChange={e => setTarget(e.target.value)} />
              </label>
            )}
            <button className="cv49-primary" onClick={start}>Generate simulation</button>
          </div>

          {error && <p className="cv49-error">{error}</p>}

          <div className="cv49-bars">
            {values.map((value, i) => {
              const max = Math.max(1, ...values.map(Math.abs));
              return (
                <div className="cv49-bar-column" key={i}>
                  <strong>{value}</strong>
                  <div
                    className={`cv49-bar ${current?.active.includes(i) ? "active" : ""} ${current?.sorted.includes(i) ? "sorted" : ""}`}
                    style={{ height: `${Math.max(12, Math.abs(value) / max * 155)}px` }}
                  />
                  <small>{i}</small>
                </div>
              );
            })}
          </div>

          <div className="cv49-legend">
            <span><i className="active" /> Comparing</span>
            <span><i className="sorted" /> Sorted / found</span>
            <span><i /> Normal</span>
          </div>

          <div className="cv49-message">
            <span>WHAT IS HAPPENING?</span>
            <p>{current?.message ?? "Choose an algorithm and generate a simulation."}</p>
          </div>

          <div className="cv49-controls">
            <button disabled={!steps.length || index === 0} onClick={() => setIndex(v => Math.max(0, v - 1))}>← Previous</button>
            <button className="cv49-primary" disabled={!steps.length || index >= steps.length - 1} onClick={() => setIndex(v => Math.min(steps.length - 1, v + 1))}>Next Step →</button>
            <button onClick={resetVisualizer}>Reset</button>
          </div>
        </div>

        <aside className="cv49-panel cv49-side-panel">
          <span className="cv49-kicker">ALGORITHM GUIDE</span>
          <h2>How it works</h2>
          <p>{info.idea}</p>
          <h3>Complexity analysis</h3>
          <div className="cv49-complexity">
            <span>Best case</span><strong>{info.best}</strong>
            <span>Average case</span><strong>{info.average}</strong>
            <span>Worst case</span><strong>{info.worst}</strong>
            <span>Extra space</span><strong>{info.space}</strong>
          </div>
          <h3>Simulation metrics</h3>
          <div className="cv49-metrics">
            <div><strong>{current?.comparisons ?? 0}</strong><span>Comparisons</span></div>
            <div><strong>{current?.swaps ?? 0}</strong><span>Moves / swaps</span></div>
          </div>
          <p className="cv49-tip">Try the same input with different algorithms and compare their operations.</p>
        </aside>
      </div>
    </section>
  );
}



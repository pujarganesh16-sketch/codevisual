import { useState } from "react";

type Kind = "stack" | "queue" | "array" | "linked" | "hash" | "bst" | "heap";

const descriptions: Record<Kind, string> = {
  stack: "Last In, First Out. The newest element is removed first.",
  queue: "First In, First Out. The oldest element is removed first.",
  array: "An indexed collection of elements stored in sequence.",
  linked: "A sequence of nodes where each node connects to the next.",
  hash: "A hash function maps a key into a bucket for fast lookup.",
  bst: "A Binary Search Tree places smaller values left and larger values right.",
  heap: "A Min Heap keeps its smallest value at the root."
};

export default function DataStructureVisualizer() {
  const [kind, setKind] = useState<Kind>("stack");
  const [items, setItems] = useState<number[]>([10, 20, 30]);
  const [input, setInput] = useState("40");
  const [message, setMessage] = useState("Choose an operation to explore this structure.");
  const [history, setHistory] = useState<string[]>(["Your data structure lab is ready."]);
  const [found, setFound] = useState<number | null>(null);

  function record(next: number[], text: string) {
    setItems(next);
    setMessage(text);
    setHistory(old => [text, ...old].slice(0, 6));
    setFound(null);
  }

  function choose(next: Kind) {
    setKind(next);
    setItems([10, 20, 30]);
    setMessage(`${next.toUpperCase()} initialized. Try an operation.`);
    setHistory([`${next.toUpperCase()} structure initialized.`]);
    setFound(null);
  }

  function insert() {
    const value = Number(input);
    if (!input.trim() || !Number.isFinite(value)) {
      setMessage("Enter a valid number first.");
      return;
    }
    if (items.length >= 14) {
      setMessage("This demo supports up to 14 values.");
      return;
    }
    const next = [...items, value];
    if (kind === "bst" || kind === "heap") next.sort((a, b) => a - b);
    const bucket = ((value % 5) + 5) % 5;
    record(next, kind === "hash"
      ? `Inserted ${value}. Its demonstration hash bucket is ${bucket}.`
      : `${kind === "stack" ? "Pushed" : kind === "queue" ? "Enqueued" : "Inserted"} ${value} into the ${kind}.`);
  }

  function remove() {
    if (!items.length) {
      setMessage("The structure is empty.");
      return;
    }
    const next = [...items];
    const removed = kind === "stack" || kind === "array" || kind === "hash" ? next.pop()! : next.shift()!;
    record(next, `Removed ${removed} from the ${kind}.`);
  }

  function search() {
    const value = Number(input);
    if (!input.trim() || !Number.isFinite(value)) {
      setMessage("Enter a valid search value.");
      return;
    }
    const position = items.indexOf(value);
    setFound(position);
    const text = position >= 0 ? `Found ${value} at index ${position}.` : `${value} was not found.`;
    setMessage(text);
    setHistory(old => [text, ...old].slice(0, 6));
  }

  function reset() {
    setItems([10, 20, 30]);
    setInput("40");
    setFound(null);
    setMessage(`${kind.toUpperCase()} restored. Try an operation.`);
    setHistory([`${kind.toUpperCase()} reset complete.`]);
  }

  return (
    <section className="cv49-page">
      <header className="cv49-heading">
        <div><span className="cv49-kicker">INTERACTIVE DATA STRUCTURE LAB</span><h1>Data Structures Explorer</h1><p>Build, modify, search, and understand core data structures.</p></div>
        <span className="cv49-live">● INTERACTIVE</span>
      </header>

      <div className="cv49-tabs">
        {(["stack", "queue", "array", "linked", "hash", "bst", "heap"] as Kind[]).map(k =>
          <button key={k} className={kind === k ? "active" : ""} onClick={() => choose(k)}>
            {({ stack: "Stack", queue: "Queue", array: "Array", linked: "Linked List", hash: "Hash Table", bst: "Binary Search Tree", heap: "Min Heap" })[k]}
          </button>
        )}
      </div>

      <div className="cv49-grid">
        <div className="cv49-panel">
          <div className="cv49-panel-head">
            <div><span className="cv49-kicker">STRUCTURE VISUALIZATION</span><h2>{kind.toUpperCase()}</h2></div>
            <span className="cv49-step-count">{items.length} ITEMS</span>
          </div>
          <p className="cv49-description">{descriptions[kind]}</p>

          <div className={`cv49-structure-view ${kind}`}>
            {items.length ? items.map((value, index) => (
              <div className="cv49-node-wrap" key={`${index}-${value}`}>
                <div className={`cv49-node ${found === index ? "found" : ""}`}>
                  <strong>{value}</strong>
                  {kind === "linked" && <small>node</small>}
                </div>
                <small className="cv49-node-index">
                  {kind === "stack" ? (index === items.length - 1 ? "TOP" : `#${index}`)
                    : kind === "queue" ? (index === 0 ? "FRONT" : index === items.length - 1 ? "REAR" : `#${index}`)
                    : `INDEX ${index}`}
                </small>
                {kind === "linked" && index < items.length - 1 && <span className="cv49-link-arrow">→</span>}
              </div>
            )) : <p className="cv49-empty">Empty structure. Insert a value to begin.</p>}
          </div>

          {(kind === "hash" || kind === "bst" || kind === "heap") && (
            <div className="cv49-hash-note">
              {kind === "hash" ? "Hash table: this demonstration calculates a bucket using value modulo 5. Values are displayed in insertion order."
                : kind === "bst" ? "Binary Search Tree: values are displayed in sorted order for this simplified learning view, not as a complete node-and-edge tree."
                : "Min Heap: values are displayed in level-order sequence. The smallest value is kept at the beginning in this simplified demonstration."}
            </div>
          )}

          <div className="cv49-inputs">
            <label>Value<input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") insert(); }} /></label>
            <button className="cv49-primary" onClick={insert}>＋ Insert</button>
            <button onClick={remove}>− Remove</button>
            <button onClick={search}>⌕ Search</button>
            <button onClick={reset}>Reset</button>
          </div>

          <div className="cv49-message"><span>OPERATION FEEDBACK</span><p>{message}</p></div>
        </div>

        <aside className="cv49-panel cv49-side-panel">
          <span className="cv49-kicker">QUICK REFERENCE</span>
          <h2>Structure information</h2>
          <div className="cv49-complexity">
            <span>Elements stored</span><strong>{items.length}</strong>
            <span>First value</span><strong>{items.length ? items[0] : "—"}</strong>
            <span>Last value</span><strong>{items.length ? items[items.length - 1] : "—"}</strong>
          </div>
          <h3>Recent operations</h3>
          <div className="cv49-history">{history.map((h, i) => <p key={i}>{h}</p>)}</div>
          <p className="cv49-tip">Experiment: insert values, search for an element, and remove an item. Compare how each structure behaves.</p>
        </aside>
      </div>
    </section>
  );
}


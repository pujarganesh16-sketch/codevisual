import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ALGORITHMS,
  DEFAULT_ALGORITHM_INPUT,
  complexityFor,
  createAlgorithmTrace,
  type AlgorithmCategory,
  type AlgorithmDefinition,
  type AlgorithmId,
  type Complexity,
  type AlgorithmInput,
  type AlgorithmStep,
  type AlgorithmTrace,
  type FibonacciMode,
  type GraphEdge,
  type VisualState,
} from "./algorithmEngine";

const GROUPS: Array<{ category: AlgorithmCategory; ids: AlgorithmId[] }> = [
  { category: "Searching", ids: ["linear-search", "binary-search"] },
  { category: "Sorting", ids: ["bubble-sort", "selection-sort", "insertion-sort", "merge-sort", "quick-sort"] },
  { category: "Mathematics", ids: ["euclidean-gcd", "sieve-of-eratosthenes"] },
  { category: "Recursion & DP", ids: ["fibonacci"] },
  { category: "Graphs", ids: ["breadth-first-search", "depth-first-search", "dijkstra"] },
];

const ARRAY_ALGORITHMS: AlgorithmId[] = [
  "linear-search", "binary-search", "bubble-sort", "selection-sort", "insertion-sort", "merge-sort", "quick-sort",
];
const SEARCH_ALGORITHMS: AlgorithmId[] = ["linear-search", "binary-search"];

const SPEEDS = [
  { label: "0.25×", interval: 1400 },
  { label: "0.5×", interval: 850 },
  { label: "1×", interval: 500 },
  { label: "1.5×", interval: 300 },
  { label: "2×", interval: 160 },
];

function isArrayAlgorithm(id: AlgorithmId) { return ARRAY_ALGORITHMS.includes(id); }
function isSearch(id: AlgorithmId) { return SEARCH_ALGORITHMS.includes(id); }

const ArrayView = memo(function ArrayView({
  state,
  search,
  initialValues,
  animationDuration,
}: {
  state: Extract<VisualState, { type: "array" }>;
  search: boolean;
  initialValues: number[];
  animationDuration: number;
}) {
  // The array keeps the same multiset of values during sorting. Assign each
  // occurrence a stable identity so React can preserve its DOM node as it moves.
  const initialIdsByValue = useMemo(() => {
    const ids = new Map<number, string[]>();
    const occurrences = new Map<number, number>();
    for (const value of initialValues) {
      const occurrence = occurrences.get(value) ?? 0;
      occurrences.set(value, occurrence + 1);
      const valueIds = ids.get(value) ?? [];
      valueIds.push(`${value}:${occurrence}`);
      ids.set(value, valueIds);
    }
    return ids;
  }, [initialValues]);

  const maxValue = useMemo(
    () => Math.max(1, ...initialValues.map((value) => Math.abs(value))),
    [initialValues],
  );
  const activeKey = state.active.join(",");
  const sortedKey = state.sorted.join(",");
  const rangeStart = state.range?.[0] ?? null;
  const rangeEnd = state.range?.[1] ?? null;
  const activeIndices = useMemo(() => new Set(activeKey ? activeKey.split(",").map(Number) : []), [activeKey]);
  const sortedIndices = useMemo(() => new Set(sortedKey ? sortedKey.split(",").map(Number) : []), [sortedKey]);
  const items = useMemo(() => {
    const occurrences = new Map<number, number>();
    return state.values.map((value, index) => {
      const occurrence = occurrences.get(value) ?? 0;
      occurrences.set(value, occurrence + 1);
      return {
        id: initialIdsByValue.get(value)?.[occurrence] ?? `fallback:${index}:${value}`,
        value,
        index,
        active: activeIndices.has(index),
        sorted: sortedIndices.has(index),
        inRange: rangeStart !== null && rangeEnd !== null && index >= rangeStart && index <= rangeEnd,
        outOfRange: rangeStart !== null && rangeEnd !== null && (index < rangeStart || index > rangeEnd),
        marker: state.pivotIndex === index,
        label: state.pivotIndex === index ? "pivot"
          : state.keyIndex === index ? "key"
            : state.low === index ? "low"
              : state.high === index ? "high"
                : state.mid === index ? "mid" : "",
      };
    });
  }, [
    state.values, rangeStart, rangeEnd, state.pivotIndex,
    state.keyIndex, state.low, state.high, state.mid,
    activeIndices, sortedIndices, initialIdsByValue,
  ]);
  const orderSignature = items.map((item) => item.id).join("|");
  const stageRef = useRef<HTMLDivElement | null>(null);
  const previousRectsRef = useRef<Map<string, number> | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const animatedElementsRef = useRef<HTMLElement[]>([]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    if (animationFrameRef.current !== null) {
      window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    // Finish any interrupted movement at its latest logical state before
    // measuring the next layout. This prevents stacked transforms on rapid steps.
    for (const element of animatedElementsRef.current) {
      element.style.transform = "";
      element.style.transition = "";
    }
    animatedElementsRef.current = [];

    const elements = Array.from(stage.querySelectorAll<HTMLElement>("[data-cv13-array-item]"));
    const nextRects = new Map<string, number>();
    for (const element of elements) {
      const id = element.dataset.cv13ArrayItem;
      if (id) nextRects.set(id, element.getBoundingClientRect().left);
    }

    const previousRects = previousRectsRef.current;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (previousRects && !reduceMotion) {
      const moving: HTMLElement[] = [];
      for (const element of elements) {
        const id = element.dataset.cv13ArrayItem;
        if (!id) continue;
        const before = previousRects.get(id);
        const after = nextRects.get(id);
        if (before === undefined || after === undefined) continue;
        const deltaX = before - after;
        if (Math.abs(deltaX) < 1) continue;
        element.style.setProperty("--cv13-move-duration", `${animationDuration}ms`);
        element.style.transition = "none";
        element.style.transform = `translate3d(${deltaX}px, 0, 0)`;
        moving.push(element);
      }
      if (moving.length) {
        // Commit the inverted positions before releasing them to their new slots.
        void stage.getBoundingClientRect();
        animatedElementsRef.current = moving;
        animationFrameRef.current = window.requestAnimationFrame(() => {
          for (const element of moving) {
            element.style.transition = "";
            element.style.transform = "";
          }
          animationFrameRef.current = null;
        });
      }
    }
    previousRectsRef.current = nextRects;

    return () => {
      if (animationFrameRef.current !== null) {
        window.cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      for (const element of animatedElementsRef.current) {
        element.style.transform = "";
        element.style.transition = "";
      }
      animatedElementsRef.current = [];
    };
  }, [orderSignature, animationDuration]);

  return (
    <div className="cv13-array-stage">
      {search && (
        <div className="cv13-pointer-strip">
          {state.target !== null && <span>Target <strong>{state.target}</strong></span>}
          {state.low !== null && <span>low <strong>{state.low}</strong></span>}
          {state.high !== null && <span>high <strong>{state.high}</strong></span>}
          {state.mid !== null && <span>mid <strong>{state.mid}</strong></span>}
          {state.resultIndex !== null && <span className="cv13-found">Found at index {state.resultIndex}</span>}
        </div>
      )}
      <div className="cv49-bars cv13-bars" ref={stageRef}>
        {items.map((item) => (
          <div
            className={`cv49-bar-column cv13-bar-column ${item.active ? "is-active" : ""} ${item.sorted ? "is-sorted" : ""} ${item.inRange ? "in-range" : ""} ${item.outOfRange ? "out-of-range" : ""}`}
            key={item.id}
            data-cv13-array-item={item.id}
          >
            <strong>{item.value}</strong>
            <div
              className={`cv49-bar ${item.active ? "active" : ""} ${item.sorted ? "sorted" : ""}`}
              style={{ height: `${Math.max(8, Math.abs(item.value) / maxValue * 150)}px` }}
              title={`Index ${item.index}: ${item.value}`}
            />
            <small>{item.index}</small>
            <span className="cv13-marker">{item.label}</span>
          </div>
        ))}
      </div>
      {state.auxiliary.length > 0 && <div className="cv13-merge-buffer"><span>Temporary merge buffer</span><div>{state.auxiliary.map((value, index) => <b key={`${index}-${value}`}>{value}</b>)}</div></div>}
      <div className="cv49-legend cv13-legend">
        <span><i className="active" /> Active / comparison</span>
        <span><i className="sorted" /> Sorted / result</span>
        {search && <span><i className="range" /> Search interval</span>}
        <span><i /> Other values</span>
      </div>
    </div>
  );
});

const GcdView = memo(function GcdView({ state }: { state: Extract<VisualState, { type: "gcd" }> }) {
  const lastDivision = state.rows[state.rows.length - 1];
  const equation = state.quotient === null
    ? `Current pair: (${state.a}, ${state.b})`
    : state.remainder === null
      ? `${state.a} = ${state.b} × ${state.quotient} + r`
      : `${lastDivision?.a} = ${lastDivision?.b} × ${lastDivision?.quotient} + ${lastDivision?.remainder}${lastDivision && (lastDivision.a !== state.a || lastDivision.b !== state.b) ? `  →  next pair (${state.a}, ${state.b})` : ""}`;
  return (
    <div className="cv13-math-stage">
      <div className="cv13-gcd-current">
        <div><span>Current a</span><strong>{state.a}</strong></div>
        <div className="cv13-gcd-operator">÷</div>
        <div><span>Current b</span><strong>{state.b}</strong></div>
        <div className="cv13-gcd-equals">=</div>
        <div><span>Quotient</span><strong>{state.quotient ?? "—"}</strong></div>
        <div className="cv13-gcd-equals">remainder</div>
        <div><span>Remainder</span><strong>{state.remainder ?? "—"}</strong></div>
      </div>
      <div className="cv13-gcd-equation">{equation}</div>
      <div className="cv13-table-wrap">
        <table className="cv13-table">
          <thead><tr><th>Round</th><th>a</th><th>b</th><th>q = a // b</th><th>r = a % b</th></tr></thead>
          <tbody>
            {state.rows.map((row, index) => <tr key={`${row.a}-${row.b}`}><td>{index + 1}</td><td>{row.a}</td><td>{row.b}</td><td>{row.quotient}</td><td>{row.remainder}</td></tr>)}
            {!state.rows.length && <tr><td colSpan={5} className="cv13-empty-cell">The first division appears when you advance the trace.</td></tr>}
          </tbody>
        </table>
      </div>
      {state.result !== null && <div className="cv13-result-ribbon">Greatest common divisor: <strong>{state.result}</strong></div>}
    </div>
  );
});

const SieveView = memo(function SieveView({ state }: { state: Extract<VisualState, { type: "sieve" }> }) {
  const primeKey = state.primes.join(",");
  const eliminatedKey = state.eliminated.join(",");
  const primeSet = useMemo(() => new Set(primeKey ? primeKey.split(",").map(Number) : []), [primeKey]);
  const eliminatedSet = useMemo(() => new Set(eliminatedKey ? eliminatedKey.split(",").map(Number) : []), [eliminatedKey]);
  const numbers = useMemo(() => Array.from({ length: state.limit - 1 }, (_, index) => index + 2), [state.limit]);
  return (
    <div className="cv13-math-stage">
      <div className="cv13-sieve-grid">
        {numbers.map((number) => {
          const isCurrent = number === state.currentPrime;
          const isMultiple = number === state.currentMultiple;
          const isEliminated = eliminatedSet.has(number);
          const isPrime = primeSet.has(number) && state.currentPrime === null;
          return (
            <div key={number} className={`cv13-sieve-cell ${isCurrent ? "current" : ""} ${isMultiple ? "multiple" : ""} ${isEliminated ? "eliminated" : ""} ${isPrime ? "prime" : ""}`}>
              <strong>{number}</strong>
              <small>{isMultiple ? "cross out" : isCurrent ? "candidate" : isEliminated ? "composite" : isPrime ? "prime" : ""}</small>
            </div>
          );
        })}
      </div>
      <div className="cv13-legend cv13-legend-block">
        <span><i className="current" /> Current candidate</span><span><i className="eliminated" /> Eliminated multiple</span><span><i className="prime" /> Confirmed prime</span>
      </div>
      <div className="cv13-prime-output"><span>{state.currentPrime === null ? `Prime numbers up to ${state.limit}` : `Numbers not yet eliminated (limit ${state.limit})`}</span><strong>{state.primes.join(", ") || "Not determined yet"}</strong></div>
    </div>
  );
});

const FibonacciComparison = memo(function FibonacciComparison({ n }: { n: number }) {
  const comparisons = useMemo(() => ( ["recursive", "memoization", "tabulation"] as FibonacciMode[]).map((mode) => {
    if (mode === "recursive" && n > 8) return { mode, result: null, calls: null, assignments: null };
    const trace = createAlgorithmTrace("fibonacci", { ...DEFAULT_ALGORITHM_INPUT, fibonacciN: n, fibonacciMode: mode });
    const lastStep = trace.steps[trace.steps.length - 1];
    return { mode, result: trace.result, calls: lastStep.stats.recursiveCalls, assignments: lastStep.stats.assignments };
  }), [n]);
  return (
    <div className="cv13-fib-comparison">
      <div className="cv13-subhead"><h4>Compare the three strategies</h4><small>Same n = {n} · measured trace operations</small></div>
      <div className="cv13-table-wrap"><table className="cv13-table">
        <thead><tr><th>Strategy</th><th>Recursive calls</th><th>Assignments</th><th>Result</th></tr></thead>
        <tbody>{comparisons.map((item) => <tr key={item.mode}>
          <td>{item.mode === "recursive" ? "Plain recursion" : item.mode === "memoization" ? "Memoization" : "Tabulation"}</td>
          <td>{item.calls === null ? "Capped at n ≤ 8" : item.calls.toLocaleString()}</td>
          <td>{item.assignments === null ? "—" : item.assignments.toLocaleString()}</td>
          <td>{item.result ?? "Not run"}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="cv13-muted">Plain recursion is intentionally capped at n = 8 because its repeated calls grow exponentially. The other two strategies are evaluated at the selected n.</p>
    </div>
  );
});

const FibonacciView = memo(function FibonacciView({ state }: { state: Extract<VisualState, { type: "fibonacci" }> }) {
  if (state.mode === "tabulation") {
    return (
      <div className="cv13-fib-stage">
        <p className="cv13-visual-caption">Bottom-up table · each cell is built from the two values before it.</p>
        <div className="cv13-fib-table">
          {state.table.map((value, index) => <div key={index} className={index === state.n && state.result !== null ? "final" : value !== null ? "filled" : ""}><small>F({index})</small><strong>{value ?? "·"}</strong></div>)}
        </div>
        <div className="cv13-fib-equation">F(n) = F(n − 1) + F(n − 2)</div>
        {state.n <= 1 && <p className="cv13-muted">The function returns from its base case before allocating the tabulation table.</p>}
        {state.result !== null && <div className="cv13-result-ribbon">F({state.n}) = <strong>{state.result}</strong></div>}
        <FibonacciComparison n={state.n} />
      </div>
    );
  }

  const visibleNodes = state.tree.slice(0, 110);
  return (
    <div className="cv13-fib-stage">
      <div className="cv13-fib-summary">
        <span>Recursive calls <strong>{state.tree.length}</strong></span>
        <span>Cached values <strong>{Object.keys(state.memo).length}</strong></span>
        <span>Selected call <strong>{state.currentNodeId ?? "—"}</strong></span>
      </div>
      <div className="cv13-fib-tree">
        {visibleNodes.map((node) => (
          <div className={`cv13-fib-node ${node.status === "done" ? "complete" : "calling"} ${node.cacheHit ? "cache-hit" : ""} ${node.id === state.currentNodeId ? "selected" : ""}`} key={node.id} style={{ marginLeft: `${Math.min(node.depth, 7) * 18}px` }}>
            <span className="cv13-fib-connector">{node.parentId === null ? "root" : `↳ #${node.parentId}`}</span>
            <strong>fib({node.n})</strong>
            <span>{node.status === "done" ? `= ${node.value}` : "calling"}</span>
            {node.cacheHit && <small>cached</small>}
          </div>
        ))}
        {state.tree.length > visibleNodes.length && <p className="cv13-muted">Showing the first {visibleNodes.length} call nodes of {state.tree.length}.</p>}
      </div>
      {state.mode === "memoization" && (
        <div className="cv13-memo-panel"><span>Memoization cache</span><div>{Object.entries(state.memo).sort(([a], [b]) => Number(a) - Number(b)).map(([key, value]) => <b key={key}>F({key}) = {value}</b>)}</div></div>
      )}
      {state.result !== null && <div className="cv13-result-ribbon">F({state.n}) = <strong>{state.result}</strong></div>}
      <FibonacciComparison n={state.n} />
    </div>
  );
});

const GraphView = memo(function GraphView({ state, algorithm }: { state: Extract<VisualState, { type: "graph" }>; algorithm: AlgorithmId }) {
  const dijkstra = algorithm === "dijkstra";
  const nodesKey = state.nodes.join("\u001f");
  const routeKey = state.shortestPath.join("\u001f");
  const visitedKey = state.visited.join("\u001f");
  const positions = useMemo(() => {
    const nodes = nodesKey ? nodesKey.split("\u001f") : [];
    const centerX = 310; const centerY = 145; const radius = nodes.length <= 4 ? 85 : 112;
    return new Map(nodes.map((node, index) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * index) / nodes.length;
      return [node, { x: centerX + Math.cos(angle) * radius, y: centerY + Math.sin(angle) * radius }];
    }));
  }, [nodesKey]);
  const routeEdges = useMemo(() => {
    const path = routeKey ? routeKey.split("\u001f") : [];
    return new Set(path.slice(1).map((node, index) => `${path[index]}-${node}`));
  }, [routeKey]);
  const visitedNodes = useMemo(() => new Set(visitedKey ? visitedKey.split("\u001f") : []), [visitedKey]);
  const pathNodes = useMemo(() => new Set(routeKey ? routeKey.split("\u001f") : []), [routeKey]);
  const selected = state.currentEdge ? `${state.currentEdge[0]}-${state.currentEdge[1]}` : "";
  const distances = state.distances;
  return (
    <div className="cv13-graph-stage">
      <svg className="cv13-graph-svg" viewBox="0 0 620 290" role="img" aria-label="Algorithm graph visualization">
        {state.edges.map((edge: GraphEdge, index) => {
          const from = positions.get(edge.from); const to = positions.get(edge.to);
          if (!from || !to) return null;
          const isActive = selected === `${edge.from}-${edge.to}` || selected === `${edge.to}-${edge.from}`;
          const isRoute = routeEdges.has(`${edge.from}-${edge.to}`) || routeEdges.has(`${edge.to}-${edge.from}`);
          return <g key={`${edge.from}-${edge.to}-${index}`}>
            <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} className={`cv13-graph-edge ${isRoute ? "route" : ""} ${isActive ? "active" : ""}`} />
            {dijkstra && <text x={(from.x + to.x) / 2} y={(from.y + to.y) / 2 - 8} className="cv13-edge-weight">{edge.weight}</text>}
          </g>;
        })}
        {state.nodes.map((node) => {
          const point = positions.get(node);
          if (!point) return null;
          const visited = visitedNodes.has(node);
          const current = state.currentVertex === node;
          const path = pathNodes.has(node);
          const distance = distances[node];
          return <g key={node}>
            <circle cx={point.x} cy={point.y} r="25" className={`cv13-graph-node ${visited ? "visited" : ""} ${current ? "current" : ""} ${path ? "path" : ""}`} />
            <text x={point.x} y={point.y + 5} textAnchor="middle" className="cv13-node-label">{node}</text>
            {dijkstra && <text x={point.x} y={point.y + 43} textAnchor="middle" className="cv13-distance-label">{Number.isFinite(distance) ? distance : "∞"}</text>}
          </g>;
        })}
      </svg>
      <div className="cv13-graph-legend"><span><i className="visited" /> Visited</span><span><i className="current" /> Current</span>{dijkstra && <span><i className="route" /> Shortest path</span>}</div>
      <div className="cv13-graph-panels">
        {!dijkstra ? <>
          <div><span>Traversal order</span><strong>{state.order.join(" → ") || "—"}</strong></div>
          {algorithm === "breadth-first-search"
            ? <div><span>Queue (front → back)</span><strong>{state.queue.join(" → ") || "empty"}</strong></div>
            : <div><span>Recursion stack (current path)</span><strong>{state.stack.join(" → ") || "empty"}</strong></div>}
        </> : <>
          <div><span>Priority queue (min first)</span><strong>{state.priorityQueue.map((entry) => `${entry.node}:${entry.distance}`).join(" · ") || "empty"}</strong></div>
          <div><span>Distances</span><strong>{state.nodes.map((node) => `${node}: ${Number.isFinite(distances[node]) ? distances[node] : "∞"}`).join("  ·  ")}</strong></div>
          <div><span>Final path to {state.destination}</span><strong>{state.shortestPath.join(" → ") || "Not resolved yet"}</strong></div>
        </>}
      </div>
    </div>
  );
});

const VisualizerStage = memo(function VisualizerStage({ step, algorithm, initialArray, animationDuration }: { step: AlgorithmStep; algorithm: AlgorithmId; initialArray: number[] | null; animationDuration: number }) {
  switch (step.state.type) {
    case "array": return <ArrayView state={step.state} search={isSearch(algorithm)} initialValues={initialArray ?? step.state.values} animationDuration={animationDuration} />;
    case "gcd": return <GcdView state={step.state} />;
    case "sieve": return <SieveView state={step.state} />;
    case "fibonacci": return <FibonacciView state={step.state} />;
    case "graph": return <GraphView state={step.state} algorithm={algorithm} />;
    default: return null;
  }
});

const PythonPanel = memo(function PythonPanel({ trace, step }: { trace: AlgorithmTrace; step: AlgorithmStep }) {
  const lines = useMemo(() => trace.definition.pythonCode.trimEnd().split("\n"), [trace.definition.pythonCode]);
  return (
    <div className="cv13-code-panel">
      <div className="cv13-code-head"><div><span className="cv49-kicker">TRACE-MAPPED PYTHON REFERENCE</span><h3>Python source</h3></div><span>LINE {step.codeLine}</span></div>
      <div className="cv13-code-scroll">
        <pre aria-label="Python implementation"><code>{lines.map((line, index) => <span key={index} className={`cv13-code-line ${step.codeLine === index + 1 ? "current" : ""}`}><i>{index + 1}</i><span>{line || " "}</span></span>)}</code></pre>
      </div>
      <p className="cv13-code-note">The deterministic visualization engine generates these states and maps each one to the corresponding line of this Python implementation. The displayed Python is a reference implementation, not a live Python runtime session.</p>
      <div className="cv13-current-explanation"><span>WHY THIS LINE?</span><p>{step.explanation}</p></div>
      <div className="cv13-variables"><div className="cv13-subhead"><h4>Current variables</h4><small>Snapshot at this step</small></div>
        {Object.entries(step.variables).map(([name, value]) => <div key={name}><code>{name}</code><strong>{value}</strong></div>)}
      </div>
    </div>
  );
});

const StatsPanel = memo(function StatsPanel({ step }: { step: AlgorithmStep }) {
  const entries = [
    ["Comparisons", step.stats.comparisons], ["Swaps", step.stats.swaps],
    ["Assignments", step.stats.assignments], ["Visited vertices", step.stats.visitedVertices],
    ["Recursive calls", step.stats.recursiveCalls], ["Distance updates", step.stats.distanceUpdates],
    ["Divisions", step.stats.divisions], ["Eliminated values", step.stats.eliminatedValues],
  ] as const;
  return <div className="cv13-stats-grid">{entries.map(([label, value]) => <div key={label}><strong>{value.toLocaleString()}</strong><span>{label}</span></div>)}</div>;
});

const LearningCard = memo(function LearningCard({ definition }: { definition: AlgorithmDefinition }) {
  return (
    <div className="cv13-learning-card">
      <div className="cv13-learning-heading"><div><span className="cv49-kicker">START WITH THE IDEA</span><h2>{definition.title}</h2><p>{definition.summary}</p></div><span className="cv13-category-pill">{definition.category}</span></div>
      <div className="cv13-learning-grid">
        <div><span>PROBLEM</span><p>{definition.guide.problem}</p></div>
        <div><span>WHY WE NEED IT</span><p>{definition.guide.why}</p></div>
        <div><span>CORE LOGIC</span><p>{definition.guide.logic}</p></div>
        <div><span>WHY IT WORKS</span><p>{definition.guide.correctness}</p></div>
        <div><span>LIMITATIONS</span><p>{definition.guide.limitations}</p></div>
        <div><span>REAL APPLICATIONS</span><p>{definition.guide.applications}</p></div>
      </div>
      <div className="cv13-example"><span>SMALL EXAMPLE</span><p>{definition.guide.example}</p></div>
    </div>
  );
});

const AlgorithmSidebar = memo(function AlgorithmSidebar({ algorithm, onSelect }: { algorithm: AlgorithmId; onSelect: (id: AlgorithmId) => void }) {
  return (
    <aside className="cv13-sidebar cv49-panel">
      <div className="cv13-sidebar-head"><span className="cv49-kicker">ALGORITHM LIBRARY</span><strong>13 learning modules</strong></div>
      {GROUPS.map((group) => <div className="cv13-nav-group" key={group.category}>
        <span className="cv13-nav-label">{group.category}</span>
        {group.ids.map((id) => <button key={id} className={algorithm === id ? "selected" : ""} onClick={() => onSelect(id)}><span>{ALGORITHMS[id].title}</span><small>{id === "fibonacci" ? "3 strategies" : ALGORITHMS[id].complexity.worst}</small></button>)}
      </div>)}
    </aside>
  );
});

const ComplexityPanel = memo(function ComplexityPanel({ complexity }: { complexity: Complexity }) {
  return (
    <div className="cv49-panel cv13-complexity-panel"><span className="cv49-kicker">THEORETICAL ANALYSIS</span><h3>Time and space complexity</h3><div className="cv49-complexity"><span>Best case</span><strong>{complexity.best}</strong><span>Average case</span><strong>{complexity.average}</strong><span>Worst case</span><strong>{complexity.worst}</strong><span>Auxiliary space</span><strong>{complexity.space}</strong></div><p>Big-O describes growth as input size increases. It is separate from the counters measured in this specific trace.</p></div>
  );
});

const IntroCards = memo(function IntroCards() {
  return (
    <div className="cv13-intro-row">
      <div className="cv13-intro-card"><span>LEARN</span><strong>Why it works</strong><p>Understand the problem, core idea, correctness, limits, and applications.</p></div>
      <div className="cv13-intro-card"><span>INSPECT</span><strong>Every operation</strong><p>Follow the same step in the visualization, variables, counters, and Python code.</p></div>
      <div className="cv13-intro-card"><span>COMPARE</span><strong>Measure the work</strong><p>Compare theoretical Big-O complexity with operations actually shown in this run.</p></div>
    </div>
  );
});

export default function AlgorithmVisualizer() {
  const [algorithm, setAlgorithm] = useState<AlgorithmId>("bubble-sort");
  const [input, setInput] = useState<AlgorithmInput>(DEFAULT_ALGORITHM_INPUT);
  const [trace, setTrace] = useState<AlgorithmTrace | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [speedIndex, setSpeedIndex] = useState(2);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const [arrayText, setArrayText] = useState(DEFAULT_ALGORITHM_INPUT.values.join(", "));
  const stepIndexRef = useRef(0);
  const playingRef = useRef(false);

  const commitStepIndex = useCallback((nextIndex: number) => {
    stepIndexRef.current = nextIndex;
    setStepIndex(nextIndex);
  }, []);
  const setPlayback = useCallback((nextPlaying: boolean) => {
    playingRef.current = nextPlaying;
    setPlaying(nextPlaying);
  }, []);

  const activeDefinition = ALGORITHMS[algorithm];
  const currentStep = trace?.steps[stepIndex] ?? null;
  const complexity = useMemo(() => complexityFor(algorithm, input.fibonacciMode), [algorithm, input.fibonacciMode]);
  const animationDuration = Math.min(220, Math.max(120, SPEEDS[speedIndex].interval * 0.5));

  useEffect(() => {
    if (!playing || !trace) return;
    let timer = 0;
    let cancelled = false;
    const lastIndex = trace.steps.length - 1;

    const scheduleNext = () => {
      timer = window.setTimeout(() => {
        if (cancelled || !playingRef.current) return;
        const nextIndex = Math.min(stepIndexRef.current + 1, lastIndex);
        commitStepIndex(nextIndex);
        if (nextIndex >= lastIndex) {
          setPlayback(false);
          return;
        }
        scheduleNext();
      }, SPEEDS[speedIndex].interval);
    };

    scheduleNext();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [playing, trace, speedIndex, commitStepIndex, setPlayback]);

  const selectAlgorithm = useCallback((id: AlgorithmId) => {
    setPlayback(false);
    setAlgorithm(id);
    setTrace(null);
    commitStepIndex(0);
    setError("");
  }, [commitStepIndex, setPlayback]);

  function updateInput<K extends keyof AlgorithmInput>(key: K, value: AlgorithmInput[K]) {
    setInput((current) => ({ ...current, [key]: value }));
    setTrace(null);
    setPlayback(false);
    commitStepIndex(0);
    setError("");
  }

  function generate() {
    setPlayback(false);
    try {
      let runInput = input;
      if (isArrayAlgorithm(algorithm)) {
        const tokens = arrayText.split(",").map((part) => part.trim());
        if (!arrayText.trim() || tokens.some((token) => !token)) throw new Error("Enter comma-separated whole numbers without empty values.");
        const values = tokens.map(Number);
        if (values.some((value) => !Number.isSafeInteger(value)) || values.length > 32) throw new Error("Enter 1–32 whole numbers. Each value must be a safe integer.");
        runInput = { ...input, values };
      }
      const built = createAlgorithmTrace(algorithm, runInput);
      setTrace(built);
      commitStepIndex(0);
      setError("");
    } catch (cause) {
      setTrace(null);
      commitStepIndex(0);
      setError(cause instanceof Error ? cause.message : "The selected algorithm could not be generated.");
    }
  }

  function togglePlayback() {
    if (playingRef.current) {
      setPlayback(false);
      return;
    }
    if (!trace) return;
    const lastIndex = trace.steps.length - 1;
    if (stepIndexRef.current >= lastIndex) {
      // Restart from the first recorded state. Do not skip that state when a
      // learner presses Play again after the previous run has completed.
      commitStepIndex(0);
      setPlayback(lastIndex > 0);
      return;
    }
    const nextIndex = Math.min(stepIndexRef.current + 1, lastIndex);
    // Advance on the click itself so Play feels immediate; the timer then owns
    // subsequent steps and is always cleaned up on pause or trace replacement.
    commitStepIndex(nextIndex);
    setPlayback(nextIndex < lastIndex);
  }

  function moveOneStep(direction: -1 | 1) {
    if (!trace) return;
    setPlayback(false);
    commitStepIndex(Math.max(0, Math.min(trace.steps.length - 1, stepIndexRef.current + direction)));
  }

  function resetPlayback() {
    setPlayback(false);
    commitStepIndex(0);
  }

  function randomizeArray() {
    const count = Math.max(6, Math.min(16, input.values.length || 8));
    const values = Array.from({ length: count }, () => Math.floor(Math.random() * 89) + 10);
    setInput((current) => ({ ...current, values }));
    setArrayText(values.join(", "));
    setTrace(null);
    setPlayback(false);
    commitStepIndex(0);
    setError("");
  }

  function updateArrayText(value: string) {
    // Keep raw editable text separate; parsing and validation happen only when the user generates a trace.
    setArrayText(value);
    setTrace(null);
    setPlayback(false);
    commitStepIndex(0);
    setError("");
  }

  const progress = trace && currentStep ? ((stepIndex + 1) / trace.steps.length) * 100 : 0;
  const currentStateLabel = currentStep ? `${stepIndex + 1} / ${trace?.steps.length ?? 0}` : "NOT GENERATED";

  return (
    <section className="cv49-page cv13-page">
      <header className="cv49-heading cv13-heading">
        <div><span className="cv49-kicker">COMPUTER SCIENCE · INTERACTIVE LAB</span><h1>Algorithm Visualizer</h1><p>Explore exactly 13 essential algorithms through synchronized visual states and Python source.</p></div>
        <span className="cv49-live">13 ALGORITHMS · STEP TRACE</span>
      </header>

      <IntroCards />
      <LearningCard definition={activeDefinition} />

      <div className="cv13-workspace">
        <AlgorithmSidebar algorithm={algorithm} onSelect={selectAlgorithm} />

        <main className="cv13-main-column">
          <div className="cv49-panel cv13-control-panel">
            <div className="cv49-panel-head"><div><span className="cv49-kicker">INPUT CONFIGURATION</span><h2>Experiment with data</h2></div><span className="cv49-step-count">{activeDefinition.category}</span></div>
            {isArrayAlgorithm(algorithm) && <div className="cv13-input-grid">
              <label className="cv13-input-wide">Array values <input value={arrayText} onChange={(event) => updateArrayText(event.target.value)} placeholder="8, 3, 6, 1, 9" /></label>
              {isSearch(algorithm) && <label>Target <input type="number" value={input.target} onChange={(event) => updateInput("target", Number(event.target.value))} /></label>}
              <button className="cv49-secondary cv13-random-button" type="button" onClick={randomizeArray}>Generate random array</button>
            </div>}
            {algorithm === "euclidean-gcd" && <div className="cv13-input-grid"><label>Integer a<input type="number" min="0" step="1" value={input.gcdA} onChange={(event) => updateInput("gcdA", Number(event.target.value))} /></label><label>Integer b<input type="number" min="0" step="1" value={input.gcdB} onChange={(event) => updateInput("gcdB", Number(event.target.value))} /></label></div>}
            {algorithm === "sieve-of-eratosthenes" && <div className="cv13-input-grid"><label>Find primes up to<input type="number" min="2" max="100" step="1" value={input.sieveLimit} onChange={(event) => updateInput("sieveLimit", Number(event.target.value))} /></label><span className="cv13-input-hint">Choose a limit from 2 to 100.</span></div>}
            {algorithm === "fibonacci" && <div className="cv13-input-grid"><label>Fibonacci n<input type="number" min="0" max={input.fibonacciMode === "recursive" ? 8 : 40} step="1" value={input.fibonacciN} onChange={(event) => updateInput("fibonacciN", Number(event.target.value))} /></label><div className="cv13-mode-field"><span>Strategy</span><div className="cv13-mode-tabs">{(["recursive", "memoization", "tabulation"] as FibonacciMode[]).map((mode) => <button type="button" key={mode} className={input.fibonacciMode === mode ? "selected" : ""} onClick={() => updateInput("fibonacciMode", mode)}>{mode === "recursive" ? "Recursive" : mode === "memoization" ? "Memoization" : "Tabulation"}</button>)}</div></div><span className="cv13-input-hint">Plain recursion is limited to n ≤ 8 to keep its exponential call tree responsive.</span></div>}
            {(["breadth-first-search", "depth-first-search", "dijkstra"] as AlgorithmId[]).includes(algorithm) && <div className="cv13-input-grid cv13-graph-inputs">
              <label className="cv13-input-wide">Graph definition <input value={input.graphSpec} onChange={(event) => updateInput("graphSpec", event.target.value)} placeholder="A,B,C | A-B:4,B-C:2" /></label>
              <label>Start vertex<input value={input.graphStart} onChange={(event) => updateInput("graphStart", event.target.value)} /></label>
              {algorithm === "dijkstra" && <label>Destination<input value={input.graphDestination} onChange={(event) => updateInput("graphDestination", event.target.value)} /></label>}
              <span className="cv13-input-hint">Format: nodes before |, then undirected edges. Example: A,B,C | A-B:4,B-C:2. Dijkstra rejects negative weights.</span>
            </div>}
            <div className="cv13-generate-row"><button className="cv49-primary" type="button" onClick={generate}>Generate step trace</button><span>Inputs are validated before any steps are created.</span></div>
            {error && <p className="cv49-error cv13-error" role="alert">{error}</p>}
          </div>

          <div className="cv49-panel cv13-visual-panel">
            <div className="cv49-panel-head"><div><span className="cv49-kicker">LIVE EXECUTION STATE</span><h2>{activeDefinition.title}</h2></div><span className="cv49-step-count">{currentStateLabel}</span></div>
            {currentStep ? <VisualizerStage step={currentStep} algorithm={algorithm} initialArray={trace?.initialArray ?? null} animationDuration={animationDuration} /> : <div className="cv13-placeholder"><strong>Ready to visualize</strong><p>Choose your input above and generate a deterministic trace. Every step will update the view, counters, variables, and Python line together.</p></div>}
            <div className="cv13-operation-card"><span>CURRENT OPERATION</span><p>{currentStep?.message ?? "The first step will appear here."}</p></div>
            <div className="cv13-playback">
              <div className="cv13-playback-buttons">
                <button type="button" disabled={!trace || stepIndex === 0} onClick={() => moveOneStep(-1)}>Previous</button>
                <button type="button" className="cv49-primary" disabled={!trace} onClick={togglePlayback}>{playing ? "Pause" : "Play"}</button>
                <button type="button" disabled={!trace || stepIndex >= (trace?.steps.length ?? 0) - 1} onClick={() => moveOneStep(1)}>Next step</button>
                <button type="button" disabled={!trace} onClick={resetPlayback}>Reset</button>
              </div>
              <label className="cv13-speed">Speed <select value={speedIndex} onChange={(event) => setSpeedIndex(Number(event.target.value))}>{SPEEDS.map((speed, index) => <option value={index} key={speed.label}>{speed.label}</option>)}</select></label>
            </div>
            <div className="cv49-progress cv13-progress" role="progressbar" aria-label="Algorithm playback progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}><div style={{ transform: `scaleX(${progress / 100})` }} /></div>
            <div className="cv13-step-footer"><span>{trace ? `Step ${stepIndex + 1} of ${trace.steps.length}` : "No trace generated"}</span><span>{trace ? `Input: ${trace.inputSummary}` : "Generate a trace to enable playback."}</span></div>
            {trace && <div className="cv13-result-ribbon">Run result: <strong>{trace.result}</strong></div>}
          </div>

          <div className="cv49-panel cv13-stats-panel">
            <div className="cv49-panel-head"><div><span className="cv49-kicker">MEASURED EXECUTION</span><h2>Operation statistics</h2></div><span className="cv13-measured-tag">Actual trace counts</span></div>
            {currentStep ? <StatsPanel step={currentStep} /> : <p className="cv13-muted">Counters will update as the trace advances.</p>}
            <p className="cv13-footnote">These counters describe operations recorded by this visualization run. They are not Big-O estimates and can vary with the chosen input.</p>
          </div>
        </main>

        <aside className="cv13-right-column">
          {trace && currentStep ? <PythonPanel trace={trace} step={currentStep} /> : <div className="cv49-panel cv13-code-empty"><span className="cv49-kicker">PYTHON SOURCE</span><h3>Line-synchronized code</h3><p>Generate a trace to reveal the actual Python implementation and highlight the line corresponding to each visual step.</p></div>}
          <ComplexityPanel complexity={complexity} />
        </aside>
      </div>
    </section>
  );
}

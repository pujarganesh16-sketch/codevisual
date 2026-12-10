import { useMemo, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  addMatrices, analyzeGraph, bayesPosterior, binomialDistribution, combinationCount, determinant2, eigenvectors2, isBipartiteGraph,
  diceDistribution, eigenvalues2, euclideanSteps, extendedGcd, factorial, fibonacciComparison, graphHasCycle, greedyGraphColoring,
  generateArrangementSamples, generateSequence, gaussianElimination, growthLog10,
  growthValue, inverse2, isPrime, lcm, limitApproach, masterTheorem, modularPower,
  multiplyMatrices, numericalDerivative, pascalTriangle, permutationCount, positiveMod, scaleMatrix, subtractMatrices,
  primeFactorization, recursionTreeFor, riemannSum, riemannVolume, simulateCoinTosses, shortestGraphPath, solveLinearDiophantine, minimumSpanningForest, vectorOperations2, traverseGraph,
  triangularSummation, type ArrangementMode, type GraphEdge, type GrowthKind, type Matrix,
  type RiemannMethod, type SequenceKind,
} from "./advancedMathEngine";
import { evaluateAt } from "./advancedMathEngine";
import { parseMathExpression } from "./mathEngine";

export type AdvancedTopicId = "combinatorics" | "recurrences" | "complexity" | "graphs" | "number-theory" | "probability" | "linear-algebra" | "calculus";

type LabProps = { title: string; eyebrow: string; intro: string; children: ReactNode };
function LabCard({ title, eyebrow, intro, children }: LabProps) {
  return <section className="mv-lab-panel mv-advanced-card"><div className="mv-panel-heading"><div><span className="mv-kicker">{eyebrow}</span><h3>{title}</h3><p>{intro}</p></div></div>{children}</section>;
}
function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return <div className="mv-result mv-advanced-metric"><span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}</div>;
}
function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "success" | "warning" }) {
  return <div className={`mv-advanced-notice is-${tone}`} role="status">{children}</div>;
}
function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (value: T) => void; items: Array<{ value: T; label: string }>; label: string }) {
  return <div className="mv-lab-tabs mv-advanced-tabs" role="group" aria-label={label}>{items.map(item => <button type="button" key={item.value} className={value === item.value ? "is-active" : ""} aria-pressed={value === item.value} onClick={() => onChange(item.value)}>{item.label}</button>)}</div>;
}
function LearningNotes({ idea, change, meaning, deeper }: { idea: string; change: string; meaning: string; deeper: string }) {
  const [open, setOpen] = useState(false);
  return <div className="mv-advanced-learning"><div><strong>Understand</strong><span>{idea}</span></div><div><strong>Explore</strong><span>{change}</span></div><div><strong>What it means</strong><span>{meaning}</span></div><button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open}>{open ? "Hide deeper mathematics" : "Go deeper"}</button>{open && <p>{deeper}</p>}</div>;
}
function safeBigInt(source: string, label: string): bigint {
  const value = source.trim();
  if (!/^-?\d{1,80}$/.test(value)) throw new Error(`${label} must be an integer with at most 80 digits.`);
  return BigInt(value);
}
function formatBig(value: bigint): string { return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
function formatNumber(value: number, digits = 4): string {
  if (!Number.isFinite(value)) return "Outside numeric range";
  if (Math.abs(value) >= 1e7 || (value !== 0 && Math.abs(value) < 1e-4)) return value.toExponential(3);
  return Number(value.toFixed(digits)).toString();
}

function CombinatoricsWorkspace() {
  const [n, setN] = useState(5); const [r, setR] = useState(3);
  const [mode, setMode] = useState<ArrangementMode>("permutation"); const [rows, setRows] = useState(7);
  const [setAValue, setSetAValue] = useState(12); const [setBValue, setSetBValue] = useState(9); const [intersectionValue, setIntersectionValue] = useState(4);
  const [pigeonObjects, setPigeonObjects] = useState(13); const [pigeonBoxes, setPigeonBoxes] = useState(4);
  const result = useMemo(() => {
    const repetition = mode.endsWith("repeat");
    const permutation = mode.startsWith("permutation");
    const count = permutation ? permutationCount(n, r, repetition) : combinationCount(n, r, repetition);
    return { count, samples: generateArrangementSamples(n, r, mode, 18), repetition, permutation };
  }, [n, r, mode]);
  const triangle = useMemo(() => pascalTriangle(rows), [rows]);
  const validIntersection = Math.min(intersectionValue, setAValue, setBValue);
  return <div className="mv-workspace-content mv-advanced-workspace">
    <div className="mv-module-intro"><div><span className="mv-kicker">COUNTING LABORATORY</span><h3>See the difference between order and selection</h3><p>Choose objects, decide whether order matters, and compare the exact count with a small sample of actual arrangements.</p></div><div className="mv-formula-chip">nPr · nCr · Pascal</div></div>
    <LabCard eyebrow="ARRANGEMENTS & SELECTIONS" title="Permutation and combination laboratory" intro="The count is exact. The display shows at most 18 examples so large result sets never flood the browser.">
      <div className="mv-control-grid three"><label>Available objects · n<input type="number" min="0" max="12" value={n} onChange={event => setN(Math.max(0, Math.min(12, Number(event.target.value) || 0)))} /></label><label>Selected positions · r<input type="number" min="0" max="12" value={r} onChange={event => setR(Math.max(0, Math.min(12, Number(event.target.value) || 0)))} /></label><label>Counting rule<select value={mode} onChange={event => setMode(event.target.value as ArrangementMode)}><option value="permutation">Permutation · order matters</option><option value="combination">Combination · order ignored</option><option value="permutation-repeat">Permutation · repetition allowed</option><option value="combination-repeat">Combination · repetition allowed</option></select></label></div>
      <div className="mv-result-grid"><Metric label="Exact number of outcomes" value={formatBig(result.count)} detail="Calculated with BigInt; not sampled."/><Metric label="n! · arrangements of all objects" value={formatBig(factorial(n))}/><Metric label="Order" value={result.permutation ? "Matters" : "Does not matter"}/><Metric label="Repetition" value={result.repetition ? "Allowed" : "Not allowed"}/><Metric label="Examples displayed" value={`${result.samples.length} / ${formatBig(result.count)}`} detail="Display is capped at 18 examples."/></div>
      {result.count === 0n ? <Notice tone="warning">There are no valid selections when r is larger than n and repetition is not allowed.</Notice> : <div className="mv-arrangement-grid">{result.samples.map((sample, index) => <div key={`${index}-${sample.join("")}`} className="mv-arrangement-chip"><span>{String(index + 1).padStart(2, "0")}</span>{sample.length ? sample.map((item, itemIndex) => <b key={`${item}-${itemIndex}`}>{item}</b>) : <b>Empty selection</b>}</div>)}</div>}
      <Notice>Counting formulas: {result.permutation ? (result.repetition ? "nʳ" : "n! / (n − r)!" ) : (result.repetition ? "C(n + r − 1, r)" : "n! / (r!(n − r)!)")}. The examples are a preview; the count always includes every valid outcome.</Notice>
    </LabCard>
    <LabCard eyebrow="BINOMIAL COEFFICIENTS" title="Pascal's triangle" intro="Every interior entry is the sum of the two entries directly above it. Row n contains the coefficients of (a + b)ⁿ.">
      <label className="mv-range-control">Rows to display · {rows}<input type="range" min="1" max="12" value={rows} onChange={event => setRows(Number(event.target.value))}/></label>
      <div className="mv-pascal-triangle">{triangle.map((row, rowIndex) => <div className="mv-pascal-row" key={rowIndex}>{row.map((value, index) => <span key={index} title={`Row ${rowIndex}, position ${index}`}>{value.toString()}</span>)}</div>)}</div>
      <Notice tone="success">Example: row {rows - 1} gives the coefficients of (a + b)^{rows - 1}. The first and last coefficient of every row are 1.</Notice>
    </LabCard>
    <LabCard eyebrow="COUNTING PRINCIPLES" title="Inclusion-exclusion and pigeonhole principle" intro="Use exact finite-set counts and a simple distribution guarantee to connect counting formulas to real questions.">
      <div className="mv-control-grid three"><label>Set A size<input type="number" min="0" max="1000" value={setAValue} onChange={event => setSetAValue(Math.max(0, Math.min(1000, Number(event.target.value) || 0)))}/></label><label>Set B size<input type="number" min="0" max="1000" value={setBValue} onChange={event => setSetBValue(Math.max(0, Math.min(1000, Number(event.target.value) || 0)))}/></label><label>Intersection size<input type="number" min="0" max="1000" value={intersectionValue} onChange={event => setIntersectionValue(Math.max(0, Math.min(1000, Number(event.target.value) || 0)))}/></label></div>
      <Metric label="|A ∪ B|" value={String(setAValue + setBValue - validIntersection)} detail={`|A| + |B| − |A ∩ B| · intersection used: ${validIntersection}`}/>{intersectionValue > Math.min(setAValue, setBValue) && <Notice tone="warning">The intersection cannot exceed either set. It has been bounded to the smaller set for this calculation.</Notice>}
      <div className="mv-control-grid two"><label>Objects to distribute<input type="number" min="1" max="10000" value={pigeonObjects} onChange={event => setPigeonObjects(Math.max(1, Math.min(10000, Number(event.target.value) || 1)))}/></label><label>Available boxes<input type="number" min="1" max="1000" value={pigeonBoxes} onChange={event => setPigeonBoxes(Math.max(1, Math.min(1000, Number(event.target.value) || 1)))}/></label></div>
      <Notice tone="success">At least one box must contain ⌈{pigeonObjects}/{pigeonBoxes}⌉ = {Math.ceil(pigeonObjects / pigeonBoxes)} objects. This is a guarantee, not an average.</Notice>
    </LabCard>
    <LearningNotes idea="A permutation is an ordered arrangement. A combination is a selection where rearranging the chosen objects does not create a new outcome." change="Change n, r, and the repetition rule. Watch the exact count and example arrangements update together." meaning="When order matters, more arrangements are counted. Allowing repetition usually increases the count again." deeper="For distinct objects, P(n,r)=n!/(n−r)! and C(n,r)=n!/[r!(n−r)!]. The identity C(n,r)=C(n,n−r) explains the symmetry of Pascal's triangle."/>
  </div>;
}

function RecurrencesWorkspace() {
  const [tab, setTab] = useState<"fibonacci" | "sequences" | "tree" | "master">("fibonacci");
  const [n, setN] = useState(10); const [kind, setKind] = useState<SequenceKind>("fibonacci");
  const [first, setFirst] = useState("0"); const [second, setSecond] = useState("1"); const [count, setCount] = useState(12);
  const [size, setSize] = useState(64); const [branch, setBranch] = useState(2); const [levels, setLevels] = useState(4);
  const [a, setA] = useState(2); const [b, setB] = useState(2); const [d, setD] = useState(1);
  const fib = useMemo(() => fibonacciComparison(n), [n]);
  const sequence = useMemo(() => {
    try { return { values: generateSequence(kind, count, Number(first), Number(second)), error: "" }; }
    catch (error) { return { values: [] as number[], error: error instanceof Error ? error.message : "Invalid sequence." }; }
  }, [kind, count, first, second]);
  const tree = useMemo(() => recursionTreeFor(size, branch, levels), [size, branch, levels]);
  const master = useMemo(() => { try { return { result: masterTheorem(a, b, d), error: "" }; } catch (error) { return { result: null, error: error instanceof Error ? error.message : "Invalid recurrence." }; } }, [a, b, d]);
  return <div className="mv-workspace-content mv-advanced-workspace">
    <div className="mv-module-intro"><div><span className="mv-kicker">RECURSIVE STRUCTURES</span><h3>Watch small problems build larger results</h3><p>Compare recursion, memoization and tabulation, then explore how recurrence trees describe algorithm work.</p></div><div className="mv-formula-chip">T(n) · F(n)</div></div>
    <Tabs value={tab} onChange={setTab} label="Recurrence laboratories" items={[{ value: "fibonacci", label: "Fibonacci strategies" }, { value: "sequences", label: "Sequences" }, { value: "tree", label: "Recursion tree" }, { value: "master", label: "Master theorem" }]}/>
    {tab === "fibonacci" && <LabCard eyebrow="SAME ANSWER, DIFFERENT WORK" title="Fibonacci: recursion vs dynamic programming" intro="All strategies compute the same Fibonacci number. The difference is how often they repeat a subproblem.">
      <label className="mv-range-control">Index n = {n}<input type="range" min="0" max="35" value={n} onChange={event => setN(Number(event.target.value))}/></label>
      <div className="mv-result-grid"><Metric label={`F(${n}) · exact`} value={fib.value.toString()}/><Metric label="Naive recursive calls" value={formatBig(fib.naiveCalls)} detail="Includes repeated subproblems."/><Metric label="Memoized calls" value={String(fib.memoizedCalls)} detail="One stored result per index plus initial call."/><Metric label="Tabulation cells" value={String(fib.tabulationCells)} detail="Each index is filled once."/></div>
      <div className="mv-fib-table"><div className="mv-fib-table-head"><span>i</span><span>F(i)</span><span>Stored result</span></div>{fib.table.slice(0, 18).map((value, index) => <div key={index}><span>{index}</span><b>{value.toString()}</b><i>computed once</i></div>)}</div>
      <div className="mv-call-tree"><strong>Naive call-tree preview (bounded)</strong><div className="mv-tree-nodes">{fib.tree.map(item => <span key={item.id} style={{ marginLeft: `${Math.min(item.n, 8) * 8}px` }}>F({item.n})</span>)}</div>{fib.treeCapped && <small>Tree preview stopped at 127 nodes. The exact call count above is not truncated.</small>}</div>
      <Notice tone="success">Memoization stores answers to avoid recomputing the same F(k). Tabulation fills the table from the base cases upward.</Notice>
    </LabCard>}
    {tab === "sequences" && <LabCard eyebrow="RECURSIVE DEFINITIONS" title="Sequence explorer" intro="Choose a common sequence family and change its starting values. The list is generated from the selected recurrence rule.">
      <div className="mv-control-grid three"><label>Sequence<select value={kind} onChange={event => setKind(event.target.value as SequenceKind)}><option value="fibonacci">Fibonacci</option><option value="arithmetic">Arithmetic</option><option value="geometric">Geometric</option></select></label><label>{kind === "arithmetic" ? "First term" : "First term"}<input value={first} onChange={event => setFirst(event.target.value)} inputMode="decimal"/></label><label>{kind === "arithmetic" ? "Common difference" : kind === "geometric" ? "Common ratio" : "Second term"}<input value={second} onChange={event => setSecond(event.target.value)} inputMode="decimal"/></label></div>
      <label className="mv-range-control">Terms · {count}<input type="range" min="2" max="30" value={count} onChange={event => setCount(Number(event.target.value))}/></label>
      {sequence.error ? <Notice tone="warning">{sequence.error}</Notice> : <div className="mv-sequence-grid">{sequence.values.map((value, index) => <div key={index}><small>a{index}</small><strong>{formatNumber(value, 3)}</strong></div>)}</div>}
      <Notice>Fibonacci: aₙ = aₙ₋₁ + aₙ₋₂. Arithmetic: aₙ = a₀ + nd. Geometric: aₙ = a₀rⁿ. The starting values are configurable.</Notice>
    </LabCard>}
    {tab === "tree" && <LabCard eyebrow="DIVIDE AND CONQUER" title="Recursion tree explorer" intro="Each node is a subproblem. Children represent the smaller problems created by one recursive call.">
      <div className="mv-control-grid three"><label>Problem size<input type="number" min="1" max="1000000" value={size} onChange={event => setSize(Math.max(1, Math.min(1000000, Number(event.target.value) || 1)))}/></label><label>Children per node<select value={branch} onChange={event => setBranch(Number(event.target.value))}><option value={1}>1 child</option><option value={2}>2 children</option><option value={3}>3 children</option><option value={4}>4 children</option></select></label><label>Depth · {levels}<input type="range" min="0" max="8" value={levels} onChange={event => setLevels(Number(event.target.value))}/></label></div>
      <div className="mv-result-grid"><Metric label="Nodes in full tree through depth" value={String(tree.totalAtFullDepth)}/><Metric label="Nodes drawn" value={String(tree.nodes.length)} detail="Rendering capped at 127 nodes."/></div>
      <div className="mv-recursion-levels">{Array.from({ length: levels + 1 }, (_, level) => <div key={level}><small>Level {level}</small><span>{tree.nodes.filter(node => node.level === level).length} visible subproblems</span><b>size ≈ {Math.max(1, Math.ceil(size / branch ** level))}</b></div>)}</div>
      {tree.capped && <Notice tone="warning">The full tree is larger than the display limit. A bounded preview is shown; the calculation is not described as a complete rendered tree.</Notice>}
    </LabCard>}
    {tab === "master" && <LabCard eyebrow="DIVIDE-AND-CONQUER RECURRENCES" title="Master theorem explorer" intro="Analyze T(n) = aT(n/b) + Θ(nᵈ) when the recurrence fits the theorem's form.">
      <div className="mv-control-grid three"><label>a · subproblems<input type="number" min="1" max="16" value={a} onChange={event => setA(Number(event.target.value))}/></label><label>b · size divisor<input type="number" min="1.01" max="16" step="0.25" value={b} onChange={event => setB(Number(event.target.value))}/></label><label>d · polynomial exponent<input type="number" min="0" max="8" step="0.25" value={d} onChange={event => setD(Number(event.target.value))}/></label></div>
      {master.error ? <Notice tone="warning">{master.error}</Notice> : master.result && <div className="mv-result-grid"><Metric label="Master theorem case" value={`Case ${master.result.case}`}/><Metric label="Asymptotic result" value={master.result.result}/><Metric label="Critical exponent logᵦ(a)" value={master.result.exponent.toFixed(4)}/></div>}
      {master.result && <Notice tone={master.result.case === 3 ? "warning" : "info"}>{master.result.explanation}</Notice>}
      <p className="mv-note">This tool applies only to recurrences of the stated divide-and-conquer form. Case 3 is conditional on the regularity condition; it is not assumed automatically.</p>
    </LabCard>}
    <LearningNotes idea="A recurrence defines a value or workload in terms of smaller inputs." change="Change n, branch count, or the Master theorem parameters and inspect how subproblems multiply." meaning="Repeated work creates trees. Memoization changes repeated calculations into stored lookups." deeper="The recursion tree exposes work per level. The Master theorem compares a, b and the growth exponent d, but only for recurrences satisfying its assumptions."/>
  </div>;
}

const GROWTH_LABELS: Record<GrowthKind, string> = { constant: "O(1)", logarithmic: "O(log n)", linear: "O(n)", linearithmic: "O(n log n)", quadratic: "O(n²)", cubic: "O(n³)", exponential: "O(2ⁿ)", factorial: "O(n!)" };
const GROWTH_COLORS: Record<GrowthKind, string> = { constant: "#65d9c2", logarithmic: "#8ba9ff", linear: "#62d5ee", linearithmic: "#a995ff", quadratic: "#f2c36e", cubic: "#f29a77", exponential: "#ef7f9a", factorial: "#d89cff" };
function ComplexityWorkspace() {
  const [n, setN] = useState(12); const [selected, setSelected] = useState<GrowthKind[]>(["constant", "logarithmic", "linear", "linearithmic", "quadratic", "exponential"]);
  const [sumN, setSumN] = useState(10);
  const lines = useMemo(() => selected.map(kind => ({ kind, points: Array.from({ length: 80 }, (_, index) => { const x = 1 + index / 79 * 40; return { x, y: growthLog10(kind, x) }; }) })), [selected]);
  const current = selected.map(kind => ({ kind, value: growthValue(kind, n), log: growthLog10(kind, n) }));
  const maxY = Math.max(1, ...lines.flatMap(line => line.points.map(point => point.y)));
  const pathFor = (points: Array<{ x: number; y: number }>) => points.map((point, index) => `${index ? "L" : "M"}${(point.x - 1) / 39 * 700},${245 - point.y / maxY * 220}`).join(" ");
  return <div className="mv-workspace-content mv-advanced-workspace">
    <div className="mv-module-intro"><div><span className="mv-kicker">ASYMPTOTIC GROWTH LAB</span><h3>See how work scales with input size</h3><p>Compare mathematical growth models. Values and the chart are theoretical functions, not measured runtimes.</p></div><div className="mv-formula-chip">O(1) → O(n!)</div></div>
    <LabCard eyebrow="GROWTH FUNCTIONS" title="Complexity comparison graph" intro="The vertical axis uses log₁₀ of the function value so slow and fast growth can be seen together.">
      <div className="mv-growth-select">{(Object.keys(GROWTH_LABELS) as GrowthKind[]).map(kind => <label key={kind}><input type="checkbox" checked={selected.includes(kind)} onChange={event => setSelected(currentKinds => event.target.checked ? [...currentKinds, kind] : currentKinds.filter(item => item !== kind))}/><i style={{ background: GROWTH_COLORS[kind] }}/>{GROWTH_LABELS[kind]}</label>)}</div>
      <div className="mv-advanced-chart-wrap"><svg className="mv-advanced-chart" viewBox="0 0 760 280" role="img" aria-label="Theoretical algorithm growth curves on a logarithmic vertical scale">{[0, 1, 2, 3, 4].map(tick => <g key={tick}><line x1="50" x2="750" y1={25 + tick * 55} y2={25 + tick * 55} className="mv-chart-grid"/><text x="42" y={29 + tick * 55} textAnchor="end">{(maxY * (4 - tick) / 4).toFixed(1)}</text></g>)}<line x1="50" x2="750" y1="245" y2="245" className="mv-chart-axis"/>{lines.map(line => <path key={line.kind} d={pathFor(line.points)} fill="none" stroke={GROWTH_COLORS[line.kind]} strokeWidth="2.8" strokeLinecap="round"/>)}<text x="400" y="274" textAnchor="middle">Input size n (from 1 to 40)</text><text x="12" y="140" transform="rotate(-90 12 140)" textAnchor="middle">log₁₀(value)</text></svg></div>
      <label className="mv-range-control">Inspect input size · n = {n}<input type="range" min="1" max="40" value={n} onChange={event => setN(Number(event.target.value))}/></label>
      <div className="mv-result-grid">{current.map(item => <Metric key={item.kind} label={GROWTH_LABELS[item.kind]} value={item.value >= 1e9 ? item.value.toExponential(2) : formatNumber(item.value, 2)} detail={`log₁₀ ≈ ${item.log.toFixed(2)} · theoretical`}/>)}</div>
      <Notice>Factorial values beyond the safe display range are shown using logarithmic scale. The graph is theoretical growth, not benchmark timing.</Notice>
    </LabCard>
    <LabCard eyebrow="SUMMATION EXPLORER" title="Nested loop: 1 + 2 + … + n" intro="An outer loop runs n times; an inner loop runs 1, then 2, then 3, and so on.">
      <label className="mv-range-control">n = {sumN}<input type="range" min="1" max="1000" value={sumN} onChange={event => setSumN(Number(event.target.value))}/></label>
      <div className="mv-result-grid"><Metric label="Exact operation count" value={formatBig(triangularSummation(sumN))}/><Metric label="Closed form" value={`${sumN} × ${sumN + 1} / 2`}/><Metric label="Growth class" value="Θ(n²)"/></div>
      <div className="mv-summation-bars">{Array.from({ length: Math.min(sumN, 24) }, (_, index) => <div key={index} style={{ height: `${Math.max(3, (index + 1) / Math.min(sumN, 24) * 100)}%` }} title={`Inner loop executes ${index + 1} times`}/>)}</div>
      <p className="mv-note">Bars show at most 24 rows as a visual sample. The operation count uses the exact formula n(n+1)/2.</p>
    </LabCard>
    <LearningNotes idea="Big-O describes an asymptotic upper-growth class, not a stopwatch measurement." change="Select curves and increase n to compare how theoretical work grows." meaning="Exponential and factorial functions eventually outgrow polynomial functions dramatically." deeper="Big-O, Big-Omega and Big-Theta describe upper, lower and tight asymptotic bounds. The constants and lower-order terms are omitted in these growth comparisons."/>
  </div>;
}

type PositionedVertex = { id: string; x: number; y: number };
const INITIAL_VERTICES: PositionedVertex[] = [{ id: "A", x: 110, y: 92 }, { id: "B", x: 260, y: 55 }, { id: "C", x: 410, y: 92 }, { id: "D", x: 110, y: 225 }, { id: "E", x: 260, y: 260 }, { id: "F", x: 410, y: 225 }];
const INITIAL_EDGES: GraphEdge[] = [{ from: "A", to: "B", weight: 2 }, { from: "B", to: "C", weight: 1 }, { from: "A", to: "D", weight: 1 }, { from: "B", to: "E", weight: 3 }, { from: "C", to: "F", weight: 1 }, { from: "D", to: "E", weight: 1 }, { from: "E", to: "F", weight: 2 }];
function GraphTheoryWorkspace() {
  const [vertices, setVertices] = useState(INITIAL_VERTICES); const [edges, setEdges] = useState(INITIAL_EDGES);
  const [directed, setDirected] = useState(false); const [weighted, setWeighted] = useState(true);
  const [from, setFrom] = useState("A"); const [to, setTo] = useState("C"); const [weight, setWeight] = useState("1");
  const [start, setStart] = useState("A"); const [target, setTarget] = useState("F"); const [removeVertexId, setRemoveVertexId] = useState("F");
  const [traversal, setTraversal] = useState<"bfs" | "dfs">("bfs");
  const [drag, setDrag] = useState<string | null>(null); const [error, setError] = useState("");
  const model = useMemo(() => analyzeGraph(vertices.map(item => item.id), edges, directed), [vertices, edges, directed]);
  const order = useMemo(() => { try { return traverseGraph(vertices.map(item => item.id), edges, start, directed, traversal); } catch { return []; } }, [vertices, edges, start, directed, traversal]);
  const path = useMemo(() => { try { return shortestGraphPath(vertices.map(item => item.id), edges, start, target, directed); } catch { return { path: [], distance: null }; } }, [vertices, edges, start, target, directed]);
  const hasCycle = useMemo(() => graphHasCycle(vertices.map(item => item.id), edges, directed), [vertices, edges, directed]);
  const coloring = useMemo(() => greedyGraphColoring(vertices.map(item => item.id), edges), [vertices, edges]);
  const bipartite = useMemo(() => isBipartiteGraph(vertices.map(item => item.id), edges), [vertices, edges]);
  const spanningForest = useMemo(() => minimumSpanningForest(vertices.map(item => item.id), edges), [vertices, edges]);
  const addVertex = () => { if (vertices.length >= 20) { setError("The interactive graph is limited to 20 vertices for readable rendering."); return; } const id = Array.from({ length: 26 }, (_, index) => String.fromCharCode(65 + index)).find(label => !vertices.some(vertex => vertex.id === label)); if (!id) { setError("The graph builder has reached 26 available labels."); return; } setVertices(current => [...current, { id, x: 80 + (vertices.length % 6) * 74, y: 70 + Math.floor(vertices.length / 6) * 90 }]); setError(""); };
  const removeVertex = () => { if (vertices.length <= 1) { setError("Keep at least one vertex in the graph."); return; } setVertices(current => current.filter(vertex => vertex.id !== removeVertexId)); setEdges(current => current.filter(edge => edge.from !== removeVertexId && edge.to !== removeVertexId)); setFrom(current => current === removeVertexId ? vertices.find(vertex => vertex.id !== removeVertexId)?.id ?? "" : current); setTo(current => current === removeVertexId ? vertices.find(vertex => vertex.id !== removeVertexId)?.id ?? "" : current); setStart(current => current === removeVertexId ? vertices.find(vertex => vertex.id !== removeVertexId)?.id ?? "" : current); setTarget(current => current === removeVertexId ? vertices.find(vertex => vertex.id !== removeVertexId)?.id ?? "" : current); setRemoveVertexId(vertices.find(vertex => vertex.id !== removeVertexId)?.id ?? ""); setError(""); };
  const addEdge = () => { const numericWeight = Number(weight); if (from === to) { setError("Self-loops are not enabled in this graph builder."); return; } if (edges.some(edge => edge.from === from && edge.to === to || (!directed && edge.from === to && edge.to === from))) { setError("That edge already exists."); return; } if (!Number.isFinite(numericWeight) || numericWeight < 0 || numericWeight > 1000000) { setError("Weight must be between 0 and 1,000,000."); return; } setEdges(current => [...current, { from, to, weight: weighted ? numericWeight : 1 }]); setError(""); };
  const moveVertex = (event: ReactPointerEvent<SVGSVGElement>) => { if (!drag) return; const rect = event.currentTarget.getBoundingClientRect(); const x = (event.clientX - rect.left) / rect.width * 520; const y = (event.clientY - rect.top) / rect.height * 320; setVertices(current => current.map(vertex => vertex.id === drag ? { ...vertex, x: Math.max(25, Math.min(495, x)), y: Math.max(25, Math.min(295, y)) } : vertex)); };
  return <div className="mv-workspace-content mv-advanced-workspace">
    <div className="mv-module-intro"><div><span className="mv-kicker">NETWORK EXPLORER</span><h3>Build a graph and inspect its structure</h3><p>Add vertices and weighted edges, drag nodes to rearrange the layout, and compare graph representations.</p></div><div className="mv-formula-chip">G = (V, E)</div></div>
    <LabCard eyebrow="INTERACTIVE GRAPH BUILDER" title="Vertices and edges" intro="This workspace supports directed or undirected graphs, non-negative edge weights, and up to 20 draggable vertices.">
      <div className="mv-graph-toolbar"><label className="mv-check-label"><input type="checkbox" checked={directed} onChange={event => setDirected(event.target.checked)}/> Directed</label><label className="mv-check-label"><input type="checkbox" checked={weighted} onChange={event => setWeighted(event.target.checked)}/> Weighted</label><button type="button" onClick={addVertex}>+ Add vertex</button><label className="mv-inline-select">Remove<select value={removeVertexId} onChange={event => setRemoveVertexId(event.target.value)}>{vertices.map(vertex => <option key={vertex.id}>{vertex.id}</option>)}</select></label><button type="button" onClick={removeVertex}>Remove vertex</button><button type="button" onClick={() => { setVertices(INITIAL_VERTICES); setEdges(INITIAL_EDGES); setFrom("A"); setTo("C"); setStart("A"); setTarget("F"); setRemoveVertexId("F"); setError(""); }}>Reset example</button></div>
      <div className="mv-control-grid three"><label>From<select value={from} onChange={event => setFrom(event.target.value)}>{vertices.map(vertex => <option key={vertex.id}>{vertex.id}</option>)}</select></label><label>To<select value={to} onChange={event => setTo(event.target.value)}>{vertices.map(vertex => <option key={vertex.id}>{vertex.id}</option>)}</select></label><label>Weight<input type="number" min="0" max="1000000" value={weight} disabled={!weighted} onChange={event => setWeight(event.target.value)}/></label></div>
      <div className="mv-graph-toolbar"><button type="button" onClick={addEdge}>Add edge</button><span>{model.vertices.length} vertices · {edges.length} edges · {model.componentCount} weak components</span></div>
      <div className="mv-edge-editor">{edges.map((edge, index) => <span key={`${edge.from}-${edge.to}-${index}`}>{edge.from} {directed ? "→" : "—"} {edge.to}{weighted ? ` · ${edge.weight}` : ""}<button type="button" aria-label={`Remove edge ${edge.from} to ${edge.to}`} onClick={() => setEdges(current => current.filter((_, edgeIndex) => edgeIndex !== index))}>×</button></span>)}</div>
      {error && <p className="mv-error" role="alert">{error}</p>}
      <svg className="mv-graph-builder" viewBox="0 0 520 320" role="img" aria-label="Interactive graph. Drag a vertex to move it." onPointerMove={moveVertex} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}><defs><marker id="mv-edge-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#93a6ff"/></marker></defs>{edges.map((edge, index) => { const startVertex = vertices.find(vertex => vertex.id === edge.from)!; const endVertex = vertices.find(vertex => vertex.id === edge.to)!; const dx = endVertex.x - startVertex.x; const dy = endVertex.y - startVertex.y; const distance = Math.max(1, Math.hypot(dx, dy)); const x1 = startVertex.x + dx / distance * 17; const y1 = startVertex.y + dy / distance * 17; const x2 = endVertex.x - dx / distance * 20; const y2 = endVertex.y - dy / distance * 20; return <g key={`${edge.from}-${edge.to}-${index}`}><line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#758dca" strokeWidth="2" markerEnd={directed ? "url(#mv-edge-arrow)" : undefined}/>{weighted && <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 7} className="mv-edge-weight">{edge.weight}</text>}</g>; })}{vertices.map(vertex => <g key={vertex.id} onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); setDrag(vertex.id); }}><circle cx={vertex.x} cy={vertex.y} r="18" className={order.includes(vertex.id) ? "mv-node is-visited" : "mv-node"}/><text x={vertex.x} y={vertex.y + 4} textAnchor="middle" className="mv-node-label">{vertex.id}</text></g>)}</svg>
      <p className="mv-note">Drag nodes inside the graph to arrange them. Arrowheads indicate direction; edge labels show weights when enabled.</p>
    </LabCard>
    <LabCard eyebrow="GRAPH PROPERTIES" title="Traversal and synchronized representations" intro="The same vertices and edges drive the adjacency list, matrix, degree inspector, components and traversal output.">
      <div className="mv-control-grid three"><label>Start vertex<select value={start} onChange={event => setStart(event.target.value)}>{vertices.map(vertex => <option key={vertex.id}>{vertex.id}</option>)}</select></label><label>Path target<select value={target} onChange={event => setTarget(event.target.value)}>{vertices.map(vertex => <option key={vertex.id}>{vertex.id}</option>)}</select></label><label>Traversal<select value={traversal} onChange={event => setTraversal(event.target.value as "bfs" | "dfs")}><option value="bfs">Breadth-first search</option><option value="dfs">Depth-first search</option></select></label></div>
      <div className="mv-traversal-order">{order.map((vertex, index) => <span key={vertex}><small>{index + 1}</small>{vertex}</span>)}</div>
      <div className="mv-result-grid"><Metric label="Weakly connected components" value={String(model.componentCount)} detail={model.components.map(component => component.join("-")).join(" · ")}/><Metric label="Traversal reached" value={`${order.length} / ${vertices.length}`} detail="Unreachable vertices are not included."/><Metric label="Shortest path" value={path.path.length ? path.path.join(" → ") : "No path"} detail={path.distance === null ? "The target is unreachable." : `Total weight: ${path.distance}`}/><Metric label="Cycle detected" value={hasCycle ? "Yes" : "No"}/><Metric label="Bipartite" value={bipartite.bipartite ? "Yes" : "No"}/><Metric label="Minimum spanning forest" value={`${spanningForest.edges.length} edges · ${formatNumber(spanningForest.totalWeight)}`} detail="Kruskal, on the underlying undirected graph."/><Metric label="Greedy coloring" value={`${coloring.colorCount} colors`} detail="Valid greedy coloring; not guaranteed minimum."/></div>
      <div className="mv-table-scroll"><table className="mv-table"><thead><tr><th>Vertex</th><th>Degree</th>{directed && <><th>In</th><th>Out</th></>}</tr></thead><tbody>{vertices.map(vertex => <tr key={vertex.id}><td>{vertex.id}</td><td>{model.degree[vertex.id]}</td>{directed && <><td>{model.indegree[vertex.id]}</td><td>{model.outdegree[vertex.id]}</td></>}</tr>)}</tbody></table></div>
      <div className="mv-table-scroll"><table className="mv-table"><thead><tr><th>Adjacency</th>{vertices.map(vertex => <th key={vertex.id}>{vertex.id}</th>)}</tr></thead><tbody>{model.matrix.map((row, index) => <tr key={vertices[index].id}><th>{vertices[index].id}</th>{row.map((value, column) => <td key={vertices[column].id}>{value}</td>)}</tr>)}</tbody></table></div>
      <div className="mv-adjacency-list">{model.adjacency.map(row => <div key={row.vertex}><b>{row.vertex}</b><span>{row.neighbors.join(", ") || "∅"}</span></div>)}</div>
    </LabCard>
    <LearningNotes idea="A graph is a set of vertices connected by edges. Weights can represent distance, cost or another non-negative quantity." change="Add edges, change direction, move vertices, and switch BFS/DFS to inspect reachability." meaning="The adjacency list and matrix are two representations of the exact same graph." deeper="For directed graphs, degree is split into in-degree and out-degree. The displayed components are weak components, which treat each directed edge as an undirected connection."/>
  </div>;
}

function NumberTheoryWorkspace() {
  const [value, setValue] = useState("360"); const [a, setA] = useState("84"); const [b, setB] = useState("30");
  const [base, setBase] = useState("7"); const [exponent, setExponent] = useState("128"); const [modulus, setModulus] = useState("13");
  const [dioA, setDioA] = useState("15"); const [dioB, setDioB] = useState("25"); const [dioC, setDioC] = useState("5");
  const result = useMemo(() => { try { const number = safeBigInt(value, "Number"); const magnitude = number < 0n ? -number : number; const supported = magnitude <= 1000000000000n; const factors = supported && magnitude >= 2n ? primeFactorization(magnitude) : []; return { number, prime: supported ? isPrime(number) : null, factors, error: supported ? "" : "Primality and factorization are limited to |n| ≤ 10¹² for responsive calculation." }; } catch (error) { return { number: 0n, prime: null as boolean | null, factors: [], error: error instanceof Error ? error.message : "Invalid integer." }; } }, [value]);
  const gcdResult = useMemo(() => { try { const left = safeBigInt(a, "First value"); const right = safeBigInt(b, "Second value"); return { euclid: euclideanSteps(left, right), extended: extendedGcd(left, right), lcm: lcm(left, right), error: "" }; } catch (error) { return { euclid: null, extended: null, lcm: 0n, error: error instanceof Error ? error.message : "Invalid values." }; } }, [a, b]);
  const modular = useMemo(() => { try { const x = safeBigInt(base, "Base"); const power = safeBigInt(exponent, "Exponent"); const mod = safeBigInt(modulus, "Modulus"); return { add: positiveMod(x + power, mod), subtract: positiveMod(x - power, mod), multiply: positiveMod(x * power, mod), power: modularPower(x, power, mod), mod, error: "" }; } catch (error) { return { add: 0n, subtract: 0n, multiply: 0n, power: 0n, mod: 1n, error: error instanceof Error ? error.message : "Invalid modular expression." }; } }, [base, exponent, modulus]);
  const dio = useMemo(() => { try { return { result: solveLinearDiophantine(safeBigInt(dioA, "a"), safeBigInt(dioB, "b"), safeBigInt(dioC, "c")), error: "" }; } catch (error) { return { result: null, error: error instanceof Error ? error.message : "Invalid equation." }; } }, [dioA, dioB, dioC]);
  return <div className="mv-workspace-content mv-advanced-workspace">
    <div className="mv-module-intro"><div><span className="mv-kicker">INTEGER STRUCTURE LAB</span><h3>Explore primes, factors and remainders</h3><p>Work with exact integers, inspect the Euclidean algorithm, and use modular arithmetic as a clock.</p></div><div className="mv-formula-chip">gcd · mod · p</div></div>
    <LabCard eyebrow="PRIMES & FACTORS" title="Prime number explorer and factor tree" intro="Primality and factorization use integer arithmetic. Factorization is intentionally capped at 10¹² to keep the interface responsive.">
      <label>Integer to inspect<input value={value} onChange={event => setValue(event.target.value)} inputMode="numeric"/></label>
      {result.error && <Notice tone="warning">{result.error}</Notice>}
      <div className="mv-result-grid"><Metric label="Prime status" value={result.prime === null ? "Not calculated" : result.prime ? "Prime" : result.number < 2n ? "Neither prime nor composite" : "Composite"}/><Metric label="Absolute value" value={formatBig(result.number < 0n ? -result.number : result.number)}/><Metric label="Prime factorization" value={result.factors.length ? result.factors.map(item => `${item.prime}${item.exponent > 1 ? `^${item.exponent}` : ""}`).join(" × ") : "Not available"}/></div>
      {result.factors.length > 0 && <div className="mv-factor-tree">{result.factors.map(item => <div key={item.prime}><b>{item.prime.toString()}</b><span>exponent {item.exponent}</span></div>)}</div>}
      <Notice>0 and 1 are neither prime nor composite. A negative integer has the same prime factors as its absolute value, with a separate negative sign.</Notice>
    </LabCard>
    <LabCard eyebrow="EUCLIDEAN ALGORITHM" title="GCD, LCM and extended GCD" intro="Each division replaces the pair (a, b) with (b, remainder). The final non-zero remainder is the greatest common divisor.">
      <div className="mv-control-grid two"><label>First integer<input value={a} onChange={event => setA(event.target.value)} inputMode="numeric"/></label><label>Second integer<input value={b} onChange={event => setB(event.target.value)} inputMode="numeric"/></label></div>
      {gcdResult.error && <Notice tone="warning">{gcdResult.error}</Notice>}
      {gcdResult.euclid && <><div className="mv-result-grid"><Metric label="GCD" value={formatBig(gcdResult.euclid.gcd)}/><Metric label="LCM" value={formatBig(gcdResult.lcm)}/><Metric label="Bézout identity" value={`${gcdResult.extended?.x}·a + ${gcdResult.extended?.y}·b`} detail={`= ${gcdResult.extended?.gcd}`}/></div><div className="mv-euclid-steps">{gcdResult.euclid.steps.map((item, index) => <div key={index}><span>{index + 1}</span><code>{item.dividend} = {item.divisor} × {item.quotient} + {item.remainder}</code></div>)}</div></>}
    </LabCard>
    <LabCard eyebrow="MODULAR ARITHMETIC" title="Modular clock" intro="A modulus wraps integer results around a fixed number of positions. Negative values are normalized to a remainder from 0 to m−1.">
      <div className="mv-control-grid three"><label>Base<input value={base} onChange={event => setBase(event.target.value)} inputMode="numeric"/></label><label>Exponent / second operand<input value={exponent} onChange={event => setExponent(event.target.value)} inputMode="numeric"/></label><label>Modulus m<input value={modulus} onChange={event => setModulus(event.target.value)} inputMode="numeric"/></label></div>
      {modular.error && <Notice tone="warning">{modular.error}</Notice>}
      {!modular.error && <div className="mv-result-grid"><Metric label="(a + b) mod m" value={modular.add.toString()}/><Metric label="(a − b) mod m" value={modular.subtract.toString()}/><Metric label="(a × b) mod m" value={modular.multiply.toString()}/><Metric label="aᵇ mod m" value={modular.power.toString()}/></div>}
      <div className="mv-mod-clock">{modular.mod > 0n && modular.mod <= 24n ? Array.from({ length: Number(modular.mod) }, (_, index) => <span key={index} className={BigInt(index) === modular.add ? "is-current" : ""}>{index}</span>) : <small>Clock preview supports moduli up to 24. Exact modular calculations remain available for larger positive moduli.</small>}</div>
    </LabCard>
    <LabCard eyebrow="INTEGER SOLUTIONS" title="Linear Diophantine equation" intro="Solve ax + by = c in integers using the extended Euclidean algorithm.">
      <div className="mv-control-grid three"><label>a<input value={dioA} onChange={event => setDioA(event.target.value)}/></label><label>b<input value={dioB} onChange={event => setDioB(event.target.value)}/></label><label>c<input value={dioC} onChange={event => setDioC(event.target.value)}/></label></div>
      {dio.error && <Notice tone="warning">{dio.error}</Notice>}{dio.result && <><div className="mv-result-grid"><Metric label="Integer solution exists" value={dio.result.solvable ? "Yes" : "No"}/>{dio.result.solvable && <Metric label="One solution (x, y)" value={`(${dio.result.x}, ${dio.result.y})`}/>}<Metric label="gcd(a,b)" value={dio.result.gcd.toString()}/></div><Notice>{dio.result.note}</Notice></>}
    </LabCard>
    <LearningNotes idea="Prime numbers have exactly two positive divisors. Composite integers can be decomposed into prime factors." change="Change an integer to inspect primality, factorization and modular remainders." meaning="The Euclidean algorithm finds the GCD efficiently, even for large integers." deeper="The extended Euclidean algorithm finds x and y with ax + by = gcd(a,b). When gcd(a,m)=1, this also gives a modular inverse of a modulo m."/>
  </div>;
}

function ProbabilityWorkspace() {
  const [tab, setTab] = useState<"coin" | "dice" | "binomial" | "tree" | "bayes">("coin");
  const [trials, setTrials] = useState(1000); const [seed, setSeed] = useState(2026); const [p, setP] = useState(0.5);
  const [simulation, setSimulation] = useState(() => simulateCoinTosses(1000, 2026, 0.5));
  const [binN, setBinN] = useState(12); const [prior, setPrior] = useState(0.01); const [sensitivity, setSensitivity] = useState(0.95); const [falsePositive, setFalsePositive] = useState(0.05);
  const distribution = useMemo(() => binomialDistribution(binN, p), [binN, p]);
  const bayes = useMemo(() => { try { return { data: bayesPosterior(prior, sensitivity, falsePositive), error: "" }; } catch (error) { return { data: null, error: error instanceof Error ? error.message : "Invalid probabilities." }; } }, [prior, sensitivity, falsePositive]);
  const dice = useMemo(() => diceDistribution(), []);
  return <div className="mv-workspace-content mv-advanced-workspace">
    <div className="mv-module-intro"><div><span className="mv-kicker">RANDOM EXPERIMENT LAB</span><h3>Compare observed outcomes with theory</h3><p>Run repeatable experiments with a seed, inspect exact distributions, and explore conditional probability.</p></div><div className="mv-formula-chip">P(A) · E(X)</div></div>
    <Tabs value={tab} onChange={setTab} label="Probability laboratories" items={[{ value: "coin", label: "Coin toss" }, { value: "dice", label: "Dice" }, { value: "binomial", label: "Binomial distribution" }, { value: "tree", label: "Probability tree" }, { value: "bayes", label: "Bayes' theorem" }]}/>
    {tab === "coin" && <LabCard eyebrow="REPRODUCIBLE EXPERIMENT" title="Coin toss and law of large numbers" intro="A fixed seed creates the same pseudo-random sequence again. The first 120 individual outcomes are shown; all trials are counted.">
      <div className="mv-control-grid three"><label>Trials<input type="number" min="1" max="100000" value={trials} onChange={event => setTrials(Math.max(1, Math.min(100000, Number(event.target.value) || 1)))}/></label><label>Seed<input type="number" value={seed} onChange={event => setSeed(Number(event.target.value) || 1)}/></label><label>Probability of heads · {p.toFixed(2)}<input type="range" min="0" max="1" step="0.01" value={p} onChange={event => setP(Number(event.target.value))}/></label></div>
      <button type="button" className="mv-advanced-primary" onClick={() => setSimulation(simulateCoinTosses(trials, seed, p))}>Run reproducible experiment</button>
      <div className="mv-result-grid"><Metric label="Heads" value={simulation.heads.toLocaleString()}/><Metric label="Tails" value={simulation.tails.toLocaleString()}/><Metric label="Experimental P(H)" value={simulation.empirical.toFixed(4)}/><Metric label="Theoretical P(H)" value={simulation.theoretical.toFixed(4)}/></div>
      <div className="mv-probability-bars"><div><span>Heads · observed</span><i><b style={{ width: `${simulation.empirical * 100}%`, background: "#63d9c1" }}/></i></div><div><span>Tails · observed</span><i><b style={{ width: `${(1 - simulation.empirical) * 100}%`, background: "#a995ff" }}/></i></div><div><span>Heads · theoretical</span><i><b style={{ width: `${p * 100}%`, background: "#f2c36e" }}/></i></div></div>
      <div className="mv-outcome-strip">{simulation.outcomes.map((outcome, index) => <span key={index} className={outcome === "H" ? "is-head" : "is-tail"}>{outcome}</span>)}</div>
      {simulation.displayCapped && <p className="mv-note">Only the first 120 flips are drawn. All {simulation.trials.toLocaleString()} flips contribute to the displayed counts and frequency.</p>}
    </LabCard>}
    {tab === "dice" && <LabCard eyebrow="FINITE SAMPLE SPACE" title="Two six-sided dice" intro="There are 36 equally likely ordered outcomes. The sum distribution is derived by enumerating all pairs, not by sampling.">
      <div className="mv-dice-bars">{dice.map(item => <div key={item.sum}><b>{item.sum}</b><i><span style={{ height: `${item.count / 5 * 100}%` }}/></i><small>{item.count}/36</small></div>)}</div>
      <div className="mv-result-grid"><Metric label="Possible ordered outcomes" value="36"/><Metric label="Most likely sum" value="7" detail="6 of the 36 outcomes."/><Metric label="P(sum = 7)" value="1/6 ≈ 0.1667"/></div>
      <div className="mv-table-scroll"><table className="mv-table"><thead><tr><th>Sum</th><th>Ways</th><th>Probability</th></tr></thead><tbody>{dice.map(item => <tr key={item.sum}><td>{item.sum}</td><td>{item.count}</td><td>{(item.probability * 100).toFixed(2)}%</td></tr>)}</tbody></table></div>
    </LabCard>}
    {tab === "binomial" && <LabCard eyebrow="DISCRETE DISTRIBUTION" title="Binomial distribution" intro="X counts successes in n independent trials, each with the same success probability p.">
      <div className="mv-control-grid two"><label>Number of trials · n<input type="range" min="1" max="60" value={binN} onChange={event => setBinN(Number(event.target.value))}/><small>{binN} trials</small></label><label>Success probability · p<input type="range" min="0" max="1" step="0.01" value={p} onChange={event => setP(Number(event.target.value))}/><small>{p.toFixed(2)}</small></label></div>
      <div className="mv-distribution-bars">{distribution.map((value, index) => <div key={index} title={`P(X=${index}) = ${value.toFixed(5)}`}><i style={{ height: `${Math.max(1, value * 100 / Math.max(...distribution, 1e-9))}%` }}/><small>{index}</small></div>)}</div>
      <div className="mv-result-grid"><Metric label="Expected value np" value={formatNumber(binN * p)}/><Metric label="Variance np(1−p)" value={formatNumber(binN * p * (1 - p))}/><Metric label="Probability total" value={distribution.reduce((sum, value) => sum + value, 0).toFixed(10)}/></div>
    </LabCard>}
    {tab === "tree" && <LabCard eyebrow="BRANCHING OUTCOMES" title="Two-stage probability tree" intro="The first event splits into A and not-A. The second stage uses conditional probabilities that may differ by branch.">
      <div className="mv-control-grid three"><label>P(A) · {prior.toFixed(2)}<input type="range" min="0" max="1" step="0.01" value={prior} onChange={event => setPrior(Number(event.target.value))}/></label><label>P(B|A) · {sensitivity.toFixed(2)}<input type="range" min="0" max="1" step="0.01" value={sensitivity} onChange={event => setSensitivity(Number(event.target.value))}/></label><label>P(B|not A) · {falsePositive.toFixed(2)}<input type="range" min="0" max="1" step="0.01" value={falsePositive} onChange={event => setFalsePositive(Number(event.target.value))}/></label></div>
      <div className="mv-probability-tree"><div><b>Start</b><span>1.00</span></div><section><div><b>A</b><span>{prior.toFixed(3)}</span><i style={{ width: `${prior * 100}%` }}/></div><div><b>not A</b><span>{(1-prior).toFixed(3)}</span><i style={{ width: `${(1-prior) * 100}%` }}/></div></section><section><div><b>A and B</b><span>{(prior * sensitivity).toFixed(4)}</span></div><div><b>A and not B</b><span>{(prior * (1-sensitivity)).toFixed(4)}</span></div><div><b>not A and B</b><span>{((1-prior) * falsePositive).toFixed(4)}</span></div><div><b>not A and not B</b><span>{((1-prior) * (1-falsePositive)).toFixed(4)}</span></div></section></div>
      <Metric label="Total probability of B" value={(prior * sensitivity + (1-prior) * falsePositive).toFixed(5)}/>
    </LabCard>}
    {tab === "bayes" && <LabCard eyebrow="CONDITIONAL PROBABILITY" title="Bayes' theorem explorer" intro="Update a prior probability after observing evidence, using sensitivity and false-positive rate.">
      <div className="mv-control-grid three"><label>Prior P(A) · {prior.toFixed(3)}<input type="range" min="0" max="1" step="0.001" value={prior} onChange={event => setPrior(Number(event.target.value))}/></label><label>Sensitivity P(B|A) · {sensitivity.toFixed(3)}<input type="range" min="0" max="1" step="0.001" value={sensitivity} onChange={event => setSensitivity(Number(event.target.value))}/></label><label>False positive P(B|not A) · {falsePositive.toFixed(3)}<input type="range" min="0" max="1" step="0.001" value={falsePositive} onChange={event => setFalsePositive(Number(event.target.value))}/></label></div>
      {bayes.error ? <Notice tone="warning">{bayes.error}</Notice> : bayes.data && <div className="mv-result-grid"><Metric label="Posterior P(A|B)" value={`${(bayes.data.posterior * 100).toFixed(3)}%`}/><Metric label="Evidence P(B)" value={bayes.data.evidence.toFixed(5)}/><Metric label="Joint probability P(A∩B)" value={bayes.data.joint.toFixed(5)}/></div>}
      <Notice>Posterior = sensitivity × prior ÷ [sensitivity × prior + false-positive rate × (1 − prior)].</Notice>
    </LabCard>}
    <LearningNotes idea="Theoretical probability comes from a model. Experimental probability is the frequency observed in a finite run." change="Change the trial count and seed, then compare the observed heads fraction with p." meaning="Repeated trials often move the empirical frequency toward the theoretical probability, but a finite run need not match it exactly." deeper="The law of large numbers describes convergence of sample averages under suitable assumptions. It does not say every short experiment will be balanced."/>
  </div>;
}

function LinearAlgebraWorkspace() {
  const [matrix, setMatrix] = useState<Matrix>([[2, 1], [1, 3]]); const [matrixB, setMatrixB] = useState<Matrix>([[1, 2], [0, 1]]); const [vector, setVector] = useState<[number, number]>([1, 2]); const [vectorW, setVectorW] = useState<[number, number]>([2, 1]); const [scalar, setScalar] = useState(2);
  const [gaussSize, setGaussSize] = useState(3);
  const [gaussMatrix, setGaussMatrix] = useState<Matrix>([[2, 1, -1], [-3, -1, 2], [-2, 1, 2]]);
  const [gaussRhs, setGaussRhs] = useState([8, -11, -3]);
  const transformed = matrix.map(row => row[0] * vector[0] + row[1] * vector[1]);
  // These are deliberately direct, bounded 2x2 calculations. Keeping them
  // derived from the current inputs avoids manual memoization constraints and
  // ensures every displayed matrix value stays synchronized with its editor.
  const determinant = determinant2(matrix);
  const inverse = inverse2(matrix);
  const eigen = eigenvalues2(matrix);
  const eigenDirections = eigenvectors2(matrix);
  const matrixProduct = multiplyMatrices(matrix, matrixB);
  const matrixSum = addMatrices(matrix, matrixB);
  const matrixDifference = subtractMatrices(matrix, matrixB);
  const scaledMatrix = scaleMatrix(matrix, scalar);
  const dotProduct = vector[0] * transformed[0] + vector[1] * transformed[1];
  const vectorMagnitude = Math.hypot(vector[0], vector[1]);
  const vectorOps = vectorOperations2(vector, vectorW);
  // The editor caps systems at 6x6; direct elimination keeps the displayed
  // steps tied to the exact current matrix without compiler-sensitive memoization.
  const elimination = (() => { try { return { data: gaussianElimination(gaussMatrix, gaussRhs), error: "" }; } catch (error) { return { data: null, error: error instanceof Error ? error.message : "Invalid system." }; } })();
  const boundedNumber = (raw: string, previous: number) => { const value = Number(raw); return Number.isFinite(value) && Math.abs(value) <= 1e6 ? value : previous; };
  const setCell = (row: number, column: number, value: number) => setMatrix(current => current.map((values, rowIndex) => values.map((item, columnIndex) => rowIndex === row && columnIndex === column ? value : item)));
  const setBCell = (row: number, column: number, value: number) => setMatrixB(current => current.map((values, rowIndex) => values.map((item, columnIndex) => rowIndex === row && columnIndex === column ? value : item)));
  const setGaussCell = (row: number, column: number, value: number) => setGaussMatrix(current => current.map((values, rowIndex) => values.map((item, columnIndex) => rowIndex === row && columnIndex === column ? value : item)));
  const setSystemSize = (next: number) => { setGaussSize(next); setGaussMatrix(Array.from({ length: next }, (_, row) => Array.from({ length: next }, (_, column) => row === column ? 1 : 0))); setGaussRhs(Array(next).fill(1)); };
  const polygon = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => `${260 + x * 45},${160 - y * 45}`).join(" ");
  const maxTransformed = Math.max(1, ...[[-1,-1],[1,-1],[1,1],[-1,1]].flatMap(([x,y]) => [Math.abs(matrix[0][0] * x + matrix[0][1] * y), Math.abs(matrix[1][0] * x + matrix[1][1] * y)]));
  const transformScale = Math.min(45, 105 / maxTransformed);
  const transformedPolygon = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => `${260 + (matrix[0][0] * x + matrix[0][1] * y) * transformScale},${160 - (matrix[1][0] * x + matrix[1][1] * y) * transformScale}`).join(" ");
  return <div className="mv-workspace-content mv-advanced-workspace">
    <div className="mv-module-intro"><div><span className="mv-kicker">VECTOR & MATRIX LAB</span><h3>See what a matrix does to a vector and a shape</h3><p>Change matrix entries, inspect determinant and inverse, solve linear systems and view real eigen-directions.</p></div><div className="mv-formula-chip">Ax = b</div></div>
    <LabCard eyebrow="2D TRANSFORMATION" title="Matrix and vector laboratory" intro="Edit the 2 × 2 matrix and input vector. The same matrix drives the numerical results and the transformed square.">
      <div className="mv-matrix-editor"><div><strong>Matrix A</strong>{matrix.map((row, rowIndex) => <div className="mv-matrix-row" key={rowIndex}>{row.map((value, columnIndex) => <input aria-label={`Matrix A row ${rowIndex + 1} column ${columnIndex + 1}`} key={columnIndex} type="number" value={value} onChange={event => setCell(rowIndex, columnIndex, boundedNumber(event.target.value, value))}/>)}</div>)}</div><div><strong>Matrix B</strong>{matrixB.map((row, rowIndex) => <div className="mv-matrix-row" key={rowIndex}>{row.map((value, columnIndex) => <input aria-label={`Matrix B row ${rowIndex + 1} column ${columnIndex + 1}`} key={columnIndex} type="number" value={value} onChange={event => setBCell(rowIndex, columnIndex, boundedNumber(event.target.value, value))}/>)}</div>)}</div><div><strong>Vector v</strong>{vector.map((value, index) => <div className="mv-matrix-row" key={index}><input aria-label={`Vector v component ${index + 1}`} type="number" value={value} onChange={event => setVector(current => current.map((item, itemIndex) => itemIndex === index ? boundedNumber(event.target.value, item) : item) as [number, number])}/></div>)}</div><div><strong>Vector w</strong>{vectorW.map((value, index) => <div className="mv-matrix-row" key={index}><input aria-label={`Vector w component ${index + 1}`} type="number" value={value} onChange={event => setVectorW(current => current.map((item, itemIndex) => itemIndex === index ? boundedNumber(event.target.value, item) : item) as [number, number])}/></div>)}</div></div>
      <div className="mv-control-grid"><label>Scalar multiplier k<input type="number" min="-1000000" max="1000000" step="0.5" value={scalar} onChange={event => setScalar(boundedNumber(event.target.value, scalar))}/></label></div>
      <div className="mv-result-grid"><Metric label="A + B" value={`[[${matrixSum[0].map(value => formatNumber(value)).join(", ")}], [${matrixSum[1].map(value => formatNumber(value)).join(", ")}]]`}/><Metric label="A − B" value={`[[${matrixDifference[0].map(value => formatNumber(value)).join(", ")}], [${matrixDifference[1].map(value => formatNumber(value)).join(", ")}]]`}/><Metric label="kA" value={`[[${scaledMatrix[0].map(value => formatNumber(value)).join(", ")}], [${scaledMatrix[1].map(value => formatNumber(value)).join(", ")}]]`}/><Metric label="A × v" value={`(${formatNumber(transformed[0])}, ${formatNumber(transformed[1])})`}/><Metric label="Determinant" value={formatNumber(determinant)}/><Metric label="Inverse" value={inverse ? `[[${formatNumber(inverse[0][0])}, ${formatNumber(inverse[0][1])}], [${formatNumber(inverse[1][0])}, ${formatNumber(inverse[1][1])}]]` : "Singular · no inverse"}/><Metric label="A × B" value={`[[${matrixProduct[0].map(value => formatNumber(value)).join(", ")}], [${matrixProduct[1].map(value => formatNumber(value)).join(", ")}]]`}/><Metric label="|v| · v·Av" value={`${formatNumber(vectorMagnitude)} · ${formatNumber(dotProduct)}`}/><Metric label="v + w" value={`(${vectorOps.add.map(value => formatNumber(value)).join(", ")})`}/><Metric label="v − w · v·w · 2D cross" value={`(${vectorOps.subtract.map(value => formatNumber(value)).join(", ")}) · ${formatNumber(vectorOps.dot)} · ${formatNumber(vectorOps.cross)}`}/><Metric label="Real eigenvalues" value={eigen.real ? eigen.values.map(value => formatNumber(value)).join(", ") : "Complex pair"}/></div>
      <div className="mv-transform-visual"><svg viewBox="0 0 520 320" role="img" aria-label="Square before and after applying the selected two by two matrix"><line x1="20" x2="500" y1="160" y2="160" className="mv-chart-axis"/><line x1="260" x2="260" y1="15" y2="305" className="mv-chart-axis"/><polygon points={polygon} fill="rgba(95,211,235,.12)" stroke="#61d7e8" strokeWidth="2"/><polygon points={transformedPolygon} fill="rgba(169,149,255,.16)" stroke="#a995ff" strokeWidth="2.5"/>{eigenDirections.vectors.map((direction, index) => <line key={index} x1={260 - direction.x * 105} y1={160 + direction.y * 105} x2={260 + direction.x * 105} y2={160 - direction.y * 105} stroke={index === 0 ? "#f2c36e" : "#62d5ee"} strokeWidth="2.2" strokeDasharray="5 4"/>)}<text x="24" y="25" className="mv-chart-caption">Original square: cyan · transformed: purple</text></svg></div>
      <div className="mv-eigen-note">{eigen.note}</div>
    </LabCard>
    <LabCard eyebrow="GAUSSIAN ELIMINATION" title="Solve a system step by step" intro="Partial pivoting chooses the largest available pivot in each column. Row operations are recorded so the calculation can be inspected.">
      <label>System size<select value={gaussSize} onChange={event => setSystemSize(Number(event.target.value))}><option value={2}>2 × 2</option><option value={3}>3 × 3</option><option value={4}>4 × 4</option><option value={5}>5 × 5</option><option value={6}>6 × 6</option></select></label>
      <div className="mv-gauss-editor">{gaussMatrix.map((row, rowIndex) => <div key={rowIndex}>{row.map((value, columnIndex) => <input key={columnIndex} aria-label={`Coefficient row ${rowIndex + 1} column ${columnIndex + 1}`} type="number" value={value} onChange={event => setGaussCell(rowIndex, columnIndex, boundedNumber(event.target.value, value))}/ >)}<span> = </span><input aria-label={`Right side row ${rowIndex + 1}`} type="number" value={gaussRhs[rowIndex]} onChange={event => setGaussRhs(current => current.map((item, index) => index === rowIndex ? boundedNumber(event.target.value, item) : item))}/></div>)}</div>
      {elimination.error && <Notice tone="warning">{elimination.error}</Notice>}
      {elimination.data && <><div className="mv-result-grid"><Metric label="System classification" value={elimination.data.classification}/><Metric label="Rank" value={String(elimination.data.rank)}/><Metric label="Solution" value={elimination.data.solution ? `(${elimination.data.solution.map(value => formatNumber(value)).join(", ")})` : "No unique vector"}/></div><div className="mv-euclid-steps">{elimination.data.steps.map((step, index) => <div key={index}><span>{index + 1}</span><div><b>{step.label}</b><code>{step.matrix.map(row => `[${row.map(value => Number(value.toFixed(4))).join(", ")}]`).join("  ")}</code></div></div>)}</div></>}
    </LabCard>
    <LearningNotes idea="A vector is a quantity with components. A matrix describes a linear transformation that changes those components." change="Edit the matrix and vector. Watch the transformed vector, square, determinant and eigenvalues update." meaning="A zero determinant means the transformation collapses area and has no inverse." deeper="A real eigenvector points along a direction that the transformation keeps on its line. This explorer displays real eigenvalues for 2 × 2 matrices; complex eigen-directions are not drawn."/>
  </div>;
}

function CalculusWorkspace() {
  const [expression, setExpression] = useState("x^2"); const [x0, setX0] = useState(2);
  const [start, setStart] = useState(0); const [end, setEnd] = useState(3); const [rectangles, setRectangles] = useState(12); const [method, setMethod] = useState<RiemannMethod>("midpoint");
  const [limitDirection, setLimitDirection] = useState<"left" | "right" | "both">("both");
  // The expression parser and all calculus displays have explicit small bounds:
  // 200 rectangles and 161 graph samples. Direct derivation avoids manual
  // useMemo dependency inference conflicts while keeping every view in sync.
  const parsed = (() => { try { return { node: parseMathExpression(expression), error: "" }; } catch (error) { return { node: null, error: error instanceof Error ? error.message : "Invalid function." }; } })();
  const derivative = (() => { if (!parsed.node) return null; try { return { data: numericalDerivative(parsed.node, x0), error: "" }; } catch (error) { return { data: null, error: error instanceof Error ? error.message : "Derivative unavailable." }; } })();
  const limits = (() => { if (!parsed.node) return null; try { return limitApproach(parsed.node, x0, limitDirection); } catch { return null; } })();
  const integral = (() => { if (!parsed.node) return null; try { return { data: riemannSum(parsed.node, start, end, rectangles, method), error: "" }; } catch (error) { return { data: null, error: error instanceof Error ? error.message : "Integral estimate unavailable." }; } })();
  const volume = (() => { if (!parsed.node) return null; try { return { data: riemannVolume(parsed.node, start, end, rectangles, method), error: "" }; } catch (error) { return { data: null, error: error instanceof Error ? error.message : "Volume estimate unavailable." }; } })();
  const chart = (() => {
    if (!parsed.node || !Number.isFinite(start) || !Number.isFinite(end) || start === end) return null;
    const values = Array.from({ length: 161 }, (_, index) => { const x = start + (end - start) * index / 160; return { x, y: evaluateAt(parsed.node!, x) }; });
    const valid = values.map(item => item.y).filter((value): value is number => value !== null && Math.abs(value) < 1e5);
    const minimum = Math.min(-1, ...valid); const maximum = Math.max(1, ...valid); const span = Math.max(2, maximum - minimum); const low = minimum - span * 0.12; const high = maximum + span * 0.12;
    const xPix = (x: number) => 40 + (x - start) / (end - start) * 680;
    const yPix = (y: number) => 250 - (y - low) / (high - low) * 210;
    let path = ""; let connected = false;
    for (const item of values) { if (item.y === null || Math.abs(item.y) >= 1e5) { connected = false; continue; } path += `${connected ? "L" : "M"}${xPix(item.x)},${yPix(item.y)} `; connected = true; }
    const bars = integral?.data?.bars.map(item => {
      const zero = yPix(0); const sample = yPix(item.height); const x = xPix(item.x);
      const width = Math.abs(xPix(item.x + integral.data!.width) - x);
      return { x, y: Math.min(sample, zero), width, height: Math.abs(zero - sample) };
    }) ?? [];
    const tangent = derivative?.data ? (() => { const y = evaluateAt(parsed.node!, x0); if (y === null) return ""; const slope = derivative.data!.slope; const y1 = y + slope * (start - x0); const y2 = y + slope * (end - x0); return `M${xPix(start)},${yPix(y1)} L${xPix(end)},${yPix(y2)}`; })() : "";
    return { values, low, high, xPix, yPix, path, bars, tangent };
  })();
  const atPoint = parsed.node ? evaluateAt(parsed.node, x0) : null;
  return <div className="mv-workspace-content mv-advanced-workspace">
    <div className="mv-module-intro"><div><span className="mv-kicker">CALCULUS VISUAL LAB</span><h3>See limits, slopes and accumulated area</h3><p>Use the same function across limit inspection, numerical differentiation, tangent lines and Riemann sums.</p></div><div className="mv-formula-chip">lim · f′(x) · ∫f(x)dx</div></div>
    <LabCard eyebrow="ONE FUNCTION, THREE VIEWS" title="Function, derivative and integral explorer" intro="Enter a supported function of x. Trigonometric inputs use radians. The derivative and integral tools are numerical approximations, not symbolic algebra.">
      <div className="mv-control-grid three"><label>Function f(x)<input value={expression} onChange={event => setExpression(event.target.value)} spellCheck={false}/><small>Try x^2, sin(x), exp(x), ln(x), sqrt(x), 1/x</small></label><label>Point x₀ · {x0.toFixed(3)}<input type="range" min={Math.min(start, end)} max={Math.max(start, end)} step="0.01" value={Math.min(Math.max(x0, Math.min(start, end)), Math.max(start, end))} onChange={event => setX0(Number(event.target.value))}/></label><label>Limit approach<select value={limitDirection} onChange={event => setLimitDirection(event.target.value as "left" | "right" | "both")}><option value="both">Both sides</option><option value="left">Left-hand</option><option value="right">Right-hand</option></select></label></div>
      {parsed.error && <Notice tone="warning">{parsed.error}</Notice>}
      {parsed.node && <><div className="mv-advanced-chart-wrap"><svg className="mv-advanced-chart mv-calculus-chart" viewBox="0 0 760 280" role="img" aria-label="Function curve, tangent line and Riemann rectangles"><line x1="40" x2="720" y1={chart?.yPix(0) ?? 250} y2={chart?.yPix(0) ?? 250} className="mv-chart-axis"/><line x1={chart?.xPix(0) ?? 40} x2={chart?.xPix(0) ?? 40} y1="35" y2="250" className="mv-chart-axis"/>{chart?.bars.map((item, index) => <rect key={index} x={item.x} y={item.y} width={item.width} height={item.height} fill="rgba(169,149,255,.16)" stroke="rgba(169,149,255,.55)" strokeWidth=".7"/>)}<path d={chart?.path ?? ""} fill="none" stroke="#60d4e8" strokeWidth="3" strokeLinecap="round"/><path d={chart?.tangent ?? ""} fill="none" stroke="#f2c36e" strokeWidth="2" strokeDasharray="7 5"/>{atPoint !== null && <circle cx={chart?.xPix(x0)} cy={chart?.yPix(atPoint)} r="5" fill="#a995ff" stroke="#fff" strokeWidth="1.5"/>}<text x="380" y="273" textAnchor="middle">x</text><text x="15" y="20">y</text></svg></div>
      <div className="mv-result-grid"><Metric label={`f(${x0})`} value={atPoint === null ? "Undefined" : formatNumber(atPoint)}/><Metric label="Numerical derivative f′(x₀)" value={derivative?.data ? formatNumber(derivative.data.slope) : "Unavailable"} detail="Central difference approximation."/><Metric label="Limit estimate near x₀" value={limits?.estimate === null || limits?.estimate === undefined ? "Not established" : formatNumber(limits.estimate)} detail="Sample-based evidence, not a proof."/><Metric label="Tangent line" value={derivative?.data && atPoint !== null ? `y − ${formatNumber(atPoint)} ≈ ${formatNumber(derivative.data.slope)}(x − ${x0})` : "Unavailable"}/></div>
      {derivative?.error && <Notice tone="warning">{derivative.error}</Notice>}
      <div className="mv-limit-table"><strong>Approach from the left and right</strong><div><span>Distance h</span><span>f(x₀ − h)</span><span>f(x₀ + h)</span></div>{limits?.rows.map(row => <div key={row.h}><span>{row.h}</span><span>{row.left === null ? "Undefined" : formatNumber(row.left, 6)}</span><span>{row.right === null ? "Undefined" : formatNumber(row.right, 6)}</span></div>)}</div>
      <Notice>{limits?.note} The value f(x₀) is displayed separately from the sampled limit estimate.</Notice></>}
    </LabCard>
    <LabCard eyebrow="INTEGRAL CALCULUS" title="Riemann sum explorer" intro="The rectangles use the selected left, right or midpoint sample. Signed area is the sum of height × width, so portions below the x-axis subtract.">
      <div className="mv-control-grid four"><label>Lower bound a<input type="number" value={start} onChange={event => setStart(Number(event.target.value))}/></label><label>Upper bound b<input type="number" value={end} onChange={event => setEnd(Number(event.target.value))}/></label><label>Rectangles n<input type="range" min="1" max="200" value={rectangles} onChange={event => setRectangles(Number(event.target.value))}/><small>{rectangles}</small></label><label>Sampling<select value={method} onChange={event => setMethod(event.target.value as RiemannMethod)}><option value="left">Left endpoints</option><option value="right">Right endpoints</option><option value="midpoint">Midpoints</option></select></label></div>
      {integral?.error && <Notice tone="warning">{integral.error}</Notice>}
      {integral?.data && <div className="mv-result-grid"><Metric label="Signed Riemann sum" value={formatNumber(integral.data.total, 7)} detail="Numerical approximation, not an exact antiderivative."/><Metric label="Rectangle width Δx" value={formatNumber(integral.data.width, 6)}/><Metric label="Sampling method" value={method}/><Metric label="Volume about x-axis" value={volume?.data ? formatNumber(volume.data.total, 7) : "Unavailable"} detail="Disk method · numerical approximation."/></div>}{volume?.error && <Notice tone="warning">Volume estimate: {volume.error}</Notice>}
      <p className="mv-note">The Fundamental Theorem of Calculus connects the derivative of accumulated signed area to the original function when its hypotheses hold. Volume uses the disk method V ≈ Σπ[f(xᵢ)]²Δx around the x-axis. Both are numerical approximations; no symbolic antiderivative is claimed.</p>
    </LabCard>
    <LearningNotes idea="A limit asks what values approach. A derivative measures local rate of change. An integral accumulates signed area." change="Move x₀ and adjust the bounds or rectangle count. The curve, tangent and sum use the same selected function." meaning="The tangent slope is a numerical derivative estimate; rectangles approximate the signed definite integral." deeper="Central differences estimate f′(x) using [f(x+h)−f(x−h)]/(2h). Riemann sums approximate ∫ₐᵇf(x)dx. Discontinuities or undefined samples make the estimate unavailable instead of silently filling gaps."/>
  </div>;
}

export default function AdvancedMathWorkspaces({ topic }: { topic: AdvancedTopicId }) {
  switch (topic) {
    case "combinatorics": return <CombinatoricsWorkspace/>;
    case "recurrences": return <RecurrencesWorkspace/>;
    case "complexity": return <ComplexityWorkspace/>;
    case "graphs": return <GraphTheoryWorkspace/>;
    case "number-theory": return <NumberTheoryWorkspace/>;
    case "probability": return <ProbabilityWorkspace/>;
    case "linear-algebra": return <LinearAlgebraWorkspace/>;
    case "calculus": return <CalculusWorkspace/>;
  }
}

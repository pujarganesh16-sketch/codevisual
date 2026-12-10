import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import "./MathematicsVisualizer.css";
import "./math/advanced-math.css";
import AdvancedMathWorkspaces from "./math/AdvancedMathWorkspaces";
import {
  binaryArithmetic, bitwiseOperation, buildTruthTable, checkBooleanEquivalence, convertInteger,
  evaluateGate, findApproximateRootsFromSamples, getProofSteps, integerRepresentation,
  parseMathExpression, sampleFunction, safeEvaluateMath, selectNumericOrderStatistic, type BitOperation, type IntegerBase,
  type ProofKind,
} from "./math/mathEngine";

type TopicId = "binary" | "boolean" | "functions" | "proofs" | "combinatorics" | "recurrences" | "complexity" | "graphs" | "number-theory" | "probability" | "linear-algebra" | "calculus";
type Topic = { id: TopicId; number: string; title: string; description: string; phase: number; status: "ready" | "planned"; concept: string };

const TOPICS: Topic[] = [
  { id: "binary", number: "01", title: "Binary mathematics", description: "Bits, bases, arithmetic and integer representation", phase: 1, status: "ready", concept: "See how place value, carries, bit masks and fixed-width integers encode information." },
  { id: "boolean", number: "02", title: "Boolean algebra", description: "Logic gates, expressions and truth tables", phase: 1, status: "ready", concept: "Change logical inputs and trace how a proposition or circuit produces its output." },
  { id: "functions", number: "03", title: "Functions and graphs", description: "Plot equations and inspect behavior", phase: 1, status: "ready", concept: "A function maps each allowed input to an output. Explore that relationship directly on a coordinate plane." },
  { id: "proofs", number: "04", title: "Proofs and logic", description: "Induction, contradiction and invariants", phase: 1, status: "ready", concept: "A proof is a chain of justified statements. Inspect the role of every assumption and inference." },
  { id: "combinatorics", number: "05", title: "Combinatorics", description: "Count arrangements, selections and choices", phase: 2, status: "ready", concept: "Explore why order, repetition and selection constraints change a count." },
  { id: "recurrences", number: "06", title: "Recurrences and recursion", description: "Sequences, call trees and recurrence relations", phase: 2, status: "ready", concept: "See how a term or subproblem is defined using earlier terms or smaller subproblems." },
  { id: "complexity", number: "07", title: "Algorithm complexity", description: "Growth rates and asymptotic analysis", phase: 2, status: "ready", concept: "Compare how theoretical work grows as input size increases." },
  { id: "graphs", number: "08", title: "Graph theory", description: "Vertices, edges and graph properties", phase: 3, status: "ready", concept: "Build a network and investigate paths, connectivity and structure." },
  { id: "number-theory", number: "09", title: "Number theory", description: "Primes, divisibility and modular arithmetic", phase: 3, status: "ready", concept: "Experiment with integer structure, remainders and prime factors." },
  { id: "probability", number: "10", title: "Probability", description: "Random experiments and distributions", phase: 3, status: "ready", concept: "Compare observed outcomes with mathematical probabilities." },
  { id: "linear-algebra", number: "11", title: "Linear algebra", description: "Vectors, matrices and transformations", phase: 4, status: "ready", concept: "Connect matrix operations to geometric transformations and linear systems." },
  { id: "calculus", number: "12", title: "Calculus", description: "Limits, derivatives and integrals", phase: 4, status: "ready", concept: "Explore local rate of change and accumulated signed area geometrically." },
];

function ErrorMessage({ children }: { children: string }) {
  return <p className="mv-error" role="alert">{children}</p>;
}

function ResultValue({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return <div className="mv-result"><span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}</div>;
}

function BinaryWorkspace() {
  const [source, setSource] = useState("42");
  const [base, setBase] = useState<IntegerBase>(10);
  const conversion = useMemo(() => { try { return { data: convertInteger(source, base), error: "" }; } catch (error) { return { data: null, error: error instanceof Error ? error.message : "Invalid number." }; } }, [source, base]);
  const [left, setLeft] = useState("1011");
  const [right, setRight] = useState("0110");
  const [operation, setOperation] = useState<"+" | "-" | "*">("+");
  const arithmetic = useMemo(() => { try { return { data: binaryArithmetic(left, right, operation), error: "" }; } catch (error) { return { data: null, error: error instanceof Error ? error.message : "Invalid binary operation." }; } }, [left, right, operation]);
  const [width, setWidth] = useState(8);
  const [integer, setInteger] = useState("-5");
  const representation = useMemo(() => { try { return { data: integerRepresentation(integer, width), error: "" }; } catch (error) { return { data: null, error: error instanceof Error ? error.message : "Invalid integer." }; } }, [integer, width]);
  const [bitLeft, setBitLeft] = useState("10101100");
  const [bitRight, setBitRight] = useState("00001111");
  const [bitOperation, setBitOperation] = useState<BitOperation>("XOR");
  const [shift, setShift] = useState(1);
  const bits = useMemo(() => { try { return { data: bitwiseOperation(bitLeft, bitRight, bitOperation, width, shift), error: "" }; } catch (error) { return { data: null, error: error instanceof Error ? error.message : "Invalid bit operation." }; } }, [bitLeft, bitRight, bitOperation, width, shift]);
  const [active, setActive] = useState<"convert" | "arithmetic" | "bits" | "integers">("convert");
  return <div className="mv-workspace-content">
    <div className="mv-lab-tabs" role="group" aria-label="Binary mathematics laboratories">
      {[["convert", "Base converter"], ["arithmetic", "Arithmetic"], ["bits", "Bit operations"], ["integers", "Integer representation"]].map(([id, label]) => <button key={id} type="button" aria-pressed={active === id} className={active === id ? "is-active" : ""} onClick={() => setActive(id as typeof active)}>{label}</button>)}
    </div>
    {active === "convert" && <section className="mv-lab-panel">
      <div className="mv-panel-heading"><div><span className="mv-kicker">PLACE VALUE</span><h3>Number system converter</h3><p>Enter an integer in the selected base. Each representation is calculated from the same exact BigInt value.</p></div></div>
      <div className="mv-control-grid"><label>Number<input value={source} onChange={event => setSource(event.target.value)} spellCheck={false} /></label><label>Input base<select value={base} onChange={event => setBase(Number(event.target.value) as IntegerBase)}><option value={2}>Binary · 2</option><option value={8}>Octal · 8</option><option value={10}>Decimal · 10</option><option value={16}>Hexadecimal · 16</option></select></label></div>
      {conversion.error && <ErrorMessage>{conversion.error}</ErrorMessage>}
      {conversion.data && <><div className="mv-result-grid"><ResultValue label="Binary · base 2" value={conversion.data.binary} /><ResultValue label="Octal · base 8" value={conversion.data.octal} /><ResultValue label="Decimal · base 10" value={conversion.data.decimal} /><ResultValue label="Hexadecimal · base 16" value={conversion.data.hexadecimal} /></div><div className="mv-explanation"><h4>Conversion reasoning</h4><ol>{conversion.data.steps.map((step, index) => <li key={index}>{step}</li>)}</ol></div></>}
      <p className="mv-note">Current converter scope: whole numbers only. Fractional-base conversion is not included in this release.</p>
    </section>}
    {active === "arithmetic" && <section className="mv-lab-panel">
      <div className="mv-panel-heading"><div><span className="mv-kicker">COLUMN BY COLUMN</span><h3>Binary arithmetic laboratory</h3><p>Follow each carry or borrow from the least-significant bit to the most-significant bit.</p></div></div>
      <div className="mv-control-grid three"><label>First binary number<input value={left} onChange={event => setLeft(event.target.value)} spellCheck={false} /></label><label>Operation<select value={operation} onChange={event => setOperation(event.target.value as typeof operation)}><option value="+">Addition (+)</option><option value="-">Subtraction (−)</option><option value="*">Multiplication (×)</option></select></label><label>Second binary number<input value={right} onChange={event => setRight(event.target.value)} spellCheck={false} /></label></div>
      {arithmetic.error && <ErrorMessage>{arithmetic.error}</ErrorMessage>}
      {arithmetic.data && <><div className="mv-arithmetic-visual"><div className="mv-arithmetic-line"><span>{arithmetic.data.left}</span><b>{operation}</b></div><div className="mv-arithmetic-line"><span>{arithmetic.data.right}</span></div><div className="mv-arithmetic-answer"><span>{arithmetic.data.binaryResult}</span><small>Binary result</small><strong>{arithmetic.data.decimalResult}</strong><small>Decimal result</small></div></div>{arithmetic.data.columns.length > 0 && <div className="mv-table-scroll"><table className="mv-table"><thead><tr><th>Bit column</th><th>Minuend / first bit</th><th>Subtrahend / second bit</th><th>Carry / borrow in</th><th>Result bit</th><th>Carry / borrow out</th></tr></thead><tbody>{arithmetic.data.columns.map(column => <tr key={column.bit}><td>{column.bit} (from right)</td><td>{column.a}</td><td>{column.b}</td><td>{column.carryIn ?? column.borrowIn ?? 0}</td><td><strong>{column.result}</strong></td><td>{column.carryOut ?? column.borrowOut ?? 0}</td></tr>)}</tbody></table></div>}<div className="mv-explanation"><h4>Step-by-step</h4><ol>{arithmetic.data.steps.map((step, index) => <li key={index}>{step}</li>)}</ol></div></>}
    </section>}
    {active === "bits" && <section className="mv-lab-panel">
      <div className="mv-panel-heading"><div><span className="mv-kicker">BIT MASKS</span><h3>Bit manipulation laboratory</h3><p>All operations are evaluated inside the selected fixed-width bit pattern. NOT is masked to that width.</p></div></div>
      <div className="mv-control-grid three"><label>Operand A<input value={bitLeft} onChange={event => setBitLeft(event.target.value)} spellCheck={false} /></label><label>Operation<select value={bitOperation} onChange={event => setBitOperation(event.target.value as BitOperation)}>{["AND", "OR", "XOR", "NOT", "LSHIFT", "RSHIFT"].map(value => <option key={value}>{value}</option>)}</select></label><label>Operand B<input value={bitRight} onChange={event => setBitRight(event.target.value)} spellCheck={false} disabled={bitOperation === "NOT"} /></label></div>
      <div className="mv-control-grid"><label>Bit width<select value={width} onChange={event => setWidth(Number(event.target.value))}>{[4, 8, 16, 32, 64].map(value => <option key={value} value={value}>{value} bits</option>)}</select></label>{(bitOperation === "LSHIFT" || bitOperation === "RSHIFT") && <label>Shift amount<input type="number" min="0" max={width} value={shift} onChange={event => setShift(Number(event.target.value))} /></label>}</div>
      {bits.error && <ErrorMessage>{bits.error}</ErrorMessage>}
      {bits.data && <><div className="mv-bit-strip"><div><span>Operand A</span><strong>{bitLeft.padStart(width, "0")}</strong></div>{bitOperation !== "NOT" && <div><span>Operand B</span><strong>{bitRight.padStart(width, "0")}</strong></div>}<div className="is-result"><span>Result · {bitOperation}</span><strong>{bits.data.binary}</strong><small>{bits.data.decimal} in decimal</small></div></div><p className="mv-note">Bit positions are counted from 0 at the right. Left shifts discard bits that move beyond the selected width.</p></>}
    </section>}
    {active === "integers" && <section className="mv-lab-panel">
      <div className="mv-panel-heading"><div><span className="mv-kicker">FIXED WIDTH</span><h3>Signed and unsigned integers</h3><p>Two's complement uses the same bit pattern to represent a signed value; the interpretation depends on the chosen width.</p></div></div>
      <div className="mv-control-grid"><label>Integer value<input value={integer} onChange={event => setInteger(event.target.value)} inputMode="numeric" /></label><label>Bit width<select value={width} onChange={event => setWidth(Number(event.target.value))}>{[4, 8, 16, 32, 64].map(value => <option key={value}>{value}</option>)}</select></label></div>
      {representation.error && <ErrorMessage>{representation.error}</ErrorMessage>}
      {representation.data && <><div className="mv-bit-visual"><div className="mv-bit-visual-head"><span>Two's-complement bit pattern</span><strong>{representation.data.bitPattern}</strong></div><div className="mv-bits-row">{representation.data.bitPattern.split("").map((bit, index) => <div className={index === 0 ? "is-sign" : ""} key={`${index}-${bit}`}><strong>{bit}</strong><small>{width - index - 1}</small></div>)}</div><div className="mv-result-grid"><ResultValue label="Unsigned range" value={`0 to ${representation.data.unsignedMax}`} /><ResultValue label="Signed range" value={`${representation.data.signedMin} to ${representation.data.signedMax}`} /><ResultValue label="Unsigned interpretation" value={representation.data.unsignedValue.toString()} /><ResultValue label="Signed interpretation" value={representation.data.signedDecoded.toString()} /></div><div className={`mv-status-line ${representation.data.overflow ? "is-warning" : "is-success"}`}>{representation.data.signedFits ? "This value fits in the selected signed width." : "Signed overflow: this value is outside the selected signed range."} {representation.data.unsignedFits ? "It also fits as an unsigned value." : "It does not fit as an unsigned value."}</div></div></>}
    </section>}
  </div>;
}

function BooleanWorkspace() {
  const [gate, setGate] = useState("XOR");
  const [a, setA] = useState(true); const [b, setB] = useState(false);
  const [expression, setExpression] = useState("(A AND B) OR NOT C");
  const table = useMemo(() => { try { return { data: buildTruthTable(expression), error: "" }; } catch (error) { return { data: null, error: error instanceof Error ? error.message : "Invalid expression." }; } }, [expression]);
  const [circuitGateOne, setCircuitGateOne] = useState("AND"); const [circuitGateTwo, setCircuitGateTwo] = useState("OR");
  const [circuitA, setCircuitA] = useState(true); const [circuitB, setCircuitB] = useState(true); const [circuitC, setCircuitC] = useState(false);
  const gateOutput = evaluateGate(gate, a, b);
  const firstOutput = evaluateGate(circuitGateOne, circuitA, circuitB);
  const circuitOutput = evaluateGate(circuitGateTwo, firstOutput, circuitC);
  const equivalence = useMemo(() => checkBooleanEquivalence("NOT (A AND B)", "(NOT A) OR (NOT B)"), []);
  return <div className="mv-workspace-content">
    <div className="mv-module-intro"><div><span className="mv-kicker">LOGIC AS A SYSTEM</span><h3>From truth values to circuits</h3><p>Boolean expressions evaluate to true or false. Gate operations are the corresponding two-input or one-input functions.</p></div><div className="mv-formula-chip">De Morgan: ¬(A ∧ B) ≡ (¬A ∨ ¬B)</div></div>
    <div className="mv-section-grid">
      <section className="mv-lab-panel"><span className="mv-kicker">01 · GATE LAB</span><h3>Try a logic gate</h3><div className="mv-control-grid"><label>Gate<select value={gate} onChange={event => setGate(event.target.value)}>{["AND", "OR", "NOT", "XOR", "NAND", "NOR", "XNOR"].map(value => <option key={value}>{value}</option>)}</select></label><label className="mv-check-label"><input type="checkbox" checked={a} onChange={event => setA(event.target.checked)} /> Input A: {String(a).toUpperCase()}</label>{gate !== "NOT" && <label className="mv-check-label"><input type="checkbox" checked={b} onChange={event => setB(event.target.checked)} /> Input B: {String(b).toUpperCase()}</label>}</div><div className="mv-gate-output"><div className="mv-gate-symbol"><small>INPUT</small><strong>{gate}</strong><small>OUTPUT</small></div><div className="mv-gate-result"><span>{gate === "NOT" ? `¬${Number(a)}` : `${Number(a)} ${gate} ${Number(b)}`}</span><strong>{Number(gateOutput)}</strong><small>{gateOutput ? "TRUE" : "FALSE"}</small></div></div></section>
      <section className="mv-lab-panel"><span className="mv-kicker">02 · CIRCUIT BUILDER</span><h3>Two-stage logic circuit</h3><p>Gate 1 combines A and B. Its output feeds Gate 2 alongside C.</p><div className="mv-circuit-controls"><label>Gate 1<select value={circuitGateOne} onChange={event => setCircuitGateOne(event.target.value)}>{["AND", "OR", "XOR", "NAND", "NOR", "XNOR"].map(value => <option key={value}>{value}</option>)}</select></label><label>Gate 2<select value={circuitGateTwo} onChange={event => setCircuitGateTwo(event.target.value)}>{["AND", "OR", "XOR", "NAND", "NOR", "XNOR"].map(value => <option key={value}>{value}</option>)}</select></label></div><div className="mv-circuit-inputs">{([["A", circuitA, setCircuitA], ["B", circuitB, setCircuitB], ["C", circuitC, setCircuitC]] as const).map(([name, value, setter]) => <label key={name}><input type="checkbox" checked={value} onChange={event => setter(event.target.checked)} />{name} <b>{Number(value)}</b></label>)}</div><div className="mv-circuit-flow"><div><small>A, B</small><strong>{circuitGateOne}</strong><b>{Number(firstOutput)}</b></div><span>→</span><div><small>Gate 1, C</small><strong>{circuitGateTwo}</strong><b>{Number(circuitOutput)}</b></div><span>→</span><div className="mv-circuit-final"><small>FINAL OUTPUT</small><b>{Number(circuitOutput)}</b></div></div></section>
    </div>
    <section className="mv-lab-panel"><span className="mv-kicker">03 · EXPRESSION BUILDER</span><h3>Expression truth table</h3><p>Supported operators: NOT, AND, NAND, XOR, XNOR, OR, NOR, IMPLIES and IFF. Parentheses control grouping; NOT is evaluated first.</p><label className="mv-full-label">Boolean expression<input value={expression} onChange={event => setExpression(event.target.value)} spellCheck={false} /></label>
      {table.error && <ErrorMessage>{table.error}</ErrorMessage>}
      {table.data && <><div className="mv-table-caption">{table.data.variables.length} variable(s) · {table.data.rows.length} possible input combinations</div><div className="mv-table-scroll"><table className="mv-table"><thead><tr>{table.data.variables.map(name => <th key={name}>{name}</th>)}<th>Expression result</th></tr></thead><tbody>{table.data.rows.map((row, index) => <tr key={index}>{table.data.variables.map(name => <td key={name}>{row.values[name] ? "T" : "F"}</td>)}<td><strong className={row.result ? "mv-true" : "mv-false"}>{row.result ? "TRUE" : "FALSE"}</strong></td></tr>)}</tbody></table></div></>}
    </section>
    <section className="mv-lab-panel mv-equivalence"><div><span className="mv-kicker">04 · EQUIVALENCE CHECK</span><h3>De Morgan's first law</h3><p>The equivalence holds when both sides have the same truth value for every possible assignment.</p></div><div className="mv-equivalence-result"><strong>{equivalence.equivalent ? "Equivalent" : "Not equivalent"}</strong><span>{equivalence.rows.length} assignments checked · {equivalence.rows.filter(row => row.equal).length} matching</span></div></section>
  </div>;
}

function FunctionGraph({ firstExpression, secondExpression, compare, onViewChange, view }: {
  firstExpression: string; secondExpression: string; compare: boolean; view: { min: number; max: number }; onViewChange: (next: { min: number; max: number }) => void;
}) {
  const dragRef = useRef<{ clientX: number; pointerId: number } | null>(null);
  const latestViewRef = useRef(view);
  const pendingViewRef = useRef<{ min: number; max: number } | null>(null);
  const frameRef = useRef<number | null>(null);
  const first = useMemo(() => { try { return { node: parseMathExpression(firstExpression), error: "" }; } catch (error) { return { node: null, error: error instanceof Error ? error.message : "Invalid function." }; } }, [firstExpression]);
  const second = useMemo(() => { try { return { node: parseMathExpression(secondExpression), error: "" }; } catch (error) { return { node: null, error: error instanceof Error ? error.message : "Invalid function." }; } }, [secondExpression]);
  const firstSamples = useMemo(() => first.node ? sampleFunction(first.node, view.min, view.max, { samples: 720 }) : [], [first.node, view.min, view.max]);
  const secondSamples = useMemo(() => compare && second.node ? sampleFunction(second.node, view.min, view.max, { samples: 720 }) : [], [compare, second.node, view.min, view.max]);
  const yBounds = useMemo(() => {
    const validY = [...firstSamples, ...secondSamples]
      .map(point => point.y)
      .filter((value): value is number => value !== null && Math.abs(value) < 1e5);
    if (!validY.length) return { min: -5, max: 5 };
    const low = selectNumericOrderStatistic(validY, Math.floor((validY.length - 1) * 0.05));
    const high = selectNumericOrderStatistic(validY, Math.ceil((validY.length - 1) * 0.95));
    const spread = Math.max(2, high - low);
    return { min: low - spread * 0.12, max: high + spread * 0.12 };
  }, [firstSamples, secondSamples]);
  const yMin = yBounds.min;
  const yMax = yBounds.max;
  const xPixel = useCallback((x: number) => (x - view.min) / (view.max - view.min) * 760, [view.min, view.max]);
  const yPixel = useCallback((y: number) => 370 - (y - yMin) / (yMax - yMin) * 340, [yMin, yMax]);
  const makePath = useCallback((samples: Array<{ x: number; y: number | null }>) => {
    let path = ""; let drawing = false;
    for (const point of samples) {
      if (point.y === null) { drawing = false; continue; }
      const command = `${xPixel(point.x).toFixed(2)},${yPixel(point.y).toFixed(2)}`;
      path += `${drawing ? " L" : " M"}${command}`; drawing = true;
    }
    return path;
  }, [xPixel, yPixel]);
  const firstPath = useMemo(() => makePath(firstSamples), [firstSamples, makePath]);
  const secondPath = useMemo(() => makePath(secondSamples), [secondSamples, makePath]);
  const roots = useMemo(() => first.node ? findApproximateRootsFromSamples(first.node, firstSamples) : [], [first.node, firstSamples]);
  const yIntercept = useMemo(() => first.node ? safeEvaluateMath(first.node, 0) : null, [first.node]);
  const ticksX = Array.from({ length: 9 }, (_, index) => view.min + (view.max - view.min) * index / 8);
  const ticksY = Array.from({ length: 7 }, (_, index) => yMin + (yMax - yMin) * index / 6);

  const queueView = useCallback((next: { min: number; max: number }) => {
    latestViewRef.current = next;
    pendingViewRef.current = next;
    if (frameRef.current !== null) return;
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null;
      const pending = pendingViewRef.current;
      pendingViewRef.current = null;
      if (pending) onViewChange(pending);
    });
  }, [onViewChange]);

  useEffect(() => {
    latestViewRef.current = view;
  }, [view]);

  useEffect(() => () => {
    if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    pendingViewRef.current = null;
    dragRef.current = null;
  }, []);

  const applyView = (next: { min: number; max: number }) => {
    if (!Number.isFinite(next.min) || !Number.isFinite(next.max) || next.max <= next.min) return;
    const center = Math.min(1e9, Math.max(-1e9, (next.min + next.max) / 2));
    const span = Math.min(1e6, Math.max(1e-5, next.max - next.min));
    queueView({ min: center - span / 2, max: center + span / 2 });
  };
  const resetView = () => {
    const next = { min: -5, max: 5 };
    if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    pendingViewRef.current = null;
    latestViewRef.current = next;
    onViewChange(next);
  };
  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    dragRef.current = { clientX: event.clientX, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const delta = event.clientX - drag.clientX;
    drag.clientX = event.clientX;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const current = latestViewRef.current;
    const amount = delta / rect.width * (current.max - current.min);
    applyView({ min: current.min - amount, max: current.max - amount });
  };
  const handleWheel = (event: ReactWheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    const current = latestViewRef.current;
    const factor = event.deltaY < 0 ? 0.82 : 1.22;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const anchor = current.min + ratio * (current.max - current.min);
    applyView({ min: anchor + (current.min - anchor) * factor, max: anchor + (current.max - anchor) * factor });
  };
  const handleGraphKeyDown = (event: ReactKeyboardEvent<SVGSVGElement>) => {
    const current = latestViewRef.current;
    const span = current.max - current.min;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault(); const direction = event.key === "ArrowLeft" ? -1 : 1;
      applyView({ min: current.min + direction * span * 0.1, max: current.max + direction * span * 0.1 });
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault(); const center = (current.min + current.max) / 2; const half = span * 0.4;
      applyView({ min: center - half, max: center + half });
    } else if (event.key === "-") {
      event.preventDefault(); const center = (current.min + current.max) / 2; const half = span * 0.625;
      applyView({ min: center - half, max: center + half });
    }
  };
  return <div className="mv-graph-shell"><div className="mv-graph-legend"><span><i className="mv-legend-a" /> f(x)</span>{compare && <span><i className="mv-legend-b" /> g(x)</span>}<small>Drag to pan · scroll to zoom</small></div>
    {first.error && <ErrorMessage>{first.error}</ErrorMessage>}{compare && second.error && <ErrorMessage>{second.error}</ErrorMessage>}
    <svg className="mv-function-graph" viewBox="0 0 760 420" role="group" aria-label="Interactive coordinate graph. Use arrow keys to pan, plus and minus to zoom, or drag and scroll with a pointer." onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={() => { dragRef.current = null; }} onPointerCancel={() => { dragRef.current = null; }} onWheel={handleWheel} onKeyDown={handleGraphKeyDown} tabIndex={0}>
      <title>Function graph</title><desc>Horizontal axis shows x and vertical axis shows function values. The graph can be panned and zoomed.</desc>
      <defs><clipPath id="mv-plot-clip"><rect x="0" y="20" width="760" height="350" /></clipPath></defs>
      {ticksX.map((tick, index) => <g key={`x-${index}`}><line x1={xPixel(tick)} x2={xPixel(tick)} y1="20" y2="370" className="mv-grid-line" /><text x={xPixel(tick)} y="392" textAnchor="middle">{tick.toFixed(1).replace(/\.0$/, "")}</text></g>)}
      {ticksY.map((tick, index) => <g key={`y-${index}`}><line x1="0" x2="760" y1={yPixel(tick)} y2={yPixel(tick)} className="mv-grid-line" /><text x="6" y={yPixel(tick) - 5}>{tick.toPrecision(3)}</text></g>)}
      {view.min <= 0 && view.max >= 0 && <line x1={xPixel(0)} x2={xPixel(0)} y1="20" y2="370" className="mv-axis-line" />}
      {yMin <= 0 && yMax >= 0 && <line x1="0" x2="760" y1={yPixel(0)} y2={yPixel(0)} className="mv-axis-line" />}
      {!first.error && <path d={firstPath} className="mv-function-path-a" clipPath="url(#mv-plot-clip)" />}
      {compare && !second.error && <path d={secondPath} className="mv-function-path-b" clipPath="url(#mv-plot-clip)" />}
      {roots.map(root => <g key={root}><circle cx={xPixel(root)} cy={yPixel(0)} r="5" className="mv-root-dot" /><text x={xPixel(root)} y={yPixel(0) - 12} textAnchor="middle">{root.toFixed(3)}</text></g>)}
    </svg>
    <div className="mv-graph-actions"><button type="button" onClick={() => { const current = latestViewRef.current; const center = (current.min + current.max) / 2; const half = (current.max - current.min) * 0.4; applyView({ min: center - half, max: center + half }); }}>Zoom in</button><button type="button" onClick={() => { const current = latestViewRef.current; const center = (current.min + current.max) / 2; const half = (current.max - current.min) * 0.625; applyView({ min: center - half, max: center + half }); }}>Zoom out</button><button type="button" onClick={resetView}>Reset view</button></div>
    <div className="mv-inspector-grid"><ResultValue label="Roots in visible interval" value={roots.length ? roots.map(root => root.toFixed(4)).join(", ") : "None detected"} detail="Numerical sign-change scan; repeated roots may be missed." /><ResultValue label="Y-intercept" value={yIntercept === null ? "Undefined" : yIntercept.toFixed(5)} detail="f(0), when defined." /><ResultValue label="Visible x-interval" value={`${view.min.toFixed(2)} to ${view.max.toFixed(2)}`} detail="This is the current viewport, not the function's full domain." /></div>
  </div>;
}

function FunctionsWorkspace() {
  const [first, setFirst] = useState("x^2 - 4"); const [second, setSecond] = useState("2*x + 1"); const [compare, setCompare] = useState(true);
  const [view, setView] = useState({ min: -5, max: 5 });
  return <div className="mv-workspace-content"><div className="mv-module-intro"><div><span className="mv-kicker">FUNCTION LAB</span><h3>Explore input and output relationships</h3><p>Enter an expression in x. The plot uses a safe mathematical parser; it does not execute JavaScript.</p></div><div className="mv-formula-chip">y = f(x)</div></div>
    <section className="mv-lab-panel"><div className="mv-control-grid two"><label>Function f(x)<input value={first} onChange={event => setFirst(event.target.value)} spellCheck={false} /><small>Try: x^2 - 4, sin(x), sqrt(x), ln(x), 1/x</small></label><label className="mv-compare-control"><span>Compare a second function</span><span className="mv-inline-check"><input type="checkbox" checked={compare} onChange={event => setCompare(event.target.checked)} /> Show g(x)</span>{compare && <input value={second} onChange={event => setSecond(event.target.value)} spellCheck={false} />}</label></div>
      <FunctionGraph firstExpression={first} secondExpression={second} compare={compare} view={view} onViewChange={setView} />
      <p className="mv-note">Trigonometric functions use radians. Curve coordinates and root locations are numerical approximations; roots are inspected only in the visible interval.</p>
    </section>
    <div className="mv-learning-strip"><div><strong>What changes?</strong><span>The output y changes as the input x moves along the horizontal axis.</span></div><div><strong>What can stay constant?</strong><span>The rule f itself stays the same until you edit the expression.</span></div><div><strong>Read carefully</strong><span>Missing portions of a curve indicate undefined or clipped values, not a line joining across a discontinuity.</span></div></div>
  </div>;
}

function ProofWorkspace() {
  const [proof, setProof] = useState<ProofKind>("sum"); const [step, setStep] = useState(0);
  const current = useMemo(() => getProofSteps(proof), [proof]);
  const selectProof = (value: ProofKind) => { setProof(value); setStep(0); };
  const isComplete = step === current.steps.length - 1;
  return <div className="mv-workspace-content"><div className="mv-module-intro"><div><span className="mv-kicker">REASONING EXPLORER</span><h3>A proof is a sequence of justified steps</h3><p>Move through the argument one step at a time. Each step records what is assumed, what follows, and why.</p></div><div className="mv-formula-chip">Assumptions → reasoning → conclusion</div></div>
    <section className="mv-lab-panel"><div className="mv-control-grid"><label>Proof example<select value={proof} onChange={event => selectProof(event.target.value as ProofKind)}><option value="sum">Sum of first n integers · induction</option><option value="odd">Sum of odd integers · induction</option><option value="sqrt2">√2 is irrational · contradiction</option><option value="loop">Summation loop · invariant</option></select></label><div className="mv-proof-method"><span>Method</span><strong>{current.method}</strong></div></div>
      <div className="mv-proof-statement"><span>Claim to establish</span><strong>{current.statement}</strong></div>
      <div className="mv-proof-layout"><div className="mv-proof-steps" aria-label="Proof steps">{current.steps.map((item, index) => <button type="button" key={item.label} className={index === step ? "is-active" : index < step ? "is-done" : ""} onClick={() => setStep(index)}><span>{String(index + 1).padStart(2, "0")}</span><strong>{item.label}</strong><i>{index < step ? "✓" : index === step ? "●" : "○"}</i></button>)}</div><div className="mv-proof-detail" aria-live="polite"><span className="mv-kicker">STEP {step + 1} OF {current.steps.length}</span><h4>{current.steps[step].label}</h4><p>{current.steps[step].detail}</p><div className="mv-proof-progress"><span style={{ width: `${(step + 1) / current.steps.length * 100}%` }} /></div><div className="mv-proof-controls"><button type="button" onClick={() => setStep(value => Math.max(0, value - 1))} disabled={step === 0}>Previous</button><button type="button" onClick={() => setStep(value => Math.min(current.steps.length - 1, value + 1))} disabled={isComplete}>Next step</button><button type="button" onClick={() => setStep(0)}>Restart</button></div>{isComplete && <div className="mv-status-line is-success">Proof sequence completed. The conclusion follows from the displayed steps and stated assumptions.</div>}</div></div>
    </section>
    <section className="mv-lab-panel mv-proof-principle"><h3>How to evaluate a proof</h3><div className="mv-learning-strip"><div><strong>Validity</strong><span>Does each conclusion follow from earlier statements?</span></div><div><strong>Coverage</strong><span>Have all required cases or base conditions been handled?</span></div><div><strong>Assumptions</strong><span>Are restrictions such as integer n ≥ 1 stated and preserved?</span></div></div></section>
  </div>;
}

function PlannedWorkspace({ topic }: { topic: Topic }) {
  const sequence = topic.phase === 2 ? ["Combinatorics", "Recurrences and recursion", "Algorithm complexity"] : topic.phase === 3 ? ["Graph theory", "Number theory", "Probability"] : ["Linear algebra", "Calculus"];
  return <div className="mv-planned-workspace"><div className="mv-planned-icon">{topic.number}</div><span className="mv-kicker">PHASE {topic.phase} · NOT RELEASED YET</span><h3>{topic.title}</h3><p>{topic.concept}</p><div className="mv-planned-list"><strong>Topics in this phase</strong>{sequence.map((item, index) => <div key={item}><span>{String(index + 1).padStart(2, "0")}</span>{item}</div>)}</div><div className="mv-status-line">This topic is in the implementation roadmap. It is intentionally not presented as a working visualization yet.</div></div>;
}

export default function MathematicsVisualizer() {
  const [selected, setSelected] = useState<TopicId>("binary");
  const [phaseFilter, setPhaseFilter] = useState<"all" | 1 | 2 | 3 | 4>("all");
  const topic = TOPICS.find(item => item.id === selected) ?? TOPICS[0];
  const visibleTopics = TOPICS.filter(item => phaseFilter === "all" || item.phase === phaseFilter);
  return <div className="mv-page">
    <header className="mv-hero"><div className="mv-hero-glow" aria-hidden="true" /><div className="mv-hero-copy"><span className="mv-kicker">CODEVISUAL · MATHEMATICS STUDIO</span><h1>Mathematics, made <em>visible.</em></h1><p>Experiment with ideas, change the values, and see the mathematics respond. Start with a concept and explore it at your own pace.</p><div className="mv-hero-meta"><span><b>12</b> core topic areas</span><span><b>4</b> phases</span><span><b>12</b> interactive workspaces available</span></div></div><div className="mv-hero-art" aria-hidden="true"><div className="mv-orbit mv-orbit-one" /><div className="mv-orbit mv-orbit-two" /><div className="mv-math-glyph">∑<small>ƒ(x)</small></div><span className="mv-glyph-plus">＋</span><span className="mv-glyph-integral">∫</span></div></header>
    <div className="mv-body"><aside className="mv-topic-rail"><div className="mv-rail-heading"><div><span className="mv-kicker">LEARNING MAP</span><h2>Explore topics</h2></div><span className="mv-count">12</span></div><div className="mv-phase-filters" aria-label="Filter mathematics phases">{(["all", 1, 2, 3, 4] as const).map(value => <button type="button" key={value} className={phaseFilter === value ? "is-active" : ""} onClick={() => setPhaseFilter(value)}>{value === "all" ? "All" : `P${value}`}</button>)}</div><nav className="mv-topic-list" aria-label="Mathematics topics">{visibleTopics.map(item => <button type="button" key={item.id} onClick={() => setSelected(item.id)} className={`mv-topic-button ${selected === item.id ? "is-active" : ""}`}><span className="mv-topic-number">{item.number}</span><span className="mv-topic-copy"><strong>{item.title}</strong><small>{item.description}</small></span><span className={`mv-topic-status ${item.status === "ready" ? "is-ready" : ""}`} aria-label={item.status === "ready" ? "Available" : "Planned"}>{item.status === "ready" ? "●" : "○"}</span></button>)}</nav><div className="mv-rail-legend"><span><i className="is-ready" /> Available now</span><span><i className="is-ready" /> Interactive topic</span></div></aside>
      <section className="mv-main" aria-label="Selected mathematics workspace"><div className="mv-main-heading"><div><span className="mv-kicker">MODULE {topic.number} · PHASE {topic.phase}</span><h2>{topic.title}</h2><p>{topic.description}</p></div><span className={`mv-release-tag ${topic.status === "ready" ? "is-ready" : ""}`}>{topic.status === "ready" ? "Interactive workspace" : "Planned"}</span></div>
        <div className="mv-concept-card"><div className="mv-concept-mark">i</div><div><strong>Start with the idea</strong><p>{topic.concept}</p></div></div>
        {topic.id === "binary" && <BinaryWorkspace />}
        {topic.id === "boolean" && <BooleanWorkspace />}
        {topic.id === "functions" && <FunctionsWorkspace />}
        {topic.id === "proofs" && <ProofWorkspace />}
        {topic.id === "combinatorics" && <AdvancedMathWorkspaces topic="combinatorics" />}
        {topic.id === "recurrences" && <AdvancedMathWorkspaces topic="recurrences" />}
        {topic.id === "complexity" && <AdvancedMathWorkspaces topic="complexity" />}
        {topic.id === "graphs" && <AdvancedMathWorkspaces topic="graphs" />}
        {topic.id === "number-theory" && <AdvancedMathWorkspaces topic="number-theory" />}
        {topic.id === "probability" && <AdvancedMathWorkspaces topic="probability" />}
        {topic.id === "linear-algebra" && <AdvancedMathWorkspaces topic="linear-algebra" />}
        {topic.id === "calculus" && <AdvancedMathWorkspaces topic="calculus" />}
        {topic.status === "planned" && <PlannedWorkspace topic={topic} />}
      </section>
    </div>
    <footer className="mv-footer"><span>Mathematics Studio · CODEVISUAL</span><span>Exact integer arithmetic where practical · numerical graph approximations are labeled</span></footer>
  </div>;
}

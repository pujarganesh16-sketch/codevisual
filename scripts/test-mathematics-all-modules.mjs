import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const visualizer = readFileSync(new URL("../src/MathematicsVisualizer.tsx", import.meta.url), "utf8");
const advanced = readFileSync(new URL("../src/math/AdvancedMathWorkspaces.tsx", import.meta.url), "utf8");
const topics = [
  ["binary", "BinaryWorkspace"],
  ["boolean", "BooleanWorkspace"],
  ["functions", "FunctionsWorkspace"],
  ["proofs", "ProofWorkspace"],
  ["combinatorics", 'AdvancedMathWorkspaces topic="combinatorics"'],
  ["recurrences", 'AdvancedMathWorkspaces topic="recurrences"'],
  ["complexity", 'AdvancedMathWorkspaces topic="complexity"'],
  ["graphs", 'AdvancedMathWorkspaces topic="graphs"'],
  ["number-theory", 'AdvancedMathWorkspaces topic="number-theory"'],
  ["probability", 'AdvancedMathWorkspaces topic="probability"'],
  ["linear-algebra", 'AdvancedMathWorkspaces topic="linear-algebra"'],
  ["calculus", 'AdvancedMathWorkspaces topic="calculus"'],
];
for (const [id, component] of topics) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const topicRow = new RegExp('\\{ id: "' + escaped + '"[\\s\\S]*?status: "(ready|planned)"').exec(visualizer);
  assert.ok(topicRow, `Topic ${id} must exist in the navigation registry.`);
  assert.equal(topicRow[1], "ready", `${id} must be interactive, not marked planned.`);
  assert.ok(visualizer.includes(component), `${id} must render its workspace component.`);
}
assert.equal((visualizer.match(/status: "ready"/g) ?? []).length >= 12, true, "All twelve topic entries must be marked ready.");
assert.ok(visualizer.includes('import "./math/advanced-math.css";'), "The advanced-workspace styles must be loaded.");
for (const topic of ["combinatorics", "recurrences", "complexity", "graphs", "number-theory", "probability", "linear-algebra", "calculus"]) {
  assert.ok(advanced.includes(`case "${topic}"`), `${topic} must have a concrete workspace renderer.`);
}
assert.ok(!visualizer.includes("4 Phase 1 workspaces released"), "The hero must not advertise only four released workspaces.");
assert.doesNotMatch(visualizer, /\bclass\s*=/, "React JSX must use className, not the HTML class attribute.");
assert.doesNotMatch(advanced, /\bclass\s*=/, "Advanced React JSX must use className, not the HTML class attribute.");
const calculusStart = advanced.indexOf("function CalculusWorkspace() {");
const calculusEnd = advanced.indexOf("export default function AdvancedMathWorkspaces");
assert.ok(calculusStart >= 0 && calculusEnd > calculusStart, "The calculus workspace must be registered as a concrete component.");
const calculusWorkspace = advanced.slice(calculusStart, calculusEnd);
assert.doesNotMatch(calculusWorkspace, /\buseMemo\s*\(/, "Bounded calculus calculations must avoid manual memoization dependencies that React Compiler cannot preserve.");
assert.match(calculusWorkspace, /Array\.from\(\{ length: 161 \}/, "The calculus graph must retain its bounded 161-point sample.");
assert.match(calculusWorkspace, /riemannSum\(parsed\.node, start, end, rectangles, method\)/, "The Riemann sum must recalculate from the current expression, bounds, rectangle count and sampling method.");
assert.match(calculusWorkspace, /riemannVolume\(parsed\.node, start, end, rectangles, method\)/, "The volume estimate must recalculate from the current expression, bounds, rectangle count and sampling method.");
console.log("CODEVISUAL Mathematics 12-topic integration tests passed.");
console.log("12 topics registered as interactive; 8 expanded workspace renderers connected; no roadmap placeholder remains in the active topic registry.");

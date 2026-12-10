import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// During installation the script lives in the extracted temporary package,
// not in the user's project root. The installer passes its actual path here.
const installerPath = process.env.CODEVISUAL_MATH_INSTALLER_PATH
  || fileURLToPath(new URL("../CODEVISUAL-Mathematics-All-12-Topics-Installer.ps1", import.meta.url));
const installer = readFileSync(installerPath, "utf8");
const visualizer = readFileSync(new URL("../src/MathematicsVisualizer.tsx", import.meta.url), "utf8");
const advanced = readFileSync(new URL("../src/math/AdvancedMathWorkspaces.tsx", import.meta.url), "utf8");

assert.ok(installer.includes("$jsxClassPattern"), "Installer must normalize legacy JSX class attributes.");
assert.ok(installer.includes("className"), "Installer normalization must use React's className attribute.");
const fixturePattern = /(<[A-Za-z][A-Za-z0-9_.:-]*[^<>]*?\s)class(?=\s*=\s*["'{])/g;
const fixtures = [
  '<i class="is-ready" />',
  '<div id="workspace" class="active" />',
  '<section class={active ? "active" : "idle"} />',
];
for (const fixture of fixtures) {
  const normalized = fixture.replace(fixturePattern, "$1className");
  assert.doesNotMatch(normalized, /\bclass\s*=/, `Legacy class attribute was not normalized: ${fixture}`);
  assert.match(normalized, /\bclassName\s*=/, `className was not emitted: ${fixture}`);
}
assert.doesNotMatch(visualizer, /\bclass\s*=/, "Integrated visualizer must not contain a legacy JSX class attribute.");
assert.doesNotMatch(advanced, /\bclass\s*=/, "Advanced workspace must not contain a legacy JSX class attribute.");
const linearStart = advanced.indexOf("function LinearAlgebraWorkspace() {");
const calculusStart = advanced.indexOf("function CalculusWorkspace() {");
const exportStart = advanced.indexOf("export default function AdvancedMathWorkspaces");
assert.ok(linearStart >= 0 && calculusStart > linearStart && exportStart > calculusStart, "Expected bounded linear algebra and calculus workspaces.");
const linearWorkspace = advanced.slice(linearStart, calculusStart);
const calculusWorkspace = advanced.slice(calculusStart, exportStart);
assert.doesNotMatch(linearWorkspace, /\buseMemo\s*\(/, "Bounded linear algebra calculations should not use compiler-sensitive manual memoization.");
assert.doesNotMatch(calculusWorkspace, /\buseMemo\s*\(/, "Bounded calculus calculations should not use compiler-sensitive manual memoization.");
assert.match(linearWorkspace, /gaussianElimination\(gaussMatrix, gaussRhs\)/, "Gaussian elimination must remain connected to the live inputs.");
assert.match(calculusWorkspace, /Array\.from\(\{ length: 161 \}/, "Calculus graph sampling must retain its explicit 161-point bound.");
assert.match(calculusWorkspace, /riemannSum\(parsed\.node, start, end, rectangles, method\)/, "Riemann sums must remain connected to live bounds and rectangle count.");
assert.match(calculusWorkspace, /riemannVolume\(parsed\.node, start, end, rectangles, method\)/, "Volume calculations must remain connected to live bounds and rectangle count.");
console.log("CODEVISUAL Mathematics installer compatibility tests passed.");
console.log("Legacy JSX class attributes normalize to className; bounded matrix and calculus workspaces avoid incompatible manual memoization.");

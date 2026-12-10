import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const dashboard = await readFile("src/WorkspaceDashboard.tsx", "utf8");
const app = await readFile("src/App.tsx", "utf8");

const registry = [...dashboard.matchAll(
  /\{ name: "([^"]+)", description: "([^"]+)", category: "([^"]+)", page: "([^"]+)", icon: ([A-Za-z][A-Za-z0-9]*), color: "([^"]+)" \}/g
)].map((match) => ({
  name: match[1],
  description: match[2],
  category: match[3],
  page: match[4],
  icon: match[5],
  color: match[6],
}));

assert.equal(registry.length, 24, "The directory should contain 24 workspaces after adding Mathematics.");
const mathematics = registry.filter((workspace) => workspace.page === "mathematics");
assert.equal(mathematics.length, 1, "Exactly one Mathematics route must be registered.");
assert.equal(mathematics[0].name, "Mathematics Visualizer");
assert.equal(mathematics[0].category, "Visualize");
assert.equal(mathematics[0].icon, "Sigma");
assert.equal(registry.filter((workspace) => workspace.category === "Visualize").length, 5,
  "The Visualize filter should show five workspaces.");

assert.match(dashboard, /import\s*\{[\s\S]*\bSigma\b[\s\S]*\}\s*from "lucide-react"/,
  "The math-specific Sigma icon must be imported.");
assert.match(dashboard, /onClick=\{\(\) => openWorkspace\(workspace\.page\)\}/,
  "Directory cards must use the existing workspace navigation handler.");
assert.match(dashboard, /const updated = \[page, \.\.\.recent\.filter/,
  "Opening Mathematics must continue using the existing recent-workspace history.");

assert.match(app, /const MathematicsVisualizer = lazy\(\(\) => import\("\.\/MathematicsVisualizer"\)\);/,
  "The existing Mathematics workspace must remain lazy-loaded.");
assert.match(app, /setActivePage\("mathematics"\)/,
  "The existing Mathematics sidebar route must remain available.");
assert.match(app, /\{activePage === "mathematics" && <MathematicsVisualizer \/>\}/,
  "The existing Mathematics page renderer must remain connected.");

console.log("CODEVISUAL Mathematics workspace-navigation tests passed.");
console.log("24 directory workspaces; 5 Visualize cards; Mathematics card, icon, recent-history handler, sidebar link, lazy import and page route verified.");

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  normalizeRecentWorkspacePages,
  PYTHON_ACADEMY_PROGRESS_KEYS,
  resolveWorkspaceNavigation,
} from "../src/pythonAcademyNavigation.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const dashboard = read("../src/WorkspaceDashboard.tsx");
const app = read("../src/App.tsx");
const glyph = read("../src/CommandGlyph.tsx");
const tutor = read("../src/GlobalAITutor.tsx");
const academy = read("../src/AdvancedPythonAcademy.tsx");
const visualizer = read("../src/AlgorithmVisualizer.tsx");
const visualizerEngine = read("../src/algorithmEngine.ts");
const css = read("../src/App.css");

function directoryPages(source) {
  const block = source.match(/const workspaces: Workspace\[\] = \[([\s\S]*?)\n\];/);
  assert.ok(block, "workspace directory registry must be present");
  return [...block[1].matchAll(/page: "([^"]+)"/g)].map((match) => match[1]);
}

test("Explore Our Tools has exactly 18 remaining cards and none of the four removed entries", () => {
  const pages = directoryPages(dashboard);
  assert.equal(pages.length, 18);
  assert.equal(new Set(pages).size, pages.length);
  assert.deepEqual(pages, [
    "academy", "interview", "algorithms", "mathematics", "structures", "os",
    "projects", "portfolio", "database", "web", "debugging", "review",
    "history", "courses", "students", "progress", "settings", "release",
  ]);
  for (const removedLabel of ["Python Code Studio", "AI Tutor", "Algorithm Playground", "Learning Center"])
    assert.doesNotMatch(dashboard.slice(dashboard.indexOf("const workspaces: Workspace[]"), dashboard.indexOf("const categories")), new RegExp(removedLabel));
});

test("Python Studio keeps its existing homepage and sidebar launch interfaces but is not a directory or Quick Launch card", () => {
  assert.match(dashboard, /onClick=\{\(\) => openWorkspace\("studio"\)\}/);
  assert.match(dashboard, /Open Python Studio/);
  assert.doesNotMatch(dashboard, /name: "Python Code Studio"/);
  assert.doesNotMatch(dashboard, /Write Python/);
  assert.match(app, /activePage === "studio"/);
  assert.match(app, /Python Code Studio/);
  assert.match(app, /PythonCodeEditor/);
  assert.match(app, /python\.worker/);
});

test("AI Tutor remains a global floating robot/chat and no longer registers in the workspace directory", () => {
  assert.doesNotMatch(dashboard, /name: "AI Tutor"|onOpenTutor/);
  assert.match(app, /<GlobalAITutor code=\{code\} output=\{output\} status=\{status\} activePage=\{activePage\} \/>/);
  assert.match(app, /if \(page === "tutor"\)[\s\S]*?window\.dispatchEvent\(new Event\("codevisual:open-ai-tutor"\)\)/);
  assert.match(tutor, /import RobotCompanion, \{ type RobotPhase \} from "\.\/RobotCompanion"/);
  assert.match(tutor, /window\.addEventListener\("codevisual:open-ai-tutor", openAssistant\)/);
  assert.match(tutor, /id="cv-global-ai-dialog"/);
  assert.match(tutor, /<strong>AI Tutor<\/strong>/);
  assert.doesNotMatch(tutor.slice(tutor.indexOf("const pageLabels"), tutor.indexOf("const welcomeMessage")), /tutor: "AI Tutor"|playground: "Algorithm Playground"|learning: "Learning Center"|advanced: "Advanced Python"|challenges: "Coding Challenges"/);
});

test("Algorithm Playground component, route, sidebar entry, glyph and exclusive CSS are removed", () => {
  assert.equal(existsSync(new URL("../src/AlgorithmPlayground.tsx", import.meta.url)), false);
  assert.doesNotMatch(app, /AlgorithmPlayground|Algorithm Playground|activePage === "playground"/);
  assert.doesNotMatch(dashboard, /Algorithm Playground|page: "playground"/);
  assert.doesNotMatch(glyph, /playground/);
  assert.doesNotMatch(css, /cv-card-playground|cv-card-tutor|cv-card-challenges|\.cv49-grid|\.cv49-inputs|\.cv49-controls|\.cv49-side-panel|\.cv49-message|\.cv49-metrics|\.cv49-structure-view|\.cv49-history|\.cv49-tabs/);
  assert.match(css, /\.cv49-page/);
  assert.match(css, /\.cv49-bar/);
  assert.match(css, /\.cv49-complexity/);
});

test("legacy routes redirect to surviving destinations and recent history removes deleted workspace-only entries", () => {
  assert.deepEqual(resolveWorkspaceNavigation("playground"), { page: "algorithms" });
  assert.deepEqual(resolveWorkspaceNavigation("tutor"), { page: "home" });
  assert.deepEqual(resolveWorkspaceNavigation("studio"), { page: "studio" });
  assert.deepEqual(resolveWorkspaceNavigation("learning"), { page: "academy", section: "quiz" });
  assert.deepEqual(resolveWorkspaceNavigation("advanced"), { page: "academy", section: "advanced" });
  assert.deepEqual(resolveWorkspaceNavigation("challenges"), { page: "academy", section: "challenges" });
  assert.deepEqual(
    normalizeRecentWorkspacePages(["studio", "tutor", "playground", "learning", "advanced", "challenges", "algorithms", "projects"]),
    ["algorithms", "academy", "projects"],
  );
});

test("Python Learning Academy still embeds the original quizzes and challenge implementation", () => {
  assert.match(academy, /<LearningCenter \/>/);
  assert.match(academy, /<CodingChallenges \/>/);
  assert.match(academy, /tab === "advanced" \? ADVANCED_LESSONS : LESSONS/);
  assert.match(academy, /const ADVANCED_LESSONS = LESSONS\.filter/);
  assert.equal(PYTHON_ACADEMY_PROGRESS_KEYS.curriculum, "codevisual-stage78-academy");
  assert.equal(PYTHON_ACADEMY_PROGRESS_KEYS.quizzes, "codevisual-stage14-progress");
  assert.equal(PYTHON_ACADEMY_PROGRESS_KEYS.challenges, "codevisual-stage17-progress");
});

test("Algorithm Visualizer remains a 13-algorithm workspace with its engine and shared styles", () => {
  const groups = visualizer.match(/ids: \[([^\]]+)\]/g) ?? [];
  const ids = groups.flatMap((group) => [...group.matchAll(/"([a-z-]+)"/g)].map((match) => match[1]));
  assert.equal(new Set(ids).size, 13);
  assert.match(visualizer, /Algorithm Visualizer/);
  assert.match(visualizer, /from "\.\/algorithmEngine"/);
  assert.match(visualizer, /Generate step trace/);
  assert.match(visualizer, /togglePlayback/);
  assert.match(visualizer, /PYTHON SOURCE/);
  assert.match(visualizerEngine, /export const ALGORITHMS/);
});

test("the directory's counts, categories, search and recent cards are driven by the surviving registry", () => {
  assert.match(dashboard, /workspaces\.length\.toString\(\)/);
  assert.match(dashboard, /const filtered = workspaces\.filter/);
  assert.match(dashboard, /const matchesSearch = \(workspace\.name \+ " " \+ workspace\.description/);
  assert.match(dashboard, /workspaces\.find\(\(workspace\) => workspace\.page === page\)/);
  assert.match(dashboard, /normalizeRecentWorkspacePages/);
  assert.match(dashboard, /PYTHON_ACADEMY_PROGRESS_KEYS\.recentWorkspaces/);
  assert.doesNotMatch(dashboard, /Learning Center/);
});

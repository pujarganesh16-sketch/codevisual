import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  normalizeRecentWorkspacePages,
  PYTHON_ACADEMY_PROGRESS_KEYS,
  readPythonAcademyPracticeSummary,
  resolveWorkspaceNavigation,
} from "../src/pythonAcademyNavigation.ts";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

const appPromise = read("../src/App.tsx");
const dashboardPromise = read("../src/WorkspaceDashboard.tsx");
const academyPromise = read("../src/AdvancedPythonAcademy.tsx");
const learningPromise = read("../src/LearningCenter.tsx");
const challengesPromise = read("../src/CodingChallenges.tsx");

test("legacy Python workspace routes resolve into the intended Academy section", () => {
  assert.deepEqual(resolveWorkspaceNavigation("academy"), { page: "academy" });
  assert.deepEqual(resolveWorkspaceNavigation("advanced"), { page: "academy", section: "advanced" });
  assert.deepEqual(resolveWorkspaceNavigation("learning"), { page: "academy", section: "quiz" });
  assert.deepEqual(resolveWorkspaceNavigation("challenges"), { page: "academy", section: "challenges" });
  assert.deepEqual(resolveWorkspaceNavigation("studio"), { page: "studio" });
});

test("legacy recently-opened entries collapse to one Academy entry and retain other workspaces", () => {
  assert.deepEqual(
    normalizeRecentWorkspacePages(["advanced", "academy", "learning", "studio", "challenges", "studio", null]),
    ["academy"],
  );
  assert.deepEqual(normalizeRecentWorkspacePages("not-an-array"), []);
  assert.deepEqual(normalizeRecentWorkspacePages(["advanced", "studio", "challenges"], 2), ["academy"]);
});

test("workspace directory exposes exactly one Python Learning Academy card", async () => {
  const source = await dashboardPromise;
  assert.equal((source.match(/name: "Python Learning Academy"/g) ?? []).length, 1);
  for (const legacyCard of [
    'name: "Advanced Python"',
    'name: "Learning Center"',
    'name: "Coding Challenges"',
  ]) assert.equal(source.includes(legacyCard), false, `${legacyCard} must not remain a directory card`);
  assert.match(source, /page: "academy"/);
  assert.match(source, /Advanced Python/);
  assert.doesNotMatch(source, /Learning Center/);
  assert.match(source, /Coding Challenges/);
});

test("directory search, Quick Launch and Recently Opened all use the unified directory and legacy normalization", async () => {
  const source = await dashboardPromise;
  assert.match(source, /const filtered = workspaces\.filter/);
  assert.match(source, /openWorkspace\("academy"\)/);
  assert.match(source, /normalizeRecentWorkspacePages/);
  assert.match(source, /PYTHON_ACADEMY_PROGRESS_KEYS\.recentWorkspaces/);
  assert.match(source, /workspaces\.find\(\(workspace\) => workspace\.page === page\)/);
});

test("App renders one Academy workspace and routes legacy destinations through compatibility mapping", async () => {
  const source = await appPromise;
  assert.match(source, /resolveWorkspaceNavigation/);
  assert.match(source, /function navigateWorkspace\(page: string\)/);
  assert.match(source, /<WorkspaceDashboard onNavigate=\{navigateWorkspace\}/);
  assert.match(source, /activePage === "academy" && <AdvancedPythonAcademy initialSection=\{academySection\} onSectionChange=\{setAcademySection\}/);
  assert.doesNotMatch(source, /\["academy",\s*"advanced",\s*"learning",\s*"challenges"\]\.includes\(activePage\)/);
});

test("Academy has all five internal sections and a dedicated view over the existing advanced lesson records", async () => {
  const source = await academyPromise;
  for (const label of ["Dashboard", "Curriculum", "Quizzes", "Coding Challenges", "Advanced Python"])
    assert.ok(source.includes(label), `missing Academy section ${label}`);
  assert.match(source, /const ADVANCED_LESSONS = LESSONS\.filter\(item => item\.level === "Advanced"\)/);
  assert.match(source, /tab === "advanced" \? ADVANCED_LESSONS : LESSONS/);
  assert.match(source, /tab === "quiz" &&/);
  assert.match(source, /<LearningCenter \/>/);
  assert.match(source, /tab === "challenges" &&/);
  assert.match(source, /<CodingChallenges \/>/);
});

test("all 19 curriculum modules and all three advanced modules remain present", async () => {
  const source = await academyPromise;
  const lessonData = source.slice(source.indexOf("const LESSONS: Lesson[] = ["), source.indexOf("const STORAGE_KEY"));
  const ids = [...lessonData.matchAll(/id: "([^"]+)"/g)].map((match) => match[1]);
  const advanced = [...lessonData.matchAll(/id: "([^"]+)"\s*,\s*module: "[^"]+"\s*,\s*level: "Advanced"/g)].map((match) => match[1]);
  assert.equal(ids.length, 19);
  assert.equal(new Set(ids).size, 19);
  assert.deepEqual(advanced, ["libraries", "iterators", "datascience"]);
});

test("quiz questions and coding challenge definitions are preserved and remain mounted inside the Academy", async () => {
  const [academy, learning, challenges] = await Promise.all([academyPromise, learningPromise, challengesPromise]);
  assert.match(academy, /const LearningCenter = lazy\(\(\) => import\("\.\/LearningCenter"\)\)/);
  assert.match(academy, /const CodingChallenges = lazy\(\(\) => import\("\.\/CodingChallenges"\)\)/);
  assert.equal((learning.match(/question: "/g) ?? []).length, 10);
  assert.equal((challenges.match(/id: "(?:add-numbers|even-number|reverse-string|largest-number|count-vowels|factorial)"/g) ?? []).length, 6);
  assert.match(challenges, /runPythonTask\(program/);
  assert.match(challenges, /challenge\.tests/);
});

test("existing progress storage keys are unchanged and are only read for the unified dashboard summary", async () => {
  const [academy, learning, challenges] = await Promise.all([academyPromise, learningPromise, challengesPromise]);
  assert.equal(PYTHON_ACADEMY_PROGRESS_KEYS.curriculum, "codevisual-stage78-academy");
  assert.equal(PYTHON_ACADEMY_PROGRESS_KEYS.quizzes, "codevisual-stage14-progress");
  assert.equal(PYTHON_ACADEMY_PROGRESS_KEYS.challenges, "codevisual-stage17-progress");
  assert.match(academy, /PYTHON_ACADEMY_PROGRESS_KEYS\.curriculum/);
  assert.match(learning, /codevisual-stage14-progress/);
  assert.match(challenges, /codevisual-stage17-progress/);
  assert.match(academy, /setItem\(STORAGE_KEY, JSON\.stringify\(progress\)\)/);
});

test("release checklist and AI tutor workspace context use the unified Academy name", async () => {
  const [release, tutor] = await Promise.all([read("../src/ReleaseCenter.tsx"), read("../src/GlobalAITutor.tsx")]);
  assert.equal((release.match(/name: "Python Learning Academy"/g) ?? []).length, 1);
  assert.doesNotMatch(release, /name: "Coding Challenges"/);
  assert.doesNotMatch(release, /name: "Advanced Python Academy"/);
  assert.match(tutor, /academy: "Python Learning Academy"/);
  assert.doesNotMatch(tutor, /advanced: "Advanced Python"|learning: "Learning Center"|challenges: "Coding Challenges"/);
});

test("combined practice summary reads quiz and challenge data without modifying storage", () => {
  const store = new Map([
    [PYTHON_ACADEMY_PROGRESS_KEYS.quizzes, JSON.stringify({ completed: 3, correct: 24, xp: 240 })],
    [PYTHON_ACADEMY_PROGRESS_KEYS.challenges, JSON.stringify({ solved: ["a", "b", "a"], xp: 35 })],
  ]);
  const writes = [];
  const summary = readPythonAcademyPracticeSummary({
    getItem(key) { return store.get(key) ?? null; },
    setItem(key, value) { writes.push([key, value]); },
  });
  assert.deepEqual(summary, {
    quizzesCompleted: 3,
    quizCorrectAnswers: 24,
    quizXp: 240,
    challengesSolved: 2,
    challengeXp: 35,
  });
  assert.deepEqual(writes, []);
  assert.deepEqual(readPythonAcademyPracticeSummary({ getItem() { return "{bad json"; } }), {
    quizzesCompleted: 0, quizCorrectAnswers: 0, quizXp: 0, challengesSolved: 0, challengeXp: 0,
  });
});

test("legacy route mapping does not change quiz, challenge or curriculum implementations", async () => {
  const [app, academy] = await Promise.all([appPromise, academyPromise]);
  assert.match(app, /if \(target\.page === "academy"\)/);
  assert.match(app, /if \(target\.section\) setAcademySection\(target\.section\)/);
  assert.match(academy, /const STORAGE_KEY = PYTHON_ACADEMY_PROGRESS_KEYS\.curriculum/);
  assert.match(academy, /const [A-Z_]+LESSONS = LESSONS\.filter/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  MAX_PROJECT_FILES,
  MAX_PROJECT_CONTENT_BYTES,
  MAX_TERMINAL_PREVIEW_CHARS,
  getTerminalPreview,
  isSafeProjectPath,
  parseProjectDocument,
  serializeProjectDocument,
  serializeStoredProject,
  validateProjectFiles,
} from "../src/pythonStudioProject.ts";
import {
  canTransitionExecutionState,
  createExecutionWatchdog,
} from "../src/pythonStudioExecution.ts";

function createFakeScheduler() {
  let nextId = 1;
  let currentTime = 0;
  const timers = new Map();
  return {
    timers,
    now() {
      return currentTime;
    },
    advance(ms) {
      currentTime += ms;
    },
    schedule(callback, delayMs) {
      const id = nextId++;
      timers.set(id, { callback, delayMs });
      return id;
    },
    cancel(id) {
      timers.delete(id);
    },
    fire(id) {
      const timer = timers.get(id);
      if (!timer) return false;
      timers.delete(id);
      currentTime += timer.delayMs;
      timer.callback();
      return true;
    },
  };
}

test("project paths reject traversal, absolute paths, separators and reserved manifest", () => {
  for (const path of ["", "/main.py", "../secret.py", "src/../../secret.py", "src\\main.py", ".codevisual-project-manifest.json", "bad\u0000name.py"]) {
    assert.equal(isSafeProjectPath(path), false, `should reject ${JSON.stringify(path)}`);
  }
  for (const path of ["main.py", "src/main.py", "tests/helpers/test.py"]) {
    assert.equal(isSafeProjectPath(path), true, `should accept ${path}`);
  }
});

test("project validation accepts a normal multi-file project and round-trips its portable format", () => {
  const files = [
    { path: "main.py", content: "from helpers import greet\nprint(greet())\n" },
    { path: "helpers.py", content: "def greet():\n    return 'hello'\n" },
    { path: "tests/test_helpers.py", content: "assert True\n" },
  ];
  assert.deepEqual(validateProjectFiles(files), files);
  assert.deepEqual(parseProjectDocument(JSON.parse(serializeProjectDocument(files))), files);
  assert.deepEqual(parseProjectDocument(JSON.parse(serializeStoredProject(files))), files);
  assert.deepEqual(parseProjectDocument({ version: 1, files }), files, "legacy localStorage snapshots remain readable");
  const portable = serializeProjectDocument(files);
  assert.ok(portable.includes("\n"), "portable JSON remains readable");
});

test("project validation rejects empty, oversized, duplicate and file-directory-conflicting projects", () => {
  assert.throws(() => validateProjectFiles([]), /must contain/);
  assert.throws(() => validateProjectFiles([{ path: "a.py", content: "1" }, { path: "a.py", content: "2" }]), /duplicate/);
  assert.throws(() => validateProjectFiles([{ path: "src", content: "file" }, { path: "src/main.py", content: "code" }]), /folder path/);
  assert.throws(() => validateProjectFiles([{ path: "main.py", content: "x".repeat(MAX_PROJECT_CONTENT_BYTES + 1) }]), /4 MB/);
  assert.throws(() => validateProjectFiles(Array.from({ length: MAX_PROJECT_FILES + 1 }, (_, index) => ({ path: `f${index}.py`, content: "" }))), /1000 files/);
});

test("project content limit is compatible with newline-heavy source and uses UTF-8 bytes", () => {
  const newlineHeavy = [{ path: "main.py", content: "\n".repeat(1_500_000) }];
  assert.doesNotThrow(() => validateProjectFiles(newlineHeavy));
  assert.throws(() => validateProjectFiles([{ path: "main.py", content: "é".repeat(2_200_000) }]), /4 MB/);
});

test("project import rejects unknown formats and future versions", () => {
  assert.throws(() => parseProjectDocument({ format: "other", version: 1, files: [{ path: "main.py", content: "" }] }), /unsupported project format/);
  assert.throws(() => parseProjectDocument({ format: "codevisual-project", version: 99, files: [{ path: "main.py", content: "" }] }), /unsupported version/);
});

test("terminal preview is bounded and reports exactly how much earlier text is omitted", () => {
  const output = "a".repeat(MAX_TERMINAL_PREVIEW_CHARS + 123);
  const preview = getTerminalPreview(output);
  assert.equal(preview.text.length, MAX_TERMINAL_PREVIEW_CHARS);
  assert.equal(preview.omittedChars, 123);
  assert.equal(getTerminalPreview("small output").omittedChars, 0);
});

test("execution lifecycle permits normal, input, debug, completion and recovery transitions", () => {
  assert.equal(canTransitionExecutionState("idle", "initializing"), true);
  assert.equal(canTransitionExecutionState("initializing", "running"), true);
  assert.equal(canTransitionExecutionState("running", "waiting-for-input"), true);
  assert.equal(canTransitionExecutionState("waiting-for-input", "running"), true);
  assert.equal(canTransitionExecutionState("running", "paused"), true);
  assert.equal(canTransitionExecutionState("paused", "running"), true);
  assert.equal(canTransitionExecutionState("running", "completed"), true);
  assert.equal(canTransitionExecutionState("completed", "initializing"), true);
  assert.equal(canTransitionExecutionState("idle", "completed"), false);
  assert.equal(canTransitionExecutionState("completed", "running"), false);
});

test("stopping an execution watchdog cannot terminate the next execution watchdog", () => {
  const scheduler = createFakeScheduler();
  let oldTimedOut = false;
  let newTimedOut = false;

  const oldRun = createExecutionWatchdog({
    timeoutMs: 120_000,
    onTimeout: () => { oldTimedOut = true; },
    schedule: scheduler.schedule,
    cancel: scheduler.cancel,
    now: scheduler.now,
  });
  const oldTimerId = [...scheduler.timers.keys()][0];
  oldRun.dispose();

  const newRun = createExecutionWatchdog({
    timeoutMs: 120_000,
    onTimeout: () => { newTimedOut = true; },
    schedule: scheduler.schedule,
    cancel: scheduler.cancel,
    now: scheduler.now,
  });
  const newTimerId = [...scheduler.timers.keys()][0];

  assert.notEqual(oldTimerId, newTimerId);
  assert.equal(scheduler.fire(oldTimerId), false);
  assert.equal(oldTimedOut, false);
  assert.equal(newTimedOut, false);
  assert.equal(scheduler.fire(newTimerId), true);
  assert.equal(newTimedOut, true);
});

test("watchdog pauses while a user enters input or inspects a paused debug frame", () => {
  const scheduler = createFakeScheduler();
  let timedOut = false;
  const watchdog = createExecutionWatchdog({
    timeoutMs: 120_000,
    onTimeout: () => { timedOut = true; },
    schedule: scheduler.schedule,
    cancel: scheduler.cancel,
    now: scheduler.now,
  });
  const firstTimer = [...scheduler.timers.keys()][0];
  assert.equal(scheduler.timers.get(firstTimer).delayMs, 120_000);
  scheduler.advance(45_000);

  watchdog.pause();
  assert.equal(scheduler.fire(firstTimer), false);
  assert.equal(timedOut, false);
  assert.equal(scheduler.timers.size, 0);

  watchdog.resume();
  const resumedTimer = [...scheduler.timers.keys()][0];
  assert.equal(scheduler.timers.get(resumedTimer).delayMs, 75_000, "pausing preserves the remaining active-time budget");
  assert.equal(scheduler.fire(resumedTimer), true);
  assert.equal(timedOut, true);
  watchdog.dispose();
});

test("Python Studio source keeps the critical reliability and editor features wired", async () => {
  const [app, editor] = await Promise.all([
    readFile(new URL("../src/App.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/PythonCodeEditor.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(app, /activeExecutionRef/);
  assert.match(app, /createExecutionWatchdog/);
  assert.match(app, /activeRun\.watchdog\?\.pause\(\)/);
  assert.match(app, /activeExecutionRef\.current\?\.watchdog\?\.resume\(\)/);
  assert.match(app, /data-execution-state=\{executionState\}/);
  assert.match(app, /A Python program is already running/);
  assert.match(app, /saveProjectNow\(\);/);
  assert.match(app, /addEventListener\("pagehide", handlePageHide\)/);
  assert.match(app, /Earlier output is hidden in this view/);
  assert.match(editor, /highlightActiveLine\(\)/);
  assert.match(editor, /highlightActiveLineGutter\(\)/);
  assert.match(editor, /memo\(function PythonCodeEditor/);
});

console.log("Python Studio core reliability tests passed.");

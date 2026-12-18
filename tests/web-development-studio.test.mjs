import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createWebDevPreviewDocument,
  normalizeWebDevProjectName,
  parseWebDevProject,
  serializeWebDevProject,
  validateWebDevFiles,
  WEB_DEV_LESSON_IDS,
  WEB_DEV_MAX_FILE_CHARS,
} from "../src/webDevelopmentStudioCore.ts";
import { WEB_DEV_COMBINED_PROJECTS, WEB_DEV_LESSONS } from "../src/webDevelopmentStudioLessons.ts";

const sampleFiles = {
  html: "<!doctype html><html><head><title>Test page</title></head><body><h1>Hello</h1></body></html>",
  css: "h1 { color: rebeccapurple; }",
  javascript: "console.log('preview ready');",
};

test("the six original learning paths remain present and have three real starter files", () => {
  assert.deepEqual(WEB_DEV_LESSONS.map((lesson) => lesson.id), [...WEB_DEV_LESSON_IDS]);
  for (const lesson of WEB_DEV_LESSONS) {
    assert.ok(lesson.title.length > 0);
    assert.ok(lesson.understand.length > 40);
    assert.ok(lesson.challenge.length > 10);
    assert.ok(lesson.starter.html.length > 20);
    assert.ok(lesson.starter.css.length > 10);
    assert.ok(lesson.starter.javascript.length > 5);
  }
});

test("six combined project starters are available and contain runnable file sets", () => {
  assert.equal(WEB_DEV_COMBINED_PROJECTS.length, 6);
  for (const project of WEB_DEV_COMBINED_PROJECTS) {
    assert.ok(project.name.length > 0);
    assert.ok(WEB_DEV_LESSON_IDS.includes(project.lesson));
    assert.equal(validateWebDevFiles(project.files), true);
  }
});

test("preview document injects a restrictive policy, bridge, CSS, and JavaScript", () => {
  const document = createWebDevPreviewDocument(sampleFiles, "trusted-preview-token");
  assert.match(document, /Content-Security-Policy/);
  assert.match(document, /default-src 'none'/);
  assert.match(document, /connect-src 'none'/);
  assert.match(document, /form-action 'none'/);
  assert.match(document, /codevisual-web-preview/);
  assert.match(document, /trusted-preview-token/);
  assert.match(document, /color: rebeccapurple/);
  assert.match(document, /preview ready/);
});

test("preview builder inserts additions in an existing document without discarding page markup", () => {
  const document = createWebDevPreviewDocument(sampleFiles, "token");
  assert.ok(document.indexOf("Content-Security-Policy") < document.indexOf("<title>Test page</title>"));
  assert.ok(document.includes("<h1>Hello</h1>"));
  assert.ok(document.includes("</body></html>"));
});

test("preview builder wraps HTML fragments in a complete document", () => {
  const document = createWebDevPreviewDocument({ html: "<main><h1>Fragment</h1></main>", css: "main{padding:1rem}", javascript: "console.log('fragment')" }, "fragment-token");
  assert.match(document, /<!doctype html><html><head>/i);
  assert.match(document, /<body><main><h1>Fragment<\/h1><\/main><script>/);
});

test("closing script and style sequences in user files cannot terminate the injected raw-text elements", () => {
  const document = createWebDevPreviewDocument({
    html: "<p>safe</p>",
    css: "p::after { content: \"</style>\"; }",
    javascript: "const example = \"</script>\"; console.log(example);",
  }, "escape-token");
  assert.ok(document.includes("<\\/style>"));
  assert.ok(document.includes("<\\/script>"));
});

test("project export and import round-trip all lesson drafts", () => {
  const archive = {
    format: "codevisual-web-studio",
    version: 1,
    name: "Round trip",
    activeLesson: "css",
    drafts: { html: sampleFiles, css: { html: "<main />", css: "main{display:grid}", javascript: "" } },
  };
  const parsed = parseWebDevProject(serializeWebDevProject(archive));
  assert.equal(parsed.name, "Round trip");
  assert.equal(parsed.activeLesson, "css");
  assert.deepEqual(parsed.drafts.html, sampleFiles);
  assert.deepEqual(parsed.drafts.css, archive.drafts.css);
});

test("project import rejects malformed, unknown, and future-version archives", () => {
  assert.throws(() => parseWebDevProject("not json"), /valid project JSON/);
  assert.throws(() => parseWebDevProject(JSON.stringify({ format: "other", version: 1, drafts: {} })), /Unsupported project format/);
  assert.throws(() => parseWebDevProject(JSON.stringify({ format: "codevisual-web-studio", version: 2, drafts: {} })), /Unsupported project format/);
  assert.throws(() => parseWebDevProject(JSON.stringify({ format: "codevisual-web-studio", version: 1, drafts: { html: { html: 42, css: "", javascript: "" } } })), /invalid or oversized/);
});

test("project import rejects oversized code and oversized archive text", () => {
  const tooLarge = "x".repeat(WEB_DEV_MAX_FILE_CHARS + 1);
  assert.equal(validateWebDevFiles({ html: tooLarge, css: "", javascript: "" }), false);
  assert.throws(() => parseWebDevProject(" ".repeat(3_500_001)), /too large/);
});

test("project names are normalized and bounded", () => {
  assert.equal(normalizeWebDevProjectName("  My\u0000 Project  "), "My  Project");
  assert.equal(normalizeWebDevProjectName("A\u0000B\u0009C\u001fD\u007fE"), "A B C D E");
  assert.equal(normalizeWebDevProjectName(""), "Imported Web Project");
  assert.equal(normalizeWebDevProjectName("A".repeat(120)).length, 80);
});

test("the React studio keeps the iframe sandboxed and validates preview message source, origin, and token", async () => {
  const component = await readFile(new URL("../src/WebDevelopmentAcademy.tsx", import.meta.url), "utf8");
  assert.match(component, /sandbox="allow-scripts allow-forms"/);
  assert.doesNotMatch(component, /sandbox="[^"]*allow-same-origin/);
  assert.match(component, /event\.source !== iframeRef\.current\?\.contentWindow/);
  assert.match(component, /event\.origin !== "null"/);
  assert.match(component, /data\.token !== previewTokenRef\.current/);
});


test("preview CSP disables network connections, remote resources, nested frames, and form destinations", () => {
  const document = createWebDevPreviewDocument(sampleFiles, "csp-token");
  for (const policy of ["default-src 'none'", "connect-src 'none'", "frame-src 'none'", "child-src 'none'", "object-src 'none'", "form-action 'none'", "base-uri 'none'"]) {
    assert.ok(document.includes(policy), `Missing preview policy: ${policy}`);
  }
});


test("preview forwards Content Security Policy violations to the bounded error console", () => {
  const document = createWebDevPreviewDocument(sampleFiles, "csp-violation-token");
  assert.match(document, /securitypolicyviolation/);
  assert.match(document, /blockedURI/);
  assert.match(document, /violatedDirective/);
});

test("raw text escaping also protects case variants and closing tags with whitespace", () => {
  const document = createWebDevPreviewDocument({
    html: "<main>content</main>",
    css: "/* </STYLE > must not end the style element */ body { color: black; }",
    javascript: "/* </SCRIPT > must not end the script element */ console.log('safe');",
  }, "whitespace-escape-token");
  assert.ok(document.includes("<\\/STYLE"));
  assert.ok(document.includes("<\\/SCRIPT"));
});


test("tablet and mobile viewport widths remain real CSS viewports and can scroll in a narrow panel", async () => {
  const component = await readFile(new URL("../src/WebDevelopmentAcademy.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/web-development-studio.css", import.meta.url), "utf8");
  assert.match(component, /viewportMode === "tablet" \? "768px" : "390px"/);
  assert.match(css, /\.cvwd-preview-stage \{[^}]*overflow: auto/s);
  assert.doesNotMatch(css, /\.cvwd-device-frame \{[^}]*max-width: 100%/s);
});

test("the existing lazy-loaded web route remains connected and lesson progress keeps its legacy key", async () => {
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const component = await readFile(new URL("../src/WebDevelopmentAcademy.tsx", import.meta.url), "utf8");
  assert.match(app, /lazy\(\(\) => import\("\.\/WebDevelopmentAcademy"\)\)/);
  assert.match(app, /activePage === "web" && <WebDevelopmentAcademy \/>/);
  assert.match(component, /codevisual-stage27-progress/);
  assert.match(component, /codevisual-web-development-studio\.v1/);
  assert.match(component, /pagehide/);
});

test("projects can be selected again after creation and each project retains per-lesson drafts", async () => {
  const component = await readFile(new URL("../src/WebDevelopmentAcademy.tsx", import.meta.url), "utf8");
  assert.match(component, /aria-label="Switch project"/);
  assert.match(component, /currentFiles = project\?\.drafts\[activeLessonId\]/);
  assert.match(component, /function duplicateProject/);
  assert.match(component, /function importProject/);
  assert.match(component, /function exportProject/);
});

test("editor and project data enforce bounded sizes before persistence and preview", async () => {
  const core = await readFile(new URL("../src/webDevelopmentStudioCore.ts", import.meta.url), "utf8");
  const component = await readFile(new URL("../src/WebDevelopmentAcademy.tsx", import.meta.url), "utf8");
  assert.match(core, /WEB_DEV_MAX_FILE_CHARS = 350_000/);
  assert.match(core, /WEB_DEV_MAX_PROJECT_CHARS = 1_500_000/);
  assert.match(component, /value\.length > WEB_DEV_MAX_FILE_CHARS/);
  assert.match(component, /MAX_WORKSPACE_STORAGE_CHARS/);
});

test("each language uses a CodeMirror 6 editor with completion, folding, history, and search", async () => {
  const component = await readFile(new URL("../src/WebDevelopmentAcademy.tsx", import.meta.url), "utf8");
  for (const moduleName of ["@codemirror/lang-html", "@codemirror/lang-css", "@codemirror/lang-javascript"]) {
    assert.ok(component.includes(moduleName), `Missing language extension: ${moduleName}`);
  }
  for (const feature of ["autocompletion()", "foldGutter()", "history()", "search()", "bracketMatching()", "closeBrackets()", "indentOnInput()", "EditorState.allowMultipleSelections.of(true)"]) {
    assert.ok(component.includes(feature), `Missing editor feature: ${feature}`);
  }
});

test("project import enforces a total size bound across all six lesson drafts", () => {
  const drafts = Object.fromEntries(WEB_DEV_LESSON_IDS.map((id) => [id, { html: "x".repeat(300_000), css: "", javascript: "" }]));
  const archive = { format: "codevisual-web-studio", version: 1, name: "Oversized lessons", activeLesson: "html", drafts };
  assert.throws(() => parseWebDevProject(JSON.stringify(archive)), /combined lesson drafts exceed/);
});

test("preview reports completion after user code and still has a no-script completion path", () => {
  const withScript = createWebDevPreviewDocument({ ...sampleFiles, javascript: "console.log('started');" }, "completion-token");
  const withoutScript = createWebDevPreviewDocument({ ...sampleFiles, javascript: "" }, "empty-completion-token");
  assert.match(withScript, /type: "execution-complete"/);
  assert.match(withoutScript, /type: "execution-complete"/);
});


test("bulk replacement reports success only when the replacement passes file and project limits", async () => {
  const component = await readFile(new URL("../src/WebDevelopmentAcademy.tsx", import.meta.url), "utf8");
  assert.match(component, /if \(updateFile\(activeFile, source\.split\(searchText\)\.join\(replaceText\)\)\)/);
  assert.match(component, /const combinedChars = WEB_DEV_LESSON_IDS\.reduce/);
  assert.match(component, /This import plus the six lesson starter files exceeds/);
});

test("preview watchdog and stop messages retain their typed console levels", async () => {
  const component = await readFile(new URL("../src/WebDevelopmentAcademy.tsx", import.meta.url), "utf8");
  assert.match(component, /level: "error" as const/);
  assert.match(component, /level: "info" as const/);
});

test("the preview watchdog and explicit stop action provide a recovery path", async () => {
  const component = await readFile(new URL("../src/WebDevelopmentAcademy.tsx", import.meta.url), "utf8");
  assert.match(component, /PREVIEW_EXECUTION_LIMIT_MS = 7_000/);
  assert.match(component, /function stopPreview/);
  assert.match(component, /previewRevisionRef\.current \+= 1;[\s\S]*?previewTimerRef\.current !== null/);
  assert.match(component, /setPreviewDocument\(STOPPED_PREVIEW_DOCUMENT\)/);
  assert.match(component, /data\.type === "execution-complete"/);
});

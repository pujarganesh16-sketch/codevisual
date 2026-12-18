import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, PointerEvent } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, defaultHighlightStyle, foldGutter, foldKeymap, indentOnInput, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from "@codemirror/autocomplete";
import { search, searchKeymap } from "@codemirror/search";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { javascript } from "@codemirror/lang-javascript";
import {
  createWebDevPreviewDocument,
  normalizeWebDevProjectName,
  parseWebDevProject,
  serializeWebDevProject,
  validateWebDevFiles,
  WEB_DEV_LESSON_IDS,
  WEB_DEV_MAX_FILE_CHARS,
  WEB_DEV_MAX_PROJECT_CHARS,
} from "./webDevelopmentStudioCore";
import type { WebDevFiles, WebDevFileKey, WebDevLessonId, WebDevProjectArchive } from "./webDevelopmentStudioCore";
import { WEB_DEV_COMBINED_PROJECTS, WEB_DEV_LESSONS } from "./webDevelopmentStudioLessons";
import "./web-development-studio.css";

const WORKSPACE_STORAGE_KEY = "codevisual-web-development-studio.v1";
const PROGRESS_STORAGE_KEY = "codevisual-stage27-progress";
const MAX_PROJECTS = 24;
const MAX_WORKSPACE_STORAGE_CHARS = 1_800_000;
const AUTO_PREVIEW_DELAY = 500;
const PREVIEW_EXECUTION_LIMIT_MS = 7_000;
const STOPPED_PREVIEW_DOCUMENT = `<!doctype html><html><body style="margin:0;padding:28px;font:14px system-ui;background:#111827;color:#dbeafe"><h2>Preview stopped</h2><p>Run the preview again after reviewing your JavaScript.</p></body></html>`;

interface SavedProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  drafts: Record<WebDevLessonId, WebDevFiles>;
}

interface SavedWorkspace {
  projects: SavedProject[];
  activeProjectId: string;
}

type EditorTab = WebDevFileKey;
type WorkspaceView = "split" | "editor" | "preview";
type LessonPanel = "understand" | "experiment" | "deeper";
type ViewportMode = "desktop" | "tablet" | "mobile";
type PreviewMessage = { level: "log" | "info" | "warn" | "error"; message: string; id: string };

const FILE_LABELS: Record<EditorTab, string> = {
  html: "HTML",
  css: "CSS",
  javascript: "JavaScript",
};

function makeId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function makeDraftMap(): Record<WebDevLessonId, WebDevFiles> {
  return Object.fromEntries(WEB_DEV_LESSONS.map((lesson) => [lesson.id, { ...lesson.starter }])) as Record<WebDevLessonId, WebDevFiles>;
}

function makeProject(name = "My First Website", drafts = makeDraftMap()): SavedProject {
  const now = Date.now();
  return { id: makeId(), name, createdAt: now, updatedAt: now, drafts };
}

function readWorkspace(): SavedWorkspace {
  const fallback = makeProject();
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return { projects: [fallback], activeProjectId: fallback.id };
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid workspace");
    const record = value as Record<string, unknown>;
    if (!Array.isArray(record.projects)) throw new Error("Invalid project collection");
    const projects: SavedProject[] = [];
    for (const candidate of record.projects.slice(0, MAX_PROJECTS)) {
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) continue;
      const item = candidate as Record<string, unknown>;
      if (typeof item.id !== "string" || typeof item.name !== "string" || !item.drafts || typeof item.drafts !== "object") continue;
      const drafts = makeDraftMap();
      const rawDrafts = item.drafts as Record<string, unknown>;
      let totalDraftChars = 0;
      for (const lessonId of WEB_DEV_LESSON_IDS) {
        const lessonDraft = rawDrafts[lessonId];
        if (validateWebDevFiles(lessonDraft)) {
          const lessonChars = lessonDraft.html.length + lessonDraft.css.length + lessonDraft.javascript.length;
          if (totalDraftChars + lessonChars <= 1_500_000) {
            drafts[lessonId] = { ...lessonDraft };
            totalDraftChars += lessonChars;
          }
        }
      }
      projects.push({
        id: item.id.slice(0, 100),
        name: normalizeWebDevProjectName(item.name),
        createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
        updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : Date.now(),
        drafts,
      });
    }
    if (projects.length === 0) return { projects: [fallback], activeProjectId: fallback.id };
    const activeProjectId = projects.some((project) => project.id === record.activeProjectId)
      ? String(record.activeProjectId)
      : projects[0].id;
    return { projects, activeProjectId };
  } catch {
    return { projects: [fallback], activeProjectId: fallback.id };
  }
}

function readCompletedLessons(): string[] {
  try {
    const stored = JSON.parse(window.localStorage.getItem(PROGRESS_STORAGE_KEY) || "[]") as unknown;
    return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string" && WEB_DEV_LESSON_IDS.includes(item as WebDevLessonId)) : [];
  } catch {
    return [];
  }
}


function saveDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function createPreviewToken(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

interface CodeEditorProps {
  file: EditorTab;
  value: string;
  active: boolean;
  onChange: (value: string) => void;
  onRun: () => void;
  onSave: () => void;
  registerEditor: (file: EditorTab, view: EditorView | null) => void;
}

const webEditorTheme = EditorView.theme({
  "&": { height: "100%", minHeight: "0", backgroundColor: "#0d1120", color: "#dce4ff", fontSize: "12px" },
  ".cm-scroller": { overflow: "auto", fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace', lineHeight: "1.7" },
  ".cm-content": { padding: "14px 15px 28px", caretColor: "#f4f7ff" },
  ".cm-gutters": { backgroundColor: "#101525", color: "#65708c", borderRight: "1px solid #ffffff0c" },
  ".cm-lineNumbers .cm-gutterElement": { minWidth: "48px", padding: "0 10px" },
  ".cm-activeLine": { backgroundColor: "#9b86ff12" },
  ".cm-activeLineGutter": { backgroundColor: "#9b86ff20", color: "#e0d5ff" },
  ".cm-cursor": { borderLeftColor: "#67e8f9" },
  ".cm-selectionBackground": { backgroundColor: "#7a67dc70 !important" },
  "&.cm-focused": { outline: "none" },
  ".cm-tooltip": { border: "1px solid #35415b", backgroundColor: "#111827", color: "#e2e8f0" },
  ".cm-tooltip-autocomplete ul li[aria-selected]": { backgroundColor: "#312e81" },
});

function CodeEditor({ file, value, active, onChange, onRun, onSave, registerEditor }: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const lastEmittedValueRef = useRef<string | null>(null);
  const callbacksRef = useRef({ onChange, onRun, onSave, registerEditor });
  useEffect(() => {
    callbacksRef.current = { onChange, onRun, onSave, registerEditor };
  }, [onChange, onRun, onSave, registerEditor]);
  const [initialValue] = useState(() => value);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const language = file === "html" ? html({ autoCloseTags: true }) : file === "css" ? css() : javascript();
    const view = new EditorView({
      state: EditorState.create({
        doc: initialValue,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          history(),
          EditorState.allowMultipleSelections.of(true),
          EditorView.contentAttributes.of({ "aria-label": `${FILE_LABELS[file]} code editor`, spellcheck: "false", autocapitalize: "off", autocomplete: "off" }),
          language,
          syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
          indentUnit.of("  "),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          autocompletion(),
          foldGutter(),
          search(),
          webEditorTheme,
          keymap.of([
            { key: "Mod-Enter", run: () => { callbacksRef.current.onRun(); return true; } },
            { key: "Mod-s", run: () => { callbacksRef.current.onSave(); return true; } },
            ...closeBracketsKeymap,
            ...completionKeymap,
            ...foldKeymap,
            ...searchKeymap,
            ...historyKeymap,
            ...defaultKeymap,
            indentWithTab,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              const nextValue = update.state.doc.toString();
              lastEmittedValueRef.current = nextValue;
              callbacksRef.current.onChange(nextValue);
            }
          }),
        ],
      }),
      parent: host,
    });
    viewRef.current = view;
    callbacksRef.current.registerEditor(file, view);
    return () => {
      callbacksRef.current.registerEditor(file, null);
      viewRef.current = null;
      view.destroy();
    };
  }, [file, initialValue]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (lastEmittedValueRef.current === value) return;
    if (view.state.doc.toString() !== value) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
    }
    lastEmittedValueRef.current = null;
  }, [value]);

  return <div className="cvwd-editor-surface" hidden={!active}><div ref={hostRef} className="cvwd-cm-host" aria-label={`${FILE_LABELS[file]} code editor`} /></div>;
}

export default function WebDevelopmentAcademy() {
  const [initialWorkspace] = useState<SavedWorkspace>(() => readWorkspace());
  const [projects, setProjects] = useState<SavedProject[]>(initialWorkspace.projects);
  const [activeProjectId, setActiveProjectId] = useState(initialWorkspace.activeProjectId);
  const [activeLessonId, setActiveLessonId] = useState<WebDevLessonId>("html");
  const [completed, setCompleted] = useState<string[]>(readCompletedLessons);
  const [activeFile, setActiveFile] = useState<EditorTab>("html");
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>("split");
  const [lessonPanel, setLessonPanel] = useState<LessonPanel>("understand");
  const [viewportMode, setViewportMode] = useState<ViewportMode>("desktop");
  const [editorRatio, setEditorRatio] = useState(50);
  const [saveStatus, setSaveStatus] = useState("Saved locally");
  const [notice, setNotice] = useState("");
  const [previewStatus, setPreviewStatus] = useState("Ready");
  const [previewMessages, setPreviewMessages] = useState<PreviewMessage[]>([]);
  const [initialPreviewToken] = useState(createPreviewToken);
  const previewTokenRef = useRef(initialPreviewToken);
  const previewRunIdRef = useRef(0);
  const previewStoppedRef = useRef(false);
  const previewWatchdogRef = useRef<number | null>(null);
  const [previewDocument, setPreviewDocument] = useState(() => createWebDevPreviewDocument(WEB_DEV_LESSONS[0].starter, initialPreviewToken));
  const [searchText, setSearchText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [combinedChoice, setCombinedChoice] = useState(WEB_DEV_COMBINED_PROJECTS[0].id);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const activeEditorRefs = useRef<Partial<Record<EditorTab, EditorView | null>>>({});
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef(false);
  const previewTimerRef = useRef<number | null>(null);
  const previewRevisionRef = useRef(0);

  const project = projects.find((item) => item.id === activeProjectId) ?? projects[0];
  const lesson = WEB_DEV_LESSONS.find((item) => item.id === activeLessonId) ?? WEB_DEV_LESSONS[0];
  const files = project?.drafts[activeLessonId] ?? lesson.starter;
  const totalCompleted = completed.filter((id) => WEB_DEV_LESSON_IDS.includes(id as WebDevLessonId)).length;

  const applyPreview = useCallback((nextFiles: WebDevFiles) => {
    const runId = ++previewRunIdRef.current;
    const nextToken = createPreviewToken();
    previewTokenRef.current = nextToken;
    previewStoppedRef.current = false;
    if (previewWatchdogRef.current !== null) window.clearTimeout(previewWatchdogRef.current);
    setPreviewMessages([]);
    setPreviewStatus("Updating");
    setPreviewDocument(createWebDevPreviewDocument(nextFiles, nextToken));
    previewWatchdogRef.current = window.setTimeout(() => {
      if (runId !== previewRunIdRef.current || previewStoppedRef.current) return;
      previewStoppedRef.current = true;
      previewWatchdogRef.current = null;
      setPreviewStatus("Timed out");
      setPreviewMessages((previous) => [...previous, {
        id: makeId(),
        level: "error" as const,
        message: `The preview did not finish its initial JavaScript run within ${PREVIEW_EXECUTION_LIMIT_MS / 1000} seconds. A blocking or non-terminating script may be responsible. The preview was reset; edit the script and run it again.`,
      }].slice(-80));
      setPreviewDocument(STOPPED_PREVIEW_DOCUMENT);
    }, PREVIEW_EXECUTION_LIMIT_MS);
  }, []);

  useEffect(() => {
    const persistWorkspace = (notify: boolean) => {
      try {
        const serialized = JSON.stringify({ version: 1, projects, activeProjectId });
        if (serialized.length > MAX_WORKSPACE_STORAGE_CHARS) {
          if (notify) {
            setSaveStatus("Export needed");
            setNotice("This workspace is larger than the safe browser-storage limit. Export your projects before closing this page.");
          }
          return;
        }
        window.localStorage.setItem(WORKSPACE_STORAGE_KEY, serialized);
        if (notify) setSaveStatus("Saved locally");
      } catch {
        if (notify) {
          setSaveStatus("Local save unavailable");
          setNotice("Browser storage is full or unavailable. Export your project to keep a separate backup.");
        }
      }
    };
    const timeout = window.setTimeout(() => persistWorkspace(true), 450);
    const handlePageHide = () => persistWorkspace(false);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [projects, activeProjectId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(completed));
    } catch {
      // Progress remains in memory for this session when browser storage is unavailable.
    }
  }, [completed]);

  useEffect(() => {
    const revision = ++previewRevisionRef.current;
    const timeout = window.setTimeout(() => {
      if (revision !== previewRevisionRef.current) return;
      applyPreview(files);
      previewTimerRef.current = null;
    }, AUTO_PREVIEW_DELAY);
    previewTimerRef.current = timeout;
    return () => {
      window.clearTimeout(timeout);
      if (previewTimerRef.current === timeout) previewTimerRef.current = null;
    };
  }, [files, applyPreview]);

  useEffect(() => {
    function handlePreviewMessage(event: MessageEvent<unknown>): void {
      if (event.source !== iframeRef.current?.contentWindow || event.origin !== "null") return;
      if (!event.data || typeof event.data !== "object" || Array.isArray(event.data)) return;
      const data = event.data as Record<string, unknown>;
      if (data.channel !== "codevisual-web-preview" || data.token !== previewTokenRef.current || typeof data.type !== "string") return;
      if (data.type === "ready") {
        if (!previewStoppedRef.current) setPreviewStatus("Running");
        return;
      }
      if (data.type === "execution-complete") {
        if (previewWatchdogRef.current !== null) window.clearTimeout(previewWatchdogRef.current);
        previewWatchdogRef.current = null;
        if (!previewStoppedRef.current) setPreviewStatus("Ready");
        return;
      }
      if (data.type === "clear") {
        setPreviewMessages([]);
        return;
      }
      if (data.type !== "console" && data.type !== "error") return;
      const allowedLevels: PreviewMessage["level"][] = ["log", "info", "warn", "error"];
      const level = data.type === "error" ? "error" : allowedLevels.includes(data.level as PreviewMessage["level"]) ? data.level as PreviewMessage["level"] : "log";
      const line = typeof data.line === "number" && data.line > 0 ? ` (preview line ${data.line}${typeof data.column === "number" && data.column > 0 ? `:${data.column}` : ""})` : "";
      const message = `${typeof data.message === "string" ? data.message.slice(0, 2000) : "Preview message"}${line}`;
      setPreviewMessages((previous) => [...previous, { id: makeId(), level, message }].slice(-80));
    }
    window.addEventListener("message", handlePreviewMessage);
    return () => window.removeEventListener("message", handlePreviewMessage);
  }, []);

  useEffect(() => () => {
    if (previewTimerRef.current !== null) window.clearTimeout(previewTimerRef.current);
    if (previewWatchdogRef.current !== null) window.clearTimeout(previewWatchdogRef.current);
  }, []);

  function registerEditor(file: EditorTab, view: EditorView | null): void {
    activeEditorRefs.current[file] = view;
  }

  function updateFile(file: EditorTab, value: string): boolean {
    if (value.length > WEB_DEV_MAX_FILE_CHARS) {
      setNotice(`This file is limited to ${WEB_DEV_MAX_FILE_CHARS.toLocaleString()} characters to protect editor and preview responsiveness.`);
      return false;
    }
    const currentFiles = project?.drafts[activeLessonId] ?? lesson.starter;
    const nextFiles = { ...currentFiles, [file]: value };
    const previousLessonChars = currentFiles.html.length + currentFiles.css.length + currentFiles.javascript.length;
    const projectChars = WEB_DEV_LESSON_IDS.reduce((sum, id) => {
      const draft = project?.drafts[id] ?? WEB_DEV_LESSONS.find((entry) => entry.id === id)?.starter;
      return sum + (draft ? draft.html.length + draft.css.length + draft.javascript.length : 0);
    }, 0);
    const nextProjectChars = projectChars - previousLessonChars + nextFiles.html.length + nextFiles.css.length + nextFiles.javascript.length;
    if (!validateWebDevFiles(nextFiles) || nextProjectChars > WEB_DEV_MAX_PROJECT_CHARS) {
      setNotice("This project has reached its safe combined size limit across all lessons. Export a backup before adding more code.");
      return false;
    }
    setProjects((previous) => previous.map((item) => item.id !== activeProjectId ? item : {
      ...item,
      updatedAt: Date.now(),
      drafts: { ...item.drafts, [activeLessonId]: nextFiles },
    }));
    setSaveStatus("Saving…");
    setPreviewStatus("Updating");
    return true;
  }

  function activateLesson(id: WebDevLessonId): void {
    setActiveLessonId(id);
    setActiveFile("html");
    setLessonPanel("understand");
    setWorkspaceView("split");
    setMobileNavOpen(false);
    setPreviewMessages([]);
    setNotice("");
  }

  function runPreview(): void {
    previewRevisionRef.current += 1;
    if (previewTimerRef.current !== null) window.clearTimeout(previewTimerRef.current);
    previewTimerRef.current = null;
    applyPreview(files);
  }

  function stopPreview(): void {
    previewRevisionRef.current += 1;
    if (previewTimerRef.current !== null) window.clearTimeout(previewTimerRef.current);
    previewTimerRef.current = null;
    previewRunIdRef.current += 1;
    previewStoppedRef.current = true;
    if (previewWatchdogRef.current !== null) window.clearTimeout(previewWatchdogRef.current);
    previewWatchdogRef.current = null;
    previewTokenRef.current = createPreviewToken();
    setPreviewStatus("Stopped");
    setPreviewDocument(STOPPED_PREVIEW_DOCUMENT);
    setPreviewMessages((previous) => [...previous, { id: makeId(), level: "info" as const, message: "Preview stopped. Run it again to start a fresh isolated document." }].slice(-80));
  }

  function handlePreviewLoad(): void {
    if (previewStoppedRef.current) return;
    if (previewWatchdogRef.current === null) setPreviewStatus("Ready");
  }

  function saveNow(): void {
    try {
      const serialized = JSON.stringify({ version: 1, projects, activeProjectId });
      if (serialized.length > MAX_WORKSPACE_STORAGE_CHARS) {
        setSaveStatus("Export needed");
        setNotice("This workspace is larger than the safe browser-storage limit. Export your projects to keep backups.");
        return;
      }
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, serialized);
      setSaveStatus("Saved locally");
      setNotice("Your project is saved in this browser.");
    } catch {
      setSaveStatus("Local save unavailable");
      setNotice("The browser could not save this project. Use Export Project to create a backup file.");
    }
  }

  function createNewProject(): void {
    if (projects.length >= MAX_PROJECTS) {
      setNotice(`You have reached the ${MAX_PROJECTS}-project limit. Export a project before creating another.`);
      return;
    }
    const next = makeProject(`Website ${projects.length + 1}`);
    setProjects((previous) => [...previous, next]);
    setActiveProjectId(next.id);
    setActiveLessonId("html");
    setActiveFile("html");
    setNotice("A new project with six starter lessons has been created.");
  }

  function duplicateProject(): void {
    if (!project || projects.length >= MAX_PROJECTS) {
      setNotice(`You can keep up to ${MAX_PROJECTS} projects in this workspace.`);
      return;
    }
    const next = makeProject(`${project.name} copy`, Object.fromEntries(WEB_DEV_LESSON_IDS.map((id) => [id, { ...project.drafts[id] }])) as Record<WebDevLessonId, WebDevFiles>);
    setProjects((previous) => [...previous, next]);
    setActiveProjectId(next.id);
    setNotice("A separate copy of the project was created.");
  }

  function loadCombinedProject(): void {
    const template = WEB_DEV_COMBINED_PROJECTS.find((item) => item.id === combinedChoice);
    if (!template) return;
    if (projects.length >= MAX_PROJECTS) {
      setNotice(`You have reached the ${MAX_PROJECTS}-project limit. Export a project before creating another.`);
      return;
    }
    const drafts = makeDraftMap();
    drafts[template.lesson] = { ...template.files };
    const next = makeProject(template.name, drafts);
    setProjects((previous) => [...previous, next]);
    setActiveProjectId(next.id);
    setActiveLessonId(template.lesson);
    setActiveFile("html");
    setWorkspaceView("split");
    setNotice(`${template.name} was added as a new project. Your current project was preserved.`);
  }

  function exportProject(): void {
    if (!project) return;
    const archive: WebDevProjectArchive = {
      format: "codevisual-web-studio",
      version: 1,
      name: project.name,
      activeLesson: activeLessonId,
      drafts: project.drafts,
    };
    saveDownload(`${project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "web-project"}.codevisual.json`, serializeWebDevProject(archive), "application/json");
    setNotice("Project backup downloaded. It contains the HTML, CSS, JavaScript, and saved lesson drafts.");
  }

  async function importProject(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 3_500_000) {
      setNotice("That project file is too large to import.");
      return;
    }
    try {
      const archive = parseWebDevProject(await file.text());
      if (projects.length >= MAX_PROJECTS) {
        setNotice(`You have reached the ${MAX_PROJECTS}-project limit. Export a project before importing another.`);
        return;
      }
      const drafts = makeDraftMap();
      for (const lessonId of WEB_DEV_LESSON_IDS) {
        const importedDraft = archive.drafts[lessonId];
        if (importedDraft) drafts[lessonId] = { ...importedDraft };
      }
      const combinedChars = WEB_DEV_LESSON_IDS.reduce((sum, lessonId) => {
        const draft = drafts[lessonId];
        return sum + draft.html.length + draft.css.length + draft.javascript.length;
      }, 0);
      if (combinedChars > WEB_DEV_MAX_PROJECT_CHARS) {
        setNotice("This import plus the six lesson starter files exceeds the safe workspace limit. Export a smaller project and try again.");
        return;
      }
      const next = makeProject(archive.name, drafts);
      setProjects((previous) => [...previous, next]);
      setActiveProjectId(next.id);
      setActiveLessonId(archive.activeLesson);
      setActiveFile("html");
      setNotice(`${archive.name} was imported as a new project. Existing projects were not changed.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The project could not be imported.");
    }
  }

  function restoreStarter(): void {
    if (!project) {
      setNotice("There is no active project to restore.");
      return;
    }
    const currentFiles = project.drafts[activeLessonId] ?? lesson.starter;
    const currentProjectChars = WEB_DEV_LESSON_IDS.reduce((sum, lessonId) => {
      const draft = project.drafts[lessonId] ?? WEB_DEV_LESSONS.find((entry) => entry.id === lessonId)?.starter;
      return sum + (draft ? draft.html.length + draft.css.length + draft.javascript.length : 0);
    }, 0);
    const nextProjectChars = currentProjectChars
      - currentFiles.html.length - currentFiles.css.length - currentFiles.javascript.length
      + lesson.starter.html.length + lesson.starter.css.length + lesson.starter.javascript.length;
    if (nextProjectChars > WEB_DEV_MAX_PROJECT_CHARS) {
      setNotice("Restoring this starter would exceed the safe project size limit. Export a backup and remove some code first.");
      return;
    }
    const accepted = window.confirm(`Replace the ${lesson.title} files in “${project.name}” with the starter example? Other lessons and projects will remain unchanged.`);
    if (!accepted) return;
    setProjects((previous) => previous.map((item) => item.id === activeProjectId
      ? { ...item, updatedAt: Date.now(), drafts: { ...item.drafts, [activeLessonId]: { ...lesson.starter } } }
      : item));
    setNotice(`${lesson.title} starter files restored. Other lesson drafts are unchanged.`);
  }

  function markComplete(): void {
    setCompleted((previous) => previous.includes(activeLessonId) ? previous : [...previous, activeLessonId]);
    setNotice(`${lesson.title} marked complete.`);
  }

  async function copyCurrentFile(): Promise<void> {
    try {
      await navigator.clipboard.writeText(files[activeFile]);
      setNotice(`${FILE_LABELS[activeFile]} code copied to the clipboard.`);
    } catch {
      setNotice("Clipboard access is unavailable. Select the code in the editor and copy it manually.");
    }
  }

  function downloadCurrentFile(): void {
    const extension = activeFile === "javascript" ? "js" : activeFile;
    const mime = activeFile === "html" ? "text/html" : activeFile === "css" ? "text/css" : "text/javascript";
    saveDownload(`${activeLessonId}.${extension}`, files[activeFile], mime);
    setNotice(`${FILE_LABELS[activeFile]} file downloaded.`);
  }

  function findNext(): void {
    const editor = activeEditorRefs.current[activeFile];
    if (!editor || !searchText) return;
    const source = editor.state.doc.toString();
    const from = editor.state.selection.main.to;
    const index = source.indexOf(searchText, from);
    const matchIndex = index >= 0 ? index : source.indexOf(searchText);
    if (matchIndex < 0) {
      setNotice("No matching text was found in this file.");
      return;
    }
    editor.dispatch({ selection: { anchor: matchIndex, head: matchIndex + searchText.length }, scrollIntoView: true });
    editor.focus();
  }

  function replaceAll(): void {
    if (!searchText) return;
    const source = files[activeFile];
    const occurrences = source.split(searchText).length - 1;
    if (!occurrences) {
      setNotice("No matching text was found in this file.");
      return;
    }
    if (updateFile(activeFile, source.split(searchText).join(replaceText))) {
      setNotice(`Replaced ${occurrences} occurrence${occurrences === 1 ? "" : "s"}.`);
    }
  }

  function handleSplitPointerDown(event: PointerEvent<HTMLDivElement>): void {
    dragRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleSplitPointerMove(event: PointerEvent<HTMLDivElement>): void {
    if (!dragRef.current || !splitContainerRef.current) return;
    const bounds = splitContainerRef.current.getBoundingClientRect();
    if (bounds.width <= 0) return;
    const next = ((event.clientX - bounds.left) / bounds.width) * 100;
    setEditorRatio(Math.max(28, Math.min(72, next)));
  }

  function handleSplitPointerUp(event: PointerEvent<HTMLDivElement>): void {
    dragRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  const viewportWidth = viewportMode === "desktop" ? "100%" : viewportMode === "tablet" ? "768px" : "390px";
  const progressPercent = Math.round((totalCompleted / WEB_DEV_LESSONS.length) * 100);

  return (
    <div className="cvwd-studio">
      <header className="cvwd-header">
        <div>
          <span className="cvwd-eyebrow">FRONTEND DEVELOPMENT · CODE · EXPERIMENT · CREATE</span>
          <h1>Web Development Studio</h1>
          <p>Build real pages with HTML, CSS, and JavaScript while learning how the pieces work together.</p>
        </div>
        <div className="cvwd-progress-card">
          <strong>{totalCompleted}/{WEB_DEV_LESSONS.length}</strong>
          <span>lessons complete</span>
          <div className="cvwd-progress-track"><span style={{ width: `${progressPercent}%` }} /></div>
        </div>
      </header>

      <section className="cvwd-project-bar" aria-label="Project controls">
        <div className="cvwd-project-identity">
          <label htmlFor="cvwd-project-name">Project name</label>
          <input
            id="cvwd-project-name"
            value={project?.name ?? "My First Website"}
            maxLength={80}
            onChange={(event) => {
              const value = event.target.value;
              setProjects((previous) => previous.map((item) => item.id === activeProjectId ? { ...item, name: value.slice(0, 80), updatedAt: Date.now() } : item));
              setSaveStatus("Saving…");
            }}
          />
          <span className={`cvwd-save-status ${saveStatus === "Saved locally" ? "is-saved" : ""}`}>{saveStatus}</span>
        </div>
        <div className="cvwd-project-actions">
          <label className="cvwd-project-switcher"><span>Open project</span><select aria-label="Switch project" value={activeProjectId} onChange={(event) => { setActiveProjectId(event.target.value); setNotice("Project opened. Each lesson keeps its own saved HTML, CSS, and JavaScript."); }}>
            {projects.map((item) => <option key={item.id} value={item.id}>{item.name || "Untitled project"}</option>)}
          </select></label>
          <button type="button" onClick={createNewProject}>New project</button>
          <button type="button" onClick={duplicateProject}>Duplicate</button>
          <button type="button" onClick={() => importInputRef.current?.click()}>Import</button>
          <button type="button" onClick={exportProject}>Export project</button>
          <button type="button" onClick={saveNow}>Save now</button>
          <input ref={importInputRef} className="cvwd-visually-hidden" type="file" accept="application/json,.json" onChange={(event) => { void importProject(event); }} />
        </div>
      </section>

      <div className="cvwd-main-layout">
        <aside className={`cvwd-path-panel ${mobileNavOpen ? "is-open" : ""}`}>
          <div className="cvwd-section-heading"><span>LEARNING PATH</span><button type="button" className="cvwd-mobile-close" onClick={() => setMobileNavOpen(false)} aria-label="Close learning paths">×</button></div>
          <div className="cvwd-path-list">
            {WEB_DEV_LESSONS.map((item, index) => (
              <button key={item.id} type="button" className={`cvwd-path-item ${activeLessonId === item.id ? "is-active" : ""}`} onClick={() => activateLesson(item.id)}>
                <span className="cvwd-path-number">{completed.includes(item.id) ? "✓" : String(index + 1).padStart(2, "0")}</span>
                <span className="cvwd-path-copy"><strong>{item.title}</strong><small>{item.description}</small></span>
                {completed.includes(item.id) && <span className="cvwd-path-complete" aria-label="Completed">✓</span>}
              </button>
            ))}
          </div>
          <div className="cvwd-combined-card">
            <span className="cvwd-section-kicker">BUILD SOMETHING REAL</span>
            <label htmlFor="cvwd-combined-project">Combined project</label>
            <select id="cvwd-combined-project" value={combinedChoice} onChange={(event) => setCombinedChoice(event.target.value)}>
              {WEB_DEV_COMBINED_PROJECTS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <p>{WEB_DEV_COMBINED_PROJECTS.find((item) => item.id === combinedChoice)?.description}</p>
            <button type="button" onClick={loadCombinedProject}>Create project</button>
          </div>
        </aside>

        <main className="cvwd-work-area">
          <div className="cvwd-mobile-path-toggle"><button type="button" onClick={() => setMobileNavOpen(true)}>Learning paths <span>☰</span></button></div>
          <section className="cvwd-lesson-intro">
            <div><span className="cvwd-section-kicker">LESSON {String(WEB_DEV_LESSONS.findIndex((item) => item.id === activeLessonId) + 1).padStart(2, "0")} · {lesson.topics.length} KEY TOPICS</span><h2>{lesson.title}</h2><p>{lesson.description}</p></div>
            <button type="button" className={`cvwd-complete-button ${completed.includes(activeLessonId) ? "is-complete" : ""}`} onClick={markComplete}>{completed.includes(activeLessonId) ? "Completed ✓" : "Mark lesson complete"}</button>
          </section>

          <section className="cvwd-learning-card">
            <div className="cvwd-learning-tabs" role="tablist" aria-label="Lesson explanation">
              <button type="button" role="tab" aria-selected={lessonPanel === "understand"} className={lessonPanel === "understand" ? "is-active" : ""} onClick={() => setLessonPanel("understand")}>Understand</button>
              <button type="button" role="tab" aria-selected={lessonPanel === "experiment"} className={lessonPanel === "experiment" ? "is-active" : ""} onClick={() => setLessonPanel("experiment")}>Experiment</button>
              <button type="button" role="tab" aria-selected={lessonPanel === "deeper"} className={lessonPanel === "deeper" ? "is-active" : ""} onClick={() => setLessonPanel("deeper")}>Go deeper</button>
            </div>
            {lessonPanel === "understand" && <div className="cvwd-learning-content"><p>{lesson.understand}</p><div className="cvwd-topic-chips">{lesson.topics.map((topic) => <span key={topic}>{topic}</span>)}</div></div>}
            {lessonPanel === "experiment" && <div className="cvwd-learning-content"><strong>Try this challenge</strong><p>{lesson.challenge}</p><details><summary>Show a hint</summary><p>{lesson.hint}</p></details><details><summary>What should happen?</summary><p>{lesson.expected}</p></details></div>}
            {lessonPanel === "deeper" && <div className="cvwd-learning-content"><p>{lesson.deeper}</p><p className="cvwd-learning-tip">Change one thing at a time, run the preview, and compare the result with the previous version.</p></div>}
          </section>

          <section className="cvwd-workspace-card">
            <div className="cvwd-workspace-toolbar">
              <div className="cvwd-workspace-toolbar-title"><span className="cvwd-section-kicker">LIVE PLAYGROUND</span><strong>{project?.name ?? "Website project"}</strong></div>
              <div className="cvwd-toolbar-actions">
                <button type="button" onClick={runPreview} title="Update the preview (Ctrl+Enter)">▶ Run preview</button>
                <button type="button" onClick={stopPreview}>Stop preview</button>
                <button type="button" onClick={restoreStarter}>Restore lesson example</button>
                <button type="button" onClick={() => void copyCurrentFile()}>Copy {FILE_LABELS[activeFile]}</button>
                <button type="button" onClick={downloadCurrentFile}>Download {FILE_LABELS[activeFile]}</button>
              </div>
            </div>

            <div className="cvwd-workspace-view-switch" role="group" aria-label="Editor and preview layout">
              {(["split", "editor", "preview"] as WorkspaceView[]).map((view) => <button type="button" key={view} className={workspaceView === view ? "is-active" : ""} onClick={() => setWorkspaceView(view)}>{view === "split" ? "Split view" : view === "editor" ? "Editor" : "Preview"}</button>)}
            </div>

            <div ref={splitContainerRef} className={`cvwd-panels cvwd-view-${workspaceView}`} style={workspaceView === "split" ? { gridTemplateColumns: `minmax(0, ${editorRatio}fr) 12px minmax(0, ${100 - editorRatio}fr)` } : undefined}>
              <section className="cvwd-editor-panel" aria-label="Code editor">
                <div className="cvwd-panel-topline"><div className="cvwd-file-tabs" role="tablist" aria-label="Project files">{(["html", "css", "javascript"] as EditorTab[]).map((file) => <button type="button" role="tab" aria-selected={activeFile === file} key={file} className={activeFile === file ? "is-active" : ""} onClick={() => setActiveFile(file)}>{FILE_LABELS[file]}<span>{file === "html" ? ".html" : file === "css" ? ".css" : ".js"}</span></button>)}</div><span className="cvwd-editor-shortcut">Ctrl + Enter to run</span></div>
                <div className="cvwd-search-bar"><input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Find in current file" aria-label="Find text" /><input value={replaceText} onChange={(event) => setReplaceText(event.target.value)} placeholder="Replace with" aria-label="Replacement text" /><button type="button" onClick={findNext}>Find next</button><button type="button" onClick={replaceAll}>Replace all</button></div>
                <div className="cvwd-editor-stack">
                  {(["html", "css", "javascript"] as EditorTab[]).map((file) => <CodeEditor key={`${activeProjectId}-${activeLessonId}-${file}`} file={file} value={files[file]} active={activeFile === file} onChange={(value) => updateFile(file, value)} onRun={runPreview} onSave={saveNow} registerEditor={registerEditor} />)}
                </div>
                <div className="cvwd-editor-footer"><span>{files[activeFile].length.toLocaleString()} characters</span><span>{files[activeFile].split("\n").length.toLocaleString()} lines</span><span>Tab inserts 2 spaces</span></div>
              </section>

              <div className="cvwd-splitter" role="separator" aria-orientation="vertical" aria-label="Resize editor and preview" onPointerDown={handleSplitPointerDown} onPointerMove={handleSplitPointerMove} onPointerUp={handleSplitPointerUp} onPointerCancel={handleSplitPointerUp}><span /></div>

              <section className="cvwd-preview-panel" aria-label="Live website preview">
                <div className="cvwd-preview-toolbar"><div className="cvwd-preview-label"><span className={`cvwd-status-dot ${previewStatus === "Ready" ? "is-ready" : previewStatus === "Updating" || previewStatus === "Running" ? "is-updating" : "is-error"}`} /><strong>Preview</strong><small>{previewStatus}</small></div><div className="cvwd-viewport-buttons" role="group" aria-label="Preview viewport">{(["desktop", "tablet", "mobile"] as ViewportMode[]).map((mode) => <button type="button" key={mode} className={viewportMode === mode ? "is-active" : ""} onClick={() => setViewportMode(mode)}>{mode === "desktop" ? "Desktop" : mode === "tablet" ? "Tablet" : "Mobile"}</button>)}</div></div>
                <div className="cvwd-preview-stage"><div className={`cvwd-device-frame is-${viewportMode}`} style={{ width: viewportWidth }}><iframe ref={iframeRef} className="cvwd-preview-frame" title={`${lesson.title} rendered website`} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" srcDoc={previewDocument} onLoad={handlePreviewLoad} /></div></div>
                <div className="cvwd-console"><div className="cvwd-console-heading"><strong>Preview console</strong><button type="button" onClick={() => setPreviewMessages([])}>Clear</button></div>{previewMessages.length === 0 ? <p className="cvwd-console-empty">Console output and JavaScript errors will appear here.</p> : <div className="cvwd-console-messages" aria-live="polite">{previewMessages.map((message) => <div className={`cvwd-console-line is-${message.level}`} key={message.id}><span>{message.level.toUpperCase()}</span><code>{message.message}</code></div>)}</div>}</div>
              </section>
            </div>
            <p className="cvwd-security-note">Your page runs in a sandboxed iframe without same-origin access to CodeVisual. Network requests and form submissions are restricted in the preview.</p>
          </section>
          {notice && <div className="cvwd-notice" role="status"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}
        </main>
      </div>
    </div>
  );
}

export const WEB_DEV_LESSON_IDS = ["html", "css", "javascript", "forms", "flexbox", "responsive"] as const;

export type WebDevLessonId = (typeof WEB_DEV_LESSON_IDS)[number];
export type WebDevFileKey = "html" | "css" | "javascript";

export interface WebDevFiles {
  html: string;
  css: string;
  javascript: string;
}

export interface WebDevProjectArchive {
  format: "codevisual-web-studio";
  version: 1;
  name: string;
  activeLesson: WebDevLessonId;
  drafts: Partial<Record<WebDevLessonId, WebDevFiles>>;
}

export const WEB_DEV_MAX_FILE_CHARS = 350_000;
export const WEB_DEV_MAX_PROJECT_CHARS = 1_500_000;
export const WEB_DEV_MAX_IMPORT_CHARS = 3_500_000;

const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "media-src data: blob:",
  "connect-src 'none'",
  "form-action 'none'",
  "frame-src 'none'",
  "child-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
].join("; ");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateWebDevFiles(value: unknown): value is WebDevFiles {
  if (!isRecord(value)) return false;
  const fields: WebDevFileKey[] = ["html", "css", "javascript"];
  if (!fields.every((field) => typeof value[field] === "string")) return false;
  const files = value as unknown as WebDevFiles;
  const lengths = fields.map((field) => files[field].length);
  return lengths.every((length) => length <= WEB_DEV_MAX_FILE_CHARS)
    && lengths.reduce((sum, length) => sum + length, 0) <= WEB_DEV_MAX_PROJECT_CHARS;
}

export function normalizeWebDevProjectName(value: unknown): string {
  if (typeof value !== "string") return "Imported Web Project";
  const name = value
    .split("")
    .map((character) => {
      const code = character.charCodeAt(0);
      return code <= 0x1f || code === 0x7f ? " " : character;
    })
    .join("")
    .trim()
    .slice(0, 80);
  return name || "Imported Web Project";
}

export function serializeWebDevProject(archive: WebDevProjectArchive): string {
  return JSON.stringify(archive, null, 2);
}

export function parseWebDevProject(text: string): WebDevProjectArchive {
  if (typeof text !== "string" || text.length > WEB_DEV_MAX_IMPORT_CHARS) {
    throw new Error("The project file is too large to import safely.");
  }

  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("This is not a valid project JSON file.");
  }

  if (!isRecord(value) || value.format !== "codevisual-web-studio" || value.version !== 1) {
    throw new Error("Unsupported project format or version.");
  }

  const activeLesson = WEB_DEV_LESSON_IDS.includes(value.activeLesson as WebDevLessonId)
    ? value.activeLesson as WebDevLessonId
    : "html";
  if (!isRecord(value.drafts)) throw new Error("The project is missing its lesson files.");

  const drafts: Partial<Record<WebDevLessonId, WebDevFiles>> = {};
  let totalChars = 0;
  for (const lessonId of WEB_DEV_LESSON_IDS) {
    const candidate = value.drafts[lessonId];
    if (candidate === undefined) continue;
    if (!validateWebDevFiles(candidate)) {
      throw new Error(`The ${lessonId} lesson contains invalid or oversized files.`);
    }
    totalChars += candidate.html.length + candidate.css.length + candidate.javascript.length;
    drafts[lessonId] = {
      html: candidate.html,
      css: candidate.css,
      javascript: candidate.javascript,
    };
  }

  if (totalChars > WEB_DEV_MAX_PROJECT_CHARS) {
    throw new Error("The combined lesson drafts exceed the safe project size limit.");
  }

  return {
    format: "codevisual-web-studio",
    version: 1,
    name: normalizeWebDevProjectName(value.name),
    activeLesson,
    drafts,
  };
}

function safelyEmbedRawText(value: string, closingTag: string): string {
  const tagName = closingTag.slice(2, -1);
  const rawTextEnd = new RegExp(`<\\/${tagName}(?=[\\s/>])`, "gi");
  return value.replace(rawTextEnd, (match) => `<\\/${match.slice(2)}`);
}

export function createWebDevPreviewDocument(files: WebDevFiles, token: string): string {
  const safeToken = JSON.stringify(token).replace(/</g, "\\u003c");
  const bootstrap = `
<script>
(() => {
  const token = ${safeToken};
  const send = (type, detail = {}) => {
    try { window.parent.postMessage({ channel: "codevisual-web-preview", token, type, ...detail }, "*"); } catch { /* isolated preview */ }
  };
  const summarize = (value) => {
    if (typeof value === "string") return value.slice(0, 1600);
    try { return JSON.stringify(value).slice(0, 1600); } catch { return String(value).slice(0, 1600); }
  };
  ["log", "info", "warn", "error"].forEach((level) => {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      original(...args);
      send("console", { level, message: args.slice(0, 8).map(summarize).join(" ").slice(0, 2000) });
    };
  });
  window.addEventListener("error", (event) => {
    send("error", { message: String(event.message || "Preview script error").slice(0, 2000), line: Number(event.lineno) || 0, column: Number(event.colno) || 0 });
  }, true);
  window.addEventListener("unhandledrejection", (event) => {
    send("error", { message: "Unhandled promise rejection: " + summarize(event.reason), line: 0, column: 0 });
  });
  document.addEventListener("securitypolicyviolation", (event) => {
    const violation = event as SecurityPolicyViolationEvent;
    const blocked = violation.blockedURI ? " (" + String(violation.blockedURI).slice(0, 240) + ")" : "";
    send("error", { message: "Preview security policy blocked " + String(violation.violatedDirective || "a resource") + blocked + ".", line: 0, column: 0 });
  });
  window.addEventListener("message", (event) => {
    if (event.source === window && event.data === "codevisual-preview-clear-console") send("clear");
  });
  send("ready");
})();
</script>`;

  const style = `<style>${safelyEmbedRawText(files.css, "</style>")}</style>`;
  const headContent = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${CSP}">${bootstrap}${style}`;
  let documentHtml = files.html.trim() || "<main><h1>Your preview is ready</h1><p>Start editing the HTML, CSS, or JavaScript files.</p></main>";

  if (/<html\b/i.test(documentHtml)) {
    if (/<head\b[^>]*>/i.test(documentHtml)) {
      documentHtml = documentHtml.replace(/<head\b[^>]*>/i, (openingTag) => `${openingTag}${headContent}`);
    } else {
      documentHtml = documentHtml.replace(/<html\b[^>]*>/i, (openingTag) => `${openingTag}<head>${headContent}</head>`);
    }
  } else {
    documentHtml = `<!doctype html><html><head>${headContent}</head><body>${documentHtml}</body></html>`;
  }

  const userScript = files.javascript.trim()
    ? `<script>${safelyEmbedRawText(files.javascript, "</script>")}</script>`
    : "";
  const completionScript = `<script>window.parent.postMessage({ channel: "codevisual-web-preview", token: ${safeToken}, type: "execution-complete" }, "*");</script>`;
  const endScripts = `${userScript}${completionScript}`;
  if (/<\/body\s*>/i.test(documentHtml)) {
    documentHtml = documentHtml.replace(/<\/body\s*>/i, `${endScripts}</body>`);
  } else if (/<\/html\s*>/i.test(documentHtml)) {
    documentHtml = documentHtml.replace(/<\/html\s*>/i, `${endScripts}</html>`);
  } else {
    documentHtml += endScripts;
  }

  return documentHtml;
}

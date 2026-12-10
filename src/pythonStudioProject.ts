export type ProjectFile = { path: string; content: string };

export const MAX_PROJECT_FILES = 1000;
export const MAX_PROJECT_CONTENT_BYTES = 4 * 1024 * 1024;
export const MAX_PROJECT_IMPORT_FILE_BYTES = 12 * 1024 * 1024;
export const MAX_PROJECT_EXPORT_FILE_BYTES = 12 * 1024 * 1024;

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

export function isSafeProjectPath(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 240 ||
    value.startsWith("/") ||
    value.includes("\\") ||
    value === ".codevisual-project-manifest.json"
  ) {
    return false;
  }

  for (let index = 0; index < value.length; index += 1) {
    const characterCode = value.charCodeAt(index);
    if (characterCode <= 31 || characterCode === 127) return false;
  }

  return value.split("/").every(
    (part) => part.length > 0 && part !== "." && part !== ".."
  );
}

export function validateProjectFiles(value: unknown): ProjectFile[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_PROJECT_FILES) {
    throw new Error(`A project must contain 1–${MAX_PROJECT_FILES} files.`);
  }

  const files: ProjectFile[] = [];
  const paths = new Set<string>();

  for (const item of value) {
    if (!item || typeof item !== "object") {
      throw new Error("The project contains an invalid file entry.");
    }

    const candidate = item as { path?: unknown; content?: unknown };
    if (!isSafeProjectPath(candidate.path) || typeof candidate.content !== "string") {
      throw new Error("The project contains an invalid path or file content.");
    }

    if (paths.has(candidate.path)) {
      throw new Error("The project contains duplicate file paths.");
    }

    paths.add(candidate.path);
    files.push({ path: candidate.path, content: candidate.content });
  }

  for (const path of paths) {
    const parts = path.split("/");
    for (let index = 1; index < parts.length; index += 1) {
      if (paths.has(parts.slice(0, index).join("/"))) {
        throw new Error("A project file conflicts with a folder path.");
      }
    }
  }

  // Preserve the previous project contract: the combined UTF-8 file contents
  // are capped at 4 MiB. The browser may have a smaller localStorage quota for
  // escaped JSON; that is handled by the save operation and surfaced as a
  // real persistence failure rather than rejecting a project during restore.
  const contentBytes = files.reduce(
    (total, file) => total + utf8ByteLength(file.content),
    0
  );
  if (contentBytes > MAX_PROJECT_CONTENT_BYTES) {
    throw new Error("Project content exceeds the 4 MB import limit.");
  }

  return files;
}

export function serializeStoredProject(value: unknown): string {
  const files = validateProjectFiles(value);
  return JSON.stringify({ version: 1, files });
}

export function serializeProjectDocument(value: unknown): string {
  const files = validateProjectFiles(value);
  const document = JSON.stringify({ format: "codevisual-project", version: 1, files }, null, 2);
  if (utf8ByteLength(document) > MAX_PROJECT_EXPORT_FILE_BYTES) {
    throw new Error("Project export exceeds the 12 MB portable project limit.");
  }
  return document;
}

export function parseProjectDocument(value: unknown): ProjectFile[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("This is not a CODEVISUAL project file.");
  }

  const document = value as { format?: unknown; version?: unknown; files?: unknown };
  if (!Array.isArray(document.files)) {
    throw new Error("This is not a CODEVISUAL project file: the files collection is missing.");
  }

  // Keep compatibility with the original local project snapshot (version 1,
  // without a format field) while refusing unknown formats and future versions.
  if (document.format !== undefined && document.format !== "codevisual-project") {
    throw new Error("This project was created by an unsupported project format.");
  }
  if (document.version !== undefined && document.version !== 1) {
    throw new Error("This project uses an unsupported version. Update CODEVISUAL before importing it.");
  }

  return validateProjectFiles(document.files);
}

export const MAX_TERMINAL_PREVIEW_CHARS = 256 * 1024;

export function getTerminalPreview(output: string): { text: string; omittedChars: number } {
  if (output.length <= MAX_TERMINAL_PREVIEW_CHARS) {
    return { text: output, omittedChars: 0 };
  }

  const text = output.slice(-MAX_TERMINAL_PREVIEW_CHARS);
  return { text, omittedChars: output.length - text.length };
}

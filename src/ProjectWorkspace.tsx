import { memo, useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import { FilePlus2, FolderPlus, Download, Upload, Pencil, Trash2, FileCode2 } from "lucide-react";

export type ProjectFile = { path: string; content: string };
type Props = {
  files: ProjectFile[];
  activePath: string;
  onSelect: (path: string) => void;
  onCreate: (path: string) => void;
  onRename: (oldPath: string, newPath: string) => void;
  onDelete: (path: string) => void;
  onImport: (files: ProjectFile[]) => void;
  children: ReactNode;
};

function safePath(value: string): boolean {
  if (
    value.length === 0 ||
    value.length > 240 ||
    value.startsWith("/") ||
    value.includes("\\") ||
    value === ".codevisual-project-manifest.json"
  ) {
    return false;
  }

  // Check control characters without a control-character regular expression,
  // keeping the project compatible with the repository's ESLint rules.
  for (let index = 0; index < value.length; index += 1) {
    const characterCode = value.charCodeAt(index);
    if (characterCode <= 31 || characterCode === 127) return false;
  }

  return value
    .split("/")
    .every((part) => part.length > 0 && part !== "." && part !== "..");
}

function pathConflicts(path: string, files: ReadonlyArray<{ path: string }>, ignoredPath?: string): boolean {
  return files.some((file) => file.path !== ignoredPath && (
    file.path === path || file.path.startsWith(`${path}/`) || path.startsWith(`${file.path}/`)
  ));
}


type ProjectFileNavigationProps = {
  paths: string[];
  activePath: string;
  fileCount: number;
  onSelect: (path: string) => void;
  onRename: (path: string) => void;
  onDelete: (path: string) => void;
};

const ProjectFileNavigation = memo(function ProjectFileNavigation({
  paths,
  activePath,
  fileCount,
  onSelect,
  onRename,
  onDelete
}: ProjectFileNavigationProps) {
  return (
    <>
      <div className="cv-project-file-list">
        {paths.map((path) => (
          <div className={`cv-project-file-row${path === activePath ? " active" : ""}`} key={path}>
            <button type="button" className="cv-project-file-select" onClick={() => onSelect(path)} title={path}>
              <FileCode2 size={14} /><span>{path}</span>
            </button>
            <button type="button" className="cv-project-file-action" onClick={() => onRename(path)} aria-label={`Rename ${path}`} title="Rename"><Pencil size={12} /></button>
            {fileCount > 1 && <button type="button" className="cv-project-file-action danger" onClick={() => onDelete(path)} aria-label={`Delete ${path}`} title="Delete"><Trash2 size={12} /></button>}
          </div>
        ))}
      </div>
      <nav className="cv-project-tabs" aria-label="Open project files">
        {paths.map((path) => (
          <button type="button" key={path} className={path === activePath ? "active" : ""} onClick={() => onSelect(path)}>{path}</button>
        ))}
      </nav>
    </>
  );
});

export default function ProjectWorkspace({ files, activePath, onSelect, onCreate, onRename, onDelete, onImport, children }: Props) {
  const importRef = useRef<HTMLInputElement>(null);
  const callbackRef = useRef({ onSelect, onRename, onDelete });
  useEffect(() => {
    callbackRef.current = { onSelect, onRename, onDelete };
  }, [onSelect, onRename, onDelete]);

  // File contents change on every editor transaction, but the navigation
  // depends only on paths. Keep its sorted path list stable while code edits.
  const pathKey = files.map((file) => file.path).join("\\0");
  const orderedPaths = useMemo(
    () => pathKey.split("\\0").filter(Boolean).sort((a, b) => a.localeCompare(b)),
    [pathKey]
  );

  const selectPath = useCallback((path: string) => {
    callbackRef.current.onSelect(path);
  }, []);

  const renamePath = useCallback((path: string) => {
    const next = window.prompt("Rename file (you may include folders)", path)?.trim();
    if (!next || next === path) return;
    if (!safePath(next) || pathConflicts(next, orderedPaths.map((item) => ({ path: item })), path)) {
      window.alert("Choose a valid, unique relative file path.");
      return;
    }
    callbackRef.current.onRename(path, next);
  }, [orderedPaths]);

  const deletePath = useCallback((path: string) => {
    if (window.confirm(`Delete ${path}?`)) callbackRef.current.onDelete(path);
  }, []);

  function createFile() {
    const path = window.prompt("New project file path", "utils.py")?.trim();
    if (!path) return;
    if (files.length >= 1000 || !safePath(path) || pathConflicts(path, files)) {
      window.alert("Choose a valid, unique relative file path.");
      return;
    }
    onCreate(path);
  }

  function exportProject() {
    const payload = JSON.stringify({ format: "codevisual-project", version: 1, files }, null, 2);
    const url = URL.createObjectURL(new Blob([payload], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "codevisual-project.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function importProject(file?: File) {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as { files?: unknown }).files)) {
        throw new Error("This is not a CODEVISUAL project file.");
      }
      const imported = (parsed as { files: unknown[] }).files;
      if (imported.length < 1 || imported.length > 1000) throw new Error("A project must contain 1–1000 files.");
      let total = 0;
      const next: ProjectFile[] = imported.map((item) => {
        if (!item || typeof item !== "object") throw new Error("Invalid project file entry.");
        const entry = item as { path?: unknown; content?: unknown };
        if (typeof entry.path !== "string" || !safePath(entry.path) || typeof entry.content !== "string") {
          throw new Error("The project contains an invalid path or file content.");
        }
        total += new Blob([entry.content]).size;
        if (total > 4 * 1024 * 1024) throw new Error("Project import exceeds the 4 MB browser-storage limit.");
        return { path: entry.path, content: entry.content };
      });
      const paths = new Set(next.map((entry) => entry.path));
      if (paths.size !== next.length) throw new Error("The project contains duplicate paths.");
      for (const path of paths) {
        const parts = path.split("/");
        for (let index = 1; index < parts.length; index++) {
          if (paths.has(parts.slice(0, index).join("/"))) throw new Error("A project file conflicts with a folder path.");
        }
      }
      onImport(next);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Could not import this project.");
    } finally {
      if (importRef.current) importRef.current.value = "";
    }
  }

  return (
    <div className="cv-project-workspace">
      <aside className="cv-project-sidebar" aria-label="Project files">
        <div className="cv-project-heading"><span>EXPLORER</span><small>{files.length} FILES</small></div>
        <div className="cv-project-actions">
          <button type="button" onClick={createFile} title="New file" aria-label="New file"><FilePlus2 size={15} /></button>
          <button type="button" onClick={() => { const path = window.prompt("New file path (use folder/name.py)", "examples/new_file.py")?.trim(); if (path && files.length < 1000 && safePath(path) && !pathConflicts(path, files)) onCreate(path); }} title="New file in folder" aria-label="Create file in folder"><FolderPlus size={15} /></button>
          <button type="button" onClick={exportProject} title="Export project" aria-label="Export project"><Download size={15} /></button>
          <button type="button" onClick={() => importRef.current?.click()} title="Import project" aria-label="Import project"><Upload size={15} /></button>
          <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={(event) => void importProject(event.target.files?.[0])} />
        </div>
        <ProjectFileNavigation
          paths={orderedPaths}
          activePath={activePath}
          fileCount={files.length}
          onSelect={selectPath}
          onRename={renamePath}
          onDelete={deletePath}
        />
        <p className="cv-project-note">Project files are saved in this browser. Export a project JSON file for a portable backup.</p>
      </aside>
      <section className="cv-project-editor-area">
        {children}
      </section>
    </div>
  );
}

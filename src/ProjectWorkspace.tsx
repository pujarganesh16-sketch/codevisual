import { memo, useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import { FilePlus2, FolderPlus, Download, Upload, Pencil, Trash2, FileCode2 } from "lucide-react";
import {
  isSafeProjectPath,
  MAX_PROJECT_FILES,
  MAX_PROJECT_IMPORT_FILE_BYTES,
  parseProjectDocument,
  serializeProjectDocument,
  type ProjectFile,
} from "./pythonStudioProject";

export type { ProjectFile } from "./pythonStudioProject";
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
    if (!isSafeProjectPath(next) || pathConflicts(next, orderedPaths.map((item) => ({ path: item })), path)) {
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
    if (files.length >= MAX_PROJECT_FILES || !isSafeProjectPath(path) || pathConflicts(path, files)) {
      window.alert("Choose a valid, unique relative file path.");
      return;
    }
    onCreate(path);
  }

  function exportProject() {
    try {
      const payload = serializeProjectDocument(files);
      const url = URL.createObjectURL(new Blob([payload], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "codevisual-project.json";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      // Some browsers resolve the download after click() returns. Delay URL
      // revocation slightly so the generated file remains available.
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Could not export this project.");
    }
  }

  async function importProject(file?: File) {
    if (!file) return;
    try {
      if (file.size > MAX_PROJECT_IMPORT_FILE_BYTES) {
        throw new Error("Project import file exceeds the 5 MB safety limit.");
      }
      const parsed: unknown = JSON.parse(await file.text());
      // Validate the complete document before changing the active workspace.
      // A malformed or unsupported file therefore cannot replace the project.
      const next = parseProjectDocument(parsed);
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
          <button type="button" onClick={() => { const path = window.prompt("New file path (use folder/name.py)", "examples/new_file.py")?.trim(); if (path && files.length < MAX_PROJECT_FILES && isSafeProjectPath(path) && !pathConflicts(path, files)) onCreate(path); }} title="New file in folder" aria-label="Create file in folder"><FolderPlus size={15} /></button>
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

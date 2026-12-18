import { loadPyodide } from "pyodide";

type Runtime = Awaited<ReturnType<typeof loadPyodide>>;

let runtimePromise: Promise<Runtime> | null = null;
let executionInProgress = false;
let reviewInProgress = false;

let activeInputState: Int32Array | null = null;
let activeInputBytes: Uint8Array | null = null;

let stdoutDecoder: TextDecoder | null = null;
let stderrDecoder: TextDecoder | null = null;

let outputSize = 0;
let traceCount = 0;
let outputLimitNotified = false;

const OUTPUT_BATCH_SIZE = 16 * 1024;
const OUTPUT_FLUSH_INTERVAL = 40;
let pendingOutput = "";
let outputFlushTimer: ReturnType<typeof setTimeout> | null = null;

function flushOutput() {
  if (outputFlushTimer !== null) {
    clearTimeout(outputFlushTimer);
    outputFlushTimer = null;
  }

  if (!pendingOutput) return;

  const batch = pendingOutput;
  pendingOutput = "";
  self.postMessage({ type: "output", value: batch });
}

const MAX_OUTPUT = 1024 * 1024;
const MAX_TRACES = 5000;
const MAX_TRACE_EVENTS = 5000;
const MAX_CODE_SIZE = 500 * 1024;

function sendOutput(value: string) {
  if (outputSize >= MAX_OUTPUT) {
    if (!outputLimitNotified) {
      outputLimitNotified = true;
      pendingOutput += "\r\n[CODEVISUAL] Output limit reached (1 MB). Further output was suppressed.\r\n";
      flushOutput();
    }
    return;
  }

  const remaining = MAX_OUTPUT - outputSize;
  const chunk = value.slice(0, remaining);

  outputSize += chunk.length;
  if (chunk) pendingOutput += chunk;

  if (value.length > remaining && !outputLimitNotified) {
    outputLimitNotified = true;
    pendingOutput += "\r\n[CODEVISUAL] Output limit reached (1 MB). Further output was suppressed.\r\n";
    flushOutput();
    return;
  }

  if (pendingOutput.length >= OUTPUT_BATCH_SIZE) {
    flushOutput();
  } else if (pendingOutput && outputFlushTimer === null) {
    outputFlushTimer = setTimeout(flushOutput, OUTPUT_FLUSH_INTERVAL);
  }
}
function flushOutputDecoders() {
  if (stdoutDecoder) {
    const remaining = stdoutDecoder.decode();
    if (remaining) sendOutput(remaining);
  }

  if (stderrDecoder) {
    const remaining = stderrDecoder.decode();
    if (remaining) sendOutput(remaining);
  }
}

async function getRuntime(): Promise<Runtime> {
  if (!runtimePromise) {
    runtimePromise = loadPyodide({
      indexURL: `${self.location.origin}${import.meta.env.BASE_URL}pyodide/`
    }).catch((error: unknown) => {
      // Allow a later execution to retry after a failed initialization.
      runtimePromise = null;
      throw error;
    });
  }

  return runtimePromise;
}

const TRACE_BATCH_SIZE = 32;
let pendingTraceBatch: unknown[] = [];

function flushTraceBatch() {
  if (pendingTraceBatch.length === 0) return;

  const batch = pendingTraceBatch;
  pendingTraceBatch = [];

  self.postMessage({
    type: "trace-batch",
    value: batch
  });
}

function sendTrace(jsonText: string) {
  if (traceCount >= MAX_TRACE_EVENTS) {
    if (traceCount === MAX_TRACE_EVENTS) {
      traceCount++;
      self.postMessage({
        type: "status",
        value: "Trace event limit reached. Additional snapshots were suppressed."
      });
    }
    return;
  }

  try {
    const payload = JSON.parse(jsonText);
    traceCount++;
    pendingTraceBatch.push(payload);

    if (pendingTraceBatch.length >= TRACE_BATCH_SIZE) {
      flushTraceBatch();
    }
  } catch {
    self.postMessage({
      type: "error",
      value: "A Python trace event could not be decoded."
    });
  }
}
// CODEVISUAL_STAGE7_PACKAGE_LOADER
// Load supported Pyodide packages only when the user's code imports them.
const PYTHON_PACKAGE_MAP: Record<string, string> = {
  numpy: "numpy",
  pandas: "pandas",
  matplotlib: "matplotlib",
  scipy: "scipy",
  sklearn: "scikit-learn",
  sympy: "sympy",
  networkx: "networkx",
  PIL: "pillow",
  statsmodels: "statsmodels",
  regex: "regex",
  lxml: "lxml",
  bs4: "beautifulsoup4"
};

function detectPythonPackages(code: string): string[] {
  const requested = new Set<string>();

  for (const line of code.split(/\r?\n/)) {
    const fromMatch = line.match(
      /^\s*from\s+([A-Za-z_][A-Za-z0-9_]*)\s+import\b/
    );

    if (fromMatch) {
      const packageName = PYTHON_PACKAGE_MAP[fromMatch[1]];
      if (packageName) requested.add(packageName);
      continue;
    }

    const importMatch = line.match(
      /^\s*import\s+(.+?)\s*(?:#.*)?$/
    );

    if (!importMatch) continue;

    for (const part of importMatch[1].split(",")) {
      const moduleMatch = part.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)/);
      if (!moduleMatch) continue;

      const packageName = PYTHON_PACKAGE_MAP[moduleMatch[1]];
      if (packageName) requested.add(packageName);
    }
  }

  return [...requested];
}

async function loadRequestedPythonPackages(
  pyodide: Runtime,
  code: string
): Promise<void> {
  const packages = detectPythonPackages(code);

  if (packages.length === 0) return;

  self.postMessage({
    type: "status",
    value: `Loading Python packages: ${packages.join(", ")}...`
  });

  try {
    await pyodide.loadPackage(packages);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);

    throw new Error(
      `[CODEVISUAL] Could not load requested Python package(s): ${packages.join(", ")}. ` +
      `Check your internet connection and confirm these packages are supported by the deployed Pyodide version. ` +
      `Details: ${detail}`,
      { cause: error }
    );
  }
}

// CODEVISUAL STAGE 6: RELIABLE INDEXEDDB PYTHON WORKSPACE

const WORKSPACE_DATABASE = "codevisual-python-workspace";
const WORKSPACE_STORE = "snapshots";
const WORKSPACE_RECORD = "main";
const MAX_WORKSPACE_BYTES = 20 * 1024 * 1024;
const MAX_WORKSPACE_FILES = 5000;
const MAX_WORKSPACE_DIRECTORIES = 5000;
const MAX_WORKSPACE_SERIALIZED_CHARS =
  Math.ceil(MAX_WORKSPACE_BYTES * 4 / 3) + 1024 * 1024;
const WORKSPACE_STORAGE_RETRIES = 3;

type WorkspaceSnapshot = {
  directories: string[];
  files: Array<{
    path: string;
    data: string;
  }>;
};

let workspaceDatabasePromise: Promise<IDBDatabase> | null = null;

function invalidateWorkspaceDatabase() {
  const current = workspaceDatabasePromise;
  workspaceDatabasePromise = null;

  if (current) {
    void current.then(database => database.close()).catch(() => undefined);
  }
}

function openWorkspaceDatabase(): Promise<IDBDatabase> {
  if (workspaceDatabasePromise) {
    return workspaceDatabasePromise;
  }

  const openingPromise: Promise<IDBDatabase> =
    new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this browser worker."));
      return;
    }

    let settled = false;
    const request = indexedDB.open(WORKSPACE_DATABASE, 1);

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(WORKSPACE_STORE)) {
        database.createObjectStore(WORKSPACE_STORE, {
          keyPath: "id"
        });
      }
    };

    request.onsuccess = () => {
      const database = request.result;

      if (settled) {
        database.close();
        return;
      }

      settled = true;
      database.onversionchange = () => {
        database.close();
        workspaceDatabasePromise = null;
      };

      resolve(database);
    };

    request.onerror = () => {
      if (settled) return;
      settled = true;
      reject(
        request.error ||
        new Error("Could not open the Python workspace database.")
      );
    };

    request.onblocked = () => {
      if (settled) return;
      settled = true;
      reject(
        new Error("Python workspace database upgrade is blocked by another open tab.")
      );
    };
    }).catch((error: unknown) => {
      workspaceDatabasePromise = null;
      throw error;
    });

  workspaceDatabasePromise = openingPromise;
  return openingPromise;
}

function isRetryableWorkspaceError(error: unknown): boolean {
  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name?: unknown }).name)
      : "";

  return [
    "AbortError",
    "UnknownError",
    "TimeoutError",
    "InvalidStateError",
    "TransactionInactiveError",
    "NetworkError"
  ].includes(name);
}

async function retryWorkspaceOperation<T>(
  operation: () => Promise<T>
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt < WORKSPACE_STORAGE_RETRIES; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      if (
        !isRetryableWorkspaceError(error) ||
        attempt === WORKSPACE_STORAGE_RETRIES - 1
      ) {
        throw error;
      }

      invalidateWorkspaceDatabase();
      await new Promise<void>(resolve => {
        setTimeout(resolve, 150 * (attempt + 1));
      });
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Python workspace storage failed after retrying.");
}

function loadWorkspaceSnapshot(
  database: IDBDatabase
): Promise<WorkspaceSnapshot | null> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(WORKSPACE_STORE, "readonly");
    const request = transaction.objectStore(WORKSPACE_STORE).getAll();

    request.onsuccess = () => {
      const records = request.result as Array<Record<string, unknown>>;
      const manifest = records.find(record => record.id === WORKSPACE_RECORD);

      if (!manifest) {
        resolve(null);
        return;
      }

      // Read the original Stage 5 single-record format without losing existing data.
      if (Array.isArray(manifest.files)) {
        resolve({
          directories: manifest.directories as string[],
          files: manifest.files as WorkspaceSnapshot["files"]
        });
        return;
      }

      if (
        manifest.schemaVersion !== 3 ||
        typeof manifest.snapshotId !== "string" ||
        !Array.isArray(manifest.directories) ||
        !Number.isInteger(manifest.fileCount)
      ) {
        reject(new Error("The saved workspace manifest is invalid."));
        return;
      }

      const fileRecords = records.filter(
        record =>
          record.id !== WORKSPACE_RECORD &&
          record.snapshotId === manifest.snapshotId
      );

      if (fileRecords.length !== manifest.fileCount) {
        reject(new Error("The saved workspace snapshot is incomplete."));
        return;
      }

      resolve({
        directories: manifest.directories as string[],
        files: fileRecords.map(record => ({
          path: record.path as string,
          data: record.data as string
        }))
      });
    };

    request.onerror = () => {
      reject(
        request.error ||
        new Error("Could not read the saved Python workspace.")
      );
    };

    transaction.onabort = () => {
      reject(
        transaction.error ||
        new Error("Reading the Python workspace was aborted.")
      );
    };
  });
}

function saveWorkspaceSnapshot(
  database: IDBDatabase,
  snapshot: WorkspaceSnapshot
): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(WORKSPACE_STORE, "readwrite");
    const store = transaction.objectStore(WORKSPACE_STORE);
    const existingRequest = store.getAll();
    const snapshotId = typeof self.crypto.randomUUID === "function"
      ? self.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    existingRequest.onsuccess = () => {
      const existingRecords = existingRequest.result as Array<Record<string, unknown>>;

      // Each file is stored as its own IndexedDB record. The manifest is the
      // commit point; all puts/deletes remain inside one atomic transaction.
      snapshot.files.forEach((file, index) => {
        store.put({
          id: `file:${snapshotId}:${index}`,
          snapshotId,
          path: file.path,
          data: file.data
        });
      });

      store.put({
        id: WORKSPACE_RECORD,
        schemaVersion: 3,
        snapshotId,
        directories: snapshot.directories,
        fileCount: snapshot.files.length,
        savedAt: Date.now()
      });

      for (const record of existingRecords) {
        if (
          record.id !== WORKSPACE_RECORD &&
          typeof record.snapshotId === "string" &&
          record.snapshotId !== snapshotId &&
          typeof record.id === "string"
        ) {
          store.delete(record.id);
        }
      }
    };

    existingRequest.onerror = () => {
      reject(
        existingRequest.error ||
        new Error("Could not inspect the previous Python workspace snapshot.")
      );
    };

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => {
      reject(
        transaction.error ||
        new Error("Could not save the Python workspace.")
      );
    };
    transaction.onabort = () => {
      reject(
        transaction.error ||
        new Error("Python workspace save was aborted. The previous snapshot remains intact.")
      );
    };
  });
}

function isSafeWorkspacePath(path: string): boolean {
  if (
    typeof path !== "string" ||
    path.length === 0 ||
    path.startsWith("/") ||
    path.includes("\\") ||
    path.includes("\0")
  ) {
    return false;
  }

  return path.split("/").every(
    part => part.length > 0 && part !== "." && part !== ".."
  );
}

function validateWorkspaceSnapshot(
  value: unknown
): asserts value is WorkspaceSnapshot {
  if (!value || typeof value !== "object") {
    throw new Error("The saved workspace has an invalid structure.");
  }

  const snapshot = value as Partial<WorkspaceSnapshot>;

  if (
    !Array.isArray(snapshot.directories) ||
    !Array.isArray(snapshot.files) ||
    snapshot.directories.length > MAX_WORKSPACE_DIRECTORIES ||
    snapshot.files.length > MAX_WORKSPACE_FILES
  ) {
    throw new Error("The saved workspace exceeds its file or directory limits.");
  }

  const directories = new Set<string>();
  const files = new Set<string>();
  let totalBytes = 0;
  let totalEncodedChars = 0;

  for (const directory of snapshot.directories) {
    if (!isSafeWorkspacePath(directory) || directories.has(directory)) {
      throw new Error("The saved workspace contains an unsafe or duplicate directory path.");
    }
    directories.add(directory);
  }

  const base64Pattern = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

  for (const file of snapshot.files) {
    if (
      !file ||
      !isSafeWorkspacePath(file.path) ||
      typeof file.data !== "string" ||
      !base64Pattern.test(file.data) ||
      files.has(file.path)
    ) {
      throw new Error("The saved workspace contains an invalid or duplicate file.");
    }

    files.add(file.path);
    totalEncodedChars += file.data.length;

    const padding = file.data.endsWith("==") ? 2 : file.data.endsWith("=") ? 1 : 0;
    totalBytes += file.data.length === 0
      ? 0
      : (file.data.length / 4) * 3 - padding;

    if (
      totalBytes > MAX_WORKSPACE_BYTES ||
      totalEncodedChars > MAX_WORKSPACE_SERIALIZED_CHARS
    ) {
      throw new Error("The saved workspace exceeds the 20 MB persistence limit.");
    }
  }

  for (const filePath of files) {
    const parts = filePath.split("/");

    for (let index = 1; index < parts.length; index++) {
      const parentPath = parts.slice(0, index).join("/");
      if (files.has(parentPath)) {
        throw new Error("The saved workspace contains a file-directory path conflict.");
      }
    }

    if (directories.has(filePath)) {
      throw new Error("The saved workspace contains a file-directory path conflict.");
    }
  }
}

async function assertWorkspaceStorageCapacity(
  serializedChars: number
): Promise<void> {
  try {
    const storage = (self.navigator as unknown as {
      storage?: {
        estimate: () => Promise<{ usage?: number; quota?: number }>;
      };
    }).storage;

    if (!storage?.estimate) return;

    const estimate = await storage.estimate();

    if (
      typeof estimate.quota !== "number" ||
      typeof estimate.usage !== "number" ||
      !Number.isFinite(estimate.quota) ||
      !Number.isFinite(estimate.usage)
    ) {
      return;
    }

    const available = Math.max(0, estimate.quota - estimate.usage);
    const required = Math.ceil(serializedChars * 1.25) + 512 * 1024;

    if (available < required) {
      throw new Error(
        "There may not be enough browser storage for this workspace. " +
        "The previous saved workspace was preserved. Free browser storage and try again."
      );
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes("previous saved workspace")) {
      throw error;
    }
    // Storage estimates are advisory and may be unavailable in some browsers.
  }
}

async function prepareWorkspace(pyodide: Runtime): Promise<boolean> {
  try {
    const snapshot = await retryWorkspaceOperation(async () => {
      const database = await openWorkspaceDatabase();
      return await loadWorkspaceSnapshot(database);
    });

    const safeSnapshot: WorkspaceSnapshot = snapshot || {
      directories: [],
      files: []
    };

    validateWorkspaceSnapshot(safeSnapshot);

    pyodide.globals.set(
      "__cv_workspace_snapshot_json",
      JSON.stringify(safeSnapshot)
    );

    await pyodide.runPythonAsync(`
import os
import json
import base64
import shutil

__cv_workspace_parent = "/home/pyodide"
__cv_workspace_root = os.path.join(__cv_workspace_parent, "workspace")
__cv_workspace_stage = os.path.join(__cv_workspace_parent, ".codevisual-workspace-staging")
__cv_workspace_backup = os.path.join(__cv_workspace_parent, ".codevisual-workspace-backup")
os.chdir(__cv_workspace_parent)
__cv_snapshot = json.loads(__cv_workspace_snapshot_json)

def __cv_remove_path(path):
    if os.path.islink(path) or os.path.isfile(path):
        os.remove(path)
    elif os.path.isdir(path):
        shutil.rmtree(path)

# Recover a previous interrupted directory swap before restoring a new snapshot.
if os.path.exists(__cv_workspace_backup) and not os.path.exists(__cv_workspace_root):
    os.replace(__cv_workspace_backup, __cv_workspace_root)
elif os.path.exists(__cv_workspace_backup):
    __cv_remove_path(__cv_workspace_backup)

if os.path.exists(__cv_workspace_stage):
    __cv_remove_path(__cv_workspace_stage)
os.makedirs(__cv_workspace_stage, exist_ok=True)

try:
    for __cv_directory in sorted(__cv_snapshot["directories"]):
        __cv_target = os.path.join(
            __cv_workspace_stage,
            *__cv_directory.split("/")
        )
        os.makedirs(__cv_target, exist_ok=True)

    for __cv_file in __cv_snapshot["files"]:
        __cv_target = os.path.join(
            __cv_workspace_stage,
            *__cv_file["path"].split("/")
        )
        os.makedirs(os.path.dirname(__cv_target), exist_ok=True)

        with open(__cv_target, "wb") as __cv_handle:
            __cv_handle.write(
                base64.b64decode(__cv_file["data"], validate=True)
            )

    if os.path.exists(__cv_workspace_root):
        os.replace(__cv_workspace_root, __cv_workspace_backup)

    try:
        os.replace(__cv_workspace_stage, __cv_workspace_root)
    except BaseException:
        if (
            os.path.exists(__cv_workspace_backup) and
            not os.path.exists(__cv_workspace_root)
        ):
            os.replace(__cv_workspace_backup, __cv_workspace_root)
        raise

    if os.path.exists(__cv_workspace_backup):
        __cv_remove_path(__cv_workspace_backup)
except BaseException:
    if os.path.exists(__cv_workspace_stage):
        __cv_remove_path(__cv_workspace_stage)
    if (
        os.path.exists(__cv_workspace_backup) and
        not os.path.exists(__cv_workspace_root)
    ):
        os.replace(__cv_workspace_backup, __cv_workspace_root)
    raise

os.chdir(__cv_workspace_root)
`);

    self.postMessage({
      type: "status",
      value: "Python workspace restored successfully."
    });

    return true;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);

    self.postMessage({
      type: "workspace-warning",
      value:
        "Persistent storage is temporarily unavailable. Existing saved data was protected; " +
        "this run will use the current in-memory workspace and changes may not survive a reload. " +
        detail
    });

    // Do not clear the current in-memory workspace when storage is unavailable.
    try {
      await pyodide.runPythonAsync(`
import os
__cv_workspace_root = "/home/pyodide/workspace"
os.makedirs(__cv_workspace_root, exist_ok=True)
os.chdir(__cv_workspace_root)
`);
    } catch (fallbackError) {
      self.postMessage({
        type: "workspace-warning",
        value:
          "Could not initialize the temporary Python workspace: " +
          (fallbackError instanceof Error ? fallbackError.message : String(fallbackError))
      });
    }

    return false;
  }
}

async function persistWorkspace(pyodide: Runtime): Promise<void> {
  const snapshotJson = String(
    await pyodide.runPythonAsync(`
import os
import json
import base64

__cv_workspace_root = "/home/pyodide/workspace"
__cv_directories = []
__cv_files = []
__cv_total_bytes = 0

for __cv_current, __cv_dirs, __cv_names in os.walk(
    __cv_workspace_root,
    followlinks=False
):
    __cv_dirs[:] = [
        __cv_name
        for __cv_name in __cv_dirs
        if not os.path.islink(os.path.join(__cv_current, __cv_name))
    ]

    for __cv_name in __cv_dirs:
        __cv_full = os.path.join(__cv_current, __cv_name)
        __cv_relative = os.path.relpath(
            __cv_full,
            __cv_workspace_root
        ).replace(os.sep, "/")
        __cv_directories.append(__cv_relative)

        if len(__cv_directories) > ${MAX_WORKSPACE_DIRECTORIES}:
            raise RuntimeError(
                "Python workspace exceeds the 5000-directory persistence limit. "
                "The previous saved workspace was preserved."
            )

    for __cv_name in __cv_names:
        __cv_full = os.path.join(__cv_current, __cv_name)

        if os.path.islink(__cv_full):
            continue

        __cv_relative = os.path.relpath(
            __cv_full,
            __cv_workspace_root
        ).replace(os.sep, "/")
        __cv_size = os.path.getsize(__cv_full)
        __cv_total_bytes += __cv_size

        if __cv_total_bytes > ${MAX_WORKSPACE_BYTES}:
            raise RuntimeError(
                "Python workspace exceeds the 20 MB persistence limit. "
                "The previous saved workspace was preserved."
            )

        if len(__cv_files) >= ${MAX_WORKSPACE_FILES}:
            raise RuntimeError(
                "Python workspace exceeds the 5000-file persistence limit. "
                "The previous saved workspace was preserved."
            )

        with open(__cv_full, "rb") as __cv_handle:
            __cv_content = __cv_handle.read()

        __cv_files.append({
            "path": __cv_relative,
            "data": base64.b64encode(__cv_content).decode("ascii")
        })

json.dumps(
    {
        "directories": __cv_directories,
        "files": __cv_files
    },
    separators=(",", ":")
)
`)
  );

  if (snapshotJson.length > MAX_WORKSPACE_SERIALIZED_CHARS) {
    throw new Error(
      "The serialized Python workspace exceeds the safe browser-storage limit. " +
      "The previous saved workspace was preserved."
    );
  }

  const snapshot = JSON.parse(snapshotJson) as unknown;
  validateWorkspaceSnapshot(snapshot);
  await assertWorkspaceStorageCapacity(snapshotJson.length);

  await retryWorkspaceOperation(async () => {
    const database = await openWorkspaceDatabase();
    await saveWorkspaceSnapshot(database, snapshot);
  });
}

// END CODEVISUAL STAGE 6 WORKSPACE

const MAX_PROJECT_FILES = 1000;
const MAX_PROJECT_BYTES = 10 * 1024 * 1024;

async function syncProjectFiles(pyodide: Runtime, files: Array<{ path: string; content: string }>, entryFile: string): Promise<void> {
  if (!Array.isArray(files) || files.length < 1 || files.length > MAX_PROJECT_FILES) {
    throw new Error("The project must contain between 1 and 1000 files.");
  }
  const seen = new Set<string>();
  let totalBytes = 0;
  for (const file of files) {
    if (
      !file ||
      typeof file.path !== "string" ||
      typeof file.content !== "string" ||
      !isSafeWorkspacePath(file.path) ||
      file.path === ".codevisual-project-manifest.json"
    ) {
      throw new Error("The project contains an invalid file path or content.");
    }
    if (seen.has(file.path)) throw new Error("The project contains duplicate file paths.");
    seen.add(file.path);
    totalBytes += new TextEncoder().encode(file.content).byteLength;
    if (totalBytes > MAX_PROJECT_BYTES) throw new Error("The project exceeds the 10 MB import limit.");
  }
  if (!seen.has(entryFile)) throw new Error("The selected entry file is missing from the project.");
  for (const path of seen) {
    const parts = path.split("/");
    for (let index = 1; index < parts.length; index++) {
      if (seen.has(parts.slice(0, index).join("/"))) {
        throw new Error("A project file conflicts with a folder path.");
      }
    }
  }
  const payload = JSON.stringify({ files, entryFile });
  pyodide.globals.set("__cv_project_payload", payload);
  try {
    await pyodide.runPythonAsync(`
import os, json
__cv_project = json.loads(__cv_project_payload)
__cv_root = os.path.realpath("/home/pyodide/workspace")
os.makedirs(__cv_root, exist_ok=True)
__cv_manifest_path = os.path.join(__cv_root, ".codevisual-project-manifest.json")
__cv_current_paths = {item["path"] for item in __cv_project["files"]}
try:
    with open(__cv_manifest_path, "r", encoding="utf-8") as __cv_manifest_handle:
        __cv_previous_paths = json.load(__cv_manifest_handle)
except (OSError, ValueError, TypeError):
    __cv_previous_paths = []
for __cv_old_path in __cv_previous_paths:
    if isinstance(__cv_old_path, str) and __cv_old_path not in __cv_current_paths:
        __cv_old_target = os.path.realpath(os.path.join(__cv_root, *__cv_old_path.split("/")))
        if os.path.commonpath([__cv_root, __cv_old_target]) == __cv_root and os.path.isfile(__cv_old_target):
            os.remove(__cv_old_target)
for __cv_item in __cv_project["files"]:
    __cv_path = __cv_item["path"]
    __cv_target = os.path.realpath(os.path.join(__cv_root, *__cv_path.split("/")))
    if os.path.commonpath([__cv_root, __cv_target]) != __cv_root:
        raise RuntimeError("Project file path escaped the workspace.")
    os.makedirs(os.path.dirname(__cv_target), exist_ok=True)
    with open(__cv_target, "w", encoding="utf-8", newline="") as __cv_handle:
        __cv_handle.write(__cv_item["content"])
__cv_entry = os.path.realpath(os.path.join(__cv_root, *__cv_project["entryFile"].split("/")))
if os.path.commonpath([__cv_root, __cv_entry]) != __cv_root:
    raise RuntimeError("Entry file path escaped the workspace.")
with open(__cv_manifest_path, "w", encoding="utf-8") as __cv_manifest_handle:
    json.dump(sorted(__cv_current_paths), __cv_manifest_handle)
os.chdir(__cv_root)
import sys
if __cv_root not in sys.path:
    sys.path.insert(0, __cv_root)
`);
  } finally {
    pyodide.globals.delete("__cv_project_payload");
  }
}

const PYTHON_REVIEW_SCRIPT = String.raw`

import ast
import builtins
import io
import json
import re
import tokenize

__cv_review_source = str(__cv_review_source)
__cv_review_filename = str(__cv_review_filename or "main.py")
__cv_review_lines = __cv_review_source.splitlines()
__cv_review_findings = []
__cv_review_seen = set()
__cv_review_notes = []
__cv_review_autofixes = []

def __cv_review_add(title, severity, source_kind, line, column, what, why, fix, corrected_example=None, auto_fixed=False):
    safe_line = line if isinstance(line, int) and line > 0 else None
    safe_column = column if isinstance(column, int) and column > 0 else None
    snippet = ""
    if safe_line is not None and safe_line <= len(__cv_review_lines):
        snippet = __cv_review_lines[safe_line - 1]
    identity = (title, severity, source_kind, safe_line, safe_column)
    if identity in __cv_review_seen:
        return
    __cv_review_seen.add(identity)
    __cv_review_findings.append({
        "id": "{}:{}:{}:{}".format(source_kind, safe_line or "unknown", safe_column or "unknown", len(__cv_review_findings)),
        "title": title,
        "severity": severity,
        "source": source_kind,
        "line": safe_line,
        "column": safe_column,
        "snippet": snippet,
        "what": what,
        "why": why,
        "fix": fix,
        "correctedExample": corrected_example,
        "autoFixed": bool(auto_fixed)
    })

def __cv_review_python_column(line_number, byte_offset):
    if not isinstance(line_number, int) or not isinstance(byte_offset, int) or byte_offset < 0:
        return None
    if line_number < 1 or line_number > len(__cv_review_lines):
        return None
    raw_line = __cv_review_lines[line_number - 1]
    prefix_bytes = raw_line.encode("utf-8")[:byte_offset]
    try:
        prefix = prefix_bytes.decode("utf-8")
    except UnicodeDecodeError:
        prefix = prefix_bytes.decode("utf-8", errors="ignore")
    return len(prefix) + 1

def __cv_review_try_safe_colon_fix(error, source):
    if "expected ':'" not in str(getattr(error, "msg", "")).lower():
        return None
    line_number = getattr(error, "lineno", None)
    if not isinstance(line_number, int) or line_number < 1:
        return None
    lines = source.splitlines()
    if line_number > len(lines):
        return None
    raw = lines[line_number - 1]
    header = re.match(r"^(\s*)(async\s+def|def|class|if|elif|else|for|while|try|except|finally|with|match|case)\b", raw)
    if not header:
        return None
    comment_column = None
    try:
        for token in tokenize.generate_tokens(io.StringIO(raw + "\n").readline):
            if token.type == tokenize.COMMENT:
                comment_column = token.start[1]
                break
    except (tokenize.TokenError, IndentationError, SyntaxError):
        comment_column = None
    code_end = comment_column if comment_column is not None else len(raw)
    code_part = raw[:code_end].rstrip()
    if not code_part or code_part.endswith(":"):
        return None
    candidate_line = code_part + ":" + raw[code_end:]
    lines[line_number - 1] = candidate_line
    candidate = "\n".join(lines)
    try:
        tree = ast.parse(candidate, filename=__cv_review_filename)
        compile(tree, __cv_review_filename, "exec")
    except (SyntaxError, ValueError, TypeError):
        return None
    return candidate

def __cv_review_has_break(node):
    for child in ast.iter_child_nodes(node):
        if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda, ast.ClassDef)):
            continue
        if isinstance(child, ast.Break):
            return True
        if __cv_review_has_break(child):
            return True
    return False

def __cv_review_walk_loops(node, depth=0):
    loop_types = (ast.For, ast.AsyncFor, ast.While)
    for child in ast.iter_child_nodes(node):
        if isinstance(child, loop_types):
            next_depth = depth + 1
            if next_depth >= 3:
                __cv_review_add(
                    "Deeply nested loops",
                    "warning",
                    "performance",
                    getattr(child, "lineno", None),
                    __cv_review_python_column(getattr(child, "lineno", None), getattr(child, "col_offset", None)),
                    "This loop is nested inside at least two other loops.",
                    "Nested loops can multiply the amount of work as the input grows. Three loops over n items can approach n³ operations.",
                    "Check whether one loop can be replaced by a dictionary/set lookup, precomputed value, or a clearer algorithm. Keep the simpler version when input sizes are small.",
                )
            if isinstance(child, ast.While):
                test = child.test
                is_always_true = isinstance(test, ast.Constant) and test.value is True
                if is_always_true and not __cv_review_has_break(child):
                    __cv_review_add(
                        "Potential loop that never ends",
                        "warning",
                        "static",
                        getattr(child, "lineno", None),
                        __cv_review_python_column(getattr(child, "lineno", None), getattr(child, "col_offset", None)),
                        "The condition is always True and no break statement was found in this loop body.",
                        "This loop may continue indefinitely unless it is stopped externally or the condition is changed.",
                        "Add a clear exit condition or a break statement that is reached when the task is complete.",
                    )
            __cv_review_walk_loops(child, next_depth)
        else:
            __cv_review_walk_loops(child, depth)

def __cv_review_name_bindings(tree):
    bound = set(dir(builtins))
    bound.update({"__name__", "__file__", "__package__", "__doc__", "__builtins__"})
    wildcard_import = False
    dynamic_namespace = False

    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Store):
            bound.add(node.id)
        elif isinstance(node, ast.arg):
            bound.add(node.arg)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            bound.add(node.name)
        elif isinstance(node, ast.Import):
            for alias in node.names:
                bound.add(alias.asname or alias.name.split(".")[0])
        elif isinstance(node, ast.ImportFrom):
            for alias in node.names:
                if alias.name == "*":
                    wildcard_import = True
                else:
                    bound.add(alias.asname or alias.name)
        elif isinstance(node, (ast.Global, ast.Nonlocal)):
            bound.update(node.names)
        elif isinstance(node, ast.ExceptHandler) and node.name:
            bound.add(node.name)
        elif isinstance(node, (ast.MatchAs, ast.MatchStar)) and node.name:
            bound.add(node.name)
        elif isinstance(node, ast.MatchMapping) and node.rest:
            bound.add(node.rest)
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
            if node.func.id in ("exec", "eval", "globals", "locals"):
                dynamic_namespace = True
    return bound, wildcard_import, dynamic_namespace

__cv_review_list_lengths = {}
__cv_review_dict_keys = {}

def __cv_review_collect_static(tree, source):
    bound, wildcard_import, dynamic_namespace = __cv_review_name_bindings(tree)
    reported_unknown = set()

    if not wildcard_import and not dynamic_namespace:
        for node in ast.walk(tree):
            if not isinstance(node, ast.Name) or not isinstance(node.ctx, ast.Load):
                continue
            if node.id in bound or node.id in reported_unknown:
                continue
            reported_unknown.add(node.id)
            __cv_review_add(
                "Potential undefined name: {}".format(node.id),
                "error",
                "static",
                getattr(node, "lineno", None),
                __cv_review_python_column(getattr(node, "lineno", None), getattr(node, "col_offset", None)),
                "The name {!r} is used but is not defined or imported anywhere in this file.".format(node.id),
                "Python raises NameError when it reaches a name that is not available in the current scope. This check is conservative and cannot see names created dynamically by external code.",
                "Check the spelling and define the variable/function before using it, or import the module or name that provides it.",
            )

    for node in ast.walk(tree):
        if isinstance(node, ast.ExceptHandler):
            if node.type is None or (isinstance(node.type, ast.Name) and node.type.id == "BaseException"):
                __cv_review_add(
                    "Exception handler is too broad",
                    "warning",
                    "quality",
                    getattr(node, "lineno", None),
                    __cv_review_python_column(getattr(node, "lineno", None), getattr(node, "col_offset", None)),
                    "This handler catches every exception (or BaseException), including conditions that are usually better allowed to propagate.",
                    "A broad handler can hide programming errors and make failures difficult to diagnose.",
                    "Catch the specific exception types the code can recover from, such as ValueError or OSError.",
                )

        if isinstance(node, ast.ImportFrom):
            if any(alias.name == "*" for alias in node.names):
                __cv_review_add(
                    "Wildcard import",
                    "warning",
                    "quality",
                    getattr(node, "lineno", None),
                    __cv_review_python_column(getattr(node, "lineno", None), getattr(node, "col_offset", None)),
                    "This import brings an unspecified set of names into the current namespace.",
                    "Wildcard imports can overwrite existing names and make it harder to see where a name came from.",
                    "Import only the names this file uses, for example: from module_name import useful_name.",
                )

        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in ("eval", "exec"):
            __cv_review_add(
                "Dynamic code execution",
                "warning",
                "static",
                getattr(node, "lineno", None),
                __cv_review_python_column(getattr(node, "lineno", None), getattr(node, "col_offset", None)),
                "{}() evaluates dynamically supplied Python code.".format(node.func.id),
                "Executing text as code can make a program harder to reason about and is dangerous when the text is untrusted.",
                "Prefer explicit functions, dictionaries of allowed operations, or a parser for the input format. Only use dynamic execution when the source is fully trusted and the behavior is intentional.",
            )

        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            defaults = list(node.args.defaults) + [value for value in node.args.kw_defaults if value is not None]
            for default in defaults:
                if isinstance(default, (ast.List, ast.Dict, ast.Set)):
                    __cv_review_add(
                        "Mutable default argument",
                        "warning",
                        "quality",
                        getattr(default, "lineno", getattr(node, "lineno", None)),
                        getattr(default, "col_offset", 0) + 1,
                        "A list, dictionary, or set is created once when the function is defined and then shared between calls.",
                        "Changes to that default value can unexpectedly affect later calls to the same function.",
                        "Use None as the default and create a new list, dictionary, or set inside the function when no value is supplied.",
                    )
                    break

        if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod)):
            divisor = node.right
            if isinstance(divisor, ast.Constant) and isinstance(divisor.value, (int, float)) and divisor.value == 0:
                __cv_review_add(
                    "Potential division by zero",
                    "warning",
                    "static",
                    getattr(node, "lineno", None),
                    __cv_review_python_column(getattr(node, "lineno", None), getattr(node, "col_offset", None)),
                    "The divisor in this expression is the constant zero.",
                    "If this expression is executed, Python raises ZeroDivisionError.",
                    "Use a non-zero divisor or check the denominator before dividing. Confirm the intended behavior for a zero denominator.",
                )

        if isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name):
            target = node.value.id
            index = node.slice
            if target in __cv_review_list_lengths and isinstance(index, ast.Constant) and isinstance(index.value, int):
                length = __cv_review_list_lengths[target]
                if index.value >= length or index.value < -length:
                    __cv_review_add(
                        "List index is outside the known list bounds",
                        "error",
                        "static",
                        getattr(node, "lineno", None),
                        __cv_review_python_column(getattr(node, "lineno", None), getattr(node, "col_offset", None)),
                        "The list {!r} has {} item(s), but this expression requests index {}.".format(target, length, index.value),
                        "A list with {} item(s) has valid indexes from {} through {}.".format(length, -length, length - 1),
                        "Use an index within the valid range. Use -1 when you specifically intend to access the final item.",
                        "{}[{}]".format(target, -1) if length else None,
                    )

        if isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name):
            target = node.value.id
            key_node = node.slice
            if target in __cv_review_dict_keys and isinstance(key_node, ast.Constant):
                try:
                    known_key = key_node.value
                    known_keys = __cv_review_dict_keys[target]
                    if known_key not in known_keys:
                        __cv_review_add(
                            "Dictionary key is not present in the known literal",
                            "warning",
                            "static",
                            getattr(node, "lineno", None),
                            __cv_review_python_column(getattr(node, "lineno", None), getattr(node, "col_offset", None)),
                            "The dictionary {!r} is created with literal keys, and this lookup uses {!r}, which is not among them.".format(target, known_key),
                            "If no earlier code adds this key, Python raises KeyError when the lookup runs.",
                            "Check that the key exists, add it when appropriate, or use dict.get() when a missing key is expected.",
                        )
                except (TypeError, ValueError):
                    pass

    for number, line_text in enumerate(source.splitlines(), start=1):
        if len(line_text) > 119:
            __cv_review_add(
                "Long line",
                "suggestion",
                "quality",
                number,
                120,
                "This line contains {} characters.".format(len(line_text)),
                "Long lines are harder to scan and may be difficult to read in side-by-side editor layouts.",
                "Consider splitting the expression or extracting a meaningful intermediate variable. This is a readability suggestion, not a correctness error.",
            )

    __cv_review_walk_loops(tree)

__cv_review_corrected = __cv_review_source
__cv_review_source_syntax_valid = True
__cv_review_corrected_syntax_valid = True
__cv_review_tree = None

try:
    __cv_review_tree = ast.parse(__cv_review_source, filename=__cv_review_filename)
    compile(__cv_review_tree, __cv_review_filename, "exec")
except SyntaxError as __cv_review_syntax_error:
    __cv_review_source_syntax_valid = False
    __cv_review_corrected_syntax_valid = False
    __cv_review_line = getattr(__cv_review_syntax_error, "lineno", None)
    __cv_review_column = getattr(__cv_review_syntax_error, "offset", None)
    __cv_review_message = getattr(__cv_review_syntax_error, "msg", "Invalid Python syntax.")
    __cv_review_snippet = ""
    if isinstance(__cv_review_line, int) and 1 <= __cv_review_line <= len(__cv_review_lines):
        __cv_review_snippet = __cv_review_lines[__cv_review_line - 1]
    __cv_review_add(
        "Python syntax error",
        "error",
        "syntax",
        __cv_review_line,
        __cv_review_column,
        __cv_review_message,
        "Python must parse the entire file before it can run. This is a parser-reported error, not a style preference.",
        "Correct the reported syntax and then run the review again. The parser message and source location identify the first syntax problem it encountered.",
        __cv_review_snippet,
    )
    __cv_review_candidate = __cv_review_try_safe_colon_fix(__cv_review_syntax_error, __cv_review_source)
    if __cv_review_candidate is not None:
        __cv_review_corrected = __cv_review_candidate
        __cv_review_corrected_syntax_valid = True
        __cv_review_autofixes.append("Added the missing colon at line {}. The updated complete file passed Python syntax and compile validation.".format(__cv_review_line))
        if __cv_review_findings:
            __cv_review_findings[0]["autoFixed"] = True
            __cv_review_findings[0]["fix"] = "A colon was added at line {}. The corrected file now passes Python syntax and compile validation; inspect the change before applying it.".format(__cv_review_line)
            __cv_review_findings[0]["correctedExample"] = __cv_review_candidate.splitlines()[__cv_review_line - 1]
except (ValueError, TypeError) as __cv_review_error:
    __cv_review_source_syntax_valid = False
    __cv_review_corrected_syntax_valid = False
    __cv_review_add(
        "Python source could not be parsed",
        "error",
        "syntax",
        None,
        None,
        str(__cv_review_error),
        "The Python parser could not process this source input.",
        "Check the file encoding and source content, then review again.",
    )

if __cv_review_tree is not None:
    __cv_review_collect_static(__cv_review_tree, __cv_review_source)

# Constant-literal subscript analysis is deliberately narrow: the list or
# dictionary must have exactly one literal assignment and no detected mutator.
__cv_review_list_assignments = {}
__cv_review_dict_assignments = {}
__cv_review_mutated_names = set()
for __cv_review_node in ast.walk(__cv_review_tree) if __cv_review_tree is not None else []:
    if isinstance(__cv_review_node, ast.Assign):
        if len(__cv_review_node.targets) == 1 and isinstance(__cv_review_node.targets[0], ast.Name):
            __cv_review_name = __cv_review_node.targets[0].id
            __cv_review_value = __cv_review_node.value
            if isinstance(__cv_review_value, ast.List):
                __cv_review_list_assignments.setdefault(__cv_review_name, []).append(len(__cv_review_value.elts))
            elif isinstance(__cv_review_value, ast.Dict):
                __cv_review_literal_keys = set()
                __cv_review_safe_keys = True
                for __cv_review_key in __cv_review_value.keys:
                    if not isinstance(__cv_review_key, ast.Constant):
                        __cv_review_safe_keys = False
                        break
                    try:
                        __cv_review_literal_keys.add(__cv_review_key.value)
                    except TypeError:
                        __cv_review_safe_keys = False
                        break
                if __cv_review_safe_keys:
                    __cv_review_dict_assignments.setdefault(__cv_review_name, []).append(__cv_review_literal_keys)
    if isinstance(__cv_review_node, ast.AugAssign) and isinstance(__cv_review_node.target, ast.Name):
        __cv_review_mutated_names.add(__cv_review_node.target.id)
    if isinstance(__cv_review_node, ast.AnnAssign) and isinstance(__cv_review_node.target, ast.Name):
        __cv_review_name = __cv_review_node.target.id
        __cv_review_value = __cv_review_node.value
        if isinstance(__cv_review_value, ast.List):
            __cv_review_list_assignments.setdefault(__cv_review_name, []).append(len(__cv_review_value.elts))
        elif isinstance(__cv_review_value, ast.Dict):
            __cv_review_literal_keys = set()
            __cv_review_safe_keys = True
            for __cv_review_key in __cv_review_value.keys:
                if not isinstance(__cv_review_key, ast.Constant):
                    __cv_review_safe_keys = False
                    break
                try:
                    __cv_review_literal_keys.add(__cv_review_key.value)
                except TypeError:
                    __cv_review_safe_keys = False
                    break
            if __cv_review_safe_keys:
                __cv_review_dict_assignments.setdefault(__cv_review_name, []).append(__cv_review_literal_keys)
    if isinstance(__cv_review_node, ast.Call) and isinstance(__cv_review_node.func, ast.Attribute) and isinstance(__cv_review_node.func.value, ast.Name):
        if __cv_review_node.func.attr in ("append", "extend", "insert", "pop", "remove", "clear", "update", "setdefault", "popitem"):
            __cv_review_mutated_names.add(__cv_review_node.func.value.id)
    if isinstance(__cv_review_node, ast.Subscript) and isinstance(__cv_review_node.ctx, (ast.Store, ast.Del)) and isinstance(__cv_review_node.value, ast.Name):
        __cv_review_mutated_names.add(__cv_review_node.value.id)

__cv_review_list_lengths = {
    name: values[0]
    for name, values in __cv_review_list_assignments.items()
    if len(values) == 1 and name not in __cv_review_mutated_names
}
__cv_review_dict_keys = {
    name: values[0]
    for name, values in __cv_review_dict_assignments.items()
    if len(values) == 1 and name not in __cv_review_mutated_names
}

# The first traversal above ran before literal collection; run only the narrow
# bounds checks again now, without duplicating the other diagnostic families.
if __cv_review_tree is not None:
    for __cv_review_node in ast.walk(__cv_review_tree):
        if isinstance(__cv_review_node, ast.Subscript) and isinstance(__cv_review_node.value, ast.Name):
            __cv_review_target = __cv_review_node.value.id
            __cv_review_index = __cv_review_node.slice
            if __cv_review_target in __cv_review_list_lengths and isinstance(__cv_review_index, ast.Constant) and isinstance(__cv_review_index.value, int):
                __cv_review_length = __cv_review_list_lengths[__cv_review_target]
                if __cv_review_index.value >= __cv_review_length or __cv_review_index.value < -__cv_review_length:
                    __cv_review_add(
                        "List index is outside the known list bounds",
                        "error",
                        "static",
                        getattr(__cv_review_node, "lineno", None),
                        getattr(__cv_review_node, "col_offset", 0) + 1,
                        "The list {!r} has {} item(s), but this expression requests index {}.".format(__cv_review_target, __cv_review_length, __cv_review_index.value),
                        "A list with {} item(s) has valid indexes from {} through {}.".format(__cv_review_length, -__cv_review_length, __cv_review_length - 1),
                        "Use an index within the valid range. Use -1 when you specifically intend to access the final item.",
                    )
            if __cv_review_target in __cv_review_dict_keys and isinstance(__cv_review_index, ast.Constant):
                try:
                    if __cv_review_index.value not in __cv_review_dict_keys[__cv_review_target]:
                        __cv_review_add(
                            "Dictionary key is not present in the known literal",
                            "warning",
                            "static",
                            getattr(__cv_review_node, "lineno", None),
                            getattr(__cv_review_node, "col_offset", 0) + 1,
                            "The dictionary {!r} is created with literal keys, and this lookup uses {!r}, which is not among them.".format(__cv_review_target, __cv_review_index.value),
                            "If no earlier code adds this key, Python raises KeyError when the lookup runs.",
                            "Check that the key exists, add it when appropriate, or use dict.get() when a missing key is expected.",
                        )
                except (TypeError, ValueError):
                    pass

if not __cv_review_source.strip():
    __cv_review_add("No code provided", "information", "static", 1, 1, "The active Python file is empty.", "There is no Python source for the parser or static checks to inspect.", "Enter Python code in the Studio editor and run Code Review again.")

__cv_review_notes.append("Static analysis inspects Python syntax and selected AST patterns. It cannot prove that every logical or runtime defect has been found.")
if not __cv_review_source_syntax_valid:
    __cv_review_notes.append("Static analysis of the original file stopped at its first parser error. Corrected syntax validation is reported separately.")
if __cv_review_corrected != __cv_review_source:
    __cv_review_notes.append("A single conservative automatic correction was applied. Review it before applying it to your project.")
elif __cv_review_findings:
    __cv_review_notes.append("No safe automatic rewrite was inferred. The corrected editor preserves the complete original source so you can make or request further changes without losing code.")
else:
    __cv_review_notes.append("No significant issues were detected by these checks. Run the program with representative inputs to assess behavior.")

__cv_review_result = {
    "filename": __cv_review_filename,
    "sourceSyntaxValid": __cv_review_source_syntax_valid,
    "correctedSyntaxValid": __cv_review_corrected_syntax_valid,
    "staticAnalysisCompleted": __cv_review_tree is not None,
    "findings": __cv_review_findings,
    "correctedCode": __cv_review_corrected,
    "autoFixes": __cv_review_autofixes,
    "notes": __cv_review_notes
}
json.dumps(__cv_review_result, ensure_ascii=False)
`;

self.addEventListener("message", async (event: MessageEvent) => {
  const message = event.data as {
    type: string;
    code?: string;
    entryFile?: string;
    projectFiles?: Array<{ path: string; content: string }>;
    debug?: boolean;
    inputBuffer?: SharedArrayBuffer | null;
    debugBuffer?: SharedArrayBuffer | null;
    breakpoints?: number[];
    pauseOnExceptions?: boolean;
    requestId?: string;
    filePath?: string;
  };

  if (message.type === "review") {
    const requestId = typeof message.requestId === "string" ? message.requestId : "";
    const source = typeof message.code === "string" ? message.code : "";
    const filename = typeof message.filePath === "string" && message.filePath.trim()
      ? message.filePath.slice(0, 240)
      : "main.py";

    if (!requestId) return;
    if (executionInProgress || reviewInProgress) {
      self.postMessage({
        type: "review-error",
        requestId,
        value: "Python is busy with another execution or review. Wait for it to finish and try again."
      });
      return;
    }
    if (source.length > MAX_CODE_SIZE) {
      self.postMessage({
        type: "review-error",
        requestId,
        value: "This file exceeds the 500 KB Python review limit. Review a smaller file or split the project into modules."
      });
      return;
    }

    reviewInProgress = true;
    try {
      self.postMessage({
        type: "review-status",
        requestId,
        value: "Loading the existing browser Python runtime..."
      });
      const pyodide = await getRuntime();
      self.postMessage({
        type: "review-status",
        requestId,
        value: "Parsing Python syntax and inspecting the abstract syntax tree..."
      });
      pyodide.globals.set("__cv_review_source", source);
      pyodide.globals.set("__cv_review_filename", filename);
      try {
        const rawResult = await pyodide.runPythonAsync(PYTHON_REVIEW_SCRIPT);
        const result = JSON.parse(String(rawResult));
        self.postMessage({
          type: "review-result",
          requestId,
          value: result
        });
      } finally {
        pyodide.globals.delete("__cv_review_source");
        pyodide.globals.delete("__cv_review_filename");
      }
    } catch (error) {
      self.postMessage({
        type: "review-error",
        requestId,
        value: error instanceof Error ? error.message : String(error)
      });
    } finally {
      reviewInProgress = false;
    }
    return;
  }

  if (message.type !== "run") return;

  if (executionInProgress || reviewInProgress) {
    self.postMessage({
      type: "error",
      value: "The Python worker is already executing another program."
    });
    self.postMessage({
      type: "done",
      success: false
    });
    return;
  }

  executionInProgress = true;

  let activeRuntime: Runtime | null = null;
  let workspacePersistenceReady = false;
  let workspaceSaved = false;
  let executionSuccess = false;

  activeInputState = message.inputBuffer
    ? new Int32Array(message.inputBuffer, 0, 2)
    : null;

  activeInputBytes = message.inputBuffer
    ? new Uint8Array(message.inputBuffer, 8)
    : null;

  const debugControlState = message.debugBuffer
    ? new Int32Array(message.debugBuffer, 0, 1)
    : null;
  const debugBreakpointSet = new Set(
    (message.breakpoints ?? []).filter(
      (line): line is number =>
        Number.isInteger(line) && line > 0 && line <= 500000
    )
  );

  let debugStepMode: "initial" | "continue" | "into" | "over" | "out" =
    "initial";
  let debugTargetDepth = 0;
  let debugPausePending = false;

  const debugShouldPause = (line: number, depth: number, eventKind?: string): boolean => {
    if (!message.debug) return false;
    if (eventKind === "exception" && message.pauseOnExceptions === true) {
      debugPausePending = true;
      return true;
    }

    const stepPause =
      debugStepMode === "initial" ||
      debugStepMode === "into" ||
      (debugStepMode === "over" && depth <= debugTargetDepth) ||
      (debugStepMode === "out" && depth < debugTargetDepth);

    debugPausePending = stepPause || debugBreakpointSet.has(line);
    return debugPausePending;
  };

  const debugPause = (payloadJson: string, depth: number): void => {
    if (!debugPausePending) return;

    if (!debugControlState) {
      throw new Error(
        "The live debugger requires a SharedArrayBuffer control channel."
      );
    }

    debugPausePending = false;
    flushOutputDecoders();
    flushOutput();
    flushTraceBatch();

    let pausedValue: unknown;
    try {
      pausedValue = JSON.parse(payloadJson);
    } catch {
      pausedValue = { line: 0, variables: {} };
    }

    // Reset the command slot before notifying the UI so an immediate click
    // cannot be lost between posting the pause event and entering Atomics.wait.
    Atomics.store(debugControlState, 0, 0);

    self.postMessage({
      type: "debug-paused",
      value: pausedValue
    });

    let command = 0;
    while (command === 0) {
      Atomics.wait(debugControlState, 0, 0);
      command = Atomics.load(debugControlState, 0);
    }

    command = Atomics.exchange(debugControlState, 0, 0);

    if (command === 1) {
      debugStepMode = "continue";
    } else if (command === 2) {
      debugStepMode = "into";
    } else if (command === 3) {
      debugStepMode = "over";
      debugTargetDepth = depth;
    } else if (command === 4) {
      if (depth <= 1) {
        debugStepMode = "continue";
      } else {
        debugStepMode = "out";
        debugTargetDepth = depth;
      }
    } else {
      debugStepMode = "continue";
    }
  };

  const readInput = (): string | null => {
    if (!activeInputState || !activeInputBytes) {
      throw new Error(
        "Interactive input requires SharedArrayBuffer and browser cross-origin isolation. Check the COOP and COEP security headers."
      );
    }

    flushOutputDecoders();
    flushOutput();

    self.postMessage({ type: "input-request" });

    while (true) {
      const state = Atomics.load(activeInputState, 0);

      if (state === 2) {
        return null;
      }

      if (state === 1) {
        const length = Atomics.load(activeInputState, 1);

        if (length < 0 || length > activeInputBytes.length) {
          throw new Error("Invalid terminal input length.");
        }

        const value = (() => {
          const inputCopy = new Uint8Array(length);
          inputCopy.set(activeInputBytes.subarray(0, length));
          return new TextDecoder().decode(inputCopy);
        })();

        Atomics.store(activeInputState, 1, 0);
        Atomics.store(activeInputState, 0, 0);

        return value;
      }

      Atomics.wait(activeInputState, 0, 0);
    }
  };

  if (outputFlushTimer !== null) {
    clearTimeout(outputFlushTimer);
    outputFlushTimer = null;
  }

  pendingOutput = "";
  outputSize = 0;
  traceCount = 0;
  outputLimitNotified = false;
  pendingTraceBatch = [];

  try {
    const code = message.code ?? "";

    if (!code.trim()) {
      throw new Error("Enter some Python code before running.");
    }

    if (code.length > MAX_CODE_SIZE) {
      throw new Error("Code is too large. Maximum size is 500 KB.");
    }

    self.postMessage({
      type: "status",
      value: "Loading browser Python runtime..."
    });

    const pyodide = await getRuntime();

    activeRuntime = pyodide;

    workspacePersistenceReady = await prepareWorkspace(pyodide);
    if (message.projectFiles && message.entryFile) {
      await syncProjectFiles(pyodide, message.projectFiles, message.entryFile);
    }
    const packageSource = [
      code,
      ...(message.projectFiles ?? []).map((file) => file.content)
    ].join("\n");
    await loadRequestedPythonPackages(pyodide, packageSource);

    pyodide.globals.set("__cv_read_input", readInput);

    stdoutDecoder = new TextDecoder("utf-8");
    stderrDecoder = new TextDecoder("utf-8");

    pyodide.setStdout({
      raw: (charCode: number) => {
        const decoded = stdoutDecoder?.decode(
          Uint8Array.of(charCode & 0xff),
          { stream: true }
        );

        if (decoded) sendOutput(decoded);
      }
    });

    pyodide.setStderr({
      raw: (charCode: number) => {
        const decoded = stderrDecoder?.decode(
          Uint8Array.of(charCode & 0xff),
          { stream: true }
        );

        if (decoded) sendOutput(decoded);
      }
    });

    self.postMessage({
      type: "status",
      value: message.debug
        ? "Preparing Python execution tracing..."
        : "Executing Python..."
    });

    const source = JSON.stringify(code);

    if (message.debug) {
      if (!debugControlState) {
        throw new Error(
          "The live debugger requires SharedArrayBuffer and browser cross-origin isolation. Check the COOP and COEP security headers."
        );
      }

      pyodide.globals.set("__cv_post_trace", sendTrace);
      pyodide.globals.set("__cv_debug_should_pause", debugShouldPause);
      pyodide.globals.set("__cv_debug_pause", debugPause);

      const tracingCode = `
import sys
import json
import time
import builtins
import reprlib

__cv_source = ${source}
__cv_namespace = {"__name__": "__main__"}

# CODEVISUAL_STAGE9_STRUCTURED_TRACE
__cv_previous_by_frame = {}
__cv_trace_count = 0
__cv_line_visit_counts = {}

__cv_repr = reprlib.Repr()
__cv_repr.maxlevel = 3
__cv_repr.maxlist = 8
__cv_repr.maxtuple = 8
__cv_repr.maxdict = 8
__cv_repr.maxset = 8
__cv_repr.maxfrozenset = 8
__cv_repr.maxstring = 120
__cv_repr.maxother = 180

def __cv_safe_repr(value):
    try:
        return __cv_repr.repr(value)[:300]
    except BaseException:
        return "<unavailable>"

def __cv_limited_items(iterable, limit):
    result = []
    iterator = iter(iterable)
    for _ in range(limit):
        try:
            result.append(next(iterator))
        except StopIteration:
            break
    return result

def __cv_structured_value(value, depth, seen, budget):
    value_type = type(value)
    type_name = getattr(value_type, "__name__", "object")[:80]
    representation = __cv_safe_repr(value)[:180]

    if budget[0] <= 0:
        return {
            "kind": "truncated",
            "type": type_name,
            "repr": representation,
            "truncated": True
        }

    budget[0] -= 1

    if value is None or value_type in (bool, int, float, str, bytes):
        return {
            "kind": "primitive",
            "type": type_name,
            "repr": representation
        }

    object_identity = id(value)
    if object_identity in seen:
        return {
            "kind": "reference",
            "type": type_name,
            "repr": representation,
            "referenceTo": seen[object_identity]
        }

    object_label = "obj-" + format(object_identity, "x")
    seen[object_identity] = object_label

    result = {
        "kind": "object",
        "type": type_name,
        "repr": representation,
        "objectId": object_label
    }

    if depth >= 3:
        result["truncated"] = True
        return result

    if value_type in (list, tuple, set, frozenset):
        result["kind"] = "sequence"
        sequence = (
            value[:8]
            if value_type in (list, tuple)
            else __cv_limited_items(value, 8)
        )
        result["items"] = [
            __cv_structured_value(item, depth + 1, seen, budget)
            for item in sequence
        ]
        if len(value) > len(sequence):
            result["truncated"] = True
    elif value_type is dict:
        result["kind"] = "mapping"
        pairs = __cv_limited_items(value.items(), 8)
        result["entries"] = [
            {
                "key": __cv_structured_value(key, depth + 1, seen, budget),
                "value": __cv_structured_value(item, depth + 1, seen, budget)
            }
            for key, item in pairs
        ]
        if len(value) > len(pairs):
            result["truncated"] = True
    else:
        try:
            attributes = object.__getattribute__(value, "__dict__")
        except BaseException:
            attributes = None

        if type(attributes) is dict:
            attribute_items = [
                (name, item)
                for name, item in __cv_limited_items(attributes.items(), 7)
                if isinstance(name, str) and not name.startswith("__")
            ]
            if attribute_items:
                result["attributes"] = {
                    name: __cv_structured_value(item, depth + 1, seen, budget)
                    for name, item in attribute_items
                }
            if len(attributes) > 6:
                result["truncated"] = True

    return result

def __cv_trace(frame, event, arg):
    global __cv_trace_count

    if frame.f_code.co_filename != "<codevisual>":
        return __cv_trace

    if event not in ("line", "call", "return", "exception"):
        return __cv_trace

    __cv_pause_now = False
    __cv_depth = 0
    __cv_call_stack = []
    __cv_parent = frame

    while __cv_parent is not None:
        if __cv_parent.f_code.co_filename == "<codevisual>":
            __cv_depth += 1
            if len(__cv_call_stack) < 20:
                __cv_call_stack.append({
                    "function": __cv_parent.f_code.co_name,
                    "line": __cv_parent.f_lineno
                })
        __cv_parent = __cv_parent.f_back

    __cv_call_stack.reverse()
    __cv_line_visit = None

    if event == "line":
        __cv_line_key = (frame.f_code, frame.f_lineno)
        if __cv_line_key in __cv_line_visit_counts or len(__cv_line_visit_counts) < 5000:
            __cv_line_visit_counts[__cv_line_key] = (
                __cv_line_visit_counts.get(__cv_line_key, 0) + 1
            )
            __cv_line_visit = __cv_line_visit_counts[__cv_line_key]

        __cv_pause_now = __cv_debug_should_pause(
            frame.f_lineno,
            __cv_depth,
            "line"
        )
    elif event == "exception":
        __cv_pause_now = __cv_debug_should_pause(
            frame.f_lineno,
            __cv_depth,
            "exception"
        )

    __cv_record_trace = __cv_trace_count < ${MAX_TRACES}
    if __cv_record_trace:
        __cv_trace_count += 1

    if not __cv_record_trace and not __cv_pause_now:
        return __cv_trace

    frame_id = id(frame)
    values = {}
    variable_details = {}
    __cv_seen_objects = {}
    __cv_detail_budget = [64]

    # Preserve the existing string snapshot while adding bounded structured
    # details for a smaller set of local variables.
    for key, value in list(frame.f_locals.items())[:80]:
        if not isinstance(key, str):
            continue
        if key.startswith("__"):
            continue
        values[key] = __cv_safe_repr(value)[:300]

        if len(variable_details) < 16:
            variable_details[key] = __cv_structured_value(
                value,
                0,
                __cv_seen_objects,
                __cv_detail_budget
            )

    # Include relevant global variables without overwriting locals.
    for key, value in list(frame.f_globals.items())[:40]:
        if not isinstance(key, str):
            continue
        if key.startswith("__") or key in values:
            continue
        values[key] = __cv_safe_repr(value)

    previous = __cv_previous_by_frame.get(frame_id, {})
    changed = {}

    for key, value in values.items():
        before = previous.get(key)
        if before != value:
            changed[key] = {
                "before": before,
                "after": value
            }

    __cv_previous_by_frame[frame_id] = values

    payload = {
        "sequence": __cv_trace_count,
        "timestamp": time.time_ns() / 1000000,
        "line": frame.f_lineno,
        "variables": values,
        "variableDetails": variable_details,
        "kind": event,
        "function": frame.f_code.co_name,
        "changed": changed,
        "callStack": __cv_call_stack,
        "stackDepth": __cv_depth,
        "lineVisit": __cv_line_visit
    }

    if event == "return":
        payload["returnValue"] = __cv_safe_repr(arg)
        __cv_previous_by_frame.pop(frame_id, None)

    if event == "exception":
        exc_type, exc_value, _ = arg
        payload["exceptionType"] = exc_type.__name__
        payload["exceptionMessage"] = str(exc_value)[:300]

    # Keep each structured trace message bounded. The original string
    # variables and debugger pause data remain available if details are large.
    payload_json = json.dumps(payload, separators=(",", ":"))
    if len(payload_json) > 24000:
        payload.pop("variableDetails", None)
        payload_json = json.dumps(payload, separators=(",", ":"))

    if __cv_record_trace:
        __cv_post_trace(payload_json)

    if __cv_pause_now:
        __cv_debug_pause(payload_json, __cv_depth)

    return __cv_trace

__cv_original_input = builtins.input

def __cv_input(prompt=""):
    if prompt:
        sys.stdout.write(str(prompt))
        sys.stdout.flush()

    value = __cv_read_input()

    if value is None:
        raise EOFError("Python input stream was closed.")

    return value

builtins.input = __cv_input

sys.settrace(__cv_trace)

try:
    exec(
        compile(__cv_source, "<codevisual>", "exec"),
        __cv_namespace,
        __cv_namespace
    )
finally:
    sys.settrace(None)
    builtins.input = __cv_original_input
`;

      try {
        await pyodide.runPythonAsync(tracingCode);
      } finally {
        flushTraceBatch();
      }

      if (traceCount >= MAX_TRACES) {
        self.postMessage({
          type: "status",
          value: "Trace limit reached. Execution snapshots were capped."
        });
      }
    } else {
      await pyodide.runPythonAsync(`
import builtins
import sys

__cv_original_input = builtins.input

def __cv_input(prompt=""):
    if prompt:
        sys.stdout.write(str(prompt))
        sys.stdout.flush()

    value = __cv_read_input()

    if value is None:
        raise EOFError("Python input stream was closed.")

    return value

builtins.input = __cv_input

try:
    exec(
        compile(${source}, "<codevisual>", "exec"),
        {"__name__": "__main__"}
    )
finally:
    builtins.input = __cv_original_input
`);
    }

    executionSuccess = true;

  } catch (error) {
    self.postMessage({
      type: "error",
      value: error instanceof Error
        ? error.message
        : String(error)
    });


  } finally {
    // Finish UTF-8 decoding and deliver remaining output and trace events.
    flushOutputDecoders();
    flushOutput();
    flushTraceBatch();

    if (activeRuntime && workspacePersistenceReady) {
      try {
        self.postMessage({
          type: "status",
          value: executionSuccess
            ? "Saving Python workspace..."
            : "Saving Python workspace after the execution error..."
        });

        await persistWorkspace(activeRuntime);
        workspaceSaved = true;

        self.postMessage({
          type: "status",
          value: "Python workspace saved successfully."
        });
      } catch (workspaceError) {
        const detail = workspaceError instanceof Error
          ? workspaceError.message
          : String(workspaceError);

        self.postMessage({
          type: "workspace-warning",
          value:
            "Python workspace could not be saved. The previous saved snapshot was preserved. " +
            detail
        });
      }
    }

    self.postMessage({
      type: "done",
      success: executionSuccess,
      workspaceSaved,
      workspacePersistenceAvailable: workspacePersistenceReady
    });

    stdoutDecoder = null;
    stderrDecoder = null;
    pendingTraceBatch = [];

    activeInputState = null;
    activeInputBytes = null;

    executionInProgress = false;
  }
});




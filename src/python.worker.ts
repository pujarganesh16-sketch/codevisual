import { loadPyodide } from "pyodide";

type Runtime = Awaited<ReturnType<typeof loadPyodide>>;

let runtimePromise: Promise<Runtime> | null = null;
let executionInProgress = false;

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
  };

  if (message.type !== "run") return;

  if (executionInProgress) {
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




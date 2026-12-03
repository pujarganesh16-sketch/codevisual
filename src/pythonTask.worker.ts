import { loadPyodide } from "pyodide";

type Runtime = Awaited<ReturnType<typeof loadPyodide>>;
type Task = { id: number; code: string };

const MAX_CODE_SIZE = 500 * 1024;
const MAX_OUTPUT_SIZE = 1024 * 1024;
const MAX_QUEUE_SIZE = 8;
let runtimePromise: Promise<Runtime> | null = null;
const queue: Task[] = [];
let processing = false;

async function getRuntime(): Promise<Runtime> {
  if (!runtimePromise) {
    runtimePromise = loadPyodide({
      indexURL: `${self.location.origin}${import.meta.env.BASE_URL}pyodide/`
    }).catch((error: unknown) => {
      runtimePromise = null;
      throw error;
    });
  }
  return runtimePromise;
}

function send(id: number, type: "output" | "status" | "complete" | "error", value = "") {
  self.postMessage({ id, type, value });
}

async function executeTask(task: Task) {
  if (!task.code.trim()) throw new Error("Enter Python code before running.");
  if (task.code.length > MAX_CODE_SIZE) throw new Error("Python code is too large. Maximum size is 500 KB.");

  send(task.id, "status", "Loading browser Python runtime...");
  const pyodide = await getRuntime();
  let outputSize = 0;
  let outputLimitNotified = false;

  const writeOutput = (chunk: string) => {
    if (!chunk) return;
    if (outputSize >= MAX_OUTPUT_SIZE) {
      if (!outputLimitNotified) {
        outputLimitNotified = true;
        send(task.id, "output", "\n[CODEVISUAL] Output limit reached (1 MB). Further output was suppressed.\n");
      }
      return;
    }

    const remaining = MAX_OUTPUT_SIZE - outputSize;
    const accepted = chunk.slice(0, remaining);
    outputSize += accepted.length;
    if (accepted) send(task.id, "output", accepted);
    if (chunk.length > remaining && !outputLimitNotified) {
      outputLimitNotified = true;
      send(task.id, "output", "\n[CODEVISUAL] Output limit reached (1 MB). Further output was suppressed.\n");
    }
  };

  pyodide.setStdout({ batched: writeOutput });
  pyodide.setStderr({ batched: writeOutput });
  send(task.id, "status", "Executing Python...");

  // Give each learning task its own globals so variables from one page or run
  // cannot leak into another, while the expensive Pyodide runtime stays warm.
  const taskGlobals = pyodide.toPy({ __name__: "__main__" });
  let result: unknown;
  try {
    result = await pyodide.runPythonAsync(task.code, { globals: taskGlobals });
    const rawResultText = result === undefined || result === null
      ? ""
      : String(result);
    const resultText = rawResultText === "None" ? "" : rawResultText;
    const remainingOutput = Math.max(0, MAX_OUTPUT_SIZE - outputSize);
    let acceptedResult = resultText.slice(0, remainingOutput);
    if (resultText.length > remainingOutput && !outputLimitNotified) {
      outputLimitNotified = true;
      acceptedResult += "\n[CODEVISUAL] Output limit reached (1 MB). Further output was suppressed.\n";
    }
    send(task.id, "complete", acceptedResult);
  } finally {
    if (result && typeof result === "object" && "destroy" in result) {
      try {
        (result as { destroy: () => void }).destroy();
      } catch {
        // A primitive or already-destroyed PyProxy needs no further cleanup.
      }
    }
    taskGlobals.destroy();

    // Restore the worker's output bridge even if user code replaced sys.stdout
    // or sys.stderr, preventing one task from breaking output in later tasks.
    try {
      pyodide.setStdout({ batched: () => undefined });
      pyodide.setStderr({ batched: () => undefined });
    } catch {
      // A broken runtime will be reported by the next task and can be restarted.
    }
  }
}

async function processQueue() {
  if (processing) return;
  processing = true;

  try {
    while (queue.length > 0) {
      const task = queue.shift();
      if (!task) continue;
      try {
        await executeTask(task);
      } catch (error) {
        send(task.id, "error", error instanceof Error ? error.message : String(error));
      }
    }
  } finally {
    processing = false;
    if (queue.length > 0) void processQueue();
  }
}

self.addEventListener("message", (event: MessageEvent) => {
  const message = event.data as { type?: string; id?: number; code?: string };
  const id = message.id;
  if (message.type !== "run" || typeof id !== "number" || !Number.isInteger(id) || typeof message.code !== "string") return;

  if (queue.length >= MAX_QUEUE_SIZE) {
    send(id, "error", "The Python task queue is full. Wait for a task to finish and try again.");
    return;
  }

  queue.push({ id, code: message.code });
  void processQueue();
});

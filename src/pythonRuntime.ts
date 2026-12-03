// CODEVISUAL PERFORMANCE: all secondary Python learning tools execute in one
// persistent Web Worker instead of loading Pyodide on the browser main thread.
// The main Python Studio keeps its existing dedicated debugger-capable worker.

export const PYTHON_RUNTIME_CAPABILITIES = {
  runtime: "Pyodide",
  execution: "Browser WebAssembly in a dedicated Web Worker",
  languageFeatures: [
    "classes", "inheritance", "polymorphism", "recursion", "decorators",
    "generators", "iterators", "comprehensions", "closures", "lambda",
    "exception-handling", "context-managers", "async-await", "asyncio"
  ],
  limitations: [
    "Native extensions must be WebAssembly-compatible",
    "Operating-system process access is restricted",
    "Multiprocessing is not generally available"
  ]
} as const;

type PythonTaskOptions = {
  onOutput?: (value: string) => void;
  onStatus?: (value: string) => void;
};

type PendingTask = {
  resolve: (value: string) => void;
  reject: (reason: Error) => void;
  onOutput?: (value: string) => void;
  onStatus?: (value: string) => void;
  timeoutId?: number;
};

type WorkerMessage = {
  id: number;
  type: "output" | "status" | "complete" | "error";
  value?: string;
};

const MAX_TASK_CODE_SIZE = 500 * 1024;
const MAX_PENDING_TASKS = 8;
const MAX_TASK_RUNTIME_MS = 5 * 60 * 1000;
let taskWorker: Worker | null = null;
let nextTaskId = 1;
const pendingTasks = new Map<number, PendingTask>();

function rejectWorkerTasks(worker: Worker, reason: Error) {
  // Ignore late events from a worker that has already been replaced. Without
  // this guard, an old worker error could reject tasks running on its successor.
  if (taskWorker !== worker) return;

  taskWorker = null;
  for (const [id, task] of pendingTasks) {
    pendingTasks.delete(id);
    if (task.timeoutId !== undefined) window.clearTimeout(task.timeoutId);
    task.reject(reason);
  }
}

function getTaskWorker(): Worker {
  if (taskWorker) return taskWorker;

  const worker = new Worker(
    new URL("./pythonTask.worker.ts", import.meta.url),
    { type: "module", name: "codevisual-python-tasks" }
  );

  worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
    const message = event.data;
    if (!message || !Number.isInteger(message.id)) return;

    const task = pendingTasks.get(message.id);
    if (!task) return;

    if (message.type === "output") {
      try {
        task.onOutput?.(String(message.value ?? ""));
      } catch (error) {
        console.error("CODEVISUAL Python output callback failed.", error);
      }
      return;
    }

    if (message.type === "status") {
      if (task.timeoutId === undefined) {
        task.timeoutId = window.setTimeout(() => {
          const activeWorker = taskWorker;
          if (!activeWorker) return;
          activeWorker.terminate();
          rejectWorkerTasks(
            activeWorker,
            new Error("Python task exceeded the 5-minute execution limit. The task worker was restarted.")
          );
        }, MAX_TASK_RUNTIME_MS);
      }
      try {
        task.onStatus?.(String(message.value ?? ""));
      } catch (error) {
        console.error("CODEVISUAL Python status callback failed.", error);
      }
      return;
    }

    pendingTasks.delete(message.id);
    if (task.timeoutId !== undefined) window.clearTimeout(task.timeoutId);
    if (message.type === "complete") {
      task.resolve(String(message.value ?? ""));
    } else {
      task.reject(new Error(String(message.value ?? "Python task failed.")));
    }
  };

  worker.onerror = (event: ErrorEvent) => {
    event.preventDefault();
    worker.terminate();
    rejectWorkerTasks(worker, new Error(event.message || "The Python task worker stopped unexpectedly."));
  };

  worker.onmessageerror = () => {
    worker.terminate();
    rejectWorkerTasks(worker, new Error("The Python task worker returned an unreadable message."));
  };

  taskWorker = worker;
  return worker;
}

export function runPythonTask(
  code: string,
  options: PythonTaskOptions = {}
): Promise<string> {
  if (typeof code !== "string" || !code.trim()) {
    return Promise.reject(new Error("Enter Python code before running."));
  }
  if (code.length > MAX_TASK_CODE_SIZE) {
    return Promise.reject(new Error("Python code is too large. Maximum size is 500 KB."));
  }
  if (pendingTasks.size >= MAX_PENDING_TASKS) {
    return Promise.reject(new Error("The Python task queue is busy. Wait for a task to finish and try again."));
  }

  const id = nextTaskId++;
  return new Promise<string>((resolve, reject) => {
    pendingTasks.set(id, {
      resolve,
      reject,
      onOutput: options.onOutput,
      onStatus: options.onStatus
    });

    let worker: Worker | null = null;
    try {
      worker = getTaskWorker();
      worker.postMessage({ type: "run", id, code });
    } catch (error) {
      const failure = error instanceof Error ? error : new Error(String(error));
      if (worker) {
        worker.terminate();
        rejectWorkerTasks(worker, failure);
      } else {
        pendingTasks.delete(id);
        reject(failure);
      }
    }
  });
}

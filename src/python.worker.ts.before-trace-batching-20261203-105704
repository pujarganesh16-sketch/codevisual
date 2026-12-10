import { loadPyodide } from "pyodide";

type Runtime = Awaited<ReturnType<typeof loadPyodide>>;

let runtimePromise: Promise<Runtime> | null = null;

let outputSize = 0;
let traceCount = 0;
let outputLimitNotified = false;

const MAX_OUTPUT = 1024 * 1024;
const MAX_TRACES = 5000;
const MAX_TRACE_EVENTS = 5000;
const MAX_CODE_SIZE = 500 * 1024;

function sendOutput(value: string) {
  if (outputSize >= MAX_OUTPUT) {
    if (!outputLimitNotified) {
      outputLimitNotified = true;
      self.postMessage({
        type: "output",
        value: "\n[CODEVISUAL] Output limit reached (1 MB). Further output was suppressed.\n"
      });
    }
    return;
  }

  const remaining = MAX_OUTPUT - outputSize;
  const chunk = value.slice(0, remaining);

  outputSize += chunk.length;

  if (chunk) {
    self.postMessage({ type: "output", value: chunk });
  }

  if (value.length > remaining && !outputLimitNotified) {
    outputLimitNotified = true;
    self.postMessage({
      type: "output",
      value: "\n[CODEVISUAL] Output limit reached (1 MB). Further output was suppressed.\n"
    });
  }
}
async function getRuntime(): Promise<Runtime> {
  if (!runtimePromise) {
    runtimePromise = loadPyodide({
      indexURL: `${self.location.origin}${import.meta.env.BASE_URL}pyodide/`
    });
  }

  return runtimePromise;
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

    self.postMessage({
      type: "trace",
      value: payload
    });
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

self.addEventListener("message", async (event: MessageEvent) => {
  const message = event.data as {
    type: string;
    code?: string;
    debug?: boolean;
  };

  if (message.type !== "run") return;

  outputSize = 0;
  traceCount = 0;
  outputLimitNotified = false;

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
    await loadRequestedPythonPackages(pyodide, code);

    pyodide.setStdout({
      batched: (value: string) => sendOutput(value + "\n")
    });

    pyodide.setStderr({
      batched: (value: string) => sendOutput(value + "\n")
    });

    self.postMessage({
      type: "status",
      value: message.debug
        ? "Preparing Python execution tracing..."
        : "Executing Python..."
    });

    const source = JSON.stringify(code);

    if (message.debug) {
      pyodide.globals.set("__cv_post_trace", sendTrace);

      const tracingCode = `
import sys
import json
import time

__cv_source = ${source}
__cv_namespace = {"__name__": "__main__"}

__cv_previous_by_frame = {}
__cv_trace_count = 0

def __cv_safe_repr(value):
    try:
        return repr(value)[:300]
    except BaseException:
        return "<unavailable>"

def __cv_trace(frame, event, arg):
    global __cv_trace_count

    if frame.f_code.co_filename != "<codevisual>":
        return __cv_trace

    if event not in ("line", "call", "return", "exception"):
        return __cv_trace

    if __cv_trace_count >= ${MAX_TRACES}:
        return __cv_trace

    __cv_trace_count += 1

    frame_id = id(frame)
    values = {}

    # Capture local variables first.
    for key, value in list(frame.f_locals.items())[:80]:
        if not isinstance(key, str):
            continue
        if key.startswith("__"):
            continue
        values[key] = __cv_safe_repr(value)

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
        "kind": event,
        "function": frame.f_code.co_name,
        "changed": changed
    }

    if event == "return":
        payload["returnValue"] = __cv_safe_repr(arg)
        __cv_previous_by_frame.pop(frame_id, None)

    if event == "exception":
        exc_type, exc_value, _ = arg
        payload["exceptionType"] = exc_type.__name__
        payload["exceptionMessage"] = str(exc_value)[:300]

    __cv_post_trace(json.dumps(payload))

    return __cv_trace

sys.settrace(__cv_trace)

try:
    exec(
        compile(__cv_source, "<codevisual>", "exec"),
        __cv_namespace,
        __cv_namespace
    )
finally:
    sys.settrace(None)
`;

      await pyodide.runPythonAsync(tracingCode);

      if (traceCount >= MAX_TRACES) {
        self.postMessage({
          type: "status",
          value: "Trace limit reached. Execution snapshots were capped."
        });
      }
    } else {
      await pyodide.runPythonAsync(
        `exec(compile(${source}, "<codevisual>", "exec"), {"__name__": "__main__"})`
      );
    }

    self.postMessage({
      type: "done",
      success: true
    });

  } catch (error) {
    self.postMessage({
      type: "error",
      value: error instanceof Error
        ? error.message
        : String(error)
    });

    self.postMessage({
      type: "done",
      success: false
    });
  }
});




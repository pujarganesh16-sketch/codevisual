const express = require("express");
const { spawnSync } = require("node:child_process");
const { engineManager } = require("./engine/manager.cjs");
const { createPythonTracer } = require("./engine/debugger.cjs");


const app = express();
const PORT = Number(process.env.PORT) || 3001;
const sessions = new Map();
const MAX_CODE_SIZE = 500 * 1024;
const MAX_OUTPUT_SIZE = 1024 * 1024;
const MAX_SESSIONS = 4;

app.use(express.json({ limit: "600kb" }));

function findPython() {
  const candidates = [];

  if (process.env.PYTHON_EXECUTABLE) {
    candidates.push({
      command: process.env.PYTHON_EXECUTABLE,
      args: ["-c", "import sys; print(sys.executable)"]
    });
  }

  if (process.platform === "win32") {
    candidates.push({
      command: "py",
      args: ["-3", "-c", "import sys; print(sys.executable)"]
    });
  }

  candidates.push(
    {
      command: "python3",
      args: ["-c", "import sys; print(sys.executable)"]
    },
    {
      command: "python",
      args: ["-c", "import sys; print(sys.executable)"]
    }
  );

  for (const candidate of candidates) {
    const result = spawnSync(candidate.command, candidate.args, {
      encoding: "utf8",
      windowsHide: process.platform === "win32",
      timeout: 10000
    });

    if (result.status === 0 && result.stdout?.trim()) {
      return result.stdout.trim();
    }
  }

  throw new Error(
    "Python was not found. Install CPython or set PYTHON_EXECUTABLE."
  );
}
const pythonExecutable = findPython();

function emit(session, type, value) {
  const event = { type, value, time: Date.now() };
  session.events.push(event);

  for (const client of session.clients) {
    if (client.destroyed || client.writableEnded) {
      session.clients.delete(client);
      continue;
    }

    try {
      client.write(`data: ${JSON.stringify(event)}\n\n`);
    } catch {
      session.clients.delete(client);
    }
  }
}

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "CODEVISUAL CPython",
    mode: "local",
    python: pythonExecutable
  });
});

const CODEVISUAL_REAL_PYTHON_TRACER = String.raw`
import sys
import os
import json
import builtins

source_path = os.environ["CV_SOURCE_FILE"]

with open(source_path, "r", encoding="utf-8") as source_file:
    source_code = source_file.read()

source_lines = source_code.splitlines()
trace_count = 0
MAX_TRACE_STEPS = 5000

previous_locals = {}
previous_lines = {}

def safe_value(value):
    try:
        result = repr(value)
    except Exception:
        result = "<unavailable>"
    return result[:240]

def snapshot(frame):
    result = {}
    for name, value in frame.f_locals.items():
        if not name.startswith("__"):
            result[name] = safe_value(value)
    return result

def emit(payload):
    try:
        sys.stderr.write(
            "__CV_TRACE__" +
            json.dumps(payload, separators=(",", ":")) +
            "\n"
        )
        sys.stderr.flush()
    except Exception:
        pass

def indentation(line):
    return len(line) - len(line.lstrip())

def trace_function(frame, event, arg):
    global trace_count

    if frame.f_code.co_filename != source_path:
        return trace_function

    frame_id = id(frame)
    function_name = frame.f_code.co_name
    line_number = frame.f_lineno

    if event == "call":
        if function_name != "<module>" and trace_count < MAX_TRACE_STEPS:
            trace_count += 1
            variables = snapshot(frame)
            previous_locals[frame_id] = variables

            emit({
                "kind": "call",
                "line": line_number,
                "function": function_name,
                "variables": variables,
                "changed": {
                    name: {"before": None, "after": value}
                    for name, value in variables.items()
                }
            })

        return trace_function

    if event == "line":
        if trace_count >= MAX_TRACE_STEPS:
            return trace_function

        trace_count += 1
        variables = snapshot(frame)
        before = previous_locals.get(frame_id, {})
        changed = {}

        for name, value in variables.items():
            old_value = before.get(name)
            if old_value != value:
                changed[name] = {
                    "before": old_value,
                    "after": value
                }

        branch = None
        previous_line = previous_lines.get(frame_id)

        if previous_line and 1 <= previous_line <= len(source_lines):
            previous_source = source_lines[previous_line - 1].strip()

            if previous_source.startswith(("if ", "elif ", "while ")):
                previous_indent = indentation(source_lines[previous_line - 1])
                current_indent = indentation(source_lines[line_number - 1]) if 1 <= line_number <= len(source_lines) else 0
                branch = "condition-true" if current_indent > previous_indent else "condition-false"

        previous_locals[frame_id] = variables
        previous_lines[frame_id] = line_number

        emit({
            "kind": "line",
            "line": line_number,
            "function": function_name,
            "variables": variables,
            "changed": changed,
            "branch": branch
        })

        return trace_function

    if event == "exception":
        if trace_count < MAX_TRACE_STEPS:
            trace_count += 1
            exception_type, exception_value, _ = arg

            emit({
                "kind": "exception",
                "line": line_number,
                "function": function_name,
                "variables": snapshot(frame),
                "exceptionType": getattr(exception_type, "__name__", "Exception"),
                "exceptionMessage": safe_value(exception_value)
            })

        return trace_function

    if event == "return":
        if function_name != "<module>" and trace_count < MAX_TRACE_STEPS:
            trace_count += 1
            variables = snapshot(frame)

            emit({
                "kind": "return",
                "line": line_number,
                "function": function_name,
                "variables": variables,
                "returnValue": safe_value(arg)
            })

        previous_locals.pop(frame_id, None)
        previous_lines.pop(frame_id, None)

    return trace_function

namespace = {
    "__name__": "__main__",
    "__file__": source_path,
    "__builtins__": builtins
}

sys.settrace(trace_function)

try:
    exec(compile(source_code, source_path, "exec"), namespace, namespace)
finally:
    sys.settrace(None)
`;
app.post("/api/python/run", async (req, res) => {
  try {
    const code = req.body?.code;

    if (typeof code !== "string" || !code.trim()) {
      return res.status(400).json({ error: "Python code is required." });
    }

    if (Buffer.byteLength(code, "utf8") > MAX_CODE_SIZE) {
      return res.status(413).json({
        error: "Python code exceeds the 500 KB limit."
      });
    }

    const timeoutMs = Math.max(
      1000,
      Math.min(Number(req.body?.timeoutMs) || 30000, 120000)
    );

    const started = await engineManager.run(code, {
      timeoutMs,
      maxOutputBytes: MAX_OUTPUT_SIZE,
      tracerCode: req.body?.debug === true
        ? createPythonTracer()
        : CODEVISUAL_REAL_PYTHON_TRACER,
      debugger: req.body?.debug === true,
      breakpoints: req.body?.breakpoints
    });

    const id = started.sessionId;

    const session = {
      id,
      events: [],
      clients: new Set(),
      finished: false,
      cleanupTimer: null,
      unsubscribe: null
    };

    sessions.set(id, session);

    function forward(event) {
      if (event.type === "limit") {
        const message = event.value === "timeout"
          ? "\n[CODEVISUAL] Execution timed out.\n"
          : "\n[CODEVISUAL] Output limit exceeded.\n";

        emit(session, "stderr", message);
      }

      emit(session, event.type, event.value);

      if (event.type === "exit") {
        session.finished = true;

        for (const client of session.clients) {
          if (!client.destroyed && !client.writableEnded) {
            client.end();
          }
        }

        session.clients.clear();

        session.cleanupTimer = setTimeout(() => {
          if (session.clients.size === 0) {
            sessions.delete(session.id);
          }
        }, 60000);

        session.cleanupTimer.unref?.();
      }
    }

    // Subscribe before replaying history so no events are lost.
    session.unsubscribe = engineManager.subscribe(id, forward);

    for (const event of engineManager.events(id)) {
      forward(event);
    }

    res.json({
      sessionId: id,
      status: "started",
      python: pythonExecutable,
      timeoutMs
    });
  } catch (error) {
    res.status(500).json({
      error: String(error.message || error)
    });
  }
});

app.get("/api/python/events/:id", (req, res) => {
  const session = sessions.get(req.params.id);

  if (!session) {
    return res.status(404).json({ error: "Python session not found." });
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  session.clients.add(res);

  for (const event of session.events) {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  }

  if (session.finished) {
    res.end();
    session.clients.delete(res);
  }

  req.on("close", () => {
    session.clients.delete(res);
  });
});

app.post("/api/python/input/:id", (req, res) => {
  const session = sessions.get(req.params.id);

  if (!session || session.finished) {
    return res.status(409).json({
      error: "Python process is not waiting for input."
    });
  }

  if (typeof req.body?.input !== "string") {
    return res.status(400).json({ error: "Input must be a string." });
  }

  if (req.body.input.length > 10000) {
    return res.status(413).json({ error: "Input is too long." });
  }

  try {
    engineManager.input(req.params.id, req.body.input);
    res.json({ status: "input-sent" });
  } catch (error) {
    res.status(409).json({
      error: String(error.message || error)
    });
  }
});

app.post("/api/python/stop/:id", (req, res) => {
  const session = sessions.get(req.params.id);

  if (!session || session.finished) {
    return res.status(404).json({
      error: "No active Python process found."
    });
  }

  try {
    engineManager.stop(req.params.id);
    res.json({ status: "stop-requested" });
  } catch (error) {
    res.status(404).json({
      error: String(error.message || error)
    });
  }
});


app.post("/api/python/debug/:id", (req, res) => {
  const session = sessions.get(req.params.id);

  if (!session || session.finished) {
    return res.status(409).json({
      error: "No active Python debug session."
    });
  }

  try {
    const result = engineManager.debug(
      req.params.id,
      req.body
    );

    res.json(result);
  } catch (error) {
    res.status(400).json({
      error: String(error.message || error)
    });
  }
});

app.get("/api/python/metrics", (_req, res) => {
  res.json(engineManager.metrics());
});
app.listen(PORT, "0.0.0.0", () => {
  console.log(`CODEVISUAL CPython server running at http://127.0.0.1:${PORT}`);
  console.log(`Python interpreter: ${pythonExecutable}`);
});




const express = require("express");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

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

function finishSession(session, code, signal) {
  if (session.finished) return;

  session.finished = true;
  session.exitCode = code;
  session.signal = signal;

  if (session.timeout) {
    clearTimeout(session.timeout);
    session.timeout = null;
  }

  emit(session, "exit", { code, signal });

  // End every connected SSE response after delivering the exit event.
  for (const client of session.clients) {
    if (!client.destroyed && !client.writableEnded) {
      client.end();
    }
  }
  session.clients.clear();

  // Keep completed events available briefly for late stream consumers.
  if (session.cleanupTimer) {
    clearTimeout(session.cleanupTimer);
  }

  session.cleanupTimer = setTimeout(() => {
    if (session.finished && session.clients.size === 0) {
      sessions.delete(session.id);
      session.events.length = 0;
    }
  }, 60000);

  session.cleanupTimer.unref?.();

  fs.rm(session.directory, { recursive: true, force: true })
    .catch(() => {});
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
      return res.status(413).json({ error: "Python code exceeds the 500 KB limit." });
    }

    const activeCount = [...sessions.values()].filter(
      (session) => !session.finished
    ).length;

    if (activeCount >= MAX_SESSIONS) {
      return res.status(429).json({ error: "Too many active Python programs." });
    }

    const timeoutMs = Math.max(
      1000,
      Math.min(Number(req.body?.timeoutMs) || 30000, 120000)
    );

    const id = crypto.randomUUID();
    const directory = await fs.mkdtemp(
      path.join(os.tmpdir(), "codevisual-python-")
    );
    const file = path.join(directory, "main.py");

    await fs.writeFile(file, code, "utf8");
    const tracerFile = path.join(directory, "codevisual-tracer.py");
    await fs.writeFile(tracerFile, CODEVISUAL_REAL_PYTHON_TRACER, "utf8");

    const child = spawn(pythonExecutable, ["-u", tracerFile], {
      env: { ...process.env, CV_SOURCE_FILE: file },
      cwd: directory,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"]
    });

    const session = {
      id,
      child,
      directory,
      events: [],
      clients: new Set(),
      finished: false,
      outputBytes: 0,
      timeout: null,
      cleanupTimer: null,
      exitCode: null
    };

    sessions.set(id, session);

    function capture(type, chunk) {
      if (session.finished) return;

      const value = chunk.toString("utf8");
      session.outputBytes += Buffer.byteLength(value, "utf8");

      if (session.outputBytes > MAX_OUTPUT_SIZE) {
        emit(session, "stderr", "\n[CODEVISUAL] Output limit exceeded.\n");
        child.kill();
        return;
      }

      emit(session, type, value);
    }

    child.stdout.on("data", (chunk) => capture("stdout", chunk));
    let traceBuffer = "";

    child.stderr.on("data", (chunk) => {
      traceBuffer += chunk.toString("utf8");

      let newlineIndex;
      while ((newlineIndex = traceBuffer.indexOf("\n")) !== -1) {
        const line = traceBuffer.slice(0, newlineIndex).replace(/\r$/, "");
        traceBuffer = traceBuffer.slice(newlineIndex + 1);

        if (line.startsWith("__CV_TRACE__")) {
          try {
            emit(session, "trace", JSON.parse(line.slice("__CV_TRACE__".length)));
          } catch {
            capture("stderr", Buffer.from(line + "\n"));
          }
        } else {
          capture("stderr", Buffer.from(line + "\n"));
        }
      }
    });

    child.on("error", (error) => {
      emit(session, "error", error.message);
      finishSession(session, 1, null);
    });

    child.on("close", (code, signal) => {
      if (traceBuffer.length > 0) {
        capture("stderr", Buffer.from(traceBuffer));
        traceBuffer = "";
      }
      clearTimeout(session.timeout);
      finishSession(session, code, signal);
    });

    session.timeout = setTimeout(() => {
      if (!session.finished) {
        emit(session, "stderr", "\n[CODEVISUAL] Execution timed out.\n");
        child.kill();
      }
    }, timeoutMs);

    res.json({
      sessionId: id,
      status: "started",
      python: pythonExecutable,
      timeoutMs
    });
  } catch (error) {
    res.status(500).json({ error: String(error.message || error) });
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
    return res.status(409).json({ error: "Python process is not waiting for input." });
  }

  if (typeof req.body?.input !== "string") {
    return res.status(400).json({ error: "Input must be a string." });
  }

  if (req.body.input.length > 10000) {
    return res.status(413).json({ error: "Input is too long." });
  }

  if (!session.child.stdin || session.child.stdin.destroyed || !session.child.stdin.writable) {
    return res.status(409).json({ error: "Python input stream is closed." });
  }

  session.child.stdin.write(req.body.input + "\n", (error) => {
    if (res.headersSent || res.writableEnded) return;

    if (error) {
      return res.status(500).json({ error: "Could not send input to Python." });
    }

    res.json({ status: "input-sent" });
  });
});

app.post("/api/python/stop/:id", (req, res) => {
  const session = sessions.get(req.params.id);

  if (!session || session.finished) {
    return res.status(404).json({ error: "No active Python process found." });
  }

  session.child.kill();
  res.json({ status: "stop-requested" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`CODEVISUAL CPython server running at http://127.0.0.1:${PORT}`);
  console.log(`Python interpreter: ${pythonExecutable}`);
});




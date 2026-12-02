"use strict";

const { EventEmitter } = require("node:events");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

const DEFAULTS = Object.freeze({
  maxCodeBytes: 500 * 1024,
  maxOutputBytes: 1024 * 1024,
  maxTraceEvents: 5000,
  timeoutMs: 30000,
  maxTimeoutMs: 120000,
  maxInputLength: 10000
});

function validateCode(code, limits = DEFAULTS) {
  if (typeof code !== "string") {
    throw new Error("Python source must be a string.");
  }

  if (!code.trim()) {
    throw new Error("Python source is required and cannot be empty.");
  }

  const size = Buffer.byteLength(code, "utf8");
  const maximum = limits.maxCodeBytes || DEFAULTS.maxCodeBytes;

  if (size > maximum) {
    throw new Error("Python source exceeds the configured size limit.");
  }

  return code;
}

function normalizeTimeout(value) {
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return DEFAULTS.timeoutMs;
  }

  return Math.max(
    1000,
    Math.min(Math.floor(parsed), DEFAULTS.maxTimeoutMs)
  );
}

function detectPython() {
  const candidates = [];

  if (process.env.PYTHON_EXECUTABLE) {
    candidates.push({
      command: process.env.PYTHON_EXECUTABLE,
      args: []
    });
  }

  if (process.platform === "win32") {
    candidates.push({
      command: "py",
      args: ["-3"]
    });
  }

  candidates.push(
    { command: "python3", args: [] },
    { command: "python", args: [] }
  );

  for (const candidate of candidates) {
    try {
      const result = spawnSync(
        candidate.command,
        [
          ...candidate.args,
          "-c",
          "import sys; print(sys.executable); print(sys.version.split()[0])"
        ],
        {
          encoding: "utf8",
          windowsHide: true,
          timeout: 10000
        }
      );

      if (result.status !== 0 || !result.stdout) continue;

      const lines = result.stdout.trim().split(/\r?\n/);

      if (!lines[0]) continue;

      return {
        command: candidate.command,
        args: candidate.args,
        executable: lines[0],
        version: lines[1] || "unknown"
      };
    } catch {
      // Try the next available interpreter.
    }
  }

  throw new Error(
    "Python was not found. Install CPython or set PYTHON_EXECUTABLE."
  );
}

function createPythonEnvironment(sourcePath, sourceEnv = process.env) {
  const allowed = [
    "SYSTEMROOT",
    "WINDIR",
    "TEMP",
    "TMP",
    "HOME",
    "USERPROFILE",
    "LANG",
    "LC_ALL"
  ];

  const env = {};
  const pathValue = sourceEnv.PATH ?? sourceEnv.Path;

  if (pathValue !== undefined) {
    env.PATH = pathValue;
  }

  for (const key of allowed) {
    if (sourceEnv[key] !== undefined) {
      env[key] = sourceEnv[key];
    }
  }

  env.PYTHONIOENCODING = "utf-8";
  env.PYTHONUTF8 = "1";
  env.PYTHONDONTWRITEBYTECODE = "1";
  env.CV_SOURCE_FILE = sourcePath;

  return env;
}

function parseTraceLine(line) {
  const prefix = "__CV_TRACE__";

  if (!line.startsWith(prefix)) return null;

  try {
    const event = JSON.parse(line.slice(prefix.length));

    if (!event || typeof event !== "object" || Array.isArray(event)) {
      return null;
    }

    return event;
  } catch {
    return null;
  }
}

async function createWorkspace(code, options = {}) {
  validateCode(code, options.limits || DEFAULTS);

  const root = options.root || os.tmpdir();
  const directory = await fs.mkdtemp(
    path.join(root, "codevisual-engine-")
  );

  const sourcePath = path.join(directory, "main.py");

  try {
    await fs.writeFile(sourcePath, code, "utf8");

    return {
      id: crypto.randomUUID(),
      directory,
      sourcePath
    };
  } catch (error) {
    await fs.rm(directory, {
      recursive: true,
      force: true
    });
    throw error;
  }
}

function startPython(options = {}) {
  const {
    executable,
    args = [],
    sourcePath,
    cwd,
    env = createPythonEnvironment(sourcePath),
    timeoutMs = DEFAULTS.timeoutMs,
    maxOutputBytes = DEFAULTS.maxOutputBytes
  } = options;

  if (!executable || !sourcePath || !cwd) {
    throw new Error(
      "Interpreter, source file, and working directory are required."
    );
  }

  const events = new EventEmitter();
  const timeout = normalizeTimeout(timeoutMs);
  const outputLimit = Math.max(1024, Number(maxOutputBytes) || DEFAULTS.maxOutputBytes);

  const child = spawn(executable, args, {
    cwd,
    env,
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"]
  });

  let outputBytes = 0;
  let finished = false;
  let timedOut = false;
  let outputLimited = false;
  let stderrBuffer = "";
  let timer = null;

  function emitStderrLine(line) {
    if (!line) return;

    const trace = parseTraceLine(line);

    if (trace) {
      events.emit("trace", trace);
    } else {
      events.emit("stderr", line + "\n");
    }
  }

  function flushStderr() {
    if (!stderrBuffer) return;

    const remaining = stderrBuffer;
    stderrBuffer = "";

    for (const line of remaining.split(/\r?\n/)) {
      emitStderrLine(line);
    }
  }

  function finish(result) {
    if (finished) return;

    flushStderr();
    finished = true;

    if (timer) clearTimeout(timer);

    events.emit("exit", result);
  }

  function capture(channel, chunk) {
    if (finished) return;

    outputBytes += chunk.length;

    if (outputBytes > outputLimit) {
      if (!outputLimited) {
        outputLimited = true;
        events.emit("limit", "output");
        child.kill();
      }
      return;
    }

    const value = chunk.toString("utf8");

    if (channel === "stdout") {
      events.emit("stdout", value);
      return;
    }

    stderrBuffer += value;

    const lines = stderrBuffer.split(/\r?\n/);
    stderrBuffer = lines.pop() || "";

    for (const line of lines) {
      emitStderrLine(line);
    }

    // Avoid retaining an unexpectedly large unterminated line.
    if (stderrBuffer.length > 65536) {
      emitStderrLine(stderrBuffer.slice(0, 65536));
      stderrBuffer = stderrBuffer.slice(65536);
    }
  }

  child.stdout.on("data", chunk => capture("stdout", chunk));
  child.stderr.on("data", chunk => capture("stderr", chunk));

  child.stdin.on("error", error => {
    if (!finished) {
      events.emit("inputError", error);
    }
  });

  child.on("error", error => {
    events.emit("error", error);
    finish({
      exitCode: null,
      signal: null,
      error: error.message,
      timedOut
    });
  });

  child.on("close", (code, signal) => {
    finish({
      exitCode: code,
      signal,
      timedOut,
      outputLimited
    });
  });

  timer = setTimeout(() => {
    if (finished) return;

    timedOut = true;
    events.emit("limit", "timeout");
    child.kill();
  }, timeout);

  return {
    child,
    events,

    writeInput(value) {
      if (finished || !child.stdin || !child.stdin.writable) {
        throw new Error("Python input stream is closed.");
      }

      if (
        typeof value !== "string" ||
        value.length > DEFAULTS.maxInputLength
      ) {
        throw new Error("Invalid or oversized Python input.");
      }

      child.stdin.write(value + "\n");
    },

    stop() {
      if (finished) return false;
      return child.kill();
    },

    get finished() {
      return finished;
    },

    get outputBytes() {
      return outputBytes;
    }
  };
}

module.exports = {
  DEFAULTS,
  validateCode,
  normalizeTimeout,
  detectPython,
  createPythonEnvironment,
  parseTraceLine,
  createWorkspace,
  startPython
};

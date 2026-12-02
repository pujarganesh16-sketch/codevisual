"use strict";

const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const EventEmitter = require("node:events");

const DEFAULTS = Object.freeze({
  maxCodeBytes: 500 * 1024,
  maxOutputBytes: 1024 * 1024,
  maxTraceSteps: 5000,
  timeoutMs: 30000,
  maxTimeoutMs: 120000
});

function validateCode(code, limits = DEFAULTS) {
  if (typeof code !== "string" || !code.trim()) {
    throw new Error("Python source code is required.");
  }

  if (Buffer.byteLength(code, "utf8") > limits.maxCodeBytes) {
    throw new Error("Python source exceeds the configured size limit.");
  }

  return code;
}

function checkExecutable(command, args = ["--version"]) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    timeout: 10000,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"]
  });

  if (result.error || result.status !== 0) return null;

  return {
    command,
    args,
    version: (result.stdout || result.stderr || "").trim()
  };
}

function detectPython(options = {}) {
  const env = options.env || process.env;
  const platform = options.platform || process.platform;

  if (env.PYTHON_EXECUTABLE) {
    const configured = checkExecutable(env.PYTHON_EXECUTABLE);

    if (configured) return configured;

    throw new Error(
      "PYTHON_EXECUTABLE is configured but cannot execute: " +
      env.PYTHON_EXECUTABLE
    );
  }

  const candidates = platform === "win32"
    ? [
        { command: "py", args: ["-3", "--version"] },
        { command: "python", args: ["--version"] },
        { command: "python3", args: ["--version"] }
      ]
    : [
        { command: "python3", args: ["--version"] },
        { command: "python", args: ["--version"] }
      ];

  for (const candidate of candidates) {
    const result = checkExecutable(candidate.command, candidate.args);

    if (result) {
      return {
        command: candidate.command,
        args: candidate.args.slice(0, -1),
        version: result.version
      };
    }
  }

  throw new Error(
    "No working CPython interpreter was found. Install Python or configure PYTHON_EXECUTABLE."
  );
}

function createPythonEnvironment(sourcePath, base = process.env) {
  const allowed = [
    "PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP",
    "HOME", "USERPROFILE", "LANG", "LC_ALL"
  ];

  const env = {};

  for (const key of allowed) {
    if (base[key] !== undefined) env[key] = base[key];
  }

  env.PYTHONIOENCODING = "utf-8";
  env.PYTHONUTF8 = "1";
  env.PYTHONDONTWRITEBYTECODE = "1";
  env.CV_SOURCE_FILE = sourcePath;

  return env;
}

function normalizeTimeout(value) {
  const number = Number(value) || DEFAULTS.timeoutMs;

  return Math.max(
    1000,
    Math.min(number, DEFAULTS.maxTimeoutMs)
  );
}

function parseTraceLine(line) {
  const prefix = "__CV_TRACE__";

  if (!line.startsWith(prefix)) return null;

  try {
    const event = JSON.parse(line.slice(prefix.length));

    if (!event || typeof event !== "object") return null;

    return event;
  } catch {
    return null;
  }
}

async function createWorkspace(code, options = {}) {
  validateCode(code, options.limits || DEFAULTS);

  const root = options.root || os.tmpdir();
  const directory = await fs.promises.mkdtemp(
    path.join(root, "codevisual-engine-")
  );

  const sourcePath = path.join(directory, "main.py");

  try {
    await fs.promises.writeFile(sourcePath, code, "utf8");

    return {
      id: crypto.randomUUID(),
      directory,
      sourcePath
    };
  } catch (error) {
    await fs.promises.rm(directory, {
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
    throw new Error("Interpreter, source file, and working directory are required.");
  }

  const events = new EventEmitter();
  const timeout = normalizeTimeout(timeoutMs);

  const child = spawn(executable, [...args], {
    cwd,
    env,
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"]
  });

  let outputBytes = 0;
  let finished = false;
  let timedOut = false;

  function finish(result) {
    if (finished) return;

    finished = true;
    clearTimeout(timer);
    events.emit("exit", result);
  }

  function capture(channel, chunk) {
    if (finished) return;

    outputBytes += Buffer.byteLength(chunk);

    if (outputBytes > maxOutputBytes) {
      events.emit("limit", "output");
      child.kill();
      return;
    }

    const text = chunk.toString("utf8");

    if (channel === "stderr") {
      for (const line of text.split(/\r?\n/)) {
        const trace = parseTraceLine(line);

        if (trace) {
          events.emit("trace", trace);
        } else if (line) {
          events.emit("stderr", line + "\n");
        }
      }
    } else {
      events.emit("stdout", text);
    }
  }

  child.stdout.on("data", chunk => capture("stdout", chunk));
  child.stderr.on("data", chunk => capture("stderr", chunk));

  child.on("error", error => {
    events.emit("error", error);
    finish({ exitCode: null, error: error.message });
  });

  child.on("close", (code, signal) => {
    finish({
      exitCode: code,
      signal,
      timedOut
    });
  });

  const timer = setTimeout(() => {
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

      if (typeof value !== "string" || value.length > 10000) {
        throw new Error("Invalid or oversized Python input.");
      }

      child.stdin.write(value + "\n");
    },

    stop() {
      if (finished) return false;

      child.kill();
      return true;
    },

    get finished() {
      return finished;
    }
  };
}

module.exports = {
  DEFAULTS,
  validateCode,
  detectPython,
  createPythonEnvironment,
  normalizeTimeout,
  parseTraceLine,
  createWorkspace,
  startPython
};

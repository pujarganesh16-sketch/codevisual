"use strict";

const EventEmitter = require("node:events");
const core = require("./core.cjs");

function createEngineManager(options = {}) {
  const sessions = new Map();
  const maxSessions = options.maxSessions || 4;

  async function run(code, settings = {}) {
    core.validateCode(code);

    const active = [...sessions.values()].filter(
      session => !session.finished
    ).length;

    if (active >= maxSessions) {
      throw new Error("Maximum active Python sessions reached.");
    }

    const interpreter = core.detectPython();
    const workspace = await core.createWorkspace(code);
    const id = workspace.id;

    let process;

    try {
      process = core.startPython({
        executable: interpreter.command,
        args: [
          ...interpreter.args,
          "-u",
          workspace.sourcePath
        ],
        sourcePath: workspace.sourcePath,
        cwd: workspace.directory,
        timeoutMs: settings.timeoutMs,
        maxOutputBytes: settings.maxOutputBytes
      });
    } catch (error) {
      await require("node:fs/promises").rm(workspace.directory, {
        recursive: true,
        force: true
      });
      throw error;
    }

    let resolveDone;

    const session = {
      id,
      workspace,
      process,
      events: [],
      stdout: "",
      stderr: "",
      traces: [],
      finished: false,
      exitCode: null,
      createdAt: Date.now(),
      done: new Promise(resolve => {
        resolveDone = resolve;
      })
    };

    sessions.set(id, session);

    function record(type, value) {
      const event = {
        type,
        value,
        timestamp: Date.now()
      };

      session.events.push(event);

      if (type === "stdout") session.stdout += value;
      if (type === "stderr") session.stderr += value;
      if (type === "trace") session.traces.push(value);

      if (session.events.length > 10000) {
        session.events.splice(0, 1000);
      }
    }

    process.events.on("stdout", value => record("stdout", value));
    process.events.on("stderr", value => record("stderr", value));
    process.events.on("trace", value => record("trace", value));
    process.events.on("limit", value => record("limit", value));
    process.events.on("error", error => record("error", error.message));

    process.events.on("exit", result => {
      session.finished = true;
      session.exitCode = result.exitCode;
      record("exit", result);
      resolveDone(result);

      require("node:fs/promises").rm(workspace.directory, {
        recursive: true,
        force: true
      }).catch(() => {});
    });

    return {
      sessionId: id,
      interpreter: interpreter.version
    };
  }

  function get(id) {
    return sessions.get(id) || null;
  }

  function input(id, value) {
    const session = get(id);

    if (!session || session.finished) {
      throw new Error("Python session not found or already finished.");
    }

    session.process.writeInput(value);
    return { status: "input-sent" };
  }

  function stop(id) {
    const session = get(id);

    if (!session || session.finished) {
      throw new Error("No active Python session found.");
    }

    session.process.stop();
    return { status: "stop-requested" };
  }

  function events(id) {
    const session = get(id);

    if (!session) {
      throw new Error("Python session not found.");
    }

    return session.events.slice();
  }

  function status(id) {
    const session = get(id);

    if (!session) return null;

    return {
      sessionId: session.id,
      finished: session.finished,
      exitCode: session.exitCode,
      outputBytes: Buffer.byteLength(session.stdout + session.stderr),
      traceCount: session.traces.length,
      ageMs: Date.now() - session.createdAt
    };
  }

  function wait(id) {
    const session = get(id);

    if (!session) {
      return Promise.reject(new Error("Python session not found."));
    }

    return session.done;
  }

  function list() {
    return [...sessions.values()].map(session => status(session.id));
  }

  return {
    run,
    get,
    input,
    stop,
    events,
    status,
    wait,
    list
  };
}

module.exports = {
  createEngineManager,
  engineManager: createEngineManager()
};

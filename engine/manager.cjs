"use strict";

const { EventEmitter } = require("node:events");
const fs = require("node:fs/promises");
const core = require("./core.cjs");
const { createDebugBridge } = require("./debugger.cjs");

function createEngineManager(options = {}) {
  const sessions = new Map();

  const maxSessions = Math.max(
    1,
    Number(options.maxSessions) || 4
  );

  const maxEvents = Math.max(
    100,
    Number(options.maxEvents) || 10000
  );

  const maxTraceEvents = Math.max(
    100,
    Number(options.maxTraceEvents) || 5000
  );

  const retentionMs = Math.max(
    10000,
    Number(options.retentionMs) || 300000
  );

  let pendingRuns = 0;

  function appendBounded(current, addition, maximumBytes) {
    const combined = Buffer.concat([
      Buffer.from(current, "utf8"),
      Buffer.from(addition, "utf8")
    ]);

    if (combined.length <= maximumBytes) {
      return combined.toString("utf8");
    }

    return combined.subarray(
      combined.length - maximumBytes
    ).toString("utf8");
  }

  async function run(code, settings = {}) {
    core.validateCode(code);

    const active = [...sessions.values()].filter(
      session => !session.finished
    ).length;

    if (active + pendingRuns >= maxSessions) {
      throw new Error("Maximum active Python sessions reached.");
    }

    // Reserve a slot before any asynchronous work.
    pendingRuns += 1;

    let workspace;
    let debugBridge = null;

    try {
      if (settings.debugger === true) {
        debugBridge = await createDebugBridge({
          breakpoints: settings.breakpoints
        });
      }

      const interpreter = core.detectPython();
      workspace = await core.createWorkspace(code);

      let executionPath = workspace.sourcePath;

      if (typeof settings.tracerCode === "string") {
        executionPath = require("node:path").join(
          workspace.directory,
          "codevisual-tracer.py"
        );

        await fs.writeFile(
          executionPath,
          settings.tracerCode,
          "utf8"
        );
      }

      const process = core.startPython({
        executable: interpreter.command,
        args: [
          ...interpreter.args,
          "-u",
          executionPath
        ],
        sourcePath: workspace.sourcePath,
        cwd: workspace.directory,
        env: {
          ...core.createPythonEnvironment(workspace.sourcePath),
          CV_SOURCE_FILE: workspace.sourcePath,
          ...(debugBridge ? debugBridge.env : {})
        },
        timeoutMs: settings.timeoutMs,
        maxOutputBytes: settings.maxOutputBytes
      });

      let resolveDone;

      const session = {
        id: workspace.id,
        debugBridge,
        workspace,
        process,
        events: [],
        emitter: new EventEmitter(),
        stdout: "",
        stderr: "",
        traces: [],
        finished: false,
        exitCode: null,
        outputBytes: 0,
        createdAt: Date.now(),
        completedAt: null,
        cleanupTimer: null,
        done: new Promise(resolve => {
          resolveDone = resolve;
        })
      };

      sessions.set(session.id, session);

      function record(type, value) {
        const event = {
          type,
          value,
          time: Date.now()
        };

        session.events.push(event);

        if (session.events.length > maxEvents) {
          session.events.splice(
            0,
            session.events.length - maxEvents
          );
        }

        if (type === "stdout") {
          session.stdout = appendBounded(
            session.stdout,
            value,
            core.DEFAULTS.maxOutputBytes
          );
        }

        if (type === "stderr") {
          session.stderr = appendBounded(
            session.stderr,
            value,
            core.DEFAULTS.maxOutputBytes
          );
        }

        if (type === "trace") {
          session.traces.push(value);

          if (session.traces.length > maxTraceEvents) {
            session.traces.splice(
              0,
              session.traces.length - maxTraceEvents
            );
          }
        }

        session.outputBytes = process.outputBytes;
        session.emitter.emit("event", event);
      }

      process.events.on("stdout", value => record("stdout", value));
      process.events.on("stderr", value => record("stderr", value));
      process.events.on("trace", value => record("trace", value));
      process.events.on("limit", value => record("limit", value));
      process.events.on("error", error => record("error", error.message));

      process.events.on("inputError", error => {
        record("error", "Input stream: " + error.message);
      });

      if (debugBridge) {
        debugBridge.on("message", value => {
          record("debug", value);
        });
      }

      process.events.on("exit", result => {
        if (debugBridge) debugBridge.close();

        session.finished = true;
        session.exitCode = result.exitCode;
        session.completedAt = Date.now();

        record("exit", result);
        resolveDone(result);

        session.cleanupTimer = setTimeout(() => {
          sessions.delete(session.id);
          session.emitter.removeAllListeners();
          session.events.length = 0;
          session.traces.length = 0;
          session.stdout = "";
          session.stderr = "";

          fs.rm(workspace.directory, {
            recursive: true,
            force: true
          }).catch(() => {});
        }, retentionMs);

        session.cleanupTimer.unref?.();
      });

      return {
        sessionId: session.id,
        interpreter: interpreter.version
      };
    } catch (error) {
      if (debugBridge) debugBridge.close();

      if (workspace) {
        await fs.rm(workspace.directory, {
          recursive: true,
          force: true
        }).catch(() => {});
      }

      throw error;
    } finally {
      pendingRuns -= 1;
    }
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

  function debug(id, command) {
    const session = get(id);

    if (!session || session.finished || !session.debugBridge) {
      throw new Error("No active debug session found.");
    }

    const payload = typeof command === "string"
      ? { command }
      : command;

    const allowed = [
      "continue",
      "stepInto",
      "stepOver",
      "stepOut",
      "setBreakpoints"
    ];

    if (!payload || !allowed.includes(payload.command)) {
      throw new Error("Unsupported debugger command.");
    }

    if (payload.command === "setBreakpoints") {
      if (
        !Array.isArray(payload.breakpoints) ||
        payload.breakpoints.length > 5000 ||
        !payload.breakpoints.every(
          value => Number.isInteger(value) && value > 0
        )
      ) {
        throw new Error("Invalid breakpoint list.");
      }
    }

    return session.debugBridge.send(payload);
  }

  function events(id) {
    const session = get(id);

    if (!session) {
      throw new Error("Python session not found.");
    }

    return session.events.slice();
  }

  function subscribe(id, listener) {
    const session = get(id);

    if (!session) {
      throw new Error("Python session not found.");
    }

    session.emitter.on("event", listener);

    return () => {
      session.emitter.off("event", listener);
    };
  }

  function status(id) {
    const session = get(id);

    if (!session) return null;

    return {
      sessionId: session.id,
      finished: session.finished,
      exitCode: session.exitCode,
      outputBytes: session.outputBytes,
      traceCount: session.traces.length,
      eventCount: session.events.length,
      ageMs: Date.now() - session.createdAt,
      runtimeMs: session.completedAt
        ? session.completedAt - session.createdAt
        : Date.now() - session.createdAt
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
    return [...sessions.values()].map(
      session => status(session.id)
    );
  }

  function metrics() {
    const active = [...sessions.values()].filter(
      session => !session.finished
    ).length;

    return {
      activeSessions: active,
      pendingRuns,
      retainedSessions: sessions.size,
      maxSessions,
      maxEvents,
      maxTraceEvents
    };
  }

  return {
    run,
    get,
    input,
    stop,
    debug,
    events,
    subscribe,
    status,
    wait,
    list,
    metrics
  };
}

module.exports = {
  createEngineManager,
  engineManager: createEngineManager()
};

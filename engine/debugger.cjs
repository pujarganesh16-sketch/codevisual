"use strict";

const net = require("node:net");
const crypto = require("node:crypto");
const { EventEmitter } = require("node:events");

async function createDebugBridge(options = {}) {
  const emitter = new EventEmitter();
  const token = crypto.randomBytes(32).toString("hex");

  const breakpoints = Array.isArray(options.breakpoints)
    ? options.breakpoints.filter(
        value => Number.isInteger(value) && value > 0
      )
    : [];

  let socket = null;
  let authenticated = false;
  let buffer = "";

  let resolveConnected;

  const connected = new Promise(resolve => {
    resolveConnected = resolve;
  });

  const server = net.createServer(client => {
    if (socket && !socket.destroyed) {
      client.destroy();
      return;
    }

    socket = client;
    client.setEncoding("utf8");

    client.on("data", chunk => {
      buffer += chunk;

      if (buffer.length > 262144) {
        client.destroy();
        return;
      }

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line) continue;

        let message;

        try {
          message = JSON.parse(line);
        } catch {
          continue;
        }

        if (!authenticated) {
          if (
            message.type !== "hello" ||
            message.token !== token
          ) {
            client.destroy();
            return;
          }

          authenticated = true;
          resolveConnected(true);
          emitter.emit("connected");
          continue;
        }

        emitter.emit("message", message);
      }
    });

    client.on("close", () => {
      if (socket === client) {
        socket = null;
        authenticated = false;
      }

      emitter.emit("disconnected");
    });
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();

  return {
    env: {
      CV_DEBUG_HOST: "127.0.0.1",
      CV_DEBUG_PORT: String(address.port),
      CV_DEBUG_TOKEN: token,
      CV_DEBUG_BREAKPOINTS: JSON.stringify(breakpoints)
    },

    connected,

    on(event, listener) {
      emitter.on(event, listener);
    },

    send(command) {
      if (!authenticated || !socket || socket.destroyed) {
        throw new Error("Python debugger is not connected yet.");
      }

      socket.write(JSON.stringify(command) + "\n");

      return { status: "command-sent" };
    },

    close() {
      if (socket && !socket.destroyed) {
        socket.destroy();
      }

      server.close();
      emitter.removeAllListeners();
    }
  };
}

function createPythonTracer() {
  return String.raw`
import sys
import os
import json
import socket

source_path = os.environ["CV_SOURCE_FILE"]

with open(source_path, "r", encoding="utf-8") as source_file:
    source_code = source_file.read()

trace_count = 0
MAX_TRACE_STEPS = 5000

previous_locals = {}
depth = 0
mode = "continue"
target_depth = 0

try:
    breakpoints = set(
        int(value)
        for value in json.loads(
            os.environ.get("CV_DEBUG_BREAKPOINTS", "[]")
        )
        if int(value) > 0
    )
except Exception:
    breakpoints = set()

debug_socket = None
debug_reader = None

try:
    debug_socket = socket.create_connection(
        (
            os.environ["CV_DEBUG_HOST"],
            int(os.environ["CV_DEBUG_PORT"])
        ),
        timeout=5
    )

    debug_socket.settimeout(None)

    debug_socket.sendall(
        (
            json.dumps({
                "type": "hello",
                "token": os.environ["CV_DEBUG_TOKEN"]
            }) + "\n"
        ).encode("utf-8")
    )

    debug_reader = debug_socket.makefile(
        "r",
        encoding="utf-8"
    )

except Exception:
    debug_socket = None
    debug_reader = None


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


def emit_trace(payload):
    try:
        sys.stderr.write(
            "__CV_TRACE__" +
            json.dumps(payload, separators=(",", ":")) +
            "\n"
        )
        sys.stderr.flush()
    except Exception:
        pass


def send_debug(payload):
    if debug_socket is None:
        return

    try:
        debug_socket.sendall(
            (json.dumps(payload) + "\n").encode("utf-8")
        )
    except Exception:
        pass


def receive_command():
    if debug_reader is None:
        return {"command": "continue"}

    while True:
        line = debug_reader.readline()

        if not line:
            return {"command": "continue"}

        try:
            return json.loads(line)
        except Exception:
            continue


def pause_execution(frame, payload, current_depth):
    global mode
    global target_depth
    global breakpoints

    send_debug({
        "type": "paused",
        "line": frame.f_lineno,
        "function": frame.f_code.co_name,
        "depth": current_depth,
        "variables": payload["variables"]
    })

    while True:
        command = receive_command()
        action = command.get("command")

        if action == "setBreakpoints":
            values = command.get("breakpoints", [])

            if isinstance(values, list):
                breakpoints = set(
                    value for value in values
                    if isinstance(value, int) and value > 0
                )

            continue

        if action in (
            "continue",
            "stepInto",
            "stepOver",
            "stepOut"
        ):
            mode = action
            target_depth = current_depth
            return


def trace_function(frame, event, arg):
    global trace_count
    global depth
    global mode

    if frame.f_code.co_filename != source_path:
        return None

    function_name = frame.f_code.co_name
    line_number = frame.f_lineno

    if event == "call":
        depth += 1

        return trace_function

    if event == "line":
        if trace_count >= MAX_TRACE_STEPS:
            return trace_function

        trace_count += 1

        variables = snapshot(frame)
        previous = previous_locals.get(id(frame), {})
        changed = {}

        for name, value in variables.items():
            old_value = previous.get(name)

            if old_value != value:
                changed[name] = {
                    "before": old_value,
                    "after": value
                }

        previous_locals[id(frame)] = variables

        payload = {
            "kind": "line",
            "line": line_number,
            "function": function_name,
            "variables": variables,
            "changed": changed
        }

        emit_trace(payload)

        should_pause = (
            line_number in breakpoints
            or mode == "stepInto"
            or (
                mode == "stepOver"
                and depth <= target_depth
            )
            or (
                mode == "stepOut"
                and depth < target_depth
            )
        )

        if should_pause:
            pause_execution(
                frame,
                payload,
                depth
            )

        return trace_function

    if event == "exception":
        exception_type, exception_value, _ = arg

        emit_trace({
            "kind": "exception",
            "line": line_number,
            "function": function_name,
            "variables": snapshot(frame),
            "exceptionType": getattr(
                exception_type,
                "__name__",
                "Exception"
            ),
            "exceptionMessage": safe_value(exception_value)
        })

        return trace_function

    if event == "return":
        if function_name != "<module>":
            emit_trace({
                "kind": "return",
                "line": line_number,
                "function": function_name,
                "variables": snapshot(frame),
                "returnValue": safe_value(arg)
            })

        previous_locals.pop(id(frame), None)
        depth = max(0, depth - 1)

    return trace_function


namespace = {
    "__name__": "__main__",
    "__file__": source_path,
    "__builtins__": __builtins__
}

sys.settrace(trace_function)

try:
    exec(
        compile(source_code, source_path, "exec"),
        namespace,
        namespace
    )
finally:
    sys.settrace(None)

    if debug_socket is not None:
        try:
            debug_socket.close()
        except Exception:
            pass
`;
}

module.exports = {
  createDebugBridge,
  createPythonTracer
};

"use strict";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const baseURL = "http://127.0.0.1:3001";

let serverProcess = null;
let serverLogs = "";

async function healthCheck() {
  try {
    const response = await fetch(`${baseURL}/api/health`);
    if (!response.ok) return false;
    const data = await response.json();
    return data.service === "CODEVISUAL CPython";
  } catch {
    return false;
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

before(async () => {
  if (await healthCheck()) {
    console.log("Using the existing CODEVISUAL Python API server.");
    return;
  }

  serverProcess = spawn(process.execPath, ["server.cjs"], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true
  });

  serverProcess.stdout.on("data", (chunk) => {
    serverLogs += chunk.toString();
  });

  serverProcess.stderr.on("data", (chunk) => {
    serverLogs += chunk.toString();
  });

  for (let attempt = 0; attempt < 60; attempt++) {
    if (await healthCheck()) {
      console.log("Temporary CODEVISUAL API server started.");
      return;
    }

    if (serverProcess.exitCode !== null) break;
    await delay(250);
  }

  throw new Error(
    `Could not start the Python API server.\n${serverLogs}`
  );
});

after(() => {
  if (serverProcess && serverProcess.exitCode === null) {
    serverProcess.kill();
  }
});

async function startPython(code, timeoutMs = 30000) {
  const response = await fetch(`${baseURL}/api/python/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, timeoutMs })
  });

  const data = await response.json();

  assert.equal(
    response.status,
    200,
    `Python start failed: ${JSON.stringify(data)}`
  );

  assert.ok(data.sessionId, "API did not return a session ID");
  return data;
}

async function sendInput(sessionId, input) {
  const response = await fetch(
    `${baseURL}/api/python/input/${sessionId}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input })
    }
  );

  const data = await response.json();

  assert.equal(
    response.status,
    200,
    `Input request failed: ${JSON.stringify(data)}`
  );
}

async function stopPython(sessionId) {
  const response = await fetch(
    `${baseURL}/api/python/stop/${sessionId}`,
    { method: "POST" }
  );

  assert.equal(response.status, 200, "Python stop request failed");
}

async function collectEvents(sessionId, onEvent = async () => {}) {
  const response = await fetch(
    `${baseURL}/api/python/events/${sessionId}`
  );

  assert.equal(response.status, 200, "Could not open Python event stream");
  assert.ok(response.body, "Python event stream has no response body");

  const decoder = new TextDecoder();
  const reader = response.body.getReader();
  const events = [];
  let buffer = "";

  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;

      buffer += decoder.decode(result.value, { stream: true });

      let boundary;
      while ((boundary = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);

        const data = frame
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim())
          .join("\n");

        if (!data) continue;

        const event = JSON.parse(data);
        events.push(event);
        await onEvent(event);

        if (event.type === "exit") return events;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }

  return events;
}

test("01 - executes ordinary Python and returns real trace events", async () => {
  const session = await startPython(
    [
      "total = 2",
      "for number in range(3):",
      "    total += number",
      "print('STAGE99_TOTAL', total)"
    ].join("\n")
  );

  const events = await collectEvents(session.sessionId);
  const output = events
    .filter((event) => event.type === "stdout")
    .map((event) => event.value)
    .join("");

  const traces = events.filter((event) => event.type === "trace");
  const exit = events.find((event) => event.type === "exit");

  assert.match(output, /STAGE99_TOTAL\s+5/);
  assert.ok(traces.length > 0, "No real Python trace events were received");
  assert.equal(exit?.value?.code, 0);
});

test("02 - accepts multiple interactive Python inputs", async () => {
  const session = await startPython(
    [
      "name = input('Name? ')",
      "age = input('Age? ')",
      "print('STAGE99_RESULT', name, age)"
    ].join("\n")
  );

  let output = "";
  let nameSent = false;
  let ageSent = false;

  const events = await collectEvents(session.sessionId, async (event) => {
    if (event.type !== "stdout") return;

    output += event.value;

    if (!nameSent && output.includes("Name? ")) {
      nameSent = true;
      await sendInput(session.sessionId, "CODEVISUAL");
    }

    if (!ageSent && output.includes("Age? ")) {
      ageSent = true;
      await sendInput(session.sessionId, "99");
    }
  });

  const finalOutput = events
    .filter((event) => event.type === "stdout")
    .map((event) => event.value)
    .join("");

  const exit = events.find((event) => event.type === "exit");

  assert.ok(nameSent, "Python did not request the first input");
  assert.ok(ageSent, "Python did not request the second input");
  assert.match(finalOutput, /STAGE99_RESULT\s+CODEVISUAL\s+99/);
  assert.equal(exit?.value?.code, 0);
});

test("03 - reports Python exceptions and traceback output", async () => {
  const session = await startPython(
    "raise ValueError('STAGE99_EXCEPTION_CHECK')"
  );

  const events = await collectEvents(session.sessionId);
  const errors = events
    .filter((event) => event.type === "stderr")
    .map((event) => event.value)
    .join("");

  const exit = events.find((event) => event.type === "exit");

  assert.match(errors, /Traceback/);
  assert.match(errors, /STAGE99_EXCEPTION_CHECK/);
  assert.notEqual(exit?.value?.code, 0);
});

test("04 - enforces Python execution timeout", async () => {
  const session = await startPython(
    "import time\ntime.sleep(10)",
    1000
  );

  const events = await collectEvents(session.sessionId);
  const errors = events
    .filter((event) => event.type === "stderr")
    .map((event) => event.value)
    .join("");

  assert.match(errors, /Execution timed out/);
  assert.ok(events.some((event) => event.type === "exit"));
});

test("05 - stops a running Python process", async () => {
  const session = await startPython(
    "import time\nprint('STAGE99_STOP_READY', flush=True)\ntime.sleep(10)"
  );

  let stopRequested = false;

  const events = await collectEvents(session.sessionId, async (event) => {
    if (
      !stopRequested &&
      event.type === "stdout" &&
      event.value.includes("STAGE99_STOP_READY")
    ) {
      stopRequested = true;
      await stopPython(session.sessionId);
    }
  });

  assert.ok(stopRequested, "Python process did not reach the stop checkpoint");
  assert.ok(events.some((event) => event.type === "exit"));
});
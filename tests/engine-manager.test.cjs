"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createEngineManager } = require("../engine/manager.cjs");

const manager = createEngineManager();

test("01 - executes real Python through the engine manager", async () => {
  const started = await manager.run(
    "print('CODEVISUAL ENGINE RUNNING')"
  );

  const result = await manager.wait(started.sessionId);
  const session = manager.get(started.sessionId);

  assert.equal(result.exitCode, 0);
  assert.match(session.stdout, /CODEVISUAL ENGINE RUNNING/);
  assert.equal(session.finished, true);
});

test("02 - supports interactive Python input", async () => {
  const started = await manager.run(
    "name = input('Name: ')\nprint('Hello', name)"
  );

  manager.input(started.sessionId, "Ganesh");

  const result = await manager.wait(started.sessionId);
  const session = manager.get(started.sessionId);

  assert.equal(result.exitCode, 0);
  assert.match(session.stdout, /Hello Ganesh/);
});

test("03 - captures Python exceptions", async () => {
  const started = await manager.run(
    "raise ValueError('ENGINE_TEST_ERROR')"
  );

  const result = await manager.wait(started.sessionId);
  const session = manager.get(started.sessionId);

  assert.notEqual(result.exitCode, 0);
  assert.match(session.stderr, /ValueError/);
  assert.match(session.stderr, /ENGINE_TEST_ERROR/);
});

test("04 - exposes session status and events", async () => {
  const started = await manager.run(
    "print('STATUS_TEST')"
  );

  await manager.wait(started.sessionId);

  const status = manager.status(started.sessionId);
  const events = manager.events(started.sessionId);

  assert.equal(status.finished, true);
  assert.ok(events.some(event => event.type === "stdout"));
  assert.ok(events.some(event => event.type === "exit"));
});

test("05 - stops a running Python program", async () => {
  const started = await manager.run(
    "while True:\n    pass",
    { timeoutMs: 10000 }
  );

  await new Promise(resolve => setTimeout(resolve, 300));
  manager.stop(started.sessionId);

  await manager.wait(started.sessionId);

  assert.equal(manager.status(started.sessionId).finished, true);
});
test("06 - executes a Python program containing more than 5000 lines", async () => {
  const lines = [];

  for (let index = 0; index < 6000; index += 1) {
    lines.push(`value_${index} = ${index}`);
  }

  lines.push("print('LARGE_PROGRAM_OK', value_5999)");

  const started = await manager.run(lines.join("\n"), {
    timeoutMs: 30000
  });

  const result = await manager.wait(started.sessionId);
  const session = manager.get(started.sessionId);

  assert.equal(result.exitCode, 0);
  assert.match(session.stdout, /LARGE_PROGRAM_OK 5999/);
});

test("07 - reports engine capacity metrics", () => {
  const metrics = manager.metrics();

  assert.equal(typeof metrics.activeSessions, "number");
  assert.equal(typeof metrics.pendingRuns, "number");
  assert.equal(typeof metrics.retainedSessions, "number");
  assert.ok(metrics.maxSessions >= 1);
});

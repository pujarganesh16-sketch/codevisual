"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const engine = require("../engine/core.cjs");

test("01 - validates Python source", () => {
  assert.equal(engine.validateCode("print('hello')"), "print('hello')");
  assert.throws(() => engine.validateCode("  "), /required/);
});

test("02 - enforces source size limit", () => {
  assert.throws(
    () => engine.validateCode("x".repeat(100), {
      maxCodeBytes: 10
    }),
    /size limit/
  );
});

test("03 - normalizes execution timeouts", () => {
  assert.equal(engine.normalizeTimeout(500), 1000);
  assert.equal(engine.normalizeTimeout(5000), 5000);
  assert.equal(engine.normalizeTimeout(999999), 120000);
});

test("04 - parses real trace events", () => {
  const event = engine.parseTraceLine(
    '__CV_TRACE__{"kind":"line","line":3}'
  );

  assert.equal(event.kind, "line");
  assert.equal(event.line, 3);
  assert.equal(engine.parseTraceLine("ordinary output"), null);
});

test("05 - detects installed Python", () => {
  const python = engine.detectPython();

  assert.ok(python.command);
  assert.ok(python.version);
});

test("06 - builds a restricted Python environment", () => {
  const env = engine.createPythonEnvironment(
    "main.py",
    {
      PATH: "test-path",
      SECRET_API_KEY: "must-not-pass"
    }
  );

  assert.equal(env.PATH, "test-path");
  assert.equal(env.SECRET_API_KEY, undefined);
  assert.equal(env.CV_SOURCE_FILE, "main.py");
  assert.equal(env.PYTHONUTF8, "1");
});

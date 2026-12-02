import { loadPyodide } from "pyodide";
import { readFileSync, existsSync } from "node:fs";

const fail = (message) => {
  console.error("[FAIL] " + message);
  process.exitCode = 1;
};

const pass = (message) => {
  console.log("[PASS] " + message);
};

console.log("\nCODEVISUAL STAGE 9 - PYODIDE ENGINE TEST\n");

const workerPath = "src/python.worker.ts";
const appPath = "src/App.tsx";
const runtimePath = "src/pythonRuntime.ts";

for (const path of [workerPath, appPath, runtimePath]) {
  if (!existsSync(path)) {
    fail("Missing source file: " + path);
  } else {
    pass("Found " + path);
  }
}

if (process.exitCode) process.exit(1);

const worker = readFileSync(workerPath, "utf8");
const app = readFileSync(appPath, "utf8");
const runtime = readFileSync(runtimePath, "utf8");

const workerChecks = [
  ["Pyodide runtime loader", "loadPyodide"],
  ["Python execution", "runPythonAsync"],
  ["Stage 5 trace callback", "__cv_post_trace"],
  ["Stage 7 package loader", "loadRequestedPythonPackages"],
  ["Stage 7 package detection", "detectPythonPackages"],
  ["Stage 8 output protection", "MAX_OUTPUT"],
  ["Stage 8 source size protection", "MAX_CODE_SIZE"],
  ["Stage 8 trace limit", "MAX_TRACE_EVENTS"]
];

for (const [label, marker] of workerChecks) {
  if (worker.includes(marker)) {
    pass(label);
  } else {
    fail("Missing worker feature: " + label);
  }
}

if (app.includes("stopPythonExecution") && app.includes("terminate()")) {
  pass("Studio worker stop and termination handlers");
} else {
  fail("Studio worker stop handling");
}

if (app.includes("type TraceStep")) {
  pass("Execution snapshot type");
} else {
  fail("Execution snapshot type");
}

if (runtime.includes("PYTHON_RUNTIME_CAPABILITIES")) {
  pass("Python runtime capability declaration");
} else {
  fail("Python runtime capability declaration");
}

const publicAssets = [
  "public/pyodide/pyodide-lock.json",
  "public/pyodide/pyodide.asm.mjs",
  "public/pyodide/pyodide.asm.wasm",
  "public/pyodide/python_stdlib.zip"
];

for (const path of publicAssets) {
  if (existsSync(path)) {
    pass("Browser runtime asset: " + path);
  } else {
    fail("Missing browser runtime asset: " + path);
  }
}

if (process.exitCode) {
  console.error("\nStatic verification failed.");
  process.exit(1);
}

console.log("\nLoading actual Pyodide runtime in Node.js...");

const pyodide = await loadPyodide();

console.log("Pyodide version: " + pyodide.version);
pass("Pyodide runtime loaded");

const pythonTests = `
import math
import json

# Classes, inheritance and polymorphism
class Animal:
    def speak(self):
        return "sound"

class Dog(Animal):
    def speak(self):
        return "bark"

assert Dog().speak() == "bark"
assert isinstance(Dog(), Animal)

# Recursion
def factorial(n):
    return 1 if n <= 1 else n * factorial(n - 1)

assert factorial(8) == 40320

# Decorators
def double(fn):
    def wrapper(value):
        return fn(value) * 2
    return wrapper

@double
def calculate(value):
    return value + 5

assert calculate(10) == 30

# Generators
def numbers():
    yield from range(5)

assert list(numbers()) == [0, 1, 2, 3, 4]

# Comprehensions
assert [x*x for x in range(10) if x % 2 == 0] == [0, 4, 16, 36, 64]

# Exceptions
class ValidationError(Exception):
    pass

try:
    raise ValidationError("test")
except ValidationError as error:
    assert str(error) == "test"
else:
    raise AssertionError("Custom exception was not caught")

# Context managers
class Resource:
    def __enter__(self):
        return "ready"
    def __exit__(self, *args):
        return False

with Resource() as resource:
    assert resource == "ready"

# Standard library
assert math.factorial(6) == 720
assert json.loads('{"ok": true}')["ok"] is True

print("All Python compatibility assertions passed.")
`;

await pyodide.runPythonAsync(pythonTests);
pass("Real Pyodide Python compatibility tests");

console.log("\nSTAGE 9 ENGINE TESTS PASSED.");

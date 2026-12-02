
// CODEVISUAL STAGE 4: Browser Python capabilities.
// Pyodide provides CPython-compatible language semantics through WebAssembly.
// Availability of native extensions and OS-specific features is runtime-dependent.
export const PYTHON_RUNTIME_CAPABILITIES = {
  runtime: "Pyodide",
  execution: "Browser WebAssembly",
  languageFeatures: [
    "classes",
    "inheritance",
    "polymorphism",
    "recursion",
    "decorators",
    "generators",
    "iterators",
    "comprehensions",
    "closures",
    "lambda",
    "exception-handling",
    "context-managers",
    "async-await",
    "asyncio"
  ],
  limitations: [
    "Native extensions must be WebAssembly-compatible",
    "Operating-system process access is restricted",
    "Multiprocessing is not generally available"
  ]
} as const;
export async function loadPythonRuntime() {
  const { loadPyodide } = await import("pyodide");

  return loadPyodide({
    indexURL: `${import.meta.env.BASE_URL}pyodide/`
  });
}


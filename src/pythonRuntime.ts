export async function loadPythonRuntime() {
  const { loadPyodide } = await import("pyodide");

  return loadPyodide({
    indexURL: `${import.meta.env.BASE_URL}pyodide/`
  });
}

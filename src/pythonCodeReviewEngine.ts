export type CodeReviewSeverity =
  | "critical"
  | "error"
  | "warning"
  | "suggestion"
  | "information";

export type CodeReviewFindingSource =
  | "syntax"
  | "static"
  | "runtime"
  | "quality"
  | "performance";

export type CodeReviewFinding = {
  id: string;
  title: string;
  severity: CodeReviewSeverity;
  source: CodeReviewFindingSource;
  line: number | null;
  column: number | null;
  snippet: string;
  what: string;
  why: string;
  fix: string;
  correctedExample?: string;
  autoFixed?: boolean;
};

export type PythonReviewAnalysis = {
  filename: string;
  sourceSyntaxValid: boolean;
  correctedSyntaxValid: boolean;
  staticAnalysisCompleted: boolean;
  findings: CodeReviewFinding[];
  correctedCode: string;
  autoFixes: string[];
  notes: string[];
};

export type RuntimeEvidence = {
  filename: string;
  code: string;
  message: string;
};

export type PythonReviewWorkerMessage =
  | { type: "review-status"; requestId: string; value: string }
  | { type: "review-result"; requestId: string; value: PythonReviewAnalysis }
  | { type: "review-error"; requestId: string; value: string };

export type PythonReviewDiffLine = {
  kind: "same" | "added" | "removed";
  oldLine: number | null;
  newLine: number | null;
  text: string;
};

export type PythonReviewDiff = {
  lines: PythonReviewDiffLine[];
  truncated: boolean;
};

const RUNTIME_ERROR_EXPLANATIONS: Record<string, string> = {
  NameError: "Python could not find the named variable or function. Check its spelling, scope, and whether it is defined before it is used.",
  TypeError: "An operation received a value of an incompatible type. Check the values passed to the operator or function.",
  ValueError: "The value has the right general type but is not acceptable for this operation. Validate the input before converting or processing it.",
  IndexError: "A sequence index is outside its valid range. Python indexes start at zero, and the final valid index is one less than the sequence length.",
  KeyError: "The requested dictionary key does not exist. Check the key or use dict.get() when a missing key is an expected case.",
  AttributeError: "The object does not provide the requested attribute or method. Check the object's type and the attribute spelling.",
  ZeroDivisionError: "The program attempted to divide by zero. Check the denominator before performing the division.",
  ImportError: "Python found the module but could not import the requested name. Check the module's available API and the import statement.",
  ModuleNotFoundError: "Python could not locate the requested module. Check its name and whether it is supported by this Pyodide environment.",
  FileNotFoundError: "The program tried to open a file that was not found at the requested path. Check the path and the active project files.",
  RecursionError: "The program exceeded Python's recursion limit. Check for a missing base case or a recursive call that does not make progress.",
  IndentationError: "Python found indentation that does not match the surrounding block. Align the statement with the block it belongs to.",
  SyntaxError: "Python could not parse the statement. Check the reported line for missing punctuation, quotes, brackets, colons, or indentation.",
};

export function createRuntimeFinding(
  evidence: RuntimeEvidence,
): CodeReviewFinding | null {
  const match = evidence.message.match(
    /\b(NameError|TypeError|ValueError|IndexError|KeyError|AttributeError|ZeroDivisionError|ImportError|ModuleNotFoundError|FileNotFoundError|RecursionError|IndentationError|SyntaxError):\s*([^\r\n]*)/m,
  );
  if (!match) return null;

  const errorType = match[1] ?? "Python exception";
  const detail = (match[2] ?? "").trim();
  const location = evidence.message.match(
    /File ["'](?:<codevisual>|<string>|[^"']+)["'], line (\d+)(?:, in [^\r\n]+)?/m,
  );
  const line = location ? Number(location[1]) : null;
  const sourceLines = evidence.code.split(/\r?\n/);
  const snippet =
    line && line >= 1 && line <= sourceLines.length
      ? sourceLines[line - 1] ?? ""
      : "";

  return {
    id: `runtime:${errorType}:${line ?? "unknown"}:${detail}`,
    title: `Observed ${errorType}`,
    severity: "error",
    source: "runtime",
    line,
    column: null,
    snippet,
    what: detail || `${errorType} was reported by the last Python execution.`,
    why:
      RUNTIME_ERROR_EXPLANATIONS[errorType] ??
      "This exception was reported by an actual Python execution. Follow the traceback to the statement that caused it.",
    fix:
      "Inspect the traceback and the values used at this statement. Correct the input, variable, index, key, attribute, or operation that caused the exception.",
  };
}

/**
 * Produces a bounded line-level diff. The LCS table is intentionally capped to
 * prevent a large review result from allocating an unbounded matrix.
 */
export function createPythonReviewDiff(
  original: string,
  corrected: string,
  maxCells = 180_000,
): PythonReviewDiff {
  const oldLines = original.replace(/\r\n?/g, "\n").split("\n");
  const newLines = corrected.replace(/\r\n?/g, "\n").split("\n");

  if (oldLines.length * newLines.length > maxCells) {
    let prefix = 0;
    while (
      prefix < oldLines.length &&
      prefix < newLines.length &&
      oldLines[prefix] === newLines[prefix]
    ) {
      prefix += 1;
    }

    let suffix = 0;
    while (
      suffix < oldLines.length - prefix &&
      suffix < newLines.length - prefix &&
      oldLines[oldLines.length - 1 - suffix] ===
        newLines[newLines.length - 1 - suffix]
    ) {
      suffix += 1;
    }

    const result: PythonReviewDiffLine[] = [];
    for (let index = 0; index < prefix; index += 1) {
      result.push({
        kind: "same",
        oldLine: index + 1,
        newLine: index + 1,
        text: oldLines[index] ?? "",
      });
    }

    result.push({
      kind: "removed",
      oldLine: prefix + 1,
      newLine: null,
      text: `${Math.max(0, oldLines.length - prefix - suffix)} middle original line(s) omitted from the large-file diff.`,
    });
    result.push({
      kind: "added",
      oldLine: null,
      newLine: prefix + 1,
      text: `${Math.max(0, newLines.length - prefix - suffix)} middle corrected line(s) omitted from the large-file diff.`,
    });

    for (let offset = suffix; offset > 0; offset -= 1) {
      const oldIndex = oldLines.length - offset;
      const newIndex = newLines.length - offset;
      result.push({
        kind: "same",
        oldLine: oldIndex + 1,
        newLine: newIndex + 1,
        text: oldLines[oldIndex] ?? "",
      });
    }
    return { lines: result, truncated: true };
  }

  const rows = oldLines.length + 1;
  const columns = newLines.length + 1;
  const matrix = Array.from({ length: rows }, () =>
    new Uint32Array(columns),
  );

  for (let oldIndex = oldLines.length - 1; oldIndex >= 0; oldIndex -= 1) {
    for (
      let newIndex = newLines.length - 1;
      newIndex >= 0;
      newIndex -= 1
    ) {
      matrix[oldIndex]![newIndex] =
        oldLines[oldIndex] === newLines[newIndex]
          ? (matrix[oldIndex + 1]?.[newIndex + 1] ?? 0) + 1
          : Math.max(
              matrix[oldIndex + 1]?.[newIndex] ?? 0,
              matrix[oldIndex]?.[newIndex + 1] ?? 0,
            );
    }
  }

  const lines: PythonReviewDiffLine[] = [];
  let oldIndex = 0;
  let newIndex = 0;

  while (oldIndex < oldLines.length && newIndex < newLines.length) {
    if (oldLines[oldIndex] === newLines[newIndex]) {
      lines.push({
        kind: "same",
        oldLine: oldIndex + 1,
        newLine: newIndex + 1,
        text: oldLines[oldIndex] ?? "",
      });
      oldIndex += 1;
      newIndex += 1;
      continue;
    }

    const removeScore = matrix[oldIndex + 1]?.[newIndex] ?? 0;
    const addScore = matrix[oldIndex]?.[newIndex + 1] ?? 0;
    if (removeScore >= addScore) {
      lines.push({
        kind: "removed",
        oldLine: oldIndex + 1,
        newLine: null,
        text: oldLines[oldIndex] ?? "",
      });
      oldIndex += 1;
    } else {
      lines.push({
        kind: "added",
        oldLine: null,
        newLine: newIndex + 1,
        text: newLines[newIndex] ?? "",
      });
      newIndex += 1;
    }
  }

  while (oldIndex < oldLines.length) {
    lines.push({
      kind: "removed",
      oldLine: oldIndex + 1,
      newLine: null,
      text: oldLines[oldIndex] ?? "",
    });
    oldIndex += 1;
  }

  while (newIndex < newLines.length) {
    lines.push({
      kind: "added",
      oldLine: null,
      newLine: newIndex + 1,
      text: newLines[newIndex] ?? "",
    });
    newIndex += 1;
  }

  return { lines, truncated: false };
}

export function countReviewFindings(
  findings: CodeReviewFinding[],
): Record<CodeReviewSeverity, number> {
  const counts: Record<CodeReviewSeverity, number> = {
    critical: 0,
    error: 0,
    warning: 0,
    suggestion: 0,
    information: 0,
  };
  for (const finding of findings) counts[finding.severity] += 1;
  return counts;
}

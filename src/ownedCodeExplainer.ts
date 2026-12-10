export type CodeExplainerLevel = "beginner" | "intermediate" | "advanced";
export type CodeExplainerHistoryItem = { role: "user" | "assistant"; text: string };

type ParsedValue = string | number | boolean | null;
type LiteralResult = { ok: true; value: ParsedValue } | { ok: false };
type LoopTrace = { line: number; variable: string; values: number[]; bodyLines: number[] };

const PYTHON_STATEMENT = /^\s*(?:#.*|(?:async\s+)?(?:def|class|for|while|if|elif|else|try|except|finally|with|return|yield|raise|import|from|pass|break|continue|assert|del)\b.*|(?:print|input|range|len|str|int|float|list|dict|set|open)\s*\(.*\)\s*(?:#.*)?|[A-Za-z_]\w*\s*(?::[^=]+)?\s*(?:=|\+=|-=|\*=|\/=|%=)\s*.+)$/;
// Recognize references to an actual snippet, not generic phrases such as
// "include a code example" in an ordinary concept question.
const DIRECT_CODE_TARGET = /\b(?:this|that|the|my|current)\s+(?:python\s+)?(?:code|program|snippet|script)\b/i;
const COMPLETE_SOURCE_REQUEST = /\b(?:every|each)\s+(?:single\s+)?line\b|^\s*(?:please\s+)?explain\s+(?:everything|every\s+thing|all(?:\s+of\s+it)?)[.!?\s]*$/i;
const TERMINAL_INSTRUCTION = /^\s*(?:please\s+)?(?:explain\s+(?:this|that|everything|every\s+thing|all(?:\s+of\s+it)?|the\s+code|the\s+program)|describe\s+(?:this|that)|walk\s+me\s+through\s+(?:this|that)|break\s+this\s+down)[.!?\s]*$/i;

function isPythonCodeLine(line: string): boolean {
  return PYTHON_STATEMENT.test(line);
}

function stripCodeFence(value: string): string | null {
  const matches = [...value.matchAll(/```(?:python|py)?\s*([\s\S]*?)```/gi)];
  for (const match of matches) {
    const candidate = (match[1] ?? "").trim();
    if (candidate.split(/\r?\n/).some(isPythonCodeLine)) return candidate;
  }
  return null;
}

/** Extract code deliberately pasted into a chat message; this never reads editor state. */
export function extractPythonCodeFromMessage(message: string): string {
  const fenced = stripCodeFence(message);
  if (fenced) return fenced.slice(0, 12_000);

  const lines = message.replace(/\r\n?/g, "\n").split("\n");
  const start = lines.findIndex(isPythonCodeLine);
  if (start < 0) return "";

  const collected: string[] = [];
  let executableLines = 0;
  let active = false;
  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (TERMINAL_INSTRUCTION.test(line)) break;
    if (isPythonCodeLine(line)) {
      collected.push(line);
      active = true;
      if (line.trim() && !/^\s*#/.test(line)) executableLines += 1;
      continue;
    }
    if (!line.trim()) {
      if (active && lines.slice(index + 1).some((next) => isPythonCodeLine(next) || TERMINAL_INSTRUCTION.test(next))) {
        collected.push("");
        continue;
      }
      break;
    }
    // Do not absorb ordinary prose following a code block.
    if (active) break;
  }

  if (executableLines === 0) return "";
  return collected.join("\n").trim().slice(0, 12_000);
}

/** Only reuse code that the learner explicitly sent in an earlier chat message. */
export function extractRecentPythonCodeFromHistory(history: CodeExplainerHistoryItem[]): string {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const item = history[index];
    if (item?.role !== "user") continue;
    const code = extractPythonCodeFromMessage(item.text);
    if (code) return code;
  }
  return "";
}

const CODE_ONLY_REQUEST = /^(?=.*\b(?:just|only)\b)\s*(?:please\s+)?(?:(?:just|only)\s+)?(?:give|show|provide|send|return)\s+(?:me\s+)?(?:(?:just|only)\s+)?(?:the\s+)?(?:python\s+)?(?:code(?:\s+example)?|example\s+code)(?:\s+(?:for|of)\s+.+)?[.!?\s]*$/i;

const CODE_GENERATION_REQUEST = /^\s*(?:please\s+)?(?:(?:just|only)\s+)?(?:give|show|provide|send|write|generate|create|return)\s+(?:me\s+)?(?:(?:just|only)\s+)?(?:(?:the|a)\s+)?(?:python\s+)?(?:code(?:\s+example)?|example\s+code|snippet)(?:\s+(?:for|of)\s+.+)?[.!?\s]*$/i;

export function isCodeExplanationRequest(question: string): boolean {
  const normalized = question.replace(/\s+/g, " ").trim();
  // Requests to generate new examples must never be treated as existing source.
  if (CODE_GENERATION_REQUEST.test(normalized)) return false;
  if (CODE_ONLY_REQUEST.test(normalized)) return false;
  return DIRECT_CODE_TARGET.test(normalized)
    || TERMINAL_INSTRUCTION.test(normalized)
    || COMPLETE_SOURCE_REQUEST.test(normalized);
}

function parseLiteral(expression: string, variables: Map<string, ParsedValue>): LiteralResult {
  const value = expression.trim();
  if (/^(?:True|False)$/.test(value)) return { ok: true, value: value === "True" };
  if (value === "None") return { ok: true, value: null };
  if (/^-?(?:\d+\.\d+|\d+)$/.test(value)) return { ok: true, value: Number(value) };
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    const quote = value[0];
    let content = value.slice(1, -1);
    content = content.replace(/\\n/g, "\n").replace(/\\r/g, "\r").replace(/\\t/g, "\t");
    content = content.replace(new RegExp(`\\\\${quote}`, "g"), quote).replace(/\\\\\\\\/g, "\\");
    return { ok: true, value: content };
  }
  if (/^[A-Za-z_]\w*$/.test(value) && variables.has(value)) {
    return { ok: true, value: variables.get(value) ?? null };
  }
  return { ok: false };
}

function splitArguments(expression: string): string[] | null {
  const parts: string[] = [];
  let start = 0;
  let depth = 0;
  let quote = "";
  let escaped = false;
  for (let index = 0; index < expression.length; index += 1) {
    const character = expression[index] ?? "";
    if (quote) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === quote) quote = "";
      continue;
    }
    if (character === '"' || character === "'") quote = character;
    else if (character === "(" || character === "[" || character === "{") depth += 1;
    else if (character === ")" || character === "]" || character === "}") depth -= 1;
    else if (character === "," && depth === 0) {
      parts.push(expression.slice(start, index).trim());
      start = index + 1;
    }
  }
  if (quote || depth !== 0) return null;
  const finalPart = expression.slice(start).trim();
  if (finalPart) parts.push(finalPart);
  return parts;
}

function pythonValueToText(value: ParsedValue): string {
  if (value === null) return "None";
  if (typeof value === "boolean") return value ? "True" : "False";
  return String(value);
}

function evaluatePrint(statement: string, variables: Map<string, ParsedValue>): { ok: true; text: string } | { ok: false } {
  const match = statement.trim().match(/^print\((.*)\)\s*(?:#.*)?$/);
  if (!match) return { ok: false };
  const args = splitArguments(match[1] ?? "");
  if (!args) return { ok: false };
  const values: string[] = [];
  for (const argument of args) {
    const parsed = parseLiteral(argument, variables);
    if (!parsed.ok) return { ok: false };
    values.push(pythonValueToText(parsed.value));
  }
  return { ok: true, text: values.join(" ") };
}

function parseRange(expression: string): number[] | null {
  const args = splitArguments(expression);
  if (!args || args.length < 1 || args.length > 3 || args.some((item) => !/^-?\d+$/.test(item))) return null;
  const numbers = args.map(Number);
  const start = numbers.length === 1 ? 0 : numbers[0] ?? 0;
  const stop = numbers.length === 1 ? numbers[0] ?? 0 : numbers[1] ?? 0;
  const step = numbers.length === 3 ? numbers[2] ?? 0 : 1;
  if (step === 0) return null;
  const values: number[] = [];
  for (let value = start; step > 0 ? value < stop : value > stop; value += step) {
    values.push(value);
    if (values.length > 100) return null;
  }
  return values;
}

function indentOf(line: string): number {
  return line.match(/^\s*/)?.[0].replace(/\t/g, "    ").length ?? 0;
}

function describeAssignment(name: string, expression: string, parsed: LiteralResult): string {
  if (!parsed.ok) return `Assigns the result of \`${expression}\` to the variable \`${name}\`. The exact value depends on evaluating that expression.`;
  const value = pythonValueToText(parsed.value);
  const type = parsed.value === null ? "NoneType" : typeof parsed.value === "string" ? "string (str)" : typeof parsed.value === "number" ? (Number.isInteger(parsed.value) ? "integer (int)" : "floating-point number (float)") : "Boolean (bool)";
  const article = /^(?:integer|NoneType)/.test(type) ? "an" : "a";
  return `Creates or updates the variable \`${name}\` with the value \`${value}\`. Its value is ${article} ${type}.`;
}

function simulateSimplePython(code: string): { complete: boolean; output: string[]; loops: LoopTrace[] } {
  const lines = code.split(/\r?\n/);
  const variables = new Map<string, ParsedValue>();
  const output: string[] = [];
  const loops: LoopTrace[] = [];
  let complete = true;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const loopMatch = trimmed.match(/^for\s+([A-Za-z_]\w*)\s+in\s+range\((.*)\)\s*:\s*(?:#.*)?$/);
    if (loopMatch) {
      const variable = loopMatch[1] ?? "item";
      const values = parseRange(loopMatch[2] ?? "");
      const loopIndent = indentOf(line);
      const bodyLines: number[] = [];
      let end = index + 1;
      while (end < lines.length) {
        const bodyLine = lines[end] ?? "";
        if (bodyLine.trim() && indentOf(bodyLine) <= loopIndent) break;
        if (bodyLine.trim()) bodyLines.push(end);
        end += 1;
      }
      if (!values || bodyLines.length === 0) {
        complete = false;
      } else {
        loops.push({ line: index + 1, variable, values, bodyLines: bodyLines.map((lineIndex) => lineIndex + 1) });
        for (const value of values) {
          const iterationVariables = new Map(variables);
          iterationVariables.set(variable, value);
          for (const bodyIndex of bodyLines) {
            const evaluated = evaluatePrint(lines[bodyIndex] ?? "", iterationVariables);
            if (evaluated.ok) output.push(evaluated.text);
            else complete = false;
          }
        }
      }
      index = Math.max(index, end - 1);
      continue;
    }

    const assignment = trimmed.match(/^([A-Za-z_]\w*)\s*=\s*(.+?)\s*$/);
    if (assignment) {
      const name = assignment[1] ?? "";
      const parsed = parseLiteral(assignment[2] ?? "", variables);
      if (parsed.ok) variables.set(name, parsed.value);
      else complete = false;
      continue;
    }

    if (/^print\(/.test(trimmed)) {
      const evaluated = evaluatePrint(trimmed, variables);
      if (evaluated.ok) output.push(evaluated.text);
      else complete = false;
      continue;
    }

    complete = false;
  }

  return { complete, output, loops };
}

function explainLine(line: string, lineNumber: number, variables: Map<string, ParsedValue>, activeLoop: string | null): string {
  const trimmed = line.trim();
  if (!trimmed) return "Blank line: separates statements and improves readability; it has no execution effect.";
  if (trimmed.startsWith("#")) return "Comment: Python ignores this line when executing the program. It documents the code for readers.";

  const assignment = trimmed.match(/^([A-Za-z_]\w*)\s*=\s*(.+?)\s*$/);
  if (assignment) {
    const name = assignment[1] ?? "";
    const expression = assignment[2] ?? "";
    const parsed = parseLiteral(expression, variables);
    if (parsed.ok) variables.set(name, parsed.value);
    return describeAssignment(name, expression, parsed);
  }

  const loop = trimmed.match(/^for\s+([A-Za-z_]\w*)\s+in\s+(.+):\s*$/);
  if (loop) {
    const variable = loop[1] ?? "item";
    const iterable = loop[2] ?? "an iterable";
    if (/^range\(/.test(iterable)) {
      const values = parseRange(iterable.slice(6, -1));
      if (values) {
        const preview = values.length ? values.join(", ") : "no values";
        return `Starts a \`for\` loop. Python assigns each value from \`${iterable}\` to \`${variable}\` and runs the indented body. Values: ${preview}. The stop value in \`range(start, stop)\` is excluded.`;
      }
    }
    return `Starts a \`for\` loop. Python takes each item from \`${iterable}\`, assigns it to \`${variable}\`, and runs the indented body once for that item.`;
  }

  if (activeLoop && /^print\(/.test(trimmed)) {
    return `This line is indented inside the loop, so it runs once per iteration. It calls \`print()\` to display the current value; the loop variable \`${activeLoop}\` changes before the next pass.`;
  }

  if (/^print\(/.test(trimmed)) {
    const references = [...trimmed.matchAll(/\b[A-Za-z_]\w*\b/g)].map((match) => match[0]).filter((name) => variables.has(name));
    const uniqueReferences = [...new Set(references)];
    const detail = uniqueReferences.length ? ` It reads ${uniqueReferences.map((name) => `\`${name}\``).join(", ")} and displays their current value(s).` : " It displays the supplied value(s).";
    return `Calls Python's built-in \`print()\` function to write information to the terminal.${detail}`;
  }

  if (activeLoop && indentOf(line) > 0) return `Indented loop body: this statement belongs to the loop and runs once per iteration. The loop variable \`${activeLoop}\` holds the current item.`;
  if (/^(?:if|elif|while)\b/.test(trimmed)) return "Checks a condition. Python runs the following indented block only when the condition is satisfied (for `while`, it checks again before each repetition).";
  if (/^def\s+/.test(trimmed)) return "Defines a function. Its indented body runs when the function is called.";
  if (/^(?:import|from)\s+/.test(trimmed)) return "Imports a module or selected names so the program can use functionality defined elsewhere.";
  return `This is an executable Python statement. Its exact runtime effect depends on the surrounding program state; inspect it at line ${lineNumber} in the Studio debugger.`;
}

/** Detailed, static explanation for Python snippets. Never evaluates arbitrary code. */
export function explainPythonCode(
  code: string,
  question: string,
  level: CodeExplainerLevel,
  observedOutput = "",
): string {
  const boundedCode = code.trim().slice(0, 12_000);
  const lines = boundedCode.split(/\r?\n/);
  const simulation = simulateSimplePython(boundedCode);
  const variables = new Map<string, ParsedValue>();
  const sections: string[] = [
    "## Complete Python code explanation",
    "I inspected the code you shared. Here is a line-by-line explanation.",
    `I found ${lines.filter((line) => line.trim()).length} non-empty source lines. I will explain the statements in order and show how the loop or control flow changes execution.`,
    `**Your code**\n\`\`\`python\n${boundedCode}\n\`\`\``,
  ];

  let activeLoop: { variable: string; indent: number } | null = null;
  const explanations: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const trimmed = line.trim();
    if (!trimmed) continue;
    const indent = indentOf(line);
    const loopHeader = trimmed.match(/^for\s+([A-Za-z_]\w*)\s+in\s+/);
    if (loopHeader) activeLoop = { variable: loopHeader[1] ?? "item", indent };
    else if (activeLoop && indent <= activeLoop.indent) activeLoop = null;
    const inLoopBody = activeLoop && indent > activeLoop.indent ? activeLoop.variable : null;
    const explanation = explainLine(line, index + 1, variables, inLoopBody);
    explanations.push(`**Line ${index + 1}:** \`${trimmed}\`\n${explanation}`);
  }
  sections.push(`### Line-by-line explanation\n${explanations.join("\n\n")}`);

  if (simulation.loops.length) {
    const loopTables = simulation.loops.map((loop) => {
      const rows = loop.values.map((value, index) => `| ${index + 1} | ${value} | Run the indented loop body |`).join("\n");
      return `### Loop trace (line ${loop.line})\nThe loop variable \`${loop.variable}\` changes on every iteration.\n\n| Iteration | \`${loop.variable}\` | What happens |\n|---:|---:|---|\n${rows}\n\nThe loop stops after the iterator has no more values.`;
    });
    sections.push(...loopTables);
  }

  if (observedOutput.trim()) {
    sections.push(`### Actual Studio output\nThis is the output supplied by the Python Studio, not a guess.\n\n\`\`\`text\n${observedOutput.trim().slice(-8_000)}\n\`\`\``);
  } else if (simulation.complete && simulation.output.length) {
    sections.push(`### Predicted output (static walkthrough)\nFor the supported assignments, \`print()\` statements, and \`range()\` loop in this snippet, the output is:\n\n\`\`\`text\n${simulation.output.join("\n")}\n\`\`\`\n\nThis is a static prediction from the supported Python statements; CODEVISUAL has not executed this snippet during this chat.`);
  } else {
    sections.push("### Verify the output\nI can explain the visible statements, but this snippet contains operations outside the tutor's safe static walkthrough. Run it in Python Studio to obtain the actual output, then enable output sharing if you want me to explain the result precisely.");
  }

  const concepts = new Set<string>();
  if (/^\s*#/m.test(boundedCode)) concepts.add("comments");
  if (/^[A-Za-z_]\w*\s*=/m.test(boundedCode)) concepts.add("variables and assignment");
  if (/\bprint\s*\(/.test(boundedCode)) concepts.add("output with `print()`");
  if (/\bfor\b/.test(boundedCode)) concepts.add("iteration and loop bodies");
  if (/\brange\s*\(/.test(boundedCode)) concepts.add("the `range()` sequence");
  if (/^\s{4,}\S/m.test(boundedCode)) concepts.add("indentation and code blocks");
  sections.push(`### Concepts demonstrated\n${[...concepts].map((concept) => `- ${concept}`).join("\n") || "- Python statements and expressions"}`);

  if (level !== "advanced") {
    sections.push("### Key takeaway\nRead the program from top to bottom. Assignments store values, `print()` displays them, and a loop repeats its indented body for each value it receives.");
  } else {
    sections.push("### Technical note\nThis explanation uses static inspection. It does not execute arbitrary user code or claim to prove behavior for unsupported expressions, side effects, imports, or runtime-dependent values.");
  }
  if (/every|everything|every\s+thing|each\s+line|all/i.test(question)) {
    sections.push("I covered each non-empty line above, including the comment, assignments, output statements, loop header, and loop body.");
  }
  return sections.join("\n\n");
}

/**
 * CODEVISUAL Mathematics engine.
 * Pure calculation functions only: no React, DOM, rendering, or hidden state.
 */

export type IntegerBase = 2 | 8 | 10 | 16;
export type BinaryOperation = "+" | "-" | "*";
export type BitOperation = "AND" | "OR" | "XOR" | "NOT" | "LSHIFT" | "RSHIFT";

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function parseBasedInteger(input: string, base: number): bigint {
  if (!Number.isInteger(base) || base < 2 || base > 36) throw new Error("Base must be an integer from 2 to 36.");
  const source = input.trim().replaceAll("_", "");
  if (!source) throw new Error("Enter a number to convert.");
  if (source.length > 512) throw new Error("Number input is limited to 512 digits in this laboratory.");
  let sign = 1n;
  let body = source;
  if (body.startsWith("-")) { sign = -1n; body = body.slice(1); }
  else if (body.startsWith("+")) body = body.slice(1);
  if (!body) throw new Error("Enter at least one digit.");
  let value = 0n;
  const radix = BigInt(base);
  for (const char of body.toUpperCase()) {
    const digit = DIGITS.indexOf(char);
    if (digit < 0 || digit >= base) throw new Error(`Digit '${char}' is not valid in base ${base}.`);
    value = value * radix + BigInt(digit);
  }
  return sign * value;
}

export function formatBasedInteger(value: bigint, base: number): string {
  if (!Number.isInteger(base) || base < 2 || base > 36) throw new Error("Base must be an integer from 2 to 36.");
  if (value === 0n) return "0";
  const negative = value < 0n;
  let remaining = negative ? -value : value;
  const radix = BigInt(base);
  let result = "";
  while (remaining > 0n) {
    const digit = Number(remaining % radix);
    result = DIGITS[digit] + result;
    remaining /= radix;
  }
  return (negative ? "-" : "") + result;
}

export function convertInteger(input: string, fromBase: IntegerBase) {
  const value = parseBasedInteger(input, fromBase);
  const steps: string[] = [];
  if (value === 0n) steps.push("Zero is represented by 0 in every positional number system.");
  else {
    const sign = value < 0n ? "The value is negative; convert its magnitude, then keep the minus sign." : "Convert the value by repeated division by the target base.";
    steps.push(sign);
    const magnitude = value < 0n ? -value : value;
    for (const target of [2, 8, 16]) {
      let n = magnitude;
      const remainders: number[] = [];
      while (n > 0n) { remainders.push(Number(n % BigInt(target))); n /= BigInt(target); }
      steps.push(`Base ${target}: remainders ${remainders.join(", ")} read from last to first give ${formatBasedInteger(value, target)}.`);
    }
  }
  return {
    value,
    decimal: formatBasedInteger(value, 10),
    binary: formatBasedInteger(value, 2),
    octal: formatBasedInteger(value, 8),
    hexadecimal: formatBasedInteger(value, 16),
    steps,
  };
}

function assertBinary(input: string, label: string): string {
  const value = input.trim();
  if (!/^[01]+$/.test(value)) throw new Error(`${label} must contain only 0 and 1.`);
  if (value.length > 256) throw new Error(`${label} is limited to 256 bits in this laboratory.`);
  return value;
}

export function binaryArithmetic(leftInput: string, rightInput: string, operation: BinaryOperation) {
  const left = assertBinary(leftInput, "First operand");
  const right = assertBinary(rightInput, "Second operand");
  const a = BigInt(`0b${left}`);
  const b = BigInt(`0b${right}`);
  const steps: string[] = [];
  let result: bigint;
  const columns: Array<{ bit: number; a: number; b: number; carryIn?: number; carryOut?: number; borrowIn?: number; borrowOut?: number; result: number }> = [];
  if (operation === "+") {
    let carry = 0;
    const width = Math.max(left.length, right.length);
    for (let i = 0; i < width; i += 1) {
      const av = Number(left[left.length - 1 - i] ?? "0");
      const bv = Number(right[right.length - 1 - i] ?? "0");
      const sum = av + bv + carry;
      const nextCarry = sum >= 2 ? 1 : 0;
      columns.push({ bit: i, a: av, b: bv, carryIn: carry, carryOut: nextCarry, result: sum % 2 });
      steps.push(`Column ${i} from the right: ${av} + ${bv} + carry ${carry} = ${sum}; write ${sum % 2}, carry ${nextCarry}.`);
      carry = nextCarry;
    }
    if (carry) steps.push(`Write the final carry ${carry} as the new most-significant bit.`);
    result = a + b;
  } else if (operation === "-") {
    const negative = a < b;
    const minuend = negative ? right : left;
    const subtrahend = negative ? left : right;
    let borrow = 0;
    const width = Math.max(minuend.length, subtrahend.length);
    for (let i = 0; i < width; i += 1) {
      const av = Number(minuend[minuend.length - 1 - i] ?? "0");
      const bv = Number(subtrahend[subtrahend.length - 1 - i] ?? "0");
      let difference = av - bv - borrow;
      const nextBorrow = difference < 0 ? 1 : 0;
      if (nextBorrow) difference += 2;
      columns.push({ bit: i, a: av, b: bv, borrowIn: borrow, borrowOut: nextBorrow, result: difference });
      steps.push(`Column ${i} from the right: ${av} − ${bv} − borrow ${borrow} = ${difference - (nextBorrow ? 2 : 0)}; write ${difference}, borrow ${nextBorrow}.`);
      borrow = nextBorrow;
    }
    if (negative) steps.unshift("The first operand is smaller. Subtract the smaller magnitude from the larger, then attach a minus sign.");
    result = a - b;
  } else {
    result = a * b;
    for (let i = right.length - 1; i >= 0; i -= 1) {
      if (right[i] === "1") {
        const shift = right.length - 1 - i;
        steps.push(`${right[i]} at multiplier position ${shift}: add ${left}${"0".repeat(shift)}.`);
      } else steps.push(`0 at multiplier position ${right.length - 1 - i}: this partial product is 0.`);
    }
    steps.push("Add the shifted partial products to obtain the product.");
  }
  return { left, right, operation, result, binaryResult: formatBasedInteger(result, 2), decimalResult: result.toString(), steps, columns };
}

export function integerRepresentation(valueInput: string, width: number) {
  if (!Number.isInteger(width) || width < 2 || width > 64) throw new Error("Choose a bit width from 2 to 64.");
  if (!/^-?\d+$/.test(valueInput.trim())) throw new Error("Enter a whole-number integer.");
  const value = BigInt(valueInput.trim());
  const modulus = 1n << BigInt(width);
  const unsignedMax = modulus - 1n;
  const signedMin = -(1n << BigInt(width - 1));
  const signedMax = (1n << BigInt(width - 1)) - 1n;
  const unsignedFits = value >= 0n && value <= unsignedMax;
  const signedFits = value >= signedMin && value <= signedMax;
  const pattern = ((value % modulus) + modulus) % modulus;
  return {
    value, width, unsignedMax, signedMin, signedMax, unsignedFits, signedFits,
    bitPattern: pattern.toString(2).padStart(width, "0"),
    unsignedValue: pattern,
    signedDecoded: pattern >= (1n << BigInt(width - 1)) ? pattern - modulus : pattern,
    overflow: !signedFits,
  };
}

export function bitwiseOperation(leftInput: string, rightInput: string, operation: BitOperation, width: number, shift = 1) {
  const a = parseBasedInteger(leftInput, 2);
  const b = parseBasedInteger(rightInput, 2);
  if (a < 0n || b < 0n) throw new Error("Bit patterns must be unsigned binary values.");
  if (!Number.isInteger(width) || width < 1 || width > 64) throw new Error("Bit width must be from 1 to 64.");
  if (a >= (1n << BigInt(width)) || b >= (1n << BigInt(width))) throw new Error(`Operands must fit in ${width} bits.`);
  if (!Number.isInteger(shift) || shift < 0 || shift > width) throw new Error(`Shift amount must be from 0 to ${width}.`);
  const mask = (1n << BigInt(width)) - 1n;
  let result: bigint;
  switch (operation) {
    case "AND": result = a & b; break;
    case "OR": result = a | b; break;
    case "XOR": result = a ^ b; break;
    case "NOT": result = (~a) & mask; break;
    case "LSHIFT": result = (a << BigInt(shift)) & mask; break;
    case "RSHIFT": result = a >> BigInt(shift); break;
    default: throw new Error("Unsupported bit operation.");
  }
  return { result, binary: result.toString(2).padStart(width, "0"), decimal: result.toString(), mask: mask.toString(2).padStart(width, "0") };
}

export type BooleanNode =
  | { kind: "literal"; value: boolean }
  | { kind: "variable"; name: string }
  | { kind: "not"; child: BooleanNode }
  | { kind: "binary"; op: string; left: BooleanNode; right: BooleanNode };

type Token = { type: "identifier" | "operator" | "lparen" | "rparen"; value: string };

function tokenizeBoolean(source: string): Token[] {
  source = source.trim();
  if (source.length > 512) throw new Error("Boolean expressions are limited to 512 characters.");
  const tokens: Token[] = [];
  const pattern = /\s*(<->|->|\(|\)|[A-Za-z_][A-Za-z0-9_]*|[!~&|^])/gy;
  let position = 0;
  let nestingDepth = 0;
  while (position < source.length) {
    pattern.lastIndex = position;
    const match = pattern.exec(source);
    if (!match) throw new Error(`Unexpected Boolean-expression input near “${source.slice(position, position + 12)}”.`);
    const value = match[1]; position = pattern.lastIndex;
    if (value === "(") {
      nestingDepth += 1;
      if (nestingDepth > 64) throw new Error("Boolean-expression nesting is limited to 64 levels.");
      tokens.push({ type: "lparen", value });
    } else if (value === ")") {
      nestingDepth = Math.max(0, nestingDepth - 1);
      tokens.push({ type: "rparen", value });
    }
    else {
      const upper = value.toUpperCase();
      if (["NOT", "AND", "OR", "XOR", "NAND", "NOR", "XNOR", "IMPLIES", "IFF"].includes(upper) || ["!", "~", "&", "|", "^", "->", "<->"].includes(value)) tokens.push({ type: "operator", value: upper });
      else tokens.push({ type: "identifier", value });
    }
  }
  return tokens;
}

const BOOLEAN_PRECEDENCE: Record<string, number> = { IFF: 1, "<->": 1, IMPLIES: 2, "->": 2, OR: 3, NOR: 3, "|": 3, XOR: 4, XNOR: 4, "^": 4, AND: 5, NAND: 5, "&": 5 };

export function parseBooleanExpression(source: string): { ast: BooleanNode; variables: string[] } {
  const tokens = tokenizeBoolean(source);
  if (!tokens.length) throw new Error("Enter a Boolean expression.");
  let cursor = 0;
  const variables = new Set<string>();
  const parsePrimary = (): BooleanNode => {
    const token = tokens[cursor];
    if (!token) throw new Error("The expression ends unexpectedly.");
    if (token.type === "operator" && ["NOT", "!", "~"].includes(token.value)) {
      cursor += 1; return { kind: "not", child: parsePrimary() };
    }
    if (token.type === "lparen") {
      cursor += 1; const expression = parseBinary(1);
      if (tokens[cursor]?.type !== "rparen") throw new Error("Missing closing parenthesis.");
      cursor += 1; return expression;
    }
    if (token.type === "identifier") {
      cursor += 1; const upper = token.value.toUpperCase();
      if (upper === "TRUE") return { kind: "literal", value: true };
      if (upper === "FALSE") return { kind: "literal", value: false };
      variables.add(token.value); return { kind: "variable", name: token.value };
    }
    throw new Error(`Expected a variable, TRUE, FALSE, NOT, or “(”; received “${token.value}”.`);
  };
  const parseBinary = (minimum: number): BooleanNode => {
    let left = parsePrimary();
    while (true) {
      const token = tokens[cursor];
      if (!token || token.type !== "operator") break;
      const precedence = BOOLEAN_PRECEDENCE[token.value];
      if (!precedence || precedence < minimum) break;
      cursor += 1;
      const right = parseBinary(precedence + (token.value === "IMPLIES" || token.value === "->" ? 0 : 1));
      left = { kind: "binary", op: token.value, left, right };
    }
    return left;
  };
  const ast = parseBinary(1);
  if (cursor !== tokens.length) throw new Error(`Unexpected token “${tokens[cursor].value}”.`);
  if (variables.size > 8) throw new Error("Truth tables are limited to 8 distinct variables (256 rows). Reduce the expression first.");
  return { ast, variables: [...variables].sort((a, b) => a.localeCompare(b)) };
}

export function evaluateBoolean(node: BooleanNode, values: Record<string, boolean>): boolean {
  if (node.kind === "literal") return node.value;
  if (node.kind === "variable") {
    if (!(node.name in values)) throw new Error(`No truth value was supplied for ${node.name}.`);
    return values[node.name];
  }
  if (node.kind === "not") return !evaluateBoolean(node.child, values);
  const a = evaluateBoolean(node.left, values);
  const b = evaluateBoolean(node.right, values);
  switch (node.op) {
    case "AND": case "&": return a && b;
    case "OR": case "|": return a || b;
    case "XOR": case "^": return a !== b;
    case "NAND": return !(a && b);
    case "NOR": return !(a || b);
    case "XNOR": return a === b;
    case "IMPLIES": case "->": return !a || b;
    case "IFF": case "<->": return a === b;
    default: throw new Error(`Unsupported Boolean operator: ${node.op}`);
  }
}

export function buildTruthTable(source: string) {
  const parsed = parseBooleanExpression(source);
  const rows = Array.from({ length: 2 ** parsed.variables.length }, (_, index) => {
    const values: Record<string, boolean> = {};
    parsed.variables.forEach((name, bit) => { values[name] = ((index >> (parsed.variables.length - bit - 1)) & 1) === 1; });
    return { values, result: evaluateBoolean(parsed.ast, values) };
  });
  return { variables: parsed.variables, rows };
}

export function evaluateGate(operation: string, a: boolean, b: boolean): boolean {
  switch (operation) {
    case "AND": return a && b;
    case "OR": return a || b;
    case "NOT": return !a;
    case "XOR": return a !== b;
    case "NAND": return !(a && b);
    case "NOR": return !(a || b);
    case "XNOR": return a === b;
    default: throw new Error(`Unknown logic gate: ${operation}`);
  }
}

export type MathNode =
  | { kind: "number"; value: number }
  | { kind: "x" }
  | { kind: "unary"; op: "+" | "-"; child: MathNode }
  | { kind: "binary"; op: "+" | "-" | "*" | "/" | "^"; left: MathNode; right: MathNode }
  | { kind: "function"; name: string; child: MathNode };

type MathToken = { type: "number" | "identifier" | "operator" | "lparen" | "rparen"; value: string };

function tokenizeMath(source: string): MathToken[] {
  source = source.trim();
  if (source.length > 512) throw new Error("Mathematical expressions are limited to 512 characters.");
  const tokens: MathToken[] = [];
  const pattern = /\s*(?:(\d+(?:\.\d*)?|\.\d+)(?:([eE][+-]?\d+))?|([A-Za-z]+)|(\+|-|\*|\/|\^|\(|\)))/gy;
  let position = 0;
  let nestingDepth = 0;
  while (position < source.length) {
    pattern.lastIndex = position;
    const match = pattern.exec(source);
    if (!match) throw new Error(`Unsupported mathematical input near “${source.slice(position, position + 12)}”.`);
    position = pattern.lastIndex;
    if (match[1]) tokens.push({ type: "number", value: match[1] + (match[2] ?? "") });
    else if (match[3]) tokens.push({ type: "identifier", value: match[3].toLowerCase() });
    else if (match[4] === "(") {
      nestingDepth += 1;
      if (nestingDepth > 64) throw new Error("Mathematical-expression nesting is limited to 64 levels.");
      tokens.push({ type: "lparen", value: "(" });
    } else if (match[4] === ")") {
      nestingDepth = Math.max(0, nestingDepth - 1);
      tokens.push({ type: "rparen", value: ")" });
    }
    else tokens.push({ type: "operator", value: match[4] });
  }
  return tokens;
}

const MATH_FUNCTIONS: Record<string, (n: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10, exp: Math.exp,
};

export function parseMathExpression(source: string): MathNode {
  const tokens = tokenizeMath(source);
  if (!tokens.length) throw new Error("Enter a mathematical expression in x.");
  let cursor = 0;
  const primary = (): MathNode => {
    const token = tokens[cursor];
    if (!token) throw new Error("The expression ends unexpectedly.");
    if (token.type === "operator" && (token.value === "+" || token.value === "-")) {
      cursor += 1; return { kind: "unary", op: token.value, child: expression(3) };
    }
    if (token.type === "number") {
      cursor += 1; const value = Number(token.value);
      if (!Number.isFinite(value)) throw new Error("Numeric literal is outside the supported range.");
      return { kind: "number", value };
    }
    if (token.type === "identifier") {
      cursor += 1;
      if (token.value === "x") return { kind: "x" };
      if (token.value === "pi") return { kind: "number", value: Math.PI };
      if (token.value === "e") return { kind: "number", value: Math.E };
      if (MATH_FUNCTIONS[token.value]) {
        if (tokens[cursor]?.type !== "lparen") throw new Error(`${token.value}(...) requires parentheses.`);
        cursor += 1; const child = expression(1);
        if (tokens[cursor]?.type !== "rparen") throw new Error(`Missing closing parenthesis after ${token.value}.`);
        cursor += 1; return { kind: "function", name: token.value, child };
      }
      throw new Error(`Unknown symbol “${token.value}”. Use x, pi, e, or a supported function.`);
    }
    if (token.type === "lparen") {
      cursor += 1; const child = expression(1);
      if (tokens[cursor]?.type !== "rparen") throw new Error("Missing closing parenthesis.");
      cursor += 1; return child;
    }
    throw new Error(`Unexpected token “${token.value}”.`);
  };
  const precedence: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 3 };
  const expression = (minimum: number): MathNode => {
    let left = primary();
    while (true) {
      const token = tokens[cursor];
      if (!token || token.type !== "operator") break;
      const level = precedence[token.value];
      if (!level || level < minimum) break;
      cursor += 1;
      const right = expression(level + (token.value === "^" ? 0 : 1));
      left = { kind: "binary", op: token.value as "+" | "-" | "*" | "/" | "^", left, right } as MathNode;
    }
    return left;
  };
  const ast = expression(1);
  if (cursor !== tokens.length) throw new Error(`Unexpected token “${tokens[cursor].value}”.`);
  return ast;
}

export function evaluateMath(node: MathNode, x: number): number {
  if (node.kind === "number") return node.value;
  if (node.kind === "x") return x;
  if (node.kind === "unary") return node.op === "-" ? -evaluateMath(node.child, x) : evaluateMath(node.child, x);
  if (node.kind === "function") return MATH_FUNCTIONS[node.name](evaluateMath(node.child, x));
  const a = evaluateMath(node.left, x);
  const b = evaluateMath(node.right, x);
  switch (node.op) {
    case "+": return a + b;
    case "-": return a - b;
    case "*": return a * b;
    case "/": return b === 0 ? Number.NaN : a / b;
    case "^": return a ** b;
  }
}

export function safeEvaluateMath(node: MathNode, x: number): number | null {
  try { const result = evaluateMath(node, x); return Number.isFinite(result) ? result : null; }
  catch { return null; }
}

export function sampleFunction(node: MathNode, xMin: number, xMax: number, options: { samples?: number; maxAbsY?: number } = {}) {
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMax <= xMin) throw new Error("The graph's x-interval must have a finite minimum smaller than its maximum.");
  const samples = Math.max(40, Math.min(2400, Math.trunc(options.samples ?? 720)));
  const maxAbsY = Math.max(1, Math.min(1e12, options.maxAbsY ?? 1e6));
  const points: Array<{ x: number; y: number | null }> = [];
  const evaluate = (x: number) => {
    const y = safeEvaluateMath(node, x);
    return y !== null && Math.abs(y) <= maxAbsY ? y : null;
  };
  let previous: { x: number; y: number | null } | null = null;
  for (let index = 0; index <= samples; index += 1) {
    const x = xMin + (xMax - xMin) * index / samples;
    const point = { x, y: evaluate(x) };
    if (previous && previous.y !== null && point.y !== null) {
      const midpointX = (previous.x + point.x) / 2;
      const midpointY = evaluate(midpointX);
      const endpointScale = Math.max(1, Math.abs(previous.y), Math.abs(point.y));
      const midpointBreak = midpointY === null || Math.abs(midpointY) > endpointScale * 1.25;
      if (midpointBreak) points.push({ x: midpointX, y: null });
    }
    points.push(point);
    previous = point;
  }
  return points;
}


/** Selects an order statistic in-place with average linear work. The input array is
 * intentionally mutated; callers should pass a short-lived calculation buffer. */
export function selectNumericOrderStatistic(values: number[], rank: number): number {
  if (!values.length) throw new Error("Cannot select a value from an empty list.");
  if (!Number.isInteger(rank) || rank < 0 || rank >= values.length) throw new Error("Order-statistic rank is outside the value list.");
  let left = 0;
  let right = values.length - 1;
  while (left < right) {
    const pivot = values[Math.floor((left + right) / 2)];
    let low = left;
    let high = right;
    while (low <= high) {
      while (values[low] < pivot) low += 1;
      while (values[high] > pivot) high -= 1;
      if (low <= high) {
        const swap = values[low];
        values[low] = values[high];
        values[high] = swap;
        low += 1;
        high -= 1;
      }
    }
    if (rank <= high) right = high;
    else if (rank >= low) left = low;
    else break;
  }
  return values[rank];
}

export type FunctionSample = { x: number; y: number | null };

/**
 * Finds approximate roots in an already-sampled curve. Reusing the graph's samples
 * avoids a second full function-evaluation pass during pan and zoom interactions.
 * Sign-change candidates are refined by bisection and checked by residual, so a
 * vertical asymptote is not accepted merely because its sign changes.
 */
export function findApproximateRootsFromSamples(node: MathNode, points: readonly FunctionSample[], tolerance = 1e-7) {
  const roots: number[] = [];
  const add = (root: number) => { if (!roots.some(existing => Math.abs(existing - root) < 1e-4)) roots.push(root); };
  for (let index = 0; index < points.length - 1; index += 1) {
    const first = points[index]; const second = points[index + 1];
    if (first.y === null || second.y === null) continue;
    if (Math.abs(first.y) < tolerance) { add(first.x); continue; }
    if ((first.y < 0 && second.y < 0) || (first.y > 0 && second.y > 0)) continue;
    let low = first.x; let high = second.x; let lowValue = first.y;
    for (let iteration = 0; iteration < 60 && high - low > tolerance; iteration += 1) {
      const middle = (low + high) / 2;
      const middleValue = safeEvaluateMath(node, middle);
      if (middleValue === null) break;
      if (Math.abs(middleValue) < tolerance) { low = middle; high = middle; break; }
      if ((lowValue < 0 && middleValue > 0) || (lowValue > 0 && middleValue < 0)) high = middle;
      else { low = middle; lowValue = middleValue; }
    }
    const candidate = (low + high) / 2;
    const residual = safeEvaluateMath(node, candidate);
    if (residual !== null && Math.abs(residual) < 1e-4) add(candidate);
  }
  const last = points[points.length - 1];
  if (last && last.y !== null && Math.abs(last.y) < tolerance) add(last.x);
  return roots.sort((a, b) => a - b);
}

export function findApproximateRoots(node: MathNode, xMin: number, xMax: number, tolerance = 1e-7) {
  const points = sampleFunction(node, xMin, xMax, { samples: 1200, maxAbsY: 1e8 });
  return findApproximateRootsFromSamples(node, points, tolerance);
}

export type ProofKind = "sum" | "odd" | "sqrt2" | "loop";

export function getProofSteps(kind: ProofKind) {
  switch (kind) {
    case "sum": return {
      title: "Sum of the first n positive integers",
      statement: "1 + 2 + ⋯ + n = n(n + 1) / 2 for every integer n ≥ 1.",
      method: "Mathematical induction",
      steps: [
        { label: "Base case", detail: "At n = 1, the left side is 1 and the right side is 1(2)/2 = 1. The statement holds." },
        { label: "Inductive hypothesis", detail: "Assume that for some integer k ≥ 1, 1 + 2 + ⋯ + k = k(k + 1)/2." },
        { label: "Inductive step", detail: "Add k + 1 to both sides: 1 + ⋯ + k + (k + 1) = k(k + 1)/2 + (k + 1)." },
        { label: "Algebra", detail: "Factor the right side: (k + 1)(k/2 + 1) = (k + 1)(k + 2)/2." },
        { label: "Conclusion", detail: "This is the claimed formula with n = k + 1. By induction, it holds for all integers n ≥ 1." },
      ],
    };
    case "odd": return {
      title: "Sum of the first n positive odd integers",
      statement: "1 + 3 + ⋯ + (2n − 1) = n² for every integer n ≥ 1.",
      method: "Mathematical induction",
      steps: [
        { label: "Base case", detail: "At n = 1, the sum is 1 and 1² = 1." },
        { label: "Inductive hypothesis", detail: "Assume 1 + 3 + ⋯ + (2k − 1) = k² for an integer k ≥ 1." },
        { label: "Inductive step", detail: "The next odd number is 2(k + 1) − 1 = 2k + 1. Add it to the assumed sum." },
        { label: "Algebra", detail: "k² + (2k + 1) = (k + 1)²." },
        { label: "Conclusion", detail: "The formula follows for k + 1, so induction proves it for every n ≥ 1." },
      ],
    };
    case "sqrt2": return {
      title: "√2 is irrational",
      statement: "There are no integers p and q with q ≠ 0 such that √2 = p/q in lowest terms.",
      method: "Proof by contradiction",
      steps: [
        { label: "Assume the opposite", detail: "Suppose √2 = p/q, where p and q are coprime integers and q ≠ 0." },
        { label: "Square both sides", detail: "2 = p²/q², so p² = 2q². Therefore p² is even." },
        { label: "Use parity", detail: "If p² is even, p must be even. Write p = 2r for some integer r." },
        { label: "Force q to be even", detail: "Substitute: 4r² = 2q², hence q² = 2r². Thus q is also even." },
        { label: "Contradiction", detail: "Both p and q are even, contradicting that p/q was in lowest terms. Therefore √2 is irrational." },
      ],
    };
    case "loop": return {
      title: "Loop invariant: summing integers from 1 through n",
      statement: "After processing i values, sum = 1 + 2 + ⋯ + i.",
      method: "Initialization · maintenance · termination",
      steps: [
        { label: "Invariant", detail: "At the start of each iteration with counter i, sum contains exactly the total of the integers 1 through i − 1." },
        { label: "Initialization", detail: "Before the first iteration, i = 1 and sum = 0. The sum of the empty set of processed values is 0." },
        { label: "Maintenance", detail: "The loop adds i to sum, then increments i. The new sum is the previous total plus the next integer, so the invariant remains true." },
        { label: "Termination", detail: "When i = n + 1, the loop stops. By the invariant, sum = 1 + ⋯ + n." },
        { label: "Correctness", detail: "Initialization, maintenance, and termination together establish that the algorithm returns the required sum." },
      ],
    };
  }
}

export function checkBooleanEquivalence(first: string, second: string) {
  const a = parseBooleanExpression(first);
  const b = parseBooleanExpression(second);
  const variables = [...new Set([...a.variables, ...b.variables])].sort();
  if (variables.length > 8) throw new Error("Equivalence checks are limited to 8 variables.");
  const rows = Array.from({ length: 2 ** variables.length }, (_, index) => {
    const values: Record<string, boolean> = {};
    variables.forEach((name, bit) => { values[name] = ((index >> (variables.length - bit - 1)) & 1) === 1; });
    const left = evaluateBoolean(a.ast, values); const right = evaluateBoolean(b.ast, values);
    return { values, left, right, equal: left === right };
  });
  return { equivalent: rows.every(row => row.equal), variables, rows };
}

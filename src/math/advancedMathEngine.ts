/**
 * CODEVISUAL advanced mathematics calculation engine.
 * Pure, bounded, deterministic functions. No UI, DOM, timers or hidden state.
 */
import { evaluateMath, safeEvaluateMath, type MathNode } from "./mathEngine.ts";

const MAX_COMBINATORIC_N = 30;
const MAX_FACTOR_INPUT = 1_000_000_000_000n;

function assertInteger(value: number, name: string, min: number, max: number): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}.`);
  }
}

export function factorial(n: number): bigint {
  assertInteger(n, "n", 0, MAX_COMBINATORIC_N);
  let result = 1n;
  for (let value = 2; value <= n; value += 1) result *= BigInt(value);
  return result;
}

export function permutationCount(n: number, r: number, repetition = false): bigint {
  assertInteger(n, "Number of objects", 0, MAX_COMBINATORIC_N);
  assertInteger(r, "Selection size", 0, MAX_COMBINATORIC_N);
  if (!repetition && r > n) return 0n;
  if (repetition) return BigInt(n) ** BigInt(r);
  let result = 1n;
  for (let value = n - r + 1; value <= n; value += 1) result *= BigInt(value);
  return result;
}

export function combinationCount(n: number, r: number, repetition = false): bigint {
  assertInteger(n, "Number of objects", 0, MAX_COMBINATORIC_N);
  assertInteger(r, "Selection size", 0, MAX_COMBINATORIC_N);
  if (repetition) {
    if (n === 0) return r === 0 ? 1n : 0n;
    const total = n + r - 1;
    if (r === 0) return 1n;
    const k = Math.min(r, total - r);
    let result = 1n;
    for (let index = 1; index <= k; index += 1) result = (result * BigInt(total - k + index)) / BigInt(index);
    return result;
  }
  if (r > n) return 0n;
  const k = Math.min(r, n - r);
  let result = 1n;
  for (let i = 1; i <= k; i += 1) result = (result * BigInt(n - k + i)) / BigInt(i);
  return result;
}

export type ArrangementMode = "permutation" | "combination" | "permutation-repeat" | "combination-repeat";
export function generateArrangementSamples(n: number, r: number, mode: ArrangementMode, limit = 16): string[][] {
  assertInteger(n, "Number of objects", 0, 12);
  assertInteger(r, "Selection size", 0, 12);
  assertInteger(limit, "Display limit", 1, 100);
  const repeated = mode.endsWith("repeat");
  const isPermutation = mode.startsWith("permutation");
  if (!repeated && r > n) return [];
  const labels = Array.from({ length: n }, (_, index) => String.fromCharCode(65 + index));
  const results: string[][] = [];
  const chosen: string[] = [];
  const visit = (start: number, used: boolean[]) => {
    if (results.length >= limit) return;
    if (chosen.length === r) { results.push([...chosen]); return; }
    for (let index = isPermutation ? 0 : start; index < n; index += 1) {
      if (!repeated && isPermutation && used[index]) continue;
      chosen.push(labels[index]);
      if (!repeated && isPermutation) used[index] = true;
      visit(isPermutation ? 0 : repeated ? index : index + 1, used);
      if (!repeated && isPermutation) used[index] = false;
      chosen.pop();
      if (results.length >= limit) return;
    }
  };
  visit(0, Array(n).fill(false));
  return results;
}

export function pascalTriangle(rows: number): bigint[][] {
  assertInteger(rows, "Rows", 1, 30);
  const result: bigint[][] = [];
  for (let row = 0; row < rows; row += 1) {
    const values: bigint[] = [1n];
    for (let column = 1; column <= row; column += 1) {
      values.push(column === row ? 1n : result[row - 1][column - 1] + result[row - 1][column]);
    }
    result.push(values);
  }
  return result;
}

export type SequenceKind = "fibonacci" | "arithmetic" | "geometric";
export function generateSequence(kind: SequenceKind, count: number, first = 0, second = 1): number[] {
  assertInteger(count, "Term count", 1, 60);
  if (![first, second].every(Number.isFinite)) throw new Error("Sequence starting values must be finite numbers.");
  const result: number[] = [];
  if (kind === "fibonacci") {
    result.push(first);
    if (count > 1) result.push(second);
    while (result.length < count) {
      const next = result[result.length - 1] + result[result.length - 2];
      if (!Number.isFinite(next)) throw new Error("The next term exceeds the finite numeric range.");
      result.push(next);
    }
  } else if (kind === "arithmetic") {
    for (let index = 0; index < count; index += 1) {
      const value = first + index * second;
      if (!Number.isFinite(value)) throw new Error("The next term exceeds the finite numeric range.");
      result.push(value);
    }
  } else {
    for (let index = 0; index < count; index += 1) {
      const value = first * second ** index;
      if (!Number.isFinite(value)) throw new Error("The next term exceeds the finite numeric range.");
      result.push(value);
    }
  }
  return result;
}

function fibonacciValue(n: number): bigint {
  let previous = 0n; let current = 1n;
  for (let index = 0; index < n; index += 1) [previous, current] = [current, previous + current];
  return previous;
}

export function fibonacciComparison(n: number) {
  assertInteger(n, "Fibonacci index", 0, 90);
  const value = fibonacciValue(n);
  const callCounts: bigint[] = [1n, 1n];
  for (let index = 2; index <= n; index += 1) callCounts[index] = 1n + callCounts[index - 1] + callCounts[index - 2];
  const naiveCalls = callCounts[n] ?? 1n;
  const memoizedCalls = n <= 1 ? 1 : n + 1;
  const table = Array.from({ length: n + 1 }, (_, index) => fibonacciValue(index));
  const tree: Array<{ id: number; parent: number | null; n: number; cached: boolean }> = [];
  let id = 0;
  const add = (term: number, parent: number | null) => {
    if (tree.length >= 127) return;
    const currentId = id++;
    tree.push({ id: currentId, parent, n: term, cached: false });
    if (term > 1 && tree.length < 127) {
      add(term - 1, currentId);
      if (tree.length < 127) add(term - 2, currentId);
    }
  };
  add(n, null);
  return { n, value, naiveCalls, memoizedCalls, tabulationCells: n + 1, table, tree, treeCapped: naiveCalls > BigInt(tree.length) };
}

export function recursionTreeFor(n: number, branching: number, levels: number, limit = 127) {
  assertInteger(n, "Problem size", 1, 1_000_000);
  assertInteger(branching, "Branching factor", 1, 4);
  assertInteger(levels, "Levels", 0, 12);
  assertInteger(limit, "Node display limit", 1, 500);
  const nodes: Array<{ id: number; parent: number | null; level: number; size: number }> = [];
  const queue = [{ id: 0, parent: null as number | null, level: 0, size: n }];
  let nextId = 1;
  let capped = false;
  while (queue.length && nodes.length < limit) {
    const node = queue.shift()!;
    nodes.push(node);
    if (node.level < levels && node.size > 1) {
      const childSize = Math.ceil(node.size / branching);
      for (let child = 0; child < branching; child += 1) {
        if (queue.length + nodes.length >= limit) { capped = true; break; }
        queue.push({ id: nextId++, parent: node.id, level: node.level + 1, size: childSize });
      }
    }
  }
  let totalAtFullDepth = 0;
  let sizeAtLevel = n;
  for (let level = 0; level <= levels; level += 1) {
    totalAtFullDepth += branching ** level;
    if (level === levels || sizeAtLevel <= 1) break;
    sizeAtLevel = Math.ceil(sizeAtLevel / branching);
  }
  return { nodes, totalAtFullDepth, capped: capped || queue.length > 0 };
}

export function masterTheorem(a: number, b: number, d: number) {
  if (!Number.isInteger(a) || a < 1 || a > 16) throw new Error("a must be an integer from 1 to 16.");
  if (!Number.isFinite(b) || b <= 1 || b > 16) throw new Error("b must be greater than 1 and at most 16.");
  if (!Number.isFinite(d) || d < 0 || d > 8) throw new Error("The polynomial exponent d must be from 0 to 8.");
  const critical = Math.log(a) / Math.log(b);
  const delta = critical - d;
  if (delta > 1e-9) return { case: 1, exponent: critical, result: `Theta(n^${critical.toFixed(3)})`, explanation: `The recursive work n^${critical.toFixed(3)} grows faster than n^${d}.`, valid: true };
  if (Math.abs(delta) <= 1e-9) return { case: 2, exponent: d, result: `Theta(n^${d} log n)`, explanation: "The recursive and non-recursive work have the same polynomial order, so a logarithmic factor appears.", valid: true };
  return { case: 3, exponent: d, result: `Theta(n^${d}) (with regularity condition)`, explanation: "The non-recursive work dominates. Case 3 requires the regularity condition a·f(n/b) ≤ c·f(n) for some c < 1; this calculator marks the result conditional because that condition must be checked for the actual recurrence.", valid: true };
}

export type GrowthKind = "constant" | "logarithmic" | "linear" | "linearithmic" | "quadratic" | "cubic" | "exponential" | "factorial";
export const GROWTH_KINDS: GrowthKind[] = ["constant", "logarithmic", "linear", "linearithmic", "quadratic", "cubic", "exponential", "factorial"];
export function growthValue(kind: GrowthKind, n: number): number {
  const size = Math.max(1, n);
  switch (kind) {
    case "constant": return 1;
    case "logarithmic": return Math.log2(size);
    case "linear": return size;
    case "linearithmic": return size * Math.log2(size);
    case "quadratic": return size ** 2;
    case "cubic": return size ** 3;
    case "exponential": return 2 ** size;
    case "factorial": {
      if (size > 170) return Number.POSITIVE_INFINITY;
      let value = 1;
      for (let index = 2; index <= size; index += 1) value *= index;
      return value;
    }
  }
}

export function growthLog10(kind: GrowthKind, n: number): number {
  if (kind === "factorial") {
    let log = 0;
    for (let index = 2; index <= Math.max(1, Math.min(Math.floor(n), 500)); index += 1) log += Math.log10(index);
    return log;
  }
  const value = growthValue(kind, n);
  return Math.log10(Math.max(1, value));
}

export function triangularSummation(n: number): bigint {
  assertInteger(n, "n", 0, 1_000_000_000);
  return BigInt(n) * BigInt(n + 1) / 2n;
}

export type GraphEdge = { from: string; to: string; weight: number };
export function analyzeGraph(vertices: string[], edges: GraphEdge[], directed = false) {
  if (vertices.length < 1 || vertices.length > 30) throw new Error("Use between 1 and 30 vertices.");
  if (new Set(vertices).size !== vertices.length) throw new Error("Vertex labels must be unique.");
  const valid = new Set(vertices);
  const adjacency = new Map(vertices.map(vertex => [vertex, [] as Array<{ to: string; weight: number }> ]));
  const indegree = new Map(vertices.map(vertex => [vertex, 0]));
  const outdegree = new Map(vertices.map(vertex => [vertex, 0]));
  const undirectedAdjacency = new Map(vertices.map(vertex => [vertex, [] as string[]]));
  for (const edge of edges) {
    if (!valid.has(edge.from) || !valid.has(edge.to)) throw new Error("Every edge endpoint must be an existing vertex.");
    if (!Number.isFinite(edge.weight) || edge.weight < 0 || edge.weight > 1_000_000) throw new Error("Edge weights must be finite and non-negative.");
    adjacency.get(edge.from)!.push({ to: edge.to, weight: edge.weight });
    outdegree.set(edge.from, outdegree.get(edge.from)! + 1);
    indegree.set(edge.to, indegree.get(edge.to)! + 1);
    undirectedAdjacency.get(edge.from)!.push(edge.to);
    undirectedAdjacency.get(edge.to)!.push(edge.from);
    if (!directed) {
      adjacency.get(edge.to)!.push({ to: edge.from, weight: edge.weight });
      outdegree.set(edge.to, outdegree.get(edge.to)! + 1);
      indegree.set(edge.from, indegree.get(edge.from)! + 1);
    }
  }
  const components: string[][] = [];
  const visited = new Set<string>();
  for (const start of vertices) {
    if (visited.has(start)) continue;
    const component: string[] = [];
    const stack = [start]; visited.add(start);
    while (stack.length) {
      const current = stack.pop()!; component.push(current);
      for (const next of undirectedAdjacency.get(current)!) if (!visited.has(next)) { visited.add(next); stack.push(next); }
    }
    components.push(component);
  }
  const degree = new Map(vertices.map(vertex => [vertex, directed ? outdegree.get(vertex)! + indegree.get(vertex)! : adjacency.get(vertex)!.length]));
  const matrix = vertices.map(from => vertices.map(to => {
    const matches = edges.filter(edge => edge.from === from && edge.to === to || (!directed && edge.from === to && edge.to === from));
    return matches.length ? matches.reduce((sum, edge) => sum + edge.weight, 0) : 0;
  }));
  const list = vertices.map(vertex => ({ vertex, neighbors: adjacency.get(vertex)!.map(item => `${item.to}${item.weight !== 1 ? ` (${item.weight})` : ""}`) }));
  return { vertices, edges, directed, adjacency: list, matrix, degree: Object.fromEntries(degree), indegree: Object.fromEntries(indegree), outdegree: Object.fromEntries(outdegree), components, componentCount: components.length };
}

export function traverseGraph(vertices: string[], edges: GraphEdge[], start: string, directed = false, strategy: "bfs" | "dfs" = "bfs") {
  const graph = analyzeGraph(vertices, edges, directed);
  if (!vertices.includes(start)) throw new Error("Choose a starting vertex in the graph.");
  const neighbors = new Map<string, string[]>(graph.adjacency.map(row => [row.vertex, row.neighbors.map(value => value.split(" ")[0])]));
  const order: string[] = [];
  const seen = new Set<string>([start]);
  const pending = [start];
  while (pending.length) {
    const current = strategy === "bfs" ? pending.shift()! : pending.pop()!;
    order.push(current);
    const nextItems = neighbors.get(current) ?? [];
    const ordered = strategy === "dfs" ? [...nextItems].reverse() : nextItems;
    for (const next of ordered) if (!seen.has(next)) { seen.add(next); pending.push(next); }
  }
  return order;
}

export function shortestGraphPath(vertices: string[], edges: GraphEdge[], start: string, target: string, directed = false) {
  const graph = analyzeGraph(vertices, edges, directed);
  if (!vertices.includes(start) || !vertices.includes(target)) throw new Error("Choose existing start and target vertices.");
  const distance = new Map(vertices.map(vertex => [vertex, Number.POSITIVE_INFINITY]));
  const previous = new Map<string, string | null>();
  const pending = new Set(vertices);
  distance.set(start, 0);
  while (pending.size) {
    let current: string | null = null;
    for (const vertex of pending) if (current === null || distance.get(vertex)! < distance.get(current)!) current = vertex;
    if (current === null || !Number.isFinite(distance.get(current)!)) break;
    pending.delete(current);
    if (current === target) break;
    const neighbors = graph.adjacency.find(row => row.vertex === current)?.neighbors ?? [];
    for (const neighborText of neighbors) {
      const neighbor = neighborText.split(" ")[0];
      const rawWeight = edges.find(edge => edge.from === current && edge.to === neighbor || (!directed && edge.from === neighbor && edge.to === current))?.weight ?? 1;
      const candidate = distance.get(current)! + rawWeight;
      if (candidate < distance.get(neighbor)!) { distance.set(neighbor, candidate); previous.set(neighbor, current); }
    }
  }
  if (!Number.isFinite(distance.get(target)!)) return { path: [] as string[], distance: null as number | null };
  const path = [target];
  let cursor = target;
  while (cursor !== start) { const parent = previous.get(cursor); if (!parent) return { path: [] as string[], distance: null as number | null }; path.unshift(parent); cursor = parent; }
  return { path, distance: distance.get(target)! };
}

export function graphHasCycle(vertices: string[], edges: GraphEdge[], directed = false): boolean {
  const graph = analyzeGraph(vertices, edges, directed);
  const adjacency = new Map(graph.adjacency.map(row => [row.vertex, row.neighbors.map(value => value.split(" ")[0])]));
  if (directed) {
    const state = new Map(vertices.map(vertex => [vertex, 0]));
    const visit = (vertex: string): boolean => {
      state.set(vertex, 1);
      for (const next of adjacency.get(vertex) ?? []) {
        if (state.get(next) === 1) return true;
        if (state.get(next) === 0 && visit(next)) return true;
      }
      state.set(vertex, 2);
      return false;
    };
    return vertices.some(vertex => state.get(vertex) === 0 && visit(vertex));
  }
  const visited = new Set<string>();
  const visit = (vertex: string, parent: string | null): boolean => {
    visited.add(vertex);
    for (const next of adjacency.get(vertex) ?? []) {
      if (!visited.has(next)) { if (visit(next, vertex)) return true; }
      else if (next !== parent) return true;
    }
    return false;
  };
  return vertices.some(vertex => !visited.has(vertex) && visit(vertex, null));
}

export function greedyGraphColoring(vertices: string[], edges: GraphEdge[]) {
  const graph = analyzeGraph(vertices, edges, false);
  const ordered = [...vertices].sort((left, right) => graph.degree[right] - graph.degree[left]);
  const colors = new Map<string, number>();
  for (const vertex of ordered) {
    const neighborColors = new Set((graph.adjacency.find(row => row.vertex === vertex)?.neighbors ?? []).map(value => colors.get(value.split(" ")[0])).filter((value): value is number => value !== undefined));
    let color = 0;
    while (neighborColors.has(color)) color += 1;
    colors.set(vertex, color);
  }
  return { colors: Object.fromEntries(colors), colorCount: colors.size ? Math.max(...colors.values()) + 1 : 0 };
}

export function isBipartiteGraph(vertices: string[], edges: GraphEdge[]) {
  const graph = analyzeGraph(vertices, edges, false);
  const colors = new Map<string, number>();
  for (const start of vertices) {
    if (colors.has(start)) continue;
    colors.set(start, 0);
    const queue = [start];
    while (queue.length) {
      const current = queue.shift()!;
      const adjacent = graph.adjacency.find(row => row.vertex === current)?.neighbors ?? [];
      for (const entry of adjacent) {
        const next = entry.split(" ")[0];
        if (!colors.has(next)) { colors.set(next, 1 - colors.get(current)!); queue.push(next); }
        else if (colors.get(next) === colors.get(current)) return { bipartite: false, colors: Object.fromEntries(colors) };
      }
    }
  }
  return { bipartite: true, colors: Object.fromEntries(colors) };
}

export function minimumSpanningForest(vertices: string[], edges: GraphEdge[]) {
  if (edges.length > 500) throw new Error("The spanning-forest inspector is limited to 500 edges.");
  const graph = analyzeGraph(vertices, edges, false);
  const parent = new Map(vertices.map(vertex => [vertex, vertex]));
  const rank = new Map(vertices.map(vertex => [vertex, 0]));
  const find = (vertex: string): string => {
    const root = parent.get(vertex)!;
    if (root !== vertex) parent.set(vertex, find(root));
    return parent.get(vertex)!;
  };
  const chosen: GraphEdge[] = [];
  let totalWeight = 0;
  for (const edge of [...edges].sort((left, right) => left.weight - right.weight)) {
    const left = find(edge.from); const right = find(edge.to);
    if (left === right) continue;
    const leftRank = rank.get(left)!; const rightRank = rank.get(right)!;
    if (leftRank < rightRank) parent.set(left, right);
    else if (leftRank > rightRank) parent.set(right, left);
    else { parent.set(right, left); rank.set(left, leftRank + 1); }
    chosen.push(edge); totalWeight += edge.weight;
  }
  return { edges: chosen, totalWeight, components: graph.vertices.length - chosen.length, isSpanningTree: graph.vertices.length > 0 && chosen.length === graph.vertices.length - 1 && graph.componentCount === 1 };
}

export function vectorOperations2(first: [number, number], second: [number, number]) {
  if (![...first, ...second].every(value => Number.isFinite(value) && Math.abs(value) <= 1e9)) throw new Error("Vector components must be finite and within ±1,000,000,000.");
  return {
    add: [first[0] + second[0], first[1] + second[1]] as [number, number],
    subtract: [first[0] - second[0], first[1] - second[1]] as [number, number],
    dot: first[0] * second[0] + first[1] * second[1],
    cross: first[0] * second[1] - first[1] * second[0],
    firstMagnitude: Math.hypot(...first),
    secondMagnitude: Math.hypot(...second),
  };
}

export function gcd(aInput: bigint, bInput: bigint): bigint {
  let a = aInput < 0n ? -aInput : aInput;
  let b = bInput < 0n ? -bInput : bInput;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

export function lcm(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return 0n;
  const product = (a / gcd(a, b)) * b;
  return product < 0n ? -product : product;
}

export function isPrime(value: bigint): boolean {
  if (value > MAX_FACTOR_INPUT) throw new Error("Primality checks in this laboratory are limited to 1,000,000,000,000.");
  if (value < 2n) return false;
  for (const small of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n]) {
    if (value === small) return true;
    if (value % small === 0n) return false;
  }
  let oddPart = value - 1n;
  let powersOfTwo = 0;
  while (oddPart % 2n === 0n) { oddPart /= 2n; powersOfTwo += 1; }
  const modPow = (base: bigint, exponent: bigint, modulus: bigint) => {
    let result = 1n; let factor = base % modulus; let power = exponent;
    while (power > 0n) { if (power & 1n) result = result * factor % modulus; factor = factor * factor % modulus; power >>= 1n; }
    return result;
  };
  // These bases are deterministic for all n below 3,474,749,660,383;
  // our accepted input ceiling is 1e12.
  for (const base of [2n, 3n, 5n, 7n, 11n, 13n]) {
    if (base >= value) continue;
    let witness = modPow(base, oddPart, value);
    if (witness === 1n || witness === value - 1n) continue;
    let composite = true;
    for (let round = 1; round < powersOfTwo; round += 1) {
      witness = witness * witness % value;
      if (witness === value - 1n) { composite = false; break; }
    }
    if (composite) return false;
  }
  return true;
}

export function primeFactorization(value: bigint): Array<{ prime: bigint; exponent: number }> {
  const absolute = value < 0n ? -value : value;
  if (absolute < 2n) throw new Error("Prime factorization is defined here for integers with absolute value at least 2.");
  if (absolute > MAX_FACTOR_INPUT) throw new Error("For responsive factorization, enter an integer no larger than 1,000,000,000,000.");
  let remainder = absolute;
  const factors: Array<{ prime: bigint; exponent: number }> = [];
  for (let divisor = 2n; divisor * divisor <= remainder; divisor = divisor === 2n ? 3n : divisor + 2n) {
    if (remainder % divisor !== 0n) continue;
    let exponent = 0;
    while (remainder % divisor === 0n) { remainder /= divisor; exponent += 1; }
    factors.push({ prime: divisor, exponent });
  }
  if (remainder > 1n) factors.push({ prime: remainder, exponent: 1 });
  return factors;
}

export function euclideanSteps(aInput: bigint, bInput: bigint) {
  let a = aInput < 0n ? -aInput : aInput;
  let b = bInput < 0n ? -bInput : bInput;
  if (a === 0n && b === 0n) throw new Error("GCD(0, 0) is undefined.");
  const steps: Array<{ dividend: bigint; divisor: bigint; quotient: bigint; remainder: bigint }> = [];
  while (b !== 0n) {
    const quotient = a / b; const remainder = a % b;
    steps.push({ dividend: a, divisor: b, quotient, remainder });
    [a, b] = [b, remainder];
  }
  return { gcd: a, steps };
}

export function extendedGcd(a: bigint, b: bigint) {
  const signA = a < 0n ? -1n : 1n; const signB = b < 0n ? -1n : 1n;
  let oldR = a < 0n ? -a : a; let r = b < 0n ? -b : b;
  let oldS = 1n; let s = 0n; let oldT = 0n; let t = 1n;
  while (r !== 0n) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
    [oldT, t] = [t, oldT - q * t];
  }
  return { gcd: oldR, x: oldS * signA, y: oldT * signB };
}

export function solveLinearDiophantine(a: bigint, b: bigint, c: bigint) {
  if (a === 0n && b === 0n) return c === 0n ? { solvable: true, x: 0n, y: 0n, gcd: 0n, note: "Every integer pair solves 0x + 0y = 0." } : { solvable: false, x: null, y: null, gcd: 0n, note: "No solution: the left side is always 0." };
  const result = extendedGcd(a, b);
  if (c % result.gcd !== 0n) return { solvable: false, x: null, y: null, gcd: result.gcd, note: "No integer solution because gcd(a,b) does not divide c." };
  const multiplier = c / result.gcd;
  return { solvable: true, x: result.x * multiplier, y: result.y * multiplier, gcd: result.gcd, note: "One integer solution. All solutions can be generated by x = x₀ + (b/g)t and y = y₀ − (a/g)t." };
}

export function positiveMod(value: bigint, modulus: bigint): bigint {
  if (modulus <= 0n) throw new Error("Modulus must be a positive integer.");
  return ((value % modulus) + modulus) % modulus;
}

export function modularPower(base: bigint, exponent: bigint, modulus: bigint): bigint {
  if (modulus <= 0n) throw new Error("Modulus must be positive.");
  if (exponent < 0n) throw new Error("This modular exponentiation lab supports non-negative exponents.");
  let result = 1n % modulus;
  let factor = positiveMod(base, modulus);
  let power = exponent;
  while (power > 0n) {
    if (power & 1n) result = (result * factor) % modulus;
    factor = (factor * factor) % modulus;
    power >>= 1n;
  }
  return result;
}

function hashSeed(seed: number): number {
  const value = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 1;
  return value || 0x6d2b79f5;
}
function seededRandom(seed: number): () => number {
  let state = hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function simulateCoinTosses(trials: number, seed: number, probabilityHeads = 0.5) {
  assertInteger(trials, "Trial count", 1, 100_000);
  if (!Number.isFinite(probabilityHeads) || probabilityHeads < 0 || probabilityHeads > 1) throw new Error("Heads probability must be between 0 and 1.");
  const random = seededRandom(seed);
  const outcomes: Array<"H" | "T"> = [];
  let heads = 0;
  for (let index = 0; index < trials; index += 1) {
    const head = random() < probabilityHeads;
    if (head) heads += 1;
    if (index < 120) outcomes.push(head ? "H" : "T");
  }
  return { trials, heads, tails: trials - heads, empirical: heads / trials, theoretical: probabilityHeads, outcomes, displayCapped: trials > outcomes.length };
}

export function diceDistribution() {
  const counts = Array(11).fill(0);
  for (let first = 1; first <= 6; first += 1) for (let second = 1; second <= 6; second += 1) counts[first + second - 2] += 1;
  return counts.map((count, index) => ({ sum: index + 2, count, probability: count / 36 }));
}

export function binomialDistribution(n: number, probability: number) {
  assertInteger(n, "Number of trials", 0, 100);
  if (!Number.isFinite(probability) || probability < 0 || probability > 1) throw new Error("Probability must be between 0 and 1.");
  const values: number[] = [];
  if (probability === 0) return Array.from({ length: n + 1 }, (_, k) => Number(k === 0));
  if (probability === 1) return Array.from({ length: n + 1 }, (_, k) => Number(k === n));
  let current = (1 - probability) ** n;
  values.push(current);
  for (let k = 1; k <= n; k += 1) {
    current *= ((n - k + 1) / k) * (probability / (1 - probability));
    values.push(current);
  }
  return values;
}

export function bayesPosterior(prior: number, sensitivity: number, falsePositive: number) {
  for (const [name, value] of [["Prior", prior], ["Sensitivity", sensitivity], ["False-positive rate", falsePositive]] as const) {
    if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error(`${name} must be between 0 and 1.`);
  }
  const joint = sensitivity * prior;
  const evidence = joint + falsePositive * (1 - prior);
  if (evidence === 0) throw new Error("The observed evidence has zero probability under these inputs.");
  return { posterior: joint / evidence, joint, evidence };
}

export type Matrix = number[][];
function validateMatrix(matrix: Matrix, maxDimension = 8): [number, number] {
  if (!Array.isArray(matrix) || matrix.length < 1 || matrix.length > maxDimension) throw new Error(`Matrix must have 1 to ${maxDimension} rows.`);
  const columns = matrix[0]?.length ?? 0;
  if (columns < 1 || columns > maxDimension || matrix.some(row => !Array.isArray(row) || row.length !== columns || row.some(value => !Number.isFinite(value) || Math.abs(value) > 1_000_000))) throw new Error("Matrix rows must have equal lengths and finite entries between -1,000,000 and 1,000,000.");
  return [matrix.length, columns];
}
export function addMatrices(left: Matrix, right: Matrix): Matrix {
  const [rows, columns] = validateMatrix(left); const [rightRows, rightColumns] = validateMatrix(right);
  if (rows !== rightRows || columns !== rightColumns) throw new Error("Matrix addition requires equal dimensions.");
  return left.map((row, rowIndex) => row.map((value, columnIndex) => value + right[rowIndex][columnIndex]));
}
export function subtractMatrices(left: Matrix, right: Matrix): Matrix {
  const [rows, columns] = validateMatrix(left); const [rightRows, rightColumns] = validateMatrix(right);
  if (rows !== rightRows || columns !== rightColumns) throw new Error("Matrix subtraction requires equal dimensions.");
  return left.map((row, rowIndex) => row.map((value, columnIndex) => value - right[rowIndex][columnIndex]));
}
export function scaleMatrix(matrix: Matrix, scalar: number): Matrix {
  validateMatrix(matrix);
  if (!Number.isFinite(scalar) || Math.abs(scalar) > 1e6) throw new Error("Scalar must be finite and between -1,000,000 and 1,000,000.");
  return matrix.map(row => row.map(value => value * scalar));
}
export function multiplyMatrices(left: Matrix, right: Matrix): Matrix {
  const [rows, shared] = validateMatrix(left); const [rightRows, columns] = validateMatrix(right);
  if (shared !== rightRows) throw new Error("The number of columns in the first matrix must equal the rows in the second.");
  return Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => {
    let total = 0;
    for (let index = 0; index < shared; index += 1) total += left[row][index] * right[index][column];
    return total;
  }));
}
export function determinant2(matrix: Matrix): number {
  const [rows, columns] = validateMatrix(matrix, 2);
  if (rows !== 2 || columns !== 2) throw new Error("Determinant helper expects a 2 × 2 matrix.");
  return matrix[0][0] * matrix[1][1] - matrix[0][1] * matrix[1][0];
}
export function inverse2(matrix: Matrix): Matrix | null {
  const determinant = determinant2(matrix);
  const productScale = Math.abs(matrix[0][0] * matrix[1][1]) + Math.abs(matrix[0][1] * matrix[1][0]);
  const tolerance = Number.EPSILON * Math.max(productScale, Number.MIN_VALUE) * 8;
  if (Math.abs(determinant) <= tolerance) return null;
  return [[matrix[1][1] / determinant, -matrix[0][1] / determinant], [-matrix[1][0] / determinant, matrix[0][0] / determinant]];
}
export function eigenvectors2(matrix: Matrix) {
  const eigen = eigenvalues2(matrix);
  if (!eigen.real) return { real: false, vectors: [] as Array<{ value: number; x: number; y: number }> };
  const [[a, b], [c, d]] = matrix;
  const matrixScale = Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d), Number.MIN_VALUE);
  const tolerance = matrixScale * Number.EPSILON * 16;
  if (Math.abs(b) <= tolerance && Math.abs(c) <= tolerance && Math.abs(a - d) <= tolerance) {
    return { real: true, vectors: [{ value: eigen.values[0], x: 1, y: 0 }, { value: eigen.values[0], x: 0, y: 1 }] };
  }
  const repeated = Math.abs(eigen.values[0] - eigen.values[1]) <= tolerance;
  const vectors = eigen.values.slice(0, repeated ? 1 : 2).map(value => {
    let x = b;
    let y = value - a;
    if (Math.abs(x) + Math.abs(y) < 1e-12) { x = value - d; y = c; }
    if (Math.abs(x) + Math.abs(y) < 1e-12) { x = 1; y = 0; }
    const magnitude = Math.hypot(x, y);
    return { value, x: x / magnitude, y: y / magnitude };
  });
  return { real: true, vectors };
}

export function gaussianElimination(coefficients: Matrix, constants: number[]) {
  const [rows, columns] = validateMatrix(coefficients, 6);
  if (constants.length !== rows || constants.some(value => !Number.isFinite(value) || Math.abs(value) > 1_000_000)) throw new Error("Provide one finite right-hand-side constant per matrix row, each between -1,000,000 and 1,000,000.");
  const matrix = coefficients.map((row, index) => [...row, constants[index]]);
  const steps: Array<{ label: string; matrix: Matrix }> = [{ label: "Start with the augmented matrix [A | b].", matrix: matrix.map(row => [...row]) }];
  let pivotRow = 0;
  const pivotColumns: number[] = [];
  for (let column = 0; column < columns && pivotRow < rows; column += 1) {
    let selected = pivotRow;
    for (let row = pivotRow + 1; row < rows; row += 1) if (Math.abs(matrix[row][column]) > Math.abs(matrix[selected][column])) selected = row;
    if (Math.abs(matrix[selected][column]) < 1e-12) continue;
    if (selected !== pivotRow) { [matrix[selected], matrix[pivotRow]] = [matrix[pivotRow], matrix[selected]]; steps.push({ label: `Swap row ${selected + 1} with row ${pivotRow + 1}.`, matrix: matrix.map(row => [...row]) }); }
    const pivot = matrix[pivotRow][column];
    for (let index = column; index <= columns; index += 1) matrix[pivotRow][index] /= pivot;
    steps.push({ label: `Divide row ${pivotRow + 1} by ${pivot.toPrecision(5)} to make the pivot 1.`, matrix: matrix.map(row => [...row]) });
    for (let row = 0; row < rows; row += 1) {
      if (row === pivotRow) continue;
      const factor = matrix[row][column];
      if (Math.abs(factor) < 1e-12) continue;
      for (let index = column; index <= columns; index += 1) matrix[row][index] -= factor * matrix[pivotRow][index];
      steps.push({ label: `R${row + 1} ← R${row + 1} − (${factor.toPrecision(5)})R${pivotRow + 1}.`, matrix: matrix.map(rowValues => [...rowValues]) });
    }
    pivotColumns.push(column); pivotRow += 1;
  }
  const inconsistent = matrix.some(row => row.slice(0, columns).every(value => Math.abs(value) < 1e-10) && Math.abs(row[columns]) >= 1e-10);
  const unique = !inconsistent && pivotColumns.length === columns;
  const solution = unique ? Array(columns).fill(0).map((_, column) => {
    const rowIndex = pivotColumns.indexOf(column);
    return rowIndex < 0 ? 0 : matrix[rowIndex][columns];
  }) : null;
  return { matrix, steps, pivotColumns, rank: pivotColumns.length, inconsistent, unique, solution, classification: inconsistent ? "No solution" : unique ? "Unique solution" : "Infinitely many solutions" };
}
export function eigenvalues2(matrix: Matrix) {
  const [rows, columns] = validateMatrix(matrix, 2);
  if (rows !== 2 || columns !== 2) throw new Error("Eigenvalue helper expects a 2 × 2 matrix.");
  const [[a, b], [c, d]] = matrix;
  const trace = a + d; const determinant = a * d - b * c;
  const discriminant = trace * trace - 4 * determinant;
  const discriminantTolerance = Number.EPSILON * (trace * trace + 4 * Math.abs(determinant)) * 16;
  if (discriminant < -discriminantTolerance) return { real: false, values: [] as number[], note: "This matrix has complex-conjugate eigenvalues; this real-direction view does not draw them." };
  const root = Math.sqrt(Math.max(0, discriminant));
  return { real: true, values: [(trace + root) / 2, (trace - root) / 2], note: "Real eigenvalues identify directions that are only scaled or reversed by the transformation." };
}

export type RiemannMethod = "left" | "right" | "midpoint";
export function riemannSum(node: MathNode, start: number, end: number, rectangles: number, method: RiemannMethod) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start === end || Math.abs(end - start) > 1e4) throw new Error("Choose distinct finite bounds whose distance is at most 10,000.");
  assertInteger(rectangles, "Rectangle count", 1, 500);
  const width = (end - start) / rectangles;
  const bars: Array<{ x: number; sampleX: number; height: number; area: number }> = [];
  let total = 0;
  for (let index = 0; index < rectangles; index += 1) {
    const left = start + index * width;
    const right = left + width;
    const sampleX = method === "left" ? left : method === "right" ? right : (left + right) / 2;
    const height = safeEvaluateMath(node, sampleX);
    const probes = [left, left + width * 0.25, left + width * 0.75, right].map(point => safeEvaluateMath(node, point));
    if (height === null || !Number.isFinite(height) || Math.abs(height) > 1e8 || probes.some(value => value === null || !Number.isFinite(value))) throw new Error(`The function is undefined or too large near x = ${sampleX.toPrecision(5)}. Choose a different interval or fewer rectangles.`);
    const finiteProbes = probes.filter((value): value is number => value !== null);
    const signChange = finiteProbes.some((value, index) => index > 0 && Math.sign(value) !== Math.sign(finiteProbes[index - 1]));
    const largeJump = finiteProbes.some((value, index) => index > 0 && Math.max(Math.abs(value), Math.abs(finiteProbes[index - 1])) > 1e3 && Math.min(Math.abs(value), Math.abs(finiteProbes[index - 1])) > 0 && Math.max(Math.abs(value), Math.abs(finiteProbes[index - 1])) / Math.min(Math.abs(value), Math.abs(finiteProbes[index - 1])) > 100);
    if (signChange && largeJump) throw new Error(`The function changes abruptly near x = ${sampleX.toPrecision(5)}. This interval may contain a discontinuity; the Riemann estimate was stopped.`);
    const area = height * width;
    bars.push({ x: left, sampleX, height, area });
    total += area;
  }
  return { total, bars, width, method, start, end, rectangles };
}

export function riemannVolume(node: MathNode, start: number, end: number, rectangles: number, method: RiemannMethod) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start === end || Math.abs(end - start) > 1e4) throw new Error("Choose distinct finite bounds whose distance is at most 10,000.");
  assertInteger(rectangles, "Rectangle count", 1, 500);
  const width = (end - start) / rectangles;
  const slices: Array<{ x: number; radius: number; volume: number }> = [];
  let total = 0;
  for (let index = 0; index < rectangles; index += 1) {
    const left = start + index * width;
    const right = left + width;
    const sampleX = method === "left" ? left : method === "right" ? right : (left + right) / 2;
    const height = safeEvaluateMath(node, sampleX);
    const probes = [left, left + width * 0.25, left + width * 0.75, right].map(point => safeEvaluateMath(node, point));
    if (height === null || !Number.isFinite(height) || Math.abs(height) > 1e6 || probes.some(value => value === null || !Number.isFinite(value))) throw new Error(`The function is undefined or too large near x = ${sampleX.toPrecision(5)}. Choose a different interval.`);
    const finiteProbes = probes.filter((value): value is number => value !== null);
    const signChange = finiteProbes.some((value, probeIndex) => probeIndex > 0 && Math.sign(value) !== Math.sign(finiteProbes[probeIndex - 1]));
    const largeJump = finiteProbes.some((value, probeIndex) => {
      if (probeIndex === 0) return false;
      const previous = finiteProbes[probeIndex - 1];
      const high = Math.max(Math.abs(value), Math.abs(previous));
      const low = Math.min(Math.abs(value), Math.abs(previous));
      return high > 1e3 && low > 0 && high / low > 100;
    });
    if (signChange && largeJump) throw new Error(`The function changes abruptly near x = ${sampleX.toPrecision(5)}. This interval may contain a discontinuity; the volume estimate was stopped.`);
    const radius = Math.abs(height);
    // Geometric volume is non-negative even when the integration bounds are reversed.
    const volume = Math.PI * radius * radius * Math.abs(width);
    total += volume;
    slices.push({ x: left, radius, volume });
  }
  return { total, slices, width, method, start, end, rectangles, approximation: "Disk method, numerical Riemann sum" as const };
}

export function limitApproach(node: MathNode, x0: number, direction: "left" | "right" | "both") {
  if (!Number.isFinite(x0)) throw new Error("Approach point must be finite.");
  const distances = [1e-1, 1e-2, 1e-3, 1e-4, 1e-5];
  const rows = distances.map(h => {
    const left = direction === "right" ? null : safeEvaluateMath(node, x0 - h);
    const right = direction === "left" ? null : safeEvaluateMath(node, x0 + h);
    return { h, left, right };
  });
  const atPoint = safeEvaluateMath(node, x0);
  const estimateSide = (values: Array<number | null>) => {
    if (values.length < 3 || values.some(value => value === null || !Number.isFinite(value))) return null;
    const tail = values.slice(-3) as number[];
    const magnitudes = tail.map(Math.abs);
    const maximumMagnitude = Math.max(...magnitudes);
    const spread = Math.max(...tail) - Math.min(...tail);
    const tolerance = Math.max(1e-6, maximumMagnitude * 1e-3);
    if (spread <= tolerance) return tail[tail.length - 1];
    // A sequence that steadily shrinks toward zero can approach zero without
    // satisfying a relative-stability test at the final samples (for example sqrt(x) at 0).
    if (magnitudes[0] > magnitudes[1] && magnitudes[1] > magnitudes[2] && magnitudes[2] < 0.005) return 0;
    return null;
  };
  const leftEstimate = direction === "right" ? null : estimateSide(rows.map(row => row.left));
  const rightEstimate = direction === "left" ? null : estimateSide(rows.map(row => row.right));
  let estimate: number | null = null;
  if (direction === "left") estimate = leftEstimate;
  else if (direction === "right") estimate = rightEstimate;
  else if (leftEstimate !== null && rightEstimate !== null) {
    const agreementTolerance = Math.max(1e-7, Math.max(Math.abs(leftEstimate), Math.abs(rightEstimate)) * 1e-4);
    if (Math.abs(leftEstimate - rightEstimate) <= agreementTolerance) estimate = (leftEstimate + rightEstimate) / 2;
  }
  const note = estimate === null
    ? direction === "both"
      ? "The sampled left and right sides do not establish the same finite limit. This numerical experiment is evidence, not a formal proof."
      : "The sampled values on this side do not establish a finite limit. This numerical experiment is evidence, not a formal proof."
    : "The nearby samples appear to approach this finite value. The numerical estimate is not a proof of the limit.";
  return { rows, atPoint, estimate, leftEstimate, rightEstimate, note };
}

export function numericalDerivative(node: MathNode, x: number) {
  if (!Number.isFinite(x)) throw new Error("Choose a finite x value.");
  const h = Math.cbrt(Number.EPSILON) * Math.max(1, Math.abs(x));
  const center = safeEvaluateMath(node, x);
  const left = safeEvaluateMath(node, x - h); const right = safeEvaluateMath(node, x + h);
  if (center === null || left === null || right === null) throw new Error("The function must be defined at the selected point and on both nearby sides for a central-difference derivative.");
  const slope = (right - left) / (2 * h);
  if (!Number.isFinite(slope)) throw new Error("The numerical derivative is outside the finite numeric range.");
  return { slope, h, method: "Central difference" as const };
}

export function evaluateAt(node: MathNode, x: number): number | null {
  const value = safeEvaluateMath(node, x);
  return value !== null && Number.isFinite(value) ? value : null;
}

export function verifyExpressionEvaluator(node: MathNode, x: number): number {
  return evaluateMath(node, x);
}

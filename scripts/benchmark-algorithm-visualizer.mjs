import { performance } from "node:perf_hooks";
import { createAlgorithmTrace, DEFAULT_ALGORITHM_INPUT } from "../src/algorithmEngine.ts";

const nodes = "A,B,C,D,E,F,G,H,I,J,K,L".split(",");
const denseEdges = [];
for (let from = 0; from < nodes.length; from++) {
  for (let to = from + 1; to < nodes.length; to++) {
    denseEdges.push(`${nodes[from]}-${nodes[to]}:${((from + to) % 9) + 1}`);
  }
}
const denseGraph = `${nodes.join(",")} | ${denseEdges.join(",")}`;
const workloads = [
  ["bubble-sort (32 values)", "bubble-sort", { values: Array.from({ length: 32 }, (_, index) => 32 - index) }],
  ["quick-sort (32 values)", "quick-sort", { values: Array.from({ length: 32 }, (_, index) => (index * 37) % 101) }],
  ["sieve (limit 100)", "sieve-of-eratosthenes", { sieveLimit: 100 }],
  ["Fibonacci memoization (n=40)", "fibonacci", { fibonacciN: 40, fibonacciMode: "memoization" }],
  ["BFS (12 vertices, dense)", "breadth-first-search", { graphSpec: denseGraph, graphStart: "A" }],
  ["DFS (12 vertices, dense)", "depth-first-search", { graphSpec: denseGraph, graphStart: "A" }],
  ["Dijkstra (12 vertices, dense)", "dijkstra", { graphSpec: denseGraph, graphStart: "A", graphDestination: "L" }],
];

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

console.log("CODEVISUAL algorithm trace generation benchmark");
console.log(`Node ${process.version} · ${15} measured runs after 3 warm-ups · median time`);
for (const [label, id, patch] of workloads) {
  const input = { ...DEFAULT_ALGORITHM_INPUT, ...patch };
  for (let warmup = 0; warmup < 3; warmup++) createAlgorithmTrace(id, input);
  const durations = [];
  let stepCount = 0;
  for (let run = 0; run < 15; run++) {
    const start = performance.now();
    const trace = createAlgorithmTrace(id, input);
    durations.push(performance.now() - start);
    stepCount = trace.steps.length;
  }
  console.log(`${label}: ${median(durations).toFixed(2)} ms/trace · ${stepCount} steps`);
}
console.log("Benchmark completed. Timings are environment-specific and are not pass/fail thresholds.");

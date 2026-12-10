import assert from "node:assert/strict";
import {
  ALGORITHMS,
  DEFAULT_ALGORITHM_INPUT,
  createAlgorithmTrace,
  complexityFor,
} from "../src/algorithmEngine.ts";

const expectedIds = [
  "linear-search", "binary-search", "bubble-sort", "selection-sort", "insertion-sort",
  "merge-sort", "quick-sort", "euclidean-gcd", "sieve-of-eratosthenes", "fibonacci",
  "breadth-first-search", "depth-first-search", "dijkstra",
];
assert.deepEqual(Object.keys(ALGORITHMS), expectedIds, "The lab must contain exactly the 13 requested algorithms.");
assert.match(ALGORITHMS["breadth-first-search"].pythonCode, /sorted\(graph\[node\]\)/, "BFS Python source uses the trace's deterministic neighbor order");
assert.match(ALGORITHMS["depth-first-search"].pythonCode, /sorted\(graph\[node\]\)/, "DFS Python source uses the trace's deterministic neighbor order");
assert.match(ALGORITHMS.dijkstra.pythonCode, /sorted\(graph\[node\]\)/, "Dijkstra Python source uses the trace's deterministic neighbor order");

const run = (id, patch = {}) => createAlgorithmTrace(id, { ...DEFAULT_ALGORITHM_INPUT, ...patch });
const finalState = (trace) => trace.steps.at(-1).state;
const assertTraceIntegrity = (trace) => {
  assert.ok(trace.steps.length > 0, `${trace.definition.id} generated no steps`);
  const lineCount = trace.definition.pythonCode.trimEnd().split("\n").length;
  trace.steps.forEach((step, index) => {
    assert.equal(step.index, index, `${trace.definition.id} step index is not sequential`);
    assert.ok(step.codeLine >= 1 && step.codeLine <= lineCount, `${trace.definition.id} has invalid code line ${step.codeLine}`);
    assert.ok(step.message.length > 0 && step.explanation.length > 0, `${trace.definition.id} has an empty operation description`);
    if (index > 0) {
      for (const key of Object.keys(step.stats)) {
        assert.ok(step.stats[key] >= trace.steps[index - 1].stats[key], `${trace.definition.id} counter ${key} moved backwards`);
      }
    }
  });
};

// Searching: successful, unsuccessful, duplicate, empty and sorted-input validation.
let trace = run("linear-search", { values: [8, 3, 6, 1], target: 6 });
assert.match(trace.result, /index 2/); assertTraceIntegrity(trace);
trace = run("linear-search", { values: [8, 3, 6], target: 99 });
assert.match(trace.result, /not found/); assertTraceIntegrity(trace);
trace = run("linear-search", { values: [], target: 1 });
assert.match(trace.result, /not found/);
trace = run("binary-search", { values: [1, 3, 5, 7, 9, 11], target: 9 });
assert.match(trace.result, /index 4/);
assert.ok(trace.steps.some((step) => step.codeLine === 7), "Binary search visualizes its second ordering comparison");
assert.ok(trace.steps.some((step) => step.state.type === "array" && step.state.range?.[0] === 3 && step.state.range?.[1] === 5), "Binary search updates the visible search interval after eliminating the lower half");
assertTraceIntegrity(trace);
assert.throws(() => run("binary-search", { values: [4, 1, 3], target: 3 }), /ascending sorted array/);

// Sorting: negative values, duplicates, singleton and empty arrays.
const sortIds = ["bubble-sort", "selection-sort", "insertion-sort", "merge-sort", "quick-sort"];
const arrayCases = [[5, -2, 4, 4, 0, 9, 1], [3], [], [2, 2, 2], [9, 8, 7, 6, 5]];
for (const id of sortIds) {
  for (const values of arrayCases) {
    trace = run(id, { values });
    const expected = [...values].sort((a, b) => a - b);
    assert.deepEqual(finalState(trace).values, expected, `${id} failed for ${JSON.stringify(values)}`);
    assert.deepEqual(JSON.parse(trace.result.replaceAll(" ", "")), expected, `${id} result summary does not match final state`);
    assertTraceIntegrity(trace);
  }
}
trace = run("quick-sort", { values: [4, 4, 2, 4, 1] });
assert.ok(trace.steps.some((step) => step.message.startsWith("Choose 4 as pivot") && step.state.type === "array" && step.state.pivotIndex === 4), "Quick sort identifies the pivot by index, even when values repeat");
for (const id of sortIds) {
  for (let sample = 0; sample < 24; sample++) {
    const length = sample % 12;
    const values = Array.from({ length }, (_, index) => ((sample * 17 + index * 11) % 37) - 18);
    const randomLikeTrace = run(id, { values });
    assert.deepEqual(finalState(randomLikeTrace).values, [...values].sort((a, b) => a - b), `${id} failed deterministic generated sample ${sample}`);
  }
}
assert.throws(() => run("quick-sort", { values: Array.from({ length: 33 }, (_, index) => index) }), /at most 32/);
assert.throws(() => run("linear-search", { values: [Number.MAX_SAFE_INTEGER + 1] }), /safe integer/);

// Mathematics.
trace = run("euclidean-gcd", { gcdA: 48, gcdB: 18 });
assert.equal(finalState(trace).result, 6);
assert.equal(trace.steps.at(-1).stats.divisions, 6, "Each Euclidean round performs // and % operations");
assert.equal(trace.steps.at(-1).stats.assignments, 12, "Each Euclidean round assigns quotient, remainder, and the tuple targets");
assert.ok(trace.steps.some((step) => step.codeLine === 2 && step.variables.condition === "false"), "GCD visualizes the terminating while-condition");
assert.ok(trace.steps.some((step) => step.codeLine === 3 && step.state.type === "gcd" && step.state.remainder === null), "GCD reveals the quotient before the remainder operation");
assertTraceIntegrity(trace);
trace = run("euclidean-gcd", { gcdA: 0, gcdB: 17 }); assert.equal(finalState(trace).result, 17);
assert.throws(() => run("euclidean-gcd", { gcdA: 0, gcdB: 0 }), /cannot both be zero/);
trace = run("sieve-of-eratosthenes", { sieveLimit: 30 });
assert.deepEqual(finalState(trace).primes, [2, 3, 5, 7, 11, 13, 17, 19, 23, 29]);
assert.equal(trace.steps.at(-1).stats.eliminatedValues, 19, "Unique composite values are counted once");
assert.equal(trace.steps.at(-1).stats.assignments, 24, "Every inner-loop is_prime[multiple] assignment is counted, including repeated crossings");
assert.ok(trace.steps.some((step) => step.codeLine === 8 && step.variables.alreadyComposite === "true"), "Repeated crossings must still map to the Python assignment line");
assert.ok(trace.steps.some((step) => step.codeLine === 5 && step.variables.withinBoundary === "false"), "Sieve visualizes the final failed loop-bound check");
assertTraceIntegrity(trace);
trace = run("sieve-of-eratosthenes", { sieveLimit: 2 }); assert.deepEqual(finalState(trace).primes, [2]);
trace = run("sieve-of-eratosthenes", { sieveLimit: 100 }); assert.equal(finalState(trace).primes.length, 25); assert.equal(finalState(trace).primes.at(-1), 97);
assert.throws(() => run("sieve-of-eratosthenes", { sieveLimit: 101 }), /2 to 100/);

// Fibonacci: same recurrence result via all three strategies.
for (const mode of ["recursive", "memoization", "tabulation"]) {
  trace = run("fibonacci", { fibonacciN: 8, fibonacciMode: mode });
  assert.equal(finalState(trace).result, 21, `${mode} returned the wrong Fibonacci value`);
  assertTraceIntegrity(trace);
}
const plain = run("fibonacci", { fibonacciN: 8, fibonacciMode: "recursive" });
const memo = run("fibonacci", { fibonacciN: 8, fibonacciMode: "memoization" });
const tab = run("fibonacci", { fibonacciN: 8, fibonacciMode: "tabulation" });
const tabBase = run("fibonacci", { fibonacciN: 1, fibonacciMode: "tabulation" });
assert.equal(finalState(tabBase).result, 1);
assert.ok(!tabBase.steps.some((step) => step.codeLine === 4), "The tabulation table is not initialized when Python returns from the base case");
assert.ok(!tabBase.steps.some((step) => step.codeLine === 8), "A tabulation base case returns at Python line 3, not the table return line");
assert.ok(tabBase.steps.some((step) => step.codeLine === 3));
assert.ok(plain.steps.at(-1).stats.recursiveCalls > memo.steps.at(-1).stats.recursiveCalls, "Memoization should reduce repeated recursive calls");
assert.equal(tab.steps.at(-1).stats.recursiveCalls, 0, "Tabulation should not recurse");
assert.equal(finalState(run("fibonacci", { fibonacciN: 40, fibonacciMode: "memoization" })).result, 102334155);
assert.equal(finalState(run("fibonacci", { fibonacciN: 40, fibonacciMode: "tabulation" })).result, 102334155);
assert.throws(() => run("fibonacci", { fibonacciN: 9, fibonacciMode: "recursive" }), /capped/);

// Graph traversals, disconnected vertices and shortest paths.
const graphSpec = "A,B,C,D,E,F | A-B:4,A-C:2,B-C:1,B-D:5,C-D:8,C-E:10,D-E:2,D-F:6,E-F:3";
trace = run("breadth-first-search", { graphSpec, graphStart: "A" });
assert.deepEqual(finalState(trace).order, ["A", "B", "C", "D", "E", "F"]); assertTraceIntegrity(trace);
assert.ok(trace.steps.some((step) => step.codeLine === 7 && step.message.includes("waiting")), "BFS traces its queue loop condition");
assert.ok(trace.steps.some((step) => step.codeLine === 7 && step.message.includes("queue is empty")), "BFS traces the terminating queue condition");
trace = run("depth-first-search", { graphSpec, graphStart: "A" });
assert.deepEqual(finalState(trace).order, ["A", "B", "C", "D", "E", "F"]); assertTraceIntegrity(trace);
trace = run("breadth-first-search", { graphSpec: "A,B,C,D | A-B,B-C", graphStart: "A" });
assert.deepEqual(finalState(trace).order, ["A", "B", "C"]);
assert.match(trace.result, /unreachable: D/);
assert.ok(trace.steps.every((step) => step.stats.visitedVertices === step.state.visited.length), "BFS visited counter matches the discovery-marked set at every step");
trace = run("breadth-first-search", { graphSpec: "A,B,C | ", graphStart: "B" });
assert.deepEqual(finalState(trace).order, ["B"]);
assert.match(trace.result, /unreachable: A, C/);
trace = run("breadth-first-search", { graphSpec: "A,B | A-B:2" });
assert.deepEqual(finalState(trace).order, ["A", "B"], "BFS uses connectivity and ignores weights when they are supplied");
trace = run("breadth-first-search", { graphSpec: "A,C,B,D | A-C,A-B,C-D,B-D", graphStart: "A" });
assert.deepEqual(finalState(trace).order, ["A", "B", "C", "D"], "BFS uses the same alphabetical neighbor order as its Python reference");
trace = run("depth-first-search", { graphSpec: "A,C,B,D | A-C,A-B,C-D,B-D", graphStart: "A" });
assert.deepEqual(finalState(trace).order, ["A", "B", "D", "C"], "DFS uses the same alphabetical neighbor order as its Python reference");
trace = run("dijkstra", { graphSpec, graphStart: "A", graphDestination: "F" });
assert.deepEqual(finalState(trace).shortestPath, ["A", "C", "B", "D", "E", "F"]);
assert.equal(finalState(trace).distances.F, 13); assertTraceIntegrity(trace);
assert.ok(trace.steps.some((step) => step.codeLine === 8 && step.message.includes("waiting")), "Dijkstra traces its priority-queue loop condition");
assert.ok(trace.steps.some((step) => step.codeLine === 21 && step.variables.hasPredecessor === "false"), "Dijkstra traces the terminating path-reconstruction condition");
assert.ok(trace.steps.some((step) => step.codeLine === 10 && step.variables.stale === "false"), "Dijkstra traces the stale-entry comparison on every extraction");
assert.throws(() => run("dijkstra", { graphSpec: "A,B | A-B:-2" }), /non-negative/);
assert.throws(() => run("dijkstra", { graphSpec: "A,B | A-A:1" }), /Self-loop/);
assert.throws(() => run("dijkstra", { graphSpec: "A,B | A-B:1,B-A:2" }), /Duplicate edge/);
trace = run("dijkstra", { graphSpec: "A,B | A-B:0", graphStart: "A", graphDestination: "B" });
assert.equal(finalState(trace).distances.B, 0, "Dijkstra accepts zero-weight edges");
trace = run("dijkstra", { graphSpec: "A,B | A-B:2", graphStart: "A", graphDestination: "A" });
assert.deepEqual(finalState(trace).shortestPath, ["A"], "Dijkstra reconstructs the zero-edge path from a vertex to itself");
trace = run("dijkstra", { graphSpec: "A,B,C | A-B:2", graphStart: "A", graphDestination: "C" });
assert.equal(finalState(trace).distances.C, Number.POSITIVE_INFINITY);
assert.match(trace.result, /unreachable/);

// Determinism: identical inputs produce identical states and counters.
const first = run("quick-sort", { values: [7, 3, 9, 2, 3] });
const second = run("quick-sort", { values: [7, 3, 9, 2, 3] });
assert.equal(JSON.stringify(first.steps), JSON.stringify(second.steps));


// Visual snapshots must be independent so backward playback cannot observe later mutations.
const snapshotTrace = run("bubble-sort", { values: [4, 1, 3, 1] });
assert.deepEqual(snapshotTrace.initialArray, [4, 1, 3, 1], "The trace retains the exact original array for stable visual identities");
assert.deepEqual(snapshotTrace.steps[0].state.values, [4, 1, 3, 1], "The first array snapshot remains unchanged after trace generation");
assert.deepEqual(finalState(snapshotTrace).values, [1, 1, 3, 4]);
assert.notStrictEqual(snapshotTrace.steps[0].state, snapshotTrace.steps[1].state, "Each emitted state has its own snapshot object");
assert.notStrictEqual(snapshotTrace.steps[0].state.values, snapshotTrace.steps[1].state.values, "Array snapshots do not share mutable value arrays");
assert.equal(run("euclidean-gcd", { gcdA: 48, gcdB: 18 }).initialArray, null, "Non-array traces do not allocate array identity metadata");
const gcdSnapshots = run("euclidean-gcd", { gcdA: 48, gcdB: 18 });
const firstGcdRows = gcdSnapshots.steps.find((step) => step.state.type === "gcd" && step.state.rows.length > 0).state.rows;
assert.equal(firstGcdRows.length, 1, "An earlier GCD history snapshot is not extended by later steps");
assert.deepEqual(gcdSnapshots.steps.at(-1).state.rows.length, 3);
const sieveSnapshots = run("sieve-of-eratosthenes", { sieveLimit: 30 });
const sieveFirst = sieveSnapshots.steps.find((step) => step.state.type === "sieve").state;
const sieveSecond = sieveSnapshots.steps.find((step, index) => index > 0 && step.state.type === "sieve").state;
assert.notStrictEqual(sieveFirst.eliminated, sieveSecond.eliminated, "Sieve elimination snapshots own independent arrays");
const fibSnapshots = run("fibonacci", { fibonacciN: 8, fibonacciMode: "memoization" });
const fibFirst = fibSnapshots.steps.find((step) => step.state.type === "fibonacci").state;
const fibSecond = fibSnapshots.steps.find((step, index) => index > 0 && step.state.type === "fibonacci").state;
assert.notStrictEqual(fibFirst.tree, fibSecond.tree, "Fibonacci tree snapshots own independent arrays");
assert.notStrictEqual(fibFirst.memo, fibSecond.memo, "Fibonacci cache snapshots own independent objects");
const graphSnapshots = run("breadth-first-search", { graphSpec: "A,B,C | A-B:2,B-C:3" });
const graphFirst = graphSnapshots.steps.find((step) => step.state.type === "graph").state;
const graphSecond = graphSnapshots.steps.find((step, index) => index > 0 && step.state.type === "graph").state;
assert.notStrictEqual(graphFirst.edges, graphSecond.edges, "Graph edge snapshots own independent arrays");
assert.notStrictEqual(graphFirst.edges[0], graphSecond.edges[0], "Graph edge snapshot records are independently copied");
assert.notStrictEqual(graphFirst.distances, graphSecond.distances, "Graph distance snapshots own independent objects");

// Big-O choices for Fibonacci are explicitly strategy dependent.
assert.match(complexityFor("fibonacci", "recursive").worst, /2/);
assert.match(complexityFor("fibonacci", "memoization").worst, /n/);
assert.match(complexityFor("fibonacci", "tabulation").space, /table/);

console.log("CODEVISUAL 13-algorithm visualizer engine tests passed.");
console.log(`Algorithms: ${expectedIds.length}; array sorting/searching, GCD, sieve, Fibonacci strategies, BFS, DFS, Dijkstra, edge cases, line references, deterministic traces: verified.`);

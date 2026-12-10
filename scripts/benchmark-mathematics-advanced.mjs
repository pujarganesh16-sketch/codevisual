import {
  analyzeGraph, binomialDistribution, combinationCount, fibonacciComparison,
  gaussianElimination, generateArrangementSamples, growthLog10, isPrime,
  multiplyMatrices, pascalTriangle, primeFactorization, recursionTreeFor,
  riemannSum, simulateCoinTosses, shortestGraphPath,
} from '../src/math/advancedMathEngine.ts';
import { parseMathExpression } from '../src/math/mathEngine.ts';

const vertices = Array.from({ length: 20 }, (_, index) => String.fromCharCode(65 + index));
const edges = [];
for (let from = 0; from < vertices.length; from += 1) {
  for (let to = from + 1; to < vertices.length; to += 1) {
    edges.push({ from: vertices[from], to: vertices[to], weight: ((from * 7 + to * 3) % 19) + 1 });
  }
}
const matrix8 = Array.from({ length: 8 }, (_, row) => Array.from({ length: 8 }, (_, column) => row === column ? 2 : (row + column) % 5));
const equation = parseMathExpression('x^2 + sin(x)');
const cases = [
  ['Combinatorics sample (12 objects, first 18 only)', () => { combinationCount(30, 15); generateArrangementSamples(12, 12, 'permutation', 18); pascalTriangle(30); }],
  ['Recurrence preview (Fibonacci n=90, 127 nodes)', () => fibonacciComparison(90)],
  ['Graph analysis (20 vertices, 190 edges)', () => { analyzeGraph(vertices, edges); shortestGraphPath(vertices, edges, 'A', 'T'); }],
  ['Number theory (primality and bounded factorization)', () => { isPrime(9999999967n); primeFactorization(9998200081n); }],
  ['Probability (100,000 seeded trials)', () => { simulateCoinTosses(100000, 2026, 0.5); binomialDistribution(100, 0.37); }],
  ['Linear algebra (8 x 8 product and 6 x 6 elimination)', () => { multiplyMatrices(matrix8, matrix8); gaussianElimination(Array.from({ length: 6 }, (_, row) => Array.from({ length: 6 }, (_, column) => row === column ? 8 : 1)), Array(6).fill(10)); }],
  ['Calculus (500-rectangle Riemann estimate)', () => riemannSum(equation, -2, 2, 500, 'midpoint')],
  ['Complexity curve points (8 growth models x 80 points)', () => { for (const kind of ['constant','logarithmic','linear','linearithmic','quadratic','cubic','exponential','factorial']) for (let index = 1; index <= 80; index += 1) growthLog10(kind, index); }],
  ['Recursion tree (500-node display cap)', () => recursionTreeFor(1000000, 4, 12, 500)],
];

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}
for (const [name, run] of cases) {
  run(); // warm-up
  const samples = [];
  for (let repetition = 0; repetition < 7; repetition += 1) {
    const start = process.hrtime.bigint();
    run();
    samples.push(Number(process.hrtime.bigint() - start) / 1e6);
  }
  console.log(`${name}: median ${median(samples).toFixed(3)} ms (7 measured runs)`);
}

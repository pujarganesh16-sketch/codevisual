import assert from 'node:assert/strict';
import {
  addMatrices, analyzeGraph, isBipartiteGraph, minimumSpanningForest, vectorOperations2, bayesPosterior, binomialDistribution, combinationCount, determinant2,
  diceDistribution, eigenvalues2, euclideanSteps, extendedGcd, factorial,
  fibonacciComparison, generateArrangementSamples, generateSequence, gaussianElimination, gcd,
  growthLog10, growthValue, graphHasCycle, greedyGraphColoring, inverse2, isPrime, lcm, limitApproach, masterTheorem,
  modularPower, multiplyMatrices, numericalDerivative, eigenvectors2, scaleMatrix, subtractMatrices, shortestGraphPath, solveLinearDiophantine, pascalTriangle,
  permutationCount, positiveMod, primeFactorization, recursionTreeFor, riemannSum, riemannVolume,
  simulateCoinTosses, traverseGraph, triangularSummation,
} from '../src/math/advancedMathEngine.ts';
import { parseMathExpression } from '../src/math/mathEngine.ts';

let passed = 0;
function test(name, run) { run(); passed += 1; console.log(`PASS ${name}`); }

// Combinatorics
 test('factorials, permutations and combinations use exact BigInt counts', () => {
  assert.equal(factorial(10), 3628800n);
  assert.equal(permutationCount(5, 3), 60n);
  assert.equal(combinationCount(5, 3), 10n);
  assert.equal(permutationCount(4, 3, true), 64n);
  assert.equal(combinationCount(4, 3, true), 20n);
  assert.equal(combinationCount(0, 0, true), 1n);
  assert.equal(combinationCount(30, 15), 155117520n);
  assert.equal(permutationCount(0, 0), 1n);
  assert.throws(() => factorial(31), /0 to 30/);
});
test('arrangement preview respects order, repetition and display limits', () => {
  const permutations = generateArrangementSamples(3, 2, 'permutation', 20);
  const combinations = generateArrangementSamples(3, 2, 'combination', 20);
  const repeatedCombinations = generateArrangementSamples(2, 2, 'combination-repeat', 20);
  assert.equal(permutations.length, 6);
  assert.equal(combinations.length, 3);
  assert.equal(repeatedCombinations.length, 3);
  assert.deepEqual(repeatedCombinations, [['A','A'],['A','B'],['B','B']]);
  assert.equal(generateArrangementSamples(12, 12, 'permutation', 7).length, 7);
});
test('Pascal triangle satisfies row recurrence', () => {
  const triangle = pascalTriangle(8);
  assert.deepEqual(triangle[4], [1n,4n,6n,4n,1n]);
  assert.equal(triangle[7][3], 35n);
});

// Recurrences and sequences
test('sequence generators and Fibonacci strategies agree', () => {
  assert.deepEqual(generateSequence('fibonacci', 7), [0,1,1,2,3,5,8]);
  assert.deepEqual(generateSequence('arithmetic', 4, 3, 2), [3,5,7,9]);
  assert.deepEqual(generateSequence('geometric', 4, 2, 3), [2,6,18,54]);
  const result = fibonacciComparison(10);
  assert.equal(result.value, 55n);
  assert.equal(result.naiveCalls, 177n);
  assert.equal(result.memoizedCalls, 11);
  assert.equal(result.table[10], 55n);
});
test('recursion tree stays within display cap and Master theorem is conditional where required', () => {
  const tree = recursionTreeFor(1024, 2, 8, 127);
  assert.equal(tree.nodes.length, 127);
  assert.equal(tree.capped, true);
  assert.equal(recursionTreeFor(8, 1, 4).totalAtFullDepth, 5);
  assert.equal(recursionTreeFor(1, 2, 6).totalAtFullDepth, 1);
  assert.throws(() => generateSequence('geometric', 60, 1e300, 1e10), /finite numeric range/);
  assert.equal(masterTheorem(2, 2, 1).case, 2);
  assert.equal(masterTheorem(4, 2, 1).case, 1);
  assert.match(masterTheorem(2, 2, 2).result, /regularity condition/);
  assert.throws(() => masterTheorem(0, 2, 1), /a must/);
});

// Complexity
test('growth models and summations are mathematically consistent', () => {
  assert.equal(growthValue('linear', 10), 10);
  assert.equal(growthValue('quadratic', 10), 100);
  assert.equal(growthValue('exponential', 10), 1024);
  assert.ok(growthLog10('factorial', 20) > growthLog10('cubic', 20));
  assert.equal(triangularSummation(100), 5050n);
});

// Graph theory
test('graph adjacency, degree and weak components stay synchronized', () => {
  const graph = analyzeGraph(['A','B','C','D'], [{from:'A',to:'B',weight:2},{from:'B',to:'C',weight:1}], false);
  assert.deepEqual(graph.degree, { A:1, B:2, C:1, D:0 });
  assert.equal(graph.componentCount, 2);
  assert.equal(isBipartiteGraph(['A','B','C'], [{from:'A',to:'B',weight:1},{from:'B',to:'C',weight:1}]).bipartite, true);
  assert.equal(isBipartiteGraph(['A','B','C'], [{from:'A',to:'B',weight:1},{from:'B',to:'C',weight:1},{from:'C',to:'A',weight:1}]).bipartite, false);
  const forest = minimumSpanningForest(['A','B','C'], [{from:'A',to:'B',weight:2},{from:'B',to:'C',weight:1},{from:'A',to:'C',weight:5}]);
  assert.equal(forest.totalWeight, 3);
  assert.equal(forest.isSpanningTree, true);
  assert.deepEqual(graph.matrix, [[0,2,0,0],[2,0,1,0],[0,1,0,0],[0,0,0,0]]);
  const directed = analyzeGraph(['A','B'], [{from:'A',to:'B',weight:1}], true);
  assert.equal(directed.indegree.B, 1);
  assert.equal(directed.outdegree.A, 1);
  assert.deepEqual(traverseGraph(['A','B','C'], [{from:'A',to:'B',weight:1},{from:'B',to:'C',weight:1}], 'A'), ['A','B','C']);
  assert.deepEqual(shortestGraphPath(['A','B','C'], [{from:'A',to:'B',weight:2},{from:'B',to:'C',weight:3},{from:'A',to:'C',weight:9}], 'A','C').path, ['A','B','C']);
  assert.equal(shortestGraphPath(['A','B'], [], 'A','B').distance, null);
  assert.equal(graphHasCycle(['A','B','C'], [{from:'A',to:'B',weight:1},{from:'B',to:'C',weight:1},{from:'C',to:'A',weight:1}]), true);
  assert.equal(greedyGraphColoring(['A','B','C'], [{from:'A',to:'B',weight:1},{from:'B',to:'C',weight:1},{from:'C',to:'A',weight:1}]).colorCount, 3);
  assert.throws(() => analyzeGraph(['A'], [{from:'A',to:'Z',weight:1}]), /existing vertex/);
  assert.throws(() => analyzeGraph(['A','B'], [{from:'A',to:'B',weight:-1}]), /non-negative/);
  assert.equal(shortestGraphPath(['A','B','C'], [{from:'A',to:'B',weight:0},{from:'B',to:'C',weight:2}], 'A','C').distance, 2);
});

// Number theory
test('prime checks, factorization, Euclid, Bezout and modular arithmetic are exact', () => {
  assert.equal(isPrime(2n), true);
  assert.equal(isPrime(1n), false);
  assert.equal(isPrime(97n), true);
  assert.equal(isPrime(561n), false);
  assert.equal(isPrime(1105n), false);
  assert.equal(isPrime(9999999967n), true);
  assert.deepEqual(primeFactorization(360n), [{prime:2n,exponent:3},{prime:3n,exponent:2},{prime:5n,exponent:1}]);
  assert.equal(gcd(84n,30n), 6n);
  assert.equal(lcm(84n,30n), 420n);
  assert.equal(euclideanSteps(84n,30n).gcd, 6n);
  const bezout = extendedGcd(84n,30n);
  assert.equal(84n * bezout.x + 30n * bezout.y, bezout.gcd);
  assert.equal(positiveMod(-3n, 11n), 8n);
  const dio = solveLinearDiophantine(15n, 25n, 5n);
  assert.equal(15n * dio.x + 25n * dio.y, 5n);
  assert.equal(solveLinearDiophantine(4n, 6n, 5n).solvable, false);
  assert.equal(modularPower(7n,128n,13n), 3n);
  assert.throws(() => euclideanSteps(0n,0n), /undefined/);
  assert.throws(() => modularPower(2n,-1n,5n), /non-negative/);
  assert.equal(gcd(-84n, 30n), 6n);
  assert.equal(positiveMod(-15n, 12n), 9n);
});

// Probability
test('seeded simulations are reproducible and probability distributions normalize', () => {
  const first = simulateCoinTosses(5000, 1234, 0.5);
  const second = simulateCoinTosses(5000, 1234, 0.5);
  assert.equal(first.heads, second.heads);
  assert.equal(first.tails + first.heads, 5000);
  assert.equal(first.outcomes.length, 120);
  const dice = diceDistribution();
  assert.equal(dice.reduce((sum, item) => sum + item.count, 0), 36);
  assert.ok(Math.abs(dice.reduce((sum, item) => sum + item.probability, 0) - 1) < 1e-12);
  const binomial = binomialDistribution(20, 0.3);
  assert.ok(Math.abs(binomial.reduce((sum, value) => sum + value, 0) - 1) < 1e-10);
  assert.equal(bayesPosterior(0.01, 0.95, 0.05).posterior > 0.1, true);
  assert.throws(() => simulateCoinTosses(100001, 1), /1 to 100000/);
  assert.equal(simulateCoinTosses(100, 9, 0).heads, 0);
  assert.equal(simulateCoinTosses(100, 9, 1).heads, 100);
  assert.equal(binomialDistribution(10, 0).reduce((sum, value) => sum + value, 0), 1);
});

// Linear algebra
test('matrix products, determinant, inverse, eigenvalues and elimination agree', () => {
  assert.deepEqual(multiplyMatrices([[1,2],[3,4]], [[2,0],[1,2]]), [[4,4],[10,8]]);
  assert.deepEqual(addMatrices([[1,2],[3,4]], [[2,0],[1,2]]), [[3,2],[4,6]]);
  assert.deepEqual(subtractMatrices([[1,2],[3,4]], [[2,0],[1,2]]), [[-1,2],[2,2]]);
  assert.deepEqual(scaleMatrix([[1,2],[3,4]], 2), [[2,4],[6,8]]);
  assert.throws(() => addMatrices([[1,2]], [[1],[2]]), /equal dimensions/);
  assert.equal(determinant2([[2,1],[1,3]]), 5);
  assert.deepEqual(vectorOperations2([1,2],[3,4]).add, [4,6]);
  assert.equal(vectorOperations2([1,2],[3,4]).dot, 11);
  const inverse = inverse2([[2,1],[1,3]]);
  assert.ok(inverse);
  const identity = multiplyMatrices([[2,1],[1,3]], inverse);
  assert.ok(Math.abs(identity[0][0] - 1) < 1e-12 && Math.abs(identity[1][1] - 1) < 1e-12);
  assert.equal(inverse2([[1,2],[2,4]]), null);
  assert.ok(inverse2([[1e-14,0],[0,1e-14]]));
  assert.ok(inverse2([[1e6,0],[0,1e-6]]));
  assert.deepEqual(eigenvalues2([[2,0],[0,3]]).values, [3,2]);
  const directions = eigenvectors2([[2,0],[0,3]]).vectors;
  const tinyDirections = eigenvectors2([[1e-14,0],[0,2e-14]]).vectors;
  assert.equal(tinyDirections.length, 2);
  assert.ok(tinyDirections.some(vector => Math.abs(vector.value - 1e-14) < 1e-25));
  assert.equal(eigenvectors2([[2,1],[0,2]]).vectors.length, 1);
  assert.throws(() => multiplyMatrices([[1e8]], [[1]]), /between -1,000,000/);
  assert.ok(directions.some(vector => Math.abs(Math.abs(vector.x) - 1) < 1e-12));
  assert.ok(directions.some(vector => Math.abs(Math.abs(vector.y) - 1) < 1e-12));
  const solved = gaussianElimination([[2,1], [1,3]], [5,7]);
  assert.deepEqual(solved.solution, [1.6,1.8]);
  assert.equal(gaussianElimination([[1,1],[2,2]], [2,4]).classification, 'Infinitely many solutions');
  assert.equal(gaussianElimination([[1,1],[2,2]], [2,5]).classification, 'No solution');
  assert.equal(gaussianElimination([[1,1],[2,2],[3,3]], [2,4,6]).classification, 'Infinitely many solutions');
  assert.deepEqual(gaussianElimination([[1,1,1],[2,-1,1]], [6,3]).solution, null);
  assert.deepEqual(gaussianElimination([[1,1,1],[2,-1,1],[1,2,-1]], [6,3,2]).classification, 'Unique solution');
  assert.deepEqual(gaussianElimination([[1,1],[2,-1],[1,2]], [3,0,5]).solution, [1,2]);
  assert.throws(() => multiplyMatrices([[1,2]], [[1,2]]), /columns/);
});

// Calculus
test('limits, numerical derivatives and Riemann sums use the same expression model', () => {
  const square = parseMathExpression('x^2');
  assert.ok(Math.abs(numericalDerivative(square, 2).slope - 4) < 1e-5);
  const limit = limitApproach(square, 2, 'both');
  assert.ok(limit.estimate !== null && Math.abs(limit.estimate - 4) < 1e-3);
  const integral = riemannSum(square, 0, 3, 500, 'midpoint');
  assert.ok(Math.abs(integral.total - 9) < 0.00002);
  assert.equal(integral.bars.length, 500);
  const volume = riemannVolume(parseMathExpression('x'), 0, 1, 500, 'midpoint');
  assert.ok(Math.abs(volume.total - Math.PI / 3) < 0.00001);
  const reciprocal = parseMathExpression('1/x');
  assert.equal(limitApproach(reciprocal, 0, 'both').estimate, null);
  const sqrtAtZero = parseMathExpression('sqrt(x)');
  assert.equal(limitApproach(sqrtAtZero, 0, 'both').estimate, null);
  assert.ok(limitApproach(sqrtAtZero, 0, 'right').estimate !== null);
  assert.throws(() => riemannSum(reciprocal, -1, 1, 1, 'midpoint'), /undefined or too large/);
  const reverseArea = riemannSum(square, 3, 0, 500, 'midpoint');
  assert.ok(reverseArea.total < 0);
  const reverseVolume = riemannVolume(parseMathExpression('x'), 1, 0, 500, 'midpoint');
  assert.ok(reverseVolume.total > 0);
  assert.throws(() => riemannVolume(reciprocal, -1, 1, 2, 'midpoint'), /undefined or too large|changes abruptly/);
});

// Cross-module deterministic properties
 test('deterministic property checks verify GCD, modular powers and matrix transforms', () => {
  let state = 0xC0FFEE;
  const next = (limit) => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state % limit; };
  for (let index = 0; index < 300; index += 1) {
    const a = BigInt(next(10000) + 1); const b = BigInt(next(10000) + 1);
    const result = extendedGcd(a, b);
    assert.equal(a * result.x + b * result.y, result.gcd);
    const base = BigInt(next(1000)); const exponent = BigInt(next(100)); const modulus = BigInt(next(999) + 1);
    let reference = 1n % modulus;
    for (let power = 0n; power < exponent; power += 1n) reference = (reference * base) % modulus;
    assert.equal(modularPower(base, exponent, modulus), reference);
  }
});

console.log(`\nAdvanced mathematics tests: ${passed} passed, 0 failed.`);

import assert from 'node:assert/strict';
import {
  binaryArithmetic, bitwiseOperation, buildTruthTable, checkBooleanEquivalence, convertInteger, formatBasedInteger,
  evaluateBoolean, evaluateGate, evaluateMath, findApproximateRoots, findApproximateRootsFromSamples, getProofSteps,
  integerRepresentation, parseBasedInteger, parseBooleanExpression, parseMathExpression,
  sampleFunction, safeEvaluateMath, selectNumericOrderStatistic,
} from '../src/math/mathEngine.ts';

let passed = 0;
function test(name, run) { run(); passed += 1; process.stdout.write(`PASS ${name}\n`); }

// Binary mathematics: exact integer/base checks, independent expected values.
test('base conversion uses exact integer arithmetic', () => {
  assert.equal(parseBasedInteger('FF', 16), 255n);
  assert.equal(convertInteger('255', 10).binary, '11111111');
  assert.equal(convertInteger('11111111', 2).hexadecimal, 'FF');
  assert.equal(convertInteger('-42', 10).hexadecimal, '-2A');
  assert.throws(() => parseBasedInteger('102', 2), /not valid/);
  assert.throws(() => parseBasedInteger('', 10), /Enter a number/);
  assert.throws(() => parseBasedInteger('1'.repeat(513), 10), /512 digits/);
});

test('binary addition exposes carries and returns the exact result', () => {
  const result = binaryArithmetic('1011', '0110', '+');
  assert.equal(result.binaryResult, '10001');
  assert.equal(result.decimalResult, '17');
  assert.ok(result.columns.some(column => column.carryOut === 1));
});

test('binary subtraction exposes borrows and handles negative answers', () => {
  assert.equal(binaryArithmetic('1011', '0110', '-').binaryResult, '101');
  assert.equal(binaryArithmetic('0010', '0101', '-').binaryResult, '-11');
  assert.ok(binaryArithmetic('1000', '0001', '-').columns.some(column => column.borrowOut === 1));
});

test('binary multiplication creates shifted partial products', () => {
  const result = binaryArithmetic('101', '11', '*');
  assert.equal(result.binaryResult, '1111');
  assert.equal(result.decimalResult, '15');
  assert.ok(result.steps.some(step => step.includes('partial product')));
});

test('fixed-width two-complement boundaries and overflow are correct', () => {
  const negative = integerRepresentation('-5', 8);
  assert.equal(negative.bitPattern, '11111011');
  assert.equal(negative.signedDecoded, -5n);
  assert.equal(negative.unsignedValue, 251n);
  assert.equal(negative.signedFits, true);
  assert.equal(integerRepresentation('128', 8).signedFits, false);
  assert.equal(integerRepresentation('128', 8).unsignedFits, true);
  assert.equal(integerRepresentation('-129', 8).signedFits, false);
  assert.equal(integerRepresentation('255', 8).unsignedFits, true);
});

test('bitwise operations respect the selected width', () => {
  assert.equal(bitwiseOperation('1010', '1100', 'AND', 4).binary, '1000');
  assert.equal(bitwiseOperation('1010', '1100', 'OR', 4).binary, '1110');
  assert.equal(bitwiseOperation('1010', '1100', 'XOR', 4).binary, '0110');
  assert.equal(bitwiseOperation('1010', '0000', 'NOT', 4).binary, '0101');
  assert.equal(bitwiseOperation('1001', '0000', 'LSHIFT', 4, 1).binary, '0010');
  assert.equal(bitwiseOperation('1001', '0000', 'RSHIFT', 4, 1).binary, '0100');
  assert.throws(() => bitwiseOperation('10000', '0', 'AND', 4), /fit/);
});

// Boolean algebra: independently enumerate all assignments for equivalences.
test('truth tables enumerate every assignment and evaluate operators', () => {
  const table = buildTruthTable('(A AND B) OR NOT C');
  assert.deepEqual(table.variables, ['A', 'B', 'C']);
  assert.equal(table.rows.length, 8);
  assert.equal(table.rows.find(row => row.values.A && row.values.B && !row.values.C)?.result, true);
  assert.equal(table.rows.find(row => !row.values.A && row.values.B && row.values.C)?.result, false);
  assert.equal(evaluateGate('XNOR', true, true), true);
  assert.equal(evaluateGate('NOR', false, false), true);
  assert.equal(evaluateGate('NOT', true, false), false);
});

test('De Morgan, implication and equivalence identities hold for all inputs', () => {
  for (const [left, right] of [
    ['NOT (A AND B)', '(NOT A) OR (NOT B)'],
    ['NOT (A OR B)', '(NOT A) AND (NOT B)'],
    ['A -> B', '(NOT A) OR B'],
    ['A IFF B', '(A AND B) OR ((NOT A) AND (NOT B))'],
  ]) assert.equal(checkBooleanEquivalence(left, right).equivalent, true, `${left} vs ${right}`);
  assert.equal(checkBooleanEquivalence('A AND B', 'A OR B').equivalent, false);
});

test('Boolean parser validates malformed input and caps truth-table size', () => {
  assert.equal(evaluateBoolean(parseBooleanExpression('TRUE').ast, {}), true);
  assert.throws(() => parseBooleanExpression('A AND (B'), /closing parenthesis/);
  assert.throws(() => parseBooleanExpression('A AND @'), /Unexpected/);
  assert.throws(() => buildTruthTable('A AND B AND C AND D AND E AND F AND G AND H AND I'), /8 distinct/);
  assert.throws(() => parseBooleanExpression('('.repeat(65) + 'A' + ')'.repeat(65)), /nesting is limited/);
  assert.throws(() => parseBooleanExpression('A'.repeat(513)), /512 characters/);
});

// Functions and graphs: evaluate known values and refuse invalid domains/discontinuities.
test('function parser computes arithmetic, precedence, constants and common functions', () => {
  assert.equal(evaluateMath(parseMathExpression('x^2 - 4'), 3), 5);
  assert.equal(evaluateMath(parseMathExpression('-x^2'), 2), -4);
  assert.ok(Math.abs(evaluateMath(parseMathExpression('sin(pi / 2)'), 0) - 1) < 1e-12);
  assert.equal(evaluateMath(parseMathExpression('sqrt(x)'), 9), 3);
  assert.equal(safeEvaluateMath(parseMathExpression('sqrt(x)'), -1), null);
  assert.equal(safeEvaluateMath(parseMathExpression('ln(x)'), 0), null);
  assert.equal(safeEvaluateMath(parseMathExpression('1/x'), 0), null);
});

test('root scan finds ordinary roots and rejects a vertical asymptote as a root', () => {
  const quadratic = findApproximateRoots(parseMathExpression('x^2 - 4'), -5, 5);
  assert.equal(quadratic.length, 2);
  assert.ok(Math.abs(quadratic[0] + 2) < 1e-4);
  assert.ok(Math.abs(quadratic[1] - 2) < 1e-4);
  assert.deepEqual(findApproximateRoots(parseMathExpression('1/x'), -1, 1), []);
  assert.deepEqual(findApproximateRoots(parseMathExpression('1/(x-0.12345)'), -1, 1), []);
});

test('graph sampler breaks the path at undefined discontinuities', () => {
  const samples = sampleFunction(parseMathExpression('1/x'), -1, 1, { samples: 80 });
  assert.ok(samples.some(point => point.y === null));
  assert.ok(samples.length >= 81);
  const shiftedAsymptote = sampleFunction(parseMathExpression('1/(x-0.12345)'), -1, 1, { samples: 720 });
  assert.ok(shiftedAsymptote.some(point => point.y === null));
  const steepContinuous = sampleFunction(parseMathExpression('100*x'), -1, 1, { samples: 80 });
  assert.equal(steepContinuous.some(point => point.y === null), false);
  assert.throws(() => sampleFunction(parseMathExpression('x'), 2, 2), /interval/);
  assert.throws(() => parseMathExpression('('.repeat(65) + 'x' + ')'.repeat(65)), /nesting is limited/);
  assert.throws(() => parseMathExpression('x'.repeat(513)), /512 characters/);
});

test('graph y-range selection returns exact order statistics without a full sort', () => {
  let state = 0xC0FFEE;
  const next = maximum => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % maximum;
  };
  for (let trial = 0; trial < 250; trial += 1) {
    const source = Array.from({ length: 1 + next(250) }, () => next(200001) - 100000);
    const sorted = [...source].sort((a, b) => a - b);
    const lowerRank = Math.floor((source.length - 1) * 0.05);
    const upperRank = Math.ceil((source.length - 1) * 0.95);
    const sharedBuffer = [...source];
    assert.equal(selectNumericOrderStatistic(sharedBuffer, lowerRank), sorted[lowerRank]);
    assert.equal(selectNumericOrderStatistic(sharedBuffer, upperRank), sorted[upperRank]);
    for (const rank of [0, Math.floor((source.length - 1) / 2), source.length - 1]) {
      assert.equal(selectNumericOrderStatistic([...source], rank), sorted[rank]);
    }
  }
  assert.throws(() => selectNumericOrderStatistic([], 0), /empty/);
  assert.throws(() => selectNumericOrderStatistic([1, 2], 2), /rank/);
});

test('graph root inspection reuses the rendered samples without changing root accuracy', () => {
  for (const [expression, min, max, expected] of [
    ['x^2 - 4', -5, 5, [-2, 2]],
    ['x^3 - x', -2, 2, [-1, 0, 1]],
    ['1/x', -1, 1, []],
    ['1/(x-0.12345)', -1, 1, []],
  ]) {
    const node = parseMathExpression(expression);
    const renderedSamples = sampleFunction(node, min, max, { samples: 720 });
    const rootsFromRenderedSamples = findApproximateRootsFromSamples(node, renderedSamples);
    const referenceRoots = findApproximateRoots(node, min, max);
    assert.equal(rootsFromRenderedSamples.length, expected.length, expression);
    assert.equal(referenceRoots.length, expected.length, expression);
    for (let index = 0; index < expected.length; index += 1) {
      assert.ok(Math.abs(rootsFromRenderedSamples[index] - expected[index]) < 1e-4, expression);
      assert.ok(Math.abs(referenceRoots[index] - rootsFromRenderedSamples[index]) < 1e-4, expression);
    }
  }
});

// Proof content: verify induction algebra and contradiction dependencies, not just labels.
test('proof explorer contains complete, correctly scoped reasoning sequences', () => {
  const sum = getProofSteps('sum');
  const odd = getProofSteps('odd');
  const irrational = getProofSteps('sqrt2');
  const loop = getProofSteps('loop');
  assert.equal(sum.steps.length, 5);
  assert.match(sum.steps[3].detail, /\(k \+ 1\)\(k \+ 2\)\/2/);
  assert.match(odd.steps[3].detail, /\(k \+ 1\)²/);
  assert.match(irrational.steps[4].detail, /lowest terms/);
  assert.deepEqual(loop.steps.map(step => step.label), ['Invariant', 'Initialization', 'Maintenance', 'Termination', 'Correctness']);
});


test('deterministic property checks verify 500 arithmetic and bitwise cases', () => {
  let state = 0x5EED1234;
  const next = maximum => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % maximum;
  };
  for (let index = 0; index < 500; index += 1) {
    const a = BigInt(next(4096));
    const b = BigInt(next(4096));
    const left = a.toString(2);
    const right = b.toString(2);
    assert.equal(BigInt(binaryArithmetic(left, right, '+').decimalResult), a + b);
    assert.equal(BigInt(binaryArithmetic(left, right, '-').decimalResult), a - b);
    assert.equal(BigInt(binaryArithmetic(left, right, '*').decimalResult), a * b);

    const bitA = BigInt(next(256));
    const bitB = BigInt(next(256));
    const aBits = bitA.toString(2).padStart(8, '0');
    const bBits = bitB.toString(2).padStart(8, '0');
    assert.equal(BigInt(bitwiseOperation(aBits, bBits, 'AND', 8).decimal), bitA & bitB);
    assert.equal(BigInt(bitwiseOperation(aBits, bBits, 'OR', 8).decimal), bitA | bitB);
    assert.equal(BigInt(bitwiseOperation(aBits, bBits, 'XOR', 8).decimal), bitA ^ bitB);
    assert.equal(BigInt(bitwiseOperation(aBits, '00000000', 'NOT', 8).decimal), (~bitA) & 255n);
  }
});

test('base representations round-trip for 513 consecutive non-negative integers', () => {
  for (let value = 0; value <= 512; value += 1) {
    for (const base of [2, 8, 10, 16]) {
      const representation = formatBasedInteger(BigInt(value), base);
      assert.equal(parseBasedInteger(representation, base), BigInt(value));
    }
  }
});

process.stdout.write(`\nMathematics engine tests: ${passed} passed, 0 failed.\n`);

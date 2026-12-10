import assert from 'node:assert/strict';
import {
  STRUCTURE_GROUPS, STRUCTURE_INFO, createInitialData, buildOperationTrace,
  getPythonCode, getTrieWords, getGraphAdjacency, getHashIndex, getOperationPythonLine, getFramePythonLine, setGraphDirected
} from '../src/dataStructureEngine.ts';

const all = STRUCTURE_GROUPS.flatMap(group => group.ids);
assert.equal(all.length, 16, 'exactly 16 structures are in scope');
assert.equal(new Set(all).size, 16, 'structure list contains no duplicates');
for (const kind of all) {
  for (const supportedOperation of STRUCTURE_INFO[kind].operations) {
    const mappedLine = getOperationPythonLine(kind, supportedOperation);
    assert.ok(mappedLine >= 1 && mappedLine <= getPythonCode(kind).length, `${kind}/${supportedOperation} has a valid Python line reference`);
  }
  const data = createInitialData(kind);
  assert.equal(data.kind, kind);
  assert.ok(getPythonCode(kind).length >= 5, `${kind} includes a Python implementation`);
  assert.ok(STRUCTURE_INFO[kind].operations.length > 0);
}
const run = (kind, operation, value, secondary, tertiary, extra = {}) => buildOperationTrace(kind, createInitialData(kind, extra), operation, { value, secondary, tertiary, ...extra });

// Phase 1: arrays, linked lists, stack, queue.
let trace = run('array', 'insert', '15', '1');
assert.deepEqual(trace.frames.at(-1).data.values, [10, 15, 20, 30]);
assert.ok(trace.frames.some(frame => frame.data.values.join(',') === '10,20,30,30'), 'array insertion exposes the first actual right shift');
assert.ok(trace.frames.some(frame => frame.data.values.join(',') === '10,20,20,30'), 'array insertion exposes the second actual right shift');
trace = run('array', 'delete', '1');
assert.deepEqual(trace.frames.at(-1).data.values, [10, 30]);
trace = run('array', 'update', '1', '99');
assert.deepEqual(trace.frames.at(-1).data.values, [10, 99, 30]);
trace = run('array', 'access', '1');
assert.equal(trace.result, '20');
trace = run('array', 'search', '30');
assert.match(trace.result, /index 2/);
trace = run('array', 'traverse');
assert.match(trace.result, /10, 20, 30/);
for (const variant of ['singly', 'doubly', 'circular']) {
  let list = createInitialData('linked-list', { listMode: variant });
  trace = buildOperationTrace('linked-list', list, 'insert-front', { value: '5', variant });
  list = trace.frames.at(-1).data;
  assert.deepEqual(list.values, [5, 10, 20, 30]);
  assert.equal(list.links[0].value, 5);
  if (variant === 'doubly') assert.equal(list.links[1].prev, list.links[0].id);
  if (variant === 'circular') assert.equal(list.links.at(-1).next, list.head);
  trace = buildOperationTrace('linked-list', list, 'delete-position', { value: '1', variant });
  assert.deepEqual(trace.frames.at(-1).data.values, [5, 20, 30]);
}
trace = run('stack', 'push', '55');
assert.deepEqual(trace.frames.at(-1).data.values, [10, 20, 30, 55]);
trace = buildOperationTrace('stack', trace.frames.at(-1).data, 'pop');
assert.deepEqual(trace.frames.at(-1).data.values, [10, 20, 30]);
assert.throws(() => buildOperationTrace('stack', { ...createInitialData('stack'), values: [] }, 'pop'), /empty/);
trace = run('queue', 'enqueue', '40');
assert.deepEqual(trace.frames.at(-1).data.values, [10, 20, 30, 40]);
trace = buildOperationTrace('queue', trace.frames.at(-1).data, 'dequeue');
assert.deepEqual(trace.frames.at(-1).data.values, [20, 30, 40]);

// Phase 2: ring buffer, deque, chaining hash map and set.
trace = run('circular-queue', 'dequeue');
let ring = trace.frames.at(-1).data;
assert.equal(ring.front, 1); assert.equal(ring.size, 2);
trace = buildOperationTrace('circular-queue', ring, 'enqueue', { value: '44' });
ring = trace.frames.at(-1).data;
assert.equal(ring.rear, 3); assert.equal(ring.slots[3], 44);
trace = run('deque', 'insert-front', '5');
assert.deepEqual(trace.frames.at(-1).data.values, [5, 10, 20, 30]);
trace = buildOperationTrace('deque', trace.frames.at(-1).data, 'delete-rear');
assert.deepEqual(trace.frames.at(-1).data.values, [5, 10, 20]);
const hashData = createInitialData('hash-table');
const collidingKey = (() => { const known = new Map(); for (let i = 0; i < 500; i++) { const k = `key${i}`; const idx = getHashIndex(k, 7); if (known.has(idx)) return [known.get(idx), k]; known.set(idx, k); } throw new Error('No collision found'); })();
trace = buildOperationTrace('hash-table', hashData, 'insert', { value: collidingKey[0], secondary: '111' });
trace = buildOperationTrace('hash-table', trace.frames.at(-1).data, 'insert', { value: collidingKey[1], secondary: '222' });
assert.ok(trace.frames.at(-1).stats.collisions >= 1);
trace = buildOperationTrace('hash-table', trace.frames.at(-1).data, 'resize', { value: 'x', secondary: '11' });
assert.equal(trace.frames.at(-1).data.buckets.length, 11);
trace = run('hash-set', 'add', 'unique-key');
trace = buildOperationTrace('hash-set', trace.frames.at(-1).data, 'add', { value: 'unique-key' });
assert.match(trace.result, /duplicate prevented/);
trace = run('hash-set', 'contains', '10');
assert.match(trace.result, /present/);

// Phase 3: binary tree, BST, AVL, heap, trie.
trace = run('binary-tree', 'insert', '40');
assert.equal(trace.frames.at(-1).data.treeNodes.length, 4);
trace = buildOperationTrace('binary-tree', trace.frames.at(-1).data, 'insert', { value: '40' });
assert.equal(trace.frames.at(-1).data.treeNodes.length, 5, 'ordinary binary trees may contain duplicate values');
const duplicateIds = trace.frames.at(-1).data.treeNodes.filter(node => node.value === 40).map(node => node.id);
assert.equal(new Set(duplicateIds).size, 2, 'duplicate-valued tree nodes retain distinct identities');
trace = buildOperationTrace('binary-tree', trace.frames.at(-1).data, 'inorder');
assert.deepEqual(trace.frames.slice(1).filter(frame => frame.label.startsWith('Visit ')).map(frame => frame.data.active[0]).length, 5, 'traversal highlights every actual node, including duplicates');
trace = buildOperationTrace('binary-tree', trace.frames.at(-1).data, 'inorder');
assert.ok(trace.result.includes('10') && trace.result.includes('40'));
trace = run('bst', 'insert', '25');
let tree = trace.frames.at(-1).data;
assert.deepEqual(tree.treeNodes.length, 4);
assert.equal(buildOperationTrace('bst', tree, 'search', { value: '25' }).result, 'Found 25.');
trace = buildOperationTrace('bst', tree, 'delete', { value: '20' });
assert.deepEqual(buildOperationTrace('bst', trace.frames.at(-1).data, 'inorder').result, '10 → 25 → 30');
const assertAvlInvariants = (avl, context) => {
  const byId = new Map(avl.treeNodes.map(node => [node.id, node]));
  const roots = avl.treeNodes.filter(node => node.parent === null);
  assert.equal(roots.length, avl.treeNodes.length ? 1 : 0, `${context}: exactly one root`);
  const seen = new Set();
  const visit = (id, min = -Infinity, max = Infinity, parent = null) => {
    if (!id) return 0;
    assert.ok(!seen.has(id), `${context}: no cycles`); seen.add(id);
    const node = byId.get(id); assert.ok(node, `${context}: child reference resolves`);
    assert.ok(node.value > min && node.value < max, `${context}: BST ordering`);
    assert.equal(node.parent, parent, `${context}: parent link`);
    const left = visit(node.left, min, node.value, id);
    const right = visit(node.right, node.value, max, id);
    assert.equal(node.height, 1 + Math.max(left, right), `${context}: stored height`);
    assert.ok(Math.abs(left - right) <= 1, `${context}: AVL balance`);
    return node.height;
  };
  if (roots[0]) visit(roots[0].id);
  assert.equal(seen.size, avl.treeNodes.length, `${context}: all nodes are reachable`);
};
let avl = createInitialData('avl-tree');
for (const v of [40, 50, 25, 5, 35, 45, 60, 1, 7, 28]) {
  avl = buildOperationTrace('avl-tree', avl, 'insert', { value: String(v) }).frames.at(-1).data;
  assertAvlInvariants(avl, `seed insertion ${v}`);
}
for (const v of [50, 1, 25]) {
  avl = buildOperationTrace('avl-tree', avl, 'delete', { value: String(v) }).frames.at(-1).data;
  assertAvlInvariants(avl, `seed deletion ${v}`);
}
// Exercise all four insertion rotation cases from an empty AVL tree.
for (const sequence of [[30, 20, 10], [10, 20, 30], [30, 10, 20], [10, 30, 20]]) {
  const empty = createInitialData('avl-tree'); empty.treeNodes = []; empty.nextId = 1;
  let candidate = empty; let rotations = 0;
  for (const item of sequence) {
    const step = buildOperationTrace('avl-tree', candidate, 'insert', { value: String(item) });
    rotations += step.frames.at(-1).stats.rotations;
    candidate = step.frames.at(-1).data;
    assertAvlInvariants(candidate, `rotation sequence ${sequence.join('-')}`);
  }
  assert.ok(rotations > 0, `AVL rotation occurred for ${sequence.join('-')}`);
}
// Deterministic randomized sequences verify insert/delete invariants beyond hand-picked examples.
let seed = 0x51A7;
const random = max => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % max; };
for (let sample = 0; sample < 24; sample += 1) {
  const empty = createInitialData('avl-tree'); empty.treeNodes = []; empty.nextId = 1;
  let candidate = empty;
  const values = Array.from({ length: 20 }, (_, i) => i * 10 + sample * 1000 + random(9));
  for (const item of values) {
    candidate = buildOperationTrace('avl-tree', candidate, 'insert', { value: String(item) }).frames.at(-1).data;
    assertAvlInvariants(candidate, `random sample ${sample}, insert ${item}`);
  }
  const deletionOrder = [...values];
  for (let i = deletionOrder.length - 1; i > 0; i -= 1) { const j = random(i + 1); [deletionOrder[i], deletionOrder[j]] = [deletionOrder[j], deletionOrder[i]]; }
  for (const item of deletionOrder) {
    candidate = buildOperationTrace('avl-tree', candidate, 'delete', { value: String(item) }).frames.at(-1).data;
    assertAvlInvariants(candidate, `random sample ${sample}, delete ${item}`);
  }
  assert.equal(candidate.treeNodes.length, 0, `random sample ${sample}: final tree empty`);
}
trace = run('binary-heap', 'insert', '3');
assert.equal(trace.frames.at(-1).data.values[0], 3);
trace = buildOperationTrace('binary-heap', trace.frames.at(-1).data, 'extract');
assert.equal(trace.result, 'Extracted 3.');
trace = run('trie', 'insert', 'coder');
let trie = trace.frames.at(-1).data;
assert.deepEqual(getTrieWords(trie).sort(), ['code', 'coder', 'cover']);
assert.match(buildOperationTrace('trie', trie, 'starts-with', { value: 'co' }).result, /stored prefix/);
trace = buildOperationTrace('trie', trie, 'delete', { value: 'code' });
assert.deepEqual(getTrieWords(trace.frames.at(-1).data).sort(), ['coder', 'cover']);

// Phase 4: graph, union-find, segment tree.
trace = run('graph', 'add-vertex', 'E');
let graph = trace.frames.at(-1).data;
trace = buildOperationTrace('graph', graph, 'add-edge', { value: 'D', secondary: 'E', tertiary: '7' });
graph = trace.frames.at(-1).data;
assert.ok(getGraphAdjacency(graph).D.some(e => e.to === 'E' && e.weight === 7));
trace = buildOperationTrace('graph', graph, 'remove-vertex', { value: 'E' });
assert.ok(!trace.frames.at(-1).data.vertices.includes('E'));
trace = run('disjoint-set', 'union', '0', '1');
let dsu = trace.frames.at(-1).data;
trace = buildOperationTrace('disjoint-set', dsu, 'connected', { value: '0', secondary: '1' });
assert.match(trace.result, /connected/);
trace = buildOperationTrace('disjoint-set', dsu, 'union', { value: '1', secondary: '2' });
assert.equal(trace.frames.at(-1).data.parents[2], trace.frames.at(-1).data.parents[0]);
trace = run('segment-tree', 'range-sum', '1', '2');
assert.match(trace.result, /= 10/);
trace = run('segment-tree', 'range-min', '1', '3');
assert.match(trace.result, /= 4/);
trace = run('segment-tree', 'range-max', '0', '2');
assert.match(trace.result, /= 6/);
trace = run('segment-tree', 'point-update', '1', '10');
assert.deepEqual(trace.frames.at(-1).data.segmentValues, [2, 10, 6, 8]);
assert.equal(trace.frames.at(-1).data.segmentNodes.find(n => n.left === 0 && n.right === 3).sum, 26);
trace = buildOperationTrace('segment-tree', createInitialData('segment-tree'), 'build', { value: '7,-2,5,9' });
assert.deepEqual(trace.frames.at(-1).data.segmentValues, [7, -2, 5, 9]);
assert.equal(trace.frames.at(-1).data.segmentNodes.find(n => n.left === 0 && n.right === 3).sum, 19);
assert.throws(() => buildOperationTrace('segment-tree', createInitialData('segment-tree'), 'build', { value: '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65' }), /1 and 64/);
trace = buildOperationTrace('binary-heap', createInitialData('binary-heap'), 'heapify', { value: '9,4,7,1,0,3' });
assert.deepEqual(trace.frames.at(-1).data.values, [0, 1, 3, 9, 4, 7]);
assert.throws(() => buildOperationTrace('binary-heap', createInitialData('binary-heap'), 'heapify', { value: '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81' }), /1 and 80/);

// Directed/undirected conversion preserves one logical edge per pair and keeps the graph valid.
const undirected = createInitialData('graph');
const directed = setGraphDirected(undirected, true);
assert.equal(directed.directed, true);
assert.equal(directed.edges.length, 4);
const restoredUndirected = setGraphDirected(directed, false);
assert.equal(restoredUndirected.directed, false);
assert.equal(restoredUndirected.edges.length, 8);

// All failures are rejected without returning a partial mutation.
assert.throws(() => run('circular-queue', 'enqueue', '1').frames.at(-1).data && buildOperationTrace('circular-queue', { ...createInitialData('circular-queue'), size: 6 }, 'enqueue', { value: '9' }), /full/);
assert.throws(() => run('array', 'access', '-1'), /outside/);
assert.throws(() => run('hash-table', 'resize', 'x', '1'), /2 to 31/);
assert.throws(() => run('trie', 'insert', 'hello-1'), /letters/);
assert.throws(() => run('graph', 'add-edge', 'A', 'Z', '2'), /endpoints/);
assert.throws(() => run('segment-tree', 'range-sum', '2', '1'), /valid range/);

// Each event has frozen-to-the-trace deterministic state, stats and source line references.
for (const kind of all) {
  const data = createInitialData(kind);
  const op = STRUCTURE_INFO[kind].operations[0];
  let args = { value: '4', secondary: '2', tertiary: '1' };
  if (kind === 'array' && op === 'access') args = { ...args, value: '1' };
  if (kind === 'trie') args = { ...args, value: 'zebra' };
  if (kind === 'disjoint-set' && op === 'make-set') args = { ...args, value: '5' };
  if (kind === 'graph' && op === 'add-vertex') args = { ...args, value: 'Z' };
  const t = buildOperationTrace(kind, data, op, args);
  assert.ok(t.frames.length >= 2, `${kind} creates a step trace`);
  assert.equal(t.frames[0].codeLine, 0);
  assert.ok(t.frames.slice(1).every(f => f.codeLine >= 1 && f.codeLine <= getPythonCode(kind).length), `${kind} code line is in its Python implementation`);
  assert.ok(t.frames.slice(1).every(f => f.codeLine === getFramePythonLine(kind, op, f.label)), `${kind}/${op} highlights its mapped Python line for each operation step`);
  assert.ok(t.frames.every(f => Number.isInteger(f.stats.assignments) && f.stats.assignments >= 0));
}

// Every advertised operation is executable and produces a complete deterministic trace.
const operationArguments = {
  array: { access:['0'], insert:['40','1'], delete:['0'], update:['0','99'], search:['20'], traverse:[] },
  'linked-list': { 'insert-front':['40'], 'insert-end':['40'], 'insert-position':['40','1'], 'delete-front':[], 'delete-end':[], 'delete-position':['1'], search:['20'], traverse:[] },
  stack: { push:['40'], pop:[], peek:[], 'is-empty':[], 'is-full':[] },
  queue: { enqueue:['40'], dequeue:[], front:[], rear:[], 'is-empty':[], 'is-full':[] },
  'circular-queue': { enqueue:['40'], dequeue:[], front:[], rear:[], 'is-empty':[], 'is-full':[] },
  deque: { 'insert-front':['40'], 'insert-rear':['40'], 'delete-front':[], 'delete-rear':[], 'peek-front':[], 'peek-rear':[] },
  'hash-table': { insert:['oak','99'], search:['oak'], delete:['oak'], resize:['unused','11'] },
  'hash-set': { add:['new-key'], remove:['10'], contains:['10'], clear:[''] },
  'binary-tree': { insert:['40'], preorder:[], inorder:[], postorder:[], levelorder:[], height:[] },
  bst: { insert:['40'], search:['20'], delete:['20'], minimum:[], maximum:[], inorder:[], preorder:[], postorder:[] },
  'avl-tree': { insert:['40'], search:['20'], delete:['20'], minimum:[], maximum:[], inorder:[], preorder:[], postorder:[] },
  'binary-heap': { insert:['40'], extract:[], peek:[], heapify:['9,4,7,1,0,3'] },
  trie: { insert:['newword'], search:['code'], 'starts-with':['co'], delete:['code'], 'list-words':[''] },
  graph: { 'add-vertex':['E'], 'remove-vertex':['D'], 'add-edge':['A','D','7'], 'remove-edge':['A','B'], search:['A'], inspect:[''] },
  'disjoint-set': { 'make-set':['5'], find:['2'], union:['0','1'], connected:['0','1'] },
  'segment-tree': { build:['7,-2,5,9'], 'range-sum':['0','2'], 'range-min':['0','2'], 'range-max':['0','2'], 'point-update':['1','99'] }
};
let operationCount = 0;
for (const kind of all) {
  for (const [operation, raw] of Object.entries(operationArguments[kind])) {
    const [value, secondary, tertiary] = raw;
    const operationTrace = buildOperationTrace(kind, createInitialData(kind), operation, { value, secondary, tertiary });
    assert.ok(operationTrace.frames.length >= 2, `${kind}/${operation} creates a complete trace`);
    assert.equal(operationTrace.frames.at(-1).data.kind, kind);
    for (const frame of operationTrace.frames) {
      assert.ok(Number.isInteger(frame.codeLine) && frame.codeLine >= 0, `${kind}/${operation} frame has a valid code line`);
      for (const [statName, count] of Object.entries(frame.stats)) assert.ok(Number.isFinite(count) && count >= 0, `${kind}/${operation} ${statName} is a real non-negative count`);
    }
    operationCount += 1;
  }
}
assert.equal(operationCount, all.reduce((count, kind) => count + STRUCTURE_INFO[kind].operations.length, 0), 'every advertised operation is covered');

// Circular linked-list tail remains the final node after insertion at the end.
let circularList = createInitialData('linked-list', { listMode: 'circular' });
circularList = buildOperationTrace('linked-list', circularList, 'insert-end', { value: '44', variant: 'circular' }).frames.at(-1).data;
assert.equal(circularList.links.at(-1).id, circularList.tail);
assert.equal(circularList.links.at(-1).next, circularList.head);
assert.equal(circularList.links.find(node => node.id === circularList.tail).value, 44);

// Resizing counts real collisions introduced while entries are rehashed.
const collisionKeys = (() => {
  const seen = new Map();
  for (let i = 0; i < 300; i += 1) {
    const candidate = `rehash${i}`;
    const bucket = getHashIndex(candidate, 2);
    if (seen.has(bucket)) return [seen.get(bucket), candidate];
    seen.set(bucket, candidate);
  }
  throw new Error('Could not find a deterministic rehash collision pair.');
})();
const rehashData = createInitialData('hash-table');
rehashData.buckets = Array.from({ length: 7 }, () => []);
for (const key of collisionKeys) rehashData.buckets[getHashIndex(key, 7)].push({ key, value: 1 });
const rehashTrace = buildOperationTrace('hash-table', rehashData, 'resize', { value: '', secondary: '2' });
assert.ok(rehashTrace.frames.at(-1).stats.collisions >= 1, 'rehash collision counter includes new chain collisions');

// Operations that need no user input are executable without dummy values.
assert.match(buildOperationTrace('hash-set', createInitialData('hash-set'), 'clear').result, /Cleared/);
assert.match(buildOperationTrace('trie', createInitialData('trie'), 'list-words').result, /code/);
assert.match(buildOperationTrace('graph', createInitialData('graph'), 'inspect').result, /Adjacency list/);

console.log('CODEVISUAL data structure tests passed.');
console.log('16 structures, core operations, linked-list modes, hash collisions/rehashing, BST deletion, AVL balance, heap ordering, trie prefixes/pruning, graph representations, union-find, segment queries/updates, every advertised operation (91), pointer invariants, rehash collision counters, no-input actions, edge cases, trace snapshots and Python line references verified.');

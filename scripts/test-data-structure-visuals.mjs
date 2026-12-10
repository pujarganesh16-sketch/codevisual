import assert from 'node:assert/strict';
import {
  buildOperationTrace,
  createInitialData,
} from '../src/dataStructureEngine.ts';
import {
  getDataStructureInspection,
  getDataStructureVisualCacheSizes,
  getDisjointSetVisualModel,
  getGraphRepresentations,
  getGraphVisualLayout,
  getHeapTreeNodes,
  getSegmentNodeMap,
  getSegmentVisualLayout,
  getTreeBalanceFactors,
  getTreeVisualLayout,
  getTreeVisualNodeMap,
  getTrieVisualModel,
} from '../src/dataStructureVisuals.ts';

const tree = createInitialData('avl-tree').treeNodes;
const layout = getTreeVisualLayout(tree);
assert.equal(layout.points.length, 3);
assert.equal(layout.edges.length, 2);
assert.equal(new Set(layout.points.map(point => `${point.x}:${point.y}`)).size, 3, 'tree nodes have distinct positions');
assert.equal(getTreeVisualLayout(tree), layout, 'unchanged tree topology reuses cached geometry');
const sameTopologyDifferentValues = tree.map(node => ({ ...node, value: node.value + 100 }));
assert.equal(getTreeVisualLayout(sameTopologyDifferentValues), layout, 'tree geometry is independent of values');
assert.notEqual(getTreeVisualNodeMap(sameTopologyDifferentValues), getTreeVisualNodeMap(tree), 'current node values are not stale');
assert.deepEqual([...getTreeBalanceFactors(tree).keys()], tree.map(node => node.id));
assert.equal(getTreeBalanceFactors(tree), getTreeBalanceFactors(tree), 'unchanged balance factors reuse cached values');

const graph = createInitialData('graph');
const graphLayout = getGraphVisualLayout(graph.vertices, graph.edges, false);
assert.equal(graphLayout.visibleEdgeIndexes.length, 4, 'undirected reverse edges are rendered once');
assert.equal(getGraphVisualLayout(graph.vertices, graph.edges, false), graphLayout, 'graph layout is cached by topology');
const weightedOff = { ...graph, weighted: false };
const graphPresentation = getGraphRepresentations(weightedOff);
assert.match(graphPresentation.adjacencyMatrixText, /1/);
assert.doesNotMatch(graphPresentation.adjacencyMatrixText, /\b5\b/, 'unweighted matrix uses edge-presence values');
assert.match(graphPresentation.adjacencyListText, /A: \[B, C\]/);

const largeVertices = Array.from({ length: 36 }, (_, index) => `v${index}`);
const largeEdges = [];
for (let from = 0; from < largeVertices.length; from += 1) {
  for (let to = from + 1; to < largeVertices.length; to += 1) {
    largeEdges.push({ from: largeVertices[from], to: largeVertices[to], weight: from + to });
    largeEdges.push({ from: largeVertices[to], to: largeVertices[from], weight: from + to });
  }
}
const largeGraphLayout = getGraphVisualLayout(largeVertices, largeEdges, false);
assert.equal(largeGraphLayout.visibleEdgeIndexes.length, (36 * 35) / 2);
const gridPoints = largeVertices.map(vertex => largeGraphLayout.points[vertex]);
assert.equal(new Set(gridPoints.map(point => `${point.x}:${point.y}`)).size, 36, 'large graph positions are unique');
assert.ok(largeGraphLayout.width > 640 && largeGraphLayout.height > 410, 'large graph viewBox grows with the grid');

const trie = createInitialData('trie');
const trieModel = getTrieVisualModel(trie.trieNodes);
assert.deepEqual(trieModel.words, ['code', 'cover']);
assert.ok(trieModel.nodeCount > trieModel.words.length);
assert.equal(getTrieVisualModel(trie.trieNodes), trieModel, 'unchanged trie topology reuses its model');

const parents = [0, 0, 1, 1, 4, 4, 5];
const parentsBefore = [...parents];
const dsuModel = getDisjointSetVisualModel(parents);
assert.deepEqual(dsuModel.rootByElement, [0, 0, 0, 0, 4, 4, 4]);
assert.deepEqual(dsuModel.groups, [{ root: 0, members: [0, 1, 2, 3] }, { root: 4, members: [4, 5, 6] }]);
assert.deepEqual(parents, parentsBefore, 'visual grouping never mutates the actual parent array');
assert.equal(getDisjointSetVisualModel(parents), dsuModel, 'parent-array snapshot reuses group model');

const segment = createInitialData('segment-tree');
const segmentLayout = getSegmentVisualLayout(segment.segmentNodes, segment.segmentValues.length);
assert.equal(segmentLayout.points.length, 7);
assert.equal(segmentLayout.edges.length, 6);
assert.equal(getSegmentVisualLayout(segment.segmentNodes, segment.segmentValues.length), segmentLayout);
const updatedSegmentNodes = segment.segmentNodes.map(node => ({ ...node, sum: node.sum + 1 }));
assert.equal(getSegmentVisualLayout(updatedSegmentNodes, segment.segmentValues.length), segmentLayout, 'point updates retain interval geometry');
assert.notEqual(getSegmentNodeMap(updatedSegmentNodes), getSegmentNodeMap(segment.segmentNodes), 'updated aggregates remain current');

assert.equal(getHeapTreeNodes([4, 7, 9]), getHeapTreeNodes([4, 7, 9]), 'unchanged heap snapshot reuses tree nodes');
assert.notEqual(getHeapTreeNodes([4, 7, 9]), getHeapTreeNodes([4, 6, 9]));

const inspectData = createInitialData('array');
const initialInspection = getDataStructureInspection(inspectData);
const activeOnly = { ...inspectData, active: ['1'], result: 'read' };
assert.equal(getDataStructureInspection(activeOnly), initialInspection, 'active-only changes reuse inspector text');

// Every nested StructureData collection must be copied independently by trace snapshots.
const fullSnapshotSource = createInitialData('array');
fullSnapshotSource.values = [4, 8];
fullSnapshotSource.links = [{ id: 'l1', value: 4, next: 'l2', prev: null }, { id: 'l2', value: 8, next: null, prev: 'l1' }];
fullSnapshotSource.slots = [4, null];
fullSnapshotSource.buckets = [[{ key: 'alpha', value: 4 }]];
fullSnapshotSource.treeNodes = [{ id: 't1', value: 4, left: null, right: null, parent: null, height: 1 }];
fullSnapshotSource.trieNodes = [{ id: 'root', char: '', children: { a: 'ta' }, terminal: false, parent: null }, { id: 'ta', char: 'a', children: {}, terminal: true, parent: 'root' }];
fullSnapshotSource.vertices = ['A', 'B'];
fullSnapshotSource.edges = [{ from: 'A', to: 'B', weight: 3 }];
fullSnapshotSource.parents = [0, 0];
fullSnapshotSource.ranks = [1, 0];
fullSnapshotSource.componentSizes = [2, 1];
fullSnapshotSource.segmentValues = [4, 8];
fullSnapshotSource.segmentNodes = [{ id: 's1', left: 0, right: 1, sum: 12, min: 4, max: 8, value: 12 }];
fullSnapshotSource.active = ['1'];
const fullSnapshotTrace = buildOperationTrace('array', fullSnapshotSource, 'traverse', {});
fullSnapshotSource.values[0] = 999;
fullSnapshotSource.links[0].value = 999;
fullSnapshotSource.slots[0] = 999;
fullSnapshotSource.buckets[0][0].value = 999;
fullSnapshotSource.treeNodes[0].value = 999;
fullSnapshotSource.trieNodes[0].children.a = 'changed';
fullSnapshotSource.edges[0].weight = 999;
fullSnapshotSource.parents[1] = 1;
fullSnapshotSource.ranks[0] = 99;
fullSnapshotSource.componentSizes[0] = 99;
fullSnapshotSource.segmentValues[0] = 999;
fullSnapshotSource.segmentNodes[0].sum = 999;
fullSnapshotSource.active[0] = 'changed';
assert.equal(fullSnapshotTrace.initial.values[0], 4);
assert.equal(fullSnapshotTrace.initial.links[0].value, 4);
assert.equal(fullSnapshotTrace.initial.slots[0], 4);
assert.equal(fullSnapshotTrace.initial.buckets[0][0].value, 4);
assert.equal(fullSnapshotTrace.initial.treeNodes[0].value, 4);
assert.equal(fullSnapshotTrace.initial.trieNodes[0].children.a, 'ta');
assert.equal(fullSnapshotTrace.initial.edges[0].weight, 3);
assert.equal(fullSnapshotTrace.initial.parents[1], 0);
assert.equal(fullSnapshotTrace.initial.ranks[0], 1);
assert.equal(fullSnapshotTrace.initial.componentSizes[0], 2);
assert.equal(fullSnapshotTrace.initial.segmentValues[0], 4);
assert.equal(fullSnapshotTrace.initial.segmentNodes[0].sum, 12);
assert.equal(fullSnapshotTrace.initial.active[0], '1');

// The optimized explicit snapshot copier must keep nested structures independent.
const trieSource = createInitialData('trie');
const trieTrace = buildOperationTrace('trie', trieSource, 'list-words', {});
trieSource.trieNodes[0].children.changed = 'bad';
assert.equal(trieTrace.initial.trieNodes[0].children.changed, undefined, 'trace initial state owns trie child maps');
trieTrace.frames[0].data.trieNodes[0].children.changed = 'frame-only';
assert.equal(trieTrace.frames[0].data.trieNodes[0].children.changed, 'frame-only');
assert.equal(trieTrace.frames.at(-1).data.trieNodes[0].children.changed, undefined, 'frames do not share nested trie maps');
const graphTraceSource = createInitialData('graph');
const graphTrace = buildOperationTrace('graph', graphTraceSource, 'inspect', {});
graphTraceSource.edges[0].weight = 999;
assert.notEqual(graphTrace.initial.edges[0].weight, 999, 'trace snapshot owns graph edges');

for (let index = 0; index < 45; index += 1) {
  getTreeVisualLayout([{ id: `root-${index}`, value: index, left: null, right: null, parent: null, height: 1 }]);
}
const cacheSizes = getDataStructureVisualCacheSizes();
for (const [name, size] of Object.entries(cacheSizes)) {
  assert.ok(size <= 32, `${name} cache remains bounded (received ${size})`);
}

const componentSource = await (await import('node:fs/promises')).readFile(new URL('../src/DataStructureVisualizer.tsx', import.meta.url), 'utf8');
assert.match(componentSource, /item\.animate\(/, 'structural movement uses native Web Animations');
assert.match(componentSource, /items\.length <= 72/, 'FLIP layout measurements are bounded');
assert.match(componentSource, /prefers-reduced-motion: reduce/, 'reduced-motion preferences are respected');
assert.match(componentSource, /animation\.cancel\(\)/, 'in-flight animations are cancelled on updates and cleanup');
assert.match(componentSource, /const activeAnimations = animations\.current/, 'animation cleanup captures the active animation set for the effect lifetime');
assert.match(componentSource, /const graphVertices = data\.vertices[\s\S]*?\[graphVertices, graphEdges, graphDirected, graphWeighted\]/, 'graph representation memo dependencies name the exact accessed fields');
const benchmarkSource = await (await import('node:fs/promises')).readFile(new URL('./benchmark-data-structure-visualizer.mjs', import.meta.url), 'utf8');
assert.doesNotMatch(benchmarkSource, /\bdsuRanks\b/, 'benchmark contains no unused DSU rank fixture');
console.log('CODEVISUAL data-structure visualization selector tests passed.');
console.log('Topology caches, large graph layout, adjacency matrix semantics, trie model, DSU groups, segment layout, inspector caching, heap cache, bounded memory, and independent trace snapshots: verified.');

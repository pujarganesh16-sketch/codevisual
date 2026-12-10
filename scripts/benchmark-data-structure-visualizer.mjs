import {
  buildOperationTrace,
  createInitialData,
} from '../src/dataStructureEngine.ts';
import {
  getDataStructureInspection,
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

const rounds = 21;
const warmups = 3;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function measure(label, action) {
  for (let index = 0; index < warmups; index += 1) action();
  const values = [];
  for (let index = 0; index < rounds; index += 1) {
    const start = performance.now();
    action();
    values.push(performance.now() - start);
  }
  console.log(`${label}: ${median(values).toFixed(3)} ms median (${rounds} measured, ${warmups} warm-ups)`);
}

const arrayData = createInitialData('array');
arrayData.values = Array.from({ length: 96 }, (_, index) => (index * 17) % 101);
const linkedData = createInitialData('linked-list');
const graphData = createInitialData('graph');
graphData.vertices = Array.from({ length: 36 }, (_, index) => `v${index}`);
graphData.directed = true;
graphData.edges = [];
for (let from = 0; from < graphData.vertices.length; from += 1) {
  for (let offset = 1; offset <= 4; offset += 1) {
    const to = (from + offset) % graphData.vertices.length;
    graphData.edges.push({ from: graphData.vertices[from], to: graphData.vertices[to], weight: offset });
  }
}

const segmentData = createInitialData('segment-tree');
const segmentValues = Array.from({ length: 64 }, (_, index) => (index * 11) % 37);
const segmentBuild = buildOperationTrace('segment-tree', segmentData, 'build', { value: segmentValues.join(',') });
const builtSegment = segmentBuild.frames.at(-1).data;

const avlData = createInitialData('avl-tree');
let avlState = avlData;
for (let index = 0; index < 48; index += 1) {
  avlState = buildOperationTrace('avl-tree', avlState, 'insert', { value: String(100 + (index * 23) % 97) }).frames.at(-1).data;
}

let trieData = createInitialData('trie');
for (let index = 0; index < 24; index += 1) {
  trieData = buildOperationTrace('trie', trieData, 'insert', { value: `word${String.fromCharCode(97 + index)}` }).frames.at(-1).data;
}

const dsuParents = Array.from({ length: 128 }, (_, index) => index < 64 ? Math.floor(index / 2) : index);
const heapValues = Array.from({ length: 64 }, (_, index) => (index * 13) % 97);

console.log(`CODEVISUAL data-structure visualization benchmark · Node ${process.version}`);
console.log(`Median of ${rounds} measured samples after ${warmups} warm-ups; cached selector lookups include key/signature creation.`);

measure('array traverse · 96 values', () => buildOperationTrace('array', arrayData, 'traverse', {}));
measure('linked-list traverse · sample', () => buildOperationTrace('linked-list', linkedData, 'traverse', {}));
measure('graph layout · 36 vertices / 144 edges', () => getGraphVisualLayout(graphData.vertices, graphData.edges, graphData.directed));
measure('graph representations · 36 vertices / 144 edges', () => getGraphRepresentations(graphData));
measure('AVL tree layout/maps · 48 nodes', () => {
  getTreeVisualLayout(avlState.treeNodes);
  getTreeVisualNodeMap(avlState.treeNodes);
  getTreeBalanceFactors(avlState.treeNodes);
});
measure('trie visual model · 24 words', () => getTrieVisualModel(trieData.trieNodes));
measure('disjoint-set groups · 128 elements', () => getDisjointSetVisualModel(dsuParents));
measure('segment layout/maps · 64 values', () => {
  getSegmentVisualLayout(builtSegment.segmentNodes, builtSegment.segmentValues.length);
  getSegmentNodeMap(builtSegment.segmentNodes);
});
measure('heap tree model · 64 values', () => getHeapTreeNodes(heapValues));
measure('memory inspector · 96 array values', () => getDataStructureInspection(arrayData));

console.log('Benchmark complete. Timings are environment-specific diagnostics, not pass/fail thresholds.');

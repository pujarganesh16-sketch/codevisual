export type StructureId =
  | "array" | "linked-list" | "stack" | "queue" | "circular-queue" | "deque"
  | "hash-table" | "hash-set" | "binary-tree" | "bst" | "avl-tree" | "binary-heap"
  | "trie" | "graph" | "disjoint-set" | "segment-tree";

export type OperationStats = {
  comparisons: number;
  traversals: number;
  pointerUpdates: number;
  swaps: number;
  collisions: number;
  rotations: number;
  nodesUpdated: number;
  recursiveCalls: number;
  assignments: number;
};

export interface LinkNode { id: string; value: number; next: string | null; prev: string | null }
export interface TreeNode { id: string; value: number; left: string | null; right: string | null; parent: string | null; height: number }
export interface HashEntry { key: string; value: number }
export interface TrieNode { id: string; char: string; children: Record<string, string>; terminal: boolean; parent: string | null }
export interface GraphEdge { from: string; to: string; weight: number }
export interface SegmentNode { id: string; left: number; right: number; sum: number; min: number; max: number; value: number }

export interface StructureData {
  kind: StructureId;
  values: number[];
  links: LinkNode[];
  head: string | null;
  tail: string | null;
  slots: (number | null)[];
  capacity: number;
  front: number;
  rear: number;
  size: number;
  buckets: HashEntry[][];
  treeNodes: TreeNode[];
  trieNodes: TrieNode[];
  vertices: string[];
  edges: GraphEdge[];
  directed: boolean;
  weighted: boolean;
  parents: number[];
  ranks: number[];
  componentSizes: number[];
  segmentValues: number[];
  segmentNodes: SegmentNode[];
  heapMode: "min" | "max";
  listMode: "singly" | "doubly" | "circular";
  active: string[];
  result: string;
  nextId: number;
}

export interface StructureFrame {
  label: string;
  explanation: string;
  codeLine: number;
  variables: Record<string, string | number | boolean>;
  data: StructureData;
  stats: OperationStats;
  error?: string;
}

export interface StructureTrace {
  kind: StructureId;
  operation: string;
  operationLabel: string;
  initial: StructureData;
  frames: StructureFrame[];
  result: string;
}

export interface OperationArgs { value?: string; secondary?: string; tertiary?: string; variant?: string; }

export const STRUCTURE_GROUPS = [
  { title: "Linear structures", ids: ["array", "linked-list", "stack", "queue", "circular-queue", "deque"] as StructureId[] },
  { title: "Hash-based structures", ids: ["hash-table", "hash-set"] as StructureId[] },
  { title: "Trees", ids: ["binary-tree", "bst", "avl-tree", "binary-heap", "trie"] as StructureId[] },
  { title: "Graphs & advanced", ids: ["graph", "disjoint-set", "segment-tree"] as StructureId[] },
];

export const STRUCTURE_INFO: Record<StructureId, { name: string; short: string; purpose: string; why: string; working: string; proof: string; pros: string; cons: string; uses: string; operations: string[]; complexity: Record<string, string> }> = {
  array: { name: "Array", short: "Indexed sequence", purpose: "Stores values in an ordered sequence with zero-based indexes.", why: "Arrays provide constant-time access when the position is known.", working: "A logical array maps index i to an element position. Insertions and deletions in the middle shift later elements.", proof: "The index directly identifies the requested slot; shifts preserve the relative order of all remaining values.", pros: "Fast indexed access and compact sequential storage.", cons: "Middle insertions and deletions require shifting; resizing may allocate a new backing store.", uses: "Tables, image pixels, buffers, matrices, and dynamic lists.", operations: ["access", "insert", "delete", "update", "search", "traverse"], complexity: { access: "O(1)", insert: "O(n)", delete: "O(n)", update: "O(1)", search: "O(n)", traverse: "O(n)", space: "O(n)" } },
  "linked-list": { name: "Linked List", short: "Connected nodes", purpose: "Stores values in nodes connected through references.", why: "It supports local insertions and removals without shifting a contiguous sequence.", working: "Each node stores a value and a next reference; doubly linked nodes also store previous. Circular lists connect the tail back to the head.", proof: "Following next references visits nodes in sequence; changing a small number of links inserts or removes a node while preserving the chain.", pros: "Efficient insert/delete when the node or its predecessor is already known.", cons: "Indexed access is linear and each node needs reference storage.", uses: "Schedulers, navigation history, LRU caches, and adjacency lists.", operations: ["insert-front", "insert-end", "insert-position", "delete-front", "delete-end", "delete-position", "search", "traverse"], complexity: { "insert-front": "O(1)", "insert-end": "O(1) with tail", "insert-position": "O(n) search + O(1) relink", "delete-front": "O(1)", "delete-end": "O(n) singly / O(1) doubly", search: "O(n)", traverse: "O(n)", space: "O(n)" } },
  stack: { name: "Stack", short: "LIFO collection", purpose: "Adds and removes values at one end called the top.", why: "LIFO behavior matches nested work where the latest item must be handled first.", working: "Push appends to the top; pop removes the most recently pushed value.", proof: "Only the top is accessible, so the last inserted item is necessarily the first removed.", pros: "Simple constant-time push and pop.", cons: "No efficient access to arbitrary middle elements.", uses: "Call stacks, undo history, parsing, and backtracking.", operations: ["push", "pop", "peek", "is-empty", "is-full"], complexity: { push: "O(1) amortized", pop: "O(1)", peek: "O(1)", "is-empty": "O(1)", "is-full": "O(1)", space: "O(n)" } },
  queue: { name: "Queue", short: "FIFO collection", purpose: "Adds at the rear and removes from the front.", why: "FIFO ordering is appropriate when work should be handled in arrival order.", working: "Enqueue appends to the rear; dequeue removes the front. This demo uses an array-backed logical queue.", proof: "The front is always the oldest remaining item and dequeue advances the front in FIFO order.", pros: "Simple FIFO scheduling abstraction.", cons: "This array-backed teaching queue shifts remaining values on dequeue, so removal is O(n); a ring buffer or linked queue avoids that cost.", uses: "Task scheduling, breadth-first search, and message processing.", operations: ["enqueue", "dequeue", "front", "rear", "is-empty", "is-full"], complexity: { enqueue: "O(1) amortized", dequeue: "O(n) array shift", front: "O(1)", rear: "O(1)", "is-empty": "O(1)", "is-full": "O(1)", space: "O(n)" } },
  "circular-queue": { name: "Circular Queue", short: "Ring buffer", purpose: "A fixed-capacity queue whose indexes wrap around to reuse freed slots.", why: "It avoids shifting elements after each dequeue and makes storage reuse explicit.", working: "Front and rear advance modulo capacity; size distinguishes full from empty.", proof: "Modulo arithmetic keeps indexes within the buffer, while size distinguishes the two boundary states.", pros: "O(1) enqueue and dequeue with fixed storage.", cons: "Capacity is limited unless the buffer is resized.", uses: "Streaming buffers, device queues, and producer-consumer systems.", operations: ["enqueue", "dequeue", "front", "rear", "is-empty", "is-full"], complexity: { enqueue: "O(1)", dequeue: "O(1)", front: "O(1)", rear: "O(1)", "is-empty": "O(1)", "is-full": "O(1)", space: "O(capacity)" } },
  deque: { name: "Deque", short: "Double-ended queue", purpose: "Allows insertion and removal at both ends.", why: "It combines queue and stack behavior when either end may be active.", working: "Front and rear operations add or remove the first or last element.", proof: "Both ends are maintained explicitly, so end operations do not require searching the interior.", pros: "Flexible O(1) end operations with a suitable implementation.", cons: "The visualization stores a logical ordered sequence; its Python reference uses collections.deque, which provides O(1) operations at both ends.", uses: "Sliding windows, work-stealing schedulers, and palindrome checks.", operations: ["insert-front", "insert-rear", "delete-front", "delete-rear", "peek-front", "peek-rear"], complexity: { "insert-front": "O(1)", "insert-rear": "O(1)", "delete-front": "O(1)", "delete-rear": "O(1)", "peek-front": "O(1)", "peek-rear": "O(1)", space: "O(n)" } },
  "hash-table": { name: "Hash Table", short: "Key-value buckets", purpose: "Maps keys to values using a hash function and collision buckets.", why: "It provides fast average-case lookup without maintaining sorted order.", working: "A hash maps a key to a bucket. Separate chaining stores colliding entries in the same bucket.", proof: "A deterministic hash routes an equal key to the same bucket; checking that chain distinguishes colliding keys.", pros: "Average-case O(1) insert, lookup, and delete at a controlled load factor.", cons: "Worst case can be O(n); iteration order and range queries are not naturally sorted.", uses: "Dictionaries, caches, indexes, and symbol tables.", operations: ["insert", "search", "delete", "resize"], complexity: { insert: "O(1) average / O(n) worst", search: "O(1) average / O(n) worst", delete: "O(1) average / O(n) worst", resize: "O(n) rehash", space: "O(n + buckets)" } },
  "hash-set": { name: "Hash Set", short: "Unique membership", purpose: "Stores unique keys and answers membership queries.", why: "It provides fast duplicate prevention and membership checks.", working: "Keys are hashed into buckets; insertion checks the chain before adding a key.", proof: "Before insertion the target chain is searched, so an equal key cannot be inserted twice.", pros: "Average-case O(1) add, remove, and contains.", cons: "No inherent ordering; worst-case bucket operations are linear.", uses: "Deduplication, visited sets, and fast membership filters.", operations: ["add", "remove", "contains", "clear"], complexity: { add: "O(1) average / O(n) worst", remove: "O(1) average / O(n) worst", contains: "O(1) average / O(n) worst", clear: "O(n)", space: "O(n + buckets)" } },
  "binary-tree": { name: "Binary Tree", short: "At most two children", purpose: "Organizes nodes in parent-left-right relationships.", why: "Hierarchical relationships model decisions, expressions, and ordered structures.", working: "This lab inserts nodes in level order into the next available child slot; traversals visit nodes in defined orders.", proof: "Each traversal visits every reachable node exactly once following its stated order.", pros: "Represents hierarchical data and enables structured traversals.", cons: "Without an ordering or balance rule, search can require visiting every node.", uses: "Expression trees, syntax trees, and hierarchical decisions.", operations: ["insert", "preorder", "inorder", "postorder", "levelorder", "height"], complexity: { insert: "O(n) level-order slot search", search: "O(n)", traversal: "O(n)", height: "O(n)", space: "O(n)" } },
  bst: { name: "Binary Search Tree", short: "Ordered binary tree", purpose: "Stores keys so left descendants are smaller and right descendants are larger.", why: "The ordering property allows search to discard half of the remaining subtree at each node.", working: "Insert/search compare at each node; delete reconnects a child or replaces a two-child node with its successor.", proof: "The ordering invariant ensures any key smaller than a node can only be in its left subtree and any larger key only in its right.", pros: "Efficient ordered operations when the tree stays balanced.", cons: "Can degrade to O(n) when insertion order creates a chain.", uses: "Ordered maps, sets, and in-memory indexes.", operations: ["insert", "search", "delete", "minimum", "maximum", "inorder", "preorder", "postorder"], complexity: { insert: "O(h): avg O(log n), worst O(n)", search: "O(h): avg O(log n), worst O(n)", delete: "O(h): avg O(log n), worst O(n)", traversal: "O(n)", space: "O(n), recursion O(h)" } },
  "avl-tree": { name: "AVL Tree", short: "Self-balancing BST", purpose: "Maintains a height-balanced binary search tree.", why: "It prevents the BST from degenerating into a long chain.", working: "After insert/delete, balance factors are checked and single or double rotations restore the AVL invariant.", proof: "Rotations preserve inorder ordering while reducing the height difference until every node balance factor is -1, 0, or 1.", pros: "Guaranteed O(log n) search, insert, and delete.", cons: "Rotations and height maintenance add implementation complexity.", uses: "Latency-sensitive ordered maps and indexes.", operations: ["insert", "search", "delete", "minimum", "maximum", "inorder", "preorder", "postorder"], complexity: { insert: "O(log n)", search: "O(log n)", delete: "O(log n)", traversal: "O(n)", space: "O(n), recursion O(log n)" } },
  "binary-heap": { name: "Binary Heap", short: "Complete priority tree", purpose: "Stores priorities in a complete binary tree with a min-heap or max-heap invariant.", why: "It exposes the highest-priority item quickly while supporting efficient updates.", working: "The array representation uses parent floor((i-1)/2) and children 2i+1, 2i+2; sift-up/down repairs ordering.", proof: "Every parent-child relation obeys the min/max rule, so the root is always the global minimum/maximum.", pros: "O(1) peek and O(log n) insert/extract.", cons: "Search for an arbitrary value is O(n); it does not provide full sorting order.", uses: "Priority queues, schedulers, and graph algorithms.", operations: ["insert", "extract", "peek", "heapify"], complexity: { insert: "O(log n)", extract: "O(log n)", peek: "O(1)", heapify: "O(n)", search: "O(n)", space: "O(n)" } },
  trie: { name: "Trie", short: "Prefix tree", purpose: "Stores strings by sharing common character prefixes.", why: "Prefix queries can follow characters without comparing every whole word.", working: "Each edge represents a character; terminal nodes mark complete words.", proof: "A word is present exactly when its character path exists and the final node is terminal.", pros: "Prefix lookup takes time proportional to the query length.", cons: "Many small nodes can consume more memory than a hash set.", uses: "Autocomplete, dictionaries, routing prefixes, and spell-checking.", operations: ["insert", "search", "starts-with", "delete", "list-words"], complexity: { insert: "O(L)", search: "O(L)", "starts-with": "O(L)", delete: "O(L + pruned nodes)", "list-words": "O(total characters)", space: "O(total characters)" } },
  graph: { name: "Graph", short: "Vertices and edges", purpose: "Models entities and their pairwise relationships.", why: "Many real systems are networks rather than linear or hierarchical structures.", working: "Vertices identify entities; edges connect them and may be directed or weighted. Both adjacency list and matrix are derived.", proof: "The adjacency representation records exactly the declared edges; traversing neighbors discovers reachable vertices.", pros: "Models complex relationships and supports path/network algorithms.", cons: "Adjacency matrices use O(V²) memory; dense graphs can have many edges.", uses: "Maps, social networks, dependencies, and communication networks.", operations: ["add-vertex", "remove-vertex", "add-edge", "remove-edge", "search", "inspect"], complexity: { "add-vertex": "O(1) list / O(V²) matrix rebuild", "add-edge": "O(1) list / O(1) matrix", "remove-edge": "O(E) list / O(1) matrix", search: "O(V + E)", inspect: "O(V + E) list; O(V²) matrix", space: "O(V + E) list / O(V²) matrix" } },
  "disjoint-set": { name: "Disjoint Set (Union-Find)", short: "Connected components", purpose: "Maintains a collection of non-overlapping sets.", why: "It answers whether two items belong to the same component and merges components efficiently.", working: "Find follows parent links to a root and compresses the path; union joins roots by rank.", proof: "Each set has exactly one representative root; attaching one root under another merges the sets without splitting either.", pros: "Nearly constant amortized find/union with path compression and union by rank.", cons: "It is designed for merging, not for splitting sets or listing ordered members.", uses: "Kruskal's algorithm, connectivity, and image component labeling.", operations: ["make-set", "find", "union", "connected"], complexity: { "make-set": "O(1)", find: "O(α(n)) amortized", union: "O(α(n)) amortized", connected: "O(α(n)) amortized", space: "O(n)" } },
  "segment-tree": { name: "Segment Tree", short: "Range query tree", purpose: "Stores aggregate information for intervals of an array.", why: "It answers range queries and point updates faster than scanning the entire array.", working: "Each node stores an interval and an aggregate; query visits only nodes intersecting the requested range.", proof: "A parent aggregate is computed from its children, so disjoint covered intervals can be combined to produce the requested range aggregate.", pros: "O(log n) range queries and point updates for supported associative aggregates.", cons: "Uses O(n) additional storage and is more complex than a plain array.", uses: "Range sums/minima/maxima, analytics, and dynamic interval data.", operations: ["build", "range-sum", "range-min", "range-max", "point-update"], complexity: { build: "O(n)", "range-sum": "O(log n)", "range-min": "O(log n)", "range-max": "O(log n)", "point-update": "O(log n)", space: "O(n)" } },
};

export const OPERATION_LABELS: Record<string, string> = {
  access: "Access by index", insert: "Insert", delete: "Delete", update: "Update", search: "Search", traverse: "Traverse",
  "insert-front": "Insert at front", "insert-end": "Insert at end", "insert-position": "Insert at position", "delete-front": "Delete front", "delete-end": "Delete end", "delete-position": "Delete at position",
  push: "Push", pop: "Pop", peek: "Peek", "is-empty": "Is empty?", "is-full": "Is full?", enqueue: "Enqueue", dequeue: "Dequeue", front: "Front", rear: "Rear",
  "insert-rear": "Insert at rear", "delete-rear": "Delete rear", "peek-front": "Peek front", "peek-rear": "Peek rear",
  resize: "Resize / rehash", add: "Add", remove: "Remove", contains: "Membership check", clear: "Clear", preorder: "Preorder", inorder: "Inorder", postorder: "Postorder", levelorder: "Level order", height: "Height", minimum: "Minimum", maximum: "Maximum", extract: "Extract root", heapify: "Heapify", "starts-with": "Prefix search", "list-words": "List words", "add-vertex": "Add vertex", "remove-vertex": "Remove vertex", "add-edge": "Add edge", "remove-edge": "Remove edge", inspect: "Inspect representations", "make-set": "Make set", find: "Find representative", union: "Union sets", connected: "Check connectivity", build: "Build tree", "range-sum": "Range sum", "range-min": "Range minimum", "range-max": "Range maximum", "point-update": "Point update"
};

export function createInitialData(kind: StructureId, options: { heapMode?: "min" | "max"; listMode?: "singly" | "doubly" | "circular" } = {}): StructureData {
  const data: StructureData = {
    kind, values: [10, 20, 30], links: [], head: null, tail: null,
    slots: Array(6).fill(null), capacity: 6, front: 0, rear: -1, size: 0,
    buckets: Array.from({ length: 7 }, () => []), treeNodes: [], trieNodes: [], vertices: ["A", "B", "C", "D"],
    edges: [{ from: "A", to: "B", weight: 2 }, { from: "B", to: "A", weight: 2 }, { from: "A", to: "C", weight: 5 }, { from: "C", to: "A", weight: 5 }, { from: "B", to: "C", weight: 1 }, { from: "C", to: "B", weight: 1 }, { from: "C", to: "D", weight: 3 }, { from: "D", to: "C", weight: 3 }],
    directed: false, weighted: true, parents: [0, 1, 2, 3, 4], ranks: [0, 0, 0, 0, 0], componentSizes: [1, 1, 1, 1, 1],
    segmentValues: [2, 4, 6, 8], segmentNodes: [], heapMode: options.heapMode ?? "min", listMode: options.listMode ?? "singly", active: [], result: "", nextId: 1
  };
  if (kind === "linked-list") rebuildLinks(data);
  if (kind === "stack") data.values = [10, 20, 30];
  if (kind === "queue" || kind === "deque") data.values = [10, 20, 30];
  if (kind === "circular-queue") { data.slots = [10, 20, 30, null, null, null]; data.front = 0; data.rear = 2; data.size = 3; }
  if (kind === "hash-table") { data.buckets[hashKey("oak", 7)].push({ key: "oak", value: 10 }); data.buckets[hashKey("elm", 7)].push({ key: "elm", value: 20 }); }
  if (kind === "hash-set") { data.buckets[hashKey("10", 7)].push({ key: "10", value: 10 }); data.buckets[hashKey("20", 7)].push({ key: "20", value: 20 }); }
  if (kind === "binary-tree") { data.treeNodes = [{ id: "n1", value: 10, left: "n2", right: "n3", parent: null, height: 2 }, { id: "n2", value: 20, left: null, right: null, parent: "n1", height: 1 }, { id: "n3", value: 30, left: null, right: null, parent: "n1", height: 1 }]; data.nextId = 4; }
  if (kind === "bst" || kind === "avl-tree") { data.treeNodes = []; for (const value of (kind === "bst" ? [20, 10, 30] : [20, 10, 30])) insertTreeNode(data, value, kind === "avl-tree", () => {}); }
  if (kind === "binary-heap") { data.values = data.heapMode === "min" ? [10, 20, 30] : [30, 20, 10]; }
  if (kind === "trie") { data.trieNodes = [{ id: "root", char: "", children: {}, terminal: false, parent: null }]; insertTrieWord(data, "code", () => {}); insertTrieWord(data, "cover", () => {}); }
  if (kind === "disjoint-set") { data.parents = [0, 1, 2, 3, 4]; data.ranks = [0, 0, 0, 0, 0]; data.componentSizes = [1, 1, 1, 1, 1]; }
  if (kind === "segment-tree") buildSegment(data);
  return data;
}

function cloneStructureData(source: StructureData): StructureData {
  // Every field in StructureData is plain JSON-compatible data. Copy each
  // collection explicitly so a trace frame owns an independent snapshot
  // without paying the stringify/parse cost of a generic deep clone.
  return {
    ...source,
    values: [...source.values],
    links: source.links.map((node) => ({ ...node })),
    slots: [...source.slots],
    buckets: source.buckets.map((bucket) => bucket.map((entry) => ({ ...entry }))),
    treeNodes: source.treeNodes.map((node) => ({ ...node })),
    trieNodes: source.trieNodes.map((node) => ({ ...node, children: { ...node.children } })),
    vertices: [...source.vertices],
    edges: source.edges.map((edge) => ({ ...edge })),
    parents: [...source.parents],
    ranks: [...source.ranks],
    componentSizes: [...source.componentSizes],
    segmentValues: [...source.segmentValues],
    segmentNodes: source.segmentNodes.map((node) => ({ ...node })),
    active: [...source.active],
  };
}
function statsZero(): OperationStats { return { comparisons: 0, traversals: 0, pointerUpdates: 0, swaps: 0, collisions: 0, rotations: 0, nodesUpdated: 0, recursiveCalls: 0, assignments: 0 }; }
function numeric(raw: string | undefined, fallback?: number): number {
  if (raw === undefined || raw.trim() === "") { if (fallback !== undefined) return fallback; throw new Error("Enter a valid number for this operation."); }
  const value = Number(raw); if (!Number.isSafeInteger(value)) throw new Error("Enter a whole number within the safe integer range."); return value;
}
function keyValue(raw: string | undefined): string { const key = (raw ?? "").trim(); if (!key) throw new Error("Enter a non-empty key or value."); if (key.length > 40) throw new Error("Use a key/value of 40 characters or fewer."); return key; }
function hashKey(key: string, capacity: number): number { let hash = 0; let position = 1; for (const character of key) { hash = (hash + position * character.codePointAt(0)!) >>> 0; position += 1; } return hash % capacity; }
function newId(data: StructureData, prefix = "n"): string { const id = `${prefix}${data.nextId}`; data.nextId += 1; return id; }
function rebuildLinks(data: StructureData): void {
  data.nextId = Math.max(data.nextId, data.values.length + 1);
  data.links = data.values.map((value, i) => ({ id: `l${i + 1}`, value, next: i < data.values.length - 1 ? `l${i + 2}` : null, prev: i > 0 ? `l${i}` : null }));
  data.head = data.links[0]?.id ?? null; data.tail = data.links.at(-1)?.id ?? null;
  if (data.listMode === "circular" && data.links.length) data.links[data.links.length - 1].next = data.head;
  if (data.listMode !== "doubly") data.links.forEach(node => { node.prev = null; });
}
function treeHeight(data: StructureData, id: string | null): number { if (!id) return 0; const n = data.treeNodes.find(x => x.id === id); return n ? 1 + Math.max(treeHeight(data, n.left), treeHeight(data, n.right)) : 0; }
function refreshTree(data: StructureData): void { for (const node of [...data.treeNodes].reverse()) node.height = 1 + Math.max(treeHeight(data, node.left), treeHeight(data, node.right)); }
function treeBalance(data: StructureData, node: TreeNode): number { return treeHeight(data, node.left) - treeHeight(data, node.right); }
function rootNode(data: StructureData): TreeNode | undefined { return data.treeNodes.find(n => n.parent === null); }
function rotateTree(data: StructureData, rootId: string, direction: "left" | "right", stats?: OperationStats): string {
  const root = data.treeNodes.find(n => n.id === rootId); if (!root) return rootId;
  const pivotId = direction === "left" ? root.right : root.left;
  const pivot = data.treeNodes.find(n => n.id === pivotId); if (!pivot) return rootId;
  const parent = data.treeNodes.find(n => n.id === root.parent);
  const middle = direction === "left" ? pivot.left : pivot.right;
  if (direction === "left") { pivot.left = root.id; root.right = middle; }
  else { pivot.right = root.id; root.left = middle; }
  pivot.parent = root.parent; root.parent = pivot.id;
  if (middle) { const child = data.treeNodes.find(n => n.id === middle); if (child) child.parent = root.id; }
  if (parent) { if (parent.left === root.id) parent.left = pivot.id; else if (parent.right === root.id) parent.right = pivot.id; }
  if (stats) { const writes = 4 + (middle ? 1 : 0) + (parent ? 1 : 0); stats.rotations += 1; stats.pointerUpdates += writes; stats.assignments += writes + 2; }
  refreshTree(data);
  return pivot.id;
}
function insertTreeNode(data: StructureData, value: number, avl: boolean, emit: (label: string, detail: string, line: number, vars?: Record<string, string | number | boolean>) => void, stats?: OperationStats): void {
  if (!data.treeNodes.length) { const node = { id: newId(data), value, left: null, right: null, parent: null, height: 1 }; data.treeNodes.push(node); emit("Create root", `${value} becomes the root node.`, 2, { value, root: node.id }); return; }
  let current = rootNode(data)!;
  while (true) {
    emit("Compare insertion key", `${value} is compared with ${current.value}.`, 4, { value, current: current.value });
    if (value === current.value) throw new Error("Duplicate values are not inserted in this tree.");
    const side = value < current.value ? "left" : "right"; const childId = current[side];
    if (!childId) { const node: TreeNode = { id: newId(data), value, left: null, right: null, parent: current.id, height: 1 }; data.treeNodes.push(node); current[side] = node.id; if (stats) { stats.pointerUpdates += 2; stats.assignments += 2; } emit(`Attach ${side} child`, `${value} is attached ${side} of ${current.value}.`, 6, { parent: current.value, child: value }); break; }
    current = data.treeNodes.find(n => n.id === childId)!;
  }
  if (avl) rebalanceAVL(data, emit, stats);
  refreshTree(data);
}
function rebalanceAVL(data: StructureData, emit: (label: string, detail: string, line: number, vars?: Record<string, string | number | boolean>) => void, stats?: OperationStats): void {
  const rebalance = (id: string | null): string | null => {
    if (!id) return null;
    let node = data.treeNodes.find(n => n.id === id);
    if (!node) return null;
    const leftRoot = rebalance(node.left);
    node = data.treeNodes.find(n => n.id === id)!;
    node.left = leftRoot;
    if (leftRoot) data.treeNodes.find(n => n.id === leftRoot)!.parent = node.id;
    const rightRoot = rebalance(node.right);
    node = data.treeNodes.find(n => n.id === id)!;
    node.right = rightRoot;
    if (rightRoot) data.treeNodes.find(n => n.id === rightRoot)!.parent = node.id;
    refreshTree(data);
    node = data.treeNodes.find(n => n.id === id)!;
    const balance = treeBalance(data, node);
    emit("Check balance factor", `Node ${node.value} has balance factor ${balance}.`, 8, { node: node.value, balance });
    if (balance > 1) {
      const left = data.treeNodes.find(n => n.id === node.left)!;
      if (treeBalance(data, left) < 0) {
        emit("Left-right case: rotate left", `The left child ${left.value} is right-heavy; rotate it left first.`, 10, { pivot: left.value });
        rotateTree(data, left.id, "left", stats);
        emit("Left rotation complete", "The left subtree is prepared for a right rotation.", 11);
      }
      emit("Right rotation", `Rotate right around ${node.value} to restore balance.`, 12, { pivot: node.value });
      return rotateTree(data, node.id, "right", stats);
    }
    if (balance < -1) {
      const right = data.treeNodes.find(n => n.id === node.right)!;
      if (treeBalance(data, right) > 0) {
        emit("Right-left case: rotate right", `The right child ${right.value} is left-heavy; rotate it right first.`, 14, { pivot: right.value });
        rotateTree(data, right.id, "right", stats);
        emit("Right rotation complete", "The right subtree is prepared for a left rotation.", 15);
      }
      emit("Left rotation", `Rotate left around ${node.value} to restore balance.`, 16, { pivot: node.value });
      return rotateTree(data, node.id, "left", stats);
    }
    return node.id;
  };
  const root = rootNode(data);
  const newRoot = rebalance(root?.id ?? null);
  if (newRoot) data.treeNodes.find(n => n.id === newRoot)!.parent = null;
  refreshTree(data);
}
function treeTraversals(data: StructureData, order: string): TreeNode[] {
  const out: TreeNode[] = []; const byId = new Map(data.treeNodes.map(node => [node.id, node])); const visit = (id: string | null): void => { if (!id) return; const n = byId.get(id); if (!n) return; if (order === "preorder") out.push(n); visit(n.left); if (order === "inorder") out.push(n); visit(n.right); if (order === "postorder") out.push(n); };
  if (order === "levelorder") { const queue = rootNode(data) ? [rootNode(data)!.id] : []; let head = 0; while (head < queue.length) { const n = byId.get(queue[head++]); if (!n) continue; out.push(n); if (n.left) queue.push(n.left); if (n.right) queue.push(n.right); } } else visit(rootNode(data)?.id ?? null);
  return out;
}
function deleteTreeNode(data: StructureData, value: number, avl: boolean, emit: (label: string, detail: string, line: number, vars?: Record<string, string | number | boolean>) => void, stats?: OperationStats): void {
  let node = rootNode(data); while (node && node.value !== value) { emit("Search deletion target", `Compare ${value} with ${node.value}.`, 4, { target: value, current: node.value }); node = data.treeNodes.find(n => n.id === (value < node!.value ? node!.left : node!.right)); }
  if (!node) throw new Error(`${value} is not present in the tree.`);
  if (node.left && node.right) { let successor = data.treeNodes.find(n => n.id === node!.right)!; while (successor.left) successor = data.treeNodes.find(n => n.id === successor.left)!; emit("Find inorder successor", `${successor.value} is the smallest value in the right subtree.`, 7, { successor: successor.value }); node.value = successor.value; node = successor; }
  const childId = node.left ?? node.right; const parent = data.treeNodes.find(n => n.id === node!.parent);
  if (parent) { if (parent.left === node.id) parent.left = childId; else parent.right = childId; if (stats) { stats.pointerUpdates += 1; stats.assignments += 1; } } else if (childId) { const child = data.treeNodes.find(n => n.id === childId)!; child.parent = null; if (stats) { stats.pointerUpdates += 1; stats.assignments += 1; } }
  if (childId) { data.treeNodes.find(n => n.id === childId)!.parent = parent?.id ?? null; if (stats) { stats.pointerUpdates += 1; stats.assignments += 1; } }
  data.treeNodes = data.treeNodes.filter(n => n.id !== node!.id); emit("Reconnect tree links", `Removed ${value} and reconnected its child, if any.`, 9, { removed: value });
  if (avl) rebalanceAVL(data, emit, stats); refreshTree(data);
}
function insertTrieWord(data: StructureData, word: string, emit: (label: string, detail: string, line: number, vars?: Record<string, string | number | boolean>) => void): void {
  let node = data.trieNodes.find(n => n.id === "root")!;
  for (const char of word) { if (!node.children[char]) { const child: TrieNode = { id: newId(data, "t"), char, children: {}, terminal: false, parent: node.id }; node.children[char] = child.id; data.trieNodes.push(child); emit("Create character node", `Create '${char}' below the current prefix.`, 4, { prefix: word, char }); } else { emit("Follow shared prefix", `Reuse existing '${char}' character node.`, 5, { char }); }
    node = data.trieNodes.find(n => n.id === node.children[char])!;
  }
  node.terminal = true; emit("Mark complete word", `The path '${word}' now represents a complete word.`, 7, { word });
}
function buildSegment(data: StructureData, stats?: OperationStats): void {
  data.segmentNodes = [];
  const build = (left: number, right: number): SegmentNode => {
    if (left === right) {
      const v = data.segmentValues[left];
      const node = { id: `s${left}-${right}`, left, right, sum: v, min: v, max: v, value: v };
      data.segmentNodes.push(node);
      if (stats) { stats.nodesUpdated += 1; stats.assignments += 4; }
      return node;
    }
    const mid = Math.floor((left + right) / 2);
    const a = build(left, mid); const b = build(mid + 1, right);
    const node = { id: `s${left}-${right}`, left, right, sum: a.sum + b.sum, min: Math.min(a.min, b.min), max: Math.max(a.max, b.max), value: a.sum + b.sum };
    data.segmentNodes.push(node);
    if (stats) { stats.nodesUpdated += 1; stats.assignments += 4; }
    return node;
  };
  if (data.segmentValues.length) build(0, data.segmentValues.length - 1);
}
function updateSegmentPoint(data: StructureData, index: number, value: number, emit: (label: string, detail: string, line: number, vars?: Record<string, string | number | boolean>) => void, stats: OperationStats): void {
  const byInterval = new Map(data.segmentNodes.map(node => [`${node.left}:${node.right}`, node]));
  const update = (node: SegmentNode): void => {
    if (node.left === node.right) {
      node.value = value; node.sum = value; node.min = value; node.max = value;
      data.segmentValues[index] = value;
      stats.nodesUpdated += 1; stats.assignments += 4;
      data.active = [node.id];
      emit("Update leaf value", `Leaf interval [${index}, ${index}] now stores ${value}.`, 27, { index, value, interval: `[${index}, ${index}]` });
      return;
    }
    const mid = Math.floor((node.left + node.right) / 2);
    const child = byInterval.get(index <= mid ? `${node.left}:${mid}` : `${mid + 1}:${node.right}`);
    if (!child) throw new Error("The segment tree is missing a required child interval.");
    update(child);
    const left = byInterval.get(`${node.left}:${mid}`)!;
    const right = byInterval.get(`${mid + 1}:${node.right}`)!;
    node.sum = left.sum + right.sum; node.min = Math.min(left.min, right.min); node.max = Math.max(left.max, right.max); node.value = node.sum;
    stats.nodesUpdated += 1; stats.assignments += 4;
    data.active = [node.id];
    emit("Recompute ancestor aggregate", `Recompute [${node.left}, ${node.right}] from its left and right child aggregates.`, 32, { interval: `[${node.left}, ${node.right}]`, sum: node.sum, min: node.min, max: node.max });
  };
  const root = byInterval.get(`0:${data.segmentValues.length - 1}`);
  if (!root) throw new Error("Build the segment tree before updating it.");
  update(root);
}

const PYTHON: Record<StructureId, string> = {
  "array": "def access(items, index):\n    return items[index]\n\ndef insert_at(items, index, value):\n    items.insert(index, value)\n\ndef delete_at(items, index):\n    return items.pop(index)\n\ndef update_at(items, index, value):\n    items[index] = value\n\ndef search(items, target):\n    for index, value in enumerate(items):\n        if value == target:\n            return index\n    return -1\n\ndef traverse(items):\n    return list(items)",
  "linked-list": "class Node:\n    def __init__(self, value):\n        self.value = value\n        self.next = None\n        self.prev = None\n\nclass LinkedList:\n    def __init__(self, mode=\"singly\"):\n        if mode not in (\"singly\", \"doubly\", \"circular\"):\n            raise ValueError(\"unknown list mode\")\n        self.mode = mode\n        self.head = self.tail = None\n        self.length = 0\n    def insert_front(self, value):\n        node = Node(value)\n        node.next = self.head\n        if self.mode == \"doubly\" and self.head is not None:\n            self.head.prev = node\n        self.head = node\n        if self.tail is None: self.tail = node\n        if self.mode == \"circular\": self.tail.next = self.head\n        self.length += 1\n    def insert_end(self, value):\n        node = Node(value)\n        if self.mode == \"doubly\": node.prev = self.tail\n        if self.tail is None: self.head = node\n        else: self.tail.next = node\n        self.tail = node\n        if self.mode == \"circular\": self.tail.next = self.head\n        self.length += 1\n    def _node_at(self, position):\n        if not 0 <= position < self.length:\n            raise IndexError(\"position out of range\")\n        node = self.head\n        for _ in range(position): node = node.next\n        return node\n    def insert_at(self, position, value):\n        if not 0 <= position <= self.length:\n            raise IndexError(\"position out of range\")\n        if position == 0: return self.insert_front(value)\n        if position == self.length: return self.insert_end(value)\n        previous = self._node_at(position - 1)\n        node = Node(value)\n        node.next = previous.next\n        if self.mode == \"doubly\": node.prev = previous; node.next.prev = node\n        previous.next = node\n        self.length += 1\n    def delete_at(self, position):\n        node = self._node_at(position)\n        previous = node.prev if self.mode == \"doubly\" else (self._node_at(position - 1) if position else None)\n        following = node.next\n        if previous is None: self.head = following\n        else: previous.next = following\n        if self.mode == \"doubly\" and following is not None: following.prev = previous\n        if node is self.tail: self.tail = previous\n        self.length -= 1\n        if self.length == 0: self.head = self.tail = None\n        elif self.mode == \"circular\": self.tail.next = self.head\n        return node.value\n    def search(self, target):\n        node = self.head\n        for index in range(self.length):\n            if node.value == target: return index\n            node = node.next\n        return -1\n    def traverse(self):\n        values, node = [], self.head\n        for _ in range(self.length):\n            values.append(node.value)\n            node = node.next\n        return values",
  "stack": "class Stack:\n    def __init__(self, capacity=6):\n        self.items = []\n        self.capacity = capacity\n    def push(self, value):\n        if self.capacity is not None and len(self.items) == self.capacity:\n            raise OverflowError(\"stack full\")\n        self.items.append(value)\n    def pop(self):\n        if not self.items:\n            raise IndexError(\"stack empty\")\n        return self.items.pop()\n    def peek(self):\n        return self.items[-1] if self.items else None\n    def is_empty(self):\n        return len(self.items) == 0\n    def is_full(self):\n        return self.capacity is not None and len(self.items) == self.capacity",
  "queue": "class Queue:\n    def __init__(self, capacity=6):\n        self.items = []\n        self.capacity = capacity\n    def enqueue(self, value):\n        if len(self.items) == self.capacity:\n            raise OverflowError(\"queue full\")\n        self.items.append(value)\n    def dequeue(self):\n        if not self.items:\n            raise IndexError(\"queue empty\")\n        return self.items.pop(0)  # O(n): shift remaining items\n    def front(self):\n        return self.items[0] if self.items else None\n    def rear(self):\n        return self.items[-1] if self.items else None\n    def is_empty(self):\n        return len(self.items) == 0\n    def is_full(self):\n        return len(self.items) == self.capacity",
  "circular-queue": "class CircularQueue:\n    def __init__(self, capacity):\n        self.items = [None] * capacity\n        self.front = 0\n        self.rear = -1\n        self.size = 0\n    def enqueue(self, value):\n        if self.size == len(self.items):\n            raise OverflowError(\"queue full\")\n        self.rear = (self.rear + 1) % len(self.items)\n        self.items[self.rear] = value\n        self.size += 1\n    def dequeue(self):\n        if self.size == 0:\n            raise IndexError(\"queue empty\")\n        value = self.items[self.front]\n        self.items[self.front] = None\n        self.front = (self.front + 1) % len(self.items)\n        self.size -= 1\n        return value\n    def peek_front(self):\n        return self.items[self.front] if self.size else None\n    def peek_rear(self):\n        return self.items[self.rear] if self.size else None\n    def is_empty(self):\n        return self.size == 0\n    def is_full(self):\n        return self.size == len(self.items)",
  "deque": "from collections import deque\n\nclass Deque:\n    def __init__(self, capacity=6):\n        self.items = deque()\n        self.capacity = capacity\n    def insert_front(self, value):\n        if len(self.items) == self.capacity: raise OverflowError(\"deque full\")\n        self.items.appendleft(value)\n    def insert_rear(self, value):\n        if len(self.items) == self.capacity: raise OverflowError(\"deque full\")\n        self.items.append(value)\n    def delete_front(self):\n        if not self.items: raise IndexError(\"deque empty\")\n        return self.items.popleft()\n    def delete_rear(self):\n        if not self.items: raise IndexError(\"deque empty\")\n        return self.items.pop()\n    def peek_front(self): return self.items[0] if self.items else None\n    def peek_rear(self): return self.items[-1] if self.items else None",
  "hash-table": "class HashTable:\n    def __init__(self, capacity=7):\n        self.buckets = [[] for _ in range(capacity)]\n    def _index(self, key):\n        return sum((i + 1) * ord(ch) for i, ch in enumerate(key)) % len(self.buckets)\n    def put(self, key, value):\n        bucket = self.buckets[self._index(key)]\n        for entry in bucket:\n            if entry[0] == key:\n                entry[1] = value\n                return\n        bucket.append([key, value])\n    def get(self, key):\n        bucket = self.buckets[self._index(key)]\n        for entry in bucket:\n            if entry[0] == key:\n                return entry[1]\n        return None\n    def delete(self, key):\n        bucket = self.buckets[self._index(key)]\n        for entry in bucket:\n            if entry[0] == key:\n                bucket.remove(entry)\n                return True\n        return False\n    def resize(self, capacity):\n        old = self.buckets\n        self.buckets = [[] for _ in range(capacity)]\n        for bucket in old:\n            for key, value in bucket:\n                self.put(key, value)",
  "hash-set": "class HashSet:\n    def __init__(self, capacity=7):\n        self.buckets = [[] for _ in range(capacity)]\n    def _index(self, key):\n        return sum((i + 1) * ord(ch) for i, ch in enumerate(key)) % len(self.buckets)\n    def add(self, key):\n        bucket = self.buckets[self._index(key)]\n        if key not in bucket:\n            bucket.append(key)\n    def contains(self, key):\n        return key in self.buckets[self._index(key)]\n    def remove(self, key):\n        self.buckets[self._index(key)].remove(key)\n    def clear(self):\n        self.buckets = [[] for _ in self.buckets]",
  "binary-tree": "from collections import deque\n\nclass Node:\n    def __init__(self, value):\n        self.value = value\n        self.left = self.right = None\n\ndef insert_level_order(root, value):\n    if root is None:\n        return Node(value)\n    queue = deque([root])\n    while queue:\n        node = queue.popleft()\n        if node.left is None:\n            node.left = Node(value)\n            return root\n        queue.append(node.left)\n        if node.right is None:\n            node.right = Node(value)\n            return root\n        queue.append(node.right)\n\ndef preorder(node):\n    if node is None: return []\n    return [node.value] + preorder(node.left) + preorder(node.right)\n\ndef inorder(node):\n    if node is None: return []\n    return inorder(node.left) + [node.value] + inorder(node.right)\n\ndef postorder(node):\n    if node is None: return []\n    return postorder(node.left) + postorder(node.right) + [node.value]\n\ndef height(node):\n    if node is None: return 0\n    return 1 + max(height(node.left), height(node.right))\n\ndef levelorder(root):\n    order = []\n    queue = deque([root]) if root else deque()\n    while queue:\n        node = queue.popleft()\n        order.append(node.value)\n        if node.left: queue.append(node.left)\n        if node.right: queue.append(node.right)\n    return order",
  "bst": "class Node:\n    def __init__(self, value):\n        self.value = value\n        self.left = self.right = None\n\ndef insert(node, value):\n    if node is None:\n        return Node(value)\n    if value < node.value:\n        node.left = insert(node.left, value)\n    elif value > node.value:\n        node.right = insert(node.right, value)\n    elif value == node.value: raise ValueError(\"duplicate value\")\n    return node\n\ndef search(node, value):\n    if node is None or node.value == value:\n        return node\n    branch = node.left if value < node.value else node.right\n    return search(branch, value)\n\ndef minimum(node):\n    while node.left is not None:\n        node = node.left\n    return node\n\ndef maximum(node):\n    while node.right is not None:\n        node = node.right\n    return node\n\ndef delete(node, value):\n    if node is None:\n        return None\n    if value < node.value:\n        node.left = delete(node.left, value)\n    elif value > node.value:\n        node.right = delete(node.right, value)\n    elif node.left is None:\n        return node.right\n    elif node.right is None:\n        return node.left\n    else:\n        successor = minimum(node.right)\n        node.value = successor.value\n        node.right = delete(node.right, successor.value)\n    return node\n\ndef inorder(node):\n    if node is None: return []\n    return inorder(node.left) + [node.value] + inorder(node.right)\n\ndef preorder(node):\n    if node is None: return []\n    return [node.value] + preorder(node.left) + preorder(node.right)\n\ndef postorder(node):\n    if node is None: return []\n    return postorder(node.left) + postorder(node.right) + [node.value]",
  "avl-tree": "class Node:\n    def __init__(self, value):\n        self.value = value\n        self.left = self.right = None\n        self.height = 1\n\ndef height(node):\n    return node.height if node else 0\n\ndef update_height(node):\n    node.height = 1 + max(height(node.left), height(node.right))\n\ndef balance(node):\n    return height(node.left) - height(node.right) if node else 0\n\ndef rotate_right(root):\n    pivot = root.left\n    root.left = pivot.right\n    pivot.right = root\n    update_height(root)\n    update_height(pivot)\n    return pivot\n\ndef rotate_left(root):\n    pivot = root.right\n    root.right = pivot.left\n    pivot.left = root\n    update_height(root)\n    update_height(pivot)\n    return pivot\n\ndef rebalance(node):\n    if node is None: return None\n    update_height(node)\n    factor = balance(node)\n    if factor > 1:\n        if balance(node.left) < 0:\n            node.left = rotate_left(node.left)\n        return rotate_right(node)\n    if factor < -1:\n        if balance(node.right) > 0:\n            node.right = rotate_right(node.right)\n        return rotate_left(node)\n    return node\n\ndef insert(root, value):\n    if root is None: return Node(value)\n    if value < root.value:\n        root.left = insert(root.left, value)\n    elif value > root.value:\n        root.right = insert(root.right, value)\n    else:\n        raise ValueError(\"duplicate value\")\n    return rebalance(root)\n\ndef search(root, value):\n    if root is None or root.value == value: return root\n    branch = root.left if value < root.value else root.right\n    return search(branch, value)\n\ndef minimum(node):\n    while node.left is not None: node = node.left\n    return node\n\ndef delete(root, value):\n    if root is None: return None\n    if value < root.value:\n        root.left = delete(root.left, value)\n    elif value > root.value:\n        root.right = delete(root.right, value)\n    elif root.left is None:\n        return root.right\n    elif root.right is None:\n        return root.left\n    else:\n        successor = minimum(root.right)\n        root.value = successor.value\n        root.right = delete(root.right, successor.value)\n    return rebalance(root)\n\ndef maximum(node):\n    while node.right is not None: node = node.right\n    return node\n\ndef inorder(node):\n    if node is None: return []\n    return inorder(node.left) + [node.value] + inorder(node.right)\n\ndef preorder(node):\n    if node is None: return []\n    return [node.value] + preorder(node.left) + preorder(node.right)\n\ndef postorder(node):\n    if node is None: return []\n    return postorder(node.left) + postorder(node.right) + [node.value]",
  "binary-heap": "class BinaryHeap:\n    def __init__(self, values=(), maximum=False):\n        self.data = list(values)\n        self.maximum = maximum\n        self.heapify()\n    def before(self, a, b):\n        return a > b if self.maximum else a < b\n    def push(self, value):\n        self.data.append(value)\n        index = len(self.data) - 1\n        while index > 0:\n            parent = (index - 1) // 2\n            if not self.before(self.data[index], self.data[parent]):\n                break\n            self.data[parent], self.data[index] = self.data[index], self.data[parent]\n            index = parent\n    def pop(self):\n        root = self.data[0]\n        last = self.data.pop()\n        if self.data:\n            self.data[0] = last\n            self.sift_down(0)\n        return root\n    def sift_down(self, index):\n        while True:\n            left, right = 2 * index + 1, 2 * index + 2\n            best = index\n            if left < len(self.data) and self.before(self.data[left], self.data[best]): best = left\n            if right < len(self.data) and self.before(self.data[right], self.data[best]): best = right\n            if best == index: return\n            self.data[index], self.data[best] = self.data[best], self.data[index]\n            index = best\n    def heapify(self):\n        for index in range(len(self.data) // 2 - 1, -1, -1):\n            self.sift_down(index)\n    def peek(self):\n        return self.data[0] if self.data else None",
  "trie": "class TrieNode:\n    def __init__(self):\n        self.children = {}\n        self.terminal = False\n\nclass Trie:\n    def __init__(self):\n        self.root = TrieNode()\n    def insert(self, word):\n        node = self.root\n        for char in word:\n            node = node.children.setdefault(char, TrieNode())\n        node.terminal = True\n    def _follow(self, text):\n        node = self.root\n        for char in text:\n            if char not in node.children:\n                return None\n            node = node.children[char]\n        return node\n    def search(self, word):\n        node = self._follow(word)\n        return node is not None and node.terminal\n    def starts_with(self, prefix):\n        return self._follow(prefix) is not None\n    def delete(self, word):\n        def prune(node, depth):\n            if depth == len(word):\n                node.terminal = False\n            else:\n                char = word[depth]\n                child = node.children[char]\n                if prune(child, depth + 1):\n                    del node.children[char]\n            return not node.terminal and not node.children\n        prune(self.root, 0)\n    def list_words(self):\n        words = []\n        def walk(node, prefix):\n            if node.terminal: words.append(prefix)\n            for char, child in node.children.items():\n                walk(child, prefix + char)\n        walk(self.root, \"\")\n        return words",
  "graph": "class Graph:\n    def __init__(self, directed=False):\n        self.adj = {}\n        self.directed = directed\n    def add_vertex(self, vertex):\n        self.adj.setdefault(vertex, [])\n    def remove_vertex(self, vertex):\n        self.adj.pop(vertex, None)\n        for neighbors in self.adj.values():\n            neighbors[:] = [edge for edge in neighbors if edge[0] != vertex]\n    def add_edge(self, source, target, weight=1):\n        self.adj[source].append((target, weight))\n        if not self.directed:\n            self.adj[target].append((source, weight))\n    def remove_edge(self, source, target):\n        self.adj[source] = [e for e in self.adj[source] if e[0] != target]\n        if not self.directed:\n            self.adj[target] = [e for e in self.adj[target] if e[0] != source]\n    def neighbors(self, vertex):\n        return list(self.adj[vertex])\n    def depth_first_search(self, start):\n        visited, order, stack = set(), [], [start]\n        while stack:\n            vertex = stack.pop()\n            if vertex in visited: continue\n            visited.add(vertex)\n            order.append(vertex)\n            stack.extend(n for n, _ in self.adj[vertex] if n not in visited)\n        return order\n    def adjacency_matrix(self):\n        vertices = list(self.adj)\n        return [[dict(self.adj[source]).get(target, 0) for target in vertices] for source in vertices]",
  "disjoint-set": "class DisjointSet:\n    def __init__(self, n):\n        self.parent = list(range(n))\n        self.rank = [0] * n\n        self.size = [1] * n\n    def make_set(self, item):\n        if item < len(self.parent): raise ValueError(\"set already exists\")\n        while len(self.parent) <= item:\n            new_item = len(self.parent)\n            self.parent.append(new_item)\n            self.rank.append(0)\n            self.size.append(1)\n        return item\n    def find(self, x):\n        if self.parent[x] != x:\n            self.parent[x] = self.find(self.parent[x])\n        return self.parent[x]\n    def union(self, a, b):\n        root_a, root_b = self.find(a), self.find(b)\n        if root_a == root_b: return False\n        if self.rank[root_a] < self.rank[root_b]:\n            root_a, root_b = root_b, root_a\n        self.parent[root_b] = root_a\n        self.size[root_a] += self.size[root_b]\n        if self.rank[root_a] == self.rank[root_b]:\n            self.rank[root_a] += 1\n        return True\n    def connected(self, a, b):\n        return self.find(a) == self.find(b)",
  "segment-tree": "class SegmentTree:\n    def __init__(self, values):\n        self.n = len(values)\n        self.tree = [(0, float('inf'), float('-inf'))] * (4 * self.n)\n        if self.n: self.build(values, 1, 0, self.n - 1)\n    def combine(self, left, right):\n        return (left[0] + right[0], min(left[1], right[1]), max(left[2], right[2]))\n    def build(self, values, node, left, right):\n        if left == right:\n            value = values[left]\n            self.tree[node] = (value, value, value)\n            return\n        mid = (left + right) // 2\n        self.build(values, node * 2, left, mid)\n        self.build(values, node * 2 + 1, mid + 1, right)\n        self.tree[node] = self.combine(self.tree[node * 2], self.tree[node * 2 + 1])\n    def query(self, node, left, right, ql, qr):\n        identity = (0, float('inf'), float('-inf'))\n        if qr < left or right < ql: return identity\n        if ql <= left and right <= qr: return self.tree[node]\n        mid = (left + right) // 2\n        a = self.query(node * 2, left, mid, ql, qr)\n        b = self.query(node * 2 + 1, mid + 1, right, ql, qr)\n        return self.combine(a, b)\n    def update(self, node, left, right, index, value):\n        if left == right:\n            self.tree[node] = (value, value, value)\n            return\n        mid = (left + right) // 2\n        if index <= mid: self.update(node * 2, left, mid, index, value)\n        else: self.update(node * 2 + 1, mid + 1, right, index, value)\n        self.tree[node] = self.combine(self.tree[node * 2], self.tree[node * 2 + 1])",
};

function lineFor(kind: StructureId, operation: string, step: string): number {
  if (kind === "segment-tree" && operation === "point-update") {
    if (step === "Update leaf value") return 27;
    if (step === "Recompute ancestor aggregate") return 32;
  }
  if (kind === "segment-tree" && operation.startsWith("range-")) {
    if (step === "Inspect interval") return 19;
    if (step === "Combine covered intervals") return 24;
  }
  if (kind === "binary-heap") {
    if (step === "Append leaf") return 9;
    if (step === "Sift up") return 15;
    if (step === "Move last leaf to root") return 21;
    if (step === "Sift down" || step === "Heapify subtree") return 31;
    if (step === "Extract root") return 23;
    if (step === "Read root") return 37;
    if (step === "Load heap values") return 3;
  }
  if (kind === "hash-table" && operation === "insert") {
    if (step === "Update matching key") return 10;
    if (step === "Append to collision chain") return 12;
  }
  const common: Record<StructureId, Record<string, number>> = {
    array: { access: 2, insert: 5, delete: 8, update: 11, search: 15, traverse: 20 },
    "linked-list": { "insert-front": 20, "insert-end": 27, "insert-position": 44, "delete-front": 50, "delete-end": 55, "delete-position": 50, search: 63, traverse: 69 },
    stack: { push: 8, pop: 12, peek: 14, "is-empty": 16, "is-full": 18 },
    queue: { enqueue: 8, dequeue: 12, front: 14, rear: 16, "is-empty": 18, "is-full": 20 },
    "circular-queue": { enqueue: 11, dequeue: 20, front: 22, rear: 24, "is-empty": 26, "is-full": 28 },
    deque: { "insert-front": 9, "insert-rear": 12, "delete-front": 15, "delete-rear": 18, "peek-front": 19, "peek-rear": 20 },
    "hash-table": { insert: 12, search: 17, delete: 24, resize: 28 },
    "hash-set": { add: 9, remove: 13, contains: 11, clear: 15 },
    "binary-tree": { insert: 15, preorder: 25, inorder: 29, postorder: 33, levelorder: 44, height: 37 },
    bst: { insert: 10, search: 19, delete: 45, minimum: 23, maximum: 28, inorder: 51, preorder: 55, postorder: 59 },
    "avl-tree": { insert: 54, search: 58, delete: 79, minimum: 62, maximum: 82, inorder: 87, preorder: 91, postorder: 95 },
    "binary-heap": { insert: 15, extract: 18, peek: 37, heapify: 35 },
    trie: { insert: 13, search: 23, "starts-with": 25, delete: 34, "list-words": 44 },
    graph: { "add-vertex": 6, "remove-vertex": 10, "add-edge": 12, "remove-edge": 16, search: 24, inspect: 32 },
    "disjoint-set": { "make-set": 10, find: 16, union: 23, connected: 29 },
    "segment-tree": { build: 16, "range-sum": 24, "range-min": 24, "range-max": 24, "point-update": 27 }
  };
  void step;
  return common[kind][operation] ?? 1;
}

export function buildOperationTrace(kind: StructureId, source: StructureData, operation: string, args: OperationArgs = {}): StructureTrace {
  if (source.kind !== kind) throw new Error("The selected structure and model do not match.");
  const initial = cloneStructureData(source); const data = cloneStructureData(source); data.active = [];
  const stats = statsZero(); const frames: StructureFrame[] = [];
  let result = "";
  const emit = (label: string, explanation: string, line = lineFor(kind, operation, label), variables: Record<string, string | number | boolean> = {}): void => {
    // Every state in this operation trace points to the actual Python statement for that operation.
    // The optional legacy line argument is retained at call sites for readability during trace authoring.
    void line;
    frames.push({ label, explanation, codeLine: label === "Ready" ? 0 : getFramePythonLine(kind, operation, label), variables, data: cloneStructureData(data), stats: { ...stats } });
  };
  const compare = (): void => { stats.comparisons += 1; };
  const traverse = (): void => { stats.traversals += 1; };
  const pointer = (count = 1): void => { stats.pointerUpdates += count; stats.assignments += count; };
  const changed = (): void => { stats.nodesUpdated += 1; stats.assignments += 1; };
  const value = (): number => numeric(args.value);
  const second = (): number => numeric(args.secondary);
  const key = (): string => keyValue(args.value);
  const label = OPERATION_LABELS[operation] ?? operation;
  emit("Ready", `Ready to ${label.toLowerCase()}. This is the initial state before the operation.`, 0);

  try {
    switch (kind) {
      case "array": {
        if (operation === "access") { const i = value(); if (i < 0 || i >= data.values.length) throw new Error("Index is outside the array."); data.active = [String(i)]; traverse(); emit("Read indexed cell", `Index ${i} directly selects value ${data.values[i]}; no scan is required.`, 2, { index: i, value: data.values[i] }); result = String(data.values[i]); }
        else if (operation === "insert") { const v = value(); const i = args.secondary?.trim() ? second() : data.values.length; if (i < 0 || i > data.values.length) throw new Error("Insert index must be between 0 and the array length."); const oldLength = data.values.length; data.values.push(0); stats.assignments += 1; for (let p = oldLength; p > i; p -= 1) { const moved = data.values[p - 1]; data.values[p] = moved; stats.assignments += 1; data.active = [String(p - 1), String(p)]; emit("Shift element right", `Move ${moved} from index ${p - 1} to index ${p}.`, 2, { from: p - 1, to: p, value: moved }); } data.values[i] = v; data.active = [String(i)]; changed(); emit("Write new value", `Store ${v} at index ${i}; later values keep their relative order.`, 2, { index: i, value: v }); result = `Inserted ${v} at index ${i}.`; }
        else if (operation === "delete") { const i = value(); if (i < 0 || i >= data.values.length) throw new Error("Delete index is outside the array."); const removed = data.values[i]; data.active = [String(i)]; emit("Select element", `The value ${removed} at index ${i} is selected for removal.`, 5, { index: i, value: removed }); for (let p = i; p < data.values.length - 1; p += 1) { data.values[p] = data.values[p + 1]; stats.assignments += 1; data.active = [String(p), String(p + 1)]; emit("Shift element left", `Move ${data.values[p + 1]} from index ${p + 1} into index ${p}.`, 5, { from: p + 1, to: p }); } data.values.pop(); changed(); result = `Deleted ${removed} from index ${i}.`; emit("Array compacted", result, 5, { removed, index: i }); }
        else if (operation === "update") { const i = value(); const v = second(); if (i < 0 || i >= data.values.length) throw new Error("Update index is outside the array."); const old = data.values[i]; data.active = [String(i)]; compare(); data.values[i] = v; changed(); emit("Replace indexed value", `Index ${i} changes from ${old} to ${v}.`, 2, { index: i, old, value: v }); result = `Updated index ${i} to ${v}.`; }
        else if (operation === "search") { const target = value(); let found = -1; for (let i = 0; i < data.values.length; i += 1) { data.active = [String(i)]; compare(); traverse(); emit("Compare value", `Compare ${data.values[i]} with target ${target}.`, 8, { index: i, current: data.values[i], target }); if (data.values[i] === target) { found = i; break; } } result = found >= 0 ? `Found ${target} at index ${found}.` : `${target} was not found.`; data.result = result; emit("Search complete", result, 9, { index: found, target }); }
        else if (operation === "traverse") { result = data.values.map((v, i) => { data.active = [String(i)]; traverse(); emit("Visit array element", `Visit index ${i}, value ${v}.`, 7, { index: i, value: v }); return v; }).join(", "); result = `[${result}]`; }
        else throw new Error("Unsupported array operation."); break;
      }
      case "linked-list": {
        data.listMode = (args.variant as StructureData["listMode"]) || data.listMode;
        rebuildLinks(data);
        const addNode = (v: number, index: number): void => { const node: LinkNode = { id: newId(data, "l"), value: v, next: null, prev: null }; const before = index > 0 ? data.links[index - 1] : undefined; const after = data.links[index]; node.prev = data.listMode === "doubly" ? before?.id ?? null : null; node.next = after?.id ?? (data.listMode === "circular" && index === data.links.length ? data.head : null); if (before) { before.next = node.id; pointer(); } else { data.head = node.id; pointer(); } if (after) { after.prev = data.listMode === "doubly" ? node.id : null; pointer(); } else if (data.listMode !== "circular") { data.tail = node.id; pointer(); } data.links.splice(index, 0, node); if (data.links.length === 1) { data.head = node.id; data.tail = node.id; pointer(2); } else if (index === data.links.length - 1) { data.tail = node.id; pointer(); } if (data.listMode === "circular" && data.links.length) { data.links[data.links.length - 1].next = data.head; pointer(); } pointer(2); data.values = data.links.map(n => n.value); data.active = [node.id]; emit("Link new node", `Insert ${v} at position ${index}; update the adjacent next/previous references.`, 5, { node: node.id, value: v, position: index, previous: node.prev ?? "None", next: node.next ?? "None" }); };
        if (operation.startsWith("insert-")) { const v = value(); const i = operation === "insert-front" ? 0 : operation === "insert-end" ? data.links.length : second(); if (i < 0 || i > data.links.length) throw new Error("Insert position is outside the list."); addNode(v, i); result = `Inserted ${v} at position ${i}.`; }
        else if (operation.startsWith("delete-")) { if (!data.links.length) throw new Error("The list is empty."); const i = operation === "delete-front" ? 0 : operation === "delete-end" ? data.links.length - 1 : value(); if (i < 0 || i >= data.links.length) throw new Error("Delete position is outside the list."); const removed = data.links[i]; const before = data.links[i - 1]; const after = data.links[i + 1]; if (before) { before.next = after?.id ?? (data.listMode === "circular" ? data.head : null); pointer(); } else { data.head = after?.id ?? null; pointer(); } if (after) { after.prev = data.listMode === "doubly" ? before?.id ?? null : null; pointer(); } else { data.tail = before?.id ?? null; pointer(); } data.links.splice(i, 1); if (data.links.length && data.listMode === "circular") { data.links[data.links.length - 1].next = data.head; pointer(); } if (!data.links.length) { data.head = data.tail = null; pointer(2); } data.values = data.links.map(n => n.value); data.active = [removed.id]; emit("Reconnect neighbors", `Remove node ${removed.value}; connect its previous and next neighbors.`, 8, { removed: removed.value, previous: before?.value ?? "None", next: after?.value ?? "None" }); result = `Removed ${removed.value} at position ${i}.`; }
        else if (operation === "search") { const target = value(); let found = false; for (const node of data.links) { data.active = [node.id]; traverse(); compare(); emit("Follow next reference", `Visit node ${node.value} and compare it with ${target}.`, 9, { node: node.id, current: node.value, target }); if (node.value === target) { found = true; break; } } result = found ? `Found ${target} in the linked list.` : `${target} was not found.`; }
        else if (operation === "traverse") { result = data.links.map(n => { data.active = [n.id]; traverse(); emit("Visit node", `Read ${n.value}; follow its next reference.`, 9, { node: n.id, value: n.value }); return n.value; }).join(" → ") || "Empty list"; }
        else throw new Error("Unsupported linked-list operation."); break;
      }
      case "stack": {
        const capacity = data.capacity;
        if (operation === "push") { const v = value(); if (data.values.length >= capacity) throw new Error(`Stack is full (capacity ${capacity}).`); data.values.push(v); changed(); data.active = [String(data.values.length - 1)]; emit("Push onto top", `Append ${v} as the new top element.`, 7, { value: v, top: data.values.length - 1 }); result = `Pushed ${v}.`; }
        else if (operation === "pop") { if (!data.values.length) throw new Error("Cannot pop from an empty stack."); const v = data.values.pop()!; changed(); data.active = [String(data.values.length)]; emit("Remove top", `Pop returns ${v}; the previous item becomes the top.`, 10, { popped: v, newTop: data.values.at(-1) ?? "None" }); result = `Popped ${v}.`; }
        else if (operation === "peek") { if (!data.values.length) throw new Error("The stack is empty."); const v = data.values.at(-1)!; data.active = [String(data.values.length - 1)]; emit("Inspect top", `${v} is visible but is not removed.`, 9, { top: v }); result = `Top is ${v}.`; }
        else if (operation === "is-empty" || operation === "is-full") { const yes = operation === "is-empty" ? data.values.length === 0 : data.values.length === capacity; result = yes ? "True" : "False"; emit("Check stack condition", `${operation === "is-empty" ? "Empty" : "Full"} condition is ${result.toLowerCase()}.`, operation === "is-empty" ? 9 : 6, { size: data.values.length, capacity, result: yes }); }
        else throw new Error("Unsupported stack operation."); break;
      }
      case "queue": {
        if (operation === "enqueue") { const v = value(); if (data.values.length >= data.capacity) throw new Error(`Queue demo is full (capacity ${data.capacity}).`); data.values.push(v); changed(); data.active = [String(data.values.length - 1)]; emit("Enqueue at rear", `Append ${v} behind the current rear.`, 6, { value: v, rear: data.values.length - 1 }); result = `Enqueued ${v}.`; }
        else if (operation === "dequeue") { if (!data.values.length) throw new Error("Cannot dequeue from an empty queue."); const v = data.values.shift()!; stats.assignments += data.values.length; changed(); data.active = ["0"]; emit("Dequeue front", `Remove the oldest value ${v} from the front. This array-backed teaching queue shifts remaining elements.`, 8, { removed: v, newFront: data.values[0] ?? "None" }); result = `Dequeued ${v}.`; }
        else if (operation === "front" || operation === "rear") { if (!data.values.length) throw new Error("The queue is empty."); const i = operation === "front" ? 0 : data.values.length - 1; data.active = [String(i)]; emit(`Inspect ${operation}`, `The ${operation} element is ${data.values[i]}.`, operation === "front" ? 8 : 7, { value: data.values[i], index: i }); result = `${operation}: ${data.values[i]}`; }
        else if (operation === "is-empty" || operation === "is-full") { const yes = operation === "is-empty" ? data.values.length === 0 : data.values.length === data.capacity; result = String(yes); emit("Check queue condition", `${operation} = ${yes}.`, 6, { size: data.values.length, capacity: data.capacity }); }
        else throw new Error("Unsupported queue operation."); break;
      }
      case "circular-queue": {
        if (operation === "enqueue") { const v = value(); if (data.size === data.capacity) throw new Error("Circular queue is full. Dequeue an item to reuse its slot."); data.rear = (data.rear + 1) % data.capacity; data.slots[data.rear] = v; data.size += 1; data.active = [String(data.rear)]; pointer(); emit("Advance rear modulo capacity", `rear = (${(data.rear - 1 + data.capacity) % data.capacity} + 1) % ${data.capacity} = ${data.rear}; write ${v}.`, 8, { rear: data.rear, front: data.front, value: v, size: data.size }); result = `Enqueued ${v} at slot ${data.rear}.`; }
        else if (operation === "dequeue") { if (!data.size) throw new Error("Cannot dequeue from an empty circular queue."); const v = data.slots[data.front]!; const old = data.front; data.slots[old] = null; data.front = (data.front + 1) % data.capacity; data.size -= 1; if (!data.size) data.rear = (data.front - 1 + data.capacity) % data.capacity; data.active = [String(old)]; pointer(); emit("Advance front modulo capacity", `Remove ${v} from slot ${old}; front wraps to ${data.front}.`, 13, { removed: v, front: data.front, rear: data.rear, size: data.size }); result = `Dequeued ${v}.`; }
        else if (operation === "front" || operation === "rear") { if (!data.size) throw new Error("The circular queue is empty."); const i = operation === "front" ? data.front : data.rear; data.active = [String(i)]; result = `${operation}: ${data.slots[i]}`; emit(`Inspect ${operation}`, `The ${operation} value is ${data.slots[i]} at physical slot ${i}.`, 5, { index: i, value: data.slots[i] ?? "None" }); }
        else if (operation === "is-empty" || operation === "is-full") { const yes = operation === "is-empty" ? data.size === 0 : data.size === data.capacity; result = String(yes); emit("Check ring-buffer condition", `${operation} = ${yes}. size=${data.size}, capacity=${data.capacity}.`, 8, { size: data.size, capacity: data.capacity }); }
        else throw new Error("Unsupported circular queue operation."); break;
      }
      case "deque": {
        if (operation === "insert-front" || operation === "insert-rear") { const v = value(); if (data.values.length >= data.capacity) throw new Error(`Deque demo is full (capacity ${data.capacity}).`); if (operation === "insert-front") data.values.unshift(v); else data.values.push(v); changed(); data.active = [operation === "insert-front" ? "0" : String(data.values.length - 1)]; emit("Insert at deque end", `${v} is inserted at the ${operation === "insert-front" ? "front" : "rear"}.`, operation === "insert-front" ? 4 : 5, { value: v, end: operation }); result = `Inserted ${v} at ${operation === "insert-front" ? "front" : "rear"}.`; }
        else if (operation === "delete-front" || operation === "delete-rear") { if (!data.values.length) throw new Error("Cannot delete from an empty deque."); const v = operation === "delete-front" ? data.values.shift()! : data.values.pop()!; changed(); data.active = [operation === "delete-front" ? "0" : String(data.values.length)]; emit("Delete from deque end", `Removed ${v} from the ${operation === "delete-front" ? "front" : "rear"}.`, operation === "delete-front" ? 6 : 7, { removed: v, end: operation }); result = `Removed ${v}.`; }
        else if (operation === "peek-front" || operation === "peek-rear") { if (!data.values.length) throw new Error("The deque is empty."); const v = operation === "peek-front" ? data.values[0] : data.values.at(-1)!; data.active = [String(operation === "peek-front" ? 0 : data.values.length - 1)]; result = `${operation}: ${v}`; emit("Peek without removing", `The ${operation === "peek-front" ? "front" : "rear"} value is ${v}; the deque is unchanged.`, 4, { value: v }); }
        else throw new Error("Unsupported deque operation."); break;
      }
      case "hash-table":
      case "hash-set": {
        const capacity = data.buckets.length; const k = (kind === "hash-set" && operation === "clear") || (kind === "hash-table" && operation === "resize") ? "" : key(); const index = k ? hashKey(k, capacity) : 0; data.active = k ? [String(index)] : [];
        if (kind === "hash-table" && operation === "insert") { const v = args.secondary?.trim() ? second() : numeric(k); const bucket = data.buckets[index]; const existing = bucket.find(e => e.key === k); for (const e of bucket) { compare(); if (e.key !== k) stats.collisions += 1; } if (existing) { existing.value = v; changed(); emit("Update matching key", `Key '${k}' already exists in bucket ${index}; replace its value with ${v}.`, 8, { key: k, index, value: v }); } else { bucket.push({ key: k, value: v }); changed(); emit("Append to collision chain", `Store ('${k}', ${v}) in bucket ${index}. Chain length is ${bucket.length}.`, 10, { key: k, index, value: v, chainLength: bucket.length }); } result = `Stored ${k} → ${v} in bucket ${index}.`; }
        else if ((kind === "hash-table" && operation === "search") || (kind === "hash-set" && operation === "contains")) { let found: HashEntry | undefined; for (const e of data.buckets[index]) { compare(); traverse(); if (e.key !== k) stats.collisions += 1; emit("Check chained entry", `Compare key '${e.key}' with '${k}' in bucket ${index}.`, kind === "hash-table" ? 14 : 10, { key: e.key, target: k, bucket: index }); if (e.key === k) { found = e; break; } } result = found ? (kind === "hash-table" ? `Found ${k} → ${found.value}.` : `${k} is present.`) : `${k} is not present.`; emit("Lookup complete", result, kind === "hash-table" ? 17 : 10, { found: Boolean(found), value: found?.value ?? "None" }); }
        else if ((kind === "hash-table" && operation === "delete") || (kind === "hash-set" && operation === "remove")) { const bucket = data.buckets[index]; let at = -1; for (let i = 0; i < bucket.length; i += 1) { compare(); if (bucket[i].key === k) { at = i; break; } stats.collisions += 1; } if (at < 0) throw new Error(`Key '${k}' does not exist.`); bucket.splice(at, 1); changed(); emit("Remove chained entry", `Delete '${k}' from bucket ${index}; the remaining chain stays connected.`, kind === "hash-table" ? 12 : 12, { key: k, bucket: index }); result = `Removed '${k}' from bucket ${index}.`; }
        else if (kind === "hash-table" && operation === "resize") { const nextCapacity = second(); if (nextCapacity < 2 || nextCapacity > 31) throw new Error("Choose a bucket count from 2 to 31."); const entries = data.buckets.flat(); data.buckets = Array.from({ length: nextCapacity }, () => []); emit("Allocate new buckets", `Create ${nextCapacity} empty buckets before rehashing existing entries.`, 5, { oldCapacity: capacity, newCapacity: nextCapacity }); for (const entry of entries) { const at = hashKey(entry.key, nextCapacity); stats.collisions += data.buckets[at].length; data.buckets[at].push(entry); stats.assignments += 1; emit("Rehash entry", `Key '${entry.key}' moves to bucket ${at} under the new capacity.`, 6, { key: entry.key, bucket: at }); } result = `Resized to ${nextCapacity} buckets and rehashed ${entries.length} entries.`; }
        else if (kind === "hash-set" && operation === "add") { const bucket = data.buckets[index]; let exists = false; for (const entry of bucket) { compare(); if (entry.key === k) exists = true; else stats.collisions += 1; } if (exists) { result = `${k} already exists; duplicate prevented.`; emit("Prevent duplicate", result, 8, { key: k, bucket: index }); } else { bucket.push({ key: k, value: 1 }); changed(); emit("Insert unique key", `Add '${k}' to bucket ${index}.`, 9, { key: k, bucket: index }); result = `Added '${k}' to bucket ${index}.`; } }
        else if (kind === "hash-set" && operation === "clear") { data.buckets = Array.from({ length: capacity }, () => []); changed(); result = "Cleared all set buckets."; emit("Clear buckets", result, 4); }
        else throw new Error("Unsupported hash operation."); break;
      }
      case "binary-tree": {
        if (operation === "insert") { const v = value(); if (!data.treeNodes.length) data.treeNodes.push({ id: newId(data), value: v, left: null, right: null, parent: null, height: 1 }); else { const queue = [rootNode(data)!]; let parent: TreeNode | undefined; let side: "left" | "right" = "left"; while (queue.length) { parent = queue.shift(); if (!parent!.left) { side = "left"; break; } if (!parent!.right) { side = "right"; break; } queue.push(data.treeNodes.find(n => n.id === parent!.left)!); queue.push(data.treeNodes.find(n => n.id === parent!.right)!); } const node = { id: newId(data), value: v, left: null, right: null, parent: parent!.id, height: 1 }; parent![side] = node.id; data.treeNodes.push(node); stats.pointerUpdates += 2; stats.assignments += 2; } refreshTree(data); emit("Insert in next level-order slot", `${v} fills the next available left-to-right position.`, 4, { value: v }); result = `Inserted ${v} by level-order construction.`; }
        else if (["preorder", "inorder", "postorder", "levelorder"].includes(operation)) { const order = treeTraversals(data, operation); result = order.map(node => node.value).join(" → ") || "Empty tree"; for (const n of order) { data.active = [n.id]; traverse(); emit(`Visit ${n.value}`, `${operation} traversal visits node ${n.value}.`, operation === "inorder" ? 7 : 6, { value: n.value, node: n.id, order: operation }); } }
        else if (operation === "height") { const h = treeHeight(data, rootNode(data)?.id ?? null); result = `Tree height is ${h} levels.`; emit("Calculate height", result, 9, { height: h }); }
        else throw new Error("Unsupported binary-tree operation."); break;
      }
      case "bst":
      case "avl-tree": {
        const avl = kind === "avl-tree";
        if (operation === "insert") { const v = value(); insertTreeNode(data, v, avl, emit, stats); result = `Inserted ${v}${avl ? " and restored AVL balance" : ""}.`; }
        else if (operation === "delete") { const v = value(); deleteTreeNode(data, v, avl, emit, stats); result = `Deleted ${v}${avl ? " and checked AVL balance" : ""}.`; }
        else if (operation === "search") { const v = value(); let n = rootNode(data); let found = false; while (n) { compare(); traverse(); data.active = [n.id]; emit("Compare search key", `Compare ${v} with ${n.value}; follow ${v < n.value ? "left" : v > n.value ? "right" : "matching"}.`, avl ? 2 : 15, { target: v, current: n.value, balance: avl ? treeBalance(data, n) : 0 }); if (n.value === v) { found = true; break; } n = data.treeNodes.find(x => x.id === (v < n!.value ? n!.left : n!.right)); } result = found ? `Found ${v}.` : `${v} is not in the tree.`; }
        else if (operation === "minimum" || operation === "maximum") { let n = rootNode(data); if (!n) throw new Error("The tree is empty."); while (n[operation === "minimum" ? "left" : "right"]) { traverse(); n = data.treeNodes.find(x => x.id === n![operation === "minimum" ? "left" : "right"])!; } data.active = [n.id]; result = `${operation}: ${n.value}`; emit(`Find ${operation}`, `Follow ${operation === "minimum" ? "left" : "right"} child references until none remains.`, 3, { value: n.value }); }
        else if (["inorder", "preorder", "postorder"].includes(operation)) { const order = treeTraversals(data, operation); result = order.map(node => node.value).join(" → ") || "Empty tree"; for (const n of order) { data.active = [n.id]; traverse(); emit(`Visit ${n.value}`, `${operation} traversal visits ${n.value}.`, 12, { value: n.value, node: n.id }); } }
        else throw new Error("Unsupported search-tree operation."); break;
      }
      case "binary-heap": {
        const before = (a: number, b: number) => data.heapMode === "min" ? a < b : a > b;
        if (operation === "insert") { const v = value(); data.values.push(v); let i = data.values.length - 1; changed(); emit("Append leaf", `Place ${v} in the next open position.`, 5, { value: v, index: i }); while (i > 0) { const p = Math.floor((i - 1) / 2); compare(); if (!before(data.values[i], data.values[p])) break; [data.values[i], data.values[p]] = [data.values[p], data.values[i]]; stats.swaps += 1; data.active = [String(i), String(p)]; emit("Sift up", `Swap child ${data.values[i]} with parent ${data.values[p]} to restore ${data.heapMode}-heap order.`, 10, { childIndex: i, parentIndex: p }); i = p; } result = `Inserted ${v}; heap order restored.`; }
        else if (operation === "extract") { if (!data.values.length) throw new Error("The heap is empty."); const root = data.values[0]; const last = data.values.pop()!; if (data.values.length) { data.values[0] = last; let i = 0; emit("Move last leaf to root", `Move ${last} to the root after extracting ${root}.`, 14, { extracted: root }); while (true) { const left = i * 2 + 1; const right = left + 1; let best = i; if (left < data.values.length) { compare(); if (before(data.values[left], data.values[best])) best = left; } if (right < data.values.length) { compare(); if (before(data.values[right], data.values[best])) best = right; } if (best === i) break; [data.values[i], data.values[best]] = [data.values[best], data.values[i]]; stats.swaps += 1; data.active = [String(i), String(best)]; emit("Sift down", `Swap ${data.values[best]} with ${data.values[i]} to restore heap order.`, 15, { parentIndex: i, childIndex: best }); i = best; } } result = `Extracted ${root}.`; emit("Extract root", result, 14, { value: root }); }
        else if (operation === "peek") { if (!data.values.length) throw new Error("The heap is empty."); result = `Root ${data.heapMode}: ${data.values[0]}`; data.active = ["0"]; emit("Read root", `${data.heapMode === "min" ? "Minimum" : "Maximum"} is always at the root.`, 4, { value: data.values[0] }); }
        else if (operation === "heapify") { if (args.value?.trim()) { const incoming = args.value.split(",").map(item => numeric(item.trim())); if (incoming.length < 1 || incoming.length > 80) throw new Error("Enter between 1 and 80 comma-separated heap values."); data.values = incoming; emit("Load heap values", `Load ${incoming.length} values into the array before bottom-up heap construction.`, 2, { count: incoming.length }); } for (let i = Math.floor(data.values.length / 2) - 1; i >= 0; i -= 1) { let p = i; while (true) { const l = p * 2 + 1; const r = l + 1; let best = p; if (l < data.values.length) { compare(); if (before(data.values[l], data.values[best])) best = l; } if (r < data.values.length) { compare(); if (before(data.values[r], data.values[best])) best = r; } if (best === p) break; [data.values[p], data.values[best]] = [data.values[best], data.values[p]]; stats.swaps += 1; data.active = [String(p), String(best)]; emit("Heapify subtree", `Swap parent index ${p} with child index ${best}.`, 10, { parent: p, child: best }); p = best; } } result = `Heapified ${data.values.length} values as a ${data.heapMode} heap.`; }
        else throw new Error("Unsupported heap operation."); break;
      }
      case "trie": {
        const word = (operation === "list-words" ? "" : key().toLowerCase()); if (word && !/^[a-z]+$/.test(word)) throw new Error("Trie words must contain letters a–z only.");
        if (operation === "insert") { insertTrieWord(data, word, emit); result = `Inserted '${word}'.`; }
        else if (operation === "search" || operation === "starts-with") { let node = data.trieNodes.find(n => n.id === "root")!; let found = true; for (const char of word) { traverse(); data.active = [node.id]; emit("Follow character edge", `Look for character '${char}' under this prefix.`, 13, { prefixNode: node.id, char }); const next = node.children[char]; if (!next) { found = false; break; } node = data.trieNodes.find(n => n.id === next)!; } const yes = found && (operation === "starts-with" || node.terminal); result = yes ? (operation === "starts-with" ? `'${word}' is a stored prefix.` : `'${word}' is a complete word.`) : (operation === "starts-with" ? `No word begins with '${word}'.` : `'${word}' is not a complete word.`); data.active = found ? [node.id] : []; emit("Finish trie lookup", result, 14, { word, found: yes, terminal: found ? node.terminal : false }); }
        else if (operation === "delete") { const path: TrieNode[] = [data.trieNodes.find(n => n.id === "root")!]; let node = path[0]; for (const char of word) { const next = node.children[char]; if (!next) throw new Error(`'${word}' is not stored.`); node = data.trieNodes.find(n => n.id === next)!; path.push(node); } if (!node.terminal) throw new Error(`'${word}' is not a complete stored word.`); node.terminal = false; changed(); for (let i = path.length - 1; i > 0; i -= 1) { const current = path[i]; if (current.terminal || Object.keys(current.children).length) break; const parent = path[i - 1]; delete parent.children[current.char]; data.trieNodes = data.trieNodes.filter(n => n.id !== current.id); pointer(); emit("Prune unused suffix", `Remove character node '${current.char}' because it has no word or children.`, 11, { char: current.char }); } result = `Deleted '${word}' while keeping shared prefixes.`; emit("Word removed", result, 12, { word }); }
        else if (operation === "list-words") { const out: string[] = []; const byId = new Map(data.trieNodes.map(node => [node.id, node])); const walk = (n: TrieNode, prefix: string): void => { stats.recursiveCalls += 1; if (n.terminal) out.push(prefix); for (const ch of Object.keys(n.children).sort()) { const child = byId.get(n.children[ch]); if (child) walk(child, prefix + ch); } }; const root = byId.get("root"); if (root) walk(root, ""); result = out.join(", ") || "No words stored."; emit("Collect terminal paths", `Complete words are: ${result}`, 17, { count: out.length }); }
        else throw new Error("Unsupported trie operation."); break;
      }
      case "graph": {
        const a = operation === "inspect" ? "" : keyValue(args.value);
        if (operation === "add-vertex") { if (data.vertices.includes(a)) throw new Error(`Vertex '${a}' already exists.`); if (data.vertices.length >= 16) throw new Error("This graph demo is limited to 16 vertices."); data.vertices.push(a); changed(); data.active = [a]; emit("Create vertex", `Add vertex '${a}' with an initially empty neighbor list.`, 4, { vertex: a }); result = `Added vertex '${a}'.`; }
        else if (operation === "remove-vertex") { if (!data.vertices.includes(a)) throw new Error(`Vertex '${a}' does not exist.`); data.vertices = data.vertices.filter(v => v !== a); const before = data.edges.length; data.edges = data.edges.filter(e => e.from !== a && e.to !== a); stats.nodesUpdated += 1; stats.pointerUpdates += before - data.edges.length; emit("Remove vertex and incident edges", `Remove '${a}' and its ${before - data.edges.length} incident edge(s).`, 5, { vertex: a, removedEdges: before - data.edges.length }); result = `Removed vertex '${a}'.`; }
        else if (operation === "add-edge") { const b = keyValue(args.secondary); const weight = args.tertiary?.trim() ? numeric(args.tertiary) : 1; if (!data.vertices.includes(a) || !data.vertices.includes(b)) throw new Error("Both edge endpoints must already exist."); if (a === b) throw new Error("Self-loops are not enabled in this learning graph."); if (weight < 0) throw new Error("Edge weight must be zero or greater."); if (data.edges.some(e => e.from === a && e.to === b)) throw new Error("That edge already exists."); data.edges.push({ from: a, to: b, weight: data.weighted ? weight : 1 }); if (!data.directed) data.edges.push({ from: b, to: a, weight: data.weighted ? weight : 1 }); pointer(data.directed ? 1 : 2); emit("Connect vertices", `Add ${data.directed ? "directed" : "undirected"} edge ${a} ${data.directed ? "→" : "↔"} ${b}${data.weighted ? ` with weight ${weight}` : ""}.`, 6, { from: a, to: b, weight }); result = `Added edge ${a}—${b}.`; }
        else if (operation === "remove-edge") { const b = keyValue(args.secondary); const before = data.edges.length; data.edges = data.edges.filter(e => !(e.from === a && e.to === b) && (data.directed || !(e.from === b && e.to === a))); if (data.edges.length === before) throw new Error("The requested edge does not exist."); pointer(before - data.edges.length); emit("Remove edge", `Remove connection between ${a} and ${b}.`, 9, { from: a, to: b }); result = `Removed edge ${a}—${b}.`; }
        else if (operation === "search") { if (!data.vertices.includes(a)) throw new Error(`Vertex '${a}' does not exist.`); const visited = new Set<string>(); const stack = [a]; while (stack.length) { const current = stack.pop()!; if (visited.has(current)) continue; visited.add(current); data.active = [current]; traverse(); emit("Visit vertex", `Visit ${current}; inspect its outgoing neighbors.`, 8, { vertex: current, visited: visited.size }); for (const e of data.edges.filter(x => x.from === current)) { compare(); if (!visited.has(e.to)) stack.push(e.to); } } result = `Reachable from ${a}: ${[...visited].join(" → ")}.`; }
        else if (operation === "inspect") { const list = data.vertices.map(v => `${v}: [${data.edges.filter(e => e.from === v).map(e => `${e.to}${data.weighted ? `(${e.weight})` : ""}`).join(", ")}]`); const matrix = data.vertices.map(from => data.vertices.map(to => data.edges.find(e => e.from === from && e.to === to)?.weight ?? 0).join(" ")).join(" / "); result = `Adjacency list: ${list.join("; ")} | Matrix rows: ${matrix}`; emit("Build adjacency representations", "The adjacency list stores neighbors per vertex; the matrix stores an entry for every vertex pair.", 3, { vertices: data.vertices.length, edges: data.edges.length, matrixCells: data.vertices.length ** 2 }); }
        else throw new Error("Unsupported graph operation."); break;
      }
      case "disjoint-set": {
        const x = numeric(args.value); const findRoot = (start: number, compress: boolean): number => { if (start < 0 || start >= data.parents.length) throw new Error("Element index is outside the disjoint-set collection."); let root = start; while (root !== data.parents[root]) { const child = root; compare(); traverse(); root = data.parents[root]; emit("Follow parent", `Element ${child} points to parent ${root}.`, 8, { element: child, parent: root }); } if (compress) { let current = start; while (current !== root) { const next = data.parents[current]; if (data.parents[current] !== root) { data.parents[current] = root; pointer(); emit("Compress path", `Set parent[${current}] directly to representative ${root}.`, 9, { element: current, representative: root }); } current = next; } } return root; };
        if (operation === "make-set") { if (x < 0 || x > 31) throw new Error("Choose an element index from 0 to 31."); if (x < data.parents.length) throw new Error(`Element ${x} already has a set.`); for (let i = data.parents.length; i <= x; i += 1) { data.parents.push(i); data.ranks.push(0); data.componentSizes.push(1); changed(); emit("Create singleton set", `Initialize element ${i} as its own representative.`, 4, { element: i, parent: i, rank: 0 }); } result = `Created singleton set(s) through element ${x}.`; }
        else if (operation === "find") { const root = findRoot(x, true); data.active = [String(root)]; result = `Representative of ${x} is ${root}.`; emit("Return representative", result, 10, { element: x, representative: root }); }
        else if (operation === "union" || operation === "connected") { const y = second(); const rx = findRoot(x, true); const ry = findRoot(y, true); if (operation === "connected") { result = rx === ry ? `${x} and ${y} are connected.` : `${x} and ${y} are in different sets.`; emit("Compare representatives", result, 8, { representativeA: rx, representativeB: ry, connected: rx === ry }); } else if (rx === ry) { result = `${x} and ${y} are already in the same set.`; emit("No merge needed", result, 12, { representative: rx }); } else { let parent = rx; let child = ry; if (data.ranks[parent] < data.ranks[child]) [parent, child] = [child, parent]; data.parents[child] = parent; data.componentSizes[parent] += data.componentSizes[child]; data.componentSizes[child] = 0; if (data.ranks[parent] === data.ranks[child]) data.ranks[parent] += 1; pointer(); emit("Union by rank", `Attach root ${child} below root ${parent}; update rank when the ranks were equal.`, 15, { parent, child, rank: data.ranks[parent], size: data.componentSizes[parent] }); result = `Merged sets containing ${x} and ${y}.`; } }
        else throw new Error("Unsupported disjoint-set operation."); break;
      }
      case "segment-tree": {
        if (operation === "build") { if (args.value?.trim()) { const incoming = args.value.split(",").map(item => numeric(item.trim())); if (incoming.length < 1 || incoming.length > 64) throw new Error("Enter between 1 and 64 comma-separated segment-tree values."); data.segmentValues = incoming; } buildSegment(data, stats); result = `Built a segment tree for ${data.segmentValues.length} values.`; emit("Build aggregate tree", "Each leaf stores one array item; each parent combines its children.", 7, { length: data.segmentValues.length, nodes: data.segmentNodes.length }); }
        else if (operation === "point-update") { const i = value(); const v = second(); if (i < 0 || i >= data.segmentValues.length) throw new Error("Update index is outside the segment array."); updateSegmentPoint(data, i, v, emit, stats); result = `Updated index ${i} to ${v} along one root-to-leaf path.`; }
        else if (["range-sum", "range-min", "range-max"].includes(operation)) { const left = value(); const right = second(); if (left < 0 || right >= data.segmentValues.length || left > right) throw new Error(`Choose a valid range 0 ≤ left ≤ right < ${data.segmentValues.length}.`); const chosen = operation === "range-sum" ? "sum" : operation === "range-min" ? "min" : "max"; const byInterval = new Map(data.segmentNodes.map(node => [`${node.left}:${node.right}`, node])); let visits = 0; const query = (): number => { const walk = (node: SegmentNode): number | null => { visits += 1; traverse(); data.active = [node.id]; emit("Inspect interval", `Inspect [${node.left}, ${node.right}] while querying [${left}, ${right}].`, 12, { interval: `[${node.left}, ${node.right}]`, query: `[${left}, ${right}]` }); if (right < node.left || left > node.right) return null; if (left <= node.left && node.right <= right) return node[chosen]; const mid = Math.floor((node.left + node.right) / 2); const a = byInterval.get(`${node.left}:${mid}`); const b = byInterval.get(`${mid + 1}:${node.right}`); if (!a || !b) return node[chosen]; const va = walk(a); const vb = walk(b); if (va === null) return vb; if (vb === null) return va; return chosen === "sum" ? va + vb : chosen === "min" ? Math.min(va, vb) : Math.max(va, vb); }; return walk(data.segmentNodes.find(n => n.left === 0 && n.right === data.segmentValues.length - 1)!) ?? 0; }; const answer = query(); result = `${chosen} for [${left}, ${right}] = ${answer}.`; emit("Combine covered intervals", result, 16, { result: answer, visitedNodes: visits }); }
        else throw new Error("Unsupported segment-tree operation."); break;
      }
    }
    data.result = result;
    if (frames.length === 1 || frames.at(-1)?.data !== data) emit("Operation complete", result, lineFor(kind, operation, "complete"), { result });
    return { kind, operation, operationLabel: label, initial, frames, result };
  } catch (error) {
    throw error instanceof Error ? error : new Error("The operation could not be completed.");
  }
}

export function getPythonCode(kind: StructureId): string[] { return PYTHON[kind].split("\n"); }
export function getOperationPythonLine(kind: StructureId, operation: string): number { return lineFor(kind, operation, operation); }
export function getFramePythonLine(kind: StructureId, operation: string, label: string): number { return lineFor(kind, operation, label); }
export function getStructureOperations(kind: StructureId): string[] { return STRUCTURE_INFO[kind].operations; }
export function getTreeRoot(data: StructureData): TreeNode | null { return rootNode(data) ?? null; }
export function getHashIndex(key: string, capacity: number): number { return hashKey(key, capacity); }
export function getTrieWords(data: StructureData): string[] { const out: string[] = []; const byId = new Map(data.trieNodes.map(node => [node.id, node])); const walk = (node: TrieNode, prefix: string): void => { if (node.terminal) out.push(prefix); for (const char of Object.keys(node.children).sort()) { const child = byId.get(node.children[char]); if (child) walk(child, prefix + char); } }; const root = byId.get("root"); if (root) walk(root, ""); return out; }

export function setGraphDirected(source: StructureData, directed: boolean): StructureData {
  if (source.kind !== "graph") throw new Error("Graph options can only be changed for a graph.");
  if (source.directed === directed) return source;
  const data = cloneStructureData(source);
  if (directed) {
    const position = new Map(data.vertices.map((vertex, index) => [vertex, index]));
    data.edges = data.edges.filter(edge => (position.get(edge.from) ?? -1) < (position.get(edge.to) ?? -1));
  } else {
    const unique = new Map<string, GraphEdge>();
    for (const edge of data.edges) {
      const key = `${edge.from}\u0000${edge.to}`;
      unique.set(key, edge);
      const reverseKey = `${edge.to}\u0000${edge.from}`;
      if (!unique.has(reverseKey)) unique.set(reverseKey, { from: edge.to, to: edge.from, weight: edge.weight });
    }
    data.edges = [...unique.values()];
  }
  data.directed = directed;
  data.active = [];
  data.result = "";
  return data;
}

export function getGraphAdjacency(data: StructureData): Record<string, { to: string; weight: number }[]> { const adjacency: Record<string, { to: string; weight: number }[]> = Object.fromEntries(data.vertices.map(vertex => [vertex, []])); for (const edge of data.edges) adjacency[edge.from]?.push({ to: edge.to, weight: edge.weight }); return adjacency; }
export function getSegmentRoot(data: StructureData): SegmentNode | null { return data.segmentNodes.find(n => n.left === 0 && n.right === data.segmentValues.length - 1) ?? null; }

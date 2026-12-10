import type {
  GraphEdge,
  SegmentNode,
  StructureData,
  TreeNode,
  TrieNode,
} from "./dataStructureEngine";

export interface VisualPoint {
  id: string;
  x: number;
  y: number;
}

export interface TreeVisualLayout {
  points: VisualPoint[];
  edges: Array<{ from: string; to: string }>;
  width: number;
  height: number;
}

export interface GraphVisualLayout {
  points: Record<string, VisualPoint>;
  visibleEdgeIndexes: number[];
  width: number;
  height: number;
}

export interface GraphRepresentations {
  adjacency: Record<string, Array<{ to: string; weight: number }>>;
  adjacencyListText: string;
  adjacencyMatrixText: string;
}

export interface TrieVisualNode {
  id: string;
  char: string;
  terminal: boolean;
  children: TrieVisualNode[];
}

export interface TrieVisualModel {
  root: TrieVisualNode | null;
  words: string[];
  nodeCount: number;
}

export interface DisjointSetVisualModel {
  groups: Array<{ root: number; members: number[] }>;
  rootByElement: number[];
}

export interface SegmentVisualLayout {
  points: VisualPoint[];
  edges: Array<{ from: string; to: string }>;
  width: number;
  height: number;
}

const MAX_LAYOUT_CACHE_ENTRIES = 32;
const treeLayoutCache = new Map<string, TreeVisualLayout>();
const graphLayoutCache = new Map<string, GraphVisualLayout>();
const graphRepresentationsCache = new Map<string, GraphRepresentations>();
const trieVisualCache = new Map<string, TrieVisualModel>();
const disjointSetCache = new Map<string, DisjointSetVisualModel>();
const segmentLayoutCache = new Map<string, SegmentVisualLayout>();
const heapNodeCache = new Map<string, TreeNode[]>();
const treeNodeMapCache = new Map<string, Map<string, TreeNode>>();
const treeBalanceCache = new Map<string, Map<string, number>>();
const segmentNodeMapCache = new Map<string, Map<string, SegmentNode>>();

function lruGet<T>(cache: Map<string, T>, key: string, create: () => T): T {
  const hit = cache.get(key);
  if (hit !== undefined) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const value = create();
  cache.set(key, value);
  if (cache.size > MAX_LAYOUT_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value as string | undefined;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return value;
}

function treeTopologyKey(nodes: readonly TreeNode[]): string {
  return JSON.stringify(nodes.map((node) => [node.id, node.left, node.right, node.parent]));
}

/**
 * Caches only the topology-derived geometry. Values, heights and active-node
 * styling stay live in the component, so rotations/inserts get new geometry
 * while ordinary value/metadata changes reuse the same positions.
 */
export function getTreeVisualLayout(nodes: readonly TreeNode[]): TreeVisualLayout {
  const key = treeTopologyKey(nodes);
  return lruGet(treeLayoutCache, key, () => {
    if (!nodes.length) return { points: [], edges: [], width: 620, height: 250 };

    const byId = new Map(nodes.map((node) => [node.id, node]));
    const root = nodes.find((node) => node.parent === null);
    if (!root) return { points: [], edges: [], width: 620, height: 250 };

    const depths = new Map<string, number>();
    const pending: Array<{ id: string; depth: number }> = [{ id: root.id, depth: 0 }];
    let maxDepth = 0;
    while (pending.length) {
      const current = pending.pop()!;
      if (depths.has(current.id)) continue;
      depths.set(current.id, current.depth);
      maxDepth = Math.max(maxDepth, current.depth);
      const node = byId.get(current.id);
      if (node?.right) pending.push({ id: node.right, depth: current.depth + 1 });
      if (node?.left) pending.push({ id: node.left, depth: current.depth + 1 });
    }

    const ordered: TreeNode[] = [];
    const stack: TreeNode[] = [];
    let cursor: TreeNode | undefined = root;
    while (cursor || stack.length) {
      while (cursor) {
        stack.push(cursor);
        cursor = cursor.left ? byId.get(cursor.left) : undefined;
      }
      const node = stack.pop()!;
      ordered.push(node);
      cursor = node.right ? byId.get(node.right) : undefined;
    }

    const points = ordered.map((node, index) => ({
      id: node.id,
      x: index * 92 + 52,
      y: (depths.get(node.id) ?? 0) * 82 + 42,
    }));
    const pointIds = new Set(points.map((point) => point.id));
    const edges = points.flatMap((point) => {
      const node = byId.get(point.id);
      if (!node) return [];
      return [node.left, node.right]
        .filter((child): child is string => Boolean(child) && pointIds.has(child as string))
        .map((child) => ({ from: point.id, to: child }));
    });

    return {
      points,
      edges,
      width: Math.max(620, points.length * 92),
      height: Math.max(250, maxDepth * 82 + 97),
    };
  });
}


export function getTreeVisualNodeMap(nodes: readonly TreeNode[]): Map<string, TreeNode> {
  const key = JSON.stringify(nodes.map((node) => [node.id, node.value, node.left, node.right, node.parent, node.height]));
  return lruGet(treeNodeMapCache, key, () => new Map(nodes.map((node) => [node.id, node])));
}

export function getTreeBalanceFactors(nodes: readonly TreeNode[]): Map<string, number> {
  const key = JSON.stringify(nodes.map((node) => [node.id, node.left, node.right, node.height]));
  return lruGet(treeBalanceCache, key, () => {
    const byId = getTreeVisualNodeMap(nodes);
    const result = new Map<string, number>();
    for (const node of nodes) {
      const leftHeight = node.left ? byId.get(node.left)?.height ?? 0 : 0;
      const rightHeight = node.right ? byId.get(node.right)?.height ?? 0 : 0;
      result.set(node.id, leftHeight - rightHeight);
    }
    return result;
  });
}

function graphVertexKey(vertices: readonly string[]): string {
  return JSON.stringify(vertices);
}

function graphEdgeTopologyKey(edges: readonly GraphEdge[]): string {
  return JSON.stringify(edges.map((edge) => [edge.from, edge.to]));
}

/** A circular layout is clear for small graphs; a stable grid avoids crowding larger ones. */
export function getGraphVisualLayout(
  vertices: readonly string[],
  edges: readonly GraphEdge[],
  directed: boolean,
): GraphVisualLayout {
  const key = `${graphVertexKey(vertices)}|${directed ? "D" : "U"}|${graphEdgeTopologyKey(edges)}`;
  return lruGet(graphLayoutCache, key, () => {
    const points: Record<string, VisualPoint> = Object.create(null) as Record<string, VisualPoint>;
    const count = vertices.length;
    let width = 640;
    let height = 410;

    if (count <= 8) {
      const centerX = 320;
      const centerY = 205;
      const radiusX = count <= 2 ? 190 : 220;
      const radiusY = count <= 2 ? 0 : 145;
      vertices.forEach((id, index) => {
        const angle = count === 1 ? 0 : -Math.PI / 2 + (index * 2 * Math.PI) / count;
        points[id] = {
          id,
          x: centerX + Math.cos(angle) * radiusX,
          y: centerY + Math.sin(angle) * radiusY,
        };
      });
    } else {
      const columns = Math.min(6, Math.ceil(Math.sqrt(count)));
      const rows = Math.ceil(count / columns);
      const cellWidth = 124;
      const cellHeight = 104;
      width = Math.max(640, columns * cellWidth + 48);
      height = Math.max(410, rows * cellHeight + 56);
      vertices.forEach((id, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);
        points[id] = {
          id,
          x: 24 + column * cellWidth + cellWidth / 2,
          y: 28 + row * cellHeight + cellHeight / 2,
        };
      });
    }

    const vertexOrder = new Map(vertices.map((vertex, index) => [vertex, index]));
    const visibleEdgeIndexes = edges.flatMap((edge, index) => {
      if (directed) return [index];
      const from = vertexOrder.get(edge.from);
      const to = vertexOrder.get(edge.to);
      return from !== undefined && to !== undefined && from <= to ? [index] : [];
    });

    return { points, visibleEdgeIndexes, width, height };
  });
}

export function getGraphRepresentations(data: Pick<StructureData, "vertices" | "edges" | "directed" | "weighted">): GraphRepresentations {
  const key = `${graphVertexKey(data.vertices)}|${data.directed ? "D" : "U"}|${data.weighted ? "W" : "N"}|${JSON.stringify(data.edges.map((edge) => [edge.from, edge.to, edge.weight]))}`;
  return lruGet(graphRepresentationsCache, key, () => {
    const adjacency: Record<string, Array<{ to: string; weight: number }>> = Object.create(null) as Record<string, Array<{ to: string; weight: number }>>;
    const weights = new Map<string, number>();
    for (const vertex of data.vertices) adjacency[vertex] = [];
    for (const edge of data.edges) {
      adjacency[edge.from]?.push({ to: edge.to, weight: edge.weight });
      weights.set(`${edge.from}\u0000${edge.to}`, data.weighted ? edge.weight : 1);
    }
    const adjacencyListText = data.vertices
      .map((vertex) => `${vertex}: [${(adjacency[vertex] ?? []).map((edge) => `${edge.to}${data.weighted ? `(${edge.weight})` : ""}`).join(", ")}]`)
      .join("\n");
    const adjacencyMatrixText = `   ${data.vertices.join("  ")}\n` + data.vertices
      .map((from) => `${from}  ${data.vertices.map((to) => weights.get(`${from}\u0000${to}`) ?? "—").join("  ")}`)
      .join("\n");
    return { adjacency, adjacencyListText, adjacencyMatrixText };
  });
}

function trieTopologyKey(nodes: readonly TrieNode[]): string {
  return JSON.stringify(nodes.map((node) => [node.id, node.char, node.terminal, Object.entries(node.children).sort(([a], [b]) => a.localeCompare(b))]));
}

export function getTrieVisualModel(nodes: readonly TrieNode[]): TrieVisualModel {
  const key = trieTopologyKey(nodes);
  return lruGet(trieVisualCache, key, () => {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const words: string[] = [];
    const visited = new Set<string>();
    let nodeCount = 0;
    const build = (id: string, prefix: string): TrieVisualNode | null => {
      const source = byId.get(id);
      if (!source || visited.has(id)) return null;
      visited.add(id);
      nodeCount += 1;
      if (source.terminal) words.push(prefix);
      const children = Object.keys(source.children).sort().flatMap((char) => {
        const childId = source.children[char];
        const child = build(childId, `${prefix}${char}`);
        return child ? [child] : [];
      });
      return { id: source.id, char: source.char, terminal: source.terminal, children };
    };
    const root = byId.get("root") ? build("root", "") : null;
    return { root, words, nodeCount };
  });
}

export function getDisjointSetVisualModel(parents: readonly number[]): DisjointSetVisualModel {
  const key = JSON.stringify(parents);
  return lruGet(disjointSetCache, key, () => {
    const rootByElement = new Array<number>(parents.length);
    const groups = new Map<number, number[]>();
    for (let element = 0; element < parents.length; element += 1) {
      const path: number[] = [];
      let current = element;
      let hops = 0;
      while (current >= 0 && current < parents.length && parents[current] !== current && hops <= parents.length) {
        path.push(current);
        current = parents[current];
        hops += 1;
      }
      const root = current >= 0 && current < parents.length ? current : element;
      for (const member of path) rootByElement[member] = root;
      rootByElement[element] = root;
      const members = groups.get(root) ?? [];
      members.push(element);
      groups.set(root, members);
    }
    return {
      rootByElement,
      groups: [...groups.entries()].map(([root, members]) => ({ root, members })),
    };
  });
}

function segmentTopologyKey(nodes: readonly SegmentNode[], length: number): string {
  return `${length}|${JSON.stringify(nodes.map((node) => [node.id, node.left, node.right]))}`;
}


export function getSegmentNodeMap(nodes: readonly SegmentNode[]): Map<string, SegmentNode> {
  const key = JSON.stringify(nodes.map((node) => [node.id, node.left, node.right, node.sum, node.min, node.max, node.value]));
  return lruGet(segmentNodeMapCache, key, () => new Map(nodes.map((node) => [node.id, node])));
}

export function getSegmentVisualLayout(nodes: readonly SegmentNode[], length: number): SegmentVisualLayout {
  const key = segmentTopologyKey(nodes, length);
  return lruGet(segmentLayoutCache, key, () => {
    const width = Math.max(560, length * 118);
    const byInterval = new Map(nodes.map((node) => [`${node.left}:${node.right}`, node]));
    const root = byInterval.get(`0:${length - 1}`);
    if (!root) return { width, height: 220, points: [], edges: [] };
    const points: VisualPoint[] = [];
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const pending = [{ node: root, level: 0 }];
    while (pending.length) {
      const current = pending.pop()!;
      const node = current.node;
      const center = (node.left + node.right + 1) / 2;
      points.push({
        id: node.id,
        x: (center / Math.max(1, length)) * width,
        y: 36 + current.level * 76,
      });
      if (node.left < node.right) {
        const middle = Math.floor((node.left + node.right) / 2);
        const right = byInterval.get(`${middle + 1}:${node.right}`);
        const left = byInterval.get(`${node.left}:${middle}`);
        if (right) pending.push({ node: right, level: current.level + 1 });
        if (left) pending.push({ node: left, level: current.level + 1 });
      }
    }
    const edges = points.flatMap((point) => {
      const node = nodeById.get(point.id);
      if (!node || node.left === node.right) return [];
      const middle = Math.floor((node.left + node.right) / 2);
      const left = byInterval.get(`${node.left}:${middle}`);
      const right = byInterval.get(`${middle + 1}:${node.right}`);
      return [left, right].filter((child): child is SegmentNode => Boolean(child)).map((child) => ({ from: point.id, to: child.id }));
    });
    const maxY = points.reduce((maximum, point) => Math.max(maximum, point.y), 0);
    return { width, height: Math.max(220, maxY + 48), points, edges };
  });
}

/** Reuses the heap's complete-tree topology while keeping values current. */
export function getHeapTreeNodes(values: readonly number[]): TreeNode[] {
  const key = JSON.stringify(values);
  return lruGet(heapNodeCache, key, () => values.map((value, index) => ({
    id: String(index),
    value,
    left: index * 2 + 1 < values.length ? String(index * 2 + 1) : null,
    right: index * 2 + 2 < values.length ? String(index * 2 + 2) : null,
    parent: index ? String(Math.floor((index - 1) / 2)) : null,
    height: 1,
  })));
}

export function getDataStructureVisualCacheSizes(): Record<string, number> {
  return {
    tree: treeLayoutCache.size,
    graph: graphLayoutCache.size,
    graphRepresentations: graphRepresentationsCache.size,
    trie: trieVisualCache.size,
    disjointSet: disjointSetCache.size,
    segmentTree: segmentLayoutCache.size,
    heap: heapNodeCache.size,
    treeNodeMaps: treeNodeMapCache.size,
    treeBalance: treeBalanceCache.size,
    segmentNodeMaps: segmentNodeMapCache.size,
  };
}

const inspectionCache = new Map<string, string>();

function structureInspectionKey(data: StructureData): string {
  switch (data.kind) {
    case "array":
    case "stack":
    case "queue":
    case "deque":
    case "binary-heap":
      return `${data.kind}|${JSON.stringify(data.values)}|${data.heapMode}`;
    case "linked-list":
      return `${data.kind}|${data.listMode}|${data.head}|${data.tail}|${JSON.stringify(data.links)}`;
    case "circular-queue":
      return `${data.kind}|${data.capacity}|${data.front}|${data.rear}|${data.size}|${JSON.stringify(data.slots)}`;
    case "hash-table":
    case "hash-set":
      return `${data.kind}|${JSON.stringify(data.buckets)}`;
    case "binary-tree":
    case "bst":
    case "avl-tree":
      return `${data.kind}|${JSON.stringify(data.treeNodes)}`;
    case "trie":
      return `${data.kind}|${trieTopologyKey(data.trieNodes)}`;
    case "graph":
      return `${data.kind}|${graphVertexKey(data.vertices)}|${JSON.stringify(data.edges)}|${data.directed}|${data.weighted}`;
    case "disjoint-set":
      return `${data.kind}|${JSON.stringify(data.parents)}|${JSON.stringify(data.ranks)}|${JSON.stringify(data.componentSizes)}`;
    case "segment-tree":
      return `${data.kind}|${JSON.stringify(data.segmentValues)}|${JSON.stringify(data.segmentNodes)}`;
  }
}

/** Inspector text is unchanged across active-highlight-only steps, so cache it separately. */
export function getDataStructureInspection(data: StructureData): string {
  const key = structureInspectionKey(data);
  return lruGet(inspectionCache, key, () => {
    switch (data.kind) {
      case "array":
        return data.values.map((value, index) => `${index}: ${value}`).join("\n") || "(empty)";
      case "linked-list":
        return `HEAD=${data.head ?? "None"}\nTAIL=${data.tail ?? "None"}\n` + (data.links.map((node) => `${node.id}: value=${node.value}, next=${node.next ?? "None"}${data.listMode === "doubly" ? `, prev=${node.prev ?? "None"}` : ""}`).join("\n") || "(empty)");
      case "circular-queue":
        return data.slots.map((value, index) => `[${index}] ${value ?? "None"}`).join("\n");
      case "hash-table":
      case "hash-set":
        return data.buckets.map((bucket, index) => `${index}: ${bucket.map((entry) => data.kind === "hash-table" ? `${entry.key} → ${entry.value}` : entry.key).join(" → ") || "∅"}`).join("\n");
      case "binary-tree":
      case "bst":
      case "avl-tree": {
        const balances = getTreeBalanceFactors(data.treeNodes);
        return data.treeNodes.map((node) => `${node.id}: ${node.value} | L=${node.left ?? "–"} | R=${node.right ?? "–"} | parent=${node.parent ?? "–"} | height=${node.height} | BF=${balances.get(node.id) ?? 0}`).join("\n") || "(empty tree)";
      }
      case "binary-heap":
        return data.values.map((value, index) => `index ${index}: ${value} | parent=${index ? Math.floor((index - 1) / 2) : "root"} | children=${index * 2 + 1 < data.values.length ? index * 2 + 1 : "–"}, ${index * 2 + 2 < data.values.length ? index * 2 + 2 : "–"}`).join("\n");
      case "trie":
        return getTrieVisualModel(data.trieNodes).words.join("\n") || "(no stored words)";
      case "graph":
        return getGraphRepresentations(data).adjacencyListText || "(no vertices)";
      case "disjoint-set": {
        const groups = getDisjointSetVisualModel(data.parents);
        return data.parents.map((parent, index) => `${index}: parent=${parent}, root=${groups.rootByElement[index]}, rank=${data.ranks[index]}, size=${data.componentSizes[index]}`).join("\n");
      }
      case "segment-tree":
        return data.segmentNodes.map((node) => `[${node.left},${node.right}]: sum=${node.sum}, min=${node.min}, max=${node.max}`).join("\n");
      default:
        return "Unsupported structure state.";
    }
  });
}

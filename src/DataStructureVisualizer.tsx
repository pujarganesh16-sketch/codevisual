import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import "./DataStructureVisualizer.css";
import {
  buildOperationTrace, createInitialData, getHashIndex, getPythonCode, getSegmentRoot, getStructureOperations, setGraphDirected,
  OPERATION_LABELS, STRUCTURE_GROUPS, STRUCTURE_INFO,
  type GraphEdge, type OperationArgs, type OperationStats, type StructureData,
  type StructureId, type StructureTrace, type TreeNode,
} from "./dataStructureEngine";
import {
  getDataStructureInspection, getDisjointSetVisualModel, getGraphRepresentations, getGraphVisualLayout,
  getHeapTreeNodes, getSegmentNodeMap, getSegmentVisualLayout, getTreeBalanceFactors, getTreeVisualLayout, getTreeVisualNodeMap,
  getTrieVisualModel, type TrieVisualNode,
} from "./dataStructureVisuals";

type Speed = 1600 | 1000 | 650 | 350 | 150;

const SAMPLE_LABELS: Record<StructureId, string> = {
  array: "Indexed cells", "linked-list": "Connected nodes", stack: "LIFO stack", queue: "FIFO queue",
  "circular-queue": "Ring buffer", deque: "Double-ended queue", "hash-table": "Separate chaining",
  "hash-set": "Unique keys", "binary-tree": "Level-order binary tree", bst: "Binary search tree",
  "avl-tree": "Height-balanced BST", "binary-heap": "Heap order", trie: "Shared prefixes",
  graph: "Vertex network", "disjoint-set": "Disjoint groups", "segment-tree": "Range aggregates",
};
type FlipItem = { value: number; index: number; key: string };

function makeFlipItems(values: readonly number[]): FlipItem[] {
  const occurrences = new Map<number, number>();
  return values.map((value, index) => {
    const occurrence = occurrences.get(value) ?? 0;
    occurrences.set(value, occurrence + 1);
    return { value, index, key: `value:${value}:occurrence:${occurrence}` };
  });
}

/**
 * FLIP movement is measured only when the logical item order changes. The
 * collection is intentionally capped: very large structures keep instant,
 * accurate updates rather than paying an O(n) layout-read/animation cost.
 */
const FlipBox = memo(function FlipBox({ className, layoutKey, children }: {
  className: string;
  layoutKey: string;
  children: React.ReactNode;
}) {
  const host = useRef<HTMLDivElement | null>(null);
  const previous = useRef(new Map<string, { left: number; top: number }>());
  const animations = useRef(new Set<Animation>());
  const hasMeasured = useRef(false);

  useLayoutEffect(() => {
    const element = host.current;
    const activeAnimations = animations.current;
    if (!element) return;

    for (const animation of activeAnimations) animation.cancel();
    activeAnimations.clear();

    const items = Array.from(element.querySelectorAll<HTMLElement>("[data-flip-key]"));
    const next = new Map<string, { left: number; top: number }>();
    const animate = items.length <= 72 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    for (const item of items) {
      const key = item.dataset.flipKey;
      if (!key) continue;
      const rect = item.getBoundingClientRect();
      next.set(key, { left: rect.left, top: rect.top });
      if (!animate) continue;

      const old = previous.current.get(key);
      const dx = old ? old.left - rect.left : 0;
      const dy = old ? old.top - rect.top : 0;
      const isNew = hasMeasured.current && !old;
      if (old && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
        const motion = item.animate(
          [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }],
          { duration: 155, easing: "cubic-bezier(.2,.75,.25,1)" },
        );
        activeAnimations.add(motion);
        motion.onfinish = () => { motion.cancel(); activeAnimations.delete(motion); };
      } else if (isNew) {
        const motion = item.animate(
          [{ opacity: 0.25, transform: "scale(.94)" }, { opacity: 1, transform: "scale(1)" }],
          { duration: 135, easing: "ease-out" },
        );
        activeAnimations.add(motion);
        motion.onfinish = () => { motion.cancel(); activeAnimations.delete(motion); };
      }
    }

    previous.current = next;
    hasMeasured.current = true;

    return () => {
      for (const animation of activeAnimations) animation.cancel();
      activeAnimations.clear();
    };
  }, [layoutKey]);

  return <div ref={host} className={className}>{children}</div>;
});

const TreeDiagram = memo(function TreeDiagram({ nodes, activeSet, label = "Node", showBalance = false, showHeight = true }: { nodes: TreeNode[]; activeSet: ReadonlySet<string>; label?: string; showBalance?: boolean; showHeight?: boolean }) {
  const layout = useMemo(() => getTreeVisualLayout(nodes), [nodes]);
  const byId = useMemo(() => getTreeVisualNodeMap(nodes), [nodes]);
  const balance = useMemo(() => getTreeBalanceFactors(nodes), [nodes]);
  const points = useMemo(() => new Map(layout.points.map((point) => [point.id, point])), [layout]);
  if (!nodes.length) return <div className="ds-empty">The tree is empty. Insert a node to begin.</div>;
  return <div className="ds-diagram-scroll"><svg className="ds-tree-svg" viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-label={`${label} structure with ${nodes.length} nodes`}>
    {layout.edges.map((edge) => {
      const from = points.get(edge.from); const to = points.get(edge.to);
      return from && to ? <line key={`${edge.from}-${edge.to}`} x1={from.x} y1={from.y + 22} x2={to.x} y2={to.y - 22} className={`ds-tree-edge ${activeSet.has(edge.from) && activeSet.has(edge.to) ? "is-active" : ""}`} /> : null;
    })}
    {layout.points.map((point) => {
      const node = byId.get(point.id);
      if (!node) return null;
      return <g key={point.id} transform={`translate(${point.x} ${point.y})`} className={`ds-tree-node ${activeSet.has(point.id) ? "is-active" : ""}`}>
        <circle cx="0" cy="0" r="22" /><text x="0" y="5" textAnchor="middle">{node.value}</text>
        {showHeight && <text x="0" y="37" textAnchor="middle" className="ds-tree-meta">h={node.height}</text>}
        {showBalance && <text x="0" y="-28" textAnchor="middle" className="ds-tree-meta">BF {balance.get(node.id) ?? 0}</text>}
      </g>;
    })}
  </svg></div>;
});

const GraphDiagram = memo(function GraphDiagram({ vertices, edges, directed, weighted, activeSet }: { vertices: string[]; edges: GraphEdge[]; directed: boolean; weighted: boolean; activeSet: ReadonlySet<string> }) {
  const layout = useMemo(() => getGraphVisualLayout(vertices, edges, directed), [vertices, edges, directed]);
  return <div className="ds-diagram-scroll"><svg className="ds-graph-svg" viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-label={`Graph with ${vertices.length} vertices and ${layout.visibleEdgeIndexes.length} displayed edges`}>
    <defs><marker id="ds-arrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#9b8bff" /></marker></defs>
    {layout.visibleEdgeIndexes.map((edgeIndex) => {
      const edge = edges[edgeIndex]; const a = layout.points[edge.from]; const b = layout.points[edge.to];
      if (!a || !b) return null;
      const midX = (a.x + b.x) / 2; const midY = (a.y + b.y) / 2;
      const edgeActive = activeSet.has(edge.from) && activeSet.has(edge.to);
      return <g key={`${edge.from}-${edge.to}-${edgeIndex}`}>
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={`ds-graph-edge ${edgeActive ? "is-active" : ""}`} markerEnd={directed ? "url(#ds-arrow)" : undefined} />
        {weighted && <text x={midX} y={midY - 8} className="ds-graph-weight" textAnchor="middle">{edge.weight}</text>}
      </g>;
    })}
    {vertices.map((vertex) => {
      const point = layout.points[vertex];
      if (!point) return null;
      return <g key={vertex} transform={`translate(${point.x} ${point.y})`} className={`ds-graph-vertex ${activeSet.has(vertex) ? "is-active" : ""}`}><circle cx="0" cy="0" r="24" /><text x="0" y="5" textAnchor="middle">{vertex}</text></g>;
    })}
  </svg></div>;
});

const TrieBranch = memo(function TrieBranch({ node, activeSet }: { node: TrieVisualNode; activeSet: ReadonlySet<string> }) {
  return <div className={`ds-trie-node ${activeSet.has(node.id) ? "is-active" : ""}`} data-node-id={node.id}>
    <div className={`ds-trie-char ${node.terminal ? "is-terminal" : ""}`}>{node.char || "ROOT"}{node.terminal && <small>WORD</small>}</div>
    {node.children.length > 0 && <div className="ds-trie-children">{node.children.map((child) => <TrieBranch key={child.id} node={child} activeSet={activeSet} />)}</div>}
  </div>;
});
const TrieDiagram = memo(function TrieDiagram({ root, activeSet }: { root: TrieVisualNode | null; activeSet: ReadonlySet<string> }) {
  return <div className="ds-trie-view">{root ? <TrieBranch node={root} activeSet={activeSet} /> : <div className="ds-empty">Trie root is missing.</div>}</div>;
});

const SegmentTreeDiagram = memo(function SegmentTreeDiagram({ data, activeSet }: { data: StructureData; activeSet: ReadonlySet<string> }) {
  const layout = useMemo(() => getSegmentVisualLayout(data.segmentNodes, data.segmentValues.length), [data.segmentNodes, data.segmentValues.length]);
  const byId = useMemo(() => getSegmentNodeMap(data.segmentNodes), [data.segmentNodes]);
  const points = useMemo(() => new Map(layout.points.map((point) => [point.id, point])), [layout]);
  if (!data.segmentNodes.length) return <div className="ds-empty">Build the segment tree to create its interval nodes.</div>;
  return <div className="ds-segment-diagram-scroll"><svg className="ds-segment-svg" viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-label="Segment tree showing stored array intervals and aggregates">
    {layout.edges.map((edge) => { const from = points.get(edge.from); const to = points.get(edge.to); return from && to ? <line key={`${edge.from}-${edge.to}`} x1={from.x} y1={from.y + 24} x2={to.x} y2={to.y - 24} className="ds-tree-edge" /> : null; })}
    {layout.points.map((point) => {
      const node = byId.get(point.id); if (!node) return null;
      return <g key={node.id} transform={`translate(${point.x} ${point.y})`} className={`ds-segment-node ${activeSet.has(node.id) ? "is-active" : ""}`}>
        <rect x="-43" y="-23" width="86" height="48" rx="10" />
        <text x="0" y="-5" textAnchor="middle">[{node.left}, {node.right}]</text>
        <text x="0" y="13" textAnchor="middle" className="ds-segment-aggregate">Σ {node.sum}</text>
        <text x="0" y="40" textAnchor="middle" className="ds-tree-meta">min {node.min} · max {node.max}</text>
      </g>;
    })}
  </svg></div>;
});

const StructureVisualization = memo(function StructureVisualization({
  data, activeSet, trieModel, graphRepresentations, disjointModel,
}: {
  data: StructureData;
  activeSet: ReadonlySet<string>;
  trieModel: ReturnType<typeof getTrieVisualModel>;
  graphRepresentations: ReturnType<typeof getGraphRepresentations>;
  disjointModel: ReturnType<typeof getDisjointSetVisualModel>;
}) {
  const isActive = (id: string | number) => activeSet.has(String(id));
  const info = STRUCTURE_INFO[data.kind];
  const heapNodes = useMemo(() => data.kind === "binary-heap" ? getHeapTreeNodes(data.values) : [], [data.kind, data.values]);
  if (data.kind === "array") {
    const items = makeFlipItems(data.values);
    return <FlipBox className="ds-array-view" layoutKey={items.map((item) => item.key).join("|")}>
      {items.map((item) => <div className={`ds-array-cell ${isActive(item.index) ? "is-active" : ""}`} data-flip-key={item.key} key={item.key}><span>{item.index}</span><strong>{item.value}</strong></div>)}
      {!items.length && <div className="ds-empty">Array is empty. Insert a value to begin.</div>}
    </FlipBox>;
  }
  if (data.kind === "linked-list") return <div className="ds-linear-view ds-linked-view"><div className="ds-list-pointers"><span>HEAD → <b>{data.head ?? "None"}</b></span><span>TAIL → <b>{data.tail ?? "None"}</b></span></div><FlipBox className="ds-linked-track" layoutKey={`${data.listMode}|${data.links.map((node) => node.id).join("|")}`}>{data.links.map((node) => <div className="ds-link-item" data-flip-key={node.id} key={node.id}><div className={`ds-value-node ${isActive(node.id) ? "is-active" : ""}`}><strong>{node.value}</strong><small>{node.id}</small></div><div className="ds-pointer-label"><span>next → {node.next ?? "None"}</span>{data.listMode === "doubly" && <span>← prev {node.prev ?? "None"}</span>}</div>{node.id !== data.tail || data.listMode === "circular" ? <span className="ds-arrow" aria-hidden="true">→</span> : null}</div>)}</FlipBox>{data.listMode === "circular" && data.links.length > 0 && <div className="ds-circular-return">↶ TAIL.next = HEAD ({data.head})</div>}{!data.links.length && <div className="ds-empty">The list is empty.</div>}<div className="ds-footnote">{data.listMode === "circular" ? "The tail links back to the head; traversal stops when the head is reached again." : data.listMode === "doubly" ? "Each node stores next and previous references." : "Each node stores a next reference."}</div></div>;
  if (data.kind === "stack") {
    const items = makeFlipItems(data.values);
    const displayItems = [...items].reverse();
    return <FlipBox className="ds-stack-view" layoutKey={displayItems.map((item) => item.key).join("|")}>
      <div className="ds-stack-top-marker">TOP ↓</div>
      {displayItems.map((item) => <div className={`ds-stack-cell ${isActive(item.index) ? "is-active" : ""}`} data-flip-key={item.key} key={item.key}><span>{item.value}</span><small>{item.index === data.values.length - 1 ? "TOP" : `index ${item.index}`}</small></div>)}
      {!items.length && <div className="ds-empty">Stack is empty.</div>}
      <div className="ds-stack-bottom-marker">BOTTOM</div>
    </FlipBox>;
  }
  if (data.kind === "queue" || data.kind === "deque") {
    const items = makeFlipItems(data.values);
    return <FlipBox className={`ds-linear-view ${data.kind === "deque" ? "ds-deque-view" : ""}`} layoutKey={items.map((item) => item.key).join("|")}>
      {data.kind === "deque" && <div className="ds-deque-ends"><b>FRONT ⇄</b><b>⇄ REAR</b></div>}
      {items.map((item) => <div className={`ds-item-cell ${isActive(item.index) ? "is-active" : ""}`} data-flip-key={item.key} key={item.key}><strong>{item.value}</strong><small>{item.index === 0 && item.index === data.values.length - 1 ? "FRONT · REAR" : item.index === 0 ? "FRONT" : item.index === data.values.length - 1 ? "REAR" : `index ${item.index}`}</small></div>)}
      {!items.length && <div className="ds-empty">The structure is empty.</div>}
    </FlipBox>;
  }
  if (data.kind === "circular-queue") {
    const ringRadius = Math.min(124, Math.max(76, data.capacity * 18));
    const ringSize = ringRadius * 2 + 112;
    const center = ringSize / 2;
    return <div className="ds-ring-view"><div className="ds-ring-slots" style={{ width: ringSize, height: ringSize }}><div className="ds-ring-center"><b>RING BUFFER</b><span>size {data.size}/{data.capacity}</span><small>front {data.front} · rear {data.rear}</small></div>{data.slots.map((v, i) => { const angle = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, data.capacity); const x = center + Math.cos(angle) * ringRadius - 34; const y = center + Math.sin(angle) * ringRadius - 32; return <div key={i} className={`ds-ring-slot ${v !== null ? "is-filled" : ""} ${isActive(i) ? "is-active" : ""}`} style={{ left: x, top: y }}><strong>{v ?? "·"}</strong><small>{i}</small>{i === data.front && data.size > 0 && <em>FRONT</em>}{i === data.rear && data.size > 0 && <em>REAR</em>}</div>; })}</div><p>Indexes advance modulo capacity; a dequeued slot becomes available for reuse.</p></div>;
  }
  if (data.kind === "hash-table" || data.kind === "hash-set") {
    const layoutKey = data.buckets.map((bucket, index) => `${index}:${bucket.map((entry) => entry.key).join(",")}`).join("|");
    return <FlipBox className="ds-hash-view" layoutKey={layoutKey}>{data.buckets.map((bucket, i) => <div className={`ds-hash-bucket ${isActive(i) ? "is-active" : ""}`} key={i}><b>{i}</b><div>{bucket.length ? bucket.map((entry) => <span data-flip-key={`hash:${entry.key}`} key={entry.key} className="ds-hash-entry"><strong>{entry.key}</strong>{data.kind === "hash-table" && <small>{entry.value}</small>}</span>) : <small className="ds-muted">empty</small>}</div></div>)}</FlipBox>;
  }
  if (data.kind === "binary-tree" || data.kind === "bst" || data.kind === "avl-tree") return <TreeDiagram nodes={data.treeNodes} activeSet={activeSet} label={info.name} showBalance={data.kind === "avl-tree"} />;
  if (data.kind === "binary-heap") return <div className="ds-heap-view"><TreeDiagram nodes={heapNodes} activeSet={activeSet} label={`${data.heapMode} heap`} showHeight={false} /><FlipBox className="ds-heap-array" layoutKey={data.values.join(",")}>{makeFlipItems(data.values).map((item) => <span data-flip-key={item.key} className={isActive(item.index) ? "is-active" : ""} key={item.key}><small>{item.index}</small><b>{item.value}</b></span>)}</FlipBox></div>;
  if (data.kind === "trie") return <><TrieDiagram root={trieModel.root} activeSet={activeSet} /><p className="ds-trie-word-list">Stored words: {trieModel.words.join(", ") || "none"}</p></>;
  if (data.kind === "graph") return <div className="ds-graph-view"><GraphDiagram vertices={data.vertices} edges={data.edges} directed={data.directed} weighted={data.weighted} activeSet={activeSet} /><div className="ds-graph-legend"><span>{data.directed ? "Directed" : "Undirected"}</span><span>{data.weighted ? "Weighted" : "Unweighted"}</span><span>{data.vertices.length} vertices · {graphRepresentations.adjacencyListText ? (data.directed ? data.edges.length : data.edges.length / 2) : 0} edges</span></div></div>;
  if (data.kind === "disjoint-set") return <div className="ds-dsu-view"><FlipBox className="ds-dsu-groups" layoutKey={disjointModel.groups.map(({ root, members }) => `${root}:${members.join(",")}`).join("|")}>{disjointModel.groups.map(({ root, members }) => <div className="ds-dsu-group" key={root}><span>Representative {root}</span><div>{members.map((member) => <b data-flip-key={`dsu:${member}`} className={isActive(member) ? "is-active" : ""} key={member}>{member}</b>)}</div></div>)}</FlipBox><div className="ds-parent-table">{data.parents.map((parent, i) => <div key={i}><span>{i}</span><b>{parent}</b><small>root {disjointModel.rootByElement[i]} · rank {data.ranks[i]} · size {data.componentSizes[i]}</small></div>)}</div></div>;
  if (data.kind === "segment-tree") return <div className="ds-segment-view"><div className="ds-segment-array">{data.segmentValues.map((v, i) => <span key={i}><small>{i}</small><b>{v}</b></span>)}</div><SegmentTreeDiagram data={data} activeSet={activeSet} /><p>Root aggregate: {getSegmentRoot(data)?.sum ?? 0} · {data.segmentNodes.length} interval nodes</p></div>;
  return <div className="ds-empty">Visualization unavailable.</div>;
});

const StructureLibrary = memo(function StructureLibrary({ kind, onSelect }: { kind: StructureId; onSelect: (next: StructureId) => void }) {
  return <nav className="ds-library" aria-label="Data structures">
    <div className="ds-library-heading"><span className="cv49-kicker">STRUCTURE LIBRARY</span><small>Choose a structure</small></div>
    {STRUCTURE_GROUPS.map((group) => <div className="ds-library-group" key={group.title}><h3>{group.title}</h3>{group.ids.map((id) => <button type="button" key={id} className={kind === id ? "is-active" : ""} onClick={() => onSelect(id)}><span>{STRUCTURE_INFO[id].name}</span><small>{SAMPLE_LABELS[id]}</small></button>)}</div>)}
  </nav>;
});

const PythonCodeLine = memo(function PythonCodeLine({ line, active }: { line: string; active: boolean }) {
  return <li className={active ? "is-current" : ""}><code>{line || " "}</code></li>;
});

const PythonCodePanel = memo(function PythonCodePanel({ lines, codeLine, variables }: { lines: string[]; codeLine?: number; variables?: Record<string, string | number | boolean> }) {
  const variableEntries = variables ? Object.entries(variables) : [];
  return <section className="ds-panel ds-python-panel">
    <div className="ds-panel-heading"><div><span className="cv49-kicker">PYTHON REFERENCE IMPLEMENTATION</span><h2>Code synchronization</h2></div><span className="ds-count">Line {codeLine ?? "—"}</span></div>
    <div className="ds-code-window" role="region" aria-label="Python implementation"><ol>{lines.map((line, index) => <PythonCodeLine key={index} line={line} active={codeLine === index + 1} />)}</ol></div>
    <div className="ds-variable-panel"><strong>Current variables</strong>{variableEntries.length ? <div>{variableEntries.map(([name, value]) => <span key={name}><small>{name}</small><b>{String(value)}</b></span>)}</div> : <p>Run an operation to inspect its current variables.</p>}</div>
  </section>;
});

const LearningPanel = memo(function LearningPanel({ kind }: { kind: StructureId }) {
  const info = STRUCTURE_INFO[kind];
  return <section className="ds-panel ds-learning-panel">
    <div className="ds-panel-heading"><div><span className="cv49-kicker">LEARN THE DESIGN</span><h2>Understand why it works</h2></div></div>
    <div className="ds-learning-grid"><article><h3>Why it exists</h3><p>{info.why}</p></article><article><h3>Correctness idea</h3><p>{info.proof}</p></article><article><h3>Advantages</h3><p>{info.pros}</p></article><article><h3>Limitations</h3><p>{info.cons}</p></article><article><h3>Real-world use</h3><p>{info.uses}</p></article><article><h3>Internal inspection</h3><p>References shown here are logical teaching identifiers, not physical memory addresses. Node links, indexes, buckets, parents, and interval aggregates reflect the current model.</p></article></div>
  </section>;
});

const ComplexityPanel = memo(function ComplexityPanel({ kind }: { kind: StructureId }) {
  return <section className="ds-panel"><span className="cv49-kicker">COMPLEXITY GUIDE</span><h2>Operation costs</h2><div className="ds-complexity-list">{Object.entries(STRUCTURE_INFO[kind].complexity).map(([name, value]) => <div key={name}><span>{name.replaceAll("-", " ")}</span><b>{value}</b></div>)}</div><p className="ds-hint">Big-O values describe the stated implementation and assumptions. They are not measured timings.</p></section>;
});

function argsDefaults(kind: StructureId): OperationArgs {
  if (kind === "graph") return { value: "A", secondary: "B", tertiary: "2" };
  if (kind === "hash-table") return { value: "maple", secondary: "42" };
  if (kind === "hash-set" || kind === "trie") return { value: kind === "trie" ? "code" : "maple", secondary: "" };
  if (kind === "segment-tree") return { value: "1", secondary: "2", tertiary: "9" };
  if (kind === "disjoint-set") return { value: "0", secondary: "1" };
  return { value: "40", secondary: "1", tertiary: "" };
}
function argsForOperation(kind: StructureId, operation: string, source?: StructureData): OperationArgs {
  if (kind === "segment-tree") {
    if (operation === "build") return { value: source?.segmentValues.join(", ") ?? "2, 4, 6, 8", secondary: "", tertiary: "" };
    if (operation === "point-update") return { value: "1", secondary: "9", tertiary: "" };
    return { value: "1", secondary: String(Math.min(2, Math.max(0, (source?.segmentValues.length ?? 4) - 1))), tertiary: "" };
  }
  if (kind === "binary-heap" && operation === "heapify") return { value: "9, 4, 7, 1, 0, 3", secondary: "", tertiary: "" };
  if (kind === "hash-table" && operation === "resize") return { value: "", secondary: "11", tertiary: "" };
  if (kind === "hash-set" && operation === "clear") return { value: "", secondary: "", tertiary: "" };
  if (kind === "trie" && operation === "list-words") return { value: "", secondary: "", tertiary: "" };
  if (kind === "graph" && operation === "inspect") return { value: "", secondary: "", tertiary: "" };
  if (kind === "binary-heap") return { value: "40", secondary: "1", tertiary: "" };
  return argsDefaults(kind);
}

function inputLabels(kind: StructureId, operation: string): [string, string, string] {
  if (kind === "array") return operation === "insert" ? ["Value", "Insert index (optional)", ""] : operation === "update" ? ["Index", "New value", ""] : [operation === "access" || operation === "delete" ? "Index" : "Value / target", "", ""];
  if (kind === "linked-list") return operation === "insert-position" ? ["Value", "Position", ""] : operation === "delete-position" ? ["Position", "", ""] : ["Value", "", ""];
  if (kind === "hash-table") return operation === "resize" ? ["", "New bucket count", ""] : ["Key", "Value", ""];
  if (kind === "hash-set" || kind === "trie") return operation === "clear" || operation === "list-words" ? ["", "", ""] : [kind === "trie" ? "Word / prefix" : "Key", "", ""];
  if (kind === "graph") return operation === "inspect" ? ["", "", ""] : ["Vertex / source", "Destination", operation === "add-edge" ? "Weight" : ""];
  if (kind === "disjoint-set") return ["Element A", "Element B", ""];
  if (kind === "binary-heap" && operation === "heapify") return ["Values (comma-separated, max 80)", "", ""];
  if (kind === "segment-tree") return operation === "point-update" ? ["Index", "New value", ""] : operation === "build" ? ["Values (comma-separated, max 64)", "", ""] : ["Range left", "Range right", ""];
  return ["Value / element", "Secondary value (if needed)", ""];
}

export default function DataStructureVisualizer() {
  const [kind, setKind] = useState<StructureId>("array");
  const [baseData, setBaseData] = useState<StructureData>(() => createInitialData("array"));
  const [operation, setOperation] = useState("insert");
  const [args, setArgs] = useState<OperationArgs>(() => argsDefaults("array"));
  const [trace, setTrace] = useState<StructureTrace | null>(null);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(650);
  const [error, setError] = useState("");
  const [variant, setVariant] = useState("singly");
  const currentFrame = trace?.frames[cursor];
  const data = currentFrame?.data ?? baseData;
  const activeSet = useMemo(() => new Set(data.active), [data.active]);
  const trieModel = useMemo(() => getTrieVisualModel(data.trieNodes), [data.trieNodes]);
  const graphVertices = data.vertices;
  const graphEdges = data.edges;
  const graphDirected = data.directed;
  const graphWeighted = data.weighted;
  const graphRepresentations = useMemo(
    () => getGraphRepresentations({ vertices: graphVertices, edges: graphEdges, directed: graphDirected, weighted: graphWeighted }),
    [graphVertices, graphEdges, graphDirected, graphWeighted],
  );
  const disjointModel = useMemo(() => getDisjointSetVisualModel(data.parents), [data.parents]);
  const operations = getStructureOperations(kind);
  const labels = inputLabels(kind, operation);
  const pythonLines = useMemo(() => {
    const lines = getPythonCode(kind);
    if (kind === "linked-list") lines[7] = lines[7].replace('mode="singly"', `mode="${variant}"`);
    if (kind === "binary-heap") lines[1] = lines[1].replace("maximum=False", `maximum=${variant === "max" ? "True" : "False"}`);
    if (kind === "graph") lines[1] = lines[1].replace("directed=False", `directed=${data.directed ? "True" : "False"}`);
    return lines;
  }, [kind, variant, data.directed]);
  const currentStats = currentFrame?.stats ?? { comparisons: 0, traversals: 0, pointerUpdates: 0, swaps: 0, collisions: 0, rotations: 0, nodesUpdated: 0, recursiveCalls: 0, assignments: 0 };
  const completed = Boolean(trace && cursor === trace.frames.length - 1);
  const progress = trace && trace.frames.length > 1 ? (cursor / (trace.frames.length - 1)) * 100 : 0;
  const activeHistory = trace ? trace.frames.slice(1, cursor + 1).slice(-5).reverse() : [];
  const inspection = useMemo(() => getDataStructureInspection(data), [data]);

  useEffect(() => {
    if (!playing || !trace || cursor >= trace.frames.length - 1) return;
    const lastFrame = trace.frames.length - 1;
    const timer = window.setTimeout(() => {
      const nextPosition = Math.min(cursor + 1, lastFrame);
      setCursor(nextPosition);
      if (nextPosition === lastFrame) setPlaying(false);
    }, speed);
    return () => window.clearTimeout(timer);
  }, [playing, trace, cursor, speed]);

  const chooseStructure = useCallback((next: StructureId): void => {
    setPlaying(false); setKind(next); const initial = createInitialData(next); setBaseData(initial); setTrace(null); setCursor(0); setOperation(getStructureOperations(next)[0]); setArgs(argsForOperation(next, getStructureOperations(next)[0], initial)); setError(""); setVariant(next === "linked-list" ? "singly" : next === "binary-heap" ? "min" : "singly");
  }, []);
  function currentDataSnapshot(): StructureData {
    return trace?.frames[cursor]?.data ?? baseData;
  }
  function execute(): void {
    setPlaying(false); setError("");
    const source = currentDataSnapshot();
    const prepared = { ...source, listMode: kind === "linked-list" ? variant as StructureData["listMode"] : source.listMode, heapMode: kind === "binary-heap" ? variant as StructureData["heapMode"] : source.heapMode };
    try { const next = buildOperationTrace(kind, prepared, operation, { ...args, variant }); setTrace(next); setCursor(0); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Operation could not be completed."); }
  }
  function resetOperation(): void { setPlaying(false); setCursor(0); setError(""); }
  function resetStructure(): void { setPlaying(false); const initial = createInitialData(kind, { listMode: variant === "doubly" || variant === "circular" ? variant : "singly", heapMode: variant === "max" ? "max" : "min" }); setBaseData(initial); setTrace(null); setCursor(0); setArgs(argsForOperation(kind, operation, initial)); setError(""); }
  function changeVariant(value: string): void { setPlaying(false); setVariant(value); const next = createInitialData(kind, { listMode: value === "doubly" || value === "circular" ? value : "singly", heapMode: value === "max" ? "max" : "min" }); setBaseData(next); setTrace(null); setCursor(0); }
  function changeOperation(nextOperation: string): void {
    const current = currentDataSnapshot();
    setPlaying(false); setBaseData(current); setTrace(null); setCursor(0); setOperation(nextOperation); setArgs(argsForOperation(kind, nextOperation, current)); setError("");
  }
  function nextStep(): void { setPlaying(false); setCursor(position => Math.min(position + 1, (trace?.frames.length ?? 1) - 1)); }
  function previousStep(): void { setPlaying(false); setCursor(position => Math.max(0, position - 1)); }
  function setArg(field: keyof OperationArgs, value: string): void {
    if (playing) setPlaying(false);
    if (trace) { setBaseData(currentDataSnapshot()); setTrace(null); setCursor(0); }
    setArgs(old => ({ ...old, [field]: value }));
  }

  return <section className="cv49-page ds-page">
    <header className="cv49-heading ds-heading"><div><span className="cv49-kicker">INTERACTIVE COMPUTER SCIENCE LAB</span><h1>Data Structures Explorer</h1><p>Build, inspect, and experiment with 16 essential data structures — with synchronized Python references.</p></div><span className="cv49-live">● 16 STRUCTURES</span></header>
    <div className="ds-workspace">
      <StructureLibrary kind={kind} onSelect={chooseStructure} />
      <main className="ds-main">
        <section className="ds-panel ds-visual-panel">
          <div className="ds-panel-heading"><div><span className="cv49-kicker">LIVE STRUCTURE VIEW</span><h2>{STRUCTURE_INFO[kind].name}</h2><p>{STRUCTURE_INFO[kind].short} · {STRUCTURE_INFO[kind].purpose}</p></div><span className="ds-count">{kind === "graph" ? `${data.vertices.length} vertices` : kind === "trie" ? `${trieModel.words.length} words` : kind === "disjoint-set" ? `${data.parents.length} elements` : kind === "segment-tree" ? `${data.segmentValues.length} values` : kind === "hash-table" || kind === "hash-set" ? `${data.buckets.reduce((sum, b) => sum + b.length, 0)} entries` : kind === "binary-tree" || kind === "bst" || kind === "avl-tree" ? `${data.treeNodes.length} nodes` : kind === "circular-queue" ? `${data.size}/${data.capacity} items` : `${data.values.length || data.links.length} items`}</span></div>
          <p className="ds-structure-description">{STRUCTURE_INFO[kind].working}</p>
          {kind === "linked-list" && <div className="ds-variant-row"><label>List type<select value={variant} onChange={e => changeVariant(e.target.value)}><option value="singly">Singly linked</option><option value="doubly">Doubly linked</option><option value="circular">Circular singly linked</option></select></label></div>}
          {kind === "binary-heap" && <div className="ds-variant-row"><label>Heap ordering<select value={variant} onChange={e => changeVariant(e.target.value)}><option value="min">Min heap</option><option value="max">Max heap</option></select></label></div>}
          {kind === "graph" && <div className="ds-variant-row ds-graph-options"><label><input type="checkbox" checked={data.directed} onChange={e => { setPlaying(false); const next = setGraphDirected(currentDataSnapshot(), e.target.checked); setBaseData(next); setTrace(null); setCursor(0); }} /> Directed</label><label><input type="checkbox" checked={data.weighted} onChange={e => { setPlaying(false); const next = { ...currentDataSnapshot(), weighted: e.target.checked }; setBaseData(next); setTrace(null); setCursor(0); }} /> Weighted</label></div>}
          <StructureVisualization data={data} activeSet={activeSet} trieModel={trieModel} graphRepresentations={graphRepresentations} disjointModel={disjointModel} />
          {kind === "graph" && <div className="ds-representation-row"><div><strong>Adjacency list</strong><pre>{graphRepresentations.adjacencyListText || "(no vertices)"}</pre></div><div><strong>Adjacency matrix</strong><pre>{graphRepresentations.adjacencyMatrixText || "(no vertices)"}</pre></div></div>}
          <div className="ds-current-operation"><span className="cv49-kicker">CURRENT OPERATION</span><strong>{currentFrame?.label ?? "Ready"}</strong><p>{currentFrame?.explanation ?? "Choose an operation below. The visualizer will record each meaningful internal change."}</p>{data.result && <small>{data.result}</small>}</div>
          <div className="ds-progress-track"><div style={{ width: `${progress}%` }} /></div>
          <div className="ds-playback-row"><button type="button" onClick={() => setPlaying(true)} disabled={!trace || completed || playing}>▶ Play</button><button type="button" onClick={() => setPlaying(false)} disabled={!playing}>Ⅱ Pause</button><button type="button" onClick={previousStep} disabled={!trace || cursor === 0}>← Previous</button><button type="button" onClick={nextStep} disabled={!trace || completed}>Next →</button><button type="button" onClick={resetOperation} disabled={!trace || cursor === 0}>↺ Reset</button><label>Speed<select value={speed} onChange={e => setSpeed(Number(e.target.value) as Speed)}><option value={1600}>0.5×</option><option value={1000}>0.8×</option><option value={650}>1×</option><option value={350}>1.8×</option><option value={150}>3×</option></select></label><span>Step {trace ? cursor + 1 : 0} / {trace?.frames.length ?? 0}</span></div>
        </section>

        <section className="ds-panel ds-operation-panel">
          <div className="ds-panel-heading"><div><span className="cv49-kicker">INTERACTIVE OPERATIONS</span><h2>Perform an operation</h2></div><button className="ds-quiet-button" type="button" onClick={resetStructure}>Restore sample</button></div>
          <div className="ds-operation-fields"><label>Operation<select value={operation} onChange={e => changeOperation(e.target.value)} >{operations.map(op => <option value={op} key={op}>{OPERATION_LABELS[op] ?? op}</option>)}</select></label>
            {labels.map((lab, i) => lab ? <label key={`${lab}-${i}`}>{lab}<input value={i === 0 ? args.value ?? "" : i === 1 ? args.secondary ?? "" : args.tertiary ?? ""} onChange={e => setArg(i === 0 ? "value" : i === 1 ? "secondary" : "tertiary", e.target.value)} onKeyDown={e => { if (e.key === "Enter") execute(); }} /></label> : null)}
          </div>
          {kind === "segment-tree" && <p className="ds-hint">Sample array: [{data.segmentValues.join(", ")}]. Indexes are zero-based and ranges include both endpoints.</p>}
          {kind === "disjoint-set" && <p className="ds-hint">Elements are zero-based. Find applies path compression; Union uses rank and updates component sizes.</p>}
          {(kind === "hash-table" || kind === "hash-set") && <p className="ds-hint">String keys use h(key) = Σ((position + 1) × character code) mod bucket count. {args.value?.trim() ? `Current key “${args.value.trim()}” maps to bucket ${getHashIndex(args.value.trim(), data.buckets.length)} of ${data.buckets.length}.` : "Enter a key to inspect its bucket index."} Collisions are stored in a chain; resizing recomputes every bucket index.</p>}
          {kind === "binary-tree" && <p className="ds-hint">Construction rule: insert in level order, filling each level from left to right.</p>}
          {error && <p className="ds-error" role="alert">{error}</p>}
          <div className="ds-operation-actions"><button type="button" className="cv49-primary" onClick={execute}>Run operation</button><button type="button" onClick={() => { setPlaying(false); resetStructure(); }}>Reset structure</button></div>
          <div className="ds-stats-grid">{(Object.entries(currentStats) as [keyof OperationStats, number][]).filter(([key]) => ["comparisons", "traversals", "pointerUpdates", "swaps", "collisions", "rotations", "nodesUpdated", "recursiveCalls"].includes(key)).map(([key, count]) => <div key={key}><strong>{count}</strong><span>{({ comparisons: "Comparisons", traversals: "Traversals", pointerUpdates: "Pointer updates", swaps: "Swaps", collisions: "Collisions", rotations: "Rotations", nodesUpdated: "Nodes updated", recursiveCalls: "Recursive calls", assignments: "Assignments" } as Record<keyof OperationStats, string>)[key]}</span></div>)}</div>
        </section>

        <PythonCodePanel lines={pythonLines} codeLine={currentFrame?.codeLine} variables={currentFrame?.variables} />
        <LearningPanel kind={kind} />
      </main>
      <aside className="ds-inspector">
        <ComplexityPanel kind={kind} />
        <section className="ds-panel"><span className="cv49-kicker">INTERNAL STATE</span><h2>Memory inspector</h2><pre className="ds-inspection">{inspection}</pre><p className="ds-hint">IDs and references are illustrative logical handles.</p></section>
        <section className="ds-panel"><span className="cv49-kicker">OPERATION HISTORY</span><h2>Recent steps</h2><div className="ds-history">{activeHistory.length ? activeHistory.map((frame, i) => <div key={`${cursor}-${i}`}><b>{frame.label}</b><p>{frame.explanation}</p></div>) : <p>No operation has run yet.</p>}</div></section>
        <section className="ds-panel ds-concept-card"><span className="cv49-kicker">QUICK CONCEPT</span><p>{STRUCTURE_INFO[kind].purpose}</p><p>{STRUCTURE_INFO[kind].working}</p></section>
      </aside>
    </div>
  </section>;
}

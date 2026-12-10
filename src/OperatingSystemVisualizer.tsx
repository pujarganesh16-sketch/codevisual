import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./OperatingSystemVisualizer.css";
import {
  buildOSSimulation, compareSchedulingPolicies, getDefaultOSConfig, getSchedulingGanttSegment, getSchedulingGanttSegmentCount, OS_LESSONS, OS_MODULES,
  type CPUState, type DeadlockState, type DiskState, type FileSystemState,
  type IPCState, type MemoryState, type OSFrame, type OSModuleId, type OSState,
  type OSTrace, type ProcessState, type SchedulingComparison, type SyscallState, type ThreadState, type VMState
} from "./osSimulatorEngine";

const speedOptions = [150, 300, 500, 700, 950, 1250, 1600, 1900];

type StageProps = { state: OSState; frame: OSFrame; totalDuration: number };

function Metric({ label, value, accent = "" }: { label: string; value: string | number; accent?: string }) {
  return <div className={`osv-metric ${accent}`}><span>{label}</span><strong>{value}</strong></div>;
}

function ProcessStage({ state }: { state: ProcessState }) {
  const groups = ["New", "Ready", "Running", "Waiting", "Terminated"] as const;
  return <div className="osv-stage-stack">
    <div className="osv-process-flow" aria-label="Process state transition model">
      <div className="osv-flow-main">
        {(["New", "Ready", "Running", "Terminated"] as const).map((status, index) => <div className={`osv-flow-state state-${status.toLowerCase()}`} key={status}>
          <span>{status}</span>{index < 3 && <b aria-hidden="true">→</b>}
        </div>)}
      </div>
      <div className="osv-flow-branches"><span><b>Running</b> ⇄ <b>Ready</b><small>Preemption / rescheduling</small></span><span><b>Running</b> → <b>Waiting</b> → <b>Ready</b><small>I/O request and completion</small></span></div>
    </div>
    {state.transition && <div className="osv-transition-note"><b>{state.transition.pid}</b><span>{state.transition.from}</span><i aria-hidden="true">→</i><span>{state.transition.to}</span><small>Most recent state transition in this snapshot</small></div>}
    <div className="osv-state-lanes">
      {groups.map(status => {
        const items = state.processes.filter(process => process.state === status);
        return <section className={`osv-state-lane state-${status.toLowerCase()}`} key={status}>
          <div className="osv-lane-title"><span>{status}</span><b>{items.length}</b></div>
          <div className="osv-lane-items">
            {items.length ? items.map(process => <span className={`osv-process-chip ${state.current === process.pid ? "is-current" : ""}`} key={process.pid}>{process.pid}</span>) : <small>Empty</small>}
          </div>
        </section>;
      })}
    </div>
    <div className="osv-two-grid">
      <section className="osv-subpanel"><h4>Ready queue</h4><div className="osv-queue-row">{state.readyQueue.map((pid, index) => <span key={`${pid}-${index}`} className="osv-queue-token">{pid}</span>)}{!state.readyQueue.length && <small>Queue is empty</small>}</div></section>
      <section className="osv-subpanel"><h4>Waiting queue</h4><div className="osv-queue-row">{state.waitingQueue.map(item => <span key={item.pid} className="osv-queue-token">{item.pid} · until {item.until}</span>)}{!state.waitingQueue.length && <small>No blocked processes</small>}</div></section>
    </div>
    <div className="osv-table-wrap"><table className="osv-table"><thead><tr><th>PCB</th><th>State</th><th>PC</th><th>AX / BX</th><th>Remaining</th><th>Priority</th><th>Memory model</th></tr></thead><tbody>
      {state.processes.map(process => <tr key={process.pid} className={process.pid === state.current ? "is-active" : ""}>
        <td><b>{process.pid}</b></td><td><span className={`osv-status-pill state-${process.state.toLowerCase()}`}>{process.state}</span></td>
        <td>{process.programCounter}</td><td>{process.registers.AX} / {process.registers.BX}</td><td>{process.remaining}</td><td>{process.priority}</td><td>{process.memory.virtualBytes} B</td>
      </tr>)}
    </tbody></table></div>
    <p className="osv-note">Register values and memory labels are simulated PCB fields, not physical CPU registers or host memory addresses.</p>
  </div>;
}

function SchedulingGantt({ state, totalDuration }: { state: CPUState; totalDuration: number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderRef = useRef<{ width: number; duration: number; count: number } | null>(null);
  const [width, setWidth] = useState(0);
  const [showIntervals, setShowIntervals] = useState(false);
  const [visibleIntervals, setVisibleIntervals] = useState(100);
  const segmentCount = getSchedulingGanttSegmentCount(state);
  const duration = Math.max(1, totalDuration);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(entries => {
        const nextWidth = Math.max(0, Math.floor(entries[0]?.contentRect.width ?? 0));
        setWidth(current => current === nextWidth ? current : nextWidth);
      });
      observer.observe(host);
      return () => observer.disconnect();
    }
    const measure = () => setWidth(current => current === host.clientWidth ? current : host.clientWidth);
    const firstFrame = window.requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.removeEventListener("resize", measure);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0) return;
    const height = 68;
    const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    const backingWidth = Math.max(1, Math.round(width * pixelRatio));
    const backingHeight = Math.round(height * pixelRatio);
    const resized = canvas.width !== backingWidth || canvas.height !== backingHeight;
    if (resized) {
      canvas.width = backingWidth;
      canvas.height = backingHeight;
    }
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const palette = ["#65dce6", "#b6a4fb", "#69d5af", "#fbbf63", "#fb91a4", "#83b8f4", "#d5a6ef"];
    const drawSegment = (index: number, active: boolean) => {
      const segment = getSchedulingGanttSegment(state, index);
      if (!segment) return;
      const x = segment.start / duration * width;
      const right = segment.end / duration * width;
      const segmentWidth = Math.max(0.5, right - x);
      context.clearRect(Math.max(0, x - 1), 0, segmentWidth + 2, height);
      context.fillStyle = "#0a1222";
      context.fillRect(Math.max(0, x - 1), 0, segmentWidth + 2, height);
      if (segment.kind === "idle") {
        context.fillStyle = "#26354d";
      } else {
        let hash = 0;
        for (const character of segment.pid ?? "") hash = (hash * 31 + character.charCodeAt(0)) | 0;
        context.fillStyle = palette[Math.abs(hash) % palette.length]!;
      }
      context.fillRect(x, 0, segmentWidth, height);
      if (segmentWidth >= 34) {
        context.save();
        context.beginPath();
        context.rect(x, 0, segmentWidth, height);
        context.clip();
        context.fillStyle = segment.kind === "idle" ? "#b5c4d8" : "#071a27";
        context.font = "700 10px ui-sans-serif, system-ui, sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(segment.pid ?? "IDLE", x + segmentWidth / 2, height / 2);
        context.restore();
      }
      if (active && segment.pid !== null && segment.pid === state.current) {
        context.strokeStyle = "#e6fbff";
        context.lineWidth = 2;
        context.strokeRect(x + 1, 1, Math.max(0, segmentWidth - 2), height - 2);
      }
    };

    const previous = renderRef.current;
    const fullRedraw = resized || !previous || previous.width !== width || previous.duration !== duration || segmentCount < previous.count;
    if (fullRedraw) {
      context.fillStyle = "#0a1222";
      context.fillRect(0, 0, width, height);
      for (let index = 0; index < segmentCount; index += 1) drawSegment(index, index === segmentCount - 1);
    } else if (segmentCount > 0) {
      // The Gantt trace is append-only; only its tail can grow or change active emphasis.
      if (previous.count > 0) drawSegment(previous.count - 1, false);
      if (segmentCount > previous.count) {
        for (let index = previous.count; index < segmentCount; index += 1) drawSegment(index, index === segmentCount - 1);
      } else {
        drawSegment(segmentCount - 1, true);
      }
    }
    renderRef.current = { width, duration, count: segmentCount };
  }, [state, segmentCount, width, duration]);

  const visibleCount = Math.min(segmentCount, visibleIntervals);
  return <div className="osv-gantt-stack">
    <div className="osv-gantt-canvas-wrap" ref={hostRef}>
      <canvas ref={canvasRef} className="osv-gantt-canvas" role="img" aria-label={`CPU Gantt chart with ${segmentCount} execution and idle intervals through simulation time ${state.time}. Current process: ${state.current ?? "none"}.`} title={`${segmentCount} CPU intervals · time ${state.time}`} />
    </div>
    <div className="osv-gantt-axis"><span>0</span><span>Simulation time</span><span>{state.time} / {totalDuration}</span></div>
    <details className="osv-gantt-details" onToggle={event => setShowIntervals(event.currentTarget.open)}>
      <summary>Inspect exact Gantt intervals ({segmentCount})</summary>
      {showIntervals && <div className="osv-gantt-intervals"><table className="osv-table"><thead><tr><th>#</th><th>Process</th><th>Start</th><th>End</th><th>Duration</th></tr></thead><tbody>
        {Array.from({ length: visibleCount }, (_, index) => getSchedulingGanttSegment(state, index)).map((segment, index) => segment && <tr key={`${segment.start}-${index}`}><td>{index + 1}</td><td>{segment.pid ?? "IDLE"}</td><td>{segment.start}</td><td>{segment.end}</td><td>{segment.end - segment.start}</td></tr>)}
      </tbody></table>{visibleCount < segmentCount && <button type="button" className="osv-button is-secondary" onClick={() => setVisibleIntervals(count => Math.min(segmentCount, count + 100))}>Show next 100 intervals</button>}</div>}
    </details>
  </div>;
}

function SchedulingStage({ state, totalDuration }: { state: CPUState; totalDuration: number }) {
  const total = Math.max(1, state.time);
  const completed = state.processes.filter(process => process.completion !== undefined);
  const average = (key: "waiting" | "turnaround" | "response") => completed.length
    ? completed.reduce((sum, process) => sum + (process[key] ?? 0), 0) / completed.length
    : 0;
  return <div className="osv-stage-stack">
    <SchedulingGantt state={state} totalDuration={totalDuration} />
    <div className="osv-stat-grid">
      <Metric label="Algorithm" value={state.algorithm} />
      <Metric label="CPU busy" value={`${state.busyTime}/${total}`} />
      <Metric label="Utilization" value={`${(state.busyTime / total * 100).toFixed(1)}%`} accent="is-cyan" />
      <Metric label="Context switches" value={state.contextSwitches} />
      <Metric label="Throughput" value={`${(completed.length / total).toFixed(3)} / tick`} />
      <Metric label="Avg waiting" value={average("waiting").toFixed(2)} />
      <Metric label="Avg turnaround" value={average("turnaround").toFixed(2)} />
      <Metric label="Avg response" value={average("response").toFixed(2)} />
    </div>
    <div className="osv-table-wrap"><table className="osv-table"><thead><tr><th>Process</th><th>Arrival</th><th>Burst</th><th>Completion</th><th>Turnaround</th><th>Waiting</th><th>Response</th></tr></thead><tbody>
      {state.processes.map(process => <tr key={process.pid} className={process.pid === state.current ? "is-active" : ""}>
        <td><b>{process.pid}</b></td><td>{process.arrival}</td><td>{process.burst}</td><td>{process.completion ?? "—"}</td><td>{process.turnaround ?? "—"}</td><td>{process.waiting ?? "—"}</td><td>{process.response ?? "—"}</td>
      </tr>)}
    </tbody></table></div>
    <p className="osv-note">Turnaround = completion − arrival. Waiting = turnaround − burst. Response = first start − arrival. Context switches count changes between distinct running processes; no time overhead is added.</p>
  </div>;
}

function MemoryStage({ state }: { state: MemoryState }) {
  const allocated = state.blocks.filter(block => block.status === "allocated").reduce((sum, block) => sum + block.size, 0);
  const free = state.blocks.filter(block => block.status === "free").reduce((sum, block) => sum + block.size, 0);
  const largest = Math.max(0, ...state.blocks.filter(block => block.status === "free").map(block => block.size));
  return <div className="osv-stage-stack">
    <div className="osv-memory-map">
      {state.blocks.map((block, index) => <div key={`${block.start}-${index}`} className={`osv-memory-block is-${block.status}`} style={{ flexGrow: block.size, flexBasis: 0, minWidth: 14 }}>
        <strong>{block.pid ?? (block.status === "free" ? "FREE" : "RESERVED")}</strong><span>{block.size} units</span><small>@ {block.start}</small>
        {block.internalFragmentation ? <em>{block.internalFragmentation} wasted</em> : null}
      </div>)}
    </div>
    <div className="osv-stat-grid">
      <Metric label="Total" value={state.total} />
      <Metric label="Allocated" value={allocated} />
      <Metric label="Free" value={free} accent="is-cyan" />
      <Metric label="Largest hole" value={largest} />
      <Metric label="Free regions" value={state.blocks.filter(b => b.status === "free").length} />
      <Metric label="Internal waste" value={state.blocks.reduce((s, b) => s + (b.internalFragmentation ?? 0), 0)} />
      <Metric label="External fragmentation" value={state.partitionMode === "variable" ? free - largest : "N/A"} />
    </div>
    <p className="osv-note">{state.strategy} · {state.partitionMode} partitions. Variable partitions are coalesced on release and report external fragmentation (free space outside the largest hole). Fixed partitions can have internal waste; external fragmentation is not reported for this fixed-partition model.</p>
  </div>;
}

function VirtualMemoryStage({ state }: { state: VMState }) {
  const total = Math.max(1, state.references.length);
  return <div className="osv-stage-stack">
    <div className="osv-reference-strip"><b>References</b>{state.references.map((page, index) => <span key={`${page}-${index}`} className={index === state.referenceIndex ? "is-current" : index < state.referenceIndex ? "is-done" : ""}>{page}</span>)}</div>
    <div className="osv-frame-grid">
      {state.frames.map(frame => <div className={`osv-frame ${frame.page === state.currentReference ? "is-current" : ""}`} key={frame.frame}><small>Frame {frame.frame}</small><strong>{frame.page ?? "Empty"}</strong><span>{frame.page === null ? "Free" : `Page ${frame.page}`}</span></div>)}
    </div>
    <div className="osv-table-wrap"><table className="osv-table"><thead><tr><th>Virtual page</th><th>Frame</th><th>Present</th></tr></thead><tbody>{state.pageTable.map(entry => <tr key={entry.page}><td>{entry.page}</td><td>{entry.frame}</td><td>{entry.present ? "Yes" : "No"}</td></tr>)}</tbody></table></div>
    {state.tlbEnabled && <div className="osv-subpanel"><h4>Translation Lookaside Buffer</h4><div className="osv-chip-row">{state.tlb.map(entry => <span key={entry.page} className="osv-queue-token">VPN {entry.page} → frame {entry.frame}</span>)}{!state.tlb.length && <small>TLB empty</small>}</div></div>}
    <div className="osv-stat-grid">
      <Metric label="Hits" value={state.hits} accent="is-green" />
      <Metric label="Faults" value={state.faults} accent="is-red" />
      <Metric label="Fault rate" value={`${(state.faults / total * 100).toFixed(1)}%`} />
      <Metric label="Replacements" value={state.replacements} />
      {state.tlbEnabled && <Metric label="TLB hits / misses" value={`${state.tlbHits} / ${state.tlbMisses}`} />}
    </div>
    <p className="osv-note">A TLB miss triggers a page-table lookup; it does not necessarily mean the virtual page is absent from RAM.</p>
  </div>;
}

function ThreadsStage({ state }: { state: ThreadState }) {
  const producerConsumer = state.mode === "producer-consumer";
  return <div className="osv-stage-stack">
    <div className="osv-thread-lanes">{state.threads.map(thread => <div className={`osv-thread-lane ${state.currentThread === thread.id ? "is-current" : ""}`} key={thread.id}>
      <div><strong>{thread.id}</strong><span>{thread.state}</span></div>
      <div className="osv-thread-steps">{thread.operations.map((operation, index) => <span key={`${operation}-${index}`} className="is-done">{operation}</span>)}{!thread.operations.length && <small>Waiting to run</small>}</div>
      <small>PC {thread.pc}</small>
    </div>)}</div>
    {producerConsumer ? <div className="osv-two-grid">
      <section className="osv-subpanel"><h4>Bounded FIFO buffer</h4><strong className="osv-big-value">{state.buffer.length} / {state.bufferCapacity}</strong><div className="osv-chip-row">{state.buffer.map((item, index) => <span className="osv-queue-token" key={`${item}-${index}`}>{item}</span>)}{!state.buffer.length && <span className="osv-empty">Buffer empty</span>}</div><p>Produced {state.produced} · Consumed {state.consumed}</p></section>
      <section className="osv-subpanel"><h4>Semaphore counts</h4><p>Free slots: <b>{state.semaphore}</b></p><p>Items available: <b>{state.itemsAvailable}</b></p><p className="osv-note">Producer waits when free slots reach zero. Consumer waits when items available reaches zero.</p></section>
    </div> : <div className="osv-two-grid">
      <section className="osv-subpanel"><h4>Shared counter</h4><strong className="osv-big-value">{state.sharedCounter}</strong><p>Expected total: {state.expectedCounter}</p><span className={`osv-status-pill ${state.raceDetected ? "state-waiting" : "state-ready"}`}>{state.raceDetected ? "Lost update detected" : "No lost update detected"}</span></section>
      <section className="osv-subpanel"><h4>Synchronization</h4><p>Lock owner: <b>{state.lockOwner ?? "none"}</b></p>{state.mode === "semaphore" && <p>Available permits: <b>{state.semaphore}</b></p>}<p>Blocked threads: <b>{state.threads.filter(thread => thread.state === "blocked").map(thread => thread.id).join(", ") || "none"}</b></p><p className="osv-note">A blocked thread becomes Ready when the lock or semaphore is released.</p></section>
    </div>}
    {!producerConsumer && <div className="osv-subpanel"><h4>Thread-local register snapshot</h4><div className="osv-chip-row">{Object.entries(state.registers).map(([thread, value]) => <span className="osv-queue-token" key={thread}>{thread}: {value}</span>)}</div></div>}
  </div>;
}

function DeadlockStage({ state }: { state: DeadlockState }) {
  if (state.mode.startsWith("banker")) {
    return <div className="osv-stage-stack">
      <div className={`osv-safe-banner ${state.safe === null ? "is-pending" : state.safe ? "is-safe" : "is-unsafe"}`}><strong>{state.safe === null ? "CHECKING SAFETY" : state.safe ? "SAFE STATE" : "UNSAFE STATE"}</strong><span>{state.safe === null ? "Evaluating each remaining Need against the Work vector; Available remains unchanged during this hypothetical safety test." : state.safe ? state.safeSequence.join(" → ") : "No safe completion sequence found"}</span></div>
      <div className="osv-matrix-grid">
        {[
          { title: "Available (initial system resources)", rows: [state.available] },
          { title: "Work (safety-check simulation)", rows: [state.work] },
          { title: "Allocation", rows: state.allocated },
          { title: "Maximum", rows: state.maximum },
          { title: "Need = Max − Allocation", rows: state.need }
        ].map(matrix => <section className="osv-subpanel" key={matrix.title}><h4>{matrix.title}</h4>{matrix.rows.map((row, i) => <div className="osv-matrix-row" key={i}><span>{matrix.rows.length === 1 ? "" : `P${i}`}</span>{row.map((value, j) => <b key={j}>{value}</b>)}</div>)}</section>)}
      </div>
    </div>;
  }
  const nodePositions: Record<string, { x: number; y: number }> = { P1: { x: 140, y: 60 }, P2: { x: 460, y: 60 }, R1: { x: 140, y: 230 }, R2: { x: 460, y: 230 } };
  return <div className="osv-stage-stack">
    <svg className="osv-graph-svg" viewBox="0 0 600 310" role="img" aria-label="Resource allocation graph">
      <defs><marker id="osv-arrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0 0 L7 3 L0 6" fill="none" stroke="#6fe2e9" strokeWidth="1.2"/></marker></defs>
      {state.allocation.map((edge, i) => { const a = nodePositions[edge.resource]; const b = nodePositions[edge.process]; return a && b ? <line key={`a-${i}`} x1={a.x} y1={a.y - 15} x2={b.x} y2={b.y + 19} className="osv-edge allocation" markerEnd="url(#osv-arrow)"/> : null; })}
      {state.requests.map((edge, i) => { const a = nodePositions[edge.process]; const b = nodePositions[edge.resource]; return a && b ? <line key={`r-${i}`} x1={a.x} y1={a.y + 17} x2={b.x} y2={b.y - 17} className="osv-edge request" markerEnd="url(#osv-arrow)"/> : null; })}
      {state.processes.map((pid, i) => { const p = nodePositions[pid] ?? { x: 100 + i * 100, y: 60 }; return <g key={pid}><rect x={p.x - 37} y={p.y - 18} width="74" height="36" rx="9" className={`osv-process-node ${state.deadlocked.includes(pid) ? "is-deadlocked" : ""}`}/><text x={p.x} y={p.y + 5} textAnchor="middle">{pid}</text></g>; })}
      {state.resources.map((resource, i) => { const p = nodePositions[resource.id] ?? { x: 100 + i * 100, y: 230 }; return <g key={resource.id}><rect x={p.x - 33} y={p.y - 17} width="66" height="34" rx="4" className="osv-resource-node"/><text x={p.x} y={p.y + 5} textAnchor="middle">{resource.id} · {resource.available}/{resource.instances} free</text></g>; })}
    </svg>
    <div className="osv-legend"><span><i className="legend-allocation"/> Allocation: resource → process</span><span><i className="legend-request"/> Request: process → resource</span></div>
    <div className={`osv-safe-banner ${state.cycle.length ? "is-unsafe" : "is-safe"}`}><strong>{state.cycle.length ? "CYCLE DETECTED" : "NO CYCLE"}</strong><span>{state.cycle.length ? state.cycle.join(" → ") : "No wait-for cycle in this single-instance model."}</span></div>
    <p className="osv-note">A cycle proves deadlock only in this single-instance resource model. For multiple instances, use the safety/Banker's analysis.</p>
  </div>;
}

function fileTreeEntries(nodes: FileSystemState["nodes"]): Array<{ node: FileSystemState["nodes"][number]; depth: number; path: string }> {
  const children = new Map<string, FileSystemState["nodes"]>();
  for (const node of nodes) {
    if (node.parent === null) continue;
    const siblings = children.get(node.parent) ?? [];
    siblings.push(node);
    children.set(node.parent, siblings);
  }
  for (const siblings of children.values()) siblings.sort((a, b) => a.name.localeCompare(b.name));
  const root = nodes.find(node => node.parent === null);
  if (!root) return [];
  const result: Array<{ node: FileSystemState["nodes"][number]; depth: number; path: string }> = [{ node: root, depth: 0, path: "/" }];
  const visit = (parentId: string, depth: number, parentPath: string) => {
    for (const child of children.get(parentId) ?? []) {
      const path = `${parentPath === "/" ? "" : parentPath}/${child.name}`;
      result.push({ node: child, depth, path });
      if (child.type === "directory") visit(child.id, depth + 1, path);
    }
  };
  visit(root.id, 1, "/");
  return result;
}

function FileSystemStage({ state }: { state: FileSystemState }) {
  const entries = fileTreeEntries(state.nodes);
  return <div className="osv-stage-stack">
    <section className="osv-subpanel"><div className="osv-panel-heading"><h4>Virtual directory tree</h4><span>{state.allocation} allocation</span></div>
      <div className="osv-file-tree">{entries.map(({ node, depth, path }) => <div className={`osv-file-entry ${node.type}`} key={node.id} style={{ paddingLeft: `${12 + depth * 22}px` }}>
        <span className="osv-file-kind">{node.type === "directory" ? "DIR" : "FILE"}</span><strong>{node.name}</strong><small>{node.type === "file" ? `${node.size} B · blocks ${node.blocks.join(", ")}${node.indexBlock === undefined ? "" : ` · index ${node.indexBlock}`}` : path}</small>
      </div>)}</div>
    </section>
    <section className="osv-subpanel"><div className="osv-panel-heading"><h4>Storage blocks</h4><span>{state.blocks.filter(b => b.owner !== null).length}/{state.blocks.length} used</span></div>
      <div className="osv-storage-grid">{state.blocks.map(block => <div key={block.index} className={`osv-storage-block ${block.owner ? `is-${block.role}` : "is-free"}`} title={`Block ${block.index}: ${block.owner ?? "free"}${block.next === null ? "" : ` → ${block.next}`}`}><b>{block.index}</b><small>{block.owner ?? "free"}</small>{block.next !== null && <em>→ {block.next}</em>}</div>)}</div>
    </section>
  </div>;
}
function DiskStage({ state }: { state: DiskState }) {
  const cylinderX = (cylinder: number) => 32 + (cylinder / Math.max(1, state.cylinders - 1)) * 536;
  const points = [{ x: cylinderX(state.initialHead), y: 90 }, ...state.path.map((move, index) => ({ x: cylinderX(move.to), y: 38 + (index % 2) * 112 }))];
  const path = points.map(point => `${point.x},${point.y}`).join(" ");
  return <div className="osv-stage-stack">
    <div className="osv-disk-summary"><Metric label="Head" value={state.head} /><Metric label="Direction" value={state.direction} /><Metric label="Movement" value={state.totalMovement} /><Metric label="Serviced" value={state.serviceOrder.length} /></div>
    <svg className="osv-disk-svg" viewBox="0 0 600 180" role="img" aria-label="Disk head movement path">
      <line x1="32" y1="90" x2="568" y2="90" className="osv-disk-axis"/>
      <polyline points={path} fill="none" className="osv-disk-path"/>
      {state.path.map((move, index) => { const x = cylinderX(move.to); const y = 38 + (index % 2) * 112; return <g key={`${move.to}-${index}`}><circle cx={x} cy={y} r="5" className={`osv-disk-point is-${move.kind}`}/><text x={x} y={y - 10} textAnchor="middle">{move.to}</text></g>; })}
      <text x="32" y="169">0</text><text x="568" y="169" textAnchor="end">{state.cylinders - 1}</text>
    </svg>
    <div className="osv-sequence"><b>Service order</b>{state.serviceOrder.map((cylinder, index) => <span key={`${cylinder}-${index}`}>{cylinder}</span>)}</div>
    <p className="osv-note">Boundary and wrap movement are included in total movement for SCAN/C-SCAN/C-LOOK. Only serviced requests appear in the sequence.</p>
  </div>;
}

function IPCStage({ state }: { state: IPCState }) {
  const pipe = state.mechanism === "pipe" || state.mechanism === "named-pipe";
  const pipeDirection = `${state.processes[0]?.id ?? "Sender"} → ${state.processes[1]?.id ?? "Receiver"}`;
  return <div className="osv-stage-stack">
    <div className="osv-ipc-processes">{state.processes.map(process => <div key={process.id} className={`osv-ipc-process ${process.state === "blocked" ? "is-blocked" : ""}`}><strong>{process.id}</strong><span>{process.state}</span></div>)}</div>
    <div className="osv-ipc-channel"><div className="osv-channel-title">{state.mechanism.replace("-", " ").toUpperCase()}</div><div className="osv-channel-track">{state.channel.map(message => <div className="osv-message" key={message.sequence}><small>MSG {message.sequence} · {message.sender} → {message.receiver}</small><strong>{message.message}</strong></div>)}{!state.channel.length && state.mechanism !== "shared-memory" && <span className="osv-empty">Channel is empty</span>}</div></div>
    {state.pendingSends.length > 0 && <section className="osv-subpanel"><h4>Blocked senders · waiting for capacity</h4>{state.pendingSends.map(message => <p key={message.sequence}><b>{message.sender} → {message.receiver}</b>: {message.message}</p>)}</section>}
    {state.pendingReceives.length > 0 && <section className="osv-subpanel"><h4>Blocked receivers · waiting for addressed messages</h4><div className="osv-chip-row">{state.pendingReceives.map(item => <span className="osv-queue-token" key={`${item.processId}-${item.sequence}`}>{item.processId}</span>)}</div></section>}
    {state.mechanism === "shared-memory" && <section className="osv-subpanel"><h4>Shared region</h4><strong className="osv-shared-memory">{state.sharedMemory || "No value written yet"}</strong></section>}
    <div className="osv-stat-grid"><Metric label="Sent / writes" value={state.sent} /><Metric label="Received / reads" value={state.received} /><Metric label="Queued" value={state.channel.length} /><Metric label="Pending sends" value={state.pendingSends.length} /><Metric label="Capacity" value={state.capacity} /></div>
    <p className="osv-note">{pipe ? `This pipe model is a bounded, unidirectional ${pipeDirection} FIFO.` : state.mechanism === "message-passing" ? "Each message has an explicit receiver; a process can only receive messages addressed to it." : state.mechanism === "message-queue" ? "The queue keeps sender/receiver metadata and delivers the oldest message addressed to the reading process." : "All processes observe one shared region; synchronization is a separate concern."} This is an abstract simulation, not a real operating-system channel.</p>
  </div>;
}

function SystemCallStage({ state }: { state: SyscallState }) {
  return <div className="osv-stage-stack">
    <div className="osv-mode-flow">
      <div className={`osv-mode-card ${state.mode === "user" ? "is-active" : ""}`}><span>USER MODE</span><strong>Application</strong><small>PID {state.process.pid} · {state.process.program}</small></div>
      <div className="osv-mode-arrow">⇄<small>System-call boundary</small></div>
      <div className={`osv-mode-card is-kernel ${state.mode === "kernel" ? "is-active" : ""}`}><span>KERNEL MODE</span><strong>Kernel service</strong><small>{state.call}()</small></div>
    </div>
    <div className="osv-two-grid">
      <section className="osv-subpanel"><h4>Call arguments</h4><div className="osv-chip-row">{state.arguments.map((arg, index) => <span className="osv-queue-token" key={`${arg}-${index}`}>{arg}</span>)}{!state.arguments.length && <small>No arguments</small>}</div><p>Return: <b>{state.returnValue || "—"}</b></p>{state.error && <p className="osv-error-text">{state.error}</p>}</section>
      <section className="osv-subpanel"><h4>Open file descriptors</h4>{state.descriptors.map(fd => <div className="osv-fd-row" key={fd.fd}><b>{fd.fd}</b><span>{fd.path}</span><small>offset {fd.position}</small></div>)}{!state.descriptors.length && <small>No open descriptors</small>}</section>
    </div>
    {state.children.length > 0 && <section className="osv-subpanel"><h4>Child processes created by fork()</h4>{state.children.map(child => <div className="osv-fd-row" key={child.pid}><b>PID {child.pid}</b><span>Parent {child.parentPid} · {child.program}</span><small>child return 0 · inherited FDs {child.inheritedDescriptors.join(", ") || "none"}</small></div>)}</section>}
    <section className="osv-subpanel"><h4>Simulated resources</h4>{state.resources.map(resource => <div className="osv-resource-row" key={resource.path}><b>{resource.path}</b><span>{resource.content || "(empty)"}</span></div>)}</section>
    <div className="osv-mode-timeline">{state.timeline.slice(-8).map((item, index) => <div key={`${item.label}-${index}`} className={`osv-mode-event mode-${item.mode}`}><span>{item.mode}</span>{item.label}</div>)}</div>
  </div>;
}

function VisualStage({ state, frame, totalDuration }: StageProps) {
  return <div className="osv-visual-stage">
    <div className="osv-current-event"><span className="osv-event-dot"/><div><small>SIMULATION EVENT · {frame.time}</small><strong>{frame.title}</strong><p>{frame.description}</p></div></div>
    {state.module === "processes" && <ProcessStage state={state} />}
    {state.module === "scheduling" && <SchedulingStage state={state} totalDuration={totalDuration} />}
    {state.module === "memory" && <MemoryStage state={state} />}
    {state.module === "virtual-memory" && <VirtualMemoryStage state={state} />}
    {state.module === "threads" && <ThreadsStage state={state} />}
    {state.module === "deadlocks" && <DeadlockStage state={state} />}
    {state.module === "files" && <FileSystemStage state={state} />}
    {state.module === "disk" && <DiskStage state={state} />}
    {state.module === "ipc" && <IPCStage state={state} />}
    {state.module === "system-calls" && <SystemCallStage state={state} />}
  </div>;
}
const MemoVisualStage = memo(VisualStage);

function metricsFor(state: OSState): Array<{ label: string; value: string | number }> {
  switch (state.module) {
    case "processes": return [
      { label: "Processes", value: state.processes.length },
      { label: "Ready", value: state.readyQueue.length },
      { label: "Waiting", value: state.waitingQueue.length },
      { label: "Context switches", value: state.contextSwitches }
    ];
    case "scheduling": {
      const total = Math.max(1, state.time);
      return [
        { label: "CPU utilization", value: `${(state.busyTime / total * 100).toFixed(1)}%` },
        { label: "Throughput", value: `${(state.completed.length / total).toFixed(3)} / tick` },
        { label: "Context switches", value: state.contextSwitches },
        { label: "Completed", value: state.completed.length }
      ];
    }
    case "memory": {
      const free = state.blocks.filter(b => b.status === "free").reduce((sum, b) => sum + b.size, 0);
      const largest = Math.max(0, ...state.blocks.filter(b => b.status === "free").map(b => b.size));
      return [{ label: "Free memory", value: free }, { label: "Largest hole", value: largest }, { label: "Allocations", value: state.allocations }, { label: "Failures", value: state.failures }];
    }
    case "virtual-memory": return [
      { label: "Page hits", value: state.hits }, { label: "Page faults", value: state.faults },
      { label: "Fault rate", value: `${(state.faults / Math.max(1, state.referenceIndex + 1) * 100).toFixed(1)}%` },
      { label: "Replacements", value: state.replacements }
    ];
    case "threads": return state.mode === "producer-consumer" ? [
      { label: "Produced", value: state.produced }, { label: "Consumed", value: state.consumed },
      { label: "Buffer used", value: `${state.buffer.length}/${state.bufferCapacity}` }, { label: "Free slots", value: state.semaphore }
    ] : [
      { label: "Shared counter", value: state.sharedCounter }, { label: "Expected", value: state.expectedCounter },
      { label: "Lock owner", value: state.lockOwner ?? "none" }, { label: "Race detected", value: state.raceDetected ? "Yes" : "No" }
    ];
    case "deadlocks": return [
      { label: state.mode.startsWith("banker") ? "Banker safety" : "Wait-for graph", value: state.safe === null ? "Not checked" : state.mode.startsWith("banker") ? state.safe ? "Safe" : "Unsafe" : state.cycle.length ? "Deadlock cycle" : "No cycle" },
      { label: "Cycle edges", value: state.cycle.length ? state.cycle.length - 1 : 0 },
      { label: "Deadlocked processes", value: state.deadlocked.length }, { label: "Safe sequence", value: state.safeSequence.length }
    ];
    case "files": return [
      { label: "Files", value: state.nodes.filter(n => n.type === "file").length },
      { label: "Directories", value: state.nodes.filter(n => n.type === "directory").length },
      { label: "Blocks used", value: state.blocks.filter(b => b.owner !== null).length },
      { label: "Blocks free", value: state.blocks.filter(b => b.owner === null).length }
    ];
    case "disk": return [
      { label: "Total movement", value: state.totalMovement },
      { label: "Average / request", value: (state.totalMovement / Math.max(1, state.serviceOrder.length)).toFixed(2) },
      { label: "Serviced", value: state.serviceOrder.length }, { label: "Pending", value: state.remaining.length }
    ];
    case "ipc": return [
      { label: "Messages sent", value: state.sent }, { label: "Messages received", value: state.received },
      { label: "Queue length", value: state.channel.length }, { label: "Pending sends", value: state.pendingSends.length },
      { label: "Blocked", value: state.processes.filter(p => p.state === "blocked").length }
    ];
    case "system-calls": return [
      { label: "Execution mode", value: state.mode }, { label: "Current call", value: state.call },
      { label: "Open FDs", value: state.descriptors.length }, { label: "Child processes", value: state.children.length }, { label: "PID", value: state.process.pid }
    ];
  }
}

function StateInspector({ state }: { state: OSState }) {
  const [expanded, setExpanded] = useState(false);
  const serialized = useMemo(() => {
    if (state.module !== "scheduling") return JSON.stringify(state, null, 2);
    const count = getSchedulingGanttSegmentCount(state);
    return JSON.stringify({
      module: state.module, time: state.time, algorithm: state.algorithm, quantum: state.quantum,
      processes: state.processes, readyQueue: state.readyQueue, current: state.current,
      gantt: { intervalCount: count, latestInterval: getSchedulingGanttSegment(state, count - 1) ?? null,
        detail: "The full interval list is available in the Gantt chart inspector above." },
      busyTime: state.busyTime, contextSwitches: state.contextSwitches, completed: state.completed, lastPid: state.lastPid
    }, null, 2);
  }, [state]);
  return <details className="osv-inspector-details" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>Inspect current internal state</summary>
    {expanded && <pre>{serialized}</pre>}
  </details>;
}

export default function OperatingSystemVisualizer() {
  const [moduleId, setModuleId] = useState<OSModuleId>("processes");
  const [configText, setConfigText] = useState(() => getDefaultOSConfig("processes"));
  const [trace, setTrace] = useState<OSTrace>(() => buildOSSimulation("processes", JSON.parse(getDefaultOSConfig("processes")) as Record<string, unknown>));
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(700);
  const [error, setError] = useState("");
  const [showInspector, setShowInspector] = useState(true);
  const [comparison, setComparison] = useState<SchedulingComparison[] | null>(null);

  const frame = trace.frames[cursor] ?? trace.frames[0]!;
  const totalDuration = useMemo(() => {
    const lastState = trace.frames.at(-1)?.state;
    return lastState?.module === "scheduling" ? lastState.time : 1;
  }, [trace]);
  const lesson = OS_LESSONS[moduleId];
  const moduleInfo = OS_MODULES.find(module => module.id === moduleId)!;
  const currentMetrics = useMemo(() => metricsFor(frame.state), [frame.state]);
  const codeLines = useMemo(() => trace.pythonCode.split("\n"), [trace.pythonCode]);
  const timelineStart = Math.max(0, cursor - 28);
  const timelineEnd = Math.min(trace.frames.length, Math.max(cursor + 20, 40));
  const visibleFrames = useMemo(() => trace.frames.slice(timelineStart, timelineEnd), [trace.frames, timelineStart, timelineEnd]);

  useEffect(() => {
    if (!playing) return;
    if (cursor >= trace.frames.length - 1) {
      const timer = window.setTimeout(() => setPlaying(false), 0);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      setCursor(position => Math.min(position + 1, trace.frames.length - 1));
    }, speed);
    return () => window.clearTimeout(timer);
  }, [playing, cursor, trace, speed]);

  const selectModule = useCallback((id: OSModuleId) => {
    const defaults = getDefaultOSConfig(id);
    try {
      const nextTrace = buildOSSimulation(id, JSON.parse(defaults) as Record<string, unknown>);
      setPlaying(false);
      setModuleId(id);
      setConfigText(defaults);
      setTrace(nextTrace);
      setCursor(0);
      setComparison(null);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load this module.");
    }
  }, []);

  const buildFromInput = useCallback(() => {
    try {
      const config = JSON.parse(configText) as Record<string, unknown>;
      const nextTrace = buildOSSimulation(moduleId, config);
      setPlaying(false);
      setTrace(nextTrace);
      setCursor(0);
      setComparison(null);
      setError("");
    } catch (cause) {
      setPlaying(false);
      setError(cause instanceof Error ? cause.message : "Invalid simulation configuration.");
    }
  }, [configText, moduleId]);

  const resetSample = useCallback(() => {
    const defaults = getDefaultOSConfig(moduleId);
    setConfigText(defaults);
    try {
      setTrace(buildOSSimulation(moduleId, JSON.parse(defaults) as Record<string, unknown>));
      setCursor(0); setPlaying(false); setComparison(null); setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not reset sample.");
    }
  }, [moduleId]);

  const runSchedulingComparison = useCallback(() => {
    try {
      const config = JSON.parse(configText) as Record<string, unknown>;
      setComparison(compareSchedulingPolicies(config));
      setError("");
    } catch (cause) {
      setComparison(null);
      setError(cause instanceof Error ? cause.message : "Could not compare scheduling policies.");
    }
  }, [configText]);

  const stepForward = () => { setPlaying(false); setCursor(position => Math.min(position + 1, trace.frames.length - 1)); };
  const stepBack = () => { setPlaying(false); setCursor(position => Math.max(0, position - 1)); };
  const resetTrace = () => { setPlaying(false); setCursor(0); };
  const startPlayback = () => {
    if (cursor >= trace.frames.length - 1) setCursor(0);
    setPlaying(true);
  };
  const jumpTo = (index: number) => { setPlaying(false); setCursor(index); };

  return <main className="osv-page">
    <header className="osv-header">
      <div><span className="osv-eyebrow">CODEVISUAL · SYSTEMS LAB</span><h1>Operating System Visualizer</h1><p>Explore how processes, memory, concurrency, storage and kernel services work through deterministic simulations.</p></div>
      <div className="osv-header-badge"><span>10</span><small>SIMULATION MODULES</small></div>
    </header>

    <div className="osv-shell">
      <aside className="osv-sidebar">
        {["Core", "Memory", "Concurrency", "Storage", "Communication"].map(group => <section key={group} className="osv-nav-group">
          <h3>{group}</h3>
          {OS_MODULES.filter(module => module.group === group).map(module => <button type="button" key={module.id} aria-current={moduleId === module.id ? "page" : undefined} className={moduleId === module.id ? "is-active" : ""} onClick={() => selectModule(module.id)}>
            <span className="osv-nav-code">{module.id === "virtual-memory" ? "VM" : module.id === "system-calls" ? "SC" : module.id.slice(0,2).toUpperCase()}</span>
            <span><b>{module.title}</b><small>{module.summary}</small></span>
          </button>)}
        </section>)}
      </aside>

      <section className="osv-main">
        <div className="osv-module-title"><div><span className="osv-eyebrow">{moduleInfo.group.toUpperCase()} MODULE</span><h2>{moduleInfo.title}</h2><p>{moduleInfo.summary}</p></div><span className="osv-frame-count">EVENT {cursor + 1} / {trace.frames.length}</span></div>

        <section className="osv-panel osv-config-panel">
          <div className="osv-panel-heading"><div><h3>Simulation inputs</h3><p>Edit the JSON scenario, then build a deterministic event trace.</p></div><div className="osv-config-actions"><button type="button" className="osv-button is-secondary" onClick={resetSample}>Load sample</button>{moduleId === "scheduling" && <button type="button" className="osv-button is-secondary" onClick={runSchedulingComparison}>Compare policies</button>}<button type="button" className="osv-button is-primary" onClick={buildFromInput}>Build simulation</button></div></div>
          <textarea className="osv-config-editor" value={configText} onChange={event => { setPlaying(false); setConfigText(event.target.value); }} spellCheck={false} aria-label={`${moduleInfo.title} simulation configuration`} />
          {error && <div className="osv-error-banner" role="alert">{error}</div>}
        </section>

        {moduleId === "scheduling" && comparison && <section className="osv-panel osv-comparison-panel">
          <div className="osv-panel-heading"><div><h3>Scheduling policy comparison</h3><p>All policies use the same process input, tie-breaking rules and zero context-switch overhead.</p></div><button type="button" className="osv-button is-secondary" onClick={() => setComparison(null)}>Hide comparison</button></div>
          <div className="osv-table-wrap"><table className="osv-table"><thead><tr><th>Policy</th><th>Avg waiting</th><th>Avg turnaround</th><th>Avg response</th><th>CPU use</th><th>Throughput</th><th>Switches</th></tr></thead><tbody>
            {comparison.map(item => <tr key={item.algorithm}><td><b>{item.algorithm}</b></td><td>{item.averageWaiting.toFixed(2)}</td><td>{item.averageTurnaround.toFixed(2)}</td><td>{item.averageResponse.toFixed(2)}</td><td>{item.cpuUtilization.toFixed(1)}%</td><td>{item.throughput.toFixed(3)}</td><td>{item.contextSwitches}</td></tr>)}
          </tbody></table></div>
          <p className="osv-note">Throughput is completed processes per simulation time unit. Context switches count transitions between distinct process IDs; switch time is not added to the simulation.</p>
        </section>}

        <section className="osv-panel osv-stage-panel">
          <div className="osv-panel-heading"><div><h3>Live simulation</h3><p>{trace.result}</p></div><span className="osv-live-indicator"><i/> DETERMINISTIC MODEL</span></div>
          <MemoVisualStage state={frame.state} frame={frame} totalDuration={totalDuration} />
        </section>

        <section className="osv-panel osv-playback">
          <div className="osv-playback-buttons">
            <button type="button" className="osv-button is-primary" onClick={startPlayback} disabled={playing || cursor >= trace.frames.length - 1 && trace.frames.length <= 1}>{playing ? "Playing" : "Play"}</button>
            <button type="button" className="osv-button is-secondary" onClick={() => setPlaying(false)} disabled={!playing}>Pause</button>
            <button type="button" className="osv-button is-secondary" onClick={stepBack} disabled={cursor === 0}>Previous</button>
            <button type="button" className="osv-button is-secondary" onClick={stepForward} disabled={cursor >= trace.frames.length - 1}>Next</button>
            <button type="button" className="osv-button is-secondary" onClick={resetTrace}>Reset</button>
          </div>
          <div className="osv-speed-control"><label htmlFor="osv-speed">Playback interval <b>{speed} ms</b></label><input id="osv-speed" type="range" min={speedOptions[0]} max={speedOptions[speedOptions.length - 1]} step="50" value={speed} onChange={event => setSpeed(Number(event.target.value))}/><div><span>Faster</span><span>Slower</span></div></div>
          <div className="osv-progress"><span style={{ width: `${trace.frames.length <= 1 ? 0 : cursor / (trace.frames.length - 1) * 100}%` }}/></div>
        </section>

        <div className="osv-lower-grid">
          <section className="osv-panel osv-timeline-panel">
            <div className="osv-panel-heading"><div><h3>Event timeline</h3><p>Choose any event to inspect the exact resulting state.</p></div><span>{trace.frames.length} events</span></div>
            <div className="osv-timeline-list">
              {visibleFrames.map(item => <button type="button" key={item.index} aria-current={item.index === cursor ? "step" : undefined} className={`osv-timeline-item ${item.index === cursor ? "is-current" : ""} ${item.index < cursor ? "is-past" : ""}`} onClick={() => jumpTo(item.index)}>
                <span className="osv-timeline-index">{item.index.toString().padStart(2, "0")}</span><span><b>{item.title}</b><small>t={item.time}{item.actor ? ` · ${item.actor}` : ""}</small></span>
              </button>)}
            </div>
            {(timelineStart > 0 || timelineEnd < trace.frames.length) && <p className="osv-note">Showing events {timelineStart + 1}–{timelineEnd} around the current position to keep long timelines responsive.</p>}
          </section>

          <section className="osv-panel osv-code-panel">
            <div className="osv-panel-heading"><div><h3>Python-style model sketch</h3><p>Highlighted line corresponds to the selected event; helper routines represent the module rule abstractly.</p></div><span className="osv-code-language">MODEL SKETCH</span></div>
            <div className="osv-code-scroll"><ol>{codeLines.map((line, index) => <li key={index} aria-current={frame.codeLine === index + 1 ? "step" : undefined} className={frame.codeLine === index + 1 ? "is-highlighted" : ""}><code>{line || " "}</code></li>)}</ol></div>
            <div className="osv-code-explanation"><span>LINE {frame.codeLine}</span><p>{frame.description}</p></div>
          </section>
        </div>

        <section className="osv-panel osv-inspector-panel">
          <div className="osv-panel-heading"><div><h3>Simulation state & statistics</h3><p>Values are taken from the current engine snapshot.</p></div><button type="button" className="osv-button is-secondary" onClick={() => setShowInspector(value => !value)}>{showInspector ? "Hide inspector" : "Show inspector"}</button></div>
          <div className="osv-stat-grid">{currentMetrics.map(metric => <Metric label={metric.label} value={metric.value} key={metric.label}/>)}</div>
          {showInspector && <StateInspector state={frame.state} />}
        </section>

        <section className="osv-panel osv-lesson-panel">
          <div className="osv-panel-heading"><div><h3>Understand the operating-system concept</h3><p>Why the module exists and how this model represents it.</p></div></div>
          <div className="osv-lesson-grid">
            <article><h4>What it is</h4><p>{lesson.intro}</p></article>
            <article><h4>Why the OS needs it</h4><p>{lesson.why}</p></article>
            <article><h4>How it works</h4><p>{lesson.how}</p></article>
            <article><h4>Where it is used</h4><p>{lesson.uses}</p></article>
            <article><h4>Limitations</h4><p>{lesson.limits}</p></article>
            <article><h4>Model assumptions</h4><ul>{lesson.assumptions.map(assumption => <li key={assumption}>{assumption}</li>)}</ul></article>
          </div>
        </section>
      </section>
    </div>
  </main>;
}

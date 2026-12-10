import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import {
  buildDiskTrace,
  buildMemoryTrace,
  buildProcessTrace,
  buildSchedulingTrace,
  buildVirtualMemoryTrace,
  getSchedulingGanttSegment,
  getSchedulingGanttSegmentCount
} from '../src/osSimulatorEngine.ts';

function median(values) {
  const ordered = [...values].sort((a, b) => a - b);
  return ordered[Math.floor(ordered.length / 2)] ?? 0;
}

function measure(label, build, inspect = () => {}) {
  for (let warmup = 0; warmup < 3; warmup += 1) inspect(build());
  const samples = [];
  let last;
  for (let run = 0; run < 15; run += 1) {
    const start = performance.now();
    last = build();
    samples.push(performance.now() - start);
    inspect(last);
  }
  assert.ok(last, `${label} should produce a trace`);
  console.log(`${label}: ${median(samples).toFixed(3)} ms median (15 measured, 3 warm-ups) · ${last.frames.length} frames`);
}

const ganttProcesses = Array.from({ length: 10 }, (_, index) => ({
  pid: `P${index}`,
  arrival: 0,
  burst: 30,
  priority: index % 4
}));
measure('Round Robin · 300 Gantt intervals',
  () => buildSchedulingTrace({ algorithm: 'RR', quantum: 1, processes: ganttProcesses }),
  trace => {
    const finalState = trace.frames.at(-1).state;
    assert.equal(getSchedulingGanttSegmentCount(finalState), 300);
    assert.deepEqual(getSchedulingGanttSegment(finalState, 0), { pid: 'P0', start: 0, end: 1, kind: 'run' });
    assert.deepEqual(getSchedulingGanttSegment(finalState, 299), { pid: 'P9', start: 299, end: 300, kind: 'run' });
  }
);

const references = Array.from({ length: 120 }, (_, index) => (index * 7 + Math.floor(index / 5)) % 23);
measure('Virtual memory · 120 references / 8 frames',
  () => buildVirtualMemoryTrace({ algorithm: 'LRU', frames: 8, references }),
  trace => assert.equal(trace.frames.at(-1).state.hits + trace.frames.at(-1).state.faults, references.length)
);

const diskRequests = Array.from({ length: 100 }, (_, index) => (index * 37 + 19) % 500);
measure('Disk scheduling · 100 requests / LOOK',
  () => buildDiskTrace({ algorithm: 'LOOK', head: 250, cylinders: 500, direction: 'right', requests: diskRequests }),
  trace => assert.equal(trace.frames.at(-1).state.serviceOrder.length, diskRequests.length)
);

const processInput = Array.from({ length: 12 }, (_, index) => ({
  pid: `W${index}`,
  arrival: index % 4,
  burst: 16 + (index % 7),
  ...(index % 3 === 0 ? { ioAt: 4, ioDuration: 2 } : {})
}));
measure('Process lifecycle · 12 processes',
  () => buildProcessTrace({ processes: processInput }),
  trace => assert.ok(trace.frames.at(-1).state.processes.every(process => process.state === 'Terminated'))
);

const memoryOperations = Array.from({ length: 80 }, (_, index) => index % 4 === 3
  ? { type: 'release', pid: `M${index - 2}` }
  : { type: 'allocate', pid: `M${index}`, size: 16 + (index * 13) % 96 });
measure('Memory management · 80 operations',
  () => buildMemoryTrace({ memorySize: 8192, strategy: 'Best Fit', operations: memoryOperations }),
  trace => assert.ok(trace.frames.at(-1).state.blocks.reduce((sum, block) => sum + block.size, 0) === 8192)
);

console.log(`Benchmark complete on Node ${process.version}. Engine-only measurements; browser frame rate and DOM paint are not measured.`);

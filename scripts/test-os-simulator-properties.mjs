import assert from 'node:assert/strict';
import {
  buildProcessTrace,
  buildSchedulingTrace,
  buildMemoryTrace,
  buildVirtualMemoryTrace,
  buildThreadsTrace,
  buildDeadlocksTrace,
  buildFileSystemTrace,
  buildDiskTrace,
  buildIPCTrace,
  buildSystemCallTrace
} from '../src/osSimulatorEngine.ts';

let seed = 0x51f15e;
function random(max) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed % max;
}
const finalState = trace => trace.frames.at(-1).state;

// Process lifecycle: every process belongs to exactly one state/queue and the current PID is unique.
let processFrames = 0;
for (let trial = 0; trial < 40; trial += 1) {
  const count = 1 + random(8);
  const processes = Array.from({ length: count }, (_, index) => {
    const burst = 2 + random(10);
    const ioAt = random(2) === 0 ? 1 + random(burst - 1) : undefined;
    return { pid: `P${index}`, arrival: random(10), burst, ...(ioAt === undefined ? {} : { ioAt, ioDuration: 1 + random(5) }) };
  });
  const trace = buildProcessTrace({ processes });
  for (const { state } of trace.frames) {
    processFrames += 1;
    const running = state.processes.filter(process => process.state === 'Running');
    assert.equal(running.length, state.current === null ? 0 : 1);
    if (state.current !== null) assert.equal(running[0].pid, state.current);
    assert.equal(new Set(state.readyQueue).size, state.readyQueue.length);
    assert.equal(new Set(state.waitingQueue.map(item => item.pid)).size, state.waitingQueue.length);
    assert.deepEqual([...state.readyQueue].sort(), state.processes.filter(p => p.state === 'Ready').map(p => p.pid).sort());
    assert.deepEqual(state.waitingQueue.map(item => item.pid).sort(), state.processes.filter(p => p.state === 'Waiting').map(p => p.pid).sort());
    assert.ok(state.processes.every(p => p.remaining >= 0 && p.executed >= 0 && p.executed + p.remaining === p.burst));
  }
  assert.ok(trace.frames.at(-1).state.processes.every(process => process.state === 'Terminated'));
}

// All six CPU policies: every snapshot's queues, current process, Gantt prefix and time must agree.
let cpuFrames = 0;
const policies = ['FCFS', 'SJF', 'SRTF', 'RR', 'Priority (preemptive)', 'Priority (non-preemptive)'];
for (let trial = 0; trial < 30; trial += 1) {
  const count = 1 + random(7);
  const processes = Array.from({ length: count }, (_, index) => ({
    pid: `C${index}`, arrival: random(9), burst: 1 + random(9), priority: random(6)
  }));
  for (const algorithm of policies) {
    const trace = buildSchedulingTrace({ algorithm, quantum: 1 + random(4), processes });
    for (const frame of trace.frames) {
      const state = frame.state;
      cpuFrames += 1;
      assert.equal(frame.time, state.time);
      const running = state.processes.filter(process => process.state === 'Running');
      assert.equal(running.length, state.current === null ? 0 : 1);
      if (state.current !== null) assert.equal(running[0].pid, state.current);
      assert.equal(new Set(state.readyQueue).size, state.readyQueue.length);
      assert.deepEqual([...state.readyQueue].sort(), state.processes.filter(p => p.state === 'Ready').map(p => p.pid).sort());
      const gantt = state.gantt;
      let end = 0;
      let busy = 0;
      for (const segment of gantt) {
        assert.equal(segment.start, end, `${algorithm} Gantt intervals are contiguous`);
        assert.ok(segment.end > segment.start);
        end = segment.end;
        if (segment.kind === 'run') busy += segment.end - segment.start;
      }
      assert.equal(end, state.time);
      assert.equal(busy, state.busyTime);
    }
    const final = trace.frames.at(-1).state;
    assert.ok(final.processes.every(process => process.state === 'Terminated' && process.completion !== undefined));
    for (const process of final.processes) {
      assert.equal(process.turnaround, process.completion - process.arrival);
      assert.equal(process.waiting, process.turnaround - process.burst);
      assert.equal(process.response, process.firstStart - process.arrival);
      assert.ok(process.waiting >= 0 && process.response >= 0);
    }
  }
}

// Memory partitions always form a contiguous, positive-size cover of the complete address space.
let memoryFrames = 0;
for (let trial = 0; trial < 30; trial += 1) {
  const operations = [];
  const owned = new Set();
  for (let step = 0; step < 24; step += 1) {
    if (owned.size && random(3) === 0) {
      const candidates = [...owned];
      const pid = candidates[random(candidates.length)];
      operations.push({ type: 'release', pid });
      owned.delete(pid);
    } else {
      const pid = `M${trial}-${step}`;
      operations.push({ type: 'allocate', pid, size: 1 + random(240) });
      owned.add(pid);
    }
  }
  const trace = buildMemoryTrace({ memorySize: 4096, operations, strategy: ['First Fit', 'Best Fit', 'Worst Fit'][random(3)] });
  for (const { state } of trace.frames) {
    memoryFrames += 1;
    let cursor = 0;
    for (const block of state.blocks) {
      assert.equal(block.start, cursor);
      assert.ok(block.size > 0);
      cursor += block.size;
      if (block.status === 'allocated') assert.ok(block.pid);
      else assert.equal(block.pid, undefined);
    }
    assert.equal(cursor, state.total);
  }
}

// Paging snapshots: page table and TLB never point to stale or duplicate frame mappings.
let pagingFrames = 0;
for (let trial = 0; trial < 40; trial += 1) {
  const references = Array.from({ length: 30 }, () => random(12));
  const trace = buildVirtualMemoryTrace({ algorithm: ['FIFO', 'LRU', 'Optimal'][random(3)], frames: 1 + random(6), tlbEnabled: true, tlbCapacity: 1 + random(5), references });
  for (const { state } of trace.frames) {
    pagingFrames += 1;
    const resident = state.frames.filter(frame => frame.page !== null);
    assert.equal(new Set(resident.map(frame => frame.page)).size, resident.length);
    assert.equal(new Set(state.pageTable.map(entry => entry.page)).size, state.pageTable.length);
    assert.equal(state.pageTable.length, resident.length);
    for (const entry of state.pageTable) {
      assert.equal(entry.present, true);
      assert.equal(state.frames[entry.frame]?.page, entry.page);
    }
    assert.equal(new Set(state.tlb.map(entry => entry.page)).size, state.tlb.length);
    for (const entry of state.tlb) assert.equal(state.frames[entry.frame]?.page, entry.page, 'TLB entries never reference an evicted page');
    assert.ok(state.hits + state.faults === state.referenceIndex || state.hits + state.faults === state.referenceIndex + 1, 'page accounting may be between TLB lookup and page-table resolution for the current reference');
  }
  const final = finalState(trace);
  assert.equal(final.hits + final.faults, references.length);
  assert.equal(final.replacements, Math.max(0, final.faults - final.frames.length));
  assert.equal(final.tlbHits + final.tlbMisses, references.length);
}

// Thread interleavings: locks, semaphores and bounded producer/consumer invariants hold in every frame.
let threadFrames = 0;
for (const mode of ['race', 'mutex', 'semaphore', 'producer-consumer']) {
  for (let trial = 0; trial < 20; trial += 1) {
    const iterations = 1 + random(6);
    const items = Array.from({ length: 1 + random(12) }, (_, index) => index + 1);
    const capacity = 1 + random(5);
    const trace = buildThreadsTrace({ mode, iterations, items, capacity });
    for (const { state } of trace.frames) {
      threadFrames += 1;
      assert.ok(state.threads.every(thread => thread.pc >= 0 && thread.pc <= thread.operations.length));
      if (state.lockOwner !== null) assert.ok(state.threads.some(thread => thread.id === state.lockOwner));
      if (mode === 'producer-consumer') {
        assert.ok(state.buffer.length <= state.bufferCapacity);
        assert.equal(state.itemsAvailable, state.buffer.length);
        assert.equal(state.semaphore + state.buffer.length, state.bufferCapacity);
        assert.equal(state.produced - state.consumed, state.buffer.length);
      }
      if (mode === 'mutex' && state.lockOwner !== null) {
        assert.ok(state.threads.some(thread => thread.id === state.lockOwner && thread.state === 'running'));
      }
      if (mode === 'semaphore') assert.ok(state.semaphore >= 0 && state.semaphore <= 1);
    }
    const final = finalState(trace);
    if (mode === 'mutex' || mode === 'semaphore') assert.equal(final.sharedCounter, final.expectedCounter);
    if (mode === 'producer-consumer') {
      assert.equal(final.produced, items.length);
      assert.equal(final.consumed, items.length);
      assert.equal(final.buffer.length, 0);
    }
  }
}

// IPC channel snapshots: accepted sends equal queued + received messages; every blocked operation has a blocked process.
let ipcFrames = 0;
for (const mechanism of ['pipe', 'named-pipe', 'message-passing', 'message-queue']) {
  for (let trial = 0; trial < 16; trial += 1) {
    const capacity = 1 + random(4);
    const operations = [];
    const channelSize = Math.min(capacity, 1 + random(capacity));
    for (let message = 0; message < channelSize; message += 1) operations.push({ type: 'send', from: 'P1', to: 'P2', message: `m${message}` });
    // Drain any initial messages before issuing more work, then test both addressed and ordinary delivery.
    for (let message = 0; message < channelSize; message += 1) operations.push({ type: 'receive', from: 'P2' });
    operations.push({ type: 'receive', from: 'P2' });
    operations.push({ type: 'send', from: 'P1', to: 'P2', message: 'wake' });
    const trace = buildIPCTrace({ mechanism, processes: ['P1', 'P2', 'P3'], capacity, operations });
    for (const { state } of trace.frames) {
      ipcFrames += 1;
      assert.ok(state.channel.length <= state.capacity);
      assert.equal(state.sent, state.received + state.channel.length);
      const sequences = [...state.channel, ...state.pendingSends].map(message => message.sequence);
      assert.equal(new Set(sequences).size, sequences.length);
      assert.ok(state.channel.every(message => state.processes.some(process => process.id === message.receiver)));
      assert.ok(state.pendingSends.every(message => state.processes.find(process => process.id === message.sender)?.state === 'blocked'));
      assert.ok(state.pendingReceives.every(waiting => state.processes.find(process => process.id === waiting.processId)?.state === 'blocked'));
    }
  }
}

// System-call traces always return to user mode and descriptor positions/content remain valid.
let syscallCases = 0;
for (let trial = 0; trial < 30; trial += 1) {
  const trace = buildSystemCallTrace({ operations: [
    { name: 'open', path: '/tmp/output.txt' },
    { name: 'write', fd: 3, data: `payload-${trial}` },
    { name: 'open', path: '/tmp/output.txt' },
    { name: 'read', fd: 4, size: trial % 6 },
    { name: 'fork' },
    { name: 'exec', program: `worker-${trial}.py` }
  ] });
  syscallCases += 1;
  for (const frame of trace.frames) {
    assert.ok(frame.state.mode === 'user' || frame.state.mode === 'kernel');
    assert.equal(frame.state.timeline.at(-1)?.mode, frame.state.mode);
    assert.ok(frame.state.descriptors.every(descriptor => descriptor.position >= 0));
    if (frame.state.error) assert.equal(frame.state.mode, 'kernel');
  }
  const final = finalState(trace);
  assert.equal(final.mode, 'user');
  assert.equal(final.process.program, `worker-${trial}.py`);
  assert.equal(final.children.length, 1);
}

// Banker's snapshots: independently recompute the safety result and verify Available never mutates.
let bankerCases = 0;
for (let trial = 0; trial < 80; trial += 1) {
  const processes = 1 + random(6);
  const resources = 1 + random(4);
  const available = Array.from({ length: resources }, () => random(5));
  const allocation = Array.from({ length: processes }, () => Array.from({ length: resources }, () => random(4)));
  const maximum = allocation.map(row => row.map(value => value + random(5)));
  const need = maximum.map((row, i) => row.map((value, j) => value - allocation[i][j]));
  const work = [...available];
  const finish = Array(processes).fill(false);
  const sequence = [];
  let progress = true;
  while (sequence.length < processes && progress) {
    progress = false;
    for (let p = 0; p < processes; p += 1) {
      if (!finish[p] && need[p].every((value, r) => value <= work[r])) {
        for (let r = 0; r < resources; r += 1) work[r] += allocation[p][r];
        finish[p] = true;
        sequence.push(`P${p}`);
        progress = true;
      }
    }
  }
  const trace = buildDeadlocksTrace({ mode: 'banker', available, allocation, maximum });
  const final = finalState(trace);
  bankerCases += 1;
  assert.equal(final.safe, finish.every(Boolean));
  assert.deepEqual(final.need, need);
  assert.deepEqual(final.available, available);
  assert.deepEqual(final.work, work);
  assert.deepEqual(final.safeSequence, finish.every(Boolean) ? sequence : []);
  if (!finish.every(Boolean)) {
    for (let p = 0; p < processes; p += 1) {
      if (!finish[p]) assert.ok(need[p].some((value, r) => value > work[r]), 'no remaining process can finish with final Work');
    }
  }
  for (const frame of trace.frames) if (frame.state.available.length) assert.deepEqual(frame.state.available, available, 'Banker Available is an immutable input vector');
}

// File-system invariants for every allocation model across directory/file moves, deletes and storage ownership.
let fileSnapshots = 0;
for (const allocation of ['contiguous', 'linked', 'indexed']) {
  for (let trial = 0; trial < 12; trial += 1) {
    const operations = [
      { type: 'createDir', path: '/docs/work' },
      { type: 'createFile', path: '/docs/a.bin', size: 400 + random(1200) },
      { type: 'createFile', path: '/docs/work/b.bin', size: 400 + random(1200) },
      { type: 'rename', path: '/docs/a.bin', name: 'renamed.bin' },
      { type: 'move', path: '/docs/renamed.bin', destination: '/docs/work' },
      { type: 'createDir', path: '/archive' },
      { type: 'move', path: '/docs/work/b.bin', destination: '/archive' },
      { type: 'delete', path: '/docs/work/renamed.bin' },
      { type: 'delete', path: '/archive/b.bin' }
    ];
    const trace = buildFileSystemTrace({ allocation, blockCount: 32, operations });
    for (const { state } of trace.frames) {
      fileSnapshots += 1;
      const ids = new Set(state.nodes.map(node => node.id));
      assert.equal(ids.size, state.nodes.length);
      assert.equal(state.nodes.filter(node => node.parent === null).length, 1);
      const entries = new Set();
      const referencedBlocks = new Set();
      for (const node of state.nodes) {
        if (node.parent !== null) {
          assert.ok(ids.has(node.parent));
          assert.equal(state.nodes.find(parent => parent.id === node.parent)?.type, 'directory');
        }
        const siblingsKey = `${node.parent}:${node.name}`;
        assert.ok(!entries.has(siblingsKey));
        entries.add(siblingsKey);
        if (node.type !== 'file') continue;
        assert.equal(new Set(node.blocks).size, node.blocks.length);
        assert.equal(node.blocks.length, Math.ceil(node.size / 1024));
        for (let index = 0; index < node.blocks.length; index += 1) {
          const blockIndex = node.blocks[index];
          const block = state.blocks[blockIndex];
          referencedBlocks.add(blockIndex);
          assert.equal(block.owner, node.id);
          assert.equal(block.role, 'data');
          if (allocation === 'linked') assert.equal(block.next, node.blocks[index + 1] ?? null);
          if (allocation === 'contiguous' && index > 0) assert.equal(node.blocks[index], node.blocks[index - 1] + 1);
        }
        if (allocation === 'indexed') {
          assert.notEqual(node.indexBlock, undefined);
          referencedBlocks.add(node.indexBlock);
          assert.equal(state.blocks[node.indexBlock].owner, node.id);
          assert.equal(state.blocks[node.indexBlock].role, 'index');
        } else assert.equal(node.indexBlock, undefined);
      }
      for (const block of state.blocks) {
        if (block.owner !== null) assert.ok(referencedBlocks.has(block.index), 'every occupied storage block is referenced exactly once by its owning file');
        if (block.owner === null) {
          assert.equal(block.role, 'free');
          assert.equal(block.next, null);
        } else assert.ok(state.nodes.some(node => node.id === block.owner && node.type === 'file'));
      }
    }
  }
}

// Disk paths must start at the configured head, end at the final head, and sum to exact movement.
let diskCases = 0;
for (const algorithm of ['FCFS', 'SSTF', 'SCAN', 'C-SCAN', 'LOOK', 'C-LOOK']) {
  for (let trial = 0; trial < 30; trial += 1) {
    const cylinders = 20 + random(180);
    const head = random(cylinders);
    const requests = Array.from({ length: random(15) }, () => random(cylinders));
    const direction = random(2) ? 'right' : 'left';
    const trace = buildDiskTrace({ algorithm, cylinders, head, requests, direction });
    const final = finalState(trace);
    diskCases += 1;
    assert.deepEqual([...final.serviceOrder].sort((a, b) => a - b), [...requests].sort((a, b) => a - b));
    assert.equal(final.remaining.length, 0);
    let current = head;
    let movement = 0;
    const serviced = [];
    for (const move of final.path) {
      assert.equal(move.from, current);
      movement += Math.abs(move.to - move.from);
      current = move.to;
      if (move.kind === 'service') serviced.push(move.to);
      else assert.ok(move.kind === 'boundary' || move.kind === 'wrap');
    }
    assert.deepEqual(serviced, final.serviceOrder);
    assert.equal(final.totalMovement, movement);
    assert.equal(final.head, current);
  }
}

console.log('CODEVISUAL OS deterministic property tests passed.');
console.log(`Process snapshots: ${processFrames}; CPU snapshots: ${cpuFrames}; memory snapshots: ${memoryFrames}; paging snapshots: ${pagingFrames}; thread snapshots: ${threadFrames}; IPC snapshots: ${ipcFrames}; Banker matrices: ${bankerCases}; file-system snapshots: ${fileSnapshots}; disk cases: ${diskCases}; system-call cases: ${syscallCases}.`);

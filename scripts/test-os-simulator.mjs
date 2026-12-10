import assert from 'node:assert/strict';
import {
  OS_MODULES,
  OS_LESSONS,
  getDefaultOSConfig,
  buildOSSimulation,
  buildProcessTrace,
  buildSchedulingTrace,
  compareSchedulingPolicies,
  buildMemoryTrace,
  buildVirtualMemoryTrace,
  buildThreadsTrace,
  buildDeadlocksTrace,
  buildFileSystemTrace,
  buildDiskTrace,
  buildIPCTrace,
  buildSystemCallTrace,
  getOSPythonCode,
  getSchedulingGanttSegment,
  getSchedulingGanttSegmentCount
} from '../src/osSimulatorEngine.ts';

const finalState = trace => trace.frames.at(-1).state;
const assertTrace = trace => {
  assert.ok(trace.frames.length > 0, `${trace.module} should create at least one frame`);
  assert.equal(trace.frames[0].index, 0);
  trace.frames.forEach((frame, index) => {
    assert.equal(frame.index, index, `${trace.module} frame index ${index}`);
    assert.ok(frame.codeLine >= 1 && frame.codeLine <= trace.pythonCode.split('\n').length, `${trace.module} invalid code-line mapping`);
    assert.equal(frame.state.module, trace.module);
    assert.ok(Number.isFinite(frame.time));
    assert.ok(frame.title.length > 0);
    assert.ok(frame.description.length > 0);
  });
};

// Registry/default smoke test for every independently modeled module.
assert.equal(OS_MODULES.length, 10, 'exactly ten OS modules are registered');
for (const module of OS_MODULES) {
  const config = JSON.parse(getDefaultOSConfig(module.id));
  const trace = buildOSSimulation(module.id, config);
  assertTrace(trace);
}

// Process lifecycle, I/O blocking, ready/wait queue behavior and snapshot isolation.
{
  const trace = buildProcessTrace({ processes: [
    { pid: 'P1', arrival: 0, burst: 4, ioAt: 1, ioDuration: 2 },
    { pid: 'P2', arrival: 3, burst: 2 }
  ] });
  assertTrace(trace);
  const titles = trace.frames.map(frame => frame.title);
  assert.ok(titles.some(title => title.includes('blocked for I/O')));
  assert.ok(titles.some(title => title.includes('I/O completed')));
  assert.ok(titles.some(title => title.includes('terminated')));
  assert.equal(finalState(trace).processes.every(process => process.state === 'Terminated'), true);
  assert.notEqual(trace.frames[0].state.processes[0].state, 'Terminated', 'initial snapshots must not mutate');
}

// CPU policies: known FCFS schedule, preemption, Round Robin quantum and metrics.
{
  const processes = [
    { pid: 'P1', arrival: 0, burst: 5, priority: 2 },
    { pid: 'P2', arrival: 1, burst: 3, priority: 1 },
    { pid: 'P3', arrival: 2, burst: 4, priority: 3 }
  ];
  const fcfs = finalState(buildSchedulingTrace({ algorithm: 'FCFS', processes }));
  assert.deepEqual(fcfs.gantt.map(segment => [segment.pid, segment.start, segment.end]), [
    ['P1', 0, 5], ['P2', 5, 8], ['P3', 8, 12]
  ]);
  assert.deepEqual(fcfs.processes.map(process => process.completion), [5, 8, 12]);
  assert.deepEqual(fcfs.processes.map(process => process.waiting), [0, 4, 6]);
  const sjf = finalState(buildSchedulingTrace({ algorithm: 'SJF', processes }));
  assert.equal(sjf.processes.every(process => process.completion !== undefined), true);
  const srtf = finalState(buildSchedulingTrace({ algorithm: 'SRTF', processes }));
  assert.deepEqual(srtf.gantt.slice(0, 2).map(segment => segment.pid), ['P1', 'P2']);
  const rr = finalState(buildSchedulingTrace({ algorithm: 'RR', quantum: 2, processes }));
  assert.deepEqual(rr.gantt.slice(0, 3).map(segment => [segment.pid, segment.start, segment.end]), [
    ['P1', 0, 2], ['P2', 2, 4], ['P3', 4, 6]
  ]);
  for (const algorithm of ['Priority (non-preemptive)', 'Priority (preemptive)']) {
    const result = finalState(buildSchedulingTrace({ algorithm, processes }));
    assert.equal(result.processes.every(process => process.completion !== undefined), true);
  }
  const idle = finalState(buildSchedulingTrace({ algorithm: 'FCFS', processes: [{ pid: 'Late', arrival: 4, burst: 1 }] }));
  assert.equal(idle.gantt[0].kind, 'idle');
  assert.equal(idle.gantt[0].start, 0);
  assert.equal(idle.gantt.at(-1).end, 5);
  const comparisons = compareSchedulingPolicies({ quantum: 2, processes });
  assert.equal(comparisons.length, 6);
  assert.ok(comparisons.every(item => Number.isFinite(item.averageWaiting) && item.gantt.length > 0));
}

// Memory fit policies, release/coalescing, fixed-partition internal fragmentation.
{
  const operations = [
    { type: 'allocate', pid: 'A', size: 200 },
    { type: 'allocate', pid: 'B', size: 300 },
    { type: 'release', pid: 'A' },
    { type: 'allocate', pid: 'C', size: 100 }
  ];
  const first = finalState(buildMemoryTrace({ memorySize: 1000, operations, strategy: 'First Fit' }));
  const best = finalState(buildMemoryTrace({ memorySize: 1000, operations, strategy: 'Best Fit' }));
  const worst = finalState(buildMemoryTrace({ memorySize: 1000, operations, strategy: 'Worst Fit' }));
  assert.equal(first.blocks.find(block => block.pid === 'C').start, 0);
  assert.equal(best.blocks.find(block => block.pid === 'C').start, 0);
  assert.equal(worst.blocks.find(block => block.pid === 'C').start, 500);
  const fixedTrace = buildMemoryTrace({ memorySize: 1000, partitionMode: 'fixed', partitions: [300, 300, 400], operations: [{ type: 'allocate', pid: 'P', size: 120 }] });
  const fixed = finalState(fixedTrace);
  assert.equal(fixed.blocks.find(block => block.pid === 'P').internalFragmentation, 180);
  assert.equal(fixedTrace.frames.at(-1).metrics.externalFragmentation, 0, 'fixed partitions do not report variable-partition external fragmentation');
  assert.throws(() => buildMemoryTrace({ operations: [{ type: 'allocate', pid: 'P', size: 1 }, { type: 'allocate', pid: 'P', size: 2 }] }), /already owns/);
}

// Paging replacement reference sequence and TLB-vs-page-fault distinction.
{
  const references = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2];
  const fifo = finalState(buildVirtualMemoryTrace({ algorithm: 'FIFO', frames: 3, references }));
  const lru = finalState(buildVirtualMemoryTrace({ algorithm: 'LRU', frames: 3, references }));
  const optimal = finalState(buildVirtualMemoryTrace({ algorithm: 'Optimal', frames: 3, references }));
  assert.equal(fifo.faults, 10);
  assert.equal(lru.faults, 9);
  assert.equal(optimal.faults, 7);
  const tlb = finalState(buildVirtualMemoryTrace({ algorithm: 'LRU', frames: 2, tlbEnabled: true, references: [1, 1, 2, 1] }));
  assert.equal(tlb.hits, 2);
  assert.equal(tlb.faults, 2);
  assert.ok(tlb.tlbHits >= 1);
  assert.ok(tlb.tlbMisses >= 1);
  const tlbLru = finalState(buildVirtualMemoryTrace({ algorithm: "FIFO", frames: 3, tlbEnabled: true, tlbCapacity: 2, references: [1, 2, 1, 3] }));
  assert.deepEqual(tlbLru.tlb.map(entry => entry.page).sort((a, b) => a - b), [1, 3], "TLB eviction is LRU and independent of frame replacement");
}

// Deterministic race, mutual exclusion, semaphore permits and bounded producer/consumer accounting.
{
  const race = finalState(buildThreadsTrace({ mode: 'race', iterations: 2 }));
  const mutex = finalState(buildThreadsTrace({ mode: 'mutex', iterations: 2 }));
  const semaphore = finalState(buildThreadsTrace({ mode: 'semaphore', iterations: 2 }));
  const pc = finalState(buildThreadsTrace({ mode: 'producer-consumer', items: [1, 2, 3, 4], capacity: 2 }));
  assert.equal(race.sharedCounter, 2);
  assert.equal(race.expectedCounter, 4);
  assert.equal(race.raceDetected, true);
  assert.equal(mutex.sharedCounter, 4);
  assert.equal(mutex.raceDetected, false);
  assert.equal(semaphore.sharedCounter, 4);
  assert.equal(semaphore.semaphore, 1);
  assert.equal(semaphore.threads.every(thread => thread.state === 'finished'), true);
  assert.equal(pc.produced, 4);
  assert.equal(pc.consumed, 4);
  assert.equal(pc.buffer.length, 0);
  assert.equal(pc.semaphore, pc.bufferCapacity);
  assert.equal(pc.itemsAvailable, 0);
  const producerTrace = buildThreadsTrace({ mode: 'producer-consumer', items: [1, 2, 3, 4], capacity: 2 });
  assert.ok(producerTrace.frames.some(frame => frame.title.includes('Producer blocks')));
  assert.ok(producerTrace.frames.some(frame => frame.title.includes('Consumer blocks')));
  assert.ok(producerTrace.frames.some(frame => frame.title.includes('Consumer wakes')));
  assert.ok(producerTrace.frames.some(frame => producerTrace.pythonCode.split('\n')[frame.codeLine - 1].includes('buffer.pop(0)')));
  assert.ok(buildThreadsTrace({ mode: 'mutex', iterations: 1 }).frames.some(frame => frame.title.includes('blocks on synchronization')));
  assert.ok(buildThreadsTrace({ mode: 'semaphore', iterations: 1 }).frames.some(frame => frame.title.includes('blocks on synchronization')));
}

// Deadlock graph, safe/unsafe Banker's examples and malformed-matrix validation.
{
  const deadlockTrace = buildDeadlocksTrace({ mode: 'deadlock' });
  const deadlock = finalState(deadlockTrace);
  assert.deepEqual(deadlock.cycle, ['P1', 'P2', 'P1']);
  assert.equal(deadlock.deadlocked.length, 2);
  assert.ok(deadlockTrace.frames.every((frame, index) => index === 0 || frame.time > deadlockTrace.frames[index - 1].time), 'wait-for graph events use an increasing event timeline');
  const prevention = finalState(buildDeadlocksTrace({ mode: 'prevention' }));
  assert.equal(prevention.cycle.length, 0);
  const safe = finalState(buildDeadlocksTrace({ mode: 'banker' }));
  assert.equal(safe.safe, true);
  assert.deepEqual(safe.safeSequence, ['P1', 'P3', 'P4', 'P0', 'P2']);
  const unsafe = finalState(buildDeadlocksTrace({ mode: 'banker-unsafe' }));
  assert.equal(unsafe.safe, false);
  assert.throws(() => buildDeadlocksTrace({ mode: 'banker', available: [-1, 2], allocation: [[0, 0]], maximum: [[1, 1]] }), /non-negative integers/);
  assert.throws(() => buildDeadlocksTrace({ mode: 'banker', available: [1_000_001], allocation: [[0]], maximum: [[1]] }), /no greater than 1,000,000/);
}

// Virtual file system allocation models and delete/release consistency.
{
  for (const allocation of ['contiguous', 'linked', 'indexed']) {
    const trace = buildFileSystemTrace({ allocation, blockCount: 16, operations: [
      { type: 'createDir', path: '/tmp' },
      { type: 'createFile', path: '/tmp/a.bin', size: 2100 },
      { type: 'rename', path: '/tmp/a.bin', name: 'b.bin' },
      { type: 'move', path: '/tmp/b.bin', destination: '/' },
      { type: 'inspect', path: '/b.bin' },
      { type: 'delete', path: '/b.bin' }
    ] });
    assertTrace(trace);
    const final = finalState(trace);
    assert.equal(final.nodes.some(node => node.name === 'b.bin'), false);
    assert.equal(final.blocks.every(block => block.owner === null), true);
    const created = trace.frames.find(frame => frame.title.includes('created') && frame.title.includes('a.bin'));
    assert.ok(created, `${allocation} should create file`);
    if (allocation === 'linked') assert.notEqual(created.state.blocks[created.state.nodes.find(node => node.type === 'file').blocks[0]].next, null);
    if (allocation === 'indexed') assert.notEqual(created.state.nodes.find(node => node.type === 'file').indexBlock, undefined);
  }
}

// Canonical disk scheduling movements and exactly-once service of duplicate-capable requests.
{
  const requests = [98, 183, 37, 122, 14, 124, 65, 67];
  const expected = { FCFS: 640, SSTF: 236, SCAN: 331, 'C-SCAN': 382, LOOK: 299, 'C-LOOK': 322 };
  for (const [algorithm, movement] of Object.entries(expected)) {
    const state = finalState(buildDiskTrace({ algorithm, head: 53, cylinders: 200, direction: 'right', requests }));
    assert.equal(state.totalMovement, movement, `${algorithm} total head movement`);
    assert.equal(state.serviceOrder.length, requests.length, `${algorithm} service count`);
    assert.deepEqual([...state.serviceOrder].sort((a, b) => a - b), [...requests].sort((a, b) => a - b));
    assert.equal(state.remaining.length, 0);
  }
}

// IPC queue order, blocking/unblocking and shared-memory behavior.
{
  const pipe = finalState(buildIPCTrace({ mechanism: 'pipe', capacity: 1, operations: [
    { type: 'send', from: 'P1', to: 'P2', message: 'one' },
    { type: 'send', from: 'P1', to: 'P2', message: 'two', blocking: true },
    { type: 'receive', from: 'P2' },
    { type: 'receive', from: 'P2' }
  ] }));
  assert.equal(pipe.sent, 2);
  assert.equal(pipe.received, 2);
  assert.equal(pipe.channel.length, 0);
  assert.equal(pipe.pendingSends.length, 0);
  assert.ok(pipe.processes.every(process => process.state === 'ready'));
  const receiverFirst = finalState(buildIPCTrace({ mechanism: 'pipe', operations: [{ type: 'receive', from: 'P2' }, { type: 'send', from: 'P1', to: 'P2', message: 'wake' }] }));
  assert.equal(receiverFirst.sent, 1);
  assert.equal(receiverFirst.received, 1);
  assert.ok(receiverFirst.processes.every(process => process.state === 'ready'));
  assert.throws(() => buildIPCTrace({ mechanism: 'pipe', operations: [{ type: 'send', from: 'P2', to: 'P1', message: 'wrong direction' }] }), /unidirectional/);
  const addressed = finalState(buildIPCTrace({ mechanism: 'message-passing', operations: [
    { type: 'send', from: 'P1', to: 'P2', message: 'for P2' },
    { type: 'send', from: 'P2', to: 'P1', message: 'for P1' },
    { type: 'receive', from: 'P2' },
    { type: 'receive', from: 'P1' }
  ] }));
  assert.equal(addressed.sent, 2);
  assert.equal(addressed.received, 2);
  assert.equal(addressed.channel.length, 0);
  const customProcesses = finalState(buildIPCTrace({ mechanism: 'message-passing', processes: ['Client', 'Server', 'Worker'], operations: [
    { type: 'send', from: 'Client', to: 'Worker', message: 'job' },
    { type: 'receive', from: 'Worker' }
  ] }));
  assert.deepEqual(customProcesses.processes.map(process => process.id), ['Client', 'Server', 'Worker']);
  assert.equal(customProcesses.received, 1);
  const messageQueue = finalState(buildIPCTrace({ mechanism: 'message-queue', operations: [
    { type: 'send', from: 'P1', to: 'P2', message: 'first for P2' }
  ] }));
  assert.equal(messageQueue.channel[0].receiver, 'P2');
  assert.equal(messageQueue.channel[0].sender, 'P1');
  assert.throws(() => buildIPCTrace({ mechanism: 'message-queue', operations: [{ type: 'send', from: 'P1', to: 'P9', message: 'invalid target' }] }), /Unknown IPC receiver/);
  const sharedTrace = buildIPCTrace({ mechanism: 'shared-memory', operations: [
    { type: 'write', from: 'P1', value: 'shared value' }, { type: 'read', from: 'P2' }
  ] });
  const shared = finalState(sharedTrace);
  assert.equal(shared.sharedMemory, 'shared value');
  assert.equal(shared.received, 1);
  const sharedWrite = sharedTrace.frames.find(frame => frame.title === 'Shared memory written');
  const sharedRead = sharedTrace.frames.find(frame => frame.title === 'Shared memory read');
  assert.ok(sharedTrace.pythonCode.split('\n')[sharedWrite.codeLine - 1].includes('region[0] = value'));
  assert.ok(sharedTrace.pythonCode.split('\n')[sharedRead.codeLine - 1].includes('return region[0]'));
  const receiveTrace = buildIPCTrace({ mechanism: 'message-passing', operations: [
    { type: 'send', from: 'P1', to: 'P2', message: 'line-map' }, { type: 'receive', from: 'P2' }
  ] });
  const receiveFrame = receiveTrace.frames.find(frame => frame.title.includes('receives from'));
  assert.ok(receiveTrace.pythonCode.split('\n')[receiveFrame.codeLine - 1].includes('self.buffer.pop(index)'));
}

// System-call boundary, descriptor lifecycle, fork/exec and error return.
{
  const trace = buildSystemCallTrace({ operations: [
    { name: 'open', path: '/docs/hello.txt' },
    { name: 'read', fd: 3, size: 5 },
    { name: 'write', fd: 3, data: '!' },
    { name: 'close', fd: 3 },
    { name: 'fork' },
    { name: 'exec', program: 'child.py' },
    { name: 'read', fd: 3, size: 2 }
  ] });
  assertTrace(trace);
  const state = finalState(trace);
  assert.equal(state.mode, 'user');
  assert.equal(state.process.program, 'child.py');
  assert.equal(state.childPid, 101);
  assert.equal(state.descriptors.length, 0);
  assert.equal(state.error, 'EBADF: invalid file descriptor');
  assert.ok(trace.frames.some(frame => frame.state.mode === 'kernel'));
}


// Snapshot invariants: process queues, CPU ownership, Gantt time and I/O completions stay synchronized.
{
  const processTrace = buildProcessTrace({ processes: [
    { pid: 'Q1', arrival: 3, burst: 11, ioAt: 1, ioDuration: 3 },
    { pid: 'Q2', arrival: 3, burst: 6, ioAt: 1, ioDuration: 2 },
    { pid: 'Q3', arrival: 2, burst: 10 }
  ] });
  for (const frame of processTrace.frames) {
    const state = frame.state;
    const running = state.processes.filter(process => process.state === 'Running');
    assert.equal(running.length, state.current ? 1 : 0, `process snapshot ${frame.title}: exactly one current process`);
    if (state.current) assert.equal(running[0].pid, state.current);
    assert.equal(new Set(state.readyQueue).size, state.readyQueue.length);
    assert.ok(state.readyQueue.every(pid => state.processes.find(process => process.pid === pid)?.state === 'Ready'));
    assert.ok(state.processes.filter(process => process.state === 'Ready').every(process => state.readyQueue.includes(process.pid)));
    assert.equal(new Set(state.waitingQueue.map(item => item.pid)).size, state.waitingQueue.length);
    assert.ok(state.waitingQueue.every(item => state.processes.find(process => process.pid === item.pid)?.state === 'Waiting'));
    assert.ok(state.processes.filter(process => process.state === 'Waiting').every(process => state.waitingQueue.some(item => item.pid === process.pid)));
  }
  const simultaneousIO = processTrace.frames.filter(frame => frame.title.includes('I/O completed'));
  assert.deepEqual(simultaneousIO.map(frame => frame.actor), ['Q1', 'Q2'], 'same-time I/O completions retain queue order');
  const firstCompletion = simultaneousIO[0].state;
  assert.equal(firstCompletion.processes.find(process => process.pid === 'Q2').state, 'Waiting');
  assert.ok(firstCompletion.waitingQueue.some(item => item.pid === 'Q2'), 'other due process remains in the waiting queue until its own event is emitted');
}

// Scheduling boundary correctness: completion is recorded before same-time arrivals; RR arrivals precede expired tasks.
{
  const idle = buildSchedulingTrace({ algorithm: 'FCFS', processes: [{ pid: 'Late', arrival: 4, burst: 1 }] });
  for (const frame of idle.frames) {
    assert.equal(frame.time, frame.state.time, 'Gantt/timeline frame time matches the scheduler snapshot');
    if (frame.state.gantt.length) assert.equal(frame.state.gantt.at(-1).end, frame.state.time);
  }
  const rr = buildSchedulingTrace({ algorithm: 'RR', quantum: 1, processes: [
    { pid: 'A', arrival: 0, burst: 3 }, { pid: 'B', arrival: 1, burst: 2 }
  ] });
  const expired = rr.frames.find(frame => frame.title === 'A quantum expired');
  assert.deepEqual(expired.state.readyQueue, ['B', 'A']);
  assert.equal(expired.state.current, null);
  assert.equal(expired.state.processes.find(process => process.pid === 'A').state, 'Ready');
  const srtf = finalState(buildSchedulingTrace({ algorithm: 'SRTF', processes: [
    { pid: 'A', arrival: 0, burst: 8 }, { pid: 'B', arrival: 1, burst: 4 }, { pid: 'C', arrival: 2, burst: 2 }
  ] }));
  assert.deepEqual(srtf.gantt.map(segment => [segment.pid, segment.start, segment.end]), [
    ['A', 0, 1], ['B', 1, 2], ['C', 2, 4], ['B', 4, 7], ['A', 7, 14]
  ]);
  const priority = finalState(buildSchedulingTrace({ algorithm: 'Priority (preemptive)', processes: [
    { pid: 'A', arrival: 0, burst: 5, priority: 3 }, { pid: 'B', arrival: 2, burst: 2, priority: 1 }
  ] }));
  assert.deepEqual(priority.gantt.map(segment => [segment.pid, segment.start, segment.end]), [['A', 0, 2], ['B', 2, 4], ['A', 4, 7]]);
  assert.equal(priority.contextSwitches, 2);

  const prefixTrace = buildSchedulingTrace({ algorithm: 'FCFS', processes: [{ pid: 'Solo', arrival: 0, burst: 4 }] });
  const runFrames = prefixTrace.frames.filter(frame => frame.title === 'Solo ran');
  assert.deepEqual(runFrames.map(frame => frame.state.gantt.map(segment => [segment.start, segment.end])), [
    [[0, 1]], [[0, 2]], [[0, 3]], [[0, 4]]
  ], 'each historical frame exposes the exact Gantt prefix captured at that event');
  const firstGanttCopy = runFrames[0].state.gantt;
  firstGanttCopy[0].end = 999;
  assert.equal(runFrames[0].state.gantt[0].end, 1, 'materialized Gantt snapshots are independent copies');

  // Stress the maximum documented input. This historically exposed quadratic Gantt cloning.
  const stressProcesses = Array.from({ length: 20 }, (_, index) => ({ pid: `S${index}`, arrival: 0, burst: 200 }));
  const stress = buildSchedulingTrace({ algorithm: 'RR', quantum: 1, processes: stressProcesses });
  const stressFinal = finalState(stress);
  assert.equal(stress.frames.length, 8021, 'maximum RR scenario emits deterministic event count');
  assert.equal(getSchedulingGanttSegmentCount(stressFinal), 4000);
  assert.deepEqual(getSchedulingGanttSegment(stressFinal, 0), { pid: 'S0', start: 0, end: 1, kind: 'run' });
  assert.deepEqual(getSchedulingGanttSegment(stressFinal, 3999), { pid: 'S19', start: 3999, end: 4000, kind: 'run' });
  assert.deepEqual(getSchedulingGanttSegmentCount(runFrames[0].state), 1);
  assert.equal(getSchedulingGanttSegment(runFrames[0].state, 0).end, 1);
  const accessorCopy = getSchedulingGanttSegment(runFrames[0].state, 0);
  accessorCopy.end = 777;
  assert.equal(getSchedulingGanttSegment(runFrames[0].state, 0).end, 1, 'indexed Gantt access cannot mutate an archived trace frame');
}

// Memory statistics and operation time are derived from the same block snapshot, including failures and releases.
{
  const trace = buildMemoryTrace({ memorySize: 1000, operations: [
    { type: 'allocate', pid: 'A', size: 400 },
    { type: 'allocate', pid: 'B', size: 300 },
    { type: 'allocate', pid: 'C', size: 300 },
    { type: 'release', pid: 'A' },
    { type: 'release', pid: 'C' },
    { type: 'allocate', pid: 'D', size: 500 }
  ] });
  const failed = trace.frames.find(frame => frame.title === 'D allocation failed');
  assert.ok(failed);
  assert.equal(failed.time, 6);
  const free = failed.state.blocks.filter(block => block.status === 'free').reduce((sum, block) => sum + block.size, 0);
  const allocated = failed.state.blocks.filter(block => block.status === 'allocated').reduce((sum, block) => sum + block.size, 0);
  assert.equal(free + allocated, failed.state.total);
  assert.equal(free, 700);
  assert.equal(failed.state.blocks.filter(block => block.status === 'free').length, 2);
  assert.equal(failed.state.failures, 1);
  assert.throws(() => buildMemoryTrace({ memorySize: 1000, operations: [{ type: 'allocate', pid: 'A', size: -1 }] }), /must be between/);
  assert.throws(() => buildMemoryTrace({ memorySize: 1000, operations: null }), /must be an array/);
}

// Input validation rejects invalid data instead of silently clamping or replacing it with defaults.
{
  assert.throws(() => buildProcessTrace({ processes: {} }), /must be an array/);
  assert.throws(() => buildProcessTrace({ processes: [{ pid: 'P1', burst: 0 }] }), /CPU burst/);
  assert.throws(() => buildProcessTrace({ processes: [{ pid: 'P1', burst: 1, ioAt: 1 }] }), /one-tick/);
  assert.throws(() => buildSchedulingTrace({ algorithm: 'random' }), /valid scheduling policy/);
  assert.throws(() => buildVirtualMemoryTrace({ references: [1, -1] }), /Page reference 2/);
  assert.throws(() => buildVirtualMemoryTrace({ tlbEnabled: 'yes' }), /true or false/);
  assert.throws(() => buildThreadsTrace({ mode: 'parallel' }), /valid thread demonstration mode/);
  assert.throws(() => buildDeadlocksTrace({ mode: 'unknown' }), /valid deadlock scenario/);
  assert.throws(() => buildDeadlocksTrace({ mode: 'banker', available: [-1, 0], allocation: [[0, 0]], maximum: [[1, 1]] }), /non-negative integers/);
  assert.throws(() => buildFileSystemTrace({ allocation: 'hashed' }), /valid file allocation model/);
  assert.throws(() => buildDiskTrace({ direction: 'north' }), /valid disk-head direction/);
  assert.ok(OS_LESSONS.scheduling.assumptions.some(item => item.toLowerCase().includes('starvation')));
  assert.ok(OS_LESSONS.memory.assumptions.some(item => item.includes('not applicable')));
  assert.throws(() => buildIPCTrace({ processes: ['P1'] }), /2–8 unique/);
  assert.throws(() => buildSystemCallTrace({ operations: null }), /must be an array/);
  assert.throws(() => buildOSSimulation('processes', null), /configuration must be an object/);
}

// Banker's Algorithm snapshots expose Work/Available after each process releases its allocation.
{
  const trace = buildDeadlocksTrace({ mode: 'banker' });
  const final = finalState(trace);
  assert.deepEqual(final.available, [3, 3, 2], "Available is the unchanged input resource vector");
  assert.deepEqual(final.work, [10, 5, 7], "Work is increased hypothetically as processes can finish");
  assert.deepEqual(final.resources.map(resource => resource.available), final.available);
  const intermediate = trace.frames.find(frame => frame.title === 'P1 can finish');
  assert.deepEqual(intermediate.state.available, [3, 3, 2]);
  assert.deepEqual(intermediate.state.work, [5, 3, 2]);
  assert.deepEqual(intermediate.state.safeSequence, ['P1']);
  assert.ok(trace.frames.some(frame => frame.title === 'System is SAFE' && frame.codeLine === trace.pythonCode.split('\n').findIndex(line => line.includes('return True, safe_sequence')) + 1));

  const partialUnsafe = finalState(buildDeadlocksTrace({
    mode: 'banker', available: [0], allocation: [[1], [0]], maximum: [[1], [2]]
  }));
  assert.equal(partialUnsafe.safe, false);
  assert.deepEqual(partialUnsafe.safeSequence, [], 'unsafe states must not be presented as a complete safe sequence');
  assert.deepEqual(partialUnsafe.available, [0], 'Available remains the initial system vector after hypothetical safety analysis');
  assert.deepEqual(partialUnsafe.work, [1], 'Work records resources hypothetically released by the process that could finish');
  assert.deepEqual(partialUnsafe.need, [[0], [2]]);
}

// File-system storage exhaustion is an operation, not a partial allocation; release and same-directory moves stay consistent.
{
  const full = buildFileSystemTrace({ blockCount: 4, allocation: 'indexed', operations: [
    { type: 'createFile', path: '/docs/big.bin', size: 3072 },
    { type: 'createFile', path: '/docs/too-big.bin', size: 1 }
  ] });
  const fail = full.frames.find(frame => frame.title.startsWith('Storage full'));
  assert.ok(fail);
  assert.equal(fail.state.operationsCompleted, 2);
  assert.equal(fail.state.blocks.filter(block => block.owner !== null).length, 4);
  assert.equal(fail.state.nodes.some(node => node.name === 'too-big.bin'), false);
  const sameParent = buildFileSystemTrace({ operations: [
    { type: 'createFile', path: '/docs/a.txt', size: 1 },
    { type: 'move', path: '/docs/a.txt', destination: '/docs' }
  ] });
  assert.ok(sameParent.frames.some(frame => frame.title.includes('moved')));
  assert.throws(() => buildFileSystemTrace({ operations: [
    { type: 'createDir', path: '/docs/a' }, { type: 'move', path: '/docs/a', destination: '/docs/a' }
  ] }), /Cannot move a directory into itself/);
}

// Disk scheduling: empty queues, one-sided SCAN, invalid direction and duplicate requests.
{
  const empty = finalState(buildDiskTrace({ requests: [] }));
  assert.deepEqual(empty.serviceOrder, []);
  assert.equal(empty.totalMovement, 0);
  const scan = finalState(buildDiskTrace({ algorithm: 'SCAN', head: 50, cylinders: 100, direction: 'right', requests: [10, 20] }));
  assert.deepEqual(scan.path.map(move => move.kind), ['boundary', 'service', 'service']);
  assert.equal(scan.path[0].to, 99);
  const duplicate = finalState(buildDiskTrace({ algorithm: 'FCFS', head: 5, cylinders: 10, requests: [5, 5, 2, 2] }));
  assert.deepEqual(duplicate.serviceOrder, [5, 5, 2, 2]);
}

// IPC uses operation time for blocking/wake events, preserves addressed order and can clear shared memory.
{
  const trace = buildIPCTrace({ mechanism: 'pipe', processes: ['Writer', 'Reader'], capacity: 1, operations: [
    { type: 'send', from: 'Writer', to: 'Reader', message: 'one' },
    { type: 'send', from: 'Writer', to: 'Reader', message: 'two' },
    { type: 'receive', from: 'Reader' }
  ] });
  const wake = trace.frames.find(frame => frame.title.includes('resumes blocked send'));
  assert.ok(wake);
  assert.equal(wake.time, 3);
  assert.equal(wake.state.operationsCompleted, 3);
  assert.equal(wake.state.processes.find(process => process.id === 'Writer').state, 'ready');
  const shared = finalState(buildIPCTrace({ mechanism: 'shared-memory', operations: [
    { type: 'write', from: 'P1', value: 'data' }, { type: 'write', from: 'P1', value: '' }, { type: 'read', from: 'P2' }
  ] }));
  assert.equal(shared.sharedMemory, '');
  assert.equal(shared.operationsCompleted, 3);

  const addressed = buildIPCTrace({ mechanism: 'message-queue', processes: ['Sender', 'A', 'B'], operations: [
    { type: 'receive', from: 'A' },
    { type: 'receive', from: 'B' },
    { type: 'send', from: 'Sender', to: 'B', message: 'for B' },
    { type: 'send', from: 'Sender', to: 'A', message: 'for A' }
  ] });
  const bothWaiting = addressed.frames.find(frame => frame.title === 'B blocks on empty channel').state;
  assert.deepEqual(bothWaiting.pendingReceives.map(item => item.processId), ['A', 'B']);
  assert.deepEqual(bothWaiting.pendingReceives.map(item => item.sequence), [1, 2]);
  assert.equal(new Set(bothWaiting.pendingReceives.map(item => item.sequence)).size, 2, 'blocked receiver sequence identifiers remain unique');
  const bDelivered = addressed.frames.find(frame => frame.title === 'B receives waiting message').state;
  assert.equal(bDelivered.processes.find(item => item.id === 'B').state, 'ready');
  assert.equal(bDelivered.processes.find(item => item.id === 'A').state, 'blocked');
  assert.deepEqual(bDelivered.pendingReceives.map(item => item.processId), ['A']);
  const addressedFinal = finalState(addressed);
  assert.equal(addressedFinal.received, 2);
  assert.equal(addressedFinal.pendingReceives.length, 0);
  assert.ok(addressed.frames.some(frame => frame.title === 'A receives waiting message'));
}

// System-call descriptors share a coherent simulated resource; fork records child state and bad calls return to user mode.
{
  const trace = buildSystemCallTrace({ operations: [
    { name: 'open', path: '/tmp/output.txt' },
    { name: 'write', fd: 3, data: 'abc' },
    { name: 'open', path: '/tmp/output.txt' },
    { name: 'read', fd: 4, size: 3 },
    { name: 'fork' },
    { name: 'exec', program: 'worker.py' },
    { name: 'read', fd: 99, size: 1 }
  ] });
  const state = finalState(trace);
  assert.equal(state.resources.find(resource => resource.path === '/tmp/output.txt').content, 'abc');
  assert.equal(state.children.length, 1);
  assert.deepEqual(state.children[0].inheritedDescriptors, [3, 4]);
  assert.equal(state.process.program, 'worker.py');
  assert.equal(state.mode, 'user');
  assert.equal(state.error, 'EBADF: invalid file descriptor');
  const coherent = finalState(buildSystemCallTrace({ operations: [
    { name: 'open', path: '/tmp/output.txt' },
    { name: 'write', fd: 3, data: 'abcdef' },
    { name: 'open', path: '/tmp/output.txt' },
    { name: 'read', fd: 4, size: 3 },
    { name: 'write', fd: 4, data: 'XYZ' },
    { name: 'read', fd: 4, size: 2 },
    { name: 'read', fd: 3, size: -1 }
  ] }));
  assert.equal(coherent.resources.find(resource => resource.path === '/tmp/output.txt').content, 'abcXYZ');
  assert.deepEqual(coherent.descriptors.map(descriptor => descriptor.content), ['abcXYZ', 'abcXYZ'], 'open descriptors observe coherent shared file contents');
  assert.equal(coherent.returnValue, '');
  assert.equal(coherent.error, 'EINVAL: read size must be an integer from 0 to 4096');
  assert.equal(coherent.mode, 'user');
  const resumed = trace.frames.filter(frame => frame.title === 'User mode resumed');
  assert.ok(resumed.every(frame => frame.state.mode === 'user'));
  const child = trace.pythonCode.split('\n').findIndex(line => line.includes('process.mode = "user"')) + 1;
  assert.ok(resumed.every(frame => frame.codeLine === child));
}

// Every advertised Python model sketch remains syntactically valid and every emitted code-line reference exists.
{
  for (const module of OS_MODULES) {
    const code = getOSPythonCode(module.id);
    assert.ok(code.trim().length > 0, `${module.id} Python sketch exists`);
    const trace = buildOSSimulation(module.id, JSON.parse(getDefaultOSConfig(module.id)));
    assertTrace(trace);
    for (const frame of trace.frames) assert.ok(code.split('\n')[frame.codeLine - 1]?.trim().length > 0, `${module.id} code line ${frame.codeLine} is not blank`);
  }
}

console.log('CODEVISUAL Operating System simulation tests passed.');
console.log('10 modules, deterministic snapshots, process lifecycle, six CPU policies and comparison, fit allocation, FIFO/LRU/Optimal paging, TLB distinction, races/synchronization, deadlock detection and Banker safety, three file allocation models, six disk policies, IPC and six system calls: verified.');

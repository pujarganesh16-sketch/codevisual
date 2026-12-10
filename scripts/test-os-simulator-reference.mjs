import assert from 'node:assert/strict';
import {
  buildSchedulingTrace,
  buildMemoryTrace,
  buildVirtualMemoryTrace,
  buildDiskTrace
} from '../src/osSimulatorEngine.ts';

let seed = 0x7a51c3d9;
const random = max => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed % max;
};

function referenceSchedule(input, policy, quantum) {
  const processes = input.map((process, index) => ({
    ...process, index, remaining: process.burst, firstStart: null,
    completion: null, turnaround: 0, waiting: 0, response: 0
  }));
  let time = 0;
  let current = null;
  let ready = [];
  const arrived = new Set();
  let quantumUsed = 0;
  let lastPid = null;
  let contextSwitches = 0;
  let busyTime = 0;
  const gantt = [];

  const enqueueArrivals = () => {
    for (const process of processes) {
      if (!arrived.has(process.pid) && process.arrival <= time) {
        arrived.add(process.pid);
        ready.push(process);
      }
    }
  };
  const priority = process => policy === 'SJF' ? process.burst
    : policy === 'SRTF' ? process.remaining
      : policy.startsWith('Priority') ? process.priority : process.arrival;
  const compare = (a, b) => priority(a) - priority(b)
    || a.arrival - b.arrival || a.index - b.index || a.pid.localeCompare(b.pid);
  const appendGantt = (pid, kind, start, end) => {
    const previous = gantt.at(-1);
    if (previous && previous.pid === pid && previous.kind === kind && previous.end === start) previous.end = end;
    else gantt.push({ pid, start, end, kind });
  };

  let guard = 0;
  while (processes.some(process => process.completion === null) && guard++ < 5000) {
    enqueueArrivals();
    const preemptive = policy === 'SRTF' || policy === 'Priority (preemptive)';
    let chosen = null;
    if (policy === 'RR' && current) chosen = current;
    else if (!preemptive && current) chosen = current;
    else {
      const candidates = (current ? [...ready, current] : [...ready]).filter(process => process.remaining > 0);
      if (policy !== 'RR') candidates.sort(compare);
      chosen = candidates[0] ?? null;
    }

    if (current && chosen !== current) {
      if (!ready.includes(current)) ready.push(current);
      current = null;
    }
    if (chosen) {
      ready = ready.filter(process => process !== chosen);
      if (policy === 'RR' && !current) quantumUsed = 0;
    }
    if (!chosen) {
      current = null;
      appendGantt(null, 'idle', time, time + 1);
      time += 1;
      continue;
    }

    if (lastPid && lastPid !== chosen.pid) contextSwitches += 1;
    if (chosen.firstStart === null) {
      chosen.firstStart = time;
      chosen.response = time - chosen.arrival;
    }
    current = chosen;
    chosen.remaining -= 1;
    time += 1;
    busyTime += 1;
    if (policy === 'RR') quantumUsed += 1;
    lastPid = chosen.pid;
    appendGantt(chosen.pid, 'run', time - 1, time);

    if (chosen.remaining === 0) {
      chosen.completion = time;
      chosen.turnaround = time - chosen.arrival;
      chosen.waiting = chosen.turnaround - chosen.burst;
      chosen.response = chosen.firstStart - chosen.arrival;
      current = null;
      quantumUsed = 0;
      enqueueArrivals();
    } else {
      // The simulator's documented RR boundary rule admits arrivals before re-queueing the expired process.
      enqueueArrivals();
      if (policy === 'RR' && quantumUsed >= quantum) {
        current = null;
        if (!ready.includes(chosen)) ready.push(chosen);
        quantumUsed = 0;
      }
    }
  }
  assert.ok(guard < 5000, 'reference scheduler must terminate');
  return { processes, gantt, time, busyTime, contextSwitches };
}

function referencePaging(references, capacity, algorithm) {
  const frames = Array.from({ length: capacity }, (_, frame) => ({ frame, page: null, loadedAt: -1, lastUsed: -1 }));
  let hits = 0;
  let faults = 0;
  let replacements = 0;
  for (let index = 0; index < references.length; index += 1) {
    const page = references[index];
    let frame = frames.find(item => item.page === page);
    if (frame) {
      hits += 1;
      frame.lastUsed = index;
      continue;
    }
    faults += 1;
    frame = frames.find(item => item.page === null);
    if (!frame) {
      const nextUse = candidate => {
        const offset = references.slice(index + 1).indexOf(candidate);
        return offset < 0 ? Number.POSITIVE_INFINITY : offset;
      };
      if (algorithm === 'FIFO') frame = frames.reduce((a, b) => a.loadedAt <= b.loadedAt ? a : b);
      else if (algorithm === 'LRU') frame = frames.reduce((a, b) => a.lastUsed <= b.lastUsed ? a : b);
      else frame = frames.reduce((a, b) => nextUse(a.page) >= nextUse(b.page) ? a : b);
      replacements += 1;
    }
    frame.page = page;
    frame.loadedAt = index;
    frame.lastUsed = index;
  }
  return { frames, hits, faults, replacements };
}

function referenceMemory(total, strategy, operations, fixed, partitions) {
  const blocks = [];
  let address = 0;
  for (const size of fixed ? partitions : [total]) {
    blocks.push({ start: address, size, status: 'free', pid: null, requested: 0, internal: 0 });
    address += size;
  }
  if (address < total) blocks.push({ start: address, size: total - address, status: 'free', pid: null, requested: 0, internal: 0 });

  for (const operation of operations) {
    if (operation.type === 'release') {
      const block = blocks.find(item => item.pid === operation.pid);
      if (block) {
        Object.assign(block, { status: 'free', pid: null, requested: 0, internal: 0 });
        if (!fixed) {
          const merged = [];
          for (const item of blocks) {
            const prior = merged.at(-1);
            if (prior?.status === 'free' && item.status === 'free') prior.size += item.size;
            else merged.push({ ...item });
          }
          blocks.splice(0, blocks.length, ...merged);
        }
      }
      continue;
    }
    let candidates = blocks.map((block, index) => ({ block, index }))
      .filter(item => item.block.status === 'free' && item.block.size >= operation.size);
    if (!candidates.length) continue;
    let selected = candidates[0];
    if (strategy === 'Best Fit') selected = candidates.reduce((a, b) => b.block.size < a.block.size ? b : a);
    if (strategy === 'Worst Fit') selected = candidates.reduce((a, b) => b.block.size > a.block.size ? b : a);
    const block = selected.block;
    if (fixed) {
      Object.assign(block, { status: 'allocated', pid: operation.pid, requested: operation.size, internal: block.size - operation.size });
    } else {
      const replacement = [{ start: block.start, size: operation.size, status: 'allocated', pid: operation.pid, requested: operation.size, internal: 0 }];
      if (block.size > operation.size) replacement.push({ start: block.start + operation.size, size: block.size - operation.size, status: 'free', pid: null, requested: 0, internal: 0 });
      blocks.splice(selected.index, 1, ...replacement);
    }
    let cursor = 0;
    for (const item of blocks) { item.start = cursor; cursor += item.size; }
  }
  return blocks;
}

function referenceDisk(head, cylinders, requests, algorithm, direction) {
  if (algorithm === 'FCFS') return { order: [...requests], path: requests.map(target => ({ target, kind: 'service' })) };
  if (algorithm === 'SSTF') {
    const remaining = [...requests];
    const path = [];
    let current = head;
    while (remaining.length) {
      const target = remaining.reduce((best, value) => Math.abs(value - current) < Math.abs(best - current)
        || (Math.abs(value - current) === Math.abs(best - current) && value < best) ? value : best);
      path.push({ target, kind: 'service' });
      remaining.splice(remaining.indexOf(target), 1);
      current = target;
    }
    return { order: path.map(item => item.target), path };
  }
  const sorted = [...requests].sort((a, b) => a - b);
  const right = sorted.filter(value => value >= head);
  const left = sorted.filter(value => value < head);
  const first = direction === 'right' ? right : left;
  const second = direction === 'right' ? left : right;
  const firstOrder = direction === 'right' ? [...first].sort((a, b) => a - b) : [...first].sort((a, b) => b - a);
  const reverseSweepOrder = direction === 'right' ? [...second].sort((a, b) => b - a) : [...second].sort((a, b) => a - b);
  const circularSweepOrder = direction === 'right' ? [...second].sort((a, b) => a - b) : [...second].sort((a, b) => b - a);
  const path = firstOrder.map(target => ({ target, kind: 'service' }));
  if (algorithm === 'SCAN') {
    const boundary = direction === 'right' ? cylinders - 1 : 0;
    if ((path.at(-1)?.target ?? head) !== boundary) path.push({ target: boundary, kind: 'boundary' });
    path.push(...reverseSweepOrder.map(target => ({ target, kind: 'service' })));
  } else if (algorithm === 'C-SCAN' && second.length) {
    const boundary = direction === 'right' ? cylinders - 1 : 0;
    if ((path.at(-1)?.target ?? head) !== boundary) path.push({ target: boundary, kind: 'boundary' });
    const wrap = direction === 'right' ? 0 : cylinders - 1;
    if ((path.at(-1)?.target ?? head) !== wrap) path.push({ target: wrap, kind: 'wrap' });
    path.push(...circularSweepOrder.map(target => ({ target, kind: 'service' })));
  } else if (algorithm === 'C-LOOK' && second.length) {
    const wrap = direction === 'right' ? Math.min(...second) : Math.max(...second);
    if ((path.at(-1)?.target ?? head) !== wrap) path.push({ target: wrap, kind: 'wrap' });
    path.push(...circularSweepOrder.map(target => ({ target, kind: 'service' })));
  } else {
    path.push(...reverseSweepOrder.map(target => ({ target, kind: 'service' })));
  }
  return { order: path.filter(item => item.kind === 'service').map(item => item.target), path };
}

const policies = ['FCFS', 'SJF', 'SRTF', 'RR', 'Priority (preemptive)', 'Priority (non-preemptive)'];
for (let trial = 0; trial < 600; trial += 1) {
  const processes = Array.from({ length: 1 + random(7) }, (_, index) => ({
    pid: `P${index}`, arrival: random(12), burst: 1 + random(10), priority: random(6)
  }));
  const algorithm = policies[random(policies.length)];
  const quantum = 1 + random(5);
  const actual = buildSchedulingTrace({ processes, algorithm, quantum }).frames.at(-1).state;
  const expected = referenceSchedule(processes, algorithm, quantum);
  for (const process of actual.processes) {
    const reference = expected.processes.find(item => item.pid === process.pid);
    assert.equal(process.completion, reference.completion, `${algorithm} completion ${process.pid}`);
    assert.equal(process.turnaround, reference.turnaround, `${algorithm} turnaround ${process.pid}`);
    assert.equal(process.waiting, reference.waiting, `${algorithm} waiting ${process.pid}`);
    assert.equal(process.response, reference.response, `${algorithm} response ${process.pid}`);
  }
  assert.deepEqual(actual.gantt, expected.gantt, `${algorithm} Gantt chart`);
  assert.equal(actual.time, expected.time);
  assert.equal(actual.busyTime, expected.busyTime);
  assert.equal(actual.contextSwitches, expected.contextSwitches);
}

for (let trial = 0; trial < 300; trial += 1) {
  const references = Array.from({ length: 1 + random(50) }, () => random(14));
  const capacity = 1 + random(7);
  const algorithm = ['FIFO', 'LRU', 'Optimal'][random(3)];
  const actual = buildVirtualMemoryTrace({ references, frames: capacity, algorithm, tlbEnabled: random(2) === 1, tlbCapacity: 1 + random(6) }).frames.at(-1).state;
  const expected = referencePaging(references, capacity, algorithm);
  assert.equal(actual.hits, expected.hits);
  assert.equal(actual.faults, expected.faults);
  assert.equal(actual.replacements, expected.replacements);
  assert.deepEqual(actual.frames.map(frame => frame.page), expected.frames.map(frame => frame.page));
}

for (let trial = 0; trial < 240; trial += 1) {
  const total = 1024;
  const fixed = random(2) === 1;
  const partitions = fixed ? [128, 256, 256, 384] : [];
  const strategy = ['First Fit', 'Best Fit', 'Worst Fit'][random(3)];
  const operations = [];
  const allocated = [];
  for (let index = 0; index < 18; index += 1) {
    if (allocated.length && random(3) === 0) operations.push({ type: 'release', pid: allocated.splice(random(allocated.length), 1)[0] });
    else {
      const pid = `M${trial}-${index}`;
      operations.push({ type: 'allocate', pid, size: 1 + random(400) });
      allocated.push(pid);
    }
  }
  const actual = buildMemoryTrace({ memorySize: total, partitionMode: fixed ? 'fixed' : 'variable', partitions, strategy, operations }).frames.at(-1).state;
  const expected = referenceMemory(total, strategy, operations, fixed, partitions);
  assert.deepEqual(actual.blocks.map(({ start, size, status, pid, requested, internalFragmentation }) => ({
    start, size, status, pid: pid ?? null, requested: requested ?? 0, internal: internalFragmentation ?? 0
  })), expected.map(({ start, size, status, pid, requested, internal }) => ({ start, size, status, pid, requested, internal })));
}

const diskPolicies = ['FCFS', 'SSTF', 'SCAN', 'C-SCAN', 'LOOK', 'C-LOOK'];
for (let trial = 0; trial < 600; trial += 1) {
  const cylinders = 2 + random(200);
  const head = random(cylinders);
  const requests = Array.from({ length: random(16) }, () => random(cylinders));
  const algorithm = diskPolicies[random(diskPolicies.length)];
  const direction = random(2) ? 'right' : 'left';
  const actual = buildDiskTrace({ cylinders, head, requests, algorithm, direction }).frames.at(-1).state;
  const expected = referenceDisk(head, cylinders, requests, algorithm, direction);
  assert.deepEqual(actual.serviceOrder, expected.order, `${algorithm} service order; head=${head}, cylinders=${cylinders}, direction=${direction}, requests=${JSON.stringify(requests)}`);
  assert.deepEqual(actual.path.map(move => ({ target: move.to, kind: move.kind })), expected.path, `${algorithm} movement path; head=${head}, cylinders=${cylinders}, direction=${direction}, requests=${JSON.stringify(requests)}`);
  assert.equal(actual.totalMovement, actual.path.reduce((sum, move) => sum + Math.abs(move.to - move.from), 0));
}

console.log('CODEVISUAL independent OS reference tests passed.');
console.log('600 randomized CPU schedules across six policies; 300 FIFO/LRU/Optimal page-replacement cases; 240 First/Best/Worst Fit memory workloads; 600 FCFS/SSTF/SCAN/C-SCAN/LOOK/C-LOOK disk traces. Independent reference calculations matched every final state and Gantt/path result.');

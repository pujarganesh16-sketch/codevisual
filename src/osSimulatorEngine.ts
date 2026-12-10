export type OSModuleId =
  | "processes" | "scheduling" | "memory" | "virtual-memory" | "threads"
  | "deadlocks" | "files" | "disk" | "ipc" | "system-calls";

export interface OSFrame {
  index: number;
  time: number;
  title: string;
  description: string;
  codeLine: number;
  actor?: string;
  state: OSState;
  metrics: Record<string, number | string>;
}

export interface OSTrace {
  module: OSModuleId;
  pythonCode: string;
  frames: OSFrame[];
  result: string;
  assumptions: string[];
}

export interface ProcessRecord {
  pid: string;
  state: "New" | "Ready" | "Running" | "Waiting" | "Terminated";
  arrival: number;
  burst: number;
  remaining: number;
  executed: number;
  programCounter: number;
  registers: { AX: number; BX: number; CX: number };
  priority: number;
  ioAt?: number;
  ioDuration?: number;
  memory: { virtualBytes: number; segmentLabel: string };
  openResources: string[];
  completion?: number;
  firstStart?: number;
  waiting?: number;
  turnaround?: number;
  response?: number;
}
export interface ProcessState {
  module: "processes";
  time: number;
  processes: ProcessRecord[];
  readyQueue: string[];
  waitingQueue: Array<{ pid: string; until: number }>;
  current: string | null;
  transition: { pid: string; from: string; to: string } | null;
  contextSwitches: number;
}
export interface CpuSegment { pid: string | null; start: number; end: number; kind: "run" | "idle" }
export interface CPUState {
  module: "scheduling";
  time: number;
  algorithm: string;
  quantum: number;
  processes: ProcessRecord[];
  readyQueue: string[];
  current: string | null;
  gantt: CpuSegment[];
  busyTime: number;
  contextSwitches: number;
  completed: string[];
  lastPid: string | null;
}
export interface MemoryBlock {
  start: number;
  size: number;
  status: "free" | "allocated" | "reserved";
  pid?: string;
  requested?: number;
  internalFragmentation?: number;
}
export interface MemoryState {
  module: "memory";
  total: number;
  partitionMode: "variable" | "fixed";
  strategy: "First Fit" | "Best Fit" | "Worst Fit";
  blocks: MemoryBlock[];
  allocations: number;
  failures: number;
  operationsCompleted: number;
}
export interface VMState {
  module: "virtual-memory";
  frames: Array<{ frame: number; page: number | null; loadedAt: number; lastUsed: number }>;
  pageTable: Array<{ page: number; frame: number; present: boolean }>;
  tlb: Array<{ page: number; frame: number; lastUsed: number }>;
  currentReference: number | null;
  referenceIndex: number;
  references: number[];
  algorithm: "FIFO" | "LRU" | "Optimal";
  hits: number;
  faults: number;
  replacements: number;
  tlbHits: number;
  tlbMisses: number;
  tlbEnabled: boolean;
  pageSize: number;
}
export interface ThreadState {
  module: "threads";
  mode: "race" | "mutex" | "semaphore" | "producer-consumer";
  threads: Array<{ id: string; state: "ready" | "running" | "blocked" | "finished"; pc: number; operations: string[] }>;
  sharedCounter: number;
  registers: Record<string, number>;
  lockOwner: string | null;
  semaphore: number;
  itemsAvailable: number;
  buffer: number[];
  bufferCapacity: number;
  produced: number;
  consumed: number;
  currentThread: string | null;
  raceDetected: boolean;
  expectedCounter: number;
}
export interface DeadlockState {
  module: "deadlocks";
  mode: string;
  processes: string[];
  resources: Array<{ id: string; instances: number; available: number }>;
  allocation: Array<{ process: string; resource: string; count: number }>;
  requests: Array<{ process: string; resource: string; count: number }>;
  available: number[];
  work: number[];
  need: number[][];
  maximum: number[][];
  allocated: number[][];
  safeSequence: string[];
  safe: boolean | null;
  cycle: string[];
  deadlocked: string[];
}
export interface FSNode {
  id: string;
  name: string;
  type: "directory" | "file";
  parent: string | null;
  size: number;
  created: number;
  modified: number;
  permissions: string;
  blocks: number[];
  indexBlock?: number;
}
export interface FileSystemState {
  module: "files";
  allocation: "contiguous" | "linked" | "indexed";
  nodes: FSNode[];
  blocks: Array<{ index: number; owner: string | null; next: number | null; role: "free" | "data" | "index" }>;
  currentPath: string;
  nextId: number;
  operationsCompleted: number;
}
export interface DiskState {
  module: "disk";
  algorithm: string;
  head: number;
  initialHead: number;
  cylinders: number;
  requests: number[];
  remaining: number[];
  serviceOrder: number[];
  path: Array<{ from: number; to: number; kind: "service" | "boundary" | "wrap" }>;
  direction: "left" | "right";
  totalMovement: number;
}
export interface IPCMessage {
  sender: string;
  receiver: string;
  message: string;
  sequence: number;
}
export interface IPCState {
  module: "ipc";
  mechanism: string;
  processes: Array<{ id: string; state: "ready" | "blocked" }>;
  channel: IPCMessage[];
  pendingSends: IPCMessage[];
  pendingReceives: Array<{ processId: string; sequence: number }>;
  sharedMemory: string;
  sent: number;
  received: number;
  operationsCompleted: number;
  capacity: number;
  lastSender: string | null;
  lastReceiver: string | null;
  blocking: string[];
}
export interface SyscallState {
  module: "system-calls";
  mode: "user" | "kernel";
  process: { pid: number; program: string; pc: number; alive: boolean };
  children: Array<{ pid: number; parentPid: number; program: string; pc: number; alive: boolean; forkReturn: number; inheritedDescriptors: number[] }>;
  descriptors: Array<{ fd: number; path: string; position: number; content: string }>;
  resources: Array<{ path: string; content: string }>;
  arguments: string[];
  returnValue: string;
  error: string | null;
  childPid: number | null;
  call: string;
  timeline: Array<{ mode: "user" | "kernel"; label: string }>;
}
export type OSState =
  | ProcessState | CPUState | MemoryState | VMState | ThreadState | DeadlockState
  | FileSystemState | DiskState | IPCState | SyscallState;

const clone = <T>(value: T): T => structuredClone(value);

type GanttSnapshotMeta = { source: CpuSegment[]; length: number; last?: CpuSegment };
const ganttSnapshots = new WeakMap<CPUState, GanttSnapshotMeta>();

function snapshotState(state: OSState): OSState {
  if (state.module !== "scheduling") return clone(state);
  const length = state.gantt.length;
  const last = length ? { ...state.gantt[length - 1]! } : undefined;
  const snapshot: CPUState = {
    ...state,
    processes: state.processes.map(process => ({
      ...process,
      registers: { ...process.registers },
      memory: { ...process.memory },
      openResources: [...process.openResources]
    })),
    readyQueue: [...state.readyQueue],
    completed: [...state.completed],
    gantt: []
  };
  // Gantt segments are append-only; the active tail is replaced, never mutated.
  // A frame therefore retains a cheap prefix descriptor instead of cloning every prior segment.
  Object.defineProperty(snapshot, "gantt", {
    enumerable: true,
    configurable: false,
    get: () => {
      const prefix = state.gantt.slice(0, length).map(segment => ({ ...segment }));
      if (prefix.length && last) prefix[prefix.length - 1] = { ...last };
      return prefix;
    }
  });
  ganttSnapshots.set(snapshot, { source: state.gantt, length, last });
  return snapshot;
}

export function getSchedulingGanttSegmentCount(state: CPUState): number {
  return ganttSnapshots.get(state)?.length ?? state.gantt.length;
}

export function getSchedulingGanttSegment(state: CPUState, index: number): CpuSegment | undefined {
  const snapshot = ganttSnapshots.get(state);
  if (!snapshot) return state.gantt[index];
  if (index < 0 || index >= snapshot.length) return undefined;
  if (index === snapshot.length - 1) return snapshot.last ? { ...snapshot.last } : undefined;
  const segment = snapshot.source[index];
  return segment ? { ...segment } : undefined;
}

function integerInput(value: unknown, fallback: number, min: number, max: number, label: string): number {
  if (value === undefined) return fallback;
  ensure(typeof value === "number" && Number.isSafeInteger(value), `${label} must be a whole number.`);
  ensure(value >= min && value <= max, `${label} must be between ${min} and ${max}.`);
  return value;
}

function text(value: unknown, fallback: string, label = "Value"): string {
  if (value === undefined) return fallback;
  ensure(typeof value === "string", `${label} must be text.`);
  const normalized = value.trim();
  ensure(normalized.length > 0, `${label} cannot be empty.`);
  return normalized;
}

function list<T>(value: unknown, fallback: T[], label = "Input"): T[] {
  if (value === undefined) return fallback;
  ensure(Array.isArray(value), `${label} must be an array.`);
  return value as T[];
}

function recordInput(value: unknown, label: string): Record<string, unknown> {
  ensure(typeof value === "object" && value !== null && !Array.isArray(value), `${label} must be an object.`);
  return value as Record<string, unknown>;
}

function enumInput<T extends string>(value: unknown, fallback: T, choices: readonly T[], label: string): T {
  const selected = text(value, fallback, label);
  ensure(choices.includes(selected as T), `Choose a valid ${label.toLowerCase()}: ${choices.join(", ")}.`);
  return selected as T;
}
const sampleProcesses = [
  { pid: "P1", arrival: 0, burst: 5, priority: 2, ioAt: 2, ioDuration: 2 },
  { pid: "P2", arrival: 1, burst: 3, priority: 1 },
  { pid: "P3", arrival: 2, burst: 4, priority: 3 }
];

export const OS_MODULES: Array<{ id: OSModuleId; title: string; group: string; summary: string }> = [
  { id: "processes", title: "Process Management", group: "Core", summary: "Lifecycle, PCB, queues and state transitions" },
  { id: "scheduling", title: "CPU Scheduling", group: "Core", summary: "FCFS, SJF, SRTF, Round Robin and Priority" },
  { id: "memory", title: "Memory Management", group: "Memory", summary: "Contiguous allocation, fit policies and fragmentation" },
  { id: "virtual-memory", title: "Virtual Memory & Paging", group: "Memory", summary: "Pages, frames, page tables, TLB and replacement" },
  { id: "threads", title: "Threads & Concurrency", group: "Concurrency", summary: "Interleavings, races, mutexes and semaphores" },
  { id: "deadlocks", title: "Deadlocks", group: "Concurrency", summary: "Resource graphs, detection and Banker's safety" },
  { id: "files", title: "File Systems", group: "Storage", summary: "Directories, metadata and block allocation models" },
  { id: "disk", title: "Disk Scheduling", group: "Storage", summary: "FCFS, SSTF, SCAN, C-SCAN, LOOK and C-LOOK" },
  { id: "ipc", title: "Inter-Process Communication", group: "Communication", summary: "Pipes, shared memory, message passing and queues" },
  { id: "system-calls", title: "System Calls & Modes", group: "Communication", summary: "open, read, write, close, fork, exec and mode changes" }
];

export const OS_LESSONS: Record<OSModuleId, { intro: string; why: string; how: string; uses: string; limits: string; assumptions: string[] }> = {
  processes: {
    intro: "A process is a running instance of a program, with its own execution context and operating-system-managed resources.",
    why: "Processes isolate applications so the OS can schedule work, protect address spaces and recover when one application exits.",
    how: "The OS tracks each process in a Process Control Block (PCB). It moves through New, Ready, Running, Waiting and Terminated states as it is admitted, dispatched, blocks for I/O, resumes or exits.",
    uses: "Browsers, editors, terminals, services and background jobs run as separate processes.",
    limits: "This model uses a single CPU and FCFS ready-queue dispatch. Registers and memory segments are illustrative simulation data, not physical machine addresses.",
    assumptions: ["One simulated CPU; no actual operating-system processes are created.", "One CPU tick advances one unit of a process burst.", "I/O is represented by an optional single block point per process."]
  },
  scheduling: {
    intro: "CPU scheduling chooses one ready process to run when the CPU becomes available.",
    why: "Several processes may be ready at once, but a single CPU core can execute only one instruction stream at a time.",
    how: "A policy ranks eligible processes. Non-preemptive policies keep a process until it finishes; preemptive policies may replace it at a tick boundary. Round Robin rotates ready processes after a time quantum.",
    uses: "Time-sharing desktops, servers, embedded systems and batch workloads use scheduling policies with different goals.",
    limits: "This is a single-core, unit-tick model. Context-switch time is counted as a switch event but adds zero simulated time. No aging is modeled: long jobs under sustained shorter-job arrivals, or lower-priority jobs under sustained higher-priority arrivals, can starve.",
    assumptions: ["Ties use arrival time, then input order, then process ID.", "SJF is non-preemptive; SRTF is preemptive.", "Priority uses smaller numeric values as higher priority.", "Round Robin enqueues arrivals before re-queuing an expired time slice.", "No context-switch overhead or priority aging is added; starvation prevention is not modeled."]
  },
  memory: {
    intro: "Contiguous allocation gives each process one continuous region of physical memory.",
    why: "A process needs a region large enough for its current memory requirement, and the OS must keep free regions usable for future requests.",
    how: "First Fit takes the first adequate hole, Best Fit takes the smallest adequate hole, and Worst Fit takes the largest. Deallocation returns a region; adjacent free holes are coalesced in variable partitions.",
    uses: "The models explain early contiguous allocators, embedded memory pools and external-fragmentation behavior.",
    limits: "Variable partitions have no internal fragmentation in this model. Fixed partitions can waste the unused tail of a chosen partition and this model does not report external fragmentation for fixed partitions.",
    assumptions: ["Addresses are logical offsets in a simulated memory arena.", "Fixed partitions are supplied by the user; any remainder is one additional partition.", "For variable partitions, external fragmentation is total free space minus the largest free block. Fixed partitions report this measure as not applicable."]
  },
  "virtual-memory": {
    intro: "Virtual memory translates a process's virtual page number to a physical frame using a page table, often accelerated by a TLB.",
    why: "Processes can use large, isolated virtual address spaces without requiring every page to be resident in RAM simultaneously.",
    how: "A reference checks the TLB, then the page table. If the page is absent, a page fault loads it into a free frame or replaces a victim using FIFO, LRU or Optimal.",
    uses: "Virtual memory underpins modern process isolation, memory-mapped files and demand-paged applications.",
    limits: "This simulator models one process and fixed-size pages. It does not model disk latency, dirty pages or multi-level page-table costs.",
    assumptions: ["TLB miss and page fault are separate events.", "FIFO uses load order; LRU uses most recent reference; Optimal uses the farthest next use.", "The optional TLB uses least-recently-used eviction independently of the page-frame replacement policy.", "A page fault is counted only when the page is not resident."]
  },
  threads: {
    intro: "Threads are execution paths inside a process. They share process memory but keep independent instruction positions and registers.",
    why: "Concurrency lets applications overlap work, respond to events and use multiple CPU cores when actual parallelism is available.",
    how: "The simulator uses a deterministic interleaving. The race example separates increment into read, compute and write; a mutex or semaphore protects the critical section.",
    uses: "Web servers, user interfaces, media processing and producer-consumer pipelines use threads and synchronization.",
    limits: "Interleaving is simulated on one deterministic timeline; it does not create actual parallel execution or model a hardware memory model.",
    assumptions: ["The race demo uses a fixed interleaving where both threads read before either writes.", "The mutex and binary-semaphore demos deliberately block T2 while T1 owns the single critical-section permit, then wake T2 on release.", "Producer-consumer uses a bounded FIFO buffer with separate free-slot and items-available semaphores; the producer blocks when the buffer is full."]
  },
  deadlocks: {
    intro: "A deadlock is a set of processes that cannot progress because each waits for resources held by another.",
    why: "Processes often need exclusive resources such as locks, devices or single-instance services; inconsistent acquisition can create circular waiting.",
    how: "A resource-allocation graph shows allocation edges from resources to processes and request edges from processes to resources. Banker's Algorithm separately tests whether some completion order can satisfy all remaining needs.",
    uses: "Database locks, thread synchronization, device allocation and distributed transactions can encounter deadlock-like waits.",
    limits: "A cycle proves deadlock for single-instance resource types. With multiple instances, a cycle alone is not sufficient; the safety algorithm is more informative.",
    assumptions: ["The graph demonstration uses single-instance resources.", "Banker's Algorithm uses integer resource vectors and a snapshot of allocation/maximum demand.", "Unsafe means no safe completion sequence is found; it is not automatically proof that deadlock has already occurred."]
  },
  files: {
    intro: "A file system maps human-readable directory paths to file metadata and storage blocks.",
    why: "Applications need durable names, hierarchy, permissions and a way to locate data on storage devices.",
    how: "Directories map names to entries. File metadata records size and permissions. Contiguous, linked and indexed allocation models organize data blocks differently.",
    uses: "Desktop folders, application data, databases, logs and removable storage rely on file-system concepts.",
    limits: "This is an in-memory virtual file system; it does not touch the host disk or claim every real file system uses one allocation method.",
    assumptions: ["Block allocation is simulated in a fixed block pool.", "Directories do not consume data blocks.", "Indexed allocation reserves one additional index block per file."]
  },
  disk: {
    intro: "Disk scheduling chooses the order in which pending cylinder requests are serviced.",
    why: "The order of requests changes how far a mechanical disk head travels, which affects access time.",
    how: "FCFS preserves arrival order; SSTF chooses the nearest request; SCAN and C-SCAN sweep to a disk edge; LOOK and C-LOOK reverse or wrap at the last request in that direction.",
    uses: "These policies are primarily useful for understanding rotating disks; SSDs have different access characteristics.",
    limits: "The model counts cylinder movement only, not rotational latency, transfer time or queueing delay.",
    assumptions: ["Cylinders range from 0 to cylinders - 1.", "Equal-distance SSTF ties use the lower cylinder.", "SCAN reaches the disk edge; LOOK turns at the last pending request.", "C-SCAN wraps between disk edges when requests remain on the opposite side; if the first sweep services every request, no empty wrap is added. C-LOOK wraps between extreme pending requests only when opposite-side requests remain."]
  },
  ipc: {
    intro: "Inter-process communication (IPC) lets separate processes exchange data through explicit channels or shared regions.",
    why: "Process isolation prevents unrelated address spaces from directly sharing ordinary variables, so the OS offers controlled communication mechanisms.",
    how: "Pipes and message queues buffer messages; message passing addresses a receiver; shared memory exposes a common region that typically needs synchronization.",
    uses: "Shell pipelines, worker processes, browser subsystems, service daemons and local databases use IPC patterns.",
    limits: "The simulator models message delivery and blocking as deterministic events; it does not create real OS pipes or shared memory.",
    assumptions: ["The pipe and named-pipe examples model a bounded unidirectional P1 → P2 FIFO; a blocking send retains its pending message until capacity is freed.", "Message passing and message queues preserve sender/receiver identities and deliver the oldest message addressed to the receiving process.", "A blocking receive waits for a message addressed to that process; a later send wakes and satisfies it. Shared-memory writes update one shared region immediately, with synchronization modeled separately in Threads."]
  },
  "system-calls": {
    intro: "A system call is a controlled entry point through which a user-mode program asks the kernel to perform a privileged service.",
    why: "Applications must not directly manipulate protected devices, process tables or kernel memory.",
    how: "A call packages arguments, enters kernel mode through the system-call interface, performs a simulated kernel action, returns a result and resumes user mode.",
    uses: "File access, process creation, reading input, writing output and resource management all rely on system-call interfaces.",
    limits: "The models are platform-neutral teaching examples. Exact names, arguments and behavior differ between operating systems.",
    assumptions: ["No real files, processes or kernel modes are changed.", "File descriptors are simulated integer handles.", "fork creates an illustrative child process; exec replaces the simulated program image."]
  }
};

const PYTHON: Record<OSModuleId, string> = {
  processes: `class Process:\n    def __init__(self, pid, burst, arrival=0):\n        self.pid = pid\n        self.state = "New"\n        self.remaining = burst\n        self.pc = 0\n\ndef transition(process, new_state):\n    allowed = {"New": {"Ready"}, "Ready": {"Running"},\n               "Running": {"Ready", "Waiting", "Terminated"},\n               "Waiting": {"Ready"}, "Terminated": set()}\n    if new_state not in allowed[process.state]:\n        raise ValueError("invalid state transition")\n    process.state = new_state\n\ndef execute_tick(process):\n    process.pc += 1\n    process.remaining -= 1\n\n# Admit, dispatch, execute, block for I/O, and terminate.\n`,
  scheduling: `def schedule(processes, policy, quantum=2):\n    time = 0\n    ready = []\n    remaining = {p["pid"]: p["burst"] for p in processes}\n    completed = {}\n    while len(completed) < len(processes):\n        ready.extend(p for p in processes if p["arrival"] == time)\n        chosen = choose_ready_process(ready, policy, remaining)\n        if chosen is None:\n            time += 1\n            continue\n        remaining[chosen["pid"]] -= 1\n        time += 1\n        if remaining[chosen["pid"]] == 0:\n            completed[chosen["pid"]] = time\n        elif policy == "RR":\n            rotate_after_quantum(ready, chosen, quantum)\n    return completed\n`,
  memory: `def allocate(blocks, pid, size, strategy):\n    candidates = [(i, b["size"]) for i, b in enumerate(blocks)\n                  if b["owner"] is None and b["size"] >= size]\n    if not candidates:\n        return False\n    if strategy == "first":\n        index = candidates[0][0]\n    elif strategy == "best":\n        index = min(candidates, key=lambda item: item[1])[0]\n    else:\n        index = max(candidates, key=lambda item: item[1])[0]\n    reserve(blocks, index, pid, size)\n    return True\n\ndef release(blocks, pid):\n    owned = next((block for block in blocks if block["owner"] == pid), None)\n    if owned is None:\n        return False\n    owned["owner"] = None\n    return True\n`,
  "virtual-memory": `def reference(page, frames, page_table, policy, future):\n    if page in page_table:\n        update_recency(page)\n        return "hit"\n    if len(frames) < capacity:\n        frame = first_free_frame(frames)\n    else:\n        victim = choose_victim(frames, policy, future)\n        frame = evict(victim, frames, page_table)\n    load(page, frame, frames, page_table)\n    return "page fault"\n`,
  threads: `def increment(shared, lock=None):\n    if lock is not None:\n        lock.acquire()\n    value = shared["counter"]\n    value = value + 1\n    shared["counter"] = value\n    if lock is not None:\n        lock.release()\n    return shared["counter"]\n\ndef producer(buffer, slots, items_available, items):\n    for item in items:\n        slots.acquire()\n        buffer.append(item)\n        items_available.release()\n\ndef consumer(buffer, slots, items_available, count):\n    for _ in range(count):\n        items_available.acquire()\n        item = buffer.pop(0)\n        slots.release()\n`,
  deadlocks: `def add_allocation_edge(graph, resource, process):\n    graph[resource].append(process)\n\ndef add_request_edge(graph, process, resource):\n    graph[process].append(resource)\n\ndef detect_wait_cycle(graph):\n    visiting = set()\n    visited = set()\n    def visit(node):\n        if node in visiting:\n            return True\n        if node in visited:\n            return False\n        visiting.add(node)\n        if any(visit(neighbor) for neighbor in graph.get(node, [])):\n            return True\n        visiting.remove(node)\n        visited.add(node)\n        return False\n    return any(visit(node) for node in graph)\n\ndef bankers(available, allocation, maximum):\n    need = [[maximum[p][r] - allocation[p][r]\n             for r in range(len(available))]\n            for p in range(len(allocation))]\n    work = available.copy()\n    finish = [False] * len(allocation)\n    safe_sequence = []\n    while not all(finish):\n        progress = False\n        for p in range(len(finish)):\n            if not finish[p] and all(need[p][r] <= work[r]\n                                     for r in range(len(work))):\n                work = [work[r] + allocation[p][r]\n                        for r in range(len(work))]\n                finish[p] = True\n                safe_sequence.append(p)\n                progress = True\n        if not progress:\n            return False, []\n    return True, safe_sequence\n`,
  files: `class VirtualFileSystem:\n    def __init__(self, block_count):\n        self.entries = {"/": {"type": "directory", "children": []}}\n        self.blocks = [None] * block_count\n    def create_file(self, path, size, allocation):\n        entry = {"type": "file", "size": size, "blocks": []}\n        entry["blocks"] = allocation(self.blocks, size)\n        self.entries[path] = entry\n        return entry\n    def delete(self, path):\n        return self.entries.pop(path, None)\n    def create_directory(self, path):\n        self.entries[path] = {"type": "directory", "children": []}\n`,
  disk: `def disk_schedule(requests, head, cylinders, algorithm, direction):\n    order = []\n    pending = list(requests)\n    while pending:\n        if algorithm == "FCFS":\n            next_cylinder = pending.pop(0)\n        elif algorithm == "SSTF":\n            next_cylinder = min(pending, key=lambda value: abs(value - head))\n            pending.remove(next_cylinder)\n        else:\n            next_cylinder = choose_scan_request(pending, head, direction, algorithm)\n            pending.remove(next_cylinder)\n        order.append(next_cylinder)\n        head = next_cylinder\n    return order\n`,
  ipc: `class Channel:\n    def __init__(self, capacity=None):\n        self.buffer = []\n        self.capacity = capacity\n    def send(self, sender, receiver, payload):\n        if self.capacity is not None and len(self.buffer) >= self.capacity:\n            return "blocked"\n        message = (sender, receiver, payload)\n        self.buffer.append(message)\n        return "sent"\n    def receive(self, receiver):\n        index = next((i for i, msg in enumerate(self.buffer)\n                      if msg[1] == receiver), None)\n        if index is None:\n            return "blocked", None\n        return "received", self.buffer.pop(index)\n\ndef write_shared(region, value):\n    region[0] = value\n\ndef read_shared(region):\n    return region[0]\n`,
  "system-calls": `def system_call(process, name, args, kernel):\n    process.mode = "kernel"\n    if name == "open":\n        result = kernel.open(args["path"])\n    elif name == "read":\n        result = kernel.read(args["fd"], args["size"])\n    elif name == "write":\n        result = kernel.write(args["fd"], args["data"])\n    elif name == "close":\n        result = kernel.close(args["fd"])\n    elif name == "fork":\n        result = kernel.fork(process)\n    elif name == "exec":\n        result = kernel.exec(process, args["program"])\n    process.mode = "user"\n    return result\n`
};
const PYTHON_LINES = Object.fromEntries(
  Object.entries(PYTHON).map(([module, source]) => [module, source.split("\n")])
) as Record<OSModuleId, string[]>;
export function getOSPythonCode(module: OSModuleId): string { return PYTHON[module]; }
const codeLine = (module: OSModuleId, token: string): number => {
  const found = PYTHON_LINES[module].findIndex(line => line.includes(token));
  ensure(found >= 0, `Python line mapping token "${token}" was not found for module "${module}".`);
  return found + 1;
};

function createTrace<S extends OSState>(module: OSModuleId, initial: S, assumptions: string[]) {
  const frames: OSFrame[] = [{
    index: 0, time: 0, title: "Simulation ready",
    description: "Initial state loaded. Advance one event at a time to inspect the operating-system behavior.",
    codeLine: 1, state: snapshotState(initial), metrics: {}
  }];
  return {
    add(title: string, description: string, state: S, line: number, time?: number, actor?: string, metrics: Record<string, number | string> = {}) {
      const eventTime = time ?? (module === "deadlocks" ? frames.length : stateTime(state));
      ensure(Number.isInteger(line) && line >= 1 && line <= PYTHON_LINES[module].length, `${module} event "${title}" references invalid Python line ${line}.`);
      ensure(Number.isFinite(eventTime) && eventTime >= 0, `${module} event "${title}" has invalid simulation time.`);
      frames.push({ index: frames.length, time: eventTime, title, description, codeLine: line, state: snapshotState(state), actor, metrics });
    },
    finish(result: string): OSTrace {
      return { module, pythonCode: PYTHON[module], frames, result, assumptions };
    }
  };
}
function stateTime(state: OSState): number {
  switch (state.module) {
    case "processes":
    case "scheduling": return state.time;
    case "virtual-memory": return state.referenceIndex;
    case "disk": return state.path.length;
    case "files": return state.operationsCompleted;
    case "system-calls": return state.timeline.length;
    case "ipc": return state.operationsCompleted;
    case "threads": return state.threads.reduce((sum, thread) => sum + thread.pc, 0);
    case "memory": return state.operationsCompleted;
    case "deadlocks": return state.safeSequence.length + state.allocation.length + state.requests.length;
  }
}
function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
function normalizeProcesses(raw: unknown): ProcessRecord[] {
  const input = list<unknown>(raw, sampleProcesses, "Processes");
  ensure(input.length > 0 && input.length <= 20, "Provide between 1 and 20 processes.");
  const seen = new Set<string>();
  return input.map((rawItem, index) => {
    const item = recordInput(rawItem, `Process ${index + 1}`);
    const pid = text(item.pid, `P${index + 1}`, `Process ${index + 1} ID`);
    ensure(!seen.has(pid), `Duplicate process ID: ${pid}`);
    seen.add(pid);
    const burst = integerInput(item.burst, 1, 1, 200, `${pid} CPU burst`);
    const arrival = integerInput(item.arrival, 0, 0, 500, `${pid} arrival time`);
    const priority = integerInput(item.priority, 1, 0, 99, `${pid} priority`);
    const memoryBytes = integerInput(item.memoryBytes, 4096, 256, 1024 * 1024, `${pid} memory size`);
    ensure(item.ioDuration === undefined || item.ioAt !== undefined, `${pid} I/O duration requires an I/O request point.`);
    ensure(item.ioAt === undefined || burst > 1, `${pid} cannot request I/O with a one-tick CPU burst.`);
    const ioAt = item.ioAt === undefined ? undefined : integerInput(item.ioAt, 1, 1, burst - 1, `${pid} I/O request point`);
    const ioDuration = ioAt === undefined ? undefined : integerInput(item.ioDuration, 1, 1, 100, `${pid} I/O duration`);
    return {
      pid, state: "New", arrival, burst, remaining: burst, executed: 0, programCounter: 0,
      registers: { AX: 0, BX: 0, CX: 0 }, priority,
      ...(ioAt === undefined ? {} : { ioAt, ioDuration }),
      memory: { virtualBytes: memoryBytes, segmentLabel: `simulated segment for ${pid}` },
      openResources: []
    };
  });
}

export function buildProcessTrace(config: Record<string, unknown> = {}): OSTrace {
  recordInput(config, "Process management configuration");
  const processes = normalizeProcesses(config.processes);
  const state: ProcessState = {
    module: "processes", time: 0, processes, readyQueue: [], waitingQueue: [],
    current: null, transition: null, contextSwitches: 0
  };
  const trace = createTrace("processes", state, OS_LESSONS.processes.assumptions);
  for (const process of state.processes) {
    process.state = "New";
    trace.add(`${process.pid} created`, `${process.pid} enters New. Its PCB records identity, arrival, CPU burst and simulated register state.`, state, codeLine("processes", 'self.state = "New"'), 0, process.pid);
  }
  let safety = 0;
  let lastDispatched: string | null = null;
  while (state.processes.some(p => p.state !== "Terminated") && safety++ < 10000) {
    let changed = false;
    for (const process of state.processes) {
      if (process.state === "New" && process.arrival <= state.time) {
        const from = process.state;
        process.state = "Ready";
        state.readyQueue.push(process.pid);
        state.transition = { pid: process.pid, from, to: "Ready" };
        trace.add(`${process.pid} admitted to ready`, `Arrival time ${process.arrival} has been reached. ${process.pid} is eligible for CPU dispatch.`, state, codeLine("processes", "process.state = new_state"), state.time, process.pid);
        changed = true;
      }
    }
    const dueIo = state.waitingQueue
      .map((waiting, index) => ({ waiting, index }))
      .filter(item => item.waiting.until <= state.time)
      .sort((a, b) => a.waiting.until - b.waiting.until || a.index - b.index);
    if (dueIo.length) {
      for (const { waiting } of dueIo) {
        const queueIndex = state.waitingQueue.findIndex(item => item.pid === waiting.pid && item.until === waiting.until);
        if (queueIndex < 0) continue;
        state.waitingQueue.splice(queueIndex, 1);
        const process = state.processes.find(p => p.pid === waiting.pid);
        if (process && process.state === "Waiting") {
          process.state = "Ready";
          if (!state.readyQueue.includes(process.pid)) state.readyQueue.push(process.pid);
          state.transition = { pid: process.pid, from: "Waiting", to: "Ready" };
          trace.add(`${process.pid} I/O completed`, `The simulated I/O duration ended at time ${state.time}; the process returns to Ready in completion-time order.`, state, codeLine("processes", "process.state = new_state"), state.time, process.pid);
          changed = true;
        }
      }
    }
    if (!state.current && state.readyQueue.length) {
      const pid = state.readyQueue.shift() ?? null;
      const process = state.processes.find(p => p.pid === pid);
      if (process) {
        if (lastDispatched && lastDispatched !== process.pid) state.contextSwitches += 1;
        lastDispatched = process.pid;
        process.state = "Running";
        process.firstStart ??= state.time;
        state.current = process.pid;
        state.transition = { pid: process.pid, from: "Ready", to: "Running" };
        trace.add(`${pid} dispatched`, `The dispatcher selected the head of the FCFS ready queue.`, state, codeLine("processes", "process.state = new_state"), state.time, pid ?? undefined);
        changed = true;
      }
    }
    if (state.current) {
      const process = state.processes.find(p => p.pid === state.current);
      if (process) {
        process.programCounter += 1;
        process.executed += 1;
        process.remaining -= 1;
        process.registers.AX = process.executed;
        process.registers.BX = process.remaining;
        state.time += 1;
        trace.add(`${process.pid} executed one CPU tick`, `Program counter advanced to ${process.programCounter}; ${process.remaining} CPU units remain.`, state, codeLine("processes", "process.remaining -= 1"), state.time, process.pid);
        if (process.remaining <= 0) {
          process.state = "Terminated";
          process.completion = state.time;
          state.transition = { pid: process.pid, from: "Running", to: "Terminated" };
          state.current = null;
          trace.add(`${process.pid} terminated`, `Its CPU burst is complete. The PCB is marked Terminated.`, state, codeLine("processes", "process.state = new_state"), state.time, process.pid);
        } else if (process.ioAt !== undefined && process.executed === process.ioAt) {
          process.state = "Waiting";
          state.waitingQueue.push({ pid: process.pid, until: state.time + (process.ioDuration ?? 1) });
          state.transition = { pid: process.pid, from: "Running", to: "Waiting" };
          state.current = null;
          trace.add(`${process.pid} blocked for I/O`, `The process requested I/O after ${process.executed} CPU units and leaves the CPU.`, state, codeLine("processes", "process.state = new_state"), state.time, process.pid);
        }
      }
    } else if (!changed && state.processes.some(p => p.state === "New" || p.state === "Waiting")) {
      state.time += 1;
      trace.add("CPU idle", `No process is ready. Simulation time advances until the next arrival or I/O completion.`, state, codeLine("processes", "# Admit"), state.time);
    } else if (!changed) break;
  }
  ensure(safety < 10000, "Process simulation exceeded its safety limit.");
  const terminated = state.processes.filter(p => p.state === "Terminated").length;
  return trace.finish(`${terminated} of ${state.processes.length} processes reached Terminated.`);
}

type SchedulingPolicy = "FCFS" | "SJF" | "SRTF" | "RR" | "Priority (non-preemptive)" | "Priority (preemptive)";
export interface SchedulingComparison {
  algorithm: SchedulingPolicy;
  averageWaiting: number;
  averageTurnaround: number;
  averageResponse: number;
  cpuUtilization: number;
  throughput: number;
  contextSwitches: number;
  gantt: CpuSegment[];
}
function policyKey(policy: SchedulingPolicy, process: ProcessRecord): number {
  if (policy === "SJF") return process.burst;
  if (policy === "SRTF") return process.remaining;
  if (policy.startsWith("Priority")) return process.priority;
  return process.arrival;
}
export function buildSchedulingTrace(config: Record<string, unknown> = {}): OSTrace {
  recordInput(config, "CPU scheduling configuration");
  const processes = normalizeProcesses(config.processes);
  for (const process of processes) {
    process.ioAt = undefined;
    process.ioDuration = undefined;
  }
  const algorithm = enumInput(config.algorithm, "FCFS", ["FCFS", "SJF", "SRTF", "RR", "Priority (non-preemptive)", "Priority (preemptive)"] as const, "scheduling policy");
  const quantum = integerInput(config.quantum, 2, 1, 20, "Round Robin time quantum");
  const state: CPUState = {
    module: "scheduling", time: 0, algorithm, quantum, processes,
    readyQueue: [], current: null, gantt: [], busyTime: 0, contextSwitches: 0,
    completed: [], lastPid: null
  };
  const trace = createTrace("scheduling", state, OS_LESSONS.scheduling.assumptions);
  const arrived = new Set<string>();
  const enqueueArrivals = () => {
    for (const process of processes) {
      if (!arrived.has(process.pid) && process.arrival <= state.time) {
        arrived.add(process.pid);
        if (process.remaining > 0) {
          process.state = "Ready";
          if (!state.readyQueue.includes(process.pid)) state.readyQueue.push(process.pid);
          trace.add(`${process.pid} arrives`, `${process.pid} enters the ready queue at time ${state.time}.`, state, codeLine("scheduling", "ready.extend"), state.time, process.pid);
        }
      }
    }
  };
  const processFor = (pid: string | null) => processes.find(process => process.pid === pid);
  const compareReady = (a: ProcessRecord, b: ProcessRecord) =>
    policyKey(algorithm, a) - policyKey(algorithm, b) ||
    a.arrival - b.arrival || processes.indexOf(a) - processes.indexOf(b) || a.pid.localeCompare(b.pid);
  let rrSlice = 0;
  let safety = 0;
  while (state.completed.length < processes.length && safety++ < 5000) {
    enqueueArrivals();
    const preemptive = algorithm === "SRTF" || algorithm === "Priority (preemptive)";
    let chosen: ProcessRecord | undefined;

    if (algorithm === "RR" && state.current) {
      chosen = processFor(state.current);
    } else if (!preemptive && state.current) {
      chosen = processFor(state.current);
    } else {
      const eligible = state.readyQueue
        .map(pid => processFor(pid))
        .filter((process): process is ProcessRecord => !!process && process.remaining > 0);
      if (preemptive && state.current) {
        const running = processFor(state.current);
        const candidates = running ? [...eligible, running] : eligible;
        candidates.sort(compareReady);
        chosen = candidates[0];
        if (running && chosen && chosen.pid !== running.pid) {
          running.state = "Ready";
          if (!state.readyQueue.includes(running.pid)) state.readyQueue.push(running.pid);
          state.current = null;
          trace.add(`${running.pid} preempted`, `${chosen.pid} now outranks ${running.pid} under ${algorithm}; the running process returns to the ready queue.`, state, codeLine("scheduling", "choose_ready_process"), state.time, running.pid);
        }
      } else if (eligible.length) {
        chosen = algorithm === "RR" ? eligible[0] : [...eligible].sort(compareReady)[0];
      }
      if (chosen) state.readyQueue = state.readyQueue.filter(pid => pid !== chosen?.pid);
      if (algorithm === "RR" && chosen) rrSlice = 0;
    }

    if (!chosen) {
      state.current = null;
      const lastSegment = state.gantt[state.gantt.length - 1];
      if (lastSegment?.kind === "idle" && lastSegment.end === state.time) state.gantt[state.gantt.length - 1] = { ...lastSegment, end: lastSegment.end + 1 };
      else state.gantt.push({ pid: null, start: state.time, end: state.time + 1, kind: "idle" });
      state.time += 1;
      trace.add("CPU idle", `No arrived process is ready at time ${state.time - 1}.`, state, codeLine("scheduling", "time += 1"), state.time);
      continue;
    }

    if (state.lastPid && state.lastPid !== chosen.pid) state.contextSwitches += 1;
    if (chosen.firstStart === undefined) chosen.firstStart = state.time;
    chosen.state = "Running";
    state.current = chosen.pid;
    const start = state.time;
    chosen.remaining -= 1;
    chosen.executed += 1;
    chosen.programCounter += 1;
    chosen.registers.AX = chosen.executed;
    chosen.registers.BX = chosen.remaining;
    state.busyTime += 1;
    state.time += 1;
    if (algorithm === "RR") rrSlice += 1;
    state.lastPid = chosen.pid;
    const last = state.gantt[state.gantt.length - 1];
    if (last && last.pid === chosen.pid && last.end === start) state.gantt[state.gantt.length - 1] = { ...last, end: state.time };
    else state.gantt.push({ pid: chosen.pid, start, end: state.time, kind: "run" });
    trace.add(`${chosen.pid} ran`, `${algorithm} selected ${chosen.pid}; one CPU tick completed and ${chosen.remaining} remain.`, state, codeLine("scheduling", "remaining[chosen"), state.time, chosen.pid);

    if (chosen.remaining === 0) {
      chosen.state = "Terminated";
      chosen.completion = state.time;
      chosen.turnaround = state.time - chosen.arrival;
      chosen.waiting = chosen.turnaround - chosen.burst;
      chosen.response = (chosen.firstStart ?? chosen.arrival) - chosen.arrival;
      state.completed.push(chosen.pid);
      state.readyQueue = state.readyQueue.filter(pid => pid !== chosen.pid);
      state.current = null;
      rrSlice = 0;
      trace.add(`${chosen.pid} completed`, `Completion=${state.time}, turnaround=${chosen.turnaround}, waiting=${chosen.waiting}, response=${chosen.response}.`, state, codeLine("scheduling", 'completed['), state.time, chosen.pid);
      // The process has left Running before new arrivals are represented in the boundary snapshot.
      enqueueArrivals();
    } else {
      // Arrivals at this boundary enter the ready queue before an expired Round Robin task is re-queued.
      enqueueArrivals();
      if (algorithm === "RR" && rrSlice >= quantum) {
        chosen.state = "Ready";
        state.current = null;
        if (!state.readyQueue.includes(chosen.pid)) state.readyQueue.push(chosen.pid);
        rrSlice = 0;
        trace.add(`${chosen.pid} quantum expired`, `The ${quantum}-unit time slice expired; arrivals at this time entered the queue first, then ${chosen.pid} was appended to its tail.`, state, codeLine("scheduling", "rotate_after_quantum"), state.time, chosen.pid);
      }
    }
  }
  ensure(safety < 5000, "Scheduling simulation exceeded its safety limit.");
  const total = Math.max(1, state.time);
  for (const process of processes) {
    process.turnaround = process.completion === undefined ? 0 : process.completion - process.arrival;
    process.waiting = Math.max(0, process.turnaround - process.burst);
    process.response = Math.max(0, (process.firstStart ?? process.arrival) - process.arrival);
  }
  return trace.finish(`Average waiting ${(processes.reduce((sum, process) => sum + (process.waiting ?? 0), 0) / processes.length).toFixed(2)}; average turnaround ${(processes.reduce((sum, process) => sum + (process.turnaround ?? 0), 0) / processes.length).toFixed(2)}; CPU utilization ${(state.busyTime / total * 100).toFixed(1)}%.`);
}

export function compareSchedulingPolicies(config: Record<string, unknown> = {}): SchedulingComparison[] {
  recordInput(config, "Scheduling comparison configuration");
  const policies: SchedulingPolicy[] = ["FCFS", "SJF", "SRTF", "RR", "Priority (non-preemptive)", "Priority (preemptive)"];
  return policies.map(algorithm => {
    const trace = buildSchedulingTrace({ ...config, algorithm });
    const final = trace.frames[trace.frames.length - 1]?.state;
    ensure(final?.module === "scheduling", "Scheduling comparison produced an invalid state.");
    const processes = final.processes;
    const count = Math.max(1, processes.length);
    const total = Math.max(1, final.time);
    return {
      algorithm,
      averageWaiting: processes.reduce((sum, process) => sum + (process.waiting ?? 0), 0) / count,
      averageTurnaround: processes.reduce((sum, process) => sum + (process.turnaround ?? 0), 0) / count,
      averageResponse: processes.reduce((sum, process) => sum + (process.response ?? 0), 0) / count,
      cpuUtilization: final.busyTime / total * 100,
      throughput: processes.length / total,
      contextSwitches: final.contextSwitches,
      gantt: final.gantt.map(segment => ({ ...segment }))
    };
  });
}

function memoryStats(state: MemoryState) {
  const allocated = state.blocks.filter(b => b.status === "allocated").reduce((sum, b) => sum + b.size, 0);
  const freeBlocks = state.blocks.filter(b => b.status === "free");
  const free = freeBlocks.reduce((sum, b) => sum + b.size, 0);
  return {
    total: state.total, allocated, free, largestFree: Math.max(0, ...freeBlocks.map(b => b.size)),
    freeBlockCount: freeBlocks.length,
    internalFragmentation: state.blocks.reduce((sum, b) => sum + (b.internalFragmentation ?? 0), 0),
    externalFragmentation: state.partitionMode === "variable" ? free - Math.max(0, ...freeBlocks.map(b => b.size)) : 0
  };
}
function coalesce(blocks: MemoryBlock[]): MemoryBlock[] {
  const result: MemoryBlock[] = [];
  for (const block of blocks) {
    const last = result[result.length - 1];
    if (last && last.status === "free" && block.status === "free") last.size += block.size;
    else result.push({ ...block });
  }
  let cursor = 0;
  for (const block of result) { block.start = cursor; cursor += block.size; }
  return result;
}
export function buildMemoryTrace(config: Record<string, unknown> = {}): OSTrace {
  recordInput(config, "Memory configuration");
  const total = integerInput(config.memorySize, 2048, 128, 65536, "Total memory size");
  const partitionMode = enumInput(config.partitionMode, "variable", ["variable", "fixed"] as const, "partition mode");
  const strategy = enumInput(config.strategy, "First Fit", ["First Fit", "Best Fit", "Worst Fit"] as const, "memory allocation strategy");
  let blocks: MemoryBlock[];
  if (partitionMode === "fixed") {
    const sizes = list<unknown>(config.partitions, [256, 512, 512, 768], "Fixed partitions")
      .map((value, index) => integerInput(value, 0, 1, total, `Partition ${index + 1} size`));
    ensure(sizes.length > 0 && sizes.reduce((a, b) => a + b, 0) <= total, "Fixed partitions must be positive and fit inside total memory.");
    blocks = [];
    let cursor = 0;
    for (const size of sizes) { blocks.push({ start: cursor, size, status: "free" }); cursor += size; }
    if (cursor < total) blocks.push({ start: cursor, size: total - cursor, status: "free" });
  } else blocks = [{ start: 0, size: total, status: "free" }];
  const state: MemoryState = { module: "memory", total, partitionMode, strategy, blocks, allocations: 0, failures: 0, operationsCompleted: 0 };
  const trace = createTrace("memory", state, OS_LESSONS.memory.assumptions);
  const operations = list<unknown>(config.operations, [
    { type: "allocate", pid: "P1", size: 240 }, { type: "allocate", pid: "P2", size: 520 },
    { type: "allocate", pid: "P3", size: 320 }, { type: "release", pid: "P2" },
    { type: "allocate", pid: "P4", size: 400 }
  ], "Memory operations");
  ensure(operations.length <= 80, "Use at most 80 memory operations.");
  trace.add("Memory initialized", `${total} units of ${partitionMode} memory are available. ${strategy} is selected.`, state, codeLine("memory", "def allocate"));
  for (const rawOperation of operations) {
    const op = recordInput(rawOperation, "Memory operation");
    ensure(op.type !== undefined, "Each memory operation requires a type.");
    state.operationsCompleted += 1;
    const kind = text(op.type, "", "Memory operation type");
    const pid = text(op.pid, "P1", "Process ID");
    if (kind === "release") {
      const found = state.blocks.find(b => b.pid === pid && b.status === "allocated");
      if (!found) {
        state.failures += 1;
        trace.add(`Release failed: ${pid}`, `No allocated block belongs to ${pid}; memory is unchanged.`, state, codeLine("memory", "if owned is None"), state.operationsCompleted, pid, memoryStats(state));
        continue;
      }
      found.status = "free";
      found.pid = undefined;
      found.requested = undefined;
      found.internalFragmentation = undefined;
      if (partitionMode === "variable") state.blocks = coalesce(state.blocks);
      trace.add(`${pid} released memory`, `The region is returned to the free list${partitionMode === "variable" ? " and adjacent free regions are coalesced" : ""}.`, state, codeLine("memory", 'owned["owner"] = None'), state.operationsCompleted, pid, memoryStats(state));
      continue;
    }
    ensure(kind === "allocate", `Unknown memory operation: ${kind}`);
    ensure(!state.blocks.some(block => block.status === "allocated" && block.pid === pid), `Process ${pid} already owns an allocated block.`);
    const size = integerInput(op.size, 128, 1, 1_000_000_000, "Memory allocation request");
    const freeCandidates = state.blocks.map((b, index) => ({ block: b, index })).filter(x => x.block.status === "free" && x.block.size >= size);
    if (!freeCandidates.length) {
      state.failures += 1;
      const stats = memoryStats(state);
      const reason = stats.free >= size ? "Enough total free memory exists, but no single hole is large enough (external fragmentation)." : "The total free memory is smaller than the request.";
      trace.add(`${pid} allocation failed`, `${reason} Requested ${size}; free ${stats.free}; largest hole ${stats.largestFree}.`, state, codeLine("memory", "if not candidates"), state.operationsCompleted, pid, stats);
      continue;
    }
    let selected = freeCandidates[0]!;
    if (strategy === "Best Fit") selected = freeCandidates.reduce((best, item) => item.block.size < best.block.size ? item : best);
    if (strategy === "Worst Fit") selected = freeCandidates.reduce((best, item) => item.block.size > best.block.size ? item : best);
    const target = state.blocks[selected.index]!;
    const oldSize = target.size;
    if (partitionMode === "variable") {
      const replacement: MemoryBlock[] = [{ start: target.start, size, status: "allocated", pid, requested: size, internalFragmentation: 0 }];
      if (oldSize > size) replacement.push({ start: target.start + size, size: oldSize - size, status: "free" });
      state.blocks.splice(selected.index, 1, ...replacement);
    } else {
      target.status = "allocated";
      target.pid = pid;
      target.requested = size;
      target.internalFragmentation = target.size - size;
    }
    let cursor = 0;
    for (const block of state.blocks) { block.start = cursor; cursor += block.size; }
    state.allocations += 1;
    const stats = memoryStats(state);
    trace.add(`${pid} allocated ${size}`, `${strategy} selected the free block at offset ${target.start}. ${partitionMode === "fixed" ? `${stats.internalFragmentation} total units are currently wasted inside fixed partitions.` : "The variable partition is split; internal fragmentation is zero."}`, state, codeLine("memory", "reserve(blocks"), state.operationsCompleted, pid, stats);
  }
  return trace.finish(`${state.allocations} allocations succeeded; ${state.failures} requests failed.`);
}

export function buildVirtualMemoryTrace(config: Record<string, unknown> = {}): OSTrace {
  recordInput(config, "Virtual-memory configuration");
  const references = list<unknown>(config.references, [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2], "Page references")
    .map((value, index) => integerInput(value, 0, 0, 4095, `Page reference ${index + 1}`));
  ensure(references.length > 0 && references.length <= 120, "Provide 1–120 page references.");
  const capacity = integerInput(config.frames, 3, 1, 16, "Physical frame count");
  const algorithm = enumInput(config.algorithm, "FIFO", ["FIFO", "LRU", "Optimal"] as const, "page replacement algorithm");
  const pageSize = integerInput(config.pageSize, 4096, 256, 65536, "Page size");
  const tlbCapacity = integerInput(config.tlbCapacity, 4, 1, 16, "TLB capacity");
  const tlbEnabled = config.tlbEnabled === undefined ? false : config.tlbEnabled;
  ensure(typeof tlbEnabled === "boolean", "TLB enabled must be true or false.");
  const state: VMState = {
    module: "virtual-memory",
    frames: Array.from({ length: capacity }, (_, frame) => ({ frame, page: null, loadedAt: -1, lastUsed: -1 })),
    pageTable: [], tlb: [], currentReference: null, referenceIndex: 0, references,
    algorithm, hits: 0, faults: 0, replacements: 0, tlbHits: 0, tlbMisses: 0,
    tlbEnabled, pageSize
  };
  const trace = createTrace("virtual-memory", state, OS_LESSONS["virtual-memory"].assumptions);
  const tableEntry = (page: number) => state.pageTable.find(p => p.page === page);
  trace.add("Address space initialized", `${capacity} physical frames; page size ${state.pageSize} bytes; ${algorithm} replacement.`, state, codeLine("virtual-memory", "def reference"));
  references.forEach((page, index) => {
    state.currentReference = page;
    state.referenceIndex = index;
    const existingTlb = state.tlb.find(entry => entry.page === page);
    if (state.tlbEnabled) {
      if (existingTlb) {
        state.tlbHits += 1;
        existingTlb.lastUsed = index;
        trace.add(`TLB hit for page ${page}`, `The TLB already maps virtual page ${page} to frame ${existingTlb.frame}; no page-table walk is needed.`, state, codeLine("virtual-memory", "if page in page_table"), index + 1, `page ${page}`, { tlbHits: state.tlbHits, tlbMisses: state.tlbMisses });
      } else {
        state.tlbMisses += 1;
        trace.add(`TLB miss for page ${page}`, `The TLB has no cached translation. This is not itself a page fault; the page table must be checked.`, state, codeLine("virtual-memory", "if page in page_table"), index + 1, `page ${page}`, { tlbHits: state.tlbHits, tlbMisses: state.tlbMisses });
      }
    }
    const resident = tableEntry(page);
    let frameIndex = resident?.frame ?? -1;
    if (resident && state.frames[frameIndex]?.page === page) {
      state.hits += 1;
      const frame = state.frames[frameIndex]!;
      frame.lastUsed = index;
      if (state.tlbEnabled && !existingTlb) {
        state.tlb.push({ page, frame: frameIndex, lastUsed: index });
        if (state.tlb.length > tlbCapacity) {
          const leastRecentlyUsedIndex = state.tlb.reduce((least, entry, entryIndex, entries) =>
            entry.lastUsed < entries[least]!.lastUsed ? entryIndex : least, 0);
          state.tlb.splice(leastRecentlyUsedIndex, 1);
        }
      }
      trace.add(`Page ${page} hit`, `The page table confirms page ${page} is resident in frame ${frameIndex}.`, state, codeLine("virtual-memory", "update_recency(page)"), index + 1, `page ${page}`, { hits: state.hits, faults: state.faults });
      return;
    }
    state.faults += 1;
    trace.add(`Page fault: ${page}`, `Page ${page} is not resident. The OS must load it into a free frame or choose a victim.`, state, codeLine("virtual-memory", 'return "page fault"'), index + 1, `page ${page}`, { hits: state.hits, faults: state.faults });
    frameIndex = state.frames.findIndex(f => f.page === null);
    if (frameIndex < 0) {
      const nextUse = (candidate: number) => {
        const next = references.slice(index + 1).indexOf(candidate);
        return next < 0 ? Number.POSITIVE_INFINITY : next;
      };
      const victim = algorithm === "FIFO"
        ? state.frames.reduce((a, b) => a.loadedAt <= b.loadedAt ? a : b)
        : algorithm === "LRU"
          ? state.frames.reduce((a, b) => a.lastUsed <= b.lastUsed ? a : b)
          : state.frames.reduce((a, b) => nextUse(a.page!) >= nextUse(b.page!) ? a : b);
      frameIndex = victim.frame;
      const oldPage = victim.page;
      state.pageTable = state.pageTable.filter(entry => entry.page !== oldPage);
      state.tlb = state.tlb.filter(entry => entry.page !== oldPage);
      // Record a consistent eviction snapshot: the victim frame is free before the incoming page is loaded.
      victim.page = null;
      victim.loadedAt = -1;
      victim.lastUsed = -1;
      state.replacements += 1;
      trace.add(`Evict page ${oldPage}`, `${algorithm} selects frame ${frameIndex} as the replacement victim. The old mapping is removed and the frame is now free for the incoming page.`, state, codeLine("virtual-memory", "victim = choose_victim"), index + 1, `frame ${frameIndex}`, { replacements: state.replacements });
    }
    const frame = state.frames[frameIndex]!;
    frame.page = page;
    frame.loadedAt = index;
    frame.lastUsed = index;
    state.pageTable = state.pageTable.filter(entry => entry.page !== page);
    state.pageTable.push({ page, frame: frameIndex, present: true });
    if (state.tlbEnabled) {
      state.tlb = state.tlb.filter(entry => entry.page !== page);
      state.tlb.push({ page, frame: frameIndex, lastUsed: index });
      if (state.tlb.length > tlbCapacity) {
        const leastRecentlyUsedIndex = state.tlb.reduce((least, entry, entryIndex, entries) =>
          entry.lastUsed < entries[least]!.lastUsed ? entryIndex : least, 0);
        state.tlb.splice(leastRecentlyUsedIndex, 1);
      }
    }
    trace.add(`Loaded page ${page} into frame ${frameIndex}`, `The page table now maps ${page} → ${frameIndex}${state.tlbEnabled ? " and the TLB is updated" : ""}.`, state, codeLine("virtual-memory", "load(page"), index + 1, `frame ${frameIndex}`, { hits: state.hits, faults: state.faults, replacements: state.replacements });
  });
  const total = Math.max(1, references.length);
  return trace.finish(`${state.hits} hits, ${state.faults} faults (${(state.faults / total * 100).toFixed(1)}% fault rate), ${state.replacements} replacements.`);
}

function pushThreadFrame(trace: ReturnType<typeof createTrace<ThreadState>>, state: ThreadState, threadId: string, title: string, description: string, line: number) {
  trace.add(title, description, state, line, state.threads.reduce((sum, t) => sum + t.pc, 0), threadId, {
    counter: state.sharedCounter, lockOwner: state.lockOwner ?? "none",
    semaphore: state.semaphore, bufferItems: state.buffer.length
  });
}
export function buildThreadsTrace(config: Record<string, unknown> = {}): OSTrace {
  recordInput(config, "Thread configuration");
  const mode = enumInput(config.mode, "race", ["race", "mutex", "semaphore", "producer-consumer"] as const, "thread demonstration mode");
  const iterations = integerInput(config.iterations, 1, 1, 10, "Thread iterations");
  const capacity = integerInput(config.capacity, 2, 1, 8, "Producer-consumer buffer capacity");
  const state: ThreadState = {
    module: "threads", mode,
    threads: [{ id: "T1", state: "ready", pc: 0, operations: [] }, { id: "T2", state: "ready", pc: 0, operations: [] }],
    sharedCounter: 0, registers: {}, lockOwner: null,
    semaphore: mode === "semaphore" ? 1 : mode === "producer-consumer" ? capacity : 0,
    itemsAvailable: 0, buffer: [], bufferCapacity: capacity, produced: 0, consumed: 0,
    currentThread: null, raceDetected: false, expectedCounter: mode === "producer-consumer" ? 0 : iterations * 2
  };
  const trace = createTrace("threads", state, OS_LESSONS.threads.assumptions);
  trace.add("Threads created", `Two deterministic thread lanes are ready. Mode: ${mode}.`, state, codeLine("threads", "def increment"));
  if (mode === "producer-consumer") {
    const items = list<unknown>(config.items, [11, 22, 33], "Producer items")
      .map((value, index) => integerInput(value, 0, 0, 999, `Producer item ${index + 1}`));
    ensure(items.length <= 12, "Provide at most 12 producer items.");
    if (items.length > 0) {
      state.currentThread = "T2";
      state.threads[1]!.state = "blocked";
      pushThreadFrame(trace, state, "T2", "Consumer blocks: no items available", "The items-available semaphore is zero, so the consumer waits until the producer appends an item and signals it.", codeLine("threads", "items_available.acquire"));
    }
    for (const item of items) {
      if (state.semaphore === 0) {
        state.threads[0]!.state = "blocked";
        state.currentThread = "T1";
        pushThreadFrame(trace, state, "T1", "Producer blocks: no free slots", `The buffer has reached its capacity of ${state.bufferCapacity}. T1 waits until the consumer releases a slot.`, codeLine("threads", "slots.acquire"));
        state.threads[1]!.state = "running";
        state.currentThread = "T2";
        const removed = state.buffer.shift();
        ensure(removed !== undefined, "Consumer cannot remove from an empty buffer.");
        state.itemsAvailable -= 1;
        state.semaphore += 1;
        state.consumed += 1;
        state.threads[1]!.pc += 1;
        state.threads[1]!.operations.push("consume");
        pushThreadFrame(trace, state, "T2", `Consumer removes ${removed}`, `T2 removes the oldest buffered item, signals one free slot and allows the blocked producer to continue.`, codeLine("threads", "buffer.pop(0)"));
        state.threads[1]!.state = "ready";
        state.threads[0]!.state = "ready";
        pushThreadFrame(trace, state, "T1", "Producer wakes", "The free-slot semaphore is now positive, so the blocked producer becomes Ready.", codeLine("threads", "slots.acquire"));
      }
      state.currentThread = "T1";
      state.threads[0]!.state = "running";
      ensure(state.semaphore > 0, "Producer must own a free-slot permit before writing.");
      state.semaphore -= 1;
      state.buffer.push(item);
      state.itemsAvailable += 1;
      state.produced += 1;
      state.threads[0]!.pc += 1;
      state.threads[0]!.operations.push("produce");
      pushThreadFrame(trace, state, "T1", `Producer adds ${item}`, `T1 consumes one free-slot permit and appends ${item}; the items-available semaphore becomes ${state.itemsAvailable}.`, codeLine("threads", "buffer.append(item)"));
      state.threads[0]!.state = "ready";
      if (state.threads[1]!.state === "blocked" && state.itemsAvailable > 0) {
        state.threads[1]!.state = "ready";
        pushThreadFrame(trace, state, "T2", "Consumer wakes", "The producer signals the items-available semaphore. T2 moves from Blocked to Ready.", codeLine("threads", "items_available.release"));
      }
    }
    while (state.buffer.length) {
      state.currentThread = "T2";
      state.threads[1]!.state = "running";
      const removed = state.buffer.shift()!;
      state.itemsAvailable -= 1;
      state.semaphore += 1;
      state.consumed += 1;
      state.threads[1]!.pc += 1;
      state.threads[1]!.operations.push("consume");
      pushThreadFrame(trace, state, "T2", `Consumer drains ${removed}`, `The consumer removes the oldest remaining item and releases one free slot.`, codeLine("threads", "buffer.pop(0)"));
      state.threads[1]!.state = "ready";
    }
    state.currentThread = null;
    state.threads.forEach(thread => { thread.state = "finished"; });
    pushThreadFrame(trace, state, "T2", "Producer-consumer completed", `Produced ${state.produced} items and consumed ${state.consumed}; both semaphores and the empty buffer are consistent.`, codeLine("threads", "items_available.release"));
  } else {
    const criticalSection = (thread: ThreadState["threads"][number]) => {
      state.currentThread = thread.id;
      thread.state = "running";
      const read = state.sharedCounter;
      state.registers[thread.id] = read;
      thread.pc += 1; thread.operations.push("read");
      pushThreadFrame(trace, state, thread.id, `${thread.id} reads counter`, `A local register receives the current shared value ${read}.`, codeLine("threads", 'value = shared["counter"]'));
      const computed = read + 1;
      state.registers[thread.id] = computed;
      thread.pc += 1; thread.operations.push("compute");
      pushThreadFrame(trace, state, thread.id, `${thread.id} computes increment`, `The local result is ${computed}; shared memory is not written until the next operation.`, codeLine("threads", "value = value + 1"));
      state.sharedCounter = computed;
      thread.pc += 1; thread.operations.push("write");
      pushThreadFrame(trace, state, thread.id, `${thread.id} writes counter`, `Shared counter becomes ${computed}.`, codeLine("threads", 'shared["counter"] = value'));
    };
    for (let round = 0; round < iterations; round += 1) {
      if (mode === "race") {
        // Repeatable lost-update interleaving: both threads read before either writes.
        for (const thread of state.threads) {
          state.currentThread = thread.id; thread.state = "running";
          const read = state.sharedCounter;
          state.registers[thread.id] = read;
          thread.pc += 1; thread.operations.push("read");
          pushThreadFrame(trace, state, thread.id, `${thread.id} reads counter`, `A local register receives shared value ${read}. Both threads have not written yet.`, codeLine("threads", 'value = shared["counter"]'));
          thread.state = "ready";
        }
        for (const thread of state.threads) {
          state.currentThread = thread.id; thread.state = "running";
          const computed = (state.registers[thread.id] ?? 0) + 1;
          state.registers[thread.id] = computed;
          thread.pc += 1; thread.operations.push("compute");
          pushThreadFrame(trace, state, thread.id, `${thread.id} computes increment`, `Its local result is ${computed}; shared memory is still ${state.sharedCounter}.`, codeLine("threads", "value = value + 1"));
          thread.state = "ready";
        }
        for (const thread of state.threads) {
          state.currentThread = thread.id; thread.state = "running";
          state.sharedCounter = state.registers[thread.id] ?? state.sharedCounter;
          thread.pc += 1; thread.operations.push("write");
          pushThreadFrame(trace, state, thread.id, `${thread.id} writes counter`, `Shared counter becomes ${state.sharedCounter}. The other thread's earlier value may overwrite an update.`, codeLine("threads", 'shared["counter"] = value'));
          thread.state = "ready";
        }
      } else {
        // Deterministic contention: T1 owns the lock first; T2 visibly blocks until release.
        const first = state.threads[0]!;
        const second = state.threads[1]!;
        state.lockOwner = first.id;
        if (mode === "semaphore") state.semaphore -= 1;
        first.state = "running";
        pushThreadFrame(trace, state, first.id, `${first.id} acquired ${mode === "mutex" ? "mutex" : "binary semaphore"}`, `The synchronization primitive grants its single permit to ${first.id}.`, codeLine("threads", "lock.acquire"));
        second.state = "blocked";
        pushThreadFrame(trace, state, second.id, `${second.id} blocks on synchronization`, `${first.id} still owns the critical section, so ${second.id} cannot enter it yet.`, codeLine("threads", "lock.acquire"));
        criticalSection(first);
        state.lockOwner = null;
        if (mode === "semaphore") state.semaphore += 1;
        first.state = "ready"; second.state = "ready";
        first.pc += 1; first.operations.push("release");
        pushThreadFrame(trace, state, first.id, `${first.id} releases synchronization`, `The lock is released and the waiting ${second.id} becomes Ready.`, codeLine("threads", "lock.release"));
        state.lockOwner = second.id;
        if (mode === "semaphore") state.semaphore -= 1;
        second.state = "running";
        pushThreadFrame(trace, state, second.id, `${second.id} acquires synchronization`, `${second.id} now owns the lock and may enter the critical section.`, codeLine("threads", "lock.acquire"));
        criticalSection(second);
        state.lockOwner = null;
        if (mode === "semaphore") state.semaphore += 1;
        second.state = "ready";
        second.pc += 1; second.operations.push("release");
        pushThreadFrame(trace, state, second.id, `${second.id} releases synchronization`, "The critical section is available again; no thread remains blocked.", codeLine("threads", "lock.release"));
      }
    }
    state.raceDetected = state.sharedCounter < state.expectedCounter;
    state.threads.forEach(thread => { thread.state = "finished"; });
    state.currentThread = null;
    pushThreadFrame(trace, state, "T2", "Thread simulation completed",
      state.raceDetected
        ? `Lost update confirmed: counter is ${state.sharedCounter}, but ${state.expectedCounter} increments were expected.`
        : `All ${state.expectedCounter} increments are preserved.`,
      codeLine("threads", "return"));
  }
  return trace.finish(mode === "race"
    ? `Shared counter=${state.sharedCounter}; expected ${state.expectedCounter}. The interleaving demonstrates a lost update.`
    : mode === "producer-consumer" ? `${state.produced} items produced and ${state.consumed} consumed; buffer contains ${state.buffer.length}.`
    : `Shared counter=${state.sharedCounter}; expected ${state.expectedCounter}. Mutual exclusion preserves both increments.`);
}

function detectCycle(processes: string[], allocations: DeadlockState["allocation"], requests: DeadlockState["requests"]): string[] {
  const edges = new Map<string, string[]>();
  for (const request of requests) {
    const holders = allocations.filter(a => a.resource === request.resource && a.count > 0).map(a => a.process);
    for (const holder of holders) {
      if (!edges.has(request.process)) edges.set(request.process, []);
      edges.get(request.process)!.push(holder);
    }
  }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];
  const visit = (pid: string): string[] => {
    visiting.add(pid);
    stack.push(pid);
    for (const next of edges.get(pid) ?? []) {
      if (visiting.has(next)) {
        const cycleStart = stack.indexOf(next);
        return [...stack.slice(cycleStart), next];
      }
      if (!visited.has(next)) {
        const found = visit(next);
        if (found.length) return found;
      }
    }
    stack.pop();
    visiting.delete(pid);
    visited.add(pid);
    return [];
  };
  for (const pid of processes) {
    if (!visited.has(pid)) {
      const cycle = visit(pid);
      if (cycle.length) return cycle;
    }
  }
  return [];
}
function runBanker(available: number[], allocation: number[][], maximum: number[][]): { safe: boolean; sequence: number[]; need: number[][] } {
  const need = maximum.map((row, i) => row.map((value, j) => value - (allocation[i]?.[j] ?? 0)));
  let work = [...available];
  const finish = allocation.map(() => false);
  const sequence: number[] = [];
  let progress = true;
  while (sequence.length < finish.length && progress) {
    progress = false;
    for (let p = 0; p < finish.length; p += 1) {
      const row = need[p] ?? [];
      if (!finish[p] && row.every((value, r) => value <= (work[r] ?? 0))) {
        work = work.map((value, r) => value + (allocation[p]?.[r] ?? 0));
        finish[p] = true; sequence.push(p); progress = true;
      }
    }
  }
  return { safe: finish.every(Boolean), sequence, need };
}
export function buildDeadlocksTrace(config: Record<string, unknown> = {}): OSTrace {
  recordInput(config, "Deadlock configuration");
  const mode = enumInput(config.mode, "deadlock", ["deadlock", "safe", "prevention", "banker", "banker-unsafe"] as const, "deadlock scenario");
  const state: DeadlockState = {
    module: "deadlocks", mode, processes: ["P1", "P2"],
    resources: [{ id: "R1", instances: 1, available: 0 }, { id: "R2", instances: 1, available: 0 }],
    allocation: [], requests: [], available: [], work: [], need: [], maximum: [], allocated: [],
    safeSequence: [], safe: null, cycle: [], deadlocked: []
  };
  const trace = createTrace("deadlocks", state, OS_LESSONS.deadlocks.assumptions);
  if (mode.startsWith("banker")) {
    const available = list<unknown>(config.available, mode === "banker-unsafe" ? [0, 0, 0] : [3, 3, 2], "Available resource vector");
    const allocation = list<unknown>(config.allocation, [[0, 1, 0], [2, 0, 0], [3, 0, 2], [2, 1, 1], [0, 0, 2]], "Allocation matrix");
    const maximum = list<unknown>(config.maximum, [[7, 5, 3], [3, 2, 2], [9, 0, 2], [2, 2, 2], [4, 3, 3]], "Maximum-demand matrix");
    ensure(available.length > 0 && available.length <= 8, "Provide between 1 and 8 resource types.");
    ensure(allocation.length > 0 && allocation.length <= 16, "Provide between 1 and 16 processes.");
    const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= 1_000_000;
    const isCountRow = (row: unknown): row is number[] => Array.isArray(row) && row.every(isCount);
    ensure(available.every(isCount), "Available resource counts must be non-negative integers no greater than 1,000,000.");
    ensure(allocation.every(isCountRow), "Allocation entries must be non-negative integers no greater than 1,000,000.");
    ensure(maximum.every(isCountRow), "Maximum-demand entries must be non-negative integers no greater than 1,000,000.");
    const availableCounts = available as number[];
    const allocationRows = allocation as number[][];
    const maximumRows = maximum as number[][];
    ensure(allocationRows.length === maximumRows.length && allocationRows.every((row, i) => row.length === availableCounts.length && maximumRows[i]?.length === availableCounts.length), "Banker's matrices must have matching process/resource dimensions.");
    ensure(allocationRows.every((row, i) => row.every((value, j) => value <= (maximumRows[i]?.[j] ?? 0))), "Allocation cannot exceed maximum demand.");
    state.processes = allocationRows.map((_, i) => `P${i}`);
    state.available = [...availableCounts];
    state.work = [...availableCounts];
    state.allocated = allocationRows.map(row => [...row]);
    state.maximum = maximumRows.map(row => [...row]);
    state.resources = availableCounts.map((count, resourceIndex) => {
      const allocatedCount = allocationRows.reduce((sum, row) => sum + (row[resourceIndex] ?? 0), 0);
      return { id: `R${resourceIndex}`, instances: count + allocatedCount, available: count };
    });
    const result = runBanker(availableCounts, allocationRows, maximumRows);
    state.need = result.need;
    trace.add("Need matrix calculated", "Need = Maximum − Allocation for each process and resource type.", state, codeLine("deadlocks", "need = [[maximum[p][r] - allocation[p][r]"));
    let work = [...available];
    let bankerTime = 1;
    for (const p of result.sequence) {
      const need = result.need[p] ?? [];
      const availableBeforeRelease = [...work];
      work = work.map((value, r) => value + (allocationRows[p]?.[r] ?? 0));
      state.work = [...work];
      state.safeSequence.push(`P${p}`);
      trace.add(`P${p} can finish`, `Need ${JSON.stringify(need)} is ≤ Work ${JSON.stringify(availableBeforeRelease)}. P${p} finishes and releases its allocation, increasing Work to ${JSON.stringify(work)}.`, state, codeLine("deadlocks", "if not finish[p]"), bankerTime++, `P${p}`, { processesFinished: result.sequence.indexOf(p) + 1 });
    }
    state.safe = result.safe;
    if (!result.safe) state.safeSequence = [];
    trace.add(result.safe ? "System is SAFE" : "System is UNSAFE", result.safe ? `A safe sequence exists: ${state.safeSequence.join(" → ")}.` : "No unfinished process can satisfy its remaining need with the currently available work vector.", state, codeLine("deadlocks", result.safe ? "return True, safe_sequence" : "return False, []"), bankerTime, undefined, { safe: result.safe ? 1 : 0 });
    return trace.finish(result.safe ? `Safe sequence: ${state.safeSequence.join(" → ")}.` : "No safe sequence exists. This is an unsafe state, not automatic proof of an existing deadlock.");
  }
  const prevention = mode === "prevention";
  const safeScenario = mode === "safe" || prevention;
  if (safeScenario) {
    state.allocation = [{ process: "P1", resource: "R1", count: 1 }];
    state.requests = [{ process: "P2", resource: "R1", count: 1 }];
    if (prevention) state.requests.push({ process: "P1", resource: "R2", count: 1 });
    else state.allocation.push({ process: "P1", resource: "R2", count: 1 });
  } else {
    state.allocation = [{ process: "P1", resource: "R1", count: 1 }, { process: "P2", resource: "R2", count: 1 }];
    state.requests = [{ process: "P1", resource: "R2", count: 1 }, { process: "P2", resource: "R1", count: 1 }];
  }
  const refreshResourceAvailability = () => {
    for (const resource of state.resources) {
      const allocated = state.allocation.filter(edge => edge.resource === resource.id).reduce((sum, edge) => sum + edge.count, 0);
      resource.available = resource.instances - allocated;
    }
  };
  refreshResourceAvailability();
  trace.add("Resources allocated", "Allocation edges point from each resource to the process currently holding it. Available instance counts are derived from the allocations.", state, codeLine("deadlocks", "def add_allocation_edge"));
  trace.add("Processes request resources", "Request edges point from a waiting process to the resource it needs.", state, codeLine("deadlocks", "def add_request_edge"));
  if (prevention) {
    const orderedRequest = state.requests.find(request => request.process === "P1" && request.resource === "R2");
    if (orderedRequest && (state.resources.find(resource => resource.id === "R2")?.available ?? 0) >= orderedRequest.count) {
      state.requests = state.requests.filter(request => request !== orderedRequest);
      state.allocation.push({ process: orderedRequest.process, resource: orderedRequest.resource, count: orderedRequest.count });
      refreshResourceAvailability();
      trace.add("Ordered resource request granted", "P1 acquires R2 while following the global R1 → R2 order. P2 still waits for R1, but P1 is not waiting on P2, so circular wait cannot form.", state, codeLine("deadlocks", "def add_allocation_edge"));
    }
  }
  state.cycle = detectCycle(state.processes, state.allocation, state.requests);
  state.deadlocked = state.cycle.length ? [...new Set(state.cycle.filter(x => x.startsWith("P")))] : [];
  state.safe = state.cycle.length === 0;
  trace.add(state.cycle.length ? "Wait-for cycle detected" : "No wait-for cycle", state.cycle.length ? `Cycle ${state.cycle.join(" → ")}. In this single-instance model, the cycle proves deadlock.` : "No cycle exists in the wait-for graph, so this scenario has no deadlock cycle.", state, codeLine("deadlocks", "return any(visit(node) for node in graph)"), undefined, undefined, { deadlockedProcesses: state.deadlocked.length });
  return trace.finish(state.cycle.length ? `Deadlock involving ${state.deadlocked.join(", ")}.` : prevention ? "Deadlock prevention removes circular wait in this example." : "No deadlock cycle in this example.");
}

function normalizePath(path: string): string {
  const parts: string[] = [];
  for (const segment of path.split("/")) {
    const piece = segment.trim();
    if (!piece || piece === ".") continue;
    if (piece === "..") parts.pop();
    else parts.push(piece);
  }
  return `/${parts.join("/")}`;
}
function pathOf(nodes: FSNode[], id: string): string {
  const parts: string[] = [];
  let current = nodes.find(n => n.id === id);
  while (current && current.parent !== null) {
    parts.unshift(current.name);
    current = nodes.find(n => n.id === current?.parent);
  }
  return `/${parts.join("/")}`;
}
function freeBlocks(state: FileSystemState): number[] {
  return state.blocks.filter(block => block.owner === null).map(block => block.index);
}
function allocateFileBlocks(state: FileSystemState, fileId: string, size: number): { data: number[]; indexBlock?: number } | null {
  const count = Math.max(1, Math.ceil(size / 1024));
  const free = freeBlocks(state);
  if (state.allocation === "contiguous") {
    for (let start = 0; start <= state.blocks.length - count; start += 1) {
      const run = Array.from({ length: count }, (_, i) => start + i);
      if (run.every(i => state.blocks[i]?.owner === null)) {
        run.forEach(i => { state.blocks[i]!.owner = fileId; state.blocks[i]!.role = "data"; });
        return { data: run };
      }
    }
    return null;
  }
  if (state.allocation === "linked") {
    if (free.length < count) return null;
    const selected = free.slice(0, count);
    selected.forEach((index, i) => {
      const block = state.blocks[index]!;
      block.owner = fileId; block.role = "data";
      block.next = selected[i + 1] ?? null;
    });
    return { data: selected };
  }
  if (free.length < count + 1) return null;
  const indexBlock = free[0]!;
  const selected = free.slice(1, count + 1);
  state.blocks[indexBlock]!.owner = fileId;
  state.blocks[indexBlock]!.role = "index";
  selected.forEach(index => { state.blocks[index]!.owner = fileId; state.blocks[index]!.role = "data"; });
  return { data: selected, indexBlock };
}
function releaseFileBlocks(state: FileSystemState, node: FSNode): void {
  for (const index of [...node.blocks, ...(node.indexBlock === undefined ? [] : [node.indexBlock])]) {
    const block = state.blocks[index];
    if (block) { block.owner = null; block.next = null; block.role = "free"; }
  }
}
export function buildFileSystemTrace(config: Record<string, unknown> = {}): OSTrace {
  recordInput(config, "File-system configuration");
  const allocation = enumInput(config.allocation, "contiguous", ["contiguous", "linked", "indexed"] as const, "file allocation model");
  const blockCount = integerInput(config.blockCount, 24, 4, 128, "Storage block count");
  const root: FSNode = { id: "D0", name: "/", type: "directory", parent: null, size: 0, created: 0, modified: 0, permissions: "rwxr-xr-x", blocks: [] };
  const docs: FSNode = { id: "D1", name: "docs", type: "directory", parent: "D0", size: 0, created: 0, modified: 0, permissions: "rwxr-xr-x", blocks: [] };
  const state: FileSystemState = {
    module: "files", allocation, nodes: [root, docs],
    blocks: Array.from({ length: blockCount }, (_, index) => ({ index, owner: null, next: null, role: "free" })),
    currentPath: "/", nextId: 2, operationsCompleted: 0
  };
  const trace = createTrace("files", state, OS_LESSONS.files.assumptions);
  const operations = list<unknown>(config.operations, [
    { type: "createFile", path: "/docs/notes.txt", size: 2300 },
    { type: "createDir", path: "/archive" },
    { type: "rename", path: "/docs/notes.txt", name: "lesson.txt" },
    { type: "move", path: "/docs/lesson.txt", destination: "/archive" },
    { type: "inspect", path: "/archive/lesson.txt" }
  ], "File-system operations");
  ensure(operations.length <= 60, "Use at most 60 file-system operations.");
  trace.add("Virtual file system mounted", `${blockCount} storage blocks are free. Allocation model: ${allocation}.`, state, codeLine("files", "def create_file"));
  const findPath = (rawPath: string) => state.nodes.find(n => pathOf(state.nodes, n.id) === normalizePath(rawPath));
  for (const rawOperation of operations) {
    const op = recordInput(rawOperation, "File-system operation");
    ensure(op.type !== undefined, "Each file-system operation requires a type.");
    state.operationsCompleted += 1;
    const kind = text(op.type, "", "File-system operation type");
    const rawPath = normalizePath(text(op.path, "", "File-system path"));
    if (kind === "createDir" || kind === "createFile") {
      ensure(!findPath(rawPath), `Path already exists: ${rawPath}`);
      const split = rawPath.split("/").filter(Boolean);
      const name = split.pop() ?? "";
      ensure(name.length > 0, "Cannot create a new root entry.");
      const parentPath = `/${split.join("/")}`;
      const parent = findPath(parentPath);
      ensure(parent?.type === "directory", `Parent directory does not exist: ${parentPath}`);
      const id = `N${state.nextId}`;
      const size = kind === "createFile" ? integerInput(op.size, 1024, 1, 1_000_000_000, "File size") : 0;
      let allocationResult: { data: number[]; indexBlock?: number } | null = { data: [] };
      if (kind === "createFile") allocationResult = allocateFileBlocks(state, id, size);
      if (!allocationResult) {
        trace.add(`Storage full: ${name}`, `No suitable storage blocks are available for ${size} bytes under ${allocation}.`, state, codeLine("files", 'entry["blocks"] = allocation(self.blocks, size)'), state.operationsCompleted, name, { freeBlocks: freeBlocks(state).length });
        continue;
      }
      state.nextId += 1;
      const node: FSNode = {
        id, name, type: kind === "createDir" ? "directory" : "file", parent: parent.id,
        size, created: state.operationsCompleted, modified: state.operationsCompleted,
        permissions: kind === "createDir" ? "rwxr-xr-x" : "rw-r--r--",
        blocks: allocationResult.data, ...(allocationResult.indexBlock === undefined ? {} : { indexBlock: allocationResult.indexBlock })
      };
      state.nodes.push(node);
      trace.add(`${kind === "createDir" ? "Directory" : "File"} ${name} created`, `${rawPath} is added under ${parentPath}.${kind === "createFile" ? ` ${size} bytes occupy blocks ${node.blocks.join(", ")}${node.indexBlock === undefined ? "" : ` with index block ${node.indexBlock}`}.` : ""}`, state, codeLine("files", "self.entries[path]"), state.operationsCompleted, id, { allocatedBlocks: node.blocks.length + (node.indexBlock === undefined ? 0 : 1) });
    } else if (kind === "rename") {
      const node = findPath(rawPath);
      ensure(node && node.parent !== null, `Entry not found: ${rawPath}`);
      const newName = text(op.name, "", "New entry name");
      ensure(!newName.includes("/") && newName !== "." && newName !== "..", "A name cannot contain path separators.");
      const parent = node.parent;
      ensure(!state.nodes.some(n => n.parent === parent && n.name === newName && n.id !== node.id), `Name already exists in directory: ${newName}`);
      const old = node.name; node.name = newName; node.modified += 1;
      trace.add(`${old} renamed`, `${pathOf(state.nodes, node.id)} now resolves to the new name.`, state, codeLine("files", "self.entries[path]"), state.operationsCompleted, node.id);
    } else if (kind === "move") {
      const node = findPath(rawPath);
      const destination = findPath(normalizePath(text(op.destination, "", "Move destination")));
      ensure(node && node.parent !== null && destination?.type === "directory", "Move requires an existing entry and destination directory.");
      ensure(!state.nodes.some(n => n.id !== node.id && n.parent === destination.id && n.name === node.name), "Destination already contains an entry with that name.");
      let ancestor: FSNode | undefined = destination;
      while (ancestor) {
        ensure(ancestor.id !== node.id, "Cannot move a directory into itself or one of its descendants.");
        ancestor = ancestor.parent ? state.nodes.find(n => n.id === ancestor?.parent) : undefined;
      }
      node.parent = destination.id; node.modified += 1;
      trace.add(`${node.name} moved`, `The directory entry now belongs to ${pathOf(state.nodes, destination.id)}. Storage blocks stay with the file.`, state, codeLine("files", "self.entries[path]"), state.operationsCompleted, node.id);
    } else if (kind === "delete") {
      const node = findPath(rawPath);
      ensure(node && node.parent !== null, `Entry not found: ${rawPath}`);
      const descendants = new Set([node.id]);
      let changed = true;
      while (changed) { changed = false; for (const item of state.nodes) if (item.parent && descendants.has(item.parent) && !descendants.has(item.id)) { descendants.add(item.id); changed = true; } }
      for (const item of state.nodes.filter(n => descendants.has(n.id))) if (item.type === "file") releaseFileBlocks(state, item);
      state.nodes = state.nodes.filter(n => !descendants.has(n.id));
      trace.add(`${node.name} deleted`, `${descendants.size} directory entr${descendants.size === 1 ? "y" : "ies"} removed and file storage blocks released.`, state, codeLine("files", "return self.entries.pop(path, None)"), state.operationsCompleted, node.id);
    } else if (kind === "inspect") {
      const node = findPath(rawPath);
      ensure(node, `Entry not found: ${rawPath}`);
      trace.add(`${node.name} inspected`, `${node.type}; path ${rawPath}; size ${node.size}; permissions ${node.permissions}; blocks ${node.blocks.join(", ") || "none"}.`, state, codeLine("files", "return entry"), state.operationsCompleted, node.id);
    } else throw new Error(`Unknown file operation: ${kind}`);
  }
  return trace.finish(`${state.nodes.filter(n => n.type === "file").length} files and ${state.nodes.filter(n => n.type === "directory").length} directories are currently present.`);
}

function diskAddMove(trace: ReturnType<typeof createTrace<DiskState>>, state: DiskState, target: number, kind: "service" | "boundary" | "wrap") {
  const from = state.head;
  state.path.push({ from, to: target, kind });
  state.totalMovement += Math.abs(target - from);
  state.head = target;
  if (kind === "service") {
    state.serviceOrder.push(target);
    const index = state.remaining.indexOf(target);
    if (index >= 0) state.remaining.splice(index, 1);
  }
  trace.add(kind === "service" ? `Serviced cylinder ${target}` : kind === "wrap" ? `Head wraps to ${target}` : `Head reaches boundary ${target}`,
    kind === "service" ? `The disk head moves ${Math.abs(target - from)} cylinders and completes the request at ${target}.` : kind === "wrap" ? `The circular policy moves from ${from} to ${target}; wrap movement is included in the total.` : `The sweep reaches the disk boundary at ${target} before reversing or wrapping.`,
    state, codeLine("disk", "order.append"), state.path.length, `cylinder ${target}`, { totalMovement: state.totalMovement, serviced: state.serviceOrder.length });
}
export function buildDiskTrace(config: Record<string, unknown> = {}): OSTrace {
  recordInput(config, "Disk configuration");
  const cylinders = integerInput(config.cylinders, 200, 2, 10000, "Cylinder count");
  const head = integerInput(config.head, 53, 0, cylinders - 1, "Initial disk-head position");
  const rawRequests = list<unknown>(config.requests, [98, 183, 37, 122, 14, 124, 65, 67], "Disk requests");
  ensure(rawRequests.length <= 100, "Provide at most 100 disk requests; an empty queue is valid.");
  const requests = rawRequests.map((value, index) => integerInput(value, 0, 0, cylinders - 1, `Disk request ${index + 1}`));
  const algorithm = enumInput(config.algorithm, "FCFS", ["FCFS", "SSTF", "SCAN", "C-SCAN", "LOOK", "C-LOOK"] as const, "disk-scheduling algorithm");
  const direction = enumInput(config.direction, "right", ["left", "right"] as const, "disk-head direction");
  const state: DiskState = { module: "disk", algorithm, head, initialHead: head, cylinders, requests: [...requests], remaining: [...requests], serviceOrder: [], path: [], direction, totalMovement: 0 };
  const trace = createTrace("disk", state, OS_LESSONS.disk.assumptions);
  trace.add("Disk queue loaded", `${requests.length} requests; head at ${head}; ${algorithm}; initial direction ${direction}.`, state, codeLine("disk", "def disk_schedule"));
  if (algorithm === "FCFS") {
    for (const target of requests) diskAddMove(trace, state, target, "service");
  } else if (algorithm === "SSTF") {
    while (state.remaining.length) {
      const target = [...state.remaining].sort((a, b) => Math.abs(a - state.head) - Math.abs(b - state.head) || a - b)[0]!;
      diskAddMove(trace, state, target, "service");
    }
  } else if (requests.length > 0) {
    const sorted = [...requests].sort((a, b) => a - b);
    const right = sorted.filter(x => x >= head);
    const left = sorted.filter(x => x < head);
    const first = direction === "right" ? right : left;
    const second = direction === "right" ? left : right;
    const orderFirst = direction === "right" ? [...first].sort((a, b) => a - b) : [...first].sort((a, b) => b - a);
    const orderSecond = direction === "right" ? [...second].sort((a, b) => b - a) : [...second].sort((a, b) => a - b);
    for (const target of orderFirst) diskAddMove(trace, state, target, "service");
    if (algorithm === "SCAN") {
      const boundary = direction === "right" ? cylinders - 1 : 0;
      if (state.head !== boundary) diskAddMove(trace, state, boundary, "boundary");
      for (const target of orderSecond) diskAddMove(trace, state, target, "service");
    } else if (second.length && algorithm === "C-SCAN") {
      const boundary = direction === "right" ? cylinders - 1 : 0;
      if (state.head !== boundary) diskAddMove(trace, state, boundary, "boundary");
      const wrap = direction === "right" ? 0 : cylinders - 1;
      if (state.head !== wrap) diskAddMove(trace, state, wrap, "wrap");
      const wrapped = direction === "right" ? [...second].sort((a, b) => a - b) : [...second].sort((a, b) => b - a);
      for (const target of wrapped) diskAddMove(trace, state, target, "service");
    } else if (second.length && algorithm === "C-LOOK") {
      const wrap = direction === "right" ? Math.min(...second) : Math.max(...second);
      if (state.head !== wrap) diskAddMove(trace, state, wrap, "wrap");
      const wrapped = direction === "right" ? [...second].sort((a, b) => a - b) : [...second].sort((a, b) => b - a);
      for (const target of wrapped) diskAddMove(trace, state, target, "service");
    } else {
      for (const target of orderSecond) diskAddMove(trace, state, target, "service");
    }
  }
  const avg = state.totalMovement / Math.max(1, state.serviceOrder.length);
  return trace.finish(`${state.serviceOrder.length} requests serviced; total head movement ${state.totalMovement}; average ${avg.toFixed(2)} cylinders/request.`);
}

export function buildIPCTrace(config: Record<string, unknown> = {}): OSTrace {
  recordInput(config, "IPC configuration");
  const mechanism = enumInput(config.mechanism, "pipe", ["pipe", "named-pipe", "shared-memory", "message-passing", "message-queue"] as const, "IPC mechanism");
  const processIds = list<unknown>(config.processes, ["P1", "P2"], "IPC processes")
    .map((value, index) => text(value, `P${index + 1}`, `IPC process ${index + 1} ID`));
  ensure(processIds.length >= 2 && processIds.length <= 8 && new Set(processIds).size === processIds.length, "Provide 2–8 unique IPC process IDs.");
  const pipeSender = processIds[0]!;
  const pipeReceiver = processIds[1]!;
  const state: IPCState = {
    module: "ipc", mechanism,
    processes: processIds.map(id => ({ id, state: "ready" as const })),
    channel: [], pendingSends: [], pendingReceives: [], sharedMemory: "", sent: 0, received: 0, operationsCompleted: 0,
    capacity: integerInput(config.capacity, 3, 1, 20, "IPC channel capacity"),
    lastSender: null, lastReceiver: null, blocking: []
  };
  const trace = createTrace("ipc", state, OS_LESSONS.ipc.assumptions);
  const operations = list<unknown>(config.operations, [
    { type: "send", from: pipeSender, to: pipeReceiver, message: "hello" },
    { type: "send", from: pipeSender, to: pipeReceiver, message: "page ready" },
    { type: "receive", from: pipeReceiver },
    { type: "receive", from: pipeReceiver }
  ], "IPC operations");
  ensure(operations.length <= 60, "Use at most 60 IPC operations.");
  let messageSequence = 0;
  const isPipe = mechanism === "pipe" || mechanism === "named-pipe";
  const removeBlocking = (pid: string, kind: "send" | "receive") => {
    const index = state.blocking.indexOf(`${pid}:${kind}`);
    if (index >= 0) state.blocking.splice(index, 1);
    const process = state.processes.find(item => item.id === pid);
    if (process) process.state = "ready";
  };
  const findMessageFor = (pid: string) => state.channel.findIndex(message => message.receiver === pid);
  const deliverWaitingReceivers = () => {
    for (let index = 0; index < state.pendingReceives.length; index += 1) {
      const waiting = state.pendingReceives[index]!;
      const messageIndex = findMessageFor(waiting.processId);
      if (messageIndex < 0) continue;
      const [message] = state.channel.splice(messageIndex, 1);
      state.pendingReceives.splice(index, 1); index -= 1;
      state.received += 1; state.lastReceiver = waiting.processId;
      removeBlocking(waiting.processId, "receive");
      trace.add(`${waiting.processId} receives waiting message`, `A message from ${message!.sender} is delivered to the process that had blocked in receive.`, state, codeLine("ipc", "self.buffer.pop(index)"), state.operationsCompleted, waiting.processId, { received: state.received, queued: state.channel.length });
    }
  };
  const resumePendingSenders = () => {
    while (state.channel.length < state.capacity && state.pendingSends.length) {
      const pending = state.pendingSends.shift()!;
      state.channel.push(pending); state.sent += 1; state.lastSender = pending.sender;
      removeBlocking(pending.sender, "send");
      trace.add(`${pending.sender} resumes blocked send`, `A buffer slot became free, so pending message ${pending.sequence} is now enqueued for ${pending.receiver}.`, state, codeLine("ipc", "self.buffer.append(message)"), state.operationsCompleted, pending.sender, { sent: state.sent, queued: state.channel.length });
      deliverWaitingReceivers();
    }
  };
  trace.add(`${mechanism} channel created`, isPipe
    ? `A bounded FIFO ${mechanism === "pipe" ? "pipe" : "named FIFO"} is modeled as a unidirectional ${pipeSender} → ${pipeReceiver} channel.`
    : mechanism === "message-passing" ? "Processes exchange addressed messages; each receiver consumes the oldest message addressed to it."
      : mechanism === "message-queue" ? "Messages are stored in a bounded queue with sender and receiver identities; readers select the oldest message addressed to them."
        : "Two simulated processes can read and write the same shared region; this is separate from message buffering.", state, codeLine("ipc", "class Channel"));
  for (const rawOperation of operations) {
    state.operationsCompleted += 1;
    const op = recordInput(rawOperation, "IPC operation");
    ensure(op.type !== undefined, "Each IPC operation requires a type.");
    const kind = text(op.type, "", "IPC operation type");
    const requestedProcess = kind === "send" || kind === "write" ? (op.from ?? op.process) : (op.process ?? op.from ?? op.to);
    const processId = text(requestedProcess, kind === "send" || kind === "write" ? pipeSender : pipeReceiver, "IPC process ID");
    const process = state.processes.find(item => item.id === processId);
    ensure(process, `Unknown IPC process: ${processId}`);
    ensure(process.state !== "blocked", `${processId} is blocked and cannot execute another operation until it is awakened.`);
    const blocking = op.blocking === undefined ? true : op.blocking;
    ensure(typeof blocking === "boolean", "IPC blocking must be true or false.");
    if (mechanism === "shared-memory") {
      if (kind === "send" || kind === "write") {
        const value = op.message ?? op.value ?? "";
        ensure(typeof value === "string" && value.length <= 2048, "Shared-memory value must be text up to 2048 characters.");
        state.sharedMemory = value;
        state.sent += 1; state.lastSender = processId;
        trace.add("Shared memory written", `${processId} writes "${state.sharedMemory}" into the shared region. Both processes can observe this same region.`, state, codeLine("ipc", "region[0] = value"), state.operationsCompleted, processId, { sent: state.sent, received: state.received });
      } else if (kind === "receive" || kind === "read") {
        state.lastReceiver = processId; state.received += 1;
        trace.add("Shared memory read", `${processId} reads "${state.sharedMemory || "(empty)"}" from the shared region.`, state, codeLine("ipc", "return region[0]"), state.operationsCompleted, processId, { sent: state.sent, received: state.received });
      } else throw new Error(`Unknown shared-memory operation: ${kind}`);
      continue;
    }
    if (kind === "send" || kind === "write") {
      const receiver = text(op.to, processId === pipeSender ? pipeReceiver : pipeSender, "IPC receiver ID");
      ensure(state.processes.some(item => item.id === receiver), `Unknown IPC receiver: ${receiver}`);
      if (isPipe) {
        ensure(processId === pipeSender && receiver === pipeReceiver, `This educational pipe is unidirectional: only ${pipeSender} sends to ${pipeReceiver}.`);
        ensure(receiver !== processId, "A pipe sender and receiver must be different processes.");
      }
      const payload = text(op.message, "message", "Message payload");
      ensure(payload.length <= 2048, "Message payload must not exceed 2048 characters.");
      const message: IPCMessage = { sender: processId, receiver, message: payload, sequence: ++messageSequence };
      if (state.channel.length >= state.capacity) {
        if (blocking) {
          process.state = "blocked";
          state.pendingSends.push(message);
          if (!state.blocking.includes(`${processId}:send`)) state.blocking.push(`${processId}:send`);
          trace.add(`${processId} blocks on full channel`, `The ${mechanism} buffer contains ${state.capacity} messages. Message ${message.sequence} is retained as a pending blocking send until a receiver frees a slot.`, state, codeLine("ipc", 'return "blocked"'), state.operationsCompleted, processId);
        } else trace.add(`${processId} send would block`, `The ${mechanism} buffer is full; this non-blocking send is not queued.`, state, codeLine("ipc", 'return "blocked"'), state.operationsCompleted, processId);
        continue;
      }
      state.channel.push(message); state.sent += 1; state.lastSender = processId; process.state = "ready";
      trace.add(`${processId} sends to ${receiver}`, `Message ${message.sequence} ("${message.message}") is enqueued for ${receiver}. Queue length is ${state.channel.length}.`, state, codeLine("ipc", "self.buffer.append(message)"), state.operationsCompleted, processId, { sent: state.sent, queued: state.channel.length });
      deliverWaitingReceivers();
    } else if (kind === "receive" || kind === "read") {
      if (isPipe) ensure(processId === pipeReceiver, `This educational pipe can only be read by its receiving endpoint ${pipeReceiver}.`);
      const messageIndex = findMessageFor(processId);
      if (messageIndex < 0) {
        if (blocking) {
          process.state = "blocked";
          if (!state.pendingReceives.some(item => item.processId === processId)) state.pendingReceives.push({ processId, sequence: state.operationsCompleted });
          if (!state.blocking.includes(`${processId}:receive`)) state.blocking.push(`${processId}:receive`);
          trace.add(`${processId} blocks on empty channel`, `No message addressed to ${processId} is available. The process waits for a matching send.`, state, codeLine("ipc", 'return "blocked", None'), state.operationsCompleted, processId);
        } else trace.add(`${processId} receive would block`, `No message addressed to ${processId} is available; the non-blocking receive returns immediately.`, state, codeLine("ipc", 'return "blocked", None'), state.operationsCompleted, processId);
        continue;
      }
      const [message] = state.channel.splice(messageIndex, 1);
      state.received += 1; state.lastReceiver = processId; process.state = "ready";
      trace.add(`${processId} receives from ${message!.sender}`, `Message ${message!.sequence} ("${message!.message}") is removed from the queue and delivered to ${processId}.`, state, codeLine("ipc", "self.buffer.pop(index)"), state.operationsCompleted, processId, { received: state.received, queued: state.channel.length });
      resumePendingSenders();
    } else throw new Error(`Unknown IPC operation: ${kind}`);
  }
  return trace.finish(`${state.sent} messages sent, ${state.received} received, ${state.channel.length} queued, ${state.pendingSends.length} sends pending and ${state.pendingReceives.length} receives blocked.`);
}

export function buildSystemCallTrace(config: Record<string, unknown> = {}): OSTrace {
  recordInput(config, "System-call configuration");
  const state: SyscallState = {
    module: "system-calls", mode: "user",
    process: { pid: 100, program: "application.py", pc: 0, alive: true },
    children: [], descriptors: [], resources: [
      { path: "/docs/hello.txt", content: "Hello from the simulated kernel." },
      { path: "/tmp/output.txt", content: "" }
    ],
    arguments: [], returnValue: "", error: null, childPid: null, call: "ready",
    timeline: [{ mode: "user", label: "Application starts in user mode" }]
  };
  const trace = createTrace("system-calls", state, OS_LESSONS["system-calls"].assumptions);
  const operations = list<unknown>(config.operations, [
    { name: "open", path: "/docs/hello.txt" },
    { name: "read", fd: 3, size: 64 },
    { name: "close", fd: 3 },
    { name: "fork" },
    { name: "exec", program: "worker.py" }
  ], "System-call operations");
  ensure(operations.length > 0 && operations.length <= 40, "Use 1–40 system calls.");
  let nextFd = 3;
  let nextPid = 101;
  let successfulCalls = 0;
  trace.add("Application ready", "The application is running in user mode. It must cross the system-call boundary to request kernel services.", state, codeLine("system-calls", "def system_call"));
  for (const rawOperation of operations) {
    const op = recordInput(rawOperation, "System-call operation");
    ensure(op.name !== undefined, "Each system-call operation requires a name.");
    const name = enumInput(op.name, "open", ["open", "read", "write", "close", "fork", "exec"] as const, "system call");
    state.call = name;
    state.arguments = Object.entries(op).filter(([key]) => key !== "name").map(([key, value]) => `${key}=${String(value)}`);
    state.error = null;
    state.returnValue = "";
    state.process.pc += 1;
    state.mode = "user";
    state.timeline.push({ mode: "user", label: `Application invokes ${name}()` });
    trace.add(`${name} requested`, `User-mode process ${state.process.pid} invokes ${name}(${state.arguments.join(", ")}).`, state, codeLine("system-calls", 'process.mode = "kernel"'), state.timeline.length, `PID ${state.process.pid}`);
    state.mode = "kernel";
    state.timeline.push({ mode: "kernel", label: "Trap into kernel mode" });
    trace.add("Kernel entry", "The system-call interface validates the request and transfers control to the simulated kernel.", state, codeLine("system-calls", 'if name == "open"'), state.timeline.length);
    let result = "";
    if (name === "open") {
      const rawPath = typeof op.path === "string" && op.path.trim() ? op.path : null;
      if (rawPath === null) state.error = "EINVAL: open requires a non-empty path";
      else {
        const path = normalizePath(rawPath);
        const file = state.resources.find(resource => resource.path === path);
        if (!file) state.error = "ENOENT: path does not exist";
        else {
          const fd = nextFd++;
          state.descriptors.push({ fd, path, position: 0, content: file.content });
          result = String(fd);
        }
      }
    } else if (name === "read") {
      const fd = typeof op.fd === "number" && Number.isSafeInteger(op.fd) ? op.fd : -1;
      const descriptor = state.descriptors.find(item => item.fd === fd);
      if (!descriptor) state.error = "EBADF: invalid file descriptor";
      else {
        const size = op.size === undefined ? 32 : op.size;
        if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 0 || size > 4096) state.error = "EINVAL: read size must be an integer from 0 to 4096";
        else {
          const resource = state.resources.find(item => item.path === descriptor.path);
          if (!resource) state.error = "ENOENT: file no longer exists";
          else {
            descriptor.content = resource.content;
            const data = resource.content.slice(descriptor.position, descriptor.position + size);
            descriptor.position += data.length;
            result = JSON.stringify(data);
          }
        }
      }
    } else if (name === "write") {
      const fd = typeof op.fd === "number" && Number.isSafeInteger(op.fd) ? op.fd : -1;
      const descriptor = state.descriptors.find(item => item.fd === fd);
      if (!descriptor) state.error = "EBADF: invalid file descriptor";
      else if (typeof op.data !== "string" || op.data.length > 4096) state.error = "EINVAL: write data must be text up to 4096 characters";
      else {
        const resource = state.resources.find(item => item.path === descriptor.path);
        if (!resource) state.error = "ENOENT: file no longer exists";
        else {
          const data = op.data;
          const prefix = resource.content.slice(0, descriptor.position);
          const suffix = resource.content.slice(descriptor.position + data.length);
          resource.content = prefix + data + suffix;
          descriptor.position += data.length;
          for (const openDescriptor of state.descriptors) {
            if (openDescriptor.path === resource.path) openDescriptor.content = resource.content;
          }
          result = String(data.length);
        }
      }
    } else if (name === "close") {
      const fd = typeof op.fd === "number" && Number.isSafeInteger(op.fd) ? op.fd : -1;
      const index = state.descriptors.findIndex(descriptor => descriptor.fd === fd);
      if (index < 0) state.error = "EBADF: invalid file descriptor";
      else { state.descriptors.splice(index, 1); result = "0"; }
    } else if (name === "fork") {
      state.childPid = nextPid++;
      state.children.push({
        pid: state.childPid,
        parentPid: state.process.pid,
        program: state.process.program,
        pc: state.process.pc,
        alive: true,
        forkReturn: 0,
        inheritedDescriptors: state.descriptors.map(descriptor => descriptor.fd)
      });
      result = String(state.childPid);
    } else if (name === "exec") {
      if (typeof op.program !== "string" || !op.program.trim()) state.error = "EINVAL: exec requires a non-empty program name";
      else {
        state.process.program = op.program.trim();
        state.process.pc = 0;
        result = "0";
      }
    }
    state.returnValue = result;
    if (!state.error) successfulCalls += 1;
    state.timeline.push({ mode: "kernel", label: state.error ? `Kernel returns ${state.error}` : `Kernel completes ${name}() → ${result || "0"}` });
    trace.add(state.error ? `${name} failed` : `${name} completed`, state.error ? state.error : `Kernel operation completed; return value is ${result || "0"}.`, state, codeLine("system-calls", `result = kernel.${name}(`), state.timeline.length, undefined, { openDescriptors: state.descriptors.length });
    state.mode = "user";
    state.timeline.push({ mode: "user", label: "Return to user mode" });
    trace.add("User mode resumed", "Control returns to the application with the result or error code.", state, codeLine("system-calls", 'process.mode = "user"'), state.timeline.length);
  }
  return trace.finish(`${successfulCalls} simulated kernel operations completed; ${state.descriptors.length} file descriptors remain open.`);
}

export function getDefaultOSConfig(module: OSModuleId): string {
  const defaults: Record<OSModuleId, Record<string, unknown>> = {
    processes: { processes: sampleProcesses },
    scheduling: { algorithm: "FCFS", quantum: 2, processes: sampleProcesses.map(process => Object.fromEntries(Object.entries(process).filter(([key]) => key !== "ioAt" && key !== "ioDuration"))) },
    memory: { memorySize: 2048, partitionMode: "variable", strategy: "First Fit", operations: [{ type: "allocate", pid: "P1", size: 240 }, { type: "allocate", pid: "P2", size: 520 }, { type: "allocate", pid: "P3", size: 320 }, { type: "release", pid: "P2" }, { type: "allocate", pid: "P4", size: 400 }] },
    "virtual-memory": { algorithm: "FIFO", frames: 3, pageSize: 4096, tlbEnabled: true, tlbCapacity: 4, references: [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2] },
    threads: { mode: "race", iterations: 1, capacity: 2, items: [11, 22, 33] },
    deadlocks: { mode: "deadlock" },
    files: { allocation: "contiguous", blockCount: 24, operations: [{ type: "createFile", path: "/docs/notes.txt", size: 2300 }, { type: "createDir", path: "/archive" }, { type: "rename", path: "/docs/notes.txt", name: "lesson.txt" }, { type: "move", path: "/docs/lesson.txt", destination: "/archive" }, { type: "inspect", path: "/archive/lesson.txt" }] },
    disk: { algorithm: "FCFS", head: 53, cylinders: 200, direction: "right", requests: [98, 183, 37, 122, 14, 124, 65, 67] },
    ipc: { mechanism: "pipe", capacity: 3, operations: [{ type: "send", from: "P1", to: "P2", message: "hello" }, { type: "send", from: "P1", to: "P2", message: "page ready" }, { type: "receive", from: "P2" }, { type: "receive", from: "P2" }] },
    "system-calls": { operations: [{ name: "open", path: "/docs/hello.txt" }, { name: "read", fd: 3, size: 64 }, { name: "close", fd: 3 }, { name: "fork" }, { name: "exec", program: "worker.py" }] }
  };
  return JSON.stringify(defaults[module], null, 2);
}
export function buildOSSimulation(module: OSModuleId, config: Record<string, unknown> = {}): OSTrace {
  recordInput(config, "Simulation configuration");
  switch (module) {
    case "processes": return buildProcessTrace(config);
    case "scheduling": return buildSchedulingTrace(config);
    case "memory": return buildMemoryTrace(config);
    case "virtual-memory": return buildVirtualMemoryTrace(config);
    case "threads": return buildThreadsTrace(config);
    case "deadlocks": return buildDeadlocksTrace(config);
    case "files": return buildFileSystemTrace(config);
    case "disk": return buildDiskTrace(config);
    case "ipc": return buildIPCTrace(config);
    case "system-calls": return buildSystemCallTrace(config);
    default: throw new Error(`Unknown operating-system module: ${String(module)}`);
  }
}

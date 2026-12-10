# CODEVISUAL — Operating Systems Lab (10 modules)

This package adds a separate, lazy-loaded **Operating Systems Lab** workspace to the existing CODEVISUAL application. It does not control the host operating system and does not modify real processes, memory, disks, files, IPC channels, or kernel state.

## Included modules

1. **Process Management** — New/Ready/Running/Waiting/Terminated lifecycle, I/O blocking and return, queues, simulated PCB/register/memory/resource fields.
2. **CPU Scheduling** — FCFS, non-preemptive SJF, SRTF, Round Robin, preemptive and non-preemptive Priority; Gantt chart, response/wait/turnaround metrics, utilization, throughput, context switches, and same-input policy comparison.
3. **Memory Management** — variable and fixed partitions, First Fit, Best Fit, Worst Fit, allocate/release, internal and external fragmentation indicators.
4. **Virtual Memory & Paging** — FIFO, LRU, Optimal, frames, page table, optional TLB, and separate TLB-hit/miss and page-hit/fault counters.
5. **Threads & Concurrency** — deterministic lost-update race, mutex contention, binary-semaphore contention, and bounded producer-consumer with separate free-slot and items-available semaphore counts.
6. **Deadlocks** — resource-allocation graph, cycle analysis in the documented single-instance scenario, prevention example, and Banker's safe/unsafe analysis.
7. **File Systems** — virtual directory hierarchy, metadata, create/delete/rename/move/inspect, and contiguous/linked/indexed block-allocation models.
8. **Disk Scheduling** — FCFS, SSTF, SCAN, C-SCAN, LOOK, C-LOOK with service sequence and actual head movement.
9. **IPC** — bounded unidirectional pipe/named-pipe model, addressed message passing and message queue, blocking sender/receiver behavior, and shared-memory read/write model.
10. **System Calls & Modes** — educational open/read/write/close/fork/exec, simulated descriptors/resources, user/kernel transitions, results and error cases.

## Shared learning experience

- Deterministic event traces with immutable state snapshots.
- Play, Pause, Previous, Next, Reset and adjustable speed.
- A windowed event timeline, module-specific visualization and state inspector.
- Current event explanation, actual simulation metrics, and line references into the accompanying Python-style model sketch.
- Editable JSON inputs and sample configurations for controlled experimentation.
- CPU policy comparison across the same input workload.

The Python panel is explicitly labelled a **model sketch**: the simulation is executed by the TypeScript simulation engines, not by running the displayed Python text. Helper routines in the sketches summarize policy choices rather than claiming to be a complete executable Python package.

## Important simulation assumptions

- CPU scheduling is a single-core, discrete-tick model. Context-switch counts are reported, but context-switch time overhead is not added to simulated time. Policy tie-breaking is deterministic and described in the lesson panel. SJF/SRTF can starve long jobs and priority scheduling can starve low-priority jobs under sustained competing arrivals; no aging or starvation-prevention policy is modeled.
- The memory model represents contiguous allocation. Fixed partitions can expose internal fragmentation; external fragmentation is reported as not applicable for this fixed-partition model. Variable partitions coalesce adjacent free blocks, and external fragmentation is total free space minus the largest free hole.
- Paging uses fixed-size pages and one process page table. A TLB miss is not counted as a page fault. Disk I/O latency, dirty pages and multi-level page-table costs are not modeled.
- Thread execution is a deterministic educational interleaving, not actual parallel execution or a hardware memory model. The producer-consumer demo uses a bounded FIFO buffer and two semaphore counts.
- Resource-graph cycle conclusions are restricted to the single-instance scenario. With multiple instances, a cycle alone is insufficient; the separate Banker's safety analysis distinguishes unsafe from confirmed deadlock.
- The file system is in-memory and virtual. Allocation models illustrate contiguous, linked and indexed block organization; they do not claim to reproduce one particular real file system.
- Disk scheduling measures cylinder movement only, not rotational latency, transfer time, or SSD behavior. SCAN reaches an edge; LOOK reverses at the last pending request; circular variants include wrap movement when opposite-side requests remain. C-SCAN does not add an empty boundary-and-wrap trip after all requests have already been serviced in the first sweep.
- The pipe/named-pipe example is a bounded, unidirectional FIFO from the first configured process endpoint to the second. IPC endpoints can be configured as 2–8 unique process IDs. Message passing and message queues keep sender/receiver identities. Shared memory is a distinct common-region model.
- System-call names and behavior are platform-neutral educational models; no actual system call is issued to the host OS.

## Tests

The QA update adds repeatable checks and a diagnostic benchmark:

```powershell
npm.cmd run test:os-simulator
npm.cmd run test:os-simulator-properties
npm.cmd run test:os-simulator-reference
npm.cmd run benchmark:os-simulator
```

The core test suite checks all ten default modules, deterministic frame structure and code-line references, process lifecycle, six scheduling policies and metrics, memory allocation/fragmentation, FIFO/LRU/Optimal and TLB distinction, race/mutex/semaphore/producer-consumer behavior, deadlock and Banker's analysis, all three file-allocation models, six disk algorithms, addressed/blocking IPC, shared memory, and six system calls. The deterministic property suite checks snapshots and invariants across generated workloads. The independent reference suite compares randomized CPU schedules, page replacement, memory-fit decisions, and all six disk-scheduling paths against separate reference calculations. The benchmark script measures engine trace-generation workloads; it does not claim browser FPS or DOM paint measurements.

## Quality assurance notes

- Deadlock wait-for graph frames use a monotonically increasing event-step time because the graph scenario has no simulated wall clock; Banker frames retain their explicit safety-check step numbers.
- The wait-for graph UI reports “Deadlock cycle” / “No cycle”; the separate Banker's Algorithm UI reports “Safe” / “Unsafe”. A wait-for graph cycle is not presented as a Banker's safe-state result.
- Scheduling lessons explicitly document that priority aging is not modeled and that SJF/SRTF or priority policies can starve eligible work under sustained competing arrivals.
- The CPU Gantt history stores an immutable prefix descriptor for each frame and exposes indexed segment access for the canvas and detail table.
- A paired local benchmark of the same Round Robin workload (10 processes, quantum 1, 300 Gantt intervals and 611 frames) measured 121.21 ms median before and 7.13 ms after the Gantt snapshot optimization over five runs in Node v22.16.0. This is trace-generation time only; browser FPS remains device-dependent and requires browser testing.

## QA update installation

This is a quality-assurance update for an already-installed OS Visualizer. It does not add or change application navigation, dashboard entries, the Algorithm Visualizer, or the Data Structures workspace.

The Windows installer checks that the OS route and installed workspace already exist, runs baseline OS and available app regression tests plus ESLint and production build, then creates a timestamped backup of the OS engine, workspace, styles, tests, README and `package.json`. It updates only those OS-scoped files and adds the property-test, independent-reference-test and benchmark npm scripts.

After installation it runs the OS core, deterministic property and independent reference suites, existing Algorithm/Data Structures regression tests, ESLint, the production build and the OS engine benchmark. If any post-installation check fails, it restores every replaced file and `package.json`, and removes any new test/benchmark file that did not exist before the update. No npm dependencies are changed.

Browser end-to-end interaction, real frame-rate measurements and viewport testing still require the running Windows application; they are not inferred from Node engine benchmarks.

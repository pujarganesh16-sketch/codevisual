/**
 * Small, per-execution watchdog used by Python Studio.
 *
 * The scheduler is injected so the lifecycle can be tested without a browser.
 * Each watchdog owns exactly one timer; stopping/settling one run cannot affect
 * a later run's worker or timeout.
 */

export type PythonExecutionState =
  | "idle"
  | "initializing"
  | "running"
  | "waiting-for-input"
  | "paused"
  | "completed"
  | "error"
  | "interrupted";

const EXECUTION_TRANSITIONS: Record<PythonExecutionState, readonly PythonExecutionState[]> = {
  idle: ["initializing"],
  initializing: ["running", "waiting-for-input", "completed", "error", "interrupted", "idle"],
  running: ["waiting-for-input", "paused", "completed", "error", "interrupted"],
  "waiting-for-input": ["running", "paused", "error", "interrupted"],
  paused: ["running", "waiting-for-input", "completed", "error", "interrupted"],
  completed: ["initializing", "idle"],
  error: ["initializing", "idle"],
  interrupted: ["initializing", "idle"],
};

/** Returns true only for a transition permitted by the Studio execution lifecycle. */
export function canTransitionExecutionState(
  current: PythonExecutionState,
  next: PythonExecutionState
): boolean {
  return current === next || EXECUTION_TRANSITIONS[current].includes(next);
}

export type ExecutionWatchdog = {
  pause: () => void;
  resume: () => void;
  dispose: () => void;
};

export type ExecutionWatchdogOptions = {
  timeoutMs: number;
  onTimeout: () => void;
  schedule: (callback: () => void, delayMs: number) => unknown;
  cancel: (handle: unknown) => void;
  now: () => number;
};

export function createExecutionWatchdog({
  timeoutMs,
  onTimeout,
  schedule,
  cancel,
  now,
}: ExecutionWatchdogOptions): ExecutionWatchdog {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error("Execution watchdog timeout must be a positive finite number.");
  }

  let timerHandle: unknown | null = null;
  let timerStartedAt: number | null = null;
  let remainingMs = timeoutMs;
  let disposed = false;

  const pause = () => {
    if (timerHandle === null || timerStartedAt === null) return;
    const elapsed = Math.max(0, now() - timerStartedAt);
    remainingMs = Math.max(0, remainingMs - elapsed);
    cancel(timerHandle);
    timerHandle = null;
    timerStartedAt = null;
  };

  const resume = () => {
    if (disposed || timerHandle !== null) return;
    if (remainingMs <= 0) {
      disposed = true;
      onTimeout();
      return;
    }

    timerStartedAt = now();
    timerHandle = schedule(() => {
      timerHandle = null;
      timerStartedAt = null;
      remainingMs = 0;
      if (disposed) return;
      disposed = true;
      onTimeout();
    }, remainingMs);
  };

  const dispose = () => {
    if (disposed) return;
    pause();
    disposed = true;
  };

  resume();
  return { pause, resume, dispose };
}

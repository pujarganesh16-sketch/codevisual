$ErrorActionPreference = "Stop"

$projectRoot = "C:\Users\pujar\codevisual"
if (-not (Test-Path (Join-Path $projectRoot "package.json"))) {
    throw "CODEVISUAL project was not found at $projectRoot. Edit `$projectRoot at the top of this script if your project is elsewhere."
}

Set-Location $projectRoot

$appPath = Join-Path $projectRoot "src\App.tsx"
$workerPath = Join-Path $projectRoot "src\python.worker.ts"

if (-not (Test-Path $appPath) -or -not (Test-Path $workerPath)) {
    throw "Required source files are missing from src."
}

function Replace-ExactOnce {
    param(
        [string]$Content,
        [string]$Old,
        [string]$New,
        [string]$Label
    )

    $oldText = $Old.Replace("`r`n", "`n")
    $newText = $New.Replace("`r`n", "`n")
    $count = [regex]::Matches($Content, [regex]::Escape($oldText)).Count

    if ($count -ne 1) {
        throw "Safety check failed for '$Label'. Expected exactly one match; found $count. No source files have been written."
    }

    return $Content.Replace($oldText, $newText)
}

$appOriginal = [System.IO.File]::ReadAllText($appPath)
$workerOriginal = [System.IO.File]::ReadAllText($workerPath)

$appNewline = if ($appOriginal.Contains("`r`n")) { "`r`n" } else { "`n" }
$workerNewline = if ($workerOriginal.Contains("`r`n")) { "`r`n" } else { "`n" }

$app = $appOriginal.Replace("`r`n", "`n")
$worker = $workerOriginal.Replace("`r`n", "`n")

if ($app -notmatch 'import\s+PythonCodeEditor\s+from\s+"\.\/PythonCodeEditor"') {
    throw "The current App.tsx is not the expected CodeMirror-based version. No files were changed."
}
if ($worker -notmatch 'CODEVISUAL STAGE 6 WORKSPACE') {
    throw "The current Python worker does not contain the expected Stage 6 workspace implementation. No files were changed."
}

# APP: add the shared debugger control buffer.
$app = Replace-ExactOnce $app @'
  const inputBufferRef = useRef<SharedArrayBuffer | null>(null);
'@ @'
  const inputBufferRef = useRef<SharedArrayBuffer | null>(null);
  const debugControlBufferRef = useRef<SharedArrayBuffer | null>(null);
'@ "App debugger buffer reference"

# APP: replace the previous non-functional debugger command stub.
$app = Replace-ExactOnce $app @'
  async function sendDebugCommand(
    _command: string,
    _extra: Record<string, unknown> = {}
  ) {
    void _extra;
    queueTerminalOutput(
      "\n[CODEVISUAL] Browser execution currently supports recorded execution snapshots, not live debugger pause/step controls.\n"
    );
    flushTerminalOutput();
  }
'@ @'
  function sendDebugCommand(command: string) {
    if (!debugPaused) return;

    const buffer = debugControlBufferRef.current;
    if (!buffer) {
      queueTerminalOutput(
        "\n[CODEVISUAL] The live debugger control channel is unavailable. Stop and restart the debug session.\n"
      );
      flushTerminalOutput();
      return;
    }

    const commands: Record<string, number> = {
      continue: 1,
      stepInto: 2,
      stepOver: 3,
      stepOut: 4
    };
    const commandCode = commands[command];

    if (!commandCode) return;

    const control = new Int32Array(buffer);
    Atomics.store(control, 0, commandCode);
    Atomics.notify(control, 0, 1);

    setDebugPaused(false);
    setStatus("Executing Python...");
  }
'@ "App debugger command implementation"

# APP: clear any stale debugger channel at the start and stop of a run.
$app = Replace-ExactOnce $app @'
    inputBufferRef.current = null;
    setStatus("Starting browser Python...");
'@ @'
    inputBufferRef.current = null;
    debugControlBufferRef.current = null;
    setStatus("Starting browser Python...");
'@ "App run-start debugger reset"

$app = Replace-ExactOnce $app @'
    inputBufferRef.current = null;
    setInputRequested(false);

    if (pythonWorkerRef.current) {
'@ @'
    inputBufferRef.current = null;
    debugControlBufferRef.current = null;
    setInputRequested(false);

    if (pythonWorkerRef.current) {
'@ "App stop debugger reset"

# APP: create the debugger SharedArrayBuffer and pass the current breakpoints.
$app = Replace-ExactOnce $app @'
      setStatus("Loading browser Python runtime...");

      await new Promise<void>((resolve, reject) => {
'@ @'
      setStatus("Loading browser Python runtime...");

      const debugControlBuffer = debugMode
        ? typeof SharedArrayBuffer !== "undefined" && window.crossOriginIsolated
          ? new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT)
          : null
        : null;

      if (debugMode && !debugControlBuffer) {
        throw new Error(
          "The live debugger requires SharedArrayBuffer and browser cross-origin isolation. Check the COOP and COEP security headers."
        );
      }

      debugControlBufferRef.current = debugControlBuffer;

      await new Promise<void>((resolve, reject) => {
'@ "App debugger buffer creation"

$app = Replace-ExactOnce $app @'
        }, 120000);
'@ @'
        }, debugMode ? 30 * 60 * 1000 : 120000);
'@ "App debugger execution timeout"

$app = Replace-ExactOnce $app @'
              "Execution or workspace saving exceeded 120 seconds. The worker was restarted."
'@ @'
              debugMode
                ? "The debug session exceeded 30 minutes. The worker was restarted."
                : "Execution or workspace saving exceeded 120 seconds. The worker was restarted."
'@ "App debugger timeout message"

# APP: receive the worker's pause event and expose its current line and variables.
$app = Replace-ExactOnce $app @'
          if (message.type === "done") {
'@ @'
          if (message.type === "debug-paused") {
            const pausedTrace = message.value as TraceStep;

            if (
              pausedTrace &&
              Number.isInteger(pausedTrace.line) &&
              pausedTrace.line > 0 &&
              pausedTrace.variables &&
              typeof pausedTrace.variables === "object"
            ) {
              setDebugLine(pausedTrace.line);
              setDebugVariables(pausedTrace.variables);
              setDebugPaused(true);
              setStatus(`Paused at line ${pausedTrace.line}`);
            }
          }

          if (message.type === "done") {
'@ "App debugger pause event"

$app = Replace-ExactOnce $app @'
            inputBufferRef.current = null;
            setDebugPaused(false);
'@ @'
            inputBufferRef.current = null;
            debugControlBufferRef.current = null;
            setDebugPaused(false);
'@ "App completion debugger cleanup"

$app = Replace-ExactOnce $app @'
        worker!.postMessage({
          type: "run",
          code,
          debug: debugMode,
          inputBuffer
        });
'@ @'
        worker!.postMessage({
          type: "run",
          code,
          debug: debugMode,
          inputBuffer,
          debugBuffer: debugControlBuffer,
          breakpoints
        });
'@ "App worker debugger message"

$app = Replace-ExactOnce $app @'
        inputBufferRef.current = null;
        setInputRequested(false);
        runLockRef.current = false;
'@ @'
        inputBufferRef.current = null;
        debugControlBufferRef.current = null;
        setInputRequested(false);
        runLockRef.current = false;
'@ "App final debugger cleanup"

# WORKER: accept the debugger buffer and breakpoints in the run message.
$worker = Replace-ExactOnce $worker @'
    inputBuffer?: SharedArrayBuffer | null;
  };
'@ @'
    inputBuffer?: SharedArrayBuffer | null;
    debugBuffer?: SharedArrayBuffer | null;
    breakpoints?: number[];
  };
'@ "Worker run-message type"

# WORKER: synchronous debugger control channel. The worker waits on this
# shared integer while paused, allowing the main thread to resume it safely.
$worker = Replace-ExactOnce $worker @'
  activeInputBytes = message.inputBuffer
    ? new Uint8Array(message.inputBuffer, 8)
    : null;

'@ @'
  activeInputBytes = message.inputBuffer
    ? new Uint8Array(message.inputBuffer, 8)
    : null;

  const debugControlState = message.debugBuffer
    ? new Int32Array(message.debugBuffer, 0, 1)
    : null;
  const debugBreakpointSet = new Set(
    (message.breakpoints ?? []).filter(
      (line): line is number =>
        Number.isInteger(line) && line > 0 && line <= 500000
    )
  );

  let debugStepMode: "initial" | "continue" | "into" | "over" | "out" =
    "initial";
  let debugTargetDepth = 0;
  let debugPausePending = false;

  const debugShouldPause = (line: number, depth: number): boolean => {
    if (!message.debug) return false;

    const stepPause =
      debugStepMode === "initial" ||
      debugStepMode === "into" ||
      (debugStepMode === "over" && depth <= debugTargetDepth) ||
      (debugStepMode === "out" && depth < debugTargetDepth);

    debugPausePending = stepPause || debugBreakpointSet.has(line);
    return debugPausePending;
  };

  const debugPause = (payloadJson: string, depth: number): void => {
    if (!debugPausePending) return;

    if (!debugControlState) {
      throw new Error(
        "The live debugger requires a SharedArrayBuffer control channel."
      );
    }

    debugPausePending = false;
    flushOutputDecoders();
    flushOutput();
    flushTraceBatch();

    let pausedValue: unknown;
    try {
      pausedValue = JSON.parse(payloadJson);
    } catch {
      pausedValue = { line: 0, variables: {} };
    }

    // Reset the command slot before notifying the UI so an immediate click
    // cannot be lost between posting the pause event and entering Atomics.wait.
    Atomics.store(debugControlState, 0, 0);

    self.postMessage({
      type: "debug-paused",
      value: pausedValue
    });

    let command = 0;
    while (command === 0) {
      Atomics.wait(debugControlState, 0, 0);
      command = Atomics.load(debugControlState, 0);
    }

    command = Atomics.exchange(debugControlState, 0, 0);

    if (command === 1) {
      debugStepMode = "continue";
    } else if (command === 2) {
      debugStepMode = "into";
    } else if (command === 3) {
      debugStepMode = "over";
      debugTargetDepth = depth;
    } else if (command === 4) {
      if (depth <= 1) {
        debugStepMode = "continue";
      } else {
        debugStepMode = "out";
        debugTargetDepth = depth;
      }
    } else {
      debugStepMode = "continue";
    }
  };

'@ "Worker shared debugger controller"

# WORKER: register the JS callbacks with Pyodide before installing sys.settrace.
$worker = Replace-ExactOnce $worker @'
    if (message.debug) {
      pyodide.globals.set("__cv_post_trace", sendTrace);

      const tracingCode = `
'@ @'
    if (message.debug) {
      if (!debugControlState) {
        throw new Error(
          "The live debugger requires SharedArrayBuffer and browser cross-origin isolation. Check the COOP and COEP security headers."
        );
      }

      pyodide.globals.set("__cv_post_trace", sendTrace);
      pyodide.globals.set("__cv_debug_should_pause", debugShouldPause);
      pyodide.globals.set("__cv_debug_pause", debugPause);

      const tracingCode = `
'@ "Worker Pyodide debugger callbacks"

# WORKER: retain stepping after the 5,000-event history cap. Variable snapshots
# are only captured after the cap when a live pause is actually required.
$worker = Replace-ExactOnce $worker @'
    if __cv_trace_count >= ${MAX_TRACES}:
        return __cv_trace

    __cv_trace_count += 1

    frame_id = id(frame)
'@ @'
    __cv_pause_now = False
    __cv_depth = 0

    if event == "line":
        __cv_parent = frame
        while __cv_parent is not None:
            if __cv_parent.f_code.co_filename == "<codevisual>":
                __cv_depth += 1
            __cv_parent = __cv_parent.f_back

        __cv_pause_now = __cv_debug_should_pause(
            frame.f_lineno,
            __cv_depth
        )

    __cv_record_trace = __cv_trace_count < ${MAX_TRACES}
    if __cv_record_trace:
        __cv_trace_count += 1

    if not __cv_record_trace and not __cv_pause_now:
        return __cv_trace

    frame_id = id(frame)
'@ "Worker trace limit and step depth"

$worker = Replace-ExactOnce $worker @'
    __cv_post_trace(json.dumps(payload))

    return __cv_trace
'@ @'
    if __cv_record_trace:
        __cv_post_trace(json.dumps(payload))

    if __cv_pause_now:
        __cv_debug_pause(json.dumps(payload), __cv_depth)

    return __cv_trace
'@ "Worker Python pause hook"

# Convert normalized LF text back to each file's original newline convention.
$appToWrite = if ($appNewline -eq "`r`n") { $app.Replace("`n", "`r`n") } else { $app }
$workerToWrite = if ($workerNewline -eq "`r`n") { $worker.Replace("`n", "`r`n") } else { $worker }

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss-fff"
$appBackup = "$appPath.before-stage8-debugger-$timestamp"
$workerBackup = "$workerPath.before-stage8-debugger-$timestamp"
$appTemp = "$appPath.stage8-tmp"
$workerTemp = "$workerPath.stage8-tmp"
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)

# Back up both originals before replacing either source file.
[System.IO.File]::Copy($appPath, $appBackup, $false)
[System.IO.File]::Copy($workerPath, $workerBackup, $false)

try {
    [System.IO.File]::WriteAllText($appTemp, $appToWrite, $utf8NoBom)
    [System.IO.File]::WriteAllText($workerTemp, $workerToWrite, $utf8NoBom)

    Move-Item -LiteralPath $appTemp -Destination $appPath -Force
    Move-Item -LiteralPath $workerTemp -Destination $workerPath -Force

    Write-Host "`nSTAGE 8 DEBUGGER PATCH APPLIED." -ForegroundColor Green
    Write-Host "Backups:"
    Write-Host "  $appBackup"
    Write-Host "  $workerBackup"

    Write-Host "`n===== TYPESCRIPT VALIDATION =====" -ForegroundColor Cyan
    & npx tsc -b --force
    if ($LASTEXITCODE -ne 0) { throw "TypeScript validation failed." }

    Write-Host "`n===== ESLINT VALIDATION =====" -ForegroundColor Cyan
    & npm run lint
    if ($LASTEXITCODE -ne 0) { throw "ESLint validation failed." }

    Write-Host "`n===== PRODUCTION BUILD =====" -ForegroundColor Cyan
    & npm run build
    if ($LASTEXITCODE -ne 0) { throw "Production build failed." }

    Write-Host "`n===== DIFF WHITESPACE VALIDATION =====" -ForegroundColor Cyan
    & git diff --check
    if ($LASTEXITCODE -ne 0) { throw "git diff --check failed." }

    Write-Host "`nSTAGE 8 PATCH PASSED ALL AUTOMATED CHECKS." -ForegroundColor Green
    Write-Host "No commit, push, or deployment was performed."
}
catch {
    Write-Host "`nVALIDATION FAILED: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Restoring the original source files from the automatic backups..." -ForegroundColor Yellow

    Copy-Item -LiteralPath $appBackup -Destination $appPath -Force
    Copy-Item -LiteralPath $workerBackup -Destination $workerPath -Force

    if (Test-Path $appTemp) { Remove-Item $appTemp -Force }
    if (Test-Path $workerTemp) { Remove-Item $workerTemp -Force }

    Write-Host "Original source files restored. Backups retained:" -ForegroundColor Green
    Write-Host "  $appBackup"
    Write-Host "  $workerBackup"
    throw
}
finally {
    if (Test-Path $appTemp) { Remove-Item $appTemp -Force }
    if (Test-Path $workerTemp) { Remove-Item $workerTemp -Force }
}

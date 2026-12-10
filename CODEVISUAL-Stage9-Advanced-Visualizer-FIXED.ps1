$ErrorActionPreference = "Stop"

$ProjectRoot = (Get-Location).Path
$AppPath = Join-Path $ProjectRoot "src\App.tsx"
$WorkerPath = Join-Path $ProjectRoot "src\python.worker.ts"
$CssPath = Join-Path $ProjectRoot "src\App.css"

foreach ($path in @($AppPath, $WorkerPath, $CssPath)) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        throw "Required project file was not found: $path. Open the CODEVISUAL project folder first."
    }
}

if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot "package.json"))) {
    throw "package.json was not found. Run this script from the CODEVISUAL project root."
}

function Replace-ExactOnce {
    param(
        [Parameter(Mandatory = $true)][string]$Text,
        [Parameter(Mandatory = $true)][string]$Old,
        [Parameter(Mandatory = $true)][string]$New,
        [Parameter(Mandatory = $true)][string]$Description
    )

    # Normalize all three strings, not only the files read from disk.
    # PowerShell here-strings inherit the script file's CRLF/LF convention,
    # which may differ from the normalized project source.
    $Text = $Text.Replace("`r`n", "`n").Replace("`r", "`n")
    $Old = $Old.Replace("`r`n", "`n").Replace("`r", "`n")
    $New = $New.Replace("`r`n", "`n").Replace("`r", "`n")

    $count = ([regex]::Matches($Text, [regex]::Escape($Old))).Count
    if ($count -ne 1) {
        throw "Safety check failed for '$Description': expected exactly one matching source block, found $count. No project files have been changed."
    }

    return $Text.Replace($Old, $New)
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupApp = "$AppPath.before-stage9-$timestamp"
$backupWorker = "$WorkerPath.before-stage9-$timestamp"
$backupCss = "$CssPath.before-stage9-$timestamp"

Write-Host ""
Write-Host "===== CODEVISUAL STAGE 9: ADVANCED EXECUTION VISUALIZER =====" -ForegroundColor Cyan
Write-Host "Preparing guarded changes for the current App, worker, and stylesheet..." -ForegroundColor Gray

# Read the current project files and normalize Windows/Unix line endings
# before guarded text matching. The original files are backed up byte-for-byte.
$app = [System.IO.File]::ReadAllText($AppPath).Replace("`r`n", "`n").Replace("`r", "`n")
$worker = [System.IO.File]::ReadAllText($WorkerPath).Replace("`r`n", "`n").Replace("`r", "`n")
$css = [System.IO.File]::ReadAllText($CssPath)

if ($app.Contains("CODEVISUAL_STAGE9_ADVANCED_VISUALIZER") -or
    $worker.Contains("CODEVISUAL_STAGE9_STRUCTURED_TRACE") -or
    $css.Contains("CODEVISUAL_STAGE9_ADVANCED_VISUALIZER")) {
    throw "A Stage 9 marker already exists. The script will not apply the changes twice."
}

# ---------------------------------------------------------------------------
# 1. App.tsx — typed structured values and a safe recursive inspector.
# ---------------------------------------------------------------------------

$oldTraceType = @'
type TraceStep = {
  line: number;
  sequence?: number;
  timestamp?: number;
  variables: Record<string, string>;
  kind?: "line" | "call" | "return" | "exception";
  function?: string;
  changed?: Record<string, { before: string | null; after: string }>;
  returnValue?: string;
  exceptionType?: string;
  exceptionMessage?: string;
  branch?: "condition-true" | "condition-false";
};
'@

$newTraceType = @'
// CODEVISUAL_STAGE9_ADVANCED_VISUALIZER
type StructuredValue = {
  kind: "primitive" | "sequence" | "mapping" | "object" | "reference" | "truncated";
  type: string;
  repr: string;
  objectId?: string;
  referenceTo?: string;
  items?: StructuredValue[];
  entries?: Array<{ key: StructuredValue; value: StructuredValue }>;
  attributes?: Record<string, StructuredValue>;
  truncated?: boolean;
};

type TraceFrame = {
  function: string;
  line: number;
};

type TraceStep = {
  line: number;
  sequence?: number;
  timestamp?: number;
  variables: Record<string, string>;
  variableDetails?: Record<string, StructuredValue>;
  kind?: "line" | "call" | "return" | "exception";
  function?: string;
  changed?: Record<string, { before: string | null; after: string }>;
  returnValue?: string;
  exceptionType?: string;
  exceptionMessage?: string;
  branch?: "condition-true" | "condition-false";
  callStack?: TraceFrame[];
  stackDepth?: number;
  lineVisit?: number | null;
};

function StructuredValueView({
  value,
  depth = 0
}: {
  value: StructuredValue;
  depth?: number;
}) {
  const itemCount =
    (value.items?.length ?? 0) +
    (value.entries?.length ?? 0) +
    (value.attributes ? Object.keys(value.attributes).length : 0);

  const hasChildren = itemCount > 0 && depth < 4;

  return (
    <div className="cv9-value-node">
      {value.kind === "reference" ? (
        <div className="cv9-reference">
          <span aria-hidden="true">↗</span>
          Reference to <strong>{value.referenceTo || "an existing object"}</strong>
        </div>
      ) : (
        <>
          <div className="cv9-value-summary">
            <span className="cv9-value-type">{value.type}</span>
            <code>{value.repr}</code>
          </div>
          {value.objectId && (
            <span className="cv9-object-id">Object ID · {value.objectId}</span>
          )}
        </>
      )}

      {value.truncated && (
        <small className="cv9-truncated-note">
          Preview limited to keep large structures responsive.
        </small>
      )}

      {hasChildren && (
        <details className="cv9-value-details">
          <summary>Inspect {itemCount} nested value{itemCount === 1 ? "" : "s"}</summary>

          {value.items && value.items.length > 0 && (
            <div className="cv9-nested-items">
              {value.items.map((item, index) => (
                <div className="cv9-nested-item" key={`${value.objectId || value.type}-item-${index}`}>
                  <span className="cv9-nested-index">[{index}]</span>
                  <StructuredValueView value={item} depth={depth + 1} />
                </div>
              ))}
            </div>
          )}

          {value.entries && value.entries.length > 0 && (
            <div className="cv9-nested-items">
              {value.entries.map((entry, index) => (
                <div className="cv9-map-entry" key={`${value.objectId || value.type}-entry-${index}`}>
                  <div>
                    <span className="cv9-nested-label">KEY</span>
                    <StructuredValueView value={entry.key} depth={depth + 1} />
                  </div>
                  <div>
                    <span className="cv9-nested-label">VALUE</span>
                    <StructuredValueView value={entry.value} depth={depth + 1} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {value.attributes && Object.entries(value.attributes).length > 0 && (
            <div className="cv9-nested-items">
              {Object.entries(value.attributes).map(([name, child]) => (
                <div className="cv9-nested-item" key={`${value.objectId || value.type}-attr-${name}`}>
                  <span className="cv9-nested-index">{name}</span>
                  <StructuredValueView value={child} depth={depth + 1} />
                </div>
              ))}
            </div>
          )}
        </details>
      )}
    </div>
  );
}
// END CODEVISUAL_STAGE9_ADVANCED_VISUALIZER
'@

$app = Replace-ExactOnce $app $oldTraceType $newTraceType "TraceStep type and structured-value inspector"

# Add filter/search state beside the existing playback controls.
$app = Replace-ExactOnce $app @'
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(900);
'@ @'
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(900);
  const [traceSearch, setTraceSearch] = useState("");
  const [traceEventFilter, setTraceEventFilter] = useState<"all" | "line" | "call" | "return" | "exception">("all");
'@ "trace search and event-filter state"

# Add a deferred, memoized index over the existing bounded trace history.
$app = Replace-ExactOnce $app @'
  const activeLineText = activeStep
    ? (codeLines[activeStep.line - 1] || "").trim()
    : "";
'@ @'
  const deferredTraceSearch = useDeferredValue(traceSearch);
  const filteredTraceIndices = useMemo(() => {
    const query = deferredTraceSearch.trim().toLowerCase();
    const matches: number[] = [];

    for (let index = 0; index < steps.length; index++) {
      const step = steps[index];

      if (
        traceEventFilter !== "all" &&
        (step.kind || "line") !== traceEventFilter
      ) {
        continue;
      }

      if (query) {
        const variableText = Object.entries(step.variables || {})
          .flatMap(([name, value]) => [name, value])
          .join(" ");
        const changeText = Object.entries(step.changed || {})
          .flatMap(([name, change]) => [name, change.before || "", change.after])
          .join(" ");
        const stackText = (step.callStack || [])
          .map(frame => frame.function)
          .join(" ");
        const searchable = [
          step.line,
          step.function || "",
          step.kind || "line",
          variableText,
          changeText,
          stackText
        ].join(" ").toLowerCase();

        if (!searchable.includes(query)) continue;
      }

      matches.push(index);
    }

    return matches;
  }, [steps, deferredTraceSearch, traceEventFilter]);

  const currentTraceMatchPosition = filteredTraceIndices.indexOf(currentStep);

  const activeLineText = activeStep
    ? (codeLines[activeStep.line - 1] || "").trim()
    : "";
'@ "deferred trace search and filtering"

# Reset filters when a new execution starts.
$app = Replace-ExactOnce $app @'
    setSteps([]);
    setCurrentStep(0);

    setDebugEnabled(debugMode);
'@ @'
    setSteps([]);
    setCurrentStep(0);
    setTraceSearch("");
    setTraceEventFilter("all");

    setDebugEnabled(debugMode);
'@ "new-run trace filter reset"

# Update the existing memory explanation without changing its current layout.
$app = Replace-ExactOnce $app @'
                    Each box represents a variable in the current execution
                    snapshot. Move between steps to see its value change.
'@ @'
                    Each box represents a variable in the current execution
                    snapshot, not a physical RAM address. Move between steps to
                    see its value change.
'@ "accurate memory-view explanation"

# Add the Stage 9 panels after the existing memory view and before its timeline.
$app = Replace-ExactOnce $app @'
              </div>

                  <div className="cv51-timeline">
'@ @'
              </div>

                  {/* CODEVISUAL_STAGE9_ADVANCED_VISUALIZER */}
                  <div className="cv9-inspector-grid">
                    <section className="cv9-context-panel" aria-label="Execution context">
                      <div className="cv9-panel-heading">
                        <div>
                          <strong>Execution Context</strong>
                          <p>Function activity and Python call stack</p>
                        </div>
                        <span className={`cv9-event-badge cv9-event-${activeStep.kind || "line"}`}>
                          {(activeStep.kind || "line").toUpperCase()}
                        </span>
                      </div>

                      <div className="cv9-context-stats">
                        <span>Function <strong>{activeStep.function || "<module>"}</strong></span>
                        <span>Stack depth <strong>{activeStep.stackDepth ?? activeStep.callStack?.length ?? 1}</strong></span>
                        {typeof activeStep.lineVisit === "number" && (
                          <span>Line visits <strong>{activeStep.lineVisit}</strong></span>
                        )}
                      </div>

                      {typeof activeStep.lineVisit === "number" && activeStep.lineVisit > 1 && (
                        <p className="cv9-repeat-note">
                          This source line has been reached {activeStep.lineVisit} times in this function during the current run.
                          Repeated visits can reveal loop activity; this is a line-visit count, not a guaranteed loop-iteration count.
                        </p>
                      )}

                      {activeStep.kind === "return" && activeStep.returnValue !== undefined && (
                        <div className="cv9-return-value">
                          <span>RETURN VALUE</span>
                          <code>{activeStep.returnValue}</code>
                        </div>
                      )}

                      {activeStep.kind === "exception" && (
                        <div className="cv9-exception-value">
                          <strong>{activeStep.exceptionType || "Exception"}</strong>
                          <span>{activeStep.exceptionMessage || "No exception message was captured."}</span>
                        </div>
                      )}

                      <div className="cv9-stack-heading">CALL STACK</div>
                      {activeStep.callStack && activeStep.callStack.length > 0 ? (
                        <ol className="cv9-call-stack">
                          {activeStep.callStack.map((frame, index) => (
                            <li
                              key={`${frame.function}-${frame.line}-${index}`}
                              className={index === (activeStep.callStack?.length ?? 0) - 1 ? "cv9-stack-current" : ""}
                            >
                              <span className="cv9-stack-index">{index + 1}</span>
                              <span className="cv9-stack-function">{frame.function}</span>
                              <span className="cv9-stack-line">line {frame.line}</span>
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p className="cv9-empty-note">Call-stack details are not available for this trace event.</p>
                      )}
                      <p className="cv9-footnote">
                        These are Python frames from your program, not operating-system threads or physical memory locations.
                      </p>
                    </section>

                    <section className="cv9-structure-panel" aria-label="Structured data explorer">
                      <div className="cv9-panel-heading">
                        <div>
                          <strong>Data Structure Explorer</strong>
                          <p>Bounded previews of lists, tuples, sets, dictionaries and object fields</p>
                        </div>
                        <span className="cv9-structure-count">
                          {Object.keys(activeStep.variableDetails || {}).length} tracked
                        </span>
                      </div>

                      {Object.entries(activeStep.variableDetails || {}).length > 0 ? (
                        <div className="cv9-structure-list">
                          {Object.entries(activeStep.variableDetails || {}).map(([name, detail]) => (
                            <div className="cv9-structure-card" key={name}>
                              <div className="cv9-structure-variable">
                                <strong>{name}</strong>
                                <span>{detail.type}</span>
                              </div>
                              <StructuredValueView value={detail} />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="cv9-empty-note">
                          No structured values were captured for this event. Primitive values remain available in the Variables panel.
                        </p>
                      )}
                      <p className="cv9-footnote">
                        Object IDs show shared references within this snapshot. They are logical identifiers, not real RAM addresses.
                        Large or deeply nested values are intentionally shortened to keep tracing responsive.
                      </p>
                    </section>
                  </div>

                  <div className="cv9-trace-tools" aria-label="Trace search and filters">
                    <div className="cv9-trace-tools-heading">
                      <div>
                        <strong>Find an execution event</strong>
                        <p>Search source lines, functions, variable names and captured values</p>
                      </div>
                      <span>{filteredTraceIndices.length} match{filteredTraceIndices.length === 1 ? "" : "es"}</span>
                    </div>
                    <div className="cv9-trace-filter-row">
                      <input
                        type="search"
                        value={traceSearch}
                        onChange={event => setTraceSearch(event.target.value)}
                        placeholder="Search line, function, variable or value..."
                        aria-label="Search execution trace"
                      />
                      <select
                        value={traceEventFilter}
                        onChange={event => setTraceEventFilter(event.target.value as typeof traceEventFilter)}
                        aria-label="Filter execution event type"
                      >
                        <option value="all">All events</option>
                        <option value="line">Line</option>
                        <option value="call">Function calls</option>
                        <option value="return">Function returns</option>
                        <option value="exception">Exceptions</option>
                      </select>
                    </div>
                    <div className="cv9-match-navigation">
                      <button
                        type="button"
                        disabled={filteredTraceIndices.length === 0}
                        onClick={() => {
                          const position = filteredTraceIndices.indexOf(currentStep);
                          const target = position === -1
                            ? filteredTraceIndices.length - 1
                            : (position - 1 + filteredTraceIndices.length) % filteredTraceIndices.length;
                          setIsPlaying(false);
                          setCurrentStep(filteredTraceIndices[target]);
                        }}
                      >
                        Previous match
                      </button>
                      <button
                        type="button"
                        disabled={filteredTraceIndices.length === 0}
                        onClick={() => {
                          const position = filteredTraceIndices.indexOf(currentStep);
                          const target = position === -1
                            ? 0
                            : (position + 1) % filteredTraceIndices.length;
                          setIsPlaying(false);
                          setCurrentStep(filteredTraceIndices[target]);
                        }}
                      >
                        Next match
                      </button>
                      <span>
                        {currentTraceMatchPosition >= 0
                          ? `Match ${currentTraceMatchPosition + 1} of ${filteredTraceIndices.length}`
                          : "Current step is outside the filtered results"}
                      </span>
                    </div>
                  </div>
                  {/* END CODEVISUAL_STAGE9_ADVANCED_VISUALIZER */}

                  <div className="cv51-timeline">
'@ "Stage 9 execution context, structure explorer and trace navigation"

# ---------------------------------------------------------------------------
# 2. python.worker.ts — bounded structure snapshots, stack and line visits.
# ---------------------------------------------------------------------------

$oldTraceHelpers = @'
__cv_previous_by_frame = {}
__cv_trace_count = 0

def __cv_safe_repr(value):
    try:
        return repr(value)[:300]
    except BaseException:
        return "<unavailable>"

def __cv_trace(frame, event, arg):
'@

$newTraceHelpers = @'
# CODEVISUAL_STAGE9_STRUCTURED_TRACE
__cv_previous_by_frame = {}
__cv_trace_count = 0
__cv_line_visit_counts = {}

__cv_repr = reprlib.Repr()
__cv_repr.maxlevel = 3
__cv_repr.maxlist = 8
__cv_repr.maxtuple = 8
__cv_repr.maxdict = 8
__cv_repr.maxset = 8
__cv_repr.maxfrozenset = 8
__cv_repr.maxstring = 120
__cv_repr.maxother = 180

def __cv_safe_repr(value):
    try:
        return __cv_repr.repr(value)[:300]
    except BaseException:
        return "<unavailable>"

def __cv_limited_items(iterable, limit):
    result = []
    iterator = iter(iterable)
    for _ in range(limit):
        try:
            result.append(next(iterator))
        except StopIteration:
            break
    return result

def __cv_structured_value(value, depth, seen, budget):
    value_type = type(value)
    type_name = getattr(value_type, "__name__", "object")[:80]
    representation = __cv_safe_repr(value)[:180]

    if budget[0] <= 0:
        return {
            "kind": "truncated",
            "type": type_name,
            "repr": representation,
            "truncated": True
        }

    budget[0] -= 1

    if value is None or value_type in (bool, int, float, str, bytes):
        return {
            "kind": "primitive",
            "type": type_name,
            "repr": representation
        }

    object_identity = id(value)
    if object_identity in seen:
        return {
            "kind": "reference",
            "type": type_name,
            "repr": representation,
            "referenceTo": seen[object_identity]
        }

    object_label = "obj-" + format(object_identity, "x")
    seen[object_identity] = object_label

    result = {
        "kind": "object",
        "type": type_name,
        "repr": representation,
        "objectId": object_label
    }

    if depth >= 3:
        result["truncated"] = True
        return result

    if value_type in (list, tuple, set, frozenset):
        result["kind"] = "sequence"
        sequence = (
            value[:8]
            if value_type in (list, tuple)
            else __cv_limited_items(value, 8)
        )
        result["items"] = [
            __cv_structured_value(item, depth + 1, seen, budget)
            for item in sequence
        ]
        if len(value) > len(sequence):
            result["truncated"] = True
    elif value_type is dict:
        result["kind"] = "mapping"
        pairs = __cv_limited_items(value.items(), 8)
        result["entries"] = [
            {
                "key": __cv_structured_value(key, depth + 1, seen, budget),
                "value": __cv_structured_value(item, depth + 1, seen, budget)
            }
            for key, item in pairs
        ]
        if len(value) > len(pairs):
            result["truncated"] = True
    else:
        try:
            attributes = object.__getattribute__(value, "__dict__")
        except BaseException:
            attributes = None

        if type(attributes) is dict:
            attribute_items = [
                (name, item)
                for name, item in __cv_limited_items(attributes.items(), 7)
                if isinstance(name, str) and not name.startswith("__")
            ]
            if attribute_items:
                result["attributes"] = {
                    name: __cv_structured_value(item, depth + 1, seen, budget)
                    for name, item in attribute_items
                }
            if len(attributes) > 6:
                result["truncated"] = True

    return result

def __cv_trace(frame, event, arg):
'@

$worker = Replace-ExactOnce $worker $oldTraceHelpers $newTraceHelpers "Python trace helpers and bounded structured-value serializer"

$worker = Replace-ExactOnce $worker @'
import sys
import json
import time
import builtins

__cv_source = ${source}
'@ @'
import sys
import json
import time
import builtins
import reprlib

__cv_source = ${source}
'@ "bounded Python repr support"

$oldDepthBlock = @'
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
'@

$newDepthBlock = @'
    __cv_pause_now = False
    __cv_depth = 0
    __cv_call_stack = []
    __cv_parent = frame

    while __cv_parent is not None:
        if __cv_parent.f_code.co_filename == "<codevisual>":
            __cv_depth += 1
            if len(__cv_call_stack) < 20:
                __cv_call_stack.append({
                    "function": __cv_parent.f_code.co_name,
                    "line": __cv_parent.f_lineno
                })
        __cv_parent = __cv_parent.f_back

    __cv_call_stack.reverse()
    __cv_line_visit = None

    if event == "line":
        __cv_line_key = (frame.f_code, frame.f_lineno)
        if __cv_line_key in __cv_line_visit_counts or len(__cv_line_visit_counts) < 5000:
            __cv_line_visit_counts[__cv_line_key] = (
                __cv_line_visit_counts.get(__cv_line_key, 0) + 1
            )
            __cv_line_visit = __cv_line_visit_counts[__cv_line_key]

        __cv_pause_now = __cv_debug_should_pause(
            frame.f_lineno,
            __cv_depth
        )
'@

$worker = Replace-ExactOnce $worker $oldDepthBlock $newDepthBlock "Python call-stack and repeated-line tracking"

$oldLocalCapture = @'
    frame_id = id(frame)
    values = {}

    # Capture local variables first.
    for key, value in list(frame.f_locals.items())[:80]:
        if not isinstance(key, str):
            continue
        if key.startswith("__"):
            continue
        values[key] = __cv_safe_repr(value)
'@

$newLocalCapture = @'
    frame_id = id(frame)
    values = {}
    variable_details = {}
    __cv_seen_objects = {}
    __cv_detail_budget = [64]

    # Preserve the existing string snapshot while adding bounded structured
    # details for a smaller set of local variables.
    for key, value in list(frame.f_locals.items())[:80]:
        if not isinstance(key, str):
            continue
        if key.startswith("__"):
            continue
        values[key] = __cv_safe_repr(value)[:300]

        if len(variable_details) < 16:
            variable_details[key] = __cv_structured_value(
                value,
                0,
                __cv_seen_objects,
                __cv_detail_budget
            )
'@

$worker = Replace-ExactOnce $worker $oldLocalCapture $newLocalCapture "bounded local-variable structure capture"

$oldPayload = @'
    payload = {
        "sequence": __cv_trace_count,
        "timestamp": time.time_ns() / 1000000,
        "line": frame.f_lineno,
        "variables": values,
        "kind": event,
        "function": frame.f_code.co_name,
        "changed": changed
    }

    if event == "return":
        payload["returnValue"] = __cv_safe_repr(arg)
        __cv_previous_by_frame.pop(frame_id, None)

    if event == "exception":
        exc_type, exc_value, _ = arg
        payload["exceptionType"] = exc_type.__name__
        payload["exceptionMessage"] = str(exc_value)[:300]

    if __cv_record_trace:
        __cv_post_trace(json.dumps(payload))

    if __cv_pause_now:
        __cv_debug_pause(json.dumps(payload), __cv_depth)
'@

$newPayload = @'
    payload = {
        "sequence": __cv_trace_count,
        "timestamp": time.time_ns() / 1000000,
        "line": frame.f_lineno,
        "variables": values,
        "variableDetails": variable_details,
        "kind": event,
        "function": frame.f_code.co_name,
        "changed": changed,
        "callStack": __cv_call_stack,
        "stackDepth": __cv_depth,
        "lineVisit": __cv_line_visit
    }

    if event == "return":
        payload["returnValue"] = __cv_safe_repr(arg)
        __cv_previous_by_frame.pop(frame_id, None)

    if event == "exception":
        exc_type, exc_value, _ = arg
        payload["exceptionType"] = exc_type.__name__
        payload["exceptionMessage"] = str(exc_value)[:300]

    # Keep each structured trace message bounded. The original string
    # variables and debugger pause data remain available if details are large.
    payload_json = json.dumps(payload, separators=(",", ":"))
    if len(payload_json) > 24000:
        payload.pop("variableDetails", None)
        payload_json = json.dumps(payload, separators=(",", ":"))

    if __cv_record_trace:
        __cv_post_trace(payload_json)

    if __cv_pause_now:
        __cv_debug_pause(payload_json, __cv_depth)
'@

$worker = Replace-ExactOnce $worker $oldPayload $newPayload "expanded trace payload with stack and object data"

# ---------------------------------------------------------------------------
# 3. App.css — isolated Stage 9 styles, appended without rewriting old CSS.
# ---------------------------------------------------------------------------

$stage9Css = @'

/* CODEVISUAL_STAGE9_ADVANCED_VISUALIZER */
.cv9-inspector-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: 12px;
  width: 100%;
  min-width: 0;
  margin: 14px 0;
}

.cv9-context-panel,
.cv9-structure-panel,
.cv9-trace-tools {
  min-width: 0;
  padding: 14px;
  border: 1px solid rgba(133, 158, 194, 0.2);
  border-radius: 13px;
  background: rgba(12, 20, 34, 0.72);
  color: inherit;
}

.cv9-panel-heading,
.cv9-trace-tools-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.cv9-panel-heading strong,
.cv9-trace-tools-heading strong {
  display: block;
  color: #e6edf8;
  font-size: 13px;
  font-weight: 800;
}

.cv9-panel-heading p,
.cv9-trace-tools-heading p {
  margin: 4px 0 0;
  color: #91a2ba;
  font-size: 11px;
  line-height: 1.5;
}

.cv9-event-badge,
.cv9-structure-count,
.cv9-trace-tools-heading > span {
  flex: 0 0 auto;
  padding: 5px 8px;
  border: 1px solid rgba(139, 121, 255, 0.3);
  border-radius: 999px;
  background: rgba(139, 121, 255, 0.1);
  color: #c4b8ff;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.6px;
}

.cv9-event-call {
  border-color: rgba(45, 212, 191, 0.3);
  background: rgba(45, 212, 191, 0.09);
  color: #7de5d4;
}

.cv9-event-return {
  border-color: rgba(96, 165, 250, 0.3);
  background: rgba(96, 165, 250, 0.09);
  color: #93c5fd;
}

.cv9-event-exception {
  border-color: rgba(248, 113, 113, 0.3);
  background: rgba(248, 113, 113, 0.09);
  color: #fca5a5;
}

.cv9-context-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 12px;
}

.cv9-context-stats > span {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 5px;
  padding: 6px 8px;
  border: 1px solid rgba(133, 158, 194, 0.16);
  border-radius: 8px;
  color: #91a2ba;
  font-size: 10px;
}

.cv9-context-stats strong {
  color: #e6edf8;
  overflow-wrap: anywhere;
}

.cv9-repeat-note,
.cv9-footnote,
.cv9-empty-note {
  color: #91a2ba;
  font-size: 10px;
  line-height: 1.6;
}

.cv9-repeat-note {
  margin: 0 0 12px;
  padding: 9px 10px;
  border-left: 2px solid #8b79ff;
  border-radius: 0 7px 7px 0;
  background: rgba(139, 121, 255, 0.07);
}

.cv9-return-value,
.cv9-exception-value {
  display: grid;
  gap: 5px;
  margin: 0 0 12px;
  padding: 9px 10px;
  border: 1px solid rgba(133, 158, 194, 0.17);
  border-radius: 8px;
  background: rgba(5, 11, 21, 0.45);
}

.cv9-return-value > span,
.cv9-stack-heading,
.cv9-nested-label {
  color: #91a2ba;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.8px;
}

.cv9-return-value code,
.cv9-exception-value span {
  color: #dce7f7;
  font-family: "JetBrains Mono", monospace;
  font-size: 11px;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.cv9-exception-value strong {
  color: #fca5a5;
  font-size: 11px;
}

.cv9-stack-heading {
  margin: 12px 0 7px;
}

.cv9-call-stack {
  display: grid;
  gap: 5px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.cv9-call-stack li {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 7px 8px;
  border: 1px solid rgba(133, 158, 194, 0.14);
  border-radius: 8px;
  background: rgba(5, 11, 21, 0.35);
}

.cv9-call-stack li.cv9-stack-current {
  border-color: rgba(139, 121, 255, 0.42);
  background: rgba(139, 121, 255, 0.1);
}

.cv9-stack-index {
  display: grid;
  width: 20px;
  height: 20px;
  place-items: center;
  border-radius: 6px;
  background: rgba(133, 158, 194, 0.12);
  color: #aabbd2;
  font-size: 9px;
  font-weight: 800;
}

.cv9-stack-function {
  min-width: 0;
  color: #dce7f7;
  font-family: "JetBrains Mono", monospace;
  font-size: 10px;
  overflow-wrap: anywhere;
}

.cv9-stack-line {
  color: #91a2ba;
  font-size: 9px;
}

.cv9-footnote {
  margin: 10px 0 0;
}

.cv9-structure-list {
  display: grid;
  gap: 8px;
  max-height: 440px;
  overflow: auto;
  padding-right: 3px;
  overscroll-behavior: contain;
}

.cv9-structure-card {
  min-width: 0;
  padding: 9px;
  border: 1px solid rgba(133, 158, 194, 0.15);
  border-radius: 9px;
  background: rgba(5, 11, 21, 0.38);
}

.cv9-structure-variable {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 7px;
}

.cv9-structure-variable strong {
  color: #dce7f7;
  font-family: "JetBrains Mono", monospace;
  font-size: 11px;
  overflow-wrap: anywhere;
}

.cv9-structure-variable > span,
.cv9-value-type {
  color: #8bd5e7;
  font-size: 9px;
  font-weight: 750;
}

.cv9-value-node {
  min-width: 0;
  color: #cbd8e9;
  font-size: 10px;
}

.cv9-value-summary {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.cv9-value-summary code {
  display: block;
  color: #dce7f7;
  font-family: "JetBrains Mono", monospace;
  font-size: 10px;
  line-height: 1.5;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.cv9-object-id {
  display: inline-block;
  margin-top: 5px;
  color: #8296b2;
  font-size: 9px;
}

.cv9-reference {
  padding: 6px 8px;
  border-radius: 7px;
  background: rgba(45, 212, 191, 0.08);
  color: #7de5d4;
  font-size: 10px;
  overflow-wrap: anywhere;
}

.cv9-truncated-note {
  display: block;
  margin-top: 5px;
  color: #d6b477;
  font-size: 9px;
}

.cv9-value-details {
  margin-top: 7px;
  border-top: 1px solid rgba(133, 158, 194, 0.13);
  padding-top: 6px;
}

.cv9-value-details > summary {
  color: #aabbd2;
  cursor: pointer;
  font-size: 10px;
  user-select: none;
}

.cv9-nested-items {
  display: grid;
  gap: 7px;
  margin: 8px 0 0 8px;
  padding-left: 9px;
  border-left: 1px solid rgba(133, 158, 194, 0.2);
}

.cv9-nested-item,
.cv9-map-entry > div {
  min-width: 0;
  padding: 6px;
  border-radius: 7px;
  background: rgba(133, 158, 194, 0.055);
}

.cv9-nested-index {
  display: block;
  margin-bottom: 4px;
  color: #8bd5e7;
  font-family: "JetBrains Mono", monospace;
  font-size: 9px;
  overflow-wrap: anywhere;
}

.cv9-map-entry {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.cv9-nested-label {
  display: block;
  margin-bottom: 4px;
}

.cv9-trace-tools {
  margin: 12px 0;
}

.cv9-trace-tools-heading {
  align-items: center;
  margin-bottom: 10px;
}

.cv9-trace-tools-heading > span {
  color: #a8d8e8;
  letter-spacing: 0;
  white-space: nowrap;
}

.cv9-trace-filter-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(130px, 0.34fr);
  gap: 8px;
}

.cv9-trace-filter-row input,
.cv9-trace-filter-row select {
  width: 100%;
  min-width: 0;
  min-height: 38px;
  padding: 8px 10px;
  border: 1px solid rgba(133, 158, 194, 0.24);
  border-radius: 8px;
  outline: none;
  background: rgba(5, 11, 21, 0.65);
  color: #e6edf8;
  font: inherit;
  font-size: 11px;
}

.cv9-trace-filter-row input:focus,
.cv9-trace-filter-row select:focus {
  border-color: #8b79ff;
  box-shadow: 0 0 0 2px rgba(139, 121, 255, 0.13);
}

.cv9-trace-filter-row input::placeholder {
  color: #71839e;
}

.cv9-match-navigation {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 9px;
}

.cv9-match-navigation button {
  min-height: 32px;
  padding: 6px 10px;
  border: 1px solid rgba(139, 121, 255, 0.32);
  border-radius: 7px;
  background: rgba(139, 121, 255, 0.09);
  color: #d9d2ff;
  font-size: 10px;
  font-weight: 750;
  cursor: pointer;
}

.cv9-match-navigation button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.cv9-match-navigation > span {
  margin-left: auto;
  color: #91a2ba;
  font-size: 10px;
}

@media (max-width: 900px) {
  .cv9-inspector-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 560px) {
  .cv9-context-panel,
  .cv9-structure-panel,
  .cv9-trace-tools {
    padding: 11px;
  }

  .cv9-trace-filter-row {
    grid-template-columns: minmax(0, 1fr);
  }

  .cv9-map-entry {
    grid-template-columns: minmax(0, 1fr);
  }

  .cv9-match-navigation > span {
    width: 100%;
    margin-left: 0;
  }
}
/* END CODEVISUAL_STAGE9_ADVANCED_VISUALIZER */
'@

$css = $css + $stage9Css

# ---------------------------------------------------------------------------
# 4. Validate the complete in-memory patch before writing any project file.
# ---------------------------------------------------------------------------

$requiredAppMarkers = @(
    "type StructuredValue =",
    "function StructuredValueView(",
    "const filteredTraceIndices = useMemo(",
    "Data Structure Explorer",
    "Find an execution event"
)
foreach ($marker in $requiredAppMarkers) {
    if (-not $app.Contains($marker)) {
        throw "App.tsx verification failed: missing expected Stage 9 element '$marker'. No project files have been changed."
    }
}

$requiredWorkerMarkers = @(
    "def __cv_structured_value(",
    '"variableDetails": variable_details',
    '"callStack": __cv_call_stack',
    '"lineVisit": __cv_line_visit'
)
foreach ($marker in $requiredWorkerMarkers) {
    if (-not $worker.Contains($marker)) {
        throw "python.worker.ts verification failed: missing expected Stage 9 element '$marker'. No project files have been changed."
    }
}

if (-not $css.Contains("/* END CODEVISUAL_STAGE9_ADVANCED_VISUALIZER */")) {
    throw "App.css verification failed. No project files have been changed."
}

# Confirm that the worker still contains its critical existing systems.
foreach ($marker in @(
    "function prepareWorkspace(",
    "function persistWorkspace(",
    "const debugPause =",
    "const readInput =",
    "MAX_TRACE_EVENTS"
)) {
    if (-not $worker.Contains($marker)) {
        throw "Existing worker feature check failed: '$marker' is missing. No project files have been changed."
    }
}

# ---------------------------------------------------------------------------
# 5. Back up, write all three files, then run project validation.
# ---------------------------------------------------------------------------

$utf8NoBom = New-Object System.Text.UTF8Encoding -ArgumentList $false
$writeStarted = $false

try {
    Copy-Item -LiteralPath $AppPath -Destination $backupApp
    Copy-Item -LiteralPath $WorkerPath -Destination $backupWorker
    Copy-Item -LiteralPath $CssPath -Destination $backupCss

    $tempApp = "$AppPath.stage9.tmp"
    $tempWorker = "$WorkerPath.stage9.tmp"
    $tempCss = "$CssPath.stage9.tmp"

    [System.IO.File]::WriteAllText($tempApp, $app, $utf8NoBom)
    [System.IO.File]::WriteAllText($tempWorker, $worker, $utf8NoBom)
    [System.IO.File]::WriteAllText($tempCss, $css, $utf8NoBom)

    $writeStarted = $true
    Move-Item -LiteralPath $tempApp -Destination $AppPath -Force
    Move-Item -LiteralPath $tempWorker -Destination $WorkerPath -Force
    Move-Item -LiteralPath $tempCss -Destination $CssPath -Force

    Write-Host ""
    Write-Host "Stage 9 changes applied. Running validation..." -ForegroundColor Cyan

    & npm run lint
    if ($LASTEXITCODE -ne 0) { throw "npm run lint failed." }

    & npx tsc -b --force
    if ($LASTEXITCODE -ne 0) { throw "TypeScript validation failed." }

    & npm run build
    if ($LASTEXITCODE -ne 0) { throw "Production build failed." }

    & git diff --check
    if ($LASTEXITCODE -ne 0) { throw "git diff --check failed." }

    Write-Host ""
    Write-Host "===== STAGE 9 SOURCE PATCH AND VALIDATION PASSED =====" -ForegroundColor Green
    Write-Host "Backups:" -ForegroundColor Cyan
    Write-Host "  $backupApp"
    Write-Host "  $backupWorker"
    Write-Host "  $backupCss"
    Write-Host ""
    Write-Host "Next: start the local app and run the Stage 9 browser checks." -ForegroundColor Green
}
catch {
    Write-Host ""
    Write-Host "STAGE 9 FAILED: $($_.Exception.Message)" -ForegroundColor Red

    if ($writeStarted -and
        (Test-Path -LiteralPath $backupApp) -and
        (Test-Path -LiteralPath $backupWorker) -and
        (Test-Path -LiteralPath $backupCss)) {
        Copy-Item -LiteralPath $backupApp -Destination $AppPath -Force
        Copy-Item -LiteralPath $backupWorker -Destination $WorkerPath -Force
        Copy-Item -LiteralPath $backupCss -Destination $CssPath -Force
        Write-Host "The three original files were restored from their backups." -ForegroundColor Yellow
    }

    throw
}
finally {
    foreach ($tempPath in @(
        "$AppPath.stage9.tmp",
        "$WorkerPath.stage9.tmp",
        "$CssPath.stage9.tmp"
    )) {
        if (Test-Path -LiteralPath $tempPath) {
            Remove-Item -LiteralPath $tempPath -Force
        }
    }
}

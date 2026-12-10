[CmdletBinding()]
param(
    [string]$ProjectRoot = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Replace-ExactlyOnce {
    param(
        [string]$Text,
        [string]$Old,
        [string]$New,
        [string]$Description
    )
    $count = ([regex]::Matches($Text, [regex]::Escape($Old))).Count
    if ($count -ne 1) {
        throw "Source mismatch for '$Description': expected exactly one match, found $count. No project files have been changed."
    }
    return $Text.Replace($Old, $New)
}

function Replace-UniqueRange {
    param(
        [string]$Text,
        [string]$StartMarker,
        [string]$EndMarker,
        [string]$Replacement,
        [string]$Description
    )
    $startCount = ([regex]::Matches($Text, [regex]::Escape($StartMarker))).Count
    $endCount = ([regex]::Matches($Text, [regex]::Escape($EndMarker))).Count
    if ($startCount -ne 1 -or $endCount -ne 1) {
        throw "Could not uniquely locate '$Description' (start=$startCount, end=$endCount). No project files have been changed."
    }
    $start = $Text.IndexOf($StartMarker, [StringComparison]::Ordinal)
    $end = $Text.IndexOf($EndMarker, $start, [StringComparison]::Ordinal)
    if ($start -lt 0 -or $end -le $start) {
        throw "Invalid source range for '$Description'. No project files have been changed."
    }
    return $Text.Substring(0, $start) + $Replacement + $Text.Substring($end)
}

$RobotFile = Join-Path $ProjectRoot 'src\RobotCompanion.tsx'
$TutorFile = Join-Path $ProjectRoot 'src\GlobalAITutor.tsx'
$FullBodyAsset = Join-Path $ProjectRoot 'public\codevisual-tutor-fullbody-static.webp'

foreach ($file in @($RobotFile, $TutorFile, $FullBodyAsset)) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
        throw "Required current CODEVISUAL file is missing: $file. No files were changed."
    }
}

$RobotOriginal = [System.IO.File]::ReadAllText($RobotFile)
$TutorOriginal = [System.IO.File]::ReadAllText($TutorFile)
$RobotNewline = if ($RobotOriginal.Contains("`r`n")) { "`r`n" } else { "`n" }
$TutorNewline = if ($TutorOriginal.Contains("`r`n")) { "`r`n" } else { "`n" }
$RobotText = $RobotOriginal.Replace("`r`n", "`n")
$TutorText = $TutorOriginal.Replace("`r`n", "`n")

# Verify the exact static-robot implementation supplied in the current source bundle.
if ($RobotText -notmatch 'codevisual-tutor-fullbody-static\.webp' -or
    $RobotText -notmatch 'cv-ai-robot-hit-area' -or
    $TutorText -notmatch 'greetingTimersRef' -or
    $TutorText -notmatch 'scheduleNextGreeting' -or
    $TutorText -notmatch 'greetingStep !== null' -or
    $TutorText -notmatch '<RobotCompanion\s+phase=') {
    throw 'The project robot component does not match the inspected static full-body implementation. No files were changed.'
}

# RobotCompanion: add pointer enter/leave callbacks to the existing full-robot hit target.
$OldRobotProps = @'
type RobotCompanionProps = {
  phase: RobotPhase;
  chatOpen: boolean;
  onActivate: () => void;
  buttonRef: RefObject<HTMLButtonElement | null>;
};
'@ -replace "`r`n", "`n"
$NewRobotProps = @'
type RobotCompanionProps = {
  chatOpen: boolean;
  onActivate: () => void;
  onHoverStart: () => void;
  onHoverEnd: () => void;
  buttonRef: RefObject<HTMLButtonElement | null>;
};
'@ -replace "`r`n", "`n"
$RobotText = Replace-ExactlyOnce $RobotText 'export type RobotPhase = "entering" | "greeting" | "idle";' '' 'obsolete robot phase type'
$RobotText = Replace-ExactlyOnce $RobotText $OldRobotProps $NewRobotProps 'robot hover props'
$RobotText = Replace-ExactlyOnce $RobotText 'export default function RobotCompanion({ chatOpen, onActivate, buttonRef }: RobotCompanionProps) {' 'export default function RobotCompanion({ chatOpen, onActivate, onHoverStart, onHoverEnd, buttonRef }: RobotCompanionProps) {' 'robot component signature'
$OldRobotClick = @'
        onClick={onActivate}
        aria-label="Open CODEVISUAL AI Tutor"
'@ -replace "`r`n", "`n"
$NewRobotClick = @'
        onClick={onActivate}
        onPointerEnter={onHoverStart}
        onPointerLeave={onHoverEnd}
        aria-label="Open CODEVISUAL AI Tutor"
'@ -replace "`r`n", "`n"
$RobotText = Replace-ExactlyOnce $RobotText $OldRobotClick $NewRobotClick 'robot pointer and keyboard hover handlers'

# GlobalAITutor: replace scheduled page-load greetings with hover-driven 6-second greeting cycles.
$TutorText = Replace-ExactlyOnce $TutorText 'import RobotCompanion, { type RobotPhase } from "./RobotCompanion";' 'import RobotCompanion from "./RobotCompanion";' 'robot import'
$TutorText = Replace-ExactlyOnce $TutorText '  const [open, setOpen] = useState(false);' "  const [open, setOpen] = useState(false);`n  const [robotHovered, setRobotHovered] = useState(false);" 'robot hover state'
$TutorText = Replace-ExactlyOnce $TutorText '  const [robotPhase, setRobotPhase] = useState<RobotPhase>("entering");' '' 'obsolete robot phase state'

$OldRefs = @'
  const greetingTimersRef = useRef<number[]>([]);
  const greetingCycleRef = useRef(0);
  const greetingHasRunRef = useRef(false);
  const greetingScheduledRef = useRef(false);
  const greetingActiveRef = useRef(false);

'@ -replace "`r`n", "`n"
$TutorText = Replace-ExactlyOnce $TutorText $OldRefs '' 'obsolete timed greeting refs'

$SchedulerStart = '  const clearGreetingTimers = useCallback(() => {'
$SchedulerEnd = '  useEffect(() => {' + "`n" + '    if (open || !panelMounted) return;'
$NewHoverEffect = @'
  const settleRobotGreeting = useCallback(() => {
    setGreetingStep(null);
  }, []);

  // The robot is static. Hovering over any part of its hit area triggers only the speech bubble.
  useEffect(() => {
    let disposed = false;
    let running = false;
    const timers = new Set<number>();

    const canGreet = () => !disposed && robotHovered && !open && !document.hidden;
    const clearTimers = () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
    const schedule = (callback: () => void, delay: number) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        if (canGreet()) callback();
      }, delay);
      timers.add(timer);
    };

    const showGreeting = () => {
      if (!canGreet()) return;
      running = true;
      setGreetingStep("hi");
      schedule(() => {
        setGreetingStep("closing");
        schedule(() => {
          setGreetingStep(null);
          // 4.5 seconds visible + 0.35 seconds fade + 1.15 seconds pause = 6 seconds per cycle.
          schedule(showGreeting, 1_150);
        }, 350);
      }, 4_500);
    };

    const startGreeting = () => {
      if (running || !canGreet()) return;
      showGreeting();
    };
    const stopGreeting = () => {
      clearTimers();
      running = false;
      setGreetingStep(null);
    };
    const handleVisibility = () => {
      if (document.hidden) stopGreeting();
      else startGreeting();
    };

    startGreeting();
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", stopGreeting);
    window.addEventListener("pageshow", startGreeting);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", stopGreeting);
      window.removeEventListener("pageshow", startGreeting);
      stopGreeting();
    };
  }, [robotHovered, open]);

'@ -replace "`r`n", "`n"
$TutorText = Replace-UniqueRange $TutorText $SchedulerStart $SchedulerEnd $NewHoverEffect 'hover greeting scheduler'

$TutorText = Replace-ExactlyOnce $TutorText 'const openAssistant = () => { settleRobotGreeting(); setPanelMounted(true); setOpen(true); setExpanded(false); setFullTutor(false); };' 'const openAssistant = () => { setRobotHovered(false); settleRobotGreeting(); setPanelMounted(true); setOpen(true); setExpanded(false); setFullTutor(false); };' 'external chat-open event'
$OldActivate = '  function activateRobot() {' + "`n" + '    settleRobotGreeting();'
$NewActivate = '  function activateRobot() {' + "`n" + '    setRobotHovered(false);' + "`n" + '    settleRobotGreeting();'
$TutorText = Replace-ExactlyOnce $TutorText $OldActivate $NewActivate 'robot click opens chat'
$OldRobotJsx = '      )}      <RobotCompanion phase={robotPhase} chatOpen={open} onActivate={activateRobot} buttonRef={robotButtonRef} />'
$NewRobotJsx = @'
      )}
      <RobotCompanion
        chatOpen={open}
        onActivate={activateRobot}
        onHoverStart={() => setRobotHovered(true)}
        onHoverEnd={() => setRobotHovered(false)}
        buttonRef={robotButtonRef}
      />
'@ -replace "`r`n", "`n"
$TutorText = Replace-ExactlyOnce $TutorText $OldRobotJsx $NewRobotJsx 'RobotCompanion props wiring'

# Ensure all old automatic scheduler references are gone and the new hover wiring exists.
if ($TutorText -match 'greetingTimersRef|scheduleNextGreeting|greetingHasRunRef|greetingScheduledRef|greetingActiveRef' -or
    $TutorText -notmatch 'robotHovered' -or
    $TutorText -notmatch 'schedule\(showGreeting, 1_150\)' -or
    $RobotText -notmatch 'onPointerEnter=\{onHoverStart\}' -or
    $RobotText -notmatch 'onPointerLeave=\{onHoverEnd\}') {
    throw 'Post-patch source verification failed. No project files have been changed.'
}

$RobotOutput = $RobotText.Replace("`n", $RobotNewline)
$TutorOutput = $TutorText.Replace("`n", $TutorNewline)
$BackupRoot = Join-Path $ProjectRoot ('CODEVISUAL-Backups\Robot-Hover-Greeting-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
Copy-Item -LiteralPath $RobotFile -Destination (Join-Path $BackupRoot 'RobotCompanion.tsx')
Copy-Item -LiteralPath $TutorFile -Destination (Join-Path $BackupRoot 'GlobalAITutor.tsx')

try {
    [System.IO.File]::WriteAllText($RobotFile, $RobotOutput, [System.Text.UTF8Encoding]::new($false))
    [System.IO.File]::WriteAllText($TutorFile, $TutorOutput, [System.Text.UTF8Encoding]::new($false))

    $RobotVerify = [System.IO.File]::ReadAllText($RobotFile)
    $TutorVerify = [System.IO.File]::ReadAllText($TutorFile)
    if ($RobotVerify -notmatch 'onPointerEnter=\{onHoverStart\}' -or
        $RobotVerify -notmatch 'onPointerLeave=\{onHoverEnd\}' -or
        $TutorVerify -notmatch 'schedule\(showGreeting, 1_150\)' -or
        $TutorVerify -match 'scheduleNextGreeting|greetingHasRunRef') {
        throw 'Installed files did not pass post-write verification.'
    }
}
catch {
    [System.IO.File]::WriteAllText($RobotFile, $RobotOriginal, [System.Text.UTF8Encoding]::new($false))
    [System.IO.File]::WriteAllText($TutorFile, $TutorOriginal, [System.Text.UTF8Encoding]::new($false))
    throw "Installation failed and original files were restored. Details: $($_.Exception.Message)"
}

Write-Host "`n===== CODEVISUAL ROBOT HOVER GREETING INSTALLED =====" -ForegroundColor Green
Write-Host 'Move the mouse over any part of the robot: the greeting bubble appears without a click.' -ForegroundColor Cyan
Write-Host 'The bubble repeats every 6 seconds while the pointer remains over the robot.' -ForegroundColor Cyan
Write-Host 'Leaving the robot hides the bubble and cancels its timers immediately.' -ForegroundColor Cyan
Write-Host 'Clicking the robot still opens AI Tutor; hover greeting pauses while chat is open.' -ForegroundColor Cyan
Write-Host 'Hidden tabs and pagehide pause the hover greeting safely.' -ForegroundColor Cyan
Write-Host "Backup: $BackupRoot" -ForegroundColor Yellow
Write-Host 'Only src/RobotCompanion.tsx and src/GlobalAITutor.tsx were changed. No image, CSS, dependency, or other module was changed.' -ForegroundColor Green

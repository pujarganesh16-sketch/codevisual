[CmdletBinding()]
param(
    [string]$ProjectRoot = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Replace-ExactlyOnce {
    param([string]$Text, [string]$Old, [string]$New, [string]$Description)
    $count = ([regex]::Matches($Text, [regex]::Escape($Old))).Count
    if ($count -ne 1) {
        throw "Could not uniquely locate '$Description' (found $count matches). No project files were changed."
    }
    return $Text.Replace($Old, $New)
}

function Replace-UniqueRange {
    param([string]$Text, [string]$StartMarker, [string]$EndMarker, [string]$Replacement, [string]$Description)
    $startCount = ([regex]::Matches($Text, [regex]::Escape($StartMarker))).Count
    $endCount = ([regex]::Matches($Text, [regex]::Escape($EndMarker))).Count
    if ($startCount -ne 1 -or $endCount -ne 1) {
        throw "Could not uniquely locate '$Description' (start=$startCount, end=$endCount). No project files were changed."
    }
    $start = $Text.IndexOf($StartMarker, [StringComparison]::Ordinal)
    $end = $Text.IndexOf($EndMarker, $start, [StringComparison]::Ordinal)
    if ($start -lt 0 -or $end -le $start) {
        throw "Invalid source range for '$Description'. No project files were changed."
    }
    return $Text.Substring(0, $start) + $Replacement + $Text.Substring($end)
}

$TutorFile = Join-Path $ProjectRoot 'src\GlobalAITutor.tsx'
$RobotFile = Join-Path $ProjectRoot 'src\RobotCompanion.tsx'
if (-not (Test-Path -LiteralPath $TutorFile -PathType Leaf)) { throw "Missing $TutorFile. No files were changed." }
if (-not (Test-Path -LiteralPath $RobotFile -PathType Leaf)) { throw "Missing $RobotFile. No files were changed." }

$TutorOriginal = [System.IO.File]::ReadAllText($TutorFile)
$RobotOriginal = [System.IO.File]::ReadAllText($RobotFile)
$TutorNewline = if ($TutorOriginal.Contains("`r`n")) { "`r`n" } else { "`n" }
$TutorText = $TutorOriginal.Replace("`r`n", "`n")
$RobotText = $RobotOriginal.Replace("`r`n", "`n")

# This implementation uses the existing full-robot hit-area button. It does not assume a specific RobotCompanion prop signature.
if ($TutorText -match 'CODEVISUAL_HOVER_GREETING_V2') {
    Write-Host 'Hover greeting is already installed. No files were changed.' -ForegroundColor Yellow
    exit 0
}

$required = @(
    @{ text = $TutorText; pattern = 'const robotButtonRef = useRef<HTMLButtonElement \| null>\(null\);'; label = 'existing robot hit-area ref' },
    @{ text = $TutorText; pattern = 'const \[open, setOpen\] = useState\(false\);'; label = 'AI Tutor open state' },
    @{ text = $TutorText; pattern = 'const \[greetingStep, setGreetingStep\] = useState'; label = 'existing greeting bubble state' },
    @{ text = $RobotText; pattern = 'cv-ai-robot-hit-area'; label = 'existing full-robot pointer target' },
    @{ text = $TutorText; pattern = 'buttonRef=\{robotButtonRef\}'; label = 'robot hit-area ref wiring' }
)
foreach ($check in $required) {
    if ($check.text -notmatch $check.pattern) {
        throw "The current project is missing the expected $($check.label). No files were changed."
    }
}

$stateAnchor = '  const [open, setOpen] = useState(false);'
$stateReplacement = @'
  const [open, setOpen] = useState(false);
  const [robotHovered, setRobotHovered] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
'@ -replace "`r`n", "`n"
$stateReplacement = $stateReplacement.Trim([char[]]@("`r", "`n"))
$TutorText = Replace-ExactlyOnce $TutorText $stateAnchor $stateReplacement 'robot hover state'

$OldTimerRefs = @'
  const greetingTimersRef = useRef<number[]>([]);
  const greetingCycleRef = useRef(0);
  const greetingHasRunRef = useRef(false);
  const greetingScheduledRef = useRef(false);
  const greetingActiveRef = useRef(false);
'@ -replace "`r`n", "`n"
$OldTimerRefs = $OldTimerRefs.Trim([char[]]@("`r", "`n"))
$TutorText = Replace-ExactlyOnce $TutorText $OldTimerRefs '' 'legacy greeting timer refs'

$SchedulerStart = '  const clearGreetingTimers = useCallback(() => {'
$SchedulerEnd = '  useEffect(() => {' + "`n" + '    if (open || !panelMounted) return;'
$HoverEffects = @'
  const settleRobotGreeting = useCallback(() => {
    setGreetingStep(null);
    setRobotHovered(false);
    setRobotPhase("idle");
  }, []);

  // Use the existing full-robot hit area, so hovering the head, body, arm, or feet triggers the greeting.
  useEffect(() => {
    const target = robotButtonRef.current;
    if (!target) return;

    const handlePointerEnter = () => setRobotHovered(true);
    const handlePointerLeave = () => setRobotHovered(false);
    const handlePointerCancel = () => setRobotHovered(false);

    target.addEventListener("pointerenter", handlePointerEnter);
    target.addEventListener("pointerleave", handlePointerLeave);
    target.addEventListener("pointercancel", handlePointerCancel);

    return () => {
      target.removeEventListener("pointerenter", handlePointerEnter);
      target.removeEventListener("pointerleave", handlePointerLeave);
      target.removeEventListener("pointercancel", handlePointerCancel);
    };
  }, []);

  useEffect(() => {
    const updateVisibility = () => setPageVisible(!document.hidden);
    const handlePageHide = () => setPageVisible(false);
    const handlePageShow = () => setPageVisible(!document.hidden);

    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      document.removeEventListener("visibilitychange", updateVisibility);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);

  // The bubble appears immediately on hover, stays for 4.5 seconds, then repeats every 6 seconds.
  // Leaving the robot, opening chat, or hiding the tab cancels every pending timer.
  useEffect(() => {
    if (!robotHovered || open || !pageVisible) {
      setGreetingStep(null);
      return;
    }

    let disposed = false;
    const timers = new Set<number>();
    const canGreet = () => !disposed && robotHovered && !open && pageVisible;

    const schedule = (callback: () => void, delay: number) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        if (canGreet()) callback();
      }, delay);
      timers.add(timer);
    };

    const showGreeting = () => {
      if (!canGreet()) return;
      setRobotPhase("idle");
      setGreetingStep("hi");
      schedule(() => setGreetingStep("closing"), 4_500);
      schedule(() => {
        setGreetingStep(null);
        schedule(showGreeting, 1_150);
      }, 4_850);
    };

    showGreeting();

    return () => {
      disposed = true;
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, [robotHovered, open, pageVisible]);

'@ -replace "`r`n", "`n"
$TutorText = Replace-UniqueRange $TutorText $SchedulerStart $SchedulerEnd $HoverEffects 'automatic greeting scheduler'

# Ensure every chat-opening route clears hover state before hiding the robot.
$OldOpenAssistant = 'const openAssistant = () => { settleRobotGreeting(); setPanelMounted(true); setOpen(true); setExpanded(false); setFullTutor(false); };'
$NewOpenAssistant = 'const openAssistant = () => { settleRobotGreeting(); setPanelMounted(true); setOpen(true); setExpanded(false); setFullTutor(false); };'
if (([regex]::Matches($TutorText, [regex]::Escape($OldOpenAssistant))).Count -eq 1) {
    # settleRobotGreeting already clears robotHovered; retain original handler.
} elseif ($TutorText -notmatch 'setOpen\(true\)') {
    throw 'Could not verify the chat-open integration. No project files were changed.'
}

$TutorText = $TutorText.Replace('/* CODEVISUAL_HOVER_GREETING_V2 */', '')
$TutorText = '/* CODEVISUAL_HOVER_GREETING_V2 */' + "`n" + $TutorText

# Validate expected behavior before creating a backup or writing anything.
$checks = @(
    'pointerenter',
    'pointerleave',
    'setRobotHovered\(false\)',
    'setGreetingStep\("hi"\)',
    'schedule\(showGreeting, 1_150\)',
    'document\.hidden'
)
foreach ($pattern in $checks) {
    if ($TutorText -notmatch $pattern) { throw "Post-patch check failed for '$pattern'. No files were changed." }
}
if ($TutorText -match 'greetingTimersRef|scheduleNextGreeting|greetingHasRunRef|greetingScheduledRef|greetingActiveRef') {
    throw 'The old automatic greeting scheduler remains in the patched source. No files were changed.'
}

$TutorOutput = $TutorText.Replace("`n", $TutorNewline)
$BackupRoot = Join-Path $ProjectRoot ('CODEVISUAL-Backups\Robot-Hover-Greeting-V2-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
Copy-Item -LiteralPath $TutorFile -Destination (Join-Path $BackupRoot 'GlobalAITutor.tsx')

try {
    [System.IO.File]::WriteAllText($TutorFile, $TutorOutput, [System.Text.UTF8Encoding]::new($false))
    $installed = [System.IO.File]::ReadAllText($TutorFile)
    if ($installed -notmatch 'CODEVISUAL_HOVER_GREETING_V2' -or
        $installed -notmatch 'pointerenter' -or
        $installed -notmatch 'pointerleave' -or
        $installed -notmatch 'schedule\(showGreeting, 1_150\)') {
        throw 'Installed source verification failed.'
    }
}
catch {
    [System.IO.File]::WriteAllText($TutorFile, $TutorOriginal, [System.Text.UTF8Encoding]::new($false))
    throw "Installation failed; the original file was restored. Details: $($_.Exception.Message)"
}

Write-Host "`n===== CODEVISUAL HOVER GREETING V2 INSTALLED =====" -ForegroundColor Green
Write-Host 'Hover over any visible part of the robot to show the greeting immediately.' -ForegroundColor Cyan
Write-Host 'Greeting repeats every 6 seconds while the pointer remains on the robot.' -ForegroundColor Cyan
Write-Host 'Moving the pointer away cancels the greeting and all pending timers.' -ForegroundColor Cyan
Write-Host 'Chat-open, hidden-tab, pagehide, and page-show pause/resume behavior are handled.' -ForegroundColor Cyan
Write-Host "Backup: $BackupRoot" -ForegroundColor Yellow
Write-Host 'Only src/GlobalAITutor.tsx was changed. Robot image, RobotCompanion, CSS, scheduler layout, and all other features were preserved.' -ForegroundColor Green

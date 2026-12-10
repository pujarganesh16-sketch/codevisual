[CmdletBinding()]
param(
    [Parameter()]
    [string]$ProjectRoot = "C:\Users\pujar\codevisual"
)

$ErrorActionPreference = "Stop"

function Stop-Install {
    param([string]$Message)
    throw $Message
}

function Invoke-Validation {
    param(
        [string]$Label,
        [string[]]$Arguments
    )

    Write-Host "`n===== $Label =====" -ForegroundColor Cyan
    & npm.cmd @Arguments
    if ($LASTEXITCODE -ne 0) {
        Stop-Install "$Label failed with exit code $LASTEXITCODE."
    }
}

try {
    $Root = (Resolve-Path -LiteralPath $ProjectRoot -ErrorAction Stop).Path
}
catch {
    Stop-Install "CODEVISUAL project folder could not be resolved: $ProjectRoot"
}

$PackagePath = Join-Path $Root "package.json"
$GlobalPath = Join-Path $Root "src\GlobalAITutor.tsx"
$RobotPath = Join-Path $Root "src\RobotCompanion.tsx"
$CssPath = Join-Path $Root "src\App.css"

$RequiredPaths = @(
    $PackagePath,
    $GlobalPath,
    $RobotPath,
    $CssPath,
    (Join-Path $Root "public\codevisual-tutor-body.webp"),
    (Join-Path $Root "public\codevisual-tutor-forearm.webp"),
    (Join-Path $Root "public\codevisual-tutor-hand.webp"),
    (Join-Path $Root "public\codevisual-tutor-finger-pinky.webp"),
    (Join-Path $Root "public\codevisual-tutor-finger-ring.webp"),
    (Join-Path $Root "public\codevisual-tutor-finger-middle.webp"),
    (Join-Path $Root "public\codevisual-tutor-finger-index.webp"),
    (Join-Path $Root "public\codevisual-tutor-finger-thumb.webp")
)

foreach ($Path in $RequiredPaths) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        Stop-Install "Required source or robot artwork is missing: $Path. No files were changed."
    }
}

$Package = Get-Content -LiteralPath $PackagePath -Raw | ConvertFrom-Json
if ($Package.name -ne "codevisual") {
    Stop-Install "The selected folder is not the expected CODEVISUAL project. No files were changed."
}
$ApiTestProperty = $Package.scripts.PSObject.Properties["test:ai-tutor-api"]
if (-not $Package.scripts.lint -or
    -not $Package.scripts.build -or
    $null -eq $ApiTestProperty -or
    [string]::IsNullOrWhiteSpace([string]$ApiTestProperty.Value)) {
    Stop-Install "The expected lint, build, or AI Tutor API test script is missing. No files were changed."
}

# Strict source fingerprints: this installer only patches the exact source bundle
# inspected in this conversation. Any local edits cause a safe preflight stop.
$ExpectedHashes = @{
    "src\GlobalAITutor.tsx" = "a33e08018ae8eaa86d11ae6c402aea7359c89de1eed9c07693dbaf6ad8eefc43"
    "src\RobotCompanion.tsx" = "ec37cfe434c2e3686f3fc5a6375bc32000308c323cbbbf225b38d3cdc1b4f3bd"
    "src\App.css" = "6714b39f4e58344208d2fe33477f2fa633d72867f1273a46b4e9f47b206304d9"
}

foreach ($Entry in $ExpectedHashes.GetEnumerator()) {
    $FilePath = Join-Path $Root $Entry.Key
    $ActualHash = (Get-FileHash -LiteralPath $FilePath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($ActualHash -ne $Entry.Value) {
        Stop-Install "Source fingerprint mismatch for '$($Entry.Key)'. Your local file differs from the reviewed bundle, so nothing was changed. Please send the updated file before applying a patch."
    }
}

$GlobalRaw = [System.IO.File]::ReadAllText($GlobalPath)
$CssRaw = [System.IO.File]::ReadAllText($CssPath)

$GlobalLineEnding = if ($GlobalRaw.Contains("`r`n")) { "`r`n" } else { "`n" }
$CssLineEnding = if ($CssRaw.Contains("`r`n")) { "`r`n" } else { "`n" }

$GlobalSource = $GlobalRaw.Replace("`r`n", "`n").Replace("`r", "`n")
$CssSource = $CssRaw.Replace("`r`n", "`n").Replace("`r", "`n")

$V5Marker = "CODEVISUAL AI ROBOT ARM RIG V5"
if ($CssSource.Contains($V5Marker)) {
    Stop-Install "Robot Arm Rig V5 already appears to be installed. No files were changed."
}

$OldInitialPhase = @'
function getInitialRobotPhase(): RobotPhase {
  if (typeof window === "undefined") return "entering";
  try {
    return window.sessionStorage.getItem("codevisual.aiTutorRobot.greeting.v3") === "shown" ? "idle" : "entering";
  } catch {
    return "entering";
  }
}
'@
$OldInitialPhase = $OldInitialPhase.Replace("`r`n", "`n").Replace("`r", "`n")

$OldSchedulerBlock = @'
  const generationRef = useRef(0);
  const greetingPlanRef = useRef<"run" | "skip" | null>(null);
  const greetingTimersRef = useRef<number[]>([]);

  const settleRobotGreeting = useCallback(() => {
    greetingTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    greetingTimersRef.current = [];
    setGreetingStep(null);
    setRobotPhase("idle");
  }, []);

  useEffect(() => {
    if (greetingPlanRef.current === null) {
      let greetingAlreadyShown = false;
      try {
        greetingAlreadyShown = window.sessionStorage.getItem("codevisual.aiTutorRobot.greeting.v3") === "shown";
      } catch {
        // Session storage may be unavailable in restricted browser contexts.
      }
      greetingPlanRef.current = greetingAlreadyShown ? "skip" : "run";
      if (!greetingAlreadyShown) {
        try {
          window.sessionStorage.setItem("codevisual.aiTutorRobot.greeting.v3", "shown");
        } catch {
          // The component ref still prevents repeated greetings during this mount.
        }
      }
    }

    if (greetingPlanRef.current === "skip") return;

    // The first bubble appears as the arm starts to rise. The second message
    // arrives while the wrist and fingers are still waving, then fades before rest.
    const greetingTimer = window.setTimeout(() => {
      setRobotPhase("greeting");
      setGreetingStep("hi");
    }, 1_150);
    const introTimer = window.setTimeout(() => setGreetingStep("intro"), 3_200);
    const closingTimer = window.setTimeout(() => setGreetingStep("closing"), 5_250);
    const hideBubbleTimer = window.setTimeout(() => setGreetingStep(null), 5_500);
    const restingTimer = window.setTimeout(() => setRobotPhase("idle"), 5_450);
    greetingTimersRef.current = [greetingTimer, introTimer, closingTimer, hideBubbleTimer, restingTimer];
    return () => {
      greetingTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      greetingTimersRef.current = [];
    };
  }, []);
'@
$OldSchedulerBlock = $OldSchedulerBlock.Replace("`r`n", "`n").Replace("`r", "`n")

$OldPhaseState = 'const [robotPhase, setRobotPhase] = useState<RobotPhase>(getInitialRobotPhase);'

foreach ($Needle in @($OldInitialPhase, $OldSchedulerBlock, $OldPhaseState)) {
    $Count = [regex]::Matches($GlobalSource, [regex]::Escape($Needle)).Count
    if ($Count -ne 1) {
        Stop-Install "Expected exactly one occurrence of a reviewed robot source block, found $Count. No files were changed."
    }
}

$NewSchedulerBlock = @'
  const generationRef = useRef(0);
  const greetingTimersRef = useRef<number[]>([]);
  const greetingCycleRef = useRef(0);
  const greetingHasRunRef = useRef(false);
  const greetingScheduledRef = useRef(false);
  const greetingActiveRef = useRef(false);

  const clearGreetingTimers = useCallback(() => {
    greetingTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    greetingTimersRef.current = [];
  }, []);

  const cancelGreetingSchedule = useCallback(() => {
    greetingCycleRef.current += 1;
    greetingScheduledRef.current = false;
    greetingActiveRef.current = false;
    clearGreetingTimers();
  }, [clearGreetingTimers]);

  const settleRobotGreeting = useCallback(() => {
    cancelGreetingSchedule();
    setGreetingStep(null);
    setRobotPhase("idle");
  }, [cancelGreetingSchedule]);

  useEffect(() => {
    let effectDisposed = false;
    let paused = open || document.hidden;

    const canGreet = () => !effectDisposed && !open && !document.hidden;

    const scheduleTimer = (callback: () => void, delay: number, cycle: number) => {
      const timer = window.setTimeout(() => {
        greetingTimersRef.current = greetingTimersRef.current.filter((activeTimer) => activeTimer !== timer);
        if (effectDisposed || cycle !== greetingCycleRef.current || !canGreet()) return;
        callback();
      }, delay);
      greetingTimersRef.current.push(timer);
    };

    const scheduleNextGreeting = (delay: number) => {
      if (!canGreet() || greetingActiveRef.current || greetingScheduledRef.current) return;

      const cycle = ++greetingCycleRef.current;
      greetingScheduledRef.current = true;

      scheduleTimer(() => {
        if (cycle !== greetingCycleRef.current || !canGreet()) return;

        greetingScheduledRef.current = false;
        greetingActiveRef.current = true;
        greetingHasRunRef.current = true;
        setRobotPhase("greeting");
        setGreetingStep("hi");

        // Keep the first greeting visible while the elbow raises and the hand begins waving.
        scheduleTimer(() => setGreetingStep("intro"), 1_850, cycle);

        // Start the return-to-rest transition as the bubble fades away.
        scheduleTimer(() => {
          setGreetingStep("closing");
          setRobotPhase("idle");
        }, 3_900, cycle);

        scheduleTimer(() => setGreetingStep(null), 4_200, cycle);

        // The arm has time to finish returning before the 12-second idle interval begins.
        scheduleTimer(() => {
          greetingActiveRef.current = false;
          setGreetingStep(null);
          setRobotPhase("idle");
          scheduleNextGreeting(12_000);
        }, 4_950, cycle);
      }, delay, cycle);
    };

    const pause = () => {
      if (paused) return;
      paused = true;
      settleRobotGreeting();
    };

    const resume = () => {
      if (!canGreet()) return;
      if (!paused && (greetingScheduledRef.current || greetingActiveRef.current)) return;
      paused = false;
      if (!greetingScheduledRef.current && !greetingActiveRef.current) {
        scheduleNextGreeting(greetingHasRunRef.current ? 12_000 : 1_150);
      }
    };

    if (!paused) resume();

    const handleVisibilityChange = () => {
      if (document.hidden) pause();
      else resume();
    };
    const handlePageHide = () => pause();
    const handlePageShow = () => resume();

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
      cancelGreetingSchedule();
      effectDisposed = true;
    };
  }, [open, cancelGreetingSchedule, settleRobotGreeting]);
'@
$NewSchedulerBlock = $NewSchedulerBlock.Replace("`r`n", "`n").Replace("`r", "`n")

$GlobalUpdated = $GlobalSource.Replace($OldInitialPhase, "")
$GlobalUpdated = $GlobalUpdated.Replace($OldPhaseState, 'const [robotPhase, setRobotPhase] = useState<RobotPhase>("entering");')
$GlobalUpdated = $GlobalUpdated.Replace($OldSchedulerBlock, $NewSchedulerBlock)

if ($GlobalUpdated.Contains("greetingPlanRef") -or $GlobalUpdated.Contains("codevisual.aiTutorRobot.greeting.v3")) {
    Stop-Install "The one-time session greeting logic was not completely replaced. No files were changed."
}
foreach ($RequiredToken in @(
    'document.addEventListener("visibilitychange", handleVisibilityChange)',
    'window.addEventListener("pagehide", handlePageHide)',
    'window.addEventListener("pageshow", handlePageShow)',
    'scheduleNextGreeting(12_000)',
    'greetingScheduledRef',
    'greetingActiveRef'
)) {
    if (-not $GlobalUpdated.Contains($RequiredToken)) {
        Stop-Install "Post-patch scheduler verification failed for: $RequiredToken. No files were changed."
    }
}

$RobotCssV5 = @'
/* CODEVISUAL AI ROBOT ARM RIG V5 - calibrated elbow rest pose and reduced-motion safety
   Source canvas: 590 x 580. Elbow pivot: (160, 490). Wrist pivot: (94, 388).
   The shoulder and upper-arm armor are part of the approved stationary body artwork. */
.cv-ai-robot-companion .cv-ai-robot-arm-group {
  transform: rotate(95deg);
  transform-origin: 27.12% 84.48%;
  transition: transform 920ms cubic-bezier(.2, .78, .2, 1);
}

.cv-ai-robot-companion.is-greeting .cv-ai-robot-arm-group {
  transform: rotate(0deg);
  transition: transform 900ms cubic-bezier(.16, 1, .3, 1);
  transition-delay: 0ms;
}

.cv-ai-robot-companion .cv-ai-robot-hand-group {
  transform-origin: 16% 66.9%;
}

.cv-ai-robot-companion .cv-ai-robot-forearm {
  z-index: 1;
}

.cv-ai-robot-companion .cv-ai-robot-hand-group {
  z-index: 2;
}

.cv-ai-robot-companion .cv-ai-robot-hand {
  z-index: 1;
}

.cv-ai-robot-companion .cv-ai-robot-finger {
  z-index: 2;
}

@media (prefers-reduced-motion: reduce) {
  .cv-ai-robot-companion .cv-ai-robot-arm-group,
  .cv-ai-robot-companion.is-greeting .cv-ai-robot-arm-group {
    transform: rotate(95deg) !important;
    transition: none !important;
  }

  .cv-ai-robot-companion .cv-ai-robot-hand-group,
  .cv-ai-robot-companion .cv-ai-robot-finger {
    animation: none !important;
    transform: none !important;
    will-change: auto !important;
  }
}
'@
$RobotCssV5 = $RobotCssV5.Replace("`r`n", "`n").Replace("`r", "`n")

$CssUpdated = $CssSource.TrimEnd() + "`n`n" + $RobotCssV5.Trim() + "`n"

if ($GlobalLineEnding -eq "`r`n") {
    $GlobalUpdated = $GlobalUpdated.Replace("`n", "`r`n")
}
if ($CssLineEnding -eq "`r`n") {
    $CssUpdated = $CssUpdated.Replace("`n", "`r`n")
}

$Utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$BackupRoot = if (-not [string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
    Join-Path $env:LOCALAPPDATA "CODEVISUAL-Backups"
} else {
    Join-Path $Root "CODEVISUAL-Backups"
}
$BackupPath = Join-Path $BackupRoot "Robot-Arm-Rig-V5-$Stamp"

New-Item -ItemType Directory -Path (Join-Path $BackupPath "src") -Force | Out-Null

try {
    Copy-Item -LiteralPath $GlobalPath -Destination (Join-Path $BackupPath "src\GlobalAITutor.tsx") -Force
    Copy-Item -LiteralPath $CssPath -Destination (Join-Path $BackupPath "src\App.css") -Force

    $Manifest = @"
CODEVISUAL ROBOT ARM RIG V5 BACKUP
Created: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")
Project: $Root

Backed up before modification:
- src\GlobalAITutor.tsx
- src\App.css

Not modified:
- src\RobotCompanion.tsx
- all robot image assets
- AI Tutor API and Ollama integration
- Python execution, workspaces, debugger, or visualizers
"@
    [System.IO.File]::WriteAllText(
        (Join-Path $BackupPath "BACKUP-INFO.txt"),
        $Manifest,
        $Utf8NoBom
    )
}
catch {
    Stop-Install "Safety backup could not be completed. No source files were changed. Details: $($_.Exception.Message)"
}

$GlobalTemp = "$GlobalPath.robot-v5.tmp"
$CssTemp = "$CssPath.robot-v5.tmp"
try {
    [System.IO.File]::WriteAllText($GlobalTemp, $GlobalUpdated, $Utf8NoBom)
    [System.IO.File]::WriteAllText($CssTemp, $CssUpdated, $Utf8NoBom)

    Move-Item -LiteralPath $GlobalTemp -Destination $GlobalPath -Force
    Move-Item -LiteralPath $CssTemp -Destination $CssPath -Force
    $InstalledGlobal = [System.IO.File]::ReadAllText($GlobalPath)
    $InstalledCss = [System.IO.File]::ReadAllText($CssPath)

    if ($InstalledGlobal.Contains("greetingPlanRef") -or
        -not $InstalledGlobal.Contains('scheduleNextGreeting(12_000)') -or
        -not $InstalledGlobal.Contains('document.addEventListener("visibilitychange", handleVisibilityChange)')) {
        Stop-Install "Installed greeting scheduler verification failed."
    }

    if (-not $InstalledCss.Contains($V5Marker) -or
        -not $InstalledCss.Contains("transform: rotate(95deg);") -or
        -not $InstalledCss.Contains("transform: rotate(95deg) !important;")) {
        Stop-Install "Installed robot arm CSS verification failed."
    }

    Push-Location -LiteralPath $Root
    try {
        Invoke-Validation -Label "ESLint" -Arguments @("run", "lint")
        Invoke-Validation -Label "TypeScript and production build" -Arguments @("run", "build")
        Invoke-Validation -Label "AI Tutor API and streaming contract tests" -Arguments @("run", "test:ai-tutor-api")
    }
    finally {
        Pop-Location
    }

    Write-Host "`n============================================================" -ForegroundColor Green
    Write-Host "CODEVISUAL ROBOT ARM RIG V5 INSTALLED AND VALIDATED" -ForegroundColor Green
    Write-Host "============================================================" -ForegroundColor Green
    Write-Host "Resting elbow pose: 95 degrees, calibrated from the actual transparent artwork."
    Write-Host "Greeting elbow pose: 0 degrees; the existing independent wrist and five finger layers are retained."
    Write-Host "Greeting interval: 12 seconds after the return-to-rest phase completes."
    Write-Host "Visibility, pagehide/pageshow, chat pause/resume, and timer cleanup are enabled."
    Write-Host "Backup: $BackupPath"
    Write-Host "No commit, push, or deployment was performed."
}
catch {
    $Failure = $_.Exception.Message
    Write-Host "`nINSTALLATION OR VALIDATION FAILED: $Failure" -ForegroundColor Red
    Write-Host "Restoring the original source files..." -ForegroundColor Yellow

    try {
        Copy-Item -LiteralPath (Join-Path $BackupPath "src\GlobalAITutor.tsx") -Destination $GlobalPath -Force
        Copy-Item -LiteralPath (Join-Path $BackupPath "src\App.css") -Destination $CssPath -Force
        Write-Host "Original source files restored successfully." -ForegroundColor Green
        Write-Host "Backup retained at: $BackupPath"
    }
    catch {
        Write-Host "AUTOMATIC RESTORE FAILED. Manually restore from: $BackupPath" -ForegroundColor Red
        Write-Host $_.Exception.Message -ForegroundColor Red
    }

    throw
}
finally {
    foreach ($TempPath in @($GlobalTemp, $CssTemp)) {
        if (Test-Path -LiteralPath $TempPath) {
            Remove-Item -LiteralPath $TempPath -Force -ErrorAction SilentlyContinue
        }
    }
}

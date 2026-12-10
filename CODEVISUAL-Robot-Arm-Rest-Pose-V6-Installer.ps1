[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$ProjectRoot = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'

function Stop-Fix([string]$Message) {
    Write-Host "ERROR: $Message" -ForegroundColor Red
    throw $Message
}

function Invoke-CheckedNpmScript([string]$ScriptName, [string]$Label) {
    Write-Host "`n===== $Label =====" -ForegroundColor Cyan
    & npm.cmd run $ScriptName
    if ($LASTEXITCODE -ne 0) {
        throw "$Label failed with exit code $LASTEXITCODE."
    }
}

$root = (Resolve-Path -LiteralPath $ProjectRoot -ErrorAction Stop).Path
$packagePath = Join-Path $root 'package.json'
$cssPath = Join-Path $root 'src/App.css'
$globalPath = Join-Path $root 'src/GlobalAITutor.tsx'
$robotPath = Join-Path $root 'src/RobotCompanion.tsx'

foreach ($path in @($packagePath, $cssPath, $globalPath, $robotPath)) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        Stop-Fix "Required CODEVISUAL file is missing: $path. No files were changed."
    }
}

try {
    $package = [System.IO.File]::ReadAllText($packagePath) | ConvertFrom-Json
} catch {
    Stop-Fix "package.json could not be parsed. No files were changed."
}
if ($package.name -ne 'codevisual') {
    Stop-Fix "This installer only targets the CODEVISUAL project. Found package name '$($package.name)'. No files were changed."
}

$cssSource = [System.IO.File]::ReadAllText($cssPath)
$globalSource = [System.IO.File]::ReadAllText($globalPath)
$robotSource = [System.IO.File]::ReadAllText($robotPath)

# This patch specifically supersedes the V5 95-degree rest pose. It refuses
# unfamiliar or hand-edited CSS tails so it cannot overwrite later custom CSS.
$cssLineEnding = if ($cssSource.Contains("`r`n")) { "`r`n" } else { "`n" }
$cssNormalized = $cssSource.Replace("`r`n", "`n").Replace("`r", "`n")
$v5Marker = '/* CODEVISUAL AI ROBOT ARM RIG V5'
$markerMatches = [regex]::Matches($cssNormalized, [regex]::Escape($v5Marker))
if ($markerMatches.Count -ne 1) {
    Stop-Fix "Expected exactly one final V5 robot arm block, found $($markerMatches.Count). No files were changed."
}

$v5Index = $markerMatches[0].Index
$v5Tail = $cssNormalized.Substring($v5Index).Trim()

# Exact known V5 block, including both harmless comment-encoding variants
# present in the released V5 installer/snapshot. Exact matching ensures that
# no later CSS appended by another change can be accidentally removed.
$expectedV5Block = @'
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
$expectedV5Block = $expectedV5Block.Replace("`r`n", "`n").Replace("`r", "`n").Trim()
$expectedV5Variants = @(
    $expectedV5Block,
    $expectedV5Block.Replace('V5 - calibrated', 'V5 — calibrated'),
    $expectedV5Block.Replace('590 x 580', '590 × 580'),
    $expectedV5Block.Replace('V5 - calibrated', 'V5 — calibrated').Replace('590 x 580', '590 × 580')
)
$v5TailIsKnown = $false
foreach ($expectedBlock in $expectedV5Variants) {
    if ($v5Tail -ceq $expectedBlock) {
        $v5TailIsKnown = $true
        break
    }
}
if (-not $v5TailIsKnown) {
    Stop-Fix 'The final CSS tail differs from the reviewed V5 block or contains later CSS. No files were changed.'
}

# Preserve the already-validated repeating greeting scheduler. The CSS repair
# does not replace or edit GlobalAITutor.tsx, RobotCompanion.tsx, or any assets.
$requiredSchedulerTokens = @(
    'greetingCycleRef',
    'greetingHasRunRef',
    'greetingScheduledRef',
    'greetingActiveRef',
    'scheduleNextGreeting(12_000)',
    'document.addEventListener("visibilitychange", handleVisibilityChange)',
    'window.addEventListener("pagehide", handlePageHide)',
    'window.addEventListener("pageshow", handlePageShow)'
)
foreach ($token in $requiredSchedulerTokens) {
    if (-not $globalSource.Contains($token)) {
        Stop-Fix "The expected V5 greeting lifecycle is missing '$token'. No files were changed."
    }
}
foreach ($token in @(
    'cv-ai-robot-arm-group',
    'cv-ai-robot-forearm',
    'cv-ai-robot-hand-group',
    'pinky', 'ring', 'middle', 'index', 'thumb'
)) {
    if (-not $robotSource.Contains($token)) {
        Stop-Fix "The existing layered robot component is missing '$token'. No files were changed."
    }
}

$v6Css = @'
/* CODEVISUAL AI ROBOT ARM RIG V6 - relaxed side-rest wrist articulation
   Calibrated against the existing 590 x 580 transparent assets.
   Shoulder/upper-arm artwork remains stationary; forearm and wrist rotate
   around their existing connected pivots. No body, size, or layout changes. */
.cv-ai-robot-companion .cv-ai-robot-arm-group {
  transform: rotate(-15deg);
  transform-origin: 27.12% 84.48%;
  transition: transform 920ms cubic-bezier(.2, .78, .2, 1);
}

.cv-ai-robot-companion.is-greeting .cv-ai-robot-arm-group {
  transform: rotate(0deg);
  transition: transform 900ms cubic-bezier(.16, 1, .3, 1);
  transition-delay: 0ms;
}

/* At rest, fold the wrist outward/down beside the torso. The -165-degree
   local wrist rotation combines with the -15-degree elbow/forearm pose; the
   palm remains connected at the original wrist pivot and stays outside the
   torso/chest silhouette. */
.cv-ai-robot-companion .cv-ai-robot-hand-group {
  transform: translate3d(0, 0, 0) rotate(-165deg);
  transform-origin: 16% 66.9%;
  transition: transform 900ms cubic-bezier(.16, 1, .3, 1);
}

/* Return the wrist to its exact greeting orientation before the wave starts.
   No backwards fill: the CSS transition performs the initial pose change. */
.cv-ai-robot-companion.is-greeting .cv-ai-robot-hand-group {
  transform: translate3d(0, 0, 0) rotate(0deg);
  transition: transform 900ms cubic-bezier(.16, 1, .3, 1);
  animation: cv-ai-robot-v4-wrist 580ms cubic-bezier(.45, 0, .55, 1) 4 980ms;
  animation-fill-mode: none;
}

/* Small resting finger flex; the five original independent layers remain. */
.cv-ai-robot-companion .cv-ai-robot-finger-pinky,
.cv-ai-robot-companion .cv-ai-robot-finger-ring,
.cv-ai-robot-companion .cv-ai-robot-finger-middle,
.cv-ai-robot-companion .cv-ai-robot-finger-index,
.cv-ai-robot-companion .cv-ai-robot-finger-thumb {
  transition: transform 420ms ease-out;
}
.cv-ai-robot-companion .cv-ai-robot-finger-pinky  { transform: rotate(5deg); }
.cv-ai-robot-companion .cv-ai-robot-finger-ring   { transform: rotate(4deg); }
.cv-ai-robot-companion .cv-ai-robot-finger-middle { transform: rotate(3deg); }
.cv-ai-robot-companion .cv-ai-robot-finger-index  { transform: rotate(2deg); }
.cv-ai-robot-companion .cv-ai-robot-finger-thumb  { transform: rotate(-4deg); }

.cv-ai-robot-companion.is-greeting .cv-ai-robot-finger-pinky {
  transform: rotate(0deg);
  animation: cv-ai-robot-v4-finger 560ms ease-in-out 4 1.02s;
  animation-fill-mode: none;
}
.cv-ai-robot-companion.is-greeting .cv-ai-robot-finger-ring {
  transform: rotate(0deg);
  animation: cv-ai-robot-v4-finger-reverse 560ms ease-in-out 4 1.08s;
  animation-fill-mode: none;
}
.cv-ai-robot-companion.is-greeting .cv-ai-robot-finger-middle {
  transform: rotate(0deg);
  animation: cv-ai-robot-v4-finger 560ms ease-in-out 4 1.04s;
  animation-fill-mode: none;
}
.cv-ai-robot-companion.is-greeting .cv-ai-robot-finger-index {
  transform: rotate(0deg);
  animation: cv-ai-robot-v4-finger-reverse 560ms ease-in-out 4 1.10s;
  animation-fill-mode: none;
}
.cv-ai-robot-companion.is-greeting .cv-ai-robot-finger-thumb {
  transform: rotate(0deg);
  animation: cv-ai-robot-v4-thumb 560ms ease-in-out 4 1.06s;
  animation-fill-mode: none;
}

@media (prefers-reduced-motion: reduce) {
  .cv-ai-robot-companion .cv-ai-robot-arm-group,
  .cv-ai-robot-companion.is-greeting .cv-ai-robot-arm-group {
    transform: rotate(-15deg) !important;
    transition: none !important;
    animation: none !important;
  }

  .cv-ai-robot-companion .cv-ai-robot-hand-group,
  .cv-ai-robot-companion.is-greeting .cv-ai-robot-hand-group {
    transform: translate3d(0, 0, 0) rotate(-165deg) !important;
    transition: none !important;
    animation: none !important;
  }

  .cv-ai-robot-companion .cv-ai-robot-finger-pinky  { transform: rotate(5deg) !important; }
  .cv-ai-robot-companion .cv-ai-robot-finger-ring   { transform: rotate(4deg) !important; }
  .cv-ai-robot-companion .cv-ai-robot-finger-middle { transform: rotate(3deg) !important; }
  .cv-ai-robot-companion .cv-ai-robot-finger-index  { transform: rotate(2deg) !important; }
  .cv-ai-robot-companion .cv-ai-robot-finger-thumb  { transform: rotate(-4deg) !important; }
}
'@
$v6Css = $v6Css.Replace("`r`n", "`n").Replace("`r", "`n").Trim()

$prefix = $cssNormalized.Substring(0, $v5Index).TrimEnd()
$cssUpdated = $prefix + "`n`n" + $v6Css + "`n"
if ($cssLineEnding -eq "`r`n") {
    $cssUpdated = $cssUpdated.Replace("`n", "`r`n")
}

# Verify the generated CSS before touching the project.
foreach ($token in @(
    'CODEVISUAL AI ROBOT ARM RIG V6',
    'transform: rotate(-15deg);',
    'rotate(-165deg)',
    'animation-fill-mode: none;',
    'transform: rotate(-15deg) !important;',
    'prefers-reduced-motion: reduce'
)) {
    if (-not $cssUpdated.Contains($token)) {
        Stop-Fix "Generated V6 CSS failed its pre-write check for '$token'. No files were changed."
    }
}
if ($cssUpdated.Contains('transform: rotate(95deg);') -or $cssUpdated.Contains('transform: rotate(95deg) !important;')) {
    Stop-Fix 'The old V5 95-degree rest pose remains in the generated CSS. No files were changed.'
}

$backupBase = $env:LOCALAPPDATA
if ([string]::IsNullOrWhiteSpace($backupBase) -or -not (Test-Path -LiteralPath $backupBase -PathType Container)) {
    $backupBase = $env:TEMP
}
$backupRoot = Join-Path $backupBase 'CODEVISUAL-Backups'
$backupPath = Join-Path $backupRoot ("Robot-Arm-Rest-Pose-V6-" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
try {
    New-Item -ItemType Directory -Path (Join-Path $backupPath 'src') -Force | Out-Null
    Copy-Item -LiteralPath $cssPath -Destination (Join-Path $backupPath 'src/App.css') -Force
    Copy-Item -LiteralPath $globalPath -Destination (Join-Path $backupPath 'src/GlobalAITutor.tsx') -Force
    Copy-Item -LiteralPath $robotPath -Destination (Join-Path $backupPath 'src/RobotCompanion.tsx') -Force
} catch {
    Stop-Fix "Safety backup failed. No project files were changed. Details: $($_.Exception.Message)"
}

$tempPath = Join-Path (Split-Path $cssPath -Parent) ('.App.css.robot-v6-' + [guid]::NewGuid().ToString('N') + '.tmp')
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$installed = $false
try {
    [System.IO.File]::WriteAllText($tempPath, $cssUpdated, $utf8NoBom)
    $tempCheck = [System.IO.File]::ReadAllText($tempPath)
    if (-not $tempCheck.Contains('CODEVISUAL AI ROBOT ARM RIG V6') -or
        -not $tempCheck.Contains('transform: rotate(-15deg);') -or
        -not $tempCheck.Contains('rotate(-165deg)')) {
        throw 'Temporary CSS file failed read-back verification.'
    }

    try {
        [System.IO.File]::Replace($tempPath, $cssPath, $null)
    } catch {
        if (Test-Path -LiteralPath $tempPath) {
            Move-Item -LiteralPath $tempPath -Destination $cssPath -Force
        } else {
            throw
        }
    }
    $installed = $true

    $installedCss = [System.IO.File]::ReadAllText($cssPath)
    if (-not $installedCss.Contains('CODEVISUAL AI ROBOT ARM RIG V6') -or
        -not $installedCss.Contains('transform: rotate(-15deg);') -or
        -not $installedCss.Contains('rotate(-165deg)') -or
        $installedCss.Contains('transform: rotate(95deg);') -or
        $installedCss.Contains('transform: rotate(95deg) !important;')) {
        throw 'Installed CSS failed post-write verification.'
    }

    # V6 is intentionally CSS-only. Confirm the scheduler source was untouched.
    $globalAfter = [System.IO.File]::ReadAllText($globalPath)
    if ($globalAfter -cne $globalSource) {
        throw 'GlobalAITutor.tsx unexpectedly changed during the CSS-only installation.'
    }

    Push-Location $root
    try {
        Invoke-CheckedNpmScript 'lint' 'ESLint'
        Invoke-CheckedNpmScript 'build' 'TypeScript and production build'
        Invoke-CheckedNpmScript 'test:ai-tutor-api' 'AI Tutor API and streaming contract tests'
        if (Test-Path -LiteralPath (Join-Path $root '.git')) {
            Write-Host "`n===== Git whitespace validation =====" -ForegroundColor Cyan
            & git diff --check -- 'src/App.css'
            if ($LASTEXITCODE -ne 0) {
                throw "git diff --check failed with exit code $LASTEXITCODE."
            }
        }
    } finally {
        Pop-Location
    }

    Write-Host "`n============================================================" -ForegroundColor Green
    Write-Host "CODEVISUAL ROBOT ARM REST-POSE V6 INSTALLED AND VALIDATED" -ForegroundColor Green
    Write-Host "============================================================" -ForegroundColor Green
    Write-Host "Resting forearm/elbow transform: -15 degrees."
    Write-Host "Resting wrist transform: -165 degrees (combined hand orientation: -180 degrees)."
    Write-Host "Greeting forearm and wrist transforms: 0 degrees; original wave keyframes retained."
    Write-Host "The V5 12-second repeating greeting lifecycle and bubble were not changed."
    Write-Host "Reduced-motion mode holds the same safe side-rest pose."
    Write-Host "Backup: $backupPath"
    Write-Host "No commit, push, or deployment was performed."
} catch {
    $failure = $_.Exception.Message
    if ($installed -and (Test-Path -LiteralPath (Join-Path $backupPath 'src/App.css'))) {
        try {
            Copy-Item -LiteralPath (Join-Path $backupPath 'src/App.css') -Destination $cssPath -Force
            Write-Host "`nV6 validation failed. Original App.css restored successfully." -ForegroundColor Yellow
            Write-Host "Safety backup: $backupPath" -ForegroundColor Yellow
        } catch {
            Write-Host "`nAUTOMATIC RESTORE FAILED. Restore App.css manually from: $backupPath" -ForegroundColor Red
        }
    }
    Stop-Fix "V6 installation did not complete successfully. $failure"
} finally {
    if (Test-Path -LiteralPath $tempPath) {
        Remove-Item -LiteralPath $tempPath -Force -ErrorAction SilentlyContinue
    }
}

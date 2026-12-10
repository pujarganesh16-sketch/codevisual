[CmdletBinding()]
param(
    [Parameter()]
    [string]$ProjectRoot = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'

function Stop-Fix {
    param([string]$Message)
    Write-Host "ERROR: $Message" -ForegroundColor Red
    exit 1
}

try {
    $root = (Resolve-Path -LiteralPath $ProjectRoot -ErrorAction Stop).Path
} catch {
    Stop-Fix "CODEVISUAL project folder was not found: $ProjectRoot"
}

$packagePath = Join-Path $root 'package.json'
$globalPath = Join-Path $root 'src/GlobalAITutor.tsx'
$cssPath = Join-Path $root 'src/App.css'

foreach ($path in @($packagePath, $globalPath, $cssPath)) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        Stop-Fix "Required file is missing: $path"
    }
}

try {
    $package = Get-Content -LiteralPath $packagePath -Raw | ConvertFrom-Json
} catch {
    Stop-Fix 'package.json could not be read as valid JSON.'
}
if ($package.name -ne 'codevisual') {
    Stop-Fix "This fix is only for the CODEVISUAL project. Found package name '$($package.name)'. No files changed."
}

# Confirm that the currently installed robot upgrade is exactly the version this fix targets.
$expectedHashes = @{
    'src/GlobalAITutor.tsx' = '90f5d11ecedc8ba59b53b122c64bc9431b33be5d0670e968c34377e0b013434b'
    'src/App.css' = 'f9e569d09533107338b91bac6c5ab93d44df1355170436be85477b5b8ddc9ded'
}
foreach ($entry in $expectedHashes.GetEnumerator()) {
    $filePath = Join-Path $root $entry.Key
    $actual = (Get-FileHash -LiteralPath $filePath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $entry.Value) {
        Stop-Fix "'$($entry.Key)' is not the expected installed robot-upgrade version. To protect your changes, nothing was modified. Please send the current file or project ZIP for a safe adjustment."
    }
}

$globalSource = Get-Content -LiteralPath $globalPath -Raw
$cssSource = Get-Content -LiteralPath $cssPath -Raw
$sessionKey = 'codevisual.aiTutorRobot.greeting.v1'
$keyCount = [regex]::Matches($globalSource, [regex]::Escape($sessionKey)).Count
if ($keyCount -ne 3) {
    Stop-Fix "Expected 3 references to the existing greeting session key, but found $keyCount. No files changed."
}

$fixMarker = '/* CODEVISUAL ROBOT FIX: compact, stationary character with arm-only greeting */'
if ($cssSource.Contains($fixMarker)) {
    Stop-Fix 'This robot position and animation fix is already installed.'
}
if ($cssSource -notmatch '\.cv-ai-robot-companion' -or $cssSource -notmatch '@keyframes cv-ai-robot-wrist-wave') {
    Stop-Fix 'The expected animated robot CSS was not found. No files changed.'
}

$robotCss = @'

/* CODEVISUAL ROBOT FIX: compact, stationary character with arm-only greeting */
.cv-ai-robot-companion {
  position: fixed;
  z-index: 1201;
  right: max(12px, env(safe-area-inset-right, 0px));
  bottom: calc(-24px + env(safe-area-inset-bottom, 0px));
  width: clamp(154px, 11.5vw, 178px);
  aspect-ratio: 590 / 580;
  pointer-events: none;
  opacity: 1;
  filter: drop-shadow(0 7px 12px rgba(8, 24, 46, .22)) drop-shadow(0 0 12px rgba(64, 204, 239, .10));
  transform: none;
  animation: none !important;
  transition: opacity 200ms ease;
  transform-origin: 50% 100%;
}

.cv-ai-robot-companion.is-entering,
.cv-ai-robot-companion.is-idle,
.cv-ai-robot-companion.is-greeting {
  transform: none !important;
  animation: none !important;
}

.cv-ai-robot-companion.is-chat-open {
  opacity: 0 !important;
  transform: translate3d(0, 8px, 0) scale(.97) !important;
  animation: none !important;
  pointer-events: none;
}

.cv-ai-robot-canvas,
.cv-ai-robot-companion.is-greeting .cv-ai-robot-canvas {
  transform: none !important;
  animation: none !important;
}

.cv-ai-robot-companion .cv-ai-robot-body,
.cv-ai-robot-companion.is-entering .cv-ai-robot-body {
  clip-path: none !important;
  transform: none !important;
  animation: none !important;
}

/* Only this separate arm layer moves. The head, torso and body stay fixed. */
.cv-ai-robot-arm-group {
  transform: rotate(155deg);
  transform-origin: 27.12% 84.48%;
  transition: transform 880ms cubic-bezier(.2, .82, .22, 1);
  pointer-events: none;
}

.cv-ai-robot-companion.is-greeting .cv-ai-robot-arm-group {
  transform: rotate(0deg);
  transition-delay: 80ms;
}

.cv-ai-robot-hand {
  transform-origin: 16% 66.9%;
  animation: none;
}

.cv-ai-robot-companion.is-greeting .cv-ai-robot-hand {
  animation: cv-ai-robot-wrist-wave 520ms ease-in-out 4 900ms;
}

@keyframes cv-ai-robot-wrist-wave {
  0%, 100% { transform: rotate(0deg); }
  22% { transform: rotate(-11deg); }
  50% { transform: rotate(8deg); }
  76% { transform: rotate(-6deg); }
}

.cv-ai-robot-greeting {
  right: clamp(168px, 13vw, 210px);
  bottom: calc(124px + env(safe-area-inset-bottom, 0px));
  width: min(270px, calc(100vw - 180px));
  min-width: 0;
  padding: 13px 15px 12px;
}

.cv-global-ai-panel {
  right: 22px;
  bottom: calc(190px + env(safe-area-inset-bottom, 0px));
  width: min(440px, calc(100vw - 32px));
  height: min(620px, calc(100dvh - 225px));
  min-height: 340px;
}

.cv-global-ai-panel.is-expanded {
  right: 24px;
  bottom: calc(190px + env(safe-area-inset-bottom, 0px));
  width: min(660px, calc(100vw - 48px));
  height: min(680px, calc(100dvh - 225px));
}

@media (max-width: 760px) {
  .cv-ai-robot-companion {
    right: max(6px, env(safe-area-inset-right, 0px));
    bottom: calc(-16px + env(safe-area-inset-bottom, 0px));
    width: min(138px, 36vw);
  }

  .cv-ai-robot-greeting {
    right: calc(min(138px, 36vw) + 10px);
    bottom: calc(154px + env(safe-area-inset-bottom, 0px));
    width: min(238px, calc(100vw - 160px));
    min-width: 0;
    padding: 11px 12px;
  }

  .cv-global-ai-panel,
  .cv-global-ai-panel.is-expanded {
    top: max(6px, env(safe-area-inset-top, 0px));
    right: 8px;
    bottom: calc(7px + env(safe-area-inset-bottom, 0px));
    left: 8px;
    width: auto;
    height: auto;
    min-height: 0;
    max-height: none;
    border-radius: 19px;
  }
}

@media (max-height: 740px) and (min-width: 761px) {
  .cv-global-ai-panel {
    bottom: calc(176px + env(safe-area-inset-bottom, 0px));
    height: calc(100dvh - 205px);
    min-height: 300px;
  }

  .cv-global-ai-panel.is-expanded {
    bottom: calc(176px + env(safe-area-inset-bottom, 0px));
    height: calc(100dvh - 205px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .cv-ai-robot-companion,
  .cv-ai-robot-companion.is-entering,
  .cv-ai-robot-companion.is-idle,
  .cv-ai-robot-companion.is-greeting,
  .cv-ai-robot-companion.is-chat-open,
  .cv-ai-robot-canvas,
  .cv-ai-robot-greeting,
  .cv-global-ai-panel,
  .cv-global-ai-panel.is-open,
  .cv-global-ai-panel.is-closing {
    animation: none !important;
    transition: none !important;
  }

  .cv-ai-robot-companion,
  .cv-ai-robot-companion.is-chat-open,
  .cv-ai-robot-companion.is-entering,
  .cv-ai-robot-companion.is-idle,
  .cv-ai-robot-companion.is-greeting {
    transform: none !important;
  }

  .cv-ai-robot-companion.is-greeting .cv-ai-robot-arm-group,
  .cv-ai-robot-arm-group {
    transform: rotate(155deg) !important;
  }

  .cv-ai-robot-companion .cv-ai-robot-hand {
    animation: none !important;
    transform: none !important;
  }
}
'@

$backupBase = $env:LOCALAPPDATA
if ([string]::IsNullOrWhiteSpace($backupBase) -or -not (Test-Path -LiteralPath $backupBase -PathType Container)) {
    $backupBase = $env:TEMP
}
$backupDirectory = Join-Path $backupBase 'CODEVISUAL-Backups'
$backupPath = Join-Path $backupDirectory ("Robot-Position-Fix-" + (Get-Date -Format 'yyyyMMdd-HHmmss'))

try {
    New-Item -ItemType Directory -Path (Join-Path $backupPath 'src') -Force | Out-Null
    Copy-Item -LiteralPath $globalPath -Destination (Join-Path $backupPath 'src/GlobalAITutor.tsx') -Force
    Copy-Item -LiteralPath $cssPath -Destination (Join-Path $backupPath 'src/App.css') -Force
} catch {
    Stop-Fix "Safety backup failed. No project files were changed. Details: $($_.Exception.Message)"
}

try {
    $updatedGlobal = $globalSource.Replace($sessionKey, 'codevisual.aiTutorRobot.greeting.v2')
    $updatedCss = $cssSource.TrimEnd() + "`r`n`r`n" + $robotCss.Trim() + "`r`n"
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($globalPath, $updatedGlobal, $utf8NoBom)
    [System.IO.File]::WriteAllText($cssPath, $updatedCss, $utf8NoBom)
} catch {
    try {
        Copy-Item -LiteralPath (Join-Path $backupPath 'src/GlobalAITutor.tsx') -Destination $globalPath -Force
        Copy-Item -LiteralPath (Join-Path $backupPath 'src/App.css') -Destination $cssPath -Force
    } catch {
        Stop-Fix "Patch failed and automatic restoration encountered an error. Your backup is at '$backupPath'. Details: $($_.Exception.Message)"
    }
    Stop-Fix "Patch failed; the original files were restored from backup. Details: $($_.Exception.Message)"
}

# Confirm the new greeting key and layout override were written.
if ((Get-Content -LiteralPath $globalPath -Raw).Contains('codevisual.aiTutorRobot.greeting.v2') -and
    (Get-Content -LiteralPath $cssPath -Raw).Contains($fixMarker)) {
    Write-Host ''
    Write-Host '========== CODEVISUAL ROBOT POSITION FIX INSTALLED ==========' -ForegroundColor Green
    Write-Host 'Robot size reduced to a compact bottom-right companion.'
    Write-Host 'Head, torso and body stay stationary; only the articulated arm and hand wave.'
    Write-Host 'The greeting is reset once for this updated animation version.'
    Write-Host "Safety backup: $backupPath" -ForegroundColor Yellow
    Write-Host 'Next: run npm run lint and npm run build.'
} else {
    Stop-Fix "Post-install verification failed. Your original files are backed up at '$backupPath'."
}

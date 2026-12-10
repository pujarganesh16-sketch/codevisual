[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$ProjectRoot = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'

function Stop-Upgrade([string]$Message) {
    Write-Host "ERROR: $Message" -ForegroundColor Red
    exit 1
}

try {
    $root = (Resolve-Path -LiteralPath $ProjectRoot).Path
} catch {
    Stop-Upgrade "Project folder could not be resolved: $ProjectRoot"
}

$cssPath = Join-Path $root 'src/App.css'
if (-not (Test-Path -LiteralPath $cssPath -PathType Leaf)) {
    Stop-Upgrade "src/App.css was not found in $root"
}

try {
    $raw = [System.IO.File]::ReadAllText($cssPath, [System.Text.Encoding]::UTF8)
} catch {
    Stop-Upgrade "Could not read src/App.css: $($_.Exception.Message)"
}

$normalized = $raw.Replace("`r`n", "`n")
$marker = '/* CODEVISUAL AI ROBOT GREETING RIG V3'
$markerIndexes = [regex]::Matches($normalized, [regex]::Escape($marker))
if ($markerIndexes.Count -ne 1) {
    Stop-Upgrade "Expected exactly one installed V3 robot CSS block, found $($markerIndexes.Count). No files were changed."
}

$markerIndex = $markerIndexes[0].Index
$oldTail = $normalized.Substring($markerIndex).Trim()
$sha = [System.Security.Cryptography.SHA256]::Create()
try {
    $oldHashBytes = $sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($oldTail))
    $oldHash = [System.BitConverter]::ToString($oldHashBytes).Replace('-', '').ToLowerInvariant()
} finally {
    $sha.Dispose()
}
$expectedOldHash = '0040fcb54cff376a73e1ccb1c38dc4e6fa7d1af89303bc7d74bc71913ca04c6d'
if ($oldHash -ne $expectedOldHash) {
    Stop-Upgrade "The installed V3 robot CSS differs from the verified baseline. No files were changed. This protects any later custom CSS edits."
}

$newCss = @'
/* CODEVISUAL AI ROBOT GREETING RIG V4 — compositor-friendly smooth motion */
.cv-ai-robot-companion {
  position: fixed;
  z-index: 1201;
  right: max(12px, env(safe-area-inset-right, 0px));
  bottom: calc(-24px + env(safe-area-inset-bottom, 0px));
  width: clamp(154px, 11.5vw, 178px);
  aspect-ratio: 590 / 580;
  overflow: visible;
  pointer-events: none;
  opacity: 1;
  filter: drop-shadow(0 7px 12px rgba(8, 24, 46, .22)) drop-shadow(0 0 13px rgba(64, 204, 239, .11));
  transform: translate3d(0, 0, 0);
  transform-origin: 50% 100%;
  transition: opacity 240ms ease, transform 240ms ease;
  backface-visibility: hidden;
}

.cv-ai-robot-companion.is-entering {
  animation: cv-ai-robot-v4-enter 1.12s cubic-bezier(.18, .82, .24, 1) both !important;
  will-change: transform, opacity;
}

.cv-ai-robot-companion.is-greeting,
.cv-ai-robot-companion.is-idle {
  transform: translate3d(0, 0, 0);
  animation: none !important;
  will-change: auto;
}

.cv-ai-robot-companion.is-chat-open {
  opacity: 0;
  transform: translate3d(0, 8px, 0) scale(.985);
  animation: none !important;
  pointer-events: none;
}

.cv-ai-robot-canvas {
  position: absolute;
  inset: 0;
  overflow: visible;
  contain: layout;
  pointer-events: none;
  transform: translate3d(0, 0, 0) !important;
  animation: none !important;
}

/* Keep the approved torso/head artwork perfectly still. */
.cv-ai-robot-companion .cv-ai-robot-body {
  position: absolute;
  inset: 0;
  z-index: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: fill;
  clip-path: none !important;
  transform: none !important;
  animation: none !important;
  pointer-events: none;
  user-select: none;
  -webkit-user-drag: none;
  backface-visibility: hidden;
}

/* The elbow/forearm is the only large moving character part. */
.cv-ai-robot-arm-group {
  position: absolute;
  z-index: 1;
  inset: 0;
  transform: translate3d(0, 0, 0) rotate(155deg);
  transform-origin: 27.12% 84.48%;
  transition: transform 820ms cubic-bezier(.4, 0, .2, 1);
  pointer-events: none;
  backface-visibility: hidden;
}

.cv-ai-robot-companion.is-greeting .cv-ai-robot-arm-group {
  transform: translate3d(0, 0, 0) rotate(0deg);
  transition: transform 960ms cubic-bezier(.16, 1, .3, 1);
  transition-delay: 55ms;
  will-change: transform;
}

.cv-ai-robot-forearm,
.cv-ai-robot-hand,
.cv-ai-robot-finger {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
  user-select: none;
  -webkit-user-drag: none;
  backface-visibility: hidden;
}

.cv-ai-robot-forearm {
  z-index: 1;
  filter: drop-shadow(0 1px 1px rgba(4, 17, 30, .16));
}

.cv-ai-robot-hand-group {
  position: absolute;
  z-index: 2;
  inset: 0;
  transform: translate3d(0, 0, 0) rotate(0deg);
  transform-origin: 16% 66.9%;
  backface-visibility: hidden;
}

.cv-ai-robot-companion.is-greeting .cv-ai-robot-hand-group {
  animation: cv-ai-robot-v4-wrist 580ms cubic-bezier(.45, 0, .55, 1) 4 980ms both;
  will-change: transform;
}

.cv-ai-robot-hand {
  z-index: 1;
  transform: translate3d(0, 0, 0) !important;
  animation: none !important;
}

.cv-ai-robot-finger { z-index: 2; }
.cv-ai-robot-finger-pinky  { transform-origin: 9.8% 58.6%; }
.cv-ai-robot-finger-ring   { transform-origin: 13.2% 58.1%; }
.cv-ai-robot-finger-middle { transform-origin: 17.1% 58.1%; }
.cv-ai-robot-finger-index  { transform-origin: 21.4% 58.4%; }
.cv-ai-robot-finger-thumb  { transform-origin: 23.4% 60.5%; }

.cv-ai-robot-companion.is-greeting .cv-ai-robot-finger-pinky {
  animation: cv-ai-robot-v4-finger 560ms ease-in-out 4 1.02s both;
  will-change: transform;
}
.cv-ai-robot-companion.is-greeting .cv-ai-robot-finger-ring {
  animation: cv-ai-robot-v4-finger-reverse 560ms ease-in-out 4 1.08s both;
  will-change: transform;
}
.cv-ai-robot-companion.is-greeting .cv-ai-robot-finger-middle {
  animation: cv-ai-robot-v4-finger 560ms ease-in-out 4 1.04s both;
  will-change: transform;
}
.cv-ai-robot-companion.is-greeting .cv-ai-robot-finger-index {
  animation: cv-ai-robot-v4-finger-reverse 560ms ease-in-out 4 1.10s both;
  will-change: transform;
}
.cv-ai-robot-companion.is-greeting .cv-ai-robot-finger-thumb {
  animation: cv-ai-robot-v4-thumb 560ms ease-in-out 4 1.06s both;
  will-change: transform;
}

.cv-ai-robot-greeting {
  position: fixed;
  z-index: 1202;
  right: calc(clamp(154px, 11.5vw, 178px) + 14px);
  bottom: calc(112px + env(safe-area-inset-bottom, 0px));
  width: min(250px, calc(100vw - 216px));
  min-width: 0;
  padding: 12px 15px 11px;
  border: 1px solid rgba(105, 218, 245, .35);
  border-radius: 16px 16px 5px 16px;
  color: #eaf8ff;
  background: linear-gradient(145deg, rgba(13, 35, 54, .97), rgba(9, 23, 39, .98));
  box-shadow: 0 12px 32px rgba(0, 10, 25, .32), 0 0 20px rgba(44, 188, 225, .11);
  pointer-events: none;
  animation: cv-ai-robot-v4-greeting-in 340ms cubic-bezier(.2, .9, .25, 1) both;
}

.cv-ai-robot-greeting.is-closing {
  animation: cv-ai-robot-v4-greeting-out 280ms cubic-bezier(.4, 0, 1, 1) both;
}

.cv-ai-robot-greeting.is-intro strong,
.cv-ai-robot-greeting.is-intro p {
  animation: cv-ai-robot-v4-greeting-text 340ms cubic-bezier(.2, .9, .25, 1) both;
}

.cv-ai-robot-greeting strong {
  display: block;
  margin: 0;
  color: #8eeaff;
  font-size: 13px;
  line-height: 1.38;
  letter-spacing: .005em;
}

.cv-ai-robot-greeting p {
  margin: 4px 0 0;
  color: #d9eaf4;
  font-size: 12px;
  line-height: 1.5;
}

.cv-ai-robot-greeting::after {
  content: "";
  position: absolute;
  right: -6px;
  bottom: 18px;
  width: 10px;
  height: 10px;
  border-top: 1px solid rgba(105, 218, 245, .35);
  border-right: 1px solid rgba(105, 218, 245, .35);
  background: #0b2033;
  transform: rotate(45deg);
}

/* Preserve the current connected chat panel geometry and transitions. */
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

@keyframes cv-ai-robot-v4-enter {
  0% { opacity: 0; transform: translate3d(16px, 108%, 0); }
  68% { opacity: 1; }
  86% { transform: translate3d(0, -2px, 0); }
  100% { opacity: 1; transform: translate3d(0, 0, 0); }
}

@keyframes cv-ai-robot-v4-wrist {
  0%, 100% { transform: translate3d(0, 0, 0) rotate(0deg); }
  18% { transform: translate3d(0, 0, 0) rotate(-8deg); }
  40% { transform: translate3d(0, 0, 0) rotate(6deg); }
  62% { transform: translate3d(0, 0, 0) rotate(-7deg); }
  82% { transform: translate3d(0, 0, 0) rotate(4deg); }
}

@keyframes cv-ai-robot-v4-finger {
  0%, 100% { transform: translate3d(0, 0, 0) rotate(0deg); }
  42% { transform: translate3d(0, 0, 0) rotate(-1.8deg); }
  72% { transform: translate3d(0, 0, 0) rotate(1.1deg); }
}

@keyframes cv-ai-robot-v4-finger-reverse {
  0%, 100% { transform: translate3d(0, 0, 0) rotate(0deg); }
  38% { transform: translate3d(0, 0, 0) rotate(1.6deg); }
  70% { transform: translate3d(0, 0, 0) rotate(-1deg); }
}

@keyframes cv-ai-robot-v4-thumb {
  0%, 100% { transform: translate3d(0, 0, 0) rotate(0deg); }
  40% { transform: translate3d(0, 0, 0) rotate(-2deg); }
  74% { transform: translate3d(0, 0, 0) rotate(1deg); }
}

@keyframes cv-ai-robot-v4-greeting-in {
  from { opacity: 0; transform: translate3d(-7px, 8px, 0) scale(.975); }
  to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}

@keyframes cv-ai-robot-v4-greeting-out {
  from { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
  to { opacity: 0; transform: translate3d(-4px, 5px, 0) scale(.99); }
}

@keyframes cv-ai-robot-v4-greeting-text {
  from { opacity: 0; transform: translate3d(0, 4px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

@media (max-width: 760px) {
  .cv-ai-robot-companion {
    right: max(6px, env(safe-area-inset-right, 0px));
    bottom: calc(-16px + env(safe-area-inset-bottom, 0px));
    width: min(138px, 36vw);
  }

  .cv-ai-robot-greeting {
    right: calc(min(138px, 36vw) + 10px);
    bottom: calc(112px + env(safe-area-inset-bottom, 0px));
    width: min(230px, calc(100vw - 164px));
    padding: 10px 12px;
    border-radius: 14px 14px 5px 14px;
  }

  .cv-ai-robot-greeting strong { font-size: 12px; }
  .cv-ai-robot-greeting p { font-size: 11px; }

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
  .cv-global-ai-panel,
  .cv-global-ai-panel.is-expanded {
    bottom: calc(176px + env(safe-area-inset-bottom, 0px));
    height: calc(100dvh - 205px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .cv-ai-robot-companion,
  .cv-ai-robot-companion.is-entering,
  .cv-ai-robot-companion.is-greeting,
  .cv-ai-robot-companion.is-idle,
  .cv-ai-robot-greeting,
  .cv-ai-robot-greeting.is-closing,
  .cv-global-ai-panel,
  .cv-global-ai-panel.is-open,
  .cv-global-ai-panel.is-closing {
    animation: none !important;
    transition: none !important;
  }

  .cv-ai-robot-companion,
  .cv-ai-robot-companion.is-entering,
  .cv-ai-robot-companion.is-greeting,
  .cv-ai-robot-companion.is-idle,
  .cv-ai-robot-companion.is-chat-open {
    transform: none !important;
  }

  .cv-ai-robot-companion .cv-ai-robot-arm-group,
  .cv-ai-robot-companion.is-greeting .cv-ai-robot-arm-group {
    transform: rotate(155deg) !important;
  }

  .cv-ai-robot-companion .cv-ai-robot-hand-group,
  .cv-ai-robot-companion .cv-ai-robot-finger {
    animation: none !important;
    transform: none !important;
    will-change: auto !important;
  }
}
'@
$newCss = $newCss.Trim()

$lineEnding = if ($raw.Contains("`r`n")) { "`r`n" } else { "`n" }
$prefix = $normalized.Substring(0, $markerIndex).TrimEnd([char[]]@([char]10, [char]13))
$nextNormalized = $prefix + "`n`n" + $newCss + "`n"
$nextRaw = $nextNormalized.Replace("`n", $lineEnding)

$backupBase = $env:LOCALAPPDATA
if ([string]::IsNullOrWhiteSpace($backupBase) -or -not (Test-Path -LiteralPath $backupBase -PathType Container)) {
    $backupBase = $env:TEMP
}
$backupDir = Join-Path $backupBase 'CODEVISUAL-Backups'
$backupPath = Join-Path $backupDir ("Robot-Smoothness-V4-" + (Get-Date -Format 'yyyyMMdd-HHmmss'))

try {
    New-Item -ItemType Directory -Path $backupPath -Force | Out-Null
    Copy-Item -LiteralPath $cssPath -Destination (Join-Path $backupPath 'App.css') -Force
} catch {
    Stop-Upgrade "Could not create a safety backup. No files were changed. Details: $($_.Exception.Message)"
}

$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$tempPath = Join-Path (Split-Path -Parent $cssPath) ('.App.css.robot-v4-' + [guid]::NewGuid().ToString('N') + '.tmp')
try {
    [System.IO.File]::WriteAllText($tempPath, $nextRaw, $utf8NoBom)
    $check = [System.IO.File]::ReadAllText($tempPath, [System.Text.Encoding]::UTF8).Replace("`r`n", "`n")
    if (
        $check -notmatch 'CODEVISUAL AI ROBOT GREETING RIG V4' -or
        $check -notmatch 'cv-ai-robot-v4-wrist 580ms' -or
        $check -notmatch 'will-change: transform' -or
        $check -notmatch 'cv-ai-robot-v4-finger-reverse' -or
        $check -notmatch 'prefers-reduced-motion: reduce' -or
        $check -notmatch '\.cv-ai-robot-companion \.cv-ai-robot-body\s*\{[\s\S]*?transform:\s*none\s*!important'
    ) {
        throw 'The smoother stylesheet failed its post-write structural verification.'
    }
    Move-Item -LiteralPath $tempPath -Destination $cssPath -Force
} catch {
    if (Test-Path -LiteralPath $tempPath) { Remove-Item -LiteralPath $tempPath -Force -ErrorAction SilentlyContinue }
    Copy-Item -LiteralPath (Join-Path $backupPath 'App.css') -Destination $cssPath -Force
    Stop-Upgrade "Update failed and the original stylesheet was restored. Details: $($_.Exception.Message). Backup: $backupPath"
}

Write-Host ''
Write-Host '========== CODEVISUAL ROBOT SMOOTHNESS V4 APPLIED ==========' -ForegroundColor Green
Write-Host 'Preserved the approved robot artwork, size, position, body pose, and chat integration.'
Write-Host 'Refined the entrance easing, elbow raise/lower transition, wrist wave timing, and finger flex timing.'
Write-Host 'Used transform/opacity compositing hints; no JavaScript animation loop or dependency was added.'
Write-Host 'Reduced-motion accessibility behavior is preserved.'
Write-Host "Safety backup: $backupPath" -ForegroundColor Yellow
Write-Host 'Next: run npm run lint and npm run build.'

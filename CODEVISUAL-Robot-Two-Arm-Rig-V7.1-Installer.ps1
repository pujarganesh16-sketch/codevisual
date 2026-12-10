$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$ProjectRoot = 'C:\Users\pujar\codevisual'
if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) {
    throw "CODEVISUAL project folder not found: $ProjectRoot"
}
Set-Location -LiteralPath $ProjectRoot

$RobotFile = Join-Path $ProjectRoot 'src\RobotCompanion.tsx'
$CssFile = Join-Path $ProjectRoot 'src\App.css'
$TutorFile = Join-Path $ProjectRoot 'src\GlobalAITutor.tsx'
$PublicDir = Join-Path $ProjectRoot 'public'
$RightHandFile = Join-Path $PublicDir 'codevisual-tutor-right-hand-rest.webp'
$RequiredFiles = @(
    $RobotFile,
    $CssFile,
    $TutorFile,
    (Join-Path $PublicDir 'codevisual-tutor-body.webp'),
    (Join-Path $PublicDir 'codevisual-tutor-forearm.webp'),
    (Join-Path $PublicDir 'codevisual-tutor-hand.webp'),
    (Join-Path $PublicDir 'codevisual-tutor-finger-pinky.webp'),
    (Join-Path $PublicDir 'codevisual-tutor-finger-ring.webp'),
    (Join-Path $PublicDir 'codevisual-tutor-finger-middle.webp'),
    (Join-Path $PublicDir 'codevisual-tutor-finger-index.webp'),
    (Join-Path $PublicDir 'codevisual-tutor-finger-thumb.webp')
)
foreach ($File in $RequiredFiles) {
    if (-not (Test-Path -LiteralPath $File -PathType Leaf)) {
        throw "Required current robot source/artwork is missing: $File. No files were changed."
    }
}

function Get-ExactCount([string]$Text, [string]$Needle) {
    return [regex]::Matches($Text, [regex]::Escape($Needle)).Count
}

$RobotText = [System.IO.File]::ReadAllText($RobotFile)
$CssText = [System.IO.File]::ReadAllText($CssFile)
$TutorText = [System.IO.File]::ReadAllText($TutorFile)
$RootClassLine = '      className={`cv-ai-robot-companion is-${phase}${chatOpen ? " is-chat-open" : ""}`} '
$RootClassLine = $RootClassLine.TrimEnd()
$ArmAnchor = '        <div className="cv-ai-robot-arm-group" aria-hidden="true">'
$V6Marker = '/* CODEVISUAL AI ROBOT ARM RIG V6 - relaxed side-rest wrist articulation'

if ((Get-ExactCount $RobotText $RootClassLine) -ne 1) {
    throw 'Expected exactly one current RobotCompanion root class line. No files were changed.'
}
if ((Get-ExactCount $RobotText '      aria-hidden={chatOpen}') -ne 1) {
    throw 'Expected exactly one RobotCompanion aria-hidden anchor. No files were changed.'
}
if ((Get-ExactCount $RobotText $ArmAnchor) -ne 1) {
    throw 'Expected exactly one current animated arm group. No files were changed.'
}
if ((Get-ExactCount $RobotText 'data-arm-pose=') -ne 0) {
    throw 'An explicit arm-pose attribute already exists; refusing to layer this installer twice.'
}
if ((Get-ExactCount $CssText $V6Marker) -ne 1) {
    throw 'Expected exactly one final V6 robot arm block in App.css. No files were changed.'
}
if (Test-Path -LiteralPath $RightHandFile) {
    throw 'The V7 screen-right hand asset already exists. No files were changed; inspect the current installation first.'
}
foreach ($Keyframe in @(
    '@keyframes cv-ai-robot-v4-wrist {',
    '@keyframes cv-ai-robot-v4-finger {',
    '@keyframes cv-ai-robot-v4-finger-reverse {',
    '@keyframes cv-ai-robot-v4-thumb {'
)) {
    if ((Get-ExactCount $CssText $Keyframe) -ne 1) {
        throw "Expected exactly one existing greeting animation definition: $Keyframe. No files were changed."
    }
}

$NewLine = if ($RobotText.Contains("`r`n")) { "`r`n" } else { "`n" }
$OldRepeatBlock = @'
        // The arm has time to finish returning before the 12-second idle interval begins.
        scheduleTimer(() => {
          greetingActiveRef.current = false;
          setGreetingStep(null);
          setRobotPhase("idle");
          scheduleNextGreeting(12_000);
        }, 4_950, cycle);
'@
$NewRepeatBlock = @'
        // A 7.05-second rest pause plus the 4.95-second greeting keeps a 12-second start-to-start loop.
        scheduleTimer(() => {
          greetingActiveRef.current = false;
          setGreetingStep(null);
          setRobotPhase("idle");
          scheduleNextGreeting(7_050);
        }, 4_950, cycle);
'@
$OldRepeatBlock = $OldRepeatBlock -replace "`r`n|`n", $NewLine
$NewRepeatBlock = $NewRepeatBlock -replace "`r`n|`n", $NewLine
if ((Get-ExactCount $TutorText $OldRepeatBlock) -ne 1) {
    throw 'Expected exactly one current end-of-greeting schedule block. No files were changed.'
}
$TutorUpdated = $TutorText.Replace($OldRepeatBlock, $NewRepeatBlock)

$RobotUpdated = $RobotText.Replace(
    $RootClassLine,
    $RootClassLine + $NewLine + '      data-arm-pose={phase === "greeting" ? "GREETING_POSE" : "REST_POSE"}'
)
$RightHandNode = @'
        <img
          className="cv-ai-robot-right-hand"
          src="/codevisual-tutor-right-hand-rest.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
        />
        <div className="cv-ai-robot-arm-group" aria-hidden="true">
'@
$RightHandNode = $RightHandNode -replace "`r`n|`n", $NewLine
$RightHandNode = $RightHandNode -replace "[\r\n]+$", ''
$RobotUpdated = $RobotUpdated.Replace($ArmAnchor, $RightHandNode)

$NewCss = @'
/* CODEVISUAL AI ROBOT TWO-ARM RIG V7
   REST_POSE: both arms down beside the torso.
   GREETING_POSE: only the screen-left arm raises and waves.
   The baked screen-right forearm receives a mirrored, static hand overlay.
   The screen-left forearm and wrist use their calibrated elbow/wrist pivots. */

.cv-ai-robot-companion .cv-ai-robot-right-hand {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
  user-select: none;
  -webkit-user-drag: none;
}

/* The animated screen-left arm sits above the static screen-right hand. */
.cv-ai-robot-companion .cv-ai-robot-arm-group {
  z-index: 2;
  transform: rotate(-110deg);
  transform-origin: 27.12% 84.48%;
  transition: transform 920ms cubic-bezier(.2, .78, .2, 1);
  pointer-events: none;
  backface-visibility: hidden;
}

/* REST_POSE: shorten the forearm so the elbow-to-wrist chain hangs beside the hip. */
.cv-ai-robot-companion[data-arm-pose="REST_POSE"] .cv-ai-robot-arm-group {
  transform: rotate(-110deg);
}

.cv-ai-robot-companion .cv-ai-robot-forearm {
  transform: scale(.7);
  transform-origin: 27.12% 84.48%;
  transition: transform 900ms cubic-bezier(.16, 1, .3, 1);
}

.cv-ai-robot-companion[data-arm-pose="REST_POSE"] .cv-ai-robot-forearm {
  transform: scale(.7);
}

/* The wrist pivot is shifted to the scaled forearm's endpoint (19.8 x 30.6
   source pixels), not independently dragged toward the chest. */
.cv-ai-robot-companion .cv-ai-robot-hand-group {
  transform: translate(3.36%, 5.28%) rotate(20deg) scale(.7);
  transform-origin: 16% 66.9%;
  transition: transform 900ms cubic-bezier(.16, 1, .3, 1);
  animation: none;
  backface-visibility: hidden;
}

.cv-ai-robot-companion[data-arm-pose="REST_POSE"] .cv-ai-robot-hand-group {
  transform: translate(3.36%, 5.28%) rotate(20deg) scale(.7);
}

/* GREETING_POSE: only the screen-left arm moves outward/up to the open-palm
   greeting art's calibrated pose. The opposite hand is a static asset. */
.cv-ai-robot-companion[data-arm-pose="GREETING_POSE"] .cv-ai-robot-arm-group {
  transform: rotate(0deg);
  transition: transform 960ms cubic-bezier(.16, 1, .3, 1);
  transition-delay: 55ms;
  will-change: transform;
}

.cv-ai-robot-companion[data-arm-pose="GREETING_POSE"] .cv-ai-robot-forearm {
  transform: scale(1);
}

.cv-ai-robot-companion[data-arm-pose="GREETING_POSE"] .cv-ai-robot-hand-group {
  transform: translate(0, 0) rotate(0deg) scale(1);
  transition: transform 900ms cubic-bezier(.16, 1, .3, 1);
  animation: cv-ai-robot-v4-wrist 580ms cubic-bezier(.45, 0, .55, 1) 4 980ms;
  animation-fill-mode: none;
  will-change: transform;
}

/* Relaxed, visible finger curve in REST_POSE; wave only during GREETING_POSE. */
.cv-ai-robot-companion .cv-ai-robot-finger-pinky,
.cv-ai-robot-companion .cv-ai-robot-finger-ring,
.cv-ai-robot-companion .cv-ai-robot-finger-middle,
.cv-ai-robot-companion .cv-ai-robot-finger-index,
.cv-ai-robot-companion .cv-ai-robot-finger-thumb {
  transition: transform 420ms ease-out;
  animation: none;
}
.cv-ai-robot-companion .cv-ai-robot-finger-pinky  { transform: rotate(5deg); }
.cv-ai-robot-companion .cv-ai-robot-finger-ring   { transform: rotate(4deg); }
.cv-ai-robot-companion .cv-ai-robot-finger-middle { transform: rotate(3deg); }
.cv-ai-robot-companion .cv-ai-robot-finger-index  { transform: rotate(2deg); }
.cv-ai-robot-companion .cv-ai-robot-finger-thumb  { transform: rotate(-4deg); }

.cv-ai-robot-companion[data-arm-pose="GREETING_POSE"] .cv-ai-robot-finger-pinky {
  transform: rotate(0deg);
  animation: cv-ai-robot-v4-finger 560ms ease-in-out 4 1.02s;
  animation-fill-mode: none;
}
.cv-ai-robot-companion[data-arm-pose="GREETING_POSE"] .cv-ai-robot-finger-ring {
  transform: rotate(0deg);
  animation: cv-ai-robot-v4-finger-reverse 560ms ease-in-out 4 1.08s;
  animation-fill-mode: none;
}
.cv-ai-robot-companion[data-arm-pose="GREETING_POSE"] .cv-ai-robot-finger-middle {
  transform: rotate(0deg);
  animation: cv-ai-robot-v4-finger 560ms ease-in-out 4 1.04s;
  animation-fill-mode: none;
}
.cv-ai-robot-companion[data-arm-pose="GREETING_POSE"] .cv-ai-robot-finger-index {
  transform: rotate(0deg);
  animation: cv-ai-robot-v4-finger-reverse 560ms ease-in-out 4 1.10s;
  animation-fill-mode: none;
}
.cv-ai-robot-companion[data-arm-pose="GREETING_POSE"] .cv-ai-robot-finger-thumb {
  transform: rotate(0deg);
  animation: cv-ai-robot-v4-thumb 560ms ease-in-out 4 1.06s;
  animation-fill-mode: none;
}

/* Keep the widget bottom-right, but lift it 32px so both new hand layers are
   fully inside the browser viewport instead of being hidden below its edge. */
.cv-ai-robot-companion {
  bottom: calc(8px + env(safe-area-inset-bottom, 0px));
}

@media (max-width: 760px) {
  .cv-ai-robot-companion {
    bottom: calc(6px + env(safe-area-inset-bottom, 0px));
  }
}

@media (max-height: 620px) and (min-width: 761px) {
  .cv-ai-robot-companion {
    bottom: calc(6px + env(safe-area-inset-bottom, 0px));
  }
}

/* Reduced-motion users always see the same two-arm REST_POSE. */
@media (prefers-reduced-motion: reduce) {
  .cv-ai-robot-companion .cv-ai-robot-arm-group,
  .cv-ai-robot-companion[data-arm-pose="GREETING_POSE"] .cv-ai-robot-arm-group {
    transform: rotate(-110deg) !important;
    transition: none !important;
    animation: none !important;
    will-change: auto !important;
  }

  .cv-ai-robot-companion .cv-ai-robot-forearm,
  .cv-ai-robot-companion[data-arm-pose="GREETING_POSE"] .cv-ai-robot-forearm {
    transform: scale(.7) !important;
    transition: none !important;
  }

  .cv-ai-robot-companion .cv-ai-robot-hand-group,
  .cv-ai-robot-companion[data-arm-pose="GREETING_POSE"] .cv-ai-robot-hand-group {
    transform: translate(3.36%, 5.28%) rotate(20deg) scale(.7) !important;
    transition: none !important;
    animation: none !important;
    will-change: auto !important;
  }

  .cv-ai-robot-companion .cv-ai-robot-finger-pinky  { transform: rotate(5deg) !important; animation: none !important; }
  .cv-ai-robot-companion .cv-ai-robot-finger-ring   { transform: rotate(4deg) !important; animation: none !important; }
  .cv-ai-robot-companion .cv-ai-robot-finger-middle { transform: rotate(3deg) !important; animation: none !important; }
  .cv-ai-robot-companion .cv-ai-robot-finger-index  { transform: rotate(2deg) !important; animation: none !important; }
  .cv-ai-robot-companion .cv-ai-robot-finger-thumb  { transform: rotate(-4deg) !important; animation: none !important; }
}
'@

# Keep source line endings consistent.
$NewCss = $NewCss -replace "`r`n|`n", "`r`n"
$CssPrefix = $CssText.Substring(0, $CssText.IndexOf($V6Marker, [System.StringComparison]::Ordinal))
$CssUpdated = $CssPrefix + $NewCss

# Decode the original-artwork mirrored hand layer. This is a transparent 590x580 overlay.
$RightHandBase64 = @'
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
vH7fIEvDh50=
'@
$RightHandBytes = [System.Convert]::FromBase64String(($RightHandBase64 -replace '\s', ''))
if ($RightHandBytes.Length -lt 1000) {
    throw 'Generated screen-right hand asset failed its size check. No files were changed.'
}

# Validate the prepared patch completely before making a backup or writing anything.
if ((Get-ExactCount $RobotUpdated 'data-arm-pose={phase === "greeting" ? "GREETING_POSE" : "REST_POSE"}') -ne 1) {
    throw 'Could not verify the explicit REST_POSE/GREETING_POSE source state. No files were changed.'
}
if ((Get-ExactCount $RobotUpdated 'src="/codevisual-tutor-right-hand-rest.webp"') -ne 1) {
    throw 'Could not verify the static screen-right hand layer. No files were changed.'
}
if ((Get-ExactCount $TutorUpdated 'scheduleNextGreeting(7_050);') -ne 1 -or
    (Get-ExactCount $TutorUpdated 'scheduleNextGreeting(greetingHasRunRef.current ? 12_000 : 1_150);') -ne 1) {
    throw 'Could not verify the 12-second greeting start-to-start schedule and safe resume delay. No files were changed.'
}
if ($CssUpdated -notmatch 'data-arm-pose="REST_POSE"' -or $CssUpdated -notmatch 'data-arm-pose="GREETING_POSE"') {
    throw 'Could not verify both CSS arm states. No files were changed.'
}
if ($CssUpdated -notmatch 'rotate\(-110deg\)' -or $CssUpdated -notmatch 'rotate\(0deg\)') {
    throw 'Could not verify the calibrated down and greeting arm rotations. No files were changed.'
}

$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$BackupRoot = Join-Path $ProjectRoot 'CODEVISUAL-Backups'
$BackupDir = Join-Path $BackupRoot "Robot-Two-Arm-Rig-V7-$Stamp"
New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
Copy-Item -LiteralPath $RobotFile -Destination (Join-Path $BackupDir 'RobotCompanion.tsx')
Copy-Item -LiteralPath $CssFile -Destination (Join-Path $BackupDir 'App.css')
Copy-Item -LiteralPath $TutorFile -Destination (Join-Path $BackupDir 'GlobalAITutor.tsx')

$Utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$AssetWritten = $false
try {
    [System.IO.File]::WriteAllBytes($RightHandFile, $RightHandBytes)
    $AssetWritten = $true
    [System.IO.File]::WriteAllText($RobotFile, $RobotUpdated, $Utf8NoBom)
    [System.IO.File]::WriteAllText($CssFile, $CssUpdated, $Utf8NoBom)
    [System.IO.File]::WriteAllText($TutorFile, $TutorUpdated, $Utf8NoBom)

    $RobotCheck = [System.IO.File]::ReadAllText($RobotFile)
    $CssCheck = [System.IO.File]::ReadAllText($CssFile)
    $TutorCheck = [System.IO.File]::ReadAllText($TutorFile)
    if ((Get-ExactCount $RobotCheck 'data-arm-pose=') -ne 1 -or
        (Get-ExactCount $RobotCheck 'src="/codevisual-tutor-right-hand-rest.webp"') -ne 1 -or
        (Get-ExactCount $CssCheck 'CODEVISUAL AI ROBOT TWO-ARM RIG V7') -ne 1 -or
        (Get-ExactCount $CssCheck 'data-arm-pose="REST_POSE"') -lt 2 -or
        (Get-ExactCount $CssCheck 'data-arm-pose="GREETING_POSE"') -lt 2 -or
        (Get-ExactCount $TutorCheck 'scheduleNextGreeting(7_050);') -ne 1 -or
        (Get-ExactCount $TutorCheck 'scheduleNextGreeting(greetingHasRunRef.current ? 12_000 : 1_150);') -ne 1) {
        throw 'Post-write verification failed.'
    }
} catch {
    Copy-Item -LiteralPath (Join-Path $BackupDir 'RobotCompanion.tsx') -Destination $RobotFile -Force
    Copy-Item -LiteralPath (Join-Path $BackupDir 'App.css') -Destination $CssFile -Force
    Copy-Item -LiteralPath (Join-Path $BackupDir 'GlobalAITutor.tsx') -Destination $TutorFile -Force
    if ($AssetWritten -and (Test-Path -LiteralPath $RightHandFile)) {
        Remove-Item -LiteralPath $RightHandFile -Force
    }
    throw "Installation failed and the original source files were restored. Backup: $BackupDir. Details: $($_.Exception.Message)"
}

Write-Host "`n===== CODEVISUAL ROBOT TWO-ARM RIG V7 INSTALLED =====" -ForegroundColor Green
Write-Host 'REST_POSE: both arms down; screen-right hand remains static.' -ForegroundColor Green
Write-Host 'GREETING_POSE: only the screen-left arm rises and waves.' -ForegroundColor Green
Write-Host 'The arm returns to the same calibrated REST_POSE after each greeting.' -ForegroundColor Green
Write-Host 'Greeting starts repeat every 12 seconds; the speech bubble sequence is preserved.' -ForegroundColor Green
Write-Host 'Robot remains bottom-right; lifted slightly so both hands are visible.' -ForegroundColor Green
Write-Host "Backup: $BackupDir" -ForegroundColor Cyan
Write-Host 'No commit, push, deployment, or unrelated module changes were performed.' -ForegroundColor Yellow

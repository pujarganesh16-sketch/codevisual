# One-time, CSS-only pose correction for the already-installed V7.1 robot.
# This is not a website rebuild or a second robot installation.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$ProjectRoot = 'C:\Users\pujar\codevisual'
if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) {
    throw "CODEVISUAL project folder not found: $ProjectRoot"
}
Set-Location -LiteralPath $ProjectRoot

$CssFile = Join-Path $ProjectRoot 'src\App.css'
$RobotFile = Join-Path $ProjectRoot 'src\RobotCompanion.tsx'
$TutorFile = Join-Path $ProjectRoot 'src\GlobalAITutor.tsx'
$RightHandFile = Join-Path $ProjectRoot 'public\codevisual-tutor-right-hand-rest.webp'
foreach ($File in @($CssFile, $RobotFile, $TutorFile, $RightHandFile)) {
    if (-not (Test-Path -LiteralPath $File -PathType Leaf)) {
        throw "Required V7.1 file is missing: $File. No files were changed."
    }
}

function Get-Count([string]$Text, [string]$Needle) {
    return [regex]::Matches($Text, [regex]::Escape($Needle)).Count
}

$CssText = [System.IO.File]::ReadAllText($CssFile)
$RobotText = [System.IO.File]::ReadAllText($RobotFile)
$TutorText = [System.IO.File]::ReadAllText($TutorFile)
$Marker = '/* CODEVISUAL AI ROBOT TWO-ARM RIG V7'
if ((Get-Count $CssText $Marker) -ne 1) {
    throw 'Expected exactly one installed V7 two-arm CSS block. No files were changed.'
}
if ((Get-Count $RobotText 'data-arm-pose={phase === "greeting" ? "GREETING_POSE" : "REST_POSE"}') -ne 1) {
    throw 'The explicit REST_POSE/GREETING_POSE state is missing or duplicated. No files were changed.'
}
if ((Get-Count $RobotText 'src="/codevisual-tutor-right-hand-rest.webp"') -ne 1) {
    throw 'The static screen-right hand layer is missing or duplicated. No files were changed.'
}
if ((Get-Count $TutorText 'scheduleNextGreeting(7_050);') -ne 1) {
    throw 'The existing V7.1 12-second greeting scheduler was not found; refusing to touch a different lifecycle.'
}

$Start = $CssText.IndexOf($Marker, [System.StringComparison]::Ordinal)
$Prefix = $CssText.Substring(0, $Start)
$V7Block = $CssText.Substring($Start)
$Expected = @(
    @{ Old = 'transform: rotate(-110deg)'; New = 'transform: rotate(-145deg)'; Count = 3 },
    @{ Old = 'transform: scale(.7)'; New = 'transform: scale(.65)'; Count = 3 },
    @{ Old = 'translate(3.36%, 5.28%) rotate(20deg) scale(.7)'; New = 'translate(3.92%, 6.16%) rotate(-10deg) scale(.6)'; Count = 3 }
)
foreach ($Patch in $Expected) {
    $Actual = Get-Count $V7Block $Patch.Old
    if ($Actual -ne $Patch.Count) {
        throw "V7.1 calibration anchor mismatch for '$($Patch.Old)': expected $($Patch.Count), found $Actual. No files were changed."
    }
}

$V72Block = $V7Block
foreach ($Patch in $Expected) {
    $V72Block = $V72Block.Replace($Patch.Old, $Patch.New)
}
$V72Block = $V72Block.Replace(
    'CODEVISUAL AI ROBOT TWO-ARM RIG V7',
    'CODEVISUAL AI ROBOT TWO-ARM RIG V7.2 - FINAL DOWNWARD REST CALIBRATION'
)
$CssUpdated = $Prefix + $V72Block

# Static preflight: the new resting state and the original greeting state must coexist.
if ((Get-Count $V72Block 'transform: rotate(-145deg)') -ne 3 -or
    (Get-Count $V72Block 'transform: scale(.65)') -ne 3 -or
    (Get-Count $V72Block 'translate(3.92%, 6.16%) rotate(-10deg) scale(.6)') -ne 3 -or
    $V72Block -notmatch 'data-arm-pose="GREETING_POSE"[\s\S]*?transform: rotate\(0deg\)' -or
    $V72Block -notmatch 'data-arm-pose="GREETING_POSE"[\s\S]*?transform: scale\(1\)' -or
    $V72Block -notmatch 'cv-ai-robot-v4-wrist 580ms') {
    throw 'Final rest/greeting state verification failed. No files were changed.'
}

$BackupRoot = Join-Path $ProjectRoot 'CODEVISUAL-Backups'
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$BackupDir = Join-Path $BackupRoot "Robot-Rest-Pose-Final-Fix-$Stamp"
New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
Copy-Item -LiteralPath $CssFile -Destination (Join-Path $BackupDir 'App.css.before') -Force
Copy-Item -LiteralPath $RobotFile -Destination (Join-Path $BackupDir 'RobotCompanion.tsx.reference') -Force
Copy-Item -LiteralPath $TutorFile -Destination (Join-Path $BackupDir 'GlobalAITutor.tsx.reference') -Force
Copy-Item -LiteralPath $RightHandFile -Destination (Join-Path $BackupDir 'codevisual-tutor-right-hand-rest.webp.reference') -Force

$Bytes = [System.IO.File]::ReadAllBytes($CssFile)
$HasBom = ($Bytes.Length -ge 3 -and $Bytes[0] -eq 0xEF -and $Bytes[1] -eq 0xBB -and $Bytes[2] -eq 0xBF)
$Encoding = [System.Text.UTF8Encoding]::new($HasBom)
$TempFile = "$CssFile.v72.tmp"
try {
    [System.IO.File]::WriteAllText($TempFile, $CssUpdated, $Encoding)
    Move-Item -LiteralPath $TempFile -Destination $CssFile -Force

    $Check = [System.IO.File]::ReadAllText($CssFile)
    $CheckStart = $Check.IndexOf('/* CODEVISUAL AI ROBOT TWO-ARM RIG V7.2 - FINAL DOWNWARD REST CALIBRATION', [System.StringComparison]::Ordinal)
    if ($CheckStart -lt 0) { throw 'V7.2 marker missing after write.' }
    $CheckBlock = $Check.Substring($CheckStart)
    if ($CheckBlock -notmatch 'rotate\(-145deg\)' -or
        $CheckBlock -notmatch 'scale\(\.65\)' -or
        $CheckBlock -notmatch 'translate\(3\.92%, 6\.16%\) rotate\(-10deg\) scale\(\.6\)' -or
        $CheckBlock -notmatch 'data-arm-pose="GREETING_POSE"[\s\S]*?transform: rotate\(0deg\)' -or
        $CheckBlock -match 'rotate\(-110deg\)|scale\(\.7\)') {
        throw 'Post-write verification failed.'
    }
}
catch {
    if (Test-Path -LiteralPath $TempFile) { Remove-Item -LiteralPath $TempFile -Force }
    Copy-Item -LiteralPath (Join-Path $BackupDir 'App.css.before') -Destination $CssFile -Force
    throw "Patch failed and App.css was restored from backup. Details: $($_.Exception.Message)"
}

Write-Host "`n===== CODEVISUAL ROBOT EXACT TWO-POSE CORRECTION APPLIED =====" -ForegroundColor Green
Write-Host 'REST_POSE: both arms hang beside the torso; screen-left wrist and fingers point down near the hip.' -ForegroundColor Green
Write-Host 'REST_POSE: screen-right static hand remains down beside the torso.' -ForegroundColor Green
Write-Host 'GREETING_POSE: only the screen-left arm rises beside the head; screen-right arm stays still.' -ForegroundColor Green
Write-Host 'RETURN: CSS transitions restore the exact same calibrated REST_POSE values.' -ForegroundColor Green
Write-Host 'The existing greeting messages, 12-second scheduler, chat pause, and visibility handling were not modified.' -ForegroundColor Green
Write-Host "Backup: $BackupDir" -ForegroundColor Cyan
Write-Host 'Only src/App.css was changed; the existing two-state RobotCompanion markup and greeting lifecycle were preserved. No commit, push, deployment, or other module changes were performed.' -ForegroundColor Gray

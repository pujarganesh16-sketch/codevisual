[CmdletBinding()]
param(
    [string]$ProjectRoot = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $ProjectRoot -ErrorAction Stop).Path
$globalPath = Join-Path $root 'src\GlobalAITutor.tsx'
$tutorPath = Join-Path $root 'src\AITutor.tsx'

foreach ($path in @($globalPath, $tutorPath)) {
    if (-not (Test-Path -LiteralPath $path)) {
        throw "Required file not found: $path. No files were changed."
    }
}

$globalSource = [System.IO.File]::ReadAllText($globalPath)
$tutorSource = [System.IO.File]::ReadAllText($tutorPath)
$middleDot = [string][char]0x00B7

$globalOld = '        : "Local CodeBot fallback active ' + $middleDot + ' no prompt was sent to a cloud AI service");'
$globalNew = '        : `Local CodeBot fallback active ' + $middleDot + ' ${result.fallbackReason ?? "on-device model unavailable"}`);'
$tutorOld = '        : "Local CodeBot fallback active ' + $middleDot + ' your question stayed in this browser");'
$tutorNew = '        : `Local CodeBot fallback active ' + $middleDot + ' ${result.fallbackReason ?? "on-device model unavailable"}`);'

if (-not $globalSource.Contains($globalOld)) {
    throw 'GlobalAITutor.tsx does not contain the expected fallback status line. No files were changed.'
}
if (-not $tutorSource.Contains($tutorOld)) {
    throw 'AITutor.tsx does not contain the expected fallback status line. No files were changed.'
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupRoot = Join-Path $root "CODEVISUAL-Backups\Hybrid-AI-Fallback-Diagnostic-$stamp"
New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
Copy-Item -LiteralPath $globalPath -Destination (Join-Path $backupRoot 'GlobalAITutor.tsx')
Copy-Item -LiteralPath $tutorPath -Destination (Join-Path $backupRoot 'AITutor.tsx')

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$globalSource = $globalSource.Replace($globalOld, $globalNew)
$tutorSource = $tutorSource.Replace($tutorOld, $tutorNew)

try {
    [System.IO.File]::WriteAllText($globalPath, $globalSource, $utf8NoBom)
    [System.IO.File]::WriteAllText($tutorPath, $tutorSource, $utf8NoBom)

    Write-Host "`nUpdated both Tutor status lines to show the browser-model fallback reason." -ForegroundColor Green
    Write-Host "Backup: $backupRoot" -ForegroundColor Cyan

    Write-Host "`n===== ESLINT =====" -ForegroundColor Cyan
    & npm.cmd run lint
    if ($LASTEXITCODE -ne 0) { throw "ESLint failed with exit code $LASTEXITCODE." }

    Write-Host "`n===== PRODUCTION BUILD =====" -ForegroundColor Cyan
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "Production build failed with exit code $LASTEXITCODE." }

    Write-Host "`nSUCCESS: Diagnostic status patch validated." -ForegroundColor Green
    Write-Host 'Ask one AI Tutor question. The status line will now show why the browser model switched to CodeBot.' -ForegroundColor Green
}
catch {
    Write-Host "`nVALIDATION FAILED - RESTORING ORIGINAL FILES" -ForegroundColor Red
    Copy-Item -LiteralPath (Join-Path $backupRoot 'GlobalAITutor.tsx') -Destination $globalPath -Force
    Copy-Item -LiteralPath (Join-Path $backupRoot 'AITutor.tsx') -Destination $tutorPath -Force
    throw
}

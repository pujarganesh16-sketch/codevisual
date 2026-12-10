$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$workerTarget = Join-Path $projectRoot "src\python.worker.ts"
$appTarget = Join-Path $projectRoot "src\App.tsx"
$workerPatch = Join-Path $projectRoot "Stage6Patch\src\python.worker.ts"
$appPatch = Join-Path $projectRoot "Stage6Patch\src\App.tsx"

$expectedWorkerHash = "e1f69b37f707808dc2d0dc2247fae7626daa6f745f5b9c49c91cf8e291df2491"
$expectedAppHash = "1e74ba4af7cfb1afd28c4bdb12863a5b0b8ae5d860fe03a326c677c7d7eb2521"

foreach ($file in @($workerTarget, $appTarget, $workerPatch, $appPatch)) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) {
        throw "Required Stage 6 file not found: $file"
    }
}

$currentWorkerHash = (Get-FileHash -LiteralPath $workerTarget -Algorithm SHA256).Hash.ToLowerInvariant()
$currentAppHash = (Get-FileHash -LiteralPath $appTarget -Algorithm SHA256).Hash.ToLowerInvariant()

if ($currentWorkerHash -ne $expectedWorkerHash) {
    throw "src\python.worker.ts does not match the inspected source bundle. No project files were changed. Send me the current file before applying this patch."
}

if ($currentAppHash -ne $expectedAppHash) {
    throw "src\App.tsx does not match the inspected source bundle. No project files were changed. Send me the current file before applying this patch."
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$workerBackup = "$workerTarget.before-stage6-$timestamp"
$appBackup = "$appTarget.before-stage6-$timestamp"

Copy-Item -LiteralPath $workerTarget -Destination $workerBackup
Copy-Item -LiteralPath $appTarget -Destination $appBackup

try {
    Copy-Item -LiteralPath $workerPatch -Destination $workerTarget -Force
    Copy-Item -LiteralPath $appPatch -Destination $appTarget -Force

    if (!(Select-String -LiteralPath $workerTarget -SimpleMatch "CODEVISUAL STAGE 6: RELIABLE INDEXEDDB PYTHON WORKSPACE" -Quiet)) {
        throw "Stage 6 worker marker verification failed."
    }

    if (!(Select-String -LiteralPath $appTarget -SimpleMatch "workspace-warning" -Quiet)) {
        throw "Stage 6 application warning-handler verification failed."
    }
}
catch {
    Copy-Item -LiteralPath $workerBackup -Destination $workerTarget -Force
    Copy-Item -LiteralPath $appBackup -Destination $appTarget -Force
    throw "Stage 6 installation failed. Original files were restored from backup. Details: $($_.Exception.Message)"
}

Write-Host "`nSTAGE 6 SOURCE PATCH INSTALLED" -ForegroundColor Green
Write-Host "Worker backup: $workerBackup"
Write-Host "App backup:    $appBackup"

Push-Location $projectRoot
try {
    Write-Host "`n[1/3] Running ESLint..." -ForegroundColor Cyan
    npm run lint
    if ($LASTEXITCODE -ne 0) {
        throw "ESLint failed. Keep the backups and send me the complete output."
    }

    Write-Host "`n[2/3] Running TypeScript and production build..." -ForegroundColor Cyan
    npm run build
    if ($LASTEXITCODE -ne 0) {
        throw "Production build failed. Keep the backups and send me the complete output."
    }

    Write-Host "`n[3/3] Checking Git diff..." -ForegroundColor Cyan
    git diff --check
    if ($LASTEXITCODE -ne 0) {
        throw "Git diff check failed. Keep the backups and send me the complete output."
    }
}
finally {
    Pop-Location
}

Write-Host "`n==============================================" -ForegroundColor Green
Write-Host "STAGE 6 PATCH INSTALLED AND STATIC CHECKS PASSED" -ForegroundColor Green
Write-Host "==============================================" -ForegroundColor Green
Write-Host "No commit or deployment was performed."

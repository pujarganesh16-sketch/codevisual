[CmdletBinding()]
param([string]$ProjectRoot = 'C:\Users\pujar\codevisual')
$ErrorActionPreference = 'Stop'

function Get-DirectoryBytes([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path -PathType Container)) { return [int64]0 }
    $total = [int64]0
    Get-ChildItem -LiteralPath $Path -File -Recurse -Force -ErrorAction SilentlyContinue | ForEach-Object { $total += [int64]$_.Length }
    return $total
}
function Format-Bytes([int64]$Bytes) {
    if ($Bytes -ge 1GB) { return ('{0:N2} GB' -f ($Bytes / 1GB)) }
    if ($Bytes -ge 1MB) { return ('{0:N2} MB' -f ($Bytes / 1MB)) }
    if ($Bytes -ge 1KB) { return ('{0:N2} KB' -f ($Bytes / 1KB)) }
    return ('{0} bytes' -f $Bytes)
}
function Remove-Target([string]$Path, [string]$Label) {
    if (Test-Path -LiteralPath $Path) {
        $size = [int64]0
        if (Test-Path -LiteralPath $Path -PathType Container) { $size = Get-DirectoryBytes $Path }
        elseif (Test-Path -LiteralPath $Path -PathType Leaf) { $size = (Get-Item -LiteralPath $Path -Force).Length }
        Remove-Item -LiteralPath $Path -Recurse -Force
        $script:RemovedBytes += $size
        Write-Host ("Removed {0}: {1} ({2})" -f $Label, $Path, (Format-Bytes $size)) -ForegroundColor Green
    }
}

if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) { throw "Project folder not found: $ProjectRoot" }
Set-Location -LiteralPath $ProjectRoot
$packagePath = Join-Path $ProjectRoot 'package.json'
if (-not (Test-Path -LiteralPath $packagePath)) { throw 'package.json not found.' }
$package = Get-Content -LiteralPath $packagePath -Raw | ConvertFrom-Json
if ($package.name -ne 'codevisual') { throw 'Selected folder is not the expected CODEVISUAL project.' }

$ollamaData = Join-Path $env:USERPROFILE '.ollama'
$qwenHub = Join-Path $env:USERPROFILE '.cache\huggingface\hub'
$localOllamaApp = Join-Path $env:LOCALAPPDATA 'Programs\Ollama'
$backupRoot = Join-Path $ProjectRoot 'CODEVISUAL-Backups'
$downloads = Join-Path $env:USERPROFILE 'Downloads'

$oldBackups = @()
if (Test-Path -LiteralPath $backupRoot) {
    $oldBackups = @(Get-ChildItem -LiteralPath $backupRoot -Directory -Force | Where-Object {
        $_.Name -match '(?i)^(Hybrid-AI-|Ollama-|AI-Tutor-Upgrade-|Owned-AI-Migration-)'
    })
}
$oldDownloads = @()
if (Test-Path -LiteralPath $downloads) {
    $oldDownloads = @(Get-ChildItem -LiteralPath $downloads -File -Force | Where-Object {
        $_.Name -match '(?i)^CODEVISUAL-(Hybrid-AI|Ollama|AI-Tutor-Upgrade|AI-Generation-Quality-Fix)'
    })
}
$oldTemp = @()
if (Test-Path -LiteralPath $env:TEMP) {
    $oldTemp = @(Get-ChildItem -LiteralPath $env:TEMP -Directory -Force | Where-Object {
        $_.Name -match '(?i)^CODEVISUAL-(Hybrid-AI|Ollama|AI-Tutor-Upgrade)'
    })
}
$qwenFolders = @()
if (Test-Path -LiteralPath $qwenHub) {
    $qwenFolders = @(Get-ChildItem -LiteralPath $qwenHub -Directory -Force | Where-Object {
        $_.Name -match '(?i)qwen|onnx-community'
    })
}

Write-Host "`n===== CODEVISUAL OLD AI DATA CLEANUP =====" -ForegroundColor Cyan
Write-Host "Project: $ProjectRoot"
Write-Host 'This operation does not change CODEVISUAL source code or the owned tutor.'
Write-Host 'It targets Ollama, its local models, Qwen caches, old AI experiment backups, and old installer downloads.'
Write-Host "`n===== PREVIEW =====" -ForegroundColor Yellow
if (Test-Path -LiteralPath $ollamaData) { Write-Host ("Ollama model store: {0} ({1})" -f $ollamaData, (Format-Bytes (Get-DirectoryBytes $ollamaData))) } else { Write-Host 'Ollama model store: not found' }
if (Test-Path -LiteralPath $localOllamaApp) { Write-Host ("Ollama application folder: {0} ({1})" -f $localOllamaApp, (Format-Bytes (Get-DirectoryBytes $localOllamaApp))) }
foreach ($item in $qwenFolders) { Write-Host ("Qwen/Hugging Face cache: {0} ({1})" -f $item.FullName, (Format-Bytes (Get-DirectoryBytes $item.FullName))) }
foreach ($item in $oldBackups) { Write-Host ("Old backup: {0} ({1})" -f $item.Name, (Format-Bytes (Get-DirectoryBytes $item.FullName))) }
foreach ($item in $oldDownloads) { Write-Host ("Old installer/archive: {0} ({1})" -f $item.Name, (Format-Bytes $item.Length)) }
foreach ($item in $oldTemp) { Write-Host ("Old temporary folder: {0} ({1})" -f $item.Name, (Format-Bytes (Get-DirectoryBytes $item.FullName))) }

$customModels = [Environment]::GetEnvironmentVariable('OLLAMA_MODELS', 'User')
if (-not [string]::IsNullOrWhiteSpace($customModels)) { Write-Warning "A custom OLLAMA_MODELS path is set. It will not be deleted automatically: $customModels" }
Write-Host 'Preserved: CODEVISUAL Owned AI files, current Owned-AI-Model-Training and Owned-AI-Milestone3 backups, Python runtime, workspaces, and learner data.'
$answer = Read-Host "Type DELETE OLLAMA QWEN LEGACY DATA to proceed"
if ($answer -cne 'DELETE OLLAMA QWEN LEGACY DATA') { Write-Host 'Cancelled; nothing deleted.' -ForegroundColor Yellow; exit 0 }

$script:RemovedBytes = [int64]0
Write-Host "`n===== STOP OLLAMA PROCESSES AND SERVICE =====" -ForegroundColor Cyan
Get-Service -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '(?i)ollama' -or $_.DisplayName -match '(?i)ollama' } | ForEach-Object {
    if ($_.Status -ne 'Stopped') { try { Stop-Service -Name $_.Name -Force -ErrorAction Stop } catch { Write-Warning "Could not stop service $($_.Name): $($_.Exception.Message)" } }
}
Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match '(?i)^ollama( app)?$' } | ForEach-Object {
    try { Stop-Process -Id $_.Id -Force -ErrorAction Stop } catch { Write-Warning "Could not stop process ID $($_.Id)." }
}

Write-Host "`n===== UNINSTALL OLLAMA APPLICATION =====" -ForegroundColor Cyan
$winget = Get-Command winget.exe -ErrorAction SilentlyContinue
if ($winget) {
    & $winget.Source uninstall --id Ollama.Ollama --exact --silent --disable-interactivity --accept-source-agreements 2>&1 | ForEach-Object { Write-Host $_ }
    if ($LASTEXITCODE -ne 0) { Write-Warning 'winget did not uninstall Ollama. Data cleanup will continue; if the app remains, uninstall it through Windows Settings > Apps.' }
} else {
    Write-Warning 'winget is unavailable. The model store will be removed; uninstall the Ollama application through Windows Settings > Apps > Installed apps if it remains.'
}

Write-Host "`n===== REMOVE MODEL WEIGHTS AND APP CACHE =====" -ForegroundColor Cyan
Remove-Target $ollamaData 'Ollama data and all locally stored Ollama models'
foreach ($item in $qwenFolders) { Remove-Target $item.FullName 'Qwen model cache' }
if (Test-Path -LiteralPath $localOllamaApp -PathType Container) {
    $running = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match '(?i)^ollama( app)?$' }
    if (-not $running) { Remove-Target $localOllamaApp 'Ollama per-user application files' }
    else { Write-Warning 'Ollama is still running; its application folder was preserved.' }
}

Write-Host "`n===== REMOVE OLD AI BACKUPS, INSTALLERS, AND TEMP FILES =====" -ForegroundColor Cyan
foreach ($item in $oldBackups) { Remove-Target $item.FullName 'obsolete AI experiment backup' }
foreach ($item in $oldDownloads) { Remove-Target $item.FullName 'obsolete AI installer/archive' }
foreach ($item in $oldTemp) { Remove-Target $item.FullName 'obsolete AI temporary folder' }

Write-Host "`n===== REMOVE OBSOLETE PROVIDER SETTINGS =====" -ForegroundColor Cyan
$userVariables = [Environment]::GetEnvironmentVariables('User')
foreach ($key in @($userVariables.Keys)) {
    if ([string]$key -match '(?i)^OLLAMA_') {
        [Environment]::SetEnvironmentVariable([string]$key, $null, 'User')
        Write-Host "Removed user variable name: $key"
    }
}
foreach ($envName in @('.env.local', '.env.example')) {
    $envPath = Join-Path $ProjectRoot $envName
    if (Test-Path -LiteralPath $envPath -PathType Leaf) {
        $original = [IO.File]::ReadAllText($envPath)
        if ($envName -eq '.env.local') {
            $pattern = '(?im)^\s*(?:AI_TUTOR_PROVIDER|AI_TUTOR_RATE_LIMIT_PER_MINUTE|OLLAMA_[A-Z0-9_]+|OPENAI_[A-Z0-9_]+|UPSTASH_REDIS_[A-Z0-9_]+)\s*=.*(?:\r?\n|$)'
        } else {
            $pattern = '(?im)^.*(?:AI_TUTOR_PROVIDER|AI_TUTOR_RATE_LIMIT_PER_MINUTE|OLLAMA_[A-Z0-9_]+|OPENAI_[A-Z0-9_]+|UPSTASH_REDIS_[A-Z0-9_]+|Ollama|OpenAI|Upstash Redis).*(?:\r?\n|$)'
        }
        $clean = [regex]::Replace($original, $pattern, '')
        if ($clean -ne $original) {
            [IO.File]::WriteAllText($envPath, $clean, (New-Object System.Text.UTF8Encoding($false)))
            Write-Host "Cleaned obsolete provider settings from $envName; values were not displayed."
        }
    }
}

Write-Host "`n===== VERIFY LEGACY SOURCE AND WEBSITE ASSETS =====" -ForegroundColor Cyan
foreach ($relative in @('src\browserTutor.ts', 'src\browserTutor.worker.ts', 'src\browserTutorPrompt.ts', 'src\aiTutorApi.ts', 'api\tutor.ts')) {
    if (Test-Path -LiteralPath (Join-Path $ProjectRoot $relative)) { Write-Warning "Legacy file still exists: $relative" }
    else { Write-Host "Clean: $relative" }
}
$modelFiles = @()
foreach ($root in @((Join-Path $ProjectRoot 'public'), (Join-Path $ProjectRoot 'src'), (Join-Path $ProjectRoot 'dist'))) {
    if (Test-Path -LiteralPath $root) {
        $modelFiles += @(Get-ChildItem -LiteralPath $root -File -Recurse -Force -ErrorAction SilentlyContinue | Where-Object {
            $_.Name -match '(?i)qwen|onnx|safetensors|\.gguf$'
        })
    }
}
if ($modelFiles.Count -eq 0) { Write-Host 'No Qwen/ONNX/Safetensors/GGUF model files found in website assets.' -ForegroundColor Green }
else { Write-Warning 'Potential model assets remain; not deleting automatically:'; $modelFiles | ForEach-Object { Write-Host $_.FullName } }

Write-Host ("`nCLEANUP COMPLETE. Approximate deleted local data: {0}" -f (Format-Bytes $script:RemovedBytes)) -ForegroundColor Green
Write-Host 'The owned tutor, its training data, the current intent model, Python runtime, workspaces, and learner data were preserved.' -ForegroundColor Green

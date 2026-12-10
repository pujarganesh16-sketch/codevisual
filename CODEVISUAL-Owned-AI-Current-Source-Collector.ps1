$ErrorActionPreference = 'Stop'
$ProjectRoot = 'C:\Users\pujar\codevisual'

if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) {
    throw "CODEVISUAL project folder was not found: $ProjectRoot"
}
Set-Location -LiteralPath $ProjectRoot
if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot 'package.json') -PathType Leaf)) {
    throw 'package.json was not found. Run this collector only for the CODEVISUAL project.'
}

$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$Stage = Join-Path $env:TEMP "CODEVISUAL-Owned-AI-Audit-$Stamp"
$DownloadFolder = Join-Path $env:USERPROFILE 'Downloads'
$Zip = Join-Path $DownloadFolder "CODEVISUAL-Owned-AI-Current-Source-$Stamp.zip"
New-Item -ItemType Directory -Path $Stage -Force | Out-Null
New-Item -ItemType Directory -Path $DownloadFolder -Force | Out-Null

$AllowedExtensions = @('.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.css', '.scss', '.json', '.html', '.md', '.ps1', '.yaml', '.yml')
$Files = New-Object System.Collections.Generic.List[string]

# Collect current application, API, and test source. Dependency/build/backup folders are excluded.
foreach ($Folder in @('src', 'api', 'scripts')) {
    $FolderPath = Join-Path $ProjectRoot $Folder
    if (Test-Path -LiteralPath $FolderPath -PathType Container) {
        Get-ChildItem -LiteralPath $FolderPath -Recurse -File -Force | ForEach-Object {
            $RelativePath = $_.FullName.Substring($ProjectRoot.Length).TrimStart('\', '/')
            if ($AllowedExtensions -contains $_.Extension.ToLowerInvariant() -and
                $RelativePath -notmatch '(^|[\\/])(node_modules|dist|coverage|CODEVISUAL-Backups|\.git)([\\/]|$)') {
                $Files.Add($_.FullName)
            }
        }
    }
}

# Include the manifests and non-secret project configuration needed to safely remove providers.
$RootFiles = @(
    'package.json', 'package-lock.json', 'npm-shrinkwrap.json',
    'pnpm-lock.yaml', 'yarn.lock', 'vite.config.ts', 'vite.config.js',
    'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json', 'tsconfig.api.json',
    'eslint.config.js', 'eslint.config.mjs', 'index.html', 'vercel.json',
    '.gitignore', '.env.example', 'AI-TUTOR-SETUP.md', 'BROWSER-AI-MODEL-REVIEW.md'
)
foreach ($Name in $RootFiles) {
    $Path = Join-Path $ProjectRoot $Name
    if (Test-Path -LiteralPath $Path -PathType Leaf) { $Files.Add($Path) }
}

$Files = @($Files | Sort-Object -Unique)
$Required = @(
    'src\AITutor.tsx',
    'src\GlobalAITutor.tsx',
    'src\AITutorLogic.ts',
    'src\aiTutorApi.ts',
    'package.json'
)
foreach ($Relative in $Required) {
    if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot $Relative) -PathType Leaf)) {
        throw "Required current source file is missing: $Relative. No project files were changed."
    }
}
if ($Files.Count -lt 10) {
    throw "Only $($Files.Count) source/config files were collected. Refusing to create an incomplete archive."
}

foreach ($Source in $Files) {
    $Relative = $Source.Substring($ProjectRoot.Length).TrimStart('\', '/')
    # Never include real environment files, secrets, local model weights, or dependency/build folders.
    if ($Relative -match '(^|[\\/])\.env($|\.)' -and $Relative -notmatch '(^|[\\/])\.env\.example$') {
        continue
    }
    $Destination = Join-Path $Stage $Relative
    $DestinationDirectory = Split-Path -Parent $Destination
    New-Item -ItemType Directory -Path $DestinationDirectory -Force | Out-Null
    Copy-Item -LiteralPath $Source -Destination $Destination -Force
}

if (Test-Path -LiteralPath $Zip) { Remove-Item -LiteralPath $Zip -Force }
Compress-Archive -Path (Join-Path $Stage '*') -DestinationPath $Zip -CompressionLevel Optimal -Force
if (-not (Test-Path -LiteralPath $Zip -PathType Leaf)) { throw 'ZIP creation failed.' }

Add-Type -AssemblyName System.IO.Compression.FileSystem
$Archive = [System.IO.Compression.ZipFile]::OpenRead($Zip)
try {
    $Entries = @($Archive.Entries | ForEach-Object { $_.FullName })
    if ($Entries.Count -lt 10) { throw 'Archive verification failed: too few entries.' }
    if ($Entries | Where-Object { $_ -match '(^|[\\/])\.env\.local$|(^|[\\/])\.env$|(^|[\\/])node_modules([\\/]|$)|(^|[\\/])dist([\\/]|$)' }) {
        throw 'Archive verification failed: a secret environment file or excluded build/dependency folder was included.'
    }
    $Normalized = $Entries -replace '/', '\\'
    foreach ($Relative in $Required) {
        if ($Normalized -notcontains $Relative) { throw "Archive verification failed: missing $Relative" }
    }
    Write-Host "`n===== CODEVISUAL OWNED-AI SOURCE AUDIT ARCHIVE =====" -ForegroundColor Cyan
    Write-Host "Files collected: $($Entries.Count)" -ForegroundColor Green
    $Entries | Sort-Object | ForEach-Object { Write-Host "  $_" }
    Write-Host "`nVerified archive: $Zip" -ForegroundColor Green
} finally {
    $Archive.Dispose()
}

Write-Host "`nSUCCESS: This collector is read-only. No CODEVISUAL project files were changed." -ForegroundColor Green
explorer.exe /select,"$Zip"

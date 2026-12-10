$ErrorActionPreference = 'Stop'

$ProjectRoot = 'C:\Users\pujar\codevisual'
if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) {
    throw "CODEVISUAL project folder was not found: $ProjectRoot"
}

Set-Location -LiteralPath $ProjectRoot
$PackagePath = Join-Path $ProjectRoot 'package.json'
if (-not (Test-Path -LiteralPath $PackagePath -PathType Leaf)) {
    throw 'package.json was not found. Run this collector from the correct CODEVISUAL project.'
}

$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$Stage = Join-Path $env:TEMP "CODEVISUAL-Hybrid-AI-Source-$Stamp"
$Zip = Join-Path $env:USERPROFILE "Downloads\CODEVISUAL-Hybrid-AI-Source-$Stamp.zip"
New-Item -ItemType Directory -Path $Stage -Force | Out-Null

$Extensions = @('.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.css', '.scss', '.json', '.html')
$Files = New-Object System.Collections.Generic.List[string]

# Collect application source, API handlers, and test scripts only.
foreach ($Folder in @('src', 'api', 'scripts')) {
    $FolderPath = Join-Path $ProjectRoot $Folder
    if (Test-Path -LiteralPath $FolderPath -PathType Container) {
        Get-ChildItem -LiteralPath $FolderPath -Recurse -File | ForEach-Object {
            if ($Extensions -contains $_.Extension.ToLowerInvariant()) {
                if ($_.FullName -notmatch '[\\/]node_modules[\\/]|[\\/]dist[\\/]|[\\/]coverage[\\/]') {
                    $Files.Add($_.FullName)
                }
            }
        }
    }
}

# Include build, TypeScript, Vercel and dependency manifests needed for a safe patch.
$RootFiles = @(
    'package.json', 'package-lock.json', 'npm-shrinkwrap.json',
    'pnpm-lock.yaml', 'yarn.lock', 'vite.config.ts', 'vite.config.js',
    'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json', 'tsconfig.api.json',
    'eslint.config.js', 'eslint.config.mjs', 'index.html', 'vercel.json'
)
foreach ($Name in $RootFiles) {
    $Path = Join-Path $ProjectRoot $Name
    if (Test-Path -LiteralPath $Path -PathType Leaf) { $Files.Add($Path) }
}

$Files = @($Files | Sort-Object -Unique)
if ($Files.Count -lt 5) {
    throw "Only $($Files.Count) source files were found. Refusing to create an incomplete archive."
}

foreach ($Source in $Files) {
    $Relative = $Source.Substring($ProjectRoot.Length).TrimStart('\', '/')
    $Destination = Join-Path $Stage $Relative
    $DestinationDirectory = Split-Path -Parent $Destination
    New-Item -ItemType Directory -Path $DestinationDirectory -Force | Out-Null
    Copy-Item -LiteralPath $Source -Destination $Destination -Force
}

# Deliberately do not collect any .env files, credentials, node_modules, or build output.
if (Test-Path -LiteralPath $Zip) { Remove-Item -LiteralPath $Zip -Force }
Compress-Archive -Path (Join-Path $Stage '*') -DestinationPath $Zip -CompressionLevel Optimal -Force
if (-not (Test-Path -LiteralPath $Zip -PathType Leaf)) { throw 'ZIP creation failed.' }

Add-Type -AssemblyName System.IO.Compression.FileSystem
$Archive = [System.IO.Compression.ZipFile]::OpenRead($Zip)
try {
    $Entries = @($Archive.Entries | ForEach-Object { $_.FullName })
    if ($Entries.Count -lt 5) { throw 'Archive verification failed: too few entries.' }
    if ($Entries | Where-Object { $_ -match '(^|/)\.env(\.|$)|(^|/)node_modules/' }) {
        throw 'Archive verification failed: a prohibited environment or dependency path was found.'
    }
    Write-Host "`n===== CODEVISUAL HYBRID AI SOURCE ARCHIVE =====" -ForegroundColor Cyan
    Write-Host "Files collected: $($Entries.Count)" -ForegroundColor Green
    $Entries | Sort-Object | ForEach-Object { Write-Host "  $_" }
    Write-Host "`nVerified archive: $Zip" -ForegroundColor Green
} finally {
    $Archive.Dispose()
}

Write-Host "`nSUCCESS: No CODEVISUAL project files were changed." -ForegroundColor Green
explorer.exe /select,"$Zip"

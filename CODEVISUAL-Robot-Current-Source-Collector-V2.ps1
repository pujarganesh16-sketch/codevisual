[CmdletBinding()]
param(
    [string]$ProjectRoot = 'C:\Users\pujar\codevisual',
    [string]$OutputDirectory = (Join-Path $env:USERPROFILE 'Downloads')
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) {
    throw "CODEVISUAL project folder not found: $ProjectRoot"
}

$required = @(
    'src\RobotCompanion.tsx',
    'src\GlobalAITutor.tsx',
    'src\App.css',
    'src\index.css',
    'package.json'
)
foreach ($relative in $required) {
    $path = Join-Path $ProjectRoot $relative
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        throw "Required current source file not found: $path"
    }
}

New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$baseName = "CODEVISUAL-Robot-Current-Source-V2-$stamp"
$stage = Join-Path $env:TEMP $baseName
$zipPath = Join-Path $OutputDirectory ($baseName + '.zip')

try {
    New-Item -ItemType Directory -Path (Join-Path $stage 'src') -Force | Out-Null
    New-Item -ItemType Directory -Path (Join-Path $stage 'public') -Force | Out-Null

    foreach ($relative in $required) {
        $source = Join-Path $ProjectRoot $relative
        $destination = Join-Path $stage $relative
        $parent = Split-Path -Parent $destination
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
        Copy-Item -LiteralPath $source -Destination $destination -Force
    }

    foreach ($relative in @('src\premium-experience.css')) {
        $source = Join-Path $ProjectRoot $relative
        if (Test-Path -LiteralPath $source -PathType Leaf) {
            Copy-Item -LiteralPath $source -Destination (Join-Path $stage $relative) -Force
        }
    }

    $publicRoot = Join-Path $ProjectRoot 'public'
    $assetPattern = '(?i)(tutor|robot|hand|finger|mascot|codebot)'
    $assets = @(Get-ChildItem -LiteralPath $publicRoot -File -ErrorAction Stop | Where-Object { $_.Name -match $assetPattern })
    foreach ($asset in $assets) {
        Copy-Item -LiteralPath $asset.FullName -Destination (Join-Path (Join-Path $stage 'public') $asset.Name) -Force
    }

    $readme = @"
CODEVISUAL CURRENT ROBOT SOURCE SNAPSHOT V2
Created: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')
Project: $ProjectRoot

This bundle was collected after the latest hover-greeting installation attempt.
Included exact current files: src/RobotCompanion.tsx, src/GlobalAITutor.tsx,
src/App.css, src/index.css, optional src/premium-experience.css, package.json,
and public robot/tutor/hand/finger/mascot assets.

READ-ONLY COLLECTION. No project files were modified. No Git commands were run.
"@
    Set-Content -LiteralPath (Join-Path $stage 'INSPECTION-README.txt') -Value $readme -Encoding UTF8

    if (Test-Path -LiteralPath $zipPath) { throw "Output already exists: $zipPath" }
    Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zipPath -CompressionLevel Optimal

    if (-not (Test-Path -LiteralPath $zipPath -PathType Leaf)) { throw 'ZIP creation failed.' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
    try {
        if ($archive.Entries.Count -lt 6) { throw "ZIP verification failed: only $($archive.Entries.Count) entries found." }
        $entryNames = @($archive.Entries | ForEach-Object { $_.FullName })
        foreach ($expected in @('src/RobotCompanion.tsx','src/GlobalAITutor.tsx','src/App.css')) {
            if ($entryNames -notcontains $expected) { throw "ZIP missing required entry: $expected" }
        }
    } finally {
        $archive.Dispose()
    }

    $item = Get-Item -LiteralPath $zipPath
    Write-Host "`nCURRENT SOURCE BUNDLE CREATED AND VERIFIED" -ForegroundColor Green
    Write-Host $item.FullName
    Write-Host ("Size: {0:N0} bytes" -f $item.Length)
    Write-Host ("Robot/tutor artwork files included: {0}" -f $assets.Count)
    Write-Host 'Only source and matching artwork were read and copied. No project files were changed.' -ForegroundColor Green
} finally {
    if (Test-Path -LiteralPath $stage) {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
}

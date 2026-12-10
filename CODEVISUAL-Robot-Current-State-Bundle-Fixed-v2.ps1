[CmdletBinding()]
param(
    [string]$ProjectRoot = 'C:\Users\pujar\codevisual'
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $ProjectRoot -ErrorAction Stop).Path
$downloads = Join-Path $env:USERPROFILE 'Downloads'
if (-not (Test-Path -LiteralPath $downloads -PathType Container)) {
    throw "Downloads folder was not found: $downloads"
}

$required = @(
    'package.json',
    'src\App.css',
    'src\GlobalAITutor.tsx',
    'src\RobotCompanion.tsx',
    'public\codevisual-tutor-body.webp',
    'public\codevisual-tutor-forearm.webp',
    'public\codevisual-tutor-hand.webp',
    'public\codevisual-tutor-card.webp',
    'public\codevisual-tutor-avatar.webp',
    'public\codevisual-tutor-finger-pinky.webp',
    'public\codevisual-tutor-finger-ring.webp',
    'public\codevisual-tutor-finger-middle.webp',
    'public\codevisual-tutor-finger-index.webp',
    'public\codevisual-tutor-finger-thumb.webp'
)

$missing = @($required | Where-Object { -not (Test-Path -LiteralPath (Join-Path $root $_) -PathType Leaf) })
if ($missing.Count -gt 0) {
    throw "Required project files are missing:`n$($missing -join "`n")`nNo project files were changed."
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$stage = Join-Path $env:TEMP "CODEVISUAL-Robot-Current-State-$stamp"
$zipPath = Join-Path $downloads "CODEVISUAL-Robot-Current-State-$stamp.zip"
New-Item -ItemType Directory -Path $stage -Force | Out-Null

try {
    foreach ($relative in $required) {
        $source = Join-Path $root $relative
        $destination = Join-Path $stage $relative
        $destinationDirectory = Split-Path -Parent $destination
        New-Item -ItemType Directory -Path $destinationDirectory -Force | Out-Null
        Copy-Item -LiteralPath $source -Destination $destination -Force
    }

    $info = @(
        'CODEVISUAL ROBOT CURRENT-STATE SOURCE BUNDLE'
        "Generated: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')"
        "Project root: $root"
        'Included: current RobotCompanion, GlobalAITutor, full App.css, package.json, and all five separate finger layers plus current robot artwork.'
        'No .env files, API keys, node_modules, or unrelated application source were included.'
        'No Git commands were run. This avoids PowerShell treating Git line-ending warnings as terminating errors.'
        'This script only copied files for inspection; it did not modify the project.'
    )
    [System.IO.File]::WriteAllLines(
        (Join-Path $stage 'ROBOT-CURRENT-SOURCE-INFO.txt'),
        [string[]]$info,
        [System.Text.UTF8Encoding]::new($false)
    )

    $screenshot = Join-Path $downloads 'CODEVISUAL-Robot-Latest.png'
    if (Test-Path -LiteralPath $screenshot -PathType Leaf) {
        Copy-Item -LiteralPath $screenshot -Destination (Join-Path $stage 'CODEVISUAL-Robot-Latest.png') -Force
        Write-Host 'Included latest screenshot: CODEVISUAL-Robot-Latest.png' -ForegroundColor Green
    } else {
        Write-Host 'Optional screenshot not found. Save the latest browser screenshot as CODEVISUAL-Robot-Latest.png in Downloads and rerun this script to include it.' -ForegroundColor Yellow
    }

    Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zipPath -CompressionLevel Optimal -Force
    if (-not (Test-Path -LiteralPath $zipPath -PathType Leaf)) {
        throw 'The source bundle archive was not created.'
    }
    $archive = Get-Item -LiteralPath $zipPath
    if ($archive.Length -le 0) {
        throw 'The source bundle archive is empty.'
    }

    Write-Host "`nSOURCE BUNDLE CREATED SUCCESSFULLY" -ForegroundColor Green
    Write-Host $zipPath -ForegroundColor Cyan
    Write-Host ("Archive size: {0:N0} bytes" -f $archive.Length) -ForegroundColor Green
    Write-Host 'The project files were only read and copied. No source files were changed.' -ForegroundColor Green
}
finally {
    if (Test-Path -LiteralPath $stage) {
        Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
    }
}

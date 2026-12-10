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
        $destination = Join-Path $stage $relative
        $destinationDirectory = Split-Path -Parent $destination
        New-Item -ItemType Directory -Path $destinationDirectory -Force | Out-Null
        Copy-Item -LiteralPath (Join-Path $root $relative) -Destination $destination -Force
    }

    $info = [System.Collections.Generic.List[string]]::new()
    $info.Add('CODEVISUAL ROBOT CURRENT-STATE SOURCE BUNDLE')
    $info.Add("Generated: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')")
    $info.Add("Project root: $root")
    $info.Add('Included: current RobotCompanion, GlobalAITutor, full App.css, package.json, and all current robot artwork/finger layers.')
    $info.Add('No .env files, API keys, node_modules, or unrelated application source were included.')
    $info.Add('This script only copied files for inspection; it did not modify the project.')

    $git = Get-Command git.exe -ErrorAction SilentlyContinue
    if ($git) {
        Push-Location $root
        try {
            $info.Add('')
            $info.Add('--- git status --short ---')
            $status = & git.exe status --short 2>&1
            foreach ($line in $status) { $info.Add([string]$line) }
            $info.Add('')
            $info.Add('--- git diff -- relevant robot source ---')
            $diff = & git.exe diff --no-ext-diff -- 'src/App.css' 'src/GlobalAITutor.tsx' 'src/RobotCompanion.tsx' 2>&1
            foreach ($line in $diff) { $info.Add([string]$line) }
        } finally {
            Pop-Location
        }
    }

    [System.IO.File]::WriteAllLines(
        (Join-Path $stage 'ROBOT-CURRENT-SOURCE-INFO.txt'),
        $info,
        [System.Text.UTF8Encoding]::new($false)
    )

    # Include the latest browser screenshot automatically when saved with this name.
    $screenshot = Join-Path $downloads 'CODEVISUAL-Robot-Latest.png'
    if (Test-Path -LiteralPath $screenshot -PathType Leaf) {
        Copy-Item -LiteralPath $screenshot -Destination (Join-Path $stage 'CODEVISUAL-Robot-Latest.png') -Force
        Write-Host 'Included latest screenshot: CODEVISUAL-Robot-Latest.png' -ForegroundColor Green
    } else {
        Write-Host 'Optional screenshot not found. Save the latest browser screenshot as CODEVISUAL-Robot-Latest.png in Downloads and rerun this script to include it.' -ForegroundColor Yellow
    }

    if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
    Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zipPath -CompressionLevel Optimal
    if (-not (Test-Path -LiteralPath $zipPath -PathType Leaf)) {
        throw 'The source bundle archive was not created.'
    }

    Write-Host "`nSOURCE BUNDLE CREATED SUCCESSFULLY" -ForegroundColor Green
    Write-Host $zipPath -ForegroundColor Cyan
    Write-Host 'The project files were only read and copied. No source files were changed.' -ForegroundColor Green
} finally {
    if (Test-Path -LiteralPath $stage) {
        Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
    }
}

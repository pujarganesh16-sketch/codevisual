$ErrorActionPreference = 'Stop'

$ProjectRoot = 'C:\Users\pujar\codevisual'
$Downloads = Join-Path $env:USERPROFILE 'Downloads'
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$Stage = Join-Path $env:TEMP "CODEVISUAL-Robot-Inspect-$Stamp"
$ZipPath = Join-Path $Downloads "CODEVISUAL-Robot-Current-Source-$Stamp.zip"

if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) {
    throw "CODEVISUAL project folder not found: $ProjectRoot"
}
if (-not (Test-Path -LiteralPath $Downloads -PathType Container)) {
    throw "Downloads folder not found: $Downloads"
}

$Required = @(
    'src\RobotCompanion.tsx',
    'src\GlobalAITutor.tsx',
    'src\App.css',
    'package.json'
)
$Missing = @($Required | Where-Object { -not (Test-Path -LiteralPath (Join-Path $ProjectRoot $_) -PathType Leaf) })
if ($Missing.Count -gt 0) {
    throw "Required source files are missing: $($Missing -join ', '). No project files were changed."
}

New-Item -ItemType Directory -Path $Stage -Force | Out-Null
try {
    foreach ($Relative in $Required) {
        $Source = Join-Path $ProjectRoot $Relative
        $Destination = Join-Path $Stage $Relative
        $DestinationDirectory = Split-Path -Parent $Destination
        New-Item -ItemType Directory -Path $DestinationDirectory -Force | Out-Null
        Copy-Item -LiteralPath $Source -Destination $Destination -Force
    }

    # Include all CSS files because robot positioning or motion rules may be defined outside App.css.
    $CssFiles = @(Get-ChildItem -LiteralPath (Join-Path $ProjectRoot 'src') -Filter '*.css' -File -Recurse -ErrorAction SilentlyContinue)
    foreach ($File in $CssFiles) {
        $Relative = $File.FullName.Substring($ProjectRoot.Length).TrimStart('\')
        $Destination = Join-Path $Stage $Relative
        New-Item -ItemType Directory -Path (Split-Path -Parent $Destination) -Force | Out-Null
        Copy-Item -LiteralPath $File.FullName -Destination $Destination -Force
    }

    # Copy only robot/tutor-related public artwork, not the whole public folder.
    $PublicRoot = Join-Path $ProjectRoot 'public'
    if (Test-Path -LiteralPath $PublicRoot -PathType Container) {
        $Artwork = @(Get-ChildItem -LiteralPath $PublicRoot -File -Recurse | Where-Object { $_.Name -match '(?i)tutor|robot|codebot|mascot' })
        foreach ($File in $Artwork) {
            $Relative = $File.FullName.Substring($ProjectRoot.Length).TrimStart('\')
            $Destination = Join-Path $Stage $Relative
            New-Item -ItemType Directory -Path (Split-Path -Parent $Destination) -Force | Out-Null
            Copy-Item -LiteralPath $File.FullName -Destination $Destination -Force
        }
    }

    $Readme = @"
CODEVISUAL current robot source snapshot
Created: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
Project: $ProjectRoot

Included: RobotCompanion.tsx, GlobalAITutor.tsx, App.css, package.json,
all src CSS files, and public artwork whose names contain tutor, robot,
codebot, or mascot.

This is a read-only copy. No project files were changed.
No Git commands were run.
"@
    Set-Content -LiteralPath (Join-Path $Stage 'INSPECTION-README.txt') -Value $Readme -Encoding UTF8

    Compress-Archive -Path (Join-Path $Stage '*') -DestinationPath $ZipPath -CompressionLevel Optimal -Force
    if (-not (Test-Path -LiteralPath $ZipPath -PathType Leaf)) {
        throw 'ZIP creation could not be verified.'
    }

    $Zip = Get-Item -LiteralPath $ZipPath
    Write-Host "`nROBOT SOURCE BUNDLE CREATED" -ForegroundColor Green
    Write-Host $Zip.FullName
    Write-Host ("Size: {0:N0} bytes" -f $Zip.Length)
    Write-Host 'Only source and matching artwork were copied. The project was not modified.' -ForegroundColor Green
} finally {
    if (Test-Path -LiteralPath $Stage) {
        Remove-Item -LiteralPath $Stage -Recurse -Force
    }
}

$ErrorActionPreference = 'Stop'

Write-Host ''
Write-Host '===== CODEVISUAL OS QA PACKAGE - TARGETED ESLINT REPAIR =====' -ForegroundColor Cyan

$ProjectRoot = (Get-Location).Path
if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot 'package.json'))) {
    throw 'Run this script from the CODEVISUAL project folder (the folder containing package.json).'
}
if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot 'src\osSimulatorEngine.ts'))) {
    throw 'The existing CODEVISUAL OS simulator engine was not found. No project files were changed.'
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.IO.Compression.FileSystem

$Dialog = New-Object System.Windows.Forms.OpenFileDialog
$Dialog.Title = 'Select the CODEVISUAL OS Visualizer QA Optimization ZIP'
$Dialog.Filter = 'ZIP packages (*.zip)|*.zip'
$Dialog.InitialDirectory = Join-Path $env:USERPROFILE 'Downloads'
$Dialog.Multiselect = $false
if ($Dialog.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) {
    throw 'No package selected. No project files were changed.'
}
$ZipPath = $Dialog.FileName
Write-Host "Selected package: $ZipPath" -ForegroundColor Gray

$Archive = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)
try {
    $InstallerEntry = @($Archive.Entries | Where-Object {
        [System.IO.Path]::GetFileName($_.FullName) -eq 'CODEVISUAL-OS-Quality-Assurance-Installer.ps1'
    })
    $EngineEntry = @($Archive.Entries | Where-Object {
        $_.FullName -match '(^|[/\\])src[/\\]osSimulatorEngine\.ts$'
    })
    if ($InstallerEntry.Count -ne 1 -or $EngineEntry.Count -ne 1) {
        throw 'This ZIP does not contain the expected OS QA installer and exactly one updated src/osSimulatorEngine.ts. Select CODEVISUAL-OS-Visualizer-Complete-QA-Optimization.zip. No project files were changed.'
    }
}
finally {
    $Archive.Dispose()
}

$WorkRoot = Join-Path $env:TEMP ('CODEVISUAL-OS-QA-LintFix-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $WorkRoot -Force | Out-Null
Expand-Archive -LiteralPath $ZipPath -DestinationPath $WorkRoot -Force

$Installer = @(Get-ChildItem -LiteralPath $WorkRoot -Recurse -File -Filter 'CODEVISUAL-OS-Quality-Assurance-Installer.ps1')
$Engine = @(Get-ChildItem -LiteralPath $WorkRoot -Recurse -File -Filter 'osSimulatorEngine.ts' | Where-Object {
    $_.FullName -match '[\\/]src[\\/]osSimulatorEngine\.ts$'
})
if ($Installer.Count -ne 1 -or $Engine.Count -ne 1) {
    throw 'The extracted package layout is ambiguous. No project files were changed.'
}

$EnginePath = $Engine[0].FullName
$Bytes = [System.IO.File]::ReadAllBytes($EnginePath)
$HasUtf8Bom = ($Bytes.Length -ge 3 -and $Bytes[0] -eq 0xEF -and $Bytes[1] -eq 0xBB -and $Bytes[2] -eq 0xBF)
$Utf8 = [System.Text.UTF8Encoding]::new($false)
$Content = [System.IO.File]::ReadAllText($EnginePath, $Utf8)
$Chunks = [regex]::Split($Content, '(?<=\n)')
if ($Chunks.Count -lt 426) {
    throw 'The packaged engine has fewer than 426 lines; the expected lint locations do not match. No project files were changed.'
}

# ESLint reported four unnecessary escaped double quotes on lines 425-426
# of the packaged update. Change only those four characters; do not touch
# any other line or source file.
$Pattern = '\\' + '"'
$Line425Count = [regex]::Matches($Chunks[424], $Pattern).Count
$Line426Count = [regex]::Matches($Chunks[425], $Pattern).Count
$TotalMatches = $Line425Count + $Line426Count
if ($Line425Count -ne 2 -or $Line426Count -ne 2 -or $TotalMatches -ne 4) {
    throw "Expected exactly two escaped quote sequences on each of packaged lines 425 and 426; found line 425: $Line425Count, line 426: $Line426Count. Package was not modified or installed."
}

$Chunks[424] = $Chunks[424].Replace('\"', '"')
$Chunks[425] = $Chunks[425].Replace('\"', '"')
$FixedContent = [string]::Concat($Chunks)
$Encoding = [System.Text.UTF8Encoding]::new($HasUtf8Bom)
[System.IO.File]::WriteAllText($EnginePath, $FixedContent, $Encoding)

$CheckContent = [System.IO.File]::ReadAllText($EnginePath, $Utf8)
$CheckChunks = [regex]::Split($CheckContent, '(?<=\n)')
$Remaining = [regex]::Matches($CheckChunks[424], $Pattern).Count + [regex]::Matches($CheckChunks[425], $Pattern).Count
if ($Remaining -ne 0) {
    throw 'The targeted four-character repair could not be verified. The installer was not run.'
}

Write-Host 'Targeted repair verified: four unnecessary escapes removed from the packaged OS engine; no other packaged source lines changed.' -ForegroundColor Green
Write-Host 'Starting the package installer. It will create its normal backup and run the full validation suite.' -ForegroundColor Cyan
Write-Host ''

& $Installer[0].FullName
if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) {
    throw "The OS QA installer returned exit code $LASTEXITCODE. Review its rollback report above."
}

Write-Host ''
Write-Host '===== REPAIR LAUNCH COMPLETED =====' -ForegroundColor Green
Write-Host 'Review the installer output above and confirm that the OS tests, regression tests, ESLint, and production build all pass.' -ForegroundColor Green

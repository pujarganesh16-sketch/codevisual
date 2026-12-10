# CODEVISUAL Python Studio source audit collector
# Read-only: copies selected source/config/test files into a ZIP. It does not edit project files,
# install dependencies, run builds, or include environment secrets.

$ErrorActionPreference = 'Stop'
$ProjectRoot = [System.IO.Path]::GetFullPath($PSScriptRoot)

if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot 'package.json') -PathType Leaf)) {
    throw "package.json was not found beside this script. Save this script in the CODEVISUAL project root and run it there."
}

$PackagePath = Join-Path $ProjectRoot 'package.json'
$Package = Get-Content -LiteralPath $PackagePath -Raw | ConvertFrom-Json
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$Desktop = [Environment]::GetFolderPath('DesktopDirectory')
if ([string]::IsNullOrWhiteSpace($Desktop) -or -not (Test-Path -LiteralPath $Desktop -PathType Container)) {
    $Desktop = $env:TEMP
}
$OutputRoot = Join-Path $Desktop "CODEVISUAL-Python-Studio-Audit-$Stamp"
$StageRoot = Join-Path $OutputRoot 'source'
$ZipPath = Join-Path $Desktop "CODEVISUAL-Python-Studio-Audit-$Stamp.zip"

New-Item -ItemType Directory -Path $StageRoot -Force | Out-Null

$ExcludedDirectoryNames = @(
    'node_modules', '.git', '.vercel', 'dist', 'build', 'coverage',
    'CODEVISUAL-Backups', '.next', '.vite', 'playwright-report', 'test-results'
)
$AllowedExtensions = @(
    '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.css', '.scss',
    '.json', '.html', '.md', '.txt', '.yml', '.yaml'
)
$AllowedExtensionlessNames = @('.gitignore', '_headers', '_redirects', 'Dockerfile')
$Copied = New-Object 'System.Collections.Generic.List[string]'
$SkippedSecrets = New-Object 'System.Collections.Generic.List[string]'

function Test-SafeSourceFile {
    param([System.IO.FileInfo]$File)

    $Name = $File.Name
    $Ext = $File.Extension.ToLowerInvariant()
    if ($Name -match '(?i)^\.env($|\.)') { return $false }
    if ($Name -match '(?i)(secret|credential|token|private|\.pem$|\.pfx$|\.key$)') { return $false }
    if ($Ext -in @('.pem', '.pfx', '.p12', '.key', '.log', '.map', '.wasm', '.zip', '.7z', '.rar')) { return $false }
    if ($Ext -notin $AllowedExtensions -and $Name -notin $AllowedExtensionlessNames) { return $false }
    return $true
}

function Copy-ProjectFile {
    param([string]$FullPath)
    if (-not (Test-Path -LiteralPath $FullPath -PathType Leaf)) { return }

    $File = Get-Item -LiteralPath $FullPath
    if (-not (Test-SafeSourceFile -File $File)) {
        $SkippedSecrets.Add($File.FullName.Substring($ProjectRoot.Length).TrimStart('\'))
        return
    }

    $Relative = $File.FullName.Substring($ProjectRoot.Length).TrimStart('\')
    $Destination = Join-Path $StageRoot $Relative
    $DestinationDirectory = Split-Path -Parent $Destination
    if (-not (Test-Path -LiteralPath $DestinationDirectory -PathType Container)) {
        New-Item -ItemType Directory -Path $DestinationDirectory -Force | Out-Null
    }
    Copy-Item -LiteralPath $File.FullName -Destination $Destination -Force
    $Copied.Add($Relative)
}

# Include the complete application source tree so cross-component dependencies are auditable.
$SourceRoot = Join-Path $ProjectRoot 'src'
if (-not (Test-Path -LiteralPath $SourceRoot -PathType Container)) {
    throw 'The src directory was not found. No project files were changed.'
}
$SourceFiles = Get-ChildItem -LiteralPath $SourceRoot -Recurse -File -ErrorAction Stop |
    Where-Object {
        $Relative = $_.FullName.Substring($SourceRoot.Length).TrimStart('\')
        $Segments = $Relative -split '[\\/]'
        -not ($Segments | Where-Object { $_ -in $ExcludedDirectoryNames })
    }
foreach ($File in $SourceFiles) {
    Copy-ProjectFile -FullPath $File.FullName
}

# Include targeted tests and scripts only; avoid copying unrelated generated artifacts.
foreach ($FolderName in @('tests', 'scripts')) {
    $Folder = Join-Path $ProjectRoot $FolderName
    if (Test-Path -LiteralPath $Folder -PathType Container) {
        $Candidates = Get-ChildItem -LiteralPath $Folder -Recurse -File -ErrorAction Stop |
            Where-Object {
                $Relative = $_.FullName.Substring($Folder.Length).TrimStart('\')
                $Segments = $Relative -split '[\\/]'
                $NotExcluded = -not ($Segments | Where-Object { $_ -in $ExcludedDirectoryNames })
                $Relevant = $_.Name -match '(?i)(python|studio|worker|workspace|indexeddb|editor|pyodide|debug|terminal|execution)'
                $NotExcluded -and $Relevant
            }
        foreach ($File in $Candidates) {
            Copy-ProjectFile -FullPath $File.FullName
        }
    }
}

# Root build, test, lint, and deployment configuration needed to reproduce the project checks.
$RootFiles = @(
    'package.json', 'package-lock.json', 'npm-shrinkwrap.json',
    'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json',
    'vite.config.ts', 'vite.config.js', 'vite.config.mjs',
    'eslint.config.js', 'eslint.config.mjs', '.eslintrc.json',
    'vercel.json', 'index.html', '.gitignore',
    'playwright.config.ts', 'vitest.config.ts', 'jest.config.js'
)
foreach ($Name in $RootFiles) {
    Copy-ProjectFile -FullPath (Join-Path $ProjectRoot $Name)
}

# Include public deployment headers only (for COOP/COEP / cross-origin isolation audit).
$PublicRoot = Join-Path $ProjectRoot 'public'
if (Test-Path -LiteralPath $PublicRoot -PathType Container) {
    $HeaderFiles = Get-ChildItem -LiteralPath $PublicRoot -Recurse -File -ErrorAction Stop |
        Where-Object { $_.Name -in @('_headers', 'headers', '_redirects') -or $_.Name -match '(?i)vercel\.json$' }
    foreach ($File in $HeaderFiles) {
        Copy-ProjectFile -FullPath $File.FullName
    }
}

# Create a non-sensitive manifest with environment versions and Git state only.
$ManifestLines = New-Object 'System.Collections.Generic.List[string]'
$ManifestLines.Add('CODEVISUAL PYTHON STUDIO AUDIT SOURCE BUNDLE')
$ManifestLines.Add(('Collected: ' + (Get-Date).ToString('yyyy-MM-dd HH:mm:ss zzz')))
$ManifestLines.Add(('Project root: ' + $ProjectRoot))
$ManifestLines.Add(('Package: ' + [string]$Package.name))
$ManifestLines.Add(('Version: ' + [string]$Package.version))
$ManifestLines.Add(('Node: ' + (& node --version 2>$null)))
$ManifestLines.Add(('npm: ' + (& npm --version 2>$null)))
$ManifestLines.Add('')
$ManifestLines.Add('GIT STATE (no credentials or remotes are collected):')
$Git = Get-Command git -ErrorAction SilentlyContinue
if ($Git) {
    $Head = & git -C $ProjectRoot rev-parse --short HEAD 2>$null
    if ($LASTEXITCODE -eq 0) { $ManifestLines.Add(('HEAD: ' + $Head)) } else { $ManifestLines.Add('HEAD: unavailable') }
    $Branch = & git -C $ProjectRoot branch --show-current 2>$null
    if ($LASTEXITCODE -eq 0) { $ManifestLines.Add(('Branch: ' + $Branch)) } else { $ManifestLines.Add('Branch: unavailable') }
    $ManifestLines.Add('Working tree changes:')
    $Status = & git -C $ProjectRoot status --short 2>$null
    if ($LASTEXITCODE -eq 0 -and $Status) {
        foreach ($Line in $Status) { $ManifestLines.Add([string]$Line) }
    } else {
        $ManifestLines.Add('(clean or unavailable)')
    }
} else {
    $ManifestLines.Add('Git is not available on PATH.')
}
$ManifestLines.Add('')
$ManifestLines.Add(('Files copied: ' + $Copied.Count))
$ManifestLines.Add('FILES:')
foreach ($Path in ($Copied | Sort-Object -Unique)) { $ManifestLines.Add($Path) }
$ManifestLines.Add('')
$ManifestLines.Add('Potential secret/config files intentionally excluded:')
if ($SkippedSecrets.Count -gt 0) {
    foreach ($Path in ($SkippedSecrets | Sort-Object -Unique)) { $ManifestLines.Add($Path) }
} else {
    $ManifestLines.Add('(none encountered in included source trees)')
}
$ManifestLines | Set-Content -LiteralPath (Join-Path $StageRoot 'AUDIT-MANIFEST.txt') -Encoding UTF8

if (Test-Path -LiteralPath $ZipPath) { Remove-Item -LiteralPath $ZipPath -Force }
Compress-Archive -Path (Join-Path $StageRoot '*') -DestinationPath $ZipPath -CompressionLevel Optimal

Add-Type -AssemblyName System.IO.Compression.FileSystem
$Archive = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)
try {
    $ArchiveFileCount = @($Archive.Entries | Where-Object { -not $_.FullName.EndsWith('/') }).Count
} finally {
    $Archive.Dispose()
}
$Hash = (Get-FileHash -LiteralPath $ZipPath -Algorithm SHA256).Hash

Write-Host ''
Write-Host '===== CODEVISUAL PYTHON STUDIO AUDIT BUNDLE =====' -ForegroundColor Cyan
Write-Host ('Project: ' + $ProjectRoot)
Write-Host ('Source files copied: ' + $Copied.Count)
Write-Host ('ZIP entries verified: ' + $ArchiveFileCount)
Write-Host ('Archive: ' + $ZipPath) -ForegroundColor Green
Write-Host ('SHA-256: ' + $Hash)
Write-Host ''
Write-Host 'Read-only collection completed. No project source files were modified.' -ForegroundColor Green
Write-Host 'Review the ZIP contents before uploading; .env files, credentials, node_modules, .git, and build output are excluded.'

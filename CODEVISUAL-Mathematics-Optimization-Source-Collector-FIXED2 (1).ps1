[CmdletBinding()]
param(
    [string]$ProjectRoot = 'C:\Users\pujar\codevisual'
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = [IO.Path]::GetFullPath($ProjectRoot)
$PackageJson = Join-Path $ProjectRoot 'package.json'
$SourceRoot = Join-Path $ProjectRoot 'src'

if (-not (Test-Path -LiteralPath $PackageJson -PathType Leaf)) {
    throw "package.json was not found at '$ProjectRoot'. No project files were changed."
}
if (-not (Test-Path -LiteralPath $SourceRoot -PathType Container)) {
    throw "src folder was not found at '$ProjectRoot'. No project files were changed."
}

$package = Get-Content -LiteralPath $PackageJson -Raw | ConvertFrom-Json
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$downloads = Join-Path $env:USERPROFILE 'Downloads'
New-Item -ItemType Directory -Path $downloads -Force | Out-Null
$stage = Join-Path $env:TEMP "CODEVISUAL-Math-Optimization-Audit-$stamp"
$zipPath = Join-Path $downloads "CODEVISUAL-Mathematics-Optimization-Audit-$stamp.zip"
$sourceStage = Join-Path $stage 'project-source'
$logsStage = Join-Path $stage 'baseline-logs'
New-Item -ItemType Directory -Path $sourceStage,$logsStage -Force | Out-Null

function Write-LogFile {
    param([string]$Name, [object[]]$Lines)
    $path = Join-Path $logsStage $Name
    @($Lines | ForEach-Object { [string]$_ }) | Out-File -LiteralPath $path -Encoding utf8
}

function Invoke-ProcessCaptured {
    param(
        [Parameter(Mandatory=$true)][string]$FileName,
        [Parameter(Mandatory=$true)][string]$Arguments,
        [Parameter(Mandatory=$true)][string]$WorkingDirectory
    )
    $startInfo = New-Object System.Diagnostics.ProcessStartInfo
    $startInfo.FileName = $FileName
    $startInfo.Arguments = $Arguments
    $startInfo.WorkingDirectory = $WorkingDirectory
    $startInfo.UseShellExecute = $false
    $startInfo.CreateNoWindow = $true
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true

    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $startInfo
    try {
        [void]$process.Start()
        # Drain both redirected streams asynchronously. This avoids PowerShell 5.1's
        # native-stderr-to-ErrorRecord behavior and avoids pipe-buffer deadlocks.
        $stdoutTask = $process.StandardOutput.ReadToEndAsync()
        $stderrTask = $process.StandardError.ReadToEndAsync()
        $process.WaitForExit()
        $stdout = $stdoutTask.GetAwaiter().GetResult()
        $stderr = $stderrTask.GetAwaiter().GetResult()
        return [pscustomobject]@{
            StdOut = [string]$stdout
            StdErr = [string]$stderr
            ExitCode = [int]$process.ExitCode
        }
    }
    finally { $process.Dispose() }
}

function Invoke-NpmBaseline {
    param([string]$ScriptName)
    Write-Host "`n===== BASELINE: npm run $ScriptName =====" -ForegroundColor Cyan
    $safe = ($ScriptName -replace '[^a-zA-Z0-9_.-]','_')
    try {
        $captured = Invoke-ProcessCaptured -FileName $env:ComSpec -Arguments ('/d /s /c "npm.cmd run ' + $ScriptName + '"') -WorkingDirectory $ProjectRoot
        $code = $captured.ExitCode
        $lines = New-Object System.Collections.Generic.List[string]
        if ($captured.StdOut) {
            foreach ($line in ($captured.StdOut -split "`r?`n")) { if ($line) { $lines.Add([string]$line) } }
        }
        if ($captured.StdErr) {
            foreach ($line in ($captured.StdErr -split "`r?`n")) { if ($line) { $lines.Add("[stderr] $line") } }
        }
        $lineArray = $lines.ToArray()
    }
    catch {
        $lineArray = @("Collector could not run npm script: $($_.Exception.Message)")
        $code = 999
    }
    Write-LogFile -Name "$safe.log.txt" -Lines $lineArray
    foreach ($line in $lineArray) { Write-Host $line }
    $script:baselineResults.Add([pscustomobject]@{
        script = "npm run $ScriptName"
        exitCode = $code
        status = if ($code -eq 0) { 'PASS' } else { 'FAIL' }
        log = "$safe.log.txt"
    }) | Out-Null
}

try {
    Write-Host 'CODEVISUAL MATHEMATICS OPTIMIZATION SOURCE COLLECTOR' -ForegroundColor Cyan
    Write-Host "Project: $ProjectRoot"
    Write-Host 'READ-ONLY: no application source files will be modified.' -ForegroundColor Green

    # Copy the complete application source and test scripts. Exclude generated/dependency data.
    foreach ($folderName in @('src','scripts','tests','public')) {
        $from = Join-Path $ProjectRoot $folderName
        if (Test-Path -LiteralPath $from -PathType Container) {
            $to = Join-Path $sourceStage $folderName
            New-Item -ItemType Directory -Path $to -Force | Out-Null
            Get-ChildItem -LiteralPath $from -File -Recurse -Force | Where-Object {
                $_.FullName -notmatch '[\\/](node_modules|dist|coverage|\.git|CODEVISUAL-Backups|\.cache)[\\/]'
            } | ForEach-Object {
                $relative = $_.FullName.Substring($ProjectRoot.Length).TrimStart('\','/')
                $destination = Join-Path $sourceStage $relative
                New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
                Copy-Item -LiteralPath $_.FullName -Destination $destination -Force
            }
        }
    }

    # Collect only non-secret root configuration files. Environment files are deliberately excluded.
    $rootFiles = @(
        'package.json','package-lock.json','npm-shrinkwrap.json','pnpm-lock.yaml','yarn.lock',
        'tsconfig.json','tsconfig.app.json','tsconfig.node.json','vite.config.ts','vite.config.js',
        'eslint.config.js','eslint.config.mjs','.eslintrc.json','.eslintrc.cjs','index.html','README.md'
    )
    foreach ($fileName in $rootFiles) {
        $from = Join-Path $ProjectRoot $fileName
        if (Test-Path -LiteralPath $from -PathType Leaf) {
            Copy-Item -LiteralPath $from -Destination (Join-Path $sourceStage $fileName) -Force
        }
    }

    # Record baseline commands and npm scripts available in this checkout.
    $script:baselineResults = New-Object System.Collections.Generic.List[object]
    $npmRunCaptured = Invoke-ProcessCaptured -FileName $env:ComSpec -Arguments '/d /s /c "npm.cmd run"' -WorkingDirectory $ProjectRoot
    $npmRunLines = New-Object System.Collections.Generic.List[string]
    if ($npmRunCaptured.StdOut) { foreach ($line in ($npmRunCaptured.StdOut -split "`r?`n")) { if ($line) { $npmRunLines.Add([string]$line) } } }
    if ($npmRunCaptured.StdErr) { foreach ($line in ($npmRunCaptured.StdErr -split "`r?`n")) { if ($line) { $npmRunLines.Add("[stderr] $line") } } }
    Write-LogFile -Name 'available-npm-scripts.log.txt' -Lines $npmRunLines.ToArray()

    # Run all named test scripts, then lint and production build. This is diagnostic only.
    $scriptNames = @()
    if ($package.scripts) {
        $scriptNames = [string[]]@($package.scripts.PSObject.Properties | ForEach-Object { [string]$_.Name })
    }
    $testNames = @($scriptNames | Where-Object { $_ -match '^(test|test:|test-)' } | Sort-Object -Unique)
    foreach ($name in $testNames) { Invoke-NpmBaseline -ScriptName $name }
    foreach ($name in @('lint','typecheck','build')) {
        if ($scriptNames -contains $name) { Invoke-NpmBaseline -ScriptName $name }
    }

    # Capture project identity and Git working-tree state without allowing benign
    # native stderr warnings (for example LF/CRLF notices) to terminate Windows
    # PowerShell 5.1 when $ErrorActionPreference is Stop.
    function Invoke-GitCaptured {
        param([string[]]$GitArguments, [string]$WorkingDirectory)
        $startInfo = New-Object System.Diagnostics.ProcessStartInfo
        $startInfo.FileName = (Get-Command git.exe -ErrorAction Stop).Source
        $startInfo.Arguments = ($GitArguments -join ' ')
        $startInfo.WorkingDirectory = $WorkingDirectory
        $startInfo.UseShellExecute = $false
        $startInfo.CreateNoWindow = $true
        $startInfo.RedirectStandardOutput = $true
        $startInfo.RedirectStandardError = $true
        $process = New-Object System.Diagnostics.Process
        $process.StartInfo = $startInfo
        try {
            [void]$process.Start()
            # These Git commands produce small outputs; read both streams and retain
            # warnings as diagnostic text rather than converting them to PS errors.
            $stdout = $process.StandardOutput.ReadToEnd()
            $stderr = $process.StandardError.ReadToEnd()
            $process.WaitForExit()
            $result = New-Object System.Collections.Generic.List[string]
            if ($stdout) { foreach ($line in ($stdout -split "`r?`n")) { if ($line) { $result.Add([string]$line) } } }
            if ($stderr) { foreach ($line in ($stderr -split "`r?`n")) { if ($line) { $result.Add("[git stderr] $line") } } }
            $result.Add("[git exit code] $($process.ExitCode)")
            return $result.ToArray()
        }
        finally { $process.Dispose() }
    }

    $gitInfo = New-Object System.Collections.Generic.List[string]
    $gitCommand = Get-Command git.exe -ErrorAction SilentlyContinue
    if ($gitCommand) {
        $gitInfo.Add('--- git status --short ---')
        foreach ($line in (Invoke-GitCaptured -GitArguments @('status','--short') -WorkingDirectory $ProjectRoot)) { $gitInfo.Add([string]$line) }
        $gitInfo.Add('')
        $gitInfo.Add('--- git diff --stat ---')
        foreach ($line in (Invoke-GitCaptured -GitArguments @('diff','--stat') -WorkingDirectory $ProjectRoot)) { $gitInfo.Add([string]$line) }
    }
    else { $gitInfo.Add('git.exe not found; Git status was not collected.') }
    Write-LogFile -Name 'git-state.log.txt' -Lines $gitInfo

    $report = [ordered]@{
        projectRoot = $ProjectRoot
        generatedAt = (Get-Date).ToString('o')
        packageName = $package.name
        packageVersion = $package.version
        packageScripts = $scriptNames
        baselineResults = $script:baselineResults.ToArray()
        notes = @(
            'Source collection is read-only; no project files were changed.',
            'No .env, .env.local, credentials, node_modules, dist, coverage, or .git internals were collected.',
            'Baseline failures are preserved as logs and do not stop collection.',
            'Git stdout and stderr are captured as text; benign Git warnings cannot terminate the collector.',
            'npm stdout and stderr are captured through System.Diagnostics.Process; PowerShell 5.1 native-command stderr quirks cannot terminate collection.'
        )
    }
    $report | ConvertTo-Json -Depth 8 | Out-File -LiteralPath (Join-Path $stage 'audit-manifest.json') -Encoding utf8

    @(
        'CODEVISUAL MATHEMATICS VISUALIZER — OPTIMIZATION AUDIT SNAPSHOT',
        "Generated: $((Get-Date).ToString('yyyy-MM-dd HH:mm:ss'))",
        "Project: $ProjectRoot",
        '',
        'Included: src, scripts, tests, public, package/config files, baseline logs, and audit manifest.',
        'Excluded: .env files, credentials, node_modules, dist, coverage, .git internals, and backups.',
        'The collector is read-only and does not change application source.',
        '',
        'Baseline results:'
    ) + @($script:baselineResults.ToArray() | ForEach-Object { "- $($_.status): $($_.script) (exit $($_.exitCode)); log: $($_.log)" }) |
        Out-File -LiteralPath (Join-Path $stage 'README-AUDIT.txt') -Encoding utf8

    if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
    Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zipPath -CompressionLevel Optimal

    Write-Host "`nSOURCE SNAPSHOT CREATED: $zipPath" -ForegroundColor Green
    Write-Host 'Baseline summary:' -ForegroundColor Cyan
    $script:baselineResults.ToArray() | Format-Table -AutoSize
    Write-Host 'Upload this ZIP in the CODEVISUAL conversation so the optimization work can target the exact current implementation.' -ForegroundColor Yellow
}
finally {
    if (Test-Path -LiteralPath $stage) {
        Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
    }
}

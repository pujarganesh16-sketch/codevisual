$ErrorActionPreference = 'Stop'

$ProjectRoot = 'C:\Users\pujar\codevisual'
$ApiPath = Join-Path $ProjectRoot 'api\tutor.ts'
$TestPath = Join-Path $ProjectRoot 'scripts\test-ai-tutor-api.mjs'
$PackagePath = Join-Path $ProjectRoot 'package.json'

Write-Host "`n===== CODEVISUAL OLLAMA LOCAL CONNECTION FIX =====" -ForegroundColor Cyan

if (-not (Test-Path -LiteralPath $ApiPath -PathType Leaf)) {
    throw "Missing source file: $ApiPath. No files were changed."
}
if (-not (Test-Path -LiteralPath $TestPath -PathType Leaf)) {
    throw "Missing test file: $TestPath. No files were changed."
}
if (-not (Test-Path -LiteralPath $PackagePath -PathType Leaf)) {
    throw "Missing package.json: $PackagePath. No files were changed."
}

$Package = Get-Content -LiteralPath $PackagePath -Raw | ConvertFrom-Json
if ($Package.name -ne 'codevisual') {
    throw 'The selected folder is not the CODEVISUAL project root. No files were changed.'
}

# Normalize only in-memory text for reliable matching across CRLF/LF files.
$ApiOriginal = [System.IO.File]::ReadAllText($ApiPath)
$TestOriginal = [System.IO.File]::ReadAllText($TestPath)
$ApiLf = $ApiOriginal -replace "`r`n", "`n"
$TestLf = $TestOriginal -replace "`r`n", "`n"

$OldApiBlock = @'
function isDeployedVercelEnvironment(): boolean {
  const environment = (process.env.VERCEL_ENV || "").trim().toLowerCase();
  return process.env.VERCEL === "1" && environment !== "development";
}
'@
$OldApiBlock = $OldApiBlock.TrimEnd([char[]]"`r`n")

$NewApiBlock = @'
function isDeployedVercelEnvironment(): boolean {
  const environment = (process.env.VERCEL_ENV || "").trim().toLowerCase();
  // Only Vercel cloud deployments are treated as deployed. `vercel dev`
  // may set VERCEL=1 while VERCEL_ENV is absent or set to development.
  return process.env.VERCEL === "1" && (environment === "production" || environment === "preview");
}
'@
$NewApiBlock = $NewApiBlock.TrimEnd([char[]]"`r`n")

$OldTestBlock = @'
    process.env.AI_TUTOR_PROVIDER = "ollama";
    process.env.VERCEL = "1";
    process.env.VERCEL_ENV = "development";
    process.env.OLLAMA_BASE_URL = "http://127.0.0.1:11434";
    process.env.OLLAMA_MODEL = "codevisual-python-tutor:0.2";
    fetchCalls.length = 0;

    const ollamaHealth = await invoke("GET", { host: "localhost:3000" });
'@
$OldTestBlock = $OldTestBlock.TrimEnd([char[]]"`r`n")

$NewTestBlock = @'
    process.env.AI_TUTOR_PROVIDER = "ollama";
    process.env.VERCEL = "1";
    delete process.env.VERCEL_ENV;
    process.env.OLLAMA_BASE_URL = "http://127.0.0.1:11434";
    process.env.OLLAMA_MODEL = "codevisual-python-tutor:0.2";
    fetchCalls.length = 0;

    const ollamaHealthWithoutVercelEnv = await invoke("GET", { host: "localhost:3000" });
    assert.deepEqual(ollamaHealthWithoutVercelEnv.body, { configured: true, provider: "ollama" }, "local Vercel dev must work when VERCEL_ENV is omitted");
    assert.equal(fetchCalls.length, 1, "local Ollama health check must verify the model even when VERCEL_ENV is omitted");

    process.env.VERCEL_ENV = "development";
    fetchCalls.length = 0;
    const ollamaHealth = await invoke("GET", { host: "localhost:3000" });
'@
$NewTestBlock = $NewTestBlock.TrimEnd([char[]]"`r`n")

function Replace-ExactlyOnce {
    param(
        [Parameter(Mandatory = $true)][string]$Text,
        [Parameter(Mandatory = $true)][string]$Old,
        [Parameter(Mandatory = $true)][string]$New,
        [Parameter(Mandatory = $true)][string]$Description
    )

    $Count = ([regex]::Matches($Text, [regex]::Escape($Old))).Count
    if ($Count -ne 1) {
        throw "Expected exactly one matching source section for '$Description'; found $Count. No project files have been changed."
    }
    return $Text.Replace($Old, $New)
}

# Build both changes in memory and verify every anchor before making a backup or writing.
$ApiUpdatedLf = Replace-ExactlyOnce -Text $ApiLf -Old $OldApiBlock -New $NewApiBlock -Description 'Vercel deployment environment detection'
$TestUpdatedLf = Replace-ExactlyOnce -Text $TestLf -Old $OldTestBlock -New $NewTestBlock -Description 'Ollama environment regression test'

$Newline = if ($ApiOriginal.Contains("`r`n")) { "`r`n" } else { "`n" }
$ApiUpdated = $ApiUpdatedLf.Replace("`n", $Newline)
$TestNewline = if ($TestOriginal.Contains("`r`n")) { "`r`n" } else { "`n" }
$TestUpdated = $TestUpdatedLf.Replace("`n", $TestNewline)

$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$BackupRoot = Join-Path $ProjectRoot "CODEVISUAL-Backups\Ollama-Local-Connection-Fix-$Stamp"
New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
Copy-Item -LiteralPath $ApiPath -Destination (Join-Path $BackupRoot 'tutor.ts') -Force
Copy-Item -LiteralPath $TestPath -Destination (Join-Path $BackupRoot 'test-ai-tutor-api.mjs') -Force

$Utf8NoBom = [System.Text.UTF8Encoding]::new($false)
try {
    [System.IO.File]::WriteAllText($ApiPath, $ApiUpdated, $Utf8NoBom)
    [System.IO.File]::WriteAllText($TestPath, $TestUpdated, $Utf8NoBom)

    Write-Host "`nRunning focused AI Tutor API tests..." -ForegroundColor Cyan
    Push-Location $ProjectRoot
    try {
        & npm.cmd run test:ai-tutor-api
        $TestExitCode = $LASTEXITCODE
    }
    finally {
        Pop-Location
    }

    if ($TestExitCode -ne 0) {
        throw "AI Tutor API tests failed with exit code $TestExitCode. Restoring the original files."
    }
}
catch {
    Copy-Item -LiteralPath (Join-Path $BackupRoot 'tutor.ts') -Destination $ApiPath -Force
    Copy-Item -LiteralPath (Join-Path $BackupRoot 'test-ai-tutor-api.mjs') -Destination $TestPath -Force
    throw
}

Write-Host "`nSUCCESS: Local Vercel development will no longer be mistaken for a cloud deployment when VERCEL_ENV is absent." -ForegroundColor Green
Write-Host "Backup: $BackupRoot" -ForegroundColor Green
Write-Host 'No Ollama installation, model, .env.local value, production security rule, or unrelated CODEVISUAL file was changed.' -ForegroundColor Green
Write-Host "`nNext: restart npm.cmd run dev:vercel, then check http://localhost:3000/api/tutor." -ForegroundColor Cyan

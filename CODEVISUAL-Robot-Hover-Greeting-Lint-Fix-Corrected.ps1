[CmdletBinding()]
param(
    [string]$ProjectRoot = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Replace-ExactlyOnce {
    param(
        [Parameter(Mandatory)][string]$Text,
        [Parameter(Mandatory)][string]$Old,
        [Parameter(Mandatory)][AllowEmptyString()][string]$New,
        [Parameter(Mandatory)][string]$Description
    )
    $count = ([regex]::Matches($Text, [regex]::Escape($Old))).Count
    if ($count -ne 1) {
        throw "Expected exactly one '$Description' anchor, found $count. No files were changed."
    }
    return $Text.Replace($Old, $New)
}

$TutorFile = Join-Path $ProjectRoot 'src\GlobalAITutor.tsx'
if (-not (Test-Path -LiteralPath $TutorFile -PathType Leaf)) {
    throw "Missing $TutorFile. No files were changed."
}

$Original = [System.IO.File]::ReadAllText($TutorFile)
$Newline = if ($Original.Contains("`r`n")) { "`r`n" } else { "`n" }
$Text = $Original.Replace("`r`n", "`n")

if ($Text -notmatch 'CODEVISUAL_HOVER_GREETING_V2') {
    throw 'The installed hover-greeting marker was not found. This patch is intended for Hover Greeting V2. No files were changed.'
}

# Initialize visibility from the browser state; the effect below only subscribes to changes.
$Text = Replace-ExactlyOnce $Text `
    '  const [pageVisible, setPageVisible] = useState(true);' `
    '  const [pageVisible, setPageVisible] = useState(() => !document.hidden);' `
    'initial page visibility state'

# Effects must not synchronously set React state. Render gating hides the bubble instantly.
$OldGuard = @'
    if (!robotHovered || open || !pageVisible) {
      setGreetingStep(null);
      return;
    }
'@
$OldGuard = $OldGuard.Trim([char[]]@("`r", "`n"))
$NewGuard = '    if (!robotHovered || open || !pageVisible) return;'
$Text = Replace-ExactlyOnce $Text $OldGuard $NewGuard 'hover scheduler effect guard'

# The lazy initializer above makes this direct setState call redundant and lint-invalid inside an effect.
$Text = Replace-ExactlyOnce $Text '    updateVisibility();' '' 'redundant initial visibility state update'

# Gate rendering on active hover/visibility so leaving, opening chat, or hiding the tab hides the bubble immediately.
$Text = Replace-ExactlyOnce $Text `
    '{!open && greetingStep !== null && (' `
    '{!open && robotHovered && pageVisible && greetingStep !== null && (' `
    'greeting bubble render condition'

# Verify behavior remains intact and the synchronous state update is gone.
$checks = @(
    'CODEVISUAL_HOVER_GREETING_V2',
    'pointerenter',
    'pointerleave',
    'schedule\(showGreeting, 1_150\)',
    'document\.hidden',
    '!open && robotHovered && pageVisible && greetingStep !== null'
)
foreach ($pattern in $checks) {
    if ($Text -notmatch $pattern) {
        throw "Post-patch verification failed for '$pattern'. No files were changed."
    }
}
if ($Text -match 'if\s*\(!robotHovered\s*\|\|\s*open\s*\|\|\s*!pageVisible\)\s*\{\s*setGreetingStep\(null\)') {
    throw 'The synchronous effect state update is still present. No files were changed.'
}

$Output = $Text.Replace("`n", $Newline)
$BackupRoot = Join-Path $ProjectRoot ('CODEVISUAL-Backups\Robot-Hover-Greeting-Lint-Fix-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
Copy-Item -LiteralPath $TutorFile -Destination (Join-Path $BackupRoot 'GlobalAITutor.tsx')

try {
    [System.IO.File]::WriteAllText($TutorFile, $Output, [System.Text.UTF8Encoding]::new($false))
    $Installed = [System.IO.File]::ReadAllText($TutorFile)
    if ($Installed -notmatch 'CODEVISUAL_HOVER_GREETING_V2' -or
        $Installed -notmatch '!open && robotHovered && pageVisible && greetingStep !== null' -or
        $Installed -match 'if\s*\(!robotHovered\s*\|\|\s*open\s*\|\|\s*!pageVisible\)\s*\{\s*setGreetingStep\(null\)') {
        throw 'Installed file verification failed.'
    }
}
catch {
    [System.IO.File]::WriteAllText($TutorFile, $Original, [System.Text.UTF8Encoding]::new($false))
    throw "Patch failed; original GlobalAITutor.tsx was restored. Details: $($_.Exception.Message)"
}

Write-Host "`n===== CODEVISUAL HOVER GREETING LINT FIX APPLIED =====" -ForegroundColor Green
Write-Host 'Removed synchronous React state updates from the hover scheduler effect.' -ForegroundColor Cyan
Write-Host 'Bubble visibility now follows hover, chat-open, and page-visibility state directly.' -ForegroundColor Cyan
Write-Host 'The six-second hover repeat, pointer enter/leave handling, and pause/resume behavior are preserved.' -ForegroundColor Cyan
Write-Host "Backup: $BackupRoot" -ForegroundColor Yellow
Write-Host 'Only src/GlobalAITutor.tsx was changed.' -ForegroundColor Green

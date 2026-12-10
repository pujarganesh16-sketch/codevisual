param(
    [string]$ProjectRoot = "C:\Users\pujar\codevisual"
)

$ErrorActionPreference = 'Stop'

function Replace-ExactOnce {
    param(
        [string]$Text,
        [string]$Old,
        [string]$New,
        [string]$Label
    )
    $count = ([regex]::Matches($Text, [regex]::Escape($Old))).Count
    if ($count -ne 1) {
        throw "Expected exactly one match for '$Label'; found $count. No source files have been changed."
    }
    return $Text.Replace($Old, $New)
}

Set-Location -LiteralPath $ProjectRoot

$workerPath = Join-Path $ProjectRoot 'src\browserTutor.worker.ts'
$promptPath = Join-Path $ProjectRoot 'src\browserTutorPrompt.ts'
$testPath = Join-Path $ProjectRoot 'scripts\test-browser-tutor.mjs'

foreach ($path in @($workerPath, $promptPath, $testPath)) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        throw "Required source file is missing: $path. No files changed."
    }
}

$worker = [System.IO.File]::ReadAllText($workerPath)
$prompt = [System.IO.File]::ReadAllText($promptPath)
$tests = [System.IO.File]::ReadAllText($testPath)

if (-not $prompt.Contains('onnx-community/Qwen2.5-0.5B-Instruct')) {
    throw 'The active model is not the verified Qwen2.5-0.5B candidate. No files changed.'
}
if ($prompt.Contains('isRepetitiveBrowserTutorReply')) {
    throw 'The repetition guard appears to be already installed. No files changed.'
}

# Build all transformations in memory first. The current model selection and worker shape must match.
$newWorker = Replace-ExactOnce $worker `
    'import { BROWSER_TUTOR_MODEL_ID } from "./browserTutorPrompt";' `
    'import { BROWSER_TUTOR_MODEL_ID, isRepetitiveBrowserTutorReply } from "./browserTutorPrompt";' `
    'browser worker prompt import'

$oldGeneration = @'
        max_new_tokens: 192,
        temperature: 0.25,
        top_p: 0.9,
        do_sample: true,
        repetition_penalty: 1.08,
        return_full_text: false,
'@
$newGeneration = @'
        max_new_tokens: 192,
        temperature: 0.65,
        top_p: 0.9,
        do_sample: true,
        repetition_penalty: 1.18,
        no_repeat_ngram_size: 4,
        return_full_text: false,
'@
$newWorker = Replace-ExactOnce $newWorker $oldGeneration $newGeneration 'generation configuration'

$oldReplyBlock = @'
      const reply = extractReply(output).replace(/<\|im_end\|>|<\|endoftext\|>/g, "").trim();
      if (!reply) throw new Error("The browser model returned an empty answer.");
      send({ type: "result", id: command.id, reply, backend });
'@
$newReplyBlock = @'
      const reply = extractReply(output).replace(/<\|im_end\|>|<\|endoftext\|>/g, "").trim();
      if (!reply) throw new Error("The browser model returned an empty answer.");
      if (isRepetitiveBrowserTutorReply(reply)) {
        throw new Error("The on-device model produced repetitive text. CODEVISUAL switched to the local CodeBot fallback.");
      }
      send({ type: "result", id: command.id, reply, backend });
'@
$newWorker = Replace-ExactOnce $newWorker $oldReplyBlock $newReplyBlock 'generation output validation'

$oldPromptInstruction = '  "Answer the actual question directly. Cover each part of a multi-part question. Avoid unnecessary repetition, robotic openings, and generic filler. Ask one focused clarification only when it is essential.",'
$newPromptInstruction = '  "Answer the actual question directly. For Python concept questions, give a short definition, one correct runnable example, and explain the result. Prefer 3-8 concise sentences unless the learner asks for more detail. Cover each part of a multi-part question. Avoid repeated sentences, repeated phrases, robotic openings, and generic filler. Ask one focused clarification only when it is essential.",'
$newPrompt = Replace-ExactOnce $prompt $oldPromptInstruction $newPromptInstruction 'concise tutor response instruction'

$anchor = 'export const BROWSER_TUTOR_CONTEXT_LIMIT = 2_048;'
$guard = @'

/** Reject obvious degenerate loops from very small local models so visitors see
 * the existing CodeBot fallback instead of repeated or unusable text. */
export function isRepetitiveBrowserTutorReply(reply: string): boolean {
  const normalized = reply.replace(/\s+/g, " ").trim().toLowerCase();
  if (!normalized) return true;

  const sentences = (normalized.match(/[^.!?]+[.!?]?/g) ?? [])
    .map((sentence) => sentence.replace(/[^a-z0-9]+/g, " ").trim())
    .filter((sentence) => sentence.length >= 12);
  const sentenceCounts = new Map<string, number>();
  for (const sentence of sentences) {
    const count = (sentenceCounts.get(sentence) ?? 0) + 1;
    if (count >= 3) return true;
    sentenceCounts.set(sentence, count);
  }

  return false;
}
'@
$newPrompt = Replace-ExactOnce $newPrompt $anchor ($anchor + $guard) 'repetitive response guard insertion point'

$oldTestImport = 'import { buildBrowserTutorPrompt, BROWSER_TUTOR_MODEL_ID } from "../src/browserTutorPrompt.ts";'
$newTestImport = 'import { buildBrowserTutorPrompt, BROWSER_TUTOR_MODEL_ID, isRepetitiveBrowserTutorReply } from "../src/browserTutorPrompt.ts";'
$newTests = Replace-ExactOnce $tests $oldTestImport $newTestImport 'browser Tutor test import'
$newTests = Replace-ExactOnce $newTests `
    'assert.equal(BROWSER_TUTOR_MODEL_ID, "onnx-community/Qwen2.5-0.5B-Instruct");' `
    'assert.equal(BROWSER_TUTOR_MODEL_ID, "onnx-community/Qwen2.5-0.5B-Instruct");
assert.equal(isRepetitiveBrowserTutorReply("This is how we do things. This is how we do things. This is how we do things."), true,
  "repetitive model output must be rejected and routed to CodeBot");
assert.equal(isRepetitiveBrowserTutorReply("A list comprehension creates a list from an iterable. For example, squares = [n * n for n in numbers]. This evaluates the expression for each item."), false,
  "a normal explanatory answer must be accepted");' `
    'browser Tutor model and quality regression assertions'

$backupRoot = Join-Path $ProjectRoot 'CODEVISUAL-Backups'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backup = Join-Path $backupRoot "Hybrid-AI-Quality-Fix-$stamp"
New-Item -ItemType Directory -Path $backup -Force | Out-Null
Copy-Item -LiteralPath $workerPath -Destination $backup
Copy-Item -LiteralPath $promptPath -Destination $backup
Copy-Item -LiteralPath $testPath -Destination $backup

$utf8 = New-Object System.Text.UTF8Encoding($false)

try {
    [System.IO.File]::WriteAllText($workerPath, $newWorker, $utf8)
    [System.IO.File]::WriteAllText($promptPath, $newPrompt, $utf8)
    [System.IO.File]::WriteAllText($testPath, $newTests, $utf8)

    Write-Host "`n===== BROWSER TUTOR QUALITY REGRESSION TEST =====" -ForegroundColor Cyan
    npm.cmd run test:browser-tutor
    if ($LASTEXITCODE -ne 0) { throw 'Browser Tutor regression tests failed.' }

    Write-Host "`n===== EXISTING AI TUTOR API TEST =====" -ForegroundColor Cyan
    npm.cmd run test:ai-tutor-api
    if ($LASTEXITCODE -ne 0) { throw 'AI Tutor API regression tests failed.' }

    Write-Host "`n===== ESLINT =====" -ForegroundColor Cyan
    npm.cmd run lint
    if ($LASTEXITCODE -ne 0) { throw 'ESLint failed.' }

    Write-Host "`n===== PRODUCTION BUILD =====" -ForegroundColor Cyan
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Production build failed.' }

    Write-Host "`nSUCCESS: browser generation settings and repetition fallback updated." -ForegroundColor Green
    Write-Host "Backup: $backup"
    Write-Host 'Ollama, Qwen local installation, server API, and .env.local were not changed.'
}
catch {
    Copy-Item -LiteralPath (Join-Path $backup 'browserTutor.worker.ts') -Destination $workerPath -Force
    Copy-Item -LiteralPath (Join-Path $backup 'browserTutorPrompt.ts') -Destination $promptPath -Force
    Copy-Item -LiteralPath (Join-Path $backup 'test-browser-tutor.mjs') -Destination $testPath -Force
    Write-Host "`nFAILED: Original source files restored from $backup" -ForegroundColor Red
    throw
}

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

function Write-Utf8NoBom {
    param([string]$Path, [string]$Content)
    $encoding = [System.Text.UTF8Encoding]::new($false)
    [System.IO.File]::WriteAllText($Path, $Content, $encoding)
}

Set-Location -LiteralPath $ProjectRoot

$promptPath = Join-Path $ProjectRoot 'src\browserTutorPrompt.ts'
$apiPath = Join-Path $ProjectRoot 'src\aiTutorApi.ts'
$testPath = Join-Path $ProjectRoot 'scripts\test-browser-tutor.mjs'
$logicPath = Join-Path $ProjectRoot 'src\AITutorLogic.ts'
$requiredPaths = @($promptPath, $apiPath, $testPath, $logicPath)
foreach ($path in $requiredPaths) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        throw "Required file is missing: $path. No files have been changed."
    }
}

$prompt = [System.IO.File]::ReadAllText($promptPath)
$api = [System.IO.File]::ReadAllText($apiPath)
$tests = [System.IO.File]::ReadAllText($testPath)

# Verify this is the expected current hybrid AI branch. Do not patch an older or different model setup.
if (-not $prompt.Contains('onnx-community/Qwen2.5-0.5B-Instruct')) {
    throw 'The active model is not Qwen2.5-0.5B-Instruct. No files have been changed.'
}
if (-not $prompt.Contains('isRepetitiveBrowserTutorReply')) {
    throw 'The previous repetition guard is missing. No files have been changed.'
}
if ($prompt.Contains('getBrowserTutorQualityIssue')) {
    throw 'The semantic quality gate already exists. No files have been changed.'
}
if (-not $api.Contains('askTutorHybrid') -or -not $api.Contains('getLocalTutorReply')) {
    throw 'The hybrid route or CodeBot fallback does not match the inspected source. No files have been changed.'
}
if (-not $api.Contains('return { reply: result.reply, source: "ai", backend: result.backend };')) {
    throw 'The browser-model success path differs from the inspected source. No files have been changed.'
}
if (-not $tests.Contains('isRepetitiveBrowserTutorReply')) {
    throw 'The browser-tutor regression test does not contain the installed repetition tests. No files have been changed.'
}

# Stage every edit in memory first. Nothing is written until all source anchors are verified.
$qualityHelper = @'

/**
 * Quality gate for generated browser-model answers.
 * This is a deterministic safety net, not a claim that a small model's facts
 * have been independently verified. It rejects obvious code dumps, off-topic
 * explanations for supported Python concepts, and answers missing requested
 * example/output structure so the existing local CodeBot can take over.
 */
function isBrowserTutorCodeLine(line: string): boolean {
  const value = line.trim();
  if (!value) return false;
  return /^(?:const|let|var|function|class|def|async\s+def|async\s+function|export|import|from|return|yield|await|try|except|finally)\b/.test(value)
    || /^(?:for\s+[A-Za-z_]\w*\s+in\s+.+:|for\s*\(|while\s+.+:|if\s+.+:|elif\s+.+:|else\s*:|print\s*\(|self\.)/.test(value)
    || /^[A-Za-z_]\w*\s*=\s*(?!=)/.test(value)
    || /[{};]|=>/.test(value);
}

export function getBrowserTutorQualityIssue(reply: string, question: string): string | null {
  const answer = typeof reply === "string" ? reply.trim() : "";
  const prompt = typeof question === "string" ? question.trim().toLowerCase() : "";
  if (answer.length < 35) return "The model response was empty or too short to teach from.";
  if (isRepetitiveBrowserTutorReply(answer)) return "The model response contained repeated text.";

  const lines = answer.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const codeLines = lines.filter(isBrowserTutorCodeLine);
  const teachingQuestion = /\b(explain|teach|what\s+is|what\s+are|how\s+does|how\s+do|why)\b/.test(prompt);
  if (teachingQuestion && lines.length >= 12 && codeLines.length / lines.length > 0.55) {
    return "The model returned a code-heavy dump instead of a readable explanation.";
  }

  const withoutFencedCode = answer.replace(/```[\s\S]*?```/g, " ");
  const prose = withoutFencedCode.split(/\r?\n/)
    .filter((line) => !isBrowserTutorCodeLine(line))
    .join(" ")
    .replace(/`[^`]+`/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const proseWords = prose.match(/[a-z][a-z'-]{1,}/gi) ?? [];
  if (teachingQuestion && proseWords.length < 10) {
    return "The model response did not contain enough readable explanation.";
  }

  // Topic-aware checks for common beginner concepts already supported by CodeBot.
  const topicChecks: Array<{ question: RegExp; answer: RegExp; label: string }> = [
    { question: /\b(?:for\s+loops?|while\s+loops?|loops?|iteration|iterate)\b/, answer: /\b(?:loop|loops|iteration|iterate|iterates|iterating|range|sequence|repeat|repeats)\b/i, label: "loops" },
    { question: /\b(?:functions?|def\s+keyword|parameters?|arguments?)\b/, answer: /\b(?:function|functions|def|parameter|argument|return|call)\b/i, label: "functions" },
    { question: /\b(?:variables?|assignment)\b/, answer: /\b(?:variable|variables|assign|assignment|value|name)\b/i, label: "variables" },
    { question: /\b(?:lists?|list\s+comprehensions?|append)\b/, answer: /\b(?:list|lists|append|index|element|collection|comprehension)\b/i, label: "lists" },
    { question: /\b(?:dictionaries|dictionary|dict|key.?value)\b/, answer: /\b(?:dictionary|dictionaries|dict|key|value|mapping)\b/i, label: "dictionaries" },
    { question: /\b(?:tuples?|sets?)\b/, answer: /\b(?:tuple|tuples|set|sets|immutable|unique|collection)\b/i, label: "tuples or sets" },
    { question: /\b(?:conditions?|if\s+statement|elif|branching)\b/, answer: /\b(?:condition|conditional|if\s+statement|branch|elif|else)\b/i, label: "conditions" },
    { question: /\b(?:classes|class|objects|object.?oriented|oop)\b/, answer: /\b(?:class|classes|object|instance|__init__|self)\b/i, label: "classes and objects" },
    { question: /\b(?:recursion|recursive)\b/, answer: /\b(?:recursion|recursive|base\s+case|calls\s+itself)\b/i, label: "recursion" },
  ];

  for (const topic of topicChecks) {
    if (topic.question.test(prompt) && !topic.answer.test(prose)) {
      return `The model response did not explain the requested ${topic.label} topic.`;
    }
  }

  const asksForExample = /\b(?:example|sample\s+code|code\s+example|snippet|show\s+me\s+the\s+code)\b/.test(prompt);
  if (asksForExample) {
    const hasCodeBlock = /```[\s\S]*?```/.test(answer);
    const hasInlineCode = /`[^`]+`/.test(answer);
    const hasPythonStatement = /(?:^|\n)\s*(?:for\s+\w+\s+in\s+.+:|while\s+.+:|def\s+\w+\s*\(|class\s+\w+\s*[:(]|print\s*\(|[A-Za-z_]\w*\s*=\s*.+)/m.test(answer);
    if (!hasCodeBlock && !hasInlineCode && !hasPythonStatement) {
      return "The model response omitted the requested code example.";
    }
  }

  const asksForOutput = /\b(?:show|include|give|what\s+is|display)\b.{0,35}\b(?:output|result)\b|\boutput\b/.test(prompt);
  if (asksForOutput && !/\b(?:output|prints?|displays?|produces?|result\s+is|evaluates\s+to)\b/i.test(prose)) {
    return "The model response did not explain the requested program output.";
  }

  // Reject prose that simply repeats a long phrase even when punctuation differs.
  const words = prose.toLowerCase().match(/[a-z][a-z'-]{1,}/g) ?? [];
  if (words.length >= 35) {
    const ngrams = new Map<string, number>();
    for (let index = 0; index <= words.length - 6; index += 1) {
      const gram = words.slice(index, index + 6).join(" ");
      const count = (ngrams.get(gram) ?? 0) + 1;
      if (count >= 2) return "The model response repeated the same phrase pattern.";
      ngrams.set(gram, count);
    }
  }

  return null;
}
'@
$newPrompt = $prompt.TrimEnd() + "`r`n`r`n" + $qualityHelper

$newApi = Replace-ExactOnce $api `
    'import { buildBrowserTutorPrompt, type BrowserTutorRequest } from "./browserTutorPrompt";' `
    'import { buildBrowserTutorPrompt, getBrowserTutorQualityIssue, type BrowserTutorRequest } from "./browserTutorPrompt";' `
    'quality gate import'
$newApiBlock = @'
      const qualityIssue = getBrowserTutorQualityIssue(result.reply, request.message);
      if (qualityIssue) {
        throw new Error(`On-device answer rejected: ${qualityIssue} CODEVISUAL is using local CodeBot instead.`);
      }
      return { reply: result.reply, source: "ai", backend: result.backend };
'@
$newApi = Replace-ExactOnce $newApi `
    '      return { reply: result.reply, source: "ai", backend: result.backend };' `
    $newApiBlock.TrimEnd() `
    'browser response quality gate'


$newTests = Replace-ExactOnce $tests `
    'import { buildBrowserTutorPrompt, BROWSER_TUTOR_MODEL_ID, isRepetitiveBrowserTutorReply } from "../src/browserTutorPrompt.ts";' `
    'import { buildBrowserTutorPrompt, BROWSER_TUTOR_MODEL_ID, getBrowserTutorQualityIssue, isRepetitiveBrowserTutorReply } from "../src/browserTutorPrompt.ts";' `
    'quality gate test import'
$newTests = Replace-ExactOnce $newTests `
    'import { fileURLToPath } from "node:url";' `
    ('import { fileURLToPath } from "node:url";' + "`r`n" + 'import { getLocalTutorReply } from "../src/AITutorLogic.ts";') `
    'CodeBot fallback test import'
if (-not $newTests.Contains('import { getLocalTutorReply } from "../src/AITutorLogic.ts";')) {
    throw 'The CodeBot fallback test import was not added. No project files have been changed.'
}
$testAnchor = 'assert.equal(BROWSER_TUTOR_MODEL_ID, "onnx-community/Qwen2.5-0.5B-Instruct");'
$testCases = @'
assert.equal(BROWSER_TUTOR_MODEL_ID, "onnx-community/Qwen2.5-0.5B-Instruct");
const badLoopReply = `Here's how you think:
How do you visualize?
A Visual Workspace
Where we put visual space
And Visual Layout
We define Visual Space
const output = render(frame, scene);
cache.set(output.key, output);
class ExecutionEngine:
    def __init__(self, runtime):
        self.runtime = runtime
    async def run(self, program):
        state = await self.prepare(program)
        while state.has_next():
            instruction = state.next()
            await self.step(instruction)
        return state.result
renderer.update(scene.graph);
return state.commit();`;
assert.ok(getBrowserTutorQualityIssue(
  badLoopReply,
  "Explain Python for loops with a simple code example and show the output."
), "irrelevant code-dump output must be rejected and sent to the CodeBot fallback");
const validLoopReply = `A for loop repeats a block of Python code for each item in an iterable sequence. The range() function is a convenient way to generate a sequence of numbers.\n\n\`\`\`python\nfor number in range(3):\n    print(number)\n\`\`\`\n\nOutput: This prints 0, 1, and 2.`;
assert.equal(getBrowserTutorQualityIssue(
  validLoopReply,
  "Explain Python for loops with a simple code example and show the output."
), null, "a clear on-topic example with output should pass the quality gate");
const codeBotLoopReply = getLocalTutorReply(
  "",
  "Explain Python for loops with a simple code example and show the output.",
  "",
  "Editor context was not shared",
  "Home dashboard"
);
assert.match(codeBotLoopReply, /A `for` loop visits items in a sequence/);
assert.match(codeBotLoopReply, /This prints 0, 1, and 2/);
'@
$newTests = Replace-ExactOnce $newTests $testAnchor $testCases 'semantic quality regression tests'
$newTestAssertion = @'
assert.match(apiSource, /getLocalTutorReply/);
assert.match(apiSource, /getBrowserTutorQualityIssue\(result\.reply, request\.message\)/, "model output must pass the quality gate before being labelled as AI");
'@
$newTests = Replace-ExactOnce $newTests `
    'assert.match(apiSource, /getLocalTutorReply/);' `
    $newTestAssertion.TrimEnd() `
    'hybrid quality-gate wiring assertion'


# Make a timestamped source backup before writing.
$backupRoot = Join-Path $ProjectRoot 'CODEVISUAL-Backups'
New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backup = Join-Path $backupRoot "Hybrid-AI-Semantic-Quality-Gate-$stamp"
New-Item -ItemType Directory -Path $backup -Force | Out-Null
Copy-Item -LiteralPath $promptPath -Destination (Join-Path $backup 'browserTutorPrompt.ts')
Copy-Item -LiteralPath $apiPath -Destination (Join-Path $backup 'aiTutorApi.ts')
Copy-Item -LiteralPath $testPath -Destination (Join-Path $backup 'test-browser-tutor.mjs')

$writeAttempted = $false
try {
    $writeAttempted = $true
    Write-Utf8NoBom $promptPath $newPrompt
    Write-Utf8NoBom $apiPath $newApi
    Write-Utf8NoBom $testPath $newTests

    Write-Host "`n===== SEMANTIC QUALITY GATE TEST =====" -ForegroundColor Cyan
    & npm.cmd run test:browser-tutor
    if ($LASTEXITCODE -ne 0) { throw 'Browser Tutor semantic quality tests failed.' }

    Write-Host "`n===== EXISTING AI TUTOR API TEST =====" -ForegroundColor Cyan
    & npm.cmd run test:ai-tutor-api
    if ($LASTEXITCODE -ne 0) { throw 'Existing AI Tutor API tests failed.' }

    Write-Host "`n===== ESLINT =====" -ForegroundColor Cyan
    & npm.cmd run lint
    if ($LASTEXITCODE -ne 0) { throw 'ESLint failed.' }

    Write-Host "`n===== PRODUCTION BUILD =====" -ForegroundColor Cyan
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Production build failed.' }

    Write-Host "`nSUCCESS: generated browser answers are now checked before acceptance." -ForegroundColor Green
    Write-Host "Invalid or off-topic answers will use the existing local CodeBot fallback."
    Write-Host "Backup: $backup" -ForegroundColor Green
    Write-Host "No model weights, Ollama installation, API credentials, or .env files were changed."
}
catch {
    Write-Host "`nVALIDATION FAILED: $($_.Exception.Message)" -ForegroundColor Red
    if ($writeAttempted) {
        Copy-Item -LiteralPath (Join-Path $backup 'browserTutorPrompt.ts') -Destination $promptPath -Force
        Copy-Item -LiteralPath (Join-Path $backup 'aiTutorApi.ts') -Destination $apiPath -Force
        Copy-Item -LiteralPath (Join-Path $backup 'test-browser-tutor.mjs') -Destination $testPath -Force
        Write-Host 'The three modified source files were restored from backup.' -ForegroundColor Yellow
    }
    throw
}

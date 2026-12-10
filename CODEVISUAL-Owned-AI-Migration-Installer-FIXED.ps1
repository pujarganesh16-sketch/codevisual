[CmdletBinding()]
param(
    [string]$ProjectRoot = 'C:\Users\pujar\codevisual'
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = [System.IO.Path]::GetFullPath($ProjectRoot)

function Read-Text([string]$Path) {
    return ([System.IO.File]::ReadAllText($Path)).Replace("`r`n", "`n").Replace("`r", "`n")
}

function Write-Text([string]$Path, [string]$Content) {
    $encoding = [System.Text.UTF8Encoding]::new($false)
    [System.IO.File]::WriteAllText($Path, $Content, $encoding)
}

function Replace-ExactOnce {
    param(
        [string]$Text,
        [string]$Old,
        [string]$New,
        [string]$Label
    )
    $count = ([regex]::Matches($Text, [regex]::Escape($Old))).Count
    if ($count -ne 1) {
        throw "Preflight failed for '$Label': expected exactly one match, found $count. No project files have been changed."
    }
    return $Text.Replace($Old, $New)
}

function Invoke-NpmChecked {
    param([string[]]$Arguments, [string]$Label)
    Write-Host "`n===== $Label =====" -ForegroundColor Cyan
    & npm.cmd @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Label failed with exit code $LASTEXITCODE."
    }
}

if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) {
    throw "CODEVISUAL project folder not found: $ProjectRoot"
}
Set-Location -LiteralPath $ProjectRoot

$requiredFiles = @(
    'package.json', 'package-lock.json', 'src\AITutor.tsx', 'src\GlobalAITutor.tsx',
    'src\AITutorLogic.ts', 'src\aiTutorApi.ts', 'src\browserTutor.ts',
    'src\browserTutor.worker.ts', 'src\browserTutorPrompt.ts',
    'api\tutor.ts', 'api\tutorKnowledge.ts', 'vite.config.ts',
    'tsconfig.api.json', 'tsconfig.app.json', 'eslint.config.js', '.env.example'
)
foreach ($relative in $requiredFiles) {
    if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot $relative) -PathType Leaf)) {
        throw "Required source file is missing: $relative. No project files have been changed."
    }
}
$plannedNewFiles = @(
    'src\ownedTutorKnowledge.ts', 'src\ownedTutorClassifier.ts',
    'src\ownedTutorEngine.ts', 'scripts\test-owned-tutor.mjs'
)
foreach ($relative in $plannedNewFiles) {
    if (Test-Path -LiteralPath (Join-Path $ProjectRoot $relative)) {
        throw "A planned CODEVISUAL Owned AI file already exists: $relative. No existing file will be overwritten."
    }
}

$apiFiles = @(Get-ChildItem -LiteralPath (Join-Path $ProjectRoot 'api') -File | ForEach-Object { $_.Name } | Sort-Object)
$expectedApiFiles = @('tutor.ts', 'tutorKnowledge.ts')
if (($apiFiles -join '|') -ne ($expectedApiFiles -join '|')) {
    throw "The api directory has unexpected files: $($apiFiles -join ', '). Refusing to delete an API directory that may contain unrelated functionality. No files changed."
}

$appTsconfigCheck = Read-Text (Join-Path $ProjectRoot 'tsconfig.app.json')
if ($appTsconfigCheck -notmatch '"allowImportingTsExtensions"\s*:\s*true') {
    throw 'The app TypeScript configuration does not allow explicit .ts imports used by the native Node regression tests. No files changed.'
}

$package = Get-Content -LiteralPath (Join-Path $ProjectRoot 'package.json') -Raw | ConvertFrom-Json
if ($package.name -ne 'codevisual') {
    throw 'package.json does not identify the expected CODEVISUAL project. No files changed.'
}
foreach ($dependency in @('openai', '@huggingface/transformers')) {
    if (-not $package.dependencies.PSObject.Properties[$dependency]) {
        throw "Expected legacy dependency '$dependency' was not found. Source differs from the inspected project. No files changed."
    }
}

# Read all targets and build the complete migration in memory before touching disk.
$aiTutorPath = Join-Path $ProjectRoot 'src\AITutor.tsx'
$globalTutorPath = Join-Path $ProjectRoot 'src\GlobalAITutor.tsx'
$logicPath = Join-Path $ProjectRoot 'src\AITutorLogic.ts'
$aiTutor = Read-Text $aiTutorPath
$globalTutor = Read-Text $globalTutorPath
$logic = Read-Text $logicPath
$vitePath = Join-Path $ProjectRoot 'vite.config.ts'
$vite = Read-Text $vitePath
$eslintPath = Join-Path $ProjectRoot 'eslint.config.js'
$eslint = Read-Text $eslintPath
$packagePath = Join-Path $ProjectRoot 'package.json'
$lockPath = Join-Path $ProjectRoot 'package-lock.json'
# package-lock.json is intentionally handled by npm, not PowerShell ConvertFrom-Json.
# Windows PowerShell 5.1 treats JSON object keys case-insensitively and can reject valid npm lockfiles.
$environmentFiles = @(Get-ChildItem -LiteralPath $ProjectRoot -File -Force |
    Where-Object { $_.Name -match '^\.env(?:\.|$)' -and $_.Name -ne '.env.example' } |
    Select-Object -ExpandProperty Name)

$aiTutor = Replace-ExactOnce $aiTutor `
    'import { askTutorHybrid, supportsOnDeviceTutor, type TutorChatMessage, type TutorLevel, type TutorRequest } from "./aiTutorApi";' `
    'import { askOwnedTutor, type TutorChatMessage, type TutorLevel, type TutorRequest } from "./ownedTutorEngine";' `
    'dedicated tutor module import'
$aiTutor = Replace-ExactOnce $aiTutor 'const initialBrowserTutorSupport = supportsOnDeviceTutor();' 'const initialBrowserTutorSupport = true;' 'dedicated tutor readiness initialization'
$aiTutor = Replace-ExactOnce $aiTutor @'
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(initialBrowserTutorSupport);
  const [modelStatus, setModelStatus] = useState(initialBrowserTutorSupport
    ? "On-device AI is ready to download when you ask your first question."
    : "This browser cannot run the model. Local CodeBot will answer instead.");
'@ @'
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(initialBrowserTutorSupport);
  const [modelStatus, setModelStatus] = useState("CODEVISUAL Owned AI is ready. It runs entirely in this browser.");
'@ 'dedicated tutor status copy'
$aiTutor = Replace-ExactOnce $aiTutor 'askTutorHybrid(' 'askOwnedTutor(' 'dedicated tutor engine invocation'
$aiTutor = Replace-ExactOnce $aiTutor @'
      setModelStatus(result.source === "ai"
        ? `On-device AI ready · ${result.backend === "webgpu" ? "WebGPU acceleration" : "WebAssembly CPU"}`
        : `Local CodeBot fallback active · ${result.fallbackReason ?? "on-device model unavailable"}`);
'@ @'
      setModelStatus("CODEVISUAL Owned AI ready · running locally in this browser");
'@ 'dedicated tutor result status'
$aiTutor = Replace-ExactOnce $aiTutor 'ON-DEVICE AI AVAILABLE' 'CODEVISUAL OWN AI READY' 'dedicated tutor status badge'
$aiTutor = Replace-ExactOnce $aiTutor 'LOCAL CODEBOT FALLBACK' 'CODEVISUAL LOCAL ENGINE' 'dedicated tutor fallback badge'
$aiTutor = Replace-ExactOnce $aiTutor 'CHECKING BROWSER AI' 'CODEVISUAL OWN AI READY' 'dedicated tutor checking badge'
$aiTutor = Replace-ExactOnce $aiTutor 'Include this editor code in the on-device AI prompt.' 'Allow CODEVISUAL to inspect the current editor code.' 'dedicated tutor code consent'
$aiTutor = Replace-ExactOnce $aiTutor 'Your question and chat history are processed in this browser. Editor code is included only when you enable the option above. Model files download from the model publisher on first use; your prompts are not sent to that publisher.' 'Your question and chat history stay in this browser. Editor code is included only when you enable the option above. CODEVISUAL uses its own bundled knowledge and local teaching engine; no model weights are downloaded and no AI server is contacted.' 'dedicated tutor privacy copy'
$aiTutor = Replace-ExactOnce $aiTutor 'Local rule-based analysis' 'CODEVISUAL local code analysis' 'dedicated tutor analysis label'
$aiTutor = $aiTutor.Replace('CodeBot', 'CODEVISUAL Owned AI')
$aiTutor = $aiTutor.Replace('On-device AI', 'CODEVISUAL Owned AI')
$aiTutor = $aiTutor.Replace('on-device AI', 'CODEVISUAL Owned AI')
$aiTutor = $aiTutor.Replace('initialBrowserTutorSupport', 'initialOwnedTutorReady')
$aiTutor = $aiTutor.Replace('The on-device tutor request timed out.', 'The CODEVISUAL tutor request timed out.')
$aiTutor = $aiTutor.Replace('The on-device AI request did not complete.', 'The CODEVISUAL tutor request did not complete.')
$aiTutor = $aiTutor.Replace('The on-device AI could not complete this request.', 'The CODEVISUAL tutor could not complete this request.')

$globalTutor = Replace-ExactOnce $globalTutor `
    'import { askTutorHybrid, supportsOnDeviceTutor, type TutorLevel, type TutorRequest } from "./aiTutorApi";' `
    'import { askOwnedTutor, type TutorLevel, type TutorRequest } from "./ownedTutorEngine";' `
    'floating tutor module import'
$globalTutor = Replace-ExactOnce $globalTutor 'const initialBrowserTutorSupport = supportsOnDeviceTutor();' 'const initialBrowserTutorSupport = true;' 'floating tutor readiness initialization'
$globalTutor = Replace-ExactOnce $globalTutor @'
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(initialBrowserTutorSupport);
  const [modelStatus, setModelStatus] = useState(initialBrowserTutorSupport
    ? "On-device AI supported · model downloads on first question"
    : "Local CodeBot fallback ready · this browser cannot run the model");
'@ @'
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(initialBrowserTutorSupport);
  const [modelStatus, setModelStatus] = useState("CODEVISUAL Owned AI ready · browser-only execution");
'@ 'floating tutor status copy'
$globalTutor = Replace-ExactOnce $globalTutor 'askTutorHybrid(' 'askOwnedTutor(' 'floating tutor engine invocation'
$globalTutor = Replace-ExactOnce $globalTutor @'
      setModelStatus(result.source === "ai"
        ? `On-device AI ready · ${result.backend === "webgpu" ? "WebGPU acceleration" : "WebAssembly CPU"}`
        : `Local CodeBot fallback active · ${result.fallbackReason ?? "on-device model unavailable"}`);
'@ @'
      setModelStatus("CODEVISUAL Owned AI ready · running locally in this browser");
'@ 'floating tutor result status'
$globalTutor = Replace-ExactOnce $globalTutor 'Local CodeBot · rule-based' 'CODEVISUAL local analysis' 'floating tutor local source label'
$globalTutor = Replace-ExactOnce $globalTutor 'On-device AI</span>' 'CODEVISUAL Owned AI</span>' 'floating tutor AI source label'
$globalTutor = $globalTutor.Replace('The AI tutor request timed out.', 'The CODEVISUAL tutor request timed out.')
$globalTutor = $globalTutor.Replace('The on-device AI could not complete this request.', 'The CODEVISUAL tutor could not complete this request.')
$globalTutor = $globalTutor.Replace('use the local, rule-based CodeBot fallback.', 'use CODEVISUAL local code analysis.')
$globalTutor = $globalTutor.Replace('Use local CodeBot', 'Use CODEVISUAL analysis')
$globalTutor = $globalTutor.Replace('getLocalTutorReply', 'getOwnedCodeAnalysisReply')
$globalTutor = $globalTutor.Replace('CodeBot', 'CODEVISUAL Owned AI')
$globalTutor = $globalTutor.Replace('On-device AI', 'CODEVISUAL Owned AI')
$globalTutor = $globalTutor.Replace('on-device AI', 'CODEVISUAL Owned AI')
$globalTutor = $globalTutor.Replace('initialBrowserTutorSupport', 'initialOwnedTutorReady')
$logic = Replace-ExactOnce $logic 'export function getLocalTutorReply(' 'export function getOwnedCodeAnalysisReply(' 'local code analysis function rename'
$logic = $logic.Replace('CodeBot', 'CODEVISUAL Owned AI')

# Remove the only old browser-model exclusion from Vite configuration.
$vite = Replace-ExactOnce $vite "    exclude: ['pyodide', '@huggingface/transformers']," "    exclude: ['pyodide']," 'Vite model dependency exclusion'

# Remove obsolete API lint configuration; other lint rules are retained.
$apiLintBlock = @'
  {
    files: ['api/**/*.ts'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        project: './tsconfig.api.json',
        tsconfigRootDir: process.cwd(),
      },
    },
  },
'@
if ($eslint.Contains($apiLintBlock)) {
    $eslint = $eslint.Replace($apiLintBlock, '')
}

# Prepare package metadata without changing dependencies until all source edits are ready.
$package.scripts.build = 'tsc -b && vite build'
$package.dependencies.PSObject.Properties.Remove('openai')
$package.dependencies.PSObject.Properties.Remove('@huggingface/transformers')
$package.scripts | Add-Member -NotePropertyName 'test:owned-tutor' -NotePropertyValue 'node --experimental-strip-types scripts/test-owned-tutor.mjs' -Force
foreach ($scriptName in @('dev:vercel', 'test:ai-tutor-api', 'test:browser-tutor', 'test:ai-tutor-evals')) {
    $package.scripts.PSObject.Properties.Remove($scriptName)
}
# npm will reconcile the package lock after package.json is updated.
$packageJsonNew = $package | ConvertTo-Json -Depth 100

# The package-lock is reconciled later by npm itself in offline mode. This preserves
# npm's exact lockfile schema and avoids PowerShell 5.1's case-insensitive JSON-key limitation.

# If the root solution references the separate API project, remove only that reference.
$rootTsconfigPath = Join-Path $ProjectRoot 'tsconfig.json'
$rootTsconfigNew = $null
if (Test-Path -LiteralPath $rootTsconfigPath) {
    $rootTsconfig = Read-Text $rootTsconfigPath
    if ($rootTsconfig -match 'tsconfig\.api\.json') {
        try {
            $rootObject = $rootTsconfig | ConvertFrom-Json
            if ($null -eq $rootObject.references) {
                throw 'The API tsconfig name appears outside a references array.'
            }
            $rootObject.references = @($rootObject.references | Where-Object { $_.path -notmatch 'tsconfig\.api\.json' })
            $rootTsconfigNew = $rootObject | ConvertTo-Json -Depth 50
        } catch {
            throw "Could not safely remove the API project reference from tsconfig.json: $($_.Exception.Message). No project files have been changed."
        }
    }
}

# Check the knowledge migration comment anchor before copying the source into the app.
$knowledgeSourcePath = Join-Path $ProjectRoot 'api\tutorKnowledge.ts'
$knowledgeSource = Read-Text $knowledgeSourcePath
$knowledgeSource = [regex]::Replace($knowledgeSource, '(?m)^// A deliberately compact, curated index\. Retrieval sends only the most relevant\r?\n// entries to the model instead of copying the entire knowledge base into prompts\.', '// CODEVISUAL-owned Python knowledge. This content is bundled with the app and retrieved locally.', 1)

# Create the first-party intent model and tutoring engine source.
$ownedClassifier = @'
export type OwnedTutorIntent =
  | "greeting"
  | "capabilities"
  | "explain_concept"
  | "debug_code"
  | "review_code"
  | "follow_up"
  | "unknown";

type TrainingExample = { intent: Exclude<OwnedTutorIntent, "unknown">; text: string };
type IntentModel = { classify: (text: string) => OwnedTutorIntent; vocabularySize: number; examples: number };

// First-party training examples authored for CODEVISUAL. The classifier trains
// locally at module initialization and ships no downloaded or pretrained weights.
const TRAINING_EXAMPLES: TrainingExample[] = [
  ...["hello", "hi there", "hey tutor", "good morning", "good afternoon", "good evening", "how are you"].map((text) => ({ intent: "greeting" as const, text })),
  ...["what can you do", "who are you", "show your capabilities", "help me use this tutor", "what topics can you teach"].map((text) => ({ intent: "capabilities" as const, text })),
  ...[
    "explain python for loops", "what is a while loop", "teach me python functions", "explain variables and assignment",
    "how do python lists work", "show me dictionary examples", "what is recursion", "explain classes and objects",
    "teach me exception handling", "how does list comprehension work", "explain binary search", "show a sorting algorithm",
    "what are tuples in python", "explain python operators", "how do conditions work", "give me a simple code example",
    "explain the output of this concept", "teach me iterators and generators", "what is a set", "explain modules and imports"
  ].map((text) => ({ intent: "explain_concept" as const, text })),
  ...[
    "why does my code raise name error", "debug this python traceback", "fix the syntax error", "why is this program crashing",
    "explain this type error", "find the bug in my code", "why does this code produce the wrong output",
    "help me fix an indentation error", "what caused this exception", "debug my python program"
  ].map((text) => ({ intent: "debug_code" as const, text })),
  ...[
    "review my python code", "suggest improvements to this program", "make my code cleaner", "refactor this function",
    "check my code quality", "how can I optimize this code", "review this solution for readability"
  ].map((text) => ({ intent: "review_code" as const, text })),
  ...[
    "show another example", "explain that more simply", "can you explain more", "why does that happen",
    "walk through it step by step", "give me a practice exercise", "what should I learn next", "can you clarify the previous answer"
  ].map((text) => ({ intent: "follow_up" as const, text })),
];

function tokenize(text: string): string[] {
  return text.toLowerCase().normalize("NFKD").match(/[a-z][a-z0-9_+#.-]*/g) ?? [];
}

/** Train a compact multinomial Naive Bayes intent classifier from first-party examples. */
export function trainOwnedIntentModel(examples: TrainingExample[] = TRAINING_EXAMPLES): IntentModel {
  if (examples.length === 0) throw new Error("The owned tutor needs at least one training example.");
  const documentCounts = new Map<string, number>();
  const tokenCounts = new Map<string, Map<string, number>>();
  const totals = new Map<string, number>();
  const vocabulary = new Set<string>();

  for (const example of examples) {
    const intent = example.intent;
    documentCounts.set(intent, (documentCounts.get(intent) ?? 0) + 1);
    const counts = tokenCounts.get(intent) ?? new Map<string, number>();
    for (const token of tokenize(example.text)) {
      vocabulary.add(token);
      counts.set(token, (counts.get(token) ?? 0) + 1);
      totals.set(intent, (totals.get(intent) ?? 0) + 1);
    }
    tokenCounts.set(intent, counts);
  }

  const classes = [...documentCounts.keys()];
  const totalDocuments = examples.length;
  const vocabularySize = Math.max(1, vocabulary.size);

  return {
    vocabularySize,
    examples: examples.length,
    classify(text: string): OwnedTutorIntent {
      const tokens = tokenize(text);
      const knownTokens = tokens.filter((token) => vocabulary.has(token));
      if (knownTokens.length === 0) return "unknown";

      let winner: string = "unknown";
      let winningScore = Number.NEGATIVE_INFINITY;
      for (const intent of classes) {
        const prior = Math.log((documentCounts.get(intent) ?? 0) / totalDocuments);
        const counts = tokenCounts.get(intent)!;
        const denominator = (totals.get(intent) ?? 0) + vocabularySize;
        let score = prior;
        for (const token of knownTokens) {
          score += Math.log(((counts.get(token) ?? 0) + 1) / denominator);
        }
        if (score > winningScore) {
          winningScore = score;
          winner = intent;
        }
      }
      return winner as OwnedTutorIntent;
    },
  };
}

const OWNED_INTENT_MODEL = trainOwnedIntentModel();

export function classifyOwnedTutorIntent(text: string): OwnedTutorIntent {
  return OWNED_INTENT_MODEL.classify(text);
}

export function getOwnedIntentModelInfo(): { trainingExamples: number; vocabularySize: number } {
  return {
    trainingExamples: OWNED_INTENT_MODEL.examples,
    vocabularySize: OWNED_INTENT_MODEL.vocabularySize,
  };
}
'@

$ownedEngine = @'
import { getOwnedCodeAnalysisReply } from "./AITutorLogic.ts";
import { classifyOwnedTutorIntent, type OwnedTutorIntent } from "./ownedTutorClassifier.ts";
import { retrievePythonKnowledge, type PythonKnowledgeEntry } from "./ownedTutorKnowledge.ts";

export type TutorRole = "user" | "assistant";
export type TutorLevel = "beginner" | "intermediate" | "advanced";
export type TutorChatMessage = { role: TutorRole; text: string };
export type TutorRequest = {
  message: string;
  history: TutorChatMessage[];
  level: TutorLevel;
  includeCode: boolean;
  context?: { page?: string; code?: string; output?: string; status?: string };
};
export type OwnedTutorFallbackContext = {
  code: string;
  output: string;
  status: string;
  workspace: string;
};
export type OwnedTutorResult = { reply: string; source: "ai" };

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("The CODEVISUAL tutor request was cancelled.", "AbortError");
}

function formatLesson(entry: PythonKnowledgeEntry, level: TutorLevel, question: string): string {
  const parts = [
    `## ${entry.title}`,
    `**What it is**\n${entry.definition}`,
    `**Why it matters**\n${entry.purpose}`,
  ];

  if (level === "advanced") {
    parts.push(`**How it works**\n${entry.mechanism}`);
    parts.push(`**Technical detail**\n${entry.advanced}`);
  } else {
    parts.push(`**How it works**\n${entry.mechanism}`);
  }

  if (entry.syntax && /syntax|how to write|structure|format/i.test(question)) {
    parts.push(`**Syntax**\n\`\`\`python\n${entry.syntax}\n\`\`\``);
  }

  if (entry.example.trim()) {
    parts.push(`**Example**\n\`\`\`python\n${entry.example}\n\`\`\``);
    parts.push(`**Expected output**\n\`\`\`text\n${entry.expectedOutput}\n\`\`\``);
  }

  if (level !== "beginner" || /mistake|common error|avoid|pitfall/i.test(question)) {
    parts.push(`**Common mistakes**\n${entry.commonMistakes}`);
  }
  if (level === "advanced") parts.push(`**Related concepts**\n${entry.related}`);
  parts.push("Try changing one value in the example and predicting the output before running it.");
  return parts.join("\n\n");
}

function getPreviousTopic(history: TutorChatMessage[]): string {
  return [...history].reverse().find((item) => item.role === "user" && item.text.trim())?.text ?? "";
}

function isCodeSpecificQuestion(question: string): boolean {
  return /\b(my code|this code|current code|this program|my program|this snippet|traceback|error|exception|debug|review my code|improve my code|line \d+)\b/i.test(question);
}

function buildOwnedReply(
  request: TutorRequest,
  context: OwnedTutorFallbackContext,
): string {
  const question = request.message.trim();
  const intent: OwnedTutorIntent = classifyOwnedTutorIntent(question);
  const code = request.includeCode ? (request.context?.code ?? context.code) : "";
  const output = request.includeCode ? (request.context?.output ?? context.output) : "";
  const status = request.includeCode ? (request.context?.status ?? context.status) : "Editor context was not shared";
  const workspace = request.context?.page ?? context.workspace;

  if (intent === "greeting") {
    return "Hello! I’m CODEVISUAL’s own Python learning tutor. I run entirely in this browser using our locally trained intent model, our curated programming knowledge, and our code-analysis logic. What Python topic would you like to learn?";
  }

  if (intent === "capabilities") {
    return "I’m CODEVISUAL Owned AI. I can explain the Python topics in our knowledge base, provide examples and expected output, answer follow-up questions using this conversation, and inspect code or execution output when you explicitly share it. I run locally in this browser; I do not call an AI server or download a third-party model. My current reasoning is a compact trained intent classifier combined with verified lessons and deterministic code analysis—not a general-purpose generative LLM.";
  }

  if (code.trim() && (intent === "debug_code" || intent === "review_code" || isCodeSpecificQuestion(question))) {
    return getOwnedCodeAnalysisReply(code, question, output, status, workspace);
  }

  let retrievalQuestion = question;
  if (intent === "follow_up") {
    const previousTopic = getPreviousTopic(request.history);
    if (previousTopic) retrievalQuestion = `${previousTopic} ${question}`;
  }

  const matches = retrievePythonKnowledge(retrievalQuestion, 3);
  const bestMatch = matches[0];
  if (bestMatch) return formatLesson(bestMatch, request.level, question);

  if (code.trim()) {
    return getOwnedCodeAnalysisReply(code, question, output, status, workspace);
  }

  return getOwnedCodeAnalysisReply("", question, "", "No editor context was shared", workspace);
}

/**
 * CODEVISUAL's first-party browser-only tutoring engine. It uses a compact
 * classifier trained from bundled first-party examples plus the local Python
 * knowledge base and deterministic code analysis. It performs no network calls,
 * downloads no model weights, and starts no inference server.
 */
export async function askOwnedTutor(
  request: TutorRequest,
  fallbackContext: OwnedTutorFallbackContext,
  onStatus?: (status: string) => void,
  signal?: AbortSignal,
): Promise<OwnedTutorResult> {
  throwIfAborted(signal);
  onStatus?.("CODEVISUAL Owned AI · reasoning locally in this browser");
  await Promise.resolve();
  throwIfAborted(signal);
  const reply = buildOwnedReply(request, fallbackContext);
  throwIfAborted(signal);
  if (!reply.trim()) throw new Error("CODEVISUAL Owned AI could not produce a verified response.");
  return { reply, source: "ai" };
}
'@

$ownedTest = @'
import assert from "node:assert/strict";
import { classifyOwnedTutorIntent, getOwnedIntentModelInfo } from "../src/ownedTutorClassifier.ts";
import { retrievePythonKnowledge } from "../src/ownedTutorKnowledge.ts";
import { askOwnedTutor } from "../src/ownedTutorEngine.ts";

const modelInfo = getOwnedIntentModelInfo();
assert.ok(modelInfo.trainingExamples >= 35, "the first-party intent model should have a meaningful starter corpus");
assert.ok(modelInfo.vocabularySize >= 40, "the intent model should learn a useful vocabulary");

assert.equal(classifyOwnedTutorIntent("Hello CODEVISUAL"), "greeting");
assert.equal(classifyOwnedTutorIntent("Explain Python for loops with a simple example"), "explain_concept");
assert.equal(classifyOwnedTutorIntent("Why does my code raise a NameError?"), "debug_code");
assert.equal(classifyOwnedTutorIntent("Please review my Python code"), "review_code");
assert.equal(classifyOwnedTutorIntent("Show another example"), "follow_up");
assert.equal(classifyOwnedTutorIntent("qzxv blorpt frandizzle"), "unknown");

const lessons = retrievePythonKnowledge("Explain Python for loops with a simple code example and show output", 3);
assert.ok(lessons.length > 0, "the local knowledge base should find a lesson for Python for loops");
assert.match(lessons[0].title, /loop|iteration/i);
assert.match(lessons[0].example, /for\s+\w+\s+in/);
assert.ok(lessons[0].expectedOutput.trim().length > 0, "the lesson should include a verifiable expected output");

const functionLessons = retrievePythonKnowledge("teach me Python functions and parameters", 3);
assert.ok(functionLessons.some((lesson) => /function/i.test(lesson.title)));

const loopAnswer = await askOwnedTutor({
  message: "Explain Python for loops with a simple code example and show the output.",
  history: [], level: "beginner", includeCode: false,
}, { code: "", output: "", status: "Ready", workspace: "AI Python Tutor" });
assert.equal(loopAnswer.source, "ai");
assert.match(loopAnswer.reply, /Loops and iteration/);
assert.match(loopAnswer.reply, /for number in range\(3\)/);
assert.match(loopAnswer.reply, /Expected output[\s\S]*0\n1\n2/);

const codeAnswer = await askOwnedTutor({
  message: "Explain this code.", history: [], level: "beginner", includeCode: true,
  context: { page: "Python Studio", code: "for number in range(3):\n    print(number)" },
}, { code: "for number in range(3):\n    print(number)", output: "", status: "Ready", workspace: "Python Studio" });
assert.match(codeAnswer.reply, /inspected the code/i);

console.log("CODEVISUAL Owned AI regression tests passed.");
console.log(`First-party training examples: ${modelInfo.trainingExamples}; vocabulary: ${modelInfo.vocabularySize}.`);
console.log("Loop explanation, correct runnable example, expected output, conversation classification, and opt-in code context passed.");
console.log("No network request or external model provider was used by these tests.");
'@

# Ensure the edited package metadata remains serializable before any project files are changed.
$null = $package | ConvertTo-Json -Depth 100

# Determine the complete backup set, including local environment files without printing their contents.
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupRoot = Join-Path $ProjectRoot "CODEVISUAL-Backups\Owned-AI-Migration-$timestamp"
$backupFiles = @(
    'package.json', 'package-lock.json', 'vite.config.ts', 'eslint.config.js', '.env.example',
    'tsconfig.api.json', 'tsconfig.json',
    'src\AITutor.tsx', 'src\GlobalAITutor.tsx', 'src\AITutorLogic.ts', 'src\aiTutorApi.ts',
    'src\browserTutor.ts', 'src\browserTutor.worker.ts', 'src\browserTutorPrompt.ts',
    'api\tutor.ts', 'api\tutorKnowledge.ts',
    'AI-TUTOR-SETUP.md', 'BROWSER-AI-MODEL-REVIEW.md',
    'scripts\test-ai-tutor-api.mjs', 'scripts\test-browser-tutor.mjs', 'scripts\validate-ai-tutor-evals.mjs',
    '.gitignore'
)
foreach ($envFile in $environmentFiles) { $backupFiles += $envFile }
$backupFiles = @($backupFiles | Where-Object { Test-Path -LiteralPath (Join-Path $ProjectRoot $_) -PathType Leaf } | Sort-Object -Unique)

New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
foreach ($relative in $backupFiles) {
    $source = Join-Path $ProjectRoot $relative
    $destination = Join-Path $backupRoot $relative
    New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
    Copy-Item -LiteralPath $source -Destination $destination -Force
}

# Add ignore rules for backups and local secrets without replacing existing project rules.
$gitignorePath = Join-Path $ProjectRoot '.gitignore'
$gitignoreOld = if (Test-Path $gitignorePath) { Read-Text $gitignorePath } else { '' }
$gitignoreNew = $gitignoreOld
foreach ($rule in @('CODEVISUAL-Backups/', '.env', '.env.*', '!.env.example')) {
    if ($gitignoreNew -notmatch ('(?m)^' + [regex]::Escape($rule) + '$')) {
        if ($gitignoreNew.Length -gt 0 -and -not $gitignoreNew.EndsWith("`n")) { $gitignoreNew += "`r`n" }
        $gitignoreNew += $rule + "`r`n"
    }
}

# Snapshot new files so rollback can remove them if any validation fails.
$newFiles = @(
    'src\ownedTutorKnowledge.ts', 'src\ownedTutorClassifier.ts',
    'src\ownedTutorEngine.ts', 'scripts\test-owned-tutor.mjs'
)
$deletedFiles = @(
    'src\aiTutorApi.ts', 'src\browserTutor.ts', 'src\browserTutor.worker.ts', 'src\browserTutorPrompt.ts',
    'api\tutor.ts', 'api\tutorKnowledge.ts',
    'AI-TUTOR-SETUP.md', 'BROWSER-AI-MODEL-REVIEW.md',
    'scripts\test-ai-tutor-api.mjs', 'scripts\test-browser-tutor.mjs', 'scripts\validate-ai-tutor-evals.mjs',
    'tsconfig.api.json'
)
$envOriginals = @{}
$envNamesRemoved = New-Object System.Collections.Generic.List[string]
foreach ($envFile in $environmentFiles) {
    $envPath = Join-Path $ProjectRoot $envFile
    $envContent = Read-Text $envPath
    $envOriginals[$envFile] = $envContent
}

try {
    Write-Host "`n===== CODEVISUAL OWNED AI MIGRATION =====" -ForegroundColor Cyan
    Write-Host "Project: $ProjectRoot"
    Write-Host "Backup:  $backupRoot"
    Write-Host "The migration does not read, print, or transmit secret values."

    # Preserve the curated Python knowledge in the browser application before deleting the API folder.
    Write-Text (Join-Path $ProjectRoot 'src\ownedTutorKnowledge.ts') $knowledgeSource
    Write-Text (Join-Path $ProjectRoot 'src\ownedTutorClassifier.ts') $ownedClassifier
    Write-Text (Join-Path $ProjectRoot 'src\ownedTutorEngine.ts') $ownedEngine
    Write-Text (Join-Path $ProjectRoot 'scripts\test-owned-tutor.mjs') $ownedTest

    Write-Text $aiTutorPath $aiTutor
    Write-Text $globalTutorPath $globalTutor
    Write-Text $logicPath $logic
    Write-Text $vitePath $vite
    Write-Text $eslintPath $eslint
    Write-Text $packagePath $packageJsonNew
    Write-Text $gitignorePath $gitignoreNew
    Write-Text (Join-Path $ProjectRoot '.env.example') @'
# CODEVISUAL Owned AI runs entirely in the browser.
# No API credentials, external model files, or hosted inference service are required.
'@
    if ($null -ne $rootTsconfigNew) { Write-Text $rootTsconfigPath $rootTsconfigNew }

    # Remove only legacy AI-related variables. Other local environment settings are preserved.
    $oldEnvPattern = '^(\s*)(OPENAI_[A-Z0-9_]+|OLLAMA_[A-Z0-9_]+|AI_TUTOR_[A-Z0-9_]+|UPSTASH_REDIS_REST_[A-Z0-9_]+)(\s*=.*)$'
    foreach ($envFile in @($envOriginals.Keys)) {
        $envPath = Join-Path $ProjectRoot $envFile
        $lines = [System.IO.File]::ReadAllLines($envPath)
        $kept = New-Object System.Collections.Generic.List[string]
        foreach ($line in $lines) {
            if ($line -match $oldEnvPattern) {
                $name = $Matches[2]
                if (-not $envNamesRemoved.Contains($name)) { $envNamesRemoved.Add($name) }
            } else {
                $kept.Add($line)
            }
        }
        Write-Text $envPath ($kept -join [Environment]::NewLine)
    }

    # Delete the old model, hybrid router, API provider, server knowledge copy, and obsolete tests.
    foreach ($relative in $deletedFiles) {
        $path = Join-Path $ProjectRoot $relative
        if (Test-Path -LiteralPath $path -PathType Leaf) { Remove-Item -LiteralPath $path -Force }
    }
    $apiDirectory = Join-Path $ProjectRoot 'api'
    if ((Test-Path -LiteralPath $apiDirectory -PathType Container) -and (@(Get-ChildItem -LiteralPath $apiDirectory -Force).Count -eq 0)) {
        Remove-Item -LiteralPath $apiDirectory -Force
    }

    # Reconcile lockfile offline. This command is explicitly forbidden from using the network.
    Invoke-NpmChecked -Arguments @('install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund', '--offline') -Label 'OFFLINE PACKAGE-LOCK RECONCILIATION'
    $lockCheck = @'
const fs = require("node:fs");
const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));
const root = lock.packages && lock.packages[""];
const forbidden = ["openai", "@huggingface/transformers"];
for (const name of forbidden) {
  if ((root?.dependencies && Object.prototype.hasOwnProperty.call(root.dependencies, name)) ||
      (root?.devDependencies && Object.prototype.hasOwnProperty.call(root.devDependencies, name)) ||
      (lock.packages && Object.prototype.hasOwnProperty.call(lock.packages, `node_modules/${name}`))) {
    console.error(`Legacy dependency remains in package-lock.json: ${name}`);
    process.exitCode = 2;
  }
}
'@
    $lockCheckPath = Join-Path $ProjectRoot '.codevisual-owned-ai-lock-check.cjs'
    try {
        Write-Text $lockCheckPath $lockCheck
        & node.exe $lockCheckPath
        if ($LASTEXITCODE -ne 0) { throw 'package-lock.json still contains a removed AI dependency.' }
    } finally {
        if (Test-Path -LiteralPath $lockCheckPath) { Remove-Item -LiteralPath $lockCheckPath -Force }
    }

    Invoke-NpmChecked -Arguments @('run', 'test:owned-tutor') -Label 'OWNED AI REGRESSION TESTS'
    Invoke-NpmChecked -Arguments @('run', 'lint') -Label 'ESLINT'
    Invoke-NpmChecked -Arguments @('run', 'build') -Label 'TYPESCRIPT AND PRODUCTION BUILD'

    # Verify that provider and model-loader references have been removed from maintained source/config files.
    $scanPaths = @('src', 'api', 'scripts') | ForEach-Object { Join-Path $ProjectRoot $_ } | Where-Object { Test-Path $_ }
    $scanFiles = foreach ($root in $scanPaths) {
        Get-ChildItem -LiteralPath $root -Recurse -File | Where-Object { $_.Extension -in @('.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json') }
    }
    $legacyPattern = '(?i)openai|ollama|qwen|hugging.?face|@huggingface/transformers|onnxruntime|browserTutor|aiTutorApi|askTutorHybrid|/api/tutor|UPSTASH_REDIS_REST|OPENAI_API_KEY|OLLAMA_BASE_URL|CodeBot'
    $legacyHits = @()
    foreach ($file in $scanFiles) {
        $legacyHits += @(Select-String -LiteralPath $file.FullName -Pattern $legacyPattern -ErrorAction SilentlyContinue)
    }
    foreach ($path in @('package.json', 'vite.config.ts', '.env.example')) {
        $absolute = Join-Path $ProjectRoot $path
        if (Test-Path $absolute) {
            $legacyHits += @(Select-String -LiteralPath $absolute -Pattern $legacyPattern -ErrorAction SilentlyContinue)
        }
    }
    if ($legacyHits.Count -gt 0) {
        $details = ($legacyHits | Select-Object -First 12 | ForEach-Object { "{0}:{1}: {2}" -f $_.Path, $_.LineNumber, $_.Line.Trim() }) -join "`n"
        throw "Legacy AI references remain in maintained source files:`n$details"
    }

    # Prune now-unused provider packages without accessing the network.
    try {
        Invoke-NpmChecked -Arguments @('prune', '--offline', '--no-audit', '--no-fund', '--ignore-scripts') -Label 'OFFLINE REMOVAL OF UNUSED MODEL PACKAGES'
    } catch {
        Write-Warning "Source migration and production build passed, but npm could not prune already-installed unused packages offline. The old packages are no longer dependencies or imports. Run 'npm.cmd prune --offline --no-audit --no-fund' when convenient."
    }

    # Remove obsolete AI credentials from the rollback copies after the migration is fully validated.
    # This keeps source rollback backups useful without retaining provider secrets that the project no longer uses.
    foreach ($envFile in @($envOriginals.Keys)) {
        $backupEnvPath = Join-Path $backupRoot $envFile
        if (Test-Path -LiteralPath $backupEnvPath -PathType Leaf) {
            $backupLines = [System.IO.File]::ReadAllLines($backupEnvPath)
            $safeLines = New-Object System.Collections.Generic.List[string]
            foreach ($line in $backupLines) {
                if ($line -notmatch $oldEnvPattern) { $safeLines.Add($line) }
            }
            Write-Text $backupEnvPath ($safeLines -join [Environment]::NewLine)
        }
    }

    Write-Host "`nSUCCESS: CODEVISUAL now uses its first-party browser-only tutor engine." -ForegroundColor Green
    Write-Host "Removed: OpenAI integration, Ollama API integration, Qwen model loading, Hugging Face Transformers worker, legacy /api/tutor endpoint, and related obsolete tests/configuration." -ForegroundColor Green
    Write-Host "Preserved: tutor interfaces, floating robot, Python Studio, local code analysis, and migrated Python knowledge." -ForegroundColor Green
    Write-Host "No model weights were downloaded. No network requests were made by the installer or its npm commands." -ForegroundColor Green
    if ($envNamesRemoved.Count -gt 0) {
        Write-Host "Removed legacy environment variable names (values hidden): $($envNamesRemoved -join ', ')" -ForegroundColor Green
    }
    Write-Host "Backup: $backupRoot" -ForegroundColor Cyan
}
catch {
    $failure = $_
    Write-Host "`nMIGRATION FAILED: $($failure.Exception.Message)" -ForegroundColor Red
    Write-Host 'Restoring the backed-up project files...' -ForegroundColor Yellow

    foreach ($relative in $newFiles) {
        $path = Join-Path $ProjectRoot $relative
        if (Test-Path -LiteralPath $path -PathType Leaf) { Remove-Item -LiteralPath $path -Force }
    }
    foreach ($relative in $deletedFiles) {
        $backup = Join-Path $backupRoot $relative
        if (Test-Path -LiteralPath $backup -PathType Leaf) {
            $destination = Join-Path $ProjectRoot $relative
            New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
            Copy-Item -LiteralPath $backup -Destination $destination -Force
        }
    }
    foreach ($relative in $backupFiles) {
        $backup = Join-Path $backupRoot $relative
        if (Test-Path -LiteralPath $backup -PathType Leaf) {
            $destination = Join-Path $ProjectRoot $relative
            New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
            Copy-Item -LiteralPath $backup -Destination $destination -Force
        }
    }
    Write-Host "Rollback completed from: $backupRoot" -ForegroundColor Yellow
    throw $failure
}

$ErrorActionPreference = 'Stop'

function Normalize-Lf([string]$Value) {
    return ($Value -replace "`r`n", "`n" -replace "`r", "`n")
}

function Replace-Once(
    [string]$Text,
    [string]$Old,
    [string]$New,
    [string]$Description
) {
    $Text = Normalize-Lf $Text
    $Old = Normalize-Lf $Old
    $New = Normalize-Lf $New
    $First = $Text.IndexOf($Old, [StringComparison]::Ordinal)
    if ($First -lt 0) {
        throw "Could not locate the expected source section: $Description. No project files have been changed."
    }
    if ($Text.IndexOf($Old, $First + $Old.Length, [StringComparison]::Ordinal) -ge 0) {
        throw "The source section is not unique: $Description. No project files have been changed."
    }
    return $Text.Substring(0, $First) + $New + $Text.Substring($First + $Old.Length)
}

function Replace-Region(
    [string]$Text,
    [string]$StartMarker,
    [string]$EndMarker,
    [string]$Replacement,
    [string]$Description
) {
    $Text = Normalize-Lf $Text
    $Start = $Text.IndexOf($StartMarker, [StringComparison]::Ordinal)
    if ($Start -lt 0) {
        throw "Could not locate the beginning of: $Description. No project files have been changed."
    }
    $End = $Text.IndexOf($EndMarker, $Start + $StartMarker.Length, [StringComparison]::Ordinal)
    if ($End -lt 0) {
        throw "Could not locate the end of: $Description. No project files have been changed."
    }
    return $Text.Substring(0, $Start) + (Normalize-Lf $Replacement) + "`n`n" + $Text.Substring($End)
}

function Write-Utf8NoBom([string]$Path, [string]$Content) {
    $Encoding = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, (Normalize-Lf $Content), $Encoding)
}

function Set-DotEnvValue([string[]]$Lines, [string]$Name, [string]$Value) {
    $Pattern = '^\s*' + [regex]::Escape($Name) + '\s*='
    $Found = $false
    for ($Index = 0; $Index -lt $Lines.Length; $Index++) {
        if ($Lines[$Index] -match $Pattern) {
            $Lines[$Index] = "$Name=$Value"
            $Found = $true
        }
    }
    if (-not $Found) {
        $Lines += "$Name=$Value"
    }
    return ,$Lines
}

$ProjectRoot = (Get-Location).Path
$ApiPath = Join-Path $ProjectRoot 'api\tutor.ts'
$TestsPath = Join-Path $ProjectRoot 'scripts\test-ai-tutor-api.mjs'
$ExamplePath = Join-Path $ProjectRoot '.env.example'
$LocalEnvPath = Join-Path $ProjectRoot '.env.local'
$PackagePath = Join-Path $ProjectRoot 'package.json'

if (-not (Test-Path $PackagePath) -or -not (Test-Path $ApiPath) -or -not (Test-Path $TestsPath) -or -not (Test-Path $ExamplePath)) {
    throw 'Run this installer from the CODEVISUAL project root. Required project files were not found.'
}

$Package = Get-Content $PackagePath -Raw | ConvertFrom-Json
if ($Package.name -ne 'codevisual') {
    throw 'The current directory does not appear to be the CODEVISUAL project root.'
}

# Keep local endpoint configuration out of version control.
& git -C $ProjectRoot check-ignore -q '.env.local'
if ($LASTEXITCODE -ne 0) {
    throw '.env.local is not Git-ignored. Refusing to write local AI configuration until it is safely ignored.'
}

$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$BackupRoot = Join-Path $env:LOCALAPPDATA "CODEVISUAL-Backups\Ollama-Integration-$Stamp"
New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null

$FilesToBackup = @($ApiPath, $TestsPath, $ExamplePath)
if (Test-Path $LocalEnvPath) { $FilesToBackup += $LocalEnvPath }
foreach ($Path in $FilesToBackup) {
    Copy-Item -LiteralPath $Path -Destination (Join-Path $BackupRoot ([IO.Path]::GetFileName($Path))) -Force
}

# Prepare every source change in memory first. Nothing in the project is written until all anchors validate.
$Api = Normalize-Lf (Get-Content -LiteralPath $ApiPath -Raw)
$Tests = Normalize-Lf (Get-Content -LiteralPath $TestsPath -Raw)

$OldTypes = @'
type AIProvider = "openai";
type ProviderConfiguration = { provider: AIProvider; apiKey: string; model: string; redisUrl: string; redisToken: string };
'@
$NewTypes = @'
type AIProvider = "openai" | "ollama";
type RateLimitMode = "memory" | "redis";
type ProviderConfiguration = {
  provider: AIProvider;
  apiKey: string;
  model: string;
  redisUrl: string;
  redisToken: string;
  ollamaBaseUrl: string;
  ollamaApiKey: string;
  rateLimitMode: RateLimitMode;
};
'@
$Api = Replace-Once $Api $OldTypes $NewTypes 'AI provider type definitions'

$OldProviderConfig = 'function providerConfiguration(): ProviderConfiguration | null {'
$ProviderConfigEnd = 'function verifySameOrigin(request: TutorRequest): boolean {'
$NewProviderConfig = @'
function isDeployedVercelEnvironment(): boolean {
  const environment = (process.env.VERCEL_ENV || "").trim().toLowerCase();
  return process.env.VERCEL === "1" && environment !== "development";
}

function providerConfiguration(): ProviderConfiguration | null {
  const provider = (process.env.AI_TUTOR_PROVIDER || "").trim().toLowerCase();
  const deployed = isDeployedVercelEnvironment();

  if (provider === "ollama") {
    const model = (process.env.OLLAMA_MODEL || "codevisual-python-tutor:0.2").trim();
    const configuredBaseUrl = (process.env.OLLAMA_BASE_URL || (deployed ? "" : "http://127.0.0.1:11434")).trim();
    if (!model || !configuredBaseUrl) return null;

    try {
      const parsed = new URL(configuredBaseUrl);
      if (parsed.username || parsed.password || parsed.search || parsed.hash) return null;
      const hostname = parsed.hostname.toLowerCase();
      const isLoopback = hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1" || hostname === "[::1]";
      const ollamaBaseUrl = configuredBaseUrl.replace(/\/+$/, "");

      if (!deployed) {
        // Local Ollama is intentionally restricted to loopback. A local-only
        // endpoint must never be accepted as a public Vercel model endpoint.
        if (parsed.protocol !== "http:" || !isLoopback) return null;
        return {
          provider: "ollama",
          apiKey: "",
          model,
          redisUrl: "",
          redisToken: "",
          ollamaBaseUrl,
          ollamaApiKey: "",
          rateLimitMode: "memory",
        };
      }

      const ollamaApiKey = (process.env.OLLAMA_API_KEY || "").trim();
      const redisUrl = (process.env.UPSTASH_REDIS_REST_URL || "").trim();
      const redisToken = (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
      if (parsed.protocol !== "https:" || isLoopback || !ollamaApiKey || !redisUrl || !redisToken) return null;
      const parsedRedisUrl = new URL(redisUrl);
      if (parsedRedisUrl.protocol !== "https:") return null;
      return {
        provider: "ollama",
        apiKey: "",
        model,
        redisUrl: redisUrl.replace(/\/+$/, ""),
        redisToken,
        ollamaBaseUrl,
        ollamaApiKey,
        rateLimitMode: "redis",
      };
    } catch {
      return null;
    }
  }

  if (provider !== "openai") return null;
  const apiKey = (process.env.OPENAI_API_KEY || "").trim();
  const model = (process.env.OPENAI_MODEL || "").trim();
  const redisUrl = (process.env.UPSTASH_REDIS_REST_URL || "").trim();
  const redisToken = (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  if (!apiKey || !model || !redisUrl || !redisToken) return null;

  try {
    const parsed = new URL(redisUrl);
    if (parsed.protocol !== "https:") return null;
  } catch {
    return null;
  }

  return {
    provider: "openai",
    apiKey,
    model,
    redisUrl: redisUrl.replace(/\/+$/, ""),
    redisToken,
    ollamaBaseUrl: "",
    ollamaApiKey: "",
    rateLimitMode: "redis",
  };
}
'@
$Api = Replace-Region $Api $OldProviderConfig $ProviderConfigEnd $NewProviderConfig 'provider configuration'

# Restrict a local Ollama configuration to requests addressed to a loopback host.
$VerifyMarker = 'function verifySameOrigin(request: TutorRequest): boolean {'
$LoopbackHelper = @'
function isLoopbackRequest(request: TutorRequest): boolean {
  const host = request.headers.host;
  const remoteAddress = (request.socket.remoteAddress || "").toLowerCase();
  const loopbackSocket = remoteAddress === "127.0.0.1" || remoteAddress === "::1" || remoteAddress.startsWith("::ffff:127.");
  if (!loopbackSocket || typeof host !== "string" || !host.trim()) return false;
  try {
    const hostname = new URL(`http://${host}`).hostname.toLowerCase();
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname === "::1";
  } catch {
    return false;
  }
}

'@
$Api = Replace-Once $Api $VerifyMarker ($LoopbackHelper + $VerifyMarker) 'local-host security helper insertion'

# Add a bounded in-memory limiter for loopback development; deployed providers still require Redis.
$RateStart = 'async function enforceRateLimit('
$RateEnd = 'function normalizeHistory(value: unknown): HistoryMessage[] {'
$NewRateLimit = @'
const localRateBuckets = new Map<string, { count: number; resetAt: number }>();

async function enforceRateLimit(
  request: TutorRequest,
  configuration: ProviderConfiguration,
): Promise<{ allowed: boolean; retryAfter: number }> {
  const configuredLimit = Number.parseInt(process.env.AI_TUTOR_RATE_LIMIT_PER_MINUTE || "10", 10);
  const limit = Number.isFinite(configuredLimit) ? Math.min(60, Math.max(1, configuredLimit)) : 10;
  const now = Date.now();

  if (configuration.rateLimitMode === "memory") {
    const identity = request.socket.remoteAddress || clientIp(request);
    if (localRateBuckets.size > 1_000) {
      for (const [key, bucket] of localRateBuckets) {
        if (bucket.resetAt <= now) localRateBuckets.delete(key);
      }
    }
    const existing = localRateBuckets.get(identity);
    const bucket = !existing || existing.resetAt <= now
      ? { count: 1, resetAt: now + 60_000 }
      : { count: existing.count + 1, resetAt: existing.resetAt };
    localRateBuckets.set(identity, bucket);
    return {
      allowed: bucket.count <= limit,
      retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1_000)),
    };
  }

  const minuteBucket = Math.floor(now / 60_000);
  const ipDigest = createHmac("sha256", configuration.redisToken)
    .update(clientIp(request))
    .digest("hex")
    .slice(0, 32);
  const key = `codevisual:ai-tutor:v1:${ipDigest}:${minuteBucket}`;
  const encodedKey = encodeURIComponent(key);
  const countResult = await redisCommand(configuration, `incr/${encodedKey}`);
  const count = typeof countResult === "number" ? countResult : Number(countResult);
  if (!Number.isFinite(count) || count < 1) throw new Error("Invalid rate limiter response.");

  if (count === 1) {
    await redisCommand(configuration, `expire/${encodedKey}/65`);
  }

  return { allowed: count <= limit, retryAfter: 60 - Math.floor((now % 60_000) / 1_000) };
}
'@
$Api = Replace-Region $Api $RateStart $RateEnd $NewRateLimit 'rate limiter implementation'

# Keep the product identity consistent between the browser UI and local model.
$Api = Replace-Once $Api '"You are CodeBot, the expert Python programming tutor inside CODEVISUAL.",' '"You are CODEVISUAL AI (CodeBot), the expert Python programming tutor inside CODEVISUAL.",' 'tutor system identity'

$AdapterMarker = 'const providerAdapters: Record<AIProvider, ('
$OllamaAdapter = @'
function extractOllamaAssistantText(payload: unknown): string {
  if (!isRecord(payload) || !isRecord(payload.message)) return "";
  return typeof payload.message.content === "string" ? payload.message.content.trim() : "";
}

async function createOllamaReply(
  messages: Array<{ role: "system" | ChatRole; content: string }>,
  configuration: ProviderConfiguration,
): Promise<string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (configuration.ollamaApiKey) headers.Authorization = `Bearer ${configuration.ollamaApiKey}`;

  const response = await fetch(`${configuration.ollamaBaseUrl}/api/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: configuration.model,
      messages,
      stream: false,
      keep_alive: "5m",
      options: {
        temperature: 0.2,
        num_ctx: 2048,
        num_predict: 700,
      },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(90_000),
  });

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 429) throw new Error("AI_PROVIDER_RATE_LIMITED");
    if (response.status === 401 || response.status === 403) throw new Error("AI_PROVIDER_AUTH_FAILED");
    throw new Error("AI_PROVIDER_REQUEST_FAILED");
  }

  const answer = extractOllamaAssistantText(payload);
  if (!answer) throw new Error("AI_PROVIDER_EMPTY_RESPONSE");
  return answer.slice(0, 14_000);
}

'@
$Api = Replace-Once $Api $AdapterMarker ($OllamaAdapter + $AdapterMarker) 'Ollama adapter insertion'

$OldAdapters = @'
const providerAdapters: Record<AIProvider, (
  messages: Array<{ role: "system" | ChatRole; content: string }>,
  configuration: ProviderConfiguration,
) => Promise<string>> = {
  openai: createOpenAIReply,
};
'@
$NewAdapters = @'
const providerAdapters: Record<AIProvider, (
  messages: Array<{ role: "system" | ChatRole; content: string }>,
  configuration: ProviderConfiguration,
) => Promise<string>> = {
  openai: createOpenAIReply,
  ollama: createOllamaReply,
};
'@
$Api = Replace-Once $Api $OldAdapters $NewAdapters 'provider adapter registry'

# Verify that the locally configured model is actually installed before showing the AI as ready.
$HandlerMarker = 'export default async function handler(request: TutorRequest, response: TutorResponse): Promise<void> {'
$HealthHelper = @'
async function ollamaModelAvailable(configuration: ProviderConfiguration): Promise<boolean> {
  try {
    const headers: Record<string, string> = {};
    if (configuration.ollamaApiKey) headers.Authorization = `Bearer ${configuration.ollamaApiKey}`;
    const response = await fetch(`${configuration.ollamaBaseUrl}/api/tags`, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(3_500),
    });
    if (!response.ok) return false;
    const payload: unknown = await response.json().catch(() => null);
    if (!isRecord(payload) || !Array.isArray(payload.models)) return false;
    return payload.models.some((model) => isRecord(model) && (model.name === configuration.model || model.model === configuration.model));
  } catch {
    return false;
  }
}

'@
$Api = Replace-Once $Api $HandlerMarker ($HealthHelper + $HandlerMarker) 'Ollama model health-check insertion'

$OldGet = @'
  if (request.method === "GET") {
    const configuration = providerConfiguration();
    response.status(200).json({ configured: configuration !== null, provider: configuration?.provider ?? null });
    return;
  }
'@
$NewGet = @'
  if (request.method === "GET") {
    const configuration = providerConfiguration();
    let ready = configuration !== null;
    if (configuration?.provider === "ollama") {
      if (configuration.rateLimitMode === "memory" && !isLoopbackRequest(request)) ready = false;
      else ready = await ollamaModelAvailable(configuration);
    }
    response.status(200).json({ configured: ready, provider: ready ? configuration?.provider ?? null : null });
    return;
  }
'@
$Api = Replace-Once $Api $OldGet $NewGet 'provider availability endpoint'

$PostConfigAnchor = @'
  const configuration = providerConfiguration();
  if (!configuration) {
    sendError(response, 503, "AI_NOT_CONFIGURED", "The AI service is not fully configured. CODEVISUAL's local CodeBot remains available.");
    return;
  }
'@
$PostConfigReplacement = @'
  const configuration = providerConfiguration();
  if (!configuration) {
    sendError(response, 503, "AI_NOT_CONFIGURED", "The AI service is not fully configured. CODEVISUAL's local CodeBot remains available.");
    return;
  }
  if (configuration.provider === "ollama" && configuration.rateLimitMode === "memory" && !isLoopbackRequest(request)) {
    sendError(response, 403, "LOCAL_OLLAMA_ONLY", "This Ollama endpoint is available only to the local CODEVISUAL development site.");
    return;
  }
'@
$Api = Replace-Once $Api $PostConfigAnchor $PostConfigReplacement 'local-only Ollama request guard'

# Extend, rather than replace, the existing API/privacy tests.
$Tests = Replace-Once $Tests '      host: "codevisual.test",' '      host: options.host || "codevisual.test",' 'test request host support'
$Tests = Replace-Once $Tests '  "VERCEL",' '  "VERCEL",
  "VERCEL_ENV",
  "OLLAMA_BASE_URL",
  "OLLAMA_MODEL",
  "OLLAMA_API_KEY",' 'test environment key list'

$OpenAiStubMarker = '    if (url === "https://api.openai.com/v1/chat/completions") {'
$OllamaStubs = @'
    if (url === "http://127.0.0.1:11434/api/tags") {
      return {
        ok: true,
        status: 200,
        json: async () => ({ models: [{ name: "codevisual-python-tutor:0.2", model: "codevisual-python-tutor:0.2" }] }),
      };
    }
    if (url === "http://127.0.0.1:11434/api/chat") {
      return {
        ok: true,
        status: 200,
        json: async () => ({ message: { role: "assistant", content: "Local Ollama tutor reply." }, done: true }),
      };
    }
'@
$Tests = Replace-Once $Tests $OpenAiStubMarker ($OllamaStubs + $OpenAiStubMarker) 'Ollama API test fixtures'

$OldTestEnd = @'
    assert.equal(providerBusyReply.body.error.code, "AI_PROVIDER_BUSY");
    assert.equal(fetchCalls.length, 3);
  } finally {
'@
$NewTestEnd = @'
    assert.equal(providerBusyReply.body.error.code, "AI_PROVIDER_BUSY");
    assert.equal(fetchCalls.length, 3);

    process.env.AI_TUTOR_PROVIDER = "ollama";
    process.env.VERCEL = "1";
    process.env.VERCEL_ENV = "development";
    process.env.OLLAMA_BASE_URL = "http://127.0.0.1:11434";
    process.env.OLLAMA_MODEL = "codevisual-python-tutor:0.2";
    fetchCalls.length = 0;

    const ollamaHealth = await invoke("GET", { host: "localhost:3000" });
    assert.equal(ollamaHealth.statusCode, 200);
    assert.deepEqual(ollamaHealth.body, { configured: true, provider: "ollama" });
    assert.equal(fetchCalls.length, 1, "Ollama health check must verify the local model catalogue");

    fetchCalls.length = 0;
    const ollamaReply = await invoke("POST", {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      body: { message: "Explain Python dictionaries", history: [], includeCode: false },
    });
    assert.equal(ollamaReply.statusCode, 200);
    assert.equal(ollamaReply.body.reply, "Local Ollama tutor reply.");
    assert.equal(ollamaReply.body.provider, "ollama");
    assert.equal(fetchCalls.length, 1, "local Ollama requests must not contact OpenAI or Redis");
    assert.equal(fetchCalls[0].url, "http://127.0.0.1:11434/api/chat");
    const ollamaPayload = JSON.parse(fetchCalls[0].init.body);
    assert.equal(ollamaPayload.model, "codevisual-python-tutor:0.2");
    assert.equal(ollamaPayload.stream, false);
    assert.equal(ollamaPayload.messages.at(-1).content.includes("has not permitted sharing editor code"), true);

    process.env.VERCEL_ENV = "production";
    fetchCalls.length = 0;
    const productionLocalOllama = await invoke("GET", { host: "localhost:3000" });
    assert.equal(productionLocalOllama.body.configured, false, "Vercel production must reject a loopback Ollama URL");
    assert.equal(productionLocalOllama.body.provider, null);
    assert.equal(fetchCalls.length, 0, "production must not probe a developer's local Ollama endpoint");

    process.env.VERCEL_ENV = "development";
    const nonLoopbackLocalHost = await invoke("GET", { host: "codevisual.test" });
    assert.deepEqual(nonLoopbackLocalHost.body, { configured: false, provider: null });
  } finally {
'@
$Tests = Replace-Once $Tests $OldTestEnd $NewTestEnd 'Ollama integration contract tests'
$Tests = Replace-Once $Tests '  console.log("AI tutor API and privacy contract tests passed (18 checks).");
  console.log("No external provider or Redis requests were made.");' '  console.log("AI tutor API, privacy, OpenAI compatibility, and Ollama integration contract tests passed.");
  console.log("Provider network calls were mocked; no external AI or Redis requests were made.");' 'test success summary'

$Example = @'
# Local development: run Ollama on this computer, then use the custom CODEVISUAL model.
AI_TUTOR_PROVIDER=ollama
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=codevisual-python-tutor:0.2
OLLAMA_API_KEY=
AI_TUTOR_RATE_LIMIT_PER_MINUTE=10

# Public Vercel deployment with a separately hosted Ollama server:
# Set OLLAMA_BASE_URL to the server's HTTPS API URL (never localhost).
# Set OLLAMA_API_KEY to a private server-side bearer token.
# Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN for persistent rate limiting.

# Optional alternative provider (requires OpenAI API billing and the Redis settings above):
# AI_TUTOR_PROVIDER=openai
# OPENAI_API_KEY=
# OPENAI_MODEL=
'@

# Read and safely update the ignored local environment file while preserving unrelated values.
if (Test-Path $LocalEnvPath) {
    $ExistingLocalContent = Normalize-Lf (Get-Content -LiteralPath $LocalEnvPath -Raw)
    $LocalLines = @($ExistingLocalContent -split "`n")
} else {
    $LocalLines = @()
}
if ($LocalLines.Count -eq 1 -and [string]::IsNullOrEmpty($LocalLines[0])) { $LocalLines = @() }
$LocalLines = Set-DotEnvValue $LocalLines 'AI_TUTOR_PROVIDER' 'ollama'
$LocalLines = Set-DotEnvValue $LocalLines 'OLLAMA_BASE_URL' 'http://127.0.0.1:11434'
$LocalLines = Set-DotEnvValue $LocalLines 'OLLAMA_MODEL' 'codevisual-python-tutor:0.2'
$LocalLines = Set-DotEnvValue $LocalLines 'OLLAMA_API_KEY' ''
$LocalLines = Set-DotEnvValue $LocalLines 'AI_TUTOR_RATE_LIMIT_PER_MINUTE' '10'
$LocalEnvContent = (($LocalLines -join "`n") -replace "`n+$", "") + "`n"

# All anchor checks have passed. Apply the prepared files.
Write-Utf8NoBom $ApiPath $Api
Write-Utf8NoBom $TestsPath $Tests
Write-Utf8NoBom $ExamplePath $Example
Write-Utf8NoBom $LocalEnvPath $LocalEnvContent

Write-Host "`n========== OLLAMA INTEGRATION INSTALLED ==========" -ForegroundColor Green
Write-Host "Provider: Ollama (local development)"
Write-Host "Model: codevisual-python-tutor:0.2"
Write-Host "Ollama URL: http://127.0.0.1:11434"
Write-Host "OpenAI adapter: preserved"
Write-Host "Existing tutor API contract: preserved"
Write-Host "Local rate limit: in-memory, $((10)) requests/minute by default"
Write-Host "Production guard: local/loopback Ollama URLs are rejected"
Write-Host "Backups: $BackupRoot"
Write-Host "Secret values were not read or displayed."
Write-Host "`nNext run: npm run test:ai-tutor-api; npm run lint; npm run build" -ForegroundColor Cyan

$ErrorActionPreference = 'Stop'

function Normalize-Lf([string]$Value) {
    return ($Value -replace "`r`n", "`n" -replace "`r", "`n")
}

function Replace-Once([string]$Text, [string]$Old, [string]$New, [string]$Description) {
    $Text = Normalize-Lf $Text
    $Old = Normalize-Lf $Old
    $New = Normalize-Lf $New
    $First = $Text.IndexOf($Old, [StringComparison]::Ordinal)
    if ($First -lt 0) { throw "Could not locate '$Description'. No project files were changed." }
    if ($Text.IndexOf($Old, $First + $Old.Length, [StringComparison]::Ordinal) -ge 0) {
        throw "The source anchor for '$Description' is not unique. No project files were changed."
    }
    return $Text.Substring(0, $First) + $New + $Text.Substring($First + $Old.Length)
}

function Replace-Region([string]$Text, [string]$StartMarker, [string]$EndMarker, [string]$Replacement, [string]$Description) {
    $Text = Normalize-Lf $Text
    $Start = $Text.IndexOf($StartMarker, [StringComparison]::Ordinal)
    if ($Start -lt 0) { throw "Could not locate the start of '$Description'. No project files were changed." }
    $End = $Text.IndexOf($EndMarker, $Start + $StartMarker.Length, [StringComparison]::Ordinal)
    if ($End -lt 0) { throw "Could not locate the end of '$Description'. No project files were changed." }
    return $Text.Substring(0, $Start) + (Normalize-Lf $Replacement) + "`n`n" + $Text.Substring($End)
}

function Write-Utf8NoBom([string]$Path, [string]$Content) {
    [System.IO.File]::WriteAllText($Path, (Normalize-Lf $Content), (New-Object System.Text.UTF8Encoding($false)))
}

$Root = (Get-Location).Path
$ApiPath = Join-Path $Root 'api\tutor.ts'
$ClientPath = Join-Path $Root 'src\aiTutorApi.ts'
$GlobalPath = Join-Path $Root 'src\GlobalAITutor.tsx'
$TutorPath = Join-Path $Root 'src\AITutor.tsx'
$TestsPath = Join-Path $Root 'scripts\test-ai-tutor-api.mjs'
$PackagePath = Join-Path $Root 'package.json'

foreach ($Required in @($ApiPath, $ClientPath, $GlobalPath, $TutorPath, $TestsPath, $PackagePath)) {
    if (-not (Test-Path -LiteralPath $Required)) { throw "Required CODEVISUAL file not found: $Required" }
}
if ((Get-Content $PackagePath -Raw | ConvertFrom-Json).name -ne 'codevisual') {
    throw 'Run this installer from the CODEVISUAL project root.'
}

# Prepare all replacements in memory before writing any files.
$Api = Normalize-Lf (Get-Content -LiteralPath $ApiPath -Raw)
$Client = Normalize-Lf (Get-Content -LiteralPath $ClientPath -Raw)
$Global = Normalize-Lf (Get-Content -LiteralPath $GlobalPath -Raw)
$Tutor = Normalize-Lf (Get-Content -LiteralPath $TutorPath -Raw)
$Tests = Normalize-Lf (Get-Content -LiteralPath $TestsPath -Raw)

if ($Api.Contains('function streamOllamaReply(') -or $Client.Contains('export async function askTutorStream(')) {
    throw 'Streaming support appears to be partially or fully installed. No files were changed; inspect the current implementation first.'
}
if (-not $Api.Contains('keep_alive: "30m"') -or -not $Api.Contains('num_predict: 512')) {
    throw 'The expected optimized Ollama settings were not found. No files were changed.'
}
if (-not $Global.Contains('await askTutor(pending.request, controller.signal)') -or -not $Tutor.Contains('await askTutor(pending.request, controller.signal)')) {
    throw 'The tutor components differ from the inspected versions. No files were changed.'
}

# 1. Add a bounded SSE relay for Ollama NDJSON tokens and a compatibility stream for OpenAI.
$StreamHelpers = @'
async function writeTutorStreamEvent(response: TutorResponse, value: unknown): Promise<void> {
  if (response.destroyed || response.writableEnded) return;
  const accepted = response.write(`data: ${JSON.stringify(value)}\n\n`);
  if (!accepted) {
    await new Promise<void>((resolve) => {
      const finish = () => resolve();
      response.once("drain", finish);
      response.once("close", finish);
    });
  }
}

async function streamOllamaReply(
  messages: Array<{ role: "system" | ChatRole; content: string }>,
  configuration: ProviderConfiguration,
  signal: AbortSignal,
  onToken: (token: string) => Promise<void>,
): Promise<void> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (configuration.ollamaApiKey) headers.Authorization = `Bearer ${configuration.ollamaApiKey}`;

  const upstream = await fetch(`${configuration.ollamaBaseUrl}/api/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: configuration.model,
      messages,
      stream: true,
      keep_alive: "30m",
      options: { temperature: 0.2, num_ctx: 2048, num_predict: 512 },
    }),
    cache: "no-store",
    signal,
  });

  if (!upstream.ok) {
    if (upstream.status === 429) throw new Error("AI_PROVIDER_RATE_LIMITED");
    if (upstream.status === 401 || upstream.status === 403) throw new Error("AI_PROVIDER_AUTH_FAILED");
    throw new Error("AI_PROVIDER_REQUEST_FAILED");
  }
  if (!upstream.body) throw new Error("AI_PROVIDER_EMPTY_STREAM");

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let totalCharacters = 0;
  let completed = false;

  const processLine = async (line: string): Promise<void> => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let item: unknown;
    try { item = JSON.parse(trimmed) as unknown; } catch { throw new Error("AI_PROVIDER_INVALID_STREAM"); }
    if (!isRecord(item)) return;
    if (isRecord(item.message) && typeof item.message.content === "string") {
      const content = item.message.content;
      totalCharacters += content.length;
      if (totalCharacters > 14_000) throw new Error("AI_PROVIDER_RESPONSE_TOO_LARGE");
      if (content) await onToken(content);
    }
    if (item.error) throw new Error("AI_PROVIDER_REQUEST_FAILED");
    if (item.done === true) completed = true;
  };

  try {
    while (true) {
      const chunk = await reader.read();
      buffer += decoder.decode(chunk.value, { stream: !chunk.done });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) await processLine(line);
      if (chunk.done) break;
    }
    if (buffer.trim()) await processLine(buffer);
  } finally {
    reader.releaseLock();
  }
  if (!completed) throw new Error("AI_PROVIDER_INCOMPLETE_STREAM");
}

async function streamTutorResponse(
  request: TutorRequest,
  response: TutorResponse,
  messages: Array<{ role: "system" | ChatRole; content: string }>,
  configuration: ProviderConfiguration,
): Promise<void> {
  response.status(200);
  response.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  response.setHeader("Cache-Control", "no-cache, no-transform");
  response.setHeader("X-Accel-Buffering", "no");
  response.flushHeaders();

  const controller = new AbortController();
  let clientDisconnected = false;
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 90_000);
  if (typeof request.once === "function") {
    request.once("aborted", () => { clientDisconnected = true; controller.abort(); });
  }
  response.once("close", () => {
    if (!response.writableEnded) { clientDisconnected = true; controller.abort(); }
  });

  try {
    if (configuration.provider === "ollama") {
      await streamOllamaReply(messages, configuration, controller.signal, async (token) => {
        await writeTutorStreamEvent(response, { token });
      });
    } else {
      // Preserve the existing OpenAI adapter. It currently returns a complete
      // reply, which is emitted as one SSE event until provider streaming is added.
      const reply = await createProviderReply(messages, configuration);
      await writeTutorStreamEvent(response, { token: reply });
    }
    if (!clientDisconnected && !controller.signal.aborted) {
      await writeTutorStreamEvent(response, { done: true, provider: configuration.provider });
    }
  } catch (error) {
    if (!clientDisconnected && !response.destroyed && !response.writableEnded) {
      const reason = error instanceof Error ? error.message : "";
      const code = timedOut ? "AI_PROVIDER_TIMEOUT"
        : reason === "AI_PROVIDER_RATE_LIMITED" ? "AI_PROVIDER_BUSY"
          : reason === "AI_PROVIDER_AUTH_FAILED" ? "AI_PROVIDER_CONFIGURATION_ERROR"
            : "AI_PROVIDER_UNAVAILABLE";
      const message = timedOut
        ? "The AI tutor took too long to respond. Please retry."
        : code === "AI_PROVIDER_BUSY"
          ? "The AI provider is temporarily busy. Please retry shortly."
          : code === "AI_PROVIDER_CONFIGURATION_ERROR"
            ? "The AI provider rejected its credentials or model access. Check the server-side settings."
            : "The AI service could not complete this streaming response. Please retry.";
      await writeTutorStreamEvent(response, { error: { code, message } });
    }
  } finally {
    clearTimeout(timeout);
    if (!response.destroyed && !response.writableEnded) response.end();
  }
}

'@
$Api = Replace-Once $Api 'const providerAdapters: Record<AIProvider, (' ($StreamHelpers + 'const providerAdapters: Record<AIProvider, (') 'SSE and Ollama token streaming helpers'

$OldMessagesTry = @'
  const messages = makePromptMessages(body, history, question);
  try {
'@
$NewMessagesTry = @'
  const messages = makePromptMessages(body, history, question);
  if (body.stream === true) {
    await streamTutorResponse(request, response, messages, configuration);
    return;
  }
  try {
'@
$Api = Replace-Once $Api $OldMessagesTry $NewMessagesTry 'streaming request dispatch'

# 2. Add the browser SSE consumer while retaining askTutor for compatibility.
$ClientStream = @'
export async function askTutorStream(
  request: TutorRequest,
  onToken: (token: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const response = await fetch("/api/tutor", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    signal,
    headers: {
      Accept: "text/event-stream",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...request, stream: true }),
  });

  if (!response.ok) {
    const payload = await readResponse(response);
    const message = typeof payload.error?.message === "string"
      ? payload.error.message
      : "The AI tutor service could not complete this request.";
    const code = typeof payload.error?.code === "string" ? payload.error.code : "AI_REQUEST_FAILED";
    throw new TutorApiError(message, response.status, code);
  }

  if (!(response.headers.get("content-type") || "").toLowerCase().includes("text/event-stream")) {
    throw new TutorApiError("The AI tutor returned an unexpected response format. Please retry.", 502, "INVALID_STREAM_RESPONSE");
  }
  if (!response.body) throw new TutorApiError("The AI tutor stream was empty. Please retry.", 502, "EMPTY_STREAM");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let answer = "";
  let completed = false;

  const processFrame = (frame: string): void => {
    const data = frame.split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data) return;

    let event: unknown;
    try { event = JSON.parse(data) as unknown; } catch {
      throw new TutorApiError("The AI tutor sent an invalid streaming event.", 502, "INVALID_STREAM_EVENT");
    }
    if (typeof event !== "object" || event === null) return;
    const item = event as { token?: unknown; done?: unknown; error?: { code?: unknown; message?: unknown } };
    if (item.error) {
      const message = typeof item.error.message === "string" ? item.error.message : "The AI tutor stream failed.";
      const code = typeof item.error.code === "string" ? item.error.code : "AI_STREAM_FAILED";
      throw new TutorApiError(message, 502, code);
    }
    if (typeof item.token === "string" && item.token) {
      answer += item.token;
      onToken(item.token);
    }
    if (item.done === true) completed = true;
  };

  try {
    while (true) {
      const chunk = await reader.read();
      buffer += decoder.decode(chunk.value, { stream: !chunk.done });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() ?? "";
      for (const frame of frames) processFrame(frame);
      if (chunk.done) break;
    }
    if (buffer.trim()) processFrame(buffer);
  } finally {
    reader.releaseLock();
  }

  if (!completed) throw new TutorApiError("The AI tutor stream ended before the response was complete. Please retry.", 502, "INCOMPLETE_STREAM");
  if (!answer.trim()) throw new TutorApiError("The AI tutor returned an empty response. Please retry.", 502, "EMPTY_REPLY");
  return answer.trim();
}

'@
$Client = Replace-Once $Client 'export async function askTutor(request: TutorRequest, signal?: AbortSignal): Promise<string> {' ($ClientStream + 'export async function askTutor(request: TutorRequest, signal?: AbortSignal): Promise<string> {') 'browser streaming API client'

# 3. Upgrade the floating tutor to append incoming tokens to one assistant message.
$Global = Replace-Once $Global 'import { askTutor, checkTutorAvailability, type TutorLevel, type TutorRequest } from "./aiTutorApi";' 'import { askTutorStream, checkTutorAvailability, type TutorLevel, type TutorRequest } from "./aiTutorApi";' 'floating tutor streaming import'
$Global = Replace-Once $Global '  source?: "ai" | "local" | "error";
};' '  source?: "ai" | "local" | "error";
  streaming?: boolean;
};' 'floating tutor streaming message type'
$GlobalSend = @'
  async function sendToAI(pending: PendingRequest) {
    const generation = ++generationRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 45_000);
    const assistantMessageId = idRef.current++;
    setFailedRequest(null);
    setSending(true);
    setMessages((current) => [...current, {
      id: assistantMessageId, role: "assistant", text: "", source: "ai", streaming: true,
    }]);

    try {
      const answer = await askTutorStream(pending.request, (token) => {
        if (generation !== generationRef.current) return;
        setMessages((current) => current.map((message) => message.id === assistantMessageId
          ? { ...message, text: message.text + token }
          : message));
      }, controller.signal);
      if (generation !== generationRef.current) return;
      setAiAvailable(true);
      setMessages((current) => current.map((message) => message.id === assistantMessageId
        ? { ...message, text: answer, streaming: false }
        : message));
    } catch (error) {
      if (generation !== generationRef.current || (controller.signal.aborted && !timedOut)) return;
      setMessages((current) => current.filter((message) => message.id !== assistantMessageId));
      setAiAvailable(false);
      const message = timedOut
        ? "The AI tutor request timed out. Your question is preserved; please retry or use local CodeBot."
        : error instanceof Error ? error.message : "The AI service could not complete this request.";
      const errorMessageId = idRef.current++;
      setFailedRequest({ ...pending, errorMessageId });
      setMessages((current) => [...current, {
        id: errorMessageId,
        role: "assistant",
        source: "error",
        text: `${message}\n\nYour question is preserved. You can retry the AI request or deliberately use the local, rule-based CodeBot fallback.`,
      }]);
    } finally {
      window.clearTimeout(timeout);
      if (generation === generationRef.current) {
        setSending(false);
        abortRef.current = null;
      }
    }
  }

'@
$Global = Replace-Region $Global '  async function sendToAI(pending: PendingRequest) {' '  function sendMessage(event?: FormEvent) {' $GlobalSend 'floating tutor streaming lifecycle'
$GlobalTypingOld = '{sending && <div className="cv-global-ai-message assistant"><span className="cv-global-ai-message-avatar"><Bot size={15} /></span><div className="cv-global-ai-message-bubble"><p className="cv-global-ai-typing"><i /><i /><i /></p></div></div>}'
$GlobalTypingNew = '{sending && !messages.some((message) => message.streaming) && <div className="cv-global-ai-message assistant"><span className="cv-global-ai-message-avatar"><Bot size={15} /></span><div className="cv-global-ai-message-bubble"><p className="cv-global-ai-typing"><i /><i /><i /></p></div></div>}'
$Global = Replace-Once $Global $GlobalTypingOld $GlobalTypingNew 'floating tutor pre-stream typing indicator'
$GlobalMessageOld = '<Suspense fallback={<p>{message.text}</p>}><TutorMessage text={message.text} /></Suspense>'
$GlobalMessageNew = '{message.streaming && !message.text ? <p className="cv-global-ai-typing"><i /><i /><i /></p> : <Suspense fallback={<p>{message.text}</p>}><TutorMessage text={message.text} /></Suspense>}'
$Global = Replace-Once $Global $GlobalMessageOld $GlobalMessageNew 'floating tutor incremental message rendering'

# 4. Upgrade the full tutor page with the same streaming lifecycle.
$Tutor = Replace-Once $Tutor 'import { askTutor, checkTutorAvailability, type TutorChatMessage, type TutorLevel, type TutorRequest } from "./aiTutorApi";' 'import { askTutorStream, checkTutorAvailability, type TutorChatMessage, type TutorLevel, type TutorRequest } from "./aiTutorApi";' 'full tutor streaming import'
$Tutor = Replace-Once $Tutor 'type ConversationItem = TutorChatMessage & { id: number; source?: "ai" | "local" | "error" };' 'type ConversationItem = TutorChatMessage & { id: number; source?: "ai" | "local" | "error"; streaming?: boolean };' 'full tutor streaming message type'
$TutorSend = @'
  async function sendRequest(pending: PendingTutorRequest) {
    const generation = ++generationRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 45_000);
    const assistantMessageId = idRef.current++;
    setSending(true);
    setError("");
    setFailedRequest(null);
    setLocalAnswer("");
    setConversation((current) => [...current, {
      id: assistantMessageId, role: "assistant", text: "", source: "ai", streaming: true,
    }]);
    try {
      const reply = await askTutorStream(pending.request, (token) => {
        if (generation !== generationRef.current) return;
        setConversation((current) => current.map((item) => item.id === assistantMessageId
          ? { ...item, text: item.text + token }
          : item));
      }, controller.signal);
      if (generation !== generationRef.current) return;
      setConversation((current) => current.map((item) => item.id === assistantMessageId
        ? { ...item, text: reply, streaming: false }
        : item));
      setAiAvailable(true);
    } catch (requestError) {
      if (generation !== generationRef.current || (controller.signal.aborted && !timedOut)) return;
      setConversation((current) => current.filter((item) => item.id !== assistantMessageId));
      const message = timedOut
        ? "The AI tutor request timed out. Please retry, or use local analysis."
        : requestError instanceof Error ? requestError.message : "The AI tutor could not complete this request.";
      setError(message);
      setFailedRequest(pending);
      setAiAvailable(false);
      setConversation((current) => [...current, {
        id: idRef.current++,
        role: "assistant",
        source: "error",
        text: "The AI service did not return a complete answer. The question is preserved below so you can retry or use local analysis.",
      }]);
    } finally {
      window.clearTimeout(timeout);
      if (generation === generationRef.current) {
        setSending(false);
        abortRef.current = null;
      }
    }
  }

'@
$Tutor = Replace-Region $Tutor '  async function sendRequest(pending: PendingTutorRequest) {' '  function runTutor() {' $TutorSend 'full tutor streaming lifecycle'
$TutorThinkingOld = '{sending && <div className="cv50-tutor-thinking" role="status"><span></span><span></span><span></span> CodeBot is thinking...</div>}'
$TutorThinkingNew = '{sending && !conversation.some((item) => item.streaming) && <div className="cv50-tutor-thinking" role="status"><span></span><span></span><span></span> CodeBot is thinking...</div>}'
$Tutor = Replace-Once $Tutor $TutorThinkingOld $TutorThinkingNew 'full tutor pre-stream typing indicator'
$TutorMessageOld = '<div className="cv50-tutor-turn-content"><TutorMessage text={item.text} /></div>'
$TutorMessageNew = '<div className="cv50-tutor-turn-content">{item.streaming && !item.text ? <div className="cv50-tutor-thinking" role="status"><span></span><span></span><span></span> CodeBot is thinking...</div> : <TutorMessage text={item.text} />}</div>'
$Tutor = Replace-Once $Tutor $TutorMessageOld $TutorMessageNew 'full tutor incremental message rendering'

# 5. Extend the existing contract tests to cover the SSE response path.
$OldResponseFactory = @'
function createResponse() {
  return {
    headers: {},
    statusCode: 200,
    body: undefined,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
}
'@
$NewResponseFactory = @'
function createResponse() {
  return {
    headers: {},
    statusCode: 200,
    body: undefined,
    streamed: "",
    destroyed: false,
    writableEnded: false,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    write(value) { this.streamed += String(value); return true; },
    end() { this.writableEnded = true; return this; },
    flushHeaders() { this.headersSent = true; },
    once() { return this; },
  };
}
'@
$Tests = Replace-Once $Tests $OldResponseFactory $NewResponseFactory 'stream-capable API response test double'

$OldOllamaMock = @'
    if (url === "http://127.0.0.1:11434/api/chat") {
      return {
        ok: true,
        status: 200,
        json: async () => ({ message: { role: "assistant", content: "Local Ollama tutor reply." }, done: true }),
      };
    }
'@
$NewOllamaMock = @'
    if (url === "http://127.0.0.1:11434/api/chat") {
      const requestBody = JSON.parse(init.body);
      if (requestBody.stream === true) {
        const encoder = new TextEncoder();
        const chunks = [
          JSON.stringify({ message: { role: "assistant", content: "Local " }, done: false }) + "\n",
          JSON.stringify({ message: { role: "assistant", content: "stream works." }, done: false }) + "\n",
          JSON.stringify({ done: true }) + "\n",
        ];
        return {
          ok: true,
          status: 200,
          body: new ReadableStream({
            start(controller) {
              for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
              controller.close();
            },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ message: { role: "assistant", content: "Local Ollama tutor reply." }, done: true }),
      };
    }
'@
$Tests = Replace-Once $Tests $OldOllamaMock $NewOllamaMock 'Ollama streaming fetch fixture'

$StreamTestAnchor = @'
    assert.equal(ollamaPayload.messages.at(-1).content.includes("has not permitted sharing editor code"), true);

    process.env.VERCEL_ENV = "production";
'@
$StreamTestReplacement = @'
    assert.equal(ollamaPayload.messages.at(-1).content.includes("has not permitted sharing editor code"), true);

    fetchCalls.length = 0;
    const ollamaStream = await invoke("POST", {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      body: { message: "Stream a short answer", history: [], includeCode: false, stream: true },
    });
    assert.equal(ollamaStream.statusCode, 200);
    assert.match(ollamaStream.headers["content-type"], /text\/event-stream/);
    assert.equal(ollamaStream.writableEnded, true);
    const streamEvents = ollamaStream.streamed.split(/\r?\n\r?\n/).filter(Boolean).map((frame) => {
      const data = frame.split(/\r?\n/).find((line) => line.startsWith("data:"));
      return JSON.parse(data.slice(5).trim());
    });
    assert.equal(streamEvents.filter((event) => typeof event.token === "string").map((event) => event.token).join(""), "Local stream works.");
    assert.equal(streamEvents.some((event) => event.done === true && event.provider === "ollama"), true);
    assert.equal(fetchCalls.length, 1, "streaming local Ollama requests must not contact OpenAI or Redis");
    assert.equal(JSON.parse(fetchCalls[0].init.body).stream, true);

    process.env.VERCEL_ENV = "production";
'@
$Tests = Replace-Once $Tests $StreamTestAnchor $StreamTestReplacement 'Ollama streaming contract tests'
$Tests = Replace-Once $Tests 'AI tutor API, privacy, OpenAI compatibility, and Ollama integration contract tests passed.' 'AI tutor API, privacy, OpenAI compatibility, Ollama integration, and streaming contract tests passed.' 'streaming test success summary'

# No files are changed until every source anchor above has validated.
$BackupRoot = Join-Path $env:LOCALAPPDATA ("CODEVISUAL-Backups\Streaming-Upgrade-" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
foreach ($Path in @($ApiPath, $ClientPath, $GlobalPath, $TutorPath, $TestsPath)) {
    Copy-Item -LiteralPath $Path -Destination (Join-Path $BackupRoot ([IO.Path]::GetFileName($Path))) -Force
}

try {
    Write-Utf8NoBom $ApiPath $Api
    Write-Utf8NoBom $ClientPath $Client
    Write-Utf8NoBom $GlobalPath $Global
    Write-Utf8NoBom $TutorPath $Tutor
    Write-Utf8NoBom $TestsPath $Tests
} catch {
    foreach ($Path in @($ApiPath, $ClientPath, $GlobalPath, $TutorPath, $TestsPath)) {
        $Backup = Join-Path $BackupRoot ([IO.Path]::GetFileName($Path))
        if (Test-Path $Backup) { Copy-Item -LiteralPath $Backup -Destination $Path -Force }
    }
    throw "Streaming upgrade failed while writing files. All modified files were restored from $BackupRoot. Details: $($_.Exception.Message)"
}

Write-Host "`n========== CODEVISUAL STREAMING UPGRADE INSTALLED ==========" -ForegroundColor Green
Write-Host 'Ollama NDJSON -> API SSE -> browser ReadableStream -> incremental React rendering'
Write-Host 'Updated both Global AI Tutor and full AI Tutor.'
Write-Host 'Preserved existing JSON API, OpenAI adapter, privacy checks, and Python runtime.'
Write-Host "Backups: $BackupRoot"
Write-Host "`nNext run: npm run test:ai-tutor-api; npm run lint; npm run build" -ForegroundColor Cyan

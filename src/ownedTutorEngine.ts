import { getOwnedCodeAnalysisReply } from "./AITutorLogic.ts";
import { classifyOwnedTutorIntent, type OwnedTutorIntent } from "./ownedTutorClassifier.ts";
import { getOwnedKnowledgePackCatalog, isOwnedKnowledgeDomainQuery, retrieveOwnedKnowledge } from "./ownedTutorKnowledgePacks.ts";
import type { PythonKnowledgeEntry } from "./ownedTutorKnowledge.ts";
import {
  extractPythonCodeFromMessage,
  extractRecentPythonCodeFromHistory,
  explainPythonCode,
  isCodeExplanationRequest,
} from "./ownedCodeExplainer.ts";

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

async function formatLesson(
  entry: PythonKnowledgeEntry,
  level: TutorLevel,
  question: string,
  relatedEntries: PythonKnowledgeEntry[] = [],
): Promise<string> {
  const { composeOwnedTutorLesson } = await import("./ownedTutorTeaching.ts");
  return composeOwnedTutorLesson(entry, level, question, relatedEntries);
}
function formatComparison(entries: PythonKnowledgeEntry[], question: string): string | null {
  if (/\bfor\s+loop\b/.test(question.toLowerCase()) && /\bwhile\s+loop\b/.test(question.toLowerCase())) {
    return [
      "## For loops vs while loops",
      "| Aspect | `for` loop | `while` loop |",
      "|---|---|---|",
      "| Best suited for | Processing each item in an iterable | Repeating while a condition remains true |",
      "| Control | Python obtains the next item from an iterator | Your condition is checked before each iteration |",
      "| Common risk | Incorrect range boundaries | Forgetting to update the condition, causing an infinite loop |",
      "**For loop example**\n```python\nfor number in range(3):\n    print(number)\n```\nOutput: `0`, `1`, `2`.",
      "**While loop example**\n```python\nnumber = 0\nwhile number < 3:\n    print(number)\n    number += 1\n```\nOutput: `0`, `1`, `2`.",
      "Choose a `for` loop when you have an iterable to process. Choose a `while` loop when repetition depends on a condition."
    ].join("\n\n");
  }

  const distinct = entries.filter((entry, index, all) => all.findIndex((candidate) => candidate.title === entry.title) === index);
  const query = question.toLowerCase();
  const firstMentionIndex = (entry: PythonKnowledgeEntry): number => {
    const titleTerms = entry.title.toLowerCase().split(/[^a-z0-9+#]+/).filter((term) => term.length > 2);
    const titlePositions = titleTerms.map((term) => query.indexOf(term)).filter((position) => position >= 0);
    if (titlePositions.length) return Math.min(...titlePositions);
    const keywordTerms = entry.keywords.flatMap((term) => term.toLowerCase().split(/[^a-z0-9+#]+/)).filter((term) => term.length > 2);
    const keywordPositions = keywordTerms.map((term) => query.indexOf(term)).filter((position) => position >= 0);
    return keywordPositions.length ? 100_000 + Math.min(...keywordPositions) : Number.MAX_SAFE_INTEGER;
  };
  distinct.sort((left, right) => firstMentionIndex(left) - firstMentionIndex(right));
  const [first, second] = distinct;
  if (!first || !second) return null;
  const clean = (value: string) => value.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
  return [
    `## ${first.title} vs ${second.title}`,
    "| Aspect | First concept | Second concept |",
    `|---|---|---|`,
    `| Meaning | ${clean(first.definition)} | ${clean(second.definition)} |`,
    `| Typical use | ${clean(first.applications)} | ${clean(second.applications)} |`,
    `| Key caution | ${clean(first.commonMistakes)} | ${clean(second.commonMistakes)} |`,
    `**${first.title} example**\n\`\`\`python\n${first.example}\n\`\`\`\nExpected output: \`${first.expectedOutput.replace(/\n/g, " · ")}\``,
    `**${second.title} example**\n\`\`\`python\n${second.example}\n\`\`\`\nExpected output: \`${second.expectedOutput.replace(/\n/g, " · ")}\``
  ].join("\n\n");
}

function formatStepByStep(entry: PythonKnowledgeEntry): string | null {
  if (/loop|iteration/i.test(entry.title)) {
    return [
      "## Trace a for loop step by step",
      "Consider this example:",
      "```python\nfor number in range(3):\n    print(number)\n```",
      "`range(3)` produces the values 0, 1, and 2. Python assigns each value to `number`, runs the indented body, then requests the next value.",
      "| Iteration | `number` | Statement executed | Output |",
      "|---:|---:|---|---:|",
      "| 1 | 0 | `print(number)` | 0 |",
      "| 2 | 1 | `print(number)` | 1 |",
      "| 3 | 2 | `print(number)` | 2 |",
      "After the third value, the iterator is exhausted and the loop ends. The stop value 3 is not included."
    ].join("\n\n");
  }

  if (/searching algorithms/i.test(entry.title) && /binary/i.test(entry.keywords.join(" "))) {
    return [
      "## Binary search: worked trace",
      "Search for `13` in the sorted list `[2, 4, 7, 10, 13, 18, 21]`.",
      "| Step | Low | High | Middle index | Middle value | Decision |",
      "|---:|---:|---:|---:|---:|---|",
      "| 1 | 0 | 6 | 3 | 10 | 13 is larger, so search the right half |",
      "| 2 | 4 | 6 | 5 | 18 | 13 is smaller, so search the left half |",
      "| 3 | 4 | 4 | 4 | 13 | Target found |",
      "Binary search repeatedly discards half of the remaining range, so its time complexity is O(log n). The input must be sorted."
    ].join("\n\n");
  }
  return null;
}

function formatAlternativeExample(entry: PythonKnowledgeEntry): string | null {
  if (/loop|iteration/i.test(entry.title)) {
    return "## Another loop example\n\n```python\ncolors = [\"red\", \"blue\", \"green\"]\nfor color in colors:\n    print(color.upper())\n```\n\n**Output**\n```text\nRED\nBLUE\nGREEN\n```\n\nThe loop visits each string in the list. On each iteration, `color` refers to the next item.";
  }
  if (/lists and list methods/i.test(entry.title)) {
    return "## Another list example\n\n```python\nscores = [88, 92]\nscores.append(95)\nprint(len(scores))\nprint(scores)\n```\n\n**Output**\n```text\n3\n[88, 92, 95]\n```\n\n`append()` adds one item to the end of the list, and `len()` returns the number of items.";
  }
  if (/function definitions/i.test(entry.title)) {
    return "## Another function example\n\n```python\ndef greet(name):\n    return f\"Hello, {name}!\"\n\nmessage = greet(\"Maya\")\nprint(message)\n```\n\n**Output**\n```text\nHello, Maya!\n```\n\nThe argument `\"Maya\"` is passed into the parameter `name`; the function returns a formatted string.";
  }
  if (/dictionaries and mappings/i.test(entry.title)) {
    return "## Another dictionary example\n\n```python\nprices = {\"pen\": 10, \"book\": 50}\nprices[\"pencil\"] = 5\nprint(prices[\"book\"])\n```\n\n**Output**\n```text\n50\n```\n\nA dictionary stores values under keys. The assignment adds a new key-value pair.";
  }
  return null;
}

function formatPracticeQuiz(entry: PythonKnowledgeEntry): string {
  const language = entry.codeLanguage ?? "python";
  return [
    `## Quick practice: ${entry.title}`,
    `**Question 1 — Understanding**\nIn your own words, describe this concept: ${entry.definition}`,
    `**Question 2 — Predict the output**\nRun this example mentally before checking the answer:\n\`\`\`${language}\n${entry.example}\n\`\`\``,
    `**Question 3 — Avoid a mistake**\nName one mistake a beginner should avoid: ${entry.commonMistakes}`,
    "**Answer check**",
    `1. A good answer should explain: ${entry.purpose}`,
    `2. Expected output:\n\`\`\`text\n${entry.expectedOutput}\n\`\`\``,
    `3. Watch for: ${entry.commonMistakes}`,
    "Try answering without looking at the answer check, then ask me to review your responses."
  ].join("\n\n");
}

function getPreviousTopic(history: TutorChatMessage[]): string {
  const previousUser = [...history].reverse().find((item) => item.role === "user" && item.text.trim())?.text ?? "";
  const previousHeading = [...history].reverse()
    .filter((item) => item.role === "assistant")
    .map((item) => item.text.match(/^#{1,3}\s+([^\n]+)/m)?.[1] ?? "")
    .find(Boolean);
  return [previousHeading, previousUser].filter(Boolean).join(" ");
}

function isCodeSpecificQuestion(question: string): boolean {
  return /\b(my code|this code|current code|this program|my program|this snippet|traceback|error|exception|debug|review my code|improve my code|line \d+)\b/i.test(question);
}

async function buildOwnedReply(
  request: TutorRequest,
  context: OwnedTutorFallbackContext,
): Promise<string> {
  const question = request.message.trim();
  const teaching = await import("./ownedTutorTeaching.ts");
  const normalizedQuestion = teaching.normalizeOwnedTutorQuestion(question);
  const intent: OwnedTutorIntent = classifyOwnedTutorIntent(normalizedQuestion);
  // Editor state is read only after the learner explicitly enables sharing.
  const explicitlySharedCode = request.includeCode ? (request.context?.code ?? context.code) : "";
  // A code block pasted into the current message is learner-provided context.
  const embeddedCode = extractPythonCodeFromMessage(question);
  // Only explicit code-directed requests may recover an earlier pasted snippet.
  // A broad concept question must never be redirected to unrelated prior code.
  const isPythonLanguageFollowUp = /^\s*(?:please\s+)?explain\s+python[.!?\s]*$/i.test(normalizedQuestion);
  const isDiagnosticOrReviewRequest = /\b(error|bug|debug|exception|traceback|fix|review|improve|refactor|wrong|incorrect|raise|fail|fails|failing)\b|doesn'?t\s+work|not\s+work(?:s|ing)?/i.test(normalizedQuestion);
  const wantsCodeExplanation = (isCodeExplanationRequest(normalizedQuestion) && !isDiagnosticOrReviewRequest) || isPythonLanguageFollowUp;
  const embeddedCodeHasExplanationRequest = Boolean(embeddedCode) && !isDiagnosticOrReviewRequest && /\b(explain|describe|break\s+down|walk(?:\s+me)?\s+through|go\s+through)\b/i.test(question);
  const historyCode = wantsCodeExplanation ? extractRecentPythonCodeFromHistory(request.history) : "";
  const code = explicitlySharedCode || embeddedCode || historyCode;
  const output = request.includeCode ? (request.context?.output ?? context.output) : "";
  const status = request.includeCode ? (request.context?.status ?? context.status) : "Editor context was not shared";
  const workspace = request.context?.page ?? context.workspace;

  if (code.trim() && (wantsCodeExplanation || embeddedCodeHasExplanationRequest)) {
    return explainPythonCode(code, normalizedQuestion, request.level, output);
  }
  if (!code.trim() && isCodeExplanationRequest(normalizedQuestion)) {
    return "I can explain every statement, variable, loop, and output. I do not have the code in this conversation yet. Paste the code into your message, or explicitly enable Studio code sharing, and I will walk through it line by line.";
  }

  if (intent === "greeting" && !teaching.isOwnedTutorOverviewRequest(normalizedQuestion) && !teaching.isOwnedPythonProgrammingQuery(normalizedQuestion) && !isOwnedKnowledgeDomainQuery(normalizedQuestion)) {
    return "Hello! I’m CODEVISUAL’s own programming tutor. I run entirely in this browser using our locally trained intent model, curated subject knowledge, and code-analysis logic. What would you like to learn today?";
  }

  if (intent === "capabilities") {
    return "I’m CODEVISUAL Owned AI. I can teach Python, JavaScript, TypeScript, HTML, CSS, SQL, algorithms, data structures, computer-science fundamentals, software engineering, and introductory machine learning. I retrieve relevant lessons on demand, provide examples and expected output, handle contextual follow-ups, and inspect code when you explicitly share it. I run in this browser without a remote inference server or third-party model download. My current system is a trained intent classifier plus a local knowledge/reasoning engine—not yet a general-purpose generative LLM.";
  }

  if (intent === "unsupported" && !isOwnedKnowledgeDomainQuery(normalizedQuestion) && !teaching.isOwnedPythonProgrammingQuery(normalizedQuestion)) {
    return "I’m designed for programming education inside CODEVISUAL. I can help with Python, JavaScript, TypeScript, HTML, CSS, SQL, algorithms, data structures, computer-science concepts, software engineering, testing, and introductory machine learning. I don’t have live web access or general-purpose services such as weather, bookings, or current news.";
  }

  if (code.trim() && (intent === "code_help" || intent === "review_code" || isCodeSpecificQuestion(question))) {
    return getOwnedCodeAnalysisReply(code, question, output, status, workspace);
  }

  let retrievalQuestion = normalizedQuestion;
  const previousTopic = getPreviousTopic(request.history);
  const isContextualFollowUp = intent === "follow_up" || /\b(that|this|another|one more|same topic|more simply|simpler|quiz|test me|that output|the output)\b/i.test(question);
  if (isContextualFollowUp && previousTopic) retrievalQuestion = `${previousTopic} ${question}`;

  const retrievalQueries = teaching.buildOwnedTutorRetrievalQueries(retrievalQuestion);
  const overviewRequest = teaching.isOwnedTutorOverviewRequest(normalizedQuestion);
  // Ordinary questions stay cheap; a subject overview needs a wider candidate
  // pool so low-frequency foundational topics are not discarded before ordering.
  const perQueryLimit = overviewRequest ? 48 : 8;
  const retrievalBatches = await Promise.all(retrievalQueries.map((query) =>
    retrieveOwnedKnowledge(query, perQueryLimit),
  ));
  // Reciprocal-rank fusion rewards lessons found by both the original and
  // synonym-expanded query instead of blindly appending the second result set.
  const fusedKnowledge = new Map<string, { entry: PythonKnowledgeEntry; score: number }>();
  retrievalBatches.forEach((batch, queryIndex) => {
    const queryWeight = queryIndex === 0 ? 1 : 0.85;
    batch.forEach((entry, rank) => {
      const current = fusedKnowledge.get(entry.title) ?? { entry, score: 0 };
      current.score += queryWeight / (60 + rank + 1);
      fusedKnowledge.set(entry.title, current);
    });
  });
  const matches = [...fusedKnowledge.values()]
    .sort((left, right) => right.score - left.score || left.entry.title.localeCompare(right.entry.title))
    .map((item) => item.entry);
  const bestMatch = matches[0];

  if (matches.length >= 3 && overviewRequest) {
    return teaching.composeOwnedTutorOverview(matches, normalizedQuestion);
  }
  const genericFollowUpWithoutTopic = !previousTopic && /^(?:please\s+)?(?:show|give|provide)\s+(?:(?:me)\s+)?(?:another|one more|a different)\s+example[.!?]*$/i.test(question)
    || (!previousTopic && /^(?:please\s+)?(?:give|make|create)\s+(?:me\s+)?(?:a\s+)?(?:practice\s+)?quiz[.!?]*$/i.test(question))
    || (!previousTopic && /^(?:please\s+)?(?:explain\s+)?(?:that|this)\s+(?:more\s+)?(?:simply|clearly|slowly)[.!?]*$/i.test(question));
  if (genericFollowUpWithoutTopic) {
    return "Which Python topic are you referring to? Tell me the concept and I’ll give you another example, a simpler explanation, or a practice quiz.";
  }

  if (/\b(compare|comparison|difference between|different from|versus|\bvs\b)\b/i.test(question)) {
    const comparison = formatComparison(matches, question);
    if (comparison) return comparison;
  }

  if (bestMatch && /\b(quiz|test my knowledge|test my understanding)\b/i.test(question)) {
    return formatPracticeQuiz(bestMatch);
  }

  if (bestMatch && /\b(another example|different example|one more example)\b/i.test(question)) {
    const alternative = formatAlternativeExample(bestMatch);
    if (alternative) return alternative;
  }

  if (bestMatch && /\b(step by step|step-by-step|trace each|walk through the iterations|what does that output mean|explain that output)\b/i.test(question)) {
    const trace = formatStepByStep(bestMatch);
    if (trace) return trace;
  }
  if (!bestMatch && intent === "unknown") {
    return "I’m not sure I understood that request. I’m designed for programming education across Python, JavaScript, web development, SQL, algorithms, data structures, and software engineering. Try asking a specific concept question, and I’ll search the relevant local subject library.";
  }
  if (bestMatch && intent === "learning_activity") {
    const topic = bestMatch.title;
    if (/practice|quiz|challenge|exercise|task|test my understanding/i.test(question)) {
      const language = bestMatch.codeLanguage ?? "python";
      return `## Practice challenge: ${topic}\n\n${bestMatch.definition}\n\n**Your task**\nCreate a short ${language} example that demonstrates ${topic.toLowerCase()}. Include at least one meaningful input or value and show the result.\n\n**Hint**\n\`\`\`${language}\n${bestMatch.syntax || bestMatch.example}\n\`\`\`\n\nTry solving it before looking at the lesson example. When you are ready, share your code and I’ll review it.`;
    }
    return formatLesson(bestMatch, request.level, question, matches.slice(1, 4));
  }
  if (bestMatch) return formatLesson(bestMatch, request.level, question, matches.slice(1, 4));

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
  const knowledge = getOwnedKnowledgePackCatalog();
  const topicCount = knowledge.reduce((total, pack) => total + pack.topicCount, 0);
  onStatus?.(`CODEVISUAL Owned AI · ${topicCount} local lessons across ${knowledge.length} subject packs · loading relevant knowledge on demand`);
  await Promise.resolve();
  throwIfAborted(signal);
  const reply = await buildOwnedReply(request, fallbackContext);
  throwIfAborted(signal);
  if (!reply.trim()) throw new Error("CODEVISUAL Owned AI could not produce a verified response.");
  return { reply, source: "ai" };
}

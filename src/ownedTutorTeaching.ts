import type { PythonKnowledgeEntry } from "./ownedTutorKnowledge.ts";

export type OwnedTeachingLevel = "beginner" | "intermediate" | "advanced";

const TYPO_CORRECTIONS: Array<[RegExp, string]> = [
  [/\bpyhton\b/gi, "python"],
  [/\bpythn\b/gi, "python"],
  [/\bfunciton\b/gi, "function"],
  [/\bfuntion\b/gi, "function"],
  [/\barguements\b/gi, "arguments"],
  [/\barguement\b/gi, "argument"],
  [/\bvariabels\b/gi, "variables"],
  [/\bvariabel\b/gi, "variable"],
  [/\bdictionery\b/gi, "dictionary"],
  [/\brecusion\b/gi, "recursion"],
  [/\biteraton\b/gi, "iteration"],
  [/\bparamters\b/gi, "parameters"],
];

const QUERY_EXPANSIONS: Array<{ pattern: RegExp; terms: string }> = [
  { pattern: /\b(loop|loops|looping|iterate|iteration|iterations|repetition|repeat)\b/i, terms: "iteration iterable repetition for while range" },
  { pattern: /\b(function|functions|def|callable)\b/i, terms: "function definition parameter argument return callable" },
  { pattern: /\b(inheritance|polymorphism|encapsulation|constructor|self|super|property|descriptor|protocol)\b/i, terms: "class object instance inheritance polymorphism encapsulation method constructor self super property descriptor protocol" },
  { pattern: /\b(string|strings|text|unicode|f-string|formatting)\b/i, terms: "string str text unicode slicing formatting f-string immutable methods" },
  { pattern: /\b(mutable|immutable|mutability|aliasing|references?)\b/i, terms: "object references mutability mutable immutable aliasing shallow copy deep copy identity" },
  { pattern: /\b(exception|exceptions|traceback|bug|debug)\b|\btry\s+except\b|\btry\s*\/\s*except\b|\bfinally\s+block\b|\braise\s+exception\b/i, terms: "exception try except else finally raise traceback handling" },
  { pattern: /\b(parameter|parameters|argument|arguments)\b/i, terms: "function signature positional keyword default parameter argument" },
  { pattern: /\b(list|lists|array|arrays)\b/i, terms: "list sequence mutable append extend index slice" },
  { pattern: /\b(tuple|tuples)\b/i, terms: "tuple immutable sequence unpacking" },
  { pattern: /\b(dictionary|dictionaries|dict|mapping|maps)\b/i, terms: "dictionary dict mapping key value hash lookup" },
  { pattern: /\b(sets|unique|duplicates)\b|\bset\s+(?:data\s+structure|membership|union|intersection)\b/i, terms: "set uniqueness membership union intersection hash" },
  { pattern: /\b(condition|conditions|branch|branching|decision)\b/i, terms: "if elif else boolean truth value conditional" },
  { pattern: /\b(error|errors|exception|exceptions|traceback|bug|debug)\b/i, terms: "exception traceback debugging NameError TypeError ValueError" },
  { pattern: /\b(class|classes|object|objects|oop)\b/i, terms: "class object instance constructor method inheritance polymorphism" },
  { pattern: /\b(generator|generators|yield|lazy)\b/i, terms: "generator iterator iterable yield lazy next StopIteration" },
  { pattern: /\b(decorator|decorators|closure|closures)\b/i, terms: "decorator wrapper closure higher order function functools" },
  { pattern: /\b(async|asynchronous|await|coroutine|coroutines)\b/i, terms: "async await coroutine asyncio event loop concurrency" },
  { pattern: /\b(complexity|big\s*o|performance|scalability)\b/i, terms: "time complexity space complexity asymptotic algorithm analysis" },
  { pattern: /\b(file|files|filesystem|path)\b/i, terms: "file handling pathlib open read write encoding context manager" },
];

export function normalizeOwnedTutorQuestion(question: string): string {
  let normalized = question.normalize("NFKC").replace(/\s+/g, " ").trim();
  for (const [pattern, replacement] of TYPO_CORRECTIONS) {
    normalized = normalized.replace(pattern, (matched) => {
      if (matched === matched.toUpperCase()) return replacement.toUpperCase();
      if (matched[0] === matched[0]?.toUpperCase()) return `${replacement[0]?.toUpperCase() ?? ""}${replacement.slice(1)}`;
      return replacement;
    });
  }
  return normalized;
}

/** Returns at most two retrieval queries: the learner's wording first, then a bounded synonym expansion. */
export function buildOwnedTutorRetrievalQueries(question: string): string[] {
  const normalized = normalizeOwnedTutorQuestion(question);
  if (!normalized) return [];
  const terms = QUERY_EXPANSIONS
    .filter((item) => item.pattern.test(normalized))
    .map((item) => item.terms);

  // A subject-wide request needs representative vocabulary; the word "Python"
  // alone is too weak to retrieve a balanced set of lessons from the local index.
  if (isOwnedTutorOverviewRequest(normalized)) {
    if (/\bpython\b/i.test(normalized)) {
      terms.push("variables assignment data types operators expressions conditions loops iteration strings lists tuples sets dictionaries functions parameters arguments classes objects exceptions modules imports files algorithms");
    } else if (/\bjavascript\b|\btypescript\b/i.test(normalized)) {
      terms.push("variables types functions arrays objects classes modules promises asynchronous programming browser events types interfaces");
    } else if (/\bsql\b/i.test(normalized)) {
      terms.push("tables select insert update delete joins filtering grouping aggregation transactions indexes constraints normalization");
    } else if (/\bhtml\b|\bcss\b|\bweb\s+development\b/i.test(normalized)) {
      terms.push("elements semantic markup selectors layout flexbox grid responsive design accessibility browser document javascript forms web workers");
    } else if (/\balgorithms?\b/i.test(normalized)) {
      terms.push("searching sorting graph traversal dynamic programming greedy backtracking time complexity space complexity");
    } else if (/\bdata\s+structures?\b/i.test(normalized)) {
      terms.push("arrays lists linked lists stacks queues trees graphs hash tables heaps tries traversal");
    } else if (/\bcomputer\s+science\b/i.test(normalized)) {
      terms.push("algorithms data structures operating systems networking compilers memory processes threads databases computer architecture");
    } else if (/\bsoftware\s+engineering\b/i.test(normalized)) {
      terms.push("git version control testing code review debugging continuous integration security maintainability design patterns");
    } else if (/\bmachine\s+learning\b/i.test(normalized)) {
      terms.push("supervised learning unsupervised learning neural networks training evaluation overfitting precision recall embeddings");
    }
  }

  if (!terms.length) return [normalized];
  const expanded = `${normalized} ${[...new Set(terms)].join(" ")}`;
  return expanded === normalized ? [normalized] : [normalized, expanded];
}

export function isOwnedTutorOverviewRequest(question: string): boolean {
  const explicitGuide = /\b(?:roadmap|overview|complete\s+guide|full\s+guide|all\s+topics|learning\s+path)\b/i.test(question);
  const namedSubject = /\b(?:python|javascript|typescript|sql|html|css|web\s+development|computer\s+science|machine\s+learning|algorithms?|data\s+structures?|software\s+engineering)\b/i.test(question);
  const subjectWideRequest = namedSubject && /\b(?:from\s+scratch|everything\s+about|every\s+thing\s+about|everything\s+in|every\s+thing\s+in|all\s+about|all\s+of|fundamentals|the\s+basics|entire)\b/i.test(question);
  const exactSubjectRequest = /^\s*(?:please\s+)?(?:teach\s+me|learn|explain|tell\s+me\s+about)\s+(?:python|javascript|typescript|sql|html|css|web\s+development|computer\s+science|machine\s+learning|algorithms?|data\s+structures?|software\s+engineering)\s*[.!?]*$/i.test(question);
  return explicitGuide || subjectWideRequest || exactSubjectRequest;
}

/** Treat unqualified core programming concepts as Python by default inside the Python learning tutor. */
export function isOwnedPythonProgrammingQuery(question: string): boolean {
  const hasCoreConcept = /\b(variable|variables|assignment|assign|data\s+types?|integer|float|string|strings|boolean|operator|operators|expression|expressions|loop|loops|iteration|iterate|repeat|range|function|functions|lambda|def|return|parameter|parameters|argument|arguments|list|lists|tuple|tuples|dictionary|dictionaries|dict|sets|condition|conditions|if\s+statement|elif|else|class|classes|object|objects|method|methods|recursion|recursive|generator|generators|iterator|iterators|iterable|iterables|decorator|decorators|exception|exceptions|traceback|debug|debugging|module|modules|import|file\s+handling|json|csv|comprehension|comprehensions|slicing|slice|hashing|mutability|mutable|immutable|namespace|scope|async|await|coroutine|coroutines|sorting|sort\s+a\s+list|searching|algorithm|algorithms|inheritance|polymorphism|encapsulation|constructor|super|property|properties|descriptor|descriptors|protocol|protocols|context\s+manager|input|output|print|f-string|unicode|bytecode|interpreter|generator\s+expression)\b/i.test(question);
  const isSetVerb = /\bset\s+(?:up|a|an|the|your|my|this|that|value|variable|equal|to)\b/i.test(question);
  const setConcept = !isSetVerb && /\bset\b/i.test(question)
    && (/\b(python|data\s+structure|unique|duplicates?|membership|union|intersection|hash(?:ing)?)\b/i.test(question)
      || /^\s*(?:(?:what\s+is|explain|teach\s+me(?:\s+about)?|describe)\s+)(?:a\s+)?set(?:s)?[?.!\s]*$/i.test(question));
  const exceptionSyntax = /\b(?:try\s+except|try\s*\/\s*except|exception\s+handling|except\s+block|finally\s+block|raise\s+(?:an?\s+)?exception|assert\s+statement)\b/i.test(question);
  const selfConcept = /\bself\b/i.test(question) && /\b(python|class|method|instance|constructor|attribute)\b/i.test(question);
  return hasCoreConcept || setConcept || exceptionSyntax || selfConcept;
}

function analogyFor(entry: PythonKnowledgeEntry): string | null {
  const title = entry.title.toLowerCase();
  if (/loop|iteration/.test(title)) return "Imagine processing a class list: you take one student at a time and perform the same task for each one. A loop does that repetition for the items in an iterable.";
  if (/variable|assignment/.test(title)) return "Think of a variable name as a label that lets your program refer to a value. In Python, the name refers to an object; assignment binds the name to that object.";
  if (/function definitions/.test(title)) return "A function is like a reusable recipe: parameters are the information supplied, the body is the set of steps, and `return` sends a result back to the caller.";
  if (/lists and list methods/.test(title)) return "A list is an ordered collection you can update. You can retrieve an item by its position, append new items, and iterate through its contents.";
  if (/dictionaries and mappings/.test(title)) return "A dictionary is like a lookup table: you provide a key, and Python finds the value associated with it.";
  if (/conditions and truth/.test(title)) return "A condition is a decision point. Python checks whether the expression is true, then follows the matching indented branch.";
  if (/recursion/.test(title)) return "Recursion solves a problem by solving a smaller version of the same problem. A base case tells it when to stop.";
  if (/classes, objects/.test(title)) return "A class describes how a kind of object is structured and behaves. Each instance is a particular object created from that description.";
  if (/iterators and generators/.test(title)) return "An iterator is like a source that hands over the next item when requested, rather than requiring every item to be stored in a new list first.";
  return null;
}

function explainExampleLine(line: string, index: number, language: string, activeLoop: string | null): string {
  const trimmed = line.trim();
  if (!trimmed) return "Separates nearby statements for readability; it does not execute.";
  if (/^(#|\/\/|--)/.test(trimmed)) return "A comment for the reader. The language ignores it during normal execution.";
  if (/^for\s+([A-Za-z_]\w*)\s+in\s+range\(([^)]*)\)\s*:/i.test(trimmed)) {
    const match = trimmed.match(/^for\s+([A-Za-z_]\w*)\s+in\s+range\(([^)]*)\)\s*:/i);
    const variable = match?.[1] ?? "item";
    const args = (match?.[2] ?? "").split(",").map((part) => part.trim());
    const numbers = args.map(Number);
    if (args.length >= 1 && args.length <= 3 && args.every((part) => /^-?\d+$/.test(part)) && numbers.every(Number.isFinite)) {
      const start = numbers.length === 1 ? 0 : numbers[0] ?? 0;
      const stop = numbers.length === 1 ? numbers[0] ?? 0 : numbers[1] ?? 0;
      const step = numbers.length === 3 ? numbers[2] ?? 0 : 1;
      if (step !== 0) {
        const values: number[] = [];
        for (let value = start; step > 0 ? value < stop : value > stop; value += step) {
          values.push(value);
          if (values.length > 20) break;
        }
        return `Starts a \`for\` loop. Python assigns each value from \`range(${args.join(", ")})\` to \`${variable}\`, then executes the indented body. Values in this example: ${values.length ? values.join(", ") : "none"}. The stop value is excluded.`;
      }
    }
    return `Starts a \`for\` loop. Python assigns each generated value to \`${variable}\` and runs the indented body for that value.`;
  }
  if (/^for\s+([A-Za-z_]\w*)\s+in\s+.+:\s*$/.test(trimmed)) {
    const variable = trimmed.match(/^for\s+([A-Za-z_]\w*)/)?.[1] ?? "item";
    return `Starts a \`for\` loop. Python takes the next item from the iterable, stores it in \`${variable}\`, and runs the indented body.`;
  }
  if (/^while\s+.+:\s*$/.test(trimmed)) return "Starts a `while` loop. Python checks the condition before each iteration and repeats the indented body while it remains true.";
  if (/^(?:if|elif)\s+.+:\s*$/.test(trimmed)) return "Checks a condition. Python runs the indented branch only when that condition is true; `elif` is checked only when earlier branches did not run.";
  if (/^else\s*:\s*$/.test(trimmed)) return "Begins the alternative branch. Python runs this block when the preceding `if` condition was false, or when the matching loop/try construct reaches its `else` case.";
  if (/^def\s+([A-Za-z_]\w*)\s*\((.*)\)\s*:\s*$/.test(trimmed)) {
    const name = trimmed.match(/^def\s+([A-Za-z_]\w*)/)?.[1] ?? "function";
    return `Defines the function ${name}. Its indented body runs when the function is called, not merely when Python reads this definition.`;
  }
  if (/^class\s+([A-Za-z_]\w*)/.test(trimmed)) {
    const name = trimmed.match(/^class\s+([A-Za-z_]\w*)/)?.[1] ?? "class";
    return `Defines the class ${name}, which describes the attributes and behavior of instances created from it.`;
  }
  if (/^return\b/.test(trimmed)) return "Sends a value back to the code that called the current function. Execution of that function returns at this statement.";
  if (/^yield\b/.test(trimmed)) return "Produces a value from a generator and suspends the function until the next value is requested.";
  if (/^print\s*\(/.test(trimmed) || /^console\.log\s*\(/.test(trimmed)) return `Displays the value of the supplied expression${activeLoop ? ` for the current loop item (${activeLoop})` : ""}.`;
  if (/^(?:import|from)\s+/.test(trimmed)) return "Makes functionality from another module available to this code. The imported module must be available in the runtime.";
  if (/^[A-Za-z_]\w*\s*(?::[^=]+)?\s*(?:=|\+=|-=|\*=|\/=)/.test(trimmed)) return "Evaluates the expression on the right and assigns or updates the value associated with the name on the left.";
  if (/\.append\s*\(/.test(trimmed)) return "Calls `append()` to add one item to the end of the list. The existing list is modified.";
  if (/\.extend\s*\(/.test(trimmed)) return "Calls `extend()` to add each item from an iterable to the list.";
  if (/\.pop\s*\(/.test(trimmed)) return "Calls `pop()` to remove and return an item from the collection (the final item by default for a list).";
  if (/^\s{1,}/.test(line) && activeLoop) return `This indented statement belongs to the loop body and runs for the current item (${activeLoop}).`;
  if (language.toLowerCase() === "python") return `Python executes this statement at line ${index + 1}. Its exact effect depends on the values and objects available at runtime.`;
  return `This line is part of the ${language} example. Its exact effect depends on the surrounding program and runtime values.`;
}

function buildWalkthrough(entry: PythonKnowledgeEntry): string | null {
  const language = entry.codeLanguage ?? "python";
  if (language.toLowerCase() !== "python") return null;
  const lines: string[] = entry.example.split(/\r?\n/);
  const nonEmpty = lines
    .map((line: string, index: number): { line: string; index: number } => ({ line, index }))
    .filter((item: { line: string; index: number }) => item.line.trim());
  if (!nonEmpty.length || nonEmpty.length > 10) return null;
  let activeLoop: string | null = null;
  const explained = nonEmpty.map(({ line, index }) => {
    const loop = line.trim().match(/^for\s+([A-Za-z_]\w*)\s+in\s+/);
    if (loop) activeLoop = loop[1] ?? "item";
    else if (activeLoop && !/^\s+/.test(line)) activeLoop = null;
    return `**Line ${index + 1}:** \`${line.trim()}\`\n${explainExampleLine(line, index, language, activeLoop)}`;
  });
  return `### Read the example\n${explained.join("\n\n")}`;
}

function isSimpleRequest(question: string): boolean {
  return /\b(simplify|simplified|simply|simpler|more simply|simple terms|in simple words|like i am|beginner friendly|easy way|explain like a beginner|plain english)\b/i.test(question);
}

function isDeepRequest(question: string, level: OwnedTeachingLevel): boolean {
  return level === "advanced" || /\b(in detail|detailed|in depth|deep dive|thorough|comprehensive|internals|under the hood|advanced|every aspect|everything about|all aspects|complete explanation)\b/i.test(question);
}

export function composeOwnedTutorLesson(
  entry: PythonKnowledgeEntry,
  level: OwnedTeachingLevel,
  question: string,
  relatedEntries: PythonKnowledgeEntry[] = [],
): string {
  const language = entry.codeLanguage ?? "python";
  const simple = isSimpleRequest(question);
  const deep = !simple && isDeepRequest(question, level);
  const wantsSyntax = /\b(syntax|how to write|structure|format)\b/i.test(question);
  const wantsRelated = deep || /\b(related concepts|what connects|connected to|prerequisite)\b/i.test(question);
  const wantsOnlyCode = /\b(?:only|just)\s+(?:(?:give|show|provide|send|return)\s+(?:me\s+)?(?:only\s+)?(?:the\s+)?)?(?:the\s+)?(?:code|example)\b|\b(?:code|example)\s+only\b/i.test(question);
  const wantsOnlyOutput = /\b(?:only|just)\s+(?:the\s+)?(?:output|result)\b/i.test(question);
  const analogy = analogyFor(entry);
  if (wantsOnlyCode && entry.example.trim()) {
    return `\`\`\`${language}\n${entry.example}\n\`\`\``;
  }
  if (wantsOnlyOutput) return `### Expected output\n\`\`\`text\n${entry.expectedOutput}\n\`\`\``;
  const parts: string[] = [`## ${entry.title}`, `### What it is\n${entry.definition}`];

  if (analogy) parts.push(`### In plain English\n${analogy}`);
  if (!simple) {
    parts.push(`### Why it matters\n${entry.purpose}`);
    parts.push(`### How it works\n${entry.mechanism}`);
  }
  if (wantsSyntax && entry.syntax.trim()) {
    parts.push(`### Syntax\n\`\`\`${language}\n${entry.syntax}\n\`\`\``);
  }
  if (deep || /\b(what problem|problem does|problem solved)\b/i.test(question)) {
    parts.push(`### Problem it solves\n${entry.problem}`);
  }

  if (entry.example.trim()) {
    parts.push(`### Example\n\`\`\`${language}\n${entry.example}\n\`\`\``);
    const walkthrough = buildWalkthrough(entry);
    if (walkthrough) parts.push(walkthrough);
    parts.push(`### Expected output\n\`\`\`text\n${entry.expectedOutput}\n\`\`\``);
  }

  if (!simple) {
    parts.push(`### Common mistakes to avoid\n${entry.commonMistakes}`);
    parts.push(`### Where you can use it\n${entry.applications}`);
  }

  if (deep) parts.push(`### Advanced detail\n${entry.advanced}`);
  if (wantsRelated) {
    parts.push(`### Related concepts\n${entry.related}`);
    const supporting = relatedEntries
      .filter((candidate) => candidate.title !== entry.title)
      .slice(0, 2);
    if (supporting.length) {
      parts.push(`### Connected topics\n${supporting.map((candidate) => `- **${candidate.title}:** ${candidate.definition}`).join("\n")}`);
    }
  }

  if (simple) {
    parts.push("### Remember\nFocus on what the construct does, what information it uses, and what changes after it runs.");
  } else {
    parts.push("### Check your understanding\nBefore running the example, predict what it will display. Then change one input or value, run it in Python Studio, and compare the result with your prediction.");
  }
  return parts.join("\n\n");
}

const PYTHON_OVERVIEW_ORDER = [
  "Variables and assignment",
  "Built-in types and conversion",
  "Operators and expressions",
  "Conditions and truth values",
  "Loops and iteration",
  "Strings and text processing",
  "Lists and list methods",
  "Tuples and immutable records",
  "Sets and uniqueness",
  "Dictionaries and mappings",
  "Function definitions and return values",
  "Arguments, defaults, and scope",
  "Classes, objects, and constructors",
  "Exceptions and traceback interpretation",
  "Modules, packages, and imports",
];

export function composeOwnedTutorOverview(entries: PythonKnowledgeEntry[], question: string): string {
  const unique = entries.filter((entry, index, all) => all.findIndex((candidate) => candidate.title === entry.title) === index);
  if (!unique.length) return "Tell me which programming subject you want to explore, and I will build a learning path from the local CODEVISUAL knowledge library.";

  const isPythonOverview = /\bpython\b/i.test(question);
  const priority = new Map(PYTHON_OVERVIEW_ORDER.map((title, index) => [title, index]));
  // Broad Python maps are learning paths, not raw relevance dumps: start with
  // foundations, then move toward collections, functions, and advanced ideas.
  const ordered = isPythonOverview
    ? [...unique].sort((left, right) => {
        const leftRank = priority.get(left.title) ?? Number.MAX_SAFE_INTEGER;
        const rightRank = priority.get(right.title) ?? Number.MAX_SAFE_INTEGER;
        return leftRank - rightRank;
      })
    : unique;
  const selected = ordered.slice(0, 10);
  const subject = isPythonOverview ? "Python" : selected[0]?.category.replace(/\s+fundamentals$/i, "") ?? "Programming";
  const topics = selected.map((entry, index) => `${index + 1}. **${entry.title}**\n   ${entry.definition}`).join("\n\n");
  return `## ${subject} learning map\n\nHere is a structured starting path through the topics available in the local knowledge library. It prioritizes foundations before more advanced material; it is not a claim that this list covers every part of the language.\n\n${topics}\n\nChoose any topic and ask for a beginner explanation, a detailed walkthrough, practical examples, common mistakes, or a quiz. I can build the next explanation around that topic.`;
}

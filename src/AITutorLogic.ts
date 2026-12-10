// Shared local tutor logic. Kept separate from the interactive tutor UI so
// lightweight CODEVISUAL Owned AI chat does not download the full tutor workspace.
export type Mode = "Explain Code" | "Find Errors" | "Suggest Fixes" | "Ask About My Program";

export const concepts = [
  {
    title: "Variables",
    description: "Variables store values that your program can use and change.",
    example: "name = 'Alex'\nage = 20\nprint(name, age)"
  },
  {
    title: "Loops",
    description: "Loops repeat instructions. A for loop is useful when you know what you want to iterate over.",
    example: "for number in range(5):\n    print(number)"
  },
  {
    title: "Functions",
    description: "Functions package reusable instructions into a named block.",
    example: "def greet(name):\n    return 'Hello ' + name\n\nprint(greet('Alex'))"
  },
  {
    title: "Lists",
    description: "Lists store ordered collections of values.",
    example: "numbers = [10, 20, 30]\nnumbers.append(40)\nprint(numbers)"
  },
  {
    title: "Conditions",
    description: "Conditional statements choose which instructions run based on a condition.",
    example: "score = 75\nif score >= 50:\n    print('Pass')\nelse:\n    print('Try again')"
  },
  {
    title: "Dictionaries",
    description: "Dictionaries store key-value pairs for quick access to related information.",
    example: "student = {'name': 'Alex', 'score': 90}\nprint(student['name'])"
  }
];

export function analyze(code: string, mode: Mode, question: string) {
  const findings: string[] = [];

  if (!code.trim()) {
    return "Add some Python code to the editor and I can help you understand it.";
  }

  if (mode === "Explain Code") {
    const lines = code.split("\n").filter(line => line.trim());
    const details = [
      `Your program contains ${lines.length} non-empty lines.`,
      code.includes("def ") ? "It defines at least one function." : "It does not appear to define a function.",
      code.includes("for ") || code.includes("while ") ? "It contains a loop." : "No obvious loop was detected.",
      code.includes("if ") ? "It contains a conditional statement." : "No obvious conditional statement was detected.",
      code.includes("print(") ? "It displays information using print()." : "It does not contain an obvious print() statement."
    ];
    return details.join("\n\n") + "\n\nRead the code from top to bottom. Python executes instructions in order, except when functions, loops, or conditions change that flow.";
  }

  if (mode === "Find Errors") {
    if (/\t/.test(code) && / {4}/.test(code)) findings.push("Possible mixed indentation: use consistent spaces or tabs.");
    if (/\bpritn\s*\(/.test(code)) findings.push("Possible typo: did you mean print()?");
    if (/\bpritn\b/.test(code)) findings.push("The name 'pritn' may be a spelling mistake.");
    if (/=\s*$/.test(code)) findings.push("An assignment appears incomplete.");
    if (/:\s*\n\S/.test(code)) findings.push("Check indentation after a colon. The following block usually needs indentation.");
    if (/\beval\s*\(/.test(code)) findings.push("eval() can execute dynamic code. Avoid it when possible.");
    if (/except\s*:/.test(code)) findings.push("A bare except catches too many errors. Consider catching a specific exception.");
    if (!findings.length) return "No obvious problems were detected by these basic checks. This is not a full Python syntax or security analysis. Run your code to verify it.";
    return findings.map((item, index) => `${index + 1}. ${item}`).join("\n\n");
  }

  if (mode === "Suggest Fixes") {
    if (code.includes("==") && code.includes("if ")) findings.push("Your comparison uses ==, which checks equality. Use = only when assigning a value.");
    if (code.includes("range(")) findings.push("Remember that range() normally excludes its ending number.");
    if (code.includes("input(")) findings.push("input() returns text. Convert it with int() or float() if you need a number.");
    if (code.includes("def ") && !code.includes("return")) findings.push("If a function should produce a result, consider adding a return statement.");
    if (code.includes("while True")) findings.push("Make sure your while loop has a condition or break statement that allows it to stop.");
    if (!findings.length) findings.push("Keep functions small, use meaningful variable names, and test your code with normal and unusual inputs.");
    return findings.map((item, index) => `${index + 1}. ${item}`).join("\n\n");
  }

  return question.trim()
    ? `Question: ${question}\n\nBased on your code:\n${code.slice(0, 1200)}\n\nStart by identifying the relevant variable, function, loop, or condition. Trace its values step by step. This tutor uses local code patterns and does not send your code to an AI service.`
    : "Type a question about your program in the question box.";
}

export function getOwnedCodeAnalysisReply(
  code: string,
  question: string,
  output = "",
  status = "Ready",
  workspace = "CODEVISUAL"
): string {
  const q = question.trim();
  const lower = q.toLowerCase();
  const cleanCode = code.trim();

  if (output.trim() && /\b(error|bug|debug|fix|exception|traceback|why)\b/.test(lower)) {
    const errorLine = output.split(/\r?\n/).reverse().find((line) => /\b(?:\w+Error|Exception):/.test(line));
    const match = errorLine?.match(/\b([A-Za-z]+(?:Error|Exception)):\s*(.*)$/);
    if (match) {
      const explanations: Record<string, string> = {
        NameError: "Python could not find a variable or function with that name. Check spelling, scope, and whether it was defined before use.",
        TypeError: "An operation received a value of an incompatible type. Check the types passed to the operator or function.",
        ValueError: "The value has the right general type but is not acceptable for this operation. Validate or convert the input.",
        IndexError: "A sequence index is outside its valid range. Check its length and remember that indexes start at zero.",
        KeyError: "A dictionary key does not exist. Check the key or use dict.get() when a missing key is expected.",
        ZeroDivisionError: "A division used zero as its denominator. Check the divisor before dividing.",
        AttributeError: "The object does not provide the requested attribute or method. Check its type and attribute spelling.",
        ModuleNotFoundError: "Python could not locate an imported module. Check the module name and whether it is available in this Pyodide runtime.",
        IndentationError: "Python found inconsistent or unexpected indentation. Align statements within their intended block.",
        SyntaxError: "Python could not parse the source. Check the reported line, quotes, brackets, colons, and indentation.",
        ImportError: "Python found the import target but could not load the requested name. Check the module's available API."
      };
      return `I found a Python error in the latest output.\n\n**${match[1]}**\n${match[2] || "No additional error message was provided."}\n\n**What it usually means**\n${explanations[match[1]] || "Inspect the final traceback line, then follow the traceback to the statement in your code that triggered it."}\n\n**Next step**\nUse the traceback's file and line information to locate the failing statement. Share the relevant lines and intended behavior if you want help narrowing down the fix.\n\nThis diagnosis uses the error text and local rules; it is not a full execution-aware AI analysis.`;
    }
  }

  if (/^(hi|hello|hey|good morning|good afternoon|good evening|how are you)[!.\s]*$/i.test(q)) {
    return "Hello! 👋 I'm CODEVISUAL Owned AI, your local CODEVISUAL tutor. I can explain Python concepts, walk through code in Python Code Studio, identify common coding mistakes, and help you understand algorithms and data structures. What would you like to explore?";
  }

  if (/what can you do|help me|help menu|capabilities|who are you/i.test(lower)) {
    return "I'm CODEVISUAL Owned AI, the built-in CODEVISUAL learning assistant. I can:\n\n• Explain common Python concepts with examples.\n• Review the code currently open in Python Code Studio.\n• Run basic pattern-based checks for common mistakes.\n• Explain the latest Studio output or traceback when available.\n• Give learning guidance for algorithms, data structures, databases, and web development.\n\nThis version uses local rules and explanations, not a remote generative AI model. It works without an API key or internet connection.";
  }

  const concepts: Array<{ pattern: RegExp; title: string; answer: string }> = [
    { pattern: /\b(variable|variables)\b/, title: "Variables", answer: "A variable is a name that refers to a value. Example:\n\n```python\nscore = 95\nstudent = \"Maya\"\nprint(student, score)\n```\n\nHere, `student` refers to text and `score` refers to an integer. The `=` symbol assigns a value; it does not test equality." },
    { pattern: /\b(for loop|while loop|loops?|iteration|iterate)\b/, title: "Loops", answer: "A loop repeats a block of code. A `for` loop visits items in a sequence; a `while` loop repeats while a condition stays true.\n\n```python\nfor number in range(3):\n    print(number)\n```\n\nThis prints 0, 1, and 2. `range(3)` stops before 3. Indentation determines which statements belong to the loop." },
    { pattern: /\b(function|functions|def keyword|parameters?|arguments?)\b/, title: "Functions", answer: "A function is a reusable block of code. Define it with `def`, pass information through parameters, and send a result back with `return`.\n\n```python\ndef add(a, b):\n    return a + b\n\nanswer = add(2, 3)\nprint(answer)  # 5\n```\n\n`return` gives a value back to the caller; `print()` only displays a value." },
    { pattern: /\b(list|lists|append|array)\b/, title: "Lists", answer: "A Python list stores an ordered, changeable collection. Indexes start at zero.\n\n```python\ncolors = [\"red\", \"blue\"]\ncolors.append(\"green\")\nprint(colors[0])  # red\n```\n\nUse `append()` to add one item and `len(colors)` to count items." },
    { pattern: /\b(tuple|tuples)\b/, title: "Tuples", answer: "A tuple is an ordered collection that cannot be changed after creation.\n\n```python\npoint = (4, 7)\nprint(point[0])  # 4\n```\n\nUse a tuple when the grouped values should remain fixed." },
    { pattern: /\b(dictionary|dictionaries|dict|key.?value)\b/, title: "Dictionaries", answer: "A dictionary maps keys to values.\n\n```python\nstudent = {\"name\": \"Maya\", \"score\": 92}\nprint(student[\"name\"])\nstudent[\"score\"] = 96\n```\n\nKeys are used to look up, add, or update associated values." },
    { pattern: /\b(set|sets)\b/, title: "Sets", answer: "A set stores unique values and is useful for removing duplicates or testing membership.\n\n```python\nunique_scores = {80, 90, 80}\nprint(unique_scores)  # {80, 90}\n```\n\nSets are unordered, so do not rely on a particular display order." },
    { pattern: /\b(condition|conditions|if statement|if else|elif|branching)\b/, title: "Conditions", answer: "Conditions let a program choose which block to run.\n\n```python\nscore = 72\nif score >= 50:\n    print(\"Pass\")\nelse:\n    print(\"Try again\")\n```\n\nPython checks the condition and runs the indented block whose condition applies." },
    { pattern: /\b(class|classes|object.?oriented|oop|objects)\b/, title: "Classes and objects", answer: "A class describes a kind of object. An object is an instance created from that class.\n\n```python\nclass Dog:\n    def __init__(self, name):\n        self.name = name\n\npet = Dog(\"Milo\")\nprint(pet.name)\n```\n\n`__init__` initializes each new object, and `self` refers to that object." },
    { pattern: /\b(recursion|recursive)\b/, title: "Recursion", answer: "Recursion happens when a function calls itself. It needs a base case that stops the calls.\n\n```python\ndef countdown(n):\n    if n <= 0:       # base case\n        return\n    print(n)\n    countdown(n - 1)\n```\n\nWithout a reachable base case, recursive calls can continue until Python raises a recursion error." },
    { pattern: /\b(binary search)\b/, title: "Binary search", answer: "Binary search finds a target in a sorted sequence by repeatedly checking the middle item and discarding half of the remaining search range. Its time complexity is O(log n). The input must be sorted first." },
    { pattern: /\b(bubble sort|sorting algorithm|sort a list)\b/, title: "Bubble sort", answer: "Bubble sort repeatedly compares neighboring items and swaps them when they are in the wrong order. After each pass, a largest remaining item moves toward the end. It is easy to visualize but takes O(n²) time in typical and worst cases." },
    { pattern: /\b(stack|stacks)\b/, title: "Stacks", answer: "A stack follows LIFO: Last In, First Out. Add with `push` and remove from the top with `pop`. A Python list can model a stack using `append()` and `pop()`." },
    { pattern: /\b(queue|queues)\b/, title: "Queues", answer: "A queue follows FIFO: First In, First Out. The first item added is the first item removed. In Python, `collections.deque` provides efficient `append()` and `popleft()` operations." },
    { pattern: /\b(sql|database|databases)\b/, title: "Databases and SQL", answer: "A database stores organized information. SQL is a language for querying and changing relational data. For example, `SELECT name FROM students WHERE score >= 50;` retrieves names of students whose score is at least 50." },
    { pattern: /\b(html|css|javascript|web development)\b/, title: "Web development", answer: "HTML describes page structure, CSS controls presentation, and JavaScript adds behavior and interaction. They work together in a browser to build web interfaces." },
    { pattern: /\b(python)\b/, title: "Python", answer: "Python is a general-purpose programming language known for readable syntax. A Python program is made from statements, expressions, functions, and data structures. For example:\n\n```python\nmessage = \"Hello, CODEVISUAL!\"\nprint(message)\n```" }
  ];

  if (/\b(what is|explain|define|teach me|how does|how do)\b/.test(lower)) {
    const concept = concepts.find((item) => item.pattern.test(lower));
    if (concept) return `${concept.title}\n\n${concept.answer}`;
  }

  if (cleanCode) {
    const wantsDebug = /\b(error|bug|debug|wrong|exception|traceback|fix)\b/.test(lower) || /Traceback \(most recent call last\)/.test(output);
    const wantsImprove = /\b(improve|optim|cleaner|better style|refactor)\b/.test(lower);
    const wantsExplain = /\b(explain|walk through|step by step|what does|how does this code|this program)\b/.test(lower);
    const lines = cleanCode.split("\n");
    const nonEmpty = lines.filter((line) => line.trim());
    const features = [
      `• ${nonEmpty.length} non-empty lines of code`,
      `• ${/\bdef\s+\w+/.test(cleanCode) ? "Defines one or more functions" : "No function definition detected"}`,
      `• ${/\b(for|while)\b/.test(cleanCode) ? "Contains a loop" : "No obvious loop detected"}`,
      `• ${/\bif\b/.test(cleanCode) ? "Contains a conditional" : "No obvious conditional detected"}`,
      `• ${/\b(print|input)\s*\(/.test(cleanCode) ? "Uses input/output functions" : "No obvious print() or input() call detected"}`
    ].join("\n");

    if (wantsDebug) {
      const findings = analyze(cleanCode, "Find Errors", "");
      const trace = output.trim() ? `\n\nLatest Studio output (status: ${status}):\n${output.slice(-1800)}` : "\n\nNo recent terminal output was supplied.";
      return `Let's inspect your code in ${workspace}.\n\n${findings}${trace}\n\nThese are lightweight local checks, not a complete Python parser. Use the Run button to confirm the behavior.`;
    }
    if (wantsImprove) {
      return `Here are useful improvement checks for your current code:\n\n${analyze(cleanCode, "Suggest Fixes", "")}\n\nAlso consider descriptive names, small functions, avoiding repeated logic, and testing empty or unusual inputs. These suggestions are heuristic, so review them against what your program is intended to do.`;
    }
    if (wantsExplain || /\b(my code|my program|current code|this code)\b/.test(lower)) {
      return `I inspected the code currently available in ${workspace}.\n\n**Quick structure**\n${features}\n\n**How to understand it**\nRead from top to bottom. Assignments store values, conditions choose paths, loops repeat blocks, and function calls run reusable code. Indentation shows which statements belong together.\n\n**Your code**\n\`\`\`python\n${cleanCode.slice(0, 2200)}${cleanCode.length > 2200 ? "\n# (remaining code omitted from this preview)" : ""}\n\`\`\`\n\nAsk about a specific line or variable for a more focused explanation.`;
    }
  }

  const concept = concepts.find((item) => item.pattern.test(lower));
  if (concept) return `${concept.title}\n\n${concept.answer}`;

  if (/\b(workspace|where am i|current page|this page)\b/.test(lower)) {
    return `You're currently using ${workspace}. I can give general guidance for this area. For a code-specific explanation, open Python Code Studio and ask me there so I can inspect the current editor content and latest execution output.`;
  }

  if (/\b(thank you|thanks|thx)\b/.test(lower)) {
    return "You're welcome! Keep experimenting, and remember that the best way to learn programming is to predict what the code will do, run it, and compare the result.";
  }

  return `I can help with that using CODEVISUAL's built-in local learning rules. I don't have a remote language model connected, so I may not understand every open-ended question. Try asking about a specific Python concept (such as loops, functions, lists, dictionaries, or recursion), or open Python Code Studio and ask me to explain, debug, or improve your current code.\n\nCurrent workspace: ${workspace}.`;
}

import assert from "node:assert/strict";
import { classifyOwnedTutorIntent, getOwnedIntentModelInfo } from "../src/ownedTutorClassifier.ts";
import { retrievePythonKnowledge } from "../src/ownedTutorKnowledge.ts";
import { askOwnedTutor } from "../src/ownedTutorEngine.ts";

const modelInfo = getOwnedIntentModelInfo();
assert.ok(modelInfo.trainingExamples >= 140, "the first-party intent model should have a meaningful starter corpus");
assert.ok(modelInfo.vocabularySize >= 40, "the intent model should learn a useful vocabulary");

assert.equal(classifyOwnedTutorIntent("Hello CODEVISUAL"), "greeting");
assert.ok(["explain_concept", "learning_activity"].includes(classifyOwnedTutorIntent("Explain Python for loops with a simple example")));
assert.equal(classifyOwnedTutorIntent("Why does my code raise a NameError?"), "code_help");
assert.equal(classifyOwnedTutorIntent("Please review my Python code"), "review_code");
assert.equal(classifyOwnedTutorIntent("Show another example from that topic"), "follow_up");
assert.equal(classifyOwnedTutorIntent("qzxv blorpt frandizzle"), "unknown");
assert.equal(classifyOwnedTutorIntent("What is the weather forecast tomorrow?"), "unsupported");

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

// Milestone 3: retrieval and contextual teaching regressions.
const functionWorkLessons = retrievePythonKnowledge("teach me how functions work", 3);
assert.match(functionWorkLessons[0].title, /function definitions/i, "function questions should retrieve the main function lesson first");

const listTupleComparison = await askOwnedTutor({
  message: "Compare lists and tuples in Python",
  history: [], level: "beginner", includeCode: false,
}, { code: "", output: "", status: "Ready", workspace: "AI Python Tutor" });
assert.match(listTupleComparison.reply, /Lists and list methods vs Tuples and immutable records/);
assert.match(listTupleComparison.reply, /mutable/);
assert.match(listTupleComparison.reply, /immutable/);

const loopComparison = await askOwnedTutor({
  message: "How is a for loop different from a while loop?",
  history: [], level: "beginner", includeCode: false,
}, { code: "", output: "", status: "Ready", workspace: "AI Python Tutor" });
assert.match(loopComparison.reply, /For loops vs while loops/);
assert.match(loopComparison.reply, /infinite loop/);

const loopHistory = [
  { role: "user", text: "Explain Python for loops with a simple example" },
  { role: "assistant", text: "## Loops and iteration\nA loop repeats a block of code." },
];
const anotherLoopExample = await askOwnedTutor({
  message: "Show another example",
  history: loopHistory, level: "beginner", includeCode: false,
}, { code: "", output: "", status: "Ready", workspace: "AI Python Tutor" });
assert.match(anotherLoopExample.reply, /Another loop example/);
assert.match(anotherLoopExample.reply, /colors = \["red", "blue", "green"\]/);

const simplerLoop = await askOwnedTutor({
  message: "Can you explain that more simply?",
  history: loopHistory, level: "beginner", includeCode: false,
}, { code: "", output: "", status: "Ready", workspace: "AI Python Tutor" });
assert.match(simplerLoop.reply, /What it is/);
assert.doesNotMatch(simplerLoop.reply, /Why it matters/);

const loopTrace = await askOwnedTutor({
  message: "What does that output mean?",
  history: loopHistory, level: "beginner", includeCode: false,
}, { code: "", output: "", status: "Ready", workspace: "AI Python Tutor" });
assert.match(loopTrace.reply, /Trace a for loop step by step/);
assert.match(loopTrace.reply, /\| 3 \| 2 \| `print\(number\)` \| 2 \|/);

const contextualQuiz = await askOwnedTutor({
  message: "Give me a quiz",
  history: loopHistory, level: "beginner", includeCode: false,
}, { code: "", output: "", status: "Ready", workspace: "AI Python Tutor" });
assert.match(contextualQuiz.reply, /Quick practice: Loops and iteration/);
assert.match(contextualQuiz.reply, /Answer check/);

const noContextFollowUp = await askOwnedTutor({
  message: "Show another example",
  history: [], level: "beginner", includeCode: false,
}, { code: "", output: "", status: "Ready", workspace: "AI Python Tutor" });
assert.match(noContextFollowUp.reply, /Which Python topic are you referring to/);


console.log("CODEVISUAL Owned AI regression tests passed.");
console.log(`First-party training examples: ${modelInfo.trainingExamples}; hashed feature buckets: ${modelInfo.vocabularySize}.`);
console.log("Loop explanation, multi-topic comparisons, contextual follow-ups, practice quizzes, output tracing, and opt-in code context passed.");
console.log("No network request or external model provider was used by these tests.");

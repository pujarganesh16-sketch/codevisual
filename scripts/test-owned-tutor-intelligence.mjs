import assert from "node:assert/strict";
import { askOwnedTutor } from "../src/ownedTutorEngine.ts";
import {
  buildOwnedTutorRetrievalQueries,
  composeOwnedTutorOverview,
  isOwnedTutorOverviewRequest,
  isOwnedPythonProgrammingQuery,
  normalizeOwnedTutorQuestion,
} from "../src/ownedTutorTeaching.ts";
import { isCodeExplanationRequest } from "../src/ownedCodeExplainer.ts";

const context = { code: "", output: "", status: "Ready", workspace: "AI Python Tutor" };
const loopHistory = [
  { role: "user", text: "Explain Python for loops with a simple example" },
  { role: "assistant", text: "## Loops and iteration\nA loop repeats a block of code." },
];

function overviewEntry(title) {
  return {
    category: "Python Fundamentals", title, keywords: [],
    definition: `${title} is an important Python concept.`, purpose: "Learn when and why to use it.",
    problem: "A programming problem.", mechanism: "The concept's mechanism.", syntax: "", example: "",
    expectedOutput: "", applications: "Practical programming.", commonMistakes: "A common mistake.",
    related: "Related Python topics.", advanced: "Advanced details.", codeLanguage: "python",
  };
}
const deliberatelyUnorderedOverview = composeOwnedTutorOverview([
  overviewEntry("Function definitions and return values"),
  overviewEntry("Loops and iteration"),
  overviewEntry("Variables and assignment"),
  overviewEntry("Built-in types and conversion"),
  overviewEntry("Conditions and truth values"),
], "Explain everything about Python");
assert.ok(
  deliberatelyUnorderedOverview.indexOf("Variables and assignment") < deliberatelyUnorderedOverview.indexOf("Loops and iteration"),
  "Python overviews must put foundational variables before loops regardless of retrieval ranking",
);
assert.match(deliberatelyUnorderedOverview, /Function definitions and return values/);

assert.equal(normalizeOwnedTutorQuestion("EXPLAIN PYHTON"), "EXPLAIN PYTHON");
assert.ok(buildOwnedTutorRetrievalQueries("How do loops repeat over a list?").length <= 2);
assert.match(buildOwnedTutorRetrievalQueries("How do loops repeat over a list?")[1] ?? "", /iteration.*iterable|iterable.*iteration/i);
assert.equal(isOwnedTutorOverviewRequest("Explain everything about Python"), true);
assert.equal(isOwnedTutorOverviewRequest("Explain everything in Python"), true);
assert.equal(isOwnedTutorOverviewRequest("Teach me Python from scratch"), true);
assert.equal(isOwnedTutorOverviewRequest("Explain Python fundamentals"), true);
assert.equal(isOwnedTutorOverviewRequest("Explain Python"), true);
assert.equal(isOwnedTutorOverviewRequest("Explain recursion from scratch"), false);
assert.equal(isOwnedTutorOverviewRequest("Explain everything about loops"), false);
assert.equal(isCodeExplanationRequest("Explain everything about loops"), false);
assert.equal(isOwnedTutorOverviewRequest("Teach me functions"), false);
assert.equal(isOwnedPythonProgrammingQuery("Explain functions"), true);
assert.equal(isOwnedPythonProgrammingQuery("What is a Python dictionary?"), true);
assert.equal(isOwnedPythonProgrammingQuery("How do I set a variable?"), true);
assert.equal(isOwnedPythonProgrammingQuery("How do I set up a Python project?"), false);
assert.equal(isOwnedPythonProgrammingQuery("Try another example"), false);
assert.equal(buildOwnedTutorRetrievalQueries("Try another example").length, 1);
assert.equal(isOwnedPythonProgrammingQuery("What is a set?"), true);
assert.equal(isOwnedPythonProgrammingQuery("What is polymorphism?"), true);
assert.equal(isOwnedPythonProgrammingQuery("Explain try except"), true);
assert.equal(isOwnedPythonProgrammingQuery("How do I use self in a Python method?"), true);
assert.equal(isOwnedPythonProgrammingQuery("How do I use self?"), false);
assert.match(buildOwnedTutorRetrievalQueries("Explain Python")[1] ?? "", /variables.*loops.*functions/i);
assert.match(buildOwnedTutorRetrievalQueries("Explain polymorphism")[1] ?? "", /inheritance.*polymorphism/i);
assert.match(buildOwnedTutorRetrievalQueries("What is mutable vs immutable?")[1] ?? "", /object references.*mutability/i);
assert.equal(buildOwnedTutorRetrievalQueries("How do I set up a project?").length, 1);

// Concept requests must not be mistaken for requests to inspect a prior code snippet.
assert.equal(isCodeExplanationRequest("Explain Python"), false);
assert.equal(isCodeExplanationRequest("Explain everything about Python"), false);
assert.equal(isCodeExplanationRequest("Explain every thing about Python"), false);
assert.equal(isCodeExplanationRequest("EXPLAIN EVERY THING"), true);
assert.equal(isCodeExplanationRequest("EXPLAIN THIS"), true);
assert.equal(isCodeExplanationRequest("Explain the code"), true);

const standardLesson = await askOwnedTutor({
  message: "Explain Python for loops with a simple code example and show the output.",
  history: [], level: "beginner", includeCode: false,
}, context);
assert.match(standardLesson.reply, /Loops and iteration/);
assert.match(standardLesson.reply, /In plain English/);
assert.match(standardLesson.reply, /Read the example/);
assert.match(standardLesson.reply, /Line 1:/);
assert.match(standardLesson.reply, /Expected output[\s\S]*0\n1\n2/);
assert.match(standardLesson.reply, /Common mistakes to avoid/);
assert.match(standardLesson.reply, /Where you can use it/);

const detailedLesson = await askOwnedTutor({
  message: "Explain Python functions in detail with an example, common mistakes, and practical applications.",
  history: [], level: "intermediate", includeCode: false,
}, context);
assert.match(detailedLesson.reply, /Function definitions and return values/);
assert.match(detailedLesson.reply, /Read the example/);
assert.match(detailedLesson.reply, /Advanced detail/);
assert.match(detailedLesson.reply, /Connected topics/);

const unqualifiedPythonQuestion = await askOwnedTutor({
  message: "Explain functions",
  history: [], level: "beginner", includeCode: false,
}, context);
assert.match(unqualifiedPythonQuestion.reply, /Function definitions and return values/);

const polymorphismQuestion = await askOwnedTutor({
  message: "What is polymorphism?",
  history: [], level: "beginner", includeCode: false,
}, context);
assert.match(polymorphismQuestion.reply, /Inheritance and polymorphism/i);

const exceptionQuestion = await askOwnedTutor({
  message: "Explain try except in Python",
  history: [], level: "beginner", includeCode: false,
}, context);
assert.match(exceptionQuestion.reply, /try, except, else, finally|exception/i);

const syntaxRequest = await askOwnedTutor({
  message: "Show me the syntax for Python functions",
  history: [], level: "beginner", includeCode: false,
}, context);
assert.match(syntaxRequest.reply, /### Syntax/);
assert.match(syntaxRequest.reply, /def\s+/);

const codeOnlyRequest = await askOwnedTutor({
  message: "Just give me the code example for Python loops",
  history: [], level: "beginner", includeCode: false,
}, context);
assert.match(codeOnlyRequest.reply, /^```python/);
assert.doesNotMatch(codeOnlyRequest.reply, /Why it matters/);

const codeOnlyWithOnlyKeyword = await askOwnedTutor({
  message: "Show me only the code for Python loops",
  history: [], level: "beginner", includeCode: false,
}, context);
assert.match(codeOnlyWithOnlyKeyword.reply, /^```python/);
assert.doesNotMatch(codeOnlyWithOnlyKeyword.reply, /I do not have the code/);

const requestedExample = await askOwnedTutor({
  message: "Show me the code example for Python loops",
  history: [], level: "beginner", includeCode: false,
}, context);
assert.match(requestedExample.reply, /Loops and iteration/);
assert.match(requestedExample.reply, /```python/);
assert.doesNotMatch(requestedExample.reply, /I do not have the code in this conversation yet/);

const debugRequest = await askOwnedTutor({
  message: "Why does my code raise a NameError?",
  history: [], level: "beginner", includeCode: true,
  context: { page: "Python Studio", code: "print(missing_name)", output: "NameError: name 'missing_name' is not defined" },
}, { ...context, code: "print(missing_name)", output: "NameError: name 'missing_name' is not defined", workspace: "Python Studio" });
assert.match(debugRequest.reply, /NameError/);
assert.match(debugRequest.reply, /What it usually means/);

const explainWorkingCode = await askOwnedTutor({
  message: "Explain why this code works",
  history: [], level: "beginner", includeCode: true,
  context: { page: "Python Studio", code: "for number in range(3):\n    print(number)" },
}, { ...context, code: "for number in range(3):\n    print(number)", workspace: "Python Studio" });
assert.match(explainWorkingCode.reply, /Complete Python code explanation/);

const simplerFollowUp = await askOwnedTutor({
  message: "Can you explain that more simply?",
  history: loopHistory, level: "beginner", includeCode: false,
}, context);
assert.match(simplerFollowUp.reply, /What it is/);
assert.match(simplerFollowUp.reply, /In plain English/);
assert.doesNotMatch(simplerFollowUp.reply, /Why it matters/);
assert.doesNotMatch(simplerFollowUp.reply, /I do not have the code in this conversation yet/);

// Prior pasted code is reused only for an explicit code-explanation request.
const priorCodeHistory = [
  { role: "user", text: "for number in range(3):\n    print(number)" },
  { role: "assistant", text: "I can help with that example." },
];
const conceptDespitePriorCode = await askOwnedTutor({
  message: "Explain Python for loops with a simple code example and show the output.",
  history: priorCodeHistory, level: "beginner", includeCode: false,
}, context);
assert.match(conceptDespitePriorCode.reply, /Loops and iteration/);
assert.doesNotMatch(conceptDespitePriorCode.reply, /Complete Python code explanation/);

const typoWithoutCode = await askOwnedTutor({
  message: "EXPLAIN PYHTON", history: [], level: "beginner", includeCode: false,
}, context);
assert.match(typoWithoutCode.reply, /Python learning map|Python Fundamentals|Python/);
assert.doesNotMatch(typoWithoutCode.reply, /I do not have the code in this conversation yet/);

const broadOverview = await askOwnedTutor({
  message: "Explain everything about Python", history: [], level: "beginner", includeCode: false,
}, context);
assert.match(broadOverview.reply, /Python learning map/);
assert.match(broadOverview.reply, /Variables and assignment/);
assert.match(broadOverview.reply, /Loops and iteration/);
assert.match(broadOverview.reply, /Function definitions|Built-in types|Conditions and truth values/i);
assert.ok(
  broadOverview.reply.indexOf("Variables and assignment") < broadOverview.reply.indexOf("Loops and iteration"),
  "integrated Python overview must follow a foundation-first learning sequence",
);
assert.doesNotMatch(broadOverview.reply, /I do not have the code in this conversation yet/);

const contextualQuiz = await askOwnedTutor({
  message: "Give me a quiz", history: loopHistory, level: "beginner", includeCode: false,
}, context);
assert.match(contextualQuiz.reply, /Quick practice: Loops and iteration/);
assert.match(contextualQuiz.reply, /Answer check/);

const contextualExample = await askOwnedTutor({
  message: "Show another example", history: loopHistory, level: "beginner", includeCode: false,
}, context);
assert.match(contextualExample.reply, /Another loop example/);

const noContextFollowUp = await askOwnedTutor({
  message: "Show another example", history: [], level: "beginner", includeCode: false,
}, context);
assert.match(noContextFollowUp.reply, /Which Python topic are you referring to/);

console.log("CODEVISUAL tutor intelligence upgrade tests passed.");
console.log("Natural-language normalization, bounded synonym retrieval, richer teaching, contextual follow-ups, broad overviews, and explicit code-routing privacy passed.");

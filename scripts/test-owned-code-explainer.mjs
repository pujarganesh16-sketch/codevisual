import assert from "node:assert/strict";
import { askOwnedTutor } from "../src/ownedTutorEngine.ts";
import {
  extractPythonCodeFromMessage,
  extractRecentPythonCodeFromHistory,
  isCodeExplanationRequest,
  explainPythonCode,
} from "../src/ownedCodeExplainer.ts";

const sample = `# Welcome to CODEVISUAL!\n\nname = "Learner"\nage = 20\n\nprint("Hello,", name)\nprint("Welcome to CODEVISUAL!")\nprint("Your age is:", age)\n\nfor i in range(1, 6):\n    print("Learning Python:", i)`;
const context = { code: "", output: "", status: "Ready", workspace: "Python Studio" };
const directMessage = `${sample}\n\nEXPLAIN THIS`;

assert.equal(extractPythonCodeFromMessage(directMessage), sample);
assert.equal(isCodeExplanationRequest("EXPLAIN THIS"), true);
assert.equal(isCodeExplanationRequest("EXPLAIN EVERY THING"), true);
assert.equal(isCodeExplanationRequest("What does this code do?"), true);
assert.equal(isCodeExplanationRequest("Explain every line"), true);
assert.equal(isCodeExplanationRequest("EXPLAIN PYHTON"), false);
assert.equal(isCodeExplanationRequest("Explain Python for loops with a simple code example and show the output."), false,
  "a general concept request that asks for a code example must not be mistaken for a request to inspect existing code");
assert.equal(isCodeExplanationRequest("Explain Python loops"), false);
assert.equal(isCodeExplanationRequest("Show me the code example for Python loops"), false, "a requested example is not existing source code");
assert.equal(isCodeExplanationRequest("Please generate a code example for Python lists"), false, "generated examples must use knowledge retrieval");
assert.equal(isCodeExplanationRequest("Just give me the code example for Python loops"), false, "code-generation requests must use lesson retrieval");
assert.equal(isCodeExplanationRequest("Show me only the code for Python loops"), false, "code-only requests must not require existing code");
assert.equal(isCodeExplanationRequest("Show me only the code"), false, "code-only requests must not request source code");
assert.equal(isCodeExplanationRequest("Explain Python"), false);
assert.equal(isCodeExplanationRequest("Explain everything about Python"), false);
assert.equal(isCodeExplanationRequest("Can you explain that more simply?"), false, "contextual simplification must use lesson retrieval");
assert.equal(isCodeExplanationRequest("Explain the code"), true);
assert.equal(isCodeExplanationRequest("What does this program do?"), true);

const historyWithPastedCode = [
  { role: "user", text: directMessage },
  { role: "assistant", text: "Hello! What would you like to learn?" },
];
assert.equal(extractRecentPythonCodeFromHistory(historyWithPastedCode), sample);

const directAnswer = await askOwnedTutor({
  message: directMessage, history: [], level: "beginner", includeCode: false,
}, context);
assert.match(directAnswer.reply, /Complete Python code explanation/);
assert.match(directAnswer.reply, /Line-by-line explanation/);
assert.match(directAnswer.reply, /range\(1, 6\)/);
assert.match(directAnswer.reply, /Loop trace/);
assert.match(directAnswer.reply, /Hello, Learner/);
assert.match(directAnswer.reply, /Learning Python: 5/);
assert.match(directAnswer.reply, /loop variable `i` changes/);
assert.doesNotMatch(directAnswer.reply, /^Hello! I.m CODEVISUAL/m);

const generalLoopLesson = await askOwnedTutor({
  message: "Explain Python for loops with a simple code example and show the output.",
  history: [], level: "beginner", includeCode: false,
}, context);
assert.match(generalLoopLesson.reply, /Loops and iteration/);
assert.match(generalLoopLesson.reply, /Expected output[\s\S]*0\n1\n2/);
assert.doesNotMatch(generalLoopLesson.reply, /I do not have the code in this conversation yet/);

const historyAnswer = await askOwnedTutor({
  message: "EXPLAIN EVERY THING", history: historyWithPastedCode,
  level: "beginner", includeCode: false,
}, context);
assert.match(historyAnswer.reply, /Complete Python code explanation/);
assert.match(historyAnswer.reply, /Line 11:/);

const typoWithSharedCode = await askOwnedTutor({
  message: "EXPLAIN PYHTON", history: [], level: "beginner", includeCode: true,
  context: { page: "Python Studio", code: sample },
}, context);
assert.match(typoWithSharedCode.reply, /Complete Python code explanation/);

const typoFromHistory = await askOwnedTutor({
  message: "EXPLAIN PYHTON", history: historyWithPastedCode,
  level: "beginner", includeCode: false,
}, context);
assert.match(typoFromHistory.reply, /Complete Python code explanation/);

const noImplicitEditorLeak = await askOwnedTutor({
  message: "Explain this code", history: [], level: "beginner", includeCode: false,
  context: { page: "Python Studio", code: "secret_value = 123" },
}, { ...context, code: "secret_value = 123" });
assert.match(noImplicitEditorLeak.reply, /paste the code|enable Studio code sharing/i);
assert.doesNotMatch(noImplicitEditorLeak.reply, /secret_value/);

const greeting = await askOwnedTutor({
  message: "hi", history: [], level: "beginner", includeCode: false,
}, context);
assert.match(greeting.reply, /^Hello!/);

const observed = explainPythonCode(sample, "Explain this code", "beginner", "HELLO FROM STUDIO");
assert.match(observed, /Actual Studio output/);
assert.match(observed, /HELLO FROM STUDIO/);
assert.doesNotMatch(observed, /Predicted output \(static walkthrough\)/);

const unknownSnippet = explainPythonCode("import unknown_package\nresult = do_something()", "Explain this code", "beginner");
assert.match(unknownSnippet, /Verify the output/);

console.log("CODEVISUAL Owned AI code-explanation integration tests passed.");
console.log("Directly pasted code, prior-message recovery, misspelled Python request with shared code, line-by-line teaching, range trace, predicted/observed output, greeting priority, and code-sharing privacy passed.");

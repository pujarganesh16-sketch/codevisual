# CODEVISUAL Owned AI — Model Milestone 2

This release adds a first-party, locally trained text-intent classifier to CODEVISUAL's browser-only tutoring engine.

## What the model is

- Algorithm: Complement Naive Bayes.
- Features: binary word unigrams, word bigrams, and character 3–5-grams using a deterministic 8,192-bucket feature hash.
- Training data: 186 CODEVISUAL-authored examples.
- Evaluation: 35 separate held-out prompts; 30 classified correctly (85.7%) in the checked-in reproducible evaluation run.
- Runtime: TypeScript inference inside the browser; no model download, API, inference server, or third-party model package.
- Artifact: `src/ownedTutorModel.weights.ts`, generated locally from the training data.

The held-out evaluation is small and curated. Its score is a useful regression measure, not a claim of broad language understanding or production-grade accuracy. The classifier recognizes tutoring request types; it does not generate arbitrary prose. Answers are assembled by the CODEVISUAL teaching engine from its own Python knowledge base and local code-analysis functions.

## Retrain

```powershell
npm.cmd run train:owned-tutor-model
```

This runs locally using Node.js and writes the bundled TypeScript weights file. It does not access a network or download data.

## Verify

```powershell
npm.cmd run test:owned-tutor-model
npm.cmd run test:owned-tutor
npm.cmd run lint
npm.cmd run build
```

## Model labels

- greeting
- capabilities
- explain_concept
- code_help
- review_code
- follow_up
- learning_activity
- unsupported

Unrecognized vocabulary is rejected as `unknown`; the teaching engine then asks for a clearer programming question instead of inventing an unrelated answer.

## Deliberate limitations

This is a trained intent model + retrieval/teaching engine, not a generative LLM. It does not claim to answer arbitrary topics. A later generative model trained from scratch would require a much larger first-party corpus, tokenizer, sequence model, training compute, evaluation suite, and iterative safety/reliability work.


## Milestone 3: contextual teaching and generative-model data preparation

This milestone improves the browser teaching engine with BM25-style retrieval over all authored knowledge fields, multi-topic comparisons, step-by-step loop and binary-search traces, contextual alternate examples, topic-aware practice quizzes, simpler explanations, and a clearer clarification path when a follow-up has no topic context.

It also builds a first-party supervised dialogue corpus and a byte-level BPE tokenizer from the 38 curated knowledge entries:

- 228 supervised question/answer pairs (six task types per topic).
- 180 training pairs across 30 topics.
- 48 evaluation pairs across 8 completely held-out topics.
- A byte-BPE vocabulary with 256 byte tokens and learned pair merges.
- The tokenizer is trained only from training topics; evaluation topics are kept separate.

Build and test locally:

```powershell
npm.cmd run build:owned-tutor-corpus
npm.cmd run test:owned-tutor-corpus
npm.cmd run test:owned-tutor
npm.cmd run test:owned-tutor-model
```

The corpus is a starter dataset for later language-model experiments, not enough data to train a capable general-purpose LLM. The production tutor continues to use reliable first-party knowledge and deterministic response composition; no low-quality generated text is introduced.

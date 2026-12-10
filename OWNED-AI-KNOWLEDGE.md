# CODEVISUAL Owned AI — Scalable Knowledge Library

## Milestone 4

This milestone expands the browser-only tutor from a Python-only knowledge collection into a modular programming knowledge library.

### Library size

- 9 subject packs
- 149 curated topics total (38 existing Python lessons + 111 new topics)
- 894 first-party supervised dialogue pairs generated from the lesson records
- 714 training pairs across 119 topics
- 180 held-out evaluation pairs across 30 complete topics
- 644-token byte-BPE vocabulary with 384 learned merges

### Subject packs

1. Python (existing pack, retained)
2. JavaScript and TypeScript
3. HTML, CSS, and Browser Platform
4. SQL and Relational Databases
5. Algorithms and Complexity
6. Data Structures
7. Computer Science Fundamentals
8. Software Engineering and Testing
9. Machine Learning Fundamentals

Each lesson contains a definition, purpose, problem, mechanism, syntax, a worked example, expected output, applications, common mistakes, related concepts, advanced detail, and a code-language label.

### Runtime and memory behavior

- Python lessons remain available from the existing first-party knowledge module.
- The other eight subjects are separate Vite dynamic-import chunks. The tutor loads only the one to three subject packs selected for a question.
- Browser packs are cached in IndexedDB under `codevisual-owned-ai-knowledge`, versioned independently from the app code.
- Loaded packs and their BM25-style search indexes are memoized for the current page session; the index is built once per pack, not for every question.
- The full library is not copied into the initial application bundle and no external model, AI API, inference server, package, or third-party dataset is used.
- Static pack chunks are ordinary CODEVISUAL application assets served by the same site; inference and retrieval execute in the browser.

### Rebuild and validation

```powershell
npm.cmd run build:owned-tutor-corpus
npm.cmd run test:owned-tutor-corpus
npm.cmd run test:owned-tutor-knowledge
npm.cmd run test:owned-tutor
npm.cmd run test:owned-tutor-model
npm.cmd run lint
npm.cmd run build
```

The corpus builder holds out complete topics, not random paraphrases, to reduce training/evaluation leakage. The dataset is a first-party starter corpus for future generative-model experiments; it is not sufficient by itself to train a capable general-purpose LLM.

### Honest capability boundary

CODEVISUAL Owned AI currently combines a locally trained intent classifier, topic-aware retrieval, curated lesson content, deterministic teaching templates, and local code analysis. It is not yet a generative language model. The answer engine should retrieve and present verified material rather than claim open-ended generative ability it does not have.

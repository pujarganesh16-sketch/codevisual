# CODEVISUAL Owned AI — Knowledge Management and Ingestion

## Milestone 5

The Knowledge Studio provides a browser-local curation workflow and an offline publishing workflow. It does not introduce a server, external inference provider, external model, network-backed database, or new package. The library list is rendered in fixed pages of 60 records, so a large local collection never creates thousands of lesson cards in the DOM. Search filters compact metadata rather than scanning every lesson paragraph on each keystroke.

### Two storage scopes

1. **Device-local lessons:** Add or import from AI Tutor → Manage Knowledge. These records are stored in a dedicated IndexedDB database on that browser/device, become searchable by the tutor after save, and can be exported as a JSON bundle. They are not automatically shared with other visitors or devices.
2. **Published first-party lessons:** Export a local bundle, then run `npm.cmd run knowledge:publish -- "path\to\bundle.json"` in the CODEVISUAL repository. The offline publisher validates it against built-in and already-published lessons, detects duplicates, and writes generated TypeScript shards under `src/ownedKnowledgePacks/imported/`. The generated registry uses dynamic imports, so each subject is loaded only when needed and published lessons are included for all website users.

### Supported subjects

`python`, `javascript`, `web`, `sql`, `algorithms`, `dataStructures`, `computerScience`, `softwareEngineering`, `machineLearning`.

### Lesson requirements

Each lesson includes category, title, keywords, definition, purpose, problem, mechanism, syntax, worked example, expected output, applications, common mistakes, related concepts, and advanced detail. `codeLanguage` can be `python`, `javascript`, `typescript`, `html`, `css`, `sql`, or `text`. Provenance can include source name, HTTP(S) reference URL, and license/permission note. Repository publication requires an explicit license or permission note; use `Original` for content you authored.

### Validation and safe limits

- Browser-local JSON bundles up to 45 MiB and 5,000 lessons per import/export, matching the bounded local library capacity. Each lesson is limited to 30,000 characters; local browser storage is capped at 5,000 records and 40 MiB of UTF-8 lesson/provenance data.
- Repository publishing batches are deliberately smaller: up to 3 MB and 500 lessons per command. Split larger exports into smaller, reviewable bundles before publishing them to all website visitors.
- Required fields, subject IDs, code-language names, raw HTML in prose, unsafe script/data URLs, credential-bearing source URLs, formatter-fence injection in code fields, and oversized fields are validated. Repository publication also requires explicit license/permission provenance. Literal HTML/JS/TS markup is permitted only in designated code fields and is presented as a fenced code example.
- Exact title/content duplicates are rejected. Near-duplicates at 84% token overlap are reported and skipped unless the publisher is explicitly run with `--allow-near-duplicates`. An inverted-token duplicate index avoids repeatedly tokenizing every stored lesson during large imports.
- Publishing uses 100-topic lazy-loaded shards, never overwrites an existing shard, and rolls back newly written shards if registry generation fails. Repository publishing requires an explicit license/permission note in provenance.
- Each imported record stores its provenance metadata. Verify you have permission to use material before importing or publishing it.

### Commands

```powershell
npm.cmd run test:owned-knowledge-manager
npm.cmd run test:owned-knowledge-publisher
npm.cmd run test:owned-knowledge-splitter
npm.cmd run knowledge:validate -- "training/knowledge-inbox/my-lessons.json"
npm.cmd run knowledge:publish -- "training/knowledge-inbox/my-lessons.json"
npm.cmd run knowledge:split -- "training/knowledge-inbox/large-export.json" "training/knowledge-inbox/publish-batches"
npm.cmd run build:owned-tutor-corpus
npm.cmd run test:owned-tutor-knowledge
npm.cmd run test:owned-tutor-corpus
npm.cmd run test:owned-tutor
npm.cmd run test:owned-tutor-model
npm.cmd run lint
npm.cmd run build
```

The publisher and splitter are offline. The publisher modifies the project source pack registry and generated TypeScript shards; the splitter only creates numbered JSON batches and a checksum manifest. Rebuild the dialogue corpus and run the full checks before committing/deploying new published knowledge.

## Scale and operational notes

- The browser-local library is bounded to 5,000 records and 40 MiB serialized UTF-8 content. Import/export bundles are bounded to 5,000 records and 45 MiB. Limits are enforced using actual UTF-8 byte counts, not JavaScript UTF-16 character estimates.
- The UI keeps at most 60 lesson cards in the DOM at once. Search is indexed over title, category, keywords, subject, and source metadata; lesson bodies are not repeatedly scanned while typing.
- Repository bundles are intentionally limited to 500 entries / 3 MiB per publish operation. Build output creates lazy-loaded 100-entry subject shards.
- IndexedDB is device- and browser-origin-specific. Device-local lessons do not automatically follow an account across browsers and must be exported or published deliberately.

## Honest capability boundary

This is a structured knowledge-ingestion and retrieval system. It does not automatically turn imported text into verified facts, and it does not make the intent classifier a generative language model. Human review and tests of examples/expected output remain necessary.

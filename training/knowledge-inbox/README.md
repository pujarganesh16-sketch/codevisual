# CODEVISUAL Knowledge Inbox

Place knowledge bundles here before validation. Do not commit private learner information, copyrighted books, credentials, or material without permission to use it.

## Bundle format

Export a bundle from CODEVISUAL Knowledge Studio or prepare a JSON file with this structure:

```json
{
  "format": "codevisual-owned-knowledge",
  "schemaVersion": 1,
  "entries": [
    {
      "subjectId": "python",
      "provenance": {
        "sourceName": "Original CODEVISUAL lesson",
        "referenceUrl": "https://example.org/reference",
        "license": "Original"
      },
      "entry": {
        "category": "Python Fundamentals",
        "title": "Example topic",
        "keywords": ["example", "topic"],
        "definition": "A clear definition.",
        "purpose": "Why the concept is useful.",
        "problem": "The problem it solves.",
        "mechanism": "How it works.",
        "syntax": "value = 1",
        "example": "value = 1\nprint(value)",
        "expectedOutput": "1",
        "applications": "Where it is used.",
        "commonMistakes": "Mistakes to avoid.",
        "related": "Related concepts.",
        "advanced": "An accurate advanced detail.",
        "codeLanguage": "python"
      }
    }
  ]
}
```

Allowed subject IDs: `python`, `javascript`, `web`, `sql`, `algorithms`, `dataStructures`, `computerScience`, `softwareEngineering`, and `machineLearning`.

## Validate locally

```powershell
npm.cmd run knowledge:validate -- "training/knowledge-inbox/my-lessons.json"
```

The validator checks the schema, field lengths, allowed languages, unsafe active HTML, script URLs, duplicate entries, and the maximum import size. It does not make network requests. Import the validated bundle from AI Tutor → Knowledge Studio; records are saved in this browser's IndexedDB and become searchable immediately.


For a large browser export, split it into publishable batches first:

```powershell
npm.cmd run knowledge:split -- "training/knowledge-inbox/large-export.json" "training/knowledge-inbox/publish-batches"
```

The tool creates up to 500 lessons / 3 MiB per JSON bundle plus a `manifest.json` containing SHA-256 checksums. It refuses to overwrite an existing output folder. Review each batch, verify the source/license metadata, then publish the batches individually with `npm.cmd run knowledge:publish -- "path-to-batch.json"`.

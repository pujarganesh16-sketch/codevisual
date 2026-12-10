CODEVISUAL STAGE 6 PATCH

This patch updates only:
  src/python.worker.ts
  src/App.tsx

Apply-CODEVISUAL-STAGE6.ps1 checks that the current files exactly match the source bundle you provided, creates timestamped backups, installs the two updated files, then runs:
  npm run lint
  npm run build
  git diff --check

To apply:
1. Place this ZIP in C:\Users\pujar\codevisual.
2. Extract the ZIP into C:\Users\pujar\codevisual (keep folder paths).
3. Run Apply-CODEVISUAL-STAGE6.ps1 from PowerShell.

No commit or deployment is performed.

# InventoHub Agent Guidelines

## Mandatory Workflow: Test-Driven Development (TDD)

From now on, **all new features, bug fixes, and refactors MUST follow strict TDD**:

1. **Red — Write a failing test first.**
   - Before writing or changing production code, write the smallest unit and/or integration test that defines the expected behavior (including edge cases and authorization/tenant-isolation rules).
   - Run the test and verify it **fails for the expected reason**.
2. **Green — Write the minimum production code to pass.**
   - Implement only what is needed to make the failing test pass.
   - Re-run the affected tests and confirm they pass.
3. **Refactor — Clean up while staying green.**
   - Remove duplication, tighten types, and improve clarity without changing behavior.
   - Re-run the relevant test suite (and build check when modifying TypeScript code) to confirm nothing regressed.

## Non-Negotiable Rules

- Never modify production code before a failing test exists (exceptions: pure documentation, config-only, or trivial formatting changes — state why if skipping).
- Always keep tests isolated and deterministic: mock external side effects (email/SMTP, third-party APIs), and never run automated tests against production or shared Atlas databases.
- When fixing a bug, first add a regression test that reproduces the bug and fails before applying the fix.
- When changing backend code, read `server/AGENTS.md` for Jest, Supertest, and `MongoMemoryReplSet` conventions and commands.
- When finishing a task, report which tests were added/updated and the exact command results (pass/fail).

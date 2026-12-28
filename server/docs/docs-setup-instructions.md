# Documentation Setup & Maintenance Instructions for Antigravity

## Objective
Set up a clean, token-efficient **Docs-as-Code** documentation structure for this project inside a `/docs` folder, based on the **Diátaxis framework**, **Mermaid.js diagrams**, and **Architecture Decision Records (ADRs)**.

## Strict Rules
1. **Inspect before writing:** Scan the existing project structure (`package.json`, `src/`, routes, models, and `process.env` usage) so all documentation reflects the *actual* codebase.
2. **No secrets:** Never copy real values from `.env` (API keys, MongoDB URIs, JWT secrets). Document variable names and dummy examples only.
3. **No empty clutter:** Only create the Phase 1 files listed below. Do not create empty placeholder files for future phases.
4. **Keep it concise:** Use bullet points, tables, and short Mermaid diagrams so these files stay small and cheap to `@ Mention` in future chats.

---

## Phase 1: Create These Core Files Now

### 1. `README.md` (Root)
- **Purpose:** 1–2 sentence overview of the project.
- **Tech Stack:** List main dependencies found in `package.json`.
- **Quick Start:** Exact commands to install dependencies, configure `.env`, and run the app locally.
- **Docs Index:** Short links to the files inside `/docs`.

### 2. `docs/architecture.md`
- **Folder Map:** Clean directory tree of `src/` (ignore `node_modules`, `.git`, `dist`, `build`).
- **Request Flow:** Include a simple `mermaid` flowchart showing how a request moves through the app (e.g., `Route -> Middleware -> Controller -> Service -> Model -> Error Handler`).
- **Core Models:** A Markdown table listing the main database models, key fields, and relationships.
- **Conventions:** Brief bullets on error handling, validation, and API response format used in this repo.

### 3. `docs/reference/env-vars.md`
- Scan the codebase for `process.env.*` references.
- Output a table with columns: `Variable` | `Required` | `Description` | `Example Value`.

### 4. `docs/adr/000-template.md`
Create this reusable 1-page ADR template:
```markdown
# ADR-000: [Short Title of Decision]
- **Date:** YYYY-MM-DD
- **Status:** Proposed | Accepted | Deprecated

## Context
What problem or requirement forced this decision?

## Decision
What did we choose to do?

## Consequences
- **Pros:** ...
- **Cons / Trade-offs:** ...
```

---

## Phase 2: Ongoing Rule (For Future Chats)
Whenever we add or modify a feature in future sessions:
- **Route changes:** Update or create `docs/reference/api.md`.
- **Schema changes:** Update or create `docs/reference/database.md`.
- **Major architectural choices:** Add a new numbered file in `docs/adr/`.
- **Tricky bugs fixed (>20 min):** Log the fix in `docs/runbooks/troubleshooting.md`.
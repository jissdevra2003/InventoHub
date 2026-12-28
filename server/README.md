# InventoHub Server

Multi-tenant inventory management REST API built with Express 5, TypeScript, and Mongoose. It handles markets, shops, users/invites with RBAC permissions, products, shop-level inventory, stock transfers, suppliers, purchase orders, sales orders, and an append-only stock ledger.

## Tech Stack

- **Runtime & Language:** Node.js (Node 20 in Docker), TypeScript (`^6.0.3`), CommonJS
- **Framework:** Express (`^5.1.0`)
- **Database:** MongoDB via Mongoose (`^8.19.3`)
- **Validation & API Docs:** Zod (`^4.1.13`) + Swagger UI (`swagger-ui-express`, schemas generated via `z.toJSONSchema`) *(note: `express-validator` is installed in `package.json` but unused in `src/`)*
- **Auth & Security:** `jsonwebtoken`, `bcrypt`, `cookie-parser`, `cors`, `express-rate-limit`
- **Utilities:** `dotenv`, `morgan`, `nodemailer` *(note: `multer` is installed but unused in `src/`)*
- **Dev Tooling:** `ts-node-dev`, `nodemon`, `concurrently`, `wait-on`, `rimraf`

## Quick Start

1. **Install dependencies:**
   ```bash
   cd server
   npm install
   ```

2. **Configure environment variables:**
   Copy [`.env.example`](.env.example) to `.env` and fill in your values (see [Environment Variables Reference](docs/reference/env-vars.md)):
   ```bash
   cp .env.example .env
   ```

3. **Run locally:**
   - **Development (hot reload):** `npm run dev`
   - **Build & run compiled JS:** `npm run build && npm start`
   - **Watch compile + restart:** `npm run start:dev`
   - **Docker Compose (includes MongoDB 6.0):** `docker compose up --build` *(override `MONGO_URI` in `.env` to `mongodb://mongodb:27017/inventohub` if running against the Compose DB container)*

4. **Verify & explore APIs:**
   - Health check: `http://localhost:10000/api/health`
   - Interactive Swagger UI: `http://localhost:10000/api-docs`
   - Raw OpenAPI 3.0.3 JSON: `http://localhost:10000/api-docs.json`

## Docs Index

- [Architecture](docs/architecture.md) — `src/` folder map, request flow, ER diagram, stock/transfer sequence & state diagrams, core models, and conventions.
- [Environment Variables](docs/reference/env-vars.md) — All `process.env.*` variables scanned from `src/`.
- [`.env.example`](.env.example) — Copy-pasteable dummy env template.
- [ADR Template](docs/adr/000-template.md) — Reusable template for recording Architecture Decision Records.
- [AI Agent Conventions](AGENTS.md) — Short non-negotiable rules for AI coding assistants working in `server/`.
- **Interactive API Reference:** `/api-docs` (served from `src/docs/openapi.ts`).

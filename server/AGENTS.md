# InventoHub Server — Testing & TDD Guidelines

## Stack

- **Test runner:** Jest (`jest` + `ts-jest`) — matches `server/package.json` (`"type": "commonjs"`).
- **HTTP assertions:** Supertest against `src/app.ts` (never import `src/server.ts`, which connects to Atlas and binds a port).
- **Database for integration tests:** `mongodb-memory-server` using **`MongoMemoryReplSet`** (`tests/setup/testDb.ts`, pinned to MongoDB `7.0.14` LTS via `MONGOMS_VERSION` for Windows 10 compatibility). A replica set is mandatory because `auth`, `user`, `purchaseOrder`, `salesOrder`, and `transfer` controllers use MongoDB multi-document transactions (`mongoose.startSession()`).

## Commands (run inside `server/`)

- `npm test` — run all unit + integration suites.
- `npm run test:unit` — fast isolated unit tests only (`tests/unit/**/*.test.ts`).
- `npm run test:integration` — HTTP + database flow tests (`tests/integration/**/*.test.ts`, runs with `--runInBand`).
- `npm run test:watch` — watch mode during Red-Green-Refactor loops.
- `npm run test:coverage` — generate coverage report in `coverage/`.
- `npm run build` — verify `src/` compiles cleanly via `tsc` (tests live outside `src/` so they are excluded from `dist/`).

## Directory Layout

- `tests/setup/env.ts` — test env vars (`NODE_ENV=test`, `JWT_SECRET`, mock mail vars).
- `tests/setup/testDb.ts` — `connectTestDB`, `clearTestDB`, `disconnectTestDB` helpers.
- `tests/setup/testHelpers.ts` — tenant/user/shop/product/supplier/inventory seed helpers & JWT signer.
- `tests/unit/` — pure utilities, permissions, Zod validators, and mocked middlewares.
- `tests/integration/` — end-to-end API flows via `supertest(app)` + in-memory MongoDB replica set.

## Backend TDD Checklist

When adding or changing any route, controller, middleware, validator, or model:

1. **Validators & pure utils:** Add failing tests in `tests/unit/` first.
2. **Middlewares / RBAC / shop & market isolation:** Test 401 (unauthenticated), 403 (missing permission, unassigned shop, non-SuperAdmin), and cross-market isolation (404/403).
3. **Transactional flows:** Add integration tests verifying **both** the happy path (document updates, `Inventory`, `StockLedger` entries, supplier stats) **and** rollback on error (e.g., insufficient stock leaves DB unchanged).
4. **External side effects:** Always mock `src/utils/sendEmail` (never send real SMTP emails in tests).
5. **Rate limits:** Keep integration requests to `/api/auth/*` below `authLimiter`'s limit of 20 per window (or split suites cleanly).
6. **Follow Red -> Green -> Refactor:** Do not edit `src/` until the new test fails as expected, then implement the minimal change, run `npm test` + `npm run build`, and refactor safely.

# Server Architecture

## Folder Map (`src/`)

```text
src/
├── server.ts                         # Express app setup, middleware, Swagger UI, route mounting, health check
├── config/
│   └── db.ts                         # Mongoose connection (poolSize 10, serverSelectionTimeout 5s)
├── docs/
│   └── openapi.ts                    # OpenAPI 3.0.3 spec (schemas generated from Zod v4 validators)
├── routes/                           # 13 Express routers mounted under /api/*
│   ├── auth.route.ts                 # /api/auth (rate-limited: 20 req / 15 min)
│   ├── user.route.ts                 # /api/users
│   ├── invite.route.ts               # /api/invites
│   ├── market.route.ts               # /api/market
│   ├── shop.route.ts                 # /api/shops
│   ├── product.route.ts              # /api/products
│   ├── inventory.route.ts            # /api/inventory
│   ├── supplier.route.ts             # /api/suppliers
│   ├── purchaseOrder.route.ts        # /api/purchase-orders
│   ├── salesOrder.route.ts           # /api/sales-orders
│   ├── transfer.route.ts             # /api/transfers
│   ├── stockLedger.route.ts          # /api/stock-ledger
│   └── dashboard.route.ts            # /api/dashboard
├── middlewares/
│   ├── auth.middleware.ts            # JWT verification (cookie or Bearer) + active user lookup
│   ├── rbac.middleware.ts            # Permission check (superAdmin with "*" bypasses)
│   ├── checkShopAccess.middleware.ts # Verifies shop belongs to market & user is assigned
│   └── globalErrorHandler.middleware.ts # globalErrorHandler + notFoundHandler
├── controllers/                      # Route handlers (13 files; direct Mongoose calls, no service layer)
├── validators/                       # Zod request schemas (9 files)
├── dtos/                             # TypeScript DTO types (8 files)
├── models/                           # 11 Mongoose schemas + index.ts registry
├── permissions/
│   ├── main.perm.ts                  # PERMISSIONS, ALL_PERMISSIONS, ONLY_SUPERADMIN_PERMISSIONS
│   ├── builtInRolePerm/              # admin.perm.ts, manager.perm.ts
│   └── componentBasedPerm/           # Per-resource permission constants (8 files)
└── utils/
    ├── ApiError.ts                   # Operational error class with statusCode
    ├── ApiResponse.ts                # Standard JSON response envelope
    ├── asyncHandler.ts               # Wraps async controllers and forwards errors to next()
    ├── mail.ts                       # Lazy Nodemailer SMTP transporter
    ├── sendEmail.ts                  # Wrapper around mail transporter
    ├── tempToken.utils.ts            # 15m JWT helper for multi-step flows
    └── userAccess.ts                 # User access helpers
```

## Request Flow

```mermaid
flowchart LR
    Client["Client Request"] --> AppMW["App Middleware<br/>(cors, json, urlencoded, cookieParser, morgan*, globalLimiter)"]
    AppMW --> Route["Route<br/>(/api/* + authLimiter on /api/auth)"]
    Route --> Auth["authMiddleware<br/>(protected routes)"]
    Auth --> RBAC["rbac / checkShopAccess<br/>(optional per route)"]
    RBAC --> Ctrl["Controller<br/>(asyncHandler + Zod safeParse)"]
    Ctrl --> Model["Mongoose Model<br/>(MongoDB)"]
    Model --> Resp["ApiResponse JSON"]
    Ctrl -. "throw ApiError / err" .-> Err["globalErrorHandler"]
    Err --> ErrResp["JSON { success: false, message, stack* }"]
```

*\* `morgan('dev')` and error `stack` traces are enabled only when `NODE_ENV === 'development'`.*

> **Note:** In `server.ts`, `globalErrorHandler` is currently registered before `notFoundHandler`, so unmatched routes passed to `next(new ApiError(404, ...))` by `notFoundHandler` fall through to Express's default error handler instead of `globalErrorHandler`.

## Entity Relationships

```mermaid
erDiagram
    MARKET ||--o{ USER : "has"
    MARKET ||--o{ INVITE : "issues"
    MARKET ||--o{ SHOP : "owns"
    MARKET ||--o{ PRODUCT : "catalogs"
    MARKET ||--o{ SUPPLIER : "tracks"
    MARKET ||--o{ INVENTORY : "scopes"
    MARKET ||--o{ STOCK_LEDGER : "audits"
    MARKET ||--o{ PURCHASE_ORDER : "creates"
    MARKET ||--o{ SALES_ORDER : "records"
    MARKET ||--o{ TRANSFER : "executes"
    SHOP ||--o{ INVENTORY : "holds"
    PRODUCT ||--o{ INVENTORY : "stocked in"
    SHOP ||--o{ STOCK_LEDGER : "records"
    PRODUCT ||--o{ STOCK_LEDGER : "tracks"
    USER ||--o{ STOCK_LEDGER : "performs"
    SUPPLIER ||--o{ PURCHASE_ORDER : "supplies"
    SHOP ||--o{ PURCHASE_ORDER : "receives"
    SHOP ||--o{ SALES_ORDER : "sells from"
    SHOP ||--o{ TRANSFER : "from / to"
    PRODUCT ||--o{ TRANSFER : "moved in"
    USER }o--o{ SHOP : "assignedShops_id"
```

## Stock & Transfer Flows

```mermaid
sequenceDiagram
    participant C as Client
    participant API as Express Controller
    participant DB as MongoDB Transaction
    participant L as StockLedger (append-only)

    Note over C,L: Purchase Order Receive (PATCH /api/purchase-orders/:id/receive)
    C->>API: Receive draft PO
    API->>DB: Increment Inventory + Supplier balances + PO status = "received"
    DB->>L: Insert change_type = "purchase_order" (+qty)

    Note over C,L: Sales Order Create (POST /api/sales-orders)
    C->>API: Create sale
    API->>DB: Verify stock → Decrement Inventory + Create SO status = "completed"
    DB->>L: Insert change_type = "sales_order" (-qty)

    Note over C,L: Stock Transfer Complete (PATCH /api/transfers/:id/complete)
    C->>API: Confirm receipt (must be "in_transit")
    API->>DB: Deduct from_shop Inventory → Add to_shop Inventory + status = "completed"
    DB->>L: Insert "transfer_out" (-qty) & "transfer_in" (+qty)
```

```mermaid
stateDiagram-v2
    state "Purchase Order" as PO {
        [*] --> draft
        draft --> received: PATCH /:id/receive (updates Inventory & Ledger)
        draft --> cancelled: PATCH /:id/cancel
        received --> received: POST /:id/return (purchase_return Ledger entry)
    }
    state "Transfer" as TR {
        [*] --> pending
        pending --> in_transit: PATCH /:id/in-transit
        pending --> cancelled_tr: PATCH /:id/cancel
        in_transit --> completed: PATCH /:id/complete (updates both shops & Ledger)
        cancelled_tr: cancelled
    }
```

## Core Models

All schemas are registered on startup via `src/models/index.ts`.

| Model | Key Fields | Key Relationships |
| --- | --- | --- |
| `Market` | `market_name`, `market_phone`, `market_email`, `currency`, `timezone`, `subscriptionPlan`, `isActive` | Tenant root; optional `ownerId` -> `User` |
| `User` | `email` (unique), `username` (unique, sparse), `password` (bcrypt salt 10), `status` (`invited`/`active`/`disabled`), `builtInRole`, `permissions`, `isSuperAdmin`, `isActive` | `market_id` -> `Market`; `assignedShops_id[]` -> `Shop`; `createdBy` -> `User` |
| `Invite` | `email`, `role`, `permissions`, `invite_token` (unique), `status`, `expires_at` (TTL index) | `market_id` -> `Market`; `invited_by` -> `User`; `assignedShops_id[]` -> `Shop` |
| `Shop` | `name` (unique per market), `address`, `location` (GeoJSON `2dsphere`), `isActive` | `market_id` -> `Market`; `created_by`, `managers[]`, `staff[]` -> `User` |
| `Product` | `name`, `sku`, `category`, `unit`, `cost_price`, `selling_price`, `stock_quantity` (global V1), `isActive` | `market_id` -> `Market` |
| `Inventory` | `quantity`, `min_stock` | `market_id` -> `Market`; `shop_id` -> `Shop`; `product_id` -> `Product` |
| `StockLedger` | `quantity_changed`, `change_type` (8 enums), `previous_stock`, `new_stock`, `reference_id` (append-only) | `market_id` -> `Market`; `shop_id`, `from_shop_id`, `to_shop_id` -> `Shop`; `product_id` -> `Product`; `user_id` -> `User` |
| `Supplier` | `company_name`, `contact_number`, `email` (both unique sparse per market), `payment_terms`, `supplier_type`, cached balance fields, `isActive` | `market_id` -> `Market`; `createdBy` -> `User` |
| `PurchaseOrder` | `purchase_number` (unique per market), `count`, `items[]`, `subtotal`, `total_amount`, `status` (`draft`/`received`/`cancelled`) | `market_id` -> `Market`; `shop_id` -> `Shop`; `supplier_id` -> `Supplier`; `items[].product_id` -> `Product`; `created_by` -> `User` |
| `SalesOrder` | `sale_number` (auto `SO-00000001`, unique per market), `count`, `items[]`, `subtotal`, `total_amount`, `payment_method`, `status` (`completed`/`cancelled`) | `market_id` -> `Market`; `shop_id` -> `Shop`; `items[].product_id` -> `Product`; `created_by` -> `User` |
| `Transfer` | `transfer_number` (unique per market), `count`, `quantity`, `status` (`pending`/`in_transit`/`completed`/`cancelled`), `completed_at` | `market_id` -> `Market`; `from_shop_id`, `to_shop_id` -> `Shop`; `product_id` -> `Product`; `created_by`, `completed_by` -> `User` |

## Conventions

- **Multi-tenancy:** Nearly all records are scoped by `market_id`, taken from `req.user.marketId` set by `authMiddleware`.
- **Auth & RBAC:** JWT is read from `req.cookies.token` or `Authorization: Bearer <token>`. Route access uses `rbac([PERMISSIONS.<RESOURCE>.<ACTION>])` and, where shop-scoped, `checkShopAccess`. SuperAdmins with `permissions` containing `"*"` bypass both checks.
- **Layering:** Routes call controllers directly (no dedicated service layer); controllers handle validation, transactions, and Mongoose queries.
- **Validation:** Request bodies are validated inside controllers using Zod `*.safeParse(req.body)`. Failures throw `new ApiError(400, ...)` with flattened field messages.
- **Error Handling:** Async controllers are wrapped with `asyncHandler`, which forwards thrown errors to `globalErrorHandler`. Operational errors use `ApiError(statusCode, message)`; other errors return `500`. Stack traces are returned only when `NODE_ENV === 'development'`.
- **API Response Format:** Success responses return `new ApiResponse(statusCode, message, data)` producing `{ success: true, message, data, statusCode }`. Error responses from `globalErrorHandler` return `{ success: false, message, stack? }`.
- **Auditability & Sequences:** `StockLedger` is append-only (never updated or deleted). `PurchaseOrder`, `SalesOrder`, and `Transfer` use per-market sequential counters (`count`).

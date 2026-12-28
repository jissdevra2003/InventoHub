import { z } from "zod";
import {
  companyRegisterValidator,
  userRegisterValidator,
  forgotPasswordValidator,
  resetPasswordValidator,
} from "../validators/auth.validator";
import {
  registerValidator,
  updateMeValidator,
  adminUpdateUserValidator,
} from "../validators/user.validator";
import { createShopValidator } from "../validators/shop.validator";
import { productCreateValidator } from "../validators/product.validator";
import { assignProductToShopValidator } from "../validators/assignProductToShop.validator";
import { updateInventoryValidator } from "../validators/inventory.validator";
import {
  createSupplierValidator,
  updateSupplierValidator,
} from "../validators/supplier.validator";
import { createPurchaseOrderValidator } from "../validators/purchaseOrder.validator";
import { createSalesOrderValidator } from "../validators/salesOrder.validator";
import { PERMISSIONS } from "../permissions/main.perm";

/**
 * Convert a Zod v4 validator directly into an OpenAPI 3.0 schema object.
 * Keeps Swagger request body docs synced with the actual validation rules.
 */
const toOpenApiSchema = (schema: z.ZodTypeAny) =>
  z.toJSONSchema(schema, { target: "openapi-3.0" });

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

const jsonBody = (schemaName: string, required = true) => ({
  required,
  content: { "application/json": { schema: ref(schemaName) } },
});

const pathParam = (name: string, description: string) => ({
  name,
  in: "path",
  required: true,
  description,
  schema: { type: "string" },
});

const queryParam = (
  name: string,
  description: string,
  schema: Record<string, unknown> = { type: "string" }
) => ({
  name,
  in: "query",
  required: false,
  description,
  schema,
});

const okResponses = (description = "Success", extra: Record<string, unknown> = {}) => ({
  "200": {
    description,
    content: { "application/json": { schema: ref("ApiSuccess") } },
  },
  "400": { description: "Validation or business rule error", content: { "application/json": { schema: ref("ApiError") } } },
  "401": { description: "Authentication required or invalid token", content: { "application/json": { schema: ref("ApiError") } } },
  "403": { description: "Insufficient permissions or shop/market access denied", content: { "application/json": { schema: ref("ApiError") } } },
  ...extra,
});

const createdResponses = (description = "Created") => ({
  "201": {
    description,
    content: { "application/json": { schema: ref("ApiSuccess") } },
  },
  "400": { description: "Validation or business rule error", content: { "application/json": { schema: ref("ApiError") } } },
  "401": { description: "Authentication required or invalid token", content: { "application/json": { schema: ref("ApiError") } } },
  "403": { description: "Insufficient permissions or shop/market access denied", content: { "application/json": { schema: ref("ApiError") } } },
});

const publicResponses = (status: "200" | "201", description: string) => ({
  [status]: {
    description,
    content: { "application/json": { schema: ref("ApiSuccess") } },
  },
  "400": { description: "Validation error", content: { "application/json": { schema: ref("ApiError") } } },
  "429": { description: "Rate limit exceeded (auth routes: 20 req / 15 min)" },
});

const authSecurity = [{ cookieAuth: [] }, { bearerAuth: [] }];

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "InventoHub Server API",
    version: "1.0.0",
    description:
      "Multi-tenant inventory management REST API. Protected routes accept either the `token` HTTP-only cookie (set on login/register) or `Authorization: Bearer <JWT>`. Request schemas backed by Zod validators are generated directly from `src/validators/`.",
  },
  servers: [
    { url: "/", description: "Current server (same origin — sends cookies automatically)" },
    { url: "http://localhost:10000", description: "Local development default (PORT=10000)" },
  ],
  tags: [
    { name: "Health", description: "Server and MongoDB health status" },
    { name: "Auth", description: "Two-step registration & OTP password reset (20 req / 15 min)" },
    { name: "Users", description: "Login, profile, invitations, and user management" },
    { name: "Invites", description: "Pending team invitations" },
    { name: "Market", description: "Tenant/company profile (SuperAdmin only)" },
    { name: "Shops", description: "Shop creation, listing, deletion, and user assignment" },
    { name: "Products", description: "Global market catalog & shop assignment" },
    { name: "Inventory", description: "Shop-level stock queries, adjustments, and low-stock alerts" },
    { name: "Suppliers", description: "Supplier directory & analytics" },
    { name: "Purchase Orders", description: "Draft → Receive / Cancel / Return procurement workflow" },
    { name: "Sales Orders", description: "Instant sales, summaries, cancellation, and returns" },
    { name: "Transfers", description: "Inter-shop stock transfers (pending → in_transit → completed)" },
    { name: "Stock Ledger", description: "Append-only audit trail & inventory analytics" },
    { name: "Dashboard", description: "Market-wide KPI snapshot" },
  ],
  components: {
    securitySchemes: {
      cookieAuth: {
        type: "apiKey",
        in: "cookie",
        name: "token",
        description: "JWT stored in the `token` cookie set by login/register endpoints.",
      },
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "JWT passed in `Authorization: Bearer <token>`.",
      },
    },
    schemas: {
      // --- Envelopes ---
      ApiSuccess: {
        type: "object",
        properties: {
          success: { type: "boolean", example: true },
          statusCode: { type: "integer", example: 200 },
          message: { type: "string", example: "Operation successful" },
          data: {},
        },
        required: ["success", "statusCode", "message"],
      },
      ApiError: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string", example: "Validation error" },
          stack: { type: "string", description: "Included only when NODE_ENV=development" },
        },
        required: ["success", "message"],
      },

      // --- Generated from Zod validators (single source of truth) ---
      CompanyRegister: toOpenApiSchema(companyRegisterValidator),
      UserRegister: toOpenApiSchema(userRegisterValidator),
      ForgotPassword: toOpenApiSchema(forgotPasswordValidator),
      ResetPassword: toOpenApiSchema(resetPasswordValidator),
      RegisterOwnerAndMarket: toOpenApiSchema(registerValidator),
      UpdateMe: toOpenApiSchema(updateMeValidator),
      AdminUpdateUser: toOpenApiSchema(adminUpdateUserValidator),
      CreateShop: toOpenApiSchema(createShopValidator),
      CreateProduct: toOpenApiSchema(productCreateValidator),
      UpdateProduct: toOpenApiSchema(productCreateValidator.partial()),
      AssignProductToShop: toOpenApiSchema(assignProductToShopValidator),
      UpdateInventory: toOpenApiSchema(updateInventoryValidator),
      CreateSupplier: toOpenApiSchema(createSupplierValidator),
      UpdateSupplier: toOpenApiSchema(updateSupplierValidator),
      CreatePurchaseOrder: toOpenApiSchema(createPurchaseOrderValidator),
      CreateSalesOrder: toOpenApiSchema(createSalesOrderValidator),

      // --- Manual schemas for endpoints without standalone Zod validators ---
      VerifyOtp: {
        type: "object",
        required: ["email", "otp"],
        properties: {
          email: { type: "string", format: "email" },
          otp: { type: "string", example: "123456" },
        },
      },
      Login: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email" },
          password: { type: "string", format: "password" },
        },
      },
      InviteUser: {
        type: "object",
        required: ["email", "role", "permissions"],
        properties: {
          email: { type: "string", format: "email" },
          role: { type: "string", example: "manager" },
          permissions: { type: "array", items: { type: "string" }, example: [PERMISSIONS.PRODUCT.READ] },
          assignedShops_id: { type: "array", items: { type: "string" } },
        },
      },
      AcceptInvite: {
        type: "object",
        required: ["invite_token", "name", "username", "password"],
        properties: {
          invite_token: { type: "string" },
          name: { type: "string" },
          username: { type: "string" },
          password: { type: "string", format: "password" },
        },
      },
      DeclineInvite: {
        type: "object",
        required: ["invite_token"],
        properties: { invite_token: { type: "string" } },
      },
      AdminUpdateUserByEmail: {
        type: "object",
        required: ["targetUserEmail"],
        properties: {
          targetUserEmail: { type: "string", format: "email" },
          name: { type: "string" },
          phone: { type: "string" },
          address: { type: "string" },
          profile_image: { type: "string", format: "uri" },
          customRole: { type: "string" },
          permissions: { type: "array", items: { type: "string" } },
          assignedShops_id: { type: "array", items: { type: "string" }, nullable: true },
          status: { type: "string", enum: ["active", "disabled"] },
        },
      },
      UpdateMarketProfile: {
        type: "object",
        properties: {
          market_name: { type: "string" },
          market_phone: { type: "string" },
          address: { type: "string" },
          logoUrl: { type: "string", format: "uri" },
          gstNumber: { type: "string" },
          industryType: { type: "string" },
          country: { type: "string" },
          state: { type: "string" },
          city: { type: "string" },
          postal_code: { type: "string" },
          currency: { type: "string", example: "INR" },
          timezone: { type: "string", example: "Asia/Kolkata" },
        },
      },
      ShopUserEmail: {
        type: "object",
        required: ["email"],
        properties: { email: { type: "string", format: "email" } },
      },
      ReturnItems: {
        type: "object",
        required: ["items"],
        properties: {
          items: {
            type: "array",
            minItems: 1,
            items: {
              type: "object",
              required: ["product_id", "quantity"],
              properties: {
                product_id: { type: "string" },
                quantity: { type: "integer", minimum: 1 },
              },
            },
          },
        },
      },
      CreateTransfer: {
        type: "object",
        required: ["from_shop_id", "to_shop_id", "product_id", "quantity"],
        properties: {
          from_shop_id: { type: "string" },
          to_shop_id: { type: "string" },
          product_id: { type: "string" },
          quantity: { type: "integer", minimum: 1 },
          notes: { type: "string" },
        },
      },
    },
  },
  paths: {
    // ── Health ───────────────────────────────────────────────────────────────
    "/api/health": {
      get: {
        tags: ["Health"],
        summary: "Health & DB connection status",
        responses: {
          "200": {
            description: "Server status, DB state (`connected`/`connecting`/`disconnected`), uptime, timestamp",
          },
        },
      },
    },

    // ── Auth ─────────────────────────────────────────────────────────────────
    "/api/auth/register/company": {
      post: {
        tags: ["Auth"],
        summary: "Step 1: Register company/market",
        description: "Creates an inactive Market and returns a 15-minute `tempToken` for Step 2.",
        requestBody: jsonBody("CompanyRegister"),
        responses: publicResponses("201", "Company registered; temp token returned"),
      },
    },
    "/api/auth/register/user": {
      post: {
        tags: ["Auth"],
        summary: "Step 2: Register owner/admin user",
        description: "Activates the Market created in Step 1 using `tempToken` and issues a 7-day auth cookie/JWT.",
        requestBody: jsonBody("UserRegister"),
        responses: publicResponses("201", "User registered and market activated"),
      },
    },
    "/api/auth/forgot-password": {
      post: {
        tags: ["Auth"],
        summary: "Send 6-digit password reset OTP",
        requestBody: jsonBody("ForgotPassword"),
        responses: publicResponses("200", "Generic success message (prevents email enumeration)"),
      },
    },
    "/api/auth/verify-otp": {
      post: {
        tags: ["Auth"],
        summary: "Verify password reset OTP",
        requestBody: jsonBody("VerifyOtp"),
        responses: publicResponses("200", "OTP verified"),
      },
    },
    "/api/auth/reset-password": {
      post: {
        tags: ["Auth"],
        summary: "Reset password using OTP",
        requestBody: jsonBody("ResetPassword"),
        responses: publicResponses("200", "Password updated"),
      },
    },

    // ── Users ────────────────────────────────────────────────────────────────
    "/api/users/register": {
      post: {
        tags: ["Users"],
        summary: "Single-step market + owner registration",
        requestBody: jsonBody("RegisterOwnerAndMarket"),
        responses: publicResponses("201", "Market and owner created"),
      },
    },
    "/api/users/login": {
      post: {
        tags: ["Users"],
        summary: "Login with email and password",
        description: "Sets the `token` cookie (7-day JWT) and returns user info.",
        requestBody: jsonBody("Login"),
        responses: publicResponses("200", "Authenticated"),
      },
    },
    "/api/users/logout": {
      post: {
        tags: ["Users"],
        summary: "Logout current user",
        security: authSecurity,
        responses: okResponses("Logged out"),
      },
    },
    "/api/users/me": {
      get: {
        tags: ["Users"],
        summary: "Get current user profile",
        security: authSecurity,
        responses: okResponses("Current user profile"),
      },
    },
    "/api/users/update-me": {
      patch: {
        tags: ["Users"],
        summary: "Update own profile",
        security: authSecurity,
        requestBody: jsonBody("UpdateMe"),
        responses: okResponses("Profile updated"),
      },
    },
    "/api/users/invite": {
      post: {
        tags: ["Users"],
        summary: `Invite a team member (permission: ${PERMISSIONS.USER.INVITE})`,
        description: "Creates an Invite (48h expiry) and emails an accept link built with `FRONTEND_URL`.",
        security: authSecurity,
        requestBody: jsonBody("InviteUser"),
        responses: createdResponses("Invitation created and sent"),
      },
    },
    "/api/users/accept-invite": {
      post: {
        tags: ["Users"],
        summary: "Accept an invitation",
        requestBody: jsonBody("AcceptInvite"),
        responses: publicResponses("200", "Account activated"),
      },
    },
    "/api/users/decline-invite": {
      post: {
        tags: ["Users"],
        summary: "Decline an invitation",
        requestBody: jsonBody("DeclineInvite"),
        responses: publicResponses("200", "Invitation declined"),
      },
    },
    "/api/users/listUsers": {
      get: {
        tags: ["Users"],
        summary: `List users in market (permission: ${PERMISSIONS.USER.READ})`,
        security: authSecurity,
        parameters: [
          queryParam("page", "Page number (fixed 10 per page)", { type: "integer", default: 1 }),
          queryParam("role", "Filter by builtInRole or customRole"),
        ],
        responses: okResponses("Users fetched"),
      },
    },
    "/api/users/update-by-email": {
      patch: {
        tags: ["Users"],
        summary: `Update user by email (permission: ${PERMISSIONS.USER.UPDATE})`,
        security: authSecurity,
        requestBody: jsonBody("AdminUpdateUserByEmail"),
        responses: okResponses("User updated"),
      },
    },
    "/api/users/{userId}/disable": {
      patch: {
        tags: ["Users"],
        summary: `Disable a user (permission: ${PERMISSIONS.USER.UPDATE})`,
        security: authSecurity,
        parameters: [pathParam("userId", "Target user ObjectId")],
        responses: okResponses("User disabled"),
      },
    },
    "/api/users/{userId}/enable": {
      patch: {
        tags: ["Users"],
        summary: `Enable a user (permission: ${PERMISSIONS.USER.UPDATE})`,
        security: authSecurity,
        parameters: [pathParam("userId", "Target user ObjectId")],
        responses: okResponses("User enabled"),
      },
    },
    "/api/users/{targetUserId}": {
      patch: {
        tags: ["Users"],
        summary: `Update user by ID (permission: ${PERMISSIONS.USER.UPDATE})`,
        security: authSecurity,
        parameters: [pathParam("targetUserId", "Target user ObjectId")],
        requestBody: jsonBody("AdminUpdateUser"),
        responses: okResponses("User updated"),
      },
    },

    // ── Invites ──────────────────────────────────────────────────────────────
    "/api/invites": {
      get: {
        tags: ["Invites"],
        summary: `List pending invitations (permission: ${PERMISSIONS.USER.INVITE})`,
        security: authSecurity,
        responses: okResponses("Pending invites"),
      },
    },
    "/api/invites/{inviteId}": {
      delete: {
        tags: ["Invites"],
        summary: `Revoke a pending invitation (permission: ${PERMISSIONS.USER.INVITE})`,
        security: authSecurity,
        parameters: [pathParam("inviteId", "Invite ObjectId")],
        responses: okResponses("Invite revoked"),
      },
    },

    // ── Market ───────────────────────────────────────────────────────────────
    "/api/market/profile": {
      patch: {
        tags: ["Market"],
        summary: "Update market profile (SuperAdmin only)",
        security: authSecurity,
        requestBody: jsonBody("UpdateMarketProfile"),
        responses: okResponses("Market updated"),
      },
    },

    // ── Shops ────────────────────────────────────────────────────────────────
    "/api/shops/create": {
      post: {
        tags: ["Shops"],
        summary: `Create a shop (permission: ${PERMISSIONS.SHOP.CREATE})`,
        security: authSecurity,
        requestBody: jsonBody("CreateShop"),
        responses: createdResponses("Shop created"),
      },
    },
    "/api/shops": {
      get: {
        tags: ["Shops"],
        summary: `List shops (permission: ${PERMISSIONS.SHOP.READ})`,
        security: authSecurity,
        responses: okResponses("Shops list"),
      },
    },
    "/api/shops/{shopId}/assign-user": {
      post: {
        tags: ["Shops"],
        summary: `Assign user to shop (permission: ${PERMISSIONS.SHOP.ASSIGN_USER} + checkShopAccess)`,
        security: authSecurity,
        parameters: [pathParam("shopId", "Shop ObjectId")],
        requestBody: jsonBody("ShopUserEmail"),
        responses: okResponses("User assigned"),
      },
    },
    "/api/shops/{shopId}/remove-user": {
      patch: {
        tags: ["Shops"],
        summary: `Remove user from shop (permission: ${PERMISSIONS.SHOP.REMOVE_USER} + checkShopAccess)`,
        security: authSecurity,
        parameters: [pathParam("shopId", "Shop ObjectId")],
        requestBody: jsonBody("ShopUserEmail"),
        responses: okResponses("User removed"),
      },
    },
    "/api/shops/{shopId}": {
      delete: {
        tags: ["Shops"],
        summary: `Delete a shop (SuperAdmin only, permission: ${PERMISSIONS.SHOP.DELETE})`,
        security: authSecurity,
        parameters: [pathParam("shopId", "Shop ObjectId")],
        responses: okResponses("Shop deleted"),
      },
    },

    // ── Products ─────────────────────────────────────────────────────────────
    "/api/products/create-product": {
      post: {
        tags: ["Products"],
        summary: `Create a product (permission: ${PERMISSIONS.PRODUCT.CREATE})`,
        security: authSecurity,
        requestBody: jsonBody("CreateProduct"),
        responses: createdResponses("Product created"),
      },
    },
    "/api/products/list-products": {
      get: {
        tags: ["Products"],
        summary: `List products (permission: ${PERMISSIONS.PRODUCT.READ})`,
        security: authSecurity,
        parameters: [
          queryParam("skip", "Records to skip", { type: "integer", default: 0 }),
          queryParam("limit", "Max records to return (capped at 50)", { type: "integer", default: 10 }),
        ],
        responses: okResponses("Products list"),
      },
    },
    "/api/products/{productId}/assign-to-shop": {
      patch: {
        tags: ["Products"],
        summary: `Assign product & initial stock to a shop (permission: ${PERMISSIONS.PRODUCT.UPDATE})`,
        security: authSecurity,
        parameters: [pathParam("productId", "Product ObjectId")],
        requestBody: jsonBody("AssignProductToShop"),
        responses: okResponses("Product assigned to shop"),
      },
    },
    "/api/products/{productId}": {
      get: {
        tags: ["Products"],
        summary: `Get product by ID (permission: ${PERMISSIONS.PRODUCT.READ})`,
        security: authSecurity,
        parameters: [pathParam("productId", "Product ObjectId")],
        responses: okResponses("Product details"),
      },
      patch: {
        tags: ["Products"],
        summary: `Update product (permission: ${PERMISSIONS.PRODUCT.UPDATE})`,
        security: authSecurity,
        parameters: [pathParam("productId", "Product ObjectId")],
        requestBody: jsonBody("UpdateProduct"),
        responses: okResponses("Product updated"),
      },
      delete: {
        tags: ["Products"],
        summary: `Soft-delete product (permission: ${PERMISSIONS.PRODUCT.DELETE})`,
        security: authSecurity,
        parameters: [pathParam("productId", "Product ObjectId")],
        responses: okResponses("Product soft-deleted"),
      },
    },

    // ── Inventory ────────────────────────────────────────────────────────────
    "/api/inventory/shops/{shopId}/inventory": {
      get: {
        tags: ["Inventory"],
        summary: "List inventory items for a shop",
        security: authSecurity,
        parameters: [pathParam("shopId", "Shop ObjectId")],
        responses: okResponses("Shop inventory"),
      },
    },
    "/api/inventory/increase": {
      patch: {
        tags: ["Inventory"],
        summary: "Increase shop stock (records StockLedger entry)",
        security: authSecurity,
        requestBody: jsonBody("UpdateInventory"),
        responses: okResponses("Inventory increased"),
      },
    },
    "/api/inventory/decrease": {
      patch: {
        tags: ["Inventory"],
        summary: "Decrease shop stock (records StockLedger entry)",
        security: authSecurity,
        requestBody: jsonBody("UpdateInventory"),
        responses: okResponses("Inventory decreased"),
      },
    },
    "/api/inventory/low-stock": {
      get: {
        tags: ["Inventory"],
        summary: "List low-stock inventory (`quantity <= min_stock`)",
        security: authSecurity,
        responses: okResponses("Low-stock items"),
      },
    },

    // ── Suppliers ────────────────────────────────────────────────────────────
    "/api/suppliers": {
      post: {
        tags: ["Suppliers"],
        summary: `Create a supplier (permission: ${PERMISSIONS.SUPPLIER.CREATE})`,
        security: authSecurity,
        requestBody: jsonBody("CreateSupplier"),
        responses: createdResponses("Supplier created"),
      },
      get: {
        tags: ["Suppliers"],
        summary: `List suppliers (permission: ${PERMISSIONS.SUPPLIER.READ})`,
        security: authSecurity,
        parameters: [
          queryParam("page", "Page number", { type: "integer", default: 1 }),
          queryParam("limit", "Items per page (capped at 50)", { type: "integer", default: 10 }),
          queryParam("search", "Search query"),
        ],
        responses: okResponses("Suppliers list"),
      },
    },
    "/api/suppliers/analytics": {
      get: {
        tags: ["Suppliers"],
        summary: `Supplier analytics (permission: ${PERMISSIONS.SUPPLIER.READ})`,
        security: authSecurity,
        responses: okResponses("Supplier analytics"),
      },
    },
    "/api/suppliers/{supplierId}": {
      get: {
        tags: ["Suppliers"],
        summary: `Get supplier by ID (permission: ${PERMISSIONS.SUPPLIER.READ})`,
        security: authSecurity,
        parameters: [pathParam("supplierId", "Supplier ObjectId")],
        responses: okResponses("Supplier details"),
      },
      patch: {
        tags: ["Suppliers"],
        summary: `Update supplier (permission: ${PERMISSIONS.SUPPLIER.UPDATE})`,
        security: authSecurity,
        parameters: [pathParam("supplierId", "Supplier ObjectId")],
        requestBody: jsonBody("UpdateSupplier"),
        responses: okResponses("Supplier updated"),
      },
      delete: {
        tags: ["Suppliers"],
        summary: `Soft-delete supplier (permission: ${PERMISSIONS.SUPPLIER.DELETE})`,
        security: authSecurity,
        parameters: [pathParam("supplierId", "Supplier ObjectId")],
        responses: okResponses("Supplier deleted"),
      },
    },

    // ── Purchase Orders ──────────────────────────────────────────────────────
    "/api/purchase-orders": {
      post: {
        tags: ["Purchase Orders"],
        summary: `Create draft purchase order (permission: ${PERMISSIONS.PURCHASE_ORDER.CREATE})`,
        security: authSecurity,
        requestBody: jsonBody("CreatePurchaseOrder"),
        responses: createdResponses("Draft PO created"),
      },
      get: {
        tags: ["Purchase Orders"],
        summary: `List purchase orders (permission: ${PERMISSIONS.PURCHASE_ORDER.READ})`,
        security: authSecurity,
        parameters: [
          queryParam("page", "Page number", { type: "integer", default: 1 }),
          queryParam("limit", "Items per page (capped at 50)", { type: "integer", default: 10 }),
          queryParam("status", "Filter by status", { type: "string", enum: ["draft", "received", "cancelled"] }),
          queryParam("shopId", "Filter by shop ObjectId"),
        ],
        responses: okResponses("Purchase orders list"),
      },
    },
    "/api/purchase-orders/{id}": {
      get: {
        tags: ["Purchase Orders"],
        summary: `Get purchase order by ID (permission: ${PERMISSIONS.PURCHASE_ORDER.READ})`,
        security: authSecurity,
        parameters: [pathParam("id", "PurchaseOrder ObjectId")],
        responses: okResponses("Purchase order details"),
      },
    },
    "/api/purchase-orders/{id}/receive": {
      patch: {
        tags: ["Purchase Orders"],
        summary: `Receive draft PO (permission: ${PERMISSIONS.PURCHASE_ORDER.RECEIVE})`,
        description: "Transactionally increments shop `Inventory`, appends `purchase_order` `StockLedger` entries, updates `Supplier` totals, and marks PO `received`.",
        security: authSecurity,
        parameters: [pathParam("id", "PurchaseOrder ObjectId")],
        responses: okResponses("PO received and inventory updated"),
      },
    },
    "/api/purchase-orders/{id}/cancel": {
      patch: {
        tags: ["Purchase Orders"],
        summary: `Cancel draft PO (permission: ${PERMISSIONS.PURCHASE_ORDER.DELETE})`,
        security: authSecurity,
        parameters: [pathParam("id", "PurchaseOrder ObjectId")],
        responses: okResponses("PO cancelled"),
      },
    },
    "/api/purchase-orders/{id}/return": {
      post: {
        tags: ["Purchase Orders"],
        summary: `Return items from received PO (permission: ${PERMISSIONS.PURCHASE_ORDER.RETURN})`,
        description: "Transactionally decrements `Inventory` and appends `purchase_return` `StockLedger` entries.",
        security: authSecurity,
        parameters: [pathParam("id", "PurchaseOrder ObjectId")],
        requestBody: jsonBody("ReturnItems"),
        responses: okResponses("Purchase return processed"),
      },
    },

    // ── Sales Orders ─────────────────────────────────────────────────────────
    "/api/sales-orders/summary": {
      get: {
        tags: ["Sales Orders"],
        summary: `Sales summary stats (permission: ${PERMISSIONS.SALES_ORDER.READ})`,
        security: authSecurity,
        parameters: [
          queryParam("shopId", "Filter by shop ObjectId"),
          queryParam("startDate", "ISO start date"),
          queryParam("endDate", "ISO end date"),
        ],
        responses: okResponses("Sales summary"),
      },
    },
    "/api/sales-orders": {
      post: {
        tags: ["Sales Orders"],
        summary: `Create instant sales order (permission: ${PERMISSIONS.SALES_ORDER.CREATE})`,
        description: "Transactionally validates stock, decrements `Inventory`, appends `sales_order` `StockLedger` entries, and creates completed SO.",
        security: authSecurity,
        requestBody: jsonBody("CreateSalesOrder"),
        responses: createdResponses("Sales order created"),
      },
      get: {
        tags: ["Sales Orders"],
        summary: `List sales orders (permission: ${PERMISSIONS.SALES_ORDER.READ})`,
        security: authSecurity,
        parameters: [
          queryParam("page", "Page number", { type: "integer", default: 1 }),
          queryParam("limit", "Items per page (capped at 50)", { type: "integer", default: 10 }),
          queryParam("status", "Filter by status", { type: "string", enum: ["completed", "cancelled"] }),
          queryParam("shopId", "Filter by shop ObjectId"),
          queryParam("startDate", "ISO start date"),
          queryParam("endDate", "ISO end date"),
        ],
        responses: okResponses("Sales orders list"),
      },
    },
    "/api/sales-orders/{id}": {
      get: {
        tags: ["Sales Orders"],
        summary: `Get sales order by ID (permission: ${PERMISSIONS.SALES_ORDER.READ})`,
        security: authSecurity,
        parameters: [pathParam("id", "SalesOrder ObjectId")],
        responses: okResponses("Sales order details"),
      },
    },
    "/api/sales-orders/{id}/cancel": {
      patch: {
        tags: ["Sales Orders"],
        summary: `Cancel sales order & restore inventory (permission: ${PERMISSIONS.SALES_ORDER.CANCEL})`,
        security: authSecurity,
        parameters: [pathParam("id", "SalesOrder ObjectId")],
        responses: okResponses("Sales order cancelled"),
      },
    },
    "/api/sales-orders/{id}/return": {
      post: {
        tags: ["Sales Orders"],
        summary: `Return items from completed SO (permission: ${PERMISSIONS.SALES_ORDER.RETURN})`,
        description: "Transactionally restores `Inventory` and appends `sales_return` `StockLedger` entries.",
        security: authSecurity,
        parameters: [pathParam("id", "SalesOrder ObjectId")],
        requestBody: jsonBody("ReturnItems"),
        responses: okResponses("Sales return processed"),
      },
    },

    // ── Transfers ────────────────────────────────────────────────────────────
    "/api/transfers": {
      post: {
        tags: ["Transfers"],
        summary: `Initiate pending stock transfer (permission: ${PERMISSIONS.TRANSFER.CREATE})`,
        description: "No inventory or ledger changes occur until `/complete` is called.",
        security: authSecurity,
        requestBody: jsonBody("CreateTransfer"),
        responses: createdResponses("Transfer created (pending)"),
      },
      get: {
        tags: ["Transfers"],
        summary: `List transfers (permission: ${PERMISSIONS.TRANSFER.READ})`,
        security: authSecurity,
        parameters: [
          queryParam("page", "Page number", { type: "integer", default: 1 }),
          queryParam("limit", "Items per page (capped at 50)", { type: "integer", default: 10 }),
          queryParam("status", "Filter by status", { type: "string", enum: ["pending", "in_transit", "completed", "cancelled"] }),
          queryParam("shopId", "Filter by source or destination shop ObjectId"),
        ],
        responses: okResponses("Transfers list"),
      },
    },
    "/api/transfers/{id}": {
      get: {
        tags: ["Transfers"],
        summary: `Get transfer by ID (permission: ${PERMISSIONS.TRANSFER.READ})`,
        security: authSecurity,
        parameters: [pathParam("id", "Transfer ObjectId")],
        responses: okResponses("Transfer details"),
      },
    },
    "/api/transfers/{id}/in-transit": {
      patch: {
        tags: ["Transfers"],
        summary: `Mark pending transfer in-transit (permission: ${PERMISSIONS.TRANSFER.UPDATE})`,
        security: authSecurity,
        parameters: [pathParam("id", "Transfer ObjectId")],
        responses: okResponses("Transfer marked in-transit"),
      },
    },
    "/api/transfers/{id}/complete": {
      patch: {
        tags: ["Transfers"],
        summary: `Complete in-transit transfer (permission: ${PERMISSIONS.TRANSFER.UPDATE})`,
        description: "Transactionally deducts source shop stock, adds destination shop stock, and appends `transfer_out` + `transfer_in` `StockLedger` entries.",
        security: authSecurity,
        parameters: [pathParam("id", "Transfer ObjectId")],
        responses: okResponses("Transfer completed and ledger updated"),
      },
    },
    "/api/transfers/{id}/cancel": {
      patch: {
        tags: ["Transfers"],
        summary: `Cancel pending transfer (permission: ${PERMISSIONS.TRANSFER.CANCEL})`,
        security: authSecurity,
        parameters: [pathParam("id", "Transfer ObjectId")],
        responses: okResponses("Transfer cancelled"),
      },
    },

    // ── Stock Ledger ─────────────────────────────────────────────────────────
    "/api/stock-ledger/activity": {
      get: {
        tags: ["Stock Ledger"],
        summary: `Paginated audit trail (permission: ${PERMISSIONS.INVENTORY.VIEW})`,
        security: authSecurity,
        parameters: [
          queryParam("page", "Page number", { type: "integer", default: 1 }),
          queryParam("limit", "Items per page (capped at 100)", { type: "integer", default: 20 }),
          queryParam("shopId", "Filter by shop ObjectId"),
          queryParam("productId", "Filter by product ObjectId"),
          queryParam("changeType", "Filter by StockLedger change_type", {
            type: "string",
            enum: [
              "purchase_order",
              "purchase_return",
              "sales_order",
              "sales_return",
              "stock_adjustment",
              "initial_stock_entry",
              "transfer_in",
              "transfer_out",
            ],
          }),
          queryParam("startDate", "ISO start date"),
          queryParam("endDate", "ISO end date"),
        ],
        responses: okResponses("Ledger entries"),
      },
    },
    "/api/stock-ledger/shrinkage": {
      get: {
        tags: ["Stock Ledger"],
        summary: `Shrinkage & loss report (permission: ${PERMISSIONS.INVENTORY.VIEW})`,
        security: authSecurity,
        parameters: [
          queryParam("shopId", "Filter by shop ObjectId"),
          queryParam("startDate", "ISO start date"),
          queryParam("endDate", "ISO end date"),
        ],
        responses: okResponses("Shrinkage report"),
      },
    },
    "/api/stock-ledger/velocity": {
      get: {
        tags: ["Stock Ledger"],
        summary: `Product stock velocity / turnover (permission: ${PERMISSIONS.INVENTORY.VIEW})`,
        security: authSecurity,
        parameters: [
          queryParam("shopId", "Filter by shop ObjectId"),
          queryParam("startDate", "ISO start date"),
          queryParam("endDate", "ISO end date"),
          queryParam("limit", "Max products (capped at 50)", { type: "integer", default: 10 }),
        ],
        responses: okResponses("Velocity report"),
      },
    },
    "/api/stock-ledger/flow": {
      get: {
        tags: ["Stock Ledger"],
        summary: `Inventory flow summary — stock in vs out (permission: ${PERMISSIONS.INVENTORY.VIEW})`,
        security: authSecurity,
        parameters: [
          queryParam("shopId", "Filter by shop ObjectId"),
          queryParam("startDate", "ISO start date"),
          queryParam("endDate", "ISO end date"),
        ],
        responses: okResponses("Flow summary"),
      },
    },
    "/api/stock-ledger/reorder-forecast": {
      get: {
        tags: ["Stock Ledger"],
        summary: `Smart reorder forecast (permission: ${PERMISSIONS.INVENTORY.VIEW})`,
        security: authSecurity,
        parameters: [
          queryParam("shopId", "Filter by shop ObjectId"),
          queryParam("urgencyDays", "Threshold in days until stockout"),
        ],
        responses: okResponses("Reorder forecast"),
      },
    },

    // ── Dashboard ────────────────────────────────────────────────────────────
    "/api/dashboard/stats": {
      get: {
        tags: ["Dashboard"],
        summary: "Market-wide dashboard KPIs & recent activity",
        security: authSecurity,
        responses: okResponses("Dashboard stats"),
      },
    },
  },
};

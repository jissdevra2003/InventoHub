import express from "express";
import { authMiddleware } from "../middlewares/auth.middleware";
import { rbac } from "../middlewares/rbac.middleware";
import { PERMISSIONS } from "../permissions/main.perm";
import {
    createPurchaseOrder,
    listPurchaseOrders,
    getPurchaseOrderSummary,
    getPurchaseOrderById,
    markPurchaseOrderOrdered,
    receivePurchaseOrder,
    cancelPurchaseOrder,
    returnPurchaseItems,
} from "../controllers/purchaseOrder.controller";

const purchaseOrderRouter = express.Router();

purchaseOrderRouter.use(authMiddleware);

// GET /api/purchase-orders/summary — Purchase stats (must be before /:id)
purchaseOrderRouter.get("/summary", rbac([PERMISSIONS.PURCHASE_ORDER.READ]), getPurchaseOrderSummary);

// POST /api/purchase-orders — Create a draft PO
purchaseOrderRouter.post("/", rbac([PERMISSIONS.PURCHASE_ORDER.CREATE]), createPurchaseOrder);

// GET /api/purchase-orders — List all POs
purchaseOrderRouter.get("/", rbac([PERMISSIONS.PURCHASE_ORDER.READ]), listPurchaseOrders);

// GET /api/purchase-orders/:id — Get one PO
purchaseOrderRouter.get("/:id", rbac([PERMISSIONS.PURCHASE_ORDER.READ]), getPurchaseOrderById);

// PATCH /api/purchase-orders/:id/order — Confirm/order a draft PO (no stock change)
purchaseOrderRouter.patch("/:id/order", rbac([PERMISSIONS.PURCHASE_ORDER.UPDATE]), markPurchaseOrderOrdered);

// PATCH /api/purchase-orders/:id/receive — Full or partial receipt -> updates inventory & supplier
purchaseOrderRouter.patch("/:id/receive", rbac([PERMISSIONS.PURCHASE_ORDER.RECEIVE]), receivePurchaseOrder);

// PATCH /api/purchase-orders/:id/cancel — Cancel a draft or ordered PO
purchaseOrderRouter.patch("/:id/cancel", rbac([PERMISSIONS.PURCHASE_ORDER.DELETE]), cancelPurchaseOrder);

// POST /api/purchase-orders/:id/return — Return items from a received/partially received PO
purchaseOrderRouter.post("/:id/return", rbac([PERMISSIONS.PURCHASE_ORDER.RETURN]), returnPurchaseItems);

export default purchaseOrderRouter;

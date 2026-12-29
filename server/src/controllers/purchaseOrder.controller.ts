import { Request, Response } from "express";
import mongoose, { Types } from "mongoose";
import { asyncHandler } from "../utils/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import { PurchaseOrder, IPurchaseOrderItem } from "../models/PurchaseOrder.model";
import { Supplier } from "../models/Supplier.model";
import { Shop } from "../models/Shop.model";
import { Product } from "../models/Product.model";
import {
  createPurchaseOrderValidator,
  receivePurchaseOrderValidator,
} from "../validators/purchaseOrder.validator";
import { CreatePurchaseOrderDto } from "../dtos/purchaseOrder.dto";
import { applyStockMutation } from "../services/stock.service";

const hasOwnerBypass = (user: NonNullable<Request["user"]>) =>
  user.isSuperAdmin && user.permissions?.includes("*");

const hasShopAccess = (user: NonNullable<Request["user"]>, shopId: string) =>
  hasOwnerBypass(user) ||
  user.builtInRole === "admin" ||
  user.assignedShopsId.includes(shopId);

// ─── 1. Create Purchase Order (Draft) ─────────────────────────────────────────
export const createPurchaseOrder = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const result = createPurchaseOrderValidator.safeParse(req.body);
  if (!result.success) {
    const errors = result.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`);
    throw new ApiError(400, `Validation error: ${errors.join(", ")}`);
  }

  const data: CreatePurchaseOrderDto = result.data;

  if (!hasShopAccess(user, data.shop_id.toString())) {
    throw new ApiError(
      403,
      "Access denied. You cannot create a purchase order for a shop you are not assigned to."
    );
  }

  // Verify shop, supplier, and all products exist and belong to this market
  const uniqueProductIds = [...new Set(data.items.map((item) => item.product_id))];
  const [shop, supplier, products] = await Promise.all([
    Shop.findOne({ _id: data.shop_id, market_id: user.marketId, isActive: true }),
    Supplier.findOne({ _id: data.supplier_id, market_id: user.marketId, isActive: true }),
    Product.find({
      _id: { $in: uniqueProductIds },
      market_id: user.marketId,
      isActive: true,
    }).select("_id name sku"),
  ]);

  if (!shop) throw new ApiError(404, "Shop not found in this market");
  if (!supplier) throw new ApiError(404, "Supplier not found in this market");
  if (products.length !== uniqueProductIds.length) {
    throw new ApiError(404, "One or more products were not found in this market");
  }

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  let subtotal = 0;
  const items: IPurchaseOrderItem[] = data.items.map((item) => {
    const product = productMap.get(item.product_id);
    subtotal += item.quantity * item.cost_price;
    return {
      product_id: new Types.ObjectId(item.product_id),
      product_name: item.product_name || product?.name,
      sku: item.sku || product?.sku || "",
      quantity: item.quantity,
      received_quantity: 0,
      returned_quantity: 0,
      cost_price: item.cost_price,
    };
  });

  subtotal = Number(subtotal.toFixed(2));

  const lastPO = await PurchaseOrder.findOne({ market_id: user.marketId })
    .sort({ count: -1 })
    .select("count")
    .lean();

  const nextCount = (lastPO && lastPO.count ? lastPO.count : 0) + 1;
  const purchaseNumber = `PO-${nextCount.toString().padStart(8, "0")}`;

  const purchaseOrder = await PurchaseOrder.create({
    market_id: user.marketId,
    purchase_number: purchaseNumber,
    count: nextCount,
    shop_id: data.shop_id,
    supplier_id: data.supplier_id,
    items,
    subtotal,
    total_amount: subtotal,
    notes: data.notes,
    status: "draft",
    created_by: user.userId,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, "Draft Purchase Order created successfully", purchaseOrder));
});

// ─── 2. List Purchase Orders ──────────────────────────────────────────────────
export const listPurchaseOrders = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const page = Math.max(parseInt(req.query.page as string) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit as string) || 10, 50);
  const skip = (page - 1) * limit;
  const status = req.query.status as string | undefined;
  const shopId = req.query.shopId as string | undefined;
  const supplierId = req.query.supplierId as string | undefined;

  const filter: any = { market_id: user.marketId };
  if (status) filter.status = status;
  if (supplierId) filter.supplier_id = supplierId;

  if (!hasOwnerBypass(user) && user.builtInRole !== "admin") {
    if (shopId && !user.assignedShopsId.includes(shopId)) {
      throw new ApiError(403, "Access denied for this shop.");
    }
    filter.shop_id = shopId ? shopId : { $in: user.assignedShopsId };
  } else if (shopId) {
    filter.shop_id = shopId;
  }

  const [purchaseOrders, total] = await Promise.all([
    PurchaseOrder.find(filter)
      .populate("supplier_id", "company_name contact_name email contact_number")
      .populate("shop_id", "name")
      .populate("created_by", "name email")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    PurchaseOrder.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limit);

  return res.status(200).json(
    new ApiResponse(200, "Purchase Orders fetched successfully", {
      purchaseOrders,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    })
  );
});

// ─── 3. Purchase Order Summary Report ─────────────────────────────────────────
export const getPurchaseOrderSummary = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const shopId = req.query.shopId as string | undefined;
  const supplierId = req.query.supplierId as string | undefined;
  const startDate = req.query.startDate as string | undefined;
  const endDate = req.query.endDate as string | undefined;

  const matchFilter: any = {
    market_id: new Types.ObjectId(user.marketId),
    status: { $ne: "cancelled" },
  };

  if (supplierId) matchFilter.supplier_id = new Types.ObjectId(supplierId);
  if (startDate || endDate) {
    matchFilter.createdAt = {};
    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      matchFilter.createdAt.$gte = start;
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      matchFilter.createdAt.$lte = end;
    }
  }

  if (!hasOwnerBypass(user) && user.builtInRole !== "admin") {
    if (shopId && !user.assignedShopsId.includes(shopId)) {
      throw new ApiError(403, "Access denied for this shop.");
    }
    matchFilter.shop_id = shopId
      ? new Types.ObjectId(shopId)
      : { $in: user.assignedShopsId.map((id) => new Types.ObjectId(id)) };
  } else if (shopId) {
    matchFilter.shop_id = new Types.ObjectId(shopId);
  }

  const agg = await PurchaseOrder.aggregate([
    { $match: matchFilter },
    { $unwind: "$items" },
    {
      $group: {
        _id: null,
        orderIds: { $addToSet: "$_id" },
        totalPurchased: {
          $sum: { $multiply: ["$items.quantity", "$items.cost_price"] },
        },
        totalReceivedValue: {
          $sum: {
            $multiply: [
              { $ifNull: ["$items.received_quantity", 0] },
              "$items.cost_price",
            ],
          },
        },
        totalReturnedValue: {
          $sum: {
            $multiply: [
              { $ifNull: ["$items.returned_quantity", 0] },
              "$items.cost_price",
            ],
          },
        },
        totalItemsOrdered: { $sum: "$items.quantity" },
        totalItemsReceived: { $sum: { $ifNull: ["$items.received_quantity", 0] } },
        totalItemsReturned: { $sum: { $ifNull: ["$items.returned_quantity", 0] } },
      },
    },
    {
      $project: {
        _id: 0,
        totalOrders: { $size: "$orderIds" },
        totalPurchased: 1,
        totalReceivedValue: 1,
        totalReturnedValue: 1,
        totalItemsOrdered: 1,
        totalItemsReceived: 1,
        totalItemsReturned: 1,
      },
    },
  ]);

  const summary = agg[0] || {
    totalOrders: 0,
    totalPurchased: 0,
    totalReceivedValue: 0,
    totalReturnedValue: 0,
    totalItemsOrdered: 0,
    totalItemsReceived: 0,
    totalItemsReturned: 0,
  };

  return res
    .status(200)
    .json(new ApiResponse(200, "Purchase summary fetched successfully", summary));
});

// ─── 4. Get Single Purchase Order ─────────────────────────────────────────────
export const getPurchaseOrderById = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { id } = req.params;

  const purchaseOrder = await PurchaseOrder.findOne({
    _id: id,
    market_id: user.marketId,
  })
    .populate("supplier_id", "company_name contact_name email contact_number address gstin")
    .populate("shop_id", "name address contact_number")
    .populate("items.product_id", "name sku")
    .populate("created_by", "name email");

  if (!purchaseOrder) {
    throw new ApiError(404, "Purchase Order not found");
  }

  const poShopId = ((purchaseOrder.shop_id as any)?._id ?? purchaseOrder.shop_id).toString();
  if (!hasShopAccess(user, poShopId)) {
    throw new ApiError(
      403,
      "Access denied. You are not assigned to this shop's purchase order."
    );
  }

  return res
    .status(200)
    .json(new ApiResponse(200, "Purchase Order fetched successfully", purchaseOrder));
});

// ─── 5. Mark Purchase Order as Ordered (no stock change) ──────────────────────
export const markPurchaseOrderOrdered = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { id } = req.params;
  const purchaseOrder = await PurchaseOrder.findOne({
    _id: id,
    market_id: user.marketId,
  });
  if (!purchaseOrder) throw new ApiError(404, "Purchase Order not found");

  if (!hasShopAccess(user, purchaseOrder.shop_id.toString())) {
    throw new ApiError(403, "Access denied. You are not assigned to this shop.");
  }

  if (purchaseOrder.status !== "draft") {
    throw new ApiError(
      400,
      `Cannot mark PO as ordered. Current status is '${purchaseOrder.status}'.`
    );
  }

  purchaseOrder.status = "ordered";
  await purchaseOrder.save();

  return res
    .status(200)
    .json(new ApiResponse(200, "Purchase Order marked as ordered", purchaseOrder));
});

// ─── 6. Receive Purchase Order (Full or Partial) ──────────────────────────────
export const receivePurchaseOrder = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { id } = req.params;
  const parsed = receivePurchaseOrderValidator.safeParse(req.body || {});
  if (!parsed.success) {
    throw new ApiError(
      400,
      `Validation error: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ")}`
    );
  }
  const requestedItems = parsed.data.items;

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const purchaseOrder = await PurchaseOrder.findOne({
      _id: id,
      market_id: user.marketId,
    }).session(session);

    if (!purchaseOrder) {
      throw new ApiError(404, "Purchase Order not found");
    }

    if (!hasShopAccess(user, purchaseOrder.shop_id.toString())) {
      throw new ApiError(
        403,
        "Access denied. You cannot receive purchase orders for a shop you are not assigned to."
      );
    }

    if (!["draft", "ordered", "partially_received"].includes(purchaseOrder.status)) {
      throw new ApiError(
        400,
        `Cannot receive PO. Current status is '${purchaseOrder.status}'`
      );
    }

    const linesToReceive = requestedItems
      ? requestedItems.map((r) => ({ product_id: r.product_id, quantity: r.quantity }))
      : purchaseOrder.items
          .map((i) => ({
            product_id: i.product_id.toString(),
            quantity: i.quantity - (i.received_quantity ?? 0),
          }))
          .filter((i) => i.quantity > 0);

    if (linesToReceive.length === 0) {
      throw new ApiError(400, "All items on this Purchase Order have already been received");
    }

    let receivedValueThisBatch = 0;

    for (const line of linesToReceive) {
      const poItem = purchaseOrder.items.find(
        (i) => i.product_id.toString() === line.product_id.toString()
      );
      if (!poItem) {
        throw new ApiError(
          400,
          `Product ${line.product_id} is not part of this Purchase Order`
        );
      }

      const alreadyReceived = poItem.received_quantity ?? 0;
      const remaining = poItem.quantity - alreadyReceived;
      if (line.quantity > remaining) {
        throw new ApiError(
          400,
          `Cannot receive ${line.quantity} units of product ${line.product_id}. Remaining to receive: ${remaining}.`
        );
      }

      poItem.received_quantity = alreadyReceived + line.quantity;
      receivedValueThisBatch += line.quantity * poItem.cost_price;

      await applyStockMutation({
        marketId: purchaseOrder.market_id,
        shopId: purchaseOrder.shop_id,
        productId: poItem.product_id,
        delta: line.quantity,
        changeType: "purchase_order",
        userId: user.userId,
        reason: `Received PO ${purchaseOrder.purchase_number}`,
        referenceType: "purchase_order",
        referenceId: purchaseOrder._id as Types.ObjectId,
        session,
      });
    }

    receivedValueThisBatch = Number(receivedValueThisBatch.toFixed(2));
    const wasFirstReceipt = purchaseOrder.status === "draft" || purchaseOrder.status === "ordered";

    const supplier = await Supplier.findById(purchaseOrder.supplier_id).session(session);
    if (supplier) {
      supplier.total_purchased = Number(
        ((supplier.total_purchased || 0) + receivedValueThisBatch).toFixed(2)
      );
      supplier.outstanding_balance = Number(
        ((supplier.outstanding_balance || 0) + receivedValueThisBatch).toFixed(2)
      );
      supplier.last_bill_date = new Date();
      supplier.last_bill_amount = receivedValueThisBatch;
      if (wasFirstReceipt) {
        supplier.bills_count = (supplier.bills_count || 0) + 1;
      }
      await supplier.save({ session });
    }

    const allReceived = purchaseOrder.items.every(
      (i) => (i.received_quantity ?? 0) >= i.quantity
    );
    purchaseOrder.status = allReceived ? "received" : "partially_received";
    await purchaseOrder.save({ session });

    await session.commitTransaction();

    return res.status(200).json(
      new ApiResponse(
        200,
        allReceived
          ? "Purchase Order received and inventory updated"
          : "Partial receipt recorded and inventory updated",
        purchaseOrder
      )
    );
  } catch (error) {
    await session.abortTransaction();
    throw error instanceof ApiError ? error : new ApiError(500, "Failed to receive Purchase Order");
  } finally {
    session.endSession();
  }
});

// ─── 7. Cancel Purchase Order ─────────────────────────────────────────────────
export const cancelPurchaseOrder = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { id } = req.params;

  const purchaseOrder = await PurchaseOrder.findOne({
    _id: id,
    market_id: user.marketId,
  });

  if (!purchaseOrder) {
    throw new ApiError(404, "Purchase Order not found");
  }

  if (!hasShopAccess(user, purchaseOrder.shop_id.toString())) {
    throw new ApiError(
      403,
      "Access denied. You cannot cancel purchase orders for a shop you are not assigned to."
    );
  }

  if (!["draft", "ordered"].includes(purchaseOrder.status)) {
    throw new ApiError(
      400,
      `Cannot cancel PO. Current status is '${purchaseOrder.status}'. Only draft or ordered POs can be cancelled.`
    );
  }

  purchaseOrder.status = "cancelled";
  await purchaseOrder.save();

  return res
    .status(200)
    .json(new ApiResponse(200, "Purchase Order cancelled successfully", purchaseOrder));
});

// ─── 8. Return Purchase Items (Cumulative Guard + Supplier Adjustment) ────────
export const returnPurchaseItems = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { id } = req.params;
  const { items } = req.body as { items: { product_id: string; quantity: number }[] };

  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, "items array is required and cannot be empty");
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const purchaseOrder = await PurchaseOrder.findOne({
      _id: id,
      market_id: user.marketId,
    }).session(session);

    if (!purchaseOrder) throw new ApiError(404, "Purchase Order not found");

    if (!hasShopAccess(user, purchaseOrder.shop_id.toString())) {
      throw new ApiError(403, "Access denied. You are not assigned to this shop.");
    }

    if (!["received", "partially_received"].includes(purchaseOrder.status)) {
      throw new ApiError(
        400,
        `Cannot return items. PO status is '${purchaseOrder.status}'. Only received or partially received POs support returns.`
      );
    }

    let returnedValue = 0;

    for (const returnItem of items) {
      if (!returnItem.product_id || typeof returnItem.quantity !== "number" || returnItem.quantity < 1) {
        throw new ApiError(
          400,
          "Each return item must have a valid product_id and a positive quantity"
        );
      }

      const poItem = purchaseOrder.items.find(
        (i) => i.product_id.toString() === returnItem.product_id.toString()
      );
      if (!poItem) {
        throw new ApiError(
          400,
          `Product ${returnItem.product_id} is not part of this Purchase Order`
        );
      }

      const receivedQty = poItem.received_quantity ?? poItem.quantity;
      const alreadyReturned = poItem.returned_quantity ?? 0;
      const maxReturnable = receivedQty - alreadyReturned;

      if (returnItem.quantity > maxReturnable) {
        throw new ApiError(
          400,
          `Cannot return ${returnItem.quantity} units of product ${returnItem.product_id}. Already returned ${alreadyReturned} of ${receivedQty} received. Maximum returnable: ${maxReturnable}.`
        );
      }

      poItem.returned_quantity = alreadyReturned + returnItem.quantity;
      returnedValue += returnItem.quantity * poItem.cost_price;

      await applyStockMutation({
        marketId: purchaseOrder.market_id,
        shopId: purchaseOrder.shop_id,
        productId: poItem.product_id,
        delta: -returnItem.quantity,
        changeType: "purchase_return",
        userId: user.userId,
        reason: `Purchase return from PO ${purchaseOrder.purchase_number}`,
        referenceType: "purchase_order",
        referenceId: purchaseOrder._id as Types.ObjectId,
        session,
        insufficientStockMessage: `Insufficient stock to return ${returnItem.quantity} units.`,
      });
    }

    await purchaseOrder.save({ session });

    returnedValue = Number(returnedValue.toFixed(2));
    const supplier = await Supplier.findById(purchaseOrder.supplier_id).session(session);
    if (supplier && returnedValue > 0) {
      supplier.total_purchased = Number(
        Math.max(0, (supplier.total_purchased || 0) - returnedValue).toFixed(2)
      );
      supplier.outstanding_balance = Number(
        Math.max(0, (supplier.outstanding_balance || 0) - returnedValue).toFixed(2)
      );
      await supplier.save({ session });
    }

    await session.commitTransaction();

    return res.status(200).json(
      new ApiResponse(200, "Purchase return processed. Inventory updated.", {
        purchase_order_id: purchaseOrder._id,
        purchase_number: purchaseOrder.purchase_number,
        returned_items: items,
      })
    );
  } catch (error) {
    await session.abortTransaction();
    throw error instanceof ApiError ? error : new ApiError(500, "Failed to process purchase return");
  } finally {
    session.endSession();
  }
});

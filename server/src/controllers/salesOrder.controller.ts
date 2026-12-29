import { Request, Response } from "express";
import mongoose, { Types } from "mongoose";
import { asyncHandler } from "../utils/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import { SalesOrder, ISaleItem } from "../models/SalesOrder.model";
import { Shop } from "../models/Shop.model";
import { createSalesOrderValidator } from "../validators/salesOrder.validator";
import { CreateSalesOrderDto } from "../dtos/salesOrder.dto";
import { applyStockMutation } from "../services/stock.service";

const hasOwnerBypass = (user: NonNullable<Request["user"]>) =>
  user.isSuperAdmin && user.permissions?.includes("*");

const isTransientTxError = (err: any) =>
  err?.errorLabels?.includes("TransientTransactionError") ||
  err?.code === 112 ||
  err?.codeName === "WriteConflict";

// ─── 1. Create Sales Order (Instant Sale, Atomic & Retry-Safe) ────────────────
export const createSalesOrder = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const result = createSalesOrderValidator.safeParse(req.body);
  if (!result.success) {
    const errors = result.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`);
    throw new ApiError(400, `Validation error: ${errors.join(", ")}`);
  }

  const data: CreateSalesOrderDto = result.data;

  if (!hasOwnerBypass(user) && user.builtInRole !== "admin" && !user.assignedShopsId.includes(data.shop_id.toString())) {
    throw new ApiError(
      403,
      "Access denied. You cannot create a sale for a shop you are not assigned to."
    );
  }

  const shop = await Shop.findOne({ _id: data.shop_id, market_id: user.marketId, isActive: true });
  if (!shop) {
    throw new ApiError(404, "Shop not found in this market");
  }

  const maxAttempts = 3;
  let lastError: any;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const salesOrderId = new Types.ObjectId();
      const formattedItems: ISaleItem[] = [];

      for (const item of data.items) {
        await applyStockMutation({
          marketId: user.marketId,
          shopId: data.shop_id,
          productId: item.product_id,
          delta: -item.quantity,
          changeType: "sales_order",
          userId: user.userId,
          reason: `Sale created`,
          referenceType: "sales_order",
          referenceId: salesOrderId,
          session,
          insufficientStockMessage: `Insufficient stock for product "${item.product_name || item.product_id}". Requested: ${item.quantity}`,
        });

        formattedItems.push({
          product_id: new Types.ObjectId(item.product_id),
          product_name: item.product_name,
          sku: item.sku,
          quantity: item.quantity,
          returned_quantity: 0,
          selling_price: item.selling_price,
        });
      }

      const [salesOrder] = await SalesOrder.create(
        [
          {
            _id: salesOrderId,
            market_id: user.marketId,
            shop_id: data.shop_id,
            items: formattedItems,
            customer_name: data.customer_name,
            discount: data.discount ?? 0,
            tax_rate: data.tax_rate ?? 0,
            payment_method: data.payment_method || "none",
            payment_status: data.payment_status || "paid",
            amount_paid: data.amount_paid ?? 0,
            notes: data.notes,
            status: "completed",
            created_by: user.userId,
          },
        ],
        { session }
      );

      await session.commitTransaction();

      return res
        .status(201)
        .json(new ApiResponse(201, "Sales Order created successfully", salesOrder));
    } catch (error: any) {
      await session.abortTransaction();
      lastError = error;

      if (isTransientTxError(error) && attempt < maxAttempts) {
        continue;
      }
      throw error instanceof ApiError ? error : new ApiError(500, "Failed to create Sales Order");
    } finally {
      session.endSession();
    }
  }

  throw lastError instanceof ApiError
    ? lastError
    : new ApiError(500, "Failed to create Sales Order");
});

// ─── 2. List Sales Orders ─────────────────────────────────────────────────────
export const listSalesOrders = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const page = Math.max(parseInt(req.query.page as string) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit as string) || 10, 50);
  const skip = (page - 1) * limit;
  const status = req.query.status as string | undefined;
  const shopId = req.query.shopId as string | undefined;
  const startDate = req.query.startDate as string | undefined;
  const endDate = req.query.endDate as string | undefined;

  const filter: any = { market_id: user.marketId };
  if (status) filter.status = status;

  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) filter.createdAt.$lte = new Date(endDate);
  }

  if (!hasOwnerBypass(user) && user.builtInRole !== "admin") {
    if (shopId && !user.assignedShopsId.includes(shopId)) {
      throw new ApiError(403, "Access denied for this shop.");
    }
    filter.shop_id = shopId ? shopId : { $in: user.assignedShopsId };
  } else if (shopId) {
    filter.shop_id = shopId;
  }

  const [salesOrders, total] = await Promise.all([
    SalesOrder.find(filter)
      .populate("shop_id", "name")
      .populate("created_by", "name email")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    SalesOrder.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limit);

  return res.status(200).json(
    new ApiResponse(200, "Sales Orders fetched successfully", {
      salesOrders,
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

// ─── 3. Get Single Sales Order ────────────────────────────────────────────────
export const getSalesOrderById = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { id } = req.params;

  const salesOrder = await SalesOrder.findOne({
    _id: id,
    market_id: user.marketId,
  })
    .populate("shop_id", "name address contact_number")
    .populate("items.product_id", "name sku")
    .populate("created_by", "name email");

  if (!salesOrder) {
    throw new ApiError(404, "Sales Order not found");
  }

  const soShopId = ((salesOrder.shop_id as any)?._id ?? salesOrder.shop_id).toString();
  if (!hasOwnerBypass(user) && user.builtInRole !== "admin" && !user.assignedShopsId.includes(soShopId)) {
    throw new ApiError(403, "Access denied. You are not assigned to this shop.");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, "Sales Order fetched successfully", salesOrder));
});

// ─── 4. Cancel Sales Order (Restore Remaining Unreturned Stock) ───────────────
export const cancelSalesOrder = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { id } = req.params;

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const salesOrder = await SalesOrder.findOne({
      _id: id,
      market_id: user.marketId,
    }).session(session);

    if (!salesOrder) {
      throw new ApiError(404, "Sales Order not found");
    }

    if (!hasOwnerBypass(user) && user.builtInRole !== "admin" && !user.assignedShopsId.includes(salesOrder.shop_id.toString())) {
      throw new ApiError(
        403,
        "Access denied. You cannot cancel sales orders for a shop you are not assigned to."
      );
    }

    if (salesOrder.status !== "completed") {
      throw new ApiError(
        400,
        `Cannot cancel SO. Current status is '${salesOrder.status}'. Only completed SOs can be cancelled.`
      );
    }

    for (const item of salesOrder.items) {
      const remainingQty = item.quantity - (item.returned_quantity ?? 0);
      if (remainingQty < 0) {
        throw new ApiError(
          500,
          `Data inconsistency for product ${item.product_id}: returned_quantity exceeds sold quantity.`
        );
      }
      if (remainingQty === 0) {
        continue;
      }

      item.returned_quantity = item.quantity;

      await applyStockMutation({
        marketId: salesOrder.market_id,
        shopId: salesOrder.shop_id,
        productId: item.product_id,
        delta: remainingQty,
        changeType: "sales_return",
        userId: user.userId,
        reason: `Cancelled SO ${salesOrder.sale_number}`,
        referenceType: "sales_order",
        referenceId: salesOrder._id as Types.ObjectId,
        session,
      });
    }

    salesOrder.status = "cancelled";
    await salesOrder.save({ session });

    await session.commitTransaction();

    return res
      .status(200)
      .json(new ApiResponse(200, "Sales Order cancelled and inventory restored", salesOrder));
  } catch (error) {
    await session.abortTransaction();
    throw error instanceof ApiError ? error : new ApiError(500, "Failed to cancel Sales Order");
  } finally {
    session.endSession();
  }
});

// ─── 5. Get Sales Summary (includes net-of-returns metrics) ───────────────────
export const getSalesSummary = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const shopId = req.query.shopId as string | undefined;
  const startDate = req.query.startDate as string | undefined;
  const endDate = req.query.endDate as string | undefined;

  const matchFilter: any = {
    market_id: new Types.ObjectId(user.marketId),
    status: "completed",
  };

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
      : { $in: user.assignedShopsId.map((id: string) => new Types.ObjectId(id)) };
  } else if (shopId) {
    matchFilter.shop_id = new Types.ObjectId(shopId);
  }

  const result = await SalesOrder.aggregate([
    { $match: matchFilter },
    { $unwind: "$items" },
    {
      $group: {
        _id: null,
        totalOrders: { $addToSet: "$_id" },
        totalRevenue: { $sum: "$items.total" },
        totalItemsSold: { $sum: "$items.quantity" },
        netItemsSold: {
          $sum: {
            $max: [
              0,
              { $subtract: ["$items.quantity", { $ifNull: ["$items.returned_quantity", 0] }] },
            ],
          },
        },
        netRevenue: {
          $sum: {
            $multiply: [
              {
                $max: [
                  0,
                  { $subtract: ["$items.quantity", { $ifNull: ["$items.returned_quantity", 0] }] },
                ],
              },
              "$items.selling_price",
            ],
          },
        },
      },
    },
    {
      $project: {
        _id: 0,
        totalOrders: { $size: "$totalOrders" },
        totalRevenue: 1,
        totalItemsSold: 1,
        netItemsSold: 1,
        netRevenue: 1,
      },
    },
  ]);

  const summary = result[0] || {
    totalOrders: 0,
    totalRevenue: 0,
    totalItemsSold: 0,
    netItemsSold: 0,
    netRevenue: 0,
  };

  return res
    .status(200)
    .json(new ApiResponse(200, "Sales summary fetched successfully", summary));
});

// ─── 6. Return Sale Items (Partial or Full) ───────────────────────────────────
export const returnSaleItems = asyncHandler(async (req: Request, res: Response) => {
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
    const salesOrder = await SalesOrder.findOne({
      _id: id,
      market_id: user.marketId,
    }).session(session);

    if (!salesOrder) throw new ApiError(404, "Sales Order not found");

    if (!hasOwnerBypass(user) && user.builtInRole !== "admin" && !user.assignedShopsId.includes(salesOrder.shop_id.toString())) {
      throw new ApiError(403, "Access denied. You are not assigned to this shop.");
    }

    if (salesOrder.status !== "completed") {
      throw new ApiError(
        400,
        `Cannot return items. SO status is '${salesOrder.status}'. Only completed sales orders support returns.`
      );
    }

    for (const returnItem of items) {
      if (!returnItem.product_id || typeof returnItem.quantity !== "number" || returnItem.quantity < 1) {
        throw new ApiError(
          400,
          "Each return item must have a valid product_id and a positive quantity"
        );
      }

      const soItem = salesOrder.items.find(
        (i) => i.product_id.toString() === returnItem.product_id.toString()
      );
      if (!soItem) {
        throw new ApiError(
          400,
          `Product ${returnItem.product_id} is not part of this Sales Order`
        );
      }

      const alreadyReturned = soItem.returned_quantity ?? 0;
      const remainingReturnable = soItem.quantity - alreadyReturned;
      if (returnItem.quantity > remainingReturnable) {
        throw new ApiError(
          400,
          `Cannot return ${returnItem.quantity} units of product ${returnItem.product_id}. Already returned ${alreadyReturned} of ${soItem.quantity}. Maximum returnable: ${remainingReturnable}.`
        );
      }

      soItem.returned_quantity = alreadyReturned + returnItem.quantity;

      await applyStockMutation({
        marketId: salesOrder.market_id,
        shopId: salesOrder.shop_id,
        productId: soItem.product_id,
        delta: returnItem.quantity,
        changeType: "sales_return",
        userId: user.userId,
        reason: `Sales return from SO ${salesOrder.sale_number}`,
        referenceType: "sales_order",
        referenceId: salesOrder._id as Types.ObjectId,
        session,
      });
    }

    await salesOrder.save({ session });
    await session.commitTransaction();

    return res.status(200).json(
      new ApiResponse(200, "Sales return processed. Inventory restored.", {
        sales_order_id: salesOrder._id,
        sale_number: salesOrder.sale_number,
        returned_items: items,
      })
    );
  } catch (error) {
    await session.abortTransaction();
    throw error instanceof ApiError ? error : new ApiError(500, "Failed to process sales return");
  } finally {
    session.endSession();
  }
});

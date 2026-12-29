import { Request, Response } from "express";
import mongoose from "mongoose";
import { Inventory } from "../models/Inventory.model";
import { Shop } from "../models/Shop.model";
import { Product } from "../models/Product.model";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import asyncHandler from "../utils/asyncHandler";
import { updateInventoryValidator } from "../validators/inventory.validator";
import { UpdateInventoryDto } from "../dtos/inventory.dto";
import { applyStockMutation } from "../services/stock.service";

export const listInventoryByShop = asyncHandler(
  async (req: Request, res: Response) => {
    const user = req.user;
    if (!user) throw new ApiError(401, "Unauthorized");

    const { shopId } = req.params;
    const search = (req.query.search as string | undefined)?.trim().toLowerCase();
    const category = (req.query.category as string | undefined)?.trim().toLowerCase();
    const statusFilter = (req.query.status as string | undefined)?.trim().toUpperCase();

    const shop = await Shop.findOne({
      _id: shopId,
      market_id: user.marketId,
      isActive: true,
    });
    if (!shop) throw new ApiError(404, "Shop not found");

    const ownerAccess = user.isSuperAdmin && user.permissions?.includes("*");
    if (
      !ownerAccess &&
      user.builtInRole !== "admin" &&
      !user.assignedShopsId.includes(shopId.toString())
    ) {
      throw new ApiError(403, "Access denied for this shop");
    }

    const inventory = await Inventory.find({
      shop_id: shopId,
      market_id: user.marketId,
    }).populate("product_id");

    const items = inventory
      .filter((inv) => inv.product_id && inv.product_id.isActive !== false)
      .map((inv) => {
        let status = "IN_STOCK";
        if (inv.quantity === 0) {
          status = "OUT_OF_STOCK";
        } else if (inv.min_stock !== undefined && inv.quantity <= inv.min_stock) {
          status = "LOW_STOCK";
        }

        return {
          productId: inv.product_id._id,
          name: inv.product_id.name,
          sku: inv.product_id.sku,
          category: inv.product_id.category,
          attributes: inv.product_id.attributes,
          selling_price: inv.product_id.selling_price,
          quantity: inv.quantity,
          min_stock: inv.min_stock,
          stock_status: status,
        };
      })
      .filter((item) => {
        if (
          search &&
          !item.name.toLowerCase().includes(search) &&
          !item.sku.toLowerCase().includes(search)
        ) {
          return false;
        }
        if (category && (item.category || "").toLowerCase() !== category) {
          return false;
        }
        if (statusFilter && statusFilter !== "ALL" && item.stock_status !== statusFilter) {
          return false;
        }
        return true;
      });

    return res.status(200).json(
      new ApiResponse(200, "Inventory fetched successfully", items)
    );
  }
);

/**
 * Increase Inventory (Stock In) — transactional + atomic StockLedger write
 */
export const increaseInventory = asyncHandler(
  async (req: Request, res: Response) => {
    const user = req.user;
    if (!user) throw new ApiError(401, "Unauthorized");

    const result = updateInventoryValidator.safeParse(req.body);
    if (!result.success) {
      throw new ApiError(
        400,
        "Validation failed: " + result.error.issues.map((i) => i.message).join(", ")
      );
    }

    const { shopId, productId, quantity, reason }: UpdateInventoryDto = result.data;

    const ownerAccess = user.isSuperAdmin && user.permissions?.includes("*");
    if (!ownerAccess && user.builtInRole !== "admin" && !user.assignedShopsId.includes(shopId.toString())) {
      throw new ApiError(403, "Access denied. You are not assigned to this shop.");
    }

    const [shop, product] = await Promise.all([
      Shop.findOne({ _id: shopId, market_id: user.marketId, isActive: true }),
      Product.findOne({ _id: productId, market_id: user.marketId, isActive: true }),
    ]);
    if (!shop) throw new ApiError(404, "Shop not found in this market");
    if (!product) throw new ApiError(404, "Product not found in this market");

    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const { inventory } = await applyStockMutation({
        marketId: user.marketId,
        shopId,
        productId,
        delta: quantity,
        changeType: "stock_adjustment",
        userId: user.userId,
        reason,
        referenceType: "manual_adjustment",
        session,
      });

      await session.commitTransaction();
      return res
        .status(200)
        .json(new ApiResponse(200, "Inventory increased successfully", inventory));
    } catch (error) {
      await session.abortTransaction();
      throw error instanceof ApiError ? error : new ApiError(500, "Failed to increase inventory");
    } finally {
      session.endSession();
    }
  }
);

/**
 * Decrease Inventory (Stock Out) — transactional + atomic non-negative guard
 */
export const decreaseInventory = asyncHandler(
  async (req: Request, res: Response) => {
    const user = req.user;
    if (!user) throw new ApiError(401, "Unauthorized");

    const result = updateInventoryValidator.safeParse(req.body);
    if (!result.success) {
      throw new ApiError(
        400,
        "Validation failed: " + result.error.issues.map((i) => i.message).join(", ")
      );
    }

    const { shopId, productId, quantity, reason }: UpdateInventoryDto = result.data;

    const ownerAccess = user.isSuperAdmin && user.permissions?.includes("*");
    if (!ownerAccess && user.builtInRole !== "admin" && !user.assignedShopsId.includes(shopId.toString())) {
      throw new ApiError(403, "Access denied. You are not assigned to this shop.");
    }

    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const { inventory } = await applyStockMutation({
        marketId: user.marketId,
        shopId,
        productId,
        delta: -quantity,
        changeType: "stock_adjustment",
        userId: user.userId,
        reason,
        referenceType: "manual_adjustment",
        session,
        insufficientStockMessage: "Insufficient stock or product not found in shop",
      });

      await session.commitTransaction();
      return res
        .status(200)
        .json(new ApiResponse(200, "Inventory decreased successfully", inventory));
    } catch (error) {
      await session.abortTransaction();
      throw error instanceof ApiError ? error : new ApiError(500, "Failed to decrease inventory");
    } finally {
      session.endSession();
    }
  }
);

/**
 * Low Stock Alerts — quantity <= min_stock
 */
export const listLowStockInventory = asyncHandler(
  async (req: Request, res: Response) => {
    const user = req.user;
    if (!user) throw new ApiError(401, "Unauthorized");

    const filter: any = {
      market_id: user.marketId,
      min_stock: { $exists: true, $ne: null },
      $expr: { $lte: ["$quantity", "$min_stock"] },
    };

    const ownerAccess = user.isSuperAdmin && user.permissions?.includes("*");
    if (!ownerAccess && user.builtInRole !== "admin") {
      filter.shop_id = { $in: user.assignedShopsId };
    }

    const lowStockItems = await Inventory.find(filter).populate("product_id shop_id");

    const items = lowStockItems
      .filter((inv) => inv.product_id && inv.product_id.isActive !== false && inv.shop_id)
      .map((inv) => ({
        inventoryId: inv._id,
        shop: {
          id: inv.shop_id._id,
          name: inv.shop_id.name,
        },
        product: {
          id: inv.product_id._id,
          name: inv.product_id.name,
          sku: inv.product_id.sku,
        },
        quantity: inv.quantity,
        minStock: inv.min_stock,
      }));

    return res
      .status(200)
      .json(new ApiResponse(200, "Low stock inventory fetched successfully", items));
  }
);

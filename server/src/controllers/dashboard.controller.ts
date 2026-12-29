import { Request, Response } from "express";
import { Types } from "mongoose";
import { asyncHandler } from "../utils/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import { Product } from "../models/Product.model";
import { Shop } from "../models/Shop.model";
import { Inventory } from "../models/Inventory.model";
import { SalesOrder } from "../models/SalesOrder.model";
import { StockLedger } from "../models/StockLedger.model";

export const getDashboardStats = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const marketId = new Types.ObjectId(user.marketId);
  const shopId = req.query.shopId as string | undefined;

  const ownerAccess = user.isSuperAdmin && user.permissions?.includes("*");
  let scopeLabel = "All Shops";
  let shopObjectId: Types.ObjectId | undefined;
  let inventoryShopFilter: Record<string, any> = {};

  if (shopId) {
    if (!ownerAccess && user.builtInRole !== "admin" && !user.assignedShopsId.includes(shopId)) {
      throw new ApiError(403, "Access denied for this shop");
    }
    const shop = await Shop.findOne({ _id: shopId, market_id: marketId, isActive: true }).select("name");
    if (!shop) throw new ApiError(404, "Shop not found");
    shopObjectId = shop._id;
    scopeLabel = shop.name;
    inventoryShopFilter = { shop_id: shopObjectId };
  } else if (!ownerAccess && user.builtInRole !== "admin") {
    const allowedIds = user.assignedShopsId.map((id) => new Types.ObjectId(id));
    inventoryShopFilter = { shop_id: { $in: allowedIds } };
    scopeLabel = "Assigned Shops";
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const [
    totalProducts,
    totalShops,
    stockUnitsAgg,
    lowStockItems,
    todaySalesAgg,
    recentActivity,
  ] = await Promise.all([
    Product.countDocuments({ market_id: marketId, isActive: true }),
    Shop.countDocuments({ market_id: marketId, isActive: true }),
    Inventory.aggregate([
      { $match: { market_id: marketId, ...inventoryShopFilter } },
      { $group: { _id: null, totalUnits: { $sum: "$quantity" } } },
    ]),
    Inventory.countDocuments({
      market_id: marketId,
      ...inventoryShopFilter,
      $expr: {
        $and: [
          { $gt: ["$min_stock", 0] },
          { $lte: ["$quantity", "$min_stock"] },
        ],
      },
    }),
    SalesOrder.aggregate([
      {
        $match: {
          market_id: marketId,
          ...inventoryShopFilter,
          status: "completed",
          createdAt: { $gte: todayStart, $lte: todayEnd },
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$total_amount" },
          orderCount: { $sum: 1 },
        },
      },
    ]),
    StockLedger.find({ market_id: marketId, ...inventoryShopFilter })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate("product_id", "name sku")
      .populate("shop_id", "name")
      .populate("user_id", "name email")
      .select("change_type quantity_changed previous_stock new_stock reason reference_type reference_id createdAt"),
  ]);

  const todaySales = todaySalesAgg[0] || { totalRevenue: 0, orderCount: 0 };
  const totalStockUnits = stockUnitsAgg[0]?.totalUnits || 0;

  return res.status(200).json(
    new ApiResponse(200, "Dashboard stats fetched successfully", {
      date: todayStart.toISOString(),
      scope: scopeLabel,
      totalStockUnits,
      totalProducts,
      totalShops,
      lowStockCount: lowStockItems,
      todaySales: {
        revenue: todaySales.totalRevenue,
        orders: todaySales.orderCount,
      },
      recentActivity,
    })
  );
});

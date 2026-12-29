import { ClientSession, Types } from "mongoose";
import { Inventory } from "../models/Inventory.model";
import { ChangeType, ReferenceType, StockLedger } from "../models/StockLedger.model";
import { ApiError } from "../utils/ApiError";

export interface StockMutationParams {
  marketId: string | Types.ObjectId;
  shopId: string | Types.ObjectId;
  productId: string | Types.ObjectId;
  delta: number; // positive for stock-in, negative for stock-out
  changeType: ChangeType;
  userId: string | Types.ObjectId;
  reason?: string;
  referenceType?: ReferenceType;
  referenceId?: Types.ObjectId;
  fromShopId?: string | Types.ObjectId;
  toShopId?: string | Types.ObjectId;
  minStock?: number;
  session: ClientSession;
  insufficientStockMessage?: string;
}

/**
 * Atomically updates Inventory balance inside an active MongoDB transaction
 * and appends a matching immutable StockLedger entry.
 * For negative deltas, uses a conditional `{ quantity: { $gte: absDelta } }` filter
 * so concurrent requests can never push stock below zero or oversell.
 */
export async function applyStockMutation(params: StockMutationParams) {
  const {
    marketId,
    shopId,
    productId,
    delta,
    changeType,
    userId,
    reason,
    referenceType,
    referenceId,
    fromShopId,
    toShopId,
    minStock,
    session,
    insufficientStockMessage,
  } = params;

  const filter = {
    market_id: marketId,
    shop_id: shopId,
    product_id: productId,
  };

  let previousStock = 0;
  let updatedInventory;

  if (delta < 0) {
    const absQty = Math.abs(delta);
    updatedInventory = await Inventory.findOneAndUpdate(
      { ...filter, quantity: { $gte: absQty } },
      { $inc: { quantity: delta } },
      { new: true, session }
    );

    if (!updatedInventory) {
      const existing = await Inventory.findOne(filter).session(session);
      const available = existing ? existing.quantity : 0;
      throw new ApiError(
        400,
        insufficientStockMessage ||
          `Insufficient stock. Available: ${available}, Requested: ${absQty}`
      );
    }

    previousStock = updatedInventory.quantity - delta;
  } else {
    const existing = await Inventory.findOne(filter).session(session);
    previousStock = existing ? existing.quantity : 0;

    const updateDoc: any = {
      $inc: { quantity: delta },
      $setOnInsert: {
        market_id: marketId,
        shop_id: shopId,
        product_id: productId,
      },
    };
    if (minStock !== undefined) {
      updateDoc.$set = { min_stock: minStock };
    }

    updatedInventory = await Inventory.findOneAndUpdate(filter, updateDoc, {
      new: true,
      upsert: true,
      session,
    });
  }

  await StockLedger.create(
    [
      {
        market_id: marketId,
        shop_id: shopId,
        product_id: productId,
        quantity_changed: delta,
        change_type: changeType,
        previous_stock: previousStock,
        new_stock: updatedInventory.quantity,
        reason,
        user_id: userId,
        reference_type: referenceType,
        reference_id: referenceId,
        from_shop_id: fromShopId,
        to_shop_id: toShopId,
      },
    ],
    { session }
  );

  return { inventory: updatedInventory, previousStock };
}

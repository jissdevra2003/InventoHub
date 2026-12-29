import { Product } from "../models/Product.model";
import {Request,Response} from "express"
import {asyncHandler} from "../utils/asyncHandler"
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import { productCreateValidator } from "../validators/product.validator";
import { createProductDto } from "../dtos/product.dto";
import { Shop } from "../models/Shop.model";
import { Inventory } from "../models/Inventory.model";
import { StockLedger } from "../models/StockLedger.model";
import { assignProductToShopValidator } from "../validators/assignProductToShop.validator";
import mongoose from "mongoose";



export const createProduct=asyncHandler(async (req:Request,res:Response)=>{


    //req.user added in auth middleware 
    const user=req.user;

    if(!user) throw new ApiError(401,"Unauthorized");

    const result=productCreateValidator.safeParse(req.body)

    if(!result.success)
    {
        const errors=result.error.issues.map(err=>({
            field:err.path.join("."),
            message:err.message

        }));

        throw new ApiError(400,`Validation error :${errors.map(e=>`${e.field}:${e.message}`).join(", ")}`);                                 
    }

    const data:createProductDto=result.data;


    const existingProduct=await Product.findOne({sku:data.sku.trim(),

        market_id:user.marketId
    });

    if(existingProduct)
    {
        throw new ApiError(
        409,
        "Product with this SKU already exists in this market"
      );
    }


    //create product and save in the database
    const product=await Product.create({
    market_id:user.marketId,
    ...data

    });

    const responseData={
        id:product._id,
        name:product.name,
        sku:product.sku,
        description:product.description,
        category:product.category,
        category_id:product.category_id,
        unit:product.unit,
        barcode:product.barcode,
        cost_price:product.cost_price,
        selling_price:product.selling_price,
        stock_quantity:product.stock_quantity,
        attributes:product.attributes,
        createdAt:product.createdAt

    }

    return res
    .status(201)
    .json(
        new ApiResponse(201,
            "Product created successfully",
            responseData

        )
    )
})


export const listProducts=asyncHandler(async(req:Request,res:Response)=>{


    const user=req.user;
    if(!user)
    {
        throw new ApiError(401,"Unauthorized");
    }

    const skip=Math.max(Number(req.query.skip) || 0,0);
    const limit=Math.min(Number(req.query.limit) || 10,100);
    const search = (req.query.search as string | undefined)?.trim();
    const category = (req.query.category as string | undefined)?.trim();

    const filter: any = {
        market_id:user.marketId,
        isActive:true
    };
    if (search) {
        filter.$or = [
            { name: { $regex: search, $options: "i" } },
            { sku: { $regex: search, $options: "i" } },
        ];
    }
    if (category) {
        filter.category = { $regex: `^${category}$`, $options: "i" };
    }

    const [products, total] = await Promise.all([
        Product.find(filter)
            .select("name sku description category category_id unit barcode cost_price selling_price stock_quantity attributes createdAt")
            .sort({createdAt:-1})
            .skip(skip)
            .limit(limit),
        Product.countDocuments(filter),
    ]);

    return res
    .status(200)
    .json(
        new ApiResponse(200,"Products retrieved successfully",
            {
                items:products,
                total,
                hasMore:skip + products.length < total
            }
        )
    )
})


export const assignProductToShop = asyncHandler(
  async (req: Request, res: Response) => {

    const user = req.user;
    if (!user) {
      throw new ApiError(401, "Unauthorized");
    }

    const { productId } = req.params;

    const result = assignProductToShopValidator.safeParse(req.body);
    if (!result.success) {
      const errors = result.error.issues.map(
        e => `${e.path.join(".")}: ${e.message}`
      );
      throw new ApiError(400, `Validation error: ${errors.join(", ")}`);
    }

    const { shopId, quantity, min_stock } = result.data;

    // 1. Validate product (market isolation)
    const product = await Product.findOne({
      _id: productId,
      market_id: user.marketId,
    });

    if (!product) {
      throw new ApiError(404, "Product not found in this market");
    }

    // 2. Validate shop (market isolation)
    const shop = await Shop.findOne({
      _id: shopId,
      market_id: user.marketId,
      isActive: true,
    });

    if (!shop) {
      throw new ApiError(404, "Shop not found in this market");
    }

    // 3. Manager and Staff restriction: must be assigned to the shop
    const ownerAccess = user.isSuperAdmin && user.permissions?.includes("*");
    if (!ownerAccess && user.builtInRole !== "admin" && !user.assignedShopsId.includes(shopId.toString())) {
      throw new ApiError(
        403,
        "Access denied. You can only assign products to shops you are assigned to."
      );
    }

    // 4. Create/update inventory and record opening stock or adjustment delta in StockLedger atomically
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const existingInventory = await Inventory.findOne({
        market_id: user.marketId,
        shop_id: shopId,
        product_id: productId,
      }).session(session);

      const previousStock = existingInventory ? existingInventory.quantity : 0;
      let inventory;

      if (!existingInventory) {
        [inventory] = await Inventory.create(
          [
            {
              market_id: user.marketId,
              shop_id: shopId,
              product_id: productId,
              quantity,
              ...(min_stock !== undefined && { min_stock }),
            },
          ],
          { session }
        );
      } else {
        existingInventory.quantity = quantity;
        if (min_stock !== undefined) existingInventory.min_stock = min_stock;
        inventory = await existingInventory.save({ session });
      }

      const delta = quantity - previousStock;
      if (delta !== 0) {
        await StockLedger.create(
          [
            {
              market_id: user.marketId,
              shop_id: shopId,
              product_id: productId,
              quantity_changed: delta,
              change_type: existingInventory ? "stock_adjustment" : "initial_stock_entry",
              previous_stock: previousStock,
              new_stock: quantity,
              reason: existingInventory
                ? "Updated stock via shop assignment"
                : "Opening stock assigned to shop",
              user_id: user.userId,
              reference_type: existingInventory ? "manual_adjustment" : "opening_stock",
              reference_id: inventory._id,
            },
          ],
          { session }
        );
      }

      await session.commitTransaction();

      return res.status(200).json(
        new ApiResponse(200, "Product assigned to shop successfully", {
          inventoryId: inventory._id,
          productId,
          shopId,
          quantity: inventory.quantity,
          min_stock: inventory.min_stock,
        })
      );
    } catch (error) {
      await session.abortTransaction();
      throw error instanceof ApiError ? error : new ApiError(500, "Failed to assign product to shop");
    } finally {
      session.endSession();
    }
  }
);


export const getProductById = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    throw new ApiError(401, "Unauthorized");
  }

  const { productId } = req.params;

  const product = await Product.findOne({
    _id: productId,
    market_id: user.marketId,
    isActive: true,
  }).select(
    "name sku description category category_id unit barcode cost_price selling_price stock_quantity attributes createdAt updatedAt"
  );

  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  return res.status(200).json(
    new ApiResponse(200, "Product retrieved successfully", product)
  );
});


export const updateProduct = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    throw new ApiError(401, "Unauthorized");
  }

  const { productId } = req.params;

  // Validate update payload
  const result = productCreateValidator.partial().safeParse(req.body);
  if (!result.success) {
    const errors = result.error.issues.map(
      e => `${e.path.join(".")}: ${e.message}`
    );
    throw new ApiError(400, `Validation error: ${errors.join(", ")}`);
  }

  //updated product data
  const updateData = result.data;

  if (Object.keys(updateData).length === 0) {
    throw new ApiError(400, "No fields provided for update");
  }

  const product = await Product.findOne({
    _id: productId,
    market_id: user.marketId,
    isActive: true,
  });

  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  // Explicit updates (clear & safe)
  if (updateData.name !== undefined) product.name = updateData.name;
  if (updateData.description !== undefined) product.description = updateData.description;
  if (updateData.category !== undefined) product.category = updateData.category;
  if (updateData.category_id !== undefined) product.category_id = updateData.category_id as any;
  if (updateData.unit !== undefined) product.unit = updateData.unit;
  if (updateData.barcode !== undefined) product.barcode = updateData.barcode;
  if (updateData.cost_price !== undefined) product.cost_price = updateData.cost_price;
  if (updateData.selling_price !== undefined)
    product.selling_price = updateData.selling_price;
  if (updateData.attributes !== undefined) product.attributes = updateData.attributes;

  await product.save();

  return res.status(200).json(
    new ApiResponse(200, "Product updated successfully", {
      id: product._id,
      name: product.name,
      sku: product.sku,
      category: product.category,
      cost_price: product.cost_price,
      selling_price: product.selling_price,
      attributes: product.attributes,
      updatedAt: product.updatedAt,
    })
  );
});


export const softDeleteProduct = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    throw new ApiError(401, "Unauthorized");
  }

  const { productId } = req.params;

  const product = await Product.findOne({
    _id: productId,
    market_id: user.marketId,
    isActive: true,
  });

  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  product.isActive = false;
  await product.save();

  return res.status(200).json(
    new ApiResponse(200, "Product deleted successfully")
  );
});

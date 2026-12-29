import { Request, Response } from "express";
import { Category } from "../models/Category.model";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import { asyncHandler } from "../utils/asyncHandler";
import {
  createCategoryValidator,
  updateCategoryValidator,
} from "../validators/category.validator";

export const createCategory = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const result = createCategoryValidator.safeParse(req.body);
  if (!result.success) {
    throw new ApiError(
      400,
      `Validation error: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ")}`
    );
  }

  const existing = await Category.findOne({
    market_id: user.marketId,
    name: result.data.name,
  });
  if (existing) {
    throw new ApiError(409, "A category with this name already exists in this market");
  }

  const category = await Category.create({
    market_id: user.marketId,
    name: result.data.name,
    description: result.data.description,
    isActive: true,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, "Category created successfully", category));
});

export const listCategories = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const filter: any = { market_id: user.marketId, isActive: true };
  const search = req.query.search as string | undefined;
  if (search?.trim()) {
    filter.name = { $regex: search.trim(), $options: "i" };
  }

  const categories = await Category.find(filter).sort({ name: 1 });

  return res
    .status(200)
    .json(new ApiResponse(200, "Categories fetched successfully", categories));
});

export const updateCategory = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { categoryId } = req.params;
  const result = updateCategoryValidator.safeParse(req.body);
  if (!result.success) {
    throw new ApiError(
      400,
      `Validation error: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ")}`
    );
  }
  if (Object.keys(result.data).length === 0) {
    throw new ApiError(400, "No fields provided for update");
  }

  const category = await Category.findOne({
    _id: categoryId,
    market_id: user.marketId,
    isActive: true,
  });
  if (!category) throw new ApiError(404, "Category not found");

  if (result.data.name && result.data.name !== category.name) {
    const dup = await Category.findOne({
      market_id: user.marketId,
      name: result.data.name,
      _id: { $ne: categoryId },
    });
    if (dup) {
      throw new ApiError(409, "A category with this name already exists in this market");
    }
    category.name = result.data.name;
  }
  if (result.data.description !== undefined) {
    category.description = result.data.description;
  }

  await category.save();

  return res
    .status(200)
    .json(new ApiResponse(200, "Category updated successfully", category));
});

export const deleteCategory = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { categoryId } = req.params;
  const category = await Category.findOne({
    _id: categoryId,
    market_id: user.marketId,
    isActive: true,
  });
  if (!category) throw new ApiError(404, "Category not found");

  category.isActive = false;
  await category.save();

  return res
    .status(200)
    .json(new ApiResponse(200, "Category deleted successfully"));
});

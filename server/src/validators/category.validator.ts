import { z } from "zod";

export const createCategoryValidator = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Category name must be at least 2 characters")
    .max(60, "Category name cannot exceed 60 characters"),
  description: z.string().trim().max(300).optional(),
});

export const updateCategoryValidator = createCategoryValidator.partial();

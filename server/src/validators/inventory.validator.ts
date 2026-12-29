import { z } from "zod";

export const updateInventoryValidator = z.object({
    shopId: z.string().min(1, "shopId is required"),
    productId: z.string().min(1, "productId is required"),
    quantity: z.number().int().positive("quantity must be a positive integer"),
    reason: z.string().trim().min(2, "reason is required (at least 2 characters)").max(300),
});

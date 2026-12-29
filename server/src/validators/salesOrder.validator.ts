import { z } from "zod";

export const saleOrderItemValidator = z.object({
    product_id: z.string().min(1, "Product ID is required"),
    product_name: z.string().optional(),
    sku: z.string().optional(),
    quantity: z.number().int().positive("Quantity must be a positive integer"),
    selling_price: z.number().nonnegative("Selling price cannot be negative"),
});

export const createSalesOrderValidator = z.object({
    shop_id: z.string().min(1, "Shop ID is required"),
    items: z.array(saleOrderItemValidator).nonempty("At least one item is required"),
    customer_name: z.string().optional(),
    discount: z.number().min(0, "Discount cannot be negative").optional(),
    tax_rate: z.number().min(0, "Tax rate cannot be negative").max(100, "Tax rate cannot exceed 100%").optional(),
    payment_method: z.enum(["cash", "card", "upi", "mixed", "none"]).optional(),
    payment_status: z.enum(["paid", "partial", "unpaid"]).optional(),
    amount_paid: z.number().min(0, "Amount paid cannot be negative").optional(),
    notes: z.string().optional(),
});

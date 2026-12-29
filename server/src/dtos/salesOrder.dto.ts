export interface ISaleOrderItemDto {
    product_id: string;
    product_name?: string;
    sku?: string;
    quantity: number;
    selling_price: number;
}

export interface CreateSalesOrderDto {
    shop_id: string;
    items: ISaleOrderItemDto[];
    customer_name?: string;
    discount?: number;
    tax_rate?: number;
    payment_method?: "cash" | "card" | "upi" | "mixed" | "none";
    payment_status?: "paid" | "partial" | "unpaid";
    amount_paid?: number;
    notes?: string;
}

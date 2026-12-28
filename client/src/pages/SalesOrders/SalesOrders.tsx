import "./SalesOrders.css";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShoppingCart, Plus, X, CheckCircle, AlertCircle, TrendingUp, IndianRupee, Package, XCircle, RotateCcw, Minus } from "lucide-react";
import api from "../../lib/api";
import useAuthStore from "../../stores/authStore";

type SOStatus = "completed" | "cancelled" | "returned";
interface SOItem { product_id: string; product_name: string; sku?: string; quantity: number; selling_price: number; line_total?: number; }
interface SalesOrder { _id: string; sale_number: string; shop_id?: { _id: string; name: string } | string; items: SOItem[]; subtotal: number; tax_amount?: number; total_amount: number; customer_name?: string; status: SOStatus; createdAt: string; }
interface CartItem { product_id: string; product_name: string; sku: string; quantity: number; selling_price: number; }
interface InventoryItem { productId: string; name: string; sku: string; selling_price: number; quantity: number; }
interface Shop    { _id: string; name: string; }
interface Toast   { type: "success" | "error"; message: string; }

function soStatusBadge(s: SOStatus) { return <span className={`status-badge-so ${s}`}>{s.charAt(0).toUpperCase() + s.slice(1)}</span>; }
function shopName(s: SalesOrder["shop_id"]) { if (!s) return "—"; return typeof s === "string" ? s : s.name; }

function ToastNotif({ toast, onClose }: { toast: Toast; onClose: () => void }) {
    useEffect(() => { const t = setTimeout(onClose, 3500); return () => clearTimeout(t); }, [onClose]);
    return <div className={`toast ${toast.type}`}>{toast.type === "success" ? <CheckCircle size={16} /> : <AlertCircle size={16} />}{toast.message}</div>;
}

function POSModal({ shops, onClose, onSuccess }: { shops: Shop[]; onClose: () => void; onSuccess: (msg: string) => void }) {
    const [shopId, setShopId] = useState(shops[0]?._id ?? "");
    const [inventory, setInventory] = useState<InventoryItem[]>([]);
    const [cart, setCart] = useState<CartItem[]>([]);
    const [selectedProductId, setSelectedProductId] = useState("");
    const [customerName, setCustomerName] = useState("");
    const [loading, setLoading] = useState(false);
    const [invLoading, setInvLoading] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!shopId) return;
        setInvLoading(true);
        api.get(`/api/inventory/shops/${shopId}/inventory`)
            .then((r: any) => {
                const items: InventoryItem[] = r.data.data || [];
                const inStock = items.filter((i) => i.quantity > 0);
                setInventory(inStock);
                if (inStock.length > 0) setSelectedProductId(inStock[0].productId);
            })
            .catch(() => setInventory([]))
            .finally(() => setInvLoading(false));
    }, [shopId]);

    function addToCart() {
        const prod = inventory.find((p) => p.productId === selectedProductId);
        if (!prod) return;
        setCart((prev) => {
            const existing = prev.find((c) => c.product_id === prod.productId);
            if (existing) return prev.map((c) => c.product_id === prod.productId ? { ...c, quantity: Math.min(c.quantity + 1, prod.quantity) } : c);
            return [...prev, { product_id: prod.productId, product_name: prod.name, sku: prod.sku, quantity: 1, selling_price: prod.selling_price }];
        });
    }
    function updateQty(productId: string, delta: number) { setCart((prev) => prev.map((c) => c.product_id === productId ? { ...c, quantity: Math.max(1, c.quantity + delta) } : c)); }
    function removeFromCart(productId: string) { setCart((prev) => prev.filter((c) => c.product_id !== productId)); }

    const subtotal   = cart.reduce((acc, c) => acc + c.selling_price * c.quantity, 0);
    const tax        = subtotal * 0.18;
    const grandTotal = subtotal + tax;

    async function handleCheckout() {
        if (cart.length === 0) { setError("Add at least one item."); return; }
        setLoading(true); setError("");
        try {
            await api.post("/api/sales-orders", { shop_id: shopId, items: cart.map((c) => ({ product_id: c.product_id, product_name: c.product_name, sku: c.sku, quantity: c.quantity, selling_price: c.selling_price })), customer_name: customerName || undefined, tax_rate: 18 });
            onSuccess("Sale completed! Inventory updated."); onClose();
        } catch (e: any) { setError(e?.response?.data?.message ?? "Checkout failed."); }
        finally { setLoading(false); }
    }

    return (
        <motion.div className="modal-overlay" style={{ alignItems: "flex-start", paddingTop: 24, paddingBottom: 24 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.div className="pos-modal" initial={{ opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
                <div className="pos-modal-header">
                    <div><h3 className="modal-title">New Sale</h3><p className="modal-subtitle">Select products and process checkout</p></div>
                    <button className="close-btn" onClick={onClose}><X size={18} /></button>
                </div>
                <div className="pos-modal-body">
                    <div className="form-row">
                        <div className="form-group" style={{ margin: 0 }}><label className="form-label">Source Shop</label><select className="form-select" value={shopId} onChange={(e) => setShopId(e.target.value)}>{shops.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
                        <div className="form-group" style={{ margin: 0 }}><label className="form-label">Customer Name <span style={{ color: "var(--dash-text-muted)", fontWeight: 400 }}>(optional)</span></label><input className="form-input" placeholder="Walk-in Customer" value={customerName} onChange={(e) => setCustomerName(e.target.value)} /></div>
                    </div>
                    <div>
                        <label className="form-label">Add Product</label>
                        <div className="pos-product-add-row">
                            <select className="form-select" value={selectedProductId} onChange={(e) => setSelectedProductId(e.target.value)} disabled={invLoading || inventory.length === 0}>
                                {invLoading && <option>Loading…</option>}
                                {!invLoading && inventory.length === 0 && <option>No stock available</option>}
                                {inventory.map((p) => <option key={p.productId} value={p.productId}>{p.name} · {p.sku} (stock: {p.quantity}) — ₹{p.selling_price}</option>)}
                            </select>
                            <button className="btn-primary" onClick={addToCart} disabled={!selectedProductId || inventory.length === 0}><Plus size={15} /> Add</button>
                        </div>
                    </div>
                    {cart.length > 0 ? (
                        <div>
                            <table className="pos-cart-table">
                                <thead><tr><th>Product</th><th>Price</th><th>Qty</th><th>Total</th><th></th></tr></thead>
                                <tbody>
                                    {cart.map((item) => (
                                        <tr key={item.product_id}>
                                            <td style={{ color: "var(--dash-text)", fontWeight: 500 }}>{item.product_name}<br /><span style={{ fontSize: "0.725rem", color: "var(--dash-text-muted)" }}>{item.sku}</span></td>
                                            <td>₹{item.selling_price?.toLocaleString("en-IN")}</td>
                                            <td><div className="pos-qty-control"><button className="pos-qty-btn" onClick={() => updateQty(item.product_id, -1)}><Minus size={12} /></button><span style={{ color: "var(--dash-text)", fontWeight: 600, minWidth: 20, textAlign: "center" }}>{item.quantity}</span><button className="pos-qty-btn" onClick={() => updateQty(item.product_id, +1)}><Plus size={12} /></button></div></td>
                                            <td style={{ fontWeight: 600, color: "var(--dash-text)" }}>₹{(item.selling_price * item.quantity).toLocaleString("en-IN")}</td>
                                            <td><button className="remove-item-btn" onClick={() => removeFromCart(item.product_id)}><X size={14} /></button></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            <div className="pos-total-section">
                                <div className="pos-total-row"><span className="pos-total-label">Subtotal</span><span className="pos-total-val">₹{subtotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span></div>
                                <div className="pos-total-row"><span className="pos-total-label">GST (18%)</span><span className="pos-total-val">₹{tax.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span></div>
                                <div className="pos-total-row"><span className="pos-total-label grand">Grand Total</span><span className="pos-total-val grand">₹{grandTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span></div>
                            </div>
                        </div>
                    ) : (
                        <div style={{ padding: "24px", textAlign: "center", color: "var(--dash-text-muted)", fontSize: "0.875rem", border: "1px dashed var(--dash-border)", borderRadius: 10 }}>
                            Cart is empty. Select a product and click Add.
                        </div>
                    )}
                    {error && <p className="form-error">{error}</p>}
                </div>
                <div className="pos-modal-footer">
                    <div className="modal-actions" style={{ marginTop: 0, paddingTop: 0, border: "none" }}>
                        <button className="btn-secondary" onClick={onClose}>Cancel</button>
                        <button className="btn-primary" style={{ background: "linear-gradient(135deg,#10b981,#059669)", flex: 1 }} onClick={handleCheckout} disabled={loading || cart.length === 0}>
                            {loading ? "Processing…" : `Confirm Sale · ₹${grandTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`}
                        </button>
                    </div>
                </div>
            </motion.div>
        </motion.div>
    );
}

function SODetail({ so, onClose, onAction }: { so: SalesOrder; onClose: () => void; onAction: (action: "cancel" | "return", id: string) => void }) {
    return (
        <motion.div className="so-detail-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.div className="so-detail-panel" initial={{ x: 460 }} animate={{ x: 0 }} exit={{ x: 460 }} transition={{ type: "spring", damping: 28, stiffness: 220 }} onClick={(e) => e.stopPropagation()}>
                <div className="so-detail-header">
                    <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}><span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "0.875rem", fontWeight: 700, color: "var(--dash-text)" }}>{so.sale_number}</span>{soStatusBadge(so.status)}</div>
                        <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--dash-text-muted)" }}>{shopName(so.shop_id)}{so.customer_name ? ` · ${so.customer_name}` : ""}</p>
                    </div>
                    <button className="close-btn" onClick={onClose}><X size={18} /></button>
                </div>
                <div className="so-detail-body">
                    <table className="po-items-table">
                        <thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
                        <tbody>{so.items.map((item, i) => (<tr key={i}><td style={{ color: "var(--dash-text)", fontWeight: 500 }}>{item.product_name}</td><td>{item.quantity}</td><td>₹{item.selling_price?.toLocaleString("en-IN")}</td><td style={{ fontWeight: 600 }}>₹{(item.line_total ?? item.selling_price * item.quantity)?.toLocaleString("en-IN")}</td></tr>))}</tbody>
                    </table>
                    <div className="pos-total-section" style={{ marginTop: 12 }}>
                        <div className="pos-total-row"><span className="pos-total-label">Subtotal</span><span className="pos-total-val">₹{so.subtotal?.toLocaleString("en-IN")}</span></div>
                        {so.tax_amount != null && <div className="pos-total-row"><span className="pos-total-label">Tax</span><span className="pos-total-val">₹{so.tax_amount?.toLocaleString("en-IN")}</span></div>}
                        <div className="pos-total-row"><span className="pos-total-label grand">Grand Total</span><span className="pos-total-val grand">₹{so.total_amount?.toLocaleString("en-IN")}</span></div>
                    </div>
                </div>
                {so.status === "completed" && (
                    <div className="so-detail-actions">
                        <button className="btn-danger" onClick={() => onAction("cancel", so._id)}><XCircle size={15} /> Cancel Order</button>
                        <button className="btn-secondary" onClick={() => onAction("return", so._id)}><RotateCcw size={15} /> Return Items</button>
                    </div>
                )}
            </motion.div>
        </motion.div>
    );
}

const SO_TABS: { label: string; value: SOStatus | "all" }[] = [
    { label: "All", value: "all" }, { label: "Completed", value: "completed" },
    { label: "Cancelled", value: "cancelled" }, { label: "Returned", value: "returned" },
];

export default function SalesOrders() {
    const user = useAuthStore((s: any) => s.user);
    const canCreate = user?.isSuperAdmin || user?.builtInRole === "admin" || user?.builtInRole === "manager" || user?.builtInRole === "staff";

    const [orders, setOrders] = useState<SalesOrder[]>([]);
    const [shops, setShops]   = useState<Shop[]>([]);
    const [loading, setLoading] = useState(true);
    const [tab, setTab]       = useState<SOStatus | "all">("all");
    const [posModal, setPosModal]     = useState(false);
    const [detailSO, setDetailSO]     = useState<SalesOrder | null>(null);
    const [toast, setToast]           = useState<Toast | null>(null);
    const [refreshKey, setRefreshKey] = useState(0);

    const showToast = (type: Toast["type"], message: string) => setToast({ type, message });
    const refresh = () => setRefreshKey((k) => k + 1);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        api.get("/api/sales-orders")
            .then((r: any) => { if (!cancelled) { const data = r.data.data?.salesOrders || r.data.data?.orders || r.data.data; setOrders(Array.isArray(data) ? data : []); } })
            .catch(() => { if (!cancelled) setOrders([]); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [refreshKey]);

    useEffect(() => {
        api.get("/api/shops").then((r: any) => setShops(r.data.data || [])).catch(() => {});
    }, []);

    async function handleAction(action: "cancel" | "return", id: string) {
        try {
            if (action === "cancel") await api.patch(`/api/sales-orders/${id}/cancel`);
            else                      await api.post(`/api/sales-orders/${id}/return`, { items: [] });
            showToast("success", action === "cancel" ? "Order cancelled. Inventory restored." : "Return processed.");
            setDetailSO(null); refresh();
        } catch (e: any) { showToast("error", e?.response?.data?.message ?? "Action failed."); }
    }

    const filtered = tab === "all" ? orders : (orders || []).filter((o) => o.status === tab);
    const completedOrders  = (orders || []).filter((o) => o.status === "completed");
    const totalRevenue     = completedOrders.reduce((acc, o) => acc + (o.total_amount ?? 0), 0);

    return (
        <div className="so-container">
            <motion.div className="so-header" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}>
                <h1 className="so-title">Sales Orders</h1>
                {canCreate && shops.length > 0 && <button className="btn-primary" onClick={() => setPosModal(true)}><ShoppingCart size={16} /> New Sale</button>}
            </motion.div>

            <motion.div className="so-summary-row" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
                {[
                    { label: "Total Revenue",    value: `₹${totalRevenue.toLocaleString("en-IN")}`,    icon: IndianRupee, color: "#10b981" },
                    { label: "Total Orders",     value: completedOrders.length,                         icon: ShoppingCart, color: "#6366f1" },
                    { label: "Avg Order Value",  value: completedOrders.length ? `₹${Math.round(totalRevenue / completedOrders.length).toLocaleString("en-IN")}` : "₹0", icon: TrendingUp, color: "#f59e0b" },
                    { label: "Returns",          value: (orders || []).filter((o) => o.status === "returned").length, icon: Package, color: "#f43f5e" },
                ].map(({ label, value, icon: Icon, color }) => (
                    <div key={label} className="so-summary-card">
                        <div className="so-summary-icon" style={{ background: `${color}18` }}><Icon size={18} style={{ color }} /></div>
                        <div><p className="so-summary-label">{label}</p><p className="so-summary-value">{value}</p></div>
                    </div>
                ))}
            </motion.div>

            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.12 }}>
                <div className="so-status-tabs">
                    {SO_TABS.map((t) => (
                        <button key={t.value} className={`so-status-tab ${tab === t.value ? "active" : ""}`} onClick={() => setTab(t.value)}>
                            {t.label} <span style={{ marginLeft: 5, fontSize: "0.7rem", opacity: 0.7 }}>({t.value === "all" ? (orders || []).length : (orders || []).filter((o) => o.status === t.value).length})</span>
                        </button>
                    ))}
                </div>
            </motion.div>

            <motion.div className="so-table-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                {loading ? (
                    <div className="products-skeleton">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton-row" />)}</div>
                ) : filtered.length === 0 ? (
                    <div className="so-empty">
                        <div className="so-empty-icon"><ShoppingCart size={28} /></div>
                        <h3>No sales orders</h3>
                        <p>{tab !== "all" ? `No ${tab} orders.` : "Process your first sale."}</p>
                        {canCreate && tab === "all" && shops.length > 0 && <button className="btn-primary" style={{ marginTop: 12 }} onClick={() => setPosModal(true)}><ShoppingCart size={15} /> New Sale</button>}
                    </div>
                ) : (
                    <div className="so-table-wrapper">
                        <table className="so-table">
                            <thead><tr><th>Sale #</th><th>Shop</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Date</th></tr></thead>
                            <tbody>
                                {filtered.map((o) => (
                                    <motion.tr key={o._id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => setDetailSO(o)}>
                                        <td style={{ fontFamily: "JetBrains Mono, monospace", fontWeight: 600, color: "var(--dash-text)", fontSize: "0.8125rem" }}>{o.sale_number}</td>
                                        <td>{shopName(o.shop_id)}</td>
                                        <td>{o.customer_name || <span style={{ color: "var(--dash-text-muted)" }}>Walk-in</span>}</td>
                                        <td style={{ color: "var(--dash-text)" }}>{o.items?.length ?? 0}</td>
                                        <td style={{ fontWeight: 600, color: "#10b981" }}>₹{o.total_amount?.toLocaleString("en-IN")}</td>
                                        <td>{soStatusBadge(o.status)}</td>
                                        <td style={{ color: "var(--dash-text-muted)", fontSize: "0.8rem" }}>{new Date(o.createdAt).toLocaleDateString("en-IN")}</td>
                                    </motion.tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </motion.div>

            <AnimatePresence>
                {posModal && <POSModal shops={shops} onClose={() => setPosModal(false)} onSuccess={(msg) => { showToast("success", msg); refresh(); }} />}
                {detailSO && <SODetail so={detailSO} onClose={() => setDetailSO(null)} onAction={handleAction} />}
            </AnimatePresence>
            <AnimatePresence>{toast && <ToastNotif toast={toast} onClose={() => setToast(null)} />}</AnimatePresence>
        </div>
    );
}






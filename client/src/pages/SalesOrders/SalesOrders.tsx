import "./SalesOrders.css";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShoppingCart, Plus, X, CheckCircle, AlertCircle, TrendingUp, IndianRupee, Package, XCircle, RotateCcw, Minus } from "lucide-react";
import api from "../../lib/api";
import useAuthStore from "../../stores/authStore";

type SOStatus = "completed" | "cancelled";
interface SOItem {
  product_id: string | { _id: string; name?: string; sku?: string };
  product_name?: string;
  sku?: string;
  quantity: number;
  returned_quantity?: number;
  selling_price: number;
  total?: number;
}
interface SalesOrder {
  _id: string;
  sale_number: string;
  shop_id?: { _id: string; name: string } | string;
  items: SOItem[];
  subtotal: number;
  discount?: number;
  tax_rate?: number;
  tax_amount?: number;
  total_amount: number;
  payment_method?: string;
  payment_status?: string;
  amount_paid?: number;
  customer_name?: string;
  status: SOStatus;
  createdAt: string;
}
interface Summary { totalOrders: number; totalRevenue: number; totalItemsSold: number; netItemsSold: number; netRevenue: number; }
interface CartItem { product_id: string; product_name: string; sku: string; quantity: number; selling_price: number; maxQty: number; }
interface InventoryItem { productId: string; name: string; sku: string; selling_price: number; quantity: number; }
interface Shop { _id: string; name: string; }
interface Toast { type: "success" | "error"; message: string; }

const productIdOf = (p: SOItem["product_id"]) => (typeof p === "string" ? p : p._id);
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
  const [discount, setDiscount] = useState("0");
  const [taxRate, setTaxRate] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "upi" | "mixed" | "none">("cash");
  const [paymentStatus, setPaymentStatus] = useState<"paid" | "partial" | "unpaid">("paid");
  const [amountPaid, setAmountPaid] = useState("");
  const [loading, setLoading] = useState(false);
  const [invLoading, setInvLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!shopId) return;
    setInvLoading(true);
    setCart([]);
    api.get(`/api/inventory/shops/${shopId}/inventory`)
      .then((r) => {
        const items: InventoryItem[] = r.data.data || [];
        const inStock = items.filter((i) => i.quantity > 0);
        setInventory(inStock);
        setSelectedProductId(inStock[0]?.productId ?? "");
      })
      .catch(() => setInventory([]))
      .finally(() => setInvLoading(false));
  }, [shopId]);

  function addToCart() {
    const prod = inventory.find((p) => p.productId === selectedProductId);
    if (!prod) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.product_id === prod.productId);
      if (existing) {
        return prev.map((c) => c.product_id === prod.productId ? { ...c, quantity: Math.min(c.quantity + 1, prod.quantity) } : c);
      }
      return [...prev, { product_id: prod.productId, product_name: prod.name, sku: prod.sku, quantity: 1, selling_price: prod.selling_price, maxQty: prod.quantity }];
    });
  }
  function updateQty(productId: string, delta: number) {
    setCart((prev) => prev.map((c) => c.product_id === productId ? { ...c, quantity: Math.min(c.maxQty, Math.max(1, c.quantity + delta)) } : c));
  }
  function removeFromCart(productId: string) { setCart((prev) => prev.filter((c) => c.product_id !== productId)); }

  const subtotal = cart.reduce((acc, c) => acc + c.selling_price * c.quantity, 0);
  const discountVal = Math.min(Math.max(parseFloat(discount) || 0, 0), subtotal);
  const taxable = subtotal - discountVal;
  const taxRateVal = Math.min(Math.max(parseFloat(taxRate) || 0, 0), 100);
  const taxAmount = Number((taxable * (taxRateVal / 100)).toFixed(2));
  const grandTotal = Number((taxable + taxAmount).toFixed(2));

  async function handleCheckout() {
    if (cart.length === 0) { setError("Add at least one item."); return; }
    setLoading(true); setError("");
    try {
      await api.post("/api/sales-orders", {
        shop_id: shopId,
        items: cart.map((c) => ({ product_id: c.product_id, product_name: c.product_name, sku: c.sku, quantity: c.quantity, selling_price: c.selling_price })),
        customer_name: customerName.trim() || undefined,
        discount: discountVal,
        tax_rate: taxRateVal,
        payment_method: paymentMethod,
        payment_status: paymentStatus,
        amount_paid: paymentStatus === "paid" ? grandTotal : paymentStatus === "unpaid" ? 0 : parseFloat(amountPaid) || 0,
      });
      onSuccess("Sale completed! Inventory updated.");
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? "Checkout failed.");
    } finally { setLoading(false); }
  }

  return (
    <motion.div className="modal-overlay" style={{ alignItems: "flex-start", paddingTop: 24, paddingBottom: 24 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="pos-modal" initial={{ opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
        <div className="pos-modal-header">
          <div><h3 className="modal-title">New Sale</h3><p className="modal-subtitle">Stock is validated and deducted atomically</p></div>
          <button className="close-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="pos-modal-body">
          <div className="form-row">
            <div className="form-group" style={{ margin: 0 }}><label className="form-label">Shop</label><select className="form-select" value={shopId} onChange={(e) => setShopId(e.target.value)}>{shops.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
            <div className="form-group" style={{ margin: 0 }}><label className="form-label">Customer (optional)</label><input className="form-input" placeholder="Walk-in Customer" value={customerName} onChange={(e) => setCustomerName(e.target.value)} /></div>
          </div>

          <div>
            <label className="form-label">Add Product</label>
            <div className="pos-product-add-row">
              <select className="form-select" value={selectedProductId} onChange={(e) => setSelectedProductId(e.target.value)} disabled={invLoading || inventory.length === 0}>
                {invLoading && <option>Loading…</option>}
                {!invLoading && inventory.length === 0 && <option>No stock available</option>}
                {inventory.map((p) => <option key={p.productId} value={p.productId}>{p.name} · {p.sku} (available: {p.quantity}) — ₹{p.selling_price}</option>)}
              </select>
              <button className="btn-primary" onClick={addToCart} disabled={!selectedProductId || inventory.length === 0}><Plus size={15} /> Add</button>
            </div>
          </div>

          {cart.length > 0 && (
            <table className="pos-cart-table">
              <thead><tr><th>Product</th><th>Price</th><th>Qty</th><th>Total</th><th></th></tr></thead>
              <tbody>
                {cart.map((item) => (
                  <tr key={item.product_id}>
                    <td>{item.product_name}<br /><span style={{ fontSize: "0.72rem", color: "var(--dash-text-muted)" }}>{item.sku} · max {item.maxQty}</span></td>
                    <td>₹{item.selling_price.toLocaleString("en-IN")}</td>
                    <td>
                      <div className="pos-qty-control">
                        <button className="pos-qty-btn" onClick={() => updateQty(item.product_id, -1)}><Minus size={12} /></button>
                        <span style={{ minWidth: 20, textAlign: "center" }}>{item.quantity}</span>
                        <button className="pos-qty-btn" onClick={() => updateQty(item.product_id, +1)}><Plus size={12} /></button>
                      </div>
                    </td>
                    <td style={{ fontWeight: 600 }}>₹{(item.selling_price * item.quantity).toLocaleString("en-IN")}</td>
                    <td><button className="remove-item-btn" onClick={() => removeFromCart(item.product_id)}><X size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="form-row">
            <div className="form-group" style={{ margin: 0 }}><label className="form-label">Discount (₹)</label><input className="form-input" type="number" min={0} step={0.01} value={discount} onChange={(e) => setDiscount(e.target.value)} /></div>
            <div className="form-group" style={{ margin: 0 }}><label className="form-label">Tax Rate (%)</label><input className="form-input" type="number" min={0} max={100} step={0.01} value={taxRate} onChange={(e) => setTaxRate(e.target.value)} /></div>
          </div>

          <div className="form-row">
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Payment Method</label>
              <select className="form-select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as any)}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="mixed">Mixed</option>
                <option value="none">None</option>
              </select>
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Payment Status</label>
              <select className="form-select" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value as any)}>
                <option value="paid">Paid</option>
                <option value="partial">Partial</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </div>
            {paymentStatus === "partial" && (
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Amount Paid (₹)</label>
                <input className="form-input" type="number" min={0} step={0.01} value={amountPaid} onChange={(e) => setAmountPaid(e.target.value)} />
              </div>
            )}
          </div>

          <div className="pos-total-section">
            <div className="pos-total-row"><span className="pos-total-label">Subtotal</span><span className="pos-total-val">₹{subtotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span></div>
            {discountVal > 0 && <div className="pos-total-row"><span className="pos-total-label">Discount</span><span className="pos-total-val">-₹{discountVal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span></div>}
            {taxAmount > 0 && <div className="pos-total-row"><span className="pos-total-label">Tax ({taxRateVal}%)</span><span className="pos-total-val">₹{taxAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span></div>}
            <div className="pos-total-row"><span className="pos-total-label grand">Grand Total</span><span className="pos-total-val grand">₹{grandTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span></div>
          </div>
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

function ReturnSOModal({ so, onClose, onSuccess }: { so: SalesOrder; onClose: () => void; onSuccess: (msg: string) => void }) {
  const [qtys, setQtys] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const item of so.items) init[productIdOf(item.product_id)] = "0";
    return init;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit() {
    const items = Object.entries(qtys)
      .map(([product_id, v]) => ({ product_id, quantity: parseInt(v, 10) || 0 }))
      .filter((i) => i.quantity > 0);
    if (items.length === 0) { setError("Enter at least one quantity to return."); return; }
    setLoading(true); setError("");
    try {
      await api.post(`/api/sales-orders/${so._id}/return`, { items });
      onSuccess("Sales return processed! Stock restored.");
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? "Return failed.");
    } finally { setLoading(false); }
  }

  return (
    <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="modal modal-wide" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div><h3 className="modal-title">Return Sale Items</h3><p className="modal-subtitle">{so.sale_number}</p></div>
          <button className="close-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <table className="po-items-table">
          <thead><tr><th>Product</th><th>Sold</th><th>Returned</th><th>Remaining</th><th>Return Now</th></tr></thead>
          <tbody>
            {so.items.map((item) => {
              const id = productIdOf(item.product_id);
              const ret = item.returned_quantity ?? 0;
              const rem = item.quantity - ret;
              return (
                <tr key={id}>
                  <td>{item.product_name || item.sku || id}</td>
                  <td>{item.quantity}</td>
                  <td>{ret}</td>
                  <td>{rem}</td>
                  <td>
                    <input className="form-input" style={{ width: 90 }} type="number" min={0} max={rem} value={qtys[id] ?? "0"} onChange={(e) => setQtys((prev) => ({ ...prev, [id]: e.target.value }))} disabled={rem <= 0} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSubmit} disabled={loading}>{loading ? "Processing…" : "Confirm Return"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function SODetail({ so, onClose, onCancel, onOpenReturn }: { so: SalesOrder; onClose: () => void; onCancel: (id: string) => void; onOpenReturn: () => void }) {
  return (
    <motion.div className="so-detail-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="so-detail-panel" initial={{ x: 480 }} animate={{ x: 0 }} exit={{ x: 480 }} transition={{ type: "spring", damping: 28, stiffness: 220 }} onClick={(e) => e.stopPropagation()}>
        <div className="so-detail-header">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
              <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "0.875rem", fontWeight: 700, color: "var(--dash-text)" }}>{so.sale_number}</span>
              {soStatusBadge(so.status)}
            </div>
            <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--dash-text-muted)" }}>
              {shopName(so.shop_id)}{so.customer_name ? ` · ${so.customer_name}` : ""}{so.payment_method ? ` · ${so.payment_method.toUpperCase()} (${so.payment_status || "paid"})` : ""}
            </p>
          </div>
          <button className="close-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="so-detail-body">
          <table className="po-items-table">
            <thead><tr><th>Product</th><th>Sold</th><th>Ret.</th><th>Price</th><th>Total</th></tr></thead>
            <tbody>
              {so.items.map((item, i) => (
                <tr key={i}>
                  <td style={{ color: "var(--dash-text)", fontWeight: 500 }}>{item.product_name || item.sku}</td>
                  <td>{item.quantity}</td>
                  <td>{item.returned_quantity ?? 0}</td>
                  <td>₹{(item.selling_price ?? 0).toLocaleString("en-IN")}</td>
                  <td style={{ fontWeight: 600 }}>₹{(item.total ?? item.selling_price * item.quantity).toLocaleString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pos-total-section" style={{ marginTop: 12 }}>
            <div className="pos-total-row"><span className="pos-total-label">Subtotal</span><span className="pos-total-val">₹{(so.subtotal ?? 0).toLocaleString("en-IN")}</span></div>
            {(so.discount ?? 0) > 0 && <div className="pos-total-row"><span className="pos-total-label">Discount</span><span className="pos-total-val">-₹{(so.discount ?? 0).toLocaleString("en-IN")}</span></div>}
            {(so.tax_amount ?? 0) > 0 && <div className="pos-total-row"><span className="pos-total-label">Tax ({so.tax_rate ?? 0}%)</span><span className="pos-total-val">₹{(so.tax_amount ?? 0).toLocaleString("en-IN")}</span></div>}
            <div className="pos-total-row"><span className="pos-total-label grand">Grand Total</span><span className="pos-total-val grand">₹{(so.total_amount ?? 0).toLocaleString("en-IN")}</span></div>
          </div>
        </div>
        {so.status === "completed" && (
          <div className="so-detail-actions">
            <button className="btn-danger" onClick={() => onCancel(so._id)}><XCircle size={15} /> Cancel Order</button>
            <button className="btn-secondary" onClick={onOpenReturn}><RotateCcw size={15} /> Return Items</button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

const SO_TABS: { label: string; value: SOStatus | "all" }[] = [
  { label: "All", value: "all" },
  { label: "Completed", value: "completed" },
  { label: "Cancelled", value: "cancelled" },
];

export default function SalesOrders() {
  const user = useAuthStore((s) => s.user);
  const canCreate = Boolean(user?.isSuperAdmin || user?.builtInRole === "admin" || user?.builtInRole === "manager" || user?.builtInRole === "staff");

  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [summary, setSummary] = useState<Summary>({ totalOrders: 0, totalRevenue: 0, totalItemsSold: 0, netItemsSold: 0, netRevenue: 0 });
  const [shops, setShops] = useState<Shop[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<SOStatus | "all">("all");
  const [posModal, setPosModal] = useState(false);
  const [detailSO, setDetailSO] = useState<SalesOrder | null>(null);
  const [returnSO, setReturnSO] = useState<SalesOrder | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const showToast = (type: Toast["type"], message: string) => setToast({ type, message });
  const refresh = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get("/api/sales-orders?limit=50"),
      api.get("/api/sales-orders/summary").catch(() => ({ data: { data: null } })),
    ]).then(([oRes, sRes]) => {
      setOrders(oRes.data.data?.salesOrders || []);
      if (sRes.data.data) setSummary(sRes.data.data);
    }).catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  useEffect(() => {
    api.get("/api/shops").then((r) => setShops(r.data.data || [])).catch(() => {});
  }, []);

  async function handleCancel(id: string) {
    try {
      await api.patch(`/api/sales-orders/${id}/cancel`);
      showToast("success", "Order cancelled. Remaining stock restored.");
      setDetailSO(null); refresh();
    } catch (e: any) { showToast("error", e?.response?.data?.message ?? "Cancel failed."); }
  }

  const filtered = tab === "all" ? orders : orders.filter((o) => o.status === tab);

  return (
    <div className="so-container">
      <motion.div className="so-header" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="so-title">Sales Orders</h1>
        {canCreate && shops.length > 0 && <button className="btn-primary" onClick={() => setPosModal(true)}><ShoppingCart size={16} /> New Sale</button>}
      </motion.div>

      <div className="so-summary-row">
        {[
          { label: "Gross Revenue", value: `₹${(summary.totalRevenue ?? 0).toLocaleString("en-IN")}`, icon: IndianRupee, color: "#10b981" },
          { label: "Net Revenue (after returns)", value: `₹${(summary.netRevenue ?? 0).toLocaleString("en-IN")}`, icon: TrendingUp, color: "#38bdf8" },
          { label: "Completed Orders", value: summary.totalOrders ?? 0, icon: ShoppingCart, color: "#6366f1" },
          { label: "Net Items Sold", value: summary.netItemsSold ?? 0, icon: Package, color: "#f59e0b" },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="so-summary-card">
            <div className="so-summary-icon" style={{ background: `${color}18` }}><Icon size={18} style={{ color }} /></div>
            <div><p className="so-summary-label">{label}</p><p className="so-summary-value">{value}</p></div>
          </div>
        ))}
      </div>

      <div className="so-status-tabs">
        {SO_TABS.map((t) => (
          <button key={t.value} className={`so-status-tab ${tab === t.value ? "active" : ""}`} onClick={() => setTab(t.value)}>
            {t.label} <span style={{ marginLeft: 5, fontSize: "0.7rem", opacity: 0.7 }}>({t.value === "all" ? orders.length : orders.filter((o) => o.status === t.value).length})</span>
          </button>
        ))}
      </div>

      <motion.div className="so-table-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        {loading ? (
          <div className="products-skeleton">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton-row" />)}</div>
        ) : filtered.length === 0 ? (
          <div className="so-empty">
            <div className="so-empty-icon"><ShoppingCart size={28} /></div>
            <h3>No sales orders</h3>
            <p>{tab !== "all" ? `No ${tab} orders.` : "Process your first sale."}</p>
          </div>
        ) : (
          <div className="so-table-wrapper">
            <table className="so-table">
              <thead><tr><th>Sale #</th><th>Shop</th><th>Customer</th><th>Payment</th><th>Total</th><th>Status</th><th>Date</th></tr></thead>
              <tbody>
                {filtered.map((o) => (
                  <tr key={o._id} onClick={() => setDetailSO(o)}>
                    <td style={{ fontFamily: "JetBrains Mono, monospace", fontWeight: 600, color: "var(--dash-text)", fontSize: "0.8125rem" }}>{o.sale_number}</td>
                    <td>{shopName(o.shop_id)}</td>
                    <td>{o.customer_name || <span style={{ color: "var(--dash-text-muted)" }}>Walk-in</span>}</td>
                    <td style={{ textTransform: "uppercase", fontSize: "0.75rem" }}>{o.payment_method || "none"} · {o.payment_status || "paid"}</td>
                    <td style={{ fontWeight: 600, color: "#10b981" }}>₹{(o.total_amount ?? 0).toLocaleString("en-IN")}</td>
                    <td>{soStatusBadge(o.status)}</td>
                    <td style={{ color: "var(--dash-text-muted)", fontSize: "0.8rem" }}>{new Date(o.createdAt).toLocaleDateString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      <AnimatePresence>
        {posModal && <POSModal shops={shops} onClose={() => setPosModal(false)} onSuccess={(msg) => { showToast("success", msg); refresh(); }} />}
        {detailSO && (
          <SODetail
            so={detailSO}
            onClose={() => setDetailSO(null)}
            onCancel={handleCancel}
            onOpenReturn={() => { setReturnSO(detailSO); setDetailSO(null); }}
          />
        )}
        {returnSO && <ReturnSOModal so={returnSO} onClose={() => setReturnSO(null)} onSuccess={(msg) => { showToast("success", msg); refresh(); }} />}
      </AnimatePresence>
      <AnimatePresence>{toast && <ToastNotif toast={toast} onClose={() => setToast(null)} />}</AnimatePresence>
    </div>
  );
}

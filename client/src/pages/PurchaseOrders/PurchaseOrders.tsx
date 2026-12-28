import "./PurchaseOrders.css";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ClipboardList, Plus, X, CheckCircle, AlertCircle, Trash2, PackageCheck, XCircle, RotateCcw } from "lucide-react";
import api from "../../lib/api";
import useAuthStore from "../../stores/authStore";

type POStatus = "draft" | "ordered" | "received" | "cancelled" | "partial";
interface POItem { product_id: string; product_name: string; sku?: string; quantity: number; unit_cost: number; }
interface PurchaseOrder { _id: string; po_number: string; supplier_id?: { _id: string; name: string } | string; shop_id?: { _id: string; name: string } | string; items: POItem[]; total_amount: number; status: POStatus; notes?: string; createdAt: string; }
interface Supplier { _id: string; name: string; }
interface Shop     { _id: string; name: string; }
interface Product  { _id: string; name: string; sku: string; selling_price: number; }
interface Toast    { type: "success" | "error"; message: string; }

function statusBadge(status: POStatus) {
    const labels: Record<POStatus, string> = { draft: "Draft", ordered: "Ordered", received: "Received", cancelled: "Cancelled", partial: "Partial" };
    return <span className={`status-badge-po ${status}`}>{labels[status] ?? status}</span>;
}
function supplierName(s: PurchaseOrder["supplier_id"]) { if (!s) return "—"; return typeof s === "string" ? s : s.name; }
function shopName(s: PurchaseOrder["shop_id"])     { if (!s) return "—"; return typeof s === "string" ? s : s.name; }

function ToastNotif({ toast, onClose }: { toast: Toast; onClose: () => void }) {
    useEffect(() => { const t = setTimeout(onClose, 3500); return () => clearTimeout(t); }, [onClose]);
    return <div className={`toast ${toast.type}`}>{toast.type === "success" ? <CheckCircle size={16} /> : <AlertCircle size={16} />}{toast.message}</div>;
}

function CreatePOModal({ suppliers, shops, products, onClose, onSuccess }: { suppliers: Supplier[]; shops: Shop[]; products: Product[]; onClose: () => void; onSuccess: (msg: string) => void }) {
    const [supplierId, setSupplierId] = useState(suppliers[0]?._id ?? "");
    const [shopId, setShopId] = useState(shops[0]?._id ?? "");
    const [notes, setNotes] = useState("");
    const [items, setItems] = useState([{ product_id: products[0]?._id ?? "", product_name: products[0]?.name ?? "", sku: products[0]?.sku ?? "", quantity: "1", unit_cost: products[0]?.selling_price?.toString() ?? "" }]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    function addItem() { setItems((p) => [...p, { product_id: products[0]?._id ?? "", product_name: products[0]?.name ?? "", sku: products[0]?.sku ?? "", quantity: "1", unit_cost: "" }]); }
    function removeItem(i: number) { setItems((p) => p.filter((_, idx) => idx !== i)); }
    function setField(i: number, field: string, value: string) {
        setItems((p) => p.map((item, idx) => {
            if (idx !== i) return item;
            if (field === "product_id") { const pr = products.find((x) => x._id === value); return { ...item, product_id: value, product_name: pr?.name ?? "", sku: pr?.sku ?? "", unit_cost: pr?.selling_price?.toString() ?? item.unit_cost }; }
            return { ...item, [field]: value };
        }));
    }
    const total = items.reduce((acc, it) => acc + (parseFloat(it.unit_cost) || 0) * (parseInt(it.quantity) || 0), 0);

    async function handleSubmit() {
        if (!supplierId || !shopId) { setError("Supplier and shop are required."); return; }
        if (items.some((it) => !it.product_id || !it.quantity || !it.unit_cost)) { setError("All item fields are required."); return; }
        setLoading(true); setError("");
        try {
            await api.post("/api/purchase-orders", { supplier_id: supplierId, shop_id: shopId, notes: notes || undefined, items: items.map((it) => ({ product_id: it.product_id, product_name: it.product_name, sku: it.sku, quantity: parseInt(it.quantity), unit_cost: parseFloat(it.unit_cost) })) });
            onSuccess("Purchase order created!"); onClose();
        } catch (e: any) { setError(e?.response?.data?.message ?? "Failed to create PO."); }
        finally { setLoading(false); }
    }

    return (
        <motion.div className="modal-overlay" style={{ alignItems: "flex-start", paddingTop: 40 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.div className="modal" style={{ maxWidth: 620, width: "100%" }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <div><h3 className="modal-title">New Purchase Order</h3><p className="modal-subtitle">Draft a procurement request</p></div>
                    <button className="close-btn" onClick={onClose}><X size={18} /></button>
                </div>
                <div className="form-row">
                    <div className="form-group"><label className="form-label">Supplier *</label><select className="form-select" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>{suppliers.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
                    <div className="form-group"><label className="form-label">Destination Shop *</label><select className="form-select" value={shopId} onChange={(e) => setShopId(e.target.value)}>{shops.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
                </div>
                <div className="form-group">
                    <label className="form-label">Items</label>
                    <div className="po-items-builder">
                        {items.map((item, i) => (
                            <div key={i} className="po-item-row">
                                <select className="form-select" value={item.product_id} onChange={(e) => setField(i, "product_id", e.target.value)}>{products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select>
                                <input className="form-input" type="number" min={1} placeholder="Qty" value={item.quantity} onChange={(e) => setField(i, "quantity", e.target.value)} />
                                <input className="form-input" type="number" min={0} step={0.01} placeholder="Cost (₹)" value={item.unit_cost} onChange={(e) => setField(i, "unit_cost", e.target.value)} />
                                <button className="remove-item-btn" onClick={() => removeItem(i)} disabled={items.length === 1}><Trash2 size={14} /></button>
                            </div>
                        ))}
                    </div>
                    <button className="po-add-item-btn" onClick={addItem}><Plus size={14} /> Add Item</button>
                </div>
                <div className="form-group"><label className="form-label">Notes</label><input className="form-input" placeholder="Optional notes…" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
                <div className="po-total-row"><span className="po-total-label">Estimated Total</span><span className="po-total-value">₹{total.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span></div>
                {error && <p className="form-error">{error}</p>}
                <div className="modal-actions">
                    <button className="btn-secondary" onClick={onClose}>Cancel</button>
                    <button className="btn-primary" onClick={handleSubmit} disabled={loading}>{loading ? "Creating…" : "Create PO"}</button>
                </div>
            </motion.div>
        </motion.div>
    );
}

function PODetail({ po, onClose, onAction }: { po: PurchaseOrder; onClose: () => void; onAction: (action: "receive" | "cancel" | "return", id: string) => void }) {
    return (
        <motion.div className="po-detail-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.div className="po-detail-panel" initial={{ x: 500 }} animate={{ x: 0 }} exit={{ x: 500 }} transition={{ type: "spring", damping: 28, stiffness: 220 }} onClick={(e) => e.stopPropagation()}>
                <div className="po-detail-header">
                    <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}><span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "0.9rem", fontWeight: 700, color: "var(--dash-text)" }}>{po.po_number}</span>{statusBadge(po.status)}</div>
                        <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--dash-text-muted)" }}>{supplierName(po.supplier_id)} → {shopName(po.shop_id)}</p>
                    </div>
                    <button className="close-btn" onClick={onClose}><X size={18} /></button>
                </div>
                <div className="po-detail-body">
                    <table className="po-items-table">
                        <thead><tr><th>Product</th><th>Qty</th><th>Unit Cost</th><th>Total</th></tr></thead>
                        <tbody>{po.items.map((item, i) => (<tr key={i}><td style={{ color: "var(--dash-text)", fontWeight: 500 }}>{item.product_name}</td><td>{item.quantity}</td><td>₹{item.unit_cost?.toLocaleString("en-IN")}</td><td style={{ fontWeight: 600 }}>₹{(item.quantity * item.unit_cost).toLocaleString("en-IN")}</td></tr>))}</tbody>
                    </table>
                    <div className="po-total-row"><span className="po-total-label">Grand Total</span><span className="po-total-value">₹{po.total_amount?.toLocaleString("en-IN")}</span></div>
                    {po.notes && <p style={{ fontSize: "0.8125rem", color: "var(--dash-text-muted)", background: "rgba(0,0,0,0.15)", padding: "10px 14px", borderRadius: 8, margin: 0 }}>📝 {po.notes}</p>}
                </div>
                <div className="po-detail-actions">
                    {po.status === "draft" && <><button className="btn-primary" style={{ background: "linear-gradient(135deg,#10b981,#059669)" }} onClick={() => onAction("receive", po._id)}><PackageCheck size={15} /> Mark Received</button><button className="btn-danger" onClick={() => onAction("cancel", po._id)}><XCircle size={15} /> Cancel PO</button></>}
                    {(po.status === "received" || po.status === "partial") && <button className="btn-secondary" onClick={() => onAction("return", po._id)}><RotateCcw size={15} /> Return Items</button>}
                </div>
            </motion.div>
        </motion.div>
    );
}

const STATUS_TABS: { label: string; value: POStatus | "all" }[] = [
    { label: "All", value: "all" }, { label: "Draft", value: "draft" },
    { label: "Received", value: "received" }, { label: "Cancelled", value: "cancelled" },
];

export default function PurchaseOrders() {
    const user = useAuthStore((s: any) => s.user);
    const canCreate  = user?.isSuperAdmin || user?.builtInRole === "admin" || user?.builtInRole === "manager";
    const canReceive = user?.isSuperAdmin || user?.builtInRole === "admin" || user?.builtInRole === "manager";

    const [orders, setOrders] = useState<PurchaseOrder[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [shops, setShops] = useState<Shop[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState<POStatus | "all">("all");
    const [createModal, setCreateModal] = useState(false);
    const [detailPO, setDetailPO] = useState<PurchaseOrder | null>(null);
    const [toast, setToast] = useState<Toast | null>(null);
    const [refreshKey, setRefreshKey] = useState(0);

    const showToast = (type: Toast["type"], message: string) => setToast({ type, message });
    const refresh = () => setRefreshKey((k) => k + 1);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        api.get("/api/purchase-orders")
            .then((r: any) => { if (!cancelled) { const data = r.data.data?.purchaseOrders || r.data.data?.orders || r.data.data; setOrders(Array.isArray(data) ? data : []); } })
            .catch(() => { if (!cancelled) setOrders([]); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [refreshKey]);

    useEffect(() => {
        Promise.all([
            api.get("/api/suppliers?limit=100"),
            api.get("/api/shops"),
            api.get("/api/products/list-products?limit=100"),
        ]).then(([sRes, shRes, prRes]) => {
            setSuppliers(sRes.data.data?.suppliers || sRes.data.data || []);
            setShops(shRes.data.data || []);
            setProducts(prRes.data.data?.items || []);
        }).catch(() => {});
    }, []);

    async function handleAction(action: "receive" | "cancel" | "return", id: string) {
        try {
            if (action === "receive")   await api.patch(`/api/purchase-orders/${id}/receive`);
            else if (action === "cancel") await api.patch(`/api/purchase-orders/${id}/cancel`);
            else                          await api.post(`/api/purchase-orders/${id}/return`, { items: [] });
            showToast("success", action === "receive" ? "Order received! Inventory updated." : action === "cancel" ? "Order cancelled." : "Return initiated.");
            setDetailPO(null); refresh();
        } catch (e: any) { showToast("error", e?.response?.data?.message ?? "Action failed."); }
    }

    const filtered = tab === "all" ? orders : (orders || []).filter((o) => o.status === tab);

    return (
        <div className="po-container">
            <motion.div className="po-header" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}>
                <h1 className="po-title">Purchase Orders</h1>
                {canCreate && <button className="btn-primary" onClick={() => setCreateModal(true)} disabled={!suppliers.length || !shops.length}><Plus size={16} /> New PO</button>}
            </motion.div>

            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
                <div className="po-status-tabs">
                    {STATUS_TABS.map((t) => (
                        <button key={t.value} className={`po-status-tab ${tab === t.value ? "active" : ""}`} onClick={() => setTab(t.value)}>
                            {t.label} <span style={{ marginLeft: 6, fontSize: "0.7rem", opacity: 0.7 }}>({t.value === "all" ? (orders || []).length : (orders || []).filter((o) => o.status === t.value).length})</span>
                        </button>
                    ))}
                </div>
            </motion.div>

            <motion.div className="po-table-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                {loading ? (
                    <div className="products-skeleton">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton-row" />)}</div>
                ) : filtered.length === 0 ? (
                    <div className="po-empty">
                        <div className="po-empty-icon"><ClipboardList size={28} /></div>
                        <h3>No purchase orders</h3>
                        <p>{tab !== "all" ? `No ${tab} orders found.` : "Create your first PO to get started."}</p>
                        {canCreate && tab === "all" && <button className="btn-primary" style={{ marginTop: 12 }} onClick={() => setCreateModal(true)}><Plus size={15} /> Create PO</button>}
                    </div>
                ) : (
                    <div className="po-table-wrapper">
                        <table className="po-table">
                            <thead><tr><th>PO Number</th><th>Supplier</th><th>Shop</th><th>Items</th><th>Total</th><th>Status</th><th>Date</th></tr></thead>
                            <tbody>
                                {filtered.map((o) => (
                                    <motion.tr key={o._id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => setDetailPO(o)}>
                                        <td className="po-number-cell">{o.po_number}</td>
                                        <td>{supplierName(o.supplier_id)}</td>
                                        <td>{shopName(o.shop_id)}</td>
                                        <td style={{ color: "var(--dash-text)" }}>{o.items?.length ?? 0}</td>
                                        <td style={{ fontWeight: 600, color: "var(--dash-text)" }}>₹{o.total_amount?.toLocaleString("en-IN")}</td>
                                        <td>{statusBadge(o.status)}</td>
                                        <td style={{ color: "var(--dash-text-muted)", fontSize: "0.8rem" }}>{new Date(o.createdAt).toLocaleDateString("en-IN")}</td>
                                    </motion.tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </motion.div>

            <AnimatePresence>
                {createModal && suppliers.length > 0 && shops.length > 0 && (
                    <CreatePOModal suppliers={suppliers} shops={shops} products={products} onClose={() => setCreateModal(false)} onSuccess={(msg) => { showToast("success", msg); refresh(); }} />
                )}
                {detailPO && <PODetail po={detailPO} onClose={() => setDetailPO(null)} onAction={canReceive ? handleAction : () => {}} />}
            </AnimatePresence>
            <AnimatePresence>{toast && <ToastNotif toast={toast} onClose={() => setToast(null)} />}</AnimatePresence>
        </div>
    );
}






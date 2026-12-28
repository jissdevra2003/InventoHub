import "./Transfers.css";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeftRight, Plus, X, CheckCircle, AlertCircle, Truck, PackageCheck, XCircle, ArrowRight, Trash2 } from "lucide-react";
import api from "../../lib/api";
import useAuthStore from "../../stores/authStore";

type TStatus = "pending" | "in_transit" | "completed" | "cancelled";
interface TransferItem { product_id: string; product_name: string; sku?: string; quantity: number; }
interface Transfer { _id: string; transfer_number?: string; from_shop_id?: { _id: string; name: string } | string; to_shop_id?: { _id: string; name: string } | string; items: TransferItem[]; status: TStatus; notes?: string; createdAt: string; }
interface Shop    { _id: string; name: string; }
interface Product { _id: string; name: string; sku: string; }
interface Toast   { type: "success" | "error"; message: string; }

function trStatusBadge(s: TStatus) {
    const labels: Record<TStatus, string> = { pending: "Pending", in_transit: "In Transit", completed: "Completed", cancelled: "Cancelled" };
    return <span className={`status-badge-tr ${s}`}>{labels[s] ?? s}</span>;
}
function nameOf(v: { _id: string; name: string } | string | undefined) { if (!v) return "—"; return typeof v === "string" ? v : v.name; }

function ToastNotif({ toast, onClose }: { toast: Toast; onClose: () => void }) {
    useEffect(() => { const t = setTimeout(onClose, 3500); return () => clearTimeout(t); }, [onClose]);
    return <div className={`toast ${toast.type}`}>{toast.type === "success" ? <CheckCircle size={16} /> : <AlertCircle size={16} />}{toast.message}</div>;
}

function CreateTransferModal({ shops, products, onClose, onSuccess }: { shops: Shop[]; products: Product[]; onClose: () => void; onSuccess: (msg: string) => void }) {
    const [fromShopId, setFromShopId] = useState(shops[0]?._id ?? "");
    const [toShopId, setToShopId]     = useState(shops[1]?._id ?? shops[0]?._id ?? "");
    const [notes, setNotes]           = useState("");
    const [items, setItems]           = useState([{ product_id: products[0]?._id ?? "", product_name: products[0]?.name ?? "", sku: products[0]?.sku ?? "", quantity: "1" }]);
    const [loading, setLoading] = useState(false);
    const [error, setError]     = useState("");

    function addItem() { setItems((p) => [...p, { product_id: products[0]?._id ?? "", product_name: products[0]?.name ?? "", sku: products[0]?.sku ?? "", quantity: "1" }]); }
    function removeItem(i: number) { setItems((p) => p.filter((_, idx) => idx !== i)); }
    function setField(i: number, field: string, value: string) {
        setItems((p) => p.map((item, idx) => {
            if (idx !== i) return item;
            if (field === "product_id") { const prod = products.find((pr) => pr._id === value); return { ...item, product_id: value, product_name: prod?.name ?? "", sku: prod?.sku ?? "" }; }
            return { ...item, [field]: value };
        }));
    }

    async function handleSubmit() {
        if (fromShopId === toShopId) { setError("Source and destination shops must be different."); return; }
        if (items.some((it) => !it.product_id || parseInt(it.quantity) <= 0)) { setError("All items must have a product and valid quantity."); return; }
        setLoading(true); setError("");
        try {
            await api.post("/api/transfers", { from_shop_id: fromShopId, to_shop_id: toShopId, notes: notes || undefined, items: items.map((it) => ({ product_id: it.product_id, product_name: it.product_name, sku: it.sku, quantity: parseInt(it.quantity) })) });
            onSuccess("Transfer created!"); onClose();
        } catch (e: any) { setError(e?.response?.data?.message ?? "Failed to create transfer."); }
        finally { setLoading(false); }
    }

    return (
        <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.div className="modal modal-wide" initial={{ opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <div><h3 className="modal-title">New Transfer</h3><p className="modal-subtitle">Move stock between shop outlets</p></div>
                    <button className="close-btn" onClick={onClose}><X size={18} /></button>
                </div>
                <div className="form-row">
                    <div className="form-group"><label className="form-label">From Shop *</label><select className="form-select" value={fromShopId} onChange={(e) => setFromShopId(e.target.value)}>{shops.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
                    <div className="form-group"><label className="form-label">To Shop *</label><select className="form-select" value={toShopId} onChange={(e) => setToShopId(e.target.value)}>{shops.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
                </div>
                <div className="form-group">
                    <label className="form-label">Items</label>
                    <div className="po-items-builder">
                        {items.map((item, i) => (
                            <div key={i} className="po-item-row" style={{ gridTemplateColumns: "2fr 1fr auto" }}>
                                <select className="form-select" value={item.product_id} onChange={(e) => setField(i, "product_id", e.target.value)}>{products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select>
                                <input className="form-input" type="number" min={1} placeholder="Qty" value={item.quantity} onChange={(e) => setField(i, "quantity", e.target.value)} />
                                <button className="remove-item-btn" onClick={() => removeItem(i)} disabled={items.length === 1}><Trash2 size={14} /></button>
                            </div>
                        ))}
                    </div>
                    <button className="po-add-item-btn" onClick={addItem}><Plus size={14} /> Add Item</button>
                </div>
                <div className="form-group"><label className="form-label">Notes</label><input className="form-input" placeholder="Optional notes…" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
                {error && <p className="form-error">{error}</p>}
                <div className="modal-actions">
                    <button className="btn-secondary" onClick={onClose}>Cancel</button>
                    <button className="btn-primary" onClick={handleSubmit} disabled={loading}>{loading ? "Creating…" : "Create Transfer"}</button>
                </div>
            </motion.div>
        </motion.div>
    );
}

function TransferDetail({ transfer, onClose, onAction }: { transfer: Transfer; onClose: () => void; onAction: (action: "in-transit" | "complete" | "cancel", id: string) => void }) {
    const steps = [
        { label: "Created",    sub: new Date(transfer.createdAt).toLocaleString("en-IN") },
        { label: "Dispatched", sub: "Goods picked up from source shop" },
        { label: "Received",   sub: "Destination shop confirmed receipt" },
    ];
    const stepOrder: TStatus[] = ["pending", "in_transit", "completed"];
    const currentIdx = stepOrder.indexOf(transfer.status);

    return (
        <motion.div className="tr-detail-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.div className="tr-detail-panel" initial={{ x: 440 }} animate={{ x: 0 }} exit={{ x: 440 }} transition={{ type: "spring", damping: 28, stiffness: 220 }} onClick={(e) => e.stopPropagation()}>
                <div className="tr-detail-header">
                    <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}><span style={{ fontFamily: "JetBrains Mono, monospace", fontWeight: 700, color: "var(--dash-text)", fontSize: "0.9rem" }}>{transfer.transfer_number || transfer._id.slice(-8).toUpperCase()}</span>{trStatusBadge(transfer.status)}</div>
                        <div className="shop-flow"><span className="shop-flow-name">{nameOf(transfer.from_shop_id)}</span><ArrowRight size={14} style={{ color: "#818cf8" }} /><span className="shop-flow-name">{nameOf(transfer.to_shop_id)}</span></div>
                    </div>
                    <button className="close-btn" onClick={onClose}><X size={18} /></button>
                </div>
                <div className="tr-detail-body">
                    <div className="tr-timeline">
                        {steps.map((step, i) => {
                            const isDone   = i < currentIdx + 1 && transfer.status !== "cancelled";
                            const isActive = i === currentIdx && transfer.status !== "cancelled";
                            return (
                                <div key={i} className="tr-timeline-step">
                                    <div className={`tr-timeline-dot ${isDone ? "done" : isActive ? "active" : ""}`}>{isDone ? "✓" : i + 1}</div>
                                    <div><div className="tr-timeline-label">{step.label}</div><div className="tr-timeline-sub">{step.sub}</div></div>
                                </div>
                            );
                        })}
                    </div>
                    <table className="po-items-table">
                        <thead><tr><th>Product</th><th>Qty</th></tr></thead>
                        <tbody>{transfer.items.map((item, i) => (<tr key={i}><td style={{ color: "var(--dash-text)", fontWeight: 500 }}>{item.product_name}</td><td>{item.quantity}</td></tr>))}</tbody>
                    </table>
                    {transfer.notes && <p style={{ fontSize: "0.8125rem", color: "var(--dash-text-muted)", background: "rgba(0,0,0,0.15)", padding: "10px 14px", borderRadius: 8, margin: 0 }}>📝 {transfer.notes}</p>}
                </div>
                <div className="tr-detail-actions">
                    {transfer.status === "pending" && (<><button className="btn-primary" style={{ background: "linear-gradient(135deg,#38bdf8,#0284c7)" }} onClick={() => onAction("in-transit", transfer._id)}><Truck size={15} /> Mark Dispatched</button><button className="btn-danger" onClick={() => onAction("cancel", transfer._id)}><XCircle size={15} /> Cancel</button></>)}
                    {transfer.status === "in_transit" && <button className="btn-primary" style={{ background: "linear-gradient(135deg,#10b981,#059669)" }} onClick={() => onAction("complete", transfer._id)}><PackageCheck size={15} /> Mark Received</button>}
                </div>
            </motion.div>
        </motion.div>
    );
}

const TR_TABS: { label: string; value: TStatus | "all" }[] = [
    { label: "All", value: "all" }, { label: "Pending", value: "pending" },
    { label: "In Transit", value: "in_transit" }, { label: "Completed", value: "completed" }, { label: "Cancelled", value: "cancelled" },
];

export default function Transfers() {
    const user = useAuthStore((s: any) => s.user);
    const canCreate = user?.isSuperAdmin || user?.builtInRole === "admin" || user?.builtInRole === "manager";

    const [transfers, setTransfers] = useState<Transfer[]>([]);
    const [shops, setShops]         = useState<Shop[]>([]);
    const [products, setProducts]   = useState<Product[]>([]);
    const [loading, setLoading]     = useState(true);
    const [tab, setTab]             = useState<TStatus | "all">("all");
    const [createModal, setCreateModal]     = useState(false);
    const [detailTransfer, setDetailTransfer] = useState<Transfer | null>(null);
    const [toast, setToast]         = useState<Toast | null>(null);
    const [refreshKey, setRefreshKey] = useState(0);

    const showToast = (type: Toast["type"], message: string) => setToast({ type, message });
    const refresh = () => setRefreshKey((k) => k + 1);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        api.get("/api/transfers")
            .then((r: any) => { if (!cancelled) { const data = r.data.data?.transfers || r.data.data; setTransfers(Array.isArray(data) ? data : []); } })
            .catch(() => { if (!cancelled) setTransfers([]); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [refreshKey]);

    useEffect(() => {
        Promise.all([api.get("/api/shops"), api.get("/api/products/list-products?limit=100")])
            .then(([shRes, prRes]) => { setShops(shRes.data.data || []); setProducts(prRes.data.data?.items || []); })
            .catch(() => {});
    }, []);

    async function handleAction(action: "in-transit" | "complete" | "cancel", id: string) {
        try {
            await api.patch(`/api/transfers/${id}/${action}`);
            const msgs: Record<string, string> = { "in-transit": "Transfer dispatched.", complete: "Transfer completed! Inventory updated.", cancel: "Transfer cancelled." };
            showToast("success", msgs[action]);
            setDetailTransfer(null); refresh();
        } catch (e: any) { showToast("error", e?.response?.data?.message ?? "Action failed."); }
    }

    const filtered = tab === "all" ? transfers : (transfers || []).filter((t) => t.status === tab);

    return (
        <div className="tr-container">
            <motion.div className="tr-header" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}>
                <h1 className="tr-title">Stock Transfers</h1>
                {canCreate && shops.length >= 2 && <button className="btn-primary" onClick={() => setCreateModal(true)}><Plus size={16} /> New Transfer</button>}
            </motion.div>

            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
                <div className="tr-status-tabs">
                    {TR_TABS.map((t) => (
                        <button key={t.value} className={`tr-status-tab ${tab === t.value ? "active" : ""}`} onClick={() => setTab(t.value)}>
                            {t.label} <span style={{ marginLeft: 5, fontSize: "0.7rem", opacity: 0.7 }}>({t.value === "all" ? (transfers || []).length : (transfers || []).filter((tr) => tr.status === t.value).length})</span>
                        </button>
                    ))}
                </div>
            </motion.div>

            <motion.div className="tr-table-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                {loading ? (
                    <div className="products-skeleton">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton-row" />)}</div>
                ) : filtered.length === 0 ? (
                    <div className="tr-empty">
                        <div className="tr-empty-icon"><ArrowLeftRight size={28} /></div>
                        <h3>No transfers found</h3>
                        <p>{tab !== "all" ? `No ${tab.replace("_", " ")} transfers.` : "Initiate your first stock transfer."}</p>
                        {canCreate && tab === "all" && shops.length >= 2 && <button className="btn-primary" style={{ marginTop: 12 }} onClick={() => setCreateModal(true)}><Plus size={15} /> New Transfer</button>}
                    </div>
                ) : (
                    <div className="tr-table-wrapper">
                        <table className="tr-table">
                            <thead><tr><th>Reference</th><th>Route</th><th>Items</th><th>Status</th><th>Date</th></tr></thead>
                            <tbody>
                                {filtered.map((t) => (
                                    <motion.tr key={t._id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => setDetailTransfer(t)}>
                                        <td style={{ fontFamily: "JetBrains Mono, monospace", fontWeight: 600, color: "var(--dash-text)", fontSize: "0.8125rem" }}>{t.transfer_number || t._id.slice(-8).toUpperCase()}</td>
                                        <td><div className="shop-flow"><span className="shop-flow-name">{nameOf(t.from_shop_id)}</span><ArrowRight size={13} style={{ color: "#818cf8" }} /><span className="shop-flow-name">{nameOf(t.to_shop_id)}</span></div></td>
                                        <td style={{ color: "var(--dash-text)" }}>{t.items?.length ?? 0} item(s)</td>
                                        <td>{trStatusBadge(t.status)}</td>
                                        <td style={{ color: "var(--dash-text-muted)", fontSize: "0.8rem" }}>{new Date(t.createdAt).toLocaleDateString("en-IN")}</td>
                                    </motion.tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </motion.div>

            <AnimatePresence>
                {createModal && <CreateTransferModal shops={shops} products={products} onClose={() => setCreateModal(false)} onSuccess={(msg) => { showToast("success", msg); refresh(); }} />}
                {detailTransfer && <TransferDetail transfer={detailTransfer} onClose={() => setDetailTransfer(null)} onAction={handleAction} />}
            </AnimatePresence>
            <AnimatePresence>{toast && <ToastNotif toast={toast} onClose={() => setToast(null)} />}</AnimatePresence>
        </div>
    );
}






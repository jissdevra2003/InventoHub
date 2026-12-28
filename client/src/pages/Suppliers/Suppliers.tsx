import "./Suppliers.css";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    Users2,
    Plus,
    Search,
    Edit2,
    Trash2,
    X,
    Phone,
    Mail,
    MapPin,
    CheckCircle,
    AlertCircle,
} from "lucide-react";
import api from "../../lib/api";
import useAuthStore from "../../stores/authStore";

interface Supplier {
    _id: string;
    name: string;
    contact_name?: string;
    email?: string;
    phone?: string;
    address?: string;
    total_orders?: number;
    total_amount_paid?: number;
    outstanding_balance?: number;
}
interface Toast { type: "success" | "error"; message: string; }

function ToastNotif({ toast, onClose }: { toast: Toast; onClose: () => void }) {
    useEffect(() => { const t = setTimeout(onClose, 3500); return () => clearTimeout(t); }, [onClose]);
    return (
        <div className={`toast ${toast.type}`}>
            {toast.type === "success" ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
            {toast.message}
        </div>
    );
}

function SupplierModal({ supplier, onClose, onSuccess }: { supplier?: Supplier | null; onClose: () => void; onSuccess: (msg: string) => void }) {
    const isEdit = Boolean(supplier);
    const [form, setForm] = useState({
        name: supplier?.name ?? "",
        contact_name: supplier?.contact_name ?? "",
        email: supplier?.email ?? "",
        phone: supplier?.phone ?? "",
        address: supplier?.address ?? "",
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

    async function handleSubmit() {
        if (!form.name.trim()) { setError("Supplier name is required."); return; }
        setLoading(true); setError("");
        try {
            if (isEdit) {
                await api.patch(`/api/suppliers/${supplier!._id}`, form);
            } else {
                await api.post("/api/suppliers", form);
            }
            onSuccess(isEdit ? "Supplier updated!" : "Supplier created!");
            onClose();
        } catch (e: any) {
            setError(e?.response?.data?.message ?? "Something went wrong.");
        } finally { setLoading(false); }
    }

    return (
        <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.div className="modal modal-wide" initial={{ opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <div>
                        <h3 className="modal-title">{isEdit ? "Edit Supplier" : "New Supplier"}</h3>
                        <p className="modal-subtitle">{isEdit ? "Update supplier details" : "Add a supplier contact"}</p>
                    </div>
                    <button className="close-btn" onClick={onClose}><X size={18} /></button>
                </div>
                <div className="form-row">
                    <div className="form-group"><label className="form-label">Company Name *</label><input className="form-input" placeholder="e.g. ABC Electronics Ltd." value={form.name} onChange={(e) => set("name", e.target.value)} autoFocus /></div>
                    <div className="form-group"><label className="form-label">Contact Person</label><input className="form-input" placeholder="e.g. Rajesh Kumar" value={form.contact_name} onChange={(e) => set("contact_name", e.target.value)} /></div>
                </div>
                <div className="form-row">
                    <div className="form-group"><label className="form-label">Email</label><input className="form-input" type="email" placeholder="supplier@example.com" value={form.email} onChange={(e) => set("email", e.target.value)} /></div>
                    <div className="form-group"><label className="form-label">Phone</label><input className="form-input" placeholder="+91 98765 43210" value={form.phone} onChange={(e) => set("phone", e.target.value)} /></div>
                </div>
                <div className="form-group"><label className="form-label">Address</label><input className="form-input" placeholder="Street, City, State" value={form.address} onChange={(e) => set("address", e.target.value)} /></div>
                {error && <p className="form-error">{error}</p>}
                <div className="modal-actions">
                    <button className="btn-secondary" onClick={onClose}>Cancel</button>
                    <button className="btn-primary" onClick={handleSubmit} disabled={loading}>{loading ? "Saving…" : isEdit ? "Save Changes" : "Create Supplier"}</button>
                </div>
            </motion.div>
        </motion.div>
    );
}

function SupplierDetail({ supplier, onClose, onEdit }: { supplier: Supplier; onClose: () => void; onEdit: () => void }) {
    return (
        <motion.div className="supplier-detail-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.div className="supplier-detail-panel" initial={{ x: 420 }} animate={{ x: 0 }} exit={{ x: 420 }} transition={{ type: "spring", damping: 28, stiffness: 220 }} onClick={(e) => e.stopPropagation()}>
                <div className="supplier-detail-header">
                    <div>
                        <h3 style={{ margin: 0, fontSize: "1.0625rem", fontWeight: 700, color: "var(--dash-text)" }}>{supplier.name}</h3>
                        <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--dash-text-muted)" }}>{supplier.contact_name || "No contact"}</p>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                        <button className="icon-btn edit" onClick={onEdit}><Edit2 size={14} /></button>
                        <button className="close-btn" onClick={onClose}><X size={18} /></button>
                    </div>
                </div>
                <div className="supplier-detail-body">
                    <p className="detail-section-title">Contact Info</p>
                    <div className="detail-info-grid">
                        <div className="detail-info-item"><span className="detail-info-label">Email</span><span className="detail-info-value">{supplier.email || "—"}</span></div>
                        <div className="detail-info-item"><span className="detail-info-label">Phone</span><span className="detail-info-value">{supplier.phone || "—"}</span></div>
                        <div className="detail-info-item" style={{ gridColumn: "1 / -1" }}><span className="detail-info-label">Address</span><span className="detail-info-value">{supplier.address || "—"}</span></div>
                    </div>
                    <hr className="detail-divider" />
                    <p className="detail-section-title">Procurement Summary</p>
                    <div className="detail-info-grid">
                        <div className="detail-info-item"><span className="detail-info-label">Total Orders</span><span className="detail-info-value">{supplier.total_orders ?? 0}</span></div>
                        <div className="detail-info-item"><span className="detail-info-label">Total Paid</span><span className="detail-info-value">₹{(supplier.total_amount_paid ?? 0).toLocaleString("en-IN")}</span></div>
                        <div className="detail-info-item"><span className="detail-info-label">Outstanding</span><span className="detail-info-value" style={{ color: (supplier.outstanding_balance ?? 0) > 0 ? "#f43f5e" : "var(--dash-text)" }}>₹{(supplier.outstanding_balance ?? 0).toLocaleString("en-IN")}</span></div>
                    </div>
                </div>
            </motion.div>
        </motion.div>
    );
}

export default function Suppliers() {
    const user = useAuthStore((s: any) => s.user);
    const canManage = user?.isSuperAdmin || user?.builtInRole === "admin" || user?.builtInRole === "manager";

    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [createModal, setCreateModal] = useState(false);
    const [editSupplier, setEditSupplier] = useState<Supplier | null>(null);
    const [detailSupplier, setDetailSupplier] = useState<Supplier | null>(null);
    const [toast, setToast] = useState<Toast | null>(null);
    const [refreshKey, setRefreshKey] = useState(0);

    const showToast = (type: Toast["type"], message: string) => setToast({ type, message });
    const refresh = () => setRefreshKey((k) => k + 1);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        api.get(`/api/suppliers?limit=100`)
            .then((r: any) => { if (!cancelled) { const data = r.data.data?.suppliers || r.data.data; setSuppliers(Array.isArray(data) ? data : []); } })
            .catch(() => { if (!cancelled) setSuppliers([]); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [refreshKey]);

    async function handleDelete(s: Supplier) {
        if (!confirm(`Delete "${s.name}"?`)) return;
        try {
            await api.delete(`/api/suppliers/${s._id}`);
            showToast("success", `"${s.name}" deleted.`);
            refresh();
        } catch (e: any) {
            showToast("error", e?.response?.data?.message ?? "Delete failed.");
        }
    }

    const filtered = search
        ? suppliers.filter((s) => s.name.toLowerCase().includes(search.toLowerCase()) || s.email?.toLowerCase().includes(search.toLowerCase()) || s.phone?.includes(search))
        : suppliers;

    return (
        <div className="suppliers-container">
            <motion.div className="suppliers-header" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}>
                <h1 className="suppliers-title">Suppliers</h1>
                {canManage && <button className="btn-primary" onClick={() => setCreateModal(true)}><Plus size={16} /> New Supplier</button>}
            </motion.div>

            <motion.div className="suppliers-toolbar" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
                <div className="suppliers-search">
                    <Search size={15} className="suppliers-search-icon" />
                    <input placeholder="Search suppliers…" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
            </motion.div>

            {loading ? (
                <div className="suppliers-skeleton">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="supplier-card-skeleton" />)}</div>
            ) : filtered.length === 0 ? (
                <div className="suppliers-empty">
                    <div className="suppliers-empty-icon"><Users2 size={28} /></div>
                    <h3>{search ? "No suppliers found" : "No suppliers yet"}</h3>
                    <p>{search ? "Try adjusting your search." : "Add your first supplier."}</p>
                    {canManage && !search && <button className="btn-primary" style={{ marginTop: 12 }} onClick={() => setCreateModal(true)}><Plus size={15} /> Add Supplier</button>}
                </div>
            ) : (
                <div className="suppliers-grid">
                    {filtered.map((s, idx) => (
                        <motion.div key={s._id} className="supplier-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.05 }} onClick={() => setDetailSupplier(s)}>
                            <div className="supplier-card-header">
                                <div className="supplier-avatar">{s?.name?.charAt(0).toUpperCase()}</div>
                                {canManage && (
                                    <div className="supplier-card-actions" onClick={(e) => e.stopPropagation()}>
                                        <button className="icon-btn edit" onClick={() => setEditSupplier(s)}><Edit2 size={14} /></button>
                                        <button className="icon-btn delete" onClick={() => handleDelete(s)}><Trash2 size={14} /></button>
                                    </div>
                                )}
                            </div>
                            <div>
                                <h3 className="supplier-name">{s.name}</h3>
                                {s.contact_name && <div className="supplier-contact-row"><Users2 size={12} />{s.contact_name}</div>}
                                {s.email && <div className="supplier-contact-row"><Mail size={12} />{s.email}</div>}
                                {s.phone && <div className="supplier-contact-row"><Phone size={12} />{s.phone}</div>}
                                {s.address && <div className="supplier-contact-row"><MapPin size={12} />{s.address}</div>}
                            </div>
                            <div className="supplier-stats-row">
                                <div className="supplier-stat"><span className="supplier-stat-label">Orders</span><span className="supplier-stat-value">{s.total_orders ?? 0}</span></div>
                                <div className="supplier-stat"><span className="supplier-stat-label">Paid</span><span className="supplier-stat-value" style={{ color: "#10b981", fontSize: "0.8125rem" }}>₹{((s.total_amount_paid ?? 0) / 1000).toFixed(0)}K</span></div>
                                <div className="supplier-stat"><span className="supplier-stat-label">Due</span><span className="supplier-stat-value" style={{ color: (s.outstanding_balance ?? 0) > 0 ? "#f43f5e" : "var(--dash-text)", fontSize: "0.8125rem" }}>₹{((s.outstanding_balance ?? 0) / 1000).toFixed(0)}K</span></div>
                            </div>
                        </motion.div>
                    ))}
                </div>
            )}

            <AnimatePresence>
                {(createModal || editSupplier) && (
                    <SupplierModal supplier={editSupplier} onClose={() => { setCreateModal(false); setEditSupplier(null); }} onSuccess={(msg) => { showToast("success", msg); refresh(); }} />
                )}
                {detailSupplier && (
                    <SupplierDetail supplier={detailSupplier} onClose={() => setDetailSupplier(null)} onEdit={() => { setEditSupplier(detailSupplier); setDetailSupplier(null); }} />
                )}
            </AnimatePresence>
            <AnimatePresence>{toast && <ToastNotif toast={toast} onClose={() => setToast(null)} />}</AnimatePresence>
        </div>
    );
}





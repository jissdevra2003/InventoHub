import "./Shops.css";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Store, Plus, MapPin, UserPlus, Trash2, X, CheckCircle, AlertCircle, Users, ShoppingBag, UserMinus } from "lucide-react";
import api from "../../lib/api";
import useAuthStore from "../../stores/authStore";

interface ShopMember { userId: string; name: string; email: string; }
interface Shop { _id: string; name: string; location?: string; market_id: string; members?: ShopMember[]; }
interface TeamMember { _id: string; name: string; email: string; builtInRole: string; }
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

function CreateShopModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: (msg: string) => void }) {
    const [name, setName] = useState("");
    const [location, setLocation] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    async function handleSubmit() {
        if (!name.trim()) { setError("Shop name is required."); return; }
        setLoading(true); setError("");
        try {
            await api.post("/api/shops/create", { name: name.trim(), location: location.trim() || undefined });
            onSuccess(`Shop "${name}" created!`);
            onClose();
        } catch (e: any) {
            setError(e?.response?.data?.message ?? "Failed to create shop.");
        } finally { setLoading(false); }
    }

    return (
        <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.div className="modal" initial={{ opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <div><h3 className="modal-title">New Shop</h3><p className="modal-subtitle">Create a new store outlet</p></div>
                    <button className="close-btn" onClick={onClose}><X size={18} /></button>
                </div>
                <div className="form-group"><label className="form-label">Shop Name *</label><input className="form-input" placeholder="e.g. Main Street Store" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></div>
                <div className="form-group"><label className="form-label">Location</label><input className="form-input" placeholder="e.g. 123 Main St, Mumbai" value={location} onChange={(e) => setLocation(e.target.value)} /></div>
                {error && <p className="form-error">{error}</p>}
                <div className="modal-actions">
                    <button className="btn-secondary" onClick={onClose}>Cancel</button>
                    <button className="btn-primary" onClick={handleSubmit} disabled={loading}>{loading ? "Creating…" : "Create Shop"}</button>
                </div>
            </motion.div>
        </motion.div>
    );
}

function AssignUserModal({ shop, teamMembers, onClose, onSuccess }: { shop: Shop; teamMembers: TeamMember[]; onClose: () => void; onSuccess: (msg: string) => void }) {
    const [userId, setUserId] = useState(teamMembers[0]?._id ?? "");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    async function handleSubmit() {
        if (!userId) { setError("Select a team member."); return; }
        setLoading(true); setError("");
        try {
            await api.post(`/api/shops/${shop._id}/assign-user`, { userId });
            onSuccess("User assigned to shop!");
            onClose();
        } catch (e: any) {
            setError(e?.response?.data?.message ?? "Failed to assign user.");
        } finally { setLoading(false); }
    }

    return (
        <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.div className="modal" initial={{ opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <div><h3 className="modal-title">Assign Team Member</h3><p className="modal-subtitle">Assign to: {shop.name}</p></div>
                    <button className="close-btn" onClick={onClose}><X size={18} /></button>
                </div>
                <div className="form-group">
                    <label className="form-label">Select Member</label>
                    {teamMembers.length === 0 ? (
                        <p style={{ color: "var(--dash-text-muted)", fontSize: "0.875rem" }}>No team members available.</p>
                    ) : (
                        <select className="form-select" value={userId} onChange={(e) => setUserId(e.target.value)}>
                            {teamMembers.map((m) => <option key={m._id} value={m._id}>{m.name} ({m.email})</option>)}
                        </select>
                    )}
                </div>
                {error && <p className="form-error">{error}</p>}
                <div className="modal-actions">
                    <button className="btn-secondary" onClick={onClose}>Cancel</button>
                    <button className="btn-primary" onClick={handleSubmit} disabled={loading || teamMembers.length === 0}>{loading ? "Assigning…" : "Assign Member"}</button>
                </div>
            </motion.div>
        </motion.div>
    );
}

export default function Shops() {
    const user = useAuthStore((s: any) => s.user);
    const canCreate = user?.isSuperAdmin || user?.builtInRole === "admin";
    const canDelete  = user?.isSuperAdmin;
    const canAssign  = user?.isSuperAdmin || user?.builtInRole === "admin";

    const [shops, setShops] = useState<Shop[]>([]);
    const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
    const [loading, setLoading] = useState(true);
    const [createModal, setCreateModal] = useState(false);
    const [assignModal, setAssignModal] = useState<Shop | null>(null);
    const [toast, setToast] = useState<Toast | null>(null);
    const [refreshKey, setRefreshKey] = useState(0);

    const showToast = (type: Toast["type"], message: string) => setToast({ type, message });
    const refresh = () => setRefreshKey((k) => k + 1);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        api.get("/api/shops")
            .then((r: any) => { if (!cancelled) { const data = r.data.data?.shops || r.data.data; setShops(Array.isArray(data) ? data : []); } })
            .catch(() => { if (!cancelled) setShops([]); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [refreshKey]);

    useEffect(() => {
        api.get("/api/users/listUsers?limit=100")
            .then((r: any) => setTeamMembers(r.data.data?.users || []))
            .catch(() => {});
    }, []);

    async function handleDelete(shop: Shop) {
        if (!confirm(`Delete "${shop.name}"?`)) return;
        try {
            await api.delete(`/api/shops/${shop._id}`);
            showToast("success", `"${shop.name}" deleted.`);
            refresh();
        } catch (e: any) {
            showToast("error", e?.response?.data?.message ?? "Delete failed.");
        }
    }

    async function handleRemoveUser(shop: Shop, userId: string, userName: string) {
        try {
            await api.patch(`/api/shops/${shop._id}/remove-user`, { userId });
            showToast("success", `${userName} removed from ${shop.name}.`);
            refresh();
        } catch (e: any) {
            showToast("error", e?.response?.data?.message ?? "Remove failed.");
        }
    }

    const totalMembers = shops.reduce((acc, s) => acc + (s.members?.length ?? 0), 0);

    return (
        <div className="shops-container">
            <motion.div className="shops-header" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}>
                <h1 className="shops-title">Shops</h1>
                {canCreate && <button className="btn-primary" onClick={() => setCreateModal(true)}><Plus size={16} /> New Shop</button>}
            </motion.div>

            {!loading && (
                <motion.div className="shops-stats-row" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
                    {[
                        { label: "Total Shops", value: shops.length, icon: ShoppingBag, color: "#6366f1" },
                        { label: "Active Members", value: totalMembers, icon: Users, color: "#10b981" },
                        { label: "Unassigned", value: shops.filter((s) => !s.members?.length).length, icon: Store, color: "#f59e0b" },
                    ].map(({ label, value, icon: Icon, color }) => (
                        <div key={label} className="shop-stat-card">
                            <div className="shop-stat-icon" style={{ background: `${color}18` }}><Icon size={20} style={{ color }} /></div>
                            <div className="shop-stat-info"><h4>{label}</h4><p>{value}</p></div>
                        </div>
                    ))}
                </motion.div>
            )}

            {loading ? (
                <div className="shops-skeleton">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="shop-card-skeleton" />)}</div>
            ) : shops.length === 0 ? (
                <div className="shops-empty">
                    <div className="shops-empty-icon"><Store size={28} /></div>
                    <h3>No shops yet</h3>
                    <p>Create your first store outlet to get started.</p>
                    {canCreate && <button className="btn-primary" style={{ marginTop: 12 }} onClick={() => setCreateModal(true)}><Plus size={15} /> Create Shop</button>}
                </div>
            ) : (
                <div className="shops-grid">
                    {shops.map((shop, idx) => (
                        <motion.div key={shop._id} className="shop-card" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.06 }}>
                            <div className="shop-card-header">
                                <div className="shop-card-icon"><Store size={22} /></div>
                                <div className="shop-card-actions">
                                    {canAssign && <button className="icon-btn assign" title="Assign Member" onClick={() => setAssignModal(shop)}><UserPlus size={14} /></button>}
                                    {canDelete && <button className="icon-btn delete" title="Delete Shop" onClick={() => handleDelete(shop)}><Trash2 size={14} /></button>}
                                </div>
                            </div>
                            <div className="shop-card-body">
                                <h3 className="shop-card-name">{shop.name}</h3>
                                <p className="shop-card-location"><MapPin size={13} />{shop.location || "No location set"}</p>
                                <hr className="shop-card-divider" />
                                <p className="shop-card-members-title">Team Members ({shop.members?.length ?? 0})</p>
                                {(!shop.members || shop.members.length === 0) ? (
                                    <p style={{ fontSize: "0.8125rem", color: "var(--dash-text-muted)", margin: "0 0 8px" }}>No members assigned yet.</p>
                                ) : (
                                    shop.members.slice(0, 3).map((m) => (
                                        <div key={m.userId} className="shop-member-item">
                                            <div className="shop-member-info">
                                                <div className="shop-member-avatar">{m.name?.charAt(0).toUpperCase()}</div>
                                                <div><div className="shop-member-name">{m.name}</div><div className="shop-member-email">{m.email}</div></div>
                                            </div>
                                            {canAssign && <button className="shop-member-remove" title="Remove" onClick={() => handleRemoveUser(shop, m.userId, m.name)}><UserMinus size={14} /></button>}
                                        </div>
                                    ))
                                )}
                                {canAssign && <button className="shop-card-add-member" onClick={() => setAssignModal(shop)}><UserPlus size={14} /> Assign Member</button>}
                            </div>
                        </motion.div>
                    ))}
                </div>
            )}

            <AnimatePresence>
                {createModal && <CreateShopModal onClose={() => setCreateModal(false)} onSuccess={(msg) => { showToast("success", msg); refresh(); }} />}
                {assignModal && <AssignUserModal shop={assignModal} teamMembers={teamMembers} onClose={() => setAssignModal(null)} onSuccess={(msg) => { showToast("success", msg); refresh(); setAssignModal(null); }} />}
            </AnimatePresence>
            <AnimatePresence>{toast && <ToastNotif toast={toast} onClose={() => setToast(null)} />}</AnimatePresence>
        </div>
    );
}





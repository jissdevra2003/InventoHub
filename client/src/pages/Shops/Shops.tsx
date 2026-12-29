import "./Shops.css";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Store, Plus, MapPin, UserPlus, Trash2, X, CheckCircle, AlertCircle, Edit2, UserMinus, Phone } from "lucide-react";
import api from "../../lib/api";
import useAuthStore from "../../stores/authStore";

interface Shop {
  _id: string;
  name: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  contact_number?: string;
  contact_email?: string;
  market_id: string;
  isActive?: boolean;
}
interface TeamMember {
  id?: string;
  _id?: string;
  name: string;
  email: string;
  role?: string;
  assignedShops_id?: { id: string; name: string }[];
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

function ShopFormModal({ shop, onClose, onSuccess }: { shop?: Shop | null; onClose: () => void; onSuccess: (msg: string) => void }) {
  const isEdit = Boolean(shop);
  const [form, setForm] = useState({
    name: shop?.name ?? "",
    address: shop?.address ?? "",
    city: shop?.city ?? "",
    state: shop?.state ?? "",
    postal_code: shop?.postal_code ?? "",
    contact_number: shop?.contact_number ?? "",
    contact_email: shop?.contact_email ?? "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function handleSubmit() {
    if (!form.name.trim()) { setError("Shop name is required."); return; }
    setLoading(true); setError("");
    try {
      const payload: Record<string, string> = { name: form.name.trim() };
      for (const k of ["address", "city", "state", "postal_code", "contact_number", "contact_email"] as const) {
        if (form[k].trim()) payload[k] = form[k].trim();
      }
      if (isEdit) {
        await api.patch(`/api/shops/${shop!._id}`, payload);
      } else {
        await api.post("/api/shops/create", payload);
      }
      onSuccess(isEdit ? "Shop updated!" : `Shop "${form.name.trim()}" created!`);
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? "Failed to save shop.");
    } finally { setLoading(false); }
  }

  return (
    <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="modal modal-wide" initial={{ opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title">{isEdit ? "Edit Shop" : "New Shop"}</h3>
            <p className="modal-subtitle">{isEdit ? "Update branch / warehouse details" : "Create a new store or warehouse"}</p>
          </div>
          <button className="close-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="form-group">
          <label className="form-label">Shop Name *</label>
          <input className="form-input" placeholder="e.g. Main Branch" value={form.name} onChange={(e) => set("name", e.target.value)} autoFocus />
        </div>
        <div className="form-group">
          <label className="form-label">Address</label>
          <input className="form-input" placeholder="e.g. 123 Market Road" value={form.address} onChange={(e) => set("address", e.target.value)} />
        </div>
        <div className="form-row">
          <div className="form-group"><label className="form-label">City</label><input className="form-input" value={form.city} onChange={(e) => set("city", e.target.value)} /></div>
          <div className="form-group"><label className="form-label">State</label><input className="form-input" value={form.state} onChange={(e) => set("state", e.target.value)} /></div>
          <div className="form-group"><label className="form-label">Postal Code</label><input className="form-input" placeholder="e.g. 456001" value={form.postal_code} onChange={(e) => set("postal_code", e.target.value)} /></div>
        </div>
        <div className="form-row">
          <div className="form-group"><label className="form-label">Contact Phone</label><input className="form-input" placeholder="e.g. 9876543210" value={form.contact_number} onChange={(e) => set("contact_number", e.target.value)} /></div>
          <div className="form-group"><label className="form-label">Contact Email</label><input className="form-input" type="email" value={form.contact_email} onChange={(e) => set("contact_email", e.target.value)} /></div>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSubmit} disabled={loading}>{loading ? "Saving…" : isEdit ? "Save Changes" : "Create Shop"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function AssignUserModal({ shop, teamMembers, onClose, onSuccess }: { shop: Shop; teamMembers: TeamMember[]; onClose: () => void; onSuccess: (msg: string) => void }) {
  const [email, setEmail] = useState(teamMembers[0]?.email ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit() {
    if (!email) { setError("Select a team member."); return; }
    setLoading(true); setError("");
    try {
      await api.post(`/api/shops/${shop._id}/assign-user`, { email });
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
            <select className="form-select" value={email} onChange={(e) => setEmail(e.target.value)}>
              {teamMembers.map((m) => <option key={m.email} value={m.email}>{m.name} ({m.email})</option>)}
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
  const user = useAuthStore((s) => s.user);
  const canManage = Boolean(user?.isSuperAdmin || user?.builtInRole === "admin");

  const [shops, setShops] = useState<Shop[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [formModal, setFormModal] = useState<{ open: boolean; shop: Shop | null }>({ open: false, shop: null });
  const [assignShop, setAssignShop] = useState<Shop | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const showToast = (type: Toast["type"], message: string) => setToast({ type, message });
  const refresh = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    setLoading(true);
    api.get("/api/shops")
      .then((r) => setShops((r.data.data || []).filter((s: Shop) => s.isActive !== false)))
      .catch(() => setShops([]))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  useEffect(() => {
    if (!canManage) return;
    api.get("/api/users/listUsers?limit=100")
      .then((r) => setTeamMembers(r.data.data?.users || []))
      .catch(() => setTeamMembers([]));
  }, [canManage, refreshKey]);

  async function handleRemoveUser(shopId: string, email: string) {
    try {
      await api.patch(`/api/shops/${shopId}/remove-user`, { email });
      showToast("success", "Member removed from shop.");
      refresh();
    } catch (e: any) {
      showToast("error", e?.response?.data?.message ?? "Failed to remove user.");
    }
  }

  async function handleDelete(shop: Shop) {
    if (!confirm(`Deactivate shop "${shop.name}"?`)) return;
    try {
      await api.delete(`/api/shops/${shop._id}`);
      showToast("success", `Shop "${shop.name}" deactivated.`);
      refresh();
    } catch (e: any) {
      showToast("error", e?.response?.data?.message ?? "Failed to delete shop.");
    }
  }

  return (
    <div className="shops-container">
      <motion.div className="shops-header" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="shops-title">Shops & Locations</h1>
        {canManage && (
          <button className="btn-primary" onClick={() => setFormModal({ open: true, shop: null })}>
            <Plus size={16} /> New Shop
          </button>
        )}
      </motion.div>

      {loading ? (
        <div className="shops-grid">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton-card" />)}</div>
      ) : shops.length === 0 ? (
        <div className="shops-empty">
          <div className="shops-empty-icon"><Store size={30} /></div>
          <h3>No shops yet</h3>
          <p>Create your first store or warehouse location.</p>
          {canManage && <button className="btn-primary" style={{ marginTop: 12 }} onClick={() => setFormModal({ open: true, shop: null })}><Plus size={15} /> New Shop</button>}
        </div>
      ) : (
        <div className="shops-grid">
          {shops.map((shop) => {
            const members = teamMembers.filter((m) => (m.assignedShops_id || []).some((s) => s.id === shop._id));
            const locText = [shop.address, shop.city, shop.state].filter(Boolean).join(", ");
            return (
              <motion.div key={shop._id} className="shop-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                <div className="shop-card-header">
                  <div className="shop-card-icon"><Store size={20} /></div>
                  <div style={{ flex: 1 }}>
                    <h3 className="shop-card-name">{shop.name}</h3>
                    {locText && <p className="shop-card-location"><MapPin size={12} /> {locText}</p>}
                    {shop.contact_number && <p className="shop-card-location"><Phone size={12} /> {shop.contact_number}</p>}
                  </div>
                </div>

                {members.length > 0 && (
                  <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }}>
                    <span style={{ fontSize: "0.7rem", textTransform: "uppercase", color: "var(--dash-text-muted)", fontWeight: 700 }}>Assigned Team</span>
                    {members.map((m) => (
                      <div key={m.email} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.8rem", color: "var(--dash-text)" }}>
                        <span>{m.name} ({m.email})</span>
                        {canManage && m.email !== user?.email && (
                          <button className="action-btn delete" title="Remove from shop" onClick={() => handleRemoveUser(shop._id, m.email)}>
                            <UserMinus size={13} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {canManage && (
                  <div className="shop-card-actions">
                    <button className="btn-secondary" onClick={() => setFormModal({ open: true, shop })}><Edit2 size={14} /> Edit</button>
                    <button className="btn-secondary" onClick={() => setAssignShop(shop)}><UserPlus size={14} /> Assign</button>
                    <button className="btn-danger" onClick={() => handleDelete(shop)}><Trash2 size={14} /></button>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      <AnimatePresence>
        {formModal.open && <ShopFormModal shop={formModal.shop} onClose={() => setFormModal({ open: false, shop: null })} onSuccess={(msg) => { showToast("success", msg); refresh(); }} />}
        {assignShop && <AssignUserModal shop={assignShop} teamMembers={teamMembers} onClose={() => setAssignShop(null)} onSuccess={(msg) => { showToast("success", msg); refresh(); }} />}
      </AnimatePresence>
      <AnimatePresence>{toast && <ToastNotif toast={toast} onClose={() => setToast(null)} />}</AnimatePresence>
    </div>
  );
}

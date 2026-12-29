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
  IndianRupee,
  ClipboardList,
} from "lucide-react";
import api from "../../lib/api";
import useAuthStore from "../../stores/authStore";

interface Supplier {
  _id: string;
  company_name: string;
  contact_name?: string;
  email?: string;
  contact_number?: string;
  address?: string;
  city?: string;
  state?: string;
  supplier_type?: string;
  payment_terms?: string;
  lead_time?: number;
  total_purchased?: number;
  total_paid?: number;
  outstanding_balance?: number;
  bills_count?: number;
}
interface POItemBrief { _id: string; purchase_number: string; total_amount: number; status: string; createdAt: string; }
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
    company_name: supplier?.company_name ?? "",
    contact_name: supplier?.contact_name ?? "",
    email: supplier?.email ?? "",
    contact_number: supplier?.contact_number ?? "",
    address: supplier?.address ?? "",
    city: supplier?.city ?? "",
    supplier_type: supplier?.supplier_type ?? "Wholesaler",
    payment_terms: supplier?.payment_terms ?? "Due on Receipt",
    lead_time: supplier?.lead_time?.toString() ?? "0",
    opening_balance: "0",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function handleSubmit() {
    if (!form.company_name.trim()) { setError("Company name is required."); return; }
    if (!form.email.trim() && !form.contact_number.trim()) { setError("Provide at least an email or contact number."); return; }
    setLoading(true); setError("");
    try {
      const payload: Record<string, any> = {
        company_name: form.company_name.trim(),
        supplier_type: form.supplier_type,
        payment_terms: form.payment_terms,
        lead_time: parseInt(form.lead_time, 10) || 0,
      };
      if (form.contact_name.trim()) payload.contact_name = form.contact_name.trim();
      if (form.email.trim()) payload.email = form.email.trim();
      if (form.contact_number.trim()) payload.contact_number = form.contact_number.trim();
      if (form.address.trim()) payload.address = form.address.trim();
      if (form.city.trim()) payload.city = form.city.trim();

      if (isEdit) {
        await api.patch(`/api/suppliers/${supplier!._id}`, payload);
      } else {
        payload.opening_balance = parseFloat(form.opening_balance) || 0;
        await api.post("/api/suppliers", payload);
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
            <p className="modal-subtitle">{isEdit ? "Update supplier details" : "Add a market-wide vendor"}</p>
          </div>
          <button className="close-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="form-row">
          <div className="form-group"><label className="form-label">Company Name *</label><input className="form-input" placeholder="e.g. Global Supply Co." value={form.company_name} onChange={(e) => set("company_name", e.target.value)} autoFocus /></div>
          <div className="form-group"><label className="form-label">Contact Person</label><input className="form-input" value={form.contact_name} onChange={(e) => set("contact_name", e.target.value)} /></div>
        </div>
        <div className="form-row">
          <div className="form-group"><label className="form-label">Email</label><input className="form-input" type="email" placeholder="supplier@example.com" value={form.email} onChange={(e) => set("email", e.target.value)} /></div>
          <div className="form-group"><label className="form-label">Phone</label><input className="form-input" placeholder="9876543210" value={form.contact_number} onChange={(e) => set("contact_number", e.target.value)} /></div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Supplier Type</label>
            <select className="form-select" value={form.supplier_type} onChange={(e) => set("supplier_type", e.target.value)}>
              {["Manufacturer", "Wholesaler", "Distributor", "Retailer", "Service Provider"].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Payment Terms</label>
            <select className="form-select" value={form.payment_terms} onChange={(e) => set("payment_terms", e.target.value)}>
              {["Due on Receipt", "Net 15", "Net 30", "Net 60"].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        </div>
        <div className="form-row">
          <div className="form-group"><label className="form-label">Lead Time (days)</label><input className="form-input" type="number" min={0} value={form.lead_time} onChange={(e) => set("lead_time", e.target.value)} /></div>
          {!isEdit && <div className="form-group"><label className="form-label">Opening Balance (₹)</label><input className="form-input" type="number" min={0} step={0.01} value={form.opening_balance} onChange={(e) => set("opening_balance", e.target.value)} /></div>}
        </div>
        <div className="form-row">
          <div className="form-group"><label className="form-label">Address</label><input className="form-input" value={form.address} onChange={(e) => set("address", e.target.value)} /></div>
          <div className="form-group"><label className="form-label">City</label><input className="form-input" value={form.city} onChange={(e) => set("city", e.target.value)} /></div>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSubmit} disabled={loading}>{loading ? "Saving…" : isEdit ? "Save Changes" : "Create Supplier"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function PaymentModal({ supplier, onClose, onSuccess }: { supplier: Supplier; onClose: () => void; onSuccess: (msg: string) => void }) {
  const [amount, setAmount] = useState((supplier.outstanding_balance ?? 0).toString());
  const [method, setMethod] = useState("bank_transfer");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit() {
    const num = parseFloat(amount);
    if (!num || num <= 0) { setError("Enter a valid positive amount."); return; }
    setLoading(true); setError("");
    try {
      await api.post(`/api/suppliers/${supplier._id}/payments`, { amount: num, method, notes: notes.trim() || undefined });
      onSuccess(`Recorded payment of ₹${num.toLocaleString("en-IN")}`);
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? "Payment failed.");
    } finally { setLoading(false); }
  }

  return (
    <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="modal" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div><h3 className="modal-title">Record Payment</h3><p className="modal-subtitle">{supplier.company_name} · Due: ₹{(supplier.outstanding_balance ?? 0).toLocaleString("en-IN")}</p></div>
          <button className="close-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="form-group"><label className="form-label">Amount (₹) *</label><input className="form-input" type="number" min={0.01} step={0.01} value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></div>
        <div className="form-group">
          <label className="form-label">Method</label>
          <select className="form-select" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="upi">UPI</option>
            <option value="cash">Cash</option>
            <option value="card">Card</option>
            <option value="cheque">Cheque</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div className="form-group"><label className="form-label">Notes</label><input className="form-input" placeholder="Reference / note…" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSubmit} disabled={loading}>{loading ? "Saving…" : "Record Payment"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function HistoryModal({ supplier, onClose }: { supplier: Supplier; onClose: () => void }) {
  const [orders, setOrders] = useState<POItemBrief[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/api/purchase-orders?supplierId=${supplier._id}&limit=50`)
      .then((r) => setOrders(r.data.data?.purchaseOrders || []))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, [supplier._id]);

  return (
    <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="modal modal-wide" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div><h3 className="modal-title">Purchase History</h3><p className="modal-subtitle">{supplier.company_name}</p></div>
          <button className="close-btn" onClick={onClose}><X size={18} /></button>
        </div>
        {loading ? (
          <p style={{ color: "var(--dash-text-muted)" }}>Loading orders…</p>
        ) : orders.length === 0 ? (
          <p style={{ color: "var(--dash-text-muted)" }}>No purchase orders for this supplier yet.</p>
        ) : (
          <table className="products-table" style={{ width: "100%" }}>
            <thead><tr><th>PO #</th><th>Status</th><th>Total</th><th>Date</th></tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o._id}>
                  <td style={{ fontFamily: "JetBrains Mono, monospace" }}>{o.purchase_number}</td>
                  <td>{o.status.replace(/_/g, " ")}</td>
                  <td>₹{(o.total_amount ?? 0).toLocaleString("en-IN")}</td>
                  <td>{new Date(o.createdAt).toLocaleDateString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </motion.div>
    </motion.div>
  );
}

export default function Suppliers() {
  const user = useAuthStore((s) => s.user);
  const canManage = Boolean(user?.isSuperAdmin || user?.builtInRole === "admin" || user?.builtInRole === "manager");

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<{ open: boolean; supplier: Supplier | null }>({ open: false, supplier: null });
  const [paySupplier, setPaySupplier] = useState<Supplier | null>(null);
  const [historySupplier, setHistorySupplier] = useState<Supplier | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const showToast = (type: Toast["type"], message: string) => setToast({ type, message });
  const refresh = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    setLoading(true);
    const qs = search.trim() ? `&search=${encodeURIComponent(search.trim())}` : "";
    api.get(`/api/suppliers?limit=50${qs}`)
      .then((r) => setSuppliers(r.data.data?.suppliers || []))
      .catch(() => setSuppliers([]))
      .finally(() => setLoading(false));
  }, [search, refreshKey]);

  async function handleDelete(s: Supplier) {
    if (!confirm(`Delete supplier "${s.company_name}"?`)) return;
    try {
      await api.delete(`/api/suppliers/${s._id}`);
      showToast("success", "Supplier deleted.");
      refresh();
    } catch (e: any) {
      showToast("error", e?.response?.data?.message ?? "Cannot delete supplier.");
    }
  }

  return (
    <div className="suppliers-container">
      <motion.div className="suppliers-header" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="suppliers-title">Suppliers</h1>
        {canManage && (
          <button className="btn-primary" onClick={() => setModal({ open: true, supplier: null })}>
            <Plus size={16} /> New Supplier
          </button>
        )}
      </motion.div>

      <div className="suppliers-search-bar" style={{ marginBottom: 16 }}>
        <div className="search-input-wrap" style={{ position: "relative", maxWidth: 340 }}>
          <Search size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--dash-text-muted)" }} />
          <input className="form-input" style={{ paddingLeft: 36 }} placeholder="Search suppliers…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {loading ? (
        <div className="suppliers-grid">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton-card" />)}</div>
      ) : suppliers.length === 0 ? (
        <div className="suppliers-empty">
          <div className="suppliers-empty-icon"><Users2 size={28} /></div>
          <h3>No suppliers found</h3>
          <p>Add suppliers to start creating purchase orders.</p>
        </div>
      ) : (
        <div className="suppliers-grid">
          {suppliers.map((s) => (
            <motion.div key={s._id} className="supplier-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              <div className="supplier-card-header">
                <div>
                  <h3 className="supplier-name">{s.company_name}</h3>
                  <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--dash-text-muted)" }}>
                    {s.supplier_type || "Wholesaler"}{s.lead_time ? ` · ${s.lead_time}d lead time` : ""}
                  </p>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: "0.8rem", color: "var(--dash-text-muted)", margin: "10px 0" }}>
                {s.email && <span style={{ display: "flex", alignItems: "center", gap: 6 }}><Mail size={12} /> {s.email}</span>}
                {s.contact_number && <span style={{ display: "flex", alignItems: "center", gap: 6 }}><Phone size={12} /> {s.contact_number}</span>}
                {(s.address || s.city) && (
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <MapPin size={12} /> {[s.address, s.city].filter(Boolean).join(", ")}
                  </span>
                )}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", padding: "8px 0", borderTop: "1px solid var(--dash-border)" }}>
                <span style={{ color: "var(--dash-text-muted)" }}>Outstanding</span>
                <strong style={{ color: (s.outstanding_balance ?? 0) > 0 ? "#fb7185" : "#34d399" }}>
                  ₹{(s.outstanding_balance ?? 0).toLocaleString("en-IN")}
                </strong>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                <button className="btn-secondary" onClick={() => setHistorySupplier(s)}><ClipboardList size={13} /> History</button>
                {canManage && (s.outstanding_balance ?? 0) > 0 && (
                  <button className="btn-primary" style={{ background: "linear-gradient(135deg,#10b981,#059669)" }} onClick={() => setPaySupplier(s)}>
                    <IndianRupee size={13} /> Pay
                  </button>
                )}
                {canManage && (
                  <>
                    <button className="btn-secondary" onClick={() => setModal({ open: true, supplier: s })}><Edit2 size={13} /></button>
                    <button className="btn-danger" onClick={() => handleDelete(s)}><Trash2 size={13} /></button>
                  </>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {modal.open && <SupplierModal supplier={modal.supplier} onClose={() => setModal({ open: false, supplier: null })} onSuccess={(msg) => { showToast("success", msg); refresh(); }} />}
        {paySupplier && <PaymentModal supplier={paySupplier} onClose={() => setPaySupplier(null)} onSuccess={(msg) => { showToast("success", msg); refresh(); }} />}
        {historySupplier && <HistoryModal supplier={historySupplier} onClose={() => setHistorySupplier(null)} />}
      </AnimatePresence>
      <AnimatePresence>{toast && <ToastNotif toast={toast} onClose={() => setToast(null)} />}</AnimatePresence>
    </div>
  );
}

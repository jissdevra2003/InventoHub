import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Building2, Save, CheckCircle, AlertCircle, ShieldAlert } from "lucide-react";
import useAuthStore from "../../stores/authStore";

export default function Settings() {
  const { user, market, updateMarket } = useAuthStore();
  const isSuperAdmin = Boolean(user?.isSuperAdmin);

  const [form, setForm] = useState({
    market_name: market?.market_name || market?.name || "",
    market_phone: market?.market_phone || "",
    industryType: market?.industryType || "",
    gstNumber: market?.gstNumber || "",
    address: market?.address || "",
    city: market?.city || "",
    state: market?.state || "",
    country: market?.country || "India",
    postal_code: market?.postal_code || "",
    currency: market?.currency || "INR",
    timezone: market?.timezone || "Asia/Kolkata",
  });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  useEffect(() => {
    if (market) {
      setForm((prev) => ({
        ...prev,
        market_name: market.market_name || market.name || prev.market_name,
        market_phone: market.market_phone || prev.market_phone,
        industryType: market.industryType || prev.industryType,
        gstNumber: market.gstNumber || prev.gstNumber,
        address: market.address || prev.address,
        city: market.city || prev.city,
        state: market.state || prev.state,
        country: market.country || prev.country,
        postal_code: market.postal_code || prev.postal_code,
        currency: market.currency || prev.currency,
        timezone: market.timezone || prev.timezone,
      }));
    }
  }, [market]);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setSaving(true);
    setToast(null);
    try {
      const payload: Record<string, string> = {};
      for (const [key, value] of Object.entries(form)) {
        if (value.trim()) payload[key] = value.trim();
      }
      await updateMarket(payload);
      setToast({ type: "success", message: "Organization settings saved." });
    } catch (err: any) {
      setToast({
        type: "error",
        message: err?.response?.data?.message || "Failed to update settings.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ padding: "24px", maxWidth: 820 }}>
      <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--dash-text)", margin: 0, display: "flex", alignItems: "center", gap: 10 }}>
          <Building2 size={22} color="#818cf8" /> Organization Settings
        </h1>
        <p style={{ color: "var(--dash-text-muted)", fontSize: "0.875rem", margin: "4px 0 0" }}>
          Manage your business profile, locale, and tax details.
        </p>
      </motion.div>

      {!isSuperAdmin && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderRadius: 10, background: "rgba(245, 158, 11, 0.12)", border: "1px solid rgba(245, 158, 11, 0.3)", color: "#fbbf24", marginBottom: 16, fontSize: "0.85rem" }}>
          <ShieldAlert size={16} /> Only the Organization Owner (SuperAdmin) can update market settings.
        </div>
      )}

      <motion.form
        onSubmit={handleSubmit}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        style={{ background: "var(--dash-surface)", border: "1px solid var(--dash-border)", borderRadius: 14, padding: 24, display: "flex", flexDirection: "column", gap: 16 }}
      >
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Business / Market Name</label>
            <input className="form-input" value={form.market_name} onChange={(e) => set("market_name", e.target.value)} disabled={!isSuperAdmin} />
          </div>
          <div className="form-group">
            <label className="form-label">Phone</label>
            <input className="form-input" value={form.market_phone} onChange={(e) => set("market_phone", e.target.value)} disabled={!isSuperAdmin} placeholder="e.g. 9876543210" />
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Industry Type</label>
            <input className="form-input" value={form.industryType} onChange={(e) => set("industryType", e.target.value)} disabled={!isSuperAdmin} placeholder="e.g. Retail, Wholesale, Electronics" />
          </div>
          <div className="form-group">
            <label className="form-label">GST / Tax ID (optional)</label>
            <input className="form-input" value={form.gstNumber} onChange={(e) => set("gstNumber", e.target.value)} disabled={!isSuperAdmin} />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Address</label>
          <input className="form-input" value={form.address} onChange={(e) => set("address", e.target.value)} disabled={!isSuperAdmin} />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label">City</label>
            <input className="form-input" value={form.city} onChange={(e) => set("city", e.target.value)} disabled={!isSuperAdmin} />
          </div>
          <div className="form-group">
            <label className="form-label">State</label>
            <input className="form-input" value={form.state} onChange={(e) => set("state", e.target.value)} disabled={!isSuperAdmin} />
          </div>
          <div className="form-group">
            <label className="form-label">Postal Code</label>
            <input className="form-input" value={form.postal_code} onChange={(e) => set("postal_code", e.target.value)} disabled={!isSuperAdmin} />
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Currency</label>
            <input className="form-input" value={form.currency} onChange={(e) => set("currency", e.target.value)} disabled={!isSuperAdmin} />
          </div>
          <div className="form-group">
            <label className="form-label">Timezone</label>
            <input className="form-input" value={form.timezone} onChange={(e) => set("timezone", e.target.value)} disabled={!isSuperAdmin} />
          </div>
        </div>

        {toast && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.85rem", color: toast.type === "success" ? "#34d399" : "#fb7185" }}>
            {toast.type === "success" ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
            {toast.message}
          </div>
        )}

        {isSuperAdmin && (
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? "Saving…" : "Save Settings"}
            </button>
          </div>
        )}
      </motion.form>
    </div>
  );
}

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Building2,
  Edit3,
  Save,
  X,
  CheckCircle,
  AlertCircle,
  ShieldAlert,
} from "lucide-react";
import useAuthStore from "../../stores/authStore";
import type { Market } from "../../types/api.types";

type MarketForm = {
  market_name: string;
  market_phone: string;
  industryType: string;
  gstNumber: string;
  address: string;
  city: string;
  state: string;
  country: string;
  postal_code: string;
  currency: string;
  timezone: string;
};

function marketToForm(market: Market | null): MarketForm {
  return {
    market_name: market?.market_name || market?.name || "",
    market_phone: market?.market_phone || "",
    industryType: market?.industryType || "",
    gstNumber: market?.gstNumber || "",
    address: market?.address || "",
    city: market?.city || "",
    state: market?.state || "",
    country: market?.country || "",
    postal_code: market?.postal_code || "",
    currency: market?.currency || "INR",
    timezone: market?.timezone || "Asia/Kolkata",
  };
}

function ReadOnlyField({ label, value }: { label: string; value?: string }) {
  return (
    <div className="form-group">
      <label className="form-label">{label}</label>
      <div
        style={{
          padding: "10px 12px",
          borderRadius: 8,
          border: "1px solid var(--dash-border)",
          background: "rgba(255,255,255,0.02)",
          color: value ? "var(--dash-text)" : "var(--dash-text-muted)",
          fontSize: "0.9rem",
          fontStyle: value ? "normal" : "italic",
          minHeight: 40,
          display: "flex",
          alignItems: "center",
        }}
      >
        {value || "Not set"}
      </div>
    </div>
  );
}

export default function Settings() {
  const { user, market, updateMarket } = useAuthStore();
  const isSuperAdmin = Boolean(user?.isSuperAdmin);

  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState<MarketForm>(() => marketToForm(market));
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setForm(marketToForm(market));
    }
  }, [market, isEditing]);

  const set = (k: keyof MarketForm, v: string) =>
    setForm((f) => ({ ...f, [k]: v }));

  function handleStartEdit() {
    setForm(marketToForm(market));
    setToast(null);
    setIsEditing(true);
  }

  function handleCancel() {
    setForm(marketToForm(market));
    setToast(null);
    setIsEditing(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isSuperAdmin || !isEditing) return;
    setSaving(true);
    setToast(null);
    try {
      const payload: Record<string, string> = {};
      for (const [key, value] of Object.entries(form)) {
        if (value.trim()) payload[key] = value.trim();
      }
      await updateMarket(payload);
      setIsEditing(false);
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
    <div style={{ padding: "24px", maxWidth: 860 }}>
      {/* Header + Edit / Save / Cancel */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          marginBottom: 20,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h1
            style={{
              fontSize: "1.5rem",
              fontWeight: 700,
              color: "var(--dash-text)",
              margin: 0,
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            <Building2 size={22} color="#818cf8" /> Organization Settings
          </h1>
          <p style={{ color: "var(--dash-text-muted)", fontSize: "0.875rem", margin: "4px 0 0" }}>
            Manage your business profile, locale, and tax details.
          </p>
        </div>

        {isSuperAdmin && (
          <div style={{ display: "flex", gap: 10 }}>
            {isEditing ? (
              <>
                <button type="button" className="btn-secondary" onClick={handleCancel} disabled={saving}>
                  <X size={15} /> Cancel
                </button>
                <button type="submit" form="market-settings-form" className="btn-primary" disabled={saving}>
                  <Save size={15} /> {saving ? "Saving…" : "Save Changes"}
                </button>
              </>
            ) : (
              <button type="button" className="btn-primary" onClick={handleStartEdit}>
                <Edit3 size={15} /> Edit Settings
              </button>
            )}
          </div>
        )}
      </motion.div>

      {!isSuperAdmin && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 16px",
            borderRadius: 10,
            background: "rgba(245, 158, 11, 0.12)",
            border: "1px solid rgba(245, 158, 11, 0.3)",
            color: "#fbbf24",
            marginBottom: 16,
            fontSize: "0.85rem",
          }}
        >
          <ShieldAlert size={16} /> Only the Organization Owner (SuperAdmin) can edit market settings.
        </div>
      )}

      {toast && (
        <div
          role={toast.type === "error" ? "alert" : "status"}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "12px 16px",
            borderRadius: 10,
            marginBottom: 16,
            fontSize: "0.85rem",
            color: toast.type === "success" ? "#34d399" : "#fb7185",
            background: toast.type === "success" ? "rgba(16,185,129,0.14)" : "rgba(244,63,94,0.14)",
            border: `1px solid ${toast.type === "success" ? "rgba(16,185,129,0.4)" : "rgba(244,63,94,0.4)"}`,
          }}
        >
          {toast.type === "success" ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
          <span style={{ flex: 1 }}>{toast.message}</span>
        </div>
      )}

      <motion.form
        id="market-settings-form"
        onSubmit={handleSubmit}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          background: "var(--dash-surface)",
          border: "1px solid var(--dash-border)",
          borderRadius: 14,
          padding: 24,
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div className="form-row">
          {isEditing ? (
            <>
              <div className="form-group">
                <label className="form-label">Business / Market Name</label>
                <input className="form-input" value={form.market_name} onChange={(e) => set("market_name", e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Phone</label>
                <input className="form-input" value={form.market_phone} onChange={(e) => set("market_phone", e.target.value)} placeholder="e.g. 9876543210" />
              </div>
            </>
          ) : (
            <>
              <ReadOnlyField label="Business / Market Name" value={form.market_name} />
              <ReadOnlyField label="Phone" value={form.market_phone} />
            </>
          )}
        </div>

        <ReadOnlyField label="Market Email (read-only)" value={market?.market_email || market?.email} />

        <div className="form-row">
          {isEditing ? (
            <>
              <div className="form-group">
                <label className="form-label">Industry Type</label>
                <input className="form-input" value={form.industryType} onChange={(e) => set("industryType", e.target.value)} placeholder="e.g. Retail, Wholesale, Electronics" />
              </div>
              <div className="form-group">
                <label className="form-label">GST / Tax ID (optional)</label>
                <input className="form-input" value={form.gstNumber} onChange={(e) => set("gstNumber", e.target.value)} />
              </div>
            </>
          ) : (
            <>
              <ReadOnlyField label="Industry Type" value={form.industryType} />
              <ReadOnlyField label="GST / Tax ID" value={form.gstNumber} />
            </>
          )}
        </div>

        {isEditing ? (
          <div className="form-group">
            <label className="form-label">Address</label>
            <input className="form-input" value={form.address} onChange={(e) => set("address", e.target.value)} />
          </div>
        ) : (
          <ReadOnlyField label="Address" value={form.address} />
        )}

        <div className="form-row">
          {isEditing ? (
            <>
              <div className="form-group">
                <label className="form-label">City</label>
                <input className="form-input" value={form.city} onChange={(e) => set("city", e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">State</label>
                <input className="form-input" value={form.state} onChange={(e) => set("state", e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Postal Code</label>
                <input className="form-input" value={form.postal_code} onChange={(e) => set("postal_code", e.target.value)} />
              </div>
            </>
          ) : (
            <>
              <ReadOnlyField label="City" value={form.city} />
              <ReadOnlyField label="State" value={form.state} />
              <ReadOnlyField label="Postal Code" value={form.postal_code} />
            </>
          )}
        </div>

        <div className="form-row">
          {isEditing ? (
            <>
              <div className="form-group">
                <label className="form-label">Country</label>
                <input className="form-input" value={form.country} onChange={(e) => set("country", e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Currency</label>
                <input className="form-input" value={form.currency} onChange={(e) => set("currency", e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Timezone</label>
                <input className="form-input" value={form.timezone} onChange={(e) => set("timezone", e.target.value)} />
              </div>
            </>
          ) : (
            <>
              <ReadOnlyField label="Country" value={form.country} />
              <ReadOnlyField label="Currency" value={form.currency} />
              <ReadOnlyField label="Timezone" value={form.timezone} />
            </>
          )}
        </div>
      </motion.form>
    </div>
  );
}

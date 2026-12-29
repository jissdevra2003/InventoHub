import "./Analytics.css";
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    Activity,
    TrendingDown,
    Zap,
    AlertTriangle,
    RefreshCw,
} from "lucide-react";
import api from "../../lib/api";

// ─── Types ──────────────────────────────────────────────────
type AnalyticsTab = "activity" | "purchases" | "shrinkage" | "velocity" | "reorder";

interface LedgerEntry {
    _id: string;
    product_id?: { name: string; sku: string };
    shop_id?: { name: string };
    user_id?: { name: string };
    change_type: string;
    quantity_changed: number;
    previous_stock?: number;
    new_stock?: number;
    reason?: string;
    createdAt: string;
}

interface ShrinkageItem {
    _id: string;
    shopName: string;
    product: string;
    sku: string;
    totalLoss: number;
    entries: number;
}

interface VelocityItem {
    _id: string;
    name: string;
    sku: string;
    totalSold: number;
    rank?: number;
}

interface ReorderItem {
    productId: string;
    name: string;
    sku: string;
    shopName: string;
    currentStock: number;
    dailySalesRate: number;
    daysUntilStockout: number;
    minStock: number;
}

interface Shop { _id: string; name: string; }

// ─── Helpers ────────────────────────────────────────────────
function changeTypeBadge(ct: string) {
    const display = ct.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    return <span className={`change-type-badge ${ct}`}>{display}</span>;
}

// ─── Activity Tab ────────────────────────────────────────────
function ActivityTab({ shops }: { shops: Shop[] }) {
    const [entries, setEntries] = useState<LedgerEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [shopFilter, setShopFilter] = useState("all");
    const [typeFilter, setTypeFilter] = useState("all");

    const fetchActivity = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({ limit: "50" });
            if (shopFilter !== "all") params.set("shopId", shopFilter);
            if (typeFilter !== "all") params.set("changeType", typeFilter);
            const res = await api.get(`/api/stock-ledger/activity?${params}`);
            setEntries(res.data.data?.entries || res.data.data || []);
        } catch { setEntries([]); }
        finally { setLoading(false); }
    }, [shopFilter, typeFilter]);

    useEffect(() => { fetchActivity(); }, [fetchActivity]);

    const changeTypes = [
        "initial_stock_entry",
        "purchase_order",
        "purchase_return",
        "sales_order",
        "sales_return",
        "stock_adjustment",
        "transfer_in",
        "transfer_out",
    ];

    return (
        <div className="activity-table-card">
            <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--dash-border)", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <select className="analytics-filter-select" value={shopFilter} onChange={(e) => setShopFilter(e.target.value)}>
                    <option value="all">All Shops</option>
                    {shops.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
                <select className="analytics-filter-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                    <option value="all">All Types</option>
                    {changeTypes.map((ct) => (
                        <option key={ct} value={ct}>{ct.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</option>
                    ))}
                </select>
            </div>
            {loading ? (
                <div className="products-skeleton">
                    {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton-row" />)}
                </div>
            ) : entries.length === 0 ? (
                <div className="analytics-empty">
                    <h3>No activity found</h3>
                    <p>Try adjusting your filters.</p>
                </div>
            ) : (
                <div className="activity-table-wrapper">
                    <table className="activity-table">
                        <thead>
                            <tr>
                                <th>Product</th>
                                <th>Shop</th>
                                <th>Type</th>
                                <th>Change</th>
                                <th>Balance</th>
                                <th>Reason</th>
                                <th>By</th>
                                <th>Date</th>
                            </tr>
                        </thead>
                        <tbody>
                            {entries.map((e) => (
                                <tr key={e._id}>
                                    <td>
                                        <span style={{ fontWeight: 600, color: "var(--dash-text)" }}>{e.product_id?.name ?? "—"}</span>
                                        <br /><span style={{ fontSize: "0.75rem", color: "var(--dash-text-muted)", fontFamily: "JetBrains Mono, monospace" }}>{e.product_id?.sku}</span>
                                    </td>
                                    <td>{e.shop_id?.name ?? "—"}</td>
                                    <td>{changeTypeBadge(e.change_type)}</td>
                                    <td>
                                        <span className={e.quantity_changed >= 0 ? "qty-positive" : "qty-negative"}>
                                            {e.quantity_changed >= 0 ? "+" : ""}{e.quantity_changed}
                                        </span>
                                    </td>
                                    <td style={{ fontFamily: "JetBrains Mono, monospace", color: "var(--dash-text)" }}>
                                        {e.previous_stock !== undefined && e.new_stock !== undefined ? `${e.previous_stock} → ${e.new_stock}` : (e.new_stock ?? "—")}
                                    </td>
                                    <td style={{ fontSize: "0.8rem", color: "var(--dash-text-muted)" }}>{e.reason || "—"}</td>
                                    <td style={{ fontSize: "0.8rem" }}>{e.user_id?.name ?? "System"}</td>
                                    <td style={{ color: "var(--dash-text-muted)", fontSize: "0.8rem" }}>{new Date(e.createdAt).toLocaleDateString("en-IN")}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

// ─── Shrinkage Tab ────────────────────────────────────────────
function ShrinkageTab({ shops }: { shops: Shop[] }) {
    const [items, setItems]   = useState<ShrinkageItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [shopFilter, setShopFilter] = useState("all");

    useEffect(() => {
        setLoading(true);
        const query = shopFilter !== "all" ? `?shopId=${shopFilter}` : "";
        api.get(`/api/stock-ledger/shrinkage${query}`)
            .then((r: any) => { const data = r.data.data?.items || r.data.data; setItems(Array.isArray(data) ? data : []); })
            .catch(() => setItems([]))
            .finally(() => setLoading(false));
    }, [shopFilter]);

    return (
        <div className="activity-table-card">
            <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--dash-border)", display: "flex", gap: 10 }}>
                <select className="analytics-filter-select" value={shopFilter} onChange={(e) => setShopFilter(e.target.value)}>
                    <option value="all">All Shops</option>
                    {shops.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
            </div>
            {loading ? (
                <div className="products-skeleton">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton-row" />)}</div>
            ) : (items || []).length === 0 ? (
                <div className="analytics-empty"><h3>No shrinkage data</h3><p>No stock losses recorded.</p></div>
            ) : (
                <div className="activity-table-wrapper">
                    <table className="activity-table">
                        <thead>
                            <tr><th>Product</th><th>Shop</th><th>Total Loss (units)</th><th>Events</th></tr>
                        </thead>
                        <tbody>
                            {(items || []).map((item) => (
                                <tr key={item._id}>
                                    <td>
                                        <span style={{ fontWeight: 600, color: "var(--dash-text)" }}>{item.product}</span>
                                        <br /><span style={{ fontSize: "0.75rem", color: "var(--dash-text-muted)", fontFamily: "JetBrains Mono, monospace" }}>{item.sku}</span>
                                    </td>
                                    <td>{item.shopName}</td>
                                    <td><span className="qty-negative">{item.totalLoss}</span></td>
                                    <td>{item.entries}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

// ─── Velocity Tab ─────────────────────────────────────────────
function VelocityTab() {
    const [fast, setFast]   = useState<VelocityItem[]>([]);
    const [slow, setSlow]   = useState<VelocityItem[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);
        api.get("/api/stock-ledger/velocity")
            .then((r: any) => {
                setFast(r.data.data?.fastest || []);
                setSlow(r.data.data?.slowest  || []);
            })
            .catch(() => {})
            .finally(() => setLoading(false));
    }, []);

    const maxSold = Math.max(...fast.map((f) => f.totalSold), 1);

    if (loading) return <div className="products-skeleton">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton-row" />)}</div>;

    return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
            {[
                { title: "🚀 Fastest Moving", items: fast, type: "fast" as const },
                { title: "🐢 Slowest Moving", items: slow, type: "slow" as const },
            ].map(({ title, items, type }) => (
                <div key={title} className="analytics-card">
                    <div className="analytics-card-header">
                        <h3 className="analytics-card-title">{title}</h3>
                    </div>
                    <div className="analytics-card-body">
                        {(items || []).length === 0 ? (
                            <p style={{ color: "var(--dash-text-muted)", fontSize: "0.875rem", margin: 0 }}>No data available.</p>
                        ) : (
                            items.slice(0, 8).map((item) => (
                                <div key={item._id} className="velocity-item">
                                    <div className="velocity-item-header">
                                        <span className="velocity-item-name">{item.name}</span>
                                        <span className="velocity-item-value">{item.totalSold} units</span>
                                    </div>
                                    <div className="velocity-bar-track">
                                        <div
                                            className={`velocity-bar-fill${type === "slow" ? " slow" : ""}`}
                                            style={{ width: `${(item.totalSold / maxSold) * 100}%` }}
                                        />
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            ))}
        </div>
    );
}

// ─── Reorder Forecast Tab ─────────────────────────────────────
function ReorderTab() {
    const [items, setItems]   = useState<ReorderItem[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);
        api.get("/api/stock-ledger/reorder-forecast")
            .then((r: any) => { const data = r.data.data?.items || r.data.data; setItems(Array.isArray(data) ? data : []); })
            .catch(() => setItems([]))
            .finally(() => setLoading(false));
    }, []);

    if (loading) return (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px,1fr))", gap: 14 }}>
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="shop-card-skeleton" style={{ height: 160 }} />)}
        </div>
    );

    if ((items || []).length === 0) return (
        <div className="analytics-empty">
            <h3>All clear! ✅</h3>
            <p>No products are forecast to run out of stock soon.</p>
        </div>
    );

    return (
        <div className="reorder-grid">
            {(items || []).map((item) => {
                const risk = item.daysUntilStockout <= 3 ? "high" : item.daysUntilStockout <= 7 ? "medium" : "low";
                return (
                    <div key={item.productId} className={`reorder-card ${risk === "high" ? "high-risk" : ""}`}>
                        <div className="reorder-card-header">
                            <div>
                                <p className="reorder-product-name">{item.name}</p>
                                <span className="reorder-sku">{item.sku}</span>
                            </div>
                            <span className={`reorder-risk-badge ${risk}`}>
                                {risk === "high" ? "⚠ Critical" : risk === "medium" ? "Medium" : "Low"}
                            </span>
                        </div>
                        <div className="reorder-stats">
                            <div>
                                <p className="reorder-stat-label">Stock</p>
                                <p className="reorder-stat-value">{item.currentStock}</p>
                            </div>
                            <div>
                                <p className="reorder-stat-label">Sold/day</p>
                                <p className="reorder-stat-value">{item.dailySalesRate.toFixed(1)}</p>
                            </div>
                            <div>
                                <p className="reorder-stat-label">Min Stock</p>
                                <p className="reorder-stat-value">{item.minStock}</p>
                            </div>
                        </div>
                        <p className="reorder-days-out">
                            {item.daysUntilStockout <= 0
                                ? "⚠ Out of stock now!"
                                : `Runs out in ~${item.daysUntilStockout} day${item.daysUntilStockout !== 1 ? "s" : ""}`}
                        </p>
                        <p style={{ fontSize: "0.75rem", color: "var(--dash-text-muted)", margin: "4px 0 0" }}>{item.shopName}</p>
                    </div>
                );
            })}
        </div>
    );
}

// ─── Purchases Report Tab ─────────────────────────────────────
function PurchasesReportTab({ shops }: { shops: Shop[] }) {
    const [shopFilter, setShopFilter] = useState("all");
    const [summary, setSummary] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);
        const q = shopFilter !== "all" ? `?shopId=${shopFilter}` : "";
        api.get(`/api/purchase-orders/summary${q}`)
            .then((r) => setSummary(r.data.data))
            .catch(() => setSummary(null))
            .finally(() => setLoading(false));
    }, [shopFilter]);

    return (
        <div className="activity-table-card" style={{ padding: 20 }}>
            <div style={{ marginBottom: 16 }}>
                <select className="analytics-filter-select" value={shopFilter} onChange={(e) => setShopFilter(e.target.value)}>
                    <option value="all">All Shops</option>
                    {shops.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
            </div>
            {loading || !summary ? (
                <p style={{ color: "var(--dash-text-muted)" }}>{loading ? "Loading purchase summary…" : "No data available."}</p>
            ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
                    {[
                        { label: "Total POs", value: summary.totalOrders ?? 0 },
                        { label: "Total Ordered Value", value: `₹${(summary.totalPurchased ?? 0).toLocaleString("en-IN")}` },
                        { label: "Total Received Value", value: `₹${(summary.totalReceivedValue ?? 0).toLocaleString("en-IN")}` },
                        { label: "Total Returned Value", value: `₹${(summary.totalReturnedValue ?? 0).toLocaleString("en-IN")}` },
                        { label: "Units Ordered", value: summary.totalItemsOrdered ?? 0 },
                        { label: "Units Received", value: summary.totalItemsReceived ?? 0 },
                        { label: "Units Returned", value: summary.totalItemsReturned ?? 0 },
                    ].map((c) => (
                        <div key={c.label} style={{ padding: 14, borderRadius: 10, border: "1px solid var(--dash-border)", background: "rgba(255,255,255,0.02)" }}>
                            <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--dash-text-muted)" }}>{c.label}</p>
                            <p style={{ margin: "6px 0 0", fontSize: "1.2rem", fontWeight: 700, color: "var(--dash-text)" }}>{c.value}</p>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ═══════════════════════════════════════════════════════════
// MAIN ANALYTICS PAGE
// ═══════════════════════════════════════════════════════════
const TABS: { key: AnalyticsTab; label: string; icon: React.ElementType }[] = [
    { key: "activity",   label: "Audit Trail",        icon: Activity },
    { key: "purchases",  label: "Purchase Report",    icon: RefreshCw },
    { key: "shrinkage",  label: "Shrinkage & Losses", icon: TrendingDown },
    { key: "velocity",   label: "Stock Velocity",     icon: Zap },
    { key: "reorder",    label: "Reorder Forecast",   icon: AlertTriangle },
];

export default function Analytics() {
    const [tab, setTab] = useState<AnalyticsTab>("activity");
    const [shops, setShops] = useState<Shop[]>([]);

    useEffect(() => {
        api.get("/api/shops").then((r: any) => setShops(r.data.data || [])).catch(() => {});
    }, []);

    return (
        <div className="analytics-container">
            {/* Header */}
            <motion.div className="analytics-header" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}>
                <h1 className="analytics-title">Analytics & Reports</h1>
                <button className="btn-secondary" onClick={() => window.location.reload()} style={{ gap: 8 }}>
                    <RefreshCw size={15} /> Refresh
                </button>
            </motion.div>

            {/* Tabs */}
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
                <div className="analytics-tabs">
                    {TABS.map(({ key, label, icon: Icon }) => (
                        <button key={key} className={`analytics-tab ${tab === key ? "active" : ""}`} onClick={() => setTab(key)}>
                            <Icon size={14} style={{ display: "inline", marginRight: 6, verticalAlign: "middle" }} />
                            {label}
                        </button>
                    ))}
                </div>
            </motion.div>

            {/* Tab Content */}
            <AnimatePresence mode="wait">
                <motion.div key={tab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                    {tab === "activity"  && <ActivityTab shops={shops} />}
                    {tab === "purchases" && <PurchasesReportTab shops={shops} />}
                    {tab === "shrinkage" && <ShrinkageTab shops={shops} />}
                    {tab === "velocity"  && <VelocityTab />}
                    {tab === "reorder"   && <ReorderTab />}
                </motion.div>
            </AnimatePresence>
        </div>
    );
}






import "./Dashboard.css";
import { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Package,
  Boxes,
  TrendingUp,
  AlertTriangle,
  Store,
  Calendar,
  RefreshCw,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import api from "../../lib/api";

interface ShopOption {
  _id: string;
  name: string;
}

interface RecentMovement {
  _id: string;
  change_type: string;
  quantity_changed: number;
  previous_stock?: number;
  new_stock?: number;
  reason?: string;
  createdAt: string;
  product_id?: { name: string; sku: string };
  shop_id?: { name: string };
  user_id?: { name: string; email: string };
}

interface DashboardData {
  date: string;
  scope: string;
  totalStockUnits: number;
  totalProducts: number;
  totalShops: number;
  lowStockCount: number;
  todaySales: {
    revenue: number;
    orders: number;
  };
  recentActivity: RecentMovement[];
}

interface FlowPoint {
  shop_name?: string;
  shopName?: string;
  total_in?: number;
  total_out?: number;
  totalIn?: number;
  totalOut?: number;
}

function formatChangeType(ct: string) {
  return ct.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function Dashboard() {
  const [shops, setShops] = useState<ShopOption[]>([]);
  const [shopId, setShopId] = useState("");
  const [data, setData] = useState<DashboardData | null>(null);
  const [flow, setFlow] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/api/shops")
      .then((res) => setShops(res.data.data || []))
      .catch(() => setShops([]));
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = shopId ? `?shopId=${encodeURIComponent(shopId)}` : "";
      const [statsRes, flowRes] = await Promise.all([
        api.get(`/api/dashboard/stats${qs}`),
        api.get(`/api/stock-ledger/flow${qs}`).catch(() => ({ data: { data: [] } })),
      ]);
      setData(statsRes.data.data);
      const rawFlow = flowRes.data?.data?.shops || flowRes.data?.data || [];
      setFlow(
        (Array.isArray(rawFlow) ? rawFlow : []).map((f: FlowPoint) => ({
          name: f.shopName || f.shop_name || "Shop",
          stockIn: f.totalIn ?? f.total_in ?? 0,
          stockOut: Math.abs(f.totalOut ?? f.total_out ?? 0),
        }))
      );
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const cards = [
    {
      title: "Total Stock Units",
      value: (data?.totalStockUnits ?? 0).toLocaleString("en-IN"),
      sub: data?.scope || "All Shops",
      icon: Boxes,
      color: "#6366f1",
      bgColor: "#6366f115",
    },
    {
      title: "Active Products",
      value: (data?.totalProducts ?? 0).toLocaleString("en-IN"),
      sub: `${data?.totalShops ?? 0} active shops`,
      icon: Package,
      color: "#10b981",
      bgColor: "#10b98115",
    },
    {
      title: "Today's Sales",
      value: `₹${(data?.todaySales?.revenue ?? 0).toLocaleString("en-IN")}`,
      sub: `${data?.todaySales?.orders ?? 0} completed orders`,
      icon: TrendingUp,
      color: "#f43f5e",
      bgColor: "#f43f5e15",
    },
    {
      title: "Low Stock Alerts",
      value: (data?.lowStockCount ?? 0).toLocaleString("en-IN"),
      sub: "Items at or below reorder point",
      icon: AlertTriangle,
      color: "#a855f7",
      bgColor: "#a855f715",
    },
  ];

  return (
    <div className="dashboard-container">
      {/* Header with scope & date */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.5rem", fontWeight: 700, color: "var(--dash-text)" }}>
            Dashboard
          </h1>
          <div style={{ display: "flex", gap: 14, marginTop: 4, fontSize: "0.8rem", color: "var(--dash-text-muted)" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Store size={13} /> Scope: {data?.scope || "All Shops"}
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Calendar size={13} />{" "}
              {data?.date ? new Date(data.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Today"}
            </span>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <select
            className="form-select"
            style={{ width: "auto", minWidth: 160 }}
            value={shopId}
            onChange={(e) => setShopId(e.target.value)}
          >
            <option value="">All Shops</option>
            {shops.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>
          <button className="btn-secondary" onClick={loadDashboard} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: "12px 16px", borderRadius: 10, background: "rgba(244,63,94,0.12)", color: "#fb7185", marginBottom: 16, fontSize: "0.875rem" }}>
          {error}
        </div>
      )}

      {/* Stat cards */}
      <div className="dashboard-stats-grid">
        {cards.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={stat.title}
              className="stat-card"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
            >
              <div className="stat-card-header">
                <span className="stat-card-title">{stat.title}</span>
                <div className="stat-card-icon" style={{ background: stat.bgColor }}>
                  <Icon size={20} style={{ color: stat.color }} />
                </div>
              </div>
              <div className="stat-card-value">{loading ? "…" : stat.value}</div>
              <div className="stat-card-footer">
                <span style={{ color: "var(--dash-text-muted)", fontSize: "0.78rem" }}>{stat.sub}</span>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Stock Flow Chart */}
      <motion.div className="chart-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
        <div className="chart-card-header">
          <div>
            <h3>Inventory Flow by Shop</h3>
            <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--dash-text-muted)" }}>
              Total stock received vs issued (from StockLedger)
            </p>
          </div>
        </div>
        <div style={{ width: "100%", height: 260 }}>
          {flow.length === 0 ? (
            <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--dash-text-muted)", fontSize: "0.875rem" }}>
              No stock movement data yet. Receive a purchase order or add opening stock to populate this chart.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={flow}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="name" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    background: "#0f172a",
                    border: "1px solid #1e293b",
                    borderRadius: 8,
                    color: "#f8fafc",
                  }}
                />
                <Legend />
                <Bar dataKey="stockIn" name="Stock In" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="stockOut" name="Stock Out" fill="#f43f5e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </motion.div>

      {/* Recent Stock Movements */}
      <motion.div className="table-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
        <div className="table-card-header">
          <div>
            <h3>Recent Stock Movements</h3>
            <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--dash-text-muted)" }}>
              Latest 10 immutable entries from StockLedger
            </p>
          </div>
        </div>
        <div className="table-wrapper">
          <table className="movements-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Shop</th>
                <th>Type</th>
                <th>Qty Change</th>
                <th>Balance</th>
                <th>Reason</th>
                <th>By</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {!loading && (!data?.recentActivity || data.recentActivity.length === 0) ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: 28, color: "var(--dash-text-muted)" }}>
                    No recent stock movements recorded yet.
                  </td>
                </tr>
              ) : (
                (data?.recentActivity || []).map((m) => (
                  <tr key={m._id}>
                    <td>
                      <div style={{ fontWeight: 600, color: "var(--dash-text)" }}>{m.product_id?.name || "—"}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--dash-text-muted)" }}>{m.product_id?.sku || ""}</div>
                    </td>
                    <td>{m.shop_id?.name || "—"}</td>
                    <td>{formatChangeType(m.change_type)}</td>
                    <td style={{ fontWeight: 700, color: m.quantity_changed >= 0 ? "#10b981" : "#f43f5e" }}>
                      {m.quantity_changed >= 0 ? `+${m.quantity_changed}` : m.quantity_changed}
                    </td>
                    <td style={{ fontSize: "0.8rem", color: "var(--dash-text-muted)" }}>
                      {m.previous_stock !== undefined && m.new_stock !== undefined
                        ? `${m.previous_stock} → ${m.new_stock}`
                        : "—"}
                    </td>
                    <td>{m.reason || "—"}</td>
                    <td>{m.user_id?.name || m.user_id?.email || "—"}</td>
                    <td style={{ fontSize: "0.78rem", color: "var(--dash-text-muted)" }}>
                      {new Date(m.createdAt).toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
}

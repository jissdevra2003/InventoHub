import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Warehouse,
  ShoppingCart,
  ClipboardList,
  ArrowLeftRight,
  Package,
  Store,
  Users as UsersIcon,
  Users2,
  BarChart3,
  Boxes,
  LogOut,
  User as UserIcon,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/cn";
import useAuthStore from "@/stores/authStore";

// ─── Sidebar Navigation ───
// Grouped into logical sections matching the backend feature areas.

interface NavItem {
  to: string;
  label: string;
  icon: React.ElementType;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    label: "Core",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/inventory",  label: "Inventory", icon: Warehouse },
      { to: "/products",   label: "Products",  icon: Package },
    ],
  },
  {
    label: "Transactions",
    items: [
      { to: "/sales-orders",    label: "Sales Orders",    icon: ShoppingCart },
      { to: "/purchase-orders", label: "Purchase Orders", icon: ClipboardList },
      { to: "/transfers",       label: "Transfers",       icon: ArrowLeftRight },
    ],
  },
  {
    label: "Partners & Outlets",
    items: [
      { to: "/suppliers", label: "Suppliers", icon: Users2 },
      { to: "/shops",     label: "Shops",     icon: Store },
    ],
  },
  {
    label: "Reports & System",
    items: [
      { to: "/analytics", label: "Analytics", icon: BarChart3 },
      { to: "/users",     label: "Team",      icon: UsersIcon },
      { to: "/profile",   label: "Profile",   icon: UserIcon },
      { to: "/settings",  label: "Settings",  icon: Settings },
    ],
  },
];

export default function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();

  const handleLogout = async () => {
    try { await logout(); } catch { /* ignore */ }
    navigate("/login");
  };

  return (
    <aside
      style={{
        width: 240,
        display: "flex",
        flexDirection: "column",
        borderRight: "1px solid #1e2d4a",
        background: "#0b1120",
        height: "100vh",
        flexShrink: 0,
      }}
    >
      {/* ── Logo ── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "22px 20px 16px",
          borderBottom: "1px solid #1e2d4a",
        }}
      >
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: "linear-gradient(135deg, #6366f1, #818cf8)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Boxes size={20} color="#ffffff" />
        </div>
        <span
          style={{
            fontSize: "1.0625rem",
            fontWeight: 700,
            color: "#e8edf5",
            letterSpacing: "-0.02em",
          }}
        >
          InventoHub
        </span>
      </div>

      {/* ── Navigation Groups ── */}
      <nav style={{ flex: 1, overflowY: "auto", padding: "10px 10px 0" }}>
        {navGroups.map((group) => (
          <div key={group.label} style={{ marginBottom: 6 }}>
            <p
              style={{
                fontSize: "0.625rem",
                fontWeight: 700,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: "#3a4a6a",
                padding: "6px 14px 4px",
                margin: 0,
              }}
            >
              {group.label}
            </p>
            <ul
              style={{
                listStyle: "none",
                padding: 0,
                margin: 0,
                display: "flex",
                flexDirection: "column",
                gap: 1,
              }}
            >
              {group.items.map(({ to, label, icon: Icon }) => {
                const isActive =
                  location.pathname === to ||
                  location.pathname.startsWith(to + "/");

                return (
                  <li key={to}>
                    <NavLink
                      to={to}
                      className={cn("sidebar-nav-link")}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "8px 14px",
                        borderRadius: 10,
                        fontSize: "0.8375rem",
                        fontWeight: isActive ? 600 : 500,
                        textDecoration: "none",
                        transition: "all 0.18s ease",
                        color: isActive ? "#e8edf5" : "#5a6a8a",
                        background: isActive
                          ? "linear-gradient(135deg, rgba(99,102,241,0.18), rgba(99,102,241,0.08))"
                          : "transparent",
                        borderLeft: isActive
                          ? "3px solid #6366f1"
                          : "3px solid transparent",
                      }}
                      onMouseEnter={(e) => {
                        if (!isActive) {
                          e.currentTarget.style.background =
                            "rgba(99,102,241,0.07)";
                          e.currentTarget.style.color = "#8896b3";
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!isActive) {
                          e.currentTarget.style.background = "transparent";
                          e.currentTarget.style.color = "#5a6a8a";
                        }
                      }}
                    >
                      <Icon
                        size={17}
                        style={{
                          flexShrink: 0,
                          color: isActive ? "#818cf8" : "inherit",
                        }}
                      />
                      <span>{label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* ── User Profile & Logout ── */}
      <div
        style={{
          padding: "14px",
          borderTop: "1px solid #1e2d4a",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        {/* User info */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "6px 4px",
          }}
        >
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              background: "linear-gradient(135deg, #6366f1, #818cf8)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <UserIcon size={14} color="#ffffff" />
          </div>
          <div style={{ overflow: "hidden", flex: 1 }}>
            <p
              style={{
                margin: 0,
                fontSize: "0.8125rem",
                fontWeight: 600,
                color: "#e8edf5",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {user?.name || "User"}
            </p>
            <p
              style={{
                margin: 0,
                fontSize: "0.7rem",
                color: "#5a6a8a",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                textTransform: "capitalize",
              }}
            >
              {user?.isSuperAdmin ? "Owner" : user?.builtInRole ?? ""}
            </p>
          </div>
        </div>

        {/* Logout button */}
        <button
          onClick={handleLogout}
          id="logout-button"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "9px 14px",
            borderRadius: 10,
            border: "1px solid #1e2d4a",
            background: "transparent",
            color: "#f43f5e",
            fontSize: "0.8125rem",
            fontWeight: 500,
            cursor: "pointer",
            transition: "all 0.2s ease",
            width: "100%",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = "rgba(244, 63, 94, 0.1)";
            e.currentTarget.style.borderColor = "rgba(244, 63, 94, 0.3)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "transparent";
            e.currentTarget.style.borderColor = "#1e2d4a";
          }}
        >
          <LogOut size={16} />
          <span>Log Out</span>
        </button>
      </div>
    </aside>
  );
}

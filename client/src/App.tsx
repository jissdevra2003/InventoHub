import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login/Login";
import Register from "./pages/Register/Register";
import Dashboard from "./pages/Dashboard/Dashboard";
import Inventory from "./pages/Inventory/Inventory";
import Team from "./pages/Team/Team";
import AcceptInvite from "./pages/AcceptInvite/AcceptInvite";
import ForgotPassword from "./pages/ForgotPassword/ForgotPassword";
import PlaceholderPage from "./pages/PlaceholderPage/PlaceholderPage";
import Products from "./pages/Products/Products";
import Shops from "./pages/Shops/Shops";
import Suppliers from "./pages/Suppliers/Suppliers";
import PurchaseOrders from "./pages/PurchaseOrders/PurchaseOrders";
import SalesOrders from "./pages/SalesOrders/SalesOrders";
import Transfers from "./pages/Transfers/Transfers";
import Analytics from "./pages/Analytics/Analytics";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import AppLayout from "./components/layout/AppLayout";

function App() {
  return (
    <Routes>
      {/* ── Public routes ── */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/accept-invite" element={<AcceptInvite />} />

      {/* ── Protected routes ── */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          {/* Core */}
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/products" element={<Products />} />

          {/* Transactions */}
          <Route path="/sales-orders" element={<SalesOrders />} />
          <Route path="/purchase-orders" element={<PurchaseOrders />} />
          <Route path="/transfers" element={<Transfers />} />

          {/* Partners & Outlets */}
          <Route path="/suppliers" element={<Suppliers />} />
          <Route path="/shops" element={<Shops />} />

          {/* Reports & System */}
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/users" element={<Team />} />
          <Route path="/profile" element={<PlaceholderPage title="Profile" description="View and edit your user profile details here." />} />
          <Route path="/settings" element={<PlaceholderPage title="Settings" description="Configure your account, business preferences, and application settings." />} />
        </Route>
      </Route>

      {/* ── Catch-all → redirect to login ── */}
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export default App;


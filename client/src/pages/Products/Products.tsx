import "./Products.css";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Package,
  Plus,
  Search,
  Edit2,
  Trash2,
  Store,
  X,
  CheckCircle,
  AlertCircle,
  Tag,
} from "lucide-react";
import api from "../../lib/api";
import useAuthStore from "../../stores/authStore";

interface Category {
  _id: string;
  name: string;
  description?: string;
}

interface Product {
  _id: string;
  name: string;
  sku: string;
  category?: string;
  category_id?: string | null;
  unit?: string;
  cost_price?: number;
  selling_price: number;
  attributes?: Record<string, any>;
}

interface Shop {
  _id: string;
  name: string;
}

interface Toast {
  type: "success" | "error";
  message: string;
}

function ToastNotif({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div className={`toast ${toast.type}`}>
      {toast.type === "success" ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
      {toast.message}
    </div>
  );
}

function CategoriesModal({
  categories,
  onClose,
  onChanged,
}: {
  categories: Category[];
  onClose: () => void;
  onChanged: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleAdd() {
    if (name.trim().length < 2) {
      setError("Category name must be at least 2 characters.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api.post("/api/categories", {
        name: name.trim(),
        description: description.trim() || undefined,
      });
      setName("");
      setDescription("");
      onChanged("Category added!");
    } catch (e: any) {
      setError(e?.response?.data?.message ?? "Failed to create category.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(cat: Category) {
    try {
      await api.delete(`/api/categories/${cat._id}`);
      onChanged(`Category "${cat.name}" removed.`);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? "Failed to delete category.");
    }
  }

  return (
    <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="modal" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title">Categories</h3>
            <p className="modal-subtitle">Organize your products into general categories</p>
          </div>
          <button className="close-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="form-row">
          <input className="form-input" placeholder="e.g. Electronics, Groceries, Tools" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="form-input" placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
          <button className="btn-primary" onClick={handleAdd} disabled={saving}>{saving ? "…" : "Add"}</button>
        </div>
        {error && <p className="form-error">{error}</p>}

        <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 8, maxHeight: 260, overflowY: "auto" }}>
          {categories.length === 0 ? (
            <p style={{ color: "var(--dash-text-muted)", fontSize: "0.85rem" }}>No categories yet.</p>
          ) : (
            categories.map((c) => (
              <div key={c._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderRadius: 8, background: "rgba(255,255,255,0.03)", border: "1px solid var(--dash-border)" }}>
                <div>
                  <strong style={{ color: "var(--dash-text)", fontSize: "0.875rem" }}>{c.name}</strong>
                  {c.description && <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--dash-text-muted)" }}>{c.description}</p>}
                </div>
                <button className="action-btn delete" onClick={() => handleDelete(c)}><Trash2 size={14} /></button>
              </div>
            ))
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

function ProductModal({
  product,
  categories,
  onCategoryCreated,
  onClose,
  onSuccess,
}: {
  product?: Product | null;
  categories: Category[];
  onCategoryCreated: (cat: Category) => void;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}) {
  const isEdit = Boolean(product);
  const initialAttrs = product?.attributes
    ? Object.entries(product.attributes).map(([key, value]) => ({ key, value: String(value) }))
    : [];

  const matchedCat =
    (product?.category_id && categories.find((c) => c._id === product.category_id)) ||
    (product?.category && categories.find((c) => c.name.toLowerCase() === product.category!.toLowerCase())) ||
    null;

  const [form, setForm] = useState({
    name: product?.name ?? "",
    sku: product?.sku ?? "",
    category: product?.category ?? "",
    category_id: matchedCat?._id ?? product?.category_id ?? "",
    unit: product?.unit ?? "pcs",
    cost_price: product?.cost_price?.toString() ?? "",
    selling_price: product?.selling_price?.toString() ?? "",
  });
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);
  const [attrs, setAttrs] = useState<{ key: string; value: string }[]>(initialAttrs);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function handleQuickCreateCategory() {
    const trimmed = newCatName.trim();
    if (trimmed.length < 2) {
      setError("Category name must be at least 2 characters.");
      return;
    }
    setCreatingCat(true);
    setError("");
    try {
      const res = await api.post("/api/categories", { name: trimmed });
      const created: Category = res.data.data;
      onCategoryCreated(created);
      setForm((f) => ({ ...f, category_id: created._id, category: created.name }));
      setNewCatName("");
      setShowNewCat(false);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? "Failed to create category.");
    } finally {
      setCreatingCat(false);
    }
  }

  async function handleSubmit() {
    if (!form.name.trim() || !form.sku.trim() || form.selling_price === "") {
      setError("Name, SKU, and Selling Price are required.");
      return;
    }
    const attributes: Record<string, string> = {};
    for (const row of attrs) {
      if (row.key.trim()) attributes[row.key.trim()] = row.value.trim();
    }
    setLoading(true);
    setError("");
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category.trim() || undefined,
        category_id: form.category_id || null,
        unit: form.unit,
        cost_price: form.cost_price !== "" ? parseFloat(form.cost_price) : 0,
        selling_price: parseFloat(form.selling_price),
        attributes: Object.keys(attributes).length ? attributes : undefined,
      };
      if (isEdit) {
        await api.patch(`/api/products/${product!._id}`, payload);
      } else {
        await api.post("/api/products/create-product", { ...payload, sku: form.sku.trim() });
      }
      onSuccess(isEdit ? "Product updated!" : "Product created!");
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="modal modal-wide" initial={{ opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title">{isEdit ? "Edit Product" : "New Product / SKU"}</h3>
            <p className="modal-subtitle">{isEdit ? `Editing "${product!.name}"` : "Add any item with optional attributes (weight, size, color, pack, model…)"}</p>
          </div>
          <button className="close-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="form-group">
          <label className="form-label">Product Name *</label>
          <input className="form-input" placeholder="e.g. Wireless Mouse" value={form.name} onChange={(e) => set("name", e.target.value)} />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">SKU *</label>
            <input className="form-input" placeholder="e.g. WM-BLK-01" value={form.sku} onChange={(e) => set("sku", e.target.value)} disabled={isEdit} />
          </div>
          <div className="form-group">
            <label className="form-label">Unit</label>
            <select className="form-select" value={form.unit} onChange={(e) => set("unit", e.target.value)}>
              {["pcs", "kg", "g", "litre", "ml", "box", "pack", "pair", "set", "dozen"].map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Category</label>
            <div style={{ display: "flex", gap: 6 }}>
              <select
                className="form-select"
                value={form.category_id}
                onChange={(e) => {
                  const id = e.target.value;
                  const cat = categories.find((c) => c._id === id);
                  setForm((f) => ({ ...f, category_id: id, category: cat?.name ?? "" }));
                }}
              >
                <option value="">{categories.length === 0 ? "No categories yet" : "Uncategorized"}</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
              <button
                type="button"
                className="btn-secondary"
                style={{ whiteSpace: "nowrap", paddingInline: 10 }}
                onClick={() => setShowNewCat((v) => !v)}
                title="Create a new category"
              >
                <Plus size={13} /> New
              </button>
            </div>
            {showNewCat && (
              <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                <input
                  className="form-input"
                  placeholder="New category name…"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleQuickCreateCategory();
                    }
                  }}
                  autoFocus
                />
                <button
                  type="button"
                  className="btn-primary"
                  style={{ whiteSpace: "nowrap", paddingInline: 12 }}
                  onClick={handleQuickCreateCategory}
                  disabled={creatingCat}
                >
                  {creatingCat ? "…" : "Add"}
                </button>
              </div>
            )}
          </div>
          <div className="form-group">
            <label className="form-label">Cost Price (₹)</label>
            <input className="form-input" type="number" min={0} step={0.01} placeholder="0.00" value={form.cost_price} onChange={(e) => set("cost_price", e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Selling Price (₹) *</label>
            <input className="form-input" type="number" min={0} step={0.01} placeholder="0.00" value={form.selling_price} onChange={(e) => set("selling_price", e.target.value)} />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Attributes / Variant Options (optional)</label>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {attrs.map((row, idx) => (
              <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8 }}>
                <input className="form-input" placeholder="Option (e.g. Brand, Color, Capacity)" value={row.key} onChange={(e) => setAttrs((prev) => prev.map((r, i) => i === idx ? { ...r, key: e.target.value } : r))} />
                <input className="form-input" placeholder="Value (e.g. Black, 256GB, 500g)" value={row.value} onChange={(e) => setAttrs((prev) => prev.map((r, i) => i === idx ? { ...r, value: e.target.value } : r))} />
                <button className="remove-item-btn" onClick={() => setAttrs((prev) => prev.filter((_, i) => i !== idx))}><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
          <button type="button" className="btn-secondary" style={{ marginTop: 8, width: "fit-content" }} onClick={() => setAttrs((prev) => [...prev, { key: "", value: "" }])}>
            <Plus size={13} /> Add Attribute
          </button>
        </div>

        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? "Saving…" : isEdit ? "Save Changes" : "Create Product"}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function AssignModal({
  product,
  shops,
  onClose,
  onSuccess,
}: {
  product: Product;
  shops: Shop[];
  onClose: () => void;
  onSuccess: (msg: string) => void;
}) {
  const [shopId, setShopId] = useState(shops[0]?._id ?? "");
  const [quantity, setQuantity] = useState("0");
  const [minStock, setMinStock] = useState("5");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit() {
    if (!shopId) { setError("Please select a shop."); return; }
    setLoading(true); setError("");
    try {
      await api.patch(`/api/products/${product._id}/assign-to-shop`, {
        shopId,
        quantity: parseInt(quantity, 10) || 0,
        min_stock: parseInt(minStock, 10) || 0,
      });
      onSuccess(`"${product.name}" assigned to shop (ledger recorded)!`);
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? "Failed to assign product.");
    } finally { setLoading(false); }
  }

  return (
    <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="modal" initial={{ opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title">Assign Opening Stock</h3>
            <p className="modal-subtitle">{product.name} · {product.sku}</p>
          </div>
          <button className="close-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="form-group">
          <label className="form-label">Select Shop</label>
          <select className="form-select" value={shopId} onChange={(e) => setShopId(e.target.value)}>
            {shops.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
          </select>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Opening / Set Qty</label>
            <input className="form-input" type="number" min={0} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Min Stock Alert</label>
            <input className="form-input" type="number" min={0} value={minStock} onChange={(e) => setMinStock(e.target.value)} />
          </div>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSubmit} disabled={loading || !shopId}>
            {loading ? "Assigning…" : "Assign to Shop"}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function Products() {
  const user = useAuthStore((s) => s.user);
  const canManage = Boolean(user?.isSuperAdmin || user?.builtInRole === "admin" || user?.builtInRole === "manager");

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [createModal, setCreateModal] = useState(false);
  const [catModal, setCatModal] = useState(false);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [assignProduct, setAssignProduct] = useState<Product | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const showToast = (type: Toast["type"], message: string) => setToast({ type, message });
  const refresh = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({ limit: "100" });
    if (search.trim()) params.set("search", search.trim());
    if (categoryFilter) params.set("category", categoryFilter);
    api.get(`/api/products/list-products?${params}`)
      .then((r) => { if (!cancelled) setProducts(r.data.data?.items || []); })
      .catch(() => { if (!cancelled) setProducts([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [refreshKey, search, categoryFilter]);

  useEffect(() => {
    api.get("/api/shops").then((r) => setShops(r.data.data || [])).catch(() => {});
    api.get("/api/categories").then((r) => setCategories(r.data.data || [])).catch(() => {});
  }, [refreshKey]);

  async function handleDelete(p: Product) {
    if (!confirm(`Deactivate product "${p.name}"? Historical transactions remain intact.`)) return;
    try {
      await api.delete(`/api/products/${p._id}`);
      showToast("success", "Product deactivated.");
      refresh();
    } catch (e: any) {
      showToast("error", e?.response?.data?.message ?? "Delete failed.");
    }
  }

  return (
    <div className="products-container">
      <motion.div className="products-header" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="products-title">Products</h1>
        {canManage && (
          <div style={{ display: "flex", gap: 10 }}>
            <button className="btn-secondary" onClick={() => setCatModal(true)}><Tag size={15} /> Categories</button>
            <button className="btn-primary" onClick={() => setCreateModal(true)}><Plus size={16} /> New Product</button>
          </div>
        )}
      </motion.div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
        <div style={{ position: "relative", minWidth: 240, flex: 1, maxWidth: 360 }}>
          <Search size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--dash-text-muted)" }} />
          <input className="form-input" style={{ paddingLeft: 36 }} placeholder="Search by name or SKU…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="form-select" style={{ width: "auto", minWidth: 160 }} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="">All Categories</option>
          {categories.map((c) => <option key={c._id} value={c.name}>{c.name}</option>)}
        </select>
      </div>

      <motion.div className="products-table-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        {loading ? (
          <div className="products-skeleton">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton-row" />)}</div>
        ) : products.length === 0 ? (
          <div className="products-empty">
            <div className="products-empty-icon"><Package size={28} /></div>
            <h3>No products yet</h3>
            <p>Create your first SKU to start tracking inventory.</p>
          </div>
        ) : (
          <div className="products-table-wrapper">
            <table className="products-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th>Category</th>
                  <th>Attributes</th>
                  <th>Cost</th>
                  <th>Selling Price</th>
                  <th>Unit</th>
                  {canManage && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p._id}>
                    <td style={{ fontWeight: 600, color: "var(--dash-text)" }}>{p.name}</td>
                    <td style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "0.8rem" }}>{p.sku}</td>
                    <td>{p.category || "—"}</td>
                    <td style={{ fontSize: "0.75rem", color: "var(--dash-text-muted)" }}>
                      {p.attributes && Object.keys(p.attributes).length > 0
                        ? Object.entries(p.attributes).map(([k, v]) => `${k}: ${v}`).join(", ")
                        : "—"}
                    </td>
                    <td>₹{(p.cost_price ?? 0).toLocaleString("en-IN")}</td>
                    <td style={{ fontWeight: 600, color: "#10b981" }}>₹{(p.selling_price ?? 0).toLocaleString("en-IN")}</td>
                    <td>{p.unit || "pcs"}</td>
                    {canManage && (
                      <td>
                        <div style={{ display: "flex", gap: 6 }}>
                          {shops.length > 0 && (
                            <button className="action-btn" title="Assign opening stock to shop" onClick={() => setAssignProduct(p)}><Store size={14} /></button>
                          )}
                          <button className="action-btn" title="Edit product" onClick={() => setEditProduct(p)}><Edit2 size={14} /></button>
                          <button className="action-btn delete" title="Deactivate product" onClick={() => handleDelete(p)}><Trash2 size={14} /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      <AnimatePresence>
        {catModal && <CategoriesModal categories={categories} onClose={() => setCatModal(false)} onChanged={(msg) => { showToast("success", msg); refresh(); }} />}
        {createModal && (
          <ProductModal
            categories={categories}
            onCategoryCreated={(cat) => setCategories((prev) => [...prev, cat].sort((a, b) => a.name.localeCompare(b.name)))}
            onClose={() => setCreateModal(false)}
            onSuccess={(msg) => { showToast("success", msg); refresh(); }}
          />
        )}
        {editProduct && (
          <ProductModal
            product={editProduct}
            categories={categories}
            onCategoryCreated={(cat) => setCategories((prev) => [...prev, cat].sort((a, b) => a.name.localeCompare(b.name)))}
            onClose={() => setEditProduct(null)}
            onSuccess={(msg) => { showToast("success", msg); refresh(); }}
          />
        )}
        {assignProduct && <AssignModal product={assignProduct} shops={shops} onClose={() => setAssignProduct(null)} onSuccess={(msg) => { showToast("success", msg); refresh(); }} />}
      </AnimatePresence>
      <AnimatePresence>{toast && <ToastNotif toast={toast} onClose={() => setToast(null)} />}</AnimatePresence>
    </div>
  );
}

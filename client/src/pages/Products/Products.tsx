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
} from "lucide-react";
import api from "../../lib/api";
import useAuthStore from "../../stores/authStore";

// ─── Types ────────────────────────────────────────────────
interface Product {
    _id: string;
    name: string;
    sku: string;
    category: string;
    unit: string;
    selling_price: number;
}

interface Shop {
    _id: string;
    name: string;
}

interface Toast {
    type: "success" | "error";
    message: string;
}

// ─── Toast ────────────────────────────────────────────────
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

// ─── Create/Edit Modal ────────────────────────────────────
function ProductModal({
    product,
    onClose,
    onSuccess,
}: {
    product?: Product | null;
    onClose: () => void;
    onSuccess: (msg: string) => void;
}) {
    const isEdit = Boolean(product);
    const [form, setForm] = useState({
        name: product?.name ?? "",
        sku: product?.sku ?? "",
        category: product?.category ?? "",
        unit: product?.unit ?? "pcs",
        selling_price: product?.selling_price?.toString() ?? "",
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

    async function handleSubmit() {
        if (!form.name.trim() || !form.sku.trim() || !form.selling_price) {
            setError("Name, SKU and Selling Price are required.");
            return;
        }
        setLoading(true);
        setError("");
        try {
            if (isEdit) {
                await api.patch(`/api/products/${product!._id}`, {
                    name: form.name,
                    category: form.category,
                    unit: form.unit,
                    selling_price: parseFloat(form.selling_price),
                });
            } else {
                await api.post("/api/products/create-product", {
                    name: form.name,
                    sku: form.sku,
                    category: form.category,
                    unit: form.unit,
                    selling_price: parseFloat(form.selling_price),
                });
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
            <motion.div className="modal" initial={{ opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94 }} onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <div>
                        <h3 className="modal-title">{isEdit ? "Edit Product" : "New Product"}</h3>
                        <p className="modal-subtitle">{isEdit ? `Editing "${product!.name}"` : "Add a product to the catalog"}</p>
                    </div>
                    <button className="close-btn" onClick={onClose}><X size={18} /></button>
                </div>
                <div className="form-group">
                    <label className="form-label">Product Name *</label>
                    <input className="form-input" placeholder="e.g. Apple iPhone 15" value={form.name} onChange={(e) => set("name", e.target.value)} />
                </div>
                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">SKU *</label>
                        <input className="form-input" placeholder="e.g. IPH-15-128" value={form.sku} onChange={(e) => set("sku", e.target.value)} disabled={isEdit} />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Unit</label>
                        <select className="form-select" value={form.unit} onChange={(e) => set("unit", e.target.value)}>
                            {["pcs", "kg", "litre", "box", "pair", "set", "dozen"].map((u) => (
                                <option key={u} value={u}>{u}</option>
                            ))}
                        </select>
                    </div>
                </div>
                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Category</label>
                        <input className="form-input" placeholder="e.g. Electronics" value={form.category} onChange={(e) => set("category", e.target.value)} />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Selling Price (₹) *</label>
                        <input className="form-input" type="number" min={0} step={0.01} placeholder="0.00" value={form.selling_price} onChange={(e) => set("selling_price", e.target.value)} />
                    </div>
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

// ─── Assign to Shop Modal ─────────────────────────────────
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
            onSuccess(`"${product.name}" assigned to shop!`);
            onClose();
        } catch (e: any) {
            setError(e?.response?.data?.message ?? "Failed to assign product.");
        } finally { setLoading(false); }
    }

    return (
        <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.div className="modal" initial={{ opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <div>
                        <h3 className="modal-title">Assign to Shop</h3>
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
                        <label className="form-label">Initial Stock Qty</label>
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

// ═══════════════════════════════════════════════════════════
// MAIN PRODUCTS PAGE
// ═══════════════════════════════════════════════════════════
export default function Products() {
    const user = useAuthStore((s: any) => s.user);
    const canManage = user?.isSuperAdmin || user?.builtInRole === "admin" || user?.builtInRole === "manager";

    const [products, setProducts] = useState<Product[]>([]);
    const [shops, setShops] = useState<Shop[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [createModal, setCreateModal] = useState(false);
    const [editProduct, setEditProduct] = useState<Product | null>(null);
    const [assignProduct, setAssignProduct] = useState<Product | null>(null);
    const [toast, setToast] = useState<Toast | null>(null);
    const [refreshKey, setRefreshKey] = useState(0);

    const showToast = (type: Toast["type"], message: string) => setToast({ type, message });
    const refresh = () => setRefreshKey((k) => k + 1);

    // Fetch products
    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        api.get(`/api/products/list-products?limit=100&search=${encodeURIComponent(search)}`)
            .then((r: any) => { if (!cancelled) { const data = r.data.data?.items || r.data.data?.products || r.data.data; setProducts(Array.isArray(data) ? data : []); } })
            .catch(() => { if (!cancelled) setProducts([]); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [refreshKey, search]);

    // Fetch shops once
    useEffect(() => {
        api.get("/api/shops")
            .then((r: any) => setShops(r.data.data || []))
            .catch(() => {});
    }, []);

    async function handleDelete(p: Product) {
        if (!confirm(`Delete "${p.name}"? This cannot be undone.`)) return;
        try {
            await api.delete(`/api/products/${p._id}`);
            showToast("success", `"${p.name}" deleted.`);
            refresh();
        } catch (e: any) {
            showToast("error", e?.response?.data?.message ?? "Delete failed.");
        }
    }

    // Client-side filter for instant feel
    const filtered = search
        ? products.filter((p) => {
            const q = search.toLowerCase();
            return p.name.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q) || p.category?.toLowerCase().includes(q);
        })
        : products;

    return (
        <div className="products-container">
            <motion.div className="products-header" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}>
                <h1 className="products-title">Products</h1>
                {canManage && (
                    <button className="btn-primary" onClick={() => setCreateModal(true)}>
                        <Plus size={16} /> New Product
                    </button>
                )}
            </motion.div>

            <motion.div className="products-toolbar" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
                <div className="products-search">
                    <Search size={15} className="products-search-icon" />
                    <input placeholder="Search by name, SKU, category…" value={search} onChange={(e) => setSearch(e.target.value)} id="products-search" />
                </div>
            </motion.div>

            <motion.div className="products-table-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                {loading ? (
                    <div className="products-skeleton">
                        {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton-row" />)}
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="products-empty">
                        <div className="products-empty-icon"><Package size={28} /></div>
                        <h3>No products found</h3>
                        <p>{search ? "Try adjusting your search." : "Add your first product to the catalog."}</p>
                        {canManage && !search && (
                            <button className="btn-primary" style={{ marginTop: 12 }} onClick={() => setCreateModal(true)}>
                                <Plus size={15} /> Create Product
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="products-table-wrapper">
                        <table className="products-table">
                            <thead>
                                <tr>
                                    <th>Product</th>
                                    <th>SKU</th>
                                    <th>Category</th>
                                    <th>Unit</th>
                                    <th>Price</th>
                                    {canManage && <th>Actions</th>}
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map((p) => (
                                    <motion.tr key={p._id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                                        <td className="product-name-cell">{p.name}</td>
                                        <td><span className="sku-badge">{p.sku}</span></td>
                                        <td>{p.category ? <span className="category-badge">{p.category}</span> : <span style={{ color: "#3a4a6a" }}>—</span>}</td>
                                        <td style={{ color: "#8896b3" }}>{p.unit}</td>
                                        <td className="price-cell">₹{p.selling_price?.toLocaleString("en-IN")}</td>
                                        {canManage && (
                                            <td>
                                                <div className="table-actions">
                                                    <button className="icon-btn edit" title="Edit" onClick={() => setEditProduct(p)}><Edit2 size={14} /></button>
                                                    {shops.length > 0 && (
                                                        <button className="icon-btn assign" title="Assign to Shop" onClick={() => setAssignProduct(p)}><Store size={14} /></button>
                                                    )}
                                                    <button className="icon-btn delete" title="Delete" onClick={() => handleDelete(p)}><Trash2 size={14} /></button>
                                                </div>
                                            </td>
                                        )}
                                    </motion.tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </motion.div>

            <AnimatePresence>
                {(createModal || editProduct) && (
                    <ProductModal
                        product={editProduct}
                        onClose={() => { setCreateModal(false); setEditProduct(null); }}
                        onSuccess={(msg) => { showToast("success", msg); refresh(); }}
                    />
                )}
                {assignProduct && (
                    <AssignModal
                        product={assignProduct}
                        shops={shops}
                        onClose={() => setAssignProduct(null)}
                        onSuccess={(msg) => { showToast("success", msg); setAssignProduct(null); }}
                    />
                )}
            </AnimatePresence>

            <AnimatePresence>
                {toast && <ToastNotif toast={toast} onClose={() => setToast(null)} />}
            </AnimatePresence>
        </div>
    );
}





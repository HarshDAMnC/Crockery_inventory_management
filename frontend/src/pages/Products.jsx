import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Edit3, PackagePlus, Plus, Printer, RefreshCw, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { api } from "../services/api";
import { date, money, number } from "../utils/format";
import Modal from "../components/common/Modal";
import EmptyState from "../components/common/EmptyState";
import Toast from "../components/common/Toast";
import { printReport } from "../utils/print";

const today = () => new Date().toISOString().slice(0, 10);
const QUANTITY_TYPES = ["pieces", "bundles", "boxes"];
const UNIT_SINGULAR = { pieces: "piece", bundles: "bundle", boxes: "box" };
const freshForm = () => ({ name: "", company_name: "", quantity: "0", quantity_type: "pieces", price: "0.00", incoming_date: today() });

export default function Products() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [lowOnly, setLowOnly] = useState(false);
  const [archived, setArchived] = useState(false);
  const [sortBy, setSortBy] = useState("name");
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(freshForm());
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [error, setError] = useState("");
  const lowThreshold = Number(import.meta.env.VITE_LOW_STOCK_THRESHOLD || 50);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await api.products({ search, include_archived: archived, low_stock_only: lowOnly, page, page_size: 30 });
      setItems(result.items || []); setTotal(result.total ?? result.items?.length ?? 0);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [search, archived, lowOnly, page]);
  useEffect(() => { setPage(1); }, [search, archived, lowOnly]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);
  useEffect(() => {
    const handler = () => load();
    window.addEventListener("store-data-changed", handler);
    return () => window.removeEventListener("store-data-changed", handler);
  }, [load]);

  const sortedItems = useMemo(() => [...items].sort((a, b) => {
    const left = a[sortBy]; const right = b[sortBy];
    if (sortBy === "quantity" || sortBy === "price") return Number(left) - Number(right);
    return String(left ?? "").localeCompare(String(right ?? ""));
  }), [items, sortBy]);

  const stockByType = useMemo(() => QUANTITY_TYPES
    .map((type) => {
      const quantity = items.filter((item) => item.is_active && item.quantity_type === type)
        .reduce((sum, item) => sum + Number(item.quantity), 0);
      return quantity ? `${number(quantity)} ${type}` : null;
    }).filter(Boolean).join(" · "), [items]);

  const openCreate = () => { setEditing(null); setForm(freshForm()); setModal(true); };
  const openEdit = (item) => {
    setEditing(item);
    setForm({
      name: item.name,
      company_name: item.company_name || "",
      quantity: "0.00",
      quantity_type: item.quantity_type || "pieces",
      price: String(item.price ?? "0.00"),
      incoming_date: item.incoming_date,
    });
    setModal(true);
  };
  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  async function save(event) {
    event.preventDefault(); setBusy(true);
    try {
      const quantityText = form.quantity.trim();
      const quantity = Number(quantityText);
      const price = Number(form.price);
      if (!/^\d+(?:\.\d{1,2})?$/.test(quantityText) || !Number.isFinite(quantity) || quantity < 0) {
        throw new Error("Enter a non-negative quantity with at most 2 decimal places.");
      }
      if (!Number.isFinite(price) || price < 0) throw new Error("Enter a valid non-negative product price.");
      if (!QUANTITY_TYPES.includes(form.quantity_type)) throw new Error("Choose pieces, bundles, or boxes.");
      const payload = {
        name: form.name.trim(),
        company_name: form.company_name.trim(),
        quantity_type: form.quantity_type,
        price: price.toFixed(2),
        incoming_date: form.incoming_date,
      };
      if (!payload.name) throw new Error("Enter a product name.");
      if (editing) {
        payload.quantity_to_add = quantity.toFixed(2);
        const updated = await api.updateProduct(editing.id, payload);
        setToast({ message: "Added " + quantity.toFixed(2) + " " + form.quantity_type + ". New stock: " + number(updated.quantity) + "." });
      } else {
        payload.quantity = quantity.toFixed(2);
        await api.createProduct(payload);
        setToast({ message: "Product added to inventory." });
      }
      setModal(false); await load();
    } catch (err) { setToast({ type: "error", message: err.message }); }
    finally { setBusy(false); }
  }

  async function adjust(item, delta) {
    try {
      await api.adjustStock(item.id, delta);
      setToast({ message: `Stock updated for ${item.name}.` });
      await load();
    } catch (err) { setToast({ type: "error", message: err.message }); }
  }

  async function remove(item) {
    if (!window.confirm(`Remove “${item.name}”? Products with sales history will be archived so previous sales remain available.`)) return;
    try {
      const result = await api.deleteProduct(item.id);
      setToast({ message: result?.action === "archived" ? "Product archived. Sales history is preserved." : "Product deleted." });
      await load();
    } catch (err) { setToast({ type: "error", message: err.message }); }
  }

  return <div className="page-content">
    <div className="page-heading"><div><span className="eyebrow">INVENTORY MANAGEMENT</span><h1>Products</h1><p>Track stock by its selling unit and maintain a default price for new sales.</p></div><div className="heading-actions no-print"><button className="button button-secondary" onClick={printReport}><Printer size={16} /> Print list</button><button className="button button-primary" onClick={openCreate}><Plus size={17} /> Add product</button></div></div>
    <div className="inventory-strip"><div><span className="strip-label">PRODUCT LINES</span><strong>{number(total)}</strong></div><i /><div><span className="strip-label">VISIBLE STOCK MIX</span><strong className="strip-live">{stockByType || "—"}</strong></div><i /><div><span className="strip-label">LOW STOCK THRESHOLD</span><strong>{lowThreshold} <small>units per product</small></strong></div></div>
    <section className="panel table-panel print-area">
      <div className="table-toolbar no-print"><div className="search-box"><Search size={17} /><input placeholder="Search product or company…" value={search} onChange={(e) => setSearch(e.target.value)} /></div><div className="toolbar-actions"><button className={`filter-button ${lowOnly ? "filter-active" : ""}`} onClick={() => setLowOnly(!lowOnly)}><SlidersHorizontal size={15} /> Low stock</button><select aria-label="Sort products" value={sortBy} onChange={(e) => setSortBy(e.target.value)}><option value="name">Sort: Name</option><option value="quantity">Sort: Quantity</option><option value="price">Sort: Price</option><option value="incoming_date">Sort: Incoming date</option></select><label className="archive-toggle"><input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Show archived</label><button className="icon-button" onClick={load} aria-label="Refresh products"><RefreshCw size={16} /></button></div></div>
      <div className="print-heading"><h2>Product inventory</h2><p>Printed {new Date().toLocaleString("en-IN")}</p></div>
      {error && <div className="inline-error">{error} <button onClick={load}>Retry</button></div>}
      {loading ? <div className="loading-row"><span className="spinner" /> Loading inventory…</div> : items.length === 0 ? <EmptyState title="No products found" message={search ? "Try another name or company." : "Add your first product to start tracking stock."} /> :
        <div className="table-scroll"><table><thead><tr><th>PRODUCT</th><th>COMPANY</th><th>AVAILABLE QTY</th><th>DEFAULT PRICE / UNIT</th><th>INCOMING DATE</th><th>STATUS</th><th className="no-print">ACTIONS</th></tr></thead>
          <tbody>{sortedItems.map((item) => <tr key={item.id}>
            <td><div className="product-cell"><span className="product-glyph"><PackagePlus size={17} /></span><div><strong>{item.name}</strong><small>{item.id.slice(0, 8).toUpperCase()}</small></div></div></td>
            <td>{item.company_name || <span className="muted-cell">—</span>}</td>
            <td><strong className={item.quantity <= lowThreshold ? "quantity-low" : "quantity-normal"}>{number(item.quantity)}</strong><span className="unit-label"> {item.quantity_type || "pieces"}</span></td>
            <td>{money(item.price)}</td>
            <td>{date(item.incoming_date)}</td>
            <td>{item.is_active ? item.quantity <= lowThreshold ? <span className="status-pill status-low">Low stock</span> : <span className="status-pill status-good">In stock</span> : <span className="status-pill status-muted">Archived</span>}</td>
            <td className="no-print"><div className="row-actions">
              {item.is_active && <><button className="mini-action" onClick={() => adjust(item, 1)} title={`Add one ${item.quantity_type}`}><ArrowUp size={14} /> 1</button><button className="mini-action" onClick={() => adjust(item, -1)} title={`Remove one ${item.quantity_type}`} disabled={item.quantity <= 0}><ArrowDown size={14} /> 1</button><button className="icon-button small-icon" onClick={() => openEdit(item)} title="Edit"><Edit3 size={15} /></button></>}
              {item.is_active ? null : <span className="muted-cell">Archived</span>}
              <button className="icon-button small-icon danger-icon" onClick={() => remove(item)} title="Delete or archive"><Trash2 size={15} /></button>
            </div></td>
          </tr>)}</tbody></table></div>}
      <div className="table-footer"><span>Showing {items.length ? (page - 1) * 30 + 1 : 0}–{(page - 1) * 30 + items.length} of {number(total)} products</span><div className="pagination no-print"><button className="button button-secondary" disabled={page <= 1 || loading} onClick={() => setPage((v) => v - 1)}>Previous</button><span>Page {page}</span><button className="button button-secondary" disabled={page * 30 >= total || loading} onClick={() => setPage((v) => v + 1)}>Next</button></div></div>
    </section>
    {modal && <Modal title={editing ? "Edit product" : "Add a product"} description={editing ? "Update product details and add stock to the existing quantity. Stock is never overwritten." : "Add a new line to your store inventory."} onClose={() => setModal(false)}>
      <form className="form-stack" onSubmit={save}>
        <label>Product name<input value={form.name} onChange={(e) => updateForm("name", e.target.value)} placeholder="e.g. Dinner plate, 10 inch" required maxLength={180} autoFocus /></label>
        <label>Company / brand<input value={form.company_name} onChange={(e) => updateForm("company_name", e.target.value)} placeholder="e.g. La Opala" maxLength={180} /></label>
        <div className="form-grid">
          <label>{editing ? "Additional stock to add" : "Opening quantity"}<input type="number" min="0" step="0.01" value={form.quantity} onChange={(e) => updateForm("quantity", e.target.value)} required /></label>
          <label>Quantity type<select value={form.quantity_type} onChange={(e) => updateForm("quantity_type", e.target.value)}>{QUANTITY_TYPES.map((type) => <option key={type} value={type}>{type[0].toUpperCase() + type.slice(1)}</option>)}</select></label>
        </div>
        <div className="form-grid">
          <label>Default selling price per {UNIT_SINGULAR[form.quantity_type]} (₹)<input type="number" min="0" step="0.01" value={form.price} onChange={(e) => updateForm("price", e.target.value)} required /></label>
          <label>Incoming date<input type="date" value={form.incoming_date} onChange={(e) => updateForm("incoming_date", e.target.value)} required /></label>
        </div>
        {editing && <div className="stock-preview"><span>Current stock → after addition</span><strong>{number(editing.quantity)} → {number(Number(editing.quantity) + (Number(form.quantity) || 0))} <small>{form.quantity_type}</small></strong></div>}
        <p className="form-hint">Quantities support up to 2 decimal places. Stock and price use the selected unit. Pieces, bundles and boxes are tracked separately; the app does not automatically convert between them. {editing ? "The quantity entered above is added to the current database stock. A product’s quantity type cannot be changed once it has sales history." : "Each saved sale keeps its own price even if this default changes later."}</p>
        <div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setModal(false)}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Add product"}</button></div>
      </form>
    </Modal>}
    {toast && <Toast toast={toast} />}
  </div>;
}

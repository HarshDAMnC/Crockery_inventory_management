import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Edit3, Plus, Printer, RefreshCw, Search, ShoppingBag, Trash2 } from "lucide-react";
import { api, getAllProducts } from "../services/api";
import { date, dateTimeLocal, isoFromLocal, money, number } from "../utils/format";
import Modal from "../components/common/Modal";
import EmptyState from "../components/common/EmptyState";
import Toast from "../components/common/Toast";
import { printReport } from "../utils/print";

const nowLocal = () => dateTimeLocal(new Date());
const UNIT_SINGULAR = { pieces: "piece", bundles: "bundle", boxes: "box" };
const freshForm = () => ({ product_id: "", quantity: "1", price: "0.00", customer_name: "", sold_at: nowLocal() });
const freshBatchLine = (products, key) => ({ key, product_id: products[0]?.id || "", quantity: "1", price: String(products[0]?.price ?? "0.00") });

export default function Sales() {
  const [items, setItems] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [productFilter, setProductFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sortOrder, setSortOrder] = useState("desc");
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(freshForm());
  const [batchItems, setBatchItems] = useState([]);
  const [batchCustomerName, setBatchCustomerName] = useState("");
  const [batchSoldAt, setBatchSoldAt] = useState(nowLocal());
  const nextBatchKey = useRef(2);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [error, setError] = useState("");

  const loadProducts = useCallback(async () => {
    try { setProducts((await getAllProducts()).filter((p) => p.is_active)); }
    catch (err) { setError(err.message); }
  }, []);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await api.sales({ search, product_id: productFilter || undefined, start_date: startDate || undefined, end_date: endDate || undefined, page, page_size: 30 });
      setItems(result.items || []); setTotal(result.total ?? result.items?.length ?? 0);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [search, productFilter, startDate, endDate, page]);

  useEffect(() => { setPage(1); }, [search, productFilter, startDate, endDate]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);
  useEffect(() => { loadProducts(); }, [loadProducts]);
  useEffect(() => {
    const handler = () => { load(); loadProducts(); };
    window.addEventListener("store-data-changed", handler);
    return () => window.removeEventListener("store-data-changed", handler);
  }, [load, loadProducts]);

  const selectedProduct = useMemo(() => products.find((p) => p.id === form.product_id), [products, form.product_id]);
  const openCreate = () => {
    setEditing(null);
    nextBatchKey.current = 2;
    setBatchItems([freshBatchLine(products, 1)]);
    setBatchCustomerName("");
    setBatchSoldAt(nowLocal());
    setForm(freshForm());
    setModal(true);
  };
  const openEdit = (item) => {
    setEditing(item);
    if (item.product && !item.product.is_active) {
      setProducts((current) => current.some((p) => p.id === item.product_id) ? current : [...current, item.product]);
    }
    setForm({
      product_id: item.product_id,
      quantity: String(item.quantity),
      price: String(item.price ?? "0.00"),
      customer_name: item.customer_name || "",
      sold_at: dateTimeLocal(item.sold_at),
    });
    setModal(true);
  };
  const updateForm = (key, value) => setForm((current) => {
    if (key === "product_id") {
      const product = products.find((item) => item.id === value);
      return { ...current, product_id: value, price: String(product?.price ?? "0.00") };
    }
    return { ...current, [key]: value };
  });

  function addBatchItem() {
    if (batchItems.length >= 50) return;
    setBatchItems((current) => [...current, freshBatchLine(products, nextBatchKey.current++)]);
  }

  function updateBatchItem(key, field, value) {
    setBatchItems((current) => current.map((line) => {
      if (line.key !== key) return line;
      if (field === "product_id") {
        const product = products.find((item) => item.id === value);
        return { ...line, product_id: value, price: String(product?.price ?? "0.00") };
      }
      return { ...line, [field]: value };
    }));
  }

  function removeBatchItem(key) {
    setBatchItems((current) => current.length > 1 ? current.filter((line) => line.key !== key) : current);
  }

  async function save(event) {
    event.preventDefault(); setBusy(true);
    try {
      if (editing) {
        const quantityText = form.quantity.trim();
        const quantity = Number(quantityText);
        const price = Number(form.price);
        if (!/^\\d+(?:\\.\\d{1,2})?$/.test(quantityText) || !Number.isFinite(quantity) || quantity <= 0) {
          throw new Error("Enter a positive quantity with at most 2 decimal places.");
        }
        if (!Number.isFinite(price) || price < 0) throw new Error("Enter a valid non-negative sale price.");
        if (!form.product_id) throw new Error("Select a product.");
        await api.updateSale(editing.id, {
          product_id: form.product_id,
          quantity: quantity.toFixed(2),
          price: price.toFixed(2),
          customer_name: form.customer_name.trim(),
          sold_at: isoFromLocal(form.sold_at),
        });
        setToast({ message: "Sale updated and inventory reconciled." });
      } else {
        if (!batchItems.length) throw new Error("Add at least one sale item.");
        const items = batchItems.map((line) => {
          const quantityText = line.quantity.trim();
          const quantity = Number(quantityText);
          const price = Number(line.price);
          if (!line.product_id) throw new Error("Select a product for every sale item.");
          if (!/^\\d+(?:\\.\\d{1,2})?$/.test(quantityText) || !Number.isFinite(quantity) || quantity <= 0) {
            throw new Error("Every sale quantity must be positive with at most 2 decimal places.");
          }
          if (!Number.isFinite(price) || price < 0) throw new Error("Enter a valid non-negative price for every item.");
          return { product_id: line.product_id, quantity: quantity.toFixed(2), price: price.toFixed(2) };
        });
        await api.createSalesBatch({
          items,
          customer_name: batchCustomerName.trim(),
          sold_at: isoFromLocal(batchSoldAt),
        });
        setToast({ message: "All " + items.length + " sale items recorded atomically and stock updated." });
      }
      setModal(false); await Promise.all([load(), loadProducts()]);
    } catch (err) { setToast({ type: "error", message: err.message }); }
    finally { setBusy(false); }
  }

  async function remove(item) {
    const unit = item.quantity_type || item.product?.quantity_type || "pieces";
    if (!window.confirm(`Delete this sale of ${item.quantity} ${unit}? The quantity will be returned to inventory.`)) return;
    try {
      await api.deleteSale(item.id);
      setToast({ message: "Sale deleted and stock restored." });
      await Promise.all([load(), loadProducts()]);
    } catch (err) { setToast({ type: "error", message: err.message }); }
  }

  const totalUnitsByType = useMemo(() => {
    const counts = { pieces: 0, bundles: 0, boxes: 0 };
    items.forEach((item) => { counts[item.quantity_type || "pieces"] += Number(item.quantity); });
    return counts;
  }, [items]);
  const visibleUnits = Object.entries(totalUnitsByType).filter(([, value]) => value > 0)
    .map(([type, value]) => `${number(value)} ${type}`).join(" · ");
  const visibleRevenue = items.reduce((sum, item) => sum + Number(item.total_amount ?? Number(item.price || 0) * Number(item.quantity)), 0);
  const sortedItems = useMemo(() => [...items].sort((a, b) => sortOrder === "asc" ? new Date(a.sold_at) - new Date(b.sold_at) : new Date(b.sold_at) - new Date(a.sold_at)), [items, sortOrder]);

  return <div className="page-content">
    <div className="page-heading"><div><span className="eyebrow">SALES MANAGEMENT</span><h1>Sales</h1><p>Record the buyer and actual sale price; stock is deducted in the product’s unit.</p></div><div className="heading-actions no-print"><button className="button button-secondary" onClick={printReport}><Printer size={16} /> Print history</button><button className="button button-primary" onClick={openCreate} disabled={!products.length}><Plus size={17} /> Record sale</button></div></div>
    <div className="inventory-strip"><div><span className="strip-label">VISIBLE TRANSACTIONS</span><strong>{number(total)}</strong></div><i /><div><span className="strip-label">VISIBLE QUANTITY MIX</span><strong className="strip-live">{visibleUnits || "—"}</strong></div><i /><div><span className="strip-label">VISIBLE SALES VALUE</span><strong>{money(visibleRevenue)}</strong></div></div>
    <section className="panel table-panel print-area">
      <div className="table-toolbar sales-toolbar no-print">
        <div className="search-box"><Search size={17} /><input placeholder="Search product or company…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <div className="toolbar-actions">
          <select aria-label="Filter by product" value={productFilter} onChange={(e) => setProductFilter(e.target.value)}><option value="">All products</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><select aria-label="Sort sales by date" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)}><option value="desc">Newest first</option><option value="asc">Oldest first</option></select>
          <label className="date-filter"><CalendarDays size={14} /><input type="date" aria-label="Start date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></label>
          <label className="date-filter"><span>to</span><input type="date" aria-label="End date" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></label>
          <button className="icon-button" onClick={() => { load(); loadProducts(); }} aria-label="Refresh sales"><RefreshCw size={16} /></button>
        </div>
      </div>
      <div className="print-heading"><h2>Sales history</h2><p>Printed {new Date().toLocaleString("en-IN")}</p></div>
      {error && <div className="inline-error">{error} <button onClick={load}>Retry</button></div>}
      {loading ? <div className="loading-row"><span className="spinner" /> Loading sales…</div> : items.length === 0 ? <EmptyState title="No sales found" message="Record a sale to see it in your sales history. Stock will update automatically." /> :
        <div className="table-scroll"><table><thead><tr><th>PRODUCT</th><th>COMPANY</th><th>SOLD TO</th><th>QUANTITY</th><th>UNIT PRICE</th><th>LINE TOTAL</th><th>OUTGOING DATE</th><th className="no-print">ACTIONS</th></tr></thead>
          <tbody>{sortedItems.map((item) => <tr key={item.id}>
            <td><div className="product-cell"><span className="product-glyph sale-glyph"><ShoppingBag size={16} /></span><div><strong>{item.product?.name || "Unknown product"}</strong><small>{item.id.slice(0, 8).toUpperCase()}</small></div></div></td>
            <td>{item.product?.company_name || <span className="muted-cell">—</span>}</td>
            <td>{item.customer_name || <span className="muted-cell">—</span>}</td>
            <td><strong>{number(item.quantity)}</strong><span className="unit-label"> {item.quantity_type || "pieces"}</span></td>
            <td>{money(item.price)}</td>
            <td><strong>{money(item.total_amount ?? Number(item.price || 0) * Number(item.quantity))}</strong></td>
            <td>{date(item.sold_at)} <span className="time-label">{new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(item.sold_at))}</span></td>
            <td className="no-print"><div className="row-actions"><button className="icon-button small-icon" onClick={() => openEdit(item)} title="Edit sale"><Edit3 size={15} /></button><button className="icon-button small-icon danger-icon" onClick={() => remove(item)} title="Delete sale and restore stock"><Trash2 size={15} /></button></div></td>
          </tr>)}</tbody></table></div>}
      <div className="table-footer"><span>Showing {items.length ? (page - 1) * 30 + 1 : 0}–{(page - 1) * 30 + items.length} of {number(total)} transactions</span><div className="pagination no-print"><button className="button button-secondary" disabled={page <= 1 || loading} onClick={() => setPage((v) => v - 1)}>Previous</button><span>Page {page}</span><button className="button button-secondary" disabled={page * 30 >= total || loading} onClick={() => setPage((v) => v + 1)}>Next</button></div></div>
    </section>
    {modal && <Modal title={editing ? "Edit sale" : "Record multiple sales"} description={editing ? "The database restores and deducts stock atomically when this sale is edited." : "Add several products and submit them together. The database validates and saves every line in one transaction."} onClose={() => setModal(false)}>
      <form className="form-stack" onSubmit={save}>
        {editing ? <>
          <label>Product<select value={form.product_id} onChange={(e) => updateForm("product_id", e.target.value)} required><option value="">Select a product</option>{products.filter((p) => p.is_active !== false || (editing && editing.product_id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}{p.is_active === false ? " · Archived (existing sale)" : ` · ${number(p.quantity)} ${p.quantity_type || "pieces"} available`}</option>)}</select></label>
          {selectedProduct && <div className={`stock-preview ${selectedProduct.quantity < Number(form.quantity) ? "stock-preview-low" : ""}`}><span>{selectedProduct.is_active === false ? "Archived product · existing sale only" : "Available now"}</span><strong>{selectedProduct.is_active === false ? "Archived" : <>{number(selectedProduct.quantity)} <small>{selectedProduct.quantity_type || "pieces"}</small></>}</strong></div>}
          <label>Sold to (customer name)<input type="text" maxLength="180" value={form.customer_name} onChange={(e) => updateForm("customer_name", e.target.value)} placeholder="Customer / buyer name" /></label>
          <div className="form-grid">
            <label>Quantity sold ({selectedProduct?.quantity_type || "unit"})<input type="number" min="0.01" step="0.01" value={form.quantity} onChange={(e) => updateForm("quantity", e.target.value)} required /></label>
            <label>Sale price per {UNIT_SINGULAR[selectedProduct?.quantity_type] || "unit"} (₹)<input type="number" min="0" step="0.01" value={form.price} onChange={(e) => updateForm("price", e.target.value)} required /></label>
          </div>
          <label>Sale date & time<input type="datetime-local" value={form.sold_at} onChange={(e) => updateForm("sold_at", e.target.value)} required /></label>
          <div className="stock-preview"><span>Line total</span><strong>{money(Number(form.quantity || 0) * Number(form.price || 0))}</strong></div>
        </> : <>
          <label>Sold to (customer name)<input type="text" maxLength="180" value={batchCustomerName} onChange={(e) => setBatchCustomerName(e.target.value)} placeholder="Customer / buyer name" /></label>
          <label>Sale date & time<input type="datetime-local" value={batchSoldAt} onChange={(e) => setBatchSoldAt(e.target.value)} required /></label>
          <div className="form-section-heading"><strong>Sale items</strong><span className="muted-cell">{batchItems.length} / 50 items</span></div>
          {batchItems.map((line, index) => {
            const product = products.find((item) => item.id === line.product_id);
            return <section className="panel form-stack" key={line.key} style={{ padding: "14px", gap: "12px" }}>
              <div className="section-heading"><strong>Item {index + 1}</strong>{batchItems.length > 1 && <button type="button" className="icon-button small-icon danger-icon" onClick={() => removeBatchItem(line.key)} title="Remove item"><Trash2 size={15} /></button>}</div>
              <label>Product<select value={line.product_id} onChange={(e) => updateBatchItem(line.key, "product_id", e.target.value)} required><option value="">Select a product</option>{products.filter((item) => item.is_active).map((item) => <option key={item.id} value={item.id}>{item.name} · {number(item.quantity)} {item.quantity_type || "pieces"} available</option>)}</select></label>
              {product && <div className="stock-preview"><span>Available stock</span><strong>{number(product.quantity)} <small>{product.quantity_type || "pieces"}</small></strong></div>}
              <div className="form-grid">
                <label>Quantity ({product?.quantity_type || "unit"})<input type="number" min="0.01" step="0.01" value={line.quantity} onChange={(e) => updateBatchItem(line.key, "quantity", e.target.value)} required /></label>
                <label>Price per {UNIT_SINGULAR[product?.quantity_type] || "unit"} (₹)<input type="number" min="0" step="0.01" value={line.price} onChange={(e) => updateBatchItem(line.key, "price", e.target.value)} required /></label>
              </div>
              <div className="form-hint">Line total: <strong>{money(Number(line.quantity || 0) * Number(line.price || 0))}</strong></div>
            </section>;
          })}
          <button type="button" className="button button-secondary" onClick={addBatchItem} disabled={batchItems.length >= 50}><Plus size={16} /> Add another product</button>
          <div className="stock-preview"><span>Grand total · {batchItems.length} sale items</span><strong>{money(batchItems.reduce((sum, line) => sum + Number(line.quantity || 0) * Number(line.price || 0), 0))}</strong></div>
          <p className="form-hint">All items share the same customer and sale time. The database checks combined quantities when a product appears more than once. If any item has insufficient stock, no item is saved and no stock is deducted.</p>
        </>}
        <div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setModal(false)}>Cancel</button><button className="button button-primary" disabled={busy || (!editing && !products.length)}>{busy ? "Saving…" : editing ? "Save changes" : "Confirm all sales"}</button></div>
      </form>
    </Modal>}
    {toast && <Toast toast={toast} />}
  </div>;
}

import { useCallback, useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Boxes, CalendarDays, Package, Printer, RefreshCw, TriangleAlert, Wallet } from "lucide-react";
import { api } from "../services/api";
import EmptyState from "../components/common/EmptyState";
import Toast from "../components/common/Toast";
import { money, number, monthLabel } from "../utils/format";
import { printReport } from "../utils/print";

const currentMonth = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);

export default function Overview() {
  const [summary, setSummary] = useState(null);
  const [months, setMonths] = useState([]);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [s, m] = await Promise.all([api.summary(), api.monthly(`${selectedMonth}-01`)]);
      setSummary(s); setMonths(Array.isArray(m) ? m : []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [selectedMonth]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const handler = () => { load(); setToast({ type: "info", message: "Store data updated from another session." }); };
    window.addEventListener("store-data-changed", handler);
    return () => window.removeEventListener("store-data-changed", handler);
  }, [load]);

  const maxRevenue = Math.max(1, ...months.map((m) => Number(m.revenue || 0)));
  const selected = months.find((m) => m.month_start?.slice(0, 7) === selectedMonth);
  const stock = summary?.stock_by_type || {};
  const sold = summary?.sales_by_type_this_month || {};
  const stockNote = [` ${number(stock.pieces)} pieces`, `${number(stock.bundles)} bundles`, `${number(stock.boxes)} boxes`].join(" · ");
  const soldNote = [`${number(sold.pieces)} pieces`, `${number(sold.bundles)} bundles`, `${number(sold.boxes)} boxes`].join(" · ");

  return <div className="page-content">
    <div className="page-heading"><div><span className="eyebrow">STORE OVERVIEW</span><h1>Good morning.</h1><p>Stock mix, monthly sales and revenue across your store.</p></div><div className="heading-actions no-print"><button className="button button-secondary" onClick={load}><RefreshCw size={16} /> Refresh</button><button className="button button-primary" onClick={printReport}><Printer size={16} /> Print report</button></div></div>
    {error && <div className="inline-error">{error} <button onClick={load}>Try again</button></div>}
    <div className="metric-grid">
      <Metric icon={Package} label="Active products" value={summary ? number(summary.total_active_products) : "—"} note="Product lines in your catalogue" />
      <Metric icon={Boxes} label="Stock by quantity type" value={summary ? `${number(stock.pieces)} / ${number(stock.bundles)} / ${number(stock.boxes)}` : "—"} note="Pieces · bundles · boxes" />
      <Metric icon={Wallet} label="Revenue this month" value={summary ? money(summary.revenue_this_month) : "—"} note={`${number(summary?.transactions_this_month)} sale transactions`} accent />
      <Metric icon={TriangleAlert} label="Low stock items" value={summary ? number(summary.low_stock_count) : "—"} note={`At or below ${summary?.low_stock_threshold ?? 5} of that product’s unit`} warning={Number(summary?.low_stock_count) > 0} />
    </div>
    <section className="panel chart-panel print-area">
      <div className="section-heading"><div><span className="eyebrow">SALES ACTIVITY</span><h2>Monthly sales value</h2><p>Revenue from recorded sale prices · last six months</p></div><div className="month-select no-print"><CalendarDays size={14} /><input type="month" value={selectedMonth} max={currentMonth()} onChange={(event) => setSelectedMonth(event.target.value)} /></div></div>
      {loading ? <div className="chart-loading"><span className="spinner" /> Loading sales history…</div> : months.length ? <div className="chart-wrap">
        <div className="chart-y-labels"><span>{money(maxRevenue)}</span><span>{money(maxRevenue * .66)}</span><span>{money(maxRevenue * .33)}</span><span>₹0</span></div>
        <div className="bar-chart">{months.map((m) => {
          const height = Number(m.revenue || 0) ? Math.max(4, Number(m.revenue) / maxRevenue * 100) : 0;
          return <div className="bar-group" key={m.month_start} title={`${money(m.revenue)} · ${number(m.transactions)} transactions`}>
            <div className="bar-track"><div className={`bar-fill ${m.month_start?.slice(0, 7) === selectedMonth ? "bar-current" : ""}`} style={{ height: `${height}%` }} /></div>
            <strong>{money(m.revenue)}</strong><span>{monthLabel(m.month_start)}</span>
          </div>;
        })}</div>
      </div> : <EmptyState title="No sales recorded yet" message="Your monthly sales chart will take shape after the first sale." />}
      <div className="chart-foot"><span><i className="legend-dot" /> Sale value (INR)</span><span>Sale date · Asia/Kolkata</span></div>
    </section>
    <div className="overview-bottom">
      <section className="panel insight-panel"><div className="insight-symbol"><ArrowDownRight size={19} /></div><div><span className="eyebrow">SELECTED MONTH</span><h3>{money(selected?.revenue)} recorded in {selected ? monthLabel(selected.month_start) : "this period"}</h3><p>{number(selected?.transactions)} transactions · {number(selected?.pieces_sold)} pieces · {number(selected?.bundles_sold)} bundles · {number(selected?.boxes_sold)} boxes sold.</p></div></section>
      <section className="panel note-panel"><span className="eyebrow">A NOTE ON THESE NUMBERS</span><p>Each sale stores its actual per-unit selling price and calculated line total. Product prices are defaults for new sales; changing a product’s default price does not alter historical sales.</p></section>
    </div>
    {toast && <Toast toast={toast} />}
  </div>;
}

function Metric({ icon: Icon, label, value, note, accent, warning }) {
  return <section className={`metric-card ${accent ? "metric-accent" : ""} ${warning ? "metric-warning" : ""}`}><div className="metric-top"><span>{label}</span><Icon size={18} /></div><strong>{value}</strong><small>{note}</small></section>;
}

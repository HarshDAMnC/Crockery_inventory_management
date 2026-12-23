import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { BarChart3, Boxes, LogOut, Moon, Package, Sun, Store, Wifi, Menu, X } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useTheme } from "../../contexts/ThemeContext";
import { useRealtime } from "../../hooks/useRealtime";

const storeName = import.meta.env.VITE_STORE_NAME || "Crockery Desk";
export default function Shell() {
  const { user, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const links = [
    { to: "/", label: "Overview", icon: BarChart3, end: true },
    { to: "/products", label: "Products", icon: Package },
    { to: "/sales", label: "Sales", icon: Boxes },
  ];
  useRealtime(() => window.dispatchEvent(new Event("store-data-changed")));
  async function logout() {
    try { await signOut(); navigate("/login"); } catch (error) { window.alert(error.message); }
  }
  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
      <div className="brand"><span className="brand-mark"><Store size={20} /></span><div><strong>{storeName}</strong><small>INVENTORY DESK</small></div><button className="icon-button mobile-close" onClick={() => setMenuOpen(false)}><X size={18} /></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav className="nav-list">{links.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-link ${isActive ? "nav-active" : ""}`}><Icon size={18} strokeWidth={1.8} /><span>{label}</span></NavLink>)}</nav>
      <div className="sidebar-bottom">
        <div className="sync-note"><span className="sync-dot" /><span>Live data subscriptions</span></div>
        <div className="user-card"><div className="avatar">{(user?.email || "S").slice(0, 1).toUpperCase()}</div><div className="user-meta"><strong>Store account</strong><small>{user?.email}</small></div></div>
        <button className="nav-link utility-link" onClick={toggleTheme}>{theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}<span>{theme === "dark" ? "Light appearance" : "Dark appearance"}</span></button>
        <button className="nav-link utility-link" onClick={logout}><LogOut size={18} /><span>Sign out</span></button>
      </div>
    </aside>
    {menuOpen && <button className="mobile-scrim" onClick={() => setMenuOpen(false)} aria-label="Close menu" />}
    <main className="main-column">
      <header className="topbar no-print"><button className="icon-button mobile-menu" onClick={() => setMenuOpen(true)}><Menu size={20} /></button><div className="breadcrumb"><span>Store operations</span><b>/</b><strong>{links.find((item) => item.to === location.pathname)?.label || "Workspace"}</strong></div><div className="topbar-right"><span className="topbar-status"><Wifi size={15} /> Connected</span><span className="topbar-date">{new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" }).format(new Date())}</span></div></header>
      <Outlet />
    </main>
  </div>;
}
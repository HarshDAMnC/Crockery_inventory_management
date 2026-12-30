import { supabase } from "../lib/supabase";
const API_BASE = (import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? "http://localhost:8000" : "")).replace(/\/$/, "");
async function request(path, options = {}) {
  if (!API_BASE) throw new Error("FastAPI endpoint is not configured. Set VITE_API_BASE_URL in the frontend environment.");
  if (!supabase) throw new Error("Supabase is not configured. Add the frontend environment variables.");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Your session has expired. Please sign in again.");
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${session.access_token}`, ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
  });
  const payload = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.detail || payload?.message || `Request failed (${response.status})`);
  return payload;
}
const query = (values) => {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => { if (value !== undefined && value !== null && value !== "") params.set(key, String(value)); });
  return params.toString();
};
export const api = {
  health: () => fetch(`${API_BASE}/health`).then((r) => r.json()),
  products: (filters = {}) => request(`/api/products?${query(filters)}`),
  createProduct: (body) => request("/api/products", { method: "POST", body: JSON.stringify(body) }),
  updateProduct: (id, body) => request(`/api/products/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  adjustStock: (id, delta) => request(`/api/products/${id}/adjust`, { method: "POST", body: JSON.stringify({ delta }) }),
  deleteProduct: (id) => request(`/api/products/${id}`, { method: "DELETE" }),
  sales: (filters = {}) => request(`/api/sales?${query(filters)}`),
  createSale: (body) => request("/api/sales", { method: "POST", body: JSON.stringify(body) }),
  createSalesBatch: (body) => request("/api/sales/batch", { method: "POST", body: JSON.stringify(body) }),
  updateSale: (id, body) => request(`/api/sales/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteSale: (id) => request(`/api/sales/${id}`, { method: "DELETE" }),
  summary: () => request("/api/dashboard/summary"),
  monthly: (month) => request(`/api/dashboard/monthly?${query({ month })}`),
};
export async function getAllProducts() {
  const all = [];
  let page = 1;
  while (true) {
    const result = await api.products({ page, page_size: 100 });
    all.push(...(result.items || []));
    if (!result.items?.length || result.items.length < 100 || all.length >= (result.total ?? Infinity)) break;
    page += 1;
  }
  return all;
}
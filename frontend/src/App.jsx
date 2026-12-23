import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./contexts/AuthContext";
import ProtectedRoute from "./components/layout/ProtectedRoute";
import Shell from "./components/layout/Shell";
import Login from "./pages/Login";
import Overview from "./pages/Overview";
import Products from "./pages/Products";
import Sales from "./pages/Sales";
import Setup from "./pages/Setup";
export default function App() {
  const { configured, loading, user } = useAuth();
  if (!configured && !loading) return <Setup />;
  return <Routes>
    <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
    <Route element={<ProtectedRoute />}><Route element={<Shell />}>
      <Route index element={<Overview />} /><Route path="products" element={<Products />} /><Route path="sales" element={<Sales />} />
    </Route></Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}
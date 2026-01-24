import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { Toaster } from "./components/ui/sonner";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Stock from "./pages/Stock";
import Products from "./pages/Products";
import Users from "./pages/Users";
import Deposits from "./pages/Deposits";
import Support from "./pages/Support";
import Settings from "./pages/Settings";
import CloudUpload from "./pages/CloudUpload";
import BaseManagement from "./pages/BaseManagement";
import CookieOpen from "./pages/CookieOpen";
import Layout from "./components/Layout";
import "@/App.css";

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const auth = localStorage.getItem("admin_auth");
    if (auth === "true") {
      setIsAuthenticated(true);
    }
  }, []);

  const handleLogin = () => {
    localStorage.setItem("admin_auth", "true");
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    localStorage.removeItem("admin_auth");
    setIsAuthenticated(false);
  };

  return (
    <div className="App dark">
      <BrowserRouter>
        <Routes>
          {/* Public route for cookie opener - no auth required */}
          <Route path="/open" element={<CookieOpen />} />
          
          <Route
            path="/login"
            element={
              isAuthenticated ? (
                <Navigate to="/" replace />
              ) : (
                <Login onLogin={handleLogin} />
              )
            }
          />
          <Route
            path="/*"
            element={
              isAuthenticated ? (
                <Layout onLogout={handleLogout}>
                  <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/stock" element={<Stock />} />
                    <Route path="/products" element={<Products />} />
                    <Route path="/users" element={<Users />} />
                    <Route path="/deposits" element={<Deposits />} />
                    <Route path="/cloud-upload" element={<CloudUpload />} />
                    <Route path="/bases" element={<BaseManagement />} />
                    <Route path="/support" element={<Support />} />
                    <Route path="/settings" element={<Settings />} />
                  </Routes>
                </Layout>
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
        </Routes>
      </BrowserRouter>
      <Toaster position="top-right" richColors />
    </div>
  );
}

export default App;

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
import StoreProducts from "./pages/StoreProducts";
import Layout from "./components/Layout";
import "@/App.css";

// Store imports
import { ThemeProvider } from "./context/ThemeContext";
import { CartProvider } from "./context/CartContext";
import { AuthProvider } from "./context/AuthContext";
import StoreLayout from "./components/store/StoreLayout";
import HomePage from "./pages/store/HomePage";
import ShopPage from "./pages/store/ShopPage";
import CategoryPage from "./pages/store/CategoryPage";
import CartPage from "./pages/store/CartPage";
import CheckoutPage from "./pages/store/CheckoutPage";
import LoginPage from "./pages/store/LoginPage";
import RegisterPage from "./pages/store/RegisterPage";
import AccountPage from "./pages/store/AccountPage";
import AccountPageDemo from "./pages/store/AccountPageDemo";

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
    <ThemeProvider>
      <AuthProvider>
        <CartProvider>
          <BrowserRouter>
            <Routes>
              {/* Store Routes - Public */}
              <Route path="/store" element={<StoreLayout><HomePage /></StoreLayout>} />
              <Route path="/store/shop" element={<StoreLayout><ShopPage /></StoreLayout>} />
              <Route path="/store/category/:categoryId" element={<StoreLayout><CategoryPage /></StoreLayout>} />
              <Route path="/store/cart" element={<StoreLayout><CartPage /></StoreLayout>} />
              <Route path="/store/checkout" element={<StoreLayout><CheckoutPage /></StoreLayout>} />
              <Route path="/store/login" element={<StoreLayout><LoginPage /></StoreLayout>} />
              <Route path="/store/register" element={<StoreLayout><RegisterPage /></StoreLayout>} />
              <Route path="/store/account" element={<StoreLayout><AccountPage /></StoreLayout>} />
              <Route path="/store/account-demo" element={<AccountPageDemo />} />

              {/* Admin Routes */}
              <Route
                path="/login"
                element={
                  isAuthenticated ? (
                    <Navigate to="/admin" replace />
                  ) : (
                    <Login onLogin={handleLogin} />
                  )
                }
              />
              <Route
                path="/admin/*"
                element={
                  isAuthenticated ? (
                    <Layout onLogout={handleLogout}>
                      <Routes>
                        <Route path="/" element={<Dashboard />} />
                        <Route path="/stock" element={<Stock />} />
                        <Route path="/store-products" element={<StoreProducts />} />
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
              
              {/* Default redirect to store */}
              <Route path="/" element={<Navigate to="/store" replace />} />
              <Route path="*" element={<Navigate to="/store" replace />} />
            </Routes>
          </BrowserRouter>
          <Toaster position="top-right" richColors />
        </CartProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;

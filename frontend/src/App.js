import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { Toaster } from "./components/ui/sonner";
import ScrollToTop, { useLenis } from "./components/ScrollToTop";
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
import SliderManagement from "./pages/SliderManagement";
import CategoryManagement from "./pages/CategoryManagement";
import ManualOrders from "./pages/ManualOrders";
import ResellerApplications from "./pages/ResellerApplications";
import Layout from "./components/Layout";
import "@/App.css";

// Store imports
import { ThemeProvider } from "./context/ThemeContext";
import { CartProvider } from "./context/CartContext";
import { AuthProvider } from "./context/AuthContext";
import HomePage from "./pages/store/HomePage";
import ShopPage from "./pages/store/ShopPage";
import ProductDetailPage from "./pages/store/ProductDetailPage";
import CartPage from "./pages/store/CartPage";
import CheckoutPage from "./pages/store/CheckoutPage";
import LoginPage from "./pages/store/LoginPage";
import RegisterPage from "./pages/store/RegisterPage";
import AccountPage from "./pages/store/AccountPage";
import PurchasesPage from "./pages/store/PurchasesPage";
import BecomeSellerPage from "./pages/store/BecomeSellerPage";
import SellerDashboard from "./pages/store/SellerDashboard";
import AddEditProduct from "./pages/store/AddEditProduct";
import SellerStorePage from "./pages/store/SellerStorePage";
import SellerProductPage from "./pages/store/SellerProductPage";
import WalletPage from "./pages/store/WalletPage";
import TransactionHistoryPage from "./pages/store/TransactionHistoryPage";
import StoreSettingsPage from "./pages/store/SettingsPage";
import DepositPage from "./pages/store/DepositPage";
import SellerManagement from "./pages/SellerManagement";
import FreepikDownloaderPage from "./pages/store/FreepikDownloaderPage";
import ExtensionPage from "./pages/store/ExtensionPage";
import ResellerPage from "./pages/store/ResellerPage";

// Lenis smooth scroll wrapper
const LenisWrapper = ({ children }) => {
  useLenis();
  return children;
};

function App() {
  // Lazy-initialize from localStorage to avoid first-render redirect race
  // that breaks admin deep-links (e.g. /admin/store-products reload).
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => typeof window !== 'undefined' && localStorage.getItem("admin_auth") === "true"
  );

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
            <LenisWrapper>
              <ScrollToTop />
              <Routes>
                {/* Store Routes - Public */}
                <Route path="/store" element={<HomePage />} />
                <Route path="/store/shop" element={<ShopPage />} />
                <Route path="/store/product/:productId" element={<ProductDetailPage />} />
                <Route path="/store/cart" element={<CartPage />} />
                <Route path="/store/checkout" element={<CheckoutPage />} />
                <Route path="/store/login" element={<LoginPage />} />
                <Route path="/store/register" element={<RegisterPage />} />
                <Route path="/store/account" element={<AccountPage />} />
                <Route path="/store/purchases" element={<PurchasesPage />} />
                <Route path="/store/wallet" element={<WalletPage />} />
                <Route path="/store/history" element={<TransactionHistoryPage />} />
                <Route path="/store/settings" element={<StoreSettingsPage />} />
                <Route path="/store/deposit" element={<DepositPage />} />
                <Route path="/store/freepik-downloader" element={<FreepikDownloaderPage />} />
                <Route path="/store/freepik" element={<FreepikDownloaderPage />} /> {/* Redirect old URL */}
                <Route path="/store/extension" element={<ExtensionPage />} />
                <Route path="/store/reseller" element={<ResellerPage />} />
                
                {/* Seller Routes */}
                <Route path="/store/become-seller" element={<BecomeSellerPage />} />
                <Route path="/store/seller/dashboard" element={<SellerDashboard />} />
                <Route path="/store/seller/add-product" element={<AddEditProduct />} />
                <Route path="/store/seller/edit-product/:productId" element={<AddEditProduct />} />
                
                {/* Public Seller Store Routes - Short URL format */}
                <Route path="/s/:shopSlug" element={<SellerStorePage />} />
                <Route path="/s/:shopSlug/:productId" element={<SellerProductPage />} />
                {/* Legacy store routes */}
                <Route path="/store/shop/:shopSlug" element={<SellerStorePage />} />
                <Route path="/store/shop/:shopSlug/product/:productId" element={<SellerProductPage />} />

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
                          <Route path="stock" element={<Stock />} />
                          <Route path="store-products" element={<StoreProducts />} />
                          <Route path="sliders" element={<SliderManagement />} />
                          <Route path="categories" element={<CategoryManagement />} />
                          <Route path="manual-orders" element={<ManualOrders />} />
                          <Route path="sellers" element={<SellerManagement />} />
                          <Route path="reseller-applications" element={<ResellerApplications />} />
                          <Route path="products" element={<Products />} />
                          <Route path="users" element={<Users />} />
                          <Route path="deposits" element={<Deposits />} />
                          <Route path="cloud-upload" element={<CloudUpload />} />
                          <Route path="bases" element={<BaseManagement />} />
                          <Route path="support" element={<Support />} />
                          <Route path="settings" element={<Settings />} />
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
            </LenisWrapper>
          </BrowserRouter>
          <Toaster position="top-right" richColors />
        </CartProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;

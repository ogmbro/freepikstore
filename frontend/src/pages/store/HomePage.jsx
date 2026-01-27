import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import ProductCard from '../../components/store/ProductCard';
import { 
  Search, ShoppingCart, User, Sun, Moon, Menu, X,
  Sparkles, Tv, Gamepad2, Shield, BookOpen, Code,
  ChevronRight, ArrowRight, Star, Zap, Clock, Headphones,
  TrendingUp, Package, Gift
} from 'lucide-react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const categories = [
  { id: 'ai-tools', name: 'AI Tools', icon: Sparkles, color: 'bg-violet-500', bgLight: 'bg-violet-50', textColor: 'text-violet-600' },
  { id: 'streaming', name: 'Streaming', icon: Tv, color: 'bg-rose-500', bgLight: 'bg-rose-50', textColor: 'text-rose-600' },
  { id: 'gaming', name: 'Gaming', icon: Gamepad2, color: 'bg-emerald-500', bgLight: 'bg-emerald-50', textColor: 'text-emerald-600' },
  { id: 'vpn', name: 'VPN', icon: Shield, color: 'bg-blue-500', bgLight: 'bg-blue-50', textColor: 'text-blue-600' },
  { id: 'education', name: 'Education', icon: BookOpen, color: 'bg-amber-500', bgLight: 'bg-amber-50', textColor: 'text-amber-600' },
  { id: 'software', name: 'Software', icon: Code, color: 'bg-indigo-500', bgLight: 'bg-indigo-50', textColor: 'text-indigo-600' },
];

const HomePage = () => {
  const { theme, toggleTheme } = useTheme();
  const { isLoggedIn, user } = useAuth();
  const { cartCount } = useCart();
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    fetchFeaturedProducts();
  }, []);

  const fetchFeaturedProducts = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/store/products/featured`);
      setFeaturedProducts(response.data.products || []);
    } catch (error) {
      console.error('Error fetching products:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      window.location.href = `/store/shop?search=${encodeURIComponent(searchQuery)}`;
    }
  };

  return (
    <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-950'}`}>
      {/* Header */}
      <header className={`sticky top-0 z-50 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'} border-b ${theme === 'light' ? 'border-gray-100' : 'border-gray-800'}`}>
        <div className="max-w-6xl mx-auto px-4">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <Link to="/store" className="flex items-center gap-2">
              <img src="/images/logo.jpg" alt="AI Bazaar" className="h-10 w-10 rounded-xl object-cover" />
              <span className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                AI Bazaar
              </span>
            </Link>

            {/* Desktop Nav */}
            <nav className="hidden md:flex items-center gap-1">
              {['Shop', 'Categories', 'Deals'].map((item) => (
                <Link
                  key={item}
                  to={item === 'Shop' ? '/store/shop' : item === 'Categories' ? '/store/shop' : '/store/shop'}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    theme === 'light' 
                      ? 'text-gray-600 hover:text-gray-900 hover:bg-gray-100' 
                      : 'text-gray-400 hover:text-white hover:bg-gray-800'
                  }`}
                >
                  {item}
                </Link>
              ))}
            </nav>

            {/* Actions */}
            <div className="flex items-center gap-2">
              <button
                onClick={toggleTheme}
                className={`p-2.5 rounded-xl transition-colors ${
                  theme === 'light' ? 'hover:bg-gray-100 text-gray-600' : 'hover:bg-gray-800 text-gray-400'
                }`}
              >
                {theme === 'light' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
              </button>

              <Link
                to="/store/cart"
                className={`relative p-2.5 rounded-xl transition-colors ${
                  theme === 'light' ? 'hover:bg-gray-100 text-gray-600' : 'hover:bg-gray-800 text-gray-400'
                }`}
              >
                <ShoppingCart className="h-5 w-5" />
                {cartCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-emerald-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
                    {cartCount}
                  </span>
                )}
              </Link>

              <Link
                to={isLoggedIn ? '/store/account' : '/store/login'}
                className={`p-2.5 rounded-xl transition-colors ${
                  theme === 'light' ? 'hover:bg-gray-100 text-gray-600' : 'hover:bg-gray-800 text-gray-400'
                }`}
              >
                <User className="h-5 w-5" />
              </Link>

              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className={`md:hidden p-2.5 rounded-xl transition-colors ${
                  theme === 'light' ? 'hover:bg-gray-100 text-gray-600' : 'hover:bg-gray-800 text-gray-400'
                }`}
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`md:hidden border-t ${theme === 'light' ? 'border-gray-100 bg-white' : 'border-gray-800 bg-gray-900'}`}
          >
            <div className="px-4 py-3 space-y-1">
              {['Shop', 'Categories', 'Deals'].map((item) => (
                <Link
                  key={item}
                  to="/store/shop"
                  className={`block px-4 py-3 rounded-xl text-sm font-medium ${
                    theme === 'light' ? 'text-gray-700 hover:bg-gray-100' : 'text-gray-300 hover:bg-gray-800'
                  }`}
                >
                  {item}
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {/* Hero Section */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-3xl overflow-hidden mb-8 ${
            theme === 'light' 
              ? 'bg-gradient-to-br from-violet-600 to-indigo-700' 
              : 'bg-gradient-to-br from-violet-900 to-indigo-950'
          }`}
        >
          <div className="px-6 py-10 md:px-10 md:py-14">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white/90 text-sm font-medium mb-4">
                <Zap className="h-4 w-4" />
                Premium Digital Store
              </span>
              <h1 className="text-3xl md:text-4xl font-bold text-white mb-4">
                Get Premium Accounts at Best Prices
              </h1>
              <p className="text-white/80 mb-6">
                AI Tools, Streaming, Gaming, VPN & more. Instant delivery, 24/7 support.
              </p>
              
              {/* Search Bar */}
              <form onSubmit={handleSearch} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search products..."
                    className="w-full pl-12 pr-4 py-3.5 rounded-xl bg-white/10 backdrop-blur-sm border border-white/20 text-white placeholder-white/50 focus:outline-none focus:bg-white/20 transition-colors"
                  />
                </div>
                <button
                  type="submit"
                  className="px-6 py-3.5 bg-white text-violet-700 font-semibold rounded-xl hover:bg-white/90 transition-colors"
                >
                  Search
                </button>
              </form>
            </div>
          </div>
        </motion.section>

        {/* Quick Stats */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="grid grid-cols-3 gap-4 mb-8"
        >
          {[
            { icon: Zap, label: 'Instant Delivery', value: '< 1 min' },
            { icon: Headphones, label: '24/7 Support', value: 'Always' },
            { icon: Star, label: 'Trusted', value: '1000+ Sales' },
          ].map((stat, i) => (
            <div
              key={i}
              className={`p-4 rounded-2xl text-center ${
                theme === 'light' ? 'bg-white' : 'bg-gray-900'
              }`}
            >
              <stat.icon className={`h-6 w-6 mx-auto mb-2 ${
                theme === 'light' ? 'text-violet-600' : 'text-violet-400'
              }`} />
              <p className={`text-xs ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                {stat.label}
              </p>
              <p className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                {stat.value}
              </p>
            </div>
          ))}
        </motion.section>

        {/* Categories */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mb-8"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className={`text-lg font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Categories
            </h2>
            <Link
              to="/store/shop"
              className={`text-sm font-medium flex items-center gap-1 ${
                theme === 'light' ? 'text-violet-600' : 'text-violet-400'
              }`}
            >
              See All <ChevronRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/store/category/${cat.id}`}
                className={`p-4 rounded-2xl text-center transition-all hover:scale-105 ${
                  theme === 'light' ? 'bg-white hover:shadow-lg' : 'bg-gray-900 hover:bg-gray-800'
                }`}
              >
                <div className={`w-12 h-12 mx-auto mb-3 rounded-xl ${cat.color} flex items-center justify-center`}>
                  <cat.icon className="h-6 w-6 text-white" />
                </div>
                <p className={`text-sm font-medium ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                  {cat.name}
                </p>
              </Link>
            ))}
          </div>
        </motion.section>

        {/* Featured Products */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="mb-8"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className={`text-lg font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Featured Products
            </h2>
            <Link
              to="/store/shop"
              className={`text-sm font-medium flex items-center gap-1 ${
                theme === 'light' ? 'text-violet-600' : 'text-violet-400'
              }`}
            >
              View All <ChevronRight className="h-4 w-4" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[...Array(4)].map((_, i) => (
                <div
                  key={i}
                  className={`h-48 rounded-2xl animate-pulse ${
                    theme === 'light' ? 'bg-gray-200' : 'bg-gray-800'
                  }`}
                />
              ))}
            </div>
          ) : featuredProducts.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {featuredProducts.slice(0, 8).map((product) => (
                <ProductCard key={product.id} product={product} compact />
              ))}
            </div>
          ) : (
            <div className={`text-center py-12 rounded-2xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}>
              <Package className={`h-12 w-12 mx-auto mb-3 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
              <p className={theme === 'light' ? 'text-gray-500' : 'text-gray-400'}>
                No products available
              </p>
            </div>
          )}
        </motion.section>

        {/* Promo Banner */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className={`rounded-3xl overflow-hidden mb-8 ${
            theme === 'light' ? 'bg-emerald-500' : 'bg-emerald-600'
          }`}
        >
          <div className="px-6 py-8 md:px-10 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center">
                <Gift className="h-7 w-7 text-white" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">Become a Reseller</h3>
                <p className="text-white/80 text-sm">Get special discounts and earn commissions</p>
              </div>
            </div>
            <Link
              to="/store/shop"
              className="px-6 py-3 bg-white text-emerald-600 font-semibold rounded-xl hover:bg-white/90 transition-colors flex items-center gap-2"
            >
              Learn More <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </motion.section>

        {/* Why Choose Us */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="mb-8"
        >
          <h2 className={`text-lg font-bold mb-4 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            Why Choose AI Bazaar?
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            {[
              { icon: Zap, title: 'Instant Delivery', desc: 'Get your product within seconds after purchase' },
              { icon: Shield, title: 'Secure Payments', desc: 'Multiple payment methods with full security' },
              { icon: Headphones, title: '24/7 Support', desc: 'Our team is always ready to help you' },
            ].map((item, i) => (
              <div
                key={i}
                className={`p-6 rounded-2xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
              >
                <div className={`w-12 h-12 rounded-xl mb-4 flex items-center justify-center ${
                  theme === 'light' ? 'bg-violet-100' : 'bg-violet-500/20'
                }`}>
                  <item.icon className={`h-6 w-6 ${theme === 'light' ? 'text-violet-600' : 'text-violet-400'}`} />
                </div>
                <h3 className={`font-semibold mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  {item.title}
                </h3>
                <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </motion.section>
      </main>

      {/* Footer */}
      <footer className={`border-t ${theme === 'light' ? 'border-gray-200 bg-white' : 'border-gray-800 bg-gray-900'}`}>
        <div className="max-w-6xl mx-auto px-4 py-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <img src="/images/logo.jpg" alt="AI Bazaar" className="h-8 w-8 rounded-lg" />
              <span className={`font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                AI Bazaar
              </span>
            </div>
            <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
              © 2026 AI Bazaar. All rights reserved.
            </p>
            <div className="flex items-center gap-4">
              <Link to="/store" className={`text-sm ${theme === 'light' ? 'text-gray-600 hover:text-gray-900' : 'text-gray-400 hover:text-white'}`}>
                Terms
              </Link>
              <Link to="/store" className={`text-sm ${theme === 'light' ? 'text-gray-600 hover:text-gray-900' : 'text-gray-400 hover:text-white'}`}>
                Privacy
              </Link>
              <Link to="/store" className={`text-sm ${theme === 'light' ? 'text-gray-600 hover:text-gray-900' : 'text-gray-400 hover:text-white'}`}>
                Contact
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;

import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import ProductCard from '../../components/store/ProductCard';
import FloatingSupport from '../../components/FloatingSupport';
import { 
  Search, ShoppingCart, User, Sun, Moon, Menu, X,
  Sparkles, Tv, Gamepad2, Shield, BookOpen, Code,
  ChevronRight, ChevronLeft, ArrowRight, Zap, CheckCircle2, Headphones,
  Package, TrendingUp, Grid3X3, ChevronDown, FolderOpen, Store, Download
} from 'lucide-react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

// Icon mapping for dynamic categories
const iconMap = {
  sparkles: Sparkles,
  tv: Tv,
  gamepad: Gamepad2,
  shield: Shield,
  book: BookOpen,
  code: Code,
  default: FolderOpen
};

// Color gradients mapping
const colorGradients = {
  violet: 'from-violet-500 to-purple-600',
  rose: 'from-rose-500 to-pink-600',
  emerald: 'from-emerald-500 to-teal-600',
  blue: 'from-blue-500 to-cyan-600',
  amber: 'from-amber-500 to-orange-600',
  indigo: 'from-indigo-500 to-blue-600',
  red: 'from-red-500 to-rose-600',
  green: 'from-green-500 to-emerald-600',
  default: 'from-slate-500 to-slate-600'
};

const HomePage = () => {
  const { theme, toggleTheme } = useTheme();
  const { isLoggedIn } = useAuth();
  const { cartCount } = useCart();
  const navigate = useNavigate();
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  
  // Slider state
  const [sliders, setSliders] = useState([]);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const [featuredSellerProducts, setFeaturedSellerProducts] = useState([]);
  const [socialGroups, setSocialGroups] = useState({ facebook_group: '', telegram_group: '' });

  useEffect(() => {
    fetchData();
  }, []);

  // Auto-slide effect
  useEffect(() => {
    if (!isAutoPlaying || sliders.length <= 1) return;
    
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % sliders.length);
    }, 5000);
    
    return () => clearInterval(interval);
  }, [isAutoPlaying, sliders.length]);

  const fetchData = async () => {
    try {
      const [slidersRes, productsRes, categoriesRes, featuredSellerRes, socialGroupsRes] = await Promise.all([
        axios.get(`${API_URL}/api/store/sliders`),
        axios.get(`${API_URL}/api/store/featured-products`),
        axios.get(`${API_URL}/api/store/categories`),
        axios.get(`${API_URL}/api/store/featured-seller-products`),
        axios.get(`${API_URL}/api/store/social-groups`)
      ]);
      
      setSliders(slidersRes.data.sliders || [{
        id: 'default',
        title: 'Premium Accounts',
        subtitle: 'Best Prices',
        description: 'AI Tools, Streaming, Gaming, VPN & more. Instant delivery with 24/7 support.',
        button_text: 'Shop Now',
        button_link: '/store/shop',
        gradient_from: '#7c3aed',
        gradient_to: '#4f46e5'
      }]);
      
      setFeaturedProducts(productsRes.data.products || []);
      setCategories(categoriesRes.data.categories || []);
      setFeaturedSellerProducts(featuredSellerRes.data.products || []);
      setSocialGroups(socialGroupsRes.data || { facebook_group: '', telegram_group: '' });
    } catch (error) {
      console.error('Error fetching data:', error);
      setSliders([{
        id: 'default',
        title: 'Premium Accounts',
        subtitle: 'Best Prices',
        description: 'AI Tools, Streaming, Gaming, VPN & more.',
        button_text: 'Shop Now',
        button_link: '/store/shop',
        gradient_from: '#7c3aed',
        gradient_to: '#4f46e5'
      }]);
    } finally {
      setLoading(false);
    }
  };

  const fetchSliders = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/store/sliders`);
      setSliders(response.data.sliders || []);
    } catch (error) {
      console.error('Error fetching sliders:', error);
      // Set default slider on error
      setSliders([{
        id: 'default',
        title: 'Premium Accounts',
        subtitle: 'Best Prices',
        description: 'AI Tools, Streaming, Gaming, VPN & more. Instant delivery with 24/7 support.',
        button_text: 'Shop Now',
        button_link: '/store/shop',
        gradient_from: '#7c3aed',
        gradient_to: '#4f46e5'
      }]);
    }
  };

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
      navigate(`/store/shop?search=${encodeURIComponent(searchQuery)}`);
    }
  };

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % sliders.length);
  }, [sliders.length]);

  const prevSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + sliders.length) % sliders.length);
  }, [sliders.length]);

  const isDark = theme === 'dark';
  const currentSlider = sliders[currentSlide] || {};

  return (
    <div className={`min-h-screen ${isDark ? 'bg-[#0a0a0f]' : 'bg-slate-50'}`}>
      {/* Navbar */}
      <header className={`sticky top-0 z-50 backdrop-blur-xl ${
        isDark ? 'bg-[#0a0a0f]/80 border-white/5' : 'bg-white/80 border-slate-200/50'
      } border-b`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <Link to="/store" className="flex items-center gap-3" data-testid="logo-link">
              <div className="relative">
                <img src="/images/logo.jpg" alt="AI Bazaar" className="h-9 w-9 rounded-xl object-cover ring-2 ring-violet-500/20" />
              </div>
              <span className={`text-xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                AI Bazaar
              </span>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-2">
              <Link
                to="/store/shop"
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  isDark 
                    ? 'text-slate-400 hover:text-white hover:bg-white/5' 
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                Shop
              </Link>
              
              <Link
                to="/store/freepik"
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  isDark 
                    ? 'text-slate-400 hover:text-white hover:bg-white/5' 
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
                data-testid="freepik-nav-link"
              >
                Freepik Downloader
              </Link>
              
              {/* Categories Dropdown - More Prominent Button */}
              <div className="relative">
                <button
                  onClick={() => setShowCategories(!showCategories)}
                  className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 flex items-center gap-2 ${
                    showCategories
                      ? 'bg-violet-600 text-white shadow-lg shadow-violet-500/25'
                      : isDark 
                        ? 'bg-violet-500/10 text-violet-400 hover:bg-violet-500/20 border border-violet-500/20' 
                        : 'bg-violet-100 text-violet-700 hover:bg-violet-200 border border-violet-200'
                  }`}
                  data-testid="categories-button"
                >
                  <Grid3X3 className="h-4 w-4" />
                  Categories
                  <ChevronDown className={`h-4 w-4 transition-transform ${showCategories ? 'rotate-180' : ''}`} />
                </button>
                
                <AnimatePresence>
                  {showCategories && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      transition={{ duration: 0.2 }}
                      className={`absolute top-full left-0 mt-2 w-64 rounded-2xl shadow-2xl overflow-hidden z-50 ${
                        isDark ? 'bg-[#12121a] border border-white/10' : 'bg-white border border-slate-200'
                      }`}
                    >
                      <div className="p-2">
                        {categories.length > 0 ? categories.map((cat) => {
                          const IconComponent = iconMap[cat.icon] || iconMap.default;
                          const gradient = colorGradients[cat.color] || colorGradients.default;
                          return (
                            <Link
                              key={cat.id}
                              to={`/store/shop?category=${cat.slug}`}
                              onClick={() => setShowCategories(false)}
                              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
                                isDark ? 'hover:bg-white/5' : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center`}>
                                <IconComponent className="h-5 w-5 text-white" />
                              </div>
                              <span className={`font-medium ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                {cat.name}
                              </span>
                            </Link>
                          );
                        }) : (
                          <div className={`px-4 py-3 text-center ${isDark ? 'text-zinc-500' : 'text-slate-400'}`}>
                            No categories yet
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              
              <Link
                to="/store/shop"
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  isDark 
                    ? 'text-slate-400 hover:text-white hover:bg-white/5' 
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                Deals
              </Link>
            </nav>

            {/* Actions */}
            <div className="flex items-center gap-1">
              <button
                onClick={toggleTheme}
                className={`p-2.5 rounded-xl transition-all duration-200 ${
                  isDark ? 'text-slate-400 hover:text-white hover:bg-white/5' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                }`}
                data-testid="theme-toggle"
              >
                {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>

              <Link
                to="/store/cart"
                className={`relative p-2.5 rounded-xl transition-all duration-200 ${
                  isDark ? 'text-slate-400 hover:text-white hover:bg-white/5' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                }`}
                data-testid="cart-link"
              >
                <ShoppingCart className="h-5 w-5" />
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-violet-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
                    {cartCount}
                  </span>
                )}
              </Link>

              <Link
                to={isLoggedIn ? '/store/account' : '/store/login'}
                className={`p-2.5 rounded-xl transition-all duration-200 ${
                  isDark ? 'text-slate-400 hover:text-white hover:bg-white/5' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                }`}
                data-testid="account-link"
              >
                <User className="h-5 w-5" />
              </Link>

              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className={`md:hidden p-2.5 rounded-xl transition-all duration-200 ${
                  isDark ? 'text-slate-400 hover:text-white hover:bg-white/5' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                }`}
                data-testid="mobile-menu-toggle"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Menu */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className={`md:hidden border-t ${isDark ? 'border-white/5 bg-[#0a0a0f]' : 'border-slate-200 bg-white'}`}
            >
              <div className="px-4 py-3 space-y-1">
                <Link
                  to="/store/freepik"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-4 py-3 rounded-xl text-sm font-medium ${
                    isDark ? 'text-slate-300 hover:bg-white/5' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                  data-testid="freepik-mobile-link"
                >
                  Freepik Downloader
                </Link>
                
                <Link
                  to="/store/shop"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-4 py-3 rounded-xl text-sm font-medium ${
                    isDark ? 'text-slate-300 hover:bg-white/5' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Shop
                </Link>
                <button
                  onClick={() => setShowCategories(!showCategories)}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium ${
                    isDark ? 'text-slate-300 hover:bg-white/5' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Grid3X3 className="h-4 w-4" /> Categories
                  </span>
                  <ChevronDown className={`h-4 w-4 transition-transform ${showCategories ? 'rotate-180' : ''}`} />
                </button>
                
                {showCategories && (
                  <div className="pl-4 space-y-1">
                    {categories.map((cat) => {
                      const IconComponent = iconMap[cat.icon] || iconMap.default;
                      const gradient = colorGradients[cat.color] || colorGradients.default;
                      return (
                        <Link
                          key={cat.id}
                          to={`/store/shop?category=${cat.slug}`}
                          onClick={() => { setShowCategories(false); setMobileMenuOpen(false); }}
                          className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm ${
                            isDark ? 'text-slate-400 hover:bg-white/5' : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${gradient} flex items-center justify-center`}>
                            <IconComponent className="h-4 w-4 text-white" />
                          </div>
                          {cat.name}
                        </Link>
                      );
                    })}
                  </div>
                )}
                
                <Link
                  to="/store/shop"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-4 py-3 rounded-xl text-sm font-medium ${
                    isDark ? 'text-slate-300 hover:bg-white/5' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Deals
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Click outside to close categories dropdown */}
      {showCategories && (
        <div 
          className="fixed inset-0 z-40" 
          onClick={() => setShowCategories(false)}
        />
      )}

      <main>
        {/* Hero Slider Section - Compact */}
        <section 
          className="relative overflow-hidden"
          onMouseEnter={() => setIsAutoPlaying(false)}
          onMouseLeave={() => setIsAutoPlaying(true)}
        >
          <div className="relative h-[320px] sm:h-[350px] md:h-[380px]">
            <AnimatePresence mode="wait">
              {sliders.length > 0 && (
                <motion.div
                  key={currentSlide}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5 }}
                  className="absolute inset-0"
                  style={{
                    background: currentSlider.image_url 
                      ? `linear-gradient(to right, rgba(0,0,0,0.8), rgba(0,0,0,0.4)), url(${currentSlider.image_url.startsWith('/api') ? API_URL + currentSlider.image_url : currentSlider.image_url})`
                      : `linear-gradient(135deg, ${currentSlider.gradient_from || '#7c3aed'}, ${currentSlider.gradient_to || '#4f46e5'})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center'
                  }}
                >
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 h-full flex items-center">
                    <div className="max-w-2xl">
                      <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5, delay: 0.1 }}
                      >
                        {currentSlider.subtitle && (
                          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium mb-4 bg-white/10 text-white/90 backdrop-blur-sm border border-white/20">
                            <Sparkles className="h-3 w-3" />
                            {currentSlider.subtitle}
                          </span>
                        )}
                        
                        <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-3 leading-tight">
                          {currentSlider.title}
                        </h1>
                        
                        {currentSlider.description && (
                          <p className="text-base sm:text-lg text-white/80 mb-6 max-w-lg">
                            {currentSlider.description}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-3">
                          {currentSlider.button_text && (
                            <Link
                              to={currentSlider.button_link || '/store/shop'}
                              className="inline-flex items-center gap-2 px-6 py-3 bg-white text-slate-900 font-semibold rounded-xl hover:bg-white/90 transition-all shadow-lg shadow-black/20"
                              data-testid="slider-cta"
                            >
                              {currentSlider.button_text}
                              <ArrowRight className="h-4 w-4" />
                            </Link>
                          )}
                          
                          {/* Search Bar - Compact */}
                          <form onSubmit={handleSearch} className="flex-1 min-w-[200px] max-w-sm hidden sm:flex">
                            <div className="relative flex-1">
                              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/50" />
                              <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search products..."
                                className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/10 backdrop-blur-sm border border-white/20 text-white placeholder-white/50 focus:outline-none focus:bg-white/20 text-sm"
                                data-testid="search-input"
                              />
                            </div>
                          </form>
                        </div>
                      </motion.div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Slider Controls */}
            {sliders.length > 1 && (
              <>
                <button
                  onClick={prevSlide}
                  className="absolute left-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/10 backdrop-blur-sm text-white hover:bg-white/20 transition-all z-10"
                  data-testid="slider-prev"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
                <button
                  onClick={nextSlide}
                  className="absolute right-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/10 backdrop-blur-sm text-white hover:bg-white/20 transition-all z-10"
                  data-testid="slider-next"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>

                {/* Dots Indicator */}
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-2 z-10">
                  {sliders.map((_, index) => (
                    <button
                      key={index}
                      onClick={() => setCurrentSlide(index)}
                      className={`w-2.5 h-2.5 rounded-full transition-all ${
                        index === currentSlide 
                          ? 'bg-white w-8' 
                          : 'bg-white/40 hover:bg-white/60'
                      }`}
                      data-testid={`slider-dot-${index}`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Trust Badges - Below Slider */}
          <div className={`py-6 ${isDark ? 'bg-[#0a0a0f]' : 'bg-white'} border-b ${isDark ? 'border-white/5' : 'border-slate-200'}`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="flex flex-wrap justify-center gap-8 sm:gap-16">
                {[
                  { icon: Zap, text: 'Instant Delivery' },
                  { icon: CheckCircle2, text: '100% Secure' },
                  { icon: Headphones, text: '24/7 Support' },
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <item.icon className={`h-5 w-5 ${isDark ? 'text-emerald-400' : 'text-emerald-500'}`} />
                    <span className={`text-sm font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      {item.text}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Featured Products */}
        <section className={`py-12 ${isDark ? 'bg-[#0a0a0f]' : 'bg-slate-50'}`}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="flex items-center justify-between mb-6"
            >
              <div>
                <h2 className={`text-xl sm:text-2xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Featured Products
                </h2>
                <p className={`text-sm mt-1 ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
                  Our most popular products
                </p>
              </div>
              <Link
                to="/store/shop"
                className={`text-sm font-medium flex items-center gap-1 transition-colors ${
                  isDark ? 'text-violet-400 hover:text-violet-300' : 'text-violet-600 hover:text-violet-700'
                }`}
              >
                View All <ChevronRight className="h-4 w-4" />
              </Link>
            </motion.div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                {[...Array(4)].map((_, i) => (
                  <div
                    key={i}
                    className={`h-64 sm:h-52 rounded-2xl animate-pulse ${
                      isDark ? 'bg-white/5' : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>
            ) : featuredProducts.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                {featuredProducts.slice(0, 8).map((product, i) => (
                  <motion.div
                    key={product.id}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.05 }}
                  >
                    <ProductCard product={product} />
                  </motion.div>
                ))}
              </div>
            ) : (
              <div className={`text-center py-16 rounded-2xl ${
                isDark ? 'bg-white/[0.02] border border-white/5' : 'bg-white border border-slate-200'
              }`}>
                <Package className={`h-12 w-12 mx-auto mb-4 ${isDark ? 'text-slate-600' : 'text-slate-300'}`} />
                <p className={`font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  No products available yet
                </p>
                <p className={`text-sm mt-1 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                  Check back soon for new arrivals
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Featured Seller Products */}
        {featuredSellerProducts.length > 0 && (
          <section className={`py-12 ${isDark ? 'bg-[#0d0d12]' : 'bg-white'}`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="flex items-center justify-between mb-6"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500">
                    <Store className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h2 className={`text-xl sm:text-2xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      Seller Products
                    </h2>
                    <p className={`text-sm mt-1 ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
                      Featured products from our verified sellers
                    </p>
                  </div>
                </div>
              </motion.div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                {featuredSellerProducts.map((product, i) => (
                  <motion.div
                    key={product.id}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.05 }}
                  >
                    <Link to={`/s/${product.seller?.shop_slug}/${product.id}`}>
                      <div className={`group relative rounded-2xl overflow-hidden transition-all duration-300 hover:-translate-y-1 ${
                        isDark 
                          ? 'bg-white/[0.02] border border-white/5 hover:border-emerald-500/30' 
                          : 'bg-white border border-slate-200 hover:border-emerald-500/50 hover:shadow-lg'
                      }`}>
                        <div className="aspect-[4/3] relative overflow-hidden">
                          <img
                            src={product.image_url ? `${API_URL}${product.image_url}` : (product.images?.[0] ? `${API_URL}${product.images[0]}` : '/images/placeholder.png')}
                            alt={product.name}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          {product.seller?.shop_name && (
                            <div className="absolute top-2 left-2">
                              <span className="px-2 py-1 rounded-lg bg-emerald-500/90 text-white text-xs font-medium">
                                {product.seller.shop_name}
                              </span>
                            </div>
                          )}
                          {product.stock_count > 0 && (
                            <div className="absolute top-2 right-2">
                              <span className={`px-2 py-1 rounded-lg text-xs font-medium ${
                                isDark ? 'bg-white/10 text-white' : 'bg-slate-900/80 text-white'
                              }`}>
                                {product.stock_count} in stock
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="p-4">
                          <h3 className={`font-semibold line-clamp-1 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {product.name}
                          </h3>
                          <p className={`text-sm mt-1 line-clamp-2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {product.description}
                          </p>
                          <div className="mt-3 flex items-center justify-between">
                            <span className="text-lg font-bold text-emerald-500">
                              ৳{product.price}
                            </span>
                            <span className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                              {product.delivery_type === 'instant' ? 'Instant' : 'Manual'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </Link>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* CTA Section */}
        <section className="py-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className={`relative overflow-hidden rounded-3xl ${
                isDark 
                  ? 'bg-gradient-to-br from-violet-600/20 to-indigo-600/20 border border-violet-500/20' 
                  : 'bg-gradient-to-br from-violet-500 to-indigo-600'
              }`}
            >
              <div className="relative px-6 sm:px-10 py-10 sm:py-14">
                <div className="max-w-2xl">
                  <h2 className={`text-2xl sm:text-3xl font-bold mb-4 ${
                    isDark ? 'text-white' : 'text-white'
                  }`}>
                    Become a Reseller
                  </h2>
                  <p className={`mb-6 ${isDark ? 'text-slate-300' : 'text-white/80'}`}>
                    Get exclusive discounts up to 40% and earn commissions on every sale. Join our growing network of successful resellers.
                  </p>
                  <Link
                    to="/store/reseller"
                    className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all ${
                      isDark 
                        ? 'bg-white text-slate-900 hover:bg-slate-100' 
                        : 'bg-white text-violet-600 hover:bg-slate-100'
                    }`}
                    data-testid="reseller-cta"
                  >
                    Learn More <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>

                {/* Decorative elements */}
                <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-white/10 rounded-full blur-3xl" />
                <div className="absolute -right-10 top-0 w-32 h-32 bg-white/5 rounded-full blur-2xl" />
              </div>
            </motion.div>
          </div>
        </section>

        {/* Why Choose Us */}
        <section className={`py-12 ${isDark ? 'bg-[#0a0a0f]' : 'bg-slate-50'}`}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="text-center mb-10"
            >
              <h2 className={`text-xl sm:text-2xl font-bold mb-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Why Choose AI Bazaar?
              </h2>
              <p className={`text-sm ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
                Trusted by thousands of customers
              </p>
            </motion.div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {[
                { icon: Zap, title: 'Instant Delivery', desc: 'Get your products within seconds after payment' },
                { icon: Shield, title: 'Secure Payments', desc: 'Multiple payment options with full encryption' },
                { icon: Headphones, title: '24/7 Support', desc: 'Our team is always ready to assist you' },
                { icon: TrendingUp, title: 'Best Prices', desc: 'Competitive pricing with regular discounts' },
              ].map((item, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                  className={`p-6 rounded-2xl ${
                    isDark 
                      ? 'bg-white/[0.03] border border-white/5' 
                      : 'bg-white border border-slate-200/50'
                  }`}
                >
                  <div className={`w-12 h-12 rounded-xl mb-4 flex items-center justify-center ${
                    isDark ? 'bg-violet-500/10' : 'bg-violet-100'
                  }`}>
                    <item.icon className={`h-6 w-6 ${isDark ? 'text-violet-400' : 'text-violet-600'}`} />
                  </div>
                  <h3 className={`font-semibold mb-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {item.title}
                  </h3>
                  <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {item.desc}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Join Community Section - Large Card Buttons - Always Visible */}
      <section className={`py-8 ${isDark ? 'bg-[#0d0d12]' : 'bg-slate-100'}`}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <motion.a
              href={socialGroups.facebook_group || "#"}
              target={socialGroups.facebook_group ? "_blank" : "_self"}
              rel="noopener noreferrer"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 }}
              onClick={(e) => !socialGroups.facebook_group && e.preventDefault()}
              className="flex items-center justify-center gap-3 px-8 py-8 rounded-2xl font-semibold text-lg text-white bg-[#1877F2] hover:bg-[#166FE5] transition-all hover:scale-[1.02] shadow-lg shadow-[#1877F2]/25"
              data-testid="join-facebook-group-btn"
            >
              <svg className="w-7 h-7" viewBox="0 0 24 24" fill="currentColor">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
              </svg>
              Join Facebook Group
            </motion.a>

            <motion.a
              href={socialGroups.telegram_group || "#"}
              target={socialGroups.telegram_group ? "_blank" : "_self"}
              rel="noopener noreferrer"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.2 }}
              onClick={(e) => !socialGroups.telegram_group && e.preventDefault()}
              className="flex items-center justify-center gap-3 px-8 py-8 rounded-2xl font-semibold text-lg text-white bg-[#29B6F6] hover:bg-[#03A9F4] transition-all hover:scale-[1.02] shadow-lg shadow-[#29B6F6]/25"
              data-testid="join-telegram-group-btn"
            >
              <svg className="w-7 h-7" viewBox="0 0 24 24" fill="currentColor">
                <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
              </svg>
              Join Telegram Group
            </motion.a>
          </div>
        </div>
      </section>

      {/* Footer - Redesigned with Social Buttons */}
      <footer className={`border-t ${isDark ? 'border-white/5 bg-[#0a0a0f]' : 'border-slate-200 bg-white'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          {/* Main Footer Row - Logo Left, Social Buttons Right */}
          <div className="flex flex-col lg:flex-row items-center justify-between gap-8 mb-8">
            {/* Left - Logo & Shop Name */}
            <div className="flex items-center gap-3">
              <img src="/images/logo.jpg" alt="AI Bazaar" className="h-10 w-10 rounded-lg" />
              <span className={`text-xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                AI Bazaar
              </span>
            </div>
            
            {/* Right - Social Join Buttons */}
            <div className="flex items-center gap-3">
              <a
                href={socialGroups.facebook_group || "#"}
                target={socialGroups.facebook_group ? "_blank" : "_self"}
                rel="noopener noreferrer"
                onClick={(e) => !socialGroups.facebook_group && e.preventDefault()}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm text-white bg-[#1877F2] hover:bg-[#166FE5] transition-all hover:scale-105"
                data-testid="footer-facebook-btn"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                </svg>
                Join Facebook
              </a>

              <a
                href={socialGroups.telegram_group || "#"}
                target={socialGroups.telegram_group ? "_blank" : "_self"}
                rel="noopener noreferrer"
                onClick={(e) => !socialGroups.telegram_group && e.preventDefault()}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm text-white bg-[#29B6F6] hover:bg-[#03A9F4] transition-all hover:scale-105"
                data-testid="footer-telegram-btn"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
                </svg>
                Join Telegram
              </a>
            </div>
          </div>
          
          {/* Bottom Row - Copyright & Links */}
          <div className={`border-t pt-6 flex flex-col md:flex-row items-center justify-between gap-4 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
            <p className={`text-sm ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
              © 2025 AI Bazaar. All rights reserved.
            </p>
            
            <div className="flex items-center gap-6">
              {['Terms', 'Privacy', 'Contact'].map((item) => (
                <Link
                  key={item}
                  to="/store"
                  className={`text-sm transition-colors ${
                    isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </footer>

      {/* Floating Support Buttons */}
      <FloatingSupport />
    </div>
  );
};

export default HomePage;

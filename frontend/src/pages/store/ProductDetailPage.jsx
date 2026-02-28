import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { 
  ArrowLeft, ShoppingCart, Check, Star, Package, 
  Shield, Zap, ChevronRight, AlertCircle, FolderOpen, Clock
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const ProductDetailPage = () => {
  const { productId } = useParams();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const { addToCart, isInCart } = useCart();
  const { isLoggedIn } = useAuth();
  const [product, setProduct] = useState(null);
  const [stockItems, setStockItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const isDark = theme === 'dark';

  useEffect(() => {
    fetchProduct();
  }, [productId]);

  const fetchProduct = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/store/product-folders/${productId}`);
      setProduct(response.data.folder);
      setStockItems(response.data.items || []);
      
      // If folder has plans (legacy sync), select first plan
      if (response.data.folder?.plans?.length > 0) {
        setSelectedPlan(response.data.folder.plans[0]);
      } else if (response.data.items?.length > 0) {
        setSelectedItem(response.data.items[0]);
      }
    } catch (error) {
      console.error('Error fetching product:', error);
      toast.error('Product not found');
      navigate('/store/shop');
    } finally {
      setLoading(false);
    }
  };

  const handleAddToCart = (item) => {
    if (isInCart(item.id)) {
      toast.info('Already in cart');
      return;
    }

    addToCart({
      id: item.id,
      name: `${product.name} ${item.plan || ''}`.trim(),
      email: item.account_email,
      price: item.price,
      credits: item.credits,
      image: item.custom_image_url || product.image_url,
      folder_id: product.id,
      plan: item.plan
    });
    toast.success('Added to cart!');
  };

  const formatCredits = (credits) => {
    if (!credits) return null;
    if (credits >= 1000000) return `${(credits / 1000000).toFixed(1)}M`;
    if (credits >= 1000) return `${(credits / 1000).toFixed(0)}k`;
    return credits;
  };

  // Handle Buy Now - Add to cart and go to checkout
  const handleBuyNow = (item) => {
    if (!isLoggedIn) {
      toast.info('Please login to purchase');
      navigate('/store/login');
      return;
    }
    
    if (!isInCart(item.id)) {
      addToCart({
        id: item.id,
        productId: product.id,
        name: product.name,
        price: item.custom_price_bdt || item.price,
        image: product.image,
        email: item.email,
        plan: item.plan,
        credits: item.credits,
        warranty_days: item.warranty_days || product.warranty_days || 0,
        delivery_type: item.delivery_type || product.delivery_type || 'instant',
        stock_type: item.stock_type
      });
    }
    navigate('/store/checkout');
  };

  // Filter items by selected plan (or show all if "All" selected)
  const filteredItems = (() => {
    if (!selectedPlan || selectedPlan.name === 'All') {
      return stockItems;
    }
    if (selectedPlan.name === 'Team Owner' || selectedPlan.isTeam) {
      return stockItems.filter(item => 
        item.account_type === 'Team Owner' || 
        item.account_type === 'Team Member' || 
        item.account_type === 'Team (Business Plan)'
      );
    }
    return stockItems.filter(item => item.plan === selectedPlan.name);
  })();

  if (loading) {
    return (
      <div className={`min-h-screen ${isDark ? 'bg-[#0a0a0f]' : 'bg-slate-50'} flex items-center justify-center`}>
        <div className="animate-spin h-8 w-8 border-4 border-violet-500 border-t-transparent rounded-full"></div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className={`min-h-screen ${isDark ? 'bg-[#0a0a0f]' : 'bg-slate-50'} flex items-center justify-center`}>
        <div className="text-center">
          <AlertCircle className={`h-12 w-12 mx-auto mb-4 ${isDark ? 'text-zinc-600' : 'text-slate-400'}`} />
          <p className={isDark ? 'text-zinc-400' : 'text-slate-500'}>Product not found</p>
          <Link to="/store/shop" className="text-violet-500 hover:underline mt-2 inline-block">
            Back to Shop
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${isDark ? 'bg-[#0a0a0f]' : 'bg-slate-50'}`}>
      {/* Header */}
      <header className={`sticky top-0 z-50 backdrop-blur-xl ${
        isDark ? 'bg-[#0a0a0f]/80 border-white/5' : 'bg-white/80 border-slate-200/50'
      } border-b`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex items-center justify-between">
            <button 
              onClick={() => navigate(-1)}
              className={`flex items-center gap-2 ${isDark ? 'text-zinc-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <ArrowLeft className="h-5 w-5" />
              Back
            </button>
            <Link 
              to="/store/cart"
              className={`relative p-2.5 rounded-xl ${isDark ? 'hover:bg-white/5' : 'hover:bg-slate-100'}`}
            >
              <ShoppingCart className={`h-5 w-5 ${isDark ? 'text-zinc-400' : 'text-slate-600'}`} />
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-8">
        <div className="grid lg:grid-cols-2 gap-5 lg:gap-8">
          {/* Product Image */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
          >
            <div className={`aspect-[4/3] sm:aspect-square rounded-2xl overflow-hidden ${
              isDark ? 'bg-zinc-900' : 'bg-white border border-slate-200'
            }`}>
              {product.image_url ? (
                <img 
                  src={product.image_url.startsWith('/api') ? API_URL + product.image_url : product.image_url}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className={`w-full h-full flex items-center justify-center ${
                  isDark ? 'bg-violet-500/10' : 'bg-violet-50'
                }`}>
                  <FolderOpen className={`h-16 w-16 sm:h-24 sm:w-24 ${isDark ? 'text-violet-400' : 'text-violet-500'}`} />
                </div>
              )}
            </div>
          </motion.div>

          {/* Product Info */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-4"
          >
            {/* Category Badge */}
            {product.category && (
              <Link 
                to={`/store/shop?category=${product.category.slug}`}
                className={`inline-flex items-center gap-1 text-sm ${
                  isDark ? 'text-violet-400 hover:text-violet-300' : 'text-violet-600 hover:text-violet-700'
                }`}
              >
                {product.category.name} <ChevronRight className="h-4 w-4" />
              </Link>
            )}

            <h1 className={`text-2xl sm:text-3xl lg:text-4xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {product.name}
            </h1>

            {product.description && (
              <p className={`text-sm sm:text-base ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                {product.description}
              </p>
            )}

            {/* Stock Count */}
            <div className={`flex flex-wrap items-center gap-3 py-3 border-y ${
              isDark ? 'border-zinc-800' : 'border-slate-200'
            }`}>
              <div className="flex items-center gap-1.5">
                <Package className={`h-4 w-4 sm:h-5 sm:w-5 ${stockItems.length > 0 ? 'text-emerald-500' : 'text-rose-500'}`} />
                <span className={`text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {stockItems.length > 0 ? `${stockItems.length} Available` : 'Out of Stock'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {product.delivery_type === 'manual' ? (
                  <>
                    <Clock className="h-4 w-4 sm:h-5 sm:w-5 text-amber-500" />
                    <span className={`text-sm ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>5-10 min Delivery</span>
                  </>
                ) : (
                  <>
                    <Zap className="h-4 w-4 sm:h-5 sm:w-5 text-amber-500" />
                    <span className={`text-sm ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>Instant Delivery</span>
                  </>
                )}
              </div>
              {/* Only show warranty if product has it - but individual items may have different warranty */}
              {(product.warranty_days > 0 || (product.stock_items && product.stock_items.some(item => item.warranty_days > 0))) && (
                <div className="flex items-center gap-1.5">
                  <Shield className="h-4 w-4 sm:h-5 sm:w-5 text-emerald-500" />
                  <span className={`text-sm ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                    {/* Show stock item warranty if only one available, else show folder default */}
                    {product.stock_items && product.stock_items.length === 1 && product.stock_items[0].warranty_days
                      ? `${product.stock_items[0].warranty_days} Days Warranty`
                      : `Up to ${product.warranty_days} Days Warranty`
                    }
                  </span>
                </div>
              )}
            </div>

            {/* ========== FREEPIK TYPE PRODUCTS (with plans/credits) ========== */}
            {product.is_freepik_type && product.plans && product.plans.length > 0 && (
              <div className="space-y-3">
                <h3 className={`font-semibold text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Select Plan:
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {/* All Plans Option */}
                  <button
                    onClick={() => setSelectedPlan({ name: 'All', count: stockItems.length })}
                    className={`p-2.5 sm:p-3 rounded-xl border text-left transition-all ${
                      !selectedPlan || selectedPlan.name === 'All'
                        ? isDark 
                          ? 'border-violet-500 bg-violet-500/10' 
                          : 'border-violet-500 bg-violet-50'
                        : isDark
                          ? 'border-zinc-800 hover:border-zinc-700 bg-zinc-900'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`font-semibold text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        🌟 All Plans
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                        isDark ? 'bg-violet-500/20 text-violet-400' : 'bg-violet-100 text-violet-700'
                      }`}>
                        {stockItems.length}
                      </span>
                    </div>
                  </button>
                  
                  {/* Team Owner Option */}
                  {(() => {
                    const teamOwnerCount = stockItems.filter(i => 
                      i.account_type === 'Team Owner' || i.account_type === 'Team Member' || i.account_type === 'Team (Business Plan)'
                    ).length;
                    if (teamOwnerCount === 0) return null;
                    return (
                      <button
                        onClick={() => setSelectedPlan({ name: 'Team Owner', count: teamOwnerCount, isTeam: true })}
                        className={`p-2.5 sm:p-3 rounded-xl border text-left transition-all ${
                          selectedPlan?.name === 'Team Owner'
                            ? isDark 
                              ? 'border-amber-500 bg-amber-500/10' 
                              : 'border-amber-500 bg-amber-50'
                            : isDark
                              ? 'border-zinc-800 hover:border-zinc-700 bg-zinc-900'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`font-semibold text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            👥 Team Owner
                          </span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                            isDark ? 'bg-amber-500/20 text-amber-400' : 'bg-amber-100 text-amber-700'
                          }`}>
                            {teamOwnerCount}
                          </span>
                        </div>
                      </button>
                    );
                  })()}
                  
                  {/* Individual Plan Options */}
                  {product.plans.map((plan) => {
                    const getPlanIcon = (name) => {
                      const p = (name || '').toLowerCase();
                      if (p.includes('essential')) return '✨';
                      if (p.includes('pro')) return '🔥';
                      if (p.includes('premium+')) return '💎';
                      if (p.includes('business')) return '💼';
                      if (p.includes('flaticon')) return '🎨';
                      return '⭐';
                    };
                    
                    return (
                      <button
                        key={plan.name}
                        onClick={() => setSelectedPlan(plan)}
                        className={`p-2.5 sm:p-3 rounded-xl border text-left transition-all ${
                          selectedPlan?.name === plan.name
                            ? isDark 
                              ? 'border-violet-500 bg-violet-500/10' 
                              : 'border-violet-500 bg-violet-50'
                            : isDark
                              ? 'border-zinc-800 hover:border-zinc-700 bg-zinc-900'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`font-semibold text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {getPlanIcon(plan.name)} {plan.name}
                          </span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                            isDark ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-100 text-emerald-700'
                          }`}>
                            {plan.count}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ========== NORMAL PRODUCTS (like CapCut, ChatGPT) ========== */}
            {!product.is_freepik_type && stockItems.length > 0 && (
              <div className="space-y-3">
                <h3 className={`font-semibold text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Available Stock:
                </h3>
                <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1 -mr-1">
                  {stockItems.map((item, idx) => {
                    const inCart = isInCart(item.id);
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedItem(item)}
                        className={`p-4 rounded-xl border cursor-pointer transition-all ${
                          selectedItem?.id === item.id
                            ? isDark 
                              ? 'border-violet-500 bg-violet-500/10' 
                              : 'border-violet-500 bg-violet-50'
                            : isDark
                              ? 'border-zinc-800 hover:border-zinc-700 bg-zinc-900'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex-1">
                            <p className={`font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              {product.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              {(item.warranty_days || product.warranty_days) > 0 && (
                                <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${
                                  isDark ? 'bg-emerald-500/10 text-emerald-400' : 'bg-emerald-50 text-emerald-600'
                                }`}>
                                  <Shield className="h-3 w-3" />
                                  {item.warranty_days || product.warranty_days} Day Warranty
                                </span>
                              )}
                              {/* Credential Type Badge */}
                              {(item.credential_type || product.credential_type) && (
                                <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${
                                  (item.credential_type || product.credential_type) === 'cookie' 
                                    ? (isDark ? 'bg-amber-500/10 text-amber-400' : 'bg-amber-50 text-amber-600')
                                    : (item.credential_type || product.credential_type) === 'license_key'
                                    ? (isDark ? 'bg-purple-500/10 text-purple-400' : 'bg-purple-50 text-purple-600')
                                    : (isDark ? 'bg-emerald-500/10 text-emerald-400' : 'bg-emerald-50 text-emerald-600')
                                }`}>
                                  {(item.credential_type || product.credential_type) === 'cookie' ? '🍪 Cookie' 
                                    : (item.credential_type || product.credential_type) === 'license_key' ? '🔑 Key' 
                                    : (item.credential_type || product.credential_type) === 'email_password' ? '📧 Account'
                                    : '📄 Other'}
                                </span>
                              )}
                              {item.delivery_type === 'instant' ? (
                                <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${
                                  isDark ? 'bg-blue-500/10 text-blue-400' : 'bg-blue-50 text-blue-600'
                                }`}>
                                  <Zap className="h-3 w-3" />
                                  Instant
                                </span>
                              ) : (
                                <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${
                                  isDark ? 'bg-amber-500/10 text-amber-400' : 'bg-amber-50 text-amber-600'
                                }`}>
                                  <Clock className="h-3 w-3" />
                                  5-10 min
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className={`text-xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              ৳{item.price}
                            </p>
                            {inCart && (
                              <span className="text-xs text-emerald-500 flex items-center justify-end gap-1">
                                <Check className="h-3 w-3" /> In Cart
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add to Cart & Buy Now Buttons for Normal Products */}
                {selectedItem && (
                  <div className="flex gap-3">
                    <motion.button
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={() => handleBuyNow(selectedItem)}
                      className="flex-1 py-3.5 sm:py-4 rounded-xl sm:rounded-2xl font-semibold text-base sm:text-lg flex items-center justify-center gap-2 transition-all bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-500/25"
                      data-testid="buy-now-btn"
                    >
                      <Zap className="h-5 w-5" /> Buy Now
                    </motion.button>
                    <motion.button
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={() => handleAddToCart(selectedItem)}
                      disabled={isInCart(selectedItem.id)}
                      className={`flex-1 py-3.5 sm:py-4 rounded-xl sm:rounded-2xl font-semibold text-base sm:text-lg flex items-center justify-center gap-2 transition-all ${
                        isInCart(selectedItem.id)
                          ? 'bg-violet-500 text-white'
                          : 'bg-violet-600 hover:bg-violet-700 text-white shadow-lg shadow-violet-500/25'
                      }`}
                      data-testid="add-to-cart-btn"
                    >
                      {isInCart(selectedItem.id) ? (
                        <>
                          <Check className="h-5 w-5" /> In Cart
                        </>
                      ) : (
                        <>
                          <ShoppingCart className="h-5 w-5" /> Add to Cart
                        </>
                      )}
                    </motion.button>
                  </div>
                )}
              </div>
            )}

            {/* Empty State for Normal Products */}
            {!product.is_freepik_type && stockItems.length === 0 && (
              <div className={`p-6 rounded-2xl text-center ${isDark ? 'bg-zinc-900' : 'bg-white'}`}>
                <Package className={`h-12 w-12 mx-auto mb-3 ${isDark ? 'text-zinc-600' : 'text-slate-300'}`} />
                <p className={`font-medium ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Currently Out of Stock
                </p>
                <p className={`text-sm mt-1 ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                  Check back soon for new availability
                </p>
              </div>
            )}

            {/* ========== FREEPIK TYPE: Stock Items Selection ========== */}
            {product.is_freepik_type && filteredItems.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className={`font-semibold text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {selectedPlan && selectedPlan.name !== 'All' ? `${selectedPlan.name} Accounts:` : 'All Accounts:'}
                  </h3>
                  <span className={`text-sm ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                    {filteredItems.length} available
                  </span>
                </div>
                <div className="space-y-2 max-h-[350px] sm:max-h-[400px] overflow-y-auto pr-1 -mr-1 scrollbar-thin scrollbar-thumb-violet-500/50 scrollbar-track-transparent">
                  {filteredItems.map((item, idx) => {
                    const inCart = isInCart(item.id);
                    const isTeamOwner = item.account_type === 'Team Owner' || item.account_type === 'Team Member' || item.account_type === 'Team (Business Plan)';
                    
                    // Get display icon like bot
                    const getPlanIcon = (plan) => {
                      const p = (plan || '').toLowerCase();
                      if (p.includes('essential')) return '✨';
                      if (p.includes('pro')) return '🔥';
                      if (p.includes('premium+')) return '💎';
                      if (p.includes('business')) return '💼';
                      return '⭐';
                    };
                    
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedItem(item)}
                        className={`p-3 sm:p-4 rounded-xl border cursor-pointer transition-all ${
                          selectedItem?.id === item.id
                            ? isDark 
                              ? 'border-violet-500 bg-violet-500/10' 
                              : 'border-violet-500 bg-violet-50'
                            : isDark
                              ? 'border-zinc-800 hover:border-zinc-700 bg-zinc-900'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            {/* Show exactly like bot: Team Owner OR Plan with icon */}
                            <div className="flex items-center gap-2">
                              <p className={`font-medium text-sm sm:text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                {isTeamOwner ? (
                                  <>👥 Team Owner</>
                                ) : (
                                  <>{getPlanIcon(item.plan)} {item.plan || 'Premium'}</>
                                )}
                              </p>
                            </div>
                            {/* Show AI Credits */}
                            <div className="flex items-center gap-1.5 mt-1">
                              <Star className="h-4 w-4 text-amber-500 flex-shrink-0" />
                              <span className={`text-sm font-medium ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>
                                {formatCredits(item.credits)} AI Credits
                              </span>
                            </div>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className={`text-lg sm:text-xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              ৳{item.price}
                            </p>
                            {inCart && (
                              <span className="text-[10px] sm:text-xs text-emerald-500 flex items-center justify-end gap-0.5">
                                <Check className="h-3 w-3" /> In Cart
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add to Cart Button */}
                {/* Buy Now & Add to Cart for Freepik Products */}
                {selectedItem && (
                  <div className="flex gap-3">
                    <motion.button
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={() => handleBuyNow(selectedItem)}
                      className="flex-1 py-3.5 sm:py-4 rounded-xl sm:rounded-2xl font-semibold text-base sm:text-lg flex items-center justify-center gap-2 transition-all bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-500/25"
                      data-testid="buy-now-btn-freepik"
                    >
                      <Zap className="h-5 w-5" /> Buy Now
                    </motion.button>
                    <motion.button
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={() => handleAddToCart(selectedItem)}
                      disabled={isInCart(selectedItem.id)}
                      className={`flex-1 py-3.5 sm:py-4 rounded-xl sm:rounded-2xl font-semibold text-base sm:text-lg flex items-center justify-center gap-2 transition-all ${
                        isInCart(selectedItem.id)
                          ? 'bg-violet-500 text-white'
                          : 'bg-violet-600 hover:bg-violet-700 text-white shadow-lg shadow-violet-500/25'
                      }`}
                      data-testid="add-to-cart-btn-freepik"
                    >
                      {isInCart(selectedItem.id) ? (
                        <>
                          <Check className="h-5 w-5" /> In Cart
                        </>
                      ) : (
                        <>
                          <ShoppingCart className="h-5 w-5" /> Add
                        </>
                      )}
                    </motion.button>
                  </div>
                )}
              </div>
            )}

            {/* Freepik Empty State */}
            {product.is_freepik_type && filteredItems.length === 0 && (
              <div className={`p-5 sm:p-6 rounded-xl sm:rounded-2xl text-center ${isDark ? 'bg-zinc-900' : 'bg-white'}`}>
                <Package className={`h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-3 ${isDark ? 'text-zinc-600' : 'text-slate-300'}`} />
                <p className={`font-medium text-sm sm:text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Currently Out of Stock
                </p>
                <p className={`text-xs sm:text-sm mt-1 ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                  Check back soon for new availability
                </p>
              </div>
            )}

            {/* Trust Badges */}
            <div className={`grid grid-cols-3 gap-3 sm:gap-4 pt-4 sm:pt-6 border-t ${isDark ? 'border-zinc-800' : 'border-slate-200'}`}>
              {[
                { icon: Zap, text: 'Instant' },
                { icon: Shield, text: 'Secure' },
                { icon: Star, text: 'Premium' },
              ].map((badge, i) => (
                <div key={i} className="text-center">
                  <badge.icon className={`h-5 w-5 sm:h-6 sm:w-6 mx-auto mb-1.5 ${isDark ? 'text-violet-400' : 'text-violet-600'}`} />
                  <p className={`text-[10px] sm:text-xs ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>{badge.text}</p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
};

export default ProductDetailPage;

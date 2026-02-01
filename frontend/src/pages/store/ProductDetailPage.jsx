import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { 
  ArrowLeft, ShoppingCart, Check, Star, Package, 
  Shield, Zap, ChevronRight, AlertCircle, FolderOpen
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

  // Get items for selected plan
  const filteredItems = selectedPlan 
    ? stockItems.filter(item => item.plan === selectedPlan.name)
    : stockItems;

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

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="grid lg:grid-cols-2 gap-6 lg:gap-8">
          {/* Product Image */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
          >
            <div className={`aspect-square sm:aspect-[4/3] lg:aspect-square rounded-2xl sm:rounded-3xl overflow-hidden ${
              isDark ? 'bg-zinc-900' : 'bg-white border border-slate-200'
            } flex items-center justify-center p-6 sm:p-8`}>
              {product.image_url ? (
                <img 
                  src={product.image_url.startsWith('/api') ? API_URL + product.image_url : product.image_url}
                  alt={product.name}
                  className="max-w-full max-h-full w-auto h-auto object-contain"
                />
              ) : (
                <div className={`w-28 h-28 sm:w-32 sm:h-32 rounded-2xl sm:rounded-3xl flex items-center justify-center ${
                  isDark ? 'bg-violet-500/20' : 'bg-violet-100'
                }`}>
                  <FolderOpen className={`h-14 w-14 sm:h-16 sm:w-16 ${isDark ? 'text-violet-400' : 'text-violet-500'}`} />
                </div>
              )}
            </div>
          </motion.div>

          {/* Product Info */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-4 sm:space-y-6"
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
              <p className={`text-base sm:text-lg ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                {product.description}
              </p>
            )}

            {/* Stock Count */}
            <div className={`flex flex-wrap items-center gap-3 sm:gap-4 py-3 sm:py-4 border-y ${
              isDark ? 'border-zinc-800' : 'border-slate-200'
            }`}>
              <div className="flex items-center gap-2">
                <Package className={`h-5 w-5 ${stockItems.length > 0 ? 'text-emerald-500' : 'text-rose-500'}`} />
                <span className={`text-sm sm:text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {stockItems.length > 0 ? `${stockItems.length} Available` : 'Out of Stock'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-amber-500" />
                <span className={`text-sm sm:text-base ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>Instant Delivery</span>
              </div>
            </div>

            {/* Plan Selection (for Freepik with multiple plans) */}
            {product.plans && product.plans.length > 0 && (
              <div className="space-y-3">
                <h3 className={`font-semibold text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Select Plan:
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {product.plans.map((plan) => (
                    <button
                      key={plan.name}
                      onClick={() => setSelectedPlan(plan)}
                      className={`p-2.5 sm:p-4 rounded-xl border text-left transition-all ${
                        selectedPlan?.name === plan.name
                          ? isDark 
                            ? 'border-violet-500 bg-violet-500/10' 
                            : 'border-violet-500 bg-violet-50'
                          : isDark
                            ? 'border-zinc-800 hover:border-zinc-700 bg-zinc-900'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className={`font-semibold text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {plan.name}
                        </span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                          isDark ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-100 text-emerald-700'
                        }`}>
                          {plan.count}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className={`text-base sm:text-xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          ৳{plan.price}
                        </span>
                        {plan.avg_credits > 0 && (
                          <span className={`text-[10px] sm:text-sm flex items-center gap-0.5 ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>
                            <Star className="h-3 w-3" />
                            {formatCredits(plan.avg_credits)}
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Stock Items Selection */}
            {filteredItems.length > 0 ? (
              <div className="space-y-3">
                <h3 className={`font-semibold text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {selectedPlan ? `${selectedPlan.name} Accounts:` : 'Select Account:'}
                </h3>
                <div className="space-y-2 max-h-[280px] sm:max-h-80 overflow-y-auto pr-1 -mr-1">
                  {filteredItems.slice(0, 20).map((item) => {
                    const inCart = isInCart(item.id);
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
                            {item.account_email && (
                              <p className={`font-medium text-sm sm:text-base truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                {item.account_email}
                              </p>
                            )}
                            {item.credits && (
                              <div className="flex items-center gap-1 mt-0.5">
                                <Star className="h-3.5 w-3.5 text-amber-500 flex-shrink-0" />
                                <span className={`text-xs sm:text-sm ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                                  {formatCredits(item.credits)} credits
                                </span>
                              </div>
                            )}
                            {item.expiry_date && (
                              <p className={`text-[10px] sm:text-xs mt-0.5 ${isDark ? 'text-zinc-500' : 'text-slate-400'}`}>
                                Expires: {item.expiry_date}
                              </p>
                            )}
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
                  {filteredItems.length > 20 && (
                    <p className={`text-center text-xs sm:text-sm py-2 ${isDark ? 'text-zinc-500' : 'text-slate-400'}`}>
                      +{filteredItems.length - 20} more available
                    </p>
                  )}
                </div>

                {/* Add to Cart Button */}
                {selectedItem && (
                  <motion.button
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    onClick={() => handleAddToCart(selectedItem)}
                    disabled={isInCart(selectedItem.id)}
                    className={`w-full py-3.5 sm:py-4 rounded-xl sm:rounded-2xl font-semibold text-base sm:text-lg flex items-center justify-center gap-2 transition-all ${
                      isInCart(selectedItem.id)
                        ? 'bg-emerald-500 text-white'
                        : 'bg-violet-600 hover:bg-violet-700 text-white shadow-lg shadow-violet-500/25'
                    }`}
                  >
                    {isInCart(selectedItem.id) ? (
                      <>
                        <Check className="h-5 w-5" /> Added to Cart
                      </>
                    ) : (
                      <>
                        <ShoppingCart className="h-5 w-5" /> Add to Cart - ৳{selectedItem.price}
                      </>
                    )}
                  </motion.button>
                )}
              </div>
            ) : (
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

import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { Trash2, ShoppingBag, ArrowRight, Minus, Plus, ShoppingCart, Star } from 'lucide-react';
import { toast } from 'sonner';

const CartPage = () => {
  const { theme } = useTheme();
  const { cart, removeFromCart, clearCart, cartTotal } = useCart();
  const { isLoggedIn } = useAuth();

  const formatCredits = (credits) => {
    if (!credits) return null;
    if (credits >= 1000000) {
      return `${(credits / 1000000).toFixed(1)}M`;
    } else if (credits >= 1000) {
      return `${(credits / 1000).toFixed(0)}k`;
    }
    return credits;
  };

  const handleRemove = (productId, productName) => {
    removeFromCart(productId);
    toast.success(`${productName} removed from cart`);
  };

  const handleClearCart = () => {
    clearCart();
    toast.success('Cart cleared');
  };

  return (
    <div className={`min-h-screen py-8 sm:py-12 ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-950'}`}>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <h1 className={`text-2xl sm:text-3xl font-bold mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            Shopping Cart
          </h1>
          <p className={`mb-8 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
            {cart.length} item{cart.length !== 1 ? 's' : ''} in your cart
          </p>
        </motion.div>

        {cart.length > 0 ? (
          <div className="grid lg:grid-cols-3 gap-8">
            {/* Cart Items */}
            <div className="lg:col-span-2 space-y-4">
              <AnimatePresence mode="popLayout">
                {cart.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    className={`flex gap-4 p-4 rounded-xl ${theme === 'light' ? 'bg-white shadow-sm' : 'bg-gray-900'}`}
                  >
                    {/* Product Image */}
                    <div className={`w-20 h-20 flex-shrink-0 rounded-lg flex items-center justify-center ${theme === 'light' ? 'bg-gradient-to-br from-blue-50 to-purple-50' : 'bg-gradient-to-br from-blue-900/30 to-purple-900/30'}`}>
                      {item.image ? (
                        <img src={item.image} alt={item.name} className="h-12 w-12 object-contain" />
                      ) : (
                        <span className={`text-2xl font-bold ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`}>
                          {item.name?.charAt(0) || item.plan?.charAt(0) || 'P'}
                        </span>
                      )}
                    </div>

                    {/* Product Info */}
                    <div className="flex-1 min-w-0">
                      <h3 className={`font-semibold truncate ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                        {item.name || item.plan || 'Premium Account'}
                      </h3>
                      <p className={`text-sm truncate ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                        {item.email || item.description || 'Digital Product'}
                      </p>
                      {item.credits && (
                        <div className="flex items-center mt-1">
                          <Star className={`h-3.5 w-3.5 mr-1 ${theme === 'light' ? 'text-yellow-500' : 'text-yellow-400'}`} />
                          <span className={`text-xs ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                            {formatCredits(item.credits)} Credits
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Price & Remove */}
                    <div className="flex flex-col items-end justify-between">
                      <span className={`text-lg font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                        ৳{item.price?.toFixed(0) || '0'}
                      </span>
                      <button
                        onClick={() => handleRemove(item.id, item.name || item.email)}
                        className={`p-2 rounded-lg transition-colors ${theme === 'light' ? 'text-red-500 hover:bg-red-50' : 'text-red-400 hover:bg-red-500/10'}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>

              <button
                onClick={handleClearCart}
                className={`text-sm font-medium transition-colors ${theme === 'light' ? 'text-red-600 hover:text-red-700' : 'text-red-400 hover:text-red-300'}`}
              >
                Clear Cart
              </button>
            </div>

            {/* Order Summary */}
            <div className="lg:col-span-1">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className={`sticky top-24 p-6 rounded-2xl ${theme === 'light' ? 'bg-white shadow-sm' : 'bg-gray-900'}`}
              >
                <h2 className={`text-lg font-semibold mb-4 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  Order Summary
                </h2>

                <div className="space-y-3 mb-6">
                  <div className="flex justify-between">
                    <span className={theme === 'light' ? 'text-gray-600' : 'text-gray-400'}>
                      Subtotal ({cart.length} items)
                    </span>
                    <span className={theme === 'light' ? 'text-gray-900' : 'text-white'}>
                      ৳{cartTotal.toFixed(0)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className={theme === 'light' ? 'text-gray-600' : 'text-gray-400'}>
                      Discount
                    </span>
                    <span className="text-green-500">-৳0</span>
                  </div>
                  <div className={`pt-3 border-t ${theme === 'light' ? 'border-gray-200' : 'border-gray-700'}`}>
                    <div className="flex justify-between">
                      <span className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                        Total
                      </span>
                      <span className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                        ৳{cartTotal.toFixed(0)}
                      </span>
                    </div>
                  </div>
                </div>

                {isLoggedIn ? (
                  <Link
                    to="/store/checkout"
                    className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold transition-colors"
                  >
                    Proceed to Checkout
                    <ArrowRight className="h-5 w-5" />
                  </Link>
                ) : (
                  <div className="space-y-3">
                    <Link
                      to="/store/login"
                      className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold transition-colors"
                    >
                      Login to Checkout
                      <ArrowRight className="h-5 w-5" />
                    </Link>
                    <p className={`text-xs text-center ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                      Don't have an account?{' '}
                      <Link to="/store/register" className="text-blue-500 hover:underline">
                        Register
                      </Link>
                    </p>
                  </div>
                )}

                <Link
                  to="/store/shop"
                  className={`mt-4 w-full flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-medium transition-colors ${theme === 'light' ? 'bg-gray-100 text-gray-700 hover:bg-gray-200' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
                >
                  Continue Shopping
                </Link>
              </motion.div>
            </div>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`text-center py-20 rounded-2xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            <ShoppingCart className={`h-20 w-20 mx-auto mb-6 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
            <h2 className={`text-2xl font-semibold mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Your cart is empty
            </h2>
            <p className={`mb-8 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
              Looks like you haven't added any products yet
            </p>
            <Link
              to="/store/shop"
              className="inline-flex items-center gap-2 px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold transition-colors"
            >
              <ShoppingBag className="h-5 w-5" />
              Start Shopping
            </Link>
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default CartPage;

import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { CreditCard, Wallet, Smartphone, ArrowLeft, Loader2, CheckCircle, AlertCircle, Star } from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const paymentMethods = [
  { id: 'balance', name: 'Account Balance', icon: Wallet, desc: 'Pay from your wallet' },
  { id: 'mobile', name: 'Mobile Payment', icon: Smartphone, desc: 'bKash, Nagad, Rocket' },
];

const CheckoutPage = () => {
  const { theme } = useTheme();
  const { cart, cartTotal, clearCart } = useCart();
  const { user, isLoggedIn, updateBalance } = useAuth();
  const navigate = useNavigate();
  
  const [paymentMethod, setPaymentMethod] = useState('balance');
  const [processing, setProcessing] = useState(false);
  const [orderComplete, setOrderComplete] = useState(false);
  const [orderDetails, setOrderDetails] = useState(null);

  const formatCredits = (credits) => {
    if (!credits) return null;
    if (credits >= 1000000) return `${(credits / 1000000).toFixed(1)}M`;
    if (credits >= 1000) return `${(credits / 1000).toFixed(0)}k`;
    return credits;
  };

  const handleCheckout = async () => {
    if (!isLoggedIn) {
      navigate('/store/login');
      return;
    }

    if (cart.length === 0) {
      toast.error('Your cart is empty');
      return;
    }

    if (paymentMethod === 'balance') {
      if ((user?.balance || 0) < cartTotal) {
        toast.error('Insufficient balance. Please add funds or choose another payment method.');
        return;
      }
    }

    setProcessing(true);

    try {
      const response = await axios.post(`${API_URL}/api/store/checkout`, {
        user_id: user.id,
        items: cart.map(item => ({
          product_id: item.id,
          price: item.price
        })),
        payment_method: paymentMethod,
        total: cartTotal
      });

      if (response.data.success) {
        setOrderDetails(response.data);
        setOrderComplete(true);
        clearCart();
        
        if (paymentMethod === 'balance') {
          updateBalance(response.data.new_balance);
        }
        
        toast.success('Order completed successfully!');
      } else {
        toast.error(response.data.error || 'Checkout failed');
      }
    } catch (error) {
      console.error('Checkout error:', error);
      toast.error(error.response?.data?.detail || 'Checkout failed. Please try again.');
    } finally {
      setProcessing(false);
    }
  };

  if (!isLoggedIn) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-950'}`}>
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className={`text-center p-8 rounded-2xl max-w-md ${theme === 'light' ? 'bg-white shadow-lg' : 'bg-gray-900'}`}
        >
          <AlertCircle className={`h-16 w-16 mx-auto mb-4 ${theme === 'light' ? 'text-yellow-500' : 'text-yellow-400'}`} />
          <h2 className={`text-xl font-semibold mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            Login Required
          </h2>
          <p className={`mb-6 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
            Please login to proceed with checkout
          </p>
          <Link
            to="/store/login"
            className="inline-block px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold transition-colors"
          >
            Login to Continue
          </Link>
        </motion.div>
      </div>
    );
  }

  if (orderComplete && orderDetails) {
    return (
      <div className={`min-h-screen flex items-center justify-center py-12 ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-950'}`}>
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className={`text-center p-8 rounded-2xl max-w-lg w-full mx-4 ${theme === 'light' ? 'bg-white shadow-lg' : 'bg-gray-900'}`}
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: "spring" }}
          >
            <CheckCircle className="h-20 w-20 mx-auto mb-6 text-green-500" />
          </motion.div>
          <h2 className={`text-2xl font-bold mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            Order Successful!
          </h2>
          <p className={`mb-6 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
            Your purchase has been completed successfully
          </p>

          <div className={`p-4 rounded-xl mb-6 text-left ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-800'}`}>
            <div className="flex justify-between mb-2">
              <span className={theme === 'light' ? 'text-gray-600' : 'text-gray-400'}>Order ID</span>
              <span className={`font-mono ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                {orderDetails.order_id?.slice(0, 8)}...
              </span>
            </div>
            <div className="flex justify-between mb-2">
              <span className={theme === 'light' ? 'text-gray-600' : 'text-gray-400'}>Items</span>
              <span className={theme === 'light' ? 'text-gray-900' : 'text-white'}>
                {orderDetails.items_count}
              </span>
            </div>
            <div className="flex justify-between">
              <span className={theme === 'light' ? 'text-gray-600' : 'text-gray-400'}>Total Paid</span>
              <span className={`font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                ৳{orderDetails.total?.toFixed(0)}
              </span>
            </div>
          </div>

          <p className={`text-sm mb-6 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
            Your products are available in your account dashboard
          </p>

          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              to="/store/purchases"
              className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold transition-colors"
            >
              View My Purchases
            </Link>
            <Link
              to="/store/shop"
              className={`flex-1 px-6 py-3 rounded-xl font-semibold transition-colors ${theme === 'light' ? 'bg-gray-100 text-gray-700 hover:bg-gray-200' : 'bg-gray-800 text-white hover:bg-gray-700'}`}
            >
              Continue Shopping
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen py-8 sm:py-12 ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-950'}`}>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Link
            to="/store/cart"
            className={`inline-flex items-center gap-2 mb-6 text-sm font-medium ${theme === 'light' ? 'text-gray-600 hover:text-gray-900' : 'text-gray-400 hover:text-white'}`}
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Cart
          </Link>

          <h1 className={`text-2xl sm:text-3xl font-bold mb-8 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            Checkout
          </h1>
        </motion.div>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Payment Method */}
          <div className="lg:col-span-2 space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className={`p-6 rounded-2xl ${theme === 'light' ? 'bg-white shadow-sm' : 'bg-gray-900'}`}
            >
              <h2 className={`text-lg font-semibold mb-4 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                Payment Method
              </h2>

              <div className="space-y-3">
                {paymentMethods.map((method) => (
                  <label
                    key={method.id}
                    className={`flex items-center gap-4 p-4 rounded-xl cursor-pointer transition-all ${
                      paymentMethod === method.id
                        ? theme === 'light'
                          ? 'bg-blue-50 border-2 border-blue-500'
                          : 'bg-blue-500/10 border-2 border-blue-500'
                        : theme === 'light'
                          ? 'bg-gray-50 border-2 border-transparent hover:border-gray-200'
                          : 'bg-gray-800 border-2 border-transparent hover:border-gray-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment"
                      value={method.id}
                      checked={paymentMethod === method.id}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="sr-only"
                    />
                    <div className={`p-3 rounded-lg ${paymentMethod === method.id ? 'bg-blue-500 text-white' : theme === 'light' ? 'bg-gray-200' : 'bg-gray-700'}`}>
                      <method.icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1">
                      <p className={`font-medium ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                        {method.name}
                      </p>
                      <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                        {method.desc}
                      </p>
                    </div>
                    {method.id === 'balance' && (
                      <span className={`text-sm font-medium ${(user?.balance || 0) >= cartTotal ? 'text-green-500' : 'text-red-500'}`}>
                        ৳{(user?.balance || 0).toFixed(0)}
                      </span>
                    )}
                  </label>
                ))}
              </div>

              {paymentMethod === 'balance' && (user?.balance || 0) < cartTotal && (
                <div className={`mt-4 p-4 rounded-lg ${theme === 'light' ? 'bg-red-50 text-red-700' : 'bg-red-500/10 text-red-400'}`}>
                  <p className="text-sm">
                    Insufficient balance. You need ৳{(cartTotal - (user?.balance || 0)).toFixed(0)} more.{' '}
                    <Link to="/store/account" className="underline font-medium">Add funds</Link>
                  </p>
                </div>
              )}
            </motion.div>

            {/* Order Items */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className={`p-6 rounded-2xl ${theme === 'light' ? 'bg-white shadow-sm' : 'bg-gray-900'}`}
            >
              <h2 className={`text-lg font-semibold mb-4 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                Order Items ({cart.length})
              </h2>

              <div className="space-y-3">
                {cart.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center gap-3 p-3 rounded-lg ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-800'}`}
                  >
                    <div className={`w-12 h-12 flex-shrink-0 rounded-lg flex items-center justify-center ${theme === 'light' ? 'bg-white' : 'bg-gray-700'}`}>
                      <span className={`text-lg font-bold ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`}>
                        {item.name?.charAt(0) || 'P'}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`font-medium truncate ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                        {item.name || item.plan}
                      </p>
                      {item.credits && (
                        <p className={`text-xs ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                          {formatCredits(item.credits)} Credits
                        </p>
                      )}
                    </div>
                    <span className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                      ৳{item.price?.toFixed(0)}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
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
                  <span className={theme === 'light' ? 'text-gray-600' : 'text-gray-400'}>Subtotal</span>
                  <span className={theme === 'light' ? 'text-gray-900' : 'text-white'}>৳{cartTotal.toFixed(0)}</span>
                </div>
                <div className="flex justify-between">
                  <span className={theme === 'light' ? 'text-gray-600' : 'text-gray-400'}>Discount</span>
                  <span className="text-green-500">-৳0</span>
                </div>
                <div className={`pt-3 border-t ${theme === 'light' ? 'border-gray-200' : 'border-gray-700'}`}>
                  <div className="flex justify-between">
                    <span className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>Total</span>
                    <span className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                      ৳{cartTotal.toFixed(0)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={handleCheckout}
                disabled={processing || cart.length === 0 || (paymentMethod === 'balance' && (user?.balance || 0) < cartTotal)}
                className={`w-full flex items-center justify-center gap-2 px-6 py-4 rounded-xl font-semibold transition-all ${
                  processing || cart.length === 0 || (paymentMethod === 'balance' && (user?.balance || 0) < cartTotal)
                    ? 'bg-gray-400 cursor-not-allowed'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                {processing ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    Complete Purchase
                  </>
                )}
              </button>

              <p className={`mt-4 text-xs text-center ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                By completing this purchase, you agree to our Terms of Service
              </p>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CheckoutPage;

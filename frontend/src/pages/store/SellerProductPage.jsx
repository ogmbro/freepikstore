import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { 
  ChevronLeft, Package, Shield, Clock, Minus, Plus,
  Loader2, ShoppingCart, AlertCircle, Check
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

// Fallback copy function that works in all browsers
const copyToClipboard = async (text) => {
  try {
    // Try modern API first
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    // Fallback for older browsers or non-secure contexts
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const success = document.execCommand('copy');
    document.body.removeChild(textArea);
    return success;
  } catch (err) {
    console.error('Copy failed:', err);
    return false;
  }
};

const SellerProductPage = () => {
  const { shopSlug, productId } = useParams();
  const { theme } = useTheme();
  const { user, isLoggedIn, updateBalance } = useAuth();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [seller, setSeller] = useState(null);
  const [product, setProduct] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [purchaseResult, setPurchaseResult] = useState(null);
  
  // Manual order contact form state
  const [showContactForm, setShowContactForm] = useState(false);
  const [manualOrderId, setManualOrderId] = useState(null);
  const [contactForm, setContactForm] = useState({ whatsapp: '', facebook: '' });
  const [submittingContact, setSubmittingContact] = useState(false);

  useEffect(() => {
    loadProduct();
  }, [shopSlug, productId]);

  const loadProduct = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/store/seller/${shopSlug}/product/${productId}`);
      setSeller(res.data.seller);
      setProduct(res.data.product);
    } catch (error) {
      console.error('Error loading product:', error);
      toast.error('Product not found');
      navigate(`/store/shop/${shopSlug}`);
    } finally {
      setLoading(false);
    }
  };

  const handlePurchase = async () => {
    if (!isLoggedIn) {
      toast.error('Please login to purchase');
      navigate('/store/login');
      return;
    }

    if (product.stock_count < quantity) {
      toast.error(`Only ${product.stock_count} items available`);
      return;
    }

    const totalPrice = product.price * quantity;
    if ((user?.balance || 0) < totalPrice) {
      toast.error('Insufficient balance');
      return;
    }

    setPurchasing(true);
    try {
      const formData = new URLSearchParams();
      formData.append('product_id', productId);
      formData.append('seller_id', product.seller_id);
      formData.append('user_id', user?.id || user?.telegram_id);
      formData.append('quantity', quantity);

      const res = await axios.post(`${API_URL}/api/store/seller/checkout`, formData);
      
      if (res.data.success) {
        // Update user balance
        updateBalance((user?.balance || 0) - totalPrice);
        
        if (res.data.is_manual) {
          toast.success('Purchase successful! Please provide your contact info for delivery.');
          setManualOrderId(res.data.order_id);
          setShowContactForm(true);
          setPurchaseResult({ type: 'manual', message: 'Please provide your contact information so we can deliver your product.' });
        } else {
          toast.success('Purchase successful!');
          setPurchaseResult({ type: 'instant', credentials: res.data.credentials });
        }
        
        // Refresh product to update stock
        loadProduct();
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Purchase failed');
    } finally {
      setPurchasing(false);
    }
  };

  const handleSubmitContact = async () => {
    if (!contactForm.whatsapp.trim()) {
      toast.error('Please provide your WhatsApp number');
      return;
    }

    setSubmittingContact(true);
    try {
      const res = await axios.post(`${API_URL}/api/store/manual-order/${manualOrderId}/contact`, {
        whatsapp_number: contactForm.whatsapp,
        facebook_id: contactForm.facebook || null
      });
      
      if (res.data.success) {
        toast.success('Contact info submitted! Admin will connect you with the seller.');
        setShowContactForm(false);
        setPurchaseResult({ 
          type: 'manual', 
          message: 'Your contact information has been submitted. Our team will connect you with the seller shortly.' 
        });
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to submit contact info');
    } finally {
      setSubmittingContact(false);
    }
  };

  if (loading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
        <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
      </div>
    );
  }

  if (!product) return null;

  const totalPrice = product.price * quantity;

  return (
    <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
      <div className="max-w-lg mx-auto pb-32">
        {/* Header */}
        <div className={`sticky top-0 z-10 px-4 py-4 flex items-center gap-4 ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
          <button onClick={() => navigate(`/s/${shopSlug}`)} className={`p-2 -ml-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className={`text-lg font-semibold truncate ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            {seller?.shop_name}
          </h1>
        </div>

        {/* Purchase Success Modal */}
        {purchaseResult && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className={`w-full max-w-md rounded-2xl p-6 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
            >
              <div className="text-center mb-4">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-emerald-500/20 flex items-center justify-center">
                  <Check className="w-8 h-8 text-emerald-500" />
                </div>
                <h3 className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  Purchase Successful!
                </h3>
              </div>

              {purchaseResult.type === 'instant' && purchaseResult.credentials && (
                <div className="space-y-3">
                  <p className={`text-sm text-center ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                    Your credentials:
                  </p>
                  {purchaseResult.credentials.map((cred, index) => {
                    // Detect credential type and parse accordingly
                    const credData = cred.credentials || '';
                    let credentialType = 'email_password';
                    let displayContent = {};
                    
                    // Check for explicit prefixes first
                    if (credData.startsWith('COOKIE:')) {
                      credentialType = 'cookie';
                      const cookieContent = credData.substring(7);
                      const lastColonIdx = cookieContent.lastIndexOf(':');
                      // Check if there's a description after the cookie
                      if (lastColonIdx > 50) { // Cookie content is usually long
                        displayContent = {
                          cookie: cookieContent.substring(0, lastColonIdx),
                          description: cookieContent.substring(lastColonIdx + 1)
                        };
                      } else {
                        displayContent = { cookie: cookieContent, description: '' };
                      }
                    } else if (credData.startsWith('LICENSE:')) {
                      credentialType = 'license_key';
                      const parts = credData.substring(8).split(':');
                      displayContent = {
                        license_key: parts[0] || '',
                        description: parts.slice(1).join(':') || ''
                      };
                    } else if (credData.startsWith('OTHER:')) {
                      credentialType = 'other';
                      const parts = credData.substring(6).split(':');
                      displayContent = {
                        data: parts[0] || '',
                        description: parts.slice(1).join(':') || ''
                      };
                    } 
                    // Auto-detect cookie format (Netscape cookie format patterns)
                    else if (
                      credData.includes('\tTRUE\t') || 
                      credData.includes('\tFALSE\t') ||
                      credData.includes('.freepik.com') ||
                      credData.includes('GR_TOKEN') ||
                      credData.includes('GR_REFRESH') ||
                      (credData.length > 100 && !credData.includes('@'))
                    ) {
                      credentialType = 'cookie';
                      displayContent = { cookie: credData, description: '' };
                    } else {
                      // Default: email:password format
                      const parts = credData.split(':');
                      displayContent = {
                        email: parts[0] || '',
                        password: parts[1] || '',
                        description: parts.slice(2).join(':') || ''
                      };
                    }
                    
                    return (
                      <div 
                        key={index}
                        className={`p-4 rounded-xl ${
                          theme === 'light' ? 'bg-gray-100' : 'bg-gray-800'
                        }`}
                      >
                        <div className="space-y-3">
                          {/* Email/Password Type */}
                          {credentialType === 'email_password' && (
                            <>
                              <div className="flex items-start gap-2">
                                <span className={`text-xs font-medium w-20 flex-shrink-0 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                                  Email:
                                </span>
                                <span className={`text-sm font-mono break-all ${theme === 'light' ? 'text-gray-800' : 'text-gray-200'}`}>
                                  {displayContent.email}
                                </span>
                              </div>
                              <div className="flex items-start gap-2">
                                <span className={`text-xs font-medium w-20 flex-shrink-0 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                                  Password:
                                </span>
                                <span className={`text-sm font-mono break-all ${theme === 'light' ? 'text-gray-800' : 'text-gray-200'}`}>
                                  {displayContent.password}
                                </span>
                              </div>
                            </>
                          )}
                          
                          {/* Cookie Type */}
                          {credentialType === 'cookie' && (
                            <div>
                              <div className="flex items-center justify-between mb-2">
                                <span className={`text-sm font-semibold ${theme === 'light' ? 'text-emerald-600' : 'text-emerald-400'}`}>
                                  🍪 Cookie
                                </span>
                                <button
                                  onClick={async () => {
                                    const success = await copyToClipboard(displayContent.cookie);
                                    if (success) toast.success('Cookie copied!');
                                    else toast.error('Copy failed');
                                  }}
                                  className={`px-3 py-1 text-xs font-medium rounded-lg ${theme === 'light' ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'}`}
                                >
                                  📋 Copy
                                </button>
                              </div>
                              <div className={`text-xs font-mono break-all p-3 rounded-lg max-h-40 overflow-y-auto ${theme === 'light' ? 'bg-gray-200 text-gray-800' : 'bg-gray-700 text-gray-200'}`}>
                                {displayContent.cookie}
                              </div>
                            </div>
                          )}
                          
                          {/* License Key Type */}
                          {credentialType === 'license_key' && (
                            <div>
                              <div className="flex items-center justify-between mb-2">
                                <span className={`text-sm font-semibold ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`}>
                                  🔑 License Key
                                </span>
                                <button
                                  onClick={async () => {
                                    const success = await copyToClipboard(displayContent.license_key);
                                    if (success) toast.success('License key copied!');
                                    else toast.error('Copy failed');
                                  }}
                                  className={`px-3 py-1 text-xs font-medium rounded-lg ${theme === 'light' ? 'bg-blue-100 text-blue-700 hover:bg-blue-200' : 'bg-blue-500/20 text-blue-400 hover:bg-blue-500/30'}`}
                                >
                                  📋 Copy
                                </button>
                              </div>
                              <div className={`text-sm font-mono break-all p-3 rounded-lg ${theme === 'light' ? 'bg-gray-200 text-gray-800' : 'bg-gray-700 text-gray-200'}`}>
                                {displayContent.license_key}
                              </div>
                            </div>
                          )}
                          
                          {/* Other Type */}
                          {credentialType === 'other' && (
                            <div>
                              <div className="flex items-center justify-between mb-2">
                                <span className={`text-sm font-semibold ${theme === 'light' ? 'text-purple-600' : 'text-purple-400'}`}>
                                  📄 Credential
                                </span>
                                <button
                                  onClick={async () => {
                                    const success = await copyToClipboard(displayContent.data);
                                    if (success) toast.success('Copied!');
                                    else toast.error('Copy failed');
                                  }}
                                  className={`px-3 py-1 text-xs font-medium rounded-lg ${theme === 'light' ? 'bg-purple-100 text-purple-700 hover:bg-purple-200' : 'bg-purple-500/20 text-purple-400 hover:bg-purple-500/30'}`}
                                >
                                  📋 Copy
                                </button>
                              </div>
                              <div className={`text-sm font-mono break-all p-3 rounded-lg ${theme === 'light' ? 'bg-gray-200 text-gray-800' : 'bg-gray-700 text-gray-200'}`}>
                                {displayContent.data}
                              </div>
                            </div>
                          )}
                          
                          {/* Description (common for all types) */}
                          {displayContent.description && (
                            <div className={`flex items-start gap-2 pt-2 border-t ${theme === 'light' ? 'border-gray-200' : 'border-gray-600'}`}>
                              <span className={`text-xs font-medium w-20 flex-shrink-0 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                                Note:
                              </span>
                              <span className={`text-sm ${theme === 'light' ? 'text-gray-600' : 'text-gray-300'}`}>
                                {displayContent.description}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {purchaseResult.type === 'manual' && (
                <div className={`p-4 rounded-xl ${theme === 'light' ? 'bg-amber-50' : 'bg-amber-900/20'}`}>
                  <div className="flex gap-3">
                    <Clock className="w-5 h-5 text-amber-500 flex-shrink-0" />
                    <p className={`text-sm ${theme === 'light' ? 'text-amber-800' : 'text-amber-300'}`}>
                      {purchaseResult.message}
                    </p>
                  </div>
                </div>
              )}

              <div className="mt-6 space-y-3">
                <button
                  onClick={() => navigate('/store/purchases')}
                  className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-medium rounded-xl transition-colors"
                >
                  View My Purchases
                </button>
                <button
                  onClick={() => setPurchaseResult(null)}
                  className={`w-full py-3 font-medium rounded-xl transition-colors ${
                    theme === 'light' 
                      ? 'bg-gray-100 hover:bg-gray-200 text-gray-800' 
                      : 'bg-gray-800 hover:bg-gray-700 text-white'
                  }`}
                >
                  Continue Shopping
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Manual Order Contact Form Modal */}
        {showContactForm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className={`w-full max-w-md rounded-2xl p-6 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
            >
              <div className="text-center mb-4">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-amber-500/20 flex items-center justify-center">
                  <Clock className="w-8 h-8 text-amber-500" />
                </div>
                <h3 className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  Contact Information Required
                </h3>
                <p className={`text-sm mt-2 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  Please provide your contact details so our team can connect you with the seller for delivery.
                </p>
              </div>

              <div className="space-y-4 mt-6">
                <div>
                  <label className={`block text-sm font-medium mb-1 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                    WhatsApp Number *
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g., 01712345678"
                    value={contactForm.whatsapp}
                    onChange={(e) => setContactForm(prev => ({ ...prev, whatsapp: e.target.value }))}
                    className={`w-full px-4 py-3 rounded-xl border transition-colors ${
                      theme === 'light' 
                        ? 'bg-gray-50 border-gray-200 focus:border-emerald-500' 
                        : 'bg-gray-800 border-gray-700 focus:border-emerald-500 text-white'
                    } outline-none`}
                    data-testid="contact-whatsapp-input"
                  />
                </div>
                <div>
                  <label className={`block text-sm font-medium mb-1 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                    Facebook ID (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., your.facebook.profile"
                    value={contactForm.facebook}
                    onChange={(e) => setContactForm(prev => ({ ...prev, facebook: e.target.value }))}
                    className={`w-full px-4 py-3 rounded-xl border transition-colors ${
                      theme === 'light' 
                        ? 'bg-gray-50 border-gray-200 focus:border-emerald-500' 
                        : 'bg-gray-800 border-gray-700 focus:border-emerald-500 text-white'
                    } outline-none`}
                    data-testid="contact-facebook-input"
                  />
                </div>
              </div>

              <div className="mt-6 space-y-3">
                <button
                  onClick={handleSubmitContact}
                  disabled={submittingContact || !contactForm.whatsapp.trim()}
                  className={`w-full py-3 font-medium rounded-xl transition-colors flex items-center justify-center gap-2 ${
                    submittingContact || !contactForm.whatsapp.trim()
                      ? 'bg-gray-400 cursor-not-allowed'
                      : 'bg-emerald-500 hover:bg-emerald-600 text-white'
                  }`}
                  data-testid="submit-contact-btn"
                >
                  {submittingContact ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    'Submit Contact Info'
                  )}
                </button>
                <button
                  onClick={() => {
                    setShowContactForm(false);
                    setPurchaseResult({ 
                      type: 'manual', 
                      message: 'You can submit your contact info later from your purchases page.' 
                    });
                  }}
                  className={`w-full py-3 font-medium rounded-xl transition-colors ${
                    theme === 'light' 
                      ? 'bg-gray-100 hover:bg-gray-200 text-gray-800' 
                      : 'bg-gray-800 hover:bg-gray-700 text-white'
                  }`}
                >
                  Skip for Now
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Product Image */}
        <div className={`mx-4 aspect-square rounded-2xl overflow-hidden ${theme === 'light' ? 'bg-gray-200' : 'bg-gray-800'}`}>
          {product.image_url ? (
            <img 
              src={`${API_URL}${product.image_url}`}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Package className={`w-20 h-20 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
            </div>
          )}
        </div>

        {/* Product Info */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mx-4 mt-4 rounded-2xl p-6 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
        >
          <h2 className={`text-2xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            {product.name}
          </h2>
          
          <div className="flex items-center gap-4 mt-2">
            <span className="text-3xl font-bold text-emerald-500">৳{product.price}</span>
            <span className={`text-sm px-3 py-1 rounded-full ${
              product.stock_count > 0
                ? 'bg-emerald-500/20 text-emerald-500'
                : 'bg-red-500/20 text-red-500'
            }`}>
              {product.stock_count > 0 ? `${product.stock_count} in stock` : 'Out of stock'}
            </span>
          </div>

          {product.description && (
            <p className={`mt-4 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
              {product.description}
            </p>
          )}

          {/* Features */}
          <div className="mt-4 space-y-2">
            {product.warranty_days > 0 && (
              <div className="flex items-center gap-3">
                <Shield className="w-5 h-5 text-blue-500" />
                <span className={`text-sm ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                  {product.warranty_days} days warranty
                </span>
              </div>
            )}
            {/* Credential Type */}
            {product.credential_type && (
              <div className="flex items-center gap-3">
                <span className={`text-lg ${
                  product.credential_type === 'cookie' ? 'text-amber-500' 
                  : product.credential_type === 'license_key' ? 'text-blue-500'
                  : product.credential_type === 'email_password' ? 'text-emerald-500'
                  : 'text-purple-500'
                }`}>
                  {product.credential_type === 'cookie' ? '🍪' 
                    : product.credential_type === 'license_key' ? '🔑' 
                    : product.credential_type === 'email_password' ? '📧'
                    : '📄'}
                </span>
                <span className={`text-sm ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                  {product.credential_type === 'cookie' ? 'Cookie Credential' 
                    : product.credential_type === 'license_key' ? 'License Key'
                    : product.credential_type === 'email_password' ? 'Email & Password'
                    : 'Other Credential'}
                </span>
              </div>
            )}
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-purple-500" />
              <span className={`text-sm ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                {product.delivery_type === 'instant' ? 'Instant delivery' : 'Manual delivery'}
              </span>
            </div>
          </div>
        </motion.div>

        {/* Quantity Selector */}
        {product.stock_count > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className={`mx-4 mt-4 rounded-2xl p-4 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            <div className="flex items-center justify-between">
              <span className={`font-medium ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                Quantity
              </span>
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                    theme === 'light' 
                      ? 'bg-gray-100 hover:bg-gray-200 text-gray-800' 
                      : 'bg-gray-800 hover:bg-gray-700 text-white'
                  }`}
                  data-testid="quantity-minus"
                >
                  <Minus className="w-5 h-5" />
                </button>
                <span className={`text-xl font-bold w-8 text-center ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  {quantity}
                </span>
                <button
                  onClick={() => setQuantity(Math.min(product.stock_count, quantity + 1))}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                    theme === 'light' 
                      ? 'bg-gray-100 hover:bg-gray-200 text-gray-800' 
                      : 'bg-gray-800 hover:bg-gray-700 text-white'
                  }`}
                  data-testid="quantity-plus"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* Fixed Bottom Purchase Bar */}
        <div className={`fixed bottom-0 left-0 right-0 p-4 border-t ${
          theme === 'light' ? 'bg-white border-gray-200' : 'bg-gray-900 border-gray-800'
        }`}>
          <div className="max-w-lg mx-auto flex items-center gap-4">
            <div className="flex-1">
              <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                Total
              </p>
              <p className="text-2xl font-bold text-emerald-500">৳{totalPrice}</p>
            </div>
            <button
              onClick={handlePurchase}
              disabled={purchasing || product.stock_count === 0}
              className="flex-1 py-4 bg-emerald-500 hover:bg-emerald-600 disabled:bg-gray-500 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
              data-testid="buy-now-btn"
            >
              {purchasing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Processing...
                </>
              ) : product.stock_count === 0 ? (
                'Out of Stock'
              ) : (
                <>
                  <ShoppingCart className="w-5 h-5" />
                  Buy Now
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SellerProductPage;

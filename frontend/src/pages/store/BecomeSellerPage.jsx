import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { 
  ChevronLeft, Store, Upload, Phone, Send, CheckCircle, 
  Clock, XCircle, AlertCircle, Loader2 
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const BecomeSellerPage = () => {
  const { theme } = useTheme();
  const { user, isLoggedIn } = useAuth();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [applicationStatus, setApplicationStatus] = useState(null);
  const [sellerInfo, setSellerInfo] = useState(null);
  
  const [formData, setFormData] = useState({
    shopName: '',
    whatsappNumber: '',
    telegramUsername: '',
    shopLogo: null
  });
  const [logoPreview, setLogoPreview] = useState(null);

  useEffect(() => {
    if (!isLoggedIn) {
      navigate('/store/login');
      return;
    }
    checkStatus();
  }, [isLoggedIn, navigate]);

  const checkStatus = async () => {
    try {
      const userId = user?.id || user?.telegram_id;
      
      // Check if already a seller
      const sellerRes = await axios.get(`${API_URL}/api/seller/my-store/${userId}`);
      if (sellerRes.data.is_seller) {
        setSellerInfo(sellerRes.data.seller);
        setLoading(false);
        return;
      }
      
      // Check application status
      const appRes = await axios.get(`${API_URL}/api/seller/application-status/${userId}`);
      if (appRes.data.has_application) {
        setApplicationStatus(appRes.data.application);
      }
    } catch (error) {
      console.error('Error checking status:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleLogoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Logo must be less than 5MB');
        return;
      }
      setFormData({ ...formData, shopLogo: file });
      setLogoPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.shopName.trim()) {
      toast.error('Please enter shop name');
      return;
    }
    if (!formData.whatsappNumber.trim()) {
      toast.error('Please enter WhatsApp number');
      return;
    }
    if (!formData.shopLogo) {
      toast.error('Please upload shop logo');
      return;
    }

    setSubmitting(true);
    try {
      const submitData = new FormData();
      submitData.append('shop_name', formData.shopName);
      submitData.append('whatsapp_number', formData.whatsappNumber);
      submitData.append('telegram_username', formData.telegramUsername || '');
      submitData.append('shop_logo', formData.shopLogo);
      submitData.append('user_id', user?.id || user?.telegram_id);

      await axios.post(`${API_URL}/api/seller/apply`, submitData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      toast.success('Application submitted successfully!');
      checkStatus();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to submit application');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
        <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
      </div>
    );
  }

  // Already a seller - show dashboard link
  if (sellerInfo) {
    return (
      <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
        <div className="max-w-lg mx-auto">
          <div className={`sticky top-0 z-10 px-4 py-4 flex items-center gap-4 ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
            <button onClick={() => navigate('/store/account')} className={`p-2 -ml-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
              <ChevronLeft className="h-6 w-6" />
            </button>
            <h1 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Seller Account
            </h1>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mx-4 rounded-2xl p-6 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            <div className="text-center">
              <div className="w-20 h-20 mx-auto mb-4 rounded-full overflow-hidden bg-emerald-500/20">
                {sellerInfo.shop_logo ? (
                  <img src={`${API_URL}${sellerInfo.shop_logo}`} alt={sellerInfo.shop_name} className="w-full h-full object-cover" />
                ) : (
                  <Store className="w-10 h-10 m-5 text-emerald-500" />
                )}
              </div>
              <h2 className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                {sellerInfo.shop_name}
              </h2>
              <p className={`text-sm mt-1 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                Your store is active
              </p>
            </div>

            <div className="mt-6 space-y-3">
              <Link
                to="/store/seller/dashboard"
                className="block w-full py-3 px-4 bg-emerald-500 hover:bg-emerald-600 text-white text-center font-medium rounded-xl transition-colors"
                data-testid="seller-dashboard-link"
              >
                Go to Seller Dashboard
              </Link>
              
              <Link
                to={`/store/shop/${sellerInfo.shop_slug}`}
                className={`block w-full py-3 px-4 text-center font-medium rounded-xl transition-colors ${
                  theme === 'light' 
                    ? 'bg-gray-100 hover:bg-gray-200 text-gray-800' 
                    : 'bg-gray-800 hover:bg-gray-700 text-white'
                }`}
                data-testid="view-store-link"
              >
                View My Store
              </Link>
            </div>

            <div className={`mt-6 p-4 rounded-xl ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-800/50'}`}>
              <p className={`text-sm ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                Store Link:
              </p>
              <p className="text-emerald-500 font-mono text-sm mt-1 break-all">
                {window.location.origin}/store/shop/{sellerInfo.shop_slug}
              </p>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  // Has pending/rejected application
  if (applicationStatus) {
    return (
      <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
        <div className="max-w-lg mx-auto">
          <div className={`sticky top-0 z-10 px-4 py-4 flex items-center gap-4 ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
            <button onClick={() => navigate('/store/account')} className={`p-2 -ml-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
              <ChevronLeft className="h-6 w-6" />
            </button>
            <h1 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Application Status
            </h1>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mx-4 rounded-2xl p-6 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            {applicationStatus.status === 'pending' && (
              <div className="text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-amber-500/20 flex items-center justify-center">
                  <Clock className="w-8 h-8 text-amber-500" />
                </div>
                <h2 className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  Application Pending
                </h2>
                <p className={`text-sm mt-2 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  Your application for &quot;{applicationStatus.shop_name}&quot; is under review. We&apos;ll notify you once it&apos;s approved.
                </p>
              </div>
            )}

            {applicationStatus.status === 'rejected' && (
              <div className="text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-red-500/20 flex items-center justify-center">
                  <XCircle className="w-8 h-8 text-red-500" />
                </div>
                <h2 className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  Application Rejected
                </h2>
                {applicationStatus.rejection_reason && (
                  <p className={`text-sm mt-2 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                    Reason: {applicationStatus.rejection_reason}
                  </p>
                )}
                <p className={`text-sm mt-4 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  You can submit a new application with updated information.
                </p>
                <button
                  onClick={() => setApplicationStatus(null)}
                  className="mt-4 px-6 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-medium rounded-xl transition-colors"
                >
                  Apply Again
                </button>
              </div>
            )}

            {applicationStatus.status === 'approved' && (
              <div className="text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-emerald-500/20 flex items-center justify-center">
                  <CheckCircle className="w-8 h-8 text-emerald-500" />
                </div>
                <h2 className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  Application Approved!
                </h2>
                <p className={`text-sm mt-2 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  Congratulations! Your store &quot;{applicationStatus.shop_name}&quot; is now active.
                </p>
                <Link
                  to="/store/seller/dashboard"
                  className="inline-block mt-4 px-6 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-medium rounded-xl transition-colors"
                >
                  Go to Dashboard
                </Link>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    );
  }

  // Application form
  return (
    <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
      <div className="max-w-lg mx-auto">
        <div className={`sticky top-0 z-10 px-4 py-4 flex items-center gap-4 ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
          <button onClick={() => navigate('/store/account')} className={`p-2 -ml-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            Become a Seller
          </h1>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mx-4 rounded-2xl p-6 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
        >
          <div className="text-center mb-6">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-emerald-500/20 flex items-center justify-center">
              <Store className="w-8 h-8 text-emerald-500" />
            </div>
            <h2 className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Start Selling Today
            </h2>
            <p className={`text-sm mt-2 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
              Create your own mini store and start selling digital products
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Shop Logo */}
            <div>
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                Shop Logo *
              </label>
              <div className="flex items-center gap-4">
                <div className={`w-20 h-20 rounded-xl overflow-hidden flex items-center justify-center ${
                  theme === 'light' ? 'bg-gray-100' : 'bg-gray-800'
                }`}>
                  {logoPreview ? (
                    <img src={logoPreview} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <Upload className={`w-8 h-8 ${theme === 'light' ? 'text-gray-400' : 'text-gray-600'}`} />
                  )}
                </div>
                <label className={`flex-1 py-3 px-4 border-2 border-dashed rounded-xl cursor-pointer text-center transition-colors ${
                  theme === 'light' 
                    ? 'border-gray-200 hover:border-emerald-500' 
                    : 'border-gray-700 hover:border-emerald-500'
                }`}>
                  <span className={`text-sm ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                    Click to upload
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoChange}
                    className="hidden"
                    data-testid="shop-logo-input"
                  />
                </label>
              </div>
            </div>

            {/* Shop Name */}
            <div>
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                Shop Name *
              </label>
              <input
                type="text"
                value={formData.shopName}
                onChange={(e) => setFormData({ ...formData, shopName: e.target.value })}
                placeholder="Enter your shop name"
                className={`w-full px-4 py-3 rounded-xl border transition-colors ${
                  theme === 'light'
                    ? 'bg-gray-50 border-gray-200 text-gray-900 focus:border-emerald-500'
                    : 'bg-gray-800 border-gray-700 text-white focus:border-emerald-500'
                } focus:outline-none`}
                data-testid="shop-name-input"
              />
            </div>

            {/* WhatsApp Number */}
            <div>
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                <Phone className="w-4 h-4 inline mr-1" />
                WhatsApp Number *
              </label>
              <input
                type="tel"
                value={formData.whatsappNumber}
                onChange={(e) => setFormData({ ...formData, whatsappNumber: e.target.value })}
                placeholder="+880 1XXX-XXXXXX"
                className={`w-full px-4 py-3 rounded-xl border transition-colors ${
                  theme === 'light'
                    ? 'bg-gray-50 border-gray-200 text-gray-900 focus:border-emerald-500'
                    : 'bg-gray-800 border-gray-700 text-white focus:border-emerald-500'
                } focus:outline-none`}
                data-testid="whatsapp-input"
              />
            </div>

            {/* Telegram Username */}
            <div>
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                <Send className="w-4 h-4 inline mr-1" />
                Telegram Username (Optional)
              </label>
              <div className="relative">
                <span className={`absolute left-4 top-1/2 -translate-y-1/2 ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`}>
                  @
                </span>
                <input
                  type="text"
                  value={formData.telegramUsername}
                  onChange={(e) => setFormData({ ...formData, telegramUsername: e.target.value.replace('@', '') })}
                  placeholder="username"
                  className={`w-full pl-8 pr-4 py-3 rounded-xl border transition-colors ${
                    theme === 'light'
                      ? 'bg-gray-50 border-gray-200 text-gray-900 focus:border-emerald-500'
                      : 'bg-gray-800 border-gray-700 text-white focus:border-emerald-500'
                  } focus:outline-none`}
                  data-testid="telegram-input"
                />
              </div>
            </div>

            {/* Info Box */}
            <div className={`p-4 rounded-xl ${theme === 'light' ? 'bg-blue-50' : 'bg-blue-900/20'}`}>
              <div className="flex gap-3">
                <AlertCircle className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className={`text-sm ${theme === 'light' ? 'text-blue-800' : 'text-blue-300'}`}>
                    After approval, you&apos;ll get:
                  </p>
                  <ul className={`text-sm mt-2 space-y-1 ${theme === 'light' ? 'text-blue-700' : 'text-blue-400'}`}>
                    <li>• Your own store link to share</li>
                    <li>• Dashboard to manage products</li>
                    <li>• 100% earnings - no commission</li>
                  </ul>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 disabled:bg-emerald-500/50 text-white font-medium rounded-xl transition-colors flex items-center justify-center gap-2"
              data-testid="submit-application-btn"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Submitting...
                </>
              ) : (
                'Submit Application'
              )}
            </button>
          </form>
        </motion.div>
      </div>
    </div>
  );
};

export default BecomeSellerPage;

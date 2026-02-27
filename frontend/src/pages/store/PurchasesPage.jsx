import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { 
  ChevronLeft, ShoppingBag, Package, Calendar, 
  Eye, EyeOff, Star, CheckCircle, Clock, XCircle,
  Copy, RefreshCw, AlertTriangle, Shield, Loader2, Flag, MessageSquare
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

// Fallback copy function that works in all browsers
const copyToClipboardFallback = async (text) => {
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

const PurchasesPage = () => {
  const { theme } = useTheme();
  const { user, isLoggedIn, updateBalance } = useAuth();
  const navigate = useNavigate();
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedPurchase, setExpandedPurchase] = useState(null);
  const [purchaseDetails, setPurchaseDetails] = useState({});
  const [validating, setValidating] = useState({});
  const [refunding, setRefunding] = useState({});
  const [reportModal, setReportModal] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  const [reportWhatsApp, setReportWhatsApp] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const isDark = theme === 'dark';

  useEffect(() => {
    if (!isLoggedIn) {
      navigate('/store/login');
      return;
    }
    fetchPurchases();
  }, [isLoggedIn, navigate, user]);

  const fetchPurchases = async () => {
    if (!user) return;
    
    try {
      let allPurchases = [];
      const userId = user.id || user.telegram_id;
      
      // If user logged in via Telegram, fetch bot purchases
      if (user.telegram_id) {
        try {
          const botResponse = await axios.get(`${API_URL}/api/store/user/${user.telegram_id}/bot-purchases`);
          if (botResponse.data.purchases) {
            allPurchases = [...allPurchases, ...botResponse.data.purchases.map(p => ({...p, source: 'bot'}))];
          }
        } catch (e) {
          console.log('No bot purchases found');
        }
      }
      
      // Also fetch store purchases using user ID
      if (userId) {
        try {
          const storeResponse = await axios.get(`${API_URL}/api/store/user/${userId}/purchases`);
          if (storeResponse.data.purchases) {
            allPurchases = [...allPurchases, ...storeResponse.data.purchases.map(p => ({...p, source: 'store'}))];
          }
        } catch (e) {
          console.log('No store purchases found');
        }
        
        // Fetch seller store purchases
        try {
          const sellerResponse = await axios.get(`${API_URL}/api/store/user/${userId}/seller-purchases`);
          if (sellerResponse.data.purchases) {
            allPurchases = [...allPurchases, ...sellerResponse.data.purchases.map(p => ({...p, source: 'seller'}))];
          }
        } catch (e) {
          console.log('No seller purchases found');
        }
      }
      
      // Sort by date, newest first
      allPurchases.sort((a, b) => {
        const dateA = new Date(a.purchased_at || a.date || a.created_at || 0);
        const dateB = new Date(b.purchased_at || b.date || b.created_at || 0);
        return dateB - dateA;
      });
      
      setPurchases(allPurchases);
    } catch (error) {
      console.error('Error fetching purchases:', error);
      setPurchases([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchPurchaseDetails = async (purchaseId) => {
    const userId = user.id || user.telegram_id;
    try {
      const response = await axios.get(`${API_URL}/api/store/user/${userId}/purchases/${purchaseId}`);
      setPurchaseDetails(prev => ({...prev, [purchaseId]: response.data}));
      return response.data;
    } catch (error) {
      console.error('Error fetching purchase details:', error);
      toast.error('Failed to load details');
      return null;
    }
  };

  const handleExpand = async (purchase) => {
    if (expandedPurchase === purchase.id) {
      setExpandedPurchase(null);
      return;
    }
    
    setExpandedPurchase(purchase.id);
    
    // Fetch full details if not already loaded
    if (!purchaseDetails[purchase.id] && purchase.source === 'store') {
      await fetchPurchaseDetails(purchase.id);
    }
  };

  const validateAccount = async (purchaseId) => {
    const userId = user.id || user.telegram_id;
    setValidating(prev => ({...prev, [purchaseId]: true}));
    
    try {
      const response = await axios.post(`${API_URL}/api/store/user/${userId}/purchases/${purchaseId}/validate`);
      
      if (response.data.valid) {
        toast.success(`Account is valid! Credits: ${response.data.credits || 0}`);
      } else {
        toast.error(`Account invalid: ${response.data.error || 'Unknown error'}`);
      }
      
      // Refresh details
      await fetchPurchaseDetails(purchaseId);
    } catch (error) {
      toast.error('Validation failed');
    } finally {
      setValidating(prev => ({...prev, [purchaseId]: false}));
    }
  };

  const requestRefund = async (purchaseId) => {
    const userId = user.id || user.telegram_id;
    
    if (!confirm('Request refund? This will validate the account first. Refunds are only for invalid/expired accounts.')) {
      return;
    }
    
    setRefunding(prev => ({...prev, [purchaseId]: true}));
    
    try {
      const response = await axios.post(`${API_URL}/api/store/user/${userId}/purchases/${purchaseId}/refund`, {
        reason: 'Account expired/invalid'
      });
      
      if (response.data.success) {
        toast.success(response.data.message);
        // Update user balance
        if (updateBalance) {
          updateBalance(response.data.new_balance);
        }
        // Refresh purchases
        await fetchPurchases();
      }
    } catch (error) {
      const errMsg = error.response?.data?.detail || 'Refund failed';
      toast.error(errMsg);
    } finally {
      setRefunding(prev => ({...prev, [purchaseId]: false}));
    }
  };

  const copyToClipboard = async (text) => {
    const success = await copyToClipboardFallback(text);
    if (success) {
      toast.success('Copied to clipboard!');
    } else {
      toast.error('Copy failed');
    }
  };

  // Submit problem report for seller purchases
  const handleSubmitReport = async () => {
    if (!reportReason) {
      toast.error('Please select a reason');
      return;
    }
    if (!reportDescription.trim()) {
      toast.error('Please describe the problem');
      return;
    }
    if (!reportWhatsApp.trim()) {
      toast.error('Please provide your WhatsApp number for contact');
      return;
    }

    setSubmittingReport(true);
    try {
      const userId = user?.id || user?.telegram_id;
      await axios.post(`${API_URL}/api/store/seller-purchase/report`, {
        order_id: reportModal.id,
        user_id: userId,
        reason: reportReason,
        description: reportDescription,
        user_whatsapp: reportWhatsApp
      });
      
      toast.success('Problem reported successfully! The seller will be notified.');
      setReportModal(null);
      setReportReason('');
      setReportDescription('');
      setReportWhatsApp('');
      fetchPurchases(); // Refresh to show updated status
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to submit report');
    } finally {
      setSubmittingReport(false);
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatCredits = (credits) => {
    if (!credits) return null;
    if (credits >= 1000000) return `${(credits / 1000000).toFixed(1)}M`;
    if (credits >= 1000) return `${(credits / 1000).toFixed(0)}k`;
    return credits;
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'completed':
      case 'delivered':
        return 'text-emerald-500 bg-emerald-500/10';
      case 'pending':
      case 'processing':
        return 'text-amber-500 bg-amber-500/10';
      case 'refunded':
        return 'text-blue-500 bg-blue-500/10';
      case 'cancelled':
      case 'failed':
        return 'text-rose-500 bg-rose-500/10';
      default:
        return 'text-slate-500 bg-slate-500/10';
    }
  };

  const getStatusIcon = (status) => {
    switch (status?.toLowerCase()) {
      case 'completed':
      case 'delivered':
        return CheckCircle;
      case 'pending':
      case 'processing':
        return Clock;
      case 'refunded':
        return RefreshCw;
      case 'cancelled':
      case 'failed':
        return XCircle;
      default:
        return Package;
    }
  };

  if (!isLoggedIn) {
    return null;
  }

  return (
    <div className={`min-h-screen ${isDark ? 'bg-[#0a0a0f]' : 'bg-slate-50'}`}>
      {/* Header */}
      <header className={`sticky top-0 z-50 backdrop-blur-xl ${
        isDark ? 'bg-[#0a0a0f]/80 border-white/5' : 'bg-white/80 border-slate-200/50'
      } border-b`}>
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center gap-4">
          <button 
            onClick={() => navigate('/store/account')}
            className={`p-2 -ml-2 rounded-xl ${isDark ? 'hover:bg-white/5' : 'hover:bg-slate-100'}`}
            data-testid="back-button"
          >
            <ChevronLeft className={`h-6 w-6 ${isDark ? 'text-white' : 'text-slate-900'}`} />
          </button>
          <h1 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
            My Purchases
          </h1>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin h-8 w-8 border-4 border-violet-500 border-t-transparent rounded-full"></div>
          </div>
        ) : purchases.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={`text-center py-16 rounded-2xl ${
              isDark ? 'bg-zinc-900/50' : 'bg-white'
            }`}
          >
            <ShoppingBag className={`h-16 w-16 mx-auto mb-4 ${isDark ? 'text-zinc-700' : 'text-slate-300'}`} />
            <h3 className={`text-xl font-semibold mb-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              No Purchases Yet
            </h3>
            <p className={`mb-6 ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
              Your purchase history will appear here
            </p>
            <Link
              to="/store/shop"
              className="inline-flex items-center gap-2 px-6 py-3 bg-violet-600 text-white font-medium rounded-xl hover:bg-violet-700 transition-colors"
              data-testid="start-shopping-btn"
            >
              <ShoppingBag className="h-5 w-5" />
              Start Shopping
            </Link>
          </motion.div>
        ) : (
          <div className="space-y-4">
            {purchases.map((purchase, index) => {
              const StatusIcon = getStatusIcon(purchase.status);
              const isExpanded = expandedPurchase === purchase.id;
              const details = purchaseDetails[purchase.id];
              
              return (
                <motion.div
                  key={purchase.id || index}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className={`rounded-2xl overflow-hidden ${
                    isDark ? 'bg-zinc-900' : 'bg-white border border-slate-200'
                  }`}
                  data-testid={`purchase-card-${purchase.id}`}
                >
                  <div className="p-4">
                    <div className="flex items-start gap-3">
                      {/* Product Icon */}
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${
                        isDark ? 'bg-violet-500/10' : 'bg-violet-100'
                      }`}>
                        <Package className={`h-6 w-6 ${isDark ? 'text-violet-400' : 'text-violet-600'}`} />
                      </div>

                      {/* Details */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className={`font-semibold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              {purchase.product_name || purchase.plan || 'Product'}
                            </h3>
                            {purchase.shop_name && (
                              <p className={`text-sm truncate ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                                from {purchase.shop_name}
                              </p>
                            )}
                            {purchase.account_email && (
                              <p className={`text-sm truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                                {purchase.account_email}
                              </p>
                            )}
                          </div>
                          <span className={`text-lg font-bold flex-shrink-0 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            ৳{purchase.price || purchase.amount || 0}
                          </span>
                        </div>

                        {/* Meta info */}
                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          {purchase.credits && (
                            <span className={`inline-flex items-center gap-1 text-xs ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>
                              <Star className="h-3.5 w-3.5" />
                              {formatCredits(purchase.credits)} credits
                            </span>
                          )}
                          <span className={`inline-flex items-center gap-1 text-xs ${isDark ? 'text-zinc-500' : 'text-slate-400'}`}>
                            <Calendar className="h-3.5 w-3.5" />
                            {formatDate(purchase.purchased_at || purchase.date || purchase.created_at)}
                          </span>
                        </div>

                        {/* Status & Warranty */}
                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          {purchase.status && (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-medium ${getStatusColor(purchase.status)}`}>
                              <StatusIcon className="h-3.5 w-3.5" />
                              {purchase.status}
                            </span>
                          )}
                          {purchase.warranty_expires && purchase.status !== 'refunded' && (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs ${
                              isDark ? 'bg-emerald-500/10 text-emerald-400' : 'bg-emerald-50 text-emerald-600'
                            }`}>
                              <Shield className="h-3.5 w-3.5" />
                              30-day warranty
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons for Store Purchases */}
                    {purchase.source === 'store' && purchase.has_credentials && purchase.status !== 'refunded' && (
                      <div className={`mt-4 pt-3 border-t flex gap-2 ${isDark ? 'border-zinc-800' : 'border-slate-100'}`}>
                        <button
                          onClick={() => handleExpand(purchase)}
                          className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                            isExpanded
                              ? isDark 
                                ? 'bg-violet-500 text-white' 
                                : 'bg-violet-600 text-white'
                              : isDark 
                                ? 'bg-violet-500/10 text-violet-400 hover:bg-violet-500/20' 
                                : 'bg-violet-50 text-violet-600 hover:bg-violet-100'
                          }`}
                          data-testid={`view-details-${purchase.id}`}
                        >
                          {isExpanded ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          {isExpanded ? 'Hide' : 'View'} Details
                        </button>
                      </div>
                    )}

                    {/* Expanded Details */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className={`mt-4 p-4 rounded-xl space-y-4 ${isDark ? 'bg-zinc-800/50' : 'bg-slate-50'}`}>
                            {/* Account Credentials */}
                            <div>
                              <h4 className={`text-sm font-semibold mb-2 flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                <Package className="h-4 w-4" />
                                Account Credentials
                              </h4>
                              {details?.cookie_content ? (
                                <div className="relative">
                                  <pre className={`text-xs p-3 rounded-lg overflow-x-auto max-h-40 ${
                                    isDark ? 'bg-zinc-900 text-zinc-300' : 'bg-white text-slate-700 border border-slate-200'
                                  }`}>
                                    {details.cookie_content}
                                  </pre>
                                  <button
                                    onClick={() => copyToClipboard(details.cookie_content)}
                                    className={`absolute top-2 right-2 p-1.5 rounded-lg ${
                                      isDark ? 'bg-zinc-700 hover:bg-zinc-600 text-zinc-300' : 'bg-slate-200 hover:bg-slate-300 text-slate-600'
                                    }`}
                                    data-testid="copy-credentials"
                                  >
                                    <Copy className="h-4 w-4" />
                                  </button>
                                </div>
                              ) : (
                                <p className={`text-sm ${isDark ? 'text-zinc-500' : 'text-slate-400'}`}>
                                  Loading credentials...
                                </p>
                              )}
                            </div>

                            {/* Action Buttons */}
                            <div className="flex flex-wrap gap-2">
                              {/* Validate Button */}
                              <button
                                onClick={() => validateAccount(purchase.id)}
                                disabled={validating[purchase.id]}
                                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                                  isDark 
                                    ? 'bg-blue-500/10 text-blue-400 hover:bg-blue-500/20' 
                                    : 'bg-blue-50 text-blue-600 hover:bg-blue-100'
                                } disabled:opacity-50`}
                                data-testid={`validate-${purchase.id}`}
                              >
                                {validating[purchase.id] ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <RefreshCw className="h-4 w-4" />
                                )}
                                {validating[purchase.id] ? 'Checking...' : 'Check Account'}
                              </button>

                              {/* Refund Button */}
                              {details?.can_refund && (
                                <button
                                  onClick={() => requestRefund(purchase.id)}
                                  disabled={refunding[purchase.id]}
                                  className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                                    isDark 
                                      ? 'bg-rose-500/10 text-rose-400 hover:bg-rose-500/20' 
                                      : 'bg-rose-50 text-rose-600 hover:bg-rose-100'
                                  } disabled:opacity-50`}
                                  data-testid={`refund-${purchase.id}`}
                                >
                                  {refunding[purchase.id] ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <AlertTriangle className="h-4 w-4" />
                                  )}
                                  {refunding[purchase.id] ? 'Processing...' : 'Request Refund'}
                                </button>
                              )}
                            </div>

                            {/* Last Validation Result */}
                            {details?.purchase?.last_check && (
                              <div className={`text-xs ${isDark ? 'text-zinc-500' : 'text-slate-400'}`}>
                                Last checked: {formatDate(details.purchase.last_check)} - 
                                {details.purchase.last_check_valid ? (
                                  <span className="text-emerald-500"> Valid ({formatCredits(details.purchase.last_check_credits)} credits)</span>
                                ) : (
                                  <span className="text-rose-500"> Invalid</span>
                                )}
                              </div>
                            )}

                            {/* Warranty Info */}
                            {details?.warranty_active && (
                              <div className={`flex items-start gap-2 p-3 rounded-lg ${
                                isDark ? 'bg-emerald-500/10' : 'bg-emerald-50'
                              }`}>
                                <Shield className={`h-4 w-4 mt-0.5 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
                                <div>
                                  <p className={`text-sm font-medium ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                    30-Day Warranty Active
                                  </p>
                                  <p className={`text-xs ${isDark ? 'text-emerald-400/70' : 'text-emerald-600'}`}>
                                    If account is invalid/expired, you can request a refund.
                                  </p>
                                </div>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Seller Purchase Credentials */}
                    {purchase.source === 'seller' && purchase.purchased_items && purchase.purchased_items.length > 0 && (
                      <div className={`mt-4 pt-3 border-t ${isDark ? 'border-zinc-800' : 'border-slate-100'}`}>
                        <p className={`text-sm font-medium mb-2 ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
                          Your Credentials:
                        </p>
                        <div className="space-y-3">
                          {purchase.purchased_items.map((item, idx) => {
                            // Detect credential type and parse accordingly
                            const credData = item.credentials || '';
                            let credentialType = 'email_password';
                            let displayContent = {};
                            
                            // Check for explicit prefixes first
                            if (credData.startsWith('COOKIE:')) {
                              credentialType = 'cookie';
                              const cookieContent = credData.substring(7);
                              const lastColonIdx = cookieContent.lastIndexOf(':');
                              if (lastColonIdx > 50) {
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
                                key={idx}
                                className={`p-3 rounded-lg ${isDark ? 'bg-zinc-800' : 'bg-slate-100'}`}
                              >
                                <div className="space-y-3">
                                  {/* Email/Password Type */}
                                  {credentialType === 'email_password' && (
                                    <>
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-start gap-2 flex-1">
                                          <span className={`text-xs font-medium w-16 flex-shrink-0 ${isDark ? 'text-zinc-500' : 'text-slate-500'}`}>
                                            Email:
                                          </span>
                                          <span className={`text-sm font-mono break-all ${isDark ? 'text-zinc-200' : 'text-slate-800'}`}>
                                            {displayContent.email}
                                          </span>
                                        </div>
                                        <button
                                          onClick={() => copyToClipboard(item.credentials)}
                                          className={`p-1.5 rounded-lg flex-shrink-0 ${isDark ? 'hover:bg-zinc-700' : 'hover:bg-slate-200'}`}
                                        >
                                          <Copy className="h-4 w-4" />
                                        </button>
                                      </div>
                                      <div className="flex items-start gap-2">
                                        <span className={`text-xs font-medium w-16 flex-shrink-0 ${isDark ? 'text-zinc-500' : 'text-slate-500'}`}>
                                          Password:
                                        </span>
                                        <span className={`text-sm font-mono break-all ${isDark ? 'text-zinc-200' : 'text-slate-800'}`}>
                                          {displayContent.password}
                                        </span>
                                      </div>
                                    </>
                                  )}
                                  
                                  {/* Cookie Type */}
                                  {credentialType === 'cookie' && (
                                    <div>
                                      <div className="flex items-center justify-between mb-2">
                                        <span className={`text-sm font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                                          🍪 Cookie
                                        </span>
                                        <button
                                          onClick={() => copyToClipboard(displayContent.cookie)}
                                          className={`px-3 py-1 text-xs font-medium rounded-lg ${isDark ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30' : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'}`}
                                        >
                                          📋 Copy
                                        </button>
                                      </div>
                                      <div className={`text-xs font-mono break-all p-3 rounded-lg max-h-40 overflow-y-auto ${isDark ? 'bg-zinc-900 text-zinc-300' : 'bg-white text-slate-700 border border-slate-200'}`}>
                                        {displayContent.cookie}
                                      </div>
                                    </div>
                                  )}
                                  
                                  {/* License Key Type */}
                                  {credentialType === 'license_key' && (
                                    <div>
                                      <div className="flex items-center justify-between mb-2">
                                        <span className={`text-sm font-semibold ${isDark ? 'text-blue-400' : 'text-blue-600'}`}>
                                          🔑 License Key
                                        </span>
                                        <button
                                          onClick={() => copyToClipboard(displayContent.license_key)}
                                          className={`px-3 py-1 text-xs font-medium rounded-lg ${isDark ? 'bg-blue-500/20 text-blue-400 hover:bg-blue-500/30' : 'bg-blue-100 text-blue-700 hover:bg-blue-200'}`}
                                        >
                                          📋 Copy
                                        </button>
                                      </div>
                                      <div className={`text-sm font-mono break-all p-3 rounded-lg ${isDark ? 'bg-zinc-900 text-zinc-300' : 'bg-white text-slate-700 border border-slate-200'}`}>
                                        {displayContent.license_key}
                                      </div>
                                    </div>
                                  )}
                                  
                                  {/* Other Type */}
                                  {credentialType === 'other' && (
                                    <div>
                                      <div className="flex items-center justify-between mb-2">
                                        <span className={`text-sm font-semibold ${isDark ? 'text-purple-400' : 'text-purple-600'}`}>
                                          📄 Credential
                                        </span>
                                        <button
                                          onClick={() => copyToClipboard(displayContent.data)}
                                          className={`px-3 py-1 text-xs font-medium rounded-lg ${isDark ? 'bg-purple-500/20 text-purple-400 hover:bg-purple-500/30' : 'bg-purple-100 text-purple-700 hover:bg-purple-200'}`}
                                        >
                                          📋 Copy
                                        </button>
                                      </div>
                                      <div className={`text-sm font-mono break-all p-3 rounded-lg ${isDark ? 'bg-zinc-900 text-zinc-300' : 'bg-white text-slate-700 border border-slate-200'}`}>
                                        {displayContent.data}
                                      </div>
                                    </div>
                                  )}
                                  
                                  {/* Description (common for all types) */}
                                  {displayContent.description && (
                                    <div className={`flex items-start gap-2 pt-2 border-t ${isDark ? 'border-zinc-700' : 'border-slate-200'}`}>
                                      <span className={`text-xs font-medium w-16 flex-shrink-0 ${isDark ? 'text-zinc-500' : 'text-slate-500'}`}>
                                        Note:
                                      </span>
                                      <span className={`text-sm ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                                        {displayContent.description}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        {purchase.warranty_days > 0 && (
                          <div className={`mt-3 flex items-center gap-2 text-sm ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                            <Shield className="h-4 w-4" />
                            <span>{purchase.warranty_days} days warranty</span>
                          </div>
                        )}
                        
                        {/* Report Problem Button */}
                        {purchase.status !== 'reported' && purchase.status !== 'refunded' && (
                          <button
                            onClick={() => setReportModal(purchase)}
                            className={`mt-3 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                              isDark 
                                ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20' 
                                : 'bg-red-50 text-red-600 hover:bg-red-100'
                            }`}
                            data-testid={`report-problem-${purchase.id}`}
                          >
                            <Flag className="h-4 w-4" />
                            Report a Problem
                          </button>
                        )}
                        
                        {purchase.status === 'reported' && (
                          <div className={`mt-3 flex items-center gap-2 text-sm ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>
                            <AlertTriangle className="h-4 w-4" />
                            <span>Problem reported - Seller notified</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Manual Delivery Status for Seller Purchases */}
                    {purchase.source === 'seller' && purchase.delivery_type === 'manual' && purchase.status === 'pending' && (
                      <div className={`mt-4 pt-3 border-t ${isDark ? 'border-zinc-800' : 'border-slate-100'}`}>
                        <div className={`flex items-start gap-2 p-3 rounded-lg ${
                          isDark ? 'bg-amber-500/10' : 'bg-amber-50'
                        }`}>
                          <Clock className={`h-4 w-4 mt-0.5 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
                          <div>
                            <p className={`text-sm font-medium ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>
                              Awaiting Delivery
                            </p>
                            <p className={`text-xs ${isDark ? 'text-amber-400/70' : 'text-amber-600'}`}>
                              The seller will deliver your product manually. Please wait.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>

      {/* Report Problem Modal */}
      <AnimatePresence>
        {reportModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
            onClick={() => setReportModal(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className={`w-full max-w-md rounded-2xl p-6 ${isDark ? 'bg-zinc-900' : 'bg-white'}`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 mb-4">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${isDark ? 'bg-red-500/20' : 'bg-red-100'}`}>
                  <Flag className={`w-5 h-5 ${isDark ? 'text-red-400' : 'text-red-600'}`} />
                </div>
                <div>
                  <h3 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Report a Problem
                  </h3>
                  <p className={`text-sm ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                    {reportModal.product_name}
                  </p>
                </div>
              </div>

              {/* Reason Selection */}
              <div className="mb-4">
                <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
                  What&apos;s the problem?
                </label>
                <div className="space-y-2">
                  {[
                    { value: 'invalid_credentials', label: 'Invalid credentials / Not working' },
                    { value: 'already_used', label: 'Account already used by someone' },
                    { value: 'wrong_product', label: 'Wrong product delivered' },
                    { value: 'not_delivered', label: 'Product not delivered' },
                    { value: 'other', label: 'Other issue' }
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setReportReason(option.value)}
                      className={`w-full text-left px-4 py-3 rounded-xl border transition-colors ${
                        reportReason === option.value
                          ? isDark
                            ? 'border-red-500 bg-red-500/10 text-red-400'
                            : 'border-red-500 bg-red-50 text-red-700'
                          : isDark
                            ? 'border-zinc-700 text-zinc-300 hover:border-zinc-600'
                            : 'border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* WhatsApp Number */}
              <div className="mb-4">
                <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
                  Your WhatsApp Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  value={reportWhatsApp}
                  onChange={(e) => setReportWhatsApp(e.target.value)}
                  placeholder="+880 1XXXXXXXXX"
                  className={`w-full px-4 py-3 rounded-xl border ${
                    isDark 
                      ? 'bg-zinc-800 border-zinc-700 text-white placeholder-zinc-500' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                  } focus:outline-none focus:border-red-500`}
                  data-testid="report-whatsapp-input"
                />
                <p className={`text-xs mt-1 ${isDark ? 'text-zinc-500' : 'text-slate-400'}`}>
                  Required for seller/admin to contact you about this issue
                </p>
              </div>

              {/* Description */}
              <div className="mb-4">
                <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
                  Describe the problem
                </label>
                <textarea
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                  placeholder="Please provide details about the issue..."
                  rows={3}
                  className={`w-full px-4 py-3 rounded-xl border resize-none ${
                    isDark 
                      ? 'bg-zinc-800 border-zinc-700 text-white placeholder-zinc-500' 
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                  } focus:outline-none focus:border-red-500`}
                />
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setReportModal(null);
                    setReportReason('');
                    setReportDescription('');
                    setReportWhatsApp('');
                  }}
                  className={`flex-1 py-3 rounded-xl font-medium transition-colors ${
                    isDark 
                      ? 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700' 
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmitReport}
                  disabled={submittingReport || !reportReason || !reportDescription.trim() || !reportWhatsApp.trim()}
                  className={`flex-1 py-3 rounded-xl font-medium transition-colors flex items-center justify-center gap-2 ${
                    isDark 
                      ? 'bg-red-500 text-white hover:bg-red-600 disabled:bg-red-500/50' 
                      : 'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300'
                  }`}
                >
                  {submittingReport ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    'Submit Report'
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default PurchasesPage;

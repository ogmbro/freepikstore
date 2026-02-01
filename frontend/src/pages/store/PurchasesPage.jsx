import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { 
  ChevronLeft, ShoppingBag, Package, Calendar, 
  Download, Eye, Star, CheckCircle, Clock, XCircle
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const PurchasesPage = () => {
  const { theme } = useTheme();
  const { user, isLoggedIn } = useAuth();
  const navigate = useNavigate();
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPurchase, setSelectedPurchase] = useState(null);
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
      
      // If user logged in via Telegram, fetch bot purchases
      if (user.telegram_id) {
        try {
          const botResponse = await axios.get(`${API_URL}/api/store/user/${user.telegram_id}/bot-purchases`);
          if (botResponse.data.purchases) {
            allPurchases = [...allPurchases, ...botResponse.data.purchases];
          }
        } catch (e) {
          console.log('No bot purchases found');
        }
      }
      
      // Also fetch store purchases using user ID
      const userId = user.id || user.telegram_id;
      if (userId) {
        try {
          const storeResponse = await axios.get(`${API_URL}/api/store/user/${userId}/purchases`);
          if (storeResponse.data.purchases) {
            allPurchases = [...allPurchases, ...storeResponse.data.purchases];
          }
        } catch (e) {
          console.log('No store purchases found');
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
            >
              <ShoppingBag className="h-5 w-5" />
              Start Shopping
            </Link>
          </motion.div>
        ) : (
          <div className="space-y-4">
            {purchases.map((purchase, index) => {
              const StatusIcon = getStatusIcon(purchase.status);
              return (
                <motion.div
                  key={purchase.id || index}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className={`rounded-2xl overflow-hidden ${
                    isDark ? 'bg-zinc-900' : 'bg-white border border-slate-200'
                  }`}
                >
                  <div className="p-4 sm:p-5">
                    <div className="flex items-start gap-4">
                      {/* Product Icon */}
                      <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl flex items-center justify-center flex-shrink-0 ${
                        isDark ? 'bg-violet-500/10' : 'bg-violet-100'
                      }`}>
                        <Package className={`h-7 w-7 sm:h-8 sm:w-8 ${isDark ? 'text-violet-400' : 'text-violet-600'}`} />
                      </div>

                      {/* Details */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className={`font-semibold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              {purchase.product_name || purchase.plan || 'Product'}
                            </h3>
                            {purchase.email && (
                              <p className={`text-sm truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                                {purchase.email}
                              </p>
                            )}
                          </div>
                          <span className={`text-lg font-bold flex-shrink-0 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            ৳{purchase.price || purchase.amount || 0}
                          </span>
                        </div>

                        {/* Meta info */}
                        <div className="flex flex-wrap items-center gap-3 mt-3">
                          {purchase.credits && (
                            <span className={`inline-flex items-center gap-1 text-sm ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>
                              <Star className="h-4 w-4" />
                              {formatCredits(purchase.credits)} credits
                            </span>
                          )}
                          <span className={`inline-flex items-center gap-1.5 text-sm ${isDark ? 'text-zinc-500' : 'text-slate-400'}`}>
                            <Calendar className="h-4 w-4" />
                            {formatDate(purchase.purchased_at || purchase.date || purchase.created_at)}
                          </span>
                        </div>

                        {/* Status */}
                        {purchase.status && (
                          <div className="mt-3">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-sm font-medium ${getStatusColor(purchase.status)}`}>
                              <StatusIcon className="h-4 w-4" />
                              {purchase.status}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    {(purchase.delivery_content || purchase.account_email) && (
                      <div className={`mt-4 pt-4 border-t flex gap-2 ${isDark ? 'border-zinc-800' : 'border-slate-100'}`}>
                        <button
                          onClick={() => setSelectedPurchase(selectedPurchase?.id === purchase.id ? null : purchase)}
                          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                            isDark 
                              ? 'bg-violet-500/10 text-violet-400 hover:bg-violet-500/20' 
                              : 'bg-violet-50 text-violet-600 hover:bg-violet-100'
                          }`}
                        >
                          <Eye className="h-4 w-4" />
                          {selectedPurchase?.id === purchase.id ? 'Hide Details' : 'View Details'}
                        </button>
                      </div>
                    )}

                    {/* Expanded Details */}
                    {selectedPurchase?.id === purchase.id && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className={`mt-4 p-4 rounded-xl ${isDark ? 'bg-zinc-800/50' : 'bg-slate-50'}`}
                      >
                        <h4 className={`text-sm font-medium mb-2 ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
                          Account Details:
                        </h4>
                        <div className={`text-sm space-y-1 ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                          {purchase.account_email && <p>Email: {purchase.account_email}</p>}
                          {purchase.delivery_content && (
                            <p className="whitespace-pre-wrap break-all">{purchase.delivery_content}</p>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

export default PurchasesPage;

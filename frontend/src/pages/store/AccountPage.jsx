import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { 
  User, Wallet, ShoppingBag, History, LogOut, 
  Plus, Copy, CheckCircle, Clock, Package, 
  ChevronRight, Loader2, AlertCircle, Download,
  Send, Crown, Star, BadgeCheck
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const tabs = [
  { id: 'overview', name: 'Overview', icon: User },
  { id: 'purchases', name: 'My Purchases', icon: ShoppingBag },
  { id: 'wallet', name: 'Wallet', icon: Wallet },
  { id: 'history', name: 'History', icon: History },
];

const AccountPage = () => {
  const { theme } = useTheme();
  const { user, isLoggedIn, logout, updateBalance } = useAuth();
  const navigate = useNavigate();
  
  const [activeTab, setActiveTab] = useState('overview');
  const [purchases, setPurchases] = useState([]);
  const [botPurchases, setBotPurchases] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositMethod, setDepositMethod] = useState('bkash');

  useEffect(() => {
    if (!isLoggedIn) {
      navigate('/store/login');
      return;
    }
    
    if (activeTab === 'purchases') {
      fetchPurchases();
    } else if (activeTab === 'history') {
      fetchTransactions();
    }
  }, [isLoggedIn, activeTab, navigate]);

  const fetchPurchases = async () => {
    setLoading(true);
    try {
      // Fetch store purchases
      const response = await axios.get(`${API_URL}/api/store/user/${user.id}/purchases`);
      setPurchases(response.data.purchases || []);
      
      // If telegram user, also fetch bot purchases
      if (user.telegram_id) {
        const botResponse = await axios.get(`${API_URL}/api/store/user/${user.telegram_id}/bot-purchases`);
        setBotPurchases(botResponse.data.purchases || []);
      }
    } catch (error) {
      console.error('Error fetching purchases:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchTransactions = async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${API_URL}/api/store/user/${user.id}/transactions`);
      setTransactions(response.data.transactions || []);
    } catch (error) {
      console.error('Error fetching transactions:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    toast.success('Logged out successfully');
    navigate('/store');
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard!');
  };

  const handleDeposit = async () => {
    if (!depositAmount || parseFloat(depositAmount) < 10) {
      toast.error('Minimum deposit is ৳10');
      return;
    }

    try {
      // This would integrate with the payment gateway
      toast.info('Deposit feature coming soon!');
    } catch (error) {
      toast.error('Deposit failed');
    }
  };

  // Get auth provider icon
  const getAuthProviderIcon = () => {
    if (user?.auth_provider === 'telegram') {
      return <Send className={`h-5 w-5 ${theme === 'light' ? 'text-[#0088cc]' : 'text-[#0088cc]'}`} />;
    }
    if (user?.auth_provider === 'google') {
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
        </svg>
      );
    }
    return <User className={`h-5 w-5 ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`} />;
  };

  if (!isLoggedIn) {
    return null;
  }

  return (
    <div className={`min-h-screen py-8 ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-950'}`}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className={`text-2xl sm:text-3xl font-bold mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            My Account
          </h1>
          <p className={theme === 'light' ? 'text-gray-600' : 'text-gray-400'}>
            Manage your account and view your purchases
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-4 gap-8">
          {/* Sidebar */}
          <div className="lg:col-span-1">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className={`p-6 rounded-2xl ${theme === 'light' ? 'bg-white shadow-sm' : 'bg-gray-900'}`}
            >
              {/* User Info */}
              <div className="text-center mb-6 pb-6 border-b border-gray-200 dark:border-gray-700">
                <div className={`w-20 h-20 mx-auto mb-4 rounded-full flex items-center justify-center overflow-hidden ${
                  user?.picture 
                    ? '' 
                    : user?.auth_provider === 'telegram' 
                      ? 'bg-[#0088cc]/20' 
                      : theme === 'light' ? 'bg-blue-100' : 'bg-blue-500/20'
                }`}>
                  {user?.picture ? (
                    <img src={user.picture} alt={user.name} className="w-full h-full object-cover" />
                  ) : user?.auth_provider === 'telegram' ? (
                    <Send className="h-10 w-10 text-[#0088cc]" />
                  ) : (
                    <User className={`h-10 w-10 ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`} />
                  )}
                </div>
                <h2 className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  {user?.name || 'User'}
                </h2>
                
                {/* Show email or telegram username */}
                {user?.email && (
                  <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                    {user.email}
                  </p>
                )}
                {user?.telegram_username && (
                  <p className={`text-sm text-[#0088cc]`}>
                    @{user.telegram_username}
                  </p>
                )}
                {user?.telegram_id && !user?.telegram_username && (
                  <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                    ID: {user.telegram_id}
                  </p>
                )}

                {/* Auth Provider Badge */}
                <div className={`mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs ${
                  user?.auth_provider === 'telegram' 
                    ? 'bg-[#0088cc]/10 text-[#0088cc]' 
                    : user?.auth_provider === 'google'
                      ? 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400'
                      : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                }`}>
                  {getAuthProviderIcon()}
                  <span className="capitalize">{user?.auth_provider || 'Email'}</span>
                </div>

                {/* Membership badges for Telegram users */}
                {user?.auth_provider === 'telegram' && (
                  <div className="flex flex-wrap justify-center gap-2 mt-3">
                    {user?.is_premium && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400">
                        <Crown className="h-3 w-3" />
                        Premium
                      </span>
                    )}
                    {user?.is_reseller && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-400">
                        <Star className="h-3 w-3" />
                        Reseller
                      </span>
                    )}
                    {user?.membership_type && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400">
                        <BadgeCheck className="h-3 w-3" />
                        {user.membership_type}
                      </span>
                    )}
                  </div>
                )}

                <div className={`mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-full ${theme === 'light' ? 'bg-green-100 text-green-700' : 'bg-green-500/20 text-green-400'}`}>
                  <Wallet className="h-4 w-4" />
                  <span className="font-medium">৳{(user?.balance || 0).toFixed(0)}</span>
                </div>
              </div>

              {/* Navigation */}
              <nav className="space-y-1">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${
                      activeTab === tab.id
                        ? 'bg-blue-600 text-white'
                        : theme === 'light'
                          ? 'text-gray-700 hover:bg-gray-100'
                          : 'text-gray-300 hover:bg-gray-800'
                    }`}
                  >
                    <tab.icon className="h-5 w-5" />
                    <span className="font-medium">{tab.name}</span>
                  </button>
                ))}
                
                <button
                  onClick={handleLogout}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${theme === 'light' ? 'text-red-600 hover:bg-red-50' : 'text-red-400 hover:bg-red-500/10'}`}
                >
                  <LogOut className="h-5 w-5" />
                  <span className="font-medium">Logout</span>
                </button>
              </nav>
            </motion.div>
          </div>

          {/* Main Content */}
          <div className="lg:col-span-3">
            <AnimatePresence mode="wait">
              {/* Overview Tab */}
              {activeTab === 'overview' && (
                <motion.div
                  key="overview"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="space-y-6"
                >
                  {/* Quick Stats */}
                  <div className="grid sm:grid-cols-3 gap-4">
                    <div className={`p-6 rounded-2xl ${theme === 'light' ? 'bg-white shadow-sm' : 'bg-gray-900'}`}>
                      <div className={`w-12 h-12 mb-4 rounded-xl flex items-center justify-center ${theme === 'light' ? 'bg-blue-100' : 'bg-blue-500/20'}`}>
                        <Wallet className={`h-6 w-6 ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`} />
                      </div>
                      <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>Balance</p>
                      <p className={`text-2xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                        ৳{(user?.balance || 0).toFixed(0)}
                      </p>
                    </div>
                    
                    <div className={`p-6 rounded-2xl ${theme === 'light' ? 'bg-white shadow-sm' : 'bg-gray-900'}`}>
                      <div className={`w-12 h-12 mb-4 rounded-xl flex items-center justify-center ${theme === 'light' ? 'bg-green-100' : 'bg-green-500/20'}`}>
                        <ShoppingBag className={`h-6 w-6 ${theme === 'light' ? 'text-green-600' : 'text-green-400'}`} />
                      </div>
                      <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>Purchases</p>
                      <p className={`text-2xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                        {user?.purchases_count || 0}
                      </p>
                    </div>
                    
                    <div className={`p-6 rounded-2xl ${theme === 'light' ? 'bg-white shadow-sm' : 'bg-gray-900'}`}>
                      <div className={`w-12 h-12 mb-4 rounded-xl flex items-center justify-center ${theme === 'light' ? 'bg-purple-100' : 'bg-purple-500/20'}`}>
                        <Clock className={`h-6 w-6 ${theme === 'light' ? 'text-purple-600' : 'text-purple-400'}`} />
                      </div>
                      <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>Member Since</p>
                      <p className={`text-lg font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                        {user?.created_at ? new Date(user.created_at).toLocaleDateString() : 'N/A'}
                      </p>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className={`p-6 rounded-2xl ${theme === 'light' ? 'bg-white shadow-sm' : 'bg-gray-900'}`}>
                    <h3 className={`text-lg font-semibold mb-4 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                      Quick Actions
                    </h3>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <button
                        onClick={() => setActiveTab('wallet')}
                        className={`flex items-center gap-4 p-4 rounded-xl transition-colors ${theme === 'light' ? 'bg-gray-50 hover:bg-gray-100' : 'bg-gray-800 hover:bg-gray-700'}`}
                      >
                        <div className="p-3 rounded-lg bg-green-500 text-white">
                          <Plus className="h-5 w-5" />
                        </div>
                        <div className="text-left">
                          <p className={`font-medium ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>Add Funds</p>
                          <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>Top up your wallet</p>
                        </div>
                        <ChevronRight className={`ml-auto h-5 w-5 ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`} />
                      </button>
                      
                      <Link
                        to="/store/shop"
                        className={`flex items-center gap-4 p-4 rounded-xl transition-colors ${theme === 'light' ? 'bg-gray-50 hover:bg-gray-100' : 'bg-gray-800 hover:bg-gray-700'}`}
                      >
                        <div className="p-3 rounded-lg bg-blue-500 text-white">
                          <ShoppingBag className="h-5 w-5" />
                        </div>
                        <div className="text-left">
                          <p className={`font-medium ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>Browse Shop</p>
                          <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>Find new products</p>
                        </div>
                        <ChevronRight className={`ml-auto h-5 w-5 ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`} />
                      </Link>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Purchases Tab */}
              {activeTab === 'purchases' && (
                <motion.div
                  key="purchases"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className={`p-6 rounded-2xl ${theme === 'light' ? 'bg-white shadow-sm' : 'bg-gray-900'}`}
                >
                  <h3 className={`text-lg font-semibold mb-6 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                    My Purchases
                  </h3>

                  {loading ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader2 className={`h-8 w-8 animate-spin ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`} />
                    </div>
                  ) : purchases.length > 0 ? (
                    <div className="space-y-4">
                      {purchases.map((purchase) => (
                        <div
                          key={purchase.id}
                          className={`p-4 rounded-xl ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-800'}`}
                        >
                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <h4 className={`font-medium ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                                {purchase.product_name || 'Product'}
                              </h4>
                              <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                                {new Date(purchase.purchased_at).toLocaleDateString()}
                              </p>
                            </div>
                            <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                              purchase.status === 'delivered' 
                                ? 'bg-green-100 text-green-700' 
                                : 'bg-yellow-100 text-yellow-700'
                            }`}>
                              {purchase.status || 'Delivered'}
                            </span>
                          </div>
                          
                          {purchase.credentials && (
                            <div className={`p-3 rounded-lg ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}>
                              <p className={`text-sm font-mono ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                                {purchase.credentials}
                              </p>
                              <button
                                onClick={() => copyToClipboard(purchase.credentials)}
                                className={`mt-2 flex items-center gap-1 text-xs ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`}
                              >
                                <Copy className="h-3 w-3" />
                                Copy
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-12">
                      <Package className={`h-16 w-16 mx-auto mb-4 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
                      <p className={`mb-4 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                        No purchases yet
                      </p>
                      <Link
                        to="/store/shop"
                        className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors"
                      >
                        Start Shopping
                      </Link>
                    </div>
                  )}
                </motion.div>
              )}

              {/* Wallet Tab */}
              {activeTab === 'wallet' && (
                <motion.div
                  key="wallet"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="space-y-6"
                >
                  {/* Balance Card */}
                  <div className={`p-6 rounded-2xl bg-gradient-to-br from-blue-600 to-purple-600 text-white`}>
                    <p className="text-blue-100 mb-1">Current Balance</p>
                    <p className="text-4xl font-bold mb-4">৳{(user?.balance || 0).toFixed(0)}</p>
                    <p className="text-sm text-blue-100">Available for purchases</p>
                  </div>

                  {/* Add Funds */}
                  <div className={`p-6 rounded-2xl ${theme === 'light' ? 'bg-white shadow-sm' : 'bg-gray-900'}`}>
                    <h3 className={`text-lg font-semibold mb-4 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                      Add Funds
                    </h3>
                    
                    <div className="space-y-4">
                      <div>
                        <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                          Amount (৳)
                        </label>
                        <input
                          type="number"
                          value={depositAmount}
                          onChange={(e) => setDepositAmount(e.target.value)}
                          placeholder="Enter amount"
                          min="10"
                          className={`w-full px-4 py-3 rounded-xl ${
                            theme === 'light'
                              ? 'bg-gray-50 border border-gray-200 focus:border-blue-500 text-gray-900'
                              : 'bg-gray-800 border border-gray-700 focus:border-blue-500 text-white'
                          } outline-none`}
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {[100, 200, 500, 1000].map((amount) => (
                          <button
                            key={amount}
                            onClick={() => setDepositAmount(amount.toString())}
                            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                              depositAmount === amount.toString()
                                ? 'bg-blue-600 text-white'
                                : theme === 'light'
                                  ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                  : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                            }`}
                          >
                            ৳{amount}
                          </button>
                        ))}
                      </div>

                      <button
                        onClick={handleDeposit}
                        disabled={!depositAmount || parseFloat(depositAmount) < 10}
                        className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white rounded-xl font-semibold transition-colors"
                      >
                        Add ৳{depositAmount || '0'}
                      </button>

                      <p className={`text-xs text-center ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                        Minimum deposit: ৳10
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* History Tab */}
              {activeTab === 'history' && (
                <motion.div
                  key="history"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className={`p-6 rounded-2xl ${theme === 'light' ? 'bg-white shadow-sm' : 'bg-gray-900'}`}
                >
                  <h3 className={`text-lg font-semibold mb-6 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                    Transaction History
                  </h3>

                  {loading ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader2 className={`h-8 w-8 animate-spin ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`} />
                    </div>
                  ) : transactions.length > 0 ? (
                    <div className="space-y-3">
                      {transactions.map((tx) => (
                        <div
                          key={tx.id}
                          className={`flex items-center justify-between p-4 rounded-xl ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-800'}`}
                        >
                          <div className="flex items-center gap-3">
                            <div className={`p-2 rounded-lg ${
                              tx.type === 'deposit' 
                                ? 'bg-green-100 text-green-600' 
                                : 'bg-red-100 text-red-600'
                            }`}>
                              {tx.type === 'deposit' ? <Plus className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />}
                            </div>
                            <div>
                              <p className={`font-medium ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                                {tx.description || tx.type}
                              </p>
                              <p className={`text-xs ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                                {new Date(tx.created_at).toLocaleString()}
                              </p>
                            </div>
                          </div>
                          <span className={`font-semibold ${tx.type === 'deposit' ? 'text-green-500' : 'text-red-500'}`}>
                            {tx.type === 'deposit' ? '+' : '-'}৳{tx.amount?.toFixed(0)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-12">
                      <History className={`h-16 w-16 mx-auto mb-4 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
                      <p className={theme === 'light' ? 'text-gray-600' : 'text-gray-400'}>
                        No transactions yet
                      </p>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AccountPage;

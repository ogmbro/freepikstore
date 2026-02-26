import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { 
  ChevronLeft, Wallet, Plus, ArrowUpRight, ArrowDownLeft,
  CreditCard, History, RefreshCw
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const WalletPage = () => {
  const { theme } = useTheme();
  const { user, isLoggedIn, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [transactions, setTransactions] = useState([]);

  useEffect(() => {
    if (!isLoggedIn) {
      navigate('/store/login');
      return;
    }
    fetchTransactions();
  }, [isLoggedIn, navigate]);

  const fetchTransactions = async () => {
    try {
      const token = localStorage.getItem('store_token');
      const response = await axios.get(`${API_URL}/api/store/user/transactions`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setTransactions(response.data.transactions || []);
    } catch (error) {
      console.error('Failed to fetch transactions:', error);
    }
  };

  const handleRefresh = async () => {
    setLoading(true);
    try {
      await refreshUser();
      await fetchTransactions();
      toast.success('Balance refreshed');
    } catch (error) {
      toast.error('Failed to refresh');
    } finally {
      setLoading(false);
    }
  };

  if (!isLoggedIn) {
    return null;
  }

  return (
    <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
      <div className="max-w-lg mx-auto">
        {/* Header */}
        <div className={`sticky top-0 z-10 px-4 py-4 flex items-center justify-between ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
          <button 
            onClick={() => navigate('/store/account')}
            className={`p-2 -ml-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            Wallet
          </h1>
          <button 
            onClick={handleRefresh}
            disabled={loading}
            className={`p-2 -mr-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}
          >
            <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Balance Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-4 mb-4"
        >
          <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-3xl p-6 text-white shadow-lg">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
                <Wallet className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm text-white/80">Current Balance</p>
                <h2 className="text-3xl font-bold">৳{(user?.balance || 0).toFixed(2)}</h2>
              </div>
            </div>
            
            <div className="flex gap-3 mt-4">
              <button 
                onClick={() => toast.info('Deposit feature coming soon')}
                className="flex-1 py-3 bg-white/20 hover:bg-white/30 rounded-xl flex items-center justify-center gap-2 transition-colors"
              >
                <Plus className="h-5 w-5" />
                <span className="font-medium">Add Money</span>
              </button>
              <button 
                onClick={() => navigate('/store/history')}
                className="flex-1 py-3 bg-white/20 hover:bg-white/30 rounded-xl flex items-center justify-center gap-2 transition-colors"
              >
                <History className="h-5 w-5" />
                <span className="font-medium">History</span>
              </button>
            </div>
          </div>
        </motion.div>

        {/* Recent Transactions */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className={`mx-4 rounded-3xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'} shadow-sm overflow-hidden`}
        >
          <div className="p-4 border-b border-gray-100 dark:border-gray-800">
            <h3 className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Recent Transactions
            </h3>
          </div>
          
          {transactions.length === 0 ? (
            <div className="p-8 text-center">
              <History className={`h-12 w-12 mx-auto mb-3 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
              <p className={`${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                No transactions yet
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-800">
              {transactions.slice(0, 5).map((tx, index) => (
                <div key={index} className="p-4 flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    tx.type === 'credit' 
                      ? 'bg-emerald-100 dark:bg-emerald-500/20' 
                      : 'bg-red-100 dark:bg-red-500/20'
                  }`}>
                    {tx.type === 'credit' ? (
                      <ArrowDownLeft className={`h-5 w-5 text-emerald-600 dark:text-emerald-400`} />
                    ) : (
                      <ArrowUpRight className={`h-5 w-5 text-red-600 dark:text-red-400`} />
                    )}
                  </div>
                  <div className="flex-1">
                    <p className={`font-medium ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                      {tx.description || (tx.type === 'credit' ? 'Deposit' : 'Purchase')}
                    </p>
                    <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                      {new Date(tx.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <span className={`font-semibold ${
                    tx.type === 'credit' ? 'text-emerald-600' : 'text-red-600'
                  }`}>
                    {tx.type === 'credit' ? '+' : '-'}৳{tx.amount?.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}
          
          {transactions.length > 5 && (
            <button 
              onClick={() => navigate('/store/history')}
              className={`w-full p-4 text-center text-emerald-500 font-medium hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors`}
            >
              View All Transactions
            </button>
          )}
        </motion.div>

        {/* Info */}
        <p className={`text-center text-sm py-6 px-4 ${theme === 'light' ? 'text-gray-400' : 'text-gray-600'}`}>
          Add money to your wallet to make purchases faster
        </p>
      </div>
    </div>
  );
};

export default WalletPage;

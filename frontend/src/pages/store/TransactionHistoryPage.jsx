import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { 
  ChevronLeft, ArrowUpRight, ArrowDownLeft, Filter,
  Calendar, Search, RefreshCw
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const TransactionHistoryPage = () => {
  const { theme } = useTheme();
  const { isLoggedIn } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [filter, setFilter] = useState('all'); // all, credit, debit

  useEffect(() => {
    if (!isLoggedIn) {
      navigate('/store/login');
      return;
    }
    fetchTransactions();
  }, [isLoggedIn, navigate]);

  const fetchTransactions = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('store_token');
      const response = await axios.get(`${API_URL}/api/store/user/transactions`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setTransactions(response.data.transactions || []);
    } catch (error) {
      console.error('Failed to fetch transactions:', error);
      toast.error('Failed to load transactions');
    } finally {
      setLoading(false);
    }
  };

  const filteredTransactions = transactions.filter(tx => {
    if (filter === 'all') return true;
    return tx.type === filter;
  });

  const groupByDate = (txs) => {
    const groups = {};
    txs.forEach(tx => {
      const date = new Date(tx.created_at).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
      if (!groups[date]) groups[date] = [];
      groups[date].push(tx);
    });
    return groups;
  };

  const groupedTransactions = groupByDate(filteredTransactions);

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
            Transaction History
          </h1>
          <button 
            onClick={fetchTransactions}
            disabled={loading}
            className={`p-2 -mr-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}
          >
            <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="px-4 mb-4">
          <div className={`flex rounded-xl overflow-hidden ${theme === 'light' ? 'bg-white' : 'bg-gray-900'} p-1`}>
            {[
              { key: 'all', label: 'All' },
              { key: 'credit', label: 'Deposits' },
              { key: 'debit', label: 'Purchases' }
            ].map(tab => (
              <button
                key={tab.key}
                onClick={() => setFilter(tab.key)}
                className={`flex-1 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                  filter === tab.key
                    ? 'bg-emerald-500 text-white'
                    : theme === 'light' ? 'text-gray-600' : 'text-gray-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Transactions List */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="px-4"
        >
          {loading ? (
            <div className={`rounded-3xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'} p-8 text-center`}>
              <RefreshCw className={`h-8 w-8 mx-auto mb-3 animate-spin ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`} />
              <p className={`${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                Loading transactions...
              </p>
            </div>
          ) : filteredTransactions.length === 0 ? (
            <div className={`rounded-3xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'} p-8 text-center`}>
              <Calendar className={`h-12 w-12 mx-auto mb-3 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
              <p className={`${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                No transactions found
              </p>
            </div>
          ) : (
            Object.entries(groupedTransactions).map(([date, txs]) => (
              <div key={date} className="mb-4">
                <h3 className={`text-sm font-medium mb-2 px-2 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  {date}
                </h3>
                <div className={`rounded-2xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'} overflow-hidden divide-y divide-gray-100 dark:divide-gray-800`}>
                  {txs.map((tx, index) => (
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
                      <div className="flex-1 min-w-0">
                        <p className={`font-medium truncate ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                          {tx.description || (tx.type === 'credit' ? 'Deposit' : 'Purchase')}
                        </p>
                        <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                          {new Date(tx.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                      <span className={`font-semibold whitespace-nowrap ${
                        tx.type === 'credit' ? 'text-emerald-600' : 'text-red-600'
                      }`}>
                        {tx.type === 'credit' ? '+' : '-'}৳{tx.amount?.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </motion.div>

        {/* Footer */}
        <p className={`text-center text-sm py-6 ${theme === 'light' ? 'text-gray-400' : 'text-gray-600'}`}>
          {filteredTransactions.length} transaction{filteredTransactions.length !== 1 ? 's' : ''}
        </p>
      </div>
    </div>
  );
};

export default TransactionHistoryPage;

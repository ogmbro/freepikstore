import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { 
  User, Wallet, ShoppingBag, History, LogOut, 
  Plus, Copy, Clock, Package, 
  ChevronRight, Loader2, Download,
  Send, Crown, Star, BadgeCheck, CreditCard,
  TrendingUp, Zap, ExternalLink
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const tabs = [
  { id: 'overview', name: 'Overview', icon: TrendingUp },
  { id: 'purchases', name: 'Purchases', icon: ShoppingBag },
  { id: 'wallet', name: 'Wallet', icon: Wallet },
  { id: 'history', name: 'History', icon: History },
];

const AccountPageDemo = () => {
  const { theme } = useTheme();
  const { user, isLoggedIn, logout } = useAuth();
  const navigate = useNavigate();
  
  const [activeTab, setActiveTab] = useState('overview');
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(false);

  // Demo data for display
  const demoUser = user || {
    name: 'OGM010',
    telegram_username: 'OGM010',
    telegram_id: '1517013110',
    balance: 535424.29,
    purchases_count: 69,
    auth_provider: 'telegram',
    is_reseller: true
  };

  const handleLogout = () => {
    logout();
    toast.success('Logged out successfully');
    navigate('/store');
  };

  const formatBalance = (bal) => {
    if (bal >= 1000000) return `${(bal/1000000).toFixed(2)}M`;
    if (bal >= 1000) return `${(bal/1000).toFixed(1)}K`;
    return bal.toFixed(0);
  };

  return (
    <div className="min-h-screen bg-[#050505]">
      {/* Ambient glow effect */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-violet-600/10 rounded-full blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-emerald-600/5 rounded-full blur-[120px]" />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="text-3xl font-mono font-bold text-white tracking-tight">
            Dashboard
          </h1>
          <p className="text-zinc-500 mt-1">
            Manage your account and view activity
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Sidebar */}
          <div className="lg:col-span-3">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-[#0A0A0A]/80 backdrop-blur-xl border border-white/5 rounded-2xl p-6 sticky top-24"
            >
              {/* User Profile Card */}
              <div className="text-center pb-6 border-b border-white/5">
                <div className="relative inline-block">
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-violet-600 to-violet-800 flex items-center justify-center shadow-lg shadow-violet-500/20">
                    {demoUser.auth_provider === 'telegram' ? (
                      <Send className="h-8 w-8 text-white" />
                    ) : (
                      <User className="h-8 w-8 text-white" />
                    )}
                  </div>
                  {demoUser.is_reseller && (
                    <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-emerald-500 rounded-lg flex items-center justify-center border-2 border-[#0A0A0A]">
                      <Star className="h-3 w-3 text-white" />
                    </div>
                  )}
                </div>
                
                <h2 className="mt-4 font-mono font-bold text-white text-lg">
                  {demoUser.name}
                </h2>
                
                {demoUser.telegram_username && (
                  <p className="text-violet-400 text-sm font-mono">
                    @{demoUser.telegram_username}
                  </p>
                )}

                {/* Auth Badge */}
                <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10">
                  <Send className="h-3.5 w-3.5 text-[#0088cc]" />
                  <span className="text-xs text-zinc-400 font-mono uppercase tracking-wider">
                    Telegram
                  </span>
                </div>

                {/* Membership Badges */}
                <div className="flex flex-wrap justify-center gap-2 mt-3">
                  {demoUser.is_reseller && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-mono uppercase tracking-wider">
                      <Star className="h-3 w-3" />
                      Reseller
                    </span>
                  )}
                </div>
              </div>

              {/* Balance Card */}
              <div className="my-6 p-4 rounded-xl bg-gradient-to-br from-violet-600/20 to-violet-900/20 border border-violet-500/20">
                <p className="text-xs text-violet-300/70 font-mono uppercase tracking-wider mb-1">
                  Available Balance
                </p>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-mono font-bold text-white">
                    ৳{formatBalance(demoUser.balance)}
                  </span>
                </div>
                <button className="mt-3 w-full py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-mono transition-all flex items-center justify-center gap-2">
                  <Plus className="h-4 w-4" />
                  Add Funds
                </button>
              </div>

              {/* Navigation */}
              <nav className="space-y-1">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all font-mono text-sm ${
                      activeTab === tab.id
                        ? 'bg-violet-600 text-white shadow-lg shadow-violet-500/20'
                        : 'text-zinc-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <tab.icon className="h-4 w-4" />
                    {tab.name}
                  </button>
                ))}
                
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-all font-mono text-sm mt-4"
                >
                  <LogOut className="h-4 w-4" />
                  Logout
                </button>
              </nav>
            </motion.div>
          </div>

          {/* Main Content */}
          <div className="lg:col-span-9 space-y-6">
            {/* Stats Grid */}
            <div className="grid sm:grid-cols-3 gap-4">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="bg-[#0A0A0A]/80 backdrop-blur-xl border border-white/5 rounded-2xl p-6 hover:border-violet-500/30 transition-all"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-10 h-10 rounded-xl bg-violet-500/10 flex items-center justify-center">
                    <Wallet className="h-5 w-5 text-violet-400" />
                  </div>
                  <span className="text-emerald-400 text-xs font-mono flex items-center gap-1">
                    <TrendingUp className="h-3 w-3" /> +12%
                  </span>
                </div>
                <p className="text-zinc-500 text-xs font-mono uppercase tracking-wider mb-1">Total Balance</p>
                <p className="text-2xl font-mono font-bold text-white">৳{formatBalance(demoUser.balance)}</p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="bg-[#0A0A0A]/80 backdrop-blur-xl border border-white/5 rounded-2xl p-6 hover:border-emerald-500/30 transition-all"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                    <ShoppingBag className="h-5 w-5 text-emerald-400" />
                  </div>
                </div>
                <p className="text-zinc-500 text-xs font-mono uppercase tracking-wider mb-1">Total Purchases</p>
                <p className="text-2xl font-mono font-bold text-white">{demoUser.purchases_count}</p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="bg-[#0A0A0A]/80 backdrop-blur-xl border border-white/5 rounded-2xl p-6 hover:border-amber-500/30 transition-all"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
                    <Zap className="h-5 w-5 text-amber-400" />
                  </div>
                </div>
                <p className="text-zinc-500 text-xs font-mono uppercase tracking-wider mb-1">Member Status</p>
                <p className="text-2xl font-mono font-bold text-white">Reseller</p>
              </motion.div>
            </div>

            {/* Recent Activity */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="bg-[#0A0A0A]/80 backdrop-blur-xl border border-white/5 rounded-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-white/5 flex items-center justify-between">
                <h3 className="font-mono font-bold text-white">Recent Purchases</h3>
                <button className="text-violet-400 hover:text-violet-300 text-sm font-mono flex items-center gap-1">
                  View All <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              
              <div className="divide-y divide-white/5">
                {[
                  { name: 'Freepik Premium', type: 'AI Tools', price: 299, date: '2 hours ago', status: 'delivered' },
                  { name: 'Netflix Premium', type: 'Streaming', price: 199, date: '1 day ago', status: 'delivered' },
                  { name: 'NordVPN 1 Year', type: 'VPN', price: 499, date: '3 days ago', status: 'delivered' },
                ].map((item, i) => (
                  <div key={i} className="p-4 flex items-center gap-4 hover:bg-white/[0.02] transition-all">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-600/20 to-violet-900/20 border border-violet-500/20 flex items-center justify-center">
                      <Package className="h-5 w-5 text-violet-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-mono font-medium text-white truncate">{item.name}</p>
                      <p className="text-xs text-zinc-500">{item.type} • {item.date}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-bold text-white">৳{item.price}</p>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-mono">
                        {item.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>

            {/* Quick Actions */}
            <div className="grid sm:grid-cols-2 gap-4">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                className="bg-gradient-to-br from-violet-600/10 to-violet-900/10 border border-violet-500/20 rounded-2xl p-6 hover:border-violet-500/40 transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-violet-600 flex items-center justify-center shadow-lg shadow-violet-500/30 group-hover:scale-110 transition-transform">
                    <ShoppingBag className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <p className="font-mono font-bold text-white">Browse Shop</p>
                    <p className="text-sm text-zinc-400">Explore premium products</p>
                  </div>
                  <ExternalLink className="h-5 w-5 text-violet-400 ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                className="bg-gradient-to-br from-emerald-600/10 to-emerald-900/10 border border-emerald-500/20 rounded-2xl p-6 hover:border-emerald-500/40 transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/30 group-hover:scale-110 transition-transform">
                    <CreditCard className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <p className="font-mono font-bold text-white">Add Funds</p>
                    <p className="text-sm text-zinc-400">Top up your wallet</p>
                  </div>
                  <ExternalLink className="h-5 w-5 text-emerald-400 ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AccountPageDemo;

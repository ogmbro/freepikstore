import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { 
  ChevronLeft, Settings, Camera, ChevronRight,
  Heart, Download, Globe, MapPin, Monitor, 
  Smartphone, CreditCard, Trash2, Clock, LogOut,
  ShoppingBag, Wallet, History, Send, User, Star, Crown, Store
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const AccountPage = () => {
  const { theme } = useTheme();
  const { user, isLoggedIn, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoggedIn) {
      navigate('/store/login');
    }
  }, [isLoggedIn, navigate]);

  const handleLogout = () => {
    logout();
    toast.success('Logged out successfully');
    navigate('/store');
  };

  if (!isLoggedIn) {
    return null;
  }

  const menuItems = [
    {
      section: 'main',
      items: [
        { icon: ShoppingBag, label: 'My Purchases', link: '/store/purchases', count: user?.purchases_count },
        { icon: Wallet, label: 'Wallet', link: '/store/wallet', badge: `৳${(user?.balance || 0).toFixed(0)}` },
        { icon: History, label: 'Transaction History', link: '/store/history' },
        { icon: Store, label: user?.is_seller ? 'Seller Dashboard' : 'Become a Seller', link: user?.is_seller ? '/store/seller/dashboard' : '/store/become-seller', highlight: !user?.is_seller },
      ]
    },
    {
      section: 'preferences',
      items: [
        { icon: Globe, label: 'Language', value: 'English', action: () => toast.info('Language settings coming soon') },
        { icon: MapPin, label: 'Location', value: 'Bangladesh', action: () => toast.info('Location settings coming soon') },
        { icon: Monitor, label: 'Display', link: '/store/settings' },
      ]
    },
    {
      section: 'actions',
      items: [
        { icon: Trash2, label: 'Clear Cache', action: () => toast.success('Cache cleared') },
        { icon: Clock, label: 'Clear History', action: () => toast.success('History cleared') },
        { icon: LogOut, label: 'Log Out', action: handleLogout, danger: true },
      ]
    }
  ];

  // Get auth provider display
  const getAuthDisplay = () => {
    if (user?.auth_provider === 'telegram') {
      return user?.telegram_username ? `@${user.telegram_username}` : `ID: ${user?.telegram_id}`;
    }
    return user?.email || '';
  };

  return (
    <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
      <div className="max-w-lg mx-auto">
        {/* Header */}
        <div className={`sticky top-0 z-10 px-4 py-4 flex items-center justify-between ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
          <button 
            onClick={() => navigate('/store')}
            className={`p-2 -ml-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            My Profile
          </h1>
          <button className={`p-2 -mr-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
            <Settings className="h-5 w-5" />
          </button>
        </div>

        {/* Profile Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mx-4 rounded-3xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'} shadow-sm overflow-hidden`}
        >
          {/* Profile Section */}
          <div className="p-6">
            <div className="flex items-center gap-5">
              {/* Avatar */}
              <div className="relative">
                <div className={`w-24 h-24 rounded-full overflow-hidden ${
                  user?.picture 
                    ? '' 
                    : user?.auth_provider === 'telegram' 
                      ? 'bg-[#0088cc]' 
                      : 'bg-gradient-to-br from-gray-700 to-gray-900'
                } flex items-center justify-center`}>
                  {user?.picture ? (
                    <img src={user.picture} alt={user.name} className="w-full h-full object-cover" />
                  ) : user?.auth_provider === 'telegram' ? (
                    <Send className="h-10 w-10 text-white" />
                  ) : (
                    <User className="h-10 w-10 text-white" />
                  )}
                </div>
                <button className={`absolute bottom-0 right-0 w-8 h-8 rounded-full flex items-center justify-center ${theme === 'light' ? 'bg-gray-100 border border-gray-200' : 'bg-gray-800 border border-gray-700'}`}>
                  <Camera className={`h-4 w-4 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`} />
                </button>
              </div>

              {/* User Info */}
              <div className="flex-1">
                <h2 className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  {user?.name || 'User'}
                </h2>
                <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  {getAuthDisplay()}
                </p>
                
                {/* Badges */}
                {user?.auth_provider === 'telegram' && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {user?.is_reseller && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400">
                        <Star className="h-3 w-3" />
                        Reseller
                      </span>
                    )}
                    {user?.is_premium && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400">
                        <Crown className="h-3 w-3" />
                        Premium
                      </span>
                    )}
                  </div>
                )}

                <button className="mt-3 px-6 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-medium rounded-lg transition-colors">
                  Edit Profile
                </button>
              </div>
            </div>
          </div>

          {/* Menu Sections */}
          {menuItems.map((section, sectionIndex) => (
            <div key={section.section}>
              {sectionIndex > 0 && (
                <div className={`h-px mx-6 ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-800'}`} />
              )}
              <div className="py-2">
                {section.items.map((item, itemIndex) => (
                  <button
                    key={itemIndex}
                    onClick={() => item.action ? item.action() : item.link && navigate(item.link)}
                    className={`w-full flex items-center gap-4 px-6 py-4 transition-colors ${
                      theme === 'light' 
                        ? 'hover:bg-gray-50 active:bg-gray-100' 
                        : 'hover:bg-gray-800/50 active:bg-gray-800'
                    }`}
                  >
                    <item.icon className={`h-5 w-5 ${
                      item.danger 
                        ? 'text-red-500' 
                        : item.highlight
                          ? 'text-emerald-500'
                          : theme === 'light' ? 'text-gray-600' : 'text-gray-400'
                    }`} />
                    <span className={`flex-1 text-left ${
                      item.danger 
                        ? 'text-red-500' 
                        : item.highlight
                          ? 'text-emerald-500 font-medium'
                          : theme === 'light' ? 'text-gray-800' : 'text-white'
                    }`}>
                      {item.label}
                    </span>
                    {item.value && (
                      <span className={`text-sm ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`}>
                        {item.value}
                      </span>
                    )}
                    {item.badge && (
                      <span className="px-2.5 py-1 bg-emerald-500 text-white text-xs font-medium rounded-full">
                        {item.badge}
                      </span>
                    )}
                    {item.count !== undefined && (
                      <span className={`text-sm font-medium ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                        {item.count}
                      </span>
                    )}
                    <ChevronRight className={`h-5 w-5 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </motion.div>

        {/* App Version */}
        <p className={`text-center text-sm py-6 ${theme === 'light' ? 'text-gray-400' : 'text-gray-600'}`}>
          App version 1.0.0
        </p>
      </div>
    </div>
  );
};

export default AccountPage;

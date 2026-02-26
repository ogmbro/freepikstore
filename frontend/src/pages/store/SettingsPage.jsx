import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { 
  ChevronLeft, Sun, Moon, Monitor, Bell, Lock, Shield
} from 'lucide-react';
import { toast } from 'sonner';

const SettingsPage = () => {
  const { theme, setTheme } = useTheme();
  const { isLoggedIn } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoggedIn) {
      navigate('/store/login');
    }
  }, [isLoggedIn, navigate]);

  if (!isLoggedIn) {
    return null;
  }

  const themeOptions = [
    { key: 'light', icon: Sun, label: 'Light' },
    { key: 'dark', icon: Moon, label: 'Dark' },
    { key: 'system', icon: Monitor, label: 'System' }
  ];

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
            Display Settings
          </h1>
          <div className="w-10" />
        </div>

        {/* Theme Selection */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mx-4 rounded-3xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'} shadow-sm overflow-hidden`}
        >
          <div className="p-4 border-b border-gray-100 dark:border-gray-800">
            <h3 className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Theme
            </h3>
            <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
              Choose your preferred appearance
            </p>
          </div>
          
          <div className="p-4 grid grid-cols-3 gap-3">
            {themeOptions.map(option => (
              <button
                key={option.key}
                onClick={() => {
                  setTheme(option.key);
                  toast.success(`Theme set to ${option.label}`);
                }}
                className={`p-4 rounded-2xl flex flex-col items-center gap-2 transition-all ${
                  theme === option.key || (option.key === 'system' && theme !== 'light' && theme !== 'dark')
                    ? 'bg-emerald-500 text-white'
                    : theme === 'light'
                      ? 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                }`}
              >
                <option.icon className="h-6 w-6" />
                <span className="text-sm font-medium">{option.label}</span>
              </button>
            ))}
          </div>
        </motion.div>

        {/* Other Settings */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className={`mx-4 mt-4 rounded-3xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'} shadow-sm overflow-hidden`}
        >
          <div className="p-4 border-b border-gray-100 dark:border-gray-800">
            <h3 className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Preferences
            </h3>
          </div>
          
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            <button 
              onClick={() => toast.info('Notification settings coming soon')}
              className={`w-full p-4 flex items-center gap-4 ${theme === 'light' ? 'hover:bg-gray-50' : 'hover:bg-gray-800'}`}
            >
              <Bell className={`h-5 w-5 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`} />
              <span className={`flex-1 text-left ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
                Notifications
              </span>
            </button>
            
            <button 
              onClick={() => toast.info('Privacy settings coming soon')}
              className={`w-full p-4 flex items-center gap-4 ${theme === 'light' ? 'hover:bg-gray-50' : 'hover:bg-gray-800'}`}
            >
              <Shield className={`h-5 w-5 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`} />
              <span className={`flex-1 text-left ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
                Privacy
              </span>
            </button>
            
            <button 
              onClick={() => toast.info('Security settings coming soon')}
              className={`w-full p-4 flex items-center gap-4 ${theme === 'light' ? 'hover:bg-gray-50' : 'hover:bg-gray-800'}`}
            >
              <Lock className={`h-5 w-5 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`} />
              <span className={`flex-1 text-left ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
                Security
              </span>
            </button>
          </div>
        </motion.div>

        {/* Footer */}
        <p className={`text-center text-sm py-6 ${theme === 'light' ? 'text-gray-400' : 'text-gray-600'}`}>
          App version 1.0.0
        </p>
      </div>
    </div>
  );
};

export default SettingsPage;

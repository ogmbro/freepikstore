import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { Mail, Lock, Loader2, Eye, EyeOff, Send, Chrome } from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const LoginPage = () => {
  const { theme } = useTheme();
  const { login, isLoggedIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  
  const [loginMethod, setLoginMethod] = useState('email'); // email, telegram
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [telegramId, setTelegramId] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const from = location.state?.from?.pathname || '/store';

  // Redirect if already logged in
  useEffect(() => {
    if (isLoggedIn) {
      navigate('/store/account', { replace: true });
    }
  }, [isLoggedIn, navigate]);

  // Handle Google OAuth callback
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes('session_id=')) {
      const sessionId = hash.split('session_id=')[1]?.split('&')[0];
      if (sessionId) {
        handleGoogleCallback(sessionId);
      }
    }
  }, []);

  const handleGoogleCallback = async (sessionId) => {
    setLoading(true);
    try {
      // Exchange session_id for user data
      const response = await axios.post(`${API_URL}/api/store/auth/google`, {
        session_id: sessionId
      });

      if (response.data.success) {
        login(response.data.user);
        toast.success('Logged in with Google!');
        // Clear the hash from URL
        window.history.replaceState(null, '', window.location.pathname);
        navigate('/store/account', { replace: true });
      } else {
        toast.error(response.data.error || 'Google login failed');
      }
    } catch (error) {
      console.error('Google auth error:', error);
      toast.error('Google login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = window.location.origin + '/store/login';
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    
    if (!formData.email || !formData.password) {
      toast.error('Please fill in all fields');
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(`${API_URL}/api/store/auth/login`, formData);
      
      if (response.data.success) {
        login(response.data.user);
        toast.success('Login successful!');
        navigate(from, { replace: true });
      } else {
        toast.error(response.data.error || 'Login failed');
      }
    } catch (error) {
      console.error('Login error:', error);
      toast.error(error.response?.data?.detail || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  const handleTelegramLogin = async (e) => {
    e.preventDefault();
    
    if (!telegramId) {
      toast.error('Please enter your Telegram User ID');
      return;
    }

    // Validate that it's a number
    if (!/^\d+$/.test(telegramId.trim())) {
      toast.error('Telegram ID must be a number');
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(`${API_URL}/api/store/auth/telegram`, {
        telegram_id: telegramId.trim()
      });
      
      if (response.data.success) {
        login(response.data.user);
        toast.success(`Welcome back, ${response.data.user.name}!`);
        navigate('/store/account', { replace: true });
      } else {
        toast.error(response.data.error || 'Telegram login failed');
      }
    } catch (error) {
      console.error('Telegram login error:', error);
      const errorMsg = error.response?.data?.detail || 'User not found. Please start our Telegram bot first.';
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`min-h-screen flex items-center justify-center py-12 px-4 ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-950'}`}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <Link to="/store" className="inline-flex items-center gap-3">
            <img src="/images/logo.jpg" alt="AI Bazaar" className="h-14 w-14 rounded-xl object-contain" />
            <span className={`text-2xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              AI Bazaar
            </span>
          </Link>
        </div>

        {/* Login Form */}
        <div className={`p-8 rounded-2xl ${theme === 'light' ? 'bg-white shadow-xl' : 'bg-gray-900'}`}>
          <h1 className={`text-2xl font-bold text-center mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            Welcome Back
          </h1>
          <p className={`text-center mb-6 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
            Choose your login method
          </p>

          {/* Social Login Buttons */}
          <div className="space-y-3 mb-6">
            <button
              onClick={handleGoogleLogin}
              disabled={loading}
              className={`w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl font-medium transition-all border ${
                theme === 'light' 
                  ? 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 hover:border-gray-400' 
                  : 'bg-gray-800 border-gray-700 text-white hover:bg-gray-700'
              }`}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Continue with Google
            </button>

            <button
              onClick={() => setLoginMethod('telegram')}
              disabled={loading}
              className={`w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl font-medium transition-all ${
                loginMethod === 'telegram'
                  ? 'bg-[#0088cc] text-white'
                  : theme === 'light' 
                    ? 'bg-[#0088cc]/10 border border-[#0088cc]/30 text-[#0088cc] hover:bg-[#0088cc]/20' 
                    : 'bg-[#0088cc]/20 border border-[#0088cc]/30 text-[#0088cc] hover:bg-[#0088cc]/30'
              }`}
            >
              <Send className="w-5 h-5" />
              Continue with Telegram
            </button>
          </div>

          {/* Divider */}
          <div className="flex items-center gap-4 mb-6">
            <div className={`flex-1 h-px ${theme === 'light' ? 'bg-gray-200' : 'bg-gray-700'}`} />
            <span className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
              {loginMethod === 'telegram' ? 'Enter your Telegram ID' : 'or login with email'}
            </span>
            <div className={`flex-1 h-px ${theme === 'light' ? 'bg-gray-200' : 'bg-gray-700'}`} />
          </div>

          {/* Telegram Login Form */}
          {loginMethod === 'telegram' ? (
            <form onSubmit={handleTelegramLogin} className="space-y-4">
              <div className={`p-4 rounded-xl ${theme === 'light' ? 'bg-blue-50 border border-blue-100' : 'bg-blue-500/10 border border-blue-500/20'}`}>
                <p className={`text-sm ${theme === 'light' ? 'text-blue-700' : 'text-blue-300'}`}>
                  <strong>How to find your Telegram ID:</strong><br/>
                  1. Open our Telegram Bot: <a href="https://t.me/Freepik12Bot" target="_blank" rel="noopener noreferrer" className="underline font-semibold">@Freepik12Bot</a><br/>
                  2. Click on Profile - You will see your Telegram ID<br/>
                  3. Login with your Telegram ID below
                </p>
              </div>

              <div>
                <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                  Telegram User ID
                </label>
                <div className="relative">
                  <Send className={`absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`} />
                  <input
                    type="text"
                    value={telegramId}
                    onChange={(e) => setTelegramId(e.target.value)}
                    placeholder="Enter your Telegram ID (e.g., 123456789)"
                    className={`w-full pl-12 pr-4 py-3 rounded-xl transition-all ${
                      theme === 'light'
                        ? 'bg-gray-50 border border-gray-200 focus:border-[#0088cc] focus:bg-white text-gray-900'
                        : 'bg-gray-800 border border-gray-700 focus:border-[#0088cc] text-white'
                    } outline-none`}
                    data-testid="telegram-id-input"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 bg-[#0088cc] hover:bg-[#0077b5] disabled:bg-[#0088cc]/50 text-white rounded-xl font-semibold transition-colors"
                data-testid="telegram-login-btn"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  <>
                    <Send className="h-5 w-5" />
                    Login with Telegram
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setLoginMethod('email')}
                className={`w-full text-sm ${theme === 'light' ? 'text-gray-600 hover:text-gray-900' : 'text-gray-400 hover:text-white'}`}
              >
                Use email instead
              </button>
            </form>
          ) : (
            /* Email Login Form */
            <form onSubmit={handleEmailLogin} className="space-y-5">
              <div>
                <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                  Email Address
                </label>
                <div className="relative">
                  <Mail className={`absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`} />
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="Enter your email"
                    className={`w-full pl-12 pr-4 py-3 rounded-xl transition-all ${
                      theme === 'light'
                        ? 'bg-gray-50 border border-gray-200 focus:border-blue-500 focus:bg-white text-gray-900'
                        : 'bg-gray-800 border border-gray-700 focus:border-blue-500 text-white'
                    } outline-none`}
                    data-testid="login-email-input"
                  />
                </div>
              </div>

              <div>
                <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                  Password
                </label>
                <div className="relative">
                  <Lock className={`absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="Enter your password"
                    className={`w-full pl-12 pr-12 py-3 rounded-xl transition-all ${
                      theme === 'light'
                        ? 'bg-gray-50 border border-gray-200 focus:border-blue-500 focus:bg-white text-gray-900'
                        : 'bg-gray-800 border border-gray-700 focus:border-blue-500 text-white'
                    } outline-none`}
                    data-testid="login-password-input"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className={`absolute right-4 top-1/2 -translate-y-1/2 ${theme === 'light' ? 'text-gray-400 hover:text-gray-600' : 'text-gray-500 hover:text-gray-300'}`}
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-xl font-semibold transition-colors"
                data-testid="login-submit-btn"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Logging in...
                  </>
                ) : (
                  'Login'
                )}
              </button>
            </form>
          )}

          <div className="mt-6 text-center">
            <p className={theme === 'light' ? 'text-gray-600' : 'text-gray-400'}>
              Don't have an account?{' '}
              <Link to="/store/register" className="text-blue-500 hover:text-blue-600 font-medium">
                Register
              </Link>
            </p>
          </div>
        </div>

        <p className={`mt-6 text-center text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
          <Link to="/store" className="hover:underline">
            ← Back to store
          </Link>
        </p>
      </motion.div>
    </div>
  );
};

export default LoginPage;

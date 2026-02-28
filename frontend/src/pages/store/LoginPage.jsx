import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { Mail, Lock, Loader2, Eye, EyeOff, Send, Chrome, ArrowLeft, KeyRound, CheckCircle } from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const LoginPage = () => {
  const { theme } = useTheme();
  const { login, isLoggedIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  
  const [view, setView] = useState('login'); // login, register, verify, forgot, reset
  const [loginMethod, setLoginMethod] = useState('email');
  const [formData, setFormData] = useState({ email: '', password: '', name: '' });
  const [telegramId, setTelegramId] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');

  const from = location.state?.from?.pathname || '/store';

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
      const response = await axios.post(`${API_URL}/api/store/auth/google`, {
        session_id: sessionId
      });

      if (response.data.success) {
        login(response.data.user);
        toast.success('Logged in with Google!');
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
      const response = await axios.post(`${API_URL}/api/store/auth/login`, {
        email: formData.email,
        password: formData.password
      });
      
      if (response.data.success) {
        login(response.data.user);
        toast.success('Login successful!');
        navigate(from, { replace: true });
      } else if (response.data.requires_verification) {
        setPendingEmail(formData.email);
        setView('verify');
        toast.info('Please verify your email first');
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

  const handleRegister = async (e) => {
    e.preventDefault();
    
    if (!formData.name || !formData.email || !formData.password) {
      toast.error('Please fill in all fields');
      return;
    }

    if (formData.password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(`${API_URL}/api/store/auth/register`, {
        name: formData.name,
        email: formData.email,
        password: formData.password
      });
      
      if (response.data.success) {
        setPendingEmail(formData.email);
        setView('verify');
        if (response.data.email_sent) {
          toast.success('Verification code sent! Check your inbox and spam folder.');
        } else {
          toast.info('Account created! Please check your email (including spam) for verification code.');
        }
      }
    } catch (error) {
      console.error('Register error:', error);
      toast.error(error.response?.data?.detail || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmail = async (e) => {
    e.preventDefault();
    
    if (!verificationCode || verificationCode.length !== 6) {
      toast.error('Please enter the 6-digit code');
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(`${API_URL}/api/store/auth/verify-email`, {
        email: pendingEmail,
        code: verificationCode
      });
      
      if (response.data.success) {
        toast.success('Email verified! You can now login.');
        setView('login');
        setVerificationCode('');
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Invalid verification code');
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    setLoading(true);
    try {
      const response = await axios.post(`${API_URL}/api/store/auth/resend-verification`, {
        email: pendingEmail
      });
      
      if (response.data.success) {
        toast.success('New verification code sent!');
      }
    } catch (error) {
      toast.error('Failed to resend code');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    
    if (!formData.email) {
      toast.error('Please enter your email');
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(`${API_URL}/api/store/auth/forgot-password`, {
        email: formData.email
      });
      
      if (response.data.success) {
        setPendingEmail(formData.email);
        setView('reset');
        toast.success('Reset code sent to your email!');
      }
    } catch (error) {
      toast.error('Failed to send reset code');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    
    if (!resetCode || resetCode.length !== 6) {
      toast.error('Please enter the 6-digit code');
      return;
    }

    if (!newPassword || newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(`${API_URL}/api/store/auth/reset-password`, {
        email: pendingEmail,
        code: resetCode,
        new_password: newPassword
      });
      
      if (response.data.success) {
        toast.success('Password reset successfully! You can now login.');
        setView('login');
        setResetCode('');
        setNewPassword('');
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Invalid reset code');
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
      const errorMsg = error.response?.data?.detail || 'User not found. Please start our Telegram bot first.';
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const isDark = theme === 'dark';

  return (
    <div className={`min-h-screen flex items-center justify-center py-12 px-4 ${isDark ? 'bg-gray-950' : 'bg-gray-50'}`}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <Link to="/store" className="inline-flex items-center gap-3">
            <img src="/images/logo.jpg" alt="AI Bazaar" className="h-14 w-14 rounded-xl object-contain" />
            <span className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>
              AI Bazaar
            </span>
          </Link>
        </div>

        {/* Form Container */}
        <div className={`p-8 rounded-2xl ${isDark ? 'bg-gray-900' : 'bg-white shadow-xl'}`}>
          <AnimatePresence mode="wait">
            {/* Login View */}
            {view === 'login' && (
              <motion.div
                key="login"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
              >
                <h1 className={`text-2xl font-bold text-center mb-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  Welcome Back
                </h1>
                <p className={`text-center mb-6 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                  Sign in to continue
                </p>

                {/* Login Method Tabs */}
                <div className="flex gap-2 mb-6">
                  {['email', 'telegram'].map((method) => (
                    <button
                      key={method}
                      onClick={() => setLoginMethod(method)}
                      className={`flex-1 py-2.5 px-4 rounded-xl text-sm font-medium transition-all ${
                        loginMethod === method
                          ? 'bg-emerald-500 text-white'
                          : isDark ? 'bg-gray-800 text-gray-400 hover:bg-gray-700' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {method === 'email' ? 'Email' : 'Telegram'}
                    </button>
                  ))}
                </div>

                {loginMethod === 'email' ? (
                  <form onSubmit={handleEmailLogin} className="space-y-4">
                    <div>
                      <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                        Email
                      </label>
                      <div className="relative">
                        <Mail className={`absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 ${isDark ? 'text-gray-500' : 'text-gray-400'}`} />
                        <input
                          type="email"
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          className={`w-full pl-10 pr-4 py-3 rounded-xl border ${
                            isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                          } focus:outline-none focus:ring-2 focus:ring-emerald-500`}
                          placeholder="you@example.com"
                        />
                      </div>
                    </div>

                    <div>
                      <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                        Password
                      </label>
                      <div className="relative">
                        <Lock className={`absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 ${isDark ? 'text-gray-500' : 'text-gray-400'}`} />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={formData.password}
                          onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                          className={`w-full pl-10 pr-12 py-3 rounded-xl border ${
                            isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                          } focus:outline-none focus:ring-2 focus:ring-emerald-500`}
                          placeholder="••••••••"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className={`absolute right-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}
                        >
                          {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                        </button>
                      </div>
                    </div>

                    {/* Forgot Password Link */}
                    <div className="text-right">
                      <button
                        type="button"
                        onClick={() => setView('forgot')}
                        className="text-sm text-emerald-500 hover:text-emerald-400"
                      >
                        Forgot Password?
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 bg-emerald-500 text-white font-semibold rounded-xl hover:bg-emerald-600 disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Sign In'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleTelegramLogin} className="space-y-4">
                    {/* Instructions Box */}
                    <div className={`p-4 rounded-xl ${isDark ? 'bg-blue-900/20 border border-blue-800' : 'bg-blue-50 border border-blue-100'}`}>
                      <p className={`text-sm font-semibold mb-3 ${isDark ? 'text-blue-300' : 'text-blue-700'}`}>
                        How to find your Telegram ID:
                      </p>
                      <ol className={`text-sm space-y-2 ${isDark ? 'text-blue-200/80' : 'text-blue-600'}`}>
                        <li className="flex items-start gap-2">
                          <span className="font-bold">1.</span>
                          <span>Open our Telegram Bot: <a href="https://t.me/Freepik12Bot" target="_blank" rel="noopener noreferrer" className="font-semibold underline">@Freepik12Bot</a></span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="font-bold">2.</span>
                          <span>Click on <strong>Profile</strong> - You will see your Telegram ID</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="font-bold">3.</span>
                          <span>Login with your Telegram ID below</span>
                        </li>
                      </ol>
                    </div>

                    <div>
                      <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                        Telegram User ID
                      </label>
                      <div className="relative">
                        <Send className={`absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 ${isDark ? 'text-gray-500' : 'text-gray-400'}`} />
                        <input
                          type="text"
                          value={telegramId}
                          onChange={(e) => setTelegramId(e.target.value)}
                          className={`w-full pl-10 pr-4 py-3 rounded-xl border ${
                            isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                          } focus:outline-none focus:ring-2 focus:ring-emerald-500`}
                          placeholder="Enter your Telegram ID"
                        />
                      </div>
                    </div>

                    {/* Direct Bot Link */}
                    <a
                      href="https://t.me/Freepik12Bot"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                        isDark ? 'border-gray-700 text-gray-300 hover:bg-gray-800' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <Send className="w-4 h-4" />
                      Open @Freepik12Bot
                    </a>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 bg-[#0088cc] text-white font-semibold rounded-xl hover:bg-[#0077b5] disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Send className="w-5 h-5" /> Login with Telegram</>}
                    </button>
                  </form>
                )}

                {/* Divider */}
                <div className="relative my-6">
                  <div className={`absolute inset-0 flex items-center ${isDark ? 'border-gray-800' : 'border-gray-200'}`}>
                    <div className={`w-full border-t ${isDark ? 'border-gray-800' : 'border-gray-200'}`}></div>
                  </div>
                  <div className="relative flex justify-center text-sm">
                    <span className={`px-4 ${isDark ? 'bg-gray-900 text-gray-500' : 'bg-white text-gray-500'}`}>or</span>
                  </div>
                </div>

                {/* Google Login */}
                <button
                  onClick={handleGoogleLogin}
                  disabled={loading}
                  className={`w-full py-3 rounded-xl font-medium flex items-center justify-center gap-3 border ${
                    isDark ? 'bg-gray-800 border-gray-700 text-white hover:bg-gray-700' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <Chrome className="w-5 h-5" />
                  Continue with Google
                </button>

                {/* Register Link */}
                <p className={`mt-6 text-center text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                  Don't have an account?{' '}
                  <button onClick={() => setView('register')} className="text-emerald-500 font-semibold hover:text-emerald-400">
                    Sign Up
                  </button>
                </p>
              </motion.div>
            )}

            {/* Register View */}
            {view === 'register' && (
              <motion.div
                key="register"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                <button
                  onClick={() => setView('login')}
                  className={`flex items-center gap-2 text-sm mb-4 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}
                >
                  <ArrowLeft className="w-4 h-4" /> Back to Login
                </button>

                <h1 className={`text-2xl font-bold text-center mb-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  Create Account
                </h1>
                <p className={`text-center mb-6 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                  Sign up to get started
                </p>

                <form onSubmit={handleRegister} className="space-y-4">
                  <div>
                    <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className={`w-full px-4 py-3 rounded-xl border ${
                        isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                      } focus:outline-none focus:ring-2 focus:ring-emerald-500`}
                      placeholder="John Doe"
                    />
                  </div>

                  <div>
                    <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                      Email
                    </label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className={`w-full px-4 py-3 rounded-xl border ${
                        isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                      } focus:outline-none focus:ring-2 focus:ring-emerald-500`}
                      placeholder="you@example.com"
                    />
                  </div>

                  <div>
                    <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        className={`w-full px-4 pr-12 py-3 rounded-xl border ${
                          isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                        } focus:outline-none focus:ring-2 focus:ring-emerald-500`}
                        placeholder="Min 6 characters"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className={`absolute right-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}
                      >
                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 bg-emerald-500 text-white font-semibold rounded-xl hover:bg-emerald-600 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Create Account'}
                  </button>
                </form>

                <p className={`mt-6 text-center text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                  Already have an account?{' '}
                  <button onClick={() => setView('login')} className="text-emerald-500 font-semibold hover:text-emerald-400">
                    Sign In
                  </button>
                </p>
              </motion.div>
            )}

            {/* Verify Email View */}
            {view === 'verify' && (
              <motion.div
                key="verify"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
              >
                <div className="text-center mb-6">
                  <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Mail className="w-8 h-8 text-emerald-500" />
                  </div>
                  <h1 className={`text-2xl font-bold mb-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                    Verify Your Email
                  </h1>
                  <p className={`${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                    We sent a 6-digit code to<br />
                    <span className="font-semibold">{pendingEmail}</span>
                  </p>
                  <p className={`text-xs mt-2 ${isDark ? 'text-amber-400/80' : 'text-amber-600'}`}>
                    Check your spam/junk folder if you don't see it
                  </p>
                </div>

                <form onSubmit={handleVerifyEmail} className="space-y-4">
                  <div>
                    <input
                      type="text"
                      value={verificationCode}
                      onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className={`w-full px-4 py-4 rounded-xl border text-center text-2xl font-bold tracking-widest ${
                        isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                      } focus:outline-none focus:ring-2 focus:ring-emerald-500`}
                      placeholder="000000"
                      maxLength={6}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading || verificationCode.length !== 6}
                    className="w-full py-3 bg-emerald-500 text-white font-semibold rounded-xl hover:bg-emerald-600 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><CheckCircle className="w-5 h-5" /> Verify Email</>}
                  </button>
                </form>

                <div className="mt-4 text-center">
                  <button
                    onClick={handleResendCode}
                    disabled={loading}
                    className="text-sm text-emerald-500 hover:text-emerald-400"
                  >
                    Didn't receive code? Resend
                  </button>
                </div>

                <button
                  onClick={() => setView('login')}
                  className={`mt-4 w-full text-center text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}
                >
                  Back to Login
                </button>
              </motion.div>
            )}

            {/* Forgot Password View */}
            {view === 'forgot' && (
              <motion.div
                key="forgot"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                <button
                  onClick={() => setView('login')}
                  className={`flex items-center gap-2 text-sm mb-4 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}
                >
                  <ArrowLeft className="w-4 h-4" /> Back to Login
                </button>

                <div className="text-center mb-6">
                  <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <KeyRound className="w-8 h-8 text-amber-500" />
                  </div>
                  <h1 className={`text-2xl font-bold mb-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                    Forgot Password?
                  </h1>
                  <p className={`${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                    Enter your email to receive a reset code
                  </p>
                </div>

                <form onSubmit={handleForgotPassword} className="space-y-4">
                  <div>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className={`w-full px-4 py-3 rounded-xl border ${
                        isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                      } focus:outline-none focus:ring-2 focus:ring-emerald-500`}
                      placeholder="you@example.com"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 bg-amber-500 text-white font-semibold rounded-xl hover:bg-amber-600 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Send Reset Code'}
                  </button>
                </form>
              </motion.div>
            )}

            {/* Reset Password View */}
            {view === 'reset' && (
              <motion.div
                key="reset"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
              >
                <div className="text-center mb-6">
                  <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <KeyRound className="w-8 h-8 text-amber-500" />
                  </div>
                  <h1 className={`text-2xl font-bold mb-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                    Reset Password
                  </h1>
                  <p className={`${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                    Enter the code sent to<br />
                    <span className="font-semibold">{pendingEmail}</span>
                  </p>
                </div>

                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div>
                    <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                      Reset Code
                    </label>
                    <input
                      type="text"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className={`w-full px-4 py-3 rounded-xl border text-center text-xl font-bold tracking-widest ${
                        isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                      } focus:outline-none focus:ring-2 focus:ring-amber-500`}
                      placeholder="000000"
                      maxLength={6}
                    />
                  </div>

                  <div>
                    <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                      New Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className={`w-full px-4 pr-12 py-3 rounded-xl border ${
                          isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                        } focus:outline-none focus:ring-2 focus:ring-amber-500`}
                        placeholder="Min 6 characters"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className={`absolute right-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}
                      >
                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || resetCode.length !== 6}
                    className="w-full py-3 bg-amber-500 text-white font-semibold rounded-xl hover:bg-amber-600 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Reset Password'}
                  </button>
                </form>

                <button
                  onClick={() => setView('login')}
                  className={`mt-4 w-full text-center text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}
                >
                  Back to Login
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
};

export default LoginPage;

import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { Store, Mail, Lock, Loader2, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const LoginPage = () => {
  const { theme } = useTheme();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const from = location.state?.from?.pathname || '/store';

  const handleSubmit = async (e) => {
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

  return (
    <div className={`min-h-screen flex items-center justify-center py-12 px-4 ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-950'}`}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <Link to="/store" className="inline-flex items-center gap-2">
            <Store className={`h-10 w-10 ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`} />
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
          <p className={`text-center mb-8 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
            Login to your account to continue
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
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

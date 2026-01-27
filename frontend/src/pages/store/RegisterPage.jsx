import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { Store, Mail, Lock, User, Loader2, Eye, EyeOff, CheckCircle } from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const RegisterPage = () => {
  const { theme } = useTheme();
  const { login } = useAuth();
  const navigate = useNavigate();
  
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const passwordRequirements = [
    { met: formData.password.length >= 6, text: 'At least 6 characters' },
    { met: /[A-Za-z]/.test(formData.password), text: 'Contains a letter' },
    { met: /[0-9]/.test(formData.password), text: 'Contains a number' },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.name || !formData.email || !formData.password) {
      toast.error('Please fill in all fields');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      toast.error('Passwords do not match');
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
        login(response.data.user);
        toast.success('Registration successful!');
        navigate('/store', { replace: true });
      } else {
        toast.error(response.data.error || 'Registration failed');
      }
    } catch (error) {
      console.error('Registration error:', error);
      toast.error(error.response?.data?.detail || 'Registration failed. Please try again.');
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

        {/* Register Form */}
        <div className={`p-8 rounded-2xl ${theme === 'light' ? 'bg-white shadow-xl' : 'bg-gray-900'}`}>
          <h1 className={`text-2xl font-bold text-center mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            Create Account
          </h1>
          <p className={`text-center mb-8 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
            Join AI Bazaar and start shopping
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                Full Name
              </label>
              <div className="relative">
                <User className={`absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`} />
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter your name"
                  className={`w-full pl-12 pr-4 py-3 rounded-xl transition-all ${
                    theme === 'light'
                      ? 'bg-gray-50 border border-gray-200 focus:border-blue-500 focus:bg-white text-gray-900'
                      : 'bg-gray-800 border border-gray-700 focus:border-blue-500 text-white'
                  } outline-none`}
                  data-testid="register-name-input"
                />
              </div>
            </div>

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
                  data-testid="register-email-input"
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
                  placeholder="Create a password"
                  className={`w-full pl-12 pr-12 py-3 rounded-xl transition-all ${
                    theme === 'light'
                      ? 'bg-gray-50 border border-gray-200 focus:border-blue-500 focus:bg-white text-gray-900'
                      : 'bg-gray-800 border border-gray-700 focus:border-blue-500 text-white'
                  } outline-none`}
                  data-testid="register-password-input"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={`absolute right-4 top-1/2 -translate-y-1/2 ${theme === 'light' ? 'text-gray-400 hover:text-gray-600' : 'text-gray-500 hover:text-gray-300'}`}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              
              {/* Password Requirements */}
              {formData.password && (
                <div className="mt-2 space-y-1">
                  {passwordRequirements.map((req, index) => (
                    <div key={index} className="flex items-center gap-2 text-xs">
                      <CheckCircle className={`h-3.5 w-3.5 ${req.met ? 'text-green-500' : theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
                      <span className={req.met ? 'text-green-500' : theme === 'light' ? 'text-gray-500' : 'text-gray-400'}>
                        {req.text}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                Confirm Password
              </label>
              <div className="relative">
                <Lock className={`absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={formData.confirmPassword}
                  onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                  placeholder="Confirm your password"
                  className={`w-full pl-12 pr-4 py-3 rounded-xl transition-all ${
                    theme === 'light'
                      ? 'bg-gray-50 border border-gray-200 focus:border-blue-500 focus:bg-white text-gray-900'
                      : 'bg-gray-800 border border-gray-700 focus:border-blue-500 text-white'
                  } outline-none`}
                  data-testid="register-confirm-password-input"
                />
              </div>
              {formData.confirmPassword && formData.password !== formData.confirmPassword && (
                <p className="mt-1 text-xs text-red-500">Passwords do not match</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-xl font-semibold transition-colors"
              data-testid="register-submit-btn"
            >
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Creating account...
                </>
              ) : (
                'Create Account'
              )}
            </button>
          </form>

          <div className="mt-6 text-center">
            <p className={theme === 'light' ? 'text-gray-600' : 'text-gray-400'}>
              Already have an account?{' '}
              <Link to="/store/login" className="text-blue-500 hover:text-blue-600 font-medium">
                Login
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

export default RegisterPage;

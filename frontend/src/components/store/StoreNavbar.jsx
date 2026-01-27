import { Link, useLocation } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { Sun, Moon, ShoppingCart, User, Menu, X, Store } from 'lucide-react';
import { useState } from 'react';

const StoreNavbar = () => {
  const { theme, toggleTheme } = useTheme();
  const { cartCount } = useCart();
  const { isLoggedIn, user } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { name: 'Home', path: '/store' },
    { name: 'Shop', path: '/store/shop' },
    { name: 'AI Tools', path: '/store/category/ai-tools' },
    { name: 'Streaming', path: '/store/category/streaming' },
    { name: 'Gaming', path: '/store/category/gaming' },
  ];

  const isActive = (path) => location.pathname === path;

  return (
    <nav className={`sticky top-0 z-50 ${theme === 'light' ? 'bg-white border-gray-200' : 'bg-gray-900 border-gray-700'} border-b shadow-sm`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/store" className="flex items-center space-x-2">
            <Store className={`h-8 w-8 ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`} />
            <span className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              AI Bazaar
            </span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center space-x-8">
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                className={`text-sm font-medium transition-colors ${
                  isActive(link.path)
                    ? theme === 'light' ? 'text-blue-600' : 'text-blue-400'
                    : theme === 'light' ? 'text-gray-600 hover:text-gray-900' : 'text-gray-300 hover:text-white'
                }`}
              >
                {link.name}
              </Link>
            ))}
          </div>

          {/* Right Side Actions */}
          <div className="flex items-center space-x-4">
            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className={`p-2 rounded-lg transition-colors ${
                theme === 'light' ? 'hover:bg-gray-100' : 'hover:bg-gray-800'
              }`}
            >
              {theme === 'light' ? (
                <Moon className="h-5 w-5 text-gray-600" />
              ) : (
                <Sun className="h-5 w-5 text-yellow-400" />
              )}
            </button>

            {/* Cart */}
            <Link
              to="/store/cart"
              className={`relative p-2 rounded-lg transition-colors ${
                theme === 'light' ? 'hover:bg-gray-100' : 'hover:bg-gray-800'
              }`}
            >
              <ShoppingCart className={`h-5 w-5 ${theme === 'light' ? 'text-gray-600' : 'text-gray-300'}`} />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-blue-600 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </Link>

            {/* User */}
            {isLoggedIn ? (
              <Link
                to="/store/account"
                className={`flex items-center space-x-2 p-2 rounded-lg transition-colors ${
                  theme === 'light' ? 'hover:bg-gray-100' : 'hover:bg-gray-800'
                }`}
              >
                <User className={`h-5 w-5 ${theme === 'light' ? 'text-gray-600' : 'text-gray-300'}`} />
                <span className={`hidden sm:block text-sm font-medium ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                  ৳{user?.balance?.toFixed(0) || '0'}
                </span>
              </Link>
            ) : (
              <Link
                to="/store/login"
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                Login
              </Link>
            )}

            {/* Mobile Menu Button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className={`md:hidden p-2 rounded-lg ${theme === 'light' ? 'hover:bg-gray-100' : 'hover:bg-gray-800'}`}
            >
              {mobileMenuOpen ? (
                <X className={`h-5 w-5 ${theme === 'light' ? 'text-gray-600' : 'text-gray-300'}`} />
              ) : (
                <Menu className={`h-5 w-5 ${theme === 'light' ? 'text-gray-600' : 'text-gray-300'}`} />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className={`md:hidden py-4 border-t ${theme === 'light' ? 'border-gray-200' : 'border-gray-700'}`}>
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                onClick={() => setMobileMenuOpen(false)}
                className={`block py-2 text-sm font-medium ${
                  isActive(link.path)
                    ? theme === 'light' ? 'text-blue-600' : 'text-blue-400'
                    : theme === 'light' ? 'text-gray-600' : 'text-gray-300'
                }`}
              >
                {link.name}
              </Link>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
};

export default StoreNavbar;

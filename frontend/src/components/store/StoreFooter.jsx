import { useTheme } from '../../context/ThemeContext';
import { Link } from 'react-router-dom';
import { Store, Mail, MessageCircle, Facebook, Twitter, Instagram } from 'lucide-react';

const StoreFooter = () => {
  const { theme } = useTheme();

  const categories = [
    { name: 'AI Tools', path: '/store/category/ai-tools' },
    { name: 'Streaming', path: '/store/category/streaming' },
    { name: 'Software', path: '/store/category/software' },
    { name: 'Gaming', path: '/store/category/gaming' },
    { name: 'VPN', path: '/store/category/vpn' },
    { name: 'Education', path: '/store/category/education' },
  ];

  const quickLinks = [
    { name: 'Shop', path: '/store/shop' },
    { name: 'My Account', path: '/store/account' },
    { name: 'Cart', path: '/store/cart' },
    { name: 'Support', path: '/store/support' },
  ];

  return (
    <footer className={`${theme === 'light' ? 'bg-gray-100 border-gray-200' : 'bg-gray-900 border-gray-700'} border-t`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand */}
          <div className="col-span-1">
            <Link to="/store" className="flex items-center space-x-2 mb-4">
              <Store className={`h-8 w-8 ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`} />
              <span className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                AI Bazaar
              </span>
            </Link>
            <p className={`text-sm ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
              Your one-stop marketplace for premium digital products. AI tools, streaming accounts, gaming, and more.
            </p>
            <div className="flex space-x-4 mt-4">
              <a href="#" className={`${theme === 'light' ? 'text-gray-500 hover:text-gray-700' : 'text-gray-400 hover:text-white'}`}>
                <Facebook className="h-5 w-5" />
              </a>
              <a href="#" className={`${theme === 'light' ? 'text-gray-500 hover:text-gray-700' : 'text-gray-400 hover:text-white'}`}>
                <Twitter className="h-5 w-5" />
              </a>
              <a href="#" className={`${theme === 'light' ? 'text-gray-500 hover:text-gray-700' : 'text-gray-400 hover:text-white'}`}>
                <Instagram className="h-5 w-5" />
              </a>
            </div>
          </div>

          {/* Categories */}
          <div>
            <h3 className={`text-sm font-semibold uppercase tracking-wider mb-4 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Categories
            </h3>
            <ul className="space-y-2">
              {categories.map((item) => (
                <li key={item.path}>
                  <Link
                    to={item.path}
                    className={`text-sm ${theme === 'light' ? 'text-gray-600 hover:text-gray-900' : 'text-gray-400 hover:text-white'}`}
                  >
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className={`text-sm font-semibold uppercase tracking-wider mb-4 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Quick Links
            </h3>
            <ul className="space-y-2">
              {quickLinks.map((item) => (
                <li key={item.path}>
                  <Link
                    to={item.path}
                    className={`text-sm ${theme === 'light' ? 'text-gray-600 hover:text-gray-900' : 'text-gray-400 hover:text-white'}`}
                  >
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className={`text-sm font-semibold uppercase tracking-wider mb-4 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Contact Us
            </h3>
            <ul className="space-y-3">
              <li className="flex items-center space-x-2">
                <MessageCircle className={`h-4 w-4 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`} />
                <a
                  href="https://t.me/OGM010"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`text-sm ${theme === 'light' ? 'text-gray-600 hover:text-gray-900' : 'text-gray-400 hover:text-white'}`}
                >
                  @OGM010 (Telegram)
                </a>
              </li>
              <li className="flex items-center space-x-2">
                <Mail className={`h-4 w-4 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`} />
                <span className={`text-sm ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                  support@aibazaar.com
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className={`mt-8 pt-8 border-t ${theme === 'light' ? 'border-gray-200' : 'border-gray-700'}`}>
          <div className="flex flex-col md:flex-row justify-between items-center">
            <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
              © 2025 AI Bazaar. All rights reserved.
            </p>
            <div className="flex space-x-6 mt-4 md:mt-0">
              <Link to="/store/terms" className={`text-sm ${theme === 'light' ? 'text-gray-500 hover:text-gray-700' : 'text-gray-400 hover:text-white'}`}>
                Terms of Service
              </Link>
              <Link to="/store/privacy" className={`text-sm ${theme === 'light' ? 'text-gray-500 hover:text-gray-700' : 'text-gray-400 hover:text-white'}`}>
                Privacy Policy
              </Link>
              <Link to="/store/refund" className={`text-sm ${theme === 'light' ? 'text-gray-500 hover:text-gray-700' : 'text-gray-400 hover:text-white'}`}>
                Refund Policy
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default StoreFooter;

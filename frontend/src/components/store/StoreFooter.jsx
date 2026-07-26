import { Link } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { Mail, Phone, MessageCircle, Facebook, Send, CreditCard, Shield, Truck, Headphones } from 'lucide-react';

const StoreFooter = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <footer className={`mt-12 ${isDark ? 'bg-slate-950 text-slate-300 border-t border-slate-800' : 'bg-[#0f172a] text-slate-300'}`}>
      {/* Trust strip */}
      <div className={`border-b ${isDark ? 'border-slate-800' : 'border-slate-700'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { icon: Truck, title: 'Instant Delivery', sub: 'Automated email delivery' },
            { icon: Shield, title: '100% Secure', sub: 'Verified premium accounts' },
            { icon: CreditCard, title: 'Multiple Payments', sub: 'Bkash, Crypto, Wallet' },
            { icon: Headphones, title: '24/7 Support', sub: 'Always here to help' },
          ].map((t, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-sm bg-[#ea580c] flex items-center justify-center flex-shrink-0">
                <t.icon className="h-5 w-5 text-white" />
              </div>
              <div>
                <div className="text-sm font-semibold text-white">{t.title}</div>
                <div className="text-xs text-slate-400">{t.sub}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main columns */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
        <div>
          <div className="flex items-center gap-2 mb-4">
            <img src="/images/logo.jpg" alt="AI Bazaar" className="h-9 w-9 rounded-sm object-cover" />
            <span className="text-lg font-bold text-white">AI Bazaar</span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            Bangladesh's trusted marketplace for premium digital accounts — AI tools, streaming subscriptions, gaming credits, and design assets at unbeatable prices.
          </p>
          <div className="flex items-center gap-3 mt-4">
            <a href="https://facebook.com" target="_blank" rel="noreferrer" className="w-9 h-9 rounded-sm bg-slate-800 hover:bg-[#1877f2] flex items-center justify-center transition-colors">
              <Facebook className="h-4 w-4 text-white" />
            </a>
            <a href="https://t.me" target="_blank" rel="noreferrer" className="w-9 h-9 rounded-sm bg-slate-800 hover:bg-[#0088cc] flex items-center justify-center transition-colors">
              <Send className="h-4 w-4 text-white" />
            </a>
          </div>
        </div>

        <div>
          <h4 className="text-sm font-bold uppercase tracking-wider text-white mb-4">Quick Links</h4>
          <ul className="space-y-2 text-sm">
            <li><Link to="/store/shop" className="hover:text-white transition-colors">All Products</Link></li>
            <li><Link to="/store/category/ai-tools" className="hover:text-white transition-colors">AI Tools</Link></li>
            <li><Link to="/store/category/streaming" className="hover:text-white transition-colors">Streaming</Link></li>
            <li><Link to="/store/category/gaming" className="hover:text-white transition-colors">Gaming</Link></li>
            <li><Link to="/store/freepik-downloader" className="hover:text-white transition-colors">Freepik Downloader</Link></li>
            <li><Link to="/store/extension" className="hover:text-white transition-colors">🧩 Browser Extension</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-bold uppercase tracking-wider text-white mb-4">Customer Service</h4>
          <ul className="space-y-2 text-sm">
            <li><Link to="/store/account" className="hover:text-white transition-colors">My Account</Link></li>
            <li><Link to="/store/wallet" className="hover:text-white transition-colors">My Wallet</Link></li>
            <li><Link to="/store/history" className="hover:text-white transition-colors">Order History</Link></li>
            <li><Link to="/store/support" className="hover:text-white transition-colors">Support Center</Link></li>
            <li><Link to="/store/seller/apply" className="hover:text-white transition-colors">Become a Seller</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-bold uppercase tracking-wider text-white mb-4">Contact Us</h4>
          <ul className="space-y-3 text-sm">
            <li className="flex items-start gap-2">
              <Mail className="h-4 w-4 mt-0.5 text-[#ea580c] flex-shrink-0" />
              <span className="text-slate-400">support@aibazaar.com</span>
            </li>
            <li className="flex items-start gap-2">
              <Phone className="h-4 w-4 mt-0.5 text-[#ea580c] flex-shrink-0" />
              <span className="text-slate-400">+880 1XXX-XXXXXX</span>
            </li>
            <li className="flex items-start gap-2">
              <MessageCircle className="h-4 w-4 mt-0.5 text-[#ea580c] flex-shrink-0" />
              <span className="text-slate-400">Live chat available 24/7</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Bottom bar */}
      <div className={`border-t ${isDark ? 'border-slate-800' : 'border-slate-700'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row items-center justify-between gap-3">
          <p className="text-xs text-slate-500">© {new Date().getFullYear()} AI Bazaar. All rights reserved.</p>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <Link to="/store/privacy" className="hover:text-white transition-colors">Privacy Policy</Link>
            <span>·</span>
            <Link to="/store/terms" className="hover:text-white transition-colors">Terms of Service</Link>
            <span>·</span>
            <Link to="/store/refund" className="hover:text-white transition-colors">Refund Policy</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default StoreFooter;

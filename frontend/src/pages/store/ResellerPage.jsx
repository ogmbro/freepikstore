import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, 
  CheckCircle, 
  Users, 
  TrendingUp, 
  Shield, 
  Gift, 
  Zap,
  Star,
  Award,
  Send,
  Loader2,
  BadgeCheck,
  Store,
  ShoppingBag
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const ResellerPage = () => {
  const { theme } = useTheme();
  const { user, isLoggedIn } = useAuth();
  const navigate = useNavigate();
  const isDark = theme === 'dark';
  
  const [loading, setLoading] = useState(false);
  const [applied, setApplied] = useState(false);
  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: '',
    telegram: '',
    experience: '',
    reason: ''
  });

  const benefits = [
    {
      icon: Store,
      title: 'Your Own Mini Website',
      description: 'Get your own branded mini store to showcase and sell your products',
      color: 'from-violet-500 to-purple-500'
    },
    {
      icon: TrendingUp,
      title: 'Sell on Our Platform',
      description: 'List and sell your products directly on Ai Bazaar marketplace',
      color: 'from-blue-500 to-indigo-500'
    },
    {
      icon: Users,
      title: 'Access to Customers',
      description: 'Reach thousands of active buyers on our platform',
      color: 'from-emerald-500 to-teal-500'
    },
    {
      icon: Zap,
      title: 'Easy Product Management',
      description: 'Simple dashboard to add, edit, and manage your products',
      color: 'from-amber-500 to-orange-500'
    },
    {
      icon: Shield,
      title: 'Secure Payments',
      description: 'Get paid securely through our trusted payment system',
      color: 'from-cyan-500 to-blue-500'
    },
    {
      icon: Gift,
      title: 'No Monthly Fees',
      description: 'Start selling for free - only pay commission on sales',
      color: 'from-pink-500 to-rose-500'
    }
  ];

  const tiers = [
    {
      name: 'Starter',
      discount: '10%',
      minOrder: '5,000 BDT',
      features: ['Basic discount', 'Email support', 'Monthly payouts']
    },
    {
      name: 'Pro',
      discount: '25%',
      minOrder: '15,000 BDT',
      features: ['Higher discount', 'Priority support', 'Weekly payouts', 'Early access'],
      popular: true
    },
    {
      name: 'Elite',
      discount: '40%',
      minOrder: '50,000 BDT',
      features: ['Maximum discount', 'Dedicated manager', 'Daily payouts', 'Custom products', 'Verified badge']
    }
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.name || !formData.email || !formData.phone) {
      toast.error('Please fill in all required fields');
      return;
    }

    setLoading(true);
    try {
      await axios.post(`${API_URL}/api/reseller/apply`, {
        ...formData,
        user_id: user?.id || user?.telegram_id
      });
      
      setApplied(true);
      toast.success('Application submitted successfully!');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to submit application');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`min-h-screen ${isDark ? 'bg-gray-950' : 'bg-gray-50'}`}>
      {/* Header */}
      <div className={`sticky top-0 z-50 ${isDark ? 'bg-gray-900/80' : 'bg-white/80'} backdrop-blur-xl border-b ${isDark ? 'border-gray-800' : 'border-gray-200'}`}>
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/store" className={`flex items-center gap-2 ${isDark ? 'text-gray-400 hover:text-white' : 'text-gray-600 hover:text-gray-900'}`}>
            <ArrowLeft className="w-5 h-5" />
            <span>Back to Store</span>
          </Link>
          <div className="flex items-center gap-2">
            <Award className="w-6 h-6 text-violet-500" />
            <span className={`font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>Reseller Program</span>
          </div>
        </div>
      </div>

      {/* Hero Section */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-700" />
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wNSI+PGNpcmNsZSBjeD0iMzAiIGN5PSIzMCIgcj0iMiIvPjwvZz48L2c+PC9zdmc+')] opacity-30" />
        
        <div className="relative max-w-6xl mx-auto px-4 py-16 md:py-24 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/10 backdrop-blur-sm rounded-full text-white/90 text-sm font-medium mb-6">
              <Star className="w-4 h-4" />
              Join 500+ Successful Resellers
            </div>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-white mb-6">
              Become a Reseller
            </h1>
            <p className="text-xl text-white/80 max-w-2xl mx-auto mb-8">
              Get exclusive discounts up to 40%, earn commissions on every sale, and grow your business with Ai Bazaar.
            </p>
            <a 
              href="#apply" 
              className="inline-flex items-center gap-2 px-8 py-4 bg-white text-violet-600 font-bold rounded-xl hover:bg-gray-100 transition-all shadow-lg"
            >
              Apply Now
              <Send className="w-5 h-5" />
            </a>
          </motion.div>
        </div>
      </section>

      {/* Benefits Section */}
      <section className="py-16 md:py-24">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className={`text-3xl md:text-4xl font-bold mb-4 ${isDark ? 'text-white' : 'text-gray-900'}`}>
              Why Become a Reseller?
            </h2>
            <p className={`text-lg ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
              Enjoy exclusive benefits and grow your income
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {benefits.map((benefit, index) => (
              <motion.div
                key={benefit.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className={`p-6 rounded-2xl ${isDark ? 'bg-gray-900' : 'bg-white shadow-lg'}`}
              >
                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${benefit.color} flex items-center justify-center mb-4`}>
                  <benefit.icon className="w-6 h-6 text-white" />
                </div>
                <h3 className={`text-xl font-bold mb-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  {benefit.title}
                </h3>
                <p className={isDark ? 'text-gray-400' : 'text-gray-600'}>
                  {benefit.description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Tiers */}
      <section className={`py-16 md:py-24 ${isDark ? 'bg-gray-900' : 'bg-gray-100'}`}>
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className={`text-3xl md:text-4xl font-bold mb-4 ${isDark ? 'text-white' : 'text-gray-900'}`}>
              Reseller Tiers
            </h2>
            <p className={`text-lg ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
              Choose the tier that fits your business
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {tiers.map((tier, index) => (
              <motion.div
                key={tier.name}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className={`relative p-6 rounded-2xl ${
                  tier.popular 
                    ? 'bg-gradient-to-br from-violet-600 to-purple-600 text-white' 
                    : isDark ? 'bg-gray-800' : 'bg-white shadow-lg'
                }`}
              >
                {tier.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 bg-amber-400 text-amber-900 text-sm font-bold rounded-full">
                    Most Popular
                  </div>
                )}
                <h3 className={`text-2xl font-bold mb-2 ${tier.popular ? 'text-white' : isDark ? 'text-white' : 'text-gray-900'}`}>
                  {tier.name}
                </h3>
                <div className={`text-4xl font-bold mb-1 ${tier.popular ? 'text-white' : 'text-violet-500'}`}>
                  {tier.discount}
                </div>
                <p className={`text-sm mb-4 ${tier.popular ? 'text-white/70' : isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                  Min. order: {tier.minOrder}
                </p>
                <ul className="space-y-3 mb-6">
                  {tier.features.map((feature) => (
                    <li key={feature} className={`flex items-center gap-2 ${tier.popular ? 'text-white/90' : isDark ? 'text-gray-300' : 'text-gray-600'}`}>
                      <CheckCircle className={`w-5 h-5 ${tier.popular ? 'text-emerald-300' : 'text-emerald-500'}`} />
                      {feature}
                    </li>
                  ))}
                </ul>
                <a 
                  href="#apply"
                  className={`block text-center py-3 rounded-xl font-semibold transition-all ${
                    tier.popular 
                      ? 'bg-white text-violet-600 hover:bg-gray-100' 
                      : 'bg-violet-500 text-white hover:bg-violet-600'
                  }`}
                >
                  Apply for {tier.name}
                </a>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Application Form */}
      <section id="apply" className="py-16 md:py-24">
        <div className="max-w-2xl mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className={`text-3xl md:text-4xl font-bold mb-4 ${isDark ? 'text-white' : 'text-gray-900'}`}>
              Apply Now
            </h2>
            <p className={`text-lg ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
              Fill out the form below to join our reseller program
            </p>
          </div>

          {applied ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`p-8 rounded-2xl text-center ${isDark ? 'bg-gray-900' : 'bg-white shadow-lg'}`}
            >
              <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <BadgeCheck className="w-10 h-10 text-emerald-500" />
              </div>
              <h3 className={`text-2xl font-bold mb-4 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                Application Submitted!
              </h3>
              <p className={`mb-6 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                Thank you for your interest! We'll review your application and get back to you within 24-48 hours.
              </p>
              <Link
                to="/store"
                className="inline-flex items-center gap-2 px-6 py-3 bg-violet-500 text-white rounded-xl hover:bg-violet-600 transition-all"
              >
                <ArrowLeft className="w-5 h-5" />
                Back to Store
              </Link>
            </motion.div>
          ) : (
            <motion.form
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              onSubmit={handleSubmit}
              className={`p-8 rounded-2xl ${isDark ? 'bg-gray-900' : 'bg-white shadow-lg'}`}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className={`w-full px-4 py-3 rounded-xl border ${
                      isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                    } focus:outline-none focus:ring-2 focus:ring-violet-500`}
                    placeholder="Your name"
                    required
                  />
                </div>
                <div>
                  <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                    Email *
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className={`w-full px-4 py-3 rounded-xl border ${
                      isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                    } focus:outline-none focus:ring-2 focus:ring-violet-500`}
                    placeholder="you@example.com"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className={`w-full px-4 py-3 rounded-xl border ${
                      isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                    } focus:outline-none focus:ring-2 focus:ring-violet-500`}
                    placeholder="+880 1XXX-XXXXXX"
                    required
                  />
                </div>
                <div>
                  <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                    Telegram Username
                  </label>
                  <input
                    type="text"
                    value={formData.telegram}
                    onChange={(e) => setFormData({ ...formData, telegram: e.target.value })}
                    className={`w-full px-4 py-3 rounded-xl border ${
                      isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                    } focus:outline-none focus:ring-2 focus:ring-violet-500`}
                    placeholder="@username"
                  />
                </div>
              </div>

              <div className="mb-4">
                <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                  Previous Reselling Experience
                </label>
                <select
                  value={formData.experience}
                  onChange={(e) => setFormData({ ...formData, experience: e.target.value })}
                  className={`w-full px-4 py-3 rounded-xl border ${
                    isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                  } focus:outline-none focus:ring-2 focus:ring-violet-500`}
                >
                  <option value="">Select experience level</option>
                  <option value="none">No experience</option>
                  <option value="beginner">Less than 1 year</option>
                  <option value="intermediate">1-3 years</option>
                  <option value="expert">3+ years</option>
                </select>
              </div>

              <div className="mb-6">
                <label className={`block text-sm font-medium mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                  Why do you want to become a reseller?
                </label>
                <textarea
                  value={formData.reason}
                  onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                  rows={4}
                  className={`w-full px-4 py-3 rounded-xl border ${
                    isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                  } focus:outline-none focus:ring-2 focus:ring-violet-500 resize-none`}
                  placeholder="Tell us about yourself and your goals..."
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 bg-gradient-to-r from-violet-500 to-purple-500 text-white font-bold rounded-xl hover:from-violet-600 hover:to-purple-600 disabled:opacity-50 flex items-center justify-center gap-2 transition-all"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <Send className="w-5 h-5" />
                    Submit Application
                  </>
                )}
              </button>

              <p className={`mt-4 text-center text-sm ${isDark ? 'text-gray-500' : 'text-gray-500'}`}>
                By applying, you agree to our terms and conditions
              </p>
            </motion.form>
          )}
        </div>
      </section>

      {/* FAQ Section */}
      <section className={`py-16 ${isDark ? 'bg-gray-900' : 'bg-gray-100'}`}>
        <div className="max-w-4xl mx-auto px-4">
          <h2 className={`text-3xl font-bold text-center mb-12 ${isDark ? 'text-white' : 'text-gray-900'}`}>
            Frequently Asked Questions
          </h2>
          
          <div className="space-y-4">
            {[
              {
                q: 'How do I become a reseller?',
                a: 'Simply fill out the application form above. Our team will review your application and get back to you within 24-48 hours.'
              },
              {
                q: 'What is the minimum order amount?',
                a: 'The minimum order depends on your tier. Starter tier requires 5,000 BDT, Pro tier 15,000 BDT, and Elite tier 50,000 BDT.'
              },
              {
                q: 'How do I receive my commissions?',
                a: 'Commissions are paid according to your tier - monthly for Starter, weekly for Pro, and daily for Elite resellers.'
              },
              {
                q: 'Can I upgrade my tier later?',
                a: 'Yes! As your sales grow, you can apply to upgrade to a higher tier with better benefits.'
              }
            ].map((faq, index) => (
              <div
                key={index}
                className={`p-6 rounded-2xl ${isDark ? 'bg-gray-800' : 'bg-white shadow'}`}
              >
                <h3 className={`text-lg font-semibold mb-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  {faq.q}
                </h3>
                <p className={isDark ? 'text-gray-400' : 'text-gray-600'}>
                  {faq.a}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

export default ResellerPage;

import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import ProductCard from '../../components/store/ProductCard';
import { 
  Sparkles, Tv, Gamepad2, Shield, BookOpen, Code,
  ArrowRight, Zap, Clock, Headphones, ChevronRight
} from 'lucide-react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const categories = [
  { id: 'ai-tools', name: 'AI Tools', icon: Sparkles, color: 'from-purple-500 to-pink-500', desc: 'ChatGPT, Freepik, Midjourney & more' },
  { id: 'streaming', name: 'Streaming', icon: Tv, color: 'from-red-500 to-orange-500', desc: 'Netflix, Spotify, Disney+ & more' },
  { id: 'gaming', name: 'Gaming', icon: Gamepad2, color: 'from-green-500 to-emerald-500', desc: 'Steam, Xbox, PlayStation & more' },
  { id: 'vpn', name: 'VPN & Security', icon: Shield, color: 'from-blue-500 to-cyan-500', desc: 'NordVPN, ExpressVPN & more' },
  { id: 'education', name: 'Education', icon: BookOpen, color: 'from-amber-500 to-yellow-500', desc: 'Coursera, Udemy, Skillshare & more' },
  { id: 'software', name: 'Software', icon: Code, color: 'from-indigo-500 to-violet-500', desc: 'Adobe, Microsoft, Canva & more' },
];

const features = [
  { icon: Zap, title: 'Instant Delivery', desc: 'Get your product within seconds' },
  { icon: Clock, title: '24/7 Available', desc: 'Shop anytime, anywhere' },
  { icon: Headphones, title: 'Support', desc: 'Telegram support available' },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 }
};

const HomePage = () => {
  const { theme } = useTheme();
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchFeaturedProducts();
  }, []);

  const fetchFeaturedProducts = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/store/products/featured`);
      setFeaturedProducts(response.data.products || []);
    } catch (error) {
      console.error('Error fetching featured products:', error);
      setFeaturedProducts([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="overflow-hidden">
      {/* Hero Section */}
      <section className={`relative py-16 sm:py-24 lg:py-32 ${theme === 'light' ? 'bg-gradient-to-br from-blue-50 via-white to-purple-50' : 'bg-gradient-to-br from-gray-900 via-gray-950 to-blue-950'}`}>
        <div className="absolute inset-0 overflow-hidden">
          <div className={`absolute -top-40 -right-40 w-80 h-80 rounded-full blur-3xl ${theme === 'light' ? 'bg-blue-200/50' : 'bg-blue-500/10'}`} />
          <div className={`absolute -bottom-40 -left-40 w-80 h-80 rounded-full blur-3xl ${theme === 'light' ? 'bg-purple-200/50' : 'bg-purple-500/10'}`} />
        </div>
        
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.2 }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full mb-6 ${theme === 'light' ? 'bg-blue-100 text-blue-700' : 'bg-blue-500/20 text-blue-400'}`}
            >
              <Sparkles className="h-4 w-4" />
              <span className="text-sm font-medium">Premium Digital Marketplace</span>
            </motion.div>
            
            <h1 className={`text-4xl sm:text-5xl lg:text-6xl font-bold mb-6 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Welcome to{' '}
              <span className="bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                AI Bazaar
              </span>
            </h1>
            
            <p className={`text-base sm:text-lg max-w-2xl mx-auto mb-8 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
              Your one-stop marketplace for premium AI tools, streaming services, gaming accounts, and digital products at unbeatable prices.
            </p>
            
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                to="/store/shop"
                className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-xl font-semibold transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-xl"
              >
                Browse Products
                <ArrowRight className="h-5 w-5" />
              </Link>
              <Link
                to="/store/category/ai-tools"
                className={`inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl font-semibold transition-all duration-300 ${theme === 'light' ? 'bg-white text-gray-700 hover:bg-gray-100 shadow-md' : 'bg-gray-800 text-white hover:bg-gray-700'}`}
              >
                <Sparkles className="h-5 w-5" />
                AI Tools
              </Link>
            </div>
          </motion.div>

          {/* Features */}
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="mt-16 grid grid-cols-1 sm:grid-cols-3 gap-6"
          >
            {features.map((feature, index) => (
              <motion.div
                key={index}
                variants={itemVariants}
                className={`flex items-center gap-4 p-4 rounded-xl ${theme === 'light' ? 'bg-white/80 backdrop-blur-sm shadow-sm' : 'bg-gray-800/50 backdrop-blur-sm'}`}
              >
                <div className={`p-3 rounded-lg ${theme === 'light' ? 'bg-blue-100' : 'bg-blue-500/20'}`}>
                  <feature.icon className={`h-6 w-6 ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`} />
                </div>
                <div>
                  <h3 className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>{feature.title}</h3>
                  <p className={`text-sm ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>{feature.desc}</p>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Categories Section */}
      <section className={`py-16 sm:py-20 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-12"
          >
            <h2 className={`text-2xl sm:text-3xl font-bold mb-4 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Browse Categories
            </h2>
            <p className={`text-base max-w-xl mx-auto ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
              Explore our wide range of digital products across various categories
            </p>
          </motion.div>

          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4"
          >
            {categories.map((category) => (
              <motion.div key={category.id} variants={itemVariants}>
                <Link
                  to={`/store/category/${category.id}`}
                  className={`group block p-6 rounded-2xl transition-all duration-300 transform hover:scale-105 ${theme === 'light' ? 'bg-gray-50 hover:bg-white hover:shadow-xl' : 'bg-gray-800 hover:bg-gray-750 hover:shadow-2xl'}`}
                >
                  <div className={`w-14 h-14 mx-auto mb-4 rounded-xl bg-gradient-to-br ${category.color} flex items-center justify-center shadow-lg`}>
                    <category.icon className="h-7 w-7 text-white" />
                  </div>
                  <h3 className={`font-semibold text-center mb-1 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                    {category.name}
                  </h3>
                  <p className={`text-xs text-center line-clamp-2 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                    {category.desc}
                  </p>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Featured Products Section */}
      <section className={`py-16 sm:py-20 ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-950'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-12 gap-4"
          >
            <div>
              <h2 className={`text-2xl sm:text-3xl font-bold mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                Featured Products
              </h2>
              <p className={`text-base ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                Hot deals and popular items
              </p>
            </div>
            <Link
              to="/store/shop"
              className={`inline-flex items-center gap-2 font-medium transition-colors ${theme === 'light' ? 'text-blue-600 hover:text-blue-700' : 'text-blue-400 hover:text-blue-300'}`}
            >
              View All
              <ChevronRight className="h-4 w-4" />
            </Link>
          </motion.div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[...Array(4)].map((_, i) => (
                <div
                  key={i}
                  className={`animate-pulse rounded-xl h-72 ${theme === 'light' ? 'bg-gray-200' : 'bg-gray-800'}`}
                />
              ))}
            </div>
          ) : featuredProducts.length > 0 ? (
            <motion.div
              variants={containerVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
            >
              {featuredProducts.slice(0, 8).map((product) => (
                <motion.div key={product.id} variants={itemVariants}>
                  <ProductCard product={product} />
                </motion.div>
              ))}
            </motion.div>
          ) : (
            <div className={`text-center py-12 rounded-xl ${theme === 'light' ? 'bg-white' : 'bg-gray-800'}`}>
              <Sparkles className={`h-12 w-12 mx-auto mb-4 ${theme === 'light' ? 'text-gray-400' : 'text-gray-600'}`} />
              <p className={theme === 'light' ? 'text-gray-600' : 'text-gray-400'}>
                No featured products available at the moment
              </p>
            </div>
          )}
        </div>
      </section>

      {/* CTA Section */}
      <section className={`py-16 sm:py-20 ${theme === 'light' ? 'bg-gradient-to-r from-blue-600 to-purple-600' : 'bg-gradient-to-r from-blue-800 to-purple-800'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white mb-4">
              Ready to Get Started?
            </h2>
            <p className="text-base text-blue-100 max-w-xl mx-auto mb-8">
              Join thousands of satisfied customers and get instant access to premium digital products.
            </p>
            <Link
              to="/store/register"
              className="inline-flex items-center gap-2 px-8 py-4 bg-white text-blue-600 rounded-xl font-semibold transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-xl"
            >
              Create Free Account
              <ArrowRight className="h-5 w-5" />
            </Link>
          </motion.div>
        </div>
      </section>
    </div>
  );
};

export default HomePage;

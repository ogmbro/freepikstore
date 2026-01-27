import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import ProductCard from '../../components/store/ProductCard';
import { ChevronRight, Loader2, Sparkles, Tv, Gamepad2, Shield, BookOpen, Code } from 'lucide-react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const categoryMeta = {
  'ai-tools': { 
    name: 'AI Tools', 
    icon: Sparkles, 
    color: 'from-purple-500 to-pink-500',
    description: 'Premium AI tools and services including ChatGPT, Freepik, Midjourney, and more creative AI platforms.'
  },
  'streaming': { 
    name: 'Streaming', 
    icon: Tv, 
    color: 'from-red-500 to-orange-500',
    description: 'Stream your favorite content with premium accounts for Netflix, Spotify, Disney+, and other platforms.'
  },
  'gaming': { 
    name: 'Gaming', 
    icon: Gamepad2, 
    color: 'from-green-500 to-emerald-500',
    description: 'Level up your gaming with accounts for Steam, Xbox Game Pass, PlayStation Plus, and more.'
  },
  'vpn': { 
    name: 'VPN & Security', 
    icon: Shield, 
    color: 'from-blue-500 to-cyan-500',
    description: 'Protect your online privacy with premium VPN services like NordVPN, ExpressVPN, and Surfshark.'
  },
  'education': { 
    name: 'Education', 
    icon: BookOpen, 
    color: 'from-amber-500 to-yellow-500',
    description: 'Expand your knowledge with premium learning platforms like Coursera, Udemy, and Skillshare.'
  },
  'software': { 
    name: 'Software', 
    icon: Code, 
    color: 'from-indigo-500 to-violet-500',
    description: 'Get premium software licenses for Adobe Creative Cloud, Microsoft 365, Canva Pro, and more.'
  },
};

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05 }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 }
};

const CategoryPage = () => {
  const { theme } = useTheme();
  const { categoryId } = useParams();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const category = categoryMeta[categoryId] || { 
    name: categoryId?.replace('-', ' ') || 'Products', 
    icon: Sparkles, 
    color: 'from-gray-500 to-gray-600',
    description: 'Browse our collection of premium digital products.'
  };
  const CategoryIcon = category.icon;

  useEffect(() => {
    fetchProducts();
  }, [categoryId]);

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${API_URL}/api/store/products?category=${categoryId}`);
      setProducts(response.data.products || []);
    } catch (error) {
      console.error('Error fetching products:', error);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-950'}`}>
      {/* Hero Header */}
      <div className={`relative py-12 sm:py-16 overflow-hidden ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}>
        <div className={`absolute inset-0 bg-gradient-to-br ${category.color} opacity-10`} />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Breadcrumb */}
          <nav className="flex items-center gap-2 text-sm mb-6">
            <Link 
              to="/store" 
              className={theme === 'light' ? 'text-gray-500 hover:text-gray-700' : 'text-gray-400 hover:text-white'}
            >
              Home
            </Link>
            <ChevronRight className="h-4 w-4 text-gray-400" />
            <Link 
              to="/store/shop" 
              className={theme === 'light' ? 'text-gray-500 hover:text-gray-700' : 'text-gray-400 hover:text-white'}
            >
              Shop
            </Link>
            <ChevronRight className="h-4 w-4 text-gray-400" />
            <span className={theme === 'light' ? 'text-gray-900' : 'text-white'}>
              {category.name}
            </span>
          </nav>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col sm:flex-row items-start sm:items-center gap-6"
          >
            <div className={`w-20 h-20 rounded-2xl bg-gradient-to-br ${category.color} flex items-center justify-center shadow-lg`}>
              <CategoryIcon className="h-10 w-10 text-white" />
            </div>
            <div>
              <h1 className={`text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                {category.name}
              </h1>
              <p className={`text-base max-w-2xl ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                {category.description}
              </p>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Products Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className={`h-8 w-8 animate-spin ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`} />
          </div>
        ) : products.length > 0 ? (
          <>
            <p className={`mb-6 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
              Showing {products.length} product{products.length !== 1 ? 's' : ''}
            </p>
            <motion.div
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
            >
              {products.map((product) => (
                <motion.div key={product.id} variants={itemVariants}>
                  <ProductCard product={product} />
                </motion.div>
              ))}
            </motion.div>
          </>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`text-center py-20 rounded-2xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            <CategoryIcon className={`h-16 w-16 mx-auto mb-4 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
            <h3 className={`text-xl font-semibold mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              No products available
            </h3>
            <p className={`mb-6 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
              Products in this category will appear here soon
            </p>
            <Link
              to="/store/shop"
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors"
            >
              Browse All Products
            </Link>
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default CategoryPage;

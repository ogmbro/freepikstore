import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { 
  ChevronLeft, Store, Package, ShoppingCart, MessageCircle,
  Loader2, AlertCircle, Shield, Clock, Phone, Send
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const SellerStorePage = () => {
  const { shopSlug } = useParams();
  const { theme } = useTheme();
  const { user, isLoggedIn } = useAuth();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [seller, setSeller] = useState(null);
  const [products, setProducts] = useState([]);

  useEffect(() => {
    loadStore();
  }, [shopSlug]);

  const loadStore = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/store/seller/${shopSlug}`);
      setSeller(res.data.seller);
      setProducts(res.data.products || []);
    } catch (error) {
      console.error('Error loading store:', error);
      if (error.response?.status === 404) {
        toast.error('Store not found');
      }
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
        <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
      </div>
    );
  }

  if (!seller) {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
        <Store className={`w-16 h-16 mb-4 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
        <h2 className={`text-xl font-semibold mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
          Store Not Found
        </h2>
        <p className={`mb-4 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
          This store doesn't exist or has been deactivated.
        </p>
        <Link to="/store" className="text-emerald-500 hover:underline">
          Go to Homepage
        </Link>
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
      <div className="max-w-4xl mx-auto pb-20">
        {/* Header */}
        <div className={`sticky top-0 z-10 px-4 py-4 flex items-center gap-4 ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
          <button onClick={() => navigate('/store')} className={`p-2 -ml-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className={`text-lg font-semibold truncate ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            {seller.shop_name}
          </h1>
        </div>

        {/* Store Header Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mx-4 mb-6 rounded-2xl overflow-hidden ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
        >
          <div className="bg-gradient-to-r from-emerald-500 to-teal-500 h-24"></div>
          <div className="px-6 pb-6 -mt-12">
            <div className="flex items-end gap-4">
              <div className="w-24 h-24 rounded-2xl overflow-hidden border-4 border-white dark:border-gray-900 bg-white">
                {seller.shop_logo ? (
                  <img 
                    src={`${API_URL}${seller.shop_logo}`} 
                    alt={seller.shop_name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className={`w-full h-full flex items-center justify-center ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-800'}`}>
                    <Store className="w-10 h-10 text-emerald-500" />
                  </div>
                )}
              </div>
              <div className="flex-1 pb-2">
                <h2 className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  {seller.shop_name}
                </h2>
                <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  {seller.total_sold || 0} items sold
                </p>
              </div>
            </div>
            
            {/* Contact Buttons */}
            <div className="flex gap-3 mt-4">
              {seller.whatsapp_number && (
                <a
                  href={`https://wa.me/${seller.whatsapp_number.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-green-500 hover:bg-green-600 text-white text-sm font-medium rounded-xl transition-colors"
                  data-testid="whatsapp-btn"
                >
                  <Phone className="w-4 h-4" />
                  WhatsApp
                </a>
              )}
              {seller.telegram_username && (
                <a
                  href={`https://t.me/${seller.telegram_username}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded-xl transition-colors"
                  data-testid="telegram-btn"
                >
                  <Send className="w-4 h-4" />
                  Telegram
                </a>
              )}
            </div>
          </div>
        </motion.div>

        {/* Products */}
        <div className="px-4">
          <h3 className={`text-lg font-semibold mb-4 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            Products ({products.length})
          </h3>
          
          {products.length === 0 ? (
            <div className={`text-center py-12 rounded-2xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}>
              <Package className={`w-12 h-12 mx-auto mb-4 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
              <p className={`${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                No products available yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {products.map((product, index) => (
                <motion.div
                  key={product.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                >
                  <Link
                    to={`/store/shop/${shopSlug}/product/${product.id}`}
                    className={`block rounded-2xl overflow-hidden ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
                    data-testid={`product-card-${product.id}`}
                  >
                    <div className={`aspect-square ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-800'}`}>
                      {product.image_url ? (
                        <img 
                          src={`${API_URL}${product.image_url}`}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Package className={`w-12 h-12 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <h4 className={`font-medium text-sm truncate ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                        {product.name}
                      </h4>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-emerald-500 font-bold">৳{product.price}</span>
                        <span className={`text-xs ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                          {product.stock_count || 0} left
                        </span>
                      </div>
                      {product.warranty_days > 0 && (
                        <div className="flex items-center gap-1 mt-2">
                          <Shield className="w-3 h-3 text-blue-500" />
                          <span className={`text-xs ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                            {product.warranty_days} days warranty
                          </span>
                        </div>
                      )}
                    </div>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SellerStorePage;

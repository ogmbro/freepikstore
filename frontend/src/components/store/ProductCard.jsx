import { useTheme } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';
import { Link } from 'react-router-dom';
import { ShoppingCart, Check, Star } from 'lucide-react';
import { toast } from 'sonner';

const ProductCard = ({ product }) => {
  const { theme } = useTheme();
  const { addToCart, cart } = useCart();

  const isInCart = cart.some(item => item.id === product.id);

  const formatCredits = (credits) => {
    if (credits >= 1000000) {
      const m = credits / 1000000;
      return m % 1 === 0 ? `${m}M` : `${m.toFixed(1)}M`;
    } else if (credits >= 1000) {
      const k = credits / 1000;
      return k % 1 === 0 ? `${k}k` : `${k.toFixed(1)}k`;
    }
    return credits;
  };

  const handleAddToCart = (e) => {
    e.preventDefault();
    addToCart(product);
    toast.success(`${product.name || product.email} added to cart!`);
  };

  const getCategoryColor = (category) => {
    const colors = {
      'ai-tools': 'bg-purple-100 text-purple-700',
      'streaming': 'bg-red-100 text-red-700',
      'gaming': 'bg-green-100 text-green-700',
      'software': 'bg-blue-100 text-blue-700',
      'vpn': 'bg-orange-100 text-orange-700',
      'education': 'bg-cyan-100 text-cyan-700',
    };
    return colors[category] || 'bg-gray-100 text-gray-700';
  };

  return (
    <div
      className={`group rounded-xl overflow-hidden transition-all duration-300 hover:shadow-xl ${
        theme === 'light'
          ? 'bg-white border border-gray-200 hover:border-blue-300'
          : 'bg-gray-800 border border-gray-700 hover:border-blue-500'
      }`}
    >
      {/* Product Image/Icon */}
      <div className={`relative h-40 ${theme === 'light' ? 'bg-gradient-to-br from-blue-50 to-purple-50' : 'bg-gradient-to-br from-blue-900/30 to-purple-900/30'} flex items-center justify-center`}>
        {product.image ? (
          <img src={product.image} alt={product.name} className="h-20 w-20 object-contain" />
        ) : (
          <div className={`text-4xl font-bold ${theme === 'light' ? 'text-blue-600' : 'text-blue-400'}`}>
            {product.plan?.charAt(0) || product.name?.charAt(0) || 'P'}
          </div>
        )}
        
        {/* Category Badge */}
        {product.category && (
          <span className={`absolute top-3 left-3 px-2 py-1 rounded-full text-xs font-medium ${getCategoryColor(product.category)}`}>
            {product.category.replace('-', ' ')}
          </span>
        )}

        {/* Account Type Badge */}
        {product.account_type && product.account_type !== 'Individual' && (
          <span className="absolute top-3 right-3 px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-700">
            👥 {product.account_type}
          </span>
        )}
      </div>

      {/* Product Info */}
      <div className="p-4">
        <h3 className={`font-semibold mb-1 truncate ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
          {product.name || product.plan || 'Premium Account'}
        </h3>
        
        <p className={`text-sm mb-3 truncate ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
          {product.email || product.description || 'Digital Product'}
        </p>

        {/* Credits */}
        {product.credits && (
          <div className="flex items-center mb-3">
            <Star className={`h-4 w-4 mr-1 ${theme === 'light' ? 'text-yellow-500' : 'text-yellow-400'}`} />
            <span className={`text-sm font-medium ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
              {formatCredits(product.credits)} Credits
            </span>
          </div>
        )}

        {/* Price and Action */}
        <div className="flex items-center justify-between">
          <div>
            <span className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              ৳{product.price?.toFixed(0) || '0'}
            </span>
            {product.originalPrice && product.originalPrice > product.price && (
              <span className={`ml-2 text-sm line-through ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`}>
                ৳{product.originalPrice}
              </span>
            )}
          </div>

          <button
            onClick={handleAddToCart}
            disabled={isInCart}
            className={`p-2 rounded-lg transition-colors ${
              isInCart
                ? 'bg-green-100 text-green-600 cursor-default'
                : 'bg-blue-600 hover:bg-blue-700 text-white'
            }`}
          >
            {isInCart ? (
              <Check className="h-5 w-5" />
            ) : (
              <ShoppingCart className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProductCard;

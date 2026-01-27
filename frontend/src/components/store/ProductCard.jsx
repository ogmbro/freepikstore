import { Link } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';
import { ShoppingCart, Star, Check } from 'lucide-react';
import { toast } from 'sonner';

const ProductCard = ({ product, compact = false }) => {
  const { theme } = useTheme();
  const { addToCart, isInCart } = useCart();

  const handleAddToCart = (e) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (isInCart(product.id)) {
      toast.info('Already in cart');
      return;
    }
    
    addToCart({
      id: product.id,
      name: product.name || product.plan,
      email: product.email,
      price: product.price,
      credits: product.credits,
      image: product.image
    });
    toast.success('Added to cart');
  };

  const formatCredits = (credits) => {
    if (!credits) return null;
    if (credits >= 1000000) return `${(credits / 1000000).toFixed(1)}M`;
    if (credits >= 1000) return `${(credits / 1000).toFixed(0)}k`;
    return credits;
  };

  const inCart = isInCart(product.id);

  return (
    <Link
      to={`/store/product/${product.id}`}
      className={`block rounded-2xl overflow-hidden transition-all hover:scale-[1.02] ${
        theme === 'light' 
          ? 'bg-white hover:shadow-lg' 
          : 'bg-gray-900 hover:bg-gray-800'
      }`}
    >
      {/* Image/Icon Area */}
      <div className={`relative ${compact ? 'h-28' : 'h-36'} ${
        theme === 'light' 
          ? 'bg-gradient-to-br from-gray-100 to-gray-50' 
          : 'bg-gradient-to-br from-gray-800 to-gray-900'
      } flex items-center justify-center`}>
        {product.image ? (
          <img 
            src={product.image.startsWith('/api') ? `${process.env.REACT_APP_BACKEND_URL}${product.image}` : product.image} 
            alt={product.name} 
            className="h-16 w-16 object-contain"
          />
        ) : (
          <div className={`w-16 h-16 rounded-2xl flex items-center justify-center ${
            theme === 'light' ? 'bg-violet-100' : 'bg-violet-500/20'
          }`}>
            <span className={`text-2xl font-bold ${
              theme === 'light' ? 'text-violet-600' : 'text-violet-400'
            }`}>
              {(product.name || product.plan || 'P').charAt(0)}
            </span>
          </div>
        )}

        {/* Badge */}
        {product.account_type && (
          <span className={`absolute top-2 left-2 px-2 py-1 rounded-lg text-xs font-medium ${
            product.account_type === 'Team Owner'
              ? 'bg-emerald-500 text-white'
              : 'bg-blue-500 text-white'
          }`}>
            {product.account_type === 'Team Owner' ? 'Team' : product.account_type}
          </span>
        )}

        {/* Discount Badge */}
        {product.original_price && product.original_price > product.price && (
          <span className="absolute top-2 right-2 px-2 py-1 rounded-lg text-xs font-medium bg-rose-500 text-white">
            -{Math.round((1 - product.price / product.original_price) * 100)}%
          </span>
        )}
      </div>

      {/* Content */}
      <div className={`p-4 ${compact ? 'p-3' : 'p-4'}`}>
        <h3 className={`font-semibold truncate mb-1 ${compact ? 'text-sm' : ''} ${
          theme === 'light' ? 'text-gray-900' : 'text-white'
        }`}>
          {product.name || product.plan || 'Premium Account'}
        </h3>

        {product.email && (
          <p className={`text-xs truncate mb-2 ${
            theme === 'light' ? 'text-gray-500' : 'text-gray-400'
          }`}>
            {product.email}
          </p>
        )}

        {product.credits && (
          <div className="flex items-center gap-1 mb-2">
            <Star className={`h-3.5 w-3.5 ${theme === 'light' ? 'text-amber-500' : 'text-amber-400'}`} />
            <span className={`text-xs ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
              {formatCredits(product.credits)} credits
            </span>
          </div>
        )}

        <div className="flex items-center justify-between mt-3">
          <div>
            <span className={`text-lg font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              ৳{product.price?.toFixed(0)}
            </span>
            {product.original_price && product.original_price > product.price && (
              <span className={`ml-2 text-sm line-through ${
                theme === 'light' ? 'text-gray-400' : 'text-gray-500'
              }`}>
                ৳{product.original_price?.toFixed(0)}
              </span>
            )}
          </div>

          <button
            onClick={handleAddToCart}
            className={`p-2.5 rounded-xl transition-all ${
              inCart
                ? 'bg-emerald-500 text-white'
                : theme === 'light'
                  ? 'bg-violet-100 text-violet-600 hover:bg-violet-600 hover:text-white'
                  : 'bg-violet-500/20 text-violet-400 hover:bg-violet-500 hover:text-white'
            }`}
          >
            {inCart ? <Check className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </Link>
  );
};

export default ProductCard;

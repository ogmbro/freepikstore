import { Link } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';
import { ShoppingCart, Star, Check, Package, FolderOpen } from 'lucide-react';
import { toast } from 'sonner';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const ProductCard = ({ product, compact = false }) => {
  const { theme } = useTheme();
  const { addToCart, isInCart } = useCart();
  const isDark = theme === 'dark';

  // This is now a folder/product type, not individual stock
  const isFolder = product.stock_count !== undefined;

  const handleAddToCart = (e) => {
    e.preventDefault();
    e.stopPropagation();
    
    // For folders, navigate to detail page instead
    if (isFolder) {
      return;
    }
    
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
      image: product.image_url || product.image
    });
    toast.success('Added to cart');
  };

  const formatCredits = (credits) => {
    if (!credits) return null;
    if (credits >= 1000000) return `${(credits / 1000000).toFixed(1)}M`;
    if (credits >= 1000) return `${(credits / 1000).toFixed(0)}k`;
    return credits;
  };

  const inCart = !isFolder && isInCart(product.id);
  const price = product.min_price || product.price || product.base_price || 0;
  const hasStock = product.stock_count > 0;

  return (
    <Link
      to={isFolder ? `/store/product/${product.id}` : '#'}
      onClick={!isFolder ? handleAddToCart : undefined}
      className={`group block rounded-2xl overflow-hidden transition-all duration-300 ${
        isDark 
          ? 'bg-white/[0.03] hover:bg-white/[0.06] border border-white/5 hover:border-white/10' 
          : 'bg-white hover:shadow-xl border border-slate-200/50 hover:border-slate-300'
      }`}
      data-testid={`product-card-${product.id}`}
    >
      {/* Image Area */}
      <div className={`relative h-48 sm:h-44 ${
        isDark 
          ? 'bg-gradient-to-br from-slate-800/50 to-slate-900/50' 
          : 'bg-gradient-to-br from-slate-50 to-white'
      } overflow-hidden`}>
        {product.image_url || product.image ? (
          <img 
            src={(product.image_url || product.image).startsWith('/api') 
              ? `${API_URL}${product.image_url || product.image}` 
              : (product.image_url || product.image)} 
            alt={product.name} 
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className={`w-full h-full flex items-center justify-center ${
            isDark ? 'bg-violet-500/10' : 'bg-violet-50'
          }`}>
            <FolderOpen className={`h-16 w-16 ${isDark ? 'text-violet-400' : 'text-violet-500'}`} />
          </div>
        )}

        {/* Stock Badge */}
        {isFolder && (
          <span className={`absolute top-3 right-3 px-2.5 py-1 rounded-lg text-xs font-semibold backdrop-blur-sm ${
            hasStock 
              ? 'bg-emerald-500/90 text-white' 
              : 'bg-rose-500/90 text-white'
          }`}>
            {hasStock ? `${product.stock_count} in stock` : 'Out of stock'}
          </span>
        )}

        {/* Featured Badge */}
        {product.featured && (
          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500/90 text-white backdrop-blur-sm flex items-center gap-1">
            <Star className="h-3 w-3" /> Featured
          </span>
        )}
      </div>

      {/* Content */}
      <div className="p-4 sm:p-4">
        <h3 className={`font-semibold truncate text-lg sm:text-base ${
          isDark ? 'text-white' : 'text-slate-900'
        }`}>
          {product.name || product.plan || 'Premium Account'}
        </h3>

        {product.description && (
          <p className={`text-sm sm:text-xs truncate mt-1 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            {product.description}
          </p>
        )}

        {product.credits && (
          <div className="flex items-center gap-1.5 mt-2">
            <Star className={`h-4 w-4 sm:h-3.5 sm:w-3.5 ${isDark ? 'text-amber-400' : 'text-amber-500'}`} />
            <span className={`text-sm sm:text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {formatCredits(product.credits)} credits
            </span>
          </div>
        )}

        <div className="flex items-center justify-between mt-4">
          <div className="flex flex-col">
            {/* Show reseller price if available */}
            {product.reseller_price ? (
              <>
                <div className="flex items-baseline gap-2">
                  <span className={`text-xl sm:text-lg font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                    ৳{product.reseller_price?.toFixed(0)}
                  </span>
                  <span className={`text-sm sm:text-xs line-through ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                    ৳{price?.toFixed(0)}
                  </span>
                </div>
                <span className={`text-xs ${isDark ? 'text-violet-400' : 'text-violet-600'}`}>
                  Reseller Price
                </span>
              </>
            ) : product.min_price !== product.max_price && product.max_price ? (
              <div className="flex items-baseline gap-1">
                <span className={`text-xl sm:text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  ৳{price?.toFixed(0)}
                </span>
                <span className={`text-sm sm:text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                  - ৳{product.max_price?.toFixed(0)}
                </span>
              </div>
            ) : (
              <span className={`text-xl sm:text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                ৳{price?.toFixed(0)}
              </span>
            )}
          </div>

          {isFolder ? (
            <div className={`px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200 ${
              hasStock
                ? isDark
                  ? 'bg-violet-500/20 text-violet-400 group-hover:bg-violet-500 group-hover:text-white'
                  : 'bg-violet-100 text-violet-600 group-hover:bg-violet-500 group-hover:text-white'
                : isDark
                  ? 'bg-zinc-800 text-zinc-500'
                  : 'bg-slate-100 text-slate-400'
            }`}>
              {hasStock ? 'View' : 'Sold Out'}
            </div>
          ) : (
            <button
              onClick={handleAddToCart}
              className={`p-2.5 rounded-xl transition-all duration-200 ${
                inCart
                  ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/25'
                  : isDark
                    ? 'bg-violet-500/20 text-violet-400 hover:bg-violet-500 hover:text-white hover:shadow-lg hover:shadow-violet-500/25'
                    : 'bg-violet-100 text-violet-600 hover:bg-violet-500 hover:text-white hover:shadow-lg hover:shadow-violet-500/25'
              }`}
              data-testid={`add-to-cart-${product.id}`}
            >
              {inCart ? <Check className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>
    </Link>
  );
};

export default ProductCard;

import { Link } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';
import { ShoppingCart, Star, Check, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

const ProductCard = ({ product, compact = false }) => {
  const { theme } = useTheme();
  const { addToCart, isInCart } = useCart();
  const isDark = theme === 'dark';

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
  const hasDiscount = product.original_price && product.original_price > product.price;
  const discountPercent = hasDiscount ? Math.round((1 - product.price / product.original_price) * 100) : 0;

  return (
    <Link
      to={`/store/product/${product.id}`}
      className={`group block rounded-2xl overflow-hidden transition-all duration-300 ${
        isDark 
          ? 'bg-white/[0.03] hover:bg-white/[0.06] border border-white/5 hover:border-white/10' 
          : 'bg-white hover:shadow-xl border border-slate-200/50 hover:border-slate-300'
      }`}
      data-testid={`product-card-${product.id}`}
    >
      {/* Image Area */}
      <div className={`relative ${compact ? 'h-32' : 'h-40'} ${
        isDark 
          ? 'bg-gradient-to-br from-slate-800/50 to-slate-900/50' 
          : 'bg-gradient-to-br from-slate-100 to-slate-50'
      } flex items-center justify-center overflow-hidden`}>
        {product.image ? (
          <img 
            src={product.image.startsWith('/api') ? `${process.env.REACT_APP_BACKEND_URL}${product.image}` : product.image} 
            alt={product.name} 
            className="h-20 w-20 object-contain group-hover:scale-110 transition-transform duration-300"
          />
        ) : (
          <div className={`w-16 h-16 rounded-2xl flex items-center justify-center ${
            isDark ? 'bg-violet-500/20' : 'bg-violet-100'
          }`}>
            <Sparkles className={`h-8 w-8 ${isDark ? 'text-violet-400' : 'text-violet-500'}`} />
          </div>
        )}

        {/* Badge - Account Type */}
        {product.account_type && (
          <span className={`absolute top-3 left-3 px-2.5 py-1 rounded-lg text-xs font-semibold ${
            product.account_type === 'Team Owner'
              ? 'bg-emerald-500/90 text-white backdrop-blur-sm'
              : 'bg-blue-500/90 text-white backdrop-blur-sm'
          }`}>
            {product.account_type === 'Team Owner' ? 'Team' : product.account_type}
          </span>
        )}

        {/* Discount Badge */}
        {hasDiscount && (
          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-500/90 text-white backdrop-blur-sm">
            -{discountPercent}%
          </span>
        )}
      </div>

      {/* Content */}
      <div className={`${compact ? 'p-3' : 'p-4'}`}>
        <h3 className={`font-semibold truncate ${compact ? 'text-sm' : 'text-base'} ${
          isDark ? 'text-white' : 'text-slate-900'
        }`}>
          {product.name || product.plan || 'Premium Account'}
        </h3>

        {product.email && (
          <p className={`text-xs truncate mt-1 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            {product.email}
          </p>
        )}

        {product.credits && (
          <div className="flex items-center gap-1.5 mt-2">
            <Star className={`h-3.5 w-3.5 ${isDark ? 'text-amber-400' : 'text-amber-500'}`} />
            <span className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {formatCredits(product.credits)} credits
            </span>
          </div>
        )}

        <div className="flex items-center justify-between mt-4">
          <div className="flex items-baseline gap-2">
            <span className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              ৳{product.price?.toFixed(0)}
            </span>
            {hasDiscount && (
              <span className={`text-sm line-through ${isDark ? 'text-slate-600' : 'text-slate-400'}`}>
                ৳{product.original_price?.toFixed(0)}
              </span>
            )}
          </div>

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
        </div>
      </div>
    </Link>
  );
};

export default ProductCard;

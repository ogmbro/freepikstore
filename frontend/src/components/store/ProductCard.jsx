import { Link } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';
import { ShoppingCart, Check, FolderOpen, Zap } from 'lucide-react';
import { toast } from 'sonner';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const ProductCard = ({ product }) => {
  const { theme } = useTheme();
  const { addToCart, isInCart } = useCart();
  const isDark = theme === 'dark';

  const isFolder = product.stock_count !== undefined;
  const inCart = !isFolder && isInCart(product.id);
  const price = product.min_price || product.price || product.base_price || 0;
  const hasStock = isFolder ? product.stock_count > 0 : true;

  const handleAddToCart = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isFolder) return;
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
      image: product.image_url || product.image,
    });
    toast.success('Added to cart');
  };

  const imageSrc = product.image_url || product.image;
  const resolvedSrc = imageSrc && imageSrc.startsWith('/api')
    ? `${API_URL}${imageSrc}`
    : imageSrc;

  // WooCommerce/Laravel-style commercial palette
  const surface = isDark ? 'bg-slate-900' : 'bg-white';
  const border = isDark ? 'border-slate-800' : 'border-slate-200';
  const hoverBorder = isDark ? 'hover:border-blue-500' : 'hover:border-[#0f4c81]';
  const title = isDark ? 'text-slate-100' : 'text-slate-900';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const priceColor = isDark ? 'text-blue-400' : 'text-[#0f4c81]';
  const ctaBg = hasStock
    ? 'bg-[#ea580c] hover:bg-[#c2410c] text-white'
    : 'bg-slate-200 text-slate-500 cursor-not-allowed dark:bg-slate-800 dark:text-slate-600';

  return (
    <Link
      to={isFolder ? `/store/product/${product.id}` : '#'}
      onClick={!isFolder ? handleAddToCart : undefined}
      className={`group flex flex-col ${surface} border ${border} ${hoverBorder} rounded-sm overflow-hidden shadow-sm hover:shadow-md transition-all duration-200`}
      data-testid={`product-card-${product.id}`}
    >
      {/* Image: 1:1 aspect with thin divider below */}
      <div className={`relative aspect-square ${isDark ? 'bg-slate-800' : 'bg-slate-50'} overflow-hidden border-b ${border}`}>
        {resolvedSrc ? (
          <img
            src={resolvedSrc}
            alt={product.name || 'Product'}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <FolderOpen className={`h-16 w-16 ${muted}`} />
          </div>
        )}

        {/* Stock badge - top left, sharp corner, uppercase */}
        {isFolder && (
          <span
            className={`absolute top-2 left-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded-sm ${
              hasStock ? 'bg-[#10b981] text-white' : 'bg-slate-700 text-white'
            }`}
          >
            {hasStock ? 'In Stock' : 'Sold Out'}
          </span>
        )}

        {/* Featured ribbon - top right */}
        {product.featured && (
          <span className="absolute top-2 right-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded-sm bg-[#ea580c] text-white">
            Featured
          </span>
        )}

        {/* Reseller ribbon */}
        {product.reseller_price && (
          <span className="absolute bottom-2 left-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded-sm bg-[#0f4c81] text-white">
            Reseller
          </span>
        )}
      </div>

      {/* Body - left-aligned text */}
      <div className="p-3 flex flex-col gap-1.5 flex-1">
        {product.category && (
          <span className={`text-[11px] uppercase tracking-wider font-medium ${muted}`}>
            {product.category}
          </span>
        )}

        <h3 className={`font-semibold text-sm leading-snug line-clamp-2 ${title}`} title={product.name}>
          {product.name || product.plan || 'Premium Account'}
        </h3>

        {/* Stock count line - small, muted, factual */}
        {isFolder && hasStock && (
          <div className={`flex items-center gap-1 text-[11px] ${muted}`}>
            <Zap className="h-3 w-3" />
            <span>{product.stock_count} available · instant delivery</span>
          </div>
        )}

        {/* Spacer pushes price + CTA to bottom */}
        <div className="flex-1" />

        {/* Price row */}
        <div className="flex items-baseline gap-2 mt-1">
          <span className={`text-lg font-bold ${priceColor}`}>
            ৳{(product.reseller_price ?? price)?.toFixed(0)}
          </span>
          {product.reseller_price && (
            <span className={`text-xs line-through ${muted}`}>৳{price?.toFixed(0)}</span>
          )}
          {!product.reseller_price && product.max_price && product.max_price !== price && (
            <span className={`text-xs ${muted}`}>– ৳{product.max_price?.toFixed(0)}</span>
          )}
        </div>

        {/* CTA - solid bottom button (commercial style) */}
        {isFolder ? (
          <button
            type="button"
            disabled={!hasStock}
            className={`mt-2 w-full text-xs font-semibold uppercase tracking-wide py-2 rounded-sm transition-colors ${ctaBg}`}
            data-testid={`view-product-${product.id}`}
          >
            {hasStock ? 'View Details' : 'Sold Out'}
          </button>
        ) : (
          <button
            onClick={handleAddToCart}
            disabled={inCart}
            className={`mt-2 w-full text-xs font-semibold uppercase tracking-wide py-2 rounded-sm transition-colors flex items-center justify-center gap-1.5 ${
              inCart
                ? 'bg-[#10b981] text-white'
                : 'bg-[#ea580c] hover:bg-[#c2410c] text-white'
            }`}
            data-testid={`add-to-cart-${product.id}`}
          >
            {inCart ? <Check className="h-3.5 w-3.5" /> : <ShoppingCart className="h-3.5 w-3.5" />}
            {inCart ? 'In Cart' : 'Add to Cart'}
          </button>
        )}
      </div>
    </Link>
  );
};

export default ProductCard;

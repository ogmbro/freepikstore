import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { 
  ChevronLeft, Plus, Package, DollarSign, ShoppingCart, 
  TrendingUp, Store, ExternalLink, Edit, Trash2, Eye,
  Loader2, AlertCircle, Copy, Check, MoreVertical, Clock,
  Flag, Send, RefreshCw, Phone, Mail, MessageSquare, Key, Users
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const SellerDashboard = () => {
  const { theme } = useTheme();
  const { user, isLoggedIn } = useAuth();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [seller, setSeller] = useState(null);
  const [stats, setStats] = useState(null);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [reports, setReports] = useState([]);
  const [activeTab, setActiveTab] = useState('products');
  const [copied, setCopied] = useState(false);
  
  // Report action states
  const [noteModal, setNoteModal] = useState(null);
  const [noteText, setNoteText] = useState('');
  const [replacementModal, setReplacementModal] = useState(null);
  const [replacementCredentials, setReplacementCredentials] = useState('');
  const [replacementNote, setReplacementNote] = useState('');
  const [refundModal, setRefundModal] = useState(null);
  const [refundNote, setRefundNote] = useState('');
  const [showCredentials, setShowCredentials] = useState({});
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (!isLoggedIn) {
      navigate('/store/login');
      return;
    }
    loadDashboard();
  }, [isLoggedIn, navigate]);

  const loadDashboard = async () => {
    try {
      const userId = user?.id || user?.telegram_id;
      
      // Get seller info
      const sellerRes = await axios.get(`${API_URL}/api/seller/my-store/${userId}`);
      if (!sellerRes.data.is_seller) {
        navigate('/store/become-seller');
        return;
      }
      setSeller(sellerRes.data.seller);
      
      const sellerId = sellerRes.data.seller.id;
      
      // Load stats, products, orders, and reports in parallel
      const [statsRes, productsRes, ordersRes, reportsRes] = await Promise.all([
        axios.get(`${API_URL}/api/seller/stats/${sellerId}`),
        axios.get(`${API_URL}/api/seller/products/${sellerId}`),
        axios.get(`${API_URL}/api/seller/orders/${sellerId}`),
        axios.get(`${API_URL}/api/seller/${sellerId}/reports`)
      ]);
      
      setStats(statsRes.data);
      setProducts(productsRes.data.products || []);
      setOrders(ordersRes.data.orders || []);
      setReports(reportsRes.data.reports || []);
    } catch (error) {
      console.error('Error loading dashboard:', error);
      toast.error('Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  const copyStoreLink = () => {
    const link = `${window.location.origin}/s/${seller?.shop_slug}`;
    navigator.clipboard.writeText(link);
    setCopied(true);
    toast.success('Store link copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  const deleteProduct = async (productId) => {
    if (!confirm('Are you sure you want to delete this product?')) return;
    
    try {
      await axios.delete(`${API_URL}/api/seller/products/${productId}?seller_id=${seller.id}`);
      toast.success('Product deleted');
      setProducts(products.filter(p => p.id !== productId));
    } catch (error) {
      toast.error('Failed to delete product');
    }
  };

  // Report action handlers
  const handleSendNote = async () => {
    if (!noteText.trim()) {
      toast.error('Please enter a note');
      return;
    }
    setProcessing(true);
    try {
      await axios.post(`${API_URL}/api/seller-reports/${noteModal.id}/note`, {
        note: noteText,
        sender_type: 'seller',
        sender_name: seller?.shop_name
      });
      toast.success('Note sent to user!');
      loadDashboard();
      setNoteModal(null);
      setNoteText('');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to send note');
    } finally {
      setProcessing(false);
    }
  };

  const handleGiveReplacement = async () => {
    if (!replacementCredentials.trim()) {
      toast.error('Please enter replacement credentials');
      return;
    }
    setProcessing(true);
    try {
      await axios.post(`${API_URL}/api/seller-reports/${replacementModal.id}/replacement`, {
        new_credentials: replacementCredentials,
        note: replacementNote,
        actor_type: 'seller'
      });
      toast.success('Replacement given successfully!');
      loadDashboard();
      setReplacementModal(null);
      setReplacementCredentials('');
      setReplacementNote('');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to give replacement');
    } finally {
      setProcessing(false);
    }
  };

  const handleGiveRefund = async () => {
    setProcessing(true);
    try {
      await axios.post(`${API_URL}/api/seller-reports/${refundModal.id}/refund`, {
        note: refundNote,
        actor_type: 'seller'
      });
      toast.success('Refund processed successfully!');
      loadDashboard();
      setRefundModal(null);
      setRefundNote('');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to process refund');
    } finally {
      setProcessing(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied!');
  };

  const toggleCredentialsView = (reportId) => {
    setShowCredentials(prev => ({
      ...prev,
      [reportId]: !prev[reportId]
    }));
  };

  const getReasonLabel = (reason) => {
    const labels = {
      'invalid_credentials': 'Invalid credentials / Not working',
      'already_used': 'Account already used',
      'wrong_product': 'Wrong product delivered',
      'not_delivered': 'Product not delivered',
      'other': 'Other issue'
    };
    return labels[reason] || reason;
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const pendingReportsCount = reports.filter(r => r.status === 'pending' || r.status === 'in_review').length;

  if (loading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
        <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
      <div className="max-w-4xl mx-auto pb-20">
        {/* Header */}
        <div className={`sticky top-0 z-10 px-4 py-4 flex items-center justify-between ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
          <div className="flex items-center gap-4">
            <button onClick={() => navigate('/store/account')} className={`p-2 -ml-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
              <ChevronLeft className="h-6 w-6" />
            </button>
            <div>
              <h1 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                Seller Dashboard
              </h1>
              <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                {seller?.shop_name}
              </p>
            </div>
          </div>
          <Link
            to={`/s/${seller?.shop_slug}`}
            className="p-2 text-emerald-500"
            data-testid="view-store-btn"
          >
            <ExternalLink className="w-5 h-5" />
          </Link>
        </div>

        {/* Store Link Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mx-4 mb-4 rounded-2xl p-4 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
        >
          <div className="flex items-center justify-between">
            <div className="flex-1 min-w-0">
              <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                Your Store Link
              </p>
              <p className="text-emerald-500 font-mono text-sm truncate mt-1">
                {window.location.origin}/s/{seller?.shop_slug}
              </p>
            </div>
            <button
              onClick={copyStoreLink}
              className={`ml-4 p-2 rounded-lg transition-colors ${
                theme === 'light' ? 'bg-gray-100 hover:bg-gray-200' : 'bg-gray-800 hover:bg-gray-700'
              }`}
              data-testid="copy-store-link-btn"
            >
              {copied ? <Check className="w-5 h-5 text-emerald-500" /> : <Copy className="w-5 h-5" />}
            </button>
          </div>
        </motion.div>

        {/* Stats Cards */}
        <div className="px-4 grid grid-cols-2 gap-3 mb-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className={`rounded-2xl p-4 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center">
                <Package className="w-5 h-5 text-blue-500" />
              </div>
              <div>
                <p className={`text-2xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  {stats?.total_products || 0}
                </p>
                <p className={`text-xs ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  Products
                </p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className={`rounded-2xl p-4 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                <DollarSign className="w-5 h-5 text-emerald-500" />
              </div>
              <div>
                <p className={`text-2xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  ৳{stats?.total_earnings || 0}
                </p>
                <p className={`text-xs ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  Earnings
                </p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className={`rounded-2xl p-4 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-500/20 flex items-center justify-center">
                <ShoppingCart className="w-5 h-5 text-purple-500" />
              </div>
              <div>
                <p className={`text-2xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  {stats?.total_sold || 0}
                </p>
                <p className={`text-xs ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  Sold
                </p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className={`rounded-2xl p-4 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-amber-500" />
              </div>
              <div>
                <p className={`text-2xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  {stats?.total_stock || 0}
                </p>
                <p className={`text-xs ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  In Stock
                </p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Tabs */}
        <div className="px-4 mb-4">
          <div className={`flex rounded-xl p-1 ${theme === 'light' ? 'bg-gray-200' : 'bg-gray-800'}`}>
            <button
              onClick={() => setActiveTab('products')}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'products'
                  ? 'bg-emerald-500 text-white'
                  : theme === 'light' ? 'text-gray-600' : 'text-gray-400'
              }`}
              data-testid="products-tab"
            >
              Products
            </button>
            <button
              onClick={() => setActiveTab('orders')}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'orders'
                  ? 'bg-emerald-500 text-white'
                  : theme === 'light' ? 'text-gray-600' : 'text-gray-400'
              }`}
              data-testid="orders-tab"
            >
              Orders
            </button>
            <button
              onClick={() => setActiveTab('reports')}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors relative ${
                activeTab === 'reports'
                  ? 'bg-red-500 text-white'
                  : theme === 'light' ? 'text-gray-600' : 'text-gray-400'
              }`}
              data-testid="reports-tab"
            >
              Reports
              {pendingReportsCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">
                  {pendingReportsCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="px-4">
          {activeTab === 'products' && (
            <>
              {/* Add Product Button */}
              <Link
                to="/store/seller/add-product"
                className="mb-4 flex items-center justify-center gap-2 py-3 border-2 border-dashed border-emerald-500/50 rounded-2xl text-emerald-500 hover:bg-emerald-500/10 transition-colors"
                data-testid="add-product-btn"
              >
                <Plus className="w-5 h-5" />
                Add New Product
              </Link>

              {/* Products List */}
              {products.length === 0 ? (
                <div className={`text-center py-12 rounded-2xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}>
                  <Package className={`w-12 h-12 mx-auto mb-4 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
                  <p className={`${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                    No products yet. Start by adding your first product!
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {products.map((product) => (
                    <motion.div
                      key={product.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`rounded-2xl p-4 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
                    >
                      <div className="flex gap-4">
                        <div className={`w-16 h-16 rounded-xl overflow-hidden flex-shrink-0 ${
                          theme === 'light' ? 'bg-gray-100' : 'bg-gray-800'
                        }`}>
                          {product.image_url ? (
                            <img 
                              src={`${API_URL}${product.image_url}`} 
                              alt={product.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package className={`w-8 h-8 m-4 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
                          )}
                        </div>
                        
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between">
                            <div>
                              <h3 className={`font-semibold truncate ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                                {product.name}
                              </h3>
                              <p className="text-emerald-500 font-medium">৳{product.price}</p>
                            </div>
                            <div className="flex items-center gap-1">
                              <Link
                                to={`/store/seller/edit-product/${product.id}`}
                                className={`p-2 rounded-lg ${theme === 'light' ? 'hover:bg-gray-100 text-gray-600' : 'hover:bg-gray-800 text-gray-400'}`}
                                title="Edit product"
                              >
                                <Edit className="w-5 h-5" />
                              </Link>
                              <button
                                onClick={() => deleteProduct(product.id)}
                                className={`p-2 rounded-lg text-red-500 ${theme === 'light' ? 'hover:bg-red-50' : 'hover:bg-red-900/20'}`}
                                title="Delete product"
                              >
                                <Trash2 className="w-5 h-5" />
                              </button>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-4 mt-2">
                            <span className={`text-xs px-2 py-1 rounded-full ${
                              product.approval_status === 'pending'
                                ? 'bg-amber-500/20 text-amber-500'
                                : product.approval_status === 'rejected'
                                  ? 'bg-red-500/20 text-red-500'
                                  : product.is_active
                                    ? 'bg-emerald-500/20 text-emerald-500'
                                    : 'bg-gray-500/20 text-gray-500'
                            }`}>
                              {product.approval_status === 'pending' 
                                ? 'Pending Approval' 
                                : product.approval_status === 'rejected'
                                  ? 'Rejected'
                                  : product.is_active ? 'Active' : 'Inactive'}
                            </span>
                            <span className={`text-xs ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                              Stock: {product.stock_count || 0}
                            </span>
                            <span className={`text-xs ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                              Sold: {product.total_sold || 0}
                            </span>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'orders' && (
            <>
              {orders.length === 0 ? (
                <div className={`text-center py-12 rounded-2xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}>
                  <ShoppingCart className={`w-12 h-12 mx-auto mb-4 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
                  <p className={`${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                    No orders yet. Share your store link to start selling!
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {orders.map((order) => (
                    <motion.div
                      key={order.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`rounded-2xl p-4 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h3 className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                            {order.product_name}
                          </h3>
                          <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                            Buyer: {order.user_name || 'User'}
                          </p>
                        </div>
                        <span className={`text-xs px-2 py-1 rounded-full ${
                          order.status === 'completed'
                            ? 'bg-emerald-500/20 text-emerald-500'
                            : 'bg-amber-500/20 text-amber-500'
                        }`}>
                          {order.status}
                        </span>
                      </div>
                      
                      <div className="flex items-center justify-between">
                        <span className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                          Qty: {order.quantity} × ৳{order.unit_price}
                        </span>
                        <span className="text-emerald-500 font-semibold">
                          ৳{order.total_price}
                        </span>
                      </div>
                      
                      <p className={`text-xs mt-2 ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`}>
                        {new Date(order.created_at).toLocaleDateString()}
                      </p>
                    </motion.div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Reports Tab */}
          {activeTab === 'reports' && (
            <>
              {reports.length === 0 ? (
                <div className={`text-center py-12 rounded-2xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}>
                  <Flag className={`w-12 h-12 mx-auto mb-4 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
                  <p className={`${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                    No reports yet. Great job!
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {reports.map((report) => (
                    <motion.div
                      key={report.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`rounded-2xl p-4 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
                    >
                      {/* Report Header */}
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center">
                            <Flag className="w-5 h-5 text-red-500" />
                          </div>
                          <div>
                            <h3 className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                              {report.product_name}
                            </h3>
                            <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                              ৳{report.product_price} • {formatDate(report.created_at)}
                            </p>
                          </div>
                        </div>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          report.status === 'pending' ? 'bg-amber-500/20 text-amber-500' :
                          report.status === 'in_review' ? 'bg-purple-500/20 text-purple-500' :
                          report.status === 'resolved' ? 'bg-emerald-500/20 text-emerald-500' :
                          report.status === 'replaced' ? 'bg-cyan-500/20 text-cyan-500' :
                          'bg-blue-500/20 text-blue-500'
                        }`}>
                          {report.status === 'in_review' ? 'In Review' : report.status.charAt(0).toUpperCase() + report.status.slice(1)}
                        </span>
                      </div>

                      {/* Issue Details */}
                      <div className={`p-3 rounded-xl mb-3 ${theme === 'light' ? 'bg-red-50 border border-red-100' : 'bg-red-500/10 border border-red-500/20'}`}>
                        <p className="text-sm font-medium text-red-500 mb-1">
                          Issue: {getReasonLabel(report.reason)}
                        </p>
                        <p className={`text-sm ${theme === 'light' ? 'text-gray-600' : 'text-gray-300'}`}>
                          {report.description}
                        </p>
                      </div>

                      {/* Purchased Credentials - Always visible */}
                      {report.purchased_credentials && report.purchased_credentials.length > 0 && (
                        <div className={`p-3 rounded-xl mb-3 ${theme === 'light' ? 'bg-indigo-50 border border-indigo-100' : 'bg-indigo-500/10 border border-indigo-500/20'}`}>
                          <div className="flex items-center gap-2 mb-2">
                            <Key className="w-4 h-4 text-indigo-500" />
                            <span className={`text-sm font-medium ${theme === 'light' ? 'text-indigo-700' : 'text-indigo-300'}`}>Purchased Credentials</span>
                          </div>
                          {report.purchased_credentials.map((cred, idx) => {
                            // Parse credential string (format: key:value:description or email:password)
                            const credStr = cred.credentials || cred;
                            const parts = credStr.split(':');
                            
                            return (
                              <div key={idx} className={`p-2 rounded-lg mb-2 last:mb-0 ${theme === 'light' ? 'bg-white' : 'bg-gray-800/50'}`}>
                                {parts.length >= 2 ? (
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between">
                                      <span className={`text-xs font-medium ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>Email/Username</span>
                                      <button
                                        onClick={() => copyToClipboard(parts[0])}
                                        className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
                                      >
                                        <Copy className="w-3 h-3 text-gray-400" />
                                      </button>
                                    </div>
                                    <p className={`text-sm font-medium break-all ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>{parts[0]}</p>
                                    
                                    <div className="flex items-center justify-between mt-2">
                                      <span className={`text-xs font-medium ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>Password</span>
                                      <button
                                        onClick={() => copyToClipboard(parts[1])}
                                        className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
                                      >
                                        <Copy className="w-3 h-3 text-gray-400" />
                                      </button>
                                    </div>
                                    <p className={`text-sm font-medium break-all ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>{parts[1]}</p>
                                    
                                    {parts[2] && (
                                      <>
                                        <div className="mt-2">
                                          <span className={`text-xs font-medium ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>Additional Info</span>
                                        </div>
                                        <p className={`text-sm break-all ${theme === 'light' ? 'text-gray-600' : 'text-gray-300'}`}>{parts.slice(2).join(':')}</p>
                                      </>
                                    )}
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-between">
                                    <p className={`text-sm font-medium break-all ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>{credStr}</p>
                                    <button
                                      onClick={() => copyToClipboard(credStr)}
                                      className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded flex-shrink-0"
                                    >
                                      <Copy className="w-3.5 h-3.5 text-gray-400" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Buyer Info */}
                      <div className={`p-3 rounded-xl mb-3 ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-800'}`}>
                        <div className="flex items-center gap-2 mb-2">
                          <Users className="w-4 h-4 text-amber-500" />
                          <span className={`text-sm font-medium ${theme === 'light' ? 'text-gray-600' : 'text-gray-300'}`}>Buyer</span>
                        </div>
                        <p className={`font-medium ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                          {report.user_name || 'Customer'}
                        </p>
                        {report.user_whatsapp && (
                          <a 
                            href={`https://wa.me/${report.user_whatsapp.replace(/[^0-9]/g, '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1.5 text-sm text-emerald-500 mt-1"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            {report.user_whatsapp}
                          </a>
                        )}
                        {report.user_email && (
                          <a 
                            href={`mailto:${report.user_email}`}
                            className={`flex items-center gap-1.5 text-sm mt-1 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}
                          >
                            <Mail className="w-3.5 h-3.5" />
                            {report.user_email}
                          </a>
                        )}
                      </div>

                      {/* Notes/Messages */}
                      {report.notes && report.notes.length > 0 && (
                        <div className={`p-3 rounded-xl mb-3 ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-800'}`}>
                          <p className={`text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-600' : 'text-gray-300'}`}>Messages:</p>
                          <div className="space-y-2 max-h-32 overflow-y-auto">
                            {report.notes.map((note, idx) => (
                              <div key={idx} className={`p-2 rounded-lg ${
                                note.sender_type === 'seller' 
                                  ? theme === 'light' ? 'bg-emerald-50 border-l-2 border-emerald-500' : 'bg-emerald-500/10 border-l-2 border-emerald-500' 
                                  : theme === 'light' ? 'bg-indigo-50 border-l-2 border-indigo-500' : 'bg-indigo-500/10 border-l-2 border-indigo-500'
                              }`}>
                                <p className={`text-xs mb-1 ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`}>
                                  {note.sender_name} • {formatDate(note.created_at)}
                                </p>
                                <p className={`text-sm ${theme === 'light' ? 'text-gray-700' : 'text-gray-200'}`}>{note.note}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Actions for pending reports */}
                      {(report.status === 'pending' || report.status === 'in_review') && (
                        <div className="space-y-2">
                          <div className="flex gap-2">
                            <button
                              onClick={() => setNoteModal(report)}
                              className="flex-1 py-2.5 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-500 rounded-xl font-medium transition-colors flex items-center justify-center gap-2 text-sm"
                              data-testid={`send-note-${report.id}`}
                            >
                              <Send className="w-4 h-4" />
                              Send Note
                            </button>
                            <button
                              onClick={() => setReplacementModal(report)}
                              className="flex-1 py-2.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-500 rounded-xl font-medium transition-colors flex items-center justify-center gap-2 text-sm"
                              data-testid={`give-replacement-${report.id}`}
                            >
                              <RefreshCw className="w-4 h-4" />
                              Replace
                            </button>
                            <button
                              onClick={() => setRefundModal(report)}
                              className="flex-1 py-2.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-500 rounded-xl font-medium transition-colors flex items-center justify-center gap-2 text-sm"
                              data-testid={`give-refund-${report.id}`}
                            >
                              <DollarSign className="w-4 h-4" />
                              Refund
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Resolution Info */}
                      {report.status === 'replaced' && (
                        <div className={`p-3 rounded-xl ${theme === 'light' ? 'bg-cyan-50 border border-cyan-100' : 'bg-cyan-500/10 border border-cyan-500/20'}`}>
                          <p className="text-xs text-cyan-500 mb-1">Replacement Given:</p>
                          <code className={`text-sm font-mono ${theme === 'light' ? 'text-gray-700' : 'text-gray-200'}`}>{report.replacement_credentials}</code>
                        </div>
                      )}
                      {report.status === 'refunded' && (
                        <div className={`p-3 rounded-xl ${theme === 'light' ? 'bg-blue-50 border border-blue-100' : 'bg-blue-500/10 border border-blue-500/20'}`}>
                          <p className="text-xs text-blue-500 mb-1">Refund Processed:</p>
                          <p className={`text-sm ${theme === 'light' ? 'text-gray-700' : 'text-gray-200'}`}>Amount: ৳{report.refund_amount || report.product_price}</p>
                        </div>
                      )}
                    </motion.div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Send Note Modal */}
      {noteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className={`w-full max-w-md rounded-2xl p-6 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-indigo-500/20 flex items-center justify-center">
                <Send className="w-5 h-5 text-indigo-500" />
              </div>
              <div>
                <h3 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>Send Note to User</h3>
                <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>{noteModal.user_name}</p>
              </div>
            </div>
            <textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Enter your message..."
              rows={4}
              className={`w-full px-4 py-3 rounded-xl border resize-none ${
                theme === 'light' 
                  ? 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400' 
                  : 'bg-gray-800 border-gray-700 text-white placeholder-gray-500'
              } focus:outline-none focus:border-indigo-500`}
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => { setNoteModal(null); setNoteText(''); }}
                className={`flex-1 py-2.5 rounded-xl font-medium ${theme === 'light' ? 'bg-gray-100 text-gray-700' : 'bg-gray-800 text-gray-300'}`}
              >
                Cancel
              </button>
              <button
                onClick={handleSendNote}
                disabled={processing || !noteText.trim()}
                className="flex-1 py-2.5 bg-indigo-500 text-white rounded-xl font-medium disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Send
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Replacement Modal */}
      {replacementModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className={`w-full max-w-md rounded-2xl p-6 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-cyan-500/20 flex items-center justify-center">
                <RefreshCw className="w-5 h-5 text-cyan-500" />
              </div>
              <div>
                <h3 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>Give Replacement</h3>
                <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>{replacementModal.product_name}</p>
              </div>
            </div>
            <div className="mb-4">
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>New Credentials *</label>
              <textarea
                value={replacementCredentials}
                onChange={(e) => setReplacementCredentials(e.target.value)}
                placeholder="Enter replacement credentials..."
                rows={3}
                className={`w-full px-4 py-3 rounded-xl border resize-none font-mono text-sm ${
                  theme === 'light' 
                    ? 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400' 
                    : 'bg-gray-800 border-gray-700 text-white placeholder-gray-500'
                } focus:outline-none focus:border-cyan-500`}
              />
            </div>
            <div className="mb-4">
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>Note (optional)</label>
              <input
                type="text"
                value={replacementNote}
                onChange={(e) => setReplacementNote(e.target.value)}
                placeholder="Add a note..."
                className={`w-full px-4 py-3 rounded-xl border ${
                  theme === 'light' 
                    ? 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400' 
                    : 'bg-gray-800 border-gray-700 text-white placeholder-gray-500'
                } focus:outline-none focus:border-cyan-500`}
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => { setReplacementModal(null); setReplacementCredentials(''); setReplacementNote(''); }}
                className={`flex-1 py-2.5 rounded-xl font-medium ${theme === 'light' ? 'bg-gray-100 text-gray-700' : 'bg-gray-800 text-gray-300'}`}
              >
                Cancel
              </button>
              <button
                onClick={handleGiveReplacement}
                disabled={processing || !replacementCredentials.trim()}
                className="flex-1 py-2.5 bg-cyan-500 text-white rounded-xl font-medium disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                Give Replacement
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Refund Modal */}
      {refundModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className={`w-full max-w-md rounded-2xl p-6 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center">
                <DollarSign className="w-5 h-5 text-amber-500" />
              </div>
              <div>
                <h3 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>Give Refund</h3>
                <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>{refundModal.product_name}</p>
              </div>
            </div>
            <div className={`p-4 rounded-xl mb-4 ${theme === 'light' ? 'bg-amber-50 border border-amber-100' : 'bg-amber-500/10 border border-amber-500/20'}`}>
              <p className="text-amber-500 font-medium">Refund Amount: ৳{refundModal.product_price}</p>
              <p className={`text-xs mt-1 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>This will be added to buyer balance</p>
            </div>
            <div className="mb-4">
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>Note (optional)</label>
              <input
                type="text"
                value={refundNote}
                onChange={(e) => setRefundNote(e.target.value)}
                placeholder="Add a note..."
                className={`w-full px-4 py-3 rounded-xl border ${
                  theme === 'light' 
                    ? 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400' 
                    : 'bg-gray-800 border-gray-700 text-white placeholder-gray-500'
                } focus:outline-none focus:border-amber-500`}
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => { setRefundModal(null); setRefundNote(''); }}
                className={`flex-1 py-2.5 rounded-xl font-medium ${theme === 'light' ? 'bg-gray-100 text-gray-700' : 'bg-gray-800 text-gray-300'}`}
              >
                Cancel
              </button>
              <button
                onClick={handleGiveRefund}
                disabled={processing}
                className="flex-1 py-2.5 bg-amber-500 text-white rounded-xl font-medium disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <DollarSign className="w-4 h-4" />}
                Process Refund
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
};

export default SellerDashboard;

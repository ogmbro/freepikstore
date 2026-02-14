import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  Store, Users, CheckCircle, XCircle, Clock, Eye, 
  ChevronRight, Search, Filter, Loader2, AlertCircle, Package, Tag, Flag, Phone, Mail, MessageSquare,
  RefreshCw, DollarSign, Send, Key, Copy, Star
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const SellerManagement = () => {
  const [activeTab, setActiveTab] = useState('applications');
  const [applications, setApplications] = useState([]);
  const [sellers, setSellers] = useState([]);
  const [pendingProducts, setPendingProducts] = useState([]);
  const [approvedProducts, setApprovedProducts] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [reportStatusFilter, setReportStatusFilter] = useState('pending');
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedReport, setSelectedReport] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [processing, setProcessing] = useState(false);
  
  // New states for report actions
  const [noteModal, setNoteModal] = useState(null);
  const [noteText, setNoteText] = useState('');
  const [replacementModal, setReplacementModal] = useState(null);
  const [replacementCredentials, setReplacementCredentials] = useState('');
  const [replacementNote, setReplacementNote] = useState('');
  const [refundModal, setRefundModal] = useState(null);
  const [refundNote, setRefundNote] = useState('');
  const [showCredentials, setShowCredentials] = useState({});

  useEffect(() => {
    loadData();
  }, [activeTab, statusFilter, reportStatusFilter]);

  const loadData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'applications') {
        const res = await axios.get(`${API_URL}/api/admin/seller-applications?status=${statusFilter}`);
        setApplications(res.data.applications || []);
      } else if (activeTab === 'sellers') {
        const res = await axios.get(`${API_URL}/api/admin/sellers`);
        setSellers(res.data.sellers || []);
      } else if (activeTab === 'products') {
        const res = await axios.get(`${API_URL}/api/admin/pending-products`);
        setPendingProducts(res.data.products || []);
      } else if (activeTab === 'approved') {
        const res = await axios.get(`${API_URL}/api/admin/approved-products`);
        setApprovedProducts(res.data.products || []);
      } else if (activeTab === 'reports') {
        const res = await axios.get(`${API_URL}/api/admin/seller-reports?status=${reportStatusFilter}`);
        setReports(res.data.reports || []);
      }
    } catch (error) {
      console.error('Error loading data:', error);
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleApproveProduct = async (productId) => {
    setProcessing(true);
    try {
      await axios.post(`${API_URL}/api/admin/products/${productId}/approve`);
      toast.success('Product approved!');
      loadData();
    } catch (error) {
      toast.error('Failed to approve product');
    } finally {
      setProcessing(false);
    }
  };

  const handleRejectProduct = async (productId) => {
    setProcessing(true);
    try {
      const formData = new URLSearchParams();
      if (rejectReason) formData.append('reason', rejectReason);
      await axios.post(`${API_URL}/api/admin/products/${productId}/reject`, formData);
      toast.success('Product rejected');
      loadData();
      setSelectedProduct(null);
      setRejectReason('');
    } catch (error) {
      toast.error('Failed to reject product');
    } finally {
      setProcessing(false);
    }
  };

  const handleApprove = async (applicationId) => {
    setProcessing(true);
    try {
      await axios.post(`${API_URL}/api/admin/seller-applications/${applicationId}/approve`);
      toast.success('Seller approved successfully!');
      loadData();
      setSelectedApplication(null);
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to approve');
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async (applicationId) => {
    setProcessing(true);
    try {
      const formData = new URLSearchParams();
      if (rejectReason) formData.append('reason', rejectReason);
      
      await axios.post(`${API_URL}/api/admin/seller-applications/${applicationId}/reject`, formData);
      toast.success('Application rejected');
      loadData();
      setSelectedApplication(null);
      setRejectReason('');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to reject');
    } finally {
      setProcessing(false);
    }
  };

  const toggleSellerStatus = async (sellerId) => {
    try {
      const res = await axios.put(`${API_URL}/api/admin/sellers/${sellerId}/toggle`);
      toast.success(res.data.is_active ? 'Seller activated' : 'Seller deactivated');
      loadData();
    } catch (error) {
      toast.error('Failed to update seller status');
    }
  };

  const handleUpdateReportStatus = async (reportId, status) => {
    setProcessing(true);
    try {
      const formData = new URLSearchParams();
      formData.append('status', status);
      if (resolutionNote) formData.append('resolution_note', resolutionNote);
      
      await axios.put(`${API_URL}/api/admin/seller-reports/${reportId}/status`, formData);
      toast.success(`Report marked as ${status}`);
      loadData();
      setSelectedReport(null);
      setResolutionNote('');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to update report');
    } finally {
      setProcessing(false);
    }
  };

  // Send note to user
  const handleSendNote = async () => {
    if (!noteText.trim()) {
      toast.error('Please enter a note');
      return;
    }
    setProcessing(true);
    try {
      await axios.post(`${API_URL}/api/seller-reports/${noteModal.id}/note`, {
        note: noteText,
        sender_type: 'admin',
        sender_name: 'Admin'
      });
      toast.success('Note sent to user!');
      loadData();
      setNoteModal(null);
      setNoteText('');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to send note');
    } finally {
      setProcessing(false);
    }
  };

  // Give replacement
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
        actor_type: 'admin'
      });
      toast.success('Replacement given successfully!');
      loadData();
      setReplacementModal(null);
      setReplacementCredentials('');
      setReplacementNote('');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to give replacement');
    } finally {
      setProcessing(false);
    }
  };

  // Give refund
  const handleGiveRefund = async () => {
    setProcessing(true);
    try {
      await axios.post(`${API_URL}/api/seller-reports/${refundModal.id}/refund`, {
        note: refundNote,
        actor_type: 'admin'
      });
      toast.success('Refund processed successfully!');
      loadData();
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
    toast.success('Copied to clipboard!');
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Seller Management</h1>
          <p className="text-zinc-400 text-sm">Manage seller applications, stores, and reports</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 p-1 bg-zinc-800/50 rounded-xl w-fit">
        <button
          onClick={() => setActiveTab('applications')}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            activeTab === 'applications'
              ? 'bg-indigo-600 text-white'
              : 'text-zinc-400 hover:text-white'
          }`}
          data-testid="applications-tab"
        >
          Applications
        </button>
        <button
          onClick={() => setActiveTab('products')}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            activeTab === 'products'
              ? 'bg-indigo-600 text-white'
              : 'text-zinc-400 hover:text-white'
          }`}
          data-testid="products-tab"
        >
          Pending Products
        </button>
        <button
          onClick={() => setActiveTab('approved')}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            activeTab === 'approved'
              ? 'bg-amber-600 text-white'
              : 'text-zinc-400 hover:text-white'
          }`}
          data-testid="approved-tab"
        >
          Featured
        </button>
        <button
          onClick={() => setActiveTab('sellers')}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            activeTab === 'sellers'
              ? 'bg-indigo-600 text-white'
              : 'text-zinc-400 hover:text-white'
          }`}
          data-testid="sellers-tab"
        >
          Active Sellers
        </button>
        <button
          onClick={() => setActiveTab('reports')}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            activeTab === 'reports'
              ? 'bg-red-600 text-white'
              : 'text-zinc-400 hover:text-white'
          }`}
          data-testid="reports-tab"
        >
          <span className="flex items-center gap-2">
            <Flag className="w-4 h-4" />
            Reports
          </span>
        </button>
      </div>

      {/* Applications Tab */}
      {activeTab === 'applications' && (
        <>
          {/* Status Filter */}
          <div className="flex gap-2">
            {['pending', 'approved', 'rejected'].map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  statusFilter === status
                    ? status === 'pending' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                      status === 'approved' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                      'bg-red-500/20 text-red-400 border border-red-500/30'
                    : 'bg-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </button>
            ))}
          </div>

          {/* Applications List */}
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
            </div>
          ) : applications.length === 0 ? (
            <div className="text-center py-12 bg-zinc-900/50 rounded-xl border border-zinc-800">
              <Store className="w-12 h-12 mx-auto mb-4 text-zinc-600" />
              <p className="text-zinc-400">No {statusFilter} applications</p>
            </div>
          ) : (
            <div className="space-y-3">
              {applications.map((app) => (
                <motion.div
                  key={app.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-zinc-900/50 rounded-xl border border-zinc-800 p-4"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-zinc-800 flex-shrink-0">
                      {app.shop_logo ? (
                        <img 
                          src={`${API_URL}${app.shop_logo}`}
                          alt={app.shop_name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Store className="w-8 h-8 m-4 text-zinc-600" />
                      )}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="font-semibold text-zinc-100">{app.shop_name}</h3>
                          <p className="text-sm text-zinc-400">{app.user_name}</p>
                        </div>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          app.status === 'pending' ? 'bg-amber-500/20 text-amber-400' :
                          app.status === 'approved' ? 'bg-emerald-500/20 text-emerald-400' :
                          'bg-red-500/20 text-red-400'
                        }`}>
                          {app.status}
                        </span>
                      </div>
                      
                      <div className="mt-2 flex items-center gap-4 text-sm text-zinc-500">
                        <span>WhatsApp: {app.whatsapp_number}</span>
                        {app.telegram_username && (
                          <span>Telegram: @{app.telegram_username}</span>
                        )}
                      </div>
                      
                      <p className="text-xs text-zinc-600 mt-2">
                        Applied: {new Date(app.created_at).toLocaleDateString()}
                      </p>
                    </div>

                    {app.status === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleApprove(app.id)}
                          disabled={processing}
                          className="px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 rounded-lg font-medium transition-colors"
                          data-testid={`approve-${app.id}`}
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => setSelectedApplication(app)}
                          className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg font-medium transition-colors"
                          data-testid={`reject-${app.id}`}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Pending Products Tab */}
      {activeTab === 'products' && (
        <>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
            </div>
          ) : pendingProducts.length === 0 ? (
            <div className="text-center py-12 bg-zinc-900/50 rounded-xl border border-zinc-800">
              <Package className="w-12 h-12 mx-auto mb-4 text-zinc-600" />
              <p className="text-zinc-400">No products pending approval</p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingProducts.map((product) => (
                <motion.div
                  key={product.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-zinc-900/50 rounded-xl border border-zinc-800 p-4"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-zinc-800 flex-shrink-0">
                      {product.image_url ? (
                        <img 
                          src={`${API_URL}${product.image_url}`}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package className="w-8 h-8 m-6 text-zinc-600" />
                      )}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-zinc-100">{product.name}</h3>
                      <p className="text-sm text-zinc-400">by {product.shop_name}</p>
                      <div className="flex items-center gap-3 mt-2">
                        <span className="text-emerald-400 font-medium">৳{product.price}</span>
                        {product.pending_category && (
                          <span className="px-2 py-0.5 rounded-full text-xs bg-amber-500/20 text-amber-400 flex items-center gap-1">
                            <Tag className="w-3 h-3" />
                            New: {product.pending_category}
                          </span>
                        )}
                        {!product.pending_category && product.category && (
                          <span className="px-2 py-0.5 rounded-full text-xs bg-zinc-700 text-zinc-300">
                            {product.category}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 mt-1">
                        {product.description?.substring(0, 100)}...
                      </p>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => handleApproveProduct(product.id)}
                        disabled={processing}
                        className="px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 rounded-lg font-medium transition-colors"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => setSelectedProduct(product)}
                        className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg font-medium transition-colors"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                  
                  {/* Show Feature Toggle only for approved products */}
                  {product.approval_status === 'approved' && (
                    <div className="mt-3 pt-3 border-t border-zinc-800 flex items-center justify-between">
                      <span className="text-sm text-zinc-400">Feature on Homepage</span>
                      <button
                        onClick={async () => {
                          try {
                            const formData = new URLSearchParams();
                            formData.append('featured', !product.is_featured);
                            await axios.put(`${API_URL}/api/admin/seller-products/${product.id}/feature`, formData);
                            toast.success(product.is_featured ? 'Removed from featured' : 'Added to featured');
                            loadData();
                          } catch (error) {
                            toast.error('Failed to update featured status');
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                          product.is_featured 
                            ? 'bg-amber-500/20 text-amber-400' 
                            : 'bg-zinc-700 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {product.is_featured ? '⭐ Featured' : 'Feature'}
                      </button>
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Approved/Featured Products Tab */}
      {activeTab === 'approved' && (
        <>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
            </div>
          ) : approvedProducts.length === 0 ? (
            <div className="text-center py-12 bg-zinc-900/50 rounded-xl border border-zinc-800">
              <Package className="w-12 h-12 mx-auto mb-4 text-zinc-600" />
              <p className="text-zinc-400">No approved products yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-zinc-500 mb-4">Mark products as featured to display them on the homepage</p>
              {approvedProducts.map((product) => (
                <motion.div
                  key={product.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`bg-zinc-900/50 rounded-xl border p-4 ${product.is_featured ? 'border-amber-500/30' : 'border-zinc-800'}`}
                >
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-zinc-800 flex-shrink-0">
                      {product.image_url || product.images?.[0] ? (
                        <img 
                          src={`${API_URL}${product.image_url || product.images?.[0]}`}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package className="w-6 h-6 m-5 text-zinc-600" />
                      )}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-zinc-100">{product.name}</h3>
                        {product.is_featured && (
                          <span className="px-2 py-0.5 rounded-full text-xs bg-amber-500/20 text-amber-400">⭐ Featured</span>
                        )}
                      </div>
                      <p className="text-sm text-zinc-400">by {product.shop_name}</p>
                      <div className="flex items-center gap-3 mt-1">
                        <span className="text-emerald-400 font-medium">৳{product.price}</span>
                        <span className="text-xs text-zinc-500">{product.delivery_type === 'instant' ? 'Instant' : 'Manual'}</span>
                      </div>
                    </div>

                    <button
                      onClick={async () => {
                        try {
                          const formData = new URLSearchParams();
                          formData.append('featured', !product.is_featured);
                          await axios.put(`${API_URL}/api/admin/seller-products/${product.id}/feature`, formData);
                          toast.success(product.is_featured ? 'Removed from featured' : 'Added to featured');
                          loadData();
                        } catch (error) {
                          toast.error('Failed to update featured status');
                        }
                      }}
                      className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                        product.is_featured 
                          ? 'bg-amber-500 text-white hover:bg-amber-600' 
                          : 'bg-zinc-700 text-zinc-300 hover:bg-zinc-600'
                      }`}
                    >
                      {product.is_featured ? 'Unfeature' : 'Feature'}
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Sellers Tab */}
      {activeTab === 'sellers' && (
        <>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
            </div>
          ) : sellers.length === 0 ? (
            <div className="text-center py-12 bg-zinc-900/50 rounded-xl border border-zinc-800">
              <Users className="w-12 h-12 mx-auto mb-4 text-zinc-600" />
              <p className="text-zinc-400">No sellers yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {sellers.map((seller) => (
                <motion.div
                  key={seller.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-zinc-900/50 rounded-xl border border-zinc-800 p-4"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-xl overflow-hidden bg-zinc-800 flex-shrink-0">
                      {seller.shop_logo ? (
                        <img 
                          src={`${API_URL}${seller.shop_logo}`}
                          alt={seller.shop_name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Store className="w-6 h-6 m-4 text-zinc-600" />
                      )}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-zinc-100">{seller.shop_name}</h3>
                        <span className={`w-2 h-2 rounded-full ${seller.is_active ? 'bg-emerald-500' : 'bg-red-500'}`} />
                      </div>
                      <p className="text-sm text-zinc-400">
                        /store/shop/{seller.shop_slug}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-lg font-semibold text-zinc-100">
                        {seller.product_count || 0} products
                      </p>
                      <p className="text-sm text-zinc-400">
                        ৳{seller.total_earnings || 0} earned
                      </p>
                    </div>

                    <button
                      onClick={() => toggleSellerStatus(seller.id)}
                      className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                        seller.is_active
                          ? 'bg-red-500/20 hover:bg-red-500/30 text-red-400'
                          : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400'
                      }`}
                    >
                      {seller.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Reports Tab */}
      {activeTab === 'reports' && (
        <>
          {/* Report Status Filter */}
          <div className="flex flex-wrap gap-2">
            {['pending', 'in_review', 'resolved', 'replaced', 'refunded'].map((status) => (
              <button
                key={status}
                onClick={() => setReportStatusFilter(status)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  reportStatusFilter === status
                    ? status === 'pending' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                      status === 'in_review' ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' :
                      status === 'resolved' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                      status === 'replaced' ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30' :
                      'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                    : 'bg-zinc-800 text-zinc-400 hover:text-white'
                }`}
                data-testid={`report-filter-${status}`}
              >
                {status === 'in_review' ? 'In Review' : status.charAt(0).toUpperCase() + status.slice(1)}
              </button>
            ))}
          </div>

          {/* Reports List */}
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
            </div>
          ) : reports.length === 0 ? (
            <div className="text-center py-12 bg-zinc-900/50 rounded-xl border border-zinc-800">
              <Flag className="w-12 h-12 mx-auto mb-4 text-zinc-600" />
              <p className="text-zinc-400">No {reportStatusFilter} reports</p>
            </div>
          ) : (
            <div className="space-y-4">
              {reports.map((report) => (
                <motion.div
                  key={report.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-zinc-900/50 rounded-xl border border-zinc-800 p-5"
                >
                  {/* Report Header */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center">
                        <Flag className="w-5 h-5 text-red-400" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-zinc-100">{report.product_name}</h3>
                        <p className="text-sm text-zinc-400">
                          ৳{report.product_price || 'N/A'} • {formatDate(report.created_at)}
                        </p>
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                      report.status === 'pending' ? 'bg-amber-500/20 text-amber-400' :
                      report.status === 'in_review' ? 'bg-purple-500/20 text-purple-400' :
                      report.status === 'resolved' ? 'bg-emerald-500/20 text-emerald-400' :
                      report.status === 'replaced' ? 'bg-cyan-500/20 text-cyan-400' :
                      'bg-blue-500/20 text-blue-400'
                    }`}>
                      {report.status === 'in_review' ? 'In Review' : report.status.charAt(0).toUpperCase() + report.status.slice(1)}
                    </span>
                  </div>

                  {/* Issue Details */}
                  <div className="mb-4 p-3 bg-red-500/10 rounded-lg border border-red-500/20">
                    <p className="text-sm font-medium text-red-400 mb-1">
                      Issue: {getReasonLabel(report.reason)}
                    </p>
                    <p className="text-sm text-zinc-300">{report.description}</p>
                  </div>

                  {/* Purchased Credentials - Always Visible */}
                  {report.purchased_credentials && report.purchased_credentials.length > 0 && (
                    <div className="mb-4 p-4 bg-indigo-500/10 rounded-lg border border-indigo-500/20">
                      <div className="flex items-center gap-2 mb-3">
                        <Key className="w-4 h-4 text-indigo-400" />
                        <span className="text-sm font-medium text-indigo-300">Purchased Credentials</span>
                      </div>
                      {report.purchased_credentials.map((cred, idx) => {
                        // Parse credential string (format: key:value:description or email:password)
                        const credStr = cred.credentials || cred;
                        const parts = credStr.split(':');
                        
                        return (
                          <div key={idx} className="p-3 bg-zinc-800/50 rounded-lg mb-2 last:mb-0">
                            {parts.length >= 2 ? (
                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <div>
                                    <span className="text-xs font-medium text-zinc-500">Email/Username</span>
                                    <p className="text-sm font-medium text-zinc-100 break-all">{parts[0]}</p>
                                  </div>
                                  <button
                                    onClick={() => copyToClipboard(parts[0])}
                                    className="p-1.5 bg-zinc-700 hover:bg-zinc-600 rounded-lg"
                                  >
                                    <Copy className="w-3 h-3 text-zinc-400" />
                                  </button>
                                </div>
                                
                                <div className="flex items-center justify-between">
                                  <div>
                                    <span className="text-xs font-medium text-zinc-500">Password</span>
                                    <p className="text-sm font-medium text-zinc-100 break-all">{parts[1]}</p>
                                  </div>
                                  <button
                                    onClick={() => copyToClipboard(parts[1])}
                                    className="p-1.5 bg-zinc-700 hover:bg-zinc-600 rounded-lg"
                                  >
                                    <Copy className="w-3 h-3 text-zinc-400" />
                                  </button>
                                </div>
                                
                                {parts[2] && (
                                  <div>
                                    <span className="text-xs font-medium text-zinc-500">Additional Info</span>
                                    <p className="text-sm text-zinc-300 break-all">{parts.slice(2).join(':')}</p>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center justify-between">
                                <p className="text-sm font-medium text-zinc-100 break-all">{credStr}</p>
                                <button
                                  onClick={() => copyToClipboard(credStr)}
                                  className="p-1.5 bg-zinc-700 hover:bg-zinc-600 rounded-lg flex-shrink-0"
                                >
                                  <Copy className="w-3.5 h-3.5 text-zinc-400" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Contact Info Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    {/* Seller Info */}
                    <div className="p-3 bg-zinc-800/50 rounded-lg">
                      <div className="flex items-center gap-2 mb-2">
                        <Store className="w-4 h-4 text-indigo-400" />
                        <span className="text-sm font-medium text-zinc-300">Seller</span>
                      </div>
                      <p className="text-zinc-100 font-medium">{report.shop_name}</p>
                      {report.seller_whatsapp && (
                        <a 
                          href={`https://wa.me/${report.seller_whatsapp.replace(/[^0-9]/g, '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-sm text-emerald-400 hover:text-emerald-300 mt-1"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          {report.seller_whatsapp}
                        </a>
                      )}
                      {report.seller_telegram && (
                        <a 
                          href={`https://t.me/${report.seller_telegram.replace('@', '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-sm text-blue-400 hover:text-blue-300 mt-1"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          @{report.seller_telegram.replace('@', '')}
                        </a>
                      )}
                    </div>

                    {/* Buyer Info */}
                    <div className="p-3 bg-zinc-800/50 rounded-lg">
                      <div className="flex items-center gap-2 mb-2">
                        <Users className="w-4 h-4 text-amber-400" />
                        <span className="text-sm font-medium text-zinc-300">Buyer</span>
                      </div>
                      <p className="text-zinc-100 font-medium">{report.user_name || 'Customer'}</p>
                      {report.user_whatsapp && (
                        <a 
                          href={`https://wa.me/${report.user_whatsapp.replace(/[^0-9]/g, '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-sm text-emerald-400 hover:text-emerald-300 mt-1"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          {report.user_whatsapp}
                        </a>
                      )}
                      {report.user_email && (
                        <a 
                          href={`mailto:${report.user_email}`}
                          className="flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-300 mt-1"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          {report.user_email}
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Notes/Messages */}
                  {report.notes && report.notes.length > 0 && (
                    <div className="mb-4 p-3 bg-zinc-800/50 rounded-lg">
                      <p className="text-sm font-medium text-zinc-300 mb-2">Messages:</p>
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {report.notes.map((note, idx) => (
                          <div key={idx} className={`p-2 rounded-lg ${
                            note.sender_type === 'admin' ? 'bg-indigo-500/10 border-l-2 border-indigo-500' : 'bg-emerald-500/10 border-l-2 border-emerald-500'
                          }`}>
                            <p className="text-xs text-zinc-400 mb-1">{note.sender_name} • {formatDate(note.created_at)}</p>
                            <p className="text-sm text-zinc-200">{note.note}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Actions for pending reports */}
                  {(report.status === 'pending' || report.status === 'in_review') && (
                    <div className="space-y-2">
                      {/* Action Buttons Row 1 */}
                      <div className="flex gap-2">
                        <button
                          onClick={() => setNoteModal(report)}
                          className="flex-1 py-2.5 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-400 rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
                          data-testid={`send-note-${report.id}`}
                        >
                          <Send className="w-4 h-4" />
                          Send Note
                        </button>
                        <button
                          onClick={() => setReplacementModal(report)}
                          className="flex-1 py-2.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-400 rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
                          data-testid={`give-replacement-${report.id}`}
                        >
                          <RefreshCw className="w-4 h-4" />
                          Give Replacement
                        </button>
                        <button
                          onClick={() => setRefundModal(report)}
                          className="flex-1 py-2.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
                          data-testid={`give-refund-${report.id}`}
                        >
                          <DollarSign className="w-4 h-4" />
                          Give Refund
                        </button>
                      </div>
                      {/* Mark as Resolved */}
                      <button
                        onClick={() => setSelectedReport(report)}
                        className="w-full py-2.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
                        data-testid={`resolve-report-${report.id}`}
                      >
                        <CheckCircle className="w-4 h-4" />
                        Mark Resolved (No Action Needed)
                      </button>
                    </div>
                  )}

                  {/* Resolution/Replacement/Refund Info */}
                  {report.status === 'replaced' && (
                    <div className="mt-3 p-3 bg-cyan-500/10 rounded-lg border border-cyan-500/20">
                      <p className="text-xs text-cyan-400 mb-1">Replacement Given ({report.replacement_by}):</p>
                      <code className="text-sm text-zinc-200 font-mono">{report.replacement_credentials}</code>
                      {report.replacement_note && <p className="text-sm text-zinc-400 mt-1">Note: {report.replacement_note}</p>}
                    </div>
                  )}
                  {report.status === 'refunded' && (
                    <div className="mt-3 p-3 bg-blue-500/10 rounded-lg border border-blue-500/20">
                      <p className="text-xs text-blue-400 mb-1">Refund Processed ({report.refunded_by}):</p>
                      <p className="text-sm text-zinc-200">Amount: ৳{report.refund_amount || report.product_price}</p>
                      {report.refund_note && <p className="text-sm text-zinc-400 mt-1">Note: {report.refund_note}</p>}
                    </div>
                  )}
                  {report.status === 'resolved' && report.resolution_note && (
                    <div className="mt-3 p-3 bg-emerald-500/10 rounded-lg border border-emerald-500/20">
                      <p className="text-xs text-emerald-400 mb-1">Resolution Note:</p>
                      <p className="text-sm text-zinc-300">{report.resolution_note}</p>
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Reject Application Modal */}
      {selectedApplication && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md bg-zinc-900 rounded-2xl p-6 border border-zinc-800"
          >
            <h3 className="text-lg font-semibold text-zinc-100 mb-4">
              Reject Application
            </h3>
            <p className="text-sm text-zinc-400 mb-4">
              Rejecting application for "{selectedApplication.shop_name}"
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for rejection (optional)"
              rows={3}
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-indigo-500 resize-none"
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => {
                  setSelectedApplication(null);
                  setRejectReason('');
                }}
                className="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleReject(selectedApplication.id)}
                disabled={processing}
                className="flex-1 py-2 bg-red-500 hover:bg-red-600 text-white rounded-xl font-medium transition-colors flex items-center justify-center gap-2"
              >
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Reject
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Reject Product Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md bg-zinc-900 rounded-2xl p-6 border border-zinc-800"
          >
            <h3 className="text-lg font-semibold text-zinc-100 mb-4">
              Reject Product
            </h3>
            <p className="text-sm text-zinc-400 mb-4">
              Rejecting "{selectedProduct.name}" by {selectedProduct.shop_name}
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for rejection (optional)"
              rows={3}
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-indigo-500 resize-none"
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => {
                  setSelectedProduct(null);
                  setRejectReason('');
                }}
                className="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleRejectProduct(selectedProduct.id)}
                disabled={processing}
                className="flex-1 py-2 bg-red-500 hover:bg-red-600 text-white rounded-xl font-medium transition-colors flex items-center justify-center gap-2"
              >
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Reject
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Resolution Note Modal */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md bg-zinc-900 rounded-2xl p-6 border border-zinc-800"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
                <CheckCircle className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-zinc-100">Resolve Report</h3>
                <p className="text-sm text-zinc-400">{selectedReport.product_name}</p>
              </div>
            </div>
            <textarea
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder="Add a resolution note (optional)"
              rows={3}
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500 resize-none"
              data-testid="resolution-note-input"
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => {
                  setSelectedReport(null);
                  setResolutionNote('');
                }}
                className="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleUpdateReportStatus(selectedReport.id, 'resolved')}
                disabled={processing}
                className="flex-1 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-medium transition-colors flex items-center justify-center gap-2"
              >
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Mark Resolved
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Send Note Modal */}
      {noteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md bg-zinc-900 rounded-2xl p-6 border border-zinc-800"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-indigo-500/20 flex items-center justify-center">
                <Send className="w-5 h-5 text-indigo-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-zinc-100">Send Note to User</h3>
                <p className="text-sm text-zinc-400">{noteModal.product_name} - {noteModal.user_name}</p>
              </div>
            </div>
            <textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Enter your message to the user..."
              rows={4}
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-indigo-500 resize-none"
              data-testid="note-text-input"
            />
            <p className="text-xs text-zinc-500 mt-2">This message will be sent to the user via Telegram</p>
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => {
                  setNoteModal(null);
                  setNoteText('');
                }}
                className="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSendNote}
                disabled={processing || !noteText.trim()}
                className="flex-1 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Send Note
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Give Replacement Modal */}
      {replacementModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md bg-zinc-900 rounded-2xl p-6 border border-zinc-800"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-cyan-500/20 flex items-center justify-center">
                <RefreshCw className="w-5 h-5 text-cyan-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-zinc-100">Give Replacement</h3>
                <p className="text-sm text-zinc-400">{replacementModal.product_name}</p>
              </div>
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-zinc-300 mb-2">New Credentials *</label>
              <textarea
                value={replacementCredentials}
                onChange={(e) => setReplacementCredentials(e.target.value)}
                placeholder="Enter replacement credentials..."
                rows={3}
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-cyan-500 resize-none font-mono text-sm"
                data-testid="replacement-credentials-input"
              />
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-zinc-300 mb-2">Note (optional)</label>
              <input
                type="text"
                value={replacementNote}
                onChange={(e) => setReplacementNote(e.target.value)}
                placeholder="Add a note..."
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-cyan-500"
              />
            </div>
            <p className="text-xs text-zinc-500 mb-4">The user will receive the replacement via Telegram</p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setReplacementModal(null);
                  setReplacementCredentials('');
                  setReplacementNote('');
                }}
                className="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleGiveReplacement}
                disabled={processing || !replacementCredentials.trim()}
                className="flex-1 py-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-xl font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                Give Replacement
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Give Refund Modal */}
      {refundModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md bg-zinc-900 rounded-2xl p-6 border border-zinc-800"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center">
                <DollarSign className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-zinc-100">Give Refund</h3>
                <p className="text-sm text-zinc-400">{refundModal.product_name}</p>
              </div>
            </div>
            <div className="p-4 bg-amber-500/10 rounded-xl border border-amber-500/20 mb-4">
              <p className="text-amber-400 font-medium">Refund Amount: ৳{refundModal.product_price}</p>
              <p className="text-xs text-zinc-400 mt-1">This amount will be added to the user&apos;s balance</p>
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-zinc-300 mb-2">Note (optional)</label>
              <input
                type="text"
                value={refundNote}
                onChange={(e) => setRefundNote(e.target.value)}
                placeholder="Add a note..."
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
            </div>
            <p className="text-xs text-zinc-500 mb-4">The user will be notified via Telegram</p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setRefundModal(null);
                  setRefundNote('');
                }}
                className="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleGiveRefund}
                disabled={processing}
                className="flex-1 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-medium transition-colors flex items-center justify-center gap-2"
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

export default SellerManagement;

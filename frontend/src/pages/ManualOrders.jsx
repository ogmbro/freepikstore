import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Package, Clock, CheckCircle, User, Send, 
  AlertCircle, RefreshCw, ChevronRight, X
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const ManualOrders = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [deliveryContent, setDeliveryContent] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [delivering, setDelivering] = useState(false);

  useEffect(() => {
    fetchOrders();
    // Poll for new orders every 30 seconds
    const interval = setInterval(fetchOrders, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchOrders = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/admin/manual-orders`);
      setOrders(response.data.orders || []);
    } catch (error) {
      console.error('Error fetching orders:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeliver = async () => {
    if (!selectedOrder || !deliveryContent.trim()) {
      toast.error('Please enter delivery content');
      return;
    }

    setDelivering(true);
    try {
      await axios.post(`${API_URL}/api/admin/manual-orders/${selectedOrder.id}/deliver`, {
        delivery_content: deliveryContent,
        delivery_notes: deliveryNotes
      });
      toast.success('Order delivered successfully! User has been notified.');
      setSelectedOrder(null);
      setDeliveryContent('');
      setDeliveryNotes('');
      fetchOrders();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to deliver order');
    } finally {
      setDelivering(false);
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} min ago`;
    if (diffHours < 24) return `${diffHours} hours ago`;
    return date.toLocaleDateString();
  };

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white p-4 sm:p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Manual Orders</h1>
            <p className="text-zinc-400 text-sm">Orders that require manual delivery</p>
          </div>
          <button
            onClick={fetchOrders}
            className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 transition-colors"
          >
            <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-zinc-900 rounded-xl p-4 border border-zinc-800">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-500/10">
                <Clock className="h-5 w-5 text-amber-500" />
              </div>
              <div>
                <p className="text-2xl font-bold">{orders.filter(o => o.status === 'pending').length}</p>
                <p className="text-xs text-zinc-500">Pending</p>
              </div>
            </div>
          </div>
          <div className="bg-zinc-900 rounded-xl p-4 border border-zinc-800">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-500/10">
                <Package className="h-5 w-5 text-blue-500" />
              </div>
              <div>
                <p className="text-2xl font-bold">{orders.filter(o => o.status === 'processing').length}</p>
                <p className="text-xs text-zinc-500">Processing</p>
              </div>
            </div>
          </div>
        </div>

        {/* Orders List */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin h-8 w-8 border-4 border-violet-500 border-t-transparent rounded-full"></div>
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center py-16 bg-zinc-900/50 rounded-2xl border border-zinc-800">
            <CheckCircle className="h-16 w-16 mx-auto mb-4 text-emerald-500" />
            <h3 className="text-xl font-semibold mb-2">All Caught Up!</h3>
            <p className="text-zinc-400">No pending manual orders</p>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => (
              <motion.div
                key={order.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`bg-zinc-900 rounded-xl border overflow-hidden ${
                  order.status === 'pending' ? 'border-amber-500/50' : 'border-zinc-800'
                }`}
              >
                <div className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <Package className="h-4 w-4 text-violet-400" />
                        <span className="font-semibold">{order.product_name}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${
                          order.status === 'pending' 
                            ? 'bg-amber-500/10 text-amber-400' 
                            : 'bg-blue-500/10 text-blue-400'
                        }`}>
                          {order.status}
                        </span>
                      </div>
                      
                      <div className="flex flex-wrap items-center gap-3 text-sm text-zinc-400">
                        <span className="flex items-center gap-1">
                          <User className="h-3.5 w-3.5" />
                          {order.user?.name || order.user?.email || order.user_id}
                        </span>
                        <span>৳{order.price}</span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {formatDate(order.purchased_at)}
                        </span>
                      </div>
                    </div>
                    
                    <button
                      onClick={() => setSelectedOrder(order)}
                      className="px-4 py-2 bg-violet-600 hover:bg-violet-700 rounded-lg text-sm font-medium flex items-center gap-1"
                    >
                      Deliver <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                
                {order.status === 'pending' && (
                  <div className="px-4 py-2 bg-amber-500/5 border-t border-amber-500/20 flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-amber-400" />
                    <span className="text-xs text-amber-400">Waiting for delivery - {formatDate(order.purchased_at)}</span>
                  </div>
                )}
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* Delivery Modal */}
      <AnimatePresence>
        {selectedOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4"
            onClick={() => setSelectedOrder(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-zinc-900 rounded-2xl w-full max-w-lg border border-zinc-800"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-4 border-b border-zinc-800">
                <h2 className="text-lg font-bold">Deliver Order</h2>
                <button 
                  onClick={() => setSelectedOrder(null)}
                  className="p-2 hover:bg-zinc-800 rounded-lg"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="p-4 space-y-4">
                {/* Order Info */}
                <div className="p-3 bg-zinc-800/50 rounded-xl">
                  <div className="flex items-center gap-2 mb-2">
                    <Package className="h-4 w-4 text-violet-400" />
                    <span className="font-medium">{selectedOrder.product_name}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm text-zinc-400">
                    <div>Price: ৳{selectedOrder.price}</div>
                    <div>User: {selectedOrder.user?.name || selectedOrder.user_id}</div>
                  </div>
                </div>

                {/* Delivery Content */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Delivery Content (Email, Password, etc.) <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    value={deliveryContent}
                    onChange={(e) => setDeliveryContent(e.target.value)}
                    placeholder="Enter credentials to deliver...&#10;Example:&#10;Email: user@example.com&#10;Password: secretpass123"
                    rows={5}
                    className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 resize-none"
                  />
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    placeholder="Any additional notes..."
                    className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500"
                  />
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setSelectedOrder(null)}
                    className="flex-1 px-4 py-2.5 border border-zinc-700 text-zinc-300 rounded-xl hover:bg-zinc-800"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeliver}
                    disabled={delivering || !deliveryContent.trim()}
                    className="flex-1 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {delivering ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        Delivering...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        Deliver Now
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ManualOrders;

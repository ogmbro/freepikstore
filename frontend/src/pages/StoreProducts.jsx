import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, Trash2, Edit2, Save, X, FolderOpen, Upload, Package,
  Eye, EyeOff, Star, StarOff, ChevronRight, Search, Image,
  Zap, User, Key, Mail, FileText
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const StoreProducts = () => {
  const [folders, setFolders] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [editingFolder, setEditingFolder] = useState(null);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [stockItems, setStockItems] = useState([]);
  const [showStockForm, setShowStockForm] = useState(false);
  const [editingStock, setEditingStock] = useState(null);
  const [uploading, setUploading] = useState(false);
  
  const [folderForm, setFolderForm] = useState({
    name: '',
    description: '',
    category_id: '',
    image_url: '',
    base_price: 0,
    reseller_price: '',
    is_active: true,
    featured: false,
    delivery_type: 'instant', // 'instant' or 'manual'
    warranty_days: 30,
    manual_delivery_message: 'Our Moderator will contact you within 5-10 minutes to deliver your product',
    // Instant delivery credentials
    credentials_type: 'email_password', // 'email_password', 'cookie', 'license_key', 'custom'
    credentials_email: '',
    credentials_password: '',
    credentials_cookie: '',
    credentials_custom: ''
  });
  
  const [stockForm, setStockForm] = useState({
    delivery_type: 'instant', // 'instant' or 'manual'
    credential_type: 'email_password', // 'email_password', 'cookie', 'license_key', 'custom'
    account_email: '',
    account_password: '',
    cookie: '',
    license_key: '',
    custom_content: '',
    delivery_content: '',
    price: '',
    reseller_price: '',
    credits: '',
    expiry_date: '',
    custom_image_url: '',
    notes: '',
    warranty_days: 30
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [foldersRes, categoriesRes] = await Promise.all([
        axios.get(`${API_URL}/api/admin/product-folders`),
        axios.get(`${API_URL}/api/admin/categories`)
      ]);
      setFolders(foldersRes.data.folders || []);
      setCategories(categoriesRes.data.categories || []);
    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const fetchStockItems = async (folderId) => {
    try {
      const response = await axios.get(`${API_URL}/api/admin/product-stock/${folderId}`);
      setStockItems(response.data.items || []);
    } catch (error) {
      console.error('Error fetching stock:', error);
      toast.error('Failed to load stock items');
    }
  };

  const handleImageUpload = async (e, type = 'folder') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    try {
      const response = await axios.post(`${API_URL}/api/admin/product-folders/upload-image`, formData);
      if (type === 'folder') {
        setFolderForm(prev => ({ ...prev, image_url: response.data.image_url }));
      } else {
        setStockForm(prev => ({ ...prev, custom_image_url: response.data.image_url }));
      }
      toast.success('Image uploaded');
    } catch (error) {
      console.error('Error uploading image:', error);
      toast.error('Failed to upload image');
    } finally {
      setUploading(false);
    }
  };

  const handleFolderSubmit = async (e) => {
    e.preventDefault();
    if (!folderForm.name.trim()) {
      toast.error('Product name is required');
      return;
    }

    try {
      if (editingFolder) {
        await axios.put(`${API_URL}/api/admin/product-folders/${editingFolder.id}`, folderForm);
        toast.success('Product updated');
      } else {
        await axios.post(`${API_URL}/api/admin/product-folders`, folderForm);
        toast.success('Product created');
      }
      fetchData();
      resetFolderForm();
    } catch (error) {
      console.error('Error saving product:', error);
      toast.error('Failed to save product');
    }
  };

  const handleDeleteFolder = async (folderId) => {
    if (!window.confirm('Delete this product and all its stock items?')) return;
    
    try {
      await axios.delete(`${API_URL}/api/admin/product-folders/${folderId}`);
      toast.success('Product deleted');
      if (selectedFolder?.id === folderId) setSelectedFolder(null);
      fetchData();
    } catch (error) {
      console.error('Error deleting product:', error);
      toast.error('Failed to delete product');
    }
  };

  const handleStockSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFolder) return;

    try {
      // Build delivery content based on credential type
      let deliveryContent = stockForm.delivery_content;
      if (stockForm.credential_type === 'email_password') {
        deliveryContent = `Email: ${stockForm.account_email}\nPassword: ${stockForm.account_password}`;
      } else if (stockForm.credential_type === 'cookie') {
        deliveryContent = stockForm.cookie;
      } else if (stockForm.credential_type === 'license_key') {
        deliveryContent = stockForm.license_key;
      } else if (stockForm.credential_type === 'custom') {
        deliveryContent = stockForm.custom_content;
      }

      const data = {
        folder_id: selectedFolder.id,
        delivery_type: stockForm.delivery_type,
        credential_type: stockForm.credential_type,
        account_email: stockForm.account_email,
        account_password: stockForm.account_password,
        cookie: stockForm.cookie,
        license_key: stockForm.license_key,
        custom_content: stockForm.custom_content,
        delivery_content: deliveryContent,
        price: stockForm.price ? parseFloat(stockForm.price) : null,
        reseller_price: stockForm.reseller_price ? parseFloat(stockForm.reseller_price) : null,
        credits: stockForm.credits ? parseInt(stockForm.credits) : null,
        expiry_date: stockForm.expiry_date,
        custom_image_url: stockForm.custom_image_url,
        notes: stockForm.notes,
        warranty_days: stockForm.warranty_days || 30
      };

      if (editingStock) {
        await axios.put(`${API_URL}/api/admin/product-stock/${editingStock.id}`, data);
        toast.success('Stock item updated');
      } else {
        await axios.post(`${API_URL}/api/admin/product-stock`, data);
        toast.success('Stock item added');
      }
      fetchStockItems(selectedFolder.id);
      fetchData();
      resetStockForm();
    } catch (error) {
      console.error('Error saving stock:', error);
      toast.error('Failed to save stock item');
    }
  };

  const handleDeleteStock = async (itemId) => {
    if (!window.confirm('Delete this stock item?')) return;
    
    try {
      await axios.delete(`${API_URL}/api/admin/product-stock/${itemId}`);
      toast.success('Stock item deleted');
      fetchStockItems(selectedFolder.id);
      fetchData();
    } catch (error) {
      console.error('Error deleting stock:', error);
      toast.error('Failed to delete stock item');
    }
  };

  const toggleFolderActive = async (folder) => {
    try {
      await axios.put(`${API_URL}/api/admin/product-folders/${folder.id}`, {
        ...folder,
        is_active: !folder.is_active
      });
      toast.success(folder.is_active ? 'Product hidden' : 'Product visible');
      fetchData();
    } catch (error) {
      toast.error('Failed to update product');
    }
  };

  const toggleFolderFeatured = async (folder) => {
    try {
      await axios.put(`${API_URL}/api/admin/product-folders/${folder.id}`, {
        ...folder,
        featured: !folder.featured
      });
      toast.success(folder.featured ? 'Removed from featured' : 'Added to featured');
      fetchData();
    } catch (error) {
      toast.error('Failed to update product');
    }
  };

  const editFolder = (folder) => {
    setEditingFolder(folder);
    setFolderForm({
      name: folder.name || '',
      description: folder.description || '',
      category_id: folder.category_id || '',
      image_url: folder.image_url || '',
      base_price: folder.base_price || 0,
      reseller_price: folder.reseller_price || '',
      is_active: folder.is_active ?? true,
      featured: folder.featured ?? false,
      delivery_type: folder.delivery_type || 'instant',
      warranty_days: folder.warranty_days || 30,
      manual_delivery_message: folder.manual_delivery_message || 'Our Moderator will contact you within 5-10 minutes to deliver your product',
      credentials_type: folder.credentials_type || 'email_password',
      credentials_email: folder.credentials_email || '',
      credentials_password: folder.credentials_password || '',
      credentials_cookie: folder.credentials_cookie || '',
      credentials_custom: folder.credentials_custom || ''
    });
    setShowFolderForm(true);
  };

  const openFolderStock = (folder) => {
    setSelectedFolder(folder);
    fetchStockItems(folder.id);
  };

  const resetFolderForm = () => {
    setShowFolderForm(false);
    setEditingFolder(null);
    setFolderForm({
      name: '',
      description: '',
      category_id: '',
      image_url: '',
      base_price: 0,
      reseller_price: '',
      is_active: true,
      featured: false,
      delivery_type: 'instant',
      warranty_days: 30,
      manual_delivery_message: 'Our Moderator will contact you within 5-10 minutes to deliver your product',
      credentials_type: 'email_password',
      credentials_email: '',
      credentials_password: '',
      credentials_cookie: '',
      credentials_custom: ''
    });
  };

  const resetStockForm = () => {
    setShowStockForm(false);
    setEditingStock(null);
    setStockForm({
      delivery_type: 'instant',
      credential_type: 'email_password',
      account_email: '',
      account_password: '',
      cookie: '',
      license_key: '',
      custom_content: '',
      delivery_content: '',
      price: '',
      reseller_price: '',
      credits: '',
      expiry_date: '',
      custom_image_url: '',
      notes: '',
      warranty_days: 30
    });
  };

  const getCategoryName = (categoryId) => {
    const cat = categories.find(c => c.id === categoryId);
    return cat?.name || 'Uncategorized';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin h-8 w-8 border-4 border-violet-500 border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Product Management</h1>
          <p className="text-slate-400 mt-1">
            {selectedFolder ? `Stock in "${selectedFolder.name}"` : 'Manage products and stock'}
          </p>
        </div>
        <div className="flex gap-2">
          {selectedFolder && (
            <button
              onClick={() => setSelectedFolder(null)}
              className="px-4 py-2.5 border border-zinc-700 text-zinc-300 rounded-xl hover:bg-zinc-800 transition-colors"
            >
              ← Back to Products
            </button>
          )}
          <button
            onClick={() => selectedFolder ? setShowStockForm(true) : setShowFolderForm(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition-colors"
          >
            <Plus className="h-5 w-5" />
            {selectedFolder ? 'Add Stock' : 'Add Product'}
          </button>
        </div>
      </div>

      {/* Product Folder Form Modal */}
      <AnimatePresence>
        {showFolderForm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-zinc-900 rounded-2xl w-full max-w-lg border border-zinc-800 max-h-[90vh] overflow-y-auto"
            >
              <div className="sticky top-0 bg-zinc-900 border-b border-zinc-800 px-6 py-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">
                  {editingFolder ? 'Edit Product' : 'Add New Product'}
                </h2>
                <button onClick={resetFolderForm} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleFolderSubmit} className="p-6 space-y-4">
                {/* Image Preview */}
                <div className="flex items-center gap-4">
                  <div className={`w-20 h-20 rounded-xl flex items-center justify-center overflow-hidden ${
                    folderForm.image_url ? '' : 'bg-zinc-800'
                  }`}>
                    {folderForm.image_url ? (
                      <img 
                        src={folderForm.image_url.startsWith('/api') ? API_URL + folderForm.image_url : folderForm.image_url}
                        alt="Product"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Image className="h-8 w-8 text-zinc-600" />
                    )}
                  </div>
                  <div className="flex-1">
                    <label className="block text-sm text-zinc-400 mb-2">Product Image</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={folderForm.image_url}
                        onChange={(e) => setFolderForm(prev => ({ ...prev, image_url: e.target.value }))}
                        placeholder="Image URL..."
                        className="flex-1 px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm"
                      />
                      <label className="px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg cursor-pointer hover:bg-zinc-700">
                        <Upload className="h-4 w-4 text-zinc-400" />
                        <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, 'folder')} className="hidden" />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Name */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Product Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={folderForm.name}
                    onChange={(e) => setFolderForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Freepik Premium, Netflix Account"
                    className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500"
                    required
                  />
                </div>

                {/* Category */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Category</label>
                  <select
                    value={folderForm.category_id}
                    onChange={(e) => setFolderForm(prev => ({ ...prev, category_id: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white"
                  >
                    <option value="">Select Category</option>
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Description</label>
                  <textarea
                    value={folderForm.description}
                    onChange={(e) => setFolderForm(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="Product description..."
                    rows={2}
                    className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 resize-none"
                  />
                </div>

                {/* Base Price */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Base Price (৳)</label>
                  <input
                    type="number"
                    value={folderForm.base_price}
                    onChange={(e) => setFolderForm(prev => ({ ...prev, base_price: parseFloat(e.target.value) || 0 }))}
                    placeholder="0"
                    className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white"
                  />
                  <p className="text-xs text-zinc-500 mt-1">Default price for stock items without custom price</p>
                </div>

                {/* Reseller Price */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Reseller Price (৳) <span className="text-zinc-500 text-xs">(Optional)</span>
                  </label>
                  <input
                    type="number"
                    value={folderForm.reseller_price}
                    onChange={(e) => setFolderForm(prev => ({ ...prev, reseller_price: e.target.value ? parseFloat(e.target.value) : '' }))}
                    placeholder="Leave empty to use base price"
                    className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white"
                  />
                  <p className="text-xs text-violet-400 mt-1">Special price only visible to approved resellers</p>
                </div>

                {/* Delivery Type */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Delivery Type</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setFolderForm(prev => ({ ...prev, delivery_type: 'instant' }))}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        folderForm.delivery_type === 'instant'
                          ? 'border-emerald-500 bg-emerald-500/10'
                          : 'border-zinc-700 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-lg">⚡</span>
                        <span className={`font-medium ${folderForm.delivery_type === 'instant' ? 'text-emerald-400' : 'text-white'}`}>
                          Instant
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500">Auto-deliver credentials immediately</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFolderForm(prev => ({ ...prev, delivery_type: 'manual' }))}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        folderForm.delivery_type === 'manual'
                          ? 'border-amber-500 bg-amber-500/10'
                          : 'border-zinc-700 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-lg">👤</span>
                        <span className={`font-medium ${folderForm.delivery_type === 'manual' ? 'text-amber-400' : 'text-white'}`}>
                          Manual
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500">Admin delivers manually (5-10 min)</p>
                    </button>
                  </div>
                </div>

                {/* Instant Delivery Credentials Section */}
                {folderForm.delivery_type === 'instant' && (
                  <div className="p-4 bg-emerald-500/5 border border-emerald-500/20 rounded-xl space-y-4">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-lg">🔐</span>
                      <span className="font-medium text-emerald-400">Product Credentials</span>
                    </div>
                    
                    {/* Credential Type Selection */}
                    <div>
                      <label className="block text-sm font-medium text-zinc-300 mb-2">Credential Type</label>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { value: 'email_password', label: '📧 Email & Password', desc: 'For accounts' },
                          { value: 'cookie', label: '🍪 Cookie', desc: 'For Freepik etc.' },
                          { value: 'license_key', label: '🔑 License Key', desc: 'For software' },
                          { value: 'custom', label: '📝 Custom', desc: 'Any format' }
                        ].map(type => (
                          <button
                            key={type.value}
                            type="button"
                            onClick={() => setFolderForm(prev => ({ ...prev, credentials_type: type.value }))}
                            className={`p-2.5 rounded-lg border text-left transition-all ${
                              folderForm.credentials_type === type.value
                                ? 'border-emerald-500 bg-emerald-500/10'
                                : 'border-zinc-700 hover:border-zinc-600'
                            }`}
                          >
                            <span className={`text-sm font-medium ${folderForm.credentials_type === type.value ? 'text-emerald-400' : 'text-white'}`}>
                              {type.label}
                            </span>
                            <p className="text-xs text-zinc-500">{type.desc}</p>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Email & Password Fields */}
                    {folderForm.credentials_type === 'email_password' && (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-sm font-medium text-zinc-300 mb-1.5">Email</label>
                          <input
                            type="email"
                            value={folderForm.credentials_email}
                            onChange={(e) => setFolderForm(prev => ({ ...prev, credentials_email: e.target.value }))}
                            placeholder="user@example.com"
                            className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-zinc-300 mb-1.5">Password</label>
                          <input
                            type="text"
                            value={folderForm.credentials_password}
                            onChange={(e) => setFolderForm(prev => ({ ...prev, credentials_password: e.target.value }))}
                            placeholder="password123"
                            className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500"
                          />
                        </div>
                      </div>
                    )}

                    {/* Cookie Field */}
                    {folderForm.credentials_type === 'cookie' && (
                      <div>
                        <label className="block text-sm font-medium text-zinc-300 mb-1.5">Cookie Content</label>
                        <textarea
                          value={folderForm.credentials_cookie}
                          onChange={(e) => setFolderForm(prev => ({ ...prev, credentials_cookie: e.target.value }))}
                          placeholder="Paste cookie content here..."
                          rows={4}
                          className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 resize-none font-mono text-sm"
                        />
                      </div>
                    )}

                    {/* License Key Field */}
                    {folderForm.credentials_type === 'license_key' && (
                      <div>
                        <label className="block text-sm font-medium text-zinc-300 mb-1.5">License Key</label>
                        <input
                          type="text"
                          value={folderForm.credentials_custom}
                          onChange={(e) => setFolderForm(prev => ({ ...prev, credentials_custom: e.target.value }))}
                          placeholder="XXXX-XXXX-XXXX-XXXX"
                          className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 font-mono"
                        />
                      </div>
                    )}

                    {/* Custom Field */}
                    {folderForm.credentials_type === 'custom' && (
                      <div>
                        <label className="block text-sm font-medium text-zinc-300 mb-1.5">Credentials (Any Format)</label>
                        <textarea
                          value={folderForm.credentials_custom}
                          onChange={(e) => setFolderForm(prev => ({ ...prev, credentials_custom: e.target.value }))}
                          placeholder="Enter credentials in any format...&#10;Example:&#10;Username: john&#10;Password: secret123&#10;PIN: 1234"
                          rows={4}
                          className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 resize-none"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Manual Delivery Message */}
                {folderForm.delivery_type === 'manual' && (
                  <div>
                    <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                      Message to Buyer (after purchase)
                    </label>
                    <textarea
                      value={folderForm.manual_delivery_message}
                      onChange={(e) => setFolderForm(prev => ({ ...prev, manual_delivery_message: e.target.value }))}
                      placeholder="Message shown to buyer..."
                      rows={2}
                      className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 resize-none"
                    />
                  </div>
                )}

                {/* Warranty Days - Manual Input */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Warranty Period (Days)</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      value={folderForm.warranty_days}
                      onChange={(e) => setFolderForm(prev => ({ ...prev, warranty_days: parseInt(e.target.value) || 0 }))}
                      min="0"
                      max="365"
                      placeholder="30"
                      className="w-32 px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white text-center"
                    />
                    <span className="text-zinc-400">days</span>
                    <div className="flex gap-1 ml-auto">
                      {[7, 14, 30].map(days => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => setFolderForm(prev => ({ ...prev, warranty_days: days }))}
                          className="px-2 py-1 text-xs rounded bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-white"
                        >
                          {days}d
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-zinc-500 mt-1">Set 0 for no warranty</p>
                </div>

                {/* Toggles */}
                <div className="flex gap-6">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setFolderForm(prev => ({ ...prev, is_active: !prev.is_active }))}
                      className={`w-10 h-5 rounded-full transition-colors relative ${folderForm.is_active ? 'bg-emerald-500' : 'bg-zinc-600'}`}
                    >
                      <span className={`absolute w-4 h-4 bg-white rounded-full top-0.5 transition-transform ${folderForm.is_active ? 'translate-x-5' : 'translate-x-0.5'}`} />
                    </button>
                    <span className="text-sm text-zinc-300">Active</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setFolderForm(prev => ({ ...prev, featured: !prev.featured }))}
                      className={`w-10 h-5 rounded-full transition-colors relative ${folderForm.featured ? 'bg-amber-500' : 'bg-zinc-600'}`}
                    >
                      <span className={`absolute w-4 h-4 bg-white rounded-full top-0.5 transition-transform ${folderForm.featured ? 'translate-x-5' : 'translate-x-0.5'}`} />
                    </button>
                    <span className="text-sm text-zinc-300">Featured</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-4 border-t border-zinc-800">
                  <button
                    type="button"
                    onClick={resetFolderForm}
                    className="flex-1 px-4 py-2.5 border border-zinc-700 text-zinc-300 rounded-xl hover:bg-zinc-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-violet-600 text-white rounded-xl hover:bg-violet-700 flex items-center justify-center gap-2"
                  >
                    <Save className="h-4 w-4" />
                    {editingFolder ? 'Update' : 'Create'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stock Item Form Modal */}
      <AnimatePresence>
        {showStockForm && selectedFolder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-zinc-900 rounded-2xl w-full max-w-lg border border-zinc-800 max-h-[90vh] overflow-y-auto"
            >
              <div className="sticky top-0 bg-zinc-900 border-b border-zinc-800 px-6 py-4 flex items-center justify-between z-10">
                <h2 className="text-lg font-bold text-white">
                  {editingStock ? 'Edit Stock Item' : 'Add Stock Item'}
                </h2>
                <button onClick={resetStockForm} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleStockSubmit} className="p-6 space-y-5">
                {/* Delivery Type */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-2">Delivery Type</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setStockForm(prev => ({ ...prev, delivery_type: 'instant' }))}
                      className={`p-3 rounded-xl border-2 text-left transition-all ${
                        stockForm.delivery_type === 'instant'
                          ? 'border-emerald-500 bg-emerald-500/10'
                          : 'border-zinc-700 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <Zap className={`h-4 w-4 ${stockForm.delivery_type === 'instant' ? 'text-emerald-400' : 'text-zinc-500'}`} />
                        <span className={`font-medium ${stockForm.delivery_type === 'instant' ? 'text-emerald-400' : 'text-zinc-300'}`}>Instant</span>
                      </div>
                      <p className="text-xs text-zinc-500">Auto-deliver credentials immediately</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStockForm(prev => ({ ...prev, delivery_type: 'manual' }))}
                      className={`p-3 rounded-xl border-2 text-left transition-all ${
                        stockForm.delivery_type === 'manual'
                          ? 'border-violet-500 bg-violet-500/10'
                          : 'border-zinc-700 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <User className={`h-4 w-4 ${stockForm.delivery_type === 'manual' ? 'text-violet-400' : 'text-zinc-500'}`} />
                        <span className={`font-medium ${stockForm.delivery_type === 'manual' ? 'text-violet-400' : 'text-zinc-300'}`}>Manual</span>
                      </div>
                      <p className="text-xs text-zinc-500">Admin delivers manually (5-10 min)</p>
                    </button>
                  </div>
                </div>

                {/* Product Credentials Section */}
                <div className="bg-zinc-800/50 rounded-xl p-4 border border-zinc-700/50">
                  <div className="flex items-center gap-2 mb-3">
                    <Key className="h-4 w-4 text-amber-400" />
                    <span className="font-medium text-amber-400">Product Credentials</span>
                  </div>

                  {/* Credential Type */}
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-zinc-300 mb-2">Credential Type</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setStockForm(prev => ({ ...prev, credential_type: 'email_password' }))}
                        className={`p-2.5 rounded-lg border text-left transition-all ${
                          stockForm.credential_type === 'email_password'
                            ? 'border-emerald-500 bg-emerald-500/10'
                            : 'border-zinc-700 hover:border-zinc-600'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Mail className={`h-3.5 w-3.5 ${stockForm.credential_type === 'email_password' ? 'text-emerald-400' : 'text-zinc-500'}`} />
                          <span className={`text-sm font-medium ${stockForm.credential_type === 'email_password' ? 'text-emerald-400' : 'text-zinc-300'}`}>Email & Password</span>
                        </div>
                        <p className="text-xs text-zinc-500 mt-0.5 ml-5">For accounts</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStockForm(prev => ({ ...prev, credential_type: 'cookie' }))}
                        className={`p-2.5 rounded-lg border text-left transition-all ${
                          stockForm.credential_type === 'cookie'
                            ? 'border-amber-500 bg-amber-500/10'
                            : 'border-zinc-700 hover:border-zinc-600'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`text-sm ${stockForm.credential_type === 'cookie' ? '' : 'grayscale opacity-60'}`}>🍪</span>
                          <span className={`text-sm font-medium ${stockForm.credential_type === 'cookie' ? 'text-amber-400' : 'text-zinc-300'}`}>Cookie</span>
                        </div>
                        <p className="text-xs text-zinc-500 mt-0.5 ml-5">For Freepik etc.</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStockForm(prev => ({ ...prev, credential_type: 'license_key' }))}
                        className={`p-2.5 rounded-lg border text-left transition-all ${
                          stockForm.credential_type === 'license_key'
                            ? 'border-orange-500 bg-orange-500/10'
                            : 'border-zinc-700 hover:border-zinc-600'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Key className={`h-3.5 w-3.5 ${stockForm.credential_type === 'license_key' ? 'text-orange-400' : 'text-zinc-500'}`} />
                          <span className={`text-sm font-medium ${stockForm.credential_type === 'license_key' ? 'text-orange-400' : 'text-zinc-300'}`}>License Key</span>
                        </div>
                        <p className="text-xs text-zinc-500 mt-0.5 ml-5">For software</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStockForm(prev => ({ ...prev, credential_type: 'custom' }))}
                        className={`p-2.5 rounded-lg border text-left transition-all ${
                          stockForm.credential_type === 'custom'
                            ? 'border-blue-500 bg-blue-500/10'
                            : 'border-zinc-700 hover:border-zinc-600'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <FileText className={`h-3.5 w-3.5 ${stockForm.credential_type === 'custom' ? 'text-blue-400' : 'text-zinc-500'}`} />
                          <span className={`text-sm font-medium ${stockForm.credential_type === 'custom' ? 'text-blue-400' : 'text-zinc-300'}`}>Custom</span>
                        </div>
                        <p className="text-xs text-zinc-500 mt-0.5 ml-5">Any format</p>
                      </button>
                    </div>
                  </div>

                  {/* Dynamic Credential Fields */}
                  {stockForm.credential_type === 'email_password' && (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-sm font-medium text-zinc-300 mb-1.5">Email</label>
                        <input
                          type="text"
                          value={stockForm.account_email}
                          onChange={(e) => setStockForm(prev => ({ ...prev, account_email: e.target.value }))}
                          placeholder="user@example.com"
                          className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-zinc-300 mb-1.5">Password</label>
                        <input
                          type="text"
                          value={stockForm.account_password}
                          onChange={(e) => setStockForm(prev => ({ ...prev, account_password: e.target.value }))}
                          placeholder="password123"
                          className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm"
                        />
                      </div>
                    </div>
                  )}

                  {stockForm.credential_type === 'cookie' && (
                    <div>
                      <label className="block text-sm font-medium text-zinc-300 mb-1.5">Cookie Value</label>
                      <textarea
                        value={stockForm.cookie}
                        onChange={(e) => setStockForm(prev => ({ ...prev, cookie: e.target.value }))}
                        placeholder="Paste cookie string here..."
                        rows={3}
                        className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm resize-none font-mono"
                      />
                    </div>
                  )}

                  {stockForm.credential_type === 'license_key' && (
                    <div>
                      <label className="block text-sm font-medium text-zinc-300 mb-1.5">License Key</label>
                      <input
                        type="text"
                        value={stockForm.license_key}
                        onChange={(e) => setStockForm(prev => ({ ...prev, license_key: e.target.value }))}
                        placeholder="XXXX-XXXX-XXXX-XXXX"
                        className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm font-mono"
                      />
                    </div>
                  )}

                  {stockForm.credential_type === 'custom' && (
                    <div>
                      <label className="block text-sm font-medium text-zinc-300 mb-1.5">Custom Content</label>
                      <textarea
                        value={stockForm.custom_content}
                        onChange={(e) => setStockForm(prev => ({ ...prev, custom_content: e.target.value }))}
                        placeholder="Enter custom delivery content..."
                        rows={3}
                        className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm resize-none"
                      />
                    </div>
                  )}
                </div>

                {/* Warranty Period */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Warranty Period (Days)</label>
                  <input
                    type="number"
                    value={stockForm.warranty_days}
                    onChange={(e) => setStockForm(prev => ({ ...prev, warranty_days: parseInt(e.target.value) || 0 }))}
                    placeholder="30"
                    className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm"
                  />
                </div>

                {/* Price and Credits */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                      Price (৳) <span className="text-zinc-500 text-xs">Default: {selectedFolder?.base_price || 0}</span>
                    </label>
                    <input
                      type="number"
                      value={stockForm.price}
                      onChange={(e) => setStockForm(prev => ({ ...prev, price: e.target.value }))}
                      placeholder={selectedFolder?.base_price?.toString() || "0"}
                      className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-300 mb-1.5">Credits</label>
                    <input
                      type="number"
                      value={stockForm.credits}
                      onChange={(e) => setStockForm(prev => ({ ...prev, credits: e.target.value }))}
                      placeholder="e.g. 1000000"
                      className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm"
                    />
                  </div>
                </div>

                {/* Reseller Price */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Reseller Price (৳) <span className="text-zinc-500 text-xs">(Optional)</span>
                  </label>
                  <input
                    type="number"
                    value={stockForm.reseller_price}
                    onChange={(e) => setStockForm(prev => ({ ...prev, reseller_price: e.target.value }))}
                    placeholder="Leave empty to use folder's reseller price"
                    className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm"
                  />
                  <p className="text-xs text-violet-400 mt-1">Special price only visible to approved resellers</p>
                </div>

                {/* Expiry Date */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Expiry Date</label>
                  <input
                    type="date"
                    value={stockForm.expiry_date}
                    onChange={(e) => setStockForm(prev => ({ ...prev, expiry_date: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm"
                  />
                </div>

                {/* Custom Image */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Custom Image (Optional)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={stockForm.custom_image_url}
                      onChange={(e) => setStockForm(prev => ({ ...prev, custom_image_url: e.target.value }))}
                      placeholder="Override folder image..."
                      className="flex-1 px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm"
                    />
                    <label className="px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg cursor-pointer hover:bg-zinc-700">
                      <Upload className="h-4 w-4 text-zinc-400" />
                      <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, 'stock')} className="hidden" />
                    </label>
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Notes (Internal)</label>
                  <input
                    type="text"
                    value={stockForm.notes}
                    onChange={(e) => setStockForm(prev => ({ ...prev, notes: e.target.value }))}
                    placeholder="Internal notes..."
                    className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm"
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3 pt-4 border-t border-zinc-800">
                  <button
                    type="button"
                    onClick={resetStockForm}
                    className="flex-1 px-4 py-2.5 border border-zinc-700 text-zinc-300 rounded-xl hover:bg-zinc-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-violet-600 text-white rounded-xl hover:bg-violet-700 flex items-center justify-center gap-2"
                  >
                    <Save className="h-4 w-4" />
                    {editingStock ? 'Update Stock' : 'Add Stock'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Content */}
      {!selectedFolder ? (
        /* Product Folders Grid */
        folders.length === 0 ? (
          <div className="bg-zinc-900 rounded-2xl border border-zinc-800 p-12 text-center">
            <FolderOpen className="h-12 w-12 mx-auto text-zinc-600 mb-4" />
            <h3 className="text-lg font-semibold text-white mb-2">No Products Yet</h3>
            <p className="text-zinc-400 mb-6">Create your first product to start adding stock</p>
            <button
              onClick={() => setShowFolderForm(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-violet-600 text-white rounded-xl hover:bg-violet-700"
            >
              <Plus className="h-5 w-5" />
              Add First Product
            </button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {folders.map((folder) => (
              <motion.div
                key={folder.id}
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className={`bg-zinc-900 rounded-2xl border overflow-hidden cursor-pointer group ${
                  folder.is_active ? 'border-zinc-800' : 'border-zinc-800 opacity-60'
                }`}
              >
                {/* Image */}
                <div 
                  onClick={() => openFolderStock(folder)}
                  className="h-32 bg-zinc-800 flex items-center justify-center overflow-hidden relative"
                >
                  {folder.image_url ? (
                    <img 
                      src={folder.image_url.startsWith('/api') ? API_URL + folder.image_url : folder.image_url}
                      alt={folder.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <FolderOpen className="h-12 w-12 text-zinc-600" />
                  )}
                  {folder.featured && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 bg-amber-500 text-white text-xs rounded-full flex items-center gap-1">
                      <Star className="h-3 w-3" /> Featured
                    </span>
                  )}
                  <span className="absolute top-2 right-2 px-2 py-0.5 bg-violet-600 text-white text-xs rounded-full">
                    {folder.stock_count || 0} in stock
                  </span>
                </div>

                {/* Content */}
                <div className="p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div onClick={() => openFolderStock(folder)} className="flex-1">
                      <h3 className="font-semibold text-white group-hover:text-violet-400 transition-colors">
                        {folder.name}
                      </h3>
                      <p className="text-xs text-zinc-500">{getCategoryName(folder.category_id)}</p>
                    </div>
                    <span className="text-lg font-bold text-emerald-400">৳{folder.base_price}</span>
                  </div>

                  {folder.description && (
                    <p className="text-sm text-zinc-400 line-clamp-2 mb-3">{folder.description}</p>
                  )}

                  <div className="flex items-center gap-1 pt-3 border-t border-zinc-800">
                    <button
                      onClick={() => openFolderStock(folder)}
                      className="flex-1 flex items-center justify-center gap-1 py-2 text-sm text-violet-400 hover:bg-violet-500/10 rounded-lg"
                    >
                      <Package className="h-4 w-4" /> View Stock
                    </button>
                    <button
                      onClick={() => toggleFolderFeatured(folder)}
                      className={`p-2 rounded-lg ${folder.featured ? 'text-amber-400 hover:bg-amber-500/10' : 'text-zinc-500 hover:bg-zinc-800'}`}
                    >
                      {folder.featured ? <Star className="h-4 w-4" /> : <StarOff className="h-4 w-4" />}
                    </button>
                    <button
                      onClick={() => toggleFolderActive(folder)}
                      className={`p-2 rounded-lg ${folder.is_active ? 'text-emerald-400 hover:bg-emerald-500/10' : 'text-zinc-500 hover:bg-zinc-800'}`}
                    >
                      {folder.is_active ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                    <button
                      onClick={() => editFolder(folder)}
                      className="p-2 text-blue-400 hover:bg-blue-500/10 rounded-lg"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteFolder(folder.id)}
                      className="p-2 text-rose-400 hover:bg-rose-500/10 rounded-lg"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )
      ) : (
        /* Stock Items Table */
        <div className="bg-zinc-900 rounded-2xl border border-zinc-800 overflow-hidden">
          <div className="p-4 border-b border-zinc-800 flex items-center gap-4">
            {selectedFolder.image_url && (
              <img 
                src={selectedFolder.image_url.startsWith('/api') ? API_URL + selectedFolder.image_url : selectedFolder.image_url}
                alt={selectedFolder.name}
                className="w-12 h-12 rounded-lg object-cover"
              />
            )}
            <div>
              <h3 className="font-semibold text-white">{selectedFolder.name}</h3>
              <p className="text-sm text-zinc-400">{stockItems.length} items in stock</p>
            </div>
          </div>

          {stockItems.length === 0 ? (
            <div className="p-12 text-center">
              <Package className="h-12 w-12 mx-auto text-zinc-600 mb-4" />
              <h3 className="text-lg font-semibold text-white mb-2">No Stock Items</h3>
              <p className="text-zinc-400 mb-6">Add stock items to this product</p>
              <button
                onClick={() => setShowStockForm(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-violet-600 text-white rounded-xl hover:bg-violet-700"
              >
                <Plus className="h-5 w-5" />
                Add Stock Item
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-zinc-800/50">
                  <tr className="text-left text-sm text-zinc-400">
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Credits</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {stockItems.map((item) => (
                    <tr key={item.id} className={item.is_sold ? 'opacity-50' : ''}>
                      <td className="px-4 py-3 text-white">{item.account_email || '-'}</td>
                      <td className="px-4 py-3 text-emerald-400 font-medium">৳{item.price}</td>
                      <td className="px-4 py-3 text-zinc-400">{item.credits || '-'}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs ${
                          item.is_sold ? 'bg-rose-500/20 text-rose-400' : 'bg-emerald-500/20 text-emerald-400'
                        }`}>
                          {item.is_sold ? 'Sold' : 'Available'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          <button
                            onClick={() => {
                              setEditingStock(item);
                              setStockForm({
                                account_email: item.account_email || '',
                                account_password: item.account_password || '',
                                delivery_content: item.delivery_content || '',
                                price: item.price?.toString() || '',
                                credits: item.credits?.toString() || '',
                                expiry_date: item.expiry_date || '',
                                custom_image_url: item.custom_image_url || '',
                                notes: item.notes || ''
                              });
                              setShowStockForm(true);
                            }}
                            className="p-1.5 text-blue-400 hover:bg-blue-500/10 rounded"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteStock(item.id)}
                            className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default StoreProducts;

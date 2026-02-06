import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { 
  ChevronLeft, Upload, Package, Loader2, Plus, Trash2, AlertCircle, Tag, Check
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const AddEditProduct = () => {
  const { theme } = useTheme();
  const { user, isLoggedIn } = useAuth();
  const navigate = useNavigate();
  const { productId } = useParams();
  const isEditing = !!productId;
  
  const [loading, setLoading] = useState(isEditing);
  const [submitting, setSubmitting] = useState(false);
  const [seller, setSeller] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [categories, setCategories] = useState([]);
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [productCreated, setProductCreated] = useState(false);
  const [createdProductId, setCreatedProductId] = useState(null);
  const [addingStock, setAddingStock] = useState(false);
  
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: '',
    category: '',
    newCategory: '',
    deliveryType: 'instant',
    credentialType: 'email_password',
    warrantyDays: 0,
    image: null,
    isActive: true
  });
  
  // Structured stock input
  const [stockInput, setStockInput] = useState({
    email: '',
    password: '',
    description: ''
  });
  const [stockList, setStockList] = useState([]);
  const [existingStock, setExistingStock] = useState([]);

  useEffect(() => {
    if (!isLoggedIn) {
      navigate('/store/login');
      return;
    }
    loadSeller();
    loadCategories();
  }, [isLoggedIn, navigate]);

  const loadCategories = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/store/categories`);
      setCategories(res.data.categories || []);
    } catch (error) {
      console.error('Error loading categories:', error);
    }
  };

  const loadSeller = async () => {
    try {
      const userId = user?.id || user?.telegram_id;
      const sellerRes = await axios.get(`${API_URL}/api/seller/my-store/${userId}`);
      
      if (!sellerRes.data.is_seller) {
        navigate('/store/become-seller');
        return;
      }
      setSeller(sellerRes.data.seller);
      
      if (isEditing) {
        await loadProduct(sellerRes.data.seller.id);
      }
    } catch (error) {
      console.error('Error loading seller:', error);
      toast.error('Failed to load seller info');
    }
  };

  const loadProduct = async (sellerId) => {
    try {
      const productsRes = await axios.get(`${API_URL}/api/seller/products/${sellerId}`);
      const product = productsRes.data.products?.find(p => p.id === productId);
      
      if (!product) {
        toast.error('Product not found');
        navigate('/store/seller/dashboard');
        return;
      }
      
      setFormData({
        name: product.name,
        description: product.description,
        price: product.price.toString(),
        category: product.category || '',
        deliveryType: product.delivery_type || 'instant',
        credentialType: product.credential_type || 'email_password',
        warrantyDays: product.warranty_days || 0,
        image: null,
        isActive: product.is_active
      });
      
      if (product.image_url) {
        setImagePreview(`${API_URL}${product.image_url}`);
      }
      
      // Load existing stock
      const stockRes = await axios.get(`${API_URL}/api/seller/products/${productId}/stock?seller_id=${sellerId}`);
      setExistingStock(stockRes.data.items || []);
    } catch (error) {
      console.error('Error loading product:', error);
      toast.error('Failed to load product');
    } finally {
      setLoading(false);
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Image must be less than 5MB');
        return;
      }
      setFormData({ ...formData, image: file });
      setImagePreview(URL.createObjectURL(file));
    }
  };

  // Add stock item to list
  const addStockToList = () => {
    if (!stockInput.email.trim()) {
      toast.error('Please enter email');
      return;
    }
    if (!stockInput.password.trim()) {
      toast.error('Please enter password');
      return;
    }
    
    // Format: email:password or email:password:description
    let credential = `${stockInput.email}:${stockInput.password}`;
    if (stockInput.description.trim()) {
      credential += `:${stockInput.description}`;
    }
    
    setStockList([...stockList, {
      email: stockInput.email,
      password: stockInput.password,
      description: stockInput.description,
      formatted: credential
    }]);
    
    // Clear inputs
    setStockInput({ email: '', password: '', description: '' });
    toast.success('Stock added to list');
  };

  // Remove stock from list
  const removeStockFromList = (index) => {
    setStockList(stockList.filter((_, i) => i !== index));
  };

  // Add more stock to existing product
  const handleAddMoreStock = async () => {
    if (stockList.length === 0) {
      toast.error('Please add at least one stock item');
      return;
    }

    setAddingStock(true);
    try {
      const credentials = stockList.map(s => s.formatted).join('\n');
      await axios.post(`${API_URL}/api/seller/products/${createdProductId}/stock`, 
        new URLSearchParams({
          seller_id: seller.id,
          credentials: credentials
        })
      );
      toast.success(`${stockList.length} stock items added!`);
      setStockList([]);
      
      // Refresh existing stock
      const stockRes = await axios.get(`${API_URL}/api/seller/products/${createdProductId}/stock?seller_id=${seller.id}`);
      setExistingStock(stockRes.data.items || []);
    } catch (error) {
      toast.error('Failed to add stock');
    } finally {
      setAddingStock(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.name.trim()) {
      toast.error('Please enter product name');
      return;
    }
    if (!formData.price || parseFloat(formData.price) <= 0) {
      toast.error('Please enter a valid price');
      return;
    }
    if (!formData.category && !formData.newCategory) {
      toast.error('Please select or enter a category');
      return;
    }

    setSubmitting(true);
    try {
      const submitData = new FormData();
      submitData.append('seller_id', seller.id);
      submitData.append('name', formData.name);
      submitData.append('description', formData.description);
      submitData.append('price', parseFloat(formData.price));
      
      // Handle category - either existing or new
      if (formData.newCategory) {
        submitData.append('new_category', formData.newCategory);
        submitData.append('category', '');
      } else {
        submitData.append('category', formData.category);
        submitData.append('new_category', '');
      }
      
      submitData.append('delivery_type', formData.deliveryType);
      submitData.append('credential_type', formData.credentialType);
      submitData.append('warranty_days', formData.warrantyDays);
      submitData.append('is_active', formData.isActive);
      
      if (formData.image) {
        submitData.append('image', formData.image);
      }

      let productIdToUse = productId;
      
      if (isEditing) {
        await axios.put(`${API_URL}/api/seller/products/${productId}`, submitData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        toast.success('Product updated!');
        
        // Add stock if any in list
        if (stockList.length > 0 && formData.deliveryType === 'instant') {
          const credentials = stockList.map(s => s.formatted).join('\n');
          await axios.post(`${API_URL}/api/seller/products/${productId}/stock`, 
            new URLSearchParams({
              seller_id: seller.id,
              credentials: credentials
            })
          );
          toast.success(`${stockList.length} stock items added!`);
        }
        
        navigate('/store/seller/dashboard');
      } else {
        const res = await axios.post(`${API_URL}/api/seller/products`, submitData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        productIdToUse = res.data.product.id;
        
        // Add stock if any in list
        if (stockList.length > 0 && formData.deliveryType === 'instant') {
          const credentials = stockList.map(s => s.formatted).join('\n');
          await axios.post(`${API_URL}/api/seller/products/${productIdToUse}/stock`, 
            new URLSearchParams({
              seller_id: seller.id,
              credentials: credentials
            })
          );
          toast.success(`${stockList.length} stock items added!`);
        }
        
        // Show success state with Add More Stock option
        setCreatedProductId(productIdToUse);
        setProductCreated(true);
        setStockList([]);
        toast.success('Product created successfully!');
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to save product');
    } finally {
      setSubmitting(false);
    }
  };

  const deleteStock = async (stockId) => {
    try {
      await axios.delete(`${API_URL}/api/seller/stock/${stockId}?seller_id=${seller.id}`);
      setExistingStock(existingStock.filter(s => s.id !== stockId));
      toast.success('Stock item deleted');
    } catch (error) {
      toast.error('Failed to delete stock item');
    }
  };

  if (loading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
        <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
      </div>
    );
  }

  // Product Created Success State with Add More Stock
  if (productCreated && formData.deliveryType === 'instant') {
    return (
      <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
        <div className="max-w-lg mx-auto pb-20">
          <div className={`sticky top-0 z-10 px-4 py-4 flex items-center gap-4 ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
            <button onClick={() => navigate('/store/seller/dashboard')} className={`p-2 -ml-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
              <ChevronLeft className="h-6 w-6" />
            </button>
            <h1 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Product Created
            </h1>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mx-4 rounded-2xl p-6 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            <div className="text-center mb-6">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-emerald-500/20 flex items-center justify-center">
                <Check className="w-8 h-8 text-emerald-500" />
              </div>
              <h2 className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                Product Created Successfully!
              </h2>
              <p className={`text-sm mt-2 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                Your product is pending admin approval. Add stock credentials below.
              </p>
            </div>

            {/* Add More Stock Section */}
            <div className={`p-4 rounded-xl border ${theme === 'light' ? 'border-gray-200 bg-gray-50' : 'border-gray-700 bg-gray-800/50'}`}>
              <label className={`block text-sm font-medium mb-3 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                <Plus className="w-4 h-4 inline mr-1" />
                Add More Stock
              </label>
              
              <div className="space-y-3">
                <div>
                  <label className={`block text-xs mb-1 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>Email *</label>
                  <input
                    type="email"
                    value={stockInput.email}
                    onChange={(e) => setStockInput({ ...stockInput, email: e.target.value })}
                    placeholder="email@example.com"
                    className={`w-full px-3 py-2 rounded-lg border text-sm ${theme === 'light' ? 'bg-white border-gray-200 text-gray-900' : 'bg-gray-900 border-gray-600 text-white'} focus:outline-none focus:border-emerald-500`}
                  />
                </div>
                
                <div>
                  <label className={`block text-xs mb-1 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>Password *</label>
                  <input
                    type="text"
                    value={stockInput.password}
                    onChange={(e) => setStockInput({ ...stockInput, password: e.target.value })}
                    placeholder="Enter password"
                    className={`w-full px-3 py-2 rounded-lg border text-sm ${theme === 'light' ? 'bg-white border-gray-200 text-gray-900' : 'bg-gray-900 border-gray-600 text-white'} focus:outline-none focus:border-emerald-500`}
                  />
                </div>
                
                <div>
                  <label className={`block text-xs mb-1 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>Description (Optional)</label>
                  <input
                    type="text"
                    value={stockInput.description}
                    onChange={(e) => setStockInput({ ...stockInput, description: e.target.value })}
                    placeholder="e.g., Premium account"
                    className={`w-full px-3 py-2 rounded-lg border text-sm ${theme === 'light' ? 'bg-white border-gray-200 text-gray-900' : 'bg-gray-900 border-gray-600 text-white'} focus:outline-none focus:border-emerald-500`}
                  />
                </div>
                
                <button
                  type="button"
                  onClick={addStockToList}
                  className={`w-full py-2 rounded-lg font-medium flex items-center justify-center gap-2 ${theme === 'light' ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-700' : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400'}`}
                >
                  <Plus className="w-4 h-4" />
                  Add to List
                </button>
              </div>
              
              {stockList.length > 0 && (
                <div className="mt-4">
                  <p className={`text-xs font-medium mb-2 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                    Stock to be added ({stockList.length}):
                  </p>
                  <div className={`max-h-32 overflow-y-auto rounded-lg border ${theme === 'light' ? 'border-gray-200' : 'border-gray-600'}`}>
                    {stockList.map((stock, index) => (
                      <div key={index} className={`flex items-center justify-between px-3 py-2 border-b last:border-b-0 ${theme === 'light' ? 'border-gray-100 bg-white' : 'border-gray-700 bg-gray-900'}`}>
                        <div className="flex-1 min-w-0">
                          <p className={`text-sm truncate ${theme === 'light' ? 'text-gray-800' : 'text-gray-200'}`}>{stock.email}</p>
                          {stock.description && <p className={`text-xs truncate ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>{stock.description}</p>}
                        </div>
                        <button type="button" onClick={() => removeStockFromList(index)} className="p-1 text-red-500 hover:bg-red-500/10 rounded ml-2">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 space-y-3">
              {stockList.length > 0 && (
                <button
                  onClick={handleAddMoreStock}
                  disabled={addingStock}
                  className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 disabled:bg-emerald-500/50 text-white font-medium rounded-xl flex items-center justify-center gap-2"
                >
                  {addingStock ? <><Loader2 className="w-5 h-5 animate-spin" />Adding...</> : <><Plus className="w-5 h-5" />Add {stockList.length} Stock</>}
                </button>
              )}
              
              <button onClick={() => navigate('/store/seller/dashboard')} className={`w-full py-3 font-medium rounded-xl ${theme === 'light' ? 'bg-gray-100 hover:bg-gray-200 text-gray-800' : 'bg-gray-800 hover:bg-gray-700 text-white'}`}>
                Done - Go to Dashboard
              </button>
              
              <button
                onClick={() => { setProductCreated(false); setCreatedProductId(null); setFormData({ name: '', description: '', price: '', category: '', newCategory: '', deliveryType: 'instant', credentialType: 'email_password', warrantyDays: 0, image: null, isActive: true }); setImagePreview(null); setStockList([]); }}
                className={`w-full py-3 font-medium rounded-xl border-2 border-dashed ${theme === 'light' ? 'border-gray-300 hover:border-emerald-500 text-gray-600' : 'border-gray-700 hover:border-emerald-500 text-gray-400'}`}
              >
                Create Another Product
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
      <div className="max-w-lg mx-auto pb-20">
        {/* Header */}
        <div className={`sticky top-0 z-10 px-4 py-4 flex items-center gap-4 ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
          <button onClick={() => navigate('/store/seller/dashboard')} className={`p-2 -ml-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            {isEditing ? 'Edit Product' : 'Add Product'}
          </h1>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mx-4 rounded-2xl p-6 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Product Image */}
            <div>
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                Product Image
              </label>
              <div className="flex items-center gap-4">
                <div className={`w-24 h-24 rounded-xl overflow-hidden flex items-center justify-center ${
                  theme === 'light' ? 'bg-gray-100' : 'bg-gray-800'
                }`}>
                  {imagePreview ? (
                    <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <Package className={`w-10 h-10 ${theme === 'light' ? 'text-gray-300' : 'text-gray-600'}`} />
                  )}
                </div>
                <label className={`flex-1 py-3 px-4 border-2 border-dashed rounded-xl cursor-pointer text-center transition-colors ${
                  theme === 'light' 
                    ? 'border-gray-200 hover:border-emerald-500' 
                    : 'border-gray-700 hover:border-emerald-500'
                }`}>
                  <Upload className={`w-5 h-5 mx-auto mb-1 ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`} />
                  <span className={`text-sm ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                    Upload Image
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="hidden"
                    data-testid="product-image-input"
                  />
                </label>
              </div>
            </div>

            {/* Product Name */}
            <div>
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                Product Name *
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g., Netflix Premium Account"
                className={`w-full px-4 py-3 rounded-xl border transition-colors ${
                  theme === 'light'
                    ? 'bg-gray-50 border-gray-200 text-gray-900 focus:border-emerald-500'
                    : 'bg-gray-800 border-gray-700 text-white focus:border-emerald-500'
                } focus:outline-none`}
                data-testid="product-name-input"
              />
            </div>

            {/* Description */}
            <div>
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                Description
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Describe your product..."
                rows={3}
                className={`w-full px-4 py-3 rounded-xl border transition-colors resize-none ${
                  theme === 'light'
                    ? 'bg-gray-50 border-gray-200 text-gray-900 focus:border-emerald-500'
                    : 'bg-gray-800 border-gray-700 text-white focus:border-emerald-500'
                } focus:outline-none`}
                data-testid="product-description-input"
              />
            </div>

            {/* Price */}
            <div>
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                Price (৳) *
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                placeholder="0.00"
                className={`w-full px-4 py-3 rounded-xl border transition-colors ${
                  theme === 'light'
                    ? 'bg-gray-50 border-gray-200 text-gray-900 focus:border-emerald-500'
                    : 'bg-gray-800 border-gray-700 text-white focus:border-emerald-500'
                } focus:outline-none`}
                data-testid="product-price-input"
              />
            </div>

            {/* Category Selection */}
            <div>
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                <Tag className="w-4 h-4 inline mr-1" />
                Category *
              </label>
              
              {!showNewCategory ? (
                <>
                  <select
                    value={formData.category}
                    onChange={(e) => {
                      if (e.target.value === '__new__') {
                        setShowNewCategory(true);
                        setFormData({ ...formData, category: '', newCategory: '' });
                      } else {
                        setFormData({ ...formData, category: e.target.value, newCategory: '' });
                      }
                    }}
                    className={`w-full px-4 py-3 rounded-xl border transition-colors ${
                      theme === 'light'
                        ? 'bg-gray-50 border-gray-200 text-gray-900'
                        : 'bg-gray-800 border-gray-700 text-white'
                    } focus:outline-none focus:border-emerald-500`}
                    data-testid="category-select"
                  >
                    <option value="">Select a category</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.name}>{cat.name}</option>
                    ))}
                    <option value="__new__">+ Add New Category</option>
                  </select>
                </>
              ) : (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={formData.newCategory}
                    onChange={(e) => setFormData({ ...formData, newCategory: e.target.value })}
                    placeholder="Enter new category name"
                    className={`w-full px-4 py-3 rounded-xl border transition-colors ${
                      theme === 'light'
                        ? 'bg-gray-50 border-gray-200 text-gray-900 focus:border-emerald-500'
                        : 'bg-gray-800 border-gray-700 text-white focus:border-emerald-500'
                    } focus:outline-none`}
                    data-testid="new-category-input"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewCategory(false);
                      setFormData({ ...formData, newCategory: '' });
                    }}
                    className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'} hover:text-emerald-500`}
                  >
                    ← Select existing category
                  </button>
                  <p className={`text-xs ${theme === 'light' ? 'text-amber-600' : 'text-amber-400'}`}>
                    New categories need admin approval before your product becomes visible.
                  </p>
                </div>
              )}
            </div>

            {/* Delivery Type */}
            <div>
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                Delivery Type
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, deliveryType: 'instant' })}
                  className={`py-3 px-4 rounded-xl border-2 transition-colors ${
                    formData.deliveryType === 'instant'
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500'
                      : theme === 'light'
                        ? 'border-gray-200 text-gray-600'
                        : 'border-gray-700 text-gray-400'
                  }`}
                  data-testid="delivery-instant-btn"
                >
                  Instant
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, deliveryType: 'manual' })}
                  className={`py-3 px-4 rounded-xl border-2 transition-colors ${
                    formData.deliveryType === 'manual'
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500'
                      : theme === 'light'
                        ? 'border-gray-200 text-gray-600'
                        : 'border-gray-700 text-gray-400'
                  }`}
                  data-testid="delivery-manual-btn"
                >
                  Manual
                </button>
              </div>
            </div>

            {/* Credential Type (for instant delivery) */}
            {formData.deliveryType === 'instant' && (
              <div>
                <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                  Credential Type
                </label>
                <select
                  value={formData.credentialType}
                  onChange={(e) => setFormData({ ...formData, credentialType: e.target.value })}
                  className={`w-full px-4 py-3 rounded-xl border transition-colors ${
                    theme === 'light'
                      ? 'bg-gray-50 border-gray-200 text-gray-900'
                      : 'bg-gray-800 border-gray-700 text-white'
                  } focus:outline-none focus:border-emerald-500`}
                  data-testid="credential-type-select"
                >
                  <option value="email_password">Email & Password</option>
                  <option value="cookie">Cookie</option>
                  <option value="license_key">License Key</option>
                  <option value="other">Other</option>
                </select>
              </div>
            )}

            {/* Warranty Days */}
            <div>
              <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                Warranty (Days)
              </label>
              <input
                type="number"
                min="0"
                value={formData.warrantyDays}
                onChange={(e) => setFormData({ ...formData, warrantyDays: parseInt(e.target.value) || 0 })}
                placeholder="0"
                className={`w-full px-4 py-3 rounded-xl border transition-colors ${
                  theme === 'light'
                    ? 'bg-gray-50 border-gray-200 text-gray-900 focus:border-emerald-500'
                    : 'bg-gray-800 border-gray-700 text-white focus:border-emerald-500'
                } focus:outline-none`}
                data-testid="warranty-days-input"
              />
            </div>

            {/* Structured Stock Input (for instant delivery) */}
            {formData.deliveryType === 'instant' && !productCreated && (
              <div className={`p-4 rounded-xl border ${theme === 'light' ? 'border-gray-200 bg-gray-50' : 'border-gray-700 bg-gray-800/50'}`}>
                <label className={`block text-sm font-medium mb-3 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                  <Plus className="w-4 h-4 inline mr-1" />
                  Add Product Credentials
                </label>
                
                <div className="space-y-3">
                  {/* Email Input */}
                  <div>
                    <label className={`block text-xs mb-1 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                      Email *
                    </label>
                    <input
                      type="email"
                      value={stockInput.email}
                      onChange={(e) => setStockInput({ ...stockInput, email: e.target.value })}
                      placeholder="email@example.com"
                      className={`w-full px-3 py-2 rounded-lg border transition-colors text-sm ${
                        theme === 'light'
                          ? 'bg-white border-gray-200 text-gray-900 focus:border-emerald-500'
                          : 'bg-gray-900 border-gray-600 text-white focus:border-emerald-500'
                      } focus:outline-none`}
                      data-testid="stock-email-input"
                    />
                  </div>
                  
                  {/* Password Input */}
                  <div>
                    <label className={`block text-xs mb-1 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                      Password *
                    </label>
                    <input
                      type="text"
                      value={stockInput.password}
                      onChange={(e) => setStockInput({ ...stockInput, password: e.target.value })}
                      placeholder="Enter password"
                      className={`w-full px-3 py-2 rounded-lg border transition-colors text-sm ${
                        theme === 'light'
                          ? 'bg-white border-gray-200 text-gray-900 focus:border-emerald-500'
                          : 'bg-gray-900 border-gray-600 text-white focus:border-emerald-500'
                      } focus:outline-none`}
                      data-testid="stock-password-input"
                    />
                  </div>
                  
                  {/* Description Input */}
                  <div>
                    <label className={`block text-xs mb-1 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                      Description (Optional)
                    </label>
                    <input
                      type="text"
                      value={stockInput.description}
                      onChange={(e) => setStockInput({ ...stockInput, description: e.target.value })}
                      placeholder="e.g., Premium account, expires Dec 2025"
                      className={`w-full px-3 py-2 rounded-lg border transition-colors text-sm ${
                        theme === 'light'
                          ? 'bg-white border-gray-200 text-gray-900 focus:border-emerald-500'
                          : 'bg-gray-900 border-gray-600 text-white focus:border-emerald-500'
                      } focus:outline-none`}
                      data-testid="stock-description-input"
                    />
                  </div>
                  
                  {/* Add to List Button */}
                  <button
                    type="button"
                    onClick={addStockToList}
                    className={`w-full py-2 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 ${
                      theme === 'light'
                        ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-700'
                        : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400'
                    }`}
                    data-testid="add-stock-btn"
                  >
                    <Plus className="w-4 h-4" />
                    Add to List
                  </button>
                </div>
                
                {/* Stock List Preview */}
                {stockList.length > 0 && (
                  <div className="mt-4">
                    <p className={`text-xs font-medium mb-2 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                      Stock to be added ({stockList.length}):
                    </p>
                    <div className={`max-h-32 overflow-y-auto rounded-lg border ${
                      theme === 'light' ? 'border-gray-200' : 'border-gray-600'
                    }`}>
                      {stockList.map((stock, index) => (
                        <div 
                          key={index}
                          className={`flex items-center justify-between px-3 py-2 border-b last:border-b-0 ${
                            theme === 'light' ? 'border-gray-100 bg-white' : 'border-gray-700 bg-gray-900'
                          }`}
                        >
                          <div className="flex-1 min-w-0">
                            <p className={`text-sm truncate ${theme === 'light' ? 'text-gray-800' : 'text-gray-200'}`}>
                              {stock.email}
                            </p>
                            {stock.description && (
                              <p className={`text-xs truncate ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                                {stock.description}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => removeStockFromList(index)}
                            className="p-1 text-red-500 hover:bg-red-500/10 rounded ml-2"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Existing Stock (when editing) */}
            {isEditing && existingStock.length > 0 && (
              <div>
                <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                  Existing Stock ({existingStock.filter(s => !s.is_sold).length} available)
                </label>
                <div className={`max-h-40 overflow-y-auto rounded-xl border ${
                  theme === 'light' ? 'border-gray-200' : 'border-gray-700'
                }`}>
                  {existingStock.filter(s => !s.is_sold).map((stock) => (
                    <div 
                      key={stock.id}
                      className={`flex items-center justify-between px-3 py-2 border-b last:border-b-0 ${
                        theme === 'light' ? 'border-gray-100' : 'border-gray-800'
                      }`}
                    >
                      <span className={`font-mono text-xs truncate flex-1 ${
                        theme === 'light' ? 'text-gray-600' : 'text-gray-400'
                      }`}>
                        {stock.credentials.substring(0, 30)}...
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteStock(stock.id)}
                        className="p-1 text-red-500 hover:bg-red-500/10 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Active Toggle (when editing) */}
            {isEditing && (
              <div className="flex items-center justify-between">
                <span className={`text-sm font-medium ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                  Product Active
                </span>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, isActive: !formData.isActive })}
                  className={`relative w-12 h-6 rounded-full transition-colors ${
                    formData.isActive ? 'bg-emerald-500' : theme === 'light' ? 'bg-gray-300' : 'bg-gray-600'
                  }`}
                  data-testid="active-toggle"
                >
                  <span className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                    formData.isActive ? 'left-7' : 'left-1'
                  }`} />
                </button>
              </div>
            )}

            {/* Info for manual delivery */}
            {formData.deliveryType === 'manual' && (
              <div className={`p-4 rounded-xl ${theme === 'light' ? 'bg-amber-50' : 'bg-amber-900/20'}`}>
                <div className="flex gap-3">
                  <AlertCircle className="w-5 h-5 text-amber-500 flex-shrink-0" />
                  <p className={`text-sm ${theme === 'light' ? 'text-amber-800' : 'text-amber-300'}`}>
                    For manual delivery, you&apos;ll receive a notification when someone purchases this product. You&apos;ll need to deliver the product manually.
                  </p>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 disabled:bg-emerald-500/50 text-white font-medium rounded-xl transition-colors flex items-center justify-center gap-2"
              data-testid="save-product-btn"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Saving...
                </>
              ) : (
                isEditing ? 'Update Product' : 'Create Product'
              )}
            </button>
          </form>
        </motion.div>
      </div>
    </div>
  );
};

export default AddEditProduct;
          <div className={`sticky top-0 z-10 px-4 py-4 flex items-center gap-4 ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
            <button onClick={() => navigate('/store/seller/dashboard')} className={`p-2 -ml-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
              <ChevronLeft className="h-6 w-6" />
            </button>
            <h1 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Product Created
            </h1>
          </div>

          {/* Success Message */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mx-4 rounded-2xl p-6 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
          >
            <div className="text-center mb-6">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-emerald-500/20 flex items-center justify-center">
                <Check className="w-8 h-8 text-emerald-500" />
              </div>
              <h2 className={`text-xl font-bold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                Product Created Successfully!
              </h2>
              <p className={`text-sm mt-2 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                Your product is pending admin approval. Add stock credentials below.
              </p>
            </div>

            {/* Add More Stock Section */}
            <div className={`p-4 rounded-xl border ${theme === 'light' ? 'border-gray-200 bg-gray-50' : 'border-gray-700 bg-gray-800/50'}`}>
              <label className={`block text-sm font-medium mb-3 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                <Plus className="w-4 h-4 inline mr-1" />
                Add More Stock
              </label>
              
              <div className="space-y-3">
                {/* Email Input */}
                <div>
                  <label className={`block text-xs mb-1 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                    Email *
                  </label>
                  <input
                    type="email"
                    value={stockInput.email}
                    onChange={(e) => setStockInput({ ...stockInput, email: e.target.value })}
                    placeholder="email@example.com"
                    className={`w-full px-3 py-2 rounded-lg border transition-colors text-sm ${
                      theme === 'light'
                        ? 'bg-white border-gray-200 text-gray-900 focus:border-emerald-500'
                        : 'bg-gray-900 border-gray-600 text-white focus:border-emerald-500'
                    } focus:outline-none`}
                  />
                </div>
                
                {/* Password Input */}
                <div>
                  <label className={`block text-xs mb-1 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                    Password *
                  </label>
                  <input
                    type="text"
                    value={stockInput.password}
                    onChange={(e) => setStockInput({ ...stockInput, password: e.target.value })}
                    placeholder="Enter password"
                    className={`w-full px-3 py-2 rounded-lg border transition-colors text-sm ${
                      theme === 'light'
                        ? 'bg-white border-gray-200 text-gray-900 focus:border-emerald-500'
                        : 'bg-gray-900 border-gray-600 text-white focus:border-emerald-500'
                    } focus:outline-none`}
                  />
                </div>
                
                {/* Description Input */}
                <div>
                  <label className={`block text-xs mb-1 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                    Description (Optional)
                  </label>
                  <input
                    type="text"
                    value={stockInput.description}
                    onChange={(e) => setStockInput({ ...stockInput, description: e.target.value })}
                    placeholder="e.g., Premium account, expires Dec 2025"
                    className={`w-full px-3 py-2 rounded-lg border transition-colors text-sm ${
                      theme === 'light'
                        ? 'bg-white border-gray-200 text-gray-900 focus:border-emerald-500'
                        : 'bg-gray-900 border-gray-600 text-white focus:border-emerald-500'
                    } focus:outline-none`}
                  />
                </div>
                
                {/* Add to List Button */}
                <button
                  type="button"
                  onClick={addStockToList}
                  className={`w-full py-2 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 ${
                    theme === 'light'
                      ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-700'
                      : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  Add to List
                </button>
              </div>
              
              {/* Stock List Preview */}
              {stockList.length > 0 && (
                <div className="mt-4">
                  <p className={`text-xs font-medium mb-2 ${theme === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                    Stock to be added ({stockList.length}):
                  </p>
                  <div className={`max-h-32 overflow-y-auto rounded-lg border ${
                    theme === 'light' ? 'border-gray-200' : 'border-gray-600'
                  }`}>
                    {stockList.map((stock, index) => (
                      <div 
                        key={index}
                        className={`flex items-center justify-between px-3 py-2 border-b last:border-b-0 ${
                          theme === 'light' ? 'border-gray-100 bg-white' : 'border-gray-700 bg-gray-900'
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <p className={`text-sm truncate ${theme === 'light' ? 'text-gray-800' : 'text-gray-200'}`}>
                            {stock.email}
                          </p>
                          {stock.description && (
                            <p className={`text-xs truncate ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                              {stock.description}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeStockFromList(index)}
                          className="p-1 text-red-500 hover:bg-red-500/10 rounded ml-2"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Existing Stock */}
            {existingStock.length > 0 && (
              <div className="mt-4">
                <p className={`text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                  Current Stock ({existingStock.filter(s => !s.is_sold).length} available)
                </p>
                <div className={`max-h-32 overflow-y-auto rounded-lg border ${
                  theme === 'light' ? 'border-gray-200' : 'border-gray-700'
                }`}>
                  {existingStock.filter(s => !s.is_sold).map((stock) => (
                    <div 
                      key={stock.id}
                      className={`px-3 py-2 border-b last:border-b-0 ${
                        theme === 'light' ? 'border-gray-100' : 'border-gray-800'
                      }`}
                    >
                      <span className={`font-mono text-xs ${
                        theme === 'light' ? 'text-gray-600' : 'text-gray-400'
                      }`}>
                        {stock.credentials.split(':')[0]}...
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="mt-6 space-y-3">
              {stockList.length > 0 && (
                <button
                  onClick={handleAddMoreStock}
                  disabled={addingStock}
                  className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 disabled:bg-emerald-500/50 text-white font-medium rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  {addingStock ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Adding Stock...
                    </>
                  ) : (
                    <>
                      <Plus className="w-5 h-5" />
                      Add {stockList.length} Stock Item{stockList.length > 1 ? 's' : ''}
                    </>
                  )}
                </button>
              )}
              
              <button
                onClick={() => navigate('/store/seller/dashboard')}
                className={`w-full py-3 font-medium rounded-xl transition-colors ${
                  theme === 'light'
                    ? 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                    : 'bg-gray-800 hover:bg-gray-700 text-white'
                }`}
              >
                Done - Go to Dashboard
              </button>
              
              <button
                onClick={() => {
                  setProductCreated(false);
                  setCreatedProductId(null);
                  setFormData({
                    name: '',
                    description: '',
                    price: '',
                    category: '',
                    newCategory: '',
                    deliveryType: 'instant',
                    credentialType: 'email_password',
                    warrantyDays: 0,
                    image: null,
                    isActive: true
                  });
                  setImagePreview(null);
                  setStockList([]);
                  setExistingStock([]);
                }}
                className={`w-full py-3 font-medium rounded-xl transition-colors border-2 border-dashed ${
                  theme === 'light'
                    ? 'border-gray-300 hover:border-emerald-500 text-gray-600 hover:text-emerald-600'
                    : 'border-gray-700 hover:border-emerald-500 text-gray-400 hover:text-emerald-400'
                }`}
              >
                Create Another Product
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
      <div className="max-w-lg mx-auto pb-20">
        {/* Header */}
        <div className={`sticky top-0 z-10 px-4 py-4 flex items-center gap-4 ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
          <button onClick={() => navigate('/store/seller/dashboard')} className={`p-2 -ml-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}>
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            {isEditing ? 'Edit Product' : 'Add Product'}
          </h1>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mx-4 rounded-2xl p-6 ${theme === 'light' ? 'bg-white' : 'bg-gray-900'}`}
        >
          <form onSubmit={handleSubmit} className="space-y-4">

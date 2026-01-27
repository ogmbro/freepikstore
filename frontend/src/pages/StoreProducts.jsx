import { useState, useEffect, useRef } from "react";
import { 
  Plus, Search, Edit2, Trash2, Package, Upload,
  Save, X, Loader2, ToggleLeft, ToggleRight, Download,
  Image as ImageIcon, FileSpreadsheet, ChevronDown, ChevronUp
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { toast } from "sonner";
import axios from "axios";

const API_URL = process.env.REACT_APP_BACKEND_URL;

const categories = [
  { id: 'ai-tools', name: 'AI Tools', color: 'bg-purple-500' },
  { id: 'streaming', name: 'Streaming', color: 'bg-red-500' },
  { id: 'gaming', name: 'Gaming', color: 'bg-green-500' },
  { id: 'vpn', name: 'VPN & Security', color: 'bg-blue-500' },
  { id: 'education', name: 'Education', color: 'bg-amber-500' },
  { id: 'software', name: 'Software', color: 'bg-indigo-500' },
];

const emptyVariant = {
  duration: '1 Month',
  price: '',
  original_price: '',
  stock_quantity: 1,
  delivery_content: ''
};

const emptyProduct = {
  name: '',
  description: '',
  category: 'ai-tools',
  price: '',
  original_price: '',
  delivery_content: '',
  delivery_type: 'credentials',
  image_url: '',
  stock_quantity: 1,
  is_active: true,
  featured: false,
  has_variants: false,
  variants: []
};

export default function StoreProducts() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [formData, setFormData] = useState(emptyProduct);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef(null);
  const csvInputRef = useRef(null);

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/admin/store-products`);
      setProducts(response.data.products || []);
    } catch (error) {
      console.error('Error fetching products:', error);
      toast.error('Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Invalid file type. Allowed: JPG, PNG, WebP, GIF');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('File too large. Maximum 5MB allowed');
      return;
    }

    setUploading(true);
    try {
      const formDataUpload = new FormData();
      formDataUpload.append('file', file);

      const response = await axios.post(`${API_URL}/api/admin/upload-image`, formDataUpload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (response.data.success) {
        setFormData({ ...formData, image_url: response.data.image_url });
        toast.success('Image uploaded successfully');
      }
    } catch (error) {
      console.error('Upload error:', error);
      toast.error('Failed to upload image');
    } finally {
      setUploading(false);
    }
  };

  const handleCSVImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.csv')) {
      toast.error('Please upload a CSV file');
      return;
    }

    setImporting(true);
    try {
      const formDataUpload = new FormData();
      formDataUpload.append('file', file);

      const response = await axios.post(`${API_URL}/api/admin/store-products/bulk-import`, formDataUpload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (response.data.success) {
        toast.success(response.data.message);
        if (response.data.errors?.length > 0) {
          response.data.errors.forEach(err => toast.error(err));
        }
        fetchProducts();
        setShowImportModal(false);
      }
    } catch (error) {
      console.error('Import error:', error);
      toast.error('Failed to import products');
    } finally {
      setImporting(false);
      if (csvInputRef.current) csvInputRef.current.value = '';
    }
  };

  const downloadTemplate = () => {
    window.open(`${API_URL}/api/admin/store-products/csv-template`, '_blank');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.name) {
      toast.error('Please enter product name');
      return;
    }

    if (!formData.has_variants && !formData.price) {
      toast.error('Please enter product price');
      return;
    }

    if (formData.has_variants && formData.variants.length === 0) {
      toast.error('Please add at least one variant');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...formData,
        price: formData.has_variants ? formData.variants[0]?.price : parseFloat(formData.price) || 0,
        original_price: formData.has_variants ? formData.variants[0]?.original_price : (formData.original_price ? parseFloat(formData.original_price) : null),
        stock_quantity: formData.has_variants 
          ? formData.variants.reduce((sum, v) => sum + (parseInt(v.stock_quantity) || 0), 0)
          : parseInt(formData.stock_quantity) || 1,
        variants: formData.has_variants ? formData.variants.map(v => ({
          ...v,
          price: parseFloat(v.price) || 0,
          original_price: v.original_price ? parseFloat(v.original_price) : null,
          stock_quantity: parseInt(v.stock_quantity) || 1
        })) : []
      };

      if (editingProduct) {
        await axios.put(`${API_URL}/api/admin/store-products/${editingProduct.id}`, payload);
        toast.success('Product updated successfully');
      } else {
        await axios.post(`${API_URL}/api/admin/store-products`, payload);
        toast.success('Product created successfully');
      }
      
      setShowModal(false);
      setEditingProduct(null);
      setFormData(emptyProduct);
      fetchProducts();
    } catch (error) {
      console.error('Error saving product:', error);
      toast.error('Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (product) => {
    setEditingProduct(product);
    setFormData({
      name: product.name || '',
      description: product.description || '',
      category: product.category || 'ai-tools',
      price: product.price?.toString() || '',
      original_price: product.original_price?.toString() || '',
      delivery_content: product.delivery_content || '',
      delivery_type: product.delivery_type || 'credentials',
      image_url: product.image_url || '',
      stock_quantity: product.stock_quantity || 1,
      is_active: product.is_active !== false,
      featured: product.featured || false,
      has_variants: product.has_variants || false,
      variants: product.variants || []
    });
    setShowModal(true);
  };

  const handleDelete = async (productId) => {
    if (!window.confirm('Are you sure you want to delete this product?')) return;
    
    try {
      await axios.delete(`${API_URL}/api/admin/store-products/${productId}`);
      toast.success('Product deleted');
      fetchProducts();
    } catch (error) {
      toast.error('Failed to delete product');
    }
  };

  const toggleActive = async (product) => {
    try {
      await axios.put(`${API_URL}/api/admin/store-products/${product.id}`, {
        ...product,
        is_active: !product.is_active
      });
      fetchProducts();
      toast.success(`Product ${product.is_active ? 'disabled' : 'enabled'}`);
    } catch (error) {
      toast.error('Failed to update product');
    }
  };

  // Variant management
  const addVariant = () => {
    setFormData({
      ...formData,
      variants: [...formData.variants, { ...emptyVariant }]
    });
  };

  const updateVariant = (index, field, value) => {
    const newVariants = [...formData.variants];
    newVariants[index] = { ...newVariants[index], [field]: value };
    setFormData({ ...formData, variants: newVariants });
  };

  const removeVariant = (index) => {
    const newVariants = formData.variants.filter((_, i) => i !== index);
    setFormData({ ...formData, variants: newVariants });
  };

  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         p.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = filterCategory === 'all' || p.category === filterCategory;
    return matchesSearch && matchesCategory;
  });

  const getCategoryInfo = (categoryId) => {
    return categories.find(c => c.id === categoryId) || { name: categoryId, color: 'bg-gray-500' };
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-mono font-bold text-zinc-100">Store Products</h1>
          <p className="text-zinc-500 text-sm">Manage products for AI Bazaar website</p>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={() => setShowImportModal(true)}
            variant="outline"
            className="border-zinc-700 text-zinc-300 hover:bg-zinc-800"
          >
            <FileSpreadsheet className="w-4 h-4 mr-2" />
            Import CSV
          </Button>
          <Button
            onClick={() => {
              setEditingProduct(null);
              setFormData(emptyProduct);
              setShowModal(true);
            }}
            className="bg-indigo-600 hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add Product
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
          <p className="text-zinc-500 text-sm">Total Products</p>
          <p className="text-2xl font-bold text-zinc-100">{products.length}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
          <p className="text-zinc-500 text-sm">Active</p>
          <p className="text-2xl font-bold text-green-400">{products.filter(p => p.is_active).length}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
          <p className="text-zinc-500 text-sm">Featured</p>
          <p className="text-2xl font-bold text-amber-400">{products.filter(p => p.featured).length}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
          <p className="text-zinc-500 text-sm">With Variants</p>
          <p className="text-2xl font-bold text-indigo-400">{products.filter(p => p.has_variants).length}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <Input
            placeholder="Search products..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 bg-zinc-900 border-zinc-800 text-zinc-100"
          />
        </div>
        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="px-4 py-2 bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-100"
        >
          <option value="all">All Categories</option>
          {categories.map(cat => (
            <option key={cat.id} value={cat.id}>{cat.name}</option>
          ))}
        </select>
      </div>

      {/* Products Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-lg overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-zinc-800/50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Product</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Category</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Price</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Stock</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Status</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-zinc-400 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {filteredProducts.map((product) => {
                  const catInfo = getCategoryInfo(product.category);
                  const imageUrl = product.image_url?.startsWith('/api') 
                    ? `${API_URL}${product.image_url}` 
                    : product.image_url;
                  return (
                    <tr key={product.id} className="hover:bg-zinc-800/30">
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 bg-zinc-800 rounded-lg flex items-center justify-center overflow-hidden">
                            {imageUrl ? (
                              <img src={imageUrl} alt={product.name} className="w-full h-full object-cover" />
                            ) : (
                              <Package className="w-6 h-6 text-zinc-600" />
                            )}
                          </div>
                          <div>
                            <p className="font-medium text-zinc-100">{product.name}</p>
                            <p className="text-sm text-zinc-500 truncate max-w-[200px]">
                              {product.has_variants ? `${product.variants?.length || 0} variants` : product.description}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${catInfo.color} text-white`}>
                          {catInfo.name}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <div>
                          {product.has_variants ? (
                            <p className="text-sm text-zinc-400">
                              ৳{Math.min(...(product.variants?.map(v => v.price) || [0]))} - ৳{Math.max(...(product.variants?.map(v => v.price) || [0]))}
                            </p>
                          ) : (
                            <>
                              <p className="font-medium text-zinc-100">৳{product.price?.toFixed(0)}</p>
                              {product.original_price && product.original_price > product.price && (
                                <p className="text-xs text-zinc-500 line-through">৳{product.original_price}</p>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`text-sm ${product.stock_quantity > 0 ? 'text-green-400' : 'text-red-400'}`}>
                          {product.stock_quantity > 0 ? product.stock_quantity : 'Out of stock'}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <button
                          onClick={() => toggleActive(product)}
                          className="flex items-center gap-2"
                        >
                          {product.is_active ? (
                            <>
                              <ToggleRight className="w-6 h-6 text-green-500" />
                              <span className="text-sm text-green-400">Active</span>
                            </>
                          ) : (
                            <>
                              <ToggleLeft className="w-6 h-6 text-zinc-600" />
                              <span className="text-sm text-zinc-500">Inactive</span>
                            </>
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(product)}
                            className="text-zinc-400 hover:text-zinc-100"
                          >
                            <Edit2 className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(product.id)}
                            className="text-zinc-400 hover:text-red-400"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-12">
            <Package className="w-12 h-12 mx-auto text-zinc-700 mb-4" />
            <p className="text-zinc-500">No products found</p>
            <Button
              onClick={() => {
                setEditingProduct(null);
                setFormData(emptyProduct);
                setShowModal(true);
              }}
              className="mt-4"
              variant="outline"
            >
              <Plus className="w-4 h-4 mr-2" />
              Add your first product
            </Button>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-zinc-800">
              <h2 className="text-xl font-bold text-zinc-100">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="text-zinc-500 hover:text-zinc-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              {/* Image Upload */}
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-2">
                  Product Image
                </label>
                <div className="flex items-start gap-4">
                  <div className="w-24 h-24 bg-zinc-800 rounded-lg flex items-center justify-center overflow-hidden border-2 border-dashed border-zinc-700">
                    {formData.image_url ? (
                      <img 
                        src={formData.image_url.startsWith('/api') ? `${API_URL}${formData.image_url}` : formData.image_url} 
                        alt="Preview" 
                        className="w-full h-full object-cover" 
                      />
                    ) : (
                      <ImageIcon className="w-8 h-8 text-zinc-600" />
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleImageUpload}
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="w-full border-zinc-700 text-zinc-300"
                    >
                      {uploading ? (
                        <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Uploading...</>
                      ) : (
                        <><Upload className="w-4 h-4 mr-2" /> Upload Image</>
                      )}
                    </Button>
                    <p className="text-xs text-zinc-500">Or paste image URL below</p>
                    <Input
                      value={formData.image_url}
                      onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                      placeholder="https://example.com/image.png"
                      className="bg-zinc-800 border-zinc-700 text-zinc-100 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Basic Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-zinc-400 mb-2">
                    Product Name *
                  </label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g., Netflix Premium"
                    className="bg-zinc-800 border-zinc-700 text-zinc-100"
                    required
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-zinc-400 mb-2">
                    Description
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Product description..."
                    rows={2}
                    className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-100 placeholder-zinc-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-2">
                    Category *
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-100"
                  >
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-2">
                    Delivery Type
                  </label>
                  <select
                    value={formData.delivery_type}
                    onChange={(e) => setFormData({ ...formData, delivery_type: e.target.value })}
                    className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-100"
                  >
                    <option value="credentials">Credentials (Email/Password)</option>
                    <option value="download_link">Download Link</option>
                    <option value="instructions">Instructions/Guide</option>
                    <option value="cookie">Cookie File</option>
                  </select>
                </div>
              </div>

              {/* Variants Toggle */}
              <div className="border-t border-zinc-800 pt-4">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.has_variants}
                    onChange={(e) => setFormData({ 
                      ...formData, 
                      has_variants: e.target.checked,
                      variants: e.target.checked ? [{ ...emptyVariant }] : []
                    })}
                    className="sr-only"
                  />
                  <div className={`w-10 h-6 rounded-full transition-colors ${formData.has_variants ? 'bg-indigo-500' : 'bg-zinc-700'} relative`}>
                    <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${formData.has_variants ? 'translate-x-5' : 'translate-x-1'}`} />
                  </div>
                  <span className="text-sm text-zinc-300">Enable variants (multiple durations/options)</span>
                </label>
              </div>

              {/* Variants Section */}
              {formData.has_variants ? (
                <div className="space-y-4 border border-zinc-800 rounded-lg p-4">
                  <div className="flex justify-between items-center">
                    <h3 className="text-sm font-medium text-zinc-300">Product Variants</h3>
                    <Button
                      type="button"
                      size="sm"
                      onClick={addVariant}
                      className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
                    >
                      <Plus className="w-3 h-3 mr-1" /> Add Variant
                    </Button>
                  </div>
                  
                  {formData.variants.map((variant, index) => (
                    <div key={index} className="bg-zinc-800/50 rounded-lg p-4 space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-medium text-zinc-400">Variant {index + 1}</span>
                        {formData.variants.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeVariant(index)}
                            className="text-red-400 hover:text-red-300"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-xs text-zinc-500 mb-1">Duration/Option *</label>
                          <Input
                            value={variant.duration}
                            onChange={(e) => updateVariant(index, 'duration', e.target.value)}
                            placeholder="1 Month"
                            className="bg-zinc-800 border-zinc-700 text-zinc-100 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-zinc-500 mb-1">Price (৳) *</label>
                          <Input
                            type="number"
                            value={variant.price}
                            onChange={(e) => updateVariant(index, 'price', e.target.value)}
                            placeholder="299"
                            className="bg-zinc-800 border-zinc-700 text-zinc-100 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-zinc-500 mb-1">Original Price</label>
                          <Input
                            type="number"
                            value={variant.original_price}
                            onChange={(e) => updateVariant(index, 'original_price', e.target.value)}
                            placeholder="499"
                            className="bg-zinc-800 border-zinc-700 text-zinc-100 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-zinc-500 mb-1">Stock</label>
                          <Input
                            type="number"
                            value={variant.stock_quantity}
                            onChange={(e) => updateVariant(index, 'stock_quantity', e.target.value)}
                            placeholder="10"
                            className="bg-zinc-800 border-zinc-700 text-zinc-100 text-sm"
                          />
                        </div>
                      </div>
                      
                      <div>
                        <label className="block text-xs text-zinc-500 mb-1">Delivery Content</label>
                        <textarea
                          value={variant.delivery_content}
                          onChange={(e) => updateVariant(index, 'delivery_content', e.target.value)}
                          placeholder="Credentials for this variant..."
                          rows={2}
                          className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-100 placeholder-zinc-500 text-sm font-mono"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                /* Single Product Pricing */
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-zinc-400 mb-2">
                      Price (৳) *
                    </label>
                    <Input
                      type="number"
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                      placeholder="299"
                      min="0"
                      step="0.01"
                      className="bg-zinc-800 border-zinc-700 text-zinc-100"
                      required={!formData.has_variants}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-400 mb-2">
                      Original Price (৳)
                    </label>
                    <Input
                      type="number"
                      value={formData.original_price}
                      onChange={(e) => setFormData({ ...formData, original_price: e.target.value })}
                      placeholder="499"
                      min="0"
                      className="bg-zinc-800 border-zinc-700 text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-400 mb-2">
                      Stock Quantity
                    </label>
                    <Input
                      type="number"
                      value={formData.stock_quantity}
                      onChange={(e) => setFormData({ ...formData, stock_quantity: e.target.value })}
                      placeholder="10"
                      min="0"
                      className="bg-zinc-800 border-zinc-700 text-zinc-100"
                    />
                  </div>
                </div>
              )}

              {/* Delivery Content (for non-variant products) */}
              {!formData.has_variants && (
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-2">
                    Delivery Content
                  </label>
                  <textarea
                    value={formData.delivery_content}
                    onChange={(e) => setFormData({ ...formData, delivery_content: e.target.value })}
                    placeholder="Email: example@test.com&#10;Password: abc123"
                    rows={3}
                    className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-100 placeholder-zinc-500 font-mono text-sm"
                  />
                </div>
              )}

              {/* Toggles */}
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    className="sr-only"
                  />
                  <div className={`w-10 h-6 rounded-full transition-colors ${formData.is_active ? 'bg-green-500' : 'bg-zinc-700'} relative`}>
                    <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${formData.is_active ? 'translate-x-5' : 'translate-x-1'}`} />
                  </div>
                  <span className="text-sm text-zinc-300">Active</span>
                </label>

                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.featured}
                    onChange={(e) => setFormData({ ...formData, featured: e.target.checked })}
                    className="sr-only"
                  />
                  <div className={`w-10 h-6 rounded-full transition-colors ${formData.featured ? 'bg-amber-500' : 'bg-zinc-700'} relative`}>
                    <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${formData.featured ? 'translate-x-5' : 'translate-x-1'}`} />
                  </div>
                  <span className="text-sm text-zinc-300">Featured</span>
                </label>
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-3 pt-4 border-t border-zinc-800">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowModal(false)}
                  className="text-zinc-400"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="bg-indigo-600 hover:bg-indigo-700"
                >
                  {saving ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...</>
                  ) : (
                    <><Save className="w-4 h-4 mr-2" /> {editingProduct ? 'Update' : 'Create'}</>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import CSV Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-md">
            <div className="flex items-center justify-between p-6 border-b border-zinc-800">
              <h2 className="text-xl font-bold text-zinc-100">Import Products from CSV</h2>
              <button
                onClick={() => setShowImportModal(false)}
                className="text-zinc-500 hover:text-zinc-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm text-zinc-400">
                Upload a CSV file to bulk import products. Download the template to see the required format.
              </p>

              <Button
                onClick={downloadTemplate}
                variant="outline"
                className="w-full border-zinc-700 text-zinc-300"
              >
                <Download className="w-4 h-4 mr-2" />
                Download CSV Template
              </Button>

              <div className="border-2 border-dashed border-zinc-700 rounded-lg p-6 text-center">
                <input
                  type="file"
                  ref={csvInputRef}
                  onChange={handleCSVImport}
                  accept=".csv"
                  className="hidden"
                />
                <FileSpreadsheet className="w-10 h-10 mx-auto text-zinc-600 mb-3" />
                <Button
                  onClick={() => csvInputRef.current?.click()}
                  disabled={importing}
                  className="bg-indigo-600 hover:bg-indigo-700"
                >
                  {importing ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Importing...</>
                  ) : (
                    <><Upload className="w-4 h-4 mr-2" /> Select CSV File</>
                  )}
                </Button>
                <p className="text-xs text-zinc-500 mt-2">CSV files only</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

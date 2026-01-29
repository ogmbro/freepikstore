import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, Trash2, Edit2, Save, X, FolderOpen, Upload,
  Palette, Eye, EyeOff, ChevronUp, ChevronDown
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const iconOptions = [
  { value: 'sparkles', label: 'AI/Sparkles' },
  { value: 'tv', label: 'Streaming/TV' },
  { value: 'gamepad', label: 'Gaming' },
  { value: 'shield', label: 'VPN/Security' },
  { value: 'book', label: 'Education' },
  { value: 'code', label: 'Software' },
  { value: 'music', label: 'Music' },
  { value: 'image', label: 'Design' },
  { value: 'cloud', label: 'Cloud' },
  { value: 'star', label: 'Premium' },
];

const colorOptions = [
  { value: 'violet', gradient: 'from-violet-500 to-purple-600' },
  { value: 'rose', gradient: 'from-rose-500 to-pink-600' },
  { value: 'emerald', gradient: 'from-emerald-500 to-teal-600' },
  { value: 'blue', gradient: 'from-blue-500 to-cyan-600' },
  { value: 'amber', gradient: 'from-amber-500 to-orange-600' },
  { value: 'indigo', gradient: 'from-indigo-500 to-blue-600' },
  { value: 'red', gradient: 'from-red-500 to-rose-600' },
  { value: 'green', gradient: 'from-green-500 to-emerald-600' },
];

const CategoryManagement = () => {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    description: '',
    icon: 'sparkles',
    color: 'violet',
    is_active: true,
    order: 0
  });

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/admin/categories`);
      setCategories(response.data.categories || []);
    } catch (error) {
      console.error('Error fetching categories:', error);
      toast.error('Failed to load categories');
    } finally {
      setLoading(false);
    }
  };

  const generateSlug = (name) => {
    return name.toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim();
  };

  const handleNameChange = (name) => {
    setFormData(prev => ({
      ...prev,
      name,
      slug: editingCategory ? prev.slug : generateSlug(name)
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.name.trim()) {
      toast.error('Category name is required');
      return;
    }

    try {
      if (editingCategory) {
        await axios.put(`${API_URL}/api/admin/categories/${editingCategory.id}`, formData);
        toast.success('Category updated successfully');
      } else {
        await axios.post(`${API_URL}/api/admin/categories`, {
          ...formData,
          order: categories.length
        });
        toast.success('Category created successfully');
      }
      
      fetchCategories();
      resetForm();
    } catch (error) {
      console.error('Error saving category:', error);
      toast.error(error.response?.data?.detail || 'Failed to save category');
    }
  };

  const handleDelete = async (categoryId) => {
    if (!window.confirm('Are you sure you want to delete this category? Products in this category will become uncategorized.')) return;
    
    try {
      await axios.delete(`${API_URL}/api/admin/categories/${categoryId}`);
      toast.success('Category deleted');
      fetchCategories();
    } catch (error) {
      console.error('Error deleting category:', error);
      toast.error('Failed to delete category');
    }
  };

  const handleEdit = (category) => {
    setEditingCategory(category);
    setFormData({
      name: category.name || '',
      slug: category.slug || '',
      description: category.description || '',
      icon: category.icon || 'sparkles',
      color: category.color || 'violet',
      is_active: category.is_active ?? true,
      order: category.order || 0
    });
    setShowForm(true);
  };

  const toggleActive = async (category) => {
    try {
      await axios.put(`${API_URL}/api/admin/categories/${category.id}`, {
        ...category,
        is_active: !category.is_active
      });
      toast.success(category.is_active ? 'Category hidden' : 'Category visible');
      fetchCategories();
    } catch (error) {
      console.error('Error toggling category:', error);
      toast.error('Failed to update category');
    }
  };

  const resetForm = () => {
    setShowForm(false);
    setEditingCategory(null);
    setFormData({
      name: '',
      slug: '',
      description: '',
      icon: 'sparkles',
      color: 'violet',
      is_active: true,
      order: 0
    });
  };

  const getGradient = (color) => {
    return colorOptions.find(c => c.value === color)?.gradient || 'from-violet-500 to-purple-600';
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
          <h1 className="text-2xl font-bold text-slate-100">Category Management</h1>
          <p className="text-slate-400 mt-1">Create and manage product categories</p>
        </div>
        <button
          onClick={() => { resetForm(); setShowForm(true); }}
          className="flex items-center gap-2 px-4 py-2.5 bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition-colors"
        >
          <Plus className="h-5 w-5" />
          Add Category
        </button>
      </div>

      {/* Category Form Modal */}
      <AnimatePresence>
        {showForm && (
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
              className="bg-zinc-900 rounded-2xl w-full max-w-lg border border-zinc-800"
            >
              <div className="border-b border-zinc-800 px-6 py-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">
                  {editingCategory ? 'Edit Category' : 'Add New Category'}
                </h2>
                <button onClick={resetForm} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-5">
                {/* Preview */}
                <div className="flex items-center gap-4 p-4 bg-zinc-800/50 rounded-xl">
                  <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${getGradient(formData.color)} flex items-center justify-center`}>
                    <FolderOpen className="h-7 w-7 text-white" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">{formData.name || 'Category Name'}</h3>
                    <p className="text-sm text-zinc-400">{formData.slug || 'category-slug'}</p>
                  </div>
                </div>

                {/* Name */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Category Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="e.g. AI Tools, Streaming, Gaming"
                    className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:ring-2 focus:ring-violet-500 focus:border-transparent"
                    required
                  />
                </div>

                {/* Slug */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                    URL Slug
                  </label>
                  <input
                    type="text"
                    value={formData.slug}
                    onChange={(e) => setFormData(prev => ({ ...prev, slug: e.target.value }))}
                    placeholder="category-slug"
                    className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:ring-2 focus:ring-violet-500 focus:border-transparent"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Description
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="Optional description..."
                    rows={2}
                    className="w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:ring-2 focus:ring-violet-500 focus:border-transparent resize-none"
                  />
                </div>

                {/* Color Selection */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-2">
                    <Palette className="h-4 w-4 inline mr-1" />
                    Category Color
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {colorOptions.map((color) => (
                      <button
                        key={color.value}
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, color: color.value }))}
                        className={`w-10 h-10 rounded-lg bg-gradient-to-br ${color.gradient} transition-all ${
                          formData.color === color.value ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-900 scale-110' : 'hover:scale-105'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Active Toggle */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, is_active: !prev.is_active }))}
                    className={`w-12 h-6 rounded-full transition-colors relative ${
                      formData.is_active ? 'bg-emerald-500' : 'bg-zinc-600'
                    }`}
                  >
                    <span className={`absolute w-5 h-5 bg-white rounded-full top-0.5 transition-transform ${
                      formData.is_active ? 'translate-x-6' : 'translate-x-0.5'
                    }`} />
                  </button>
                  <span className="text-sm text-zinc-300">Show in store</span>
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-4 border-t border-zinc-800">
                  <button
                    type="button"
                    onClick={resetForm}
                    className="flex-1 px-4 py-2.5 border border-zinc-700 text-zinc-300 rounded-xl hover:bg-zinc-800 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition-colors flex items-center justify-center gap-2"
                  >
                    <Save className="h-4 w-4" />
                    {editingCategory ? 'Update' : 'Create'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Categories List */}
      {categories.length === 0 ? (
        <div className="bg-zinc-900 rounded-2xl border border-zinc-800 p-12 text-center">
          <FolderOpen className="h-12 w-12 mx-auto text-zinc-600 mb-4" />
          <h3 className="text-lg font-semibold text-white mb-2">No Categories Yet</h3>
          <p className="text-zinc-400 mb-6">Create your first category to organize products</p>
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition-colors"
          >
            <Plus className="h-5 w-5" />
            Add First Category
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <motion.div
              key={category.id}
              layout
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className={`bg-zinc-900 rounded-2xl border overflow-hidden ${
                category.is_active ? 'border-zinc-800' : 'border-zinc-800 opacity-60'
              }`}
            >
              <div className={`h-2 bg-gradient-to-r ${getGradient(category.color)}`} />
              <div className="p-4">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${getGradient(category.color)} flex items-center justify-center`}>
                      <FolderOpen className="h-6 w-6 text-white" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-white">{category.name}</h3>
                      <p className="text-xs text-zinc-500">/{category.slug}</p>
                    </div>
                  </div>
                  {!category.is_active && (
                    <span className="px-2 py-0.5 bg-zinc-800 text-zinc-400 text-xs rounded-full">
                      Hidden
                    </span>
                  )}
                </div>

                {category.description && (
                  <p className="text-sm text-zinc-400 mb-3 line-clamp-2">{category.description}</p>
                )}

                <div className="flex items-center gap-1 pt-3 border-t border-zinc-800">
                  <button
                    onClick={() => toggleActive(category)}
                    className={`p-2 rounded-lg ${category.is_active ? 'hover:bg-amber-500/10 text-amber-400' : 'hover:bg-emerald-500/10 text-emerald-400'}`}
                    title={category.is_active ? 'Hide' : 'Show'}
                  >
                    {category.is_active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                  <button
                    onClick={() => handleEdit(category)}
                    className="p-2 hover:bg-blue-500/10 text-blue-400 rounded-lg"
                    title="Edit"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(category.id)}
                    className="p-2 hover:bg-rose-500/10 text-rose-400 rounded-lg"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CategoryManagement;

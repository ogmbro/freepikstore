import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, Trash2, Edit2, Save, X, Image, Upload, 
  GripVertical, Eye, EyeOff, ChevronUp, ChevronDown,
  Palette, Link as LinkIcon
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const defaultGradients = [
  { from: '#7c3aed', to: '#4f46e5', name: 'Violet to Indigo' },
  { from: '#ec4899', to: '#f43f5e', name: 'Pink to Rose' },
  { from: '#10b981', to: '#14b8a6', name: 'Emerald to Teal' },
  { from: '#3b82f6', to: '#06b6d4', name: 'Blue to Cyan' },
  { from: '#f59e0b', to: '#ef4444', name: 'Amber to Red' },
  { from: '#8b5cf6', to: '#ec4899', name: 'Purple to Pink' },
];

const SliderManagement = () => {
  const [sliders, setSliders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingSlider, setEditingSlider] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    subtitle: '',
    description: '',
    button_text: 'Shop Now',
    button_link: '/store/shop',
    image_url: '',
    gradient_from: '#7c3aed',
    gradient_to: '#4f46e5',
    is_active: true,
    order: 0
  });

  useEffect(() => {
    fetchSliders();
  }, []);

  const fetchSliders = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/admin/sliders`);
      setSliders(response.data.sliders || []);
    } catch (error) {
      console.error('Error fetching sliders:', error);
      toast.error('Failed to load sliders');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.title.trim()) {
      toast.error('Title is required');
      return;
    }

    try {
      if (editingSlider) {
        await axios.put(`${API_URL}/api/admin/sliders/${editingSlider.id}`, formData);
        toast.success('Slider updated successfully');
      } else {
        await axios.post(`${API_URL}/api/admin/sliders`, {
          ...formData,
          order: sliders.length
        });
        toast.success('Slider created successfully');
      }
      
      fetchSliders();
      resetForm();
    } catch (error) {
      console.error('Error saving slider:', error);
      toast.error('Failed to save slider');
    }
  };

  const handleDelete = async (sliderId) => {
    if (!window.confirm('Are you sure you want to delete this slider?')) return;
    
    try {
      await axios.delete(`${API_URL}/api/admin/sliders/${sliderId}`);
      toast.success('Slider deleted');
      fetchSliders();
    } catch (error) {
      console.error('Error deleting slider:', error);
      toast.error('Failed to delete slider');
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formDataUpload = new FormData();
    formDataUpload.append('file', file);

    setUploading(true);
    try {
      const response = await axios.post(`${API_URL}/api/admin/sliders/upload-image`, formDataUpload);
      setFormData(prev => ({ ...prev, image_url: response.data.image_url }));
      toast.success('Image uploaded');
    } catch (error) {
      console.error('Error uploading image:', error);
      toast.error('Failed to upload image');
    } finally {
      setUploading(false);
    }
  };

  const handleEdit = (slider) => {
    setEditingSlider(slider);
    setFormData({
      title: slider.title || '',
      subtitle: slider.subtitle || '',
      description: slider.description || '',
      button_text: slider.button_text || 'Shop Now',
      button_link: slider.button_link || '/store/shop',
      image_url: slider.image_url || '',
      gradient_from: slider.gradient_from || '#7c3aed',
      gradient_to: slider.gradient_to || '#4f46e5',
      is_active: slider.is_active ?? true,
      order: slider.order || 0
    });
    setShowForm(true);
  };

  const toggleActive = async (slider) => {
    try {
      await axios.put(`${API_URL}/api/admin/sliders/${slider.id}`, {
        ...slider,
        is_active: !slider.is_active
      });
      toast.success(slider.is_active ? 'Slider deactivated' : 'Slider activated');
      fetchSliders();
    } catch (error) {
      console.error('Error toggling slider:', error);
      toast.error('Failed to update slider');
    }
  };

  const moveSlider = async (slider, direction) => {
    const currentIndex = sliders.findIndex(s => s.id === slider.id);
    const newIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    
    if (newIndex < 0 || newIndex >= sliders.length) return;

    const otherSlider = sliders[newIndex];
    
    try {
      await Promise.all([
        axios.put(`${API_URL}/api/admin/sliders/${slider.id}`, { ...slider, order: newIndex }),
        axios.put(`${API_URL}/api/admin/sliders/${otherSlider.id}`, { ...otherSlider, order: currentIndex })
      ]);
      fetchSliders();
    } catch (error) {
      console.error('Error reordering sliders:', error);
      toast.error('Failed to reorder sliders');
    }
  };

  const resetForm = () => {
    setShowForm(false);
    setEditingSlider(null);
    setFormData({
      title: '',
      subtitle: '',
      description: '',
      button_text: 'Shop Now',
      button_link: '/store/shop',
      image_url: '',
      gradient_from: '#7c3aed',
      gradient_to: '#4f46e5',
      is_active: true,
      order: 0
    });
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
          <h1 className="text-2xl font-bold text-slate-900">Slider Management</h1>
          <p className="text-slate-500 mt-1">Manage homepage hero sliders</p>
        </div>
        <button
          onClick={() => { resetForm(); setShowForm(true); }}
          className="flex items-center gap-2 px-4 py-2.5 bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition-colors"
        >
          <Plus className="h-5 w-5" />
          Add Slider
        </button>
      </div>

      {/* Slider Form Modal */}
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
              className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">
                  {editingSlider ? 'Edit Slider' : 'Add New Slider'}
                </h2>
                <button onClick={resetForm} className="p-2 hover:bg-slate-100 rounded-lg">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-5">
                {/* Preview */}
                <div 
                  className="h-40 rounded-xl overflow-hidden relative"
                  style={{
                    background: formData.image_url 
                      ? `linear-gradient(to right, rgba(0,0,0,0.7), rgba(0,0,0,0.3)), url(${formData.image_url.startsWith('/api') ? API_URL + formData.image_url : formData.image_url})`
                      : `linear-gradient(135deg, ${formData.gradient_from}, ${formData.gradient_to})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center'
                  }}
                >
                  <div className="absolute inset-0 flex items-center p-6">
                    <div>
                      {formData.subtitle && (
                        <span className="inline-block px-3 py-1 bg-white/20 text-white/90 text-xs rounded-full mb-2">
                          {formData.subtitle}
                        </span>
                      )}
                      <h3 className="text-2xl font-bold text-white">{formData.title || 'Slider Title'}</h3>
                      {formData.description && (
                        <p className="text-white/80 text-sm mt-1 line-clamp-2">{formData.description}</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Title */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="e.g. Premium Accounts"
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-violet-500 focus:border-transparent"
                    required
                  />
                </div>

                {/* Subtitle */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Subtitle (Badge text)
                  </label>
                  <input
                    type="text"
                    value={formData.subtitle}
                    onChange={(e) => setFormData(prev => ({ ...prev, subtitle: e.target.value }))}
                    placeholder="e.g. Best Prices"
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-violet-500 focus:border-transparent"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Description
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="Short description for the slider..."
                    rows={2}
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-violet-500 focus:border-transparent resize-none"
                  />
                </div>

                {/* Button Text & Link */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                      Button Text
                    </label>
                    <input
                      type="text"
                      value={formData.button_text}
                      onChange={(e) => setFormData(prev => ({ ...prev, button_text: e.target.value }))}
                      placeholder="Shop Now"
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-violet-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                      Button Link
                    </label>
                    <input
                      type="text"
                      value={formData.button_link}
                      onChange={(e) => setFormData(prev => ({ ...prev, button_link: e.target.value }))}
                      placeholder="/store/shop"
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-violet-500 focus:border-transparent"
                    />
                  </div>
                </div>

                {/* Image Upload */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Background Image (Optional)
                  </label>
                  <div className="flex gap-3">
                    <input
                      type="text"
                      value={formData.image_url}
                      onChange={(e) => setFormData(prev => ({ ...prev, image_url: e.target.value }))}
                      placeholder="Image URL or upload..."
                      className="flex-1 px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-violet-500 focus:border-transparent"
                    />
                    <label className={`px-4 py-2.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 flex items-center gap-2 ${uploading ? 'opacity-50' : ''}`}>
                      <Upload className="h-4 w-4" />
                      {uploading ? 'Uploading...' : 'Upload'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                        disabled={uploading}
                      />
                    </label>
                  </div>
                </div>

                {/* Gradient Colors */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    <Palette className="h-4 w-4 inline mr-1" />
                    Background Gradient (used when no image)
                  </label>
                  
                  {/* Preset Gradients */}
                  <div className="flex flex-wrap gap-2 mb-3">
                    {defaultGradients.map((gradient, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setFormData(prev => ({ 
                          ...prev, 
                          gradient_from: gradient.from, 
                          gradient_to: gradient.to 
                        }))}
                        className={`w-10 h-10 rounded-lg border-2 transition-all ${
                          formData.gradient_from === gradient.from && formData.gradient_to === gradient.to
                            ? 'border-slate-900 scale-110'
                            : 'border-transparent hover:scale-105'
                        }`}
                        style={{ background: `linear-gradient(135deg, ${gradient.from}, ${gradient.to})` }}
                        title={gradient.name}
                      />
                    ))}
                  </div>
                  
                  {/* Custom Colors */}
                  <div className="flex gap-3">
                    <div className="flex-1">
                      <label className="text-xs text-slate-500">From</label>
                      <div className="flex gap-2">
                        <input
                          type="color"
                          value={formData.gradient_from}
                          onChange={(e) => setFormData(prev => ({ ...prev, gradient_from: e.target.value }))}
                          className="h-10 w-14 rounded cursor-pointer"
                        />
                        <input
                          type="text"
                          value={formData.gradient_from}
                          onChange={(e) => setFormData(prev => ({ ...prev, gradient_from: e.target.value }))}
                          className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
                        />
                      </div>
                    </div>
                    <div className="flex-1">
                      <label className="text-xs text-slate-500">To</label>
                      <div className="flex gap-2">
                        <input
                          type="color"
                          value={formData.gradient_to}
                          onChange={(e) => setFormData(prev => ({ ...prev, gradient_to: e.target.value }))}
                          className="h-10 w-14 rounded cursor-pointer"
                        />
                        <input
                          type="text"
                          value={formData.gradient_to}
                          onChange={(e) => setFormData(prev => ({ ...prev, gradient_to: e.target.value }))}
                          className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Active Toggle */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, is_active: !prev.is_active }))}
                    className={`w-12 h-6 rounded-full transition-colors relative ${
                      formData.is_active ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                  >
                    <span className={`absolute w-5 h-5 bg-white rounded-full top-0.5 transition-transform ${
                      formData.is_active ? 'translate-x-6' : 'translate-x-0.5'
                    }`} />
                  </button>
                  <span className="text-sm text-slate-700">Active (Show on homepage)</span>
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={resetForm}
                    className="flex-1 px-4 py-2.5 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition-colors flex items-center justify-center gap-2"
                  >
                    <Save className="h-4 w-4" />
                    {editingSlider ? 'Update Slider' : 'Create Slider'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sliders List */}
      {sliders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <Image className="h-12 w-12 mx-auto text-slate-300 mb-4" />
          <h3 className="text-lg font-semibold text-slate-900 mb-2">No Sliders Yet</h3>
          <p className="text-slate-500 mb-6">Create your first slider to display on the homepage</p>
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition-colors"
          >
            <Plus className="h-5 w-5" />
            Add Your First Slider
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {sliders.map((slider, index) => (
            <motion.div
              key={slider.id}
              layout
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className={`bg-white rounded-2xl border overflow-hidden ${
                slider.is_active ? 'border-slate-200' : 'border-slate-200 opacity-60'
              }`}
            >
              <div className="flex">
                {/* Preview */}
                <div 
                  className="w-48 h-32 flex-shrink-0"
                  style={{
                    background: slider.image_url 
                      ? `linear-gradient(to right, rgba(0,0,0,0.6), rgba(0,0,0,0.3)), url(${slider.image_url.startsWith('/api') ? API_URL + slider.image_url : slider.image_url})`
                      : `linear-gradient(135deg, ${slider.gradient_from || '#7c3aed'}, ${slider.gradient_to || '#4f46e5'})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center'
                  }}
                >
                  <div className="h-full flex items-center justify-center p-4">
                    <span className="text-white text-sm font-medium text-center line-clamp-2">
                      {slider.title}
                    </span>
                  </div>
                </div>

                {/* Content */}
                <div className="flex-1 p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-slate-900">{slider.title}</h3>
                        {!slider.is_active && (
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-500 text-xs rounded-full">
                            Inactive
                          </span>
                        )}
                      </div>
                      {slider.subtitle && (
                        <p className="text-sm text-slate-500">{slider.subtitle}</p>
                      )}
                      {slider.description && (
                        <p className="text-sm text-slate-400 mt-1 line-clamp-1">{slider.description}</p>
                      )}
                      {slider.button_text && (
                        <div className="flex items-center gap-1 mt-2 text-xs text-slate-400">
                          <LinkIcon className="h-3 w-3" />
                          {slider.button_text} → {slider.button_link}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => moveSlider(slider, 'up')}
                        disabled={index === 0}
                        className="p-2 hover:bg-slate-100 rounded-lg disabled:opacity-30"
                        title="Move Up"
                      >
                        <ChevronUp className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => moveSlider(slider, 'down')}
                        disabled={index === sliders.length - 1}
                        className="p-2 hover:bg-slate-100 rounded-lg disabled:opacity-30"
                        title="Move Down"
                      >
                        <ChevronDown className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => toggleActive(slider)}
                        className={`p-2 rounded-lg ${slider.is_active ? 'hover:bg-amber-50 text-amber-600' : 'hover:bg-emerald-50 text-emerald-600'}`}
                        title={slider.is_active ? 'Deactivate' : 'Activate'}
                      >
                        {slider.is_active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                      <button
                        onClick={() => handleEdit(slider)}
                        className="p-2 hover:bg-blue-50 text-blue-600 rounded-lg"
                        title="Edit"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(slider.id)}
                        className="p-2 hover:bg-rose-50 text-rose-600 rounded-lg"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SliderManagement;

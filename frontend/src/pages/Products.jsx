import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../components/ui/dialog";
import { 
  ShoppingBag, 
  Plus, 
  Edit2, 
  RefreshCw,
  DollarSign
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const defaultProduct = {
  name: "",
  description: "",
  price_per_100k_premium: 300,
  price_per_100k_premium_plus: 350,
  price_per_100k_pro: 350,
  price_per_100k_team: 350,
  price_essential_monthly: 499,
  download_warranty_days: 30,
  ai_credit_warranty_hours: 24,
  reseller_warranty_hours: 18,
  active: true
};

export default function Products() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editProduct, setEditProduct] = useState(null);
  const [formData, setFormData] = useState(defaultProduct);
  const [saving, setSaving] = useState(false);

  const fetchProducts = async () => {
    try {
      const response = await axios.get(`${API}/admin/products`);
      setProducts(response.data);
    } catch (error) {
      toast.error("Failed to fetch products");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleEdit = (product) => {
    setEditProduct(product);
    setFormData(product);
  };

  const handleCreate = () => {
    setEditProduct({ new: true });
    setFormData(defaultProduct);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editProduct.new) {
        await axios.post(`${API}/admin/products`, formData);
        toast.success("Product created");
      } else {
        await axios.put(`${API}/admin/products/${editProduct.id}`, formData);
        toast.success("Product updated");
      }
      setEditProduct(null);
      fetchProducts();
    } catch (error) {
      toast.error("Failed to save product");
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: field.includes("price") || field.includes("warranty") || field.includes("hours") || field.includes("days")
        ? parseFloat(value) || 0
        : value
    }));
  };

  return (
    <div className="space-y-8" data-testid="products-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-mono font-bold text-zinc-100 tracking-tight">Products</h1>
          <p className="text-zinc-500 mt-1">Manage products and pricing</p>
        </div>
        
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchProducts}
            className="border-zinc-700 text-zinc-400 hover:text-zinc-100"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
          
          <Button
            onClick={handleCreate}
            className="bg-indigo-600 hover:bg-indigo-700"
            data-testid="add-product-button"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add Product
          </Button>
        </div>
      </div>

      {/* Products Grid */}
      {loading ? (
        <div className="text-center py-8 text-zinc-500">Loading...</div>
      ) : products.length === 0 ? (
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="py-12 text-center">
            <ShoppingBag className="w-12 h-12 mx-auto mb-4 text-zinc-600" />
            <p className="text-zinc-500">No products yet. Create your first product!</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {products.map((product) => (
            <Card key={product.id} className="bg-zinc-900/50 border-zinc-800 hover:border-zinc-700 transition-colors">
              <CardHeader className="flex flex-row items-start justify-between">
                <div>
                  <CardTitle className="text-xl font-mono text-zinc-100">{product.name}</CardTitle>
                  <p className="text-sm text-zinc-500 mt-1">{product.description}</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleEdit(product)}
                  className="text-zinc-400 hover:text-indigo-400"
                  data-testid={`edit-product-${product.id}`}
                >
                  <Edit2 className="w-4 h-4" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3 bg-zinc-800/50 rounded-lg">
                    <p className="text-xs text-zinc-500">Premium (per 100k)</p>
                    <p className="font-mono text-lg text-zinc-100">৳{product.price_per_100k_premium}</p>
                  </div>
                  <div className="p-3 bg-zinc-800/50 rounded-lg">
                    <p className="text-xs text-zinc-500">Premium+ (per 100k)</p>
                    <p className="font-mono text-lg text-zinc-100">৳{product.price_per_100k_premium_plus}</p>
                  </div>
                  <div className="p-3 bg-zinc-800/50 rounded-lg">
                    <p className="text-xs text-zinc-500">Pro (per 100k)</p>
                    <p className="font-mono text-lg text-zinc-100">৳{product.price_per_100k_pro}</p>
                  </div>
                  <div className="p-3 bg-zinc-800/50 rounded-lg">
                    <p className="text-xs text-zinc-500">Team (per 100k)</p>
                    <p className="font-mono text-lg text-zinc-100">৳{product.price_per_100k_team}</p>
                  </div>
                </div>
                
                <div className="flex items-center gap-4 pt-2 border-t border-zinc-800">
                  <span className="text-xs text-zinc-500">
                    Download Warranty: <span className="text-zinc-300">{product.download_warranty_days} days</span>
                  </span>
                  <span className="text-xs text-zinc-500">
                    AI Credit Warranty: <span className="text-zinc-300">{product.ai_credit_warranty_hours}h</span>
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Edit/Create Dialog */}
      <Dialog open={!!editProduct} onOpenChange={() => setEditProduct(null)}>
        <DialogContent className="bg-zinc-900 border-zinc-800 max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-mono text-zinc-100">
              {editProduct?.new ? "Create Product" : "Edit Product"}
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-zinc-400">Product Name</Label>
                <Input
                  value={formData.name}
                  onChange={(e) => handleChange("name", e.target.value)}
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  placeholder="Freepik Premium"
                  data-testid="product-name-input"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-zinc-400">Description</Label>
                <Input
                  value={formData.description}
                  onChange={(e) => handleChange("description", e.target.value)}
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  placeholder="Premium cookies with AI credits"
                />
              </div>
            </div>

            <div className="space-y-4">
              <h4 className="font-mono text-sm text-zinc-400 flex items-center gap-2">
                <DollarSign className="w-4 h-4" />
                Pricing (per 100k credits)
              </h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <Label className="text-zinc-500 text-xs">Premium</Label>
                  <Input
                    type="number"
                    value={formData.price_per_100k_premium}
                    onChange={(e) => handleChange("price_per_100k_premium", e.target.value)}
                    className="bg-zinc-950 border-zinc-800 text-zinc-100"
                    data-testid="price-premium-input"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-zinc-500 text-xs">Premium+</Label>
                  <Input
                    type="number"
                    value={formData.price_per_100k_premium_plus}
                    onChange={(e) => handleChange("price_per_100k_premium_plus", e.target.value)}
                    className="bg-zinc-950 border-zinc-800 text-zinc-100"
                    data-testid="price-premium-plus-input"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-zinc-500 text-xs">Pro</Label>
                  <Input
                    type="number"
                    value={formData.price_per_100k_pro}
                    onChange={(e) => handleChange("price_per_100k_pro", e.target.value)}
                    className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-zinc-500 text-xs">Team</Label>
                  <Input
                    type="number"
                    value={formData.price_per_100k_team}
                    onChange={(e) => handleChange("price_per_100k_team", e.target.value)}
                    className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h4 className="font-mono text-sm text-zinc-400">Warranty Settings</h4>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label className="text-zinc-500 text-xs">Download (days)</Label>
                  <Input
                    type="number"
                    value={formData.download_warranty_days}
                    onChange={(e) => handleChange("download_warranty_days", e.target.value)}
                    className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-zinc-500 text-xs">AI Credit (hours)</Label>
                  <Input
                    type="number"
                    value={formData.ai_credit_warranty_hours}
                    onChange={(e) => handleChange("ai_credit_warranty_hours", e.target.value)}
                    className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-zinc-500 text-xs">Reseller (hours)</Label>
                  <Input
                    type="number"
                    value={formData.reseller_warranty_hours}
                    onChange={(e) => handleChange("reseller_warranty_hours", e.target.value)}
                    className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  />
                </div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditProduct(null)}
              className="border-zinc-700 text-zinc-400"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving || !formData.name}
              className="bg-indigo-600 hover:bg-indigo-700"
              data-testid="save-product-button"
            >
              {saving ? "Saving..." : "Save Product"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

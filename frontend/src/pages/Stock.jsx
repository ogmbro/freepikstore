import { useEffect, useState, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { 
  Upload, 
  Trash2, 
  Package, 
  FileText,
  RefreshCw,
  AlertCircle,
  ArrowUpDown,
  DollarSign,
  Pencil,
  Check,
  X,
  RotateCcw
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../components/ui/alert-dialog";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Stock() {
  const [stock, setStock] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [sortBy, setSortBy] = useState("price_high");
  const [editingId, setEditingId] = useState(null);
  const [editPrice, setEditPrice] = useState("");
  const [editingWarrantyId, setEditingWarrantyId] = useState(null);
  const [editWarranty, setEditWarranty] = useState("");
  const fileInputRef = useRef(null);

  const fetchStock = async () => {
    try {
      const response = await axios.get(`${API}/admin/stock?sort_by=${sortBy}`);
      setStock(response.data);
    } catch (error) {
      toast.error("Failed to fetch stock");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStock();
  }, [sortBy]);

  const handleUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    const formData = new FormData();
    for (let i = 0; i < files.length; i++) {
      formData.append("files", files[i]);
    }
    formData.append("product_id", "freepik");
    // Skip validation during upload - cookies will be validated at purchase time
    formData.append("check_validity", "false");

    try {
      const response = await axios.post(`${API}/admin/stock/upload`, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      
      const { uploaded, errors } = response.data;
      
      if (uploaded > 0) {
        toast.success(`✅ ${uploaded} cookie${uploaded > 1 ? 's' : ''} added to stock`);
      }
      
      if (errors && errors.length > 0) {
        toast.error(`❌ ${errors.length} file${errors.length > 1 ? 's' : ''} failed to process`);
      }
      
      fetchStock();
    } catch (error) {
      toast.error("Failed to upload files");
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    
    try {
      await axios.delete(`${API}/admin/stock/${deleteId}`);
      toast.success("Stock item deleted");
      fetchStock();
    } catch (error) {
      toast.error("Failed to delete stock item");
    } finally {
      setDeleteId(null);
    }
  };

  const startEditPrice = (item) => {
    setEditingId(item.id);
    setEditPrice(item.price_bdt?.toString() || "");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditPrice("");
  };

  const savePrice = async (itemId) => {
    try {
      await axios.put(`${API}/admin/stock/${itemId}/price`, {
        custom_price_bdt: parseFloat(editPrice) || 0
      });
      toast.success("✅ Price updated successfully");
      setEditingId(null);
      setEditPrice("");
      fetchStock();
    } catch (error) {
      toast.error("Failed to update price");
    }
  };

  const resetPrice = async (itemId) => {
    try {
      await axios.put(`${API}/admin/stock/${itemId}/price`, {
        custom_price_bdt: null
      });
      toast.success("✅ Price reset to calculated value");
      fetchStock();
    } catch (error) {
      toast.error("Failed to reset price");
    }
  };

  // Warranty editing functions
  const startEditWarranty = (item) => {
    setEditingWarrantyId(item.id);
    setEditWarranty(item.warranty_days?.toString() || "30");
  };

  const cancelWarrantyEdit = () => {
    setEditingWarrantyId(null);
    setEditWarranty("");
  };

  const saveWarranty = async (itemId) => {
    try {
      await axios.put(`${API}/admin/stock/${itemId}/price`, {
        custom_warranty_days: parseInt(editWarranty) || 0
      });
      toast.success("✅ Warranty updated successfully");
      setEditingWarrantyId(null);
      setEditWarranty("");
      fetchStock();
    } catch (error) {
      toast.error("Failed to update warranty");
    }
  };

  const resetWarranty = async (itemId) => {
    try {
      await axios.put(`${API}/admin/stock/${itemId}/price`, {
        custom_warranty_days: null
      });
      toast.success("✅ Warranty reset to default");
      fetchStock();
    } catch (error) {
      toast.error("Failed to reset warranty");
    }
  };

  const availableStock = stock.filter(s => !s.sold);
  const soldStock = stock.filter(s => s.sold);
  
  // Calculate totals
  const totalValueBDT = availableStock.reduce((sum, s) => sum + (s.price_bdt || 0), 0);
  const totalValueUSD = availableStock.reduce((sum, s) => sum + (s.price_usd || 0), 0);

  return (
    <div className="space-y-8" data-testid="stock-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-mono font-bold text-zinc-100 tracking-tight">Stock Management</h1>
          <p className="text-zinc-500 mt-1">Upload and manage cookie files with pricing</p>
        </div>
        
        <div className="flex items-center gap-3 flex-wrap">
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger className="w-full sm:w-[180px] bg-zinc-900 border-zinc-800">
              <ArrowUpDown className="w-4 h-4 mr-2" />
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent className="bg-zinc-900 border-zinc-800">
              <SelectItem value="price_high">Price: High to Low</SelectItem>
              <SelectItem value="price_low">Price: Low to High</SelectItem>
              <SelectItem value="credits_high">Credits: High to Low</SelectItem>
              <SelectItem value="credits_low">Credits: Low to High</SelectItem>
            </SelectContent>
          </Select>
          
          <Button
            variant="outline"
            size="sm"
            onClick={fetchStock}
            className="border-zinc-700 text-zinc-400 hover:text-zinc-100"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
          
          <div className="relative">
            <Input
              type="file"
              multiple
              accept=".txt,.json,.zip"
              onChange={handleUpload}
              ref={fileInputRef}
              className="hidden"
              id="file-upload"
              data-testid="file-upload-input"
            />
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="bg-indigo-600 hover:bg-indigo-700"
              data-testid="upload-button"
            >
              {uploading ? (
                <>
                  <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 mr-2" />
                  Upload Cookies
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <Package className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Available</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">{availableStock.length}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <FileText className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Sold</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">{soldStock.length}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-green-500/10 border border-green-500/20">
              <DollarSign className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Total Value (BDT)</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">৳{totalValueBDT.toLocaleString()}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
              <DollarSign className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Total Value (USD)</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">${totalValueUSD.toLocaleString()}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Upload Instructions */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardContent className="p-6">
          <div className="flex items-start gap-4">
            <AlertCircle className="w-5 h-5 text-indigo-400 mt-0.5" />
            <div>
              <h3 className="font-medium text-zinc-100">📤 Upload Instructions</h3>
              <p className="text-sm text-zinc-400 mt-1">
                <strong>Single files:</strong> Upload .txt files with the format: <code className="text-indigo-400 bg-zinc-800 px-2 py-0.5 rounded">[email@domain.com] Credits[123456] Plan[Premium+].txt</code>
              </p>
              <p className="text-sm text-zinc-400 mt-2">
                <strong>Bulk upload:</strong> Upload a .zip file containing multiple cookie .txt files. The system will extract and process all files automatically.
              </p>
              <p className="text-sm text-zinc-500 mt-2">
                ℹ️ Click the <Pencil className="w-3 h-3 inline" /> icon to edit individual prices or warranty. Custom values override default settings.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stock Table */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardHeader>
          <CardTitle className="text-lg font-mono text-zinc-100">Stock Inventory (Sorted by Price)</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-8 text-zinc-500">Loading...</div>
          ) : stock.length === 0 ? (
            <div className="text-center py-8 text-zinc-500">
              <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No stock items yet. Upload some cookie files!</p>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="block lg:hidden space-y-3">
                {stock.map((item) => (
                  <div key={item.id} className="bg-zinc-800/50 rounded-lg p-4 border border-zinc-700/50">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <p className="font-mono text-sm text-zinc-300 truncate max-w-[200px]">{item.email || "N/A"}</p>
                        <span className={`inline-block mt-1 px-2 py-0.5 rounded text-xs ${
                          item.plan?.toLowerCase().includes('premium') ? 'bg-amber-500/20 text-amber-400' :
                          item.plan?.toLowerCase().includes('business') ? 'bg-blue-500/20 text-blue-400' :
                          'bg-zinc-500/20 text-zinc-400'
                        }`}>{item.plan || "N/A"}</span>
                      </div>
                      <span className={`px-2 py-1 rounded text-xs ${item.sold ? "badge-error" : "badge-success"}`}>
                        {item.sold ? "Sold" : "Available"}
                      </span>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3 text-sm mb-3">
                      <div>
                        <span className="text-zinc-500">Credits:</span>
                        <span className="ml-2 text-cyan-400 font-mono">{item.credits?.toLocaleString() || 0}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500">Price:</span>
                        <span className={`ml-2 font-mono font-bold ${item.has_custom_price ? 'text-amber-400' : 'text-emerald-400'}`}>
                          ৳{item.price_bdt?.toLocaleString() || 0}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500">USD:</span>
                        <span className="ml-2 text-indigo-400 font-mono">${item.price_usd?.toLocaleString() || 0}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500">Warranty:</span>
                        <span className={`ml-2 font-mono ${item.has_custom_warranty ? 'text-amber-400' : 'text-zinc-300'}`}>
                          {item.warranty_days || 30}d
                        </span>
                      </div>
                    </div>
                    
                    {!item.sold && (
                      <div className="flex gap-2 pt-3 border-t border-zinc-700/50">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => startEditPrice(item)}
                          className="flex-1 h-9 text-xs bg-zinc-700/50 border-zinc-600 hover:bg-zinc-600"
                        >
                          <Pencil className="w-3 h-3 mr-1" /> Edit Price
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => startEditWarranty(item)}
                          className="flex-1 h-9 text-xs bg-zinc-700/50 border-zinc-600 hover:bg-zinc-600"
                        >
                          <Pencil className="w-3 h-3 mr-1" /> Edit Warranty
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteId(item.id)}
                          className="h-9 w-9 p-0 text-red-400 hover:text-red-300 hover:bg-red-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              
              {/* Desktop Table View */}
              <div className="hidden lg:block overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-zinc-800 hover:bg-transparent">
                    <TableHead className="text-zinc-500">Email</TableHead>
                    <TableHead className="text-zinc-500">Plan</TableHead>
                    <TableHead className="text-zinc-500">Credits</TableHead>
                    <TableHead className="text-zinc-500">Price (BDT)</TableHead>
                    <TableHead className="text-zinc-500">Price (USD)</TableHead>
                    <TableHead className="text-zinc-500">Warranty</TableHead>
                    <TableHead className="text-zinc-500">Status</TableHead>
                    <TableHead className="text-zinc-500">Date</TableHead>
                    <TableHead className="text-zinc-500 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stock.map((item) => (
                    <TableRow key={item.id} className="border-zinc-800/50 hover:bg-zinc-800/30">
                      <TableCell className="font-mono text-sm text-zinc-300">{item.email || "N/A"}</TableCell>
                      <TableCell>
                        <span className="badge-info px-2 py-1 rounded text-xs">
                          {item.plan || "Unknown"}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-sm text-zinc-300">
                        {item.credits?.toLocaleString() || 0}
                      </TableCell>
                      <TableCell>
                        {editingId === item.id ? (
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              value={editPrice}
                              onChange={(e) => setEditPrice(e.target.value)}
                              className="w-24 h-8 text-sm bg-zinc-800 border-zinc-700"
                              autoFocus
                            />
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => savePrice(item.id)}
                              className="h-8 w-8 p-0 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10"
                            >
                              <Check className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={cancelEdit}
                              className="h-8 w-8 p-0 text-zinc-400 hover:text-zinc-300"
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className={`font-mono text-sm font-bold ${item.has_custom_price ? 'text-amber-400' : 'text-emerald-400'}`}>
                              ৳{item.price_bdt?.toLocaleString() || 0}
                            </span>
                            {item.has_custom_price && (
                              <span className="text-xs text-zinc-500">(custom)</span>
                            )}
                            {!item.sold && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => startEditPrice(item)}
                                className="h-6 w-6 p-0 text-zinc-500 hover:text-indigo-400"
                                data-testid={`edit-price-${item.id}`}
                              >
                                <Pencil className="w-3 h-3" />
                              </Button>
                            )}
                            {item.has_custom_price && !item.sold && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => resetPrice(item.id)}
                                className="h-6 w-6 p-0 text-zinc-500 hover:text-cyan-400"
                                title="Reset to calculated price"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </Button>
                            )}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-sm text-indigo-400 font-bold">
                        ${item.price_usd?.toLocaleString() || 0}
                      </TableCell>
                      <TableCell>
                        {editingWarrantyId === item.id ? (
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              value={editWarranty}
                              onChange={(e) => setEditWarranty(e.target.value)}
                              className="w-16 h-8 text-sm bg-zinc-800 border-zinc-700"
                              autoFocus
                            />
                            <span className="text-xs text-zinc-500">days</span>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => saveWarranty(item.id)}
                              className="h-8 w-8 p-0 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10"
                            >
                              <Check className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={cancelWarrantyEdit}
                              className="h-8 w-8 p-0 text-zinc-400 hover:text-zinc-300"
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className={`font-mono text-sm ${item.has_custom_warranty ? 'text-amber-400' : 'text-zinc-300'}`}>
                              {item.warranty_days || 30}d
                            </span>
                            {item.has_custom_warranty && (
                              <span className="text-xs text-zinc-500">(custom)</span>
                            )}
                            {!item.sold && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => startEditWarranty(item)}
                                className="h-6 w-6 p-0 text-zinc-500 hover:text-indigo-400"
                                data-testid={`edit-warranty-${item.id}`}
                              >
                                <Pencil className="w-3 h-3" />
                              </Button>
                            )}
                            {item.has_custom_warranty && !item.sold && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => resetWarranty(item.id)}
                                className="h-6 w-6 p-0 text-zinc-500 hover:text-cyan-400"
                                title="Reset to default warranty"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </Button>
                            )}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded text-xs ${
                          item.sold ? "badge-error" : "badge-success"
                        }`}>
                          {item.sold ? "Sold" : "Available"}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-zinc-500">
                        {item.created_at?.slice(0, 10)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteId(item.id)}
                          className="text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                          data-testid={`delete-stock-${item.id}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className="bg-zinc-900 border-zinc-800">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-zinc-100">Delete Stock Item</AlertDialogTitle>
            <AlertDialogDescription className="text-zinc-400">
              Are you sure you want to delete this stock item? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-rose-600 hover:bg-rose-700"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

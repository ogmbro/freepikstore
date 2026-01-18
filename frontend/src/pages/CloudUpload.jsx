import { useEffect, useState, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import { 
  Upload, 
  Trash2, 
  Cloud,
  Users,
  RefreshCw,
  AlertCircle,
  Package,
  Settings,
  Send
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

export default function CloudUpload() {
  const [cloudStock, setCloudStock] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [bases, setBases] = useState([]);
  const [settings, setSettings] = useState({
    daily_accounts_limit: 5,
    max_members_per_base: 5,
    membership_prices: { "7_days": 25, "30_days": 55 }
  });
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [distributing, setDistributing] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);

  const fetchData = async () => {
    try {
      const [stockRes, membershipsRes, basesRes, settingsRes] = await Promise.all([
        axios.get(`${API}/admin/cloud-stock`),
        axios.get(`${API}/admin/memberships`),
        axios.get(`${API}/admin/bases`),
        axios.get(`${API}/admin/settings`)
      ]);
      
      setCloudStock(stockRes.data);
      setMemberships(membershipsRes.data);
      setBases(basesRes.data);
      setSettings(prev => ({
        ...prev,
        daily_accounts_limit: settingsRes.data.daily_accounts_limit || 5,
        max_members_per_base: settingsRes.data.max_members_per_base || 5,
        membership_prices: settingsRes.data.membership_prices || { "7_days": 25, "30_days": 55 }
      }));
    } catch (error) {
      toast.error("Failed to fetch data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    const formData = new FormData();
    for (let i = 0; i < files.length; i++) {
      formData.append("files", files[i]);
    }

    try {
      const response = await axios.post(`${API}/admin/cloud-stock/upload`, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      
      const { uploaded, errors } = response.data;
      
      if (uploaded > 0) {
        toast.success(`✅ Uploaded ${uploaded} files to Cloud Stock`);
      }
      
      if (errors && errors.length > 0) {
        toast.error(`⚠️ ${errors.length} files failed`);
      }
      
      fetchData();
    } catch (error) {
      toast.error("Failed to upload files");
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleDistribute = async () => {
    setDistributing(true);
    try {
      const response = await axios.post(`${API}/admin/cloud-stock/distribute`);
      if (response.data.success) {
        toast.success(`✅ Distributed ${response.data.distributed} accounts to ${response.data.bases_count} bases`);
        fetchData();
      } else {
        toast.error(response.data.message || "Distribution failed");
      }
    } catch (error) {
      toast.error("Failed to distribute stock");
    } finally {
      setDistributing(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    
    try {
      await axios.delete(`${API}/admin/cloud-stock/${deleteId}`);
      toast.success("Deleted from cloud stock");
      fetchData();
    } catch (error) {
      toast.error("Failed to delete");
    } finally {
      setDeleteId(null);
    }
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      await axios.put(`${API}/admin/membership-settings`, settings);
      toast.success("✅ Settings saved");
    } catch (error) {
      toast.error("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const undistributed = cloudStock.filter(s => !s.distributed);
  const distributed = cloudStock.filter(s => s.distributed);
  const activeMembers = memberships.filter(m => m.is_active);

  return (
    <div className="space-y-8" data-testid="cloud-upload-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-mono font-bold text-zinc-100 tracking-tight">☁️ Cloud Upload</h1>
          <p className="text-zinc-500 mt-1">Upload and manage membership accounts</p>
        </div>
        
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            className="border-zinc-700 text-zinc-400 hover:text-zinc-100"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
          
          <Button
            onClick={handleDistribute}
            disabled={distributing || undistributed.length === 0}
            className="bg-emerald-600 hover:bg-emerald-700"
          >
            {distributing ? (
              <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Send className="w-4 h-4 mr-2" />
            )}
            Distribute to Bases
          </Button>
          
          <div className="relative">
            <Input
              type="file"
              multiple
              accept=".txt,.zip"
              onChange={handleUpload}
              ref={fileInputRef}
              className="hidden"
            />
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="bg-indigo-600 hover:bg-indigo-700"
            >
              {uploading ? (
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Upload className="w-4 h-4 mr-2" />
              )}
              Upload to Cloud
            </Button>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
              <Cloud className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Cloud Stock</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">{cloudStock.length}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <Package className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Undistributed</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">{undistributed.length}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <Users className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Active Members</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">{activeMembers.length}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
              <Users className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Total Bases</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">{bases.length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Settings & Bases Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Membership Settings */}
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardHeader>
            <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
              <Settings className="w-5 h-5 text-indigo-400" />
              Membership Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-zinc-400">Daily Accounts Limit</Label>
                <Input
                  type="number"
                  value={settings.daily_accounts_limit}
                  onChange={(e) => setSettings(prev => ({
                    ...prev,
                    daily_accounts_limit: parseInt(e.target.value) || 5
                  }))}
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                />
                <p className="text-xs text-zinc-500">Accounts each base gets daily</p>
              </div>
              
              <div className="space-y-2">
                <Label className="text-zinc-400">Max Members per Base</Label>
                <Input
                  type="number"
                  value={settings.max_members_per_base}
                  onChange={(e) => setSettings(prev => ({
                    ...prev,
                    max_members_per_base: parseInt(e.target.value) || 5
                  }))}
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                />
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-zinc-400">7 Days Price (USD)</Label>
                <Input
                  type="number"
                  value={settings.membership_prices?.["7_days"] || 25}
                  onChange={(e) => setSettings(prev => ({
                    ...prev,
                    membership_prices: {
                      ...prev.membership_prices,
                      "7_days": parseFloat(e.target.value) || 25
                    }
                  }))}
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                />
              </div>
              
              <div className="space-y-2">
                <Label className="text-zinc-400">30 Days Price (USD)</Label>
                <Input
                  type="number"
                  value={settings.membership_prices?.["30_days"] || 55}
                  onChange={(e) => setSettings(prev => ({
                    ...prev,
                    membership_prices: {
                      ...prev.membership_prices,
                      "30_days": parseFloat(e.target.value) || 55
                    }
                  }))}
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                />
              </div>
            </div>
            
            <Button
              onClick={handleSaveSettings}
              disabled={saving}
              className="w-full bg-indigo-600 hover:bg-indigo-700"
            >
              {saving ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : null}
              Save Settings
            </Button>
          </CardContent>
        </Card>

        {/* Bases Overview */}
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardHeader>
            <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-400" />
              Member Bases
            </CardTitle>
          </CardHeader>
          <CardContent>
            {bases.length === 0 ? (
              <div className="text-center py-4 text-zinc-500">
                No bases created yet. Bases are created when users buy membership.
              </div>
            ) : (
              <div className="space-y-3">
                {bases.map(base => (
                  <div key={base.base_id} className="flex items-center justify-between p-3 bg-zinc-800/50 rounded-lg">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-indigo-500/20 flex items-center justify-center text-indigo-400 font-bold">
                        #{base.base_id}
                      </div>
                      <div>
                        <p className="text-zinc-200 font-medium">Base {base.base_id}</p>
                        <p className="text-xs text-zinc-500">
                          {base.member_count}/{base.max_members || 5} members
                        </p>
                      </div>
                    </div>
                    <div className={`px-2 py-1 rounded text-xs ${
                      base.member_count >= (base.max_members || 5) ? 'bg-rose-500/20 text-rose-400' : 'bg-emerald-500/20 text-emerald-400'
                    }`}>
                      {base.member_count >= (base.max_members || 5) ? 'Full' : 'Open'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Instructions */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardContent className="p-6">
          <div className="flex items-start gap-4">
            <AlertCircle className="w-5 h-5 text-indigo-400 mt-0.5" />
            <div>
              <h3 className="font-medium text-zinc-100">☁️ How Cloud Upload Works</h3>
              <div className="text-sm text-zinc-400 mt-2 space-y-1">
                <p>1️⃣ Upload cookie files (.txt or .zip) to Cloud Stock</p>
                <p>2️⃣ Click "Distribute to Bases" to assign accounts to member bases</p>
                <p>3️⃣ Each base gets {settings.daily_accounts_limit} accounts daily</p>
                <p>4️⃣ All members in the same base receive the SAME accounts</p>
                <p>5️⃣ Members can collect once every 24 hours</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Cloud Stock Table */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardHeader>
          <CardTitle className="text-lg font-mono text-zinc-100">Cloud Stock ({cloudStock.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-8 text-zinc-500">Loading...</div>
          ) : cloudStock.length === 0 ? (
            <div className="text-center py-8 text-zinc-500">
              <Cloud className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No cloud stock yet. Upload some files!</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-zinc-800 hover:bg-transparent">
                    <TableHead className="text-zinc-500">Email</TableHead>
                    <TableHead className="text-zinc-500">Plan</TableHead>
                    <TableHead className="text-zinc-500">Credits</TableHead>
                    <TableHead className="text-zinc-500">Base</TableHead>
                    <TableHead className="text-zinc-500">Status</TableHead>
                    <TableHead className="text-zinc-500">Date</TableHead>
                    <TableHead className="text-zinc-500 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cloudStock.map((item) => (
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
                      <TableCell className="font-mono text-sm">
                        {item.base_id ? (
                          <span className="text-indigo-400">#{item.base_id}</span>
                        ) : (
                          <span className="text-zinc-500">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded text-xs ${
                          item.distributed ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-400"
                        }`}>
                          {item.distributed ? "Distributed" : "Pending"}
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
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Delete Dialog */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className="bg-zinc-900 border-zinc-800">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-zinc-100">Delete Cloud Stock Item</AlertDialogTitle>
            <AlertDialogDescription className="text-zinc-400">
              Are you sure? This will remove the account from cloud distribution.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-rose-600 hover:bg-rose-700">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

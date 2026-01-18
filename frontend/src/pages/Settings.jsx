import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Switch } from "../components/ui/switch";
import { 
  Settings as SettingsIcon, 
  RefreshCw,
  Plus,
  Trash2,
  Save,
  Lock,
  DollarSign,
  CreditCard,
  Store
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Settings() {
  const [settings, setSettings] = useState({
    exchange_rate: 120,
    reseller_price_per_account: 150,
    payment_methods: []
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const fetchSettings = async () => {
    try {
      const response = await axios.get(`${API}/admin/settings`);
      setSettings(response.data);
    } catch (error) {
      toast.error("Failed to fetch settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await axios.put(`${API}/admin/settings`, {
        exchange_rate: settings.exchange_rate,
        payment_methods: settings.payment_methods,
        reseller_price_per_account: settings.reseller_price_per_account
      });
      toast.success("Settings saved");
    } catch (error) {
      toast.error("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async () => {
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    
    setSaving(true);
    try {
      await axios.put(`${API}/admin/settings`, {
        admin_password: newPassword
      });
      toast.success("Password changed successfully");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      toast.error("Failed to change password");
    } finally {
      setSaving(false);
    }
  };

  const addPaymentMethod = () => {
    setSettings(prev => ({
      ...prev,
      payment_methods: [
        ...prev.payment_methods,
        { name: "", number: "", active: true }
      ]
    }));
  };

  const updatePaymentMethod = (index, field, value) => {
    setSettings(prev => ({
      ...prev,
      payment_methods: prev.payment_methods.map((pm, i) => 
        i === index ? { ...pm, [field]: value } : pm
      )
    }));
  };

  const removePaymentMethod = (index) => {
    setSettings(prev => ({
      ...prev,
      payment_methods: prev.payment_methods.filter((_, i) => i !== index)
    }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-zinc-500">
        Loading...
      </div>
    );
  }

  return (
    <div className="space-y-8" data-testid="settings-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-mono font-bold text-zinc-100 tracking-tight">Settings</h1>
          <p className="text-zinc-500 mt-1">Configure your store settings</p>
        </div>
        
        <Button
          onClick={handleSave}
          disabled={saving}
          className="bg-indigo-600 hover:bg-indigo-700"
          data-testid="save-settings-button"
        >
          {saving ? (
            <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Save className="w-4 h-4 mr-2" />
          )}
          Save Settings
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Exchange Rate */}
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardHeader>
            <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-indigo-400" />
              Currency Exchange
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-zinc-400">USD to BDT Exchange Rate</Label>
              <div className="flex items-center gap-2">
                <span className="text-zinc-500">1 USD =</span>
                <Input
                  type="number"
                  value={settings.exchange_rate}
                  onChange={(e) => setSettings(prev => ({
                    ...prev,
                    exchange_rate: parseFloat(e.target.value) || 0
                  }))}
                  className="w-32 bg-zinc-950 border-zinc-800 text-zinc-100"
                  data-testid="exchange-rate-input"
                />
                <span className="text-zinc-500">BDT</span>
              </div>
              <p className="text-xs text-zinc-500">
                This rate is used to convert prices for users who selected USD.
                Updating price in one currency will auto-sync to the other.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Reseller Settings */}
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardHeader>
            <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
              <Store className="w-5 h-5 text-emerald-400" />
              Reseller Pricing
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-zinc-400">Price per Account (BDT)</Label>
              <div className="flex items-center gap-2">
                <span className="text-zinc-500">৳</span>
                <Input
                  type="number"
                  value={settings.reseller_price_per_account || 150}
                  onChange={(e) => setSettings(prev => ({
                    ...prev,
                    reseller_price_per_account: parseFloat(e.target.value) || 0
                  }))}
                  className="w-32 bg-zinc-950 border-zinc-800 text-zinc-100"
                  data-testid="reseller-price-input"
                />
                <span className="text-zinc-500">per account</span>
              </div>
              <p className="text-xs text-zinc-500">
                This is the wholesale price for approved resellers.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Change Password */}
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardHeader>
            <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
              <Lock className="w-5 h-5 text-amber-400" />
              Admin Password
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-zinc-400">New Password</Label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                className="bg-zinc-950 border-zinc-800 text-zinc-100"
                data-testid="new-password-input"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-zinc-400">Confirm Password</Label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="bg-zinc-950 border-zinc-800 text-zinc-100"
                data-testid="confirm-password-input"
              />
            </div>
            <Button
              onClick={handlePasswordChange}
              disabled={!newPassword || !confirmPassword || saving}
              variant="outline"
              className="w-full border-zinc-700 text-zinc-300 hover:bg-zinc-800"
              data-testid="change-password-button"
            >
              Change Password
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Payment Methods */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-emerald-400" />
            Payment Methods
          </CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={addPaymentMethod}
            className="border-zinc-700 text-zinc-400 hover:text-zinc-100"
            data-testid="add-payment-method-button"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add Method
          </Button>
        </CardHeader>
        <CardContent>
          {settings.payment_methods.length === 0 ? (
            <div className="text-center py-8 text-zinc-500">
              No payment methods configured. Add one to get started.
            </div>
          ) : (
            <div className="space-y-4">
              {settings.payment_methods.map((method, index) => (
                <div 
                  key={index} 
                  className="flex flex-col md:flex-row items-start md:items-center gap-4 p-4 bg-zinc-800/50 rounded-lg"
                >
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                    <div className="space-y-1">
                      <Label className="text-zinc-500 text-xs">Name</Label>
                      <Input
                        value={method.name}
                        onChange={(e) => updatePaymentMethod(index, "name", e.target.value)}
                        placeholder="BKash, Nagad, LTC..."
                        className="bg-zinc-950 border-zinc-800 text-zinc-100"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-zinc-500 text-xs">Number/Address</Label>
                      <Input
                        value={method.number || method.address || method.id || ""}
                        onChange={(e) => updatePaymentMethod(index, "number", e.target.value)}
                        placeholder="01XXXXXXXXX or wallet address"
                        className="bg-zinc-950 border-zinc-800 text-zinc-100"
                      />
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={method.active}
                          onCheckedChange={(checked) => updatePaymentMethod(index, "active", checked)}
                        />
                        <span className="text-zinc-400 text-sm">Active</span>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removePaymentMethod(index)}
                        className="text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

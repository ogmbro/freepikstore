import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Switch } from "../components/ui/switch";
import { Textarea } from "../components/ui/textarea";
import { 
  RefreshCw,
  Plus,
  Trash2,
  Save,
  Lock,
  DollarSign,
  CreditCard,
  Store,
  MessageSquare,
  Send,
  FileText,
  Bot,
  Eye,
  EyeOff,
  AlertTriangle,
  Download,
  Gift,
  Users,
  Upload,
  Image,
  Key
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Settings() {
  const [settings, setSettings] = useState({
    exchange_rate: 120,
    reseller_price_per_account: 150,
    download_cookies_price: 599,
    reseller_discount_percent: 10,
    deposit_agent_username: "OGM010",
    bot_token: "",
    cryptopay_token: "",
    payment_methods: [],
    support_channels: {
      telegram: { enabled: true, username: "@OGM010" },
      whatsapp: { enabled: true, number: "+880XXXXXXXXXX" },
      facebook: { enabled: false, link: "https://facebook.com/" }
    },
    welcome_message: "",
    terms_reseller: "",
    terms_ai_credit: "",
    terms_download: "",
    // Freepik Settings
    freepik_api_key: "",
    freepik_download_price: 5,
    freepik_free_enabled: true,
    freepik_free_daily_limit: 1,
    shop_name: "Ai Bazaar",
    shop_logo: "",
    // Social Group Links
    social_groups: {
      facebook_group: "",
      telegram_group: ""
    },
    // Custom domain for payment callbacks
    custom_domain: "",
    // Web Payment Methods (separate from bot)
    web_payment_methods: {
      bkash: { enabled: true, number: "", instructions: "" },
      nagad: { enabled: true, number: "", instructions: "" },
      additional: [] // { name, type, number/address, instructions, enabled }
    }
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [activeTab, setActiveTab] = useState("general");
  const [showBotToken, setShowBotToken] = useState(false);
  const [showCryptoToken, setShowCryptoToken] = useState(false);
  const [restartingBot, setRestartingBot] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file');
      return;
    }
    
    // Validate file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image size must be less than 2MB');
      return;
    }
    
    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', 'shop_logo');
      
      const response = await axios.post(`${API}/admin/upload-logo`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      
      if (response.data.url) {
        setSettings(prev => ({ ...prev, shop_logo: response.data.url }));
        toast.success('Logo uploaded successfully!');
      }
    } catch (error) {
      toast.error('Failed to upload logo');
    } finally {
      setUploadingLogo(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const response = await axios.get(`${API}/admin/settings`);
      setSettings(prev => ({
        ...prev,
        ...response.data,
        support_channels: response.data.support_channels || prev.support_channels,
        social_groups: response.data.social_groups || prev.social_groups
      }));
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
        reseller_price_per_account: settings.reseller_price_per_account,
        download_cookies_price: settings.download_cookies_price,
        reseller_discount_percent: settings.reseller_discount_percent,
        deposit_agent_username: settings.deposit_agent_username,
        support_channels: settings.support_channels,
        welcome_message: settings.welcome_message,
        terms_reseller: settings.terms_reseller,
        terms_ai_credit: settings.terms_ai_credit,
        terms_download: settings.terms_download,
        bot_token: settings.bot_token,
        cryptopay_token: settings.cryptopay_token,
        // Freepik Settings
        freepik_api_key: settings.freepik_api_key,
        freepik_download_price: settings.freepik_download_price,
        freepik_free_enabled: settings.freepik_free_enabled,
        freepik_free_daily_limit: settings.freepik_free_daily_limit,
        shop_name: settings.shop_name,
        shop_logo: settings.shop_logo,
        // Social Group Links
        social_groups: settings.social_groups,
        // Custom domain
        custom_domain: settings.custom_domain,
        // Web Payment Methods
        web_payment_methods: settings.web_payment_methods
      });
      
      // Also update public support settings for floating buttons
      await axios.put(`${API}/admin/settings/support`, {
        whatsapp_number: settings.support_channels?.whatsapp?.enabled ? settings.support_channels?.whatsapp?.number : '',
        facebook_link: settings.support_channels?.facebook?.enabled ? settings.support_channels?.facebook?.link : '',
        telegram_link: settings.support_channels?.telegram?.enabled ? `https://t.me/${settings.support_channels?.telegram?.username?.replace('@', '')}` : ''
      });
      
      toast.success("Settings saved! Bot will restart with new configuration.");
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

  // Web Payment Methods helpers
  const updateWebPaymentMethod = (method, field, value) => {
    setSettings(prev => ({
      ...prev,
      web_payment_methods: {
        ...prev.web_payment_methods,
        [method]: {
          ...prev.web_payment_methods[method],
          [field]: value
        }
      }
    }));
  };

  const addAdditionalWebPayment = () => {
    setSettings(prev => ({
      ...prev,
      web_payment_methods: {
        ...prev.web_payment_methods,
        additional: [
          ...(prev.web_payment_methods?.additional || []),
          { name: "", type: "crypto", number: "", instructions: "", enabled: true }
        ]
      }
    }));
  };

  const updateAdditionalWebPayment = (index, field, value) => {
    setSettings(prev => ({
      ...prev,
      web_payment_methods: {
        ...prev.web_payment_methods,
        additional: prev.web_payment_methods.additional.map((pm, i) => 
          i === index ? { ...pm, [field]: value } : pm
        )
      }
    }));
  };

  const removeAdditionalWebPayment = (index) => {
    setSettings(prev => ({
      ...prev,
      web_payment_methods: {
        ...prev.web_payment_methods,
        additional: prev.web_payment_methods.additional.filter((_, i) => i !== index)
      }
    }));
  };

  const updateSupportChannel = (channel, field, value) => {
    setSettings(prev => ({
      ...prev,
      support_channels: {
        ...prev.support_channels,
        [channel]: {
          ...prev.support_channels[channel],
          [field]: value
        }
      }
    }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-zinc-500">
        Loading...
      </div>
    );
  }

  const tabs = [
    { id: "general", label: "General", icon: DollarSign },
    { id: "freepik", label: "Freepik", icon: Download },
    { id: "bot", label: "Bot Config", icon: Bot },
    { id: "support", label: "Support", icon: MessageSquare },
    { id: "messages", label: "Messages", icon: FileText },
    { id: "payment", label: "Payment", icon: CreditCard },
  ];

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
          Save All Settings
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-zinc-800 pb-2 overflow-x-auto">
        {tabs.map(tab => {
          const Icon = tab.icon;
          return (
            <Button
              key={tab.id}
              variant={activeTab === tab.id ? "default" : "ghost"}
              onClick={() => setActiveTab(tab.id)}
              className={activeTab === tab.id ? "bg-indigo-600" : "text-zinc-400"}
            >
              <Icon className="w-4 h-4 mr-2" />
              {tab.label}
            </Button>
          );
        })}
      </div>

      {/* General Tab */}
      {activeTab === "general" && (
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
              </div>
            </CardContent>
          </Card>

          {/* Reseller Settings */}
          <Card className="bg-zinc-900/50 border-zinc-800">
            <CardHeader>
              <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
                <Store className="w-5 h-5 text-emerald-400" />
                Reseller Settings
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
              </div>
              <div className="space-y-2">
                <Label className="text-zinc-400">Reseller Discount (%)</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={settings.reseller_discount_percent || 10}
                    onChange={(e) => setSettings(prev => ({
                      ...prev,
                      reseller_discount_percent: parseFloat(e.target.value) || 0
                    }))}
                    className="w-32 bg-zinc-950 border-zinc-800 text-zinc-100"
                    data-testid="reseller-discount-input"
                  />
                  <span className="text-zinc-500">% OFF on Buy AI Credit & Download Cookies</span>
                </div>
                <p className="text-xs text-zinc-500">
                  Discount applied when user has Reseller status enabled
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Download Cookies Pricing */}
          <Card className="bg-zinc-900/50 border-zinc-800">
            <CardHeader>
              <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
                <FileText className="w-5 h-5 text-cyan-400" />
                Download Cookies
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-zinc-400">Price per Cookie (BDT)</Label>
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500">৳</span>
                  <Input
                    type="number"
                    value={settings.download_cookies_price || 599}
                    onChange={(e) => setSettings(prev => ({
                      ...prev,
                      download_cookies_price: parseFloat(e.target.value) || 0
                    }))}
                    className="w-32 bg-zinc-950 border-zinc-800 text-zinc-100"
                    data-testid="download-price-input"
                  />
                  <span className="text-zinc-500">per cookie</span>
                </div>
                <p className="text-xs text-zinc-500">
                  For cookies with credits &lt; 15k (100 download limit, 30 days warranty)
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Deposit Agent */}
          <Card className="bg-zinc-900/50 border-zinc-800">
            <CardHeader>
              <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
                <Send className="w-5 h-5 text-blue-400" />
                Deposit Agent
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-zinc-400">Agent Telegram Username</Label>
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500">@</span>
                  <Input
                    type="text"
                    value={settings.deposit_agent_username || "OGM010"}
                    onChange={(e) => setSettings(prev => ({
                      ...prev,
                      deposit_agent_username: e.target.value.replace("@", "")
                    }))}
                    placeholder="OGM010"
                    className="bg-zinc-950 border-zinc-800 text-zinc-100"
                    data-testid="deposit-agent-input"
                  />
                </div>
                <p className="text-xs text-zinc-500">
                  Users can contact this agent for deposit assistance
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
                />
              </div>
              <Button
                onClick={handlePasswordChange}
                disabled={!newPassword || !confirmPassword || saving}
                variant="outline"
                className="w-full border-zinc-700 text-zinc-300 hover:bg-zinc-800"
              >
                Change Password
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Freepik Settings Tab */}
      {activeTab === "freepik" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* API Key Settings */}
          <Card className="bg-zinc-900/50 border-zinc-800 lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
                <Key className="w-5 h-5 text-amber-400" />
                Freepik API Configuration
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-zinc-400">Freepik API Key</Label>
                <Input
                  type="password"
                  value={settings.freepik_api_key || ''}
                  onChange={(e) => setSettings(prev => ({
                    ...prev,
                    freepik_api_key: e.target.value
                  }))}
                  placeholder="Enter your Freepik API key"
                  className="bg-zinc-950 border-zinc-800 text-zinc-100 font-mono"
                  data-testid="freepik-api-key-input"
                />
                <p className="text-xs text-zinc-500">
                  Get your API key from <a href="https://www.freepik.com/api" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">freepik.com/api</a>
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Free Download Settings */}
          <Card className="bg-zinc-900/50 border-zinc-800">
            <CardHeader>
              <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
                <Gift className="w-5 h-5 text-emerald-400" />
                Free Download Settings
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between p-3 bg-zinc-800/50 rounded-lg">
                <div>
                  <Label className="text-zinc-200">Enable Free Downloads</Label>
                  <p className="text-xs text-zinc-500">Allow users to download for free</p>
                </div>
                <Switch
                  checked={settings.freepik_free_enabled}
                  onCheckedChange={(checked) => setSettings(prev => ({
                    ...prev,
                    freepik_free_enabled: checked
                  }))}
                  data-testid="freepik-free-toggle"
                />
              </div>
              
              {settings.freepik_free_enabled && (
                <div className="space-y-2">
                  <Label className="text-zinc-400">Free Downloads Per Day</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min="1"
                      max="100"
                      value={settings.freepik_free_daily_limit || 1}
                      onChange={(e) => setSettings(prev => ({
                        ...prev,
                        freepik_free_daily_limit: parseInt(e.target.value) || 1
                      }))}
                      className="w-32 bg-zinc-950 border-zinc-800 text-zinc-100"
                      data-testid="freepik-free-limit-input"
                    />
                    <span className="text-zinc-500">per user per day</span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Pricing Settings */}
          <Card className="bg-zinc-900/50 border-zinc-800">
            <CardHeader>
              <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-blue-400" />
                Download Pricing
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-zinc-400">Price Per Download (BDT)</Label>
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500">৳</span>
                  <Input
                    type="number"
                    min="0"
                    step="0.5"
                    value={settings.freepik_download_price || 5}
                    onChange={(e) => setSettings(prev => ({
                      ...prev,
                      freepik_download_price: parseFloat(e.target.value) || 0
                    }))}
                    className="w-32 bg-zinc-950 border-zinc-800 text-zinc-100"
                    data-testid="freepik-price-input"
                  />
                  <span className="text-zinc-500">per file</span>
                </div>
                <p className="text-xs text-zinc-500">
                  Price charged after free download limit is reached
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Shop Branding */}
          <Card className="bg-zinc-900/50 border-zinc-800 lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
                <Store className="w-5 h-5 text-purple-400" />
                Shop Branding
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-zinc-400">Shop Name</Label>
                  <Input
                    type="text"
                    value={settings.shop_name || ''}
                    onChange={(e) => setSettings(prev => ({
                      ...prev,
                      shop_name: e.target.value
                    }))}
                    placeholder="Ai Bazaar"
                    className="bg-zinc-950 border-zinc-800 text-zinc-100"
                    data-testid="shop-name-input"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-zinc-400">Shop Logo</Label>
                  <div className="flex gap-2">
                    <label className="flex-1">
                      <div className={`flex items-center justify-center gap-2 px-4 py-2.5 bg-zinc-950 border border-zinc-800 rounded-md cursor-pointer hover:bg-zinc-800 transition-colors ${uploadingLogo ? 'opacity-50 pointer-events-none' : ''}`}>
                        {uploadingLogo ? (
                          <RefreshCw className="w-4 h-4 text-zinc-400 animate-spin" />
                        ) : (
                          <Upload className="w-4 h-4 text-zinc-400" />
                        )}
                        <span className="text-sm text-zinc-400">
                          {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
                        </span>
                      </div>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="hidden"
                        disabled={uploadingLogo}
                        data-testid="shop-logo-upload"
                      />
                    </label>
                  </div>
                  <p className="text-xs text-zinc-500">PNG, JPG up to 2MB</p>
                </div>
              </div>
              {settings.shop_logo && (
                <div className="flex items-center gap-3 p-3 bg-zinc-800/50 rounded-lg">
                  <img 
                    src={settings.shop_logo} 
                    alt="Shop Logo Preview" 
                    className="w-12 h-12 rounded-lg object-cover"
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                  <div className="flex-1">
                    <span className="text-sm text-zinc-400">Logo Preview</span>
                    <p className="text-xs text-zinc-500 truncate max-w-xs">{settings.shop_logo}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSettings(prev => ({ ...prev, shop_logo: '' }))}
                    className="text-red-400 hover:text-red-300 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Custom Domain for Payments */}
          <Card className="bg-zinc-900/50 border-zinc-800 lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
                <Store className="w-5 h-5 text-green-400" />
                Custom Domain (Payment Callbacks)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg">
                <p className="text-blue-200 text-sm">
                  Set your custom domain for payment callback URLs (ZiniPay, bKash, etc.). 
                  This ensures payments redirect back to your domain instead of the preview URL.
                </p>
              </div>
              <div className="space-y-2">
                <Label className="text-zinc-400">Custom Domain</Label>
                <Input
                  type="text"
                  value={settings.custom_domain || ''}
                  onChange={(e) => setSettings(prev => ({
                    ...prev,
                    custom_domain: e.target.value
                  }))}
                  placeholder="https://aibazaar.store"
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  data-testid="custom-domain-input"
                />
                <p className="text-xs text-zinc-500">
                  Enter your full domain with https:// (e.g., https://aibazaar.store)
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Bot Config Tab */}
      {activeTab === "bot" && (
        <div className="space-y-6">
          {/* Bot Token */}
          <Card className="bg-zinc-900/50 border-zinc-800">
            <CardHeader>
              <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
                <Bot className="w-5 h-5 text-blue-400" />
                Telegram Bot Token
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg flex items-start gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-400 mt-0.5 flex-shrink-0" />
                <p className="text-amber-200 text-sm">
                  Changing the bot token will restart the bot. Make sure you have the correct token from @BotFather.
                </p>
              </div>
              <div className="space-y-2">
                <Label className="text-zinc-400">Bot Token</Label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Input
                      type={showBotToken ? "text" : "password"}
                      value={settings.bot_token || ""}
                      onChange={(e) => setSettings(prev => ({
                        ...prev,
                        bot_token: e.target.value
                      }))}
                      placeholder="123456789:ABCdefGHIjklMNOpqrsTUVwxyz"
                      className="bg-zinc-950 border-zinc-800 text-zinc-100 pr-10 font-mono"
                      data-testid="bot-token-input"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 p-0"
                      onClick={() => setShowBotToken(!showBotToken)}
                    >
                      {showBotToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-zinc-500">
                  Get your bot token from <a href="https://t.me/BotFather" target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">@BotFather</a> on Telegram
                </p>
              </div>
              
              {/* Restart Bot Button */}
              <div className="pt-4 border-t border-zinc-800">
                <Button
                  onClick={async () => {
                    setRestartingBot(true);
                    try {
                      await axios.post(`${API}/bot/restart`);
                      toast.success("Bot is restarting... Please wait 10 seconds.");
                      setTimeout(() => {
                        setRestartingBot(false);
                        toast.success("Bot should be running now!");
                      }, 10000);
                    } catch (error) {
                      toast.error("Failed to restart bot");
                      setRestartingBot(false);
                    }
                  }}
                  disabled={restartingBot}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                  data-testid="restart-bot-btn"
                >
                  {restartingBot ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                      Restarting Bot...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2" />
                      Restart Bot (Apply Token Changes)
                    </>
                  )}
                </Button>
                <p className="text-xs text-zinc-500 mt-2 text-center">
                  Click this after saving new token to apply changes
                </p>
              </div>
            </CardContent>
          </Card>

          {/* CryptoPay Token */}
          <Card className="bg-zinc-900/50 border-zinc-800">
            <CardHeader>
              <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-400" />
                CryptoPay API Token
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-zinc-400">CryptoPay Token</Label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Input
                      type={showCryptoToken ? "text" : "password"}
                      value={settings.cryptopay_token || ""}
                      onChange={(e) => setSettings(prev => ({
                        ...prev,
                        cryptopay_token: e.target.value
                      }))}
                      placeholder="123456:ABCdefGHIjklMNOpqrsTUVwxyz"
                      className="bg-zinc-950 border-zinc-800 text-zinc-100 pr-10 font-mono"
                      data-testid="cryptopay-token-input"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 p-0"
                      onClick={() => setShowCryptoToken(!showCryptoToken)}
                    >
                      {showCryptoToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-zinc-500">
                  Get your CryptoPay token from <a href="https://t.me/CryptoBot" target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">@CryptoBot</a> → Crypto Pay API
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Support Tab */}
      {activeTab === "support" && (
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardHeader>
            <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-cyan-400" />
              Support Channels
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <p className="text-zinc-500 text-sm">
              Configure which support channels are available for users. Disabled channels will show a message directing users to enabled channels.
            </p>

            {/* Telegram */}
            <div className="p-4 bg-zinc-800/50 rounded-lg space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Send className="w-5 h-5 text-blue-400" />
                  <span className="font-medium text-zinc-100">Telegram</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500 text-sm">
                    {settings.support_channels?.telegram?.enabled ? "Enabled" : "Disabled"}
                  </span>
                  <Switch
                    checked={settings.support_channels?.telegram?.enabled || false}
                    onCheckedChange={(checked) => updateSupportChannel("telegram", "enabled", checked)}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-zinc-500 text-xs">Telegram Username</Label>
                <Input
                  value={settings.support_channels?.telegram?.username || ""}
                  onChange={(e) => updateSupportChannel("telegram", "username", e.target.value)}
                  placeholder="@username"
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  data-testid="telegram-username-input"
                />
              </div>
            </div>

            {/* WhatsApp */}
            <div className="p-4 bg-zinc-800/50 rounded-lg space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <MessageSquare className="w-5 h-5 text-green-400" />
                  <span className="font-medium text-zinc-100">WhatsApp</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500 text-sm">
                    {settings.support_channels?.whatsapp?.enabled ? "Enabled" : "Disabled"}
                  </span>
                  <Switch
                    checked={settings.support_channels?.whatsapp?.enabled || false}
                    onCheckedChange={(checked) => updateSupportChannel("whatsapp", "enabled", checked)}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-zinc-500 text-xs">WhatsApp Number (with country code)</Label>
                <Input
                  value={settings.support_channels?.whatsapp?.number || ""}
                  onChange={(e) => updateSupportChannel("whatsapp", "number", e.target.value)}
                  placeholder="+880XXXXXXXXXX"
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  data-testid="whatsapp-number-input"
                />
              </div>
            </div>

            {/* Facebook */}
            <div className="p-4 bg-zinc-800/50 rounded-lg space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-blue-500" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                  </svg>
                  <span className="font-medium text-zinc-100">Facebook</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500 text-sm">
                    {settings.support_channels?.facebook?.enabled ? "Enabled" : "Disabled"}
                  </span>
                  <Switch
                    checked={settings.support_channels?.facebook?.enabled || false}
                    onCheckedChange={(checked) => updateSupportChannel("facebook", "enabled", checked)}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-zinc-500 text-xs">Facebook Page/Profile Link</Label>
                <Input
                  value={settings.support_channels?.facebook?.link || ""}
                  onChange={(e) => updateSupportChannel("facebook", "link", e.target.value)}
                  placeholder="https://facebook.com/yourpage"
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  data-testid="facebook-link-input"
                />
              </div>
            </div>

            {/* Social Community Groups Section */}
            <div className="mt-8 pt-6 border-t border-zinc-700">
              <h3 className="text-lg font-mono text-zinc-100 flex items-center gap-2 mb-4">
                <Users className="w-5 h-5 text-violet-400" />
                Community Groups (Homepage)
              </h3>
              <p className="text-zinc-500 text-sm mb-4">
                Add your Facebook and Telegram group links. These will appear as "Join Our Community" buttons at the bottom of the homepage.
              </p>

              {/* Facebook Group */}
              <div className="p-4 bg-zinc-800/50 rounded-lg space-y-4 mb-4">
                <div className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-blue-500" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                  </svg>
                  <span className="font-medium text-zinc-100">Facebook Group</span>
                </div>
                <div className="space-y-2">
                  <Label className="text-zinc-500 text-xs">Facebook Group Link</Label>
                  <Input
                    value={settings.social_groups?.facebook_group || ""}
                    onChange={(e) => setSettings(prev => ({
                      ...prev,
                      social_groups: {
                        ...prev.social_groups,
                        facebook_group: e.target.value
                      }
                    }))}
                    placeholder="https://facebook.com/groups/yourgroup"
                    className="bg-zinc-950 border-zinc-800 text-zinc-100"
                    data-testid="facebook-group-input"
                  />
                </div>
              </div>

              {/* Telegram Group */}
              <div className="p-4 bg-zinc-800/50 rounded-lg space-y-4">
                <div className="flex items-center gap-3">
                  <Send className="w-5 h-5 text-blue-400" />
                  <span className="font-medium text-zinc-100">Telegram Group</span>
                </div>
                <div className="space-y-2">
                  <Label className="text-zinc-500 text-xs">Telegram Group Link</Label>
                  <Input
                    value={settings.social_groups?.telegram_group || ""}
                    onChange={(e) => setSettings(prev => ({
                      ...prev,
                      social_groups: {
                        ...prev.social_groups,
                        telegram_group: e.target.value
                      }
                    }))}
                    placeholder="https://t.me/yourgroup"
                    className="bg-zinc-950 border-zinc-800 text-zinc-100"
                    data-testid="telegram-group-input"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Messages Tab */}
      {activeTab === "messages" && (
        <div className="space-y-6">
          {/* Welcome Message */}
          <Card className="bg-zinc-900/50 border-zinc-800">
            <CardHeader>
              <CardTitle className="text-lg font-mono text-zinc-100">Welcome Message</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                value={settings.welcome_message || ""}
                onChange={(e) => setSettings(prev => ({ ...prev, welcome_message: e.target.value }))}
                placeholder="Welcome message shown to new users..."
                className="bg-zinc-950 border-zinc-800 text-zinc-100 min-h-[200px] font-mono text-sm"
                data-testid="welcome-message-input"
              />
              <p className="text-zinc-500 text-xs mt-2">Use *text* for bold, _text_ for italic. Use {"{name}"} to insert user's name.</p>
            </CardContent>
          </Card>

          {/* Terms */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="bg-zinc-900/50 border-zinc-800">
              <CardHeader>
                <CardTitle className="text-sm font-mono text-zinc-100">Reseller Terms</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  value={settings.terms_reseller || ""}
                  onChange={(e) => setSettings(prev => ({ ...prev, terms_reseller: e.target.value }))}
                  placeholder="Terms for reseller purchases..."
                  className="bg-zinc-950 border-zinc-800 text-zinc-100 min-h-[150px] font-mono text-xs"
                />
              </CardContent>
            </Card>

            <Card className="bg-zinc-900/50 border-zinc-800">
              <CardHeader>
                <CardTitle className="text-sm font-mono text-zinc-100">AI Credit Terms</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  value={settings.terms_ai_credit || ""}
                  onChange={(e) => setSettings(prev => ({ ...prev, terms_ai_credit: e.target.value }))}
                  placeholder="Terms for AI credit purchases..."
                  className="bg-zinc-950 border-zinc-800 text-zinc-100 min-h-[150px] font-mono text-xs"
                />
              </CardContent>
            </Card>

            <Card className="bg-zinc-900/50 border-zinc-800">
              <CardHeader>
                <CardTitle className="text-sm font-mono text-zinc-100">Download Terms</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  value={settings.terms_download || ""}
                  onChange={(e) => setSettings(prev => ({ ...prev, terms_download: e.target.value }))}
                  placeholder="Terms for cookie downloads..."
                  className="bg-zinc-950 border-zinc-800 text-zinc-100 min-h-[150px] font-mono text-xs"
                />
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Payment Tab */}
      {activeTab === "payment" && (
        <div className="space-y-6">
          {/* Web Payment Methods Section */}
          <Card className="bg-zinc-900/50 border-zinc-800">
            <CardHeader>
              <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
                <Store className="w-5 h-5 text-pink-400" />
                Website Payment Methods
              </CardTitle>
              <p className="text-zinc-500 text-sm">Configure payment methods for the website deposit page</p>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* bKash Setup */}
              <div className="p-4 bg-zinc-800/50 rounded-lg border border-zinc-700">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-pink-500/20 rounded-full flex items-center justify-center">
                      <span className="text-xl">📱</span>
                    </div>
                    <div>
                      <h4 className="text-zinc-100 font-medium">bKash</h4>
                      <p className="text-zinc-500 text-xs">Mobile Banking</p>
                    </div>
                  </div>
                  <Switch
                    checked={settings.web_payment_methods?.bkash?.enabled ?? true}
                    onCheckedChange={(checked) => updateWebPaymentMethod("bkash", "enabled", checked)}
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <Label className="text-zinc-500 text-xs">bKash Number</Label>
                    <Input
                      value={settings.web_payment_methods?.bkash?.number || ""}
                      onChange={(e) => updateWebPaymentMethod("bkash", "number", e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="bg-zinc-950 border-zinc-800 text-zinc-100 mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-zinc-500 text-xs">Custom Instructions (optional, Bengali)</Label>
                    <Textarea
                      value={settings.web_payment_methods?.bkash?.instructions || ""}
                      onChange={(e) => updateWebPaymentMethod("bkash", "instructions", e.target.value)}
                      placeholder="Custom instructions in Bengali (leave empty for default)"
                      className="bg-zinc-950 border-zinc-800 text-zinc-100 mt-1 min-h-[80px] text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Nagad Setup */}
              <div className="p-4 bg-zinc-800/50 rounded-lg border border-zinc-700">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-orange-500/20 rounded-full flex items-center justify-center">
                      <span className="text-xl">💳</span>
                    </div>
                    <div>
                      <h4 className="text-zinc-100 font-medium">Nagad</h4>
                      <p className="text-zinc-500 text-xs">Mobile Banking</p>
                    </div>
                  </div>
                  <Switch
                    checked={settings.web_payment_methods?.nagad?.enabled ?? true}
                    onCheckedChange={(checked) => updateWebPaymentMethod("nagad", "enabled", checked)}
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <Label className="text-zinc-500 text-xs">Nagad Number</Label>
                    <Input
                      value={settings.web_payment_methods?.nagad?.number || ""}
                      onChange={(e) => updateWebPaymentMethod("nagad", "number", e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="bg-zinc-950 border-zinc-800 text-zinc-100 mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-zinc-500 text-xs">Custom Instructions (optional, Bengali)</Label>
                    <Textarea
                      value={settings.web_payment_methods?.nagad?.instructions || ""}
                      onChange={(e) => updateWebPaymentMethod("nagad", "instructions", e.target.value)}
                      placeholder="Custom instructions in Bengali (leave empty for default)"
                      className="bg-zinc-950 border-zinc-800 text-zinc-100 mt-1 min-h-[80px] text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Additional Payment Methods */}
              <div className="border-t border-zinc-700 pt-4">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h4 className="text-zinc-100 font-medium">Additional Payment Methods</h4>
                    <p className="text-zinc-500 text-xs">Add crypto or other payment options</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={addAdditionalWebPayment}
                    className="border-zinc-700 text-zinc-400 hover:text-zinc-100"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Add Method
                  </Button>
                </div>

                {(settings.web_payment_methods?.additional || []).length === 0 ? (
                  <div className="text-center py-4 text-zinc-500 text-sm">
                    No additional payment methods. Click "Add Method" to add one.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {(settings.web_payment_methods?.additional || []).map((method, index) => (
                      <div key={index} className="p-4 bg-zinc-800/30 rounded-lg border border-zinc-700/50">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xl">🪙</span>
                            <span className="text-zinc-400 text-sm">Additional Method #{index + 1}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={method.enabled}
                              onCheckedChange={(checked) => updateAdditionalWebPayment(index, "enabled", checked)}
                            />
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removeAdditionalWebPayment(index)}
                              className="text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <Label className="text-zinc-500 text-xs">Name</Label>
                            <Input
                              value={method.name}
                              onChange={(e) => updateAdditionalWebPayment(index, "name", e.target.value)}
                              placeholder="LTC, USDT, Bank Transfer..."
                              className="bg-zinc-950 border-zinc-800 text-zinc-100 mt-1"
                            />
                          </div>
                          <div>
                            <Label className="text-zinc-500 text-xs">Type</Label>
                            <select
                              value={method.type}
                              onChange={(e) => updateAdditionalWebPayment(index, "type", e.target.value)}
                              className="w-full mt-1 px-3 py-2 bg-zinc-950 border border-zinc-800 text-zinc-100 rounded-md"
                            >
                              <option value="crypto">Cryptocurrency</option>
                              <option value="bank">Bank Transfer</option>
                              <option value="mobile">Mobile Banking</option>
                              <option value="other">Other</option>
                            </select>
                          </div>
                          <div className="md:col-span-2">
                            <Label className="text-zinc-500 text-xs">Number / Address / ID</Label>
                            <Input
                              value={method.number}
                              onChange={(e) => updateAdditionalWebPayment(index, "number", e.target.value)}
                              placeholder="Wallet address, account number, or ID"
                              className="bg-zinc-950 border-zinc-800 text-zinc-100 mt-1"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <Label className="text-zinc-500 text-xs">Instructions</Label>
                            <Textarea
                              value={method.instructions}
                              onChange={(e) => updateAdditionalWebPayment(index, "instructions", e.target.value)}
                              placeholder="Payment instructions for users..."
                              className="bg-zinc-950 border-zinc-800 text-zinc-100 mt-1 min-h-[60px] text-sm"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Bot Payment Methods (existing) */}
          <Card className="bg-zinc-900/50 border-zinc-800">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg font-mono text-zinc-100 flex items-center gap-2">
                  <Bot className="w-5 h-5 text-emerald-400" />
                  Bot Payment Methods
                </CardTitle>
                <p className="text-zinc-500 text-sm mt-1">These are used by the Telegram bot only</p>
              </div>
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
      )}
    </div>
  );
}

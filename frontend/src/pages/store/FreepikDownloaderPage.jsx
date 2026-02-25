import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Download, Image, FileText, Layers, Star, Loader2, CheckCircle, AlertCircle, Sparkles, Store, LogIn, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'sonner';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const FreepikDownloaderPage = () => {
  const navigate = useNavigate();
  const { user, isLoggedIn, updateBalance } = useAuth();
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [assetInfo, setAssetInfo] = useState(null);
  const [selectedFormat, setSelectedFormat] = useState('');
  const [shopInfo, setShopInfo] = useState({ name: 'Premium Store', logo: '', tagline: 'Premium Digital Assets' });
  const [downloadPrice, setDownloadPrice] = useState(5.0);

  // Fetch shop info and download price on mount
  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch shop info
        const shopResponse = await fetch(`${API_URL}/api/shop/info`);
        const shopData = await shopResponse.json();
        if (shopData.name) setShopInfo(shopData);
        
        // Fetch download price
        const priceResponse = await fetch(`${API_URL}/api/freepik/price`);
        const priceData = await priceResponse.json();
        if (priceData.price) setDownloadPrice(priceData.price);
      } catch (err) {
        console.log('Using default values');
      }
    };
    fetchData();
  }, []);

  const extractResourceId = (url) => {
    const match = url.match(/_(\d+)\.htm/);
    return match ? match[1] : null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!url.includes('freepik.com')) {
      setError('Please enter a valid Freepik asset URL');
      return;
    }

    const resourceId = extractResourceId(url);
    if (!resourceId) {
      setError('Could not extract asset ID from URL');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');
    setAssetInfo(null);
    setSelectedFormat('');

    try {
      const response = await fetch(`${API_URL}/api/freepik/info/${resourceId}`);
      const data = await response.json();

      if (data.error) {
        setError(data.error);
      } else {
        setAssetInfo(data);
        if (data.formats && data.formats.length > 0) {
          setSelectedFormat(data.formats[0]);
        }
      }
    } catch (err) {
      setError('Failed to fetch asset information');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    // Check authentication
    if (!isLoggedIn || !user) {
      toast.error('Please login to download');
      navigate('/store/login');
      return;
    }

    // Check balance
    const userBalance = user.balance || 0;
    if (userBalance < downloadPrice) {
      toast.error(`Insufficient balance. You need ${downloadPrice} BDT but have ${userBalance.toFixed(2)} BDT`);
      setError(`Insufficient balance. You need ${downloadPrice} BDT. Please deposit funds first.`);
      return;
    }

    if (!assetInfo || !selectedFormat) return;

    setDownloading(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(`${API_URL}/api/freepik/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resourceId: assetInfo.resourceId,
          url: url,
          format: selectedFormat,
          user_id: user.telegram_id || user.id
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Download failed');
      }

      const blob = await response.blob();
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `freepik_${assetInfo.resourceId}.${selectedFormat.toLowerCase()}`;
      
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^";\n]+)"?/);
        if (match) filename = match[1];
      }

      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(downloadUrl);

      // Update user balance in context
      const newBalance = userBalance - downloadPrice;
      updateBalance(newBalance);
      
      setSuccess(`Downloaded: ${filename} (${downloadPrice} BDT deducted)`);
      toast.success(`Download complete! ${downloadPrice} BDT deducted from balance.`);
    } catch (err) {
      setError(err.message || 'Download failed');
      toast.error(err.message || 'Download failed');
    } finally {
      setDownloading(false);
    }
  };

  // Calculate if user can afford download
  const userBalance = user?.balance || 0;
  const canAfford = isLoggedIn && userBalance >= downloadPrice;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-emerald-50/30">
      {/* Header with Shop Logo & Name */}
      <motion.header 
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="sticky top-0 z-50 bg-white/80 backdrop-blur-xl border-b border-slate-200/50 shadow-sm"
      >
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/store" className="flex items-center gap-3 group">
            {shopInfo.logo ? (
              <motion.img 
                src={shopInfo.logo}
                alt={shopInfo.name}
                whileHover={{ scale: 1.05 }}
                className="w-10 h-10 rounded-xl object-cover shadow-lg"
              />
            ) : (
              <motion.div 
                whileHover={{ scale: 1.05, rotate: 5 }}
                className="w-10 h-10 bg-gradient-to-br from-emerald-400 to-teal-500 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/20"
              >
                <Store className="w-5 h-5 text-white" />
              </motion.div>
            )}
            <div>
              <h1 className="font-bold text-slate-800 text-lg">{shopInfo.name}</h1>
              <p className="text-xs text-slate-500">{shopInfo.tagline}</p>
            </div>
          </Link>
          
          <div className="flex items-center gap-3">
            {isLoggedIn ? (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 rounded-lg border border-emerald-200">
                <Wallet className="w-4 h-4 text-emerald-600" />
                <span className="text-sm font-semibold text-emerald-700">{userBalance.toFixed(2)} BDT</span>
              </div>
            ) : (
              <Link 
                to="/store/login" 
                className="flex items-center gap-2 px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 transition-colors text-sm font-medium"
              >
                <LogIn className="w-4 h-4" />
                Login
              </Link>
            )}
            <Link 
              to="/store" 
              className="flex items-center gap-2 text-slate-500 hover:text-slate-700 transition-colors text-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back</span>
            </Link>
          </div>
        </div>
      </motion.header>

      <div className="max-w-5xl mx-auto px-4 py-8 md:py-12">
        {/* Hero */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="text-center mb-8 md:mb-12"
        >
          <motion.div 
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", delay: 0.2 }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-600 rounded-full text-sm font-medium mb-4"
          >
            <Sparkles className="w-4 h-4" />
            Premium File Downloads
          </motion.div>
          <h2 className="text-3xl md:text-4xl font-bold text-slate-800 mb-3">
            Freepik Premium Downloader
          </h2>
          <p className="text-slate-500 max-w-lg mx-auto">
            Download premium photos, vectors, PSD, icons, EPS & AI files instantly
          </p>
        </motion.div>

        {/* Login Required Notice */}
        {!isLoggedIn && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-amber-50 border border-amber-200 rounded-2xl p-6 mb-8 text-center"
          >
            <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-amber-800 mb-2">Login Required</h3>
            <p className="text-amber-700 mb-4">You need to login and have sufficient balance to download files.</p>
            <Link 
              to="/store/login"
              className="inline-flex items-center gap-2 px-6 py-3 bg-amber-500 text-white rounded-xl hover:bg-amber-600 transition-colors font-medium"
            >
              <LogIn className="w-5 h-5" />
              Login to Continue
            </Link>
          </motion.div>
        )}

        {/* URL Input Card */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-100 p-6 md:p-8 mb-8"
        >
          <form onSubmit={handleSubmit}>
            <label className="block text-sm font-semibold text-slate-700 mb-3">
              Paste Freepik Asset URL
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.freepik.com/premium-vector/your-asset..."
                className="flex-1 px-5 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-400 focus:bg-white transition-all text-sm md:text-base"
                data-testid="freepik-url-input"
              />
              <motion.button
                type="submit"
                disabled={loading || !url}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="px-8 py-4 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold rounded-2xl hover:from-emerald-600 hover:to-teal-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25"
                data-testid="freepik-submit-btn"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <Download className="w-5 h-5" />
                    <span>Get Asset</span>
                  </>
                )}
              </motion.button>
            </div>

            {/* Example URL hint */}
            <p className="mt-3 text-xs text-slate-400">
              Example: freepik.com/premium-vector/funny-design_12345.htm
            </p>
            
            <AnimatePresence>
              {error && (
                <motion.div 
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="mt-4 p-4 bg-red-50 border border-red-100 rounded-2xl flex items-start gap-3"
                >
                  <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                  <p className="text-red-600 text-sm">{error}</p>
                </motion.div>
              )}
              
              {success && (
                <motion.div 
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="mt-4 p-4 bg-emerald-50 border border-emerald-100 rounded-2xl flex items-start gap-3"
                >
                  <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <p className="text-emerald-600 text-sm">{success}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </form>
        </motion.div>

        {/* Asset Preview */}
        <AnimatePresence>
          {assetInfo && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: "spring", duration: 0.5 }}
              className="bg-white rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden mb-8"
              data-testid="asset-info"
            >
              {/* Full Image Preview */}
              {assetInfo.thumbnail && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="relative bg-gradient-to-br from-slate-100 to-slate-50 p-4 md:p-8"
                >
                  <img 
                    src={assetInfo.thumbnail} 
                    alt={assetInfo.title}
                    className="w-full h-auto max-h-[500px] md:max-h-[600px] object-contain mx-auto rounded-xl shadow-lg"
                  />
                  <div className="absolute top-6 right-6 md:top-10 md:right-10">
                    <span className={`px-4 py-2 rounded-full text-sm font-semibold backdrop-blur-md shadow-lg ${
                      assetInfo.isPremium 
                        ? 'bg-amber-500/90 text-white' 
                        : 'bg-emerald-500/90 text-white'
                    }`}>
                      {assetInfo.isPremium ? '⭐ Premium' : '✓ Free'}
                    </span>
                  </div>
                </motion.div>
              )}
              
              {/* Asset Info */}
              <div className="p-6 md:p-8">
                <motion.h3 
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 }}
                  className="text-xl md:text-2xl font-bold text-slate-800 mb-2"
                >
                  {assetInfo.title}
                </motion.h3>
                <p className="text-slate-500 text-sm mb-6">Resource ID: {assetInfo.resourceId}</p>
                
                {/* Format Selection */}
                {assetInfo.formats && assetInfo.formats.length > 0 && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="mb-6"
                  >
                    <label className="text-sm font-semibold text-slate-700 block mb-3">
                      Select Format
                    </label>
                    <div className="flex flex-wrap gap-3">
                      {assetInfo.formats.map((format, index) => (
                        <motion.button
                          key={format}
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: 0.1 * index }}
                          onClick={() => setSelectedFormat(format)}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          className={`px-6 py-3 rounded-xl text-sm font-semibold transition-all ${
                            selectedFormat === format
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-500/25'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {format}
                        </motion.button>
                      ))}
                    </div>
                  </motion.div>
                )}

                {/* Balance Warning */}
                {isLoggedIn && !canAfford && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl"
                  >
                    <div className="flex items-center gap-2 text-red-700">
                      <AlertCircle className="w-5 h-5" />
                      <span className="font-medium">Insufficient Balance</span>
                    </div>
                    <p className="text-red-600 text-sm mt-1">
                      You need {downloadPrice} BDT but only have {userBalance.toFixed(2)} BDT. 
                      <Link to="/store" className="underline ml-1">Deposit funds</Link>
                    </p>
                  </motion.div>
                )}

                {/* Download Button */}
                <motion.button
                  onClick={handleDownload}
                  disabled={downloading || !selectedFormat || !isLoggedIn || !canAfford}
                  whileHover={{ scale: canAfford ? 1.02 : 1 }}
                  whileTap={{ scale: canAfford ? 0.98 : 1 }}
                  className={`w-full py-4 font-bold rounded-2xl transition-all flex items-center justify-center gap-3 text-lg ${
                    !isLoggedIn 
                      ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                      : !canAfford
                        ? 'bg-red-100 text-red-400 cursor-not-allowed'
                        : 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:from-emerald-600 hover:to-teal-600 shadow-lg shadow-emerald-500/25'
                  } disabled:opacity-50`}
                  data-testid="download-btn"
                >
                  {!isLoggedIn ? (
                    <>
                      <LogIn className="w-6 h-6" />
                      Login Required
                    </>
                  ) : !canAfford ? (
                    <>
                      <Wallet className="w-6 h-6" />
                      Insufficient Balance
                    </>
                  ) : downloading ? (
                    <>
                      <Loader2 className="w-6 h-6 animate-spin" />
                      Downloading...
                    </>
                  ) : (
                    <>
                      <Download className="w-6 h-6" />
                      Download {selectedFormat} - {downloadPrice} BDT
                    </>
                  )}
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Supported Formats */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="grid grid-cols-3 md:grid-cols-6 gap-3 mb-8"
        >
          {[
            { icon: Image, label: 'Photos', color: 'from-blue-400 to-blue-500' },
            { icon: Layers, label: 'Vectors', color: 'from-purple-400 to-purple-500' },
            { icon: FileText, label: 'PSD', color: 'from-pink-400 to-pink-500' },
            { icon: Star, label: 'Icons', color: 'from-amber-400 to-amber-500' },
            { label: 'EPS', color: 'from-red-400 to-red-500', text: true },
            { label: 'AI', color: 'from-orange-400 to-orange-500', text: true },
          ].map((item, index) => (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 * index + 0.3 }}
              whileHover={{ scale: 1.05, y: -3 }}
              className="bg-white rounded-2xl p-4 shadow-lg shadow-slate-200/50 border border-slate-100 text-center"
            >
              {item.icon ? (
                <div className={`w-10 h-10 mx-auto mb-2 rounded-xl bg-gradient-to-br ${item.color} flex items-center justify-center shadow-md`}>
                  <item.icon className="w-5 h-5 text-white" />
                </div>
              ) : (
                <div className={`w-10 h-10 mx-auto mb-2 rounded-xl bg-gradient-to-br ${item.color} flex items-center justify-center shadow-md`}>
                  <span className="text-white font-bold text-xs">{item.label}</span>
                </div>
              )}
              <span className="text-slate-700 font-medium text-sm">{item.label}</span>
            </motion.div>
          ))}
        </motion.div>

        {/* Pricing Card */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-gradient-to-br from-emerald-500 to-teal-600 rounded-3xl p-8 text-center text-white shadow-xl shadow-emerald-500/25"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", delay: 0.5 }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white/20 backdrop-blur-sm rounded-full text-sm font-medium mb-4"
          >
            <Sparkles className="w-4 h-4" />
            Simple Pricing
          </motion.div>
          <div className="text-5xl font-bold mb-2">{downloadPrice.toFixed(2)} BDT</div>
          <p className="text-emerald-100 mb-1">per download</p>
          <p className="text-emerald-200/70 text-sm">Login required • Balance deducted per download</p>
        </motion.div>
      </div>
    </div>
  );
};

export default FreepikDownloaderPage;

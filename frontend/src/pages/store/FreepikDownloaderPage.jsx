import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Download, Image, FileText, Layers, Star, Loader2, CheckCircle, AlertCircle, Sparkles, Store, LogIn, Wallet, History, Calendar, TrendingUp, Gift } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'sonner';

const API_URL = process.env.REACT_APP_BACKEND_URL;

// Facebook and Telegram icons
const FacebookIcon = () => (
  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
  </svg>
);

const TelegramIcon = () => (
  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
    <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
  </svg>
);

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
  const [downloadHistory, setDownloadHistory] = useState([]);
  const [stats, setStats] = useState({ total: 0, today: 0 });
  const [userStatus, setUserStatus] = useState({ free_remaining: 1, has_free_download: true, price_if_paid: 5.0, free_enabled: true });
  const [redownloading, setRedownloading] = useState(null);

  // Timer to update countdown every second
  useEffect(() => {
    const timer = setInterval(() => {
      setDownloadHistory(prev => [...prev]); // Force re-render to update countdown
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch data on mount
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
        
        // Fetch download stats
        const statsResponse = await fetch(`${API_URL}/api/freepik/stats`);
        const statsData = await statsResponse.json();
        if (statsData) setStats(statsData);
      } catch (err) {
        console.log('Using default values');
      }
    };
    fetchData();
  }, []);

  // Fetch user's download status when logged in
  useEffect(() => {
    const fetchUserStatus = async () => {
      if (!isLoggedIn || !user) {
        setUserStatus({ free_remaining: 1, has_free_download: true, price_if_paid: downloadPrice, free_enabled: true });
        return;
      }
      try {
        const userId = user.telegram_id || user.id;
        const response = await fetch(`${API_URL}/api/freepik/user-status/${userId}`);
        const data = await response.json();
        setUserStatus(data);
      } catch (err) {
        console.log('Could not fetch user status');
      }
    };
    fetchUserStatus();
  }, [isLoggedIn, user, success, downloadPrice]);

  // Fetch user's download history when logged in
  useEffect(() => {
    const fetchHistory = async () => {
      if (!isLoggedIn || !user) return;
      try {
        const userId = user.telegram_id || user.id;
        const response = await fetch(`${API_URL}/api/freepik/history/${userId}`);
        const data = await response.json();
        if (data.history) setDownloadHistory(data.history);
      } catch (err) {
        console.log('Could not fetch download history');
      }
    };
    fetchHistory();
  }, [isLoggedIn, user, success]);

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

    // Check if user can download (free or has balance)
    const userBalance = user.balance || 0;
    if (!userStatus.has_free_download && userBalance < downloadPrice) {
      toast.error(`Free limit reached. Need ${downloadPrice} BDT but have ${userBalance.toFixed(2)} BDT`);
      setError(`Free download used. Need ${downloadPrice} BDT for more downloads.`);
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

      // Check content type to determine if it's an error response (JSON) or file (binary)
      const contentType = response.headers.get('Content-Type') || '';
      
      if (contentType.includes('application/json')) {
        // This is an error response - do NOT deduct balance
        const errorData = await response.json();
        const errorMsg = errorData.error || 'Download failed';
        setError(errorMsg);
        toast.error(errorMsg);
        setDownloading(false);
        return; // Exit early - no balance deduction!
      }

      // Only proceed if we got a binary file (not JSON error)
      if (!response.ok) {
        throw new Error('Download failed - server error');
      }

      const blob = await response.blob();
      
      // Double-check: if blob is small and might be JSON error
      if (blob.size < 500) {
        const text = await blob.text();
        try {
          const jsonCheck = JSON.parse(text);
          if (jsonCheck.error) {
            setError(jsonCheck.error);
            toast.error(jsonCheck.error);
            setDownloading(false);
            return; // Exit early - no balance deduction!
          }
        } catch {
          // Not JSON, continue with download
        }
        // Recreate blob from text for download
        const newBlob = new Blob([text], { type: blob.type });
        downloadBlobAsFile(newBlob, response);
      } else {
        downloadBlobAsFile(blob, response);
      }

      // SUCCESS! File downloaded - NOW we can update UI
      // Note: Backend has already deducted balance, we just update UI to reflect it
      if (!userStatus.has_free_download) {
        const newBalance = userBalance - downloadPrice;
        updateBalance(newBalance);
        setSuccess(`Downloaded successfully! (${downloadPrice} BDT deducted)`);
        toast.success(`Download complete! ${downloadPrice} BDT deducted.`);
      } else {
        setSuccess(`Downloaded successfully! (FREE)`);
        toast.success('Free download complete!');
        // Update user status
        setUserStatus(prev => ({
          ...prev,
          free_remaining: Math.max(0, prev.free_remaining - 1),
          has_free_download: prev.free_remaining > 1
        }));
      }
      
      // Update stats
      setStats(prev => ({ total: prev.total + 1, today: prev.today + 1 }));
    } catch (err) {
      // Error occurred - NO balance deduction happened
      setError(err.message || 'Download failed');
      toast.error(err.message || 'Download failed');
    } finally {
      setDownloading(false);
    }
  };

  // Helper function to download blob as file
  const downloadBlobAsFile = (blob, response) => {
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
  };

  // Handle re-download from history (FREE - no balance deduction)
  const handleRedownload = async (downloadId) => {
    if (!user) return;
    
    setRedownloading(downloadId);
    
    try {
      const userId = user.telegram_id || user.id;
      const response = await fetch(`${API_URL}/api/freepik/redownload/${downloadId}?user_id=${userId}`);
      
      // Check content type
      const contentType = response.headers.get('Content-Type') || '';
      
      if (contentType.includes('application/json')) {
        const errorData = await response.json();
        toast.error(errorData.error || 'Re-download failed');
        return;
      }
      
      const blob = await response.blob();
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = 'freepik_download';
      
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
      
      toast.success('Re-download complete! (FREE)');
    } catch (err) {
      toast.error('Re-download failed');
    } finally {
      setRedownloading(null);
    }
  };

  // Calculate pricing display
  const userBalance = user?.balance || 0;
  const isFreeAvailable = isLoggedIn && userStatus.has_free_download;
  const canAfford = isLoggedIn && (isFreeAvailable || userBalance >= downloadPrice);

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
            </Link>
          </div>
        </div>
      </motion.header>

      <div className="max-w-5xl mx-auto px-4 py-8 md:py-12">
        {/* Hero with Freepik Logo */}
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
            Ai BAZAAR PRESENT
          </motion.div>
          
          {/* Freepik Logo */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-3">
            <div className="w-12 h-12 bg-[#0E60FF] rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/30">
              <svg className="w-7 h-7 text-white" viewBox="0 0 24 24" fill="currentColor">
                <path d="M4 4h16v2H4V4zm0 4h10v2H4V8zm0 4h16v2H4v-2zm0 4h8v2H4v-2z"/>
              </svg>
            </div>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-slate-800 text-center">
              Freepik Premium Files Downloader
            </h2>
          </div>
          
          <p className="text-slate-500 max-w-lg mx-auto">
            Download premium photos, vectors, PSD, icons, EPS & AI files instantly
          </p>
        </motion.div>

        {/* Login To Download Notice */}
        {!isLoggedIn && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-gradient-to-r from-emerald-500 to-teal-500 rounded-2xl p-6 mb-8 text-center text-white"
          >
            <Gift className="w-12 h-12 mx-auto mb-3 opacity-90" />
            <h3 className="text-xl font-bold mb-2">Free Download!</h3>
            <p className="text-emerald-100 mb-4">Login to download Freepik Premium files for free</p>
            <Link 
              to="/store/login"
              className="inline-flex items-center gap-2 px-6 py-3 bg-white text-emerald-600 rounded-xl hover:bg-emerald-50 transition-colors font-semibold"
            >
              <LogIn className="w-5 h-5" />
              Login To Download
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

            <p className="mt-3 text-xs text-slate-400">
              Example: freepik.com/premium-vector/funny-design_12345.htm
            </p>

            {/* License Notice */}
            <div className="mt-4 p-4 bg-emerald-50 border border-emerald-100 rounded-2xl">
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                <div>
                  <p className="text-emerald-700 text-sm font-medium">100% Licensed Downloads</p>
                  <p className="text-emerald-600 text-xs mt-1">
                    All files are downloaded through official Freepik Premium accounts with valid licenses. 
                    No cracked or illegal content - your downloads come with full commercial usage rights.
                  </p>
                </div>
              </div>
            </div>
            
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
                      {assetInfo.isPremium ? 'Premium' : 'Free'}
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

                {/* Balance Warning - Only show if free used and no balance */}
                {isLoggedIn && !isFreeAvailable && userBalance < downloadPrice && (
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
                      Need ৳{downloadPrice} but only have ৳{userBalance.toFixed(2)}
                    </p>
                    <button
                      onClick={() => navigate('/store/deposit')}
                      className="mt-3 w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
                    >
                      <Wallet className="w-4 h-4" />
                      Add Funds
                    </button>
                  </motion.div>
                )}

                {/* Download Button */}
                <motion.button
                  onClick={!isLoggedIn ? () => navigate('/store/login') : handleDownload}
                  disabled={downloading || !selectedFormat || (isLoggedIn && !canAfford)}
                  whileHover={{ scale: canAfford || !isLoggedIn ? 1.02 : 1 }}
                  whileTap={{ scale: canAfford || !isLoggedIn ? 0.98 : 1 }}
                  className={`w-full py-4 font-bold rounded-2xl transition-all flex items-center justify-center gap-3 text-lg ${
                    !isLoggedIn 
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:from-emerald-600 hover:to-teal-600 cursor-pointer shadow-lg shadow-emerald-500/25'
                      : !canAfford
                        ? 'bg-red-100 text-red-400 cursor-not-allowed'
                        : isFreeAvailable
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:from-emerald-600 hover:to-teal-600 shadow-lg shadow-emerald-500/25'
                          : 'bg-gradient-to-r from-blue-500 to-indigo-500 text-white hover:from-blue-600 hover:to-indigo-600 shadow-lg shadow-blue-500/25'
                  } disabled:opacity-50`}
                  data-testid="download-btn"
                >
                  {!isLoggedIn ? (
                    <>
                      <Gift className="w-6 h-6" />
                      Login for Free Download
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
                  ) : isFreeAvailable ? (
                    <>
                      <Gift className="w-6 h-6" />
                      Download {selectedFormat} - FREE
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

        {/* Recent Download History - Only for logged in users */}
        {isLoggedIn && downloadHistory.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-white rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-100 p-6 md:p-8 mb-8"
          >
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-violet-100 rounded-xl flex items-center justify-center">
                <History className="w-5 h-5 text-violet-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-800">Recent Downloads</h3>
                <p className="text-sm text-slate-500">Re-download available for 1 minute</p>
              </div>
            </div>
            
            <div className="space-y-3">
              {downloadHistory.slice(0, 5).map((item, index) => {
                // Calculate if file is still available (within 1 minute)
                const expiresAt = item.file_expires_at ? new Date(item.file_expires_at) : null;
                const now = new Date();
                const isFileAvailable = expiresAt && expiresAt > now;
                const secondsRemaining = isFileAvailable ? Math.max(0, Math.floor((expiresAt - now) / 1000)) : 0;
                
                return (
                  <motion.div
                    key={item.id || index}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 * index }}
                    className="flex items-center justify-between p-4 bg-slate-50 rounded-xl"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                        item.is_free ? 'bg-emerald-100' : 'bg-blue-100'
                      }`}>
                        {item.is_free ? (
                          <Gift className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Download className="w-4 h-4 text-blue-600" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-slate-700">{item.filename || `Resource #${item.resource_id}`}</p>
                        <p className="text-xs text-slate-400">{item.format} format</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className={`text-sm font-semibold ${item.is_free ? 'text-emerald-600' : 'text-blue-600'}`}>
                          {item.is_free ? 'FREE' : `${item.price} BDT`}
                        </p>
                        <p className="text-xs text-slate-400">
                          {new Date(item.downloaded_at).toLocaleDateString()}
                        </p>
                      </div>
                      {isFileAvailable ? (
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => handleRedownload(item.id)}
                          disabled={redownloading === item.id}
                          className="px-3 py-2 bg-emerald-500 text-white text-xs font-semibold rounded-lg hover:bg-emerald-600 flex items-center gap-1 disabled:opacity-50"
                          data-testid={`redownload-${item.id}`}
                        >
                          {redownloading === item.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Download className="w-3 h-3" />
                          )}
                          <span>{secondsRemaining}s</span>
                        </motion.button>
                      ) : (
                        <span className="px-3 py-2 bg-slate-200 text-slate-400 text-xs font-semibold rounded-lg">
                          Expired
                        </span>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        )}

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

        {/* Download Stats */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="grid grid-cols-2 gap-4 mb-8"
        >
          <div className="bg-white rounded-2xl p-5 shadow-lg shadow-slate-200/50 border border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-800">{stats.total.toLocaleString()}</p>
                <p className="text-sm text-slate-500">Total Downloads</p>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-2xl p-5 shadow-lg shadow-slate-200/50 border border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-emerald-100 rounded-xl flex items-center justify-center">
                <Calendar className="w-6 h-6 text-emerald-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-800">{stats.today.toLocaleString()}</p>
                <p className="text-sm text-slate-500">Downloads Today</p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Join Community Buttons */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8"
        >
          <a 
            href="https://facebook.com/groups/1025836636285292/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-3 px-6 py-4 bg-[#1877F2] text-white rounded-2xl hover:bg-[#166FE5] transition-all shadow-lg shadow-blue-500/25 font-semibold"
          >
            <FacebookIcon />
            Join Facebook Group
          </a>
          <a 
            href="https://t.me/+8r0pmN7VAg1kZDI1"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-3 px-6 py-4 bg-[#0088CC] text-white rounded-2xl hover:bg-[#0077B5] transition-all shadow-lg shadow-cyan-500/25 font-semibold"
          >
            <TelegramIcon />
            Join Telegram Group
          </a>
        </motion.div>

        {/* Pricing Card - Shows FREE or Price based on availability */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.45 }}
          className={`rounded-3xl p-8 text-center text-white shadow-xl ${
            isFreeAvailable || !isLoggedIn
              ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-500/25'
              : 'bg-gradient-to-br from-blue-500 to-indigo-600 shadow-blue-500/25'
          }`}
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", delay: 0.5 }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white/20 backdrop-blur-sm rounded-full text-sm font-medium mb-4"
          >
            {isFreeAvailable || !isLoggedIn ? (
              <>
                <Gift className="w-4 h-4" />
                Free Download
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Premium Download
              </>
            )}
          </motion.div>
          <div className="text-5xl font-bold mb-2">
            {isFreeAvailable || !isLoggedIn ? 'FREE' : `${downloadPrice} BDT`}
          </div>
          <p className={`mb-1 ${isFreeAvailable || !isLoggedIn ? 'text-emerald-100' : 'text-blue-100'}`}>
            {isFreeAvailable || !isLoggedIn ? 'Free To Download' : 'per file'}
          </p>
          {/* Show different messages based on status */}
          {isLoggedIn && !isFreeAvailable && (
            <p className="text-blue-200/70 text-sm">
              {userStatus.free_enabled === false 
                ? 'Free download currently not available'
                : 'Free download limit reached, comeback tomorrow for free download'}
            </p>
          )}
        </motion.div>
      </div>
    </div>
  );
};

export default FreepikDownloaderPage;

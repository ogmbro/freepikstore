import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Download, Image, FileText, Layers, Star, ExternalLink } from 'lucide-react';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const FreepikDownloaderPage = () => {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [assetInfo, setAssetInfo] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!url.includes('freepik.com')) {
      setError('Please enter a valid Freepik asset URL');
      return;
    }

    setLoading(true);
    setError('');
    setAssetInfo(null);

    try {
      // Extract resource ID from URL
      const match = url.match(/_(\d+)\.htm/);
      if (!match) {
        setError('Could not extract asset ID from URL');
        setLoading(false);
        return;
      }

      const resourceId = match[1];

      // Fetch asset info
      const response = await fetch(`${API_URL}/api/freepik/info/${resourceId}`);
      const data = await response.json();

      if (data.error) {
        setError(data.error);
      } else {
        setAssetInfo(data);
      }
    } catch (err) {
      setError('Failed to fetch asset information');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900">
      {/* Header */}
      <div className="bg-gray-800/50 border-b border-gray-700">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <Link to="/store" className="inline-flex items-center text-gray-400 hover:text-white transition-colors">
            <ArrowLeft className="w-5 h-5 mr-2" />
            Back to Store
          </Link>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12">
        {/* Hero Section */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-green-500 to-emerald-600 rounded-2xl mb-6 shadow-lg shadow-green-500/20">
            <Download className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-4xl font-bold text-white mb-4">Freepik Premium Downloader</h1>
          <p className="text-gray-400 text-lg max-w-2xl mx-auto">
            Download premium assets from Freepik instantly. Just paste the asset URL below.
          </p>
        </div>

        {/* URL Input Form */}
        <div className="bg-gray-800/50 backdrop-blur-sm rounded-2xl border border-gray-700 p-8 mb-8">
          <form onSubmit={handleSubmit}>
            <label className="block text-sm font-medium text-gray-300 mb-3">
              Freepik Asset URL
            </label>
            <div className="flex gap-3">
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.freepik.com/premium-vector/..."
                className="flex-1 px-4 py-3 bg-gray-900 border border-gray-600 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                data-testid="freepik-url-input"
              />
              <button
                type="submit"
                disabled={loading || !url}
                className="px-6 py-3 bg-gradient-to-r from-green-500 to-emerald-600 text-white font-medium rounded-xl hover:from-green-600 hover:to-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
                data-testid="freepik-submit-btn"
              >
                {loading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Loading...
                  </>
                ) : (
                  <>
                    <Download className="w-5 h-5" />
                    Get Info
                  </>
                )}
              </button>
            </div>
            {error && (
              <p className="mt-3 text-red-400 text-sm">{error}</p>
            )}
          </form>
        </div>

        {/* Asset Info Result */}
        {assetInfo && (
          <div className="bg-gray-800/50 backdrop-blur-sm rounded-2xl border border-gray-700 p-8 mb-8" data-testid="asset-info">
            <div className="flex gap-6">
              {assetInfo.thumbnail && (
                <img 
                  src={assetInfo.thumbnail} 
                  alt={assetInfo.title}
                  className="w-48 h-48 object-cover rounded-xl"
                />
              )}
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-white mb-2">{assetInfo.title}</h3>
                <p className="text-gray-400 mb-4">Resource ID: {assetInfo.resourceId}</p>
                
                {assetInfo.formats && (
                  <div className="mb-4">
                    <span className="text-gray-300 text-sm">Available Formats: </span>
                    <span className="text-green-400">{assetInfo.formats.join(', ')}</span>
                  </div>
                )}

                <div className="flex items-center gap-4">
                  <span className={`px-3 py-1 rounded-full text-sm ${assetInfo.isPremium ? 'bg-amber-500/20 text-amber-400' : 'bg-green-500/20 text-green-400'}`}>
                    {assetInfo.isPremium ? 'Premium' : 'Free'}
                  </span>
                </div>

                <p className="text-gray-400 mt-4 text-sm">
                  Use our Telegram bot to download this asset instantly!
                </p>
              </div>
            </div>
          </div>
        )}

        {/* How It Works */}
        <div className="bg-gray-800/50 backdrop-blur-sm rounded-2xl border border-gray-700 p-8 mb-8">
          <h2 className="text-2xl font-semibold text-white mb-6">How It Works</h2>
          <div className="grid md:grid-cols-3 gap-6">
            <div className="text-center p-6 bg-gray-900/50 rounded-xl">
              <div className="w-12 h-12 bg-green-500/20 rounded-xl flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-green-400">1</span>
              </div>
              <h3 className="text-white font-medium mb-2">Find Asset</h3>
              <p className="text-gray-400 text-sm">Browse freepik.com and find the premium asset you want</p>
            </div>
            <div className="text-center p-6 bg-gray-900/50 rounded-xl">
              <div className="w-12 h-12 bg-green-500/20 rounded-xl flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-green-400">2</span>
              </div>
              <h3 className="text-white font-medium mb-2">Copy URL</h3>
              <p className="text-gray-400 text-sm">Copy the asset URL from your browser address bar</p>
            </div>
            <div className="text-center p-6 bg-gray-900/50 rounded-xl">
              <div className="w-12 h-12 bg-green-500/20 rounded-xl flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-green-400">3</span>
              </div>
              <h3 className="text-white font-medium mb-2">Download</h3>
              <p className="text-gray-400 text-sm">Paste in our Telegram bot and get your file instantly</p>
            </div>
          </div>
        </div>

        {/* Supported Assets */}
        <div className="bg-gray-800/50 backdrop-blur-sm rounded-2xl border border-gray-700 p-8 mb-8">
          <h2 className="text-2xl font-semibold text-white mb-6">Supported Assets</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="flex items-center gap-3 p-4 bg-gray-900/50 rounded-xl">
              <Image className="w-8 h-8 text-blue-400" />
              <span className="text-white">Photos</span>
            </div>
            <div className="flex items-center gap-3 p-4 bg-gray-900/50 rounded-xl">
              <Layers className="w-8 h-8 text-purple-400" />
              <span className="text-white">Vectors</span>
            </div>
            <div className="flex items-center gap-3 p-4 bg-gray-900/50 rounded-xl">
              <FileText className="w-8 h-8 text-pink-400" />
              <span className="text-white">PSD Files</span>
            </div>
            <div className="flex items-center gap-3 p-4 bg-gray-900/50 rounded-xl">
              <Star className="w-8 h-8 text-amber-400" />
              <span className="text-white">Icons</span>
            </div>
          </div>
        </div>

        {/* Pricing */}
        <div className="bg-gradient-to-r from-green-500/10 to-emerald-500/10 rounded-2xl border border-green-500/20 p-8 text-center">
          <h2 className="text-2xl font-semibold text-white mb-2">Simple Pricing</h2>
          <p className="text-4xl font-bold text-green-400 mb-2">5.00 BDT</p>
          <p className="text-gray-400">per download</p>
          <p className="text-gray-500 text-sm mt-4">999+ downloads available</p>
          
          <a 
            href="https://t.me/your_bot" 
            target="_blank" 
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 mt-6 px-8 py-3 bg-gradient-to-r from-green-500 to-emerald-600 text-white font-medium rounded-xl hover:from-green-600 hover:to-emerald-700 transition-all"
          >
            <ExternalLink className="w-5 h-5" />
            Open Telegram Bot
          </a>
        </div>
      </div>
    </div>
  );
};

export default FreepikDownloaderPage;

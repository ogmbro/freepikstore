import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Download, Image, FileText, Layers, Star, ExternalLink, Loader2, CheckCircle, AlertCircle } from 'lucide-react';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const FreepikDownloaderPage = () => {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [assetInfo, setAssetInfo] = useState(null);
  const [selectedFormat, setSelectedFormat] = useState('');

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
      setError('Could not extract asset ID from URL. Make sure it\'s a valid Freepik asset page URL.');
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
      setError('Failed to fetch asset information. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    if (!assetInfo || !selectedFormat) return;

    setDownloading(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(`${API_URL}/api/freepik/download`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          resourceId: assetInfo.resourceId,
          url: url,
          format: selectedFormat
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Download failed');
      }

      // Get the file blob
      const blob = await response.blob();
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `freepik_${assetInfo.resourceId}.${selectedFormat.toLowerCase()}`;
      
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^";\n]+)"?/);
        if (match) filename = match[1];
      }

      // Create download link
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(downloadUrl);

      setSuccess(`Downloaded successfully: ${filename}`);
    } catch (err) {
      setError(err.message || 'Failed to download. Please try using our Telegram bot.');
    } finally {
      setDownloading(false);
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

      <div className="max-w-4xl mx-auto px-4 py-8 md:py-12">
        {/* Hero Section */}
        <div className="text-center mb-8 md:mb-12">
          <div className="inline-flex items-center justify-center w-16 h-16 md:w-20 md:h-20 bg-gradient-to-br from-green-500 to-emerald-600 rounded-2xl mb-4 md:mb-6 shadow-lg shadow-green-500/20">
            <Download className="w-8 h-8 md:w-10 md:h-10 text-white" />
          </div>
          <h1 className="text-2xl md:text-4xl font-bold text-white mb-3 md:mb-4">Freepik Premium Downloader</h1>
          <p className="text-gray-400 text-base md:text-lg max-w-2xl mx-auto">
            Download premium assets from Freepik instantly. Paste the asset URL below.
          </p>
        </div>

        {/* URL Input Form */}
        <div className="bg-gray-800/50 backdrop-blur-sm rounded-2xl border border-gray-700 p-4 md:p-8 mb-6 md:mb-8">
          <form onSubmit={handleSubmit}>
            <label className="block text-sm font-medium text-gray-300 mb-2 md:mb-3">
              Freepik Asset URL
            </label>
            <div className="flex flex-col md:flex-row gap-3">
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.freepik.com/premium-vector/..."
                className="flex-1 px-4 py-3 bg-gray-900 border border-gray-600 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent text-sm md:text-base"
                data-testid="freepik-url-input"
              />
              <button
                type="submit"
                disabled={loading || !url}
                className="px-6 py-3 bg-gradient-to-r from-green-500 to-emerald-600 text-white font-medium rounded-xl hover:from-green-600 hover:to-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                data-testid="freepik-submit-btn"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span className="hidden md:inline">Loading...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-5 h-5" />
                    Get Asset
                  </>
                )}
              </button>
            </div>
            
            {error && (
              <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 rounded-lg flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <p className="text-red-400 text-sm">{error}</p>
              </div>
            )}
            
            {success && (
              <div className="mt-3 p-3 bg-green-500/10 border border-green-500/20 rounded-lg flex items-start gap-2">
                <CheckCircle className="w-5 h-5 text-green-400 shrink-0 mt-0.5" />
                <p className="text-green-400 text-sm">{success}</p>
              </div>
            )}
          </form>
        </div>

        {/* Asset Info Result */}
        {assetInfo && (
          <div className="bg-gray-800/50 backdrop-blur-sm rounded-2xl border border-gray-700 p-4 md:p-8 mb-6 md:mb-8" data-testid="asset-info">
            <div className="flex flex-col md:flex-row gap-4 md:gap-6">
              {assetInfo.thumbnail && (
                <img 
                  src={assetInfo.thumbnail} 
                  alt={assetInfo.title}
                  className="w-full md:w-48 h-48 object-cover rounded-xl"
                />
              )}
              <div className="flex-1">
                <h3 className="text-lg md:text-xl font-semibold text-white mb-2">{assetInfo.title}</h3>
                <p className="text-gray-400 text-sm mb-4">Resource ID: {assetInfo.resourceId}</p>
                
                {/* Format Selection */}
                {assetInfo.formats && assetInfo.formats.length > 0 && (
                  <div className="mb-4">
                    <label className="text-gray-300 text-sm block mb-2">Select Format:</label>
                    <div className="flex flex-wrap gap-2">
                      {assetInfo.formats.map((format) => (
                        <button
                          key={format}
                          onClick={() => setSelectedFormat(format)}
                          className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                            selectedFormat === format
                              ? 'bg-green-500 text-white'
                              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                          }`}
                        >
                          {format}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-4 mb-4">
                  <span className={`px-3 py-1 rounded-full text-sm ${assetInfo.isPremium ? 'bg-amber-500/20 text-amber-400' : 'bg-green-500/20 text-green-400'}`}>
                    {assetInfo.isPremium ? 'Premium' : 'Free'}
                  </span>
                </div>

                {/* Download Button */}
                <button
                  onClick={handleDownload}
                  disabled={downloading || !selectedFormat}
                  className="w-full md:w-auto px-8 py-3 bg-gradient-to-r from-green-500 to-emerald-600 text-white font-medium rounded-xl hover:from-green-600 hover:to-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                  data-testid="download-btn"
                >
                  {downloading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Downloading...
                    </>
                  ) : (
                    <>
                      <Download className="w-5 h-5" />
                      Download {selectedFormat}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* How It Works */}
        <div className="bg-gray-800/50 backdrop-blur-sm rounded-2xl border border-gray-700 p-4 md:p-8 mb-6 md:mb-8">
          <h2 className="text-xl md:text-2xl font-semibold text-white mb-4 md:mb-6">How It Works</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
            <div className="text-center p-4 md:p-6 bg-gray-900/50 rounded-xl">
              <div className="w-10 h-10 md:w-12 md:h-12 bg-green-500/20 rounded-xl flex items-center justify-center mx-auto mb-3 md:mb-4">
                <span className="text-xl md:text-2xl font-bold text-green-400">1</span>
              </div>
              <h3 className="text-white font-medium mb-2">Find Asset</h3>
              <p className="text-gray-400 text-sm">Browse freepik.com and find the premium asset you want</p>
            </div>
            <div className="text-center p-4 md:p-6 bg-gray-900/50 rounded-xl">
              <div className="w-10 h-10 md:w-12 md:h-12 bg-green-500/20 rounded-xl flex items-center justify-center mx-auto mb-3 md:mb-4">
                <span className="text-xl md:text-2xl font-bold text-green-400">2</span>
              </div>
              <h3 className="text-white font-medium mb-2">Paste URL</h3>
              <p className="text-gray-400 text-sm">Copy the asset URL and paste it in the box above</p>
            </div>
            <div className="text-center p-4 md:p-6 bg-gray-900/50 rounded-xl">
              <div className="w-10 h-10 md:w-12 md:h-12 bg-green-500/20 rounded-xl flex items-center justify-center mx-auto mb-3 md:mb-4">
                <span className="text-xl md:text-2xl font-bold text-green-400">3</span>
              </div>
              <h3 className="text-white font-medium mb-2">Download</h3>
              <p className="text-gray-400 text-sm">Select format and download your premium file</p>
            </div>
          </div>
        </div>

        {/* Supported Assets */}
        <div className="bg-gray-800/50 backdrop-blur-sm rounded-2xl border border-gray-700 p-4 md:p-8 mb-6 md:mb-8">
          <h2 className="text-xl md:text-2xl font-semibold text-white mb-4 md:mb-6">Supported Assets</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            <div className="flex items-center gap-3 p-3 md:p-4 bg-gray-900/50 rounded-xl">
              <Image className="w-6 h-6 md:w-8 md:h-8 text-blue-400" />
              <span className="text-white text-sm md:text-base">Photos</span>
            </div>
            <div className="flex items-center gap-3 p-3 md:p-4 bg-gray-900/50 rounded-xl">
              <Layers className="w-6 h-6 md:w-8 md:h-8 text-purple-400" />
              <span className="text-white text-sm md:text-base">Vectors</span>
            </div>
            <div className="flex items-center gap-3 p-3 md:p-4 bg-gray-900/50 rounded-xl">
              <FileText className="w-6 h-6 md:w-8 md:h-8 text-pink-400" />
              <span className="text-white text-sm md:text-base">PSD</span>
            </div>
            <div className="flex items-center gap-3 p-3 md:p-4 bg-gray-900/50 rounded-xl">
              <Star className="w-6 h-6 md:w-8 md:h-8 text-amber-400" />
              <span className="text-white text-sm md:text-base">Icons</span>
            </div>
          </div>
        </div>

        {/* Pricing & Telegram */}
        <div className="bg-gradient-to-r from-green-500/10 to-emerald-500/10 rounded-2xl border border-green-500/20 p-6 md:p-8 text-center">
          <h2 className="text-xl md:text-2xl font-semibold text-white mb-2">Simple Pricing</h2>
          <p className="text-3xl md:text-4xl font-bold text-green-400 mb-2">5.00 BDT</p>
          <p className="text-gray-400">per download</p>
          <p className="text-gray-500 text-sm mt-2">999+ downloads available</p>
          
          <div className="mt-6 pt-6 border-t border-green-500/20">
            <p className="text-gray-400 text-sm mb-4">For faster downloads, use our Telegram bot:</p>
            <a 
              href="https://t.me/your_bot" 
              target="_blank" 
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#229ED9] text-white font-medium rounded-xl hover:bg-[#1a8bc7] transition-all"
            >
              <ExternalLink className="w-5 h-5" />
              Open Telegram Bot
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FreepikDownloaderPage;

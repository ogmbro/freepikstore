import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Check, Copy, ExternalLink, Cookie, Shield, Chrome } from "lucide-react";

const API = process.env.REACT_APP_BACKEND_URL || "";

export default function CookieOpen() {
  const [searchParams] = useSearchParams();
  const [cookieData, setCookieData] = useState(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      // Check for ID-based URL first (new method)
      const openId = searchParams.get("id");
      if (openId) {
        try {
          const response = await fetch(`${API}/cookie-open/${openId}`);
          if (response.ok) {
            const result = await response.json();
            setCookieData(result.data);
          } else if (response.status === 410) {
            setError("This link has expired. Please request a new one.");
          } else {
            setError("Cookie not found or invalid link");
          }
        } catch (e) {
          setError("Failed to load cookie data");
        }
        setLoading(false);
        return;
      }
      
      // Fallback to base64 encoded data (old method)
      const data = searchParams.get("d");
      if (data) {
        try {
          const decoded = JSON.parse(atob(data));
          setCookieData(decoded);
        } catch (e) {
          setError("Invalid cookie data");
        }
      } else {
        setError("No cookie data provided");
      }
      setLoading(false);
    };
    
    fetchData();
  }, [searchParams]);

  const handleCopy = async () => {
    if (!cookieData?.cookie) return;
    
    try {
      await navigator.clipboard.writeText(cookieData.cookie);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch (e) {
      // Fallback for older browsers
      const textArea = document.createElement("textarea");
      textArea.value = cookieData.cookie;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  };

  const openFreepik = () => {
    window.open("https://www.freepik.com/user/my-subscriptions", "_blank");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 flex items-center justify-center p-4">
        <div className="bg-gray-800/50 backdrop-blur-xl rounded-2xl p-8 max-w-md w-full border border-gray-700 text-center">
          <div className="text-red-400 text-xl mb-4">❌ {error}</div>
          <p className="text-gray-400">Please use a valid link from the bot.</p>
        </div>
      </div>
    );
  }

  if (!cookieData) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 p-4">
      <div className="max-w-2xl mx-auto pt-8">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-500/20 rounded-full mb-4">
            <Cookie className="w-8 h-8 text-indigo-400" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">Freepik Premium Account</h1>
          <p className="text-gray-400">Follow the steps below to access your account</p>
        </div>

        {/* Account Info Card */}
        <div className="bg-gray-800/50 backdrop-blur-xl rounded-2xl p-6 border border-gray-700 mb-6">
          <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
            <Shield className="w-5 h-5 text-green-400" />
            Account Details
          </h2>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-gray-400">Email:</span>
              <p className="text-white font-medium truncate">{cookieData.email || "N/A"}</p>
            </div>
            <div>
              <span className="text-gray-400">Plan:</span>
              <p className="text-white font-medium">{cookieData.plan || "Premium"}</p>
            </div>
            <div>
              <span className="text-gray-400">Credits:</span>
              <p className="text-green-400 font-medium">{cookieData.credits?.toLocaleString() || "N/A"}</p>
            </div>
            <div>
              <span className="text-gray-400">Status:</span>
              <p className="text-green-400 font-medium">✅ Active</p>
            </div>
          </div>
        </div>

        {/* Steps Card */}
        <div className="bg-gray-800/50 backdrop-blur-xl rounded-2xl p-6 border border-gray-700 mb-6">
          <h2 className="text-lg font-semibold text-white mb-4">📋 How to Use</h2>
          
          {/* Step 1 */}
          <div className="mb-6">
            <div className="flex items-center gap-3 mb-3">
              <span className="flex items-center justify-center w-8 h-8 bg-indigo-500 rounded-full text-white font-bold text-sm">1</span>
              <span className="text-white font-medium">Install EditThisCookie Extension</span>
            </div>
            <p className="text-gray-400 text-sm ml-11 mb-3">
              Install the free browser extension to import cookies.
            </p>
            <a
              href="https://chromewebstore.google.com/detail/editthiscookie/fngmhnnpilhplaeedifhccceomclgfbg"
              target="_blank"
              rel="noopener noreferrer"
              className="ml-11 inline-flex items-center gap-2 px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg text-sm transition-colors"
            >
              <Chrome className="w-4 h-4" />
              Get EditThisCookie
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {/* Step 2 */}
          <div className="mb-6">
            <div className="flex items-center gap-3 mb-3">
              <span className="flex items-center justify-center w-8 h-8 bg-indigo-500 rounded-full text-white font-bold text-sm">2</span>
              <span className="text-white font-medium">Copy the Cookie</span>
            </div>
            <p className="text-gray-400 text-sm ml-11 mb-3">
              Click the button below to copy the cookie data.
            </p>
            <Button
              onClick={handleCopy}
              className={`ml-11 ${copied ? "bg-green-600 hover:bg-green-700" : "bg-indigo-600 hover:bg-indigo-700"}`}
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 mr-2" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 mr-2" />
                  Copy Cookie Data
                </>
              )}
            </Button>
          </div>

          {/* Step 3 */}
          <div className="mb-6">
            <div className="flex items-center gap-3 mb-3">
              <span className="flex items-center justify-center w-8 h-8 bg-indigo-500 rounded-full text-white font-bold text-sm">3</span>
              <span className="text-white font-medium">Open Freepik & Import</span>
            </div>
            <p className="text-gray-400 text-sm ml-11 mb-3">
              Open Freepik, click the EditThisCookie icon, then click "Import" and paste.
            </p>
            <Button
              onClick={openFreepik}
              className="ml-11 bg-green-600 hover:bg-green-700"
            >
              <ExternalLink className="w-4 h-4 mr-2" />
              Open Freepik
            </Button>
          </div>

          {/* Step 4 */}
          <div>
            <div className="flex items-center gap-3 mb-3">
              <span className="flex items-center justify-center w-8 h-8 bg-indigo-500 rounded-full text-white font-bold text-sm">4</span>
              <span className="text-white font-medium">Refresh & Enjoy!</span>
            </div>
            <p className="text-gray-400 text-sm ml-11">
              After importing, refresh the Freepik page. You're now logged in! 🎉
            </p>
          </div>
        </div>

        {/* Warning */}
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4 mb-6">
          <p className="text-yellow-400 text-sm">
            ⚠️ <strong>Important:</strong> Do not share this link with others. Each cookie is for single use only.
          </p>
        </div>

        {/* Footer */}
        <div className="text-center text-gray-500 text-sm">
          <p>Need help? Contact @OGM010 on Telegram</p>
        </div>
      </div>
    </div>
  );
}

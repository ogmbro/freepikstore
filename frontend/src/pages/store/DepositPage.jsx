import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { 
  ChevronLeft, Wallet, Copy, Check, ChevronRight, AlertCircle, CheckCircle2, User
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const DepositPage = () => {
  const { theme } = useTheme();
  const { user, isLoggedIn } = useAuth();
  const navigate = useNavigate();
  
  const [step, setStep] = useState(1);
  const [amount, setAmount] = useState('');
  const [selectedMethod, setSelectedMethod] = useState(null);
  const [transactionId, setTransactionId] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [agentUsername, setAgentUsername] = useState('');
  const [supportLinks, setSupportLinks] = useState({ whatsapp: '', facebook: '' });

  useEffect(() => {
    if (!isLoggedIn) {
      navigate('/store/login');
      return;
    }
    fetchPaymentMethods();
    fetchSupportLinks();
  }, [isLoggedIn, navigate]);

  const fetchPaymentMethods = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/store/payment-methods`);
      setPaymentMethods(response.data.methods || []);
      setAgentUsername(response.data.agent_username || '');
    } catch (error) {
      console.error('Failed to fetch payment methods:', error);
      toast.error('Failed to load payment methods');
    }
  };

  const fetchSupportLinks = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/settings/public`);
      const settings = response.data;
      setSupportLinks({
        whatsapp: settings.support_channels?.whatsapp?.number || '+8801618337868',
        facebook: settings.support_channels?.facebook?.link || settings.social_groups?.facebook_group || ''
      });
    } catch (error) {
      console.error('Failed to fetch support links:', error);
      // Set default WhatsApp number on error
      setSupportLinks({
        whatsapp: '+8801618337868',
        facebook: ''
      });
    }
  };

  const quickAmounts = [100, 200, 500, 1000, 2000, 5000];

  const handleCopy = (text) => {
    // Try modern Clipboard API first, fallback to execCommand
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => {
        setCopied(true);
        toast.success('Copied to clipboard');
        setTimeout(() => setCopied(false), 2000);
      }).catch(() => {
        fallbackCopy(text);
      });
    } else {
      fallbackCopy(text);
    }
  };

  const fallbackCopy = (text) => {
    // Fallback for browsers where Clipboard API is blocked
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    
    try {
      document.execCommand('copy');
      setCopied(true);
      toast.success('Copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      toast.error('Failed to copy. Please copy manually.');
    }
    
    document.body.removeChild(textArea);
  };

  const handleSubmitDeposit = async () => {
    if (!transactionId.trim()) {
      toast.error('Please enter your transaction ID');
      return;
    }

    if (!user?.id) {
      toast.error('Please login first');
      navigate('/store/login');
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(
        `${API_URL}/api/store/deposit`,
        {
          amount: parseFloat(amount),
          payment_method: selectedMethod.id,
          transaction_id: transactionId.trim(),
          user_id: user.id
        }
      );

      if (response.data.success) {
        setStep(4);
        toast.success('Deposit request submitted!');
      } else {
        toast.error(response.data.message || 'Failed to submit deposit');
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to submit deposit request');
    } finally {
      setLoading(false);
    }
  };

  const getMethodColor = (method) => {
    const color = method.color || 'gray';
    const colors = {
      pink: 'bg-pink-100 dark:bg-pink-900/30',
      orange: 'bg-orange-100 dark:bg-orange-900/30',
      purple: 'bg-purple-100 dark:bg-purple-900/30',
      yellow: 'bg-yellow-100 dark:bg-yellow-900/30',
      blue: 'bg-blue-100 dark:bg-blue-900/30',
      green: 'bg-emerald-100 dark:bg-emerald-900/30',
      gray: 'bg-gray-100 dark:bg-gray-800'
    };
    return colors[color] || colors.gray;
  };

  const getPaymentInfo = (method) => {
    if (method.number) return { label: 'Send money to:', value: method.number };
    if (method.address) return { label: 'Send to address:', value: method.address };
    if (method.account_id) return { label: 'Binance ID:', value: method.account_id };
    return { label: 'Payment details:', value: 'Contact support' };
  };

  const getMethodTypeLabel = (method) => {
    if (method.type === 'mobile') return 'Mobile Banking';
    if (method.type === 'crypto') return 'Cryptocurrency';
    return 'Payment';
  };

  if (!isLoggedIn) return null;

  return (
    <div className={`min-h-screen ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
      <div className="max-w-lg mx-auto">
        {/* Header */}
        <div className={`sticky top-0 z-10 px-4 py-4 flex items-center justify-between ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
          <button 
            onClick={() => step > 1 ? setStep(step - 1) : navigate('/store/wallet')}
            className={`p-2 -ml-2 ${theme === 'light' ? 'text-gray-800' : 'text-white'}`}
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
            Add Money
          </h1>
          <div className="w-10" />
        </div>

        {/* Progress Steps */}
        <div className="px-4 mb-6">
          <div className="flex items-center justify-between">
            {[1, 2, 3, 4].map((s) => (
              <div key={s} className="flex items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  step >= s 
                    ? 'bg-emerald-500 text-white' 
                    : theme === 'light' ? 'bg-gray-200 text-gray-500' : 'bg-gray-800 text-gray-500'
                }`}>
                  {step > s ? <Check className="h-4 w-4" /> : s}
                </div>
                {s < 4 && (
                  <div className={`w-12 sm:w-16 h-1 mx-1 ${
                    step > s ? 'bg-emerald-500' : theme === 'light' ? 'bg-gray-200' : 'bg-gray-800'
                  }`} />
                )}
              </div>
            ))}
          </div>
          <div className="flex justify-between mt-2 text-xs">
            <span className={step >= 1 ? 'text-emerald-500' : theme === 'light' ? 'text-gray-400' : 'text-gray-600'}>Amount</span>
            <span className={step >= 2 ? 'text-emerald-500' : theme === 'light' ? 'text-gray-400' : 'text-gray-600'}>Method</span>
            <span className={step >= 3 ? 'text-emerald-500' : theme === 'light' ? 'text-gray-400' : 'text-gray-600'}>Pay</span>
            <span className={step >= 4 ? 'text-emerald-500' : theme === 'light' ? 'text-gray-400' : 'text-gray-600'}>Done</span>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {/* Step 1: Enter Amount */}
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="px-4"
            >
              <div className={`rounded-3xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'} p-6 shadow-sm`}>
                <h2 className={`text-lg font-semibold mb-4 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  Enter Amount
                </h2>
                
                <div className="relative mb-6">
                  <span className={`absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`}>
                    ৳
                  </span>
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0"
                    className={`w-full pl-12 pr-4 py-4 text-3xl font-bold rounded-2xl border-2 focus:outline-none focus:border-emerald-500 ${
                      theme === 'light' 
                        ? 'bg-gray-50 border-gray-200 text-gray-900' 
                        : 'bg-gray-800 border-gray-700 text-white'
                    }`}
                  />
                </div>

                <p className={`text-sm mb-3 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  Quick select
                </p>
                <div className="grid grid-cols-3 gap-2 mb-6">
                  {quickAmounts.map((amt) => (
                    <button
                      key={amt}
                      onClick={() => setAmount(amt.toString())}
                      className={`py-3 rounded-xl font-medium transition-colors ${
                        amount === amt.toString()
                          ? 'bg-emerald-500 text-white'
                          : theme === 'light'
                            ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                      }`}
                    >
                      ৳{amt}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => {
                    if (!amount || parseFloat(amount) < 50) {
                      toast.error('Minimum deposit is ৳50');
                      return;
                    }
                    setStep(2);
                  }}
                  className="w-full py-4 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl transition-colors"
                >
                  Continue
                </button>
              </div>
            </motion.div>
          )}

          {/* Step 2: Select Payment Method */}
          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="px-4"
            >
              <div className={`rounded-3xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'} p-6 shadow-sm`}>
                <h2 className={`text-lg font-semibold mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  Select Payment Method
                </h2>
                <p className={`text-sm mb-4 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  Amount: <span className="font-semibold text-emerald-500">৳{amount}</span>
                </p>
                
                <div className="space-y-3">
                  {paymentMethods.map((method) => (
                    <button
                      key={method.id}
                      onClick={() => {
                        setSelectedMethod(method);
                        setStep(3);
                      }}
                      className={`w-full p-4 rounded-2xl flex items-center gap-4 transition-all ${
                        theme === 'light'
                          ? 'bg-gray-50 hover:bg-gray-100 border-2 border-transparent hover:border-emerald-500'
                          : 'bg-gray-800 hover:bg-gray-700 border-2 border-transparent hover:border-emerald-500'
                      }`}
                    >
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center text-2xl ${getMethodColor(method)}`}>
                        {method.icon || '💳'}
                      </div>
                      <div className="flex-1 text-left">
                        <p className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                          {method.name}
                        </p>
                        <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                          {getMethodTypeLabel(method)}
                        </p>
                      </div>
                      <ChevronRight className={`h-5 w-5 ${theme === 'light' ? 'text-gray-400' : 'text-gray-500'}`} />
                    </button>
                  ))}

                  {/* Deposit via Agent option */}
                  {agentUsername && (
                    <button
                      onClick={() => {
                        setSelectedMethod({ id: 'agent', name: 'Deposit via Agent', type: 'agent', icon: '👤' });
                        setStep(3);
                      }}
                      className={`w-full p-4 rounded-2xl flex items-center gap-4 transition-all ${
                        theme === 'light'
                          ? 'bg-emerald-50 hover:bg-emerald-100 border-2 border-emerald-200 hover:border-emerald-500'
                          : 'bg-emerald-900/20 hover:bg-emerald-900/30 border-2 border-emerald-800 hover:border-emerald-500'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-full flex items-center justify-center text-2xl bg-emerald-100 dark:bg-emerald-900/30">
                        👤
                      </div>
                      <div className="flex-1 text-left">
                        <p className={`font-semibold text-emerald-600 dark:text-emerald-400`}>
                          Deposit via Agent
                        </p>
                        <p className={`text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                          Contact @{agentUsername}
                        </p>
                      </div>
                      <ChevronRight className="h-5 w-5 text-emerald-500" />
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* Step 3: Payment Instructions */}
          {step === 3 && selectedMethod && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="px-4"
            >
              {/* bKash/Nagad style instructions */}
              {(selectedMethod.id === 'bkash' || selectedMethod.id === 'nagad') ? (
                <div className="rounded-3xl overflow-hidden shadow-sm mb-4">
                  {/* Header section - Pink for bKash, Orange for Nagad */}
                  <div className={`${selectedMethod.id === 'nagad' ? 'bg-orange-500' : 'bg-pink-500'} p-6 text-white`}>
                    <p className={`text-sm mb-2 ${selectedMethod.id === 'nagad' ? 'text-orange-100' : 'text-pink-100'}`}>
                      নোটঃ টাকা পাঠানোর ৫-১০ সেকেন্ড পর ভেরিফাই করবেন।
                    </p>
                    
                    <h3 className="text-xl font-bold mb-4 text-center">ট্রান্সজেকশন আইডি দিন</h3>
                    
                    {/* Transaction ID input */}
                    <input
                      type="text"
                      value={transactionId}
                      onChange={(e) => setTransactionId(e.target.value)}
                      placeholder="DBR4I25IKG"
                      className={`w-full px-4 py-3 rounded-xl text-center text-lg font-mono text-gray-900 bg-white border-2 focus:outline-none ${
                        selectedMethod.id === 'nagad' 
                          ? 'border-orange-300 focus:border-orange-600' 
                          : 'border-pink-300 focus:border-pink-600'
                      }`}
                    />
                    
                    <h4 className="text-lg font-bold mt-6 mb-4 uppercase tracking-wide">Instructions</h4>
                    
                    {/* Custom instructions if provided */}
                    {selectedMethod.instructions ? (
                      <div className="space-y-3 text-sm whitespace-pre-wrap">
                        {selectedMethod.instructions}
                      </div>
                    ) : (
                      /* Default Bengali instructions */
                      <div className="space-y-4 text-sm">
                        <div className="flex gap-3">
                          <span className="w-2 h-2 rounded-full bg-white mt-2 flex-shrink-0"></span>
                          <p>
                            <span className="text-yellow-300 font-bold">*247#</span> ডায়াল করে আপনার{' '}
                            <span className="font-bold">{selectedMethod.name.toUpperCase()}</span> মোবাইল মেনুতে যান অথবা{' '}
                            <span className="font-bold">{selectedMethod.name.toUpperCase()}</span> অ্যাপে যান।
                          </p>
                        </div>
                        
                        <div className="flex gap-3">
                          <span className="w-2 h-2 rounded-full bg-white mt-2 flex-shrink-0"></span>
                          <p>
                            <span className="font-bold">"Send Money"</span> -এ ক্লিক করুন।
                          </p>
                        </div>
                        
                        <div className="flex gap-3 items-start">
                          <span className="w-2 h-2 rounded-full bg-white mt-2 flex-shrink-0"></span>
                          <div className="flex-1">
                            <p className="mb-2">প্রাপক নম্বর হিসেবে এই নম্বরটি লিখুন:</p>
                            <div className="flex items-center gap-2">
                              <span className="text-yellow-300 font-bold text-lg">{selectedMethod.number}</span>
                              <button
                                onClick={() => handleCopy(selectedMethod.number)}
                                className="px-3 py-1 bg-gray-700/50 hover:bg-gray-700 rounded-lg text-xs flex items-center gap-1 transition-colors"
                              >
                                <Copy className="h-3 w-3" />
                                Copy
                              </button>
                            </div>
                          </div>
                        </div>
                        
                        <div className="flex gap-3">
                          <span className="w-2 h-2 rounded-full bg-white mt-2 flex-shrink-0"></span>
                          <p>
                            টাকার পরিমাণ: <span className="text-yellow-300 font-bold">{amount}</span>
                          </p>
                        </div>
                        
                        <div className="flex gap-3">
                          <span className="w-2 h-2 rounded-full bg-white mt-2 flex-shrink-0"></span>
                          <p>
                            নিশ্চিত করতে এখন আপনার <span className="font-bold">{selectedMethod.name.toUpperCase()}</span> মোবাইল মেনু পিন লিখুন।
                          </p>
                        </div>
                        
                        <div className="flex gap-3">
                          <span className="w-2 h-2 rounded-full bg-white mt-2 flex-shrink-0"></span>
                          <p>
                            সবকিছু ঠিক থাকলে, আপনি <span className="font-bold">{selectedMethod.name.toUpperCase()}</span> থেকে একটি নিশ্চিতকরণ বার্তা পাবেন।
                          </p>
                        </div>
                      </div>
                    )}
                    
                    {/* Always show number with copy button */}
                    {selectedMethod.instructions && (
                      <div className={`mt-4 p-3 bg-white/10 rounded-lg`}>
                        <p className={`text-xs mb-1 ${selectedMethod.id === 'nagad' ? 'text-orange-200' : 'text-pink-200'}`}>প্রাপক নম্বর:</p>
                        <div className="flex items-center gap-2">
                          <span className="text-yellow-300 font-bold text-lg">{selectedMethod.number}</span>
                          <button
                            onClick={() => handleCopy(selectedMethod.number)}
                            className="px-3 py-1 bg-gray-700/50 hover:bg-gray-700 rounded-lg text-xs flex items-center gap-1 transition-colors"
                          >
                            <Copy className="h-3 w-3" />
                            Copy
                          </button>
                        </div>
                        <p className={`text-xs mt-2 ${selectedMethod.id === 'nagad' ? 'text-orange-200' : 'text-pink-200'}`}>টাকার পরিমাণ: <span className="text-yellow-300 font-bold">{amount}</span></p>
                      </div>
                    )}
                  </div>
                  
                  {/* Submit button */}
                  <button
                    onClick={handleSubmitDeposit}
                    disabled={loading || !transactionId.trim()}
                    className={`w-full py-4 font-bold text-lg uppercase tracking-wide transition-colors ${
                      loading || !transactionId.trim()
                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                        : selectedMethod.id === 'nagad' 
                          ? 'bg-orange-600 hover:bg-orange-700 text-white'
                          : 'bg-pink-600 hover:bg-pink-700 text-white'
                    }`}
                  >
                    {loading ? 'Verifying...' : 'Verify Transaction'}
                  </button>
                </div>
              ) : (
                /* Other payment methods (crypto, agent, etc.) */
                <div className={`rounded-3xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'} p-6 shadow-sm mb-4`}>
                  <div className="flex items-center gap-3 mb-4">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center text-2xl ${getMethodColor(selectedMethod)}`}>
                      {selectedMethod.icon || '💳'}
                    </div>
                    <div>
                      <h2 className={`text-lg font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                        Pay via {selectedMethod.name}
                      </h2>
                      <p className={`text-2xl font-bold text-emerald-500`}>৳{amount}</p>
                    </div>
                  </div>

                  {/* Agent deposit instructions */}
                  {selectedMethod.type === 'agent' ? (
                    <div className={`p-4 rounded-xl mb-4 ${theme === 'light' ? 'bg-emerald-50 border border-emerald-200' : 'bg-emerald-900/20 border border-emerald-700'}`}>
                      <div className="flex gap-3">
                        <User className="h-5 w-5 text-emerald-500 flex-shrink-0 mt-0.5" />
                        <div>
                          <p className={`font-medium mb-2 ${theme === 'light' ? 'text-emerald-800' : 'text-emerald-200'}`}>
                            Contact our deposit agent:
                          </p>
                          <a 
                            href={`https://t.me/${agentUsername}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg transition-colors"
                          >
                            <span>Message @{agentUsername}</span>
                          </a>
                          <p className={`text-sm mt-3 ${theme === 'light' ? 'text-emerald-700' : 'text-emerald-300'}`}>
                            Tell them you want to deposit <strong>৳{amount}</strong> and follow their instructions.
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Crypto payment details */}
                      <div className={`p-4 rounded-xl mb-4 ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-800'}`}>
                        <p className={`text-sm mb-2 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                          {getPaymentInfo(selectedMethod).label}
                        </p>
                        <div className="flex items-center justify-between">
                          <span className={`text-lg font-mono font-bold break-all ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                            {getPaymentInfo(selectedMethod).value}
                          </span>
                          <button
                            onClick={() => handleCopy(getPaymentInfo(selectedMethod).value)}
                            className={`p-2 rounded-lg flex-shrink-0 ml-2 ${theme === 'light' ? 'bg-gray-200 hover:bg-gray-300' : 'bg-gray-700 hover:bg-gray-600'}`}
                          >
                            {copied ? <Check className="h-5 w-5 text-emerald-500" /> : <Copy className="h-5 w-5" />}
                          </button>
                        </div>
                      </div>

                      {/* Crypto Instructions */}
                      <div className={`p-4 rounded-xl mb-4 ${theme === 'light' ? 'bg-amber-50 border border-amber-200' : 'bg-amber-900/20 border border-amber-700'}`}>
                        <div className="flex gap-3">
                          <AlertCircle className="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5" />
                          <div className={`text-sm ${theme === 'light' ? 'text-amber-800' : 'text-amber-200'}`}>
                            <p className="font-medium mb-1">Important:</p>
                            <ul className="list-disc list-inside space-y-1">
                              <li>Send exact amount: ৳{amount}</li>
                              <li>Use correct network</li>
                              <li>Save the Transaction ID/TxHash</li>
                            </ul>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Transaction ID input */}
                  <div className="mb-4">
                    <label className={`block text-sm font-medium mb-2 ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>
                      {selectedMethod.type === 'agent' ? 'Enter confirmation code from agent:' : 'Enter Transaction ID / TxHash:'}
                    </label>
                    <input
                      type="text"
                      value={transactionId}
                      onChange={(e) => setTransactionId(e.target.value)}
                      placeholder={selectedMethod.type === 'crypto' ? 'e.g., 0x1234...' : 'e.g., TXN123456789'}
                      className={`w-full px-4 py-3 rounded-xl border-2 focus:outline-none focus:border-emerald-500 ${
                        theme === 'light'
                          ? 'bg-gray-50 border-gray-200 text-gray-900'
                          : 'bg-gray-800 border-gray-700 text-white'
                      }`}
                    />
                  </div>

                  <button
                    onClick={handleSubmitDeposit}
                    disabled={loading || !transactionId.trim()}
                    className={`w-full py-4 font-semibold rounded-xl transition-colors ${
                      loading || !transactionId.trim()
                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                        : 'bg-emerald-500 hover:bg-emerald-600 text-white'
                    }`}
                  >
                    {loading ? 'Submitting...' : 'I have paid'}
                  </button>
                </div>
              )}
            </motion.div>
          )}

          {/* Step 4: Confirmation */}
          {step === 4 && (
            <motion.div
              key="step4"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="px-4"
            >
              <div className={`rounded-3xl ${theme === 'light' ? 'bg-white' : 'bg-gray-900'} p-8 shadow-sm text-center`}>
                <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-emerald-100 flex items-center justify-center">
                  <CheckCircle2 className="h-10 w-10 text-emerald-500" />
                </div>
                
                <h2 className={`text-xl font-bold mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>
                  Deposit Request Submitted!
                </h2>
                <p className={`mb-6 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                  Your deposit of <span className="font-semibold text-emerald-500">৳{amount}</span> is being processed.
                  You'll be notified once it's approved.
                </p>

                <div className={`p-4 rounded-xl mb-6 text-left ${theme === 'light' ? 'bg-gray-50' : 'bg-gray-800'}`}>
                  <div className="flex justify-between mb-2">
                    <span className={theme === 'light' ? 'text-gray-500' : 'text-gray-400'}>Amount</span>
                    <span className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>৳{amount}</span>
                  </div>
                  <div className="flex justify-between mb-2">
                    <span className={theme === 'light' ? 'text-gray-500' : 'text-gray-400'}>Method</span>
                    <span className={`font-semibold ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>{selectedMethod?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={theme === 'light' ? 'text-gray-500' : 'text-gray-400'}>Transaction ID</span>
                    <span className={`font-semibold text-sm ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>{transactionId}</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <button
                    onClick={() => navigate('/store/wallet')}
                    className="w-full py-4 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl transition-colors"
                  >
                    Back to Wallet
                  </button>
                  <button
                    onClick={() => {
                      setStep(1);
                      setAmount('');
                      setSelectedMethod(null);
                      setTransactionId('');
                    }}
                    className={`w-full py-4 font-semibold rounded-xl transition-colors ${
                      theme === 'light'
                        ? 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                        : 'bg-gray-800 hover:bg-gray-700 text-gray-300'
                    }`}
                  >
                    Make Another Deposit
                  </button>
                </div>

                {/* Support Contact Section */}
                <div className={`mt-6 pt-6 border-t ${theme === 'light' ? 'border-gray-200' : 'border-gray-700'}`}>
                  <p className={`text-sm mb-4 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                    Need help? Contact us:
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {supportLinks.whatsapp && (
                      <a
                        href={`https://wa.me/${supportLinks.whatsapp.replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 px-3 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg text-sm font-medium transition-colors"
                      >
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
                        </svg>
                        WhatsApp
                      </a>
                    )}
                    {supportLinks.facebook && (
                      <a
                        href={supportLinks.facebook.startsWith('http') ? supportLinks.facebook : `https://facebook.com/${supportLinks.facebook}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
                      >
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                        </svg>
                        Facebook
                      </a>
                    )}
                    {agentUsername && (
                      <a
                        href={`https://t.me/${agentUsername}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 px-3 py-2 bg-sky-500 hover:bg-sky-600 text-white rounded-lg text-sm font-medium transition-colors"
                      >
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
                        </svg>
                        Telegram
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default DepositPage;

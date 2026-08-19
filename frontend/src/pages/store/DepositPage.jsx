import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  ChevronLeft, Copy, Check, AlertCircle, CheckCircle2, Loader2, Search, RefreshCw
} from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

// Coins to promote at the top of the picker (most common)
const POPULAR = [
  'usdttrc20', 'usdterc20', 'usdtbsc',
  'btc', 'ltc', 'trx', 'eth', 'ton', 'sol', 'doge',
  'usdctrc20', 'usdc', 'bnbbsc', 'bnbmainnet',
];

const COIN_META = {
  usdttrc20: { emoji: '💵', label: 'USDT', network: 'Tron (TRC-20)' },
  usdterc20: { emoji: '💵', label: 'USDT', network: 'Ethereum (ERC-20)' },
  usdtbsc:   { emoji: '💵', label: 'USDT', network: 'BSC (BEP-20)' },
  usdctrc20: { emoji: '💵', label: 'USDC', network: 'Tron (TRC-20)' },
  usdc:      { emoji: '💵', label: 'USDC', network: 'Ethereum' },
  btc:       { emoji: '₿',  label: 'Bitcoin', network: 'Bitcoin' },
  ltc:       { emoji: 'Ł',  label: 'Litecoin', network: 'Litecoin' },
  trx:       { emoji: '🔺', label: 'Tron', network: 'Tron' },
  eth:       { emoji: 'Ξ',  label: 'Ethereum', network: 'Ethereum' },
  ton:       { emoji: '💎', label: 'TON', network: 'TON' },
  sol:       { emoji: '◎',  label: 'Solana', network: 'Solana' },
  doge:      { emoji: '🐕', label: 'Dogecoin', network: 'Dogecoin' },
  bnbbsc:    { emoji: '💰', label: 'BNB', network: 'BSC' },
  bnbmainnet:{ emoji: '💰', label: 'BNB', network: 'Beacon Chain' },
};

const STATUS_LABEL = {
  waiting:         { text: 'Waiting for payment', color: 'text-amber-500', pulse: true },
  confirming:      { text: 'Payment detected — confirming', color: 'text-blue-500', pulse: true },
  confirmed:       { text: 'Confirmed — settling', color: 'text-blue-500', pulse: true },
  sending:         { text: 'Settlement in progress', color: 'text-blue-500', pulse: true },
  finished:        { text: 'Payment complete', color: 'text-emerald-500', pulse: false },
  partially_paid:  { text: 'Partial payment — contact support', color: 'text-orange-500', pulse: false },
  failed:          { text: 'Payment failed', color: 'text-red-500', pulse: false },
  expired:         { text: 'Payment expired', color: 'text-red-500', pulse: false },
  refunded:        { text: 'Refunded', color: 'text-red-500', pulse: false },
};

const DepositPage = () => {
  const { theme } = useTheme();
  const { user, isLoggedIn, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);      // 1 amount, 2 coin picker, 3 pay, 4 done
  const [amount, setAmount] = useState('');
  const [coin, setCoin] = useState(null);   // { code, name, network }
  const [coins, setCoins] = useState([]);
  const [loadingCoins, setLoadingCoins] = useState(false);
  const [coinQuery, setCoinQuery] = useState('');

  const [creating, setCreating] = useState(false);
  const [payment, setPayment] = useState(null); // response from /store/nowpayments/create
  const [statusResp, setStatusResp] = useState(null);
  const [polling, setPolling] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  const isDark = theme !== 'light';

  useEffect(() => {
    if (!isLoggedIn) navigate('/store/login');
  }, [isLoggedIn, navigate]);

  const loadCoins = useCallback(async () => {
    setLoadingCoins(true);
    try {
      const r = await axios.get(`${API_URL}/api/nowpayments/currencies`);
      const list = r.data?.currencies || [];
      setCoins(list);
    } catch (e) {
      toast.error('Could not load currencies');
    } finally {
      setLoadingCoins(false);
    }
  }, []);

  useEffect(() => { if (step === 2 && coins.length === 0) loadCoins(); }, [step, coins.length, loadCoins]);

  const quickAmounts = [100, 200, 500, 1000, 2000, 5000];

  const handleCopy = (value, key = 'default') => {
    const doCopy = () => {
      setCopiedKey(key);
      toast.success('Copied');
      setTimeout(() => setCopiedKey(''), 1500);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(value).then(doCopy).catch(() => fallbackCopy(value, doCopy));
    } else {
      fallbackCopy(value, doCopy);
    }
  };
  const fallbackCopy = (text, onDone) => {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
    document.body.appendChild(ta); ta.focus(); ta.select();
    try { document.execCommand('copy'); onDone(); } catch { toast.error('Copy failed'); }
    document.body.removeChild(ta);
  };

  // ---------- Sorted coin list with search + popular at top ----------
  const filteredCoins = (() => {
    const q = coinQuery.trim().toLowerCase();
    const list = q
      ? coins.filter(c => c.code.includes(q) || (c.name || '').toLowerCase().includes(q))
      : coins;
    if (q) return list;
    const popularSet = new Set(POPULAR);
    const popular = POPULAR.map(code => list.find(c => c.code === code)).filter(Boolean);
    const rest = list.filter(c => !popularSet.has(c.code));
    return [...popular, ...rest];
  })();

  const createPayment = async () => {
    if (!user?.id) return toast.error('Please log in first');
    if (!coin) return toast.error('Pick a coin first');
    setCreating(true); setPayment(null); setStatusResp(null);
    try {
      const r = await axios.post(`${API_URL}/api/store/nowpayments/create`, {
        user_id: user.id,
        amount_bdt: parseFloat(amount),
        pay_currency: coin.code,
      });
      setPayment(r.data);
      setStep(3);
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Could not create payment');
    } finally {
      setCreating(false);
    }
  };

  // ---------- Poll payment status every 15s once step 3 starts ----------
  useEffect(() => {
    if (step !== 3 || !payment?.payment_id) return;
    let cancelled = false;
    const doCheck = async () => {
      setPolling(true);
      try {
        const r = await axios.get(`${API_URL}/api/store/nowpayments/status/${payment.payment_id}`);
        if (cancelled) return;
        setStatusResp(r.data);
        if (r.data?.status === 'finished') {
          setStep(4);
          if (refreshUser) refreshUser();
        }
      } catch {
        /* silent */
      } finally {
        if (!cancelled) setPolling(false);
      }
    };
    doCheck();
    const t = setInterval(doCheck, 15000);
    return () => { cancelled = true; clearInterval(t); };
  }, [step, payment?.payment_id, refreshUser]);

  const status = statusResp?.status || payment?.status || 'waiting';
  const statusMeta = STATUS_LABEL[status] || STATUS_LABEL.waiting;

  if (!isLoggedIn) return null;

  return (
    <div className={isDark ? 'min-h-screen bg-gray-950' : 'min-h-screen bg-gray-100'}>
      <div className="max-w-lg mx-auto">
        {/* Header */}
        <div className={`sticky top-0 z-10 px-4 py-4 flex items-center justify-between ${isDark ? 'bg-gray-950' : 'bg-gray-100'}`}>
          <button
            onClick={() => (step > 1 ? setStep(step - 1) : navigate('/store/wallet'))}
            className={`p-2 -ml-2 ${isDark ? 'text-white' : 'text-gray-800'}`}
            data-testid="deposit-back-btn"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>Add Money (Crypto)</h1>
          <div className="w-10" />
        </div>

        {/* Progress */}
        <div className="px-4 mb-6">
          <div className="flex items-center justify-between">
            {[1, 2, 3, 4].map(s => (
              <div key={s} className="flex items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  step >= s ? 'bg-emerald-500 text-white' : isDark ? 'bg-gray-800 text-gray-500' : 'bg-gray-200 text-gray-500'
                }`}>{step > s ? <Check className="h-4 w-4" /> : s}</div>
                {s < 4 && <div className={`w-12 sm:w-16 h-1 mx-1 ${step > s ? 'bg-emerald-500' : isDark ? 'bg-gray-800' : 'bg-gray-200'}`} />}
              </div>
            ))}
          </div>
          <div className="flex justify-between mt-2 text-xs">
            {['Amount', 'Coin', 'Pay', 'Done'].map((lbl, i) => (
              <span key={lbl} className={step >= i + 1 ? 'text-emerald-500' : isDark ? 'text-gray-600' : 'text-gray-400'}>{lbl}</span>
            ))}
          </div>
        </div>

        <AnimatePresence mode="wait">
          {/* ---------- STEP 1: Amount ---------- */}
          {step === 1 && (
            <motion.div key="s1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="px-4">
              <div className={`rounded-3xl p-6 shadow-sm ${isDark ? 'bg-gray-900' : 'bg-white'}`}>
                <h2 className={`text-lg font-semibold mb-4 ${isDark ? 'text-white' : 'text-gray-900'}`}>Enter Amount</h2>
                <div className="relative mb-6">
                  <span className={`absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>৳</span>
                  <input
                    type="number"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    placeholder="0"
                    data-testid="deposit-amount-input"
                    className={`w-full pl-12 pr-4 py-4 text-3xl font-bold rounded-2xl border-2 focus:outline-none focus:border-emerald-500 ${
                      isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                    }`}
                  />
                </div>
                <p className={`text-sm mb-3 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Quick select</p>
                <div className="grid grid-cols-3 gap-2 mb-6">
                  {quickAmounts.map(a => (
                    <button
                      key={a}
                      onClick={() => setAmount(a.toString())}
                      className={`py-3 rounded-xl font-medium transition-colors ${
                        amount === a.toString()
                          ? 'bg-emerald-500 text-white'
                          : isDark ? 'bg-gray-800 text-gray-300 hover:bg-gray-700' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                      data-testid={`quick-amount-${a}`}
                    >৳{a}</button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    if (!amount || parseFloat(amount) < 50) return toast.error('Minimum deposit is ৳50');
                    setStep(2);
                  }}
                  className="w-full py-4 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl transition-colors"
                  data-testid="deposit-continue-to-coin"
                >Continue</button>
              </div>
            </motion.div>
          )}

          {/* ---------- STEP 2: Coin picker ---------- */}
          {step === 2 && (
            <motion.div key="s2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="px-4">
              <div className={`rounded-3xl p-6 shadow-sm ${isDark ? 'bg-gray-900' : 'bg-white'}`}>
                <h2 className={`text-lg font-semibold mb-1 ${isDark ? 'text-white' : 'text-gray-900'}`}>Pick a Cryptocurrency</h2>
                <p className={`text-sm mb-4 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                  Amount: <span className="font-semibold text-emerald-500">৳{amount}</span>
                </p>

                {/* Search */}
                <div className="relative mb-3">
                  <Search className={`h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-gray-500' : 'text-gray-400'}`} />
                  <input
                    type="text"
                    value={coinQuery}
                    onChange={e => setCoinQuery(e.target.value)}
                    placeholder="Search coin (e.g. USDT, BTC, TRX)…"
                    className={`w-full pl-10 pr-3 py-2.5 rounded-xl border-2 text-sm focus:outline-none focus:border-emerald-500 ${
                      isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'
                    }`}
                    data-testid="coin-search-input"
                  />
                </div>

                {loadingCoins ? (
                  <div className="py-12 flex items-center justify-center">
                    <Loader2 className="animate-spin h-6 w-6 text-emerald-500" />
                  </div>
                ) : (
                  <div className="max-h-96 overflow-y-auto -mx-1 px-1 space-y-2" data-testid="coin-list">
                    {!coinQuery && (
                      <p className={`text-xs uppercase tracking-wider font-semibold mt-2 mb-1 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>Popular</p>
                    )}
                    {filteredCoins.slice(0, 200).map((c, idx) => {
                      const meta = COIN_META[c.code];
                      const active = coin?.code === c.code;
                      return (
                        <button
                          key={c.code}
                          onClick={() => setCoin(c)}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border-2 transition-colors text-left ${
                            active
                              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20'
                              : isDark ? 'border-gray-800 bg-gray-800 hover:bg-gray-700' : 'border-gray-100 bg-gray-50 hover:bg-gray-100'
                          }`}
                          data-testid={`coin-${c.code}`}
                        >
                          <span className="text-lg w-6 text-center">{meta?.emoji || '🪙'}</span>
                          <div className="flex-1 min-w-0">
                            <div className={`font-semibold text-sm ${isDark ? 'text-white' : 'text-gray-900'}`}>
                              {meta?.label || c.name || c.code.toUpperCase()}
                            </div>
                            <div className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'} truncate`}>
                              {meta?.network || c.network || c.code.toUpperCase()}
                            </div>
                          </div>
                          <span className={`text-[10px] font-mono ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>{c.code.toUpperCase()}</span>
                        </button>
                      );
                    })}
                    {filteredCoins.length === 0 && (
                      <p className={`py-8 text-center text-sm ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>No coins match &quot;{coinQuery}&quot;</p>
                    )}
                  </div>
                )}

                <button
                  onClick={createPayment}
                  disabled={!coin || creating}
                  className={`w-full mt-5 py-4 font-semibold rounded-xl transition-colors ${
                    !coin || creating
                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                      : 'bg-emerald-500 hover:bg-emerald-600 text-white'
                  }`}
                  data-testid="create-payment-btn"
                >
                  {creating ? <><Loader2 className="inline animate-spin h-5 w-5 mr-2" /> Creating…</> : coin ? `Pay with ${(COIN_META[coin.code]?.label || coin.code).toUpperCase()}` : 'Select a coin'}
                </button>
              </div>
            </motion.div>
          )}

          {/* ---------- STEP 3: Payment instructions ---------- */}
          {step === 3 && payment && (
            <motion.div key="s3" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="px-4">
              <div className={`rounded-3xl p-6 shadow-sm ${isDark ? 'bg-gray-900' : 'bg-white'}`}>
                {/* Status pill */}
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <div className={`w-2.5 h-2.5 rounded-full ${statusMeta.pulse ? 'animate-pulse' : ''} ${
                      status === 'finished' ? 'bg-emerald-500' :
                      status === 'failed' || status === 'expired' ? 'bg-red-500' :
                      status === 'confirming' || status === 'confirmed' || status === 'sending' ? 'bg-blue-500' :
                      'bg-amber-500'
                    }`} />
                    <span className={`text-sm font-semibold ${statusMeta.color}`}>{statusMeta.text}</span>
                    {polling && <Loader2 className="animate-spin h-3 w-3 text-gray-400" />}
                  </div>
                  <button
                    onClick={async () => {
                      setPolling(true);
                      try {
                        const r = await axios.get(`${API_URL}/api/store/nowpayments/status/${payment.payment_id}`);
                        setStatusResp(r.data);
                        if (r.data.status === 'finished') { setStep(4); refreshUser?.(); }
                      } finally { setPolling(false); }
                    }}
                    disabled={polling}
                    className={`p-1.5 rounded-lg ${isDark ? 'hover:bg-gray-800' : 'hover:bg-gray-100'}`}
                    title="Refresh status"
                  >
                    <RefreshCw className={`h-4 w-4 ${polling ? 'animate-spin' : ''} ${isDark ? 'text-gray-400' : 'text-gray-500'}`} />
                  </button>
                </div>

                <h2 className={`text-xl font-bold mb-1 ${isDark ? 'text-white' : 'text-gray-900'}`}>Send Crypto Payment</h2>
                <p className={`text-sm mb-5 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                  Deposit <span className="font-semibold text-emerald-500">৳{payment.amount_bdt}</span>
                  {' '}(≈ ${payment.amount_usd})
                </p>

                {/* Pay amount */}
                <div className={`rounded-2xl p-4 mb-3 ${isDark ? 'bg-gray-800' : 'bg-emerald-50 border border-emerald-100'}`}>
                  <div className={`text-xs uppercase tracking-wider font-semibold mb-1 ${isDark ? 'text-gray-400' : 'text-emerald-700'}`}>
                    Send exactly
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className={`text-2xl font-black ${isDark ? 'text-white' : 'text-gray-900'} break-all`}>
                      {payment.pay_amount} <span className="text-emerald-500 text-lg">{(payment.pay_currency || '').toUpperCase()}</span>
                    </div>
                    <button
                      onClick={() => handleCopy(String(payment.pay_amount), 'amount')}
                      className={`p-2 rounded-lg flex-shrink-0 ${isDark ? 'bg-gray-700 hover:bg-gray-600' : 'bg-white hover:bg-gray-100'}`}
                    >
                      {copiedKey === 'amount' ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Address */}
                <div className={`rounded-2xl p-4 mb-3 ${isDark ? 'bg-gray-800' : 'bg-gray-50 border border-gray-100'}`}>
                  <div className={`text-xs uppercase tracking-wider font-semibold mb-1 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                    To this address
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <div className={`font-mono text-sm break-all ${isDark ? 'text-white' : 'text-gray-900'}`} data-testid="pay-address">
                      {payment.pay_address}
                    </div>
                    <button
                      onClick={() => handleCopy(payment.pay_address, 'address')}
                      className={`p-2 rounded-lg flex-shrink-0 ${isDark ? 'bg-gray-700 hover:bg-gray-600' : 'bg-white hover:bg-gray-200'}`}
                    >
                      {copiedKey === 'address' ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Memo / tag */}
                {payment.payin_extra_id && (
                  <div className={`rounded-2xl p-4 mb-3 ${isDark ? 'bg-amber-900/20 border border-amber-800' : 'bg-amber-50 border border-amber-200'}`}>
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 text-amber-500 flex-shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <div className={`text-xs uppercase tracking-wider font-semibold mb-1 ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                          Memo / Tag (required)
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className={`font-mono text-sm break-all ${isDark ? 'text-amber-100' : 'text-amber-900'}`}>
                            {payment.payin_extra_id}
                          </div>
                          <button
                            onClick={() => handleCopy(payment.payin_extra_id, 'memo')}
                            className={`p-2 rounded-lg flex-shrink-0 ${isDark ? 'bg-amber-800/50 hover:bg-amber-800' : 'bg-white hover:bg-amber-100'}`}
                          >
                            {copiedKey === 'memo' ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Deposit instructions */}
                <div className={`rounded-2xl p-4 mb-4 ${isDark ? 'bg-blue-900/20 border border-blue-800' : 'bg-blue-50 border border-blue-200'}`}>
                  <p className={`text-sm font-semibold mb-2 ${isDark ? 'text-blue-200' : 'text-blue-900'}`}>How to deposit:</p>
                  <ol className={`text-xs space-y-1.5 list-decimal list-inside ${isDark ? 'text-blue-100' : 'text-blue-800'}`}>
                    <li>Copy the address (and memo, if shown) above.</li>
                    <li>Open your crypto wallet or exchange (Binance, Trust Wallet, MetaMask, etc.).</li>
                    <li>Send <strong>exactly {payment.pay_amount} {(payment.pay_currency || '').toUpperCase()}</strong> on the <strong>{COIN_META[payment.pay_currency]?.network || (payment.pay_currency || '').toUpperCase()}</strong> network.</li>
                    <li>Sending less will delay or fail your deposit. Sending on the wrong network = loss of funds.</li>
                    <li>Wait 1–2 on-chain confirmations. Your ৳{payment.amount_bdt} balance auto-credits — no action needed here.</li>
                  </ol>
                </div>

                {/* Order ref */}
                <div className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'} text-center`}>
                  Order ID: <span className="font-mono">{payment.order_id}</span>
                </div>
              </div>
            </motion.div>
          )}

          {/* ---------- STEP 4: Done ---------- */}
          {step === 4 && (
            <motion.div key="s4" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="px-4">
              <div className={`rounded-3xl p-8 shadow-sm text-center ${isDark ? 'bg-gray-900' : 'bg-white'}`}>
                <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-emerald-100 flex items-center justify-center">
                  <CheckCircle2 className="h-10 w-10 text-emerald-500" />
                </div>
                <h2 className={`text-xl font-bold mb-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>Deposit Confirmed!</h2>
                <p className={`mb-6 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                  <span className="font-semibold text-emerald-500">৳{payment?.amount_bdt}</span> has been credited to your wallet.
                </p>
                <div className={`p-4 rounded-xl mb-6 text-left space-y-2 text-sm ${isDark ? 'bg-gray-800' : 'bg-gray-50'}`}>
                  <div className="flex justify-between">
                    <span className={isDark ? 'text-gray-400' : 'text-gray-500'}>Amount</span>
                    <span className={`font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>৳{payment?.amount_bdt}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={isDark ? 'text-gray-400' : 'text-gray-500'}>Coin</span>
                    <span className={`font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>{(payment?.pay_currency || '').toUpperCase()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={isDark ? 'text-gray-400' : 'text-gray-500'}>Payment ID</span>
                    <span className={`font-mono text-xs ${isDark ? 'text-white' : 'text-gray-900'}`}>{payment?.payment_id}</span>
                  </div>
                </div>
                <div className="space-y-3">
                  <button
                    onClick={() => navigate('/store/wallet')}
                    className="w-full py-4 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl transition-colors"
                  >Back to Wallet</button>
                  <button
                    onClick={() => { setStep(1); setAmount(''); setCoin(null); setPayment(null); setStatusResp(null); }}
                    className={`w-full py-4 font-semibold rounded-xl transition-colors ${
                      isDark ? 'bg-gray-800 hover:bg-gray-700 text-gray-300' : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                    }`}
                  >Deposit More</button>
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

import { Link } from 'react-router-dom';
import StoreNavbar from '../../components/store/StoreNavbar';
import StoreFooter from '../../components/store/StoreFooter';
import { useTheme } from '../../context/ThemeContext';
import { Chrome, Download, Cookie, ShoppingBag, ShieldCheck, Zap } from 'lucide-react';

const EXTENSION_ZIP = `${process.env.REACT_APP_BACKEND_URL}/extension/ai-bazaar-extension.zip`;

export default function ExtensionPage() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const surface = isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200';
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const heading = isDark ? 'text-white' : 'text-slate-900';

  return (
    <div className={`min-h-screen ${isDark ? 'bg-slate-950' : 'bg-slate-50'}`}>
      <StoreNavbar />

      {/* Hero */}
      <section className={`${isDark ? 'bg-slate-900' : 'bg-white'} border-b ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid md:grid-cols-2 gap-10 items-center">
          <div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-sm bg-[#ea580c]/10 text-[#ea580c] text-xs font-bold uppercase tracking-wider mb-4">
              <Zap className="h-3 w-3" /> New — Free
            </span>
            <h1 className={`text-4xl sm:text-5xl font-extrabold ${heading} leading-tight mb-4`}>
              AI Bazaar<br />Browser Extension
            </h1>
            <p className={`text-base ${muted} leading-relaxed mb-6`}>
              Inject your purchased cookies with one click. Browse the whole store from a
              tiny popup. Works on Chrome, Edge, Brave, and Firefox.
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href={EXTENSION_ZIP}
                download
                data-testid="download-extension-btn"
                className="inline-flex items-center gap-2 bg-[#ea580c] hover:bg-[#c2410c] text-white px-6 py-3 rounded-sm font-semibold text-sm uppercase tracking-wide transition-colors"
              >
                <Download className="h-4 w-4" />
                Download Extension (.zip)
              </a>
              <a
                href="#install-steps"
                className={`inline-flex items-center gap-2 px-6 py-3 rounded-sm font-semibold text-sm uppercase tracking-wide border ${isDark ? 'border-slate-700 text-slate-200 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'} transition-colors`}
              >
                How to install
              </a>
            </div>
            <p className={`text-xs ${muted} mt-4`}>Version 1.0.0 · ~37 KB · Chrome / Edge / Brave / Firefox</p>
          </div>
          <div className={`${surface} border rounded-sm p-6 shadow-md`}>
            <div className="flex items-center gap-2 mb-4">
              <div className="flex gap-1">
                <span className="w-3 h-3 rounded-full bg-red-400"></span>
                <span className="w-3 h-3 rounded-full bg-amber-400"></span>
                <span className="w-3 h-3 rounded-full bg-emerald-400"></span>
              </div>
              <span className={`text-xs ${muted} ml-2 font-mono`}>chrome://extensions</span>
            </div>
            <img
              src="/images/logo.jpg"
              alt="Extension preview"
              className="w-16 h-16 rounded-sm mb-4"
            />
            <div className={`text-lg font-bold ${heading}`}>AI Bazaar Companion</div>
            <div className={`text-sm ${muted} mb-4`}>Browse the store & inject cookies</div>
            <div className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-sm bg-[#10b981]/10 text-[#10b981] font-semibold`}>
              <ShieldCheck className="h-3 w-3" /> Safe · Open-source
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <h2 className={`text-2xl font-bold ${heading} mb-8`}>What it does</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {[
            {
              icon: Cookie,
              title: 'One-click cookie injection',
              body: 'Buy a Freepik, Netflix, or ChatGPT cookie account. Click "Inject Cookies" — the extension sets every cookie at the right domain and opens the site logged in.',
            },
            {
              icon: ShoppingBag,
              title: 'Full store in a popup',
              body: 'All live products, prices and stock — right in your toolbar. Search, filter, click a card to open the full product page in a new tab.',
            },
            {
              icon: ShieldCheck,
              title: 'Nothing shady',
              body: 'Cookies are set via the browser\'s official API. Your login token is stored locally in the extension only — no third-party servers, no clipboard hijacking.',
            },
          ].map((f, i) => (
            <div key={i} className={`${surface} border rounded-sm p-5`}>
              <div className="w-10 h-10 rounded-sm bg-[#0f4c81] flex items-center justify-center mb-3">
                <f.icon className="h-5 w-5 text-white" />
              </div>
              <h3 className={`font-bold ${heading} mb-2`}>{f.title}</h3>
              <p className={`text-sm ${muted} leading-relaxed`}>{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Install steps */}
      <section id="install-steps" className={`${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'} border-y`}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <h2 className={`text-2xl font-bold ${heading} mb-2`}>Install in 30 seconds</h2>
          <p className={`text-sm ${muted} mb-8`}>Chrome / Edge / Brave · Firefox has slightly different steps</p>

          <ol className="space-y-4">
            {[
              { t: 'Download the ZIP', b: 'Click the orange button above. It saves ai-bazaar-extension.zip to your Downloads folder.' },
              { t: 'Unzip it anywhere', b: 'Right-click → Extract All (Windows) or double-click (Mac). Move the folder somewhere you won\'t delete it — the extension needs to keep pointing to that folder.' },
              { t: 'Open chrome://extensions', b: 'Paste chrome://extensions into a new tab. On Edge use edge://extensions. On Firefox use about:debugging#/runtime/this-firefox.' },
              { t: 'Enable Developer mode', b: 'Toggle the switch in the top-right corner of that page.' },
              { t: 'Click "Load unpacked"', b: 'Select the unzipped folder. The AI Bazaar icon appears in your toolbar — pin it for easy access.' },
              { t: 'Log in inside the popup', b: 'Click the icon → Account tab → enter your AI Bazaar email and password. Done!' },
            ].map((s, i) => (
              <li key={i} className={`${surface} border rounded-sm p-4 flex gap-4 items-start`}>
                <div className="w-8 h-8 rounded-sm bg-[#ea580c] text-white font-bold flex items-center justify-center flex-shrink-0">
                  {i + 1}
                </div>
                <div>
                  <div className={`font-bold ${heading}`}>{s.t}</div>
                  <div className={`text-sm ${muted} mt-1`}>{s.b}</div>
                </div>
              </li>
            ))}
          </ol>

          <div className={`mt-8 p-4 rounded-sm border-l-4 border-[#ea580c] ${isDark ? 'bg-slate-800' : 'bg-orange-50'}`}>
            <p className={`text-sm ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
              <strong>⚠️ Why not one-click install?</strong> Chrome, Firefox and Edge blocked auto-install from websites in 2018 for security. Every extension has to be side-loaded like this — even the big ones (LastPass, MetaMask, Grammarly all did it this way before publishing to the store).
            </p>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 text-center">
        <h2 className={`text-2xl font-bold ${heading} mb-4`}>Ready to install?</h2>
        <a
          href={EXTENSION_ZIP}
          download
          className="inline-flex items-center gap-2 bg-[#ea580c] hover:bg-[#c2410c] text-white px-8 py-4 rounded-sm font-bold uppercase tracking-wider transition-colors"
        >
          <Chrome className="h-5 w-5" />
          Download for Chrome / Edge / Firefox
        </a>
        <p className={`text-xs ${muted} mt-3`}>
          Prefer the source code? <Link to="/store" className="underline">Contact support</Link>
        </p>
      </section>

      <StoreFooter />
    </div>
  );
}

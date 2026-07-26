import { Link, useLocation } from "react-router-dom";
import { 
  LayoutDashboard, 
  Package, 
  ShoppingBag, 
  Users, 
  Wallet, 
  MessageSquare, 
  Settings,
  LogOut,
  Bot,
  Menu,
  X,
  Cloud,
  Hash,
  Store,
  Images,
  FolderOpen,
  Tags,
  Truck,
  UserCheck,
  UserPlus
} from "lucide-react";
import { Button } from "./ui/button";
import { useState, useEffect } from "react";
import { Sheet, SheetContent, SheetTrigger } from "./ui/sheet";
import axios from "axios";

const API_URL = process.env.REACT_APP_BACKEND_URL;

const navItems = [
  { path: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { path: "/admin/sliders", label: "Hero Sliders", icon: Images },
  { path: "/admin/categories", label: "Categories", icon: Tags },
  { path: "/admin/store-products", label: "Products", icon: FolderOpen },
  { path: "/admin/manual-orders", label: "Manual Orders", icon: Truck, showBadge: true },
  { path: "/admin/sellers", label: "Sellers", icon: UserCheck, showSellerBadge: true },
  { path: "/admin/reseller-applications", label: "Reseller Apps", icon: UserPlus, showResellerBadge: true },
  { path: "/admin/stock", label: "Cookie Stock", icon: Package },
  { path: "/admin/cloud-upload", label: "Cloud Upload", icon: Cloud },
  { path: "/admin/bases", label: "Base Management", icon: Hash },
  { path: "/admin/products", label: "Pricing", icon: ShoppingBag },
  { path: "/admin/users", label: "Users", icon: Users },
  { path: "/admin/deposits", label: "Deposits", icon: Wallet },
  { path: "/admin/support", label: "Support", icon: MessageSquare },
  { path: "/admin/settings", label: "Settings", icon: Settings },
];

export default function Layout({ children, onLogout }) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [manualOrdersCount, setManualOrdersCount] = useState(0);
  const [sellerApplicationsCount, setSellerApplicationsCount] = useState(0);
  const [resellerApplicationsCount, setResellerApplicationsCount] = useState(0);

  // Fetch manual orders count
  useEffect(() => {
    const fetchCount = async () => {
      try {
        const [ordersRes, sellersRes, resellersRes] = await Promise.all([
          axios.get(`${API_URL}/api/admin/manual-orders/count`),
          axios.get(`${API_URL}/api/admin/seller-applications/count`),
          axios.get(`${API_URL}/api/admin/reseller-applications/count`)
        ]);
        setManualOrdersCount(ordersRes.data.count || 0);
        setSellerApplicationsCount(sellersRes.data.count || 0);
        setResellerApplicationsCount(resellersRes.data.count || 0);
      } catch (error) {
        console.error('Error fetching counts:', error);
      }
    };
    fetchCount();
    const interval = setInterval(fetchCount, 30000);
    return () => clearInterval(interval);
  }, []);

  const NavContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-zinc-800 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-mono font-bold text-zinc-100 tracking-tight">Ai Bazaar</h1>
            <p className="text-xs text-zinc-500">Admin Panel</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path || 
            (item.path === "/admin" && location.pathname === "/admin/");
          const Icon = item.icon;
          const showBadge = item.showBadge && manualOrdersCount > 0;
          const showSellerBadge = item.showSellerBadge && sellerApplicationsCount > 0;
          const showResellerBadge = item.showResellerBadge && resellerApplicationsCount > 0;
          
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 ${
                isActive
                  ? "bg-indigo-600/20 text-indigo-400 border border-indigo-500/30"
                  : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
              }`}
              data-testid={`nav-${item.label.toLowerCase()}`}
            >
              <Icon className="w-4 h-4" />
              <span className="font-medium text-sm flex-1">{item.label}</span>
              {showBadge && (
                <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-amber-500 text-black">
                  {manualOrdersCount}
                </span>
              )}
              {showSellerBadge && (
                <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-emerald-500 text-black">
                  {sellerApplicationsCount}
                </span>
              )}
              {showResellerBadge && (
                <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-violet-500 text-white">
                  {resellerApplicationsCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-zinc-800 flex-shrink-0">
        <Button
          variant="ghost"
          onClick={onLogout}
          className="w-full justify-start text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 h-10"
          data-testid="logout-button"
        >
          <LogOut className="w-4 h-4 mr-3" />
          Logout
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-zinc-950">
      {/* Desktop Sidebar */}
      <aside className="fixed left-0 top-0 h-full w-64 border-r border-zinc-800 bg-zinc-950/50 backdrop-blur-xl hidden lg:block">
        <NavContent />
      </aside>

      {/* Mobile Header */}
      <header className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-zinc-950/90 backdrop-blur-xl border-b border-zinc-800 z-40 flex items-center justify-between px-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
            <Bot className="w-4 h-4 text-white" />
          </div>
          <span className="font-mono font-bold text-zinc-100">Ai Bazaar</span>
        </div>
        
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="text-zinc-400" data-testid="mobile-menu-trigger">
              <Menu className="w-6 h-6" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-64 p-0 bg-zinc-950 border-zinc-800 overflow-hidden flex flex-col">
            <NavContent />
          </SheetContent>
        </Sheet>
      </header>

      {/* Main Content */}
      <main className="lg:ml-64 min-h-screen pt-16 lg:pt-0">
        <div className="p-3 sm:p-4 lg:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}

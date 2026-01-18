import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { 
  Users, 
  Package, 
  Wallet, 
  MessageSquare,
  DollarSign,
  TrendingUp,
  Bot,
  Play,
  Square,
  RefreshCw
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Dashboard() {
  const [stats, setStats] = useState({
    total_users: 0,
    total_stock: 0,
    sold_stock: 0,
    pending_deposits: 0,
    open_tickets: 0,
    total_revenue_bdt: 0,
    total_revenue_usd: 0
  });
  const [botStatus, setBotStatus] = useState({ running: false, username: "" });
  const [loading, setLoading] = useState(true);
  const [botLoading, setBotLoading] = useState(false);

  const fetchStats = async () => {
    try {
      const response = await axios.get(`${API}/admin/stats`);
      setStats(response.data);
    } catch (error) {
      console.error("Failed to fetch stats:", error);
    }
  };

  const fetchBotStatus = async () => {
    try {
      const response = await axios.get(`${API}/bot/status`);
      setBotStatus({
        running: response.data.running === true,
        username: response.data.username || ""
      });
    } catch (error) {
      console.error("Failed to fetch bot status:", error);
      setBotStatus({ running: false, username: "" });
    }
  };

  const toggleBot = async () => {
    setBotLoading(true);
    try {
      if (botStatus.running) {
        await axios.post(`${API}/bot/stop`);
        toast.success("Bot stopped");
      } else {
        await axios.post(`${API}/bot/start`);
        toast.success("Bot started");
      }
      await fetchBotStatus();
    } catch (error) {
      toast.error("Failed to toggle bot");
    } finally {
      setBotLoading(false);
    }
  };

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([fetchStats(), fetchBotStatus()]);
      setLoading(false);
    };
    loadData();
  }, []);

  const statCards = [
    { label: "Total Users", value: stats.total_users, icon: Users, color: "indigo" },
    { label: "Available Stock", value: stats.total_stock, icon: Package, color: "emerald" },
    { label: "Sold Accounts", value: stats.sold_stock, icon: TrendingUp, color: "amber" },
    { label: "Pending Deposits", value: stats.pending_deposits, icon: Wallet, color: "rose" },
    { label: "Open Tickets", value: stats.open_tickets, icon: MessageSquare, color: "cyan" },
    { label: "Revenue (BDT)", value: `৳${stats.total_revenue_bdt.toLocaleString()}`, icon: DollarSign, color: "green" },
  ];

  const colorClasses = {
    indigo: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
    emerald: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    amber: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    rose: "bg-rose-500/10 text-rose-400 border-rose-500/20",
    cyan: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
    green: "bg-green-500/10 text-green-400 border-green-500/20",
  };

  return (
    <div className="space-y-8" data-testid="dashboard">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-mono font-bold text-zinc-100 tracking-tight">Dashboard</h1>
          <p className="text-zinc-500 mt-1">Welcome to AI Cookies Admin Panel</p>
        </div>
        
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => { fetchStats(); fetchBotStatus(); }}
            className="border-zinc-700 text-zinc-400 hover:text-zinc-100"
            data-testid="refresh-stats"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Bot Status Card */}
      <Card className="bg-zinc-900/50 border-zinc-800" data-testid="bot-status-card">
        <CardContent className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className={`w-14 h-14 rounded-xl flex items-center justify-center ${
                botStatus.running ? "bg-emerald-500/20" : "bg-zinc-800"
              }`}>
                <Bot className={`w-7 h-7 ${botStatus.running ? "text-emerald-400" : "text-zinc-500"}`} />
              </div>
              <div>
                <h3 className="font-mono font-semibold text-zinc-100">Telegram Bot</h3>
                <p className="text-sm text-zinc-500">
                  {botStatus.running 
                    ? `@${botStatus.username} is active` 
                    : "Bot is not running"}
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border ${
                botStatus.running ? "badge-success" : "badge-error"
              }`}>
                <span className={`w-2 h-2 rounded-full ${botStatus.running ? "bg-emerald-500" : "bg-rose-500"}`} />
                {botStatus.running ? "Running" : "Stopped"}
              </span>
              
              <Button
                onClick={toggleBot}
                disabled={botLoading}
                className={botStatus.running 
                  ? "bg-rose-600 hover:bg-rose-700" 
                  : "bg-emerald-600 hover:bg-emerald-700"
                }
                data-testid="toggle-bot-button"
              >
                {botLoading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : botStatus.running ? (
                  <>
                    <Square className="w-4 h-4 mr-2" />
                    Stop Bot
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 mr-2" />
                    Start Bot
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {statCards.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <Card 
              key={index} 
              className="bg-zinc-900/50 border-zinc-800 hover:border-zinc-700 transition-colors"
              data-testid={`stat-${stat.label.toLowerCase().replace(/\s+/g, '-')}`}
            >
              <CardContent className="p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-zinc-500 text-sm">{stat.label}</p>
                    <p className="text-3xl font-mono font-bold text-zinc-100 mt-2">
                      {loading ? "..." : stat.value}
                    </p>
                  </div>
                  <div className={`p-3 rounded-lg border ${colorClasses[stat.color]}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Quick Actions */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardHeader>
          <CardTitle className="text-lg font-mono text-zinc-100">Quick Actions</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Button 
            variant="outline" 
            className="h-auto py-4 flex-col gap-2 border-zinc-700 hover:bg-zinc-800"
            onClick={() => window.location.href = '/stock'}
          >
            <Package className="w-5 h-5 text-indigo-400" />
            <span className="text-zinc-300">Upload Stock</span>
          </Button>
          <Button 
            variant="outline" 
            className="h-auto py-4 flex-col gap-2 border-zinc-700 hover:bg-zinc-800"
            onClick={() => window.location.href = '/deposits'}
          >
            <Wallet className="w-5 h-5 text-emerald-400" />
            <span className="text-zinc-300">View Deposits</span>
          </Button>
          <Button 
            variant="outline" 
            className="h-auto py-4 flex-col gap-2 border-zinc-700 hover:bg-zinc-800"
            onClick={() => window.location.href = '/support'}
          >
            <MessageSquare className="w-5 h-5 text-amber-400" />
            <span className="text-zinc-300">Support Tickets</span>
          </Button>
          <Button 
            variant="outline" 
            className="h-auto py-4 flex-col gap-2 border-zinc-700 hover:bg-zinc-800"
            onClick={() => window.location.href = '/settings'}
          >
            <DollarSign className="w-5 h-5 text-rose-400" />
            <span className="text-zinc-300">Payment Settings</span>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

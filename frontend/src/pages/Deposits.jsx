import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import { 
  Wallet, 
  Check,
  X,
  RefreshCw,
  Eye,
  Clock,
  CheckCircle,
  XCircle
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Deposits() {
  const [deposits, setDeposits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(null);
  const [viewScreenshot, setViewScreenshot] = useState(null);
  const [screenshotData, setScreenshotData] = useState(null);

  const fetchDeposits = async () => {
    try {
      const response = await axios.get(`${API}/admin/deposits`);
      setDeposits(response.data);
    } catch (error) {
      toast.error("Failed to fetch deposits");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeposits();
  }, []);

  const handleApprove = async (depositId) => {
    setProcessing(depositId);
    try {
      await axios.post(`${API}/admin/deposits/${depositId}/approve`);
      toast.success("Deposit approved");
      fetchDeposits();
    } catch (error) {
      toast.error("Failed to approve deposit");
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (depositId) => {
    setProcessing(depositId);
    try {
      await axios.post(`${API}/admin/deposits/${depositId}/reject`);
      toast.success("Deposit rejected");
      fetchDeposits();
    } catch (error) {
      toast.error("Failed to reject deposit");
    } finally {
      setProcessing(null);
    }
  };

  const handleViewScreenshot = async (depositId) => {
    try {
      const response = await axios.get(`${API}/admin/deposits/${depositId}/screenshot`);
      setScreenshotData(response.data.screenshot);
      setViewScreenshot(depositId);
    } catch (error) {
      toast.error("No screenshot available");
    }
  };

  const pendingDeposits = deposits.filter(d => d.status === "pending");
  const approvedDeposits = deposits.filter(d => d.status === "approved");
  const rejectedDeposits = deposits.filter(d => d.status === "rejected");

  const DepositTable = ({ data, showActions = false }) => (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="border-zinc-800 hover:bg-transparent">
            <TableHead className="text-zinc-500">User</TableHead>
            <TableHead className="text-zinc-500">Amount</TableHead>
            <TableHead className="text-zinc-500">Method</TableHead>
            <TableHead className="text-zinc-500">Transaction ID</TableHead>
            <TableHead className="text-zinc-500">Status</TableHead>
            <TableHead className="text-zinc-500">Date</TableHead>
            <TableHead className="text-zinc-500 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} className="text-center py-8 text-zinc-500">
                No deposits found
              </TableCell>
            </TableRow>
          ) : (
            data.map((deposit) => (
              <TableRow key={deposit.id} className="border-zinc-800/50 hover:bg-zinc-800/30">
                <TableCell className="font-mono text-sm text-zinc-300">
                  @{deposit.username || deposit.user_telegram_id}
                </TableCell>
                <TableCell className="font-mono text-sm text-emerald-400">
                  {deposit.amount?.toFixed(2)} {deposit.currency}
                </TableCell>
                <TableCell>
                  <span className="badge-info px-2 py-1 rounded text-xs">
                    {deposit.payment_method}
                  </span>
                </TableCell>
                <TableCell className="font-mono text-xs text-zinc-400 max-w-[150px] truncate">
                  {deposit.transaction_id || "Screenshot"}
                </TableCell>
                <TableCell>
                  <span className={`px-2 py-1 rounded text-xs flex items-center gap-1 w-fit ${
                    deposit.status === "pending" ? "badge-warning" :
                    deposit.status === "approved" ? "badge-success" : "badge-error"
                  }`}>
                    {deposit.status === "pending" && <Clock className="w-3 h-3" />}
                    {deposit.status === "approved" && <CheckCircle className="w-3 h-3" />}
                    {deposit.status === "rejected" && <XCircle className="w-3 h-3" />}
                    {deposit.status}
                  </span>
                </TableCell>
                <TableCell className="font-mono text-xs text-zinc-500">
                  {deposit.created_at?.slice(0, 10)}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    {deposit.has_screenshot && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleViewScreenshot(deposit.id)}
                        className="text-zinc-400 hover:text-indigo-400"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                    )}
                    {showActions && deposit.status === "pending" && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleApprove(deposit.id)}
                          disabled={processing === deposit.id}
                          className="text-zinc-400 hover:text-emerald-400 hover:bg-emerald-500/10"
                          data-testid={`approve-deposit-${deposit.id}`}
                        >
                          <Check className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleReject(deposit.id)}
                          disabled={processing === deposit.id}
                          className="text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                          data-testid={`reject-deposit-${deposit.id}`}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="space-y-8" data-testid="deposits-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-mono font-bold text-zinc-100 tracking-tight">Deposits</h1>
          <p className="text-zinc-500 mt-1">Manage deposit requests</p>
        </div>
        
        <Button
          variant="outline"
          size="sm"
          onClick={fetchDeposits}
          className="border-zinc-700 text-zinc-400 hover:text-zinc-100"
        >
          <RefreshCw className="w-4 h-4 mr-2" />
          Refresh
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <Clock className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Pending</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">{pendingDeposits.length}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <CheckCircle className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Approved</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">{approvedDeposits.length}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20">
              <XCircle className="w-5 h-5 text-rose-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Rejected</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">{rejectedDeposits.length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Deposits Tabs */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardContent className="p-6">
          <Tabs defaultValue="pending" className="w-full">
            <TabsList className="bg-zinc-800 border-zinc-700 mb-6">
              <TabsTrigger value="pending" className="data-[state=active]:bg-amber-600">
                Pending ({pendingDeposits.length})
              </TabsTrigger>
              <TabsTrigger value="approved" className="data-[state=active]:bg-emerald-600">
                Approved ({approvedDeposits.length})
              </TabsTrigger>
              <TabsTrigger value="rejected" className="data-[state=active]:bg-rose-600">
                Rejected ({rejectedDeposits.length})
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="pending">
              <DepositTable data={pendingDeposits} showActions={true} />
            </TabsContent>
            
            <TabsContent value="approved">
              <DepositTable data={approvedDeposits} />
            </TabsContent>
            
            <TabsContent value="rejected">
              <DepositTable data={rejectedDeposits} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Screenshot Dialog */}
      <Dialog open={!!viewScreenshot} onOpenChange={() => setViewScreenshot(null)}>
        <DialogContent className="bg-zinc-900 border-zinc-800 max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-mono text-zinc-100">
              Payment Screenshot
            </DialogTitle>
          </DialogHeader>
          
          {screenshotData && (
            <div className="mt-4">
              <img 
                src={`data:image/png;base64,${screenshotData}`}
                alt="Payment screenshot"
                className="w-full rounded-lg"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Switch } from "../components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../components/ui/dialog";
import { 
  Users as UsersIcon, 
  Search,
  RefreshCw,
  Edit2,
  Wallet,
  Store,
  UserCheck,
  UserX
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Users() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editUser, setEditUser] = useState(null);
  const [newBalance, setNewBalance] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchUsers = async () => {
    try {
      const response = await axios.get(`${API}/admin/users`);
      setUsers(response.data);
    } catch (error) {
      toast.error("Failed to fetch users");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleEditBalance = (user) => {
    setEditUser(user);
    setNewBalance(user.balance.toString());
  };

  const handleSaveBalance = async () => {
    if (!editUser) return;
    setSaving(true);
    
    try {
      await axios.put(`${API}/admin/users/${editUser.telegram_id}/balance?balance=${parseFloat(newBalance)}`);
      toast.success("Balance updated");
      setEditUser(null);
      fetchUsers();
    } catch (error) {
      toast.error("Failed to update balance");
    } finally {
      setSaving(false);
    }
  };

  const toggleResellerStatus = async (user) => {
    try {
      await axios.put(`${API}/admin/users/${user.telegram_id}/reseller?is_reseller=${!user.is_reseller}`);
      toast.success(user.is_reseller ? "Reseller status revoked" : "User approved as reseller");
      fetchUsers();
    } catch (error) {
      toast.error("Failed to update reseller status");
    }
  };

  const filteredUsers = users.filter(user => 
    String(user.telegram_id || '').toLowerCase().includes(search.toLowerCase()) ||
    String(user.username || '').toLowerCase().includes(search.toLowerCase()) ||
    String(user.email || '').toLowerCase().includes(search.toLowerCase()) ||
    String(user.name || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalBalance = users.reduce((sum, user) => sum + (user.balance || 0), 0);
  const totalResellers = users.filter(u => u.is_reseller).length;

  return (
    <div className="space-y-8" data-testid="users-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-mono font-bold text-zinc-100 tracking-tight">Users</h1>
          <p className="text-zinc-500 mt-1">Manage user accounts, balances and reseller access</p>
        </div>
        
        <Button
          variant="outline"
          size="sm"
          onClick={fetchUsers}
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
            <div className="p-3 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
              <UsersIcon className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Total Users</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">{users.length}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <Wallet className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Total Balance (BDT)</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">৳{totalBalance.toLocaleString()}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <Store className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Approved Resellers</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">{totalResellers}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
        <Input
          placeholder="Search by username or telegram ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-10 bg-zinc-900 border-zinc-800 text-zinc-100"
          data-testid="search-users-input"
        />
      </div>

      {/* Users Table */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardHeader>
          <CardTitle className="text-lg font-mono text-zinc-100">All Users</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-8 text-zinc-500">Loading...</div>
          ) : filteredUsers.length === 0 ? (
            <div className="text-center py-8 text-zinc-500">
              <UsersIcon className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No users found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-zinc-800 hover:bg-transparent">
                    <TableHead className="text-zinc-500">Telegram ID</TableHead>
                    <TableHead className="text-zinc-500">Username</TableHead>
                    <TableHead className="text-zinc-500">Balance</TableHead>
                    <TableHead className="text-zinc-500">Currency</TableHead>
                    <TableHead className="text-zinc-500">Purchases</TableHead>
                    <TableHead className="text-zinc-500">Reseller</TableHead>
                    <TableHead className="text-zinc-500">Joined</TableHead>
                    <TableHead className="text-zinc-500 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUsers.map((user) => (
                    <TableRow key={user.telegram_id} className="border-zinc-800/50 hover:bg-zinc-800/30">
                      <TableCell className="font-mono text-sm text-zinc-300">{user.telegram_id}</TableCell>
                      <TableCell className="text-zinc-300">@{user.username || "N/A"}</TableCell>
                      <TableCell className="font-mono text-sm text-emerald-400">
                        {user.balance?.toFixed(2)} {user.currency}
                      </TableCell>
                      <TableCell>
                        <span className="badge-info px-2 py-1 rounded text-xs">
                          {user.currency}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-sm text-zinc-300">
                        {user.total_purchases || 0}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={user.is_reseller || false}
                            onCheckedChange={() => toggleResellerStatus(user)}
                          />
                          {user.is_reseller ? (
                            <UserCheck className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <UserX className="w-4 h-4 text-zinc-500" />
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-zinc-500">
                        {user.created_at?.slice(0, 10)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEditBalance(user)}
                          className="text-zinc-400 hover:text-indigo-400"
                          data-testid={`edit-user-${user.telegram_id}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Balance Dialog */}
      <Dialog open={!!editUser} onOpenChange={() => setEditUser(null)}>
        <DialogContent className="bg-zinc-900 border-zinc-800">
          <DialogHeader>
            <DialogTitle className="text-xl font-mono text-zinc-100">
              Edit User Balance
            </DialogTitle>
          </DialogHeader>
          
          {editUser && (
            <div className="space-y-4 py-4">
              <div className="p-4 bg-zinc-800/50 rounded-lg">
                <p className="text-zinc-500 text-sm">User</p>
                <p className="font-mono text-zinc-100">@{editUser.username || editUser.telegram_id}</p>
              </div>
              
              <div className="space-y-2">
                <label className="text-sm text-zinc-400">New Balance ({editUser.currency})</label>
                <Input
                  type="number"
                  value={newBalance}
                  onChange={(e) => setNewBalance(e.target.value)}
                  className="bg-zinc-950 border-zinc-800 text-zinc-100"
                  data-testid="balance-input"
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditUser(null)}
              className="border-zinc-700 text-zinc-400"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveBalance}
              disabled={saving}
              className="bg-indigo-600 hover:bg-indigo-700"
              data-testid="save-balance-button"
            >
              {saving ? "Saving..." : "Update Balance"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

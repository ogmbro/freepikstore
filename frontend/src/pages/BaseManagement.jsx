import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { 
  RefreshCw,
  Users,
  Hash,
  ArrowRightLeft,
  Trash2,
  Clock,
  AlertCircle
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function BaseManagement() {
  const [bases, setBases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMember, setSelectedMember] = useState(null);
  const [newBaseId, setNewBaseId] = useState("");
  const [showMoveModal, setShowMoveModal] = useState(false);

  const fetchBases = async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${API}/admin/bases`);
      setBases(response.data);
    } catch (error) {
      toast.error("Failed to fetch bases");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBases();
  }, []);

  const handleMoveMember = async () => {
    if (!selectedMember || !newBaseId) {
      toast.error("Please enter a base number");
      return;
    }

    try {
      await axios.post(`${API}/admin/bases/move-member`, {
        user_id: selectedMember.telegram_id,
        new_base_id: parseInt(newBaseId)
      });
      toast.success(`Moved @${selectedMember.username} to Base #${newBaseId}`);
      setShowMoveModal(false);
      setSelectedMember(null);
      setNewBaseId("");
      fetchBases();
    } catch (error) {
      toast.error("Failed to move member");
    }
  };

  const handleRemoveMember = async (member) => {
    if (!confirm(`Remove @${member.username} from Base #${member.base_id}?\n\nThis will cancel their membership.`)) {
      return;
    }

    try {
      await axios.post(`${API}/admin/bases/remove-member`, {
        user_id: member.telegram_id
      });
      toast.success(`Removed @${member.username} from membership`);
      fetchBases();
    } catch (error) {
      toast.error("Failed to remove member");
    }
  };

  const totalMembers = bases.reduce((acc, base) => acc + base.member_count, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Base Management</h1>
          <p className="text-zinc-400 text-sm mt-1">
            Manage membership bases and members
          </p>
        </div>
        <Button
          onClick={fetchBases}
          variant="outline"
          className="border-zinc-700 hover:bg-zinc-800"
          disabled={loading}
        >
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-500/20 rounded-lg">
                <Hash className="w-5 h-5 text-blue-400" />
              </div>
              <div>
                <p className="text-zinc-400 text-sm">Total Bases</p>
                <p className="text-xl font-bold text-zinc-100">{bases.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-500/20 rounded-lg">
                <Users className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <p className="text-zinc-400 text-sm">Total Members</p>
                <p className="text-xl font-bold text-zinc-100">{totalMembers}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-purple-500/20 rounded-lg">
                <Clock className="w-5 h-5 text-purple-400" />
              </div>
              <div>
                <p className="text-zinc-400 text-sm">Max Per Base</p>
                <p className="text-xl font-bold text-zinc-100">{bases[0]?.max_members || 5}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bases List */}
      {loading ? (
        <div className="text-center py-12">
          <RefreshCw className="w-8 h-8 animate-spin text-zinc-500 mx-auto" />
          <p className="text-zinc-500 mt-2">Loading bases...</p>
        </div>
      ) : bases.length === 0 ? (
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="py-12 text-center">
            <AlertCircle className="w-12 h-12 text-zinc-600 mx-auto mb-4" />
            <p className="text-zinc-400">No active bases found</p>
            <p className="text-zinc-500 text-sm">Members will appear here when they purchase memberships</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {bases.map((base) => (
            <Card key={base.base_id} className="bg-zinc-900/50 border-zinc-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg font-mono text-zinc-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Hash className="w-5 h-5 text-blue-400" />
                    Base #{base.base_id}
                  </div>
                  <span className="text-sm font-normal text-zinc-400">
                    {base.member_count} / {base.max_members} members
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {base.members.length === 0 ? (
                  <p className="text-zinc-500 text-sm">No members in this base</p>
                ) : (
                  <div className="space-y-2">
                    {base.members.map((member) => (
                      <div
                        key={member.telegram_id}
                        className="flex items-center justify-between p-3 bg-zinc-800/50 rounded-lg"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white text-sm font-bold">
                            {(member.username || "?")[0].toUpperCase()}
                          </div>
                          <div>
                            <p className="text-zinc-100 font-medium">
                              @{member.username || "Unknown"}
                            </p>
                            <p className="text-zinc-500 text-xs">
                              ID: {member.telegram_id} • {member.days_left}d left
                              {member.on_hold && (
                                <span className="ml-2 text-amber-400">⏸️ On Hold</span>
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-zinc-700 hover:bg-zinc-700"
                            onClick={() => {
                              setSelectedMember(member);
                              setShowMoveModal(true);
                            }}
                          >
                            <ArrowRightLeft className="w-4 h-4 mr-1" />
                            Move
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-red-800 text-red-400 hover:bg-red-900/30"
                            onClick={() => handleRemoveMember(member)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Move Member Modal */}
      {showMoveModal && selectedMember && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <Card className="bg-zinc-900 border-zinc-700 w-full max-w-md mx-4">
            <CardHeader>
              <CardTitle className="text-lg text-zinc-100">
                Move Member to New Base
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-3 bg-zinc-800 rounded-lg">
                <p className="text-zinc-300">
                  Moving <strong>@{selectedMember.username}</strong>
                </p>
                <p className="text-zinc-500 text-sm">
                  Current Base: #{selectedMember.base_id}
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-sm text-zinc-400">New Base Number</label>
                <Input
                  type="number"
                  min="1"
                  value={newBaseId}
                  onChange={(e) => setNewBaseId(e.target.value)}
                  placeholder="Enter base number (e.g., 1, 2, 3)"
                  className="bg-zinc-800 border-zinc-700 text-zinc-100"
                  data-testid="new-base-input"
                />
                <p className="text-xs text-zinc-500">
                  User will be notified about this change
                </p>
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  variant="outline"
                  className="flex-1 border-zinc-700"
                  onClick={() => {
                    setShowMoveModal(false);
                    setSelectedMember(null);
                    setNewBaseId("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  className="flex-1 bg-blue-600 hover:bg-blue-700"
                  onClick={handleMoveMember}
                >
                  <ArrowRightLeft className="w-4 h-4 mr-2" />
                  Move Member
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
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
  MessageSquare, 
  RefreshCw,
  Send,
  Clock,
  CheckCircle
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Support() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [replyTicket, setReplyTicket] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);

  const fetchTickets = async () => {
    try {
      const response = await axios.get(`${API}/admin/tickets`);
      setTickets(response.data);
    } catch (error) {
      toast.error("Failed to fetch tickets");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, []);

  const handleReply = (ticket) => {
    setReplyTicket(ticket);
    setReplyText("");
  };

  const sendReply = async () => {
    if (!replyTicket || !replyText.trim()) return;
    
    setSending(true);
    try {
      const formData = new FormData();
      formData.append("reply", replyText);
      
      await axios.post(`${API}/admin/tickets/${replyTicket.id}/reply`, formData);
      toast.success("Reply sent");
      setReplyTicket(null);
      fetchTickets();
    } catch (error) {
      toast.error("Failed to send reply");
    } finally {
      setSending(false);
    }
  };

  const openTickets = tickets.filter(t => t.status === "open");
  const resolvedTickets = tickets.filter(t => t.status === "resolved");

  return (
    <div className="space-y-8" data-testid="support-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-mono font-bold text-zinc-100 tracking-tight">Support</h1>
          <p className="text-zinc-500 mt-1">Manage support tickets</p>
        </div>
        
        <Button
          variant="outline"
          size="sm"
          onClick={fetchTickets}
          className="border-zinc-700 text-zinc-400 hover:text-zinc-100"
        >
          <RefreshCw className="w-4 h-4 mr-2" />
          Refresh
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <Clock className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Open Tickets</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">{openTickets.length}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-zinc-900/50 border-zinc-800">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <CheckCircle className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-zinc-500 text-sm">Resolved</p>
              <p className="text-2xl font-mono font-bold text-zinc-100">{resolvedTickets.length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tickets Table */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardHeader>
          <CardTitle className="text-lg font-mono text-zinc-100">All Tickets</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-8 text-zinc-500">Loading...</div>
          ) : tickets.length === 0 ? (
            <div className="text-center py-8 text-zinc-500">
              <MessageSquare className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No support tickets yet</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-zinc-800 hover:bg-transparent">
                    <TableHead className="text-zinc-500">Ticket ID</TableHead>
                    <TableHead className="text-zinc-500">User</TableHead>
                    <TableHead className="text-zinc-500">Issue Type</TableHead>
                    <TableHead className="text-zinc-500">Message</TableHead>
                    <TableHead className="text-zinc-500">Status</TableHead>
                    <TableHead className="text-zinc-500">Date</TableHead>
                    <TableHead className="text-zinc-500 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tickets.map((ticket) => (
                    <TableRow key={ticket.id} className="border-zinc-800/50 hover:bg-zinc-800/30">
                      <TableCell className="font-mono text-xs text-zinc-400">
                        {ticket.id?.slice(0, 8)}
                      </TableCell>
                      <TableCell className="font-mono text-sm text-zinc-300">
                        {ticket.user_telegram_id}
                      </TableCell>
                      <TableCell>
                        <span className="badge-info px-2 py-1 rounded text-xs">
                          {ticket.issue_type}
                        </span>
                      </TableCell>
                      <TableCell className="text-zinc-400 text-sm max-w-[200px] truncate">
                        {ticket.message || "No message"}
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded text-xs flex items-center gap-1 w-fit ${
                          ticket.status === "open" ? "badge-warning" : "badge-success"
                        }`}>
                          {ticket.status === "open" ? <Clock className="w-3 h-3" /> : <CheckCircle className="w-3 h-3" />}
                          {ticket.status}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-zinc-500">
                        {ticket.created_at?.slice(0, 10)}
                      </TableCell>
                      <TableCell className="text-right">
                        {ticket.status === "open" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleReply(ticket)}
                            className="text-zinc-400 hover:text-indigo-400"
                            data-testid={`reply-ticket-${ticket.id}`}
                          >
                            <Send className="w-4 h-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Reply Dialog */}
      <Dialog open={!!replyTicket} onOpenChange={() => setReplyTicket(null)}>
        <DialogContent className="bg-zinc-900 border-zinc-800">
          <DialogHeader>
            <DialogTitle className="text-xl font-mono text-zinc-100">
              Reply to Ticket
            </DialogTitle>
          </DialogHeader>
          
          {replyTicket && (
            <div className="space-y-4 py-4">
              <div className="p-4 bg-zinc-800/50 rounded-lg space-y-2">
                <p className="text-zinc-500 text-sm">Issue Type</p>
                <p className="text-zinc-100">{replyTicket.issue_type}</p>
                {replyTicket.message && (
                  <>
                    <p className="text-zinc-500 text-sm mt-2">User Message</p>
                    <p className="text-zinc-300">{replyTicket.message}</p>
                  </>
                )}
              </div>
              
              <div className="space-y-2">
                <label className="text-sm text-zinc-400">Your Reply</label>
                <Textarea
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Type your reply here..."
                  className="bg-zinc-950 border-zinc-800 text-zinc-100 min-h-[120px]"
                  data-testid="reply-textarea"
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setReplyTicket(null)}
              className="border-zinc-700 text-zinc-400"
            >
              Cancel
            </Button>
            <Button
              onClick={sendReply}
              disabled={sending || !replyText.trim()}
              className="bg-indigo-600 hover:bg-indigo-700"
              data-testid="send-reply-button"
            >
              {sending ? "Sending..." : "Send Reply"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

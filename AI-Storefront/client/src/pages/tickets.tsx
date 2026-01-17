import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { TicketCheck, Search, MessageCircle, AlertCircle, CheckCircle, Clock } from "lucide-react";
import { useState } from "react";
import type { SupportTicket, TelegramUser } from "@shared/schema";

const categoryLabels: Record<string, string> = {
  invalid_account: "Invalid Account",
  no_ai_credit: "No AI Credits",
  max_device: "Max Device Reached",
  other: "Other Issue",
};

export default function Tickets() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [response, setResponse] = useState("");

  const { data: tickets, isLoading: ticketsLoading } = useQuery<SupportTicket[]>({
    queryKey: ["/api/tickets"],
  });

  const { data: users } = useQuery<TelegramUser[]>({
    queryKey: ["/api/users"],
  });

  const respondMutation = useMutation({
    mutationFn: async ({ id, response, status }: { id: string; response: string; status: string }) => {
      return apiRequest("PATCH", `/api/tickets/${id}/respond`, { response, status });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setSelectedTicket(null);
      setResponse("");
      toast({ title: "Response sent successfully" });
    },
    onError: () => {
      toast({ title: "Failed to respond", variant: "destructive" });
    },
  });

  const getUserName = (userId: string) => {
    const user = users?.find((u) => u.id === userId);
    return user ? `${user.firstName} ${user.lastName || ""}`.trim() : "Unknown";
  };

  const filteredTickets = tickets?.filter((ticket) => {
    const userName = getUserName(ticket.userId).toLowerCase();
    const matchesSearch =
      userName.includes(search.toLowerCase()) ||
      ticket.message.toLowerCase().includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === "all" || ticket.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const openCount = tickets?.filter((t) => t.status === "open").length ?? 0;
  const inProgressCount = tickets?.filter((t) => t.status === "in_progress").length ?? 0;
  const resolvedCount = tickets?.filter((t) => t.status === "resolved" || t.status === "closed").length ?? 0;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "resolved":
      case "closed":
        return (
          <Badge variant="secondary" className="bg-chart-2/10 text-chart-2">
            <CheckCircle className="h-3 w-3 mr-1" />
            {status === "resolved" ? "Resolved" : "Closed"}
          </Badge>
        );
      case "in_progress":
        return (
          <Badge variant="secondary" className="bg-chart-3/10 text-chart-3">
            <Clock className="h-3 w-3 mr-1" />
            In Progress
          </Badge>
        );
      default:
        return (
          <Badge variant="secondary" className="bg-destructive/10 text-destructive">
            <AlertCircle className="h-3 w-3 mr-1" />
            Open
          </Badge>
        );
    }
  };

  const getCategoryBadge = (category: string) => {
    const colors: Record<string, string> = {
      invalid_account: "bg-chart-5/10 text-chart-5",
      no_ai_credit: "bg-chart-4/10 text-chart-4",
      max_device: "bg-chart-3/10 text-chart-3",
      other: "bg-muted text-muted-foreground",
    };
    return (
      <Badge variant="secondary" className={colors[category] || colors.other}>
        {categoryLabels[category] || category}
      </Badge>
    );
  };

  const handleRespond = (status: string) => {
    if (!selectedTicket || !response.trim()) return;
    respondMutation.mutate({
      id: selectedTicket.id,
      response,
      status,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold" data-testid="text-page-title">Support Tickets</h1>
        <p className="text-muted-foreground mt-1">
          Manage user support requests
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Open
            </CardTitle>
            <AlertCircle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">{openCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              In Progress
            </CardTitle>
            <Clock className="h-4 w-4 text-chart-3" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-chart-3">{inProgressCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Resolved
            </CardTitle>
            <CheckCircle className="h-4 w-4 text-chart-2" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-chart-2">{resolvedCount}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <CardTitle className="flex items-center gap-2">
              <TicketCheck className="h-5 w-5" />
              All Tickets
            </CardTitle>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search tickets..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 w-full sm:w-64"
                  data-testid="input-search-tickets"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-32" data-testid="select-status-filter">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {ticketsLoading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filteredTickets?.length === 0 ? (
            <div className="text-center py-12">
              <TicketCheck className="mx-auto h-12 w-12 text-muted-foreground/50" />
              <p className="mt-4 text-muted-foreground">No tickets found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Message</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTickets?.map((ticket) => (
                    <TableRow key={ticket.id} data-testid={`row-ticket-${ticket.id}`}>
                      <TableCell className="font-medium">
                        {getUserName(ticket.userId)}
                      </TableCell>
                      <TableCell>{getCategoryBadge(ticket.category)}</TableCell>
                      <TableCell className="max-w-48 truncate text-sm">
                        {ticket.message}
                      </TableCell>
                      <TableCell>{getStatusBadge(ticket.status)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(ticket.createdAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedTicket(ticket);
                            setResponse(ticket.adminResponse || "");
                          }}
                          data-testid={`button-respond-${ticket.id}`}
                        >
                          <MessageCircle className="h-4 w-4 mr-1" />
                          Respond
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

      <Dialog open={!!selectedTicket} onOpenChange={() => setSelectedTicket(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Respond to Ticket</DialogTitle>
          </DialogHeader>
          {selectedTicket && (
            <div className="space-y-4">
              <div className="p-4 bg-muted rounded-md">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium">{getUserName(selectedTicket.userId)}</span>
                  {getCategoryBadge(selectedTicket.category)}
                </div>
                <p className="text-sm">{selectedTicket.message}</p>
                <p className="text-xs text-muted-foreground mt-2">
                  {new Date(selectedTicket.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Your Response</label>
                <Textarea
                  value={response}
                  onChange={(e) => setResponse(e.target.value)}
                  placeholder="Type your response here..."
                  rows={4}
                  data-testid="input-ticket-response"
                />
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={() => handleRespond("in_progress")}
                  variant="outline"
                  disabled={!response.trim() || respondMutation.isPending}
                  data-testid="button-mark-in-progress"
                >
                  Mark In Progress
                </Button>
                <Button
                  onClick={() => handleRespond("resolved")}
                  disabled={!response.trim() || respondMutation.isPending}
                  data-testid="button-resolve"
                >
                  Resolve & Send
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

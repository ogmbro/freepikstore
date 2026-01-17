import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { CreditCard, Plus, Trash2, Edit } from "lucide-react";
import { useState } from "react";
import type { PaymentGateway } from "@shared/schema";

const paymentGatewaySchema = z.object({
  name: z.string().min(1, "Name is required"),
  type: z.string().min(1, "Type is required"),
  accountNumber: z.string().min(1, "Account number is required"),
  instructions: z.string().min(1, "Instructions are required"),
  isActive: z.boolean(),
});

type PaymentGatewayForm = z.infer<typeof paymentGatewaySchema>;

export default function PaymentMethods() {
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingGateway, setEditingGateway] = useState<PaymentGateway | null>(null);

  const { data: gateways, isLoading } = useQuery<PaymentGateway[]>({
    queryKey: ["/api/payment-gateways"],
  });

  const form = useForm<PaymentGatewayForm>({
    resolver: zodResolver(paymentGatewaySchema),
    defaultValues: {
      name: "",
      type: "",
      accountNumber: "",
      instructions: "",
      isActive: true,
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: PaymentGatewayForm) => {
      return apiRequest("POST", "/api/payment-gateways", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/payment-gateways"] });
      setIsDialogOpen(false);
      form.reset();
      toast({ title: "Payment method added successfully" });
    },
    onError: () => {
      toast({ title: "Failed to add payment method", variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: PaymentGatewayForm }) => {
      return apiRequest("PUT", `/api/payment-gateways/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/payment-gateways"] });
      setIsDialogOpen(false);
      setEditingGateway(null);
      form.reset();
      toast({ title: "Payment method updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update payment method", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/payment-gateways/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/payment-gateways"] });
      toast({ title: "Payment method deleted" });
    },
    onError: () => {
      toast({ title: "Failed to delete payment method", variant: "destructive" });
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      return apiRequest("PATCH", `/api/payment-gateways/${id}/toggle`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/payment-gateways"] });
    },
    onError: () => {
      toast({ title: "Failed to toggle status", variant: "destructive" });
    },
  });

  const handleSubmit = (data: PaymentGatewayForm) => {
    if (editingGateway) {
      updateMutation.mutate({ id: editingGateway.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleEdit = (gateway: PaymentGateway) => {
    setEditingGateway(gateway);
    form.reset({
      name: gateway.name,
      type: gateway.type,
      accountNumber: gateway.accountNumber,
      instructions: gateway.instructions,
      isActive: gateway.isActive,
    });
    setIsDialogOpen(true);
  };

  const handleNewGateway = () => {
    setEditingGateway(null);
    form.reset({
      name: "",
      type: "",
      accountNumber: "",
      instructions: "",
      isActive: true,
    });
    setIsDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold" data-testid="text-page-title">Payment Methods</h1>
          <p className="text-muted-foreground mt-1">
            Configure payment gateways for deposits
          </p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={handleNewGateway} data-testid="button-add-gateway">
              <Plus className="h-4 w-4 mr-2" />
              Add Method
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingGateway ? "Edit Payment Method" : "Add Payment Method"}
              </DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g., bKash Personal"
                          {...field}
                          data-testid="input-gateway-name"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Type</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g., bKash, Nagad, LTC, BEP20"
                          {...field}
                          data-testid="input-gateway-type"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="accountNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Account Number / Address</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g., 01712345678"
                          {...field}
                          data-testid="input-gateway-account"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="instructions"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Instructions</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Payment instructions for users..."
                          rows={3}
                          {...field}
                          data-testid="input-gateway-instructions"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="isActive"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-3">
                      <div className="space-y-0.5">
                        <FormLabel>Active</FormLabel>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          data-testid="switch-gateway-active"
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <Button
                  type="submit"
                  className="w-full"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  data-testid="button-save-gateway"
                >
                  {createMutation.isPending || updateMutation.isPending
                    ? "Saving..."
                    : editingGateway
                    ? "Update"
                    : "Add"}
                </Button>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      ) : gateways?.length === 0 ? (
        <Card>
          <CardContent className="text-center py-12">
            <CreditCard className="mx-auto h-12 w-12 text-muted-foreground/50" />
            <p className="mt-4 text-muted-foreground">No payment methods configured</p>
            <Button className="mt-4" onClick={handleNewGateway}>
              <Plus className="h-4 w-4 mr-2" />
              Add your first payment method
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {gateways?.map((gateway) => (
            <Card key={gateway.id} data-testid={`card-gateway-${gateway.id}`}>
              <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-2">
                    {gateway.name}
                    {gateway.isActive ? (
                      <Badge variant="secondary" className="bg-chart-2/10 text-chart-2">
                        Active
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="bg-muted text-muted-foreground">
                        Inactive
                      </Badge>
                    )}
                  </CardTitle>
                  <CardDescription>{gateway.type}</CardDescription>
                </div>
                <Switch
                  checked={gateway.isActive}
                  onCheckedChange={(isActive) =>
                    toggleActiveMutation.mutate({ id: gateway.id, isActive })
                  }
                  data-testid={`switch-toggle-${gateway.id}`}
                />
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-sm text-muted-foreground">Account</p>
                  <p className="font-mono text-sm">{gateway.accountNumber}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Instructions</p>
                  <p className="text-sm">{gateway.instructions}</p>
                </div>
                <div className="flex gap-2 pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleEdit(gateway)}
                    data-testid={`button-edit-${gateway.id}`}
                  >
                    <Edit className="h-4 w-4 mr-1" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => deleteMutation.mutate(gateway.id)}
                    disabled={deleteMutation.isPending}
                    data-testid={`button-delete-${gateway.id}`}
                  >
                    <Trash2 className="h-4 w-4 mr-1 text-destructive" />
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

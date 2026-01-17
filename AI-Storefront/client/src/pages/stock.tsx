import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Package, Search, Trash2, Filter, ArrowUpDown, Check, X, Edit2 } from "lucide-react";
import { useState } from "react";
import type { Product, Pricing, Settings } from "@shared/schema";

export default function Stock() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [planFilter, setPlanFilter] = useState<string>("all");
  const [editingProduct, setEditingProduct] = useState<string | null>(null);
  const [editPriceBDT, setEditPriceBDT] = useState("");
  const [editPriceUSD, setEditPriceUSD] = useState("");

  const { data: products, isLoading } = useQuery<Product[]>({
    queryKey: ["/api/products"],
  });

  const { data: pricing } = useQuery<Pricing[]>({
    queryKey: ["/api/pricing"],
  });

  const { data: settings } = useQuery<Settings>({
    queryKey: ["/api/settings"],
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/products/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({ title: "Product deleted successfully" });
    },
    onError: () => {
      toast({ title: "Failed to delete product", variant: "destructive" });
    },
  });

  const updatePriceMutation = useMutation({
    mutationFn: async ({ id, priceBDT, priceUSD }: { id: string; priceBDT: number | null; priceUSD: number | null }) => {
      return apiRequest("PATCH", `/api/products/${id}/price`, {
        customPriceBDT: priceBDT,
        customPriceUSD: priceUSD,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      toast({ title: "Price updated successfully" });
      setEditingProduct(null);
    },
    onError: () => {
      toast({ title: "Failed to update price", variant: "destructive" });
    },
  });

  const calculatePrice = (product: Product, currency: "BDT" | "USD"): number => {
    if (currency === "BDT" && product.customPriceBDT !== undefined && product.customPriceBDT !== null) {
      return product.customPriceBDT;
    }
    if (currency === "USD" && product.customPriceUSD !== undefined && product.customPriceUSD !== null) {
      return product.customPriceUSD;
    }

    const planPricing = pricing?.find((p) => p.planType === product.planType);
    if (!planPricing) return 0;

    const rate = currency === "BDT" ? planPricing.pricePer100kBDT : planPricing.pricePer100kUSD;
    const rawPrice = (product.credits / 100000) * rate;
    
    if (currency === "BDT") {
      return Math.ceil(rawPrice);
    } else {
      return Math.round(rawPrice * 100) / 100;
    }
  };

  const filteredProducts = products?.filter((product) => {
    const matchesSearch =
      product.email.toLowerCase().includes(search.toLowerCase()) ||
      product.fileName.toLowerCase().includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === "all" || product.status === statusFilter;
    const threshold = settings?.downloadCookiesThreshold || 50000;
    const category = product.category || (product.credits < threshold ? "download_cookies" : "regular");
    const matchesPlan = planFilter === "all" || 
      product.planType === planFilter || 
      (planFilter === "download_cookies" && category === "download_cookies");
    return matchesSearch && matchesStatus && matchesPlan;
  });

  const sortedProducts = filteredProducts?.slice().sort((a, b) => {
    const priceA = calculatePrice(a, "BDT");
    const priceB = calculatePrice(b, "BDT");
    return priceB - priceA;
  });

  const availableCount = products?.filter((p) => p.status === "available").length ?? 0;
  const soldCount = products?.filter((p) => p.status === "sold").length ?? 0;

  const exchangeRate = settings?.exchangeRate || 110;

  const startEditing = (product: Product) => {
    setEditingProduct(product.id);
    const bdtPrice = product.customPriceBDT ?? calculatePrice(product, "BDT");
    const usdPrice = product.customPriceUSD ?? calculatePrice(product, "USD");
    setEditPriceBDT(bdtPrice.toString());
    setEditPriceUSD(usdPrice.toFixed(2));
  };

  const handleBDTChange = (value: string) => {
    setEditPriceBDT(value);
    if (value) {
      const bdtAmount = parseFloat(value);
      if (!isNaN(bdtAmount)) {
        const usdAmount = bdtAmount / exchangeRate;
        setEditPriceUSD(usdAmount.toFixed(2));
      }
    }
  };

  const handleUSDChange = (value: string) => {
    setEditPriceUSD(value);
    if (value) {
      const usdAmount = parseFloat(value);
      if (!isNaN(usdAmount)) {
        const bdtAmount = Math.ceil(usdAmount * exchangeRate);
        setEditPriceBDT(bdtAmount.toString());
      }
    }
  };

  const savePrice = (productId: string) => {
    const priceBDT = editPriceBDT ? parseFloat(editPriceBDT) : null;
    const priceUSD = editPriceUSD ? parseFloat(editPriceUSD) : null;
    updatePriceMutation.mutate({ id: productId, priceBDT, priceUSD });
  };

  const cancelEditing = () => {
    setEditingProduct(null);
    setEditPriceBDT("");
    setEditPriceUSD("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold" data-testid="text-page-title">Stock Management</h1>
        <p className="text-muted-foreground mt-1">
          Manage your product inventory with pricing
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Stock
            </CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="stat-total-stock">
              {products?.length ?? 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Available
            </CardTitle>
            <Badge variant="secondary" className="bg-chart-2/10 text-chart-2">
              Active
            </Badge>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-chart-2" data-testid="stat-available">
              {availableCount}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Sold
            </CardTitle>
            <Badge variant="secondary" className="bg-chart-5/10 text-chart-5">
              Completed
            </Badge>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-chart-5" data-testid="stat-sold">
              {soldCount}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              All Products
              <Badge variant="outline" className="ml-2">
                <ArrowUpDown className="h-3 w-3 mr-1" />
                Sorted by Price (High to Low)
              </Badge>
            </CardTitle>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by email or file..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 w-full sm:w-64"
                  data-testid="input-search"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-32" data-testid="select-status-filter">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="available">Available</SelectItem>
                  <SelectItem value="sold">Sold</SelectItem>
                </SelectContent>
              </Select>
              <Select value={planFilter} onValueChange={setPlanFilter}>
                <SelectTrigger className="w-full sm:w-40" data-testid="select-plan-filter">
                  <SelectValue placeholder="Plan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Plans</SelectItem>
                  <SelectItem value="Premium">Premium</SelectItem>
                  <SelectItem value="Premium+">Premium+</SelectItem>
                  <SelectItem value="Pro Team">Pro Team</SelectItem>
                  <SelectItem value="Essential">Essential</SelectItem>
                  <SelectItem value="download_cookies">Download Cookies</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : sortedProducts?.length === 0 ? (
            <div className="text-center py-12">
              <Package className="mx-auto h-12 w-12 text-muted-foreground/50" />
              <p className="mt-4 text-muted-foreground">No products found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Email</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Credits</TableHead>
                    <TableHead>Price (BDT)</TableHead>
                    <TableHead>Price (USD)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-28">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedProducts?.map((product) => (
                    <TableRow key={product.id} data-testid={`row-product-${product.id}`}>
                      <TableCell className="font-mono text-sm max-w-[200px] truncate">
                        {product.email}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className={
                            product.planType === "Premium+"
                              ? "bg-purple-500/10 text-purple-500"
                              : product.planType === "Pro Team"
                              ? "bg-green-500/10 text-green-500"
                              : product.planType === "Essential"
                              ? "bg-orange-500/10 text-orange-500"
                              : "bg-blue-500/10 text-blue-500"
                          }
                        >
                          {product.planType}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono">
                        {product.credits.toLocaleString()}
                      </TableCell>
                      <TableCell>
                        {editingProduct === product.id ? (
                          <Input
                            type="number"
                            value={editPriceBDT}
                            onChange={(e) => handleBDTChange(e.target.value)}
                            className="w-24 h-8"
                            data-testid={`input-price-bdt-${product.id}`}
                          />
                        ) : (
                          <span className="font-mono">
                            {product.customPriceBDT !== undefined && product.customPriceBDT !== null ? (
                              <span className="text-primary font-semibold">{product.customPriceBDT} TK</span>
                            ) : (
                              <span>{calculatePrice(product, "BDT")} TK</span>
                            )}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        {editingProduct === product.id ? (
                          <Input
                            type="number"
                            step="0.01"
                            value={editPriceUSD}
                            onChange={(e) => handleUSDChange(e.target.value)}
                            className="w-24 h-8"
                            data-testid={`input-price-usd-${product.id}`}
                          />
                        ) : (
                          <span className="font-mono">
                            {product.customPriceUSD !== undefined && product.customPriceUSD !== null ? (
                              <span className="text-primary font-semibold">${product.customPriceUSD.toFixed(2)}</span>
                            ) : (
                              <span>${calculatePrice(product, "USD").toFixed(2)}</span>
                            )}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            product.status === "available"
                              ? "default"
                              : "secondary"
                          }
                          className={
                            product.status === "available"
                              ? "bg-chart-2/10 text-chart-2"
                              : "bg-muted text-muted-foreground"
                          }
                        >
                          {product.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          {editingProduct === product.id ? (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => savePrice(product.id)}
                                disabled={updatePriceMutation.isPending}
                                data-testid={`button-save-price-${product.id}`}
                              >
                                <Check className="h-4 w-4 text-chart-2" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={cancelEditing}
                                data-testid={`button-cancel-edit-${product.id}`}
                              >
                                <X className="h-4 w-4 text-muted-foreground" />
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => startEditing(product)}
                                data-testid={`button-edit-price-${product.id}`}
                              >
                                <Edit2 className="h-4 w-4 text-muted-foreground" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => deleteMutation.mutate(product.id)}
                                disabled={deleteMutation.isPending}
                                data-testid={`button-delete-${product.id}`}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

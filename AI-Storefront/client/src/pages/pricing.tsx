import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { DollarSign, Save, Calculator, Download, Percent, Tag } from "lucide-react";
import { useState, useEffect } from "react";
import type { Pricing, Settings, DiscountTier } from "@shared/schema";

export default function PricingPage() {
  const { toast } = useToast();

  const { data: pricing, isLoading: pricingLoading } = useQuery<Pricing[]>({
    queryKey: ["/api/pricing"],
  });

  const { data: settings, isLoading: settingsLoading } = useQuery<Settings>({
    queryKey: ["/api/settings"],
  });

  const [premiumBDT, setPremiumBDT] = useState("");
  const [premiumUSD, setPremiumUSD] = useState("");
  const [premiumPlusBDT, setPremiumPlusBDT] = useState("");
  const [premiumPlusUSD, setPremiumPlusUSD] = useState("");
  const [proTeamBDT, setProTeamBDT] = useState("");
  const [proTeamUSD, setProTeamUSD] = useState("");
  const [essentialBDT, setEssentialBDT] = useState("");
  const [essentialUSD, setEssentialUSD] = useState("");
  const [exchangeRate, setExchangeRate] = useState("");
  const [downloadCookiesPrice, setDownloadCookiesPrice] = useState("");
  const [downloadCookiesWarranty, setDownloadCookiesWarranty] = useState("");
  const [downloadCookiesThreshold, setDownloadCookiesThreshold] = useState("");
  const [discountTiers, setDiscountTiers] = useState<DiscountTier[]>([
    { id: "1", minPriceBDT: 500, discountPercent: 5, enabled: true },
    { id: "2", minPriceBDT: 1000, discountPercent: 10, enabled: true },
    { id: "3", minPriceBDT: 2000, discountPercent: 15, enabled: true },
  ]);

  useEffect(() => {
    if (pricing) {
      const premium = pricing.find((p) => p.planType === "Premium");
      const premiumPlus = pricing.find((p) => p.planType === "Premium+");
      const proTeam = pricing.find((p) => p.planType === "Pro Team");
      const essential = pricing.find((p) => p.planType === "Essential");
      if (premium) {
        setPremiumBDT(premium.pricePer100kBDT.toString());
        setPremiumUSD(premium.pricePer100kUSD.toString());
      }
      if (premiumPlus) {
        setPremiumPlusBDT(premiumPlus.pricePer100kBDT.toString());
        setPremiumPlusUSD(premiumPlus.pricePer100kUSD.toString());
      }
      if (proTeam) {
        setProTeamBDT(proTeam.pricePer100kBDT.toString());
        setProTeamUSD(proTeam.pricePer100kUSD.toString());
      }
      if (essential) {
        setEssentialBDT(essential.pricePer100kBDT.toString());
        setEssentialUSD(essential.pricePer100kUSD.toString());
      }
    }
    if (settings) {
      setExchangeRate(settings.exchangeRate.toString());
      setDownloadCookiesPrice((settings.downloadCookiesPrice || 599).toString());
      setDownloadCookiesWarranty((settings.downloadCookiesWarrantyDays || 30).toString());
      setDownloadCookiesThreshold((settings.downloadCookiesThreshold || 50000).toString());
      if (settings.discountTiers && settings.discountTiers.length > 0) {
        setDiscountTiers(settings.discountTiers);
      }
    }
  }, [pricing, settings]);

  const updatePricingMutation = useMutation({
    mutationFn: async (data: { 
      pricing: Partial<Pricing>[]; 
      exchangeRate: number; 
      downloadCookiesPrice: number; 
      downloadCookiesWarrantyDays: number;
      downloadCookiesThreshold: number;
      discountTiers: DiscountTier[];
    }) => {
      return apiRequest("PUT", "/api/pricing", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pricing"] });
      queryClient.invalidateQueries({ queryKey: ["/api/settings"] });
      toast({ title: "Pricing updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update pricing", variant: "destructive" });
    },
  });

  const handleSave = () => {
    updatePricingMutation.mutate({
      pricing: [
        {
          planType: "Premium",
          pricePer100kBDT: parseFloat(premiumBDT) || 0,
          pricePer100kUSD: parseFloat(premiumUSD) || 0,
        },
        {
          planType: "Premium+",
          pricePer100kBDT: parseFloat(premiumPlusBDT) || 0,
          pricePer100kUSD: parseFloat(premiumPlusUSD) || 0,
        },
        {
          planType: "Pro Team",
          pricePer100kBDT: parseFloat(proTeamBDT) || 0,
          pricePer100kUSD: parseFloat(proTeamUSD) || 0,
        },
        {
          planType: "Essential",
          pricePer100kBDT: parseFloat(essentialBDT) || 0,
          pricePer100kUSD: parseFloat(essentialUSD) || 0,
        },
      ],
      exchangeRate: parseFloat(exchangeRate) || 110,
      downloadCookiesPrice: parseFloat(downloadCookiesPrice) || 599,
      downloadCookiesWarrantyDays: parseFloat(downloadCookiesWarranty) || 30,
      downloadCookiesThreshold: parseFloat(downloadCookiesThreshold) || 50000,
      discountTiers: discountTiers,
    });
  };

  const updateDiscountTier = (index: number, field: keyof DiscountTier, value: number | boolean) => {
    const newTiers = [...discountTiers];
    newTiers[index] = { ...newTiers[index], [field]: value };
    setDiscountTiers(newTiers);
  };

  const calculatePrice = (credits: number, pricePer100k: number) => {
    return Math.ceil((credits / 100000) * pricePer100k);
  };

  if (pricingLoading || settingsLoading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-5 w-64 mt-2" />
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold" data-testid="text-page-title">Pricing</h1>
        <p className="text-muted-foreground mt-1">
          Configure pricing for different plan types
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              Exchange Rate
            </CardTitle>
            <CardDescription>
              Set the USD to BDT exchange rate
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4">
              <Label>1 USD =</Label>
              <Input
                type="number"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
                className="w-32"
                data-testid="input-exchange-rate"
              />
              <Label>BDT</Label>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="h-5 w-5" />
              Download Cookies
            </CardTitle>
            <CardDescription>
              Fixed price for accounts with credits below threshold
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-4">
              <Label>Credit Threshold:</Label>
              <Input
                type="number"
                value={downloadCookiesThreshold}
                onChange={(e) => setDownloadCookiesThreshold(e.target.value)}
                className="w-32"
                data-testid="input-download-cookies-threshold"
              />
              <Label className="text-muted-foreground">credits</Label>
            </div>
            <div className="flex items-center gap-4">
              <Label>Price:</Label>
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">৳</span>
                <Input
                  type="number"
                  value={downloadCookiesPrice}
                  onChange={(e) => setDownloadCookiesPrice(e.target.value)}
                  className="pl-8"
                  data-testid="input-download-cookies-price"
                />
              </div>
            </div>
            <div className="flex items-center gap-4">
              <Label>Warranty:</Label>
              <Input
                type="number"
                value={downloadCookiesWarranty}
                onChange={(e) => setDownloadCookiesWarranty(e.target.value)}
                className="w-24"
                data-testid="input-download-cookies-warranty"
              />
              <Label>days</Label>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Percent className="h-5 w-5" />
            Discount Tiers
          </CardTitle>
          <CardDescription>
            Configure automatic discounts based on product price (BDT). Higher tiers override lower ones.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="grid grid-cols-4 gap-4 font-medium text-sm text-muted-foreground pb-2 border-b">
              <div>Tier</div>
              <div>Min Price (BDT)</div>
              <div>Discount (%)</div>
              <div>Enabled</div>
            </div>
            {discountTiers.map((tier, index) => (
              <div key={tier.id} className="grid grid-cols-4 gap-4 items-center">
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-muted-foreground" />
                  <span>Tier {index + 1}</span>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">৳</span>
                  <Input
                    type="number"
                    value={tier.minPriceBDT}
                    onChange={(e) => updateDiscountTier(index, "minPriceBDT", parseFloat(e.target.value) || 0)}
                    className="pl-8"
                    data-testid={`input-discount-tier-${index + 1}-min-price`}
                  />
                </div>
                <div className="relative">
                  <Input
                    type="number"
                    value={tier.discountPercent}
                    onChange={(e) => updateDiscountTier(index, "discountPercent", parseFloat(e.target.value) || 0)}
                    className="pr-8"
                    data-testid={`input-discount-tier-${index + 1}-percent`}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">%</span>
                </div>
                <div>
                  <Switch
                    checked={tier.enabled}
                    onCheckedChange={(checked) => updateDiscountTier(index, "enabled", checked)}
                    data-testid={`switch-discount-tier-${index + 1}-enabled`}
                  />
                </div>
              </div>
            ))}
            <p className="text-sm text-muted-foreground mt-4">
              Example: If Tier 2 is set to ৳1000 with 10% discount, any product priced ৳1000 or above gets 10% off.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-blue-500">Premium Plan</CardTitle>
            <CardDescription>
              Pricing per 100,000 AI credits
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="premium-bdt">Price in BDT (per 100k credits)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">৳</span>
                <Input
                  id="premium-bdt"
                  type="number"
                  value={premiumBDT}
                  onChange={(e) => setPremiumBDT(e.target.value)}
                  className="pl-8"
                  data-testid="input-premium-bdt"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="premium-usd">Price in USD (per 100k credits)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                <Input
                  id="premium-usd"
                  type="number"
                  value={premiumUSD}
                  onChange={(e) => setPremiumUSD(e.target.value)}
                  className="pl-8"
                  data-testid="input-premium-usd"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-purple-500">Premium+ Plan</CardTitle>
            <CardDescription>
              Pricing per 100,000 AI credits
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="premiumplus-bdt">Price in BDT (per 100k credits)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">৳</span>
                <Input
                  id="premiumplus-bdt"
                  type="number"
                  value={premiumPlusBDT}
                  onChange={(e) => setPremiumPlusBDT(e.target.value)}
                  className="pl-8"
                  data-testid="input-premiumplus-bdt"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="premiumplus-usd">Price in USD (per 100k credits)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                <Input
                  id="premiumplus-usd"
                  type="number"
                  value={premiumPlusUSD}
                  onChange={(e) => setPremiumPlusUSD(e.target.value)}
                  className="pl-8"
                  data-testid="input-premiumplus-usd"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-green-500">Pro Team Plan</CardTitle>
            <CardDescription>
              Same pricing as Premium+ (per 100,000 AI credits)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="proteam-bdt">Price in BDT (per 100k credits)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">৳</span>
                <Input
                  id="proteam-bdt"
                  type="number"
                  value={proTeamBDT}
                  onChange={(e) => setProTeamBDT(e.target.value)}
                  className="pl-8"
                  data-testid="input-proteam-bdt"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="proteam-usd">Price in USD (per 100k credits)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                <Input
                  id="proteam-usd"
                  type="number"
                  value={proTeamUSD}
                  onChange={(e) => setProTeamUSD(e.target.value)}
                  className="pl-8"
                  data-testid="input-proteam-usd"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-orange-500">Essential Plan</CardTitle>
            <CardDescription>
              Same pricing as Premium (per 100,000 AI credits)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="essential-bdt">Price in BDT (per 100k credits)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">৳</span>
                <Input
                  id="essential-bdt"
                  type="number"
                  value={essentialBDT}
                  onChange={(e) => setEssentialBDT(e.target.value)}
                  className="pl-8"
                  data-testid="input-essential-bdt"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="essential-usd">Price in USD (per 100k credits)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                <Input
                  id="essential-usd"
                  type="number"
                  value={essentialUSD}
                  onChange={(e) => setEssentialUSD(e.target.value)}
                  className="pl-8"
                  data-testid="input-essential-usd"
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5" />
            Price Calculator
          </CardTitle>
          <CardDescription>
            Preview pricing for custom credit amounts
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2">Credits</th>
                  <th className="text-right py-2">Premium (BDT)</th>
                  <th className="text-right py-2">Premium+ (BDT)</th>
                  <th className="text-right py-2">Pro Team (BDT)</th>
                  <th className="text-right py-2">Essential (BDT)</th>
                </tr>
              </thead>
              <tbody>
                {[50000, 100000, 150000, 200000, 300000, 500000].map((credits) => (
                  <tr key={credits} className="border-b">
                    <td className="py-2 font-mono">{(credits / 1000).toFixed(0)}k</td>
                    <td className="py-2 text-right font-mono">
                      ৳{calculatePrice(credits, parseFloat(premiumBDT) || 0).toLocaleString()}
                    </td>
                    <td className="py-2 text-right font-mono">
                      ৳{calculatePrice(credits, parseFloat(premiumPlusBDT) || 0).toLocaleString()}
                    </td>
                    <td className="py-2 text-right font-mono">
                      ৳{calculatePrice(credits, parseFloat(proTeamBDT) || 0).toLocaleString()}
                    </td>
                    <td className="py-2 text-right font-mono">
                      ৳{calculatePrice(credits, parseFloat(essentialBDT) || 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button
          onClick={handleSave}
          disabled={updatePricingMutation.isPending}
          size="lg"
          data-testid="button-save-pricing"
        >
          {updatePricingMutation.isPending ? (
            "Saving..."
          ) : (
            <>
              <Save className="h-4 w-4 mr-2" />
              Save Changes
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

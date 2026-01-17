import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Input } from "@/components/ui/input";
import { Settings as SettingsIcon, Save, MessageSquare, HeadphonesIcon, Bot, Store, DollarSign, FileText, Shield } from "lucide-react";
import { SiTelegram, SiWhatsapp, SiFacebook } from "react-icons/si";
import { useEffect } from "react";
import type { Settings } from "@shared/schema";

const settingsSchema = z.object({
  welcomeMessage: z.string().min(1, "Welcome message is required"),
  supportMessage: z.string().min(1, "Support message is required"),
  termsAndConditions: z.string().default(""),
  resellerPricePerAccount: z.coerce.number().min(1, "Price must be at least 1"),
  exchangeRate: z.coerce.number().min(1, "Exchange rate must be at least 1"),
  adminTelegramId: z.string().default(""),
  adminUsername: z.string().default(""),
  supportPlatforms: z.object({
    telegram: z.object({
      enabled: z.boolean(),
      username: z.string(),
    }),
    whatsapp: z.object({
      enabled: z.boolean(),
      number: z.string(),
    }),
    facebook: z.object({
      enabled: z.boolean(),
      link: z.string(),
    }),
  }),
});

type SettingsForm = z.infer<typeof settingsSchema>;

export default function SettingsPage() {
  const { toast } = useToast();

  const { data: settings, isLoading } = useQuery<Settings>({
    queryKey: ["/api/settings"],
  });

  const form = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      welcomeMessage: "",
      supportMessage: "",
      termsAndConditions: "",
      resellerPricePerAccount: 150,
      exchangeRate: 130,
      adminTelegramId: "",
      adminUsername: "",
      supportPlatforms: {
        telegram: { enabled: false, username: "" },
        whatsapp: { enabled: false, number: "" },
        facebook: { enabled: false, link: "" },
      },
    },
  });

  useEffect(() => {
    if (settings) {
      form.reset({
        welcomeMessage: settings.welcomeMessage,
        supportMessage: settings.supportMessage,
        termsAndConditions: settings.termsAndConditions || "",
        resellerPricePerAccount: settings.resellerPricePerAccount,
        exchangeRate: settings.exchangeRate || 130,
        adminTelegramId: settings.adminTelegramId || "",
        adminUsername: settings.adminUsername || "",
        supportPlatforms: settings.supportPlatforms || {
          telegram: { enabled: false, username: "" },
          whatsapp: { enabled: false, number: "" },
          facebook: { enabled: false, link: "" },
        },
      });
    }
  }, [settings, form]);

  const updateMutation = useMutation({
    mutationFn: async (data: SettingsForm) => {
      return apiRequest("PUT", "/api/settings", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/settings"] });
      toast({ title: "Settings updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update settings", variant: "destructive" });
    },
  });

  const handleSubmit = (data: SettingsForm) => {
    updateMutation.mutate(data);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-5 w-64 mt-2" />
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold" data-testid="text-page-title">Settings</h1>
        <p className="text-muted-foreground mt-1">
          Configure bot messages and behavior
        </p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bot className="h-5 w-5" />
                Bot Information
              </CardTitle>
              <CardDescription>
                View Telegram bot connection status
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-full bg-chart-2/10 flex items-center justify-center">
                  <Bot className="h-6 w-6 text-chart-2" />
                </div>
                <div>
                  <p className="font-medium">AI Tools Store Bot</p>
                  <p className="text-sm text-muted-foreground">Connected and running</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Admin Notifications
              </CardTitle>
              <CardDescription>
                Configure admin Telegram account for deposit notifications and approvals
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField
                control={form.control}
                name="adminTelegramId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Admin Telegram ID</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="123456789"
                        {...field}
                        data-testid="input-admin-telegram-id"
                      />
                    </FormControl>
                    <FormDescription>
                      Your numeric Telegram ID for receiving deposit notifications. Get it from @userinfobot
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="adminUsername"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Admin Username</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="OGM010"
                        {...field}
                        data-testid="input-admin-username"
                      />
                    </FormControl>
                    <FormDescription>
                      Your Telegram username (without @) shown to users for reference
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5" />
                Welcome Message
              </CardTitle>
              <CardDescription>
                This message is shown when users start the bot
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FormField
                control={form.control}
                name="welcomeMessage"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Message Content</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Welcome to our bot..."
                        rows={6}
                        {...field}
                        data-testid="input-welcome-message"
                      />
                    </FormControl>
                    <FormDescription>
                      Use Telegram markdown formatting. Variables: {"{name}"} for user name, {"{balance}"} for balance
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Terms & Conditions
              </CardTitle>
              <CardDescription>
                Terms shown to users before purchase
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FormField
                control={form.control}
                name="termsAndConditions"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Terms Content</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="1. All sales are final..."
                        rows={6}
                        {...field}
                        data-testid="input-terms"
                      />
                    </FormControl>
                    <FormDescription>
                      Each line represents a term. Use numbered format for clarity.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <HeadphonesIcon className="h-5 w-5" />
                Support Platforms
              </CardTitle>
              <CardDescription>
                Configure support contact methods. Enable platforms and set contact IDs.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <FormField
                control={form.control}
                name="supportMessage"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Support Message</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Need help? Choose a platform..."
                        rows={3}
                        {...field}
                        data-testid="input-support-message"
                      />
                    </FormControl>
                    <FormDescription>
                      Displayed before platform options
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="border rounded-lg p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <SiTelegram className="h-5 w-5 text-[#0088cc]" />
                    <span className="font-medium">Telegram</span>
                  </div>
                  <FormField
                    control={form.control}
                    name="supportPlatforms.telegram.enabled"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            data-testid="switch-telegram-enabled"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="supportPlatforms.telegram.username"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Telegram Username</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="@yourusername"
                          {...field}
                          data-testid="input-telegram-username"
                        />
                      </FormControl>
                      <FormDescription>Enter without @ symbol</FormDescription>
                    </FormItem>
                  )}
                />
              </div>

              <div className="border rounded-lg p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <SiWhatsapp className="h-5 w-5 text-[#25D366]" />
                    <span className="font-medium">WhatsApp</span>
                  </div>
                  <FormField
                    control={form.control}
                    name="supportPlatforms.whatsapp.enabled"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            data-testid="switch-whatsapp-enabled"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="supportPlatforms.whatsapp.number"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>WhatsApp Number</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="+8801XXXXXXXXX"
                          {...field}
                          data-testid="input-whatsapp-number"
                        />
                      </FormControl>
                      <FormDescription>Include country code (e.g., +8801712345678)</FormDescription>
                    </FormItem>
                  )}
                />
              </div>

              <div className="border rounded-lg p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <SiFacebook className="h-5 w-5 text-[#1877F2]" />
                    <span className="font-medium">Facebook</span>
                  </div>
                  <FormField
                    control={form.control}
                    name="supportPlatforms.facebook.enabled"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            data-testid="switch-facebook-enabled"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="supportPlatforms.facebook.link"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Facebook Page/Profile Link</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="https://facebook.com/yourpage"
                          {...field}
                          data-testid="input-facebook-link"
                        />
                      </FormControl>
                      <FormDescription>Full URL to your Facebook page or profile</FormDescription>
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="h-5 w-5" />
                Currency Settings
              </CardTitle>
              <CardDescription>
                Configure exchange rate for currency conversion
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FormField
                control={form.control}
                name="exchangeRate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>USD to BDT Exchange Rate</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="130"
                        {...field}
                        data-testid="input-exchange-rate"
                      />
                    </FormControl>
                    <FormDescription>
                      1 USD = X BDT. Used when users switch currency (balance converts automatically)
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Store className="h-5 w-5" />
                Reseller Settings
              </CardTitle>
              <CardDescription>
                Configure reseller panel pricing
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FormField
                control={form.control}
                name="resellerPricePerAccount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Price Per Account (BDT)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="150"
                        {...field}
                        data-testid="input-reseller-price"
                      />
                    </FormControl>
                    <FormDescription>
                      Fixed price per account for resellers in Taka
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button
              type="submit"
              size="lg"
              disabled={updateMutation.isPending}
              data-testid="button-save-settings"
            >
              {updateMutation.isPending ? (
                "Saving..."
              ) : (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  Save Settings
                </>
              )}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}

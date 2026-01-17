import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Users,
  Package,
  ShoppingCart,
  DollarSign,
  Clock,
  TicketCheck,
  TrendingUp,
  Archive,
} from "lucide-react";
import type { DashboardStats } from "@shared/schema";

function StatCard({
  title,
  value,
  icon: Icon,
  description,
  loading,
}: {
  title: string;
  value: string | number;
  icon: React.ElementType;
  description?: string;
  loading?: boolean;
}) {
  return (
    <Card className="hover-elevate">
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <>
            <div className="text-2xl font-bold" data-testid={`stat-${title.toLowerCase().replace(/\s+/g, '-')}`}>
              {value}
            </div>
            {description && (
              <p className="text-xs text-muted-foreground mt-1">{description}</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard/stats"],
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold" data-testid="text-page-title">Dashboard</h1>
        <p className="text-muted-foreground mt-1">
          Overview of your AI Tools Store
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Users"
          value={stats?.totalUsers ?? 0}
          icon={Users}
          description="Registered Telegram users"
          loading={isLoading}
        />
        <StatCard
          title="Available Stock"
          value={stats?.availableProducts ?? 0}
          icon={Package}
          description={`${stats?.soldProducts ?? 0} sold`}
          loading={isLoading}
        />
        <StatCard
          title="Total Orders"
          value={stats?.totalOrders ?? 0}
          icon={ShoppingCart}
          description="All time orders"
          loading={isLoading}
        />
        <StatCard
          title="Revenue (BDT)"
          value={`৳${stats?.totalRevenueBDT?.toLocaleString() ?? 0}`}
          icon={DollarSign}
          description={`$${stats?.totalRevenueUSD?.toLocaleString() ?? 0} USD`}
          loading={isLoading}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Total Products"
          value={stats?.totalProducts ?? 0}
          icon={Archive}
          description="All uploaded products"
          loading={isLoading}
        />
        <StatCard
          title="Pending Deposits"
          value={stats?.pendingDeposits ?? 0}
          icon={Clock}
          description="Awaiting approval"
          loading={isLoading}
        />
        <StatCard
          title="Open Tickets"
          value={stats?.openTickets ?? 0}
          icon={TicketCheck}
          description="Support requests"
          loading={isLoading}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Quick Stats
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Stock Utilization</span>
                <span className="font-medium">
                  {stats?.totalProducts
                    ? Math.round(
                        ((stats.soldProducts ?? 0) / stats.totalProducts) * 100
                      )
                    : 0}
                  %
                </span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary transition-all"
                  style={{
                    width: `${
                      stats?.totalProducts
                        ? Math.round(
                            ((stats.soldProducts ?? 0) / stats.totalProducts) * 100
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
              <div className="flex justify-between items-center pt-2">
                <span className="text-muted-foreground">Available</span>
                <span className="font-medium text-chart-2">
                  {stats?.availableProducts ?? 0}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Sold</span>
                <span className="font-medium text-chart-5">
                  {stats?.soldProducts ?? 0}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              Revenue Summary
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">BDT Revenue</span>
                <span className="font-bold text-lg">
                  ৳{stats?.totalRevenueBDT?.toLocaleString() ?? 0}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">USD Revenue</span>
                <span className="font-bold text-lg">
                  ${stats?.totalRevenueUSD?.toLocaleString() ?? 0}
                </span>
              </div>
              <div className="border-t pt-4">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Total Orders</span>
                  <span className="font-medium">{stats?.totalOrders ?? 0}</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

import { useState } from "react";
import { Users, UserCheck, Clock, TrendingUp, Building2, CheckCircle2 } from "lucide-react";
import {
  useGetPipelineStats,
  useGetHiringTrend,
  useGetRetentionStats,
  useGetGrowthStats,
  useListOffices,
} from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from "recharts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const CHART_COLORS = ["#3b82f6", "#22c55e", "#f59e0b", "#a855f7", "#ef4444"];

function StatCard({ label, value, sub, icon: Icon, color }: {
  label: string; value: string | number; sub?: string;
  icon: React.ElementType; color: string;
}) {
  return (
    <div data-testid={`stat-card-${label.toLowerCase().replace(/\s+/g, "-")}`}
      className="bg-card border border-border rounded-xl p-5 shadow-xs flex items-start gap-4">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${color}`}>
        <Icon className="w-5 h-5 text-white" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</p>
        <p className="text-2xl font-bold text-foreground mt-0.5">{value}</p>
        {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [officeId, setOfficeId] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const { data: offices } = useListOffices();
  const officeParam = officeId === "all" ? undefined : Number(officeId);
  const dateFromParam = dateFrom || undefined;
  const dateToParam = dateTo || undefined;

  const { data: pipeline } = useGetPipelineStats({ officeId: officeParam, dateFrom: dateFromParam, dateTo: dateToParam });
  const { data: trend } = useGetHiringTrend({ officeId: officeParam, dateFrom: dateFromParam, dateTo: dateToParam });
  const { data: retention } = useGetRetentionStats({ officeId: officeParam, dateFrom: dateFromParam, dateTo: dateToParam });
  const { data: growth } = useGetGrowthStats({ officeId: officeParam, dateFrom: dateFromParam, dateTo: dateToParam });

  const conversionRate = pipeline?.conversionRate?.toFixed(1) ?? "—";
  const avgTenureMonths = retention?.avgTenureDays
    ? Math.round(retention.avgTenureDays / 30)
    : null;

  const retentionChartData = retention?.tenureBuckets ?? [];

  const pipelineChartData = pipeline ? [
    { name: "Interviewed", value: pipeline.interviewed, fill: "#3b82f6" },
    { name: "Approved", value: pipeline.approved, fill: "#22c55e" },
    { name: "Pending Mgr", value: pipeline.pendingManager, fill: "#f59e0b" },
    { name: "Hired", value: pipeline.hired, fill: "#10b981" },
    { name: "Rejected", value: pipeline.rejected, fill: "#ef4444" },
  ] : [];

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Your recruiting and retention overview</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <Input data-testid="filter-date-from" type="date" className="w-36 bg-card text-sm" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          <span className="text-xs text-muted-foreground">to</span>
          <Input data-testid="filter-date-to" type="date" className="w-36 bg-card text-sm" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          <Select value={officeId} onValueChange={setOfficeId}>
            <SelectTrigger data-testid="filter-office" className="w-44 bg-card">
              <SelectValue placeholder="All offices" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All offices</SelectItem>
              {offices?.map((o) => (
                <SelectItem key={o.id} value={String(o.id)}>{o.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard label="Total Candidates" value={pipeline?.total ?? "—"} icon={Users} color="bg-blue-500" />
        <StatCard label="Interviewed" value={pipeline?.interviewed ?? "—"} icon={UserCheck} color="bg-indigo-500" />
        <StatCard label="Approved" value={pipeline?.approved ?? "—"} sub="ready to advance" icon={CheckCircle2} color="bg-sky-500" />
        <StatCard label="Pending Manager" value={pipeline?.pendingManager ?? "—"} sub="awaiting response" icon={Clock} color="bg-amber-500" />
        <StatCard label="Hired" value={pipeline?.hired ?? "—"} sub={`${conversionRate}% conversion`} icon={TrendingUp} color="bg-emerald-500" />
        <StatCard label="Active Employees" value={retention?.totalActive ?? "—"} icon={Building2} color="bg-violet-500" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
        {/* Hiring trend */}
        <div className="bg-card border border-border rounded-xl p-5 col-span-1 xl:col-span-2">
          <h2 className="text-sm font-semibold text-foreground mb-4">Hiring Trend — Last 12 Months</h2>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={trend ?? []} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(214 32% 91%)" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid hsl(214 32% 91%)", fontSize: 12 }} />
              <Line type="monotone" dataKey="count" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} name="Hires" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Tenure distribution */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="text-sm font-semibold text-foreground mb-1">Tenure Distribution</h2>
          {avgTenureMonths !== null && (
            <p className="text-xs text-muted-foreground mb-4">Avg: {avgTenureMonths} months</p>
          )}
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={retentionChartData} layout="vertical" margin={{ left: 0, right: 8, top: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(214 32% 91%)" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
              <YAxis dataKey="label" type="category" tick={{ fontSize: 10 }} width={80} />
              <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid hsl(214 32% 91%)", fontSize: 12 }} />
              <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} name="Employees" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Pipeline status donut */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="text-sm font-semibold text-foreground mb-2">Pipeline Status</h2>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie
                data={pipelineChartData.filter((d) => d.value > 0)}
                cx="50%" cy="50%"
                innerRadius={52} outerRadius={80}
                dataKey="value" nameKey="name"
                paddingAngle={2}
              >
                {pipelineChartData.filter((d) => d.value > 0).map((entry, i) => (
                  <Cell key={i} fill={entry.fill} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid hsl(214 32% 91%)", fontSize: 12 }} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Retention summary */}
        <div className="bg-card border border-border rounded-xl p-5 col-span-1 xl:col-span-2">
          <h2 className="text-sm font-semibold text-foreground mb-4">Retention Summary</h2>
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center">
              <p className="text-2xl font-bold text-foreground">{retention?.totalActive ?? "—"}</p>
              <p className="text-xs text-muted-foreground mt-1">Active employees</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-foreground">
                {retention?.turnoverRate != null ? `${retention.turnoverRate.toFixed(1)}%` : "—"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">Turnover rate</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-foreground">
                {retention?.medianTenureDays != null
                  ? `${Math.round(retention.medianTenureDays / 30)}mo`
                  : "—"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">Median tenure</p>
            </div>
          </div>
          {growth && (
            <div className="mt-5 pt-4 border-t border-border grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Total hires</p>
                <p className="text-lg font-semibold text-foreground mt-0.5">{growth.totalHires}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Promotion rate</p>
                <p className="text-lg font-semibold text-foreground mt-0.5">
                  {growth.promotionRate != null ? `${growth.promotionRate.toFixed(1)}%` : "—"}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

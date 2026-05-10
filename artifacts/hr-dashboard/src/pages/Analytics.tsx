import { useState } from "react";
import {
  useGetPipelineStats,
  useGetTimeToContact,
  useGetRetentionStats,
  useGetGrowthStats,
  useGetOfficeBreakdown,
  useGetHiringTrend,
  useListOffices,
} from "@workspace/api-client-react";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Cell
} from "recharts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";

function MetricTile({ label, value, unit }: { label: string; value: string | number | null | undefined; unit?: string }) {
  return (
    <div className="bg-card border border-border rounded-xl p-4">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</p>
      <p className="text-2xl font-bold text-foreground mt-1">
        {value != null ? `${value}${unit ?? ""}` : "—"}
      </p>
    </div>
  );
}

export default function Analytics() {
  const [officeId, setOfficeId] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const { data: offices } = useListOffices();

  const officeParam = officeId === "all" ? undefined : Number(officeId);
  const params = {
    officeId: officeParam,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  };

  const { data: pipeline } = useGetPipelineStats(params);
  const { data: ttc } = useGetTimeToContact(params);
  const { data: retention } = useGetRetentionStats({ officeId: officeParam, dateFrom: params.dateFrom, dateTo: params.dateTo });
  const { data: growth } = useGetGrowthStats(params);
  const { data: officeBreakdown } = useGetOfficeBreakdown({ dateFrom: params.dateFrom, dateTo: params.dateTo });
  const { data: hiringTrend } = useGetHiringTrend({ officeId: officeParam, dateFrom: params.dateFrom, dateTo: params.dateTo });

  const tenureBuckets = retention?.tenureBuckets ?? [];
  const headcountByMonth = growth?.headcountByMonth ?? [];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Analytics</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Deep dive into recruiting and retention metrics</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Select value={officeId} onValueChange={setOfficeId}>
            <SelectTrigger data-testid="filter-office" className="w-44 bg-card"><SelectValue placeholder="All offices" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All offices</SelectItem>
              {offices?.map((o) => <SelectItem key={o.id} value={String(o.id)}>{o.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input data-testid="filter-date-from" type="date" className="w-36 bg-card" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} placeholder="From" />
          <Input data-testid="filter-date-to" type="date" className="w-36 bg-card" value={dateTo} onChange={(e) => setDateTo(e.target.value)} placeholder="To" />
        </div>
      </div>

      {/* Pipeline stats */}
      <section>
        <h2 className="text-sm font-semibold text-foreground mb-3">Recruiting Pipeline</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <MetricTile label="Total Candidates" value={pipeline?.total} />
          <MetricTile label="Hired" value={pipeline?.hired} />
          <MetricTile label="Pending Manager" value={pipeline?.pendingManager} />
          <MetricTile label="Conversion Rate" value={pipeline?.conversionRate?.toFixed(1)} unit="%" />
        </div>
      </section>

      {/* Time to contact */}
      <section>
        <h2 className="text-sm font-semibold text-foreground mb-3">Speed of Process</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <MetricTile label="Avg Days: Applied to Contacted" value={ttc?.avgDaysToFirstContact?.toFixed(1)} unit=" days" />
          <MetricTile label="Avg Days: Interview to Manager Response" value={ttc?.avgDaysInterviewToManagerResponse?.toFixed(1)} unit=" days" />
          <MetricTile label="Sample Size" value={ttc?.sampleSize} unit=" candidates" />
        </div>
        {ttc && (
          <div className="mt-4 bg-card border border-border rounded-xl p-5">
            <ResponsiveContainer width="100%" height={160}>
              <BarChart
                data={[
                  { name: "Applied to Contacted", value: ttc.avgDaysToFirstContact ?? 0 },
                  { name: "Interview to Mgr Response", value: ttc.avgDaysInterviewToManagerResponse ?? 0 },
                ]}
                margin={{ top: 4, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(214 32% 91%)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid hsl(214 32% 91%)", fontSize: 12 }} formatter={(v: number) => [`${v.toFixed(1)} days`]} />
                <Bar dataKey="value" name="Avg Days" radius={[4, 4, 0, 0]}>
                  <Cell fill="#3b82f6" />
                  <Cell fill="#f59e0b" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Retention */}
      <section>
        <h2 className="text-sm font-semibold text-foreground mb-3">Retention & Tenure</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          <MetricTile label="Active Employees" value={retention?.totalActive} />
          <MetricTile label="Turnover Rate" value={retention?.turnoverRate?.toFixed(1)} unit="%" />
          <MetricTile label="Avg Tenure" value={retention?.avgTenureDays != null ? Math.round(retention.avgTenureDays / 30) : null} unit=" months" />
          <MetricTile label="Median Tenure" value={retention?.medianTenureDays != null ? Math.round(retention.medianTenureDays / 30) : null} unit=" months" />
        </div>
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wide">Tenure Distribution</p>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={tenureBuckets} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(214 32% 91%)" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid hsl(214 32% 91%)", fontSize: 12 }} />
              <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Employees" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Growth & promotions */}
      <section>
        <h2 className="text-sm font-semibold text-foreground mb-3">Growth & Promotions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
          <MetricTile label="Total Hires" value={growth?.totalHires} />
          <MetricTile label="Total Promotions" value={growth?.totalPromotions} />
          <MetricTile label="Promotion Rate" value={growth?.promotionRate?.toFixed(1)} unit="%" />
        </div>
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wide">Cumulative Headcount Over Time</p>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={growth?.cumulativeHeadcount ?? []} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(214 32% 91%)" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid hsl(214 32% 91%)", fontSize: 12 }} />
              <Line type="monotone" dataKey="count" stroke="#22c55e" strokeWidth={2} dot={{ r: 3 }} name="Active Employees" />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wide">New Hires Per Month (Last 12 months)</p>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={hiringTrend ?? []} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(214 32% 91%)" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid hsl(214 32% 91%)", fontSize: 12 }} />
              <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Hires" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Office breakdown */}
      <section>
        <h2 className="text-sm font-semibold text-foreground mb-3">Office Breakdown</h2>
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/50">
              <tr>
                {["Office", "Total Candidates", "Hired", "Active Employees", "Avg Tenure", "Promotions"].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(officeBreakdown ?? []).map((o) => (
                <tr key={o.officeId} data-testid={`row-office-${o.officeId}`} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-medium text-foreground">{o.officeName}</td>
                  <td className="px-4 py-3 text-muted-foreground">{o.totalCandidates}</td>
                  <td className="px-4 py-3 text-emerald-700 font-medium">{o.hired}</td>
                  <td className="px-4 py-3">{o.activeEmployees}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {o.avgTenureDays != null ? `${Math.round(o.avgTenureDays / 30)}mo` : "—"}
                  </td>
                  <td className="px-4 py-3 text-violet-700">{o.promotions}</td>
                </tr>
              ))}
              {(officeBreakdown ?? []).length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No office data available</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

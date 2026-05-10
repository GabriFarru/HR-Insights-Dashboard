import { Router, type IRouter } from "express";
import { eq, and, gte, lte, sql, type SQL } from "drizzle-orm";
import { db, candidatesTable, employeesTable, officesTable } from "@workspace/db";
import {
  GetPipelineStatsQueryParams,
  GetTimeToContactQueryParams,
  GetRetentionStatsQueryParams,
  GetGrowthStatsQueryParams,
  GetOfficeBreakdownQueryParams,
  GetHiringTrendQueryParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

// ─── Pipeline Stats ────────────────────────────────────────────────────────────
router.get("/analytics/pipeline", async (req, res): Promise<void> => {
  const qp = GetPipelineStatsQueryParams.safeParse(req.query);
  if (!qp.success) {
    res.status(400).json({ error: qp.error.message });
    return;
  }
  const { officeId, dateFrom, dateTo } = qp.data;

  const conditions: SQL[] = [];
  if (officeId != null) conditions.push(eq(candidatesTable.officeId, officeId));
  if (dateFrom != null) conditions.push(gte(candidatesTable.createdAt, new Date(dateFrom)));
  if (dateTo != null) conditions.push(lte(candidatesTable.createdAt, new Date(dateTo)));

  const where = conditions.length ? and(...conditions) : undefined;

  const rows = await db
    .select({ status: candidatesTable.status })
    .from(candidatesTable)
    .where(where);

  const counts: Record<string, number> = {};
  for (const row of rows) {
    counts[row.status] = (counts[row.status] ?? 0) + 1;
  }

  const total = rows.length;
  const interviewed = counts["interviewed"] ?? 0;
  const approved = counts["approved"] ?? 0;
  const pendingManager = counts["pending_manager"] ?? 0;
  const hired = counts["hired"] ?? 0;
  const rejected = counts["rejected"] ?? 0;
  const withdrawn = counts["withdrawn"] ?? 0;
  const conversionRate = total > 0 ? (hired / total) * 100 : 0;

  res.json({ total, interviewed, approved, pendingManager, hired, rejected, withdrawn, conversionRate });
});

// ─── Time to Contact ───────────────────────────────────────────────────────────
router.get("/analytics/time-to-contact", async (req, res): Promise<void> => {
  const qp = GetTimeToContactQueryParams.safeParse(req.query);
  if (!qp.success) {
    res.status(400).json({ error: qp.error.message });
    return;
  }
  const { officeId, dateFrom, dateTo } = qp.data;

  const conditions: SQL[] = [];
  if (officeId != null) conditions.push(eq(candidatesTable.officeId, officeId));
  if (dateFrom != null) conditions.push(gte(candidatesTable.createdAt, new Date(dateFrom)));
  if (dateTo != null) conditions.push(lte(candidatesTable.createdAt, new Date(dateTo)));

  const where = conditions.length ? and(...conditions) : undefined;

  const rows = await db
    .select({
      appliedAt: candidatesTable.appliedAt,
      contactedAt: candidatesTable.contactedAt,
      interviewedAt: candidatesTable.interviewedAt,
      managerRespondedAt: candidatesTable.managerRespondedAt,
    })
    .from(candidatesTable)
    .where(where);

  const contactDiffs: number[] = [];
  const managerDiffs: number[] = [];

  for (const row of rows) {
    if (row.appliedAt && row.contactedAt) {
      contactDiffs.push((row.contactedAt.getTime() - row.appliedAt.getTime()) / (1000 * 60 * 60 * 24));
    }
    if (row.interviewedAt && row.managerRespondedAt) {
      managerDiffs.push((row.managerRespondedAt.getTime() - row.interviewedAt.getTime()) / (1000 * 60 * 60 * 24));
    }
  }

  const avg = (arr: number[]) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;

  res.json({
    avgDaysToFirstContact: avg(contactDiffs),
    avgDaysInterviewToManagerResponse: avg(managerDiffs),
    sampleSize: rows.length,
  });
});

// ─── Retention Stats ───────────────────────────────────────────────────────────
router.get("/analytics/retention", async (req, res): Promise<void> => {
  const qp = GetRetentionStatsQueryParams.safeParse(req.query);
  if (!qp.success) {
    res.status(400).json({ error: qp.error.message });
    return;
  }
  const { officeId, dateFrom, dateTo } = qp.data;

  const conditions: SQL[] = [];
  if (officeId != null) conditions.push(eq(employeesTable.officeId, officeId));
  if (dateFrom != null) conditions.push(gte(employeesTable.hireDate, new Date(dateFrom)));
  if (dateTo != null) conditions.push(lte(employeesTable.hireDate, new Date(dateTo)));

  const rows = await db
    .select({
      hireDate: employeesTable.hireDate,
      terminationDate: employeesTable.terminationDate,
      status: employeesTable.status,
    })
    .from(employeesTable)
    .where(conditions.length ? and(...conditions) : undefined);

  const now = new Date();
  const tenures: number[] = rows.map((r) => {
    const end = r.terminationDate ?? now;
    return (end.getTime() - r.hireDate.getTime()) / (1000 * 60 * 60 * 24);
  });

  const totalActive = rows.filter((r) => r.status === "active").length;
  const totalInactive = rows.filter((r) => r.status === "inactive").length;

  const avg = tenures.length ? tenures.reduce((a, b) => a + b, 0) / tenures.length : null;
  const sorted = [...tenures].sort((a, b) => a - b);
  const median =
    sorted.length === 0
      ? null
      : sorted.length % 2 === 0
        ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
        : sorted[Math.floor(sorted.length / 2)];

  const turnoverRate = rows.length > 0 ? (totalInactive / rows.length) * 100 : null;

  // Tenure buckets: <90d, 3–12m, 1–2y, 2–5y, 5y+
  const buckets = [
    { label: "< 3 months", min: 0, max: 90 },
    { label: "3–12 months", min: 90, max: 365 },
    { label: "1–2 years", min: 365, max: 730 },
    { label: "2–5 years", min: 730, max: 1825 },
    { label: "5+ years", min: 1825, max: Infinity },
  ].map(({ label, min, max }) => ({
    label,
    count: tenures.filter((d) => d >= min && d < max).length,
  }));

  res.json({ totalActive, totalInactive, avgTenureDays: avg, medianTenureDays: median, turnoverRate, tenureBuckets: buckets });
});

// ─── Growth Stats ──────────────────────────────────────────────────────────────
router.get("/analytics/growth", async (req, res): Promise<void> => {
  const qp = GetGrowthStatsQueryParams.safeParse(req.query);
  if (!qp.success) {
    res.status(400).json({ error: qp.error.message });
    return;
  }
  const { officeId, dateFrom, dateTo } = qp.data;

  const conditions: SQL[] = [];
  if (officeId != null) conditions.push(eq(employeesTable.officeId, officeId));
  if (dateFrom != null) conditions.push(gte(employeesTable.hireDate, new Date(dateFrom)));
  if (dateTo != null) conditions.push(lte(employeesTable.hireDate, new Date(dateTo)));

  const rows = await db
    .select({
      hireDate: employeesTable.hireDate,
      promotionCount: employeesTable.promotionCount,
    })
    .from(employeesTable)
    .where(conditions.length ? and(...conditions) : undefined);

  const totalHires = rows.length;
  const totalPromotions = rows.reduce((sum, r) => sum + r.promotionCount, 0);
  const promotedCount = rows.filter((r) => r.promotionCount > 0).length;
  const promotionRate = totalHires > 0 ? (promotedCount / totalHires) * 100 : null;

  // Hires per month (for bar chart)
  const hiresMap: Record<string, number> = {};
  for (const row of rows) {
    const key = row.hireDate.toISOString().slice(0, 7);
    hiresMap[key] = (hiresMap[key] ?? 0) + 1;
  }
  const headcountByMonth = Object.entries(hiresMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, count]) => ({ month, count }));

  // Cumulative headcount over time: fetch ALL employees ignoring date window for cumulative calc
  // We compute cumulative active headcount per month by replaying hire + termination events
  const allRows = await db
    .select({ hireDate: employeesTable.hireDate, terminationDate: employeesTable.terminationDate, officeId: employeesTable.officeId })
    .from(employeesTable)
    .where(officeId != null ? eq(employeesTable.officeId, officeId) : undefined);

  // Build month range from earliest hire to now
  const allHireDates = allRows.map((r) => r.hireDate.toISOString().slice(0, 7)).sort();
  const startMonth = allHireDates[0] ?? new Date().toISOString().slice(0, 7);
  const endMonth = new Date().toISOString().slice(0, 7);

  const cumulativeMap: Record<string, number> = {};
  const cur = new Date(startMonth + "-01");
  const end = new Date(endMonth + "-01");
  while (cur <= end) {
    cumulativeMap[cur.toISOString().slice(0, 7)] = 0;
    cur.setMonth(cur.getMonth() + 1);
  }

  for (const month of Object.keys(cumulativeMap).sort()) {
    const monthEnd = new Date(month + "-01");
    monthEnd.setMonth(monthEnd.getMonth() + 1);
    cumulativeMap[month] = allRows.filter((r) => {
      const hired = r.hireDate < monthEnd;
      const stillActive = r.terminationDate == null || r.terminationDate >= monthEnd;
      return hired && stillActive;
    }).length;
  }

  const cumulativeHeadcount = Object.entries(cumulativeMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, count]) => ({ month, count }));

  res.json({ totalHires, totalPromotions, promotionRate, headcountByMonth, cumulativeHeadcount });
});

// ─── Office Breakdown ──────────────────────────────────────────────────────────
router.get("/analytics/office-breakdown", async (req, res): Promise<void> => {
  const qp = GetOfficeBreakdownQueryParams.safeParse(req.query);
  if (!qp.success) {
    res.status(400).json({ error: qp.error.message });
    return;
  }
  const { dateFrom, dateTo } = qp.data;

  const offices = await db.select().from(officesTable);

  const now = new Date();

  const result = await Promise.all(
    offices.map(async (office) => {
      const candidateConditions: SQL[] = [eq(candidatesTable.officeId, office.id)];
      if (dateFrom != null) candidateConditions.push(gte(candidatesTable.createdAt, new Date(dateFrom)));
      if (dateTo != null) candidateConditions.push(lte(candidatesTable.createdAt, new Date(dateTo)));

      const candidates = await db
        .select({ status: candidatesTable.status })
        .from(candidatesTable)
        .where(and(...candidateConditions));

      const employeeConditions: SQL[] = [eq(employeesTable.officeId, office.id)];
      if (dateFrom != null) employeeConditions.push(gte(employeesTable.hireDate, new Date(dateFrom)));
      if (dateTo != null) employeeConditions.push(lte(employeesTable.hireDate, new Date(dateTo)));

      const employees = await db
        .select({
          status: employeesTable.status,
          hireDate: employeesTable.hireDate,
          terminationDate: employeesTable.terminationDate,
          promotionCount: employeesTable.promotionCount,
        })
        .from(employeesTable)
        .where(and(...employeeConditions));

      const tenures = employees.map((e) => {
        const end = e.terminationDate ?? now;
        return (end.getTime() - e.hireDate.getTime()) / (1000 * 60 * 60 * 24);
      });
      const avgTenureDays = tenures.length ? tenures.reduce((a, b) => a + b, 0) / tenures.length : null;

      return {
        officeId: office.id,
        officeName: office.name,
        totalCandidates: candidates.length,
        hired: candidates.filter((c) => c.status === "hired").length,
        activeEmployees: employees.filter((e) => e.status === "active").length,
        avgTenureDays,
        promotions: employees.reduce((sum, e) => sum + e.promotionCount, 0),
      };
    }),
  );

  res.json(result);
});

// ─── Hiring Trend ──────────────────────────────────────────────────────────────
router.get("/analytics/hiring-trend", async (req, res): Promise<void> => {
  const qp = GetHiringTrendQueryParams.safeParse(req.query);
  if (!qp.success) {
    res.status(400).json({ error: qp.error.message });
    return;
  }
  const { officeId, months, dateFrom, dateTo } = qp.data;

  // Determine date window: explicit dateFrom/dateTo override months lookback
  let cutoff: Date;
  let windowEnd: Date;
  if (dateFrom) {
    cutoff = new Date(dateFrom);
  } else {
    const lookback = months ?? 12;
    cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - lookback);
  }
  windowEnd = dateTo ? new Date(dateTo) : new Date();

  const conditions: SQL[] = [gte(employeesTable.hireDate, cutoff), lte(employeesTable.hireDate, windowEnd)];
  if (officeId != null) conditions.push(eq(employeesTable.officeId, officeId));

  const rows = await db
    .select({ hireDate: employeesTable.hireDate })
    .from(employeesTable)
    .where(and(...conditions));

  // Build all months in range
  const monthMap: Record<string, number> = {};
  const cur = new Date(cutoff);
  cur.setDate(1);
  const end = new Date(windowEnd);
  end.setDate(1);
  while (cur <= end) {
    const key = cur.toISOString().slice(0, 7);
    monthMap[key] = 0;
    cur.setMonth(cur.getMonth() + 1);
  }

  for (const row of rows) {
    const key = row.hireDate.toISOString().slice(0, 7);
    if (key in monthMap) monthMap[key]++;
  }

  const result = Object.entries(monthMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, count]) => ({ month, count }));

  res.json(result);
});

export default router;

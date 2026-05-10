import { Router, type IRouter } from "express";
import { eq, and, gte, lte, type SQL } from "drizzle-orm";
import { db, candidatesTable, officesTable } from "@workspace/db";
import {
  ListCandidatesQueryParams,
  ListCandidatesResponse,
  CreateCandidateBody,
  GetCandidateParams,
  GetCandidateResponse,
  UpdateCandidateParams,
  UpdateCandidateBody,
  UpdateCandidateResponse,
  DeleteCandidateParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

function buildCandidateResult(row: { candidates: typeof candidatesTable.$inferSelect; offices: typeof officesTable.$inferSelect | null }) {
  return {
    ...row.candidates,
    officeName: row.offices?.name ?? null,
    appliedAt: row.candidates.appliedAt?.toISOString() ?? null,
    interviewedAt: row.candidates.interviewedAt?.toISOString() ?? null,
    contactedAt: row.candidates.contactedAt?.toISOString() ?? null,
    managerRespondedAt: row.candidates.managerRespondedAt?.toISOString() ?? null,
    hiredAt: row.candidates.hiredAt?.toISOString() ?? null,
    createdAt: row.candidates.createdAt.toISOString(),
    updatedAt: row.candidates.updatedAt.toISOString(),
  };
}

router.get("/candidates", async (req, res): Promise<void> => {
  const qp = ListCandidatesQueryParams.safeParse(req.query);
  if (!qp.success) {
    res.status(400).json({ error: qp.error.message });
    return;
  }
  const { officeId, status, dateFrom, dateTo } = qp.data;

  const conditions: SQL[] = [];
  if (officeId != null) conditions.push(eq(candidatesTable.officeId, officeId));
  if (status != null) conditions.push(eq(candidatesTable.status, status));
  if (dateFrom != null) conditions.push(gte(candidatesTable.createdAt, new Date(dateFrom)));
  if (dateTo != null) conditions.push(lte(candidatesTable.createdAt, new Date(dateTo)));

  const rows = await db
    .select()
    .from(candidatesTable)
    .leftJoin(officesTable, eq(candidatesTable.officeId, officesTable.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(candidatesTable.createdAt);

  res.json(ListCandidatesResponse.parse(rows.map(buildCandidateResult)));
});

router.post("/candidates", async (req, res): Promise<void> => {
  const parsed = CreateCandidateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const values: Record<string, unknown> = { ...parsed.data };
  for (const field of ["appliedAt", "interviewedAt", "contactedAt", "managerRespondedAt", "hiredAt"] as const) {
    if (typeof values[field] === "string") values[field] = new Date(values[field] as string);
  }

  const [candidate] = await db.insert(candidatesTable).values(values as typeof candidatesTable.$inferInsert).returning();
  const officeRow = candidate.officeId
    ? await db.select().from(officesTable).where(eq(officesTable.id, candidate.officeId)).limit(1)
    : [];
  res.status(201).json(GetCandidateResponse.parse(buildCandidateResult({ candidates: candidate, offices: officeRow[0] ?? null })));
});

router.get("/candidates/:id", async (req, res): Promise<void> => {
  const params = GetCandidateParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const rows = await db
    .select()
    .from(candidatesTable)
    .leftJoin(officesTable, eq(candidatesTable.officeId, officesTable.id))
    .where(eq(candidatesTable.id, params.data.id))
    .limit(1);
  if (!rows[0]) {
    res.status(404).json({ error: "Candidate not found" });
    return;
  }
  res.json(GetCandidateResponse.parse(buildCandidateResult(rows[0])));
});

router.patch("/candidates/:id", async (req, res): Promise<void> => {
  const params = UpdateCandidateParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateCandidateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const values: Record<string, unknown> = { ...parsed.data };
  for (const field of ["appliedAt", "interviewedAt", "contactedAt", "managerRespondedAt", "hiredAt"] as const) {
    if (typeof values[field] === "string") values[field] = new Date(values[field] as string);
  }

  const [candidate] = await db
    .update(candidatesTable)
    .set(values)
    .where(eq(candidatesTable.id, params.data.id))
    .returning();
  if (!candidate) {
    res.status(404).json({ error: "Candidate not found" });
    return;
  }
  const officeRow = candidate.officeId
    ? await db.select().from(officesTable).where(eq(officesTable.id, candidate.officeId)).limit(1)
    : [];
  res.json(UpdateCandidateResponse.parse(buildCandidateResult({ candidates: candidate, offices: officeRow[0] ?? null })));
});

router.delete("/candidates/:id", async (req, res): Promise<void> => {
  const params = DeleteCandidateParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [candidate] = await db
    .delete(candidatesTable)
    .where(eq(candidatesTable.id, params.data.id))
    .returning();
  if (!candidate) {
    res.status(404).json({ error: "Candidate not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;

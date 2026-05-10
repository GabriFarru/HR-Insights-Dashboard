import { Router, type IRouter } from "express";
import { eq, and, type SQL } from "drizzle-orm";
import { db, employeesTable, officesTable } from "@workspace/db";
import {
  ListEmployeesQueryParams,
  ListEmployeesResponse,
  CreateEmployeeBody,
  GetEmployeeParams,
  GetEmployeeResponse,
  UpdateEmployeeParams,
  UpdateEmployeeBody,
  UpdateEmployeeResponse,
  DeleteEmployeeParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

function buildEmployeeResult(row: { employees: typeof employeesTable.$inferSelect; offices: typeof officesTable.$inferSelect | null }) {
  return {
    ...row.employees,
    officeName: row.offices?.name ?? null,
    hireDate: row.employees.hireDate.toISOString(),
    lastPromotionDate: row.employees.lastPromotionDate?.toISOString() ?? null,
    terminationDate: row.employees.terminationDate?.toISOString() ?? null,
    createdAt: row.employees.createdAt.toISOString(),
    updatedAt: row.employees.updatedAt.toISOString(),
  };
}

router.get("/employees", async (req, res): Promise<void> => {
  const qp = ListEmployeesQueryParams.safeParse(req.query);
  if (!qp.success) {
    res.status(400).json({ error: qp.error.message });
    return;
  }
  const { officeId, status } = qp.data;

  const conditions: SQL[] = [];
  if (officeId != null) conditions.push(eq(employeesTable.officeId, officeId));
  if (status != null) conditions.push(eq(employeesTable.status, status));

  const rows = await db
    .select()
    .from(employeesTable)
    .leftJoin(officesTable, eq(employeesTable.officeId, officesTable.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(employeesTable.hireDate);

  res.json(ListEmployeesResponse.parse(rows.map(buildEmployeeResult)));
});

router.post("/employees", async (req, res): Promise<void> => {
  const parsed = CreateEmployeeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const values: Record<string, unknown> = { ...parsed.data };
  for (const field of ["hireDate", "lastPromotionDate", "terminationDate"] as const) {
    if (typeof values[field] === "string") values[field] = new Date(values[field] as string);
  }

  const [employee] = await db.insert(employeesTable).values(values as typeof employeesTable.$inferInsert).returning();
  const officeRow = employee.officeId
    ? await db.select().from(officesTable).where(eq(officesTable.id, employee.officeId)).limit(1)
    : [];
  res.status(201).json(GetEmployeeResponse.parse(buildEmployeeResult({ employees: employee, offices: officeRow[0] ?? null })));
});

router.get("/employees/:id", async (req, res): Promise<void> => {
  const params = GetEmployeeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const rows = await db
    .select()
    .from(employeesTable)
    .leftJoin(officesTable, eq(employeesTable.officeId, officesTable.id))
    .where(eq(employeesTable.id, params.data.id))
    .limit(1);
  if (!rows[0]) {
    res.status(404).json({ error: "Employee not found" });
    return;
  }
  res.json(GetEmployeeResponse.parse(buildEmployeeResult(rows[0])));
});

router.patch("/employees/:id", async (req, res): Promise<void> => {
  const params = UpdateEmployeeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateEmployeeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const values: Record<string, unknown> = { ...parsed.data };
  for (const field of ["hireDate", "lastPromotionDate", "terminationDate"] as const) {
    if (typeof values[field] === "string") values[field] = new Date(values[field] as string);
  }

  const [employee] = await db
    .update(employeesTable)
    .set(values)
    .where(eq(employeesTable.id, params.data.id))
    .returning();
  if (!employee) {
    res.status(404).json({ error: "Employee not found" });
    return;
  }
  const officeRow = employee.officeId
    ? await db.select().from(officesTable).where(eq(officesTable.id, employee.officeId)).limit(1)
    : [];
  res.json(UpdateEmployeeResponse.parse(buildEmployeeResult({ employees: employee, offices: officeRow[0] ?? null })));
});

router.delete("/employees/:id", async (req, res): Promise<void> => {
  const params = DeleteEmployeeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [employee] = await db
    .delete(employeesTable)
    .where(eq(employeesTable.id, params.data.id))
    .returning();
  if (!employee) {
    res.status(404).json({ error: "Employee not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;

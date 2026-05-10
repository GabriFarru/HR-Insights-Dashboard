import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, officesTable } from "@workspace/db";
import {
  ListOfficesResponse,
  CreateOfficeBody,
  UpdateOfficeParams,
  UpdateOfficeBody,
  UpdateOfficeResponse,
  DeleteOfficeParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/offices", async (req, res): Promise<void> => {
  const offices = await db.select().from(officesTable).orderBy(officesTable.name);
  const serialized = offices.map((o) => ({
    ...o,
    createdAt: o.createdAt instanceof Date ? o.createdAt.toISOString() : o.createdAt,
  }));
  res.json(ListOfficesResponse.parse(serialized));
});

router.post("/offices", async (req, res): Promise<void> => {
  const parsed = CreateOfficeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [office] = await db.insert(officesTable).values(parsed.data).returning();
  res.status(201).json(office);
});

router.patch("/offices/:id", async (req, res): Promise<void> => {
  const params = UpdateOfficeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateOfficeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [office] = await db
    .update(officesTable)
    .set(parsed.data)
    .where(eq(officesTable.id, params.data.id))
    .returning();
  if (!office) {
    res.status(404).json({ error: "Office not found" });
    return;
  }
  const serialized = {
    ...office,
    createdAt: office.createdAt instanceof Date ? office.createdAt.toISOString() : office.createdAt,
  };
  res.json(UpdateOfficeResponse.parse(serialized));
});

router.delete("/offices/:id", async (req, res): Promise<void> => {
  const params = DeleteOfficeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [office] = await db
    .delete(officesTable)
    .where(eq(officesTable.id, params.data.id))
    .returning();
  if (!office) {
    res.status(404).json({ error: "Office not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;

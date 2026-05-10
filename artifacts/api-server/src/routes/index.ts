import { Router, type IRouter } from "express";
import healthRouter from "./health";
import officesRouter from "./offices";
import candidatesRouter from "./candidates";
import employeesRouter from "./employees";
import analyticsRouter from "./analytics";

const router: IRouter = Router();

router.use(healthRouter);
router.use(officesRouter);
router.use(candidatesRouter);
router.use(employeesRouter);
router.use(analyticsRouter);

export default router;

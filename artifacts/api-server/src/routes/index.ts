import { Router, type IRouter } from "express";
import healthRouter from "./health";
import usersRouter from "./users";
import plantsRouter from "./plants";
import tasksRouter from "./tasks";
import aiRouter from "./ai";
import uploadRouter from "./upload";
import waitlistRouter from "./waitlist";
import shoppingRouter from "./shopping";
import gardenZonesRouter from "./gardenZones";
import climateRouter from "./climate";

const router: IRouter = Router();

router.use(healthRouter);
router.use(usersRouter);
router.use(plantsRouter);
router.use(tasksRouter);
router.use(aiRouter);
router.use(uploadRouter);
router.use(waitlistRouter);
router.use(shoppingRouter);
router.use(gardenZonesRouter);
router.use(climateRouter);

export default router;

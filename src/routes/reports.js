import { Router } from "express";
import { exportActivity, exportBoards, exportTasks } from "../controllers/reports.js";
import { authMiddleware } from "../middlewares/authmiddleware.js";

const router = Router();

router.get("/tasks", authMiddleware, exportTasks);
router.get("/boards", authMiddleware, exportBoards);
router.get("/activity", authMiddleware, exportActivity);

export default router;

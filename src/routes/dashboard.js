import { Router } from "express";

import { authMiddleware } from "../middlewares/authmiddleware.js";

import {
  getDashboardStats,
  getRecentActivities,
  getTaskPriorityStats,
  getOverdueTasks,
} from "../controllers/dashboard.js";

const router = Router();

router.get(
  "/stats",
  authMiddleware,
  getDashboardStats,
);

router.get(
  "/activities",
  authMiddleware,
  getRecentActivities,
);

router.get(
  "/priorities",
  authMiddleware,
  getTaskPriorityStats,
);

router.get(
  "/overdue",
  authMiddleware,
  getOverdueTasks,
);

export default router;
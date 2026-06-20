import { Router } from "express";

import { authMiddleware } from "../middlewares/authmiddleware.js";

import {
  getNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
} from "../controllers/notification.js";

const router = Router();

router.get("/", authMiddleware, getNotifications);

router.patch("/:notificationId/read", authMiddleware, markAsRead);

router.patch("/read-all", authMiddleware, markAllAsRead);

router.delete("/:notificationId", authMiddleware, deleteNotification);

export default router;

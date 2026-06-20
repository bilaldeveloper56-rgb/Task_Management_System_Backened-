import { Router } from "express";
import authRoutes from "./routes/auth.js";
import boardRoutes from "./routes/board.js";
import userRoutes from "./routes/user.js";
import taskRoutes from "./routes/task.js";
import commentRoutes from "./routes/comment.js";
import activityRoutes from "./routes/activity.js";
import notificationRoutes from "./routes/notification.js";
import dashboardRoutes from "./routes/dashboard.js";
import teamRoutes from "./routes/team.js";
import organizationRoutes from "./routes/organization.js";
import templatesRoutes from "./routes/templates.js";
import reportsRoutes from "./routes/reports.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/board", boardRoutes);
router.use("/user", userRoutes);
router.use("/users", userRoutes);
router.use("/task", taskRoutes);
router.use("/comment", commentRoutes);
router.use("/activity", activityRoutes);
router.use("/notification", notificationRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/team", teamRoutes);
router.use("/organization", organizationRoutes);
router.use("/templates", templatesRoutes);
router.use("/reports", reportsRoutes);

export default router;

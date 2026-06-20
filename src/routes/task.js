import { Router } from "express";
import { authMiddleware } from "../middlewares/authmiddleware.js";
import { rolemiddleware } from "../middlewares/rolemiddleware.js";
import { uploadImage } from "../config/multer.js";
import {
  assignTask,
  createTask,
  deleteTask,
  getBoardTasks,
  getSingleTask,
  getTasks,
  updateTask,
  updateTaskStatus,
  uploadTaskAttachments,
  // New upgraded actions
  createSubtask,
  updateSubtask,
  deleteSubtask,
  addLabels,
  removeLabels,
  watchTask,
  unwatchTask,
  updateTimeTracking
} from "../controllers/task.js";

const router = Router();

// General Core Task Actions
router.post(
  "/create",
  authMiddleware,
  rolemiddleware("project_manager", "admin"),
  createTask
);
router.get("/getboardtask/:boardId", authMiddleware, getBoardTasks);
router.get("/:taskId", authMiddleware, getSingleTask);

router.put(
  "/updatetask/:taskId",
  authMiddleware,
  rolemiddleware("admin", "project_manager"),
  updateTask
);

router.delete(
  "/deletetask/:taskId",
  authMiddleware,
  rolemiddleware("admin", "project_manager"),
  deleteTask
);

router.patch("/status/:taskId", authMiddleware, updateTaskStatus);

router.patch(
  "/assign/:taskId",
  authMiddleware,
  rolemiddleware("admin", "project_manager"),
  assignTask
);

router.post(
  "/attachments/:taskId",
  authMiddleware,
  uploadImage.array("attachments", 5),
  uploadTaskAttachments
);

router.get(
  "/",
  authMiddleware,
  getTasks
);

/* ==================================================
   NEW ENTERPRISE UPGRADE ROUTE BINDINGS
   ================================================== */

// Phase 3: Subtasks
router.post("/:taskId/subtask", authMiddleware, createSubtask);
router.put("/:taskId/subtask/:subtaskId", authMiddleware, updateSubtask);
router.delete("/:taskId/subtask/:subtaskId", authMiddleware, deleteSubtask);

// Phase 4: Labels & Tags
router.post("/:taskId/labels", authMiddleware, addLabels);
router.delete("/:taskId/labels", authMiddleware, removeLabels);

// Phase 5: Task Watchers
router.post("/:taskId/watch", authMiddleware, watchTask);
router.delete("/:taskId/watch/:userId", authMiddleware, unwatchTask);

// Phase 6: Time Tracking
router.patch("/:taskId/time", authMiddleware, updateTimeTracking);

export default router;

import { Router } from "express";
import { authMiddleware } from "../middlewares/authmiddleware.js";

import {
  addComment,
  getTaskComments,
  updateComment,
  deleteComment,
} from "../controllers/comment.js";

const router = Router();

router.post("/add/:taskId", authMiddleware, addComment);

router.get("/get/:taskId", authMiddleware, getTaskComments);

router.put("/update/:commentId", authMiddleware, updateComment);

router.delete("/delete/:commentId", authMiddleware, deleteComment);

export default router;

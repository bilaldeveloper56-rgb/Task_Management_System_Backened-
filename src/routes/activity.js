import { Router } from "express";
import { authMiddleware } from "../middlewares/authmiddleware.js";
import { getBoardActivity } from "../controllers/activitylog.js";

const router = Router();

router.get("/board/:boardId", authMiddleware, getBoardActivity);

export default router;

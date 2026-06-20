import { Router } from "express";
import { createTemplate, getTemplates } from "../controllers/templates.js";
import { authMiddleware } from "../middlewares/authmiddleware.js";
import { rolemiddleware } from "../middlewares/rolemiddleware.js";

const router = Router();

router.post(
  "/",
  authMiddleware,
  rolemiddleware("admin", "project_manager"),
  createTemplate
);

router.get(
  "/",
  authMiddleware,
  getTemplates
);

export default router;

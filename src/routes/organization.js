import { Router } from "express";
import {
  createOrganization,
  deleteOrganization,
  getOrganization,
  updateOrganization,
} from "../controllers/organization.js";
import { authMiddleware } from "../middlewares/authmiddleware.js";
import { rolemiddleware } from "../middlewares/rolemiddleware.js";

const router = Router();

router.post(
  "/create",
  authMiddleware,
  rolemiddleware("admin"),
  createOrganization
);

router.get(
  "/",
  authMiddleware,
  getOrganization
);

router.put(
  "/:id",
  authMiddleware,
  rolemiddleware("admin"),
  updateOrganization
);

router.delete(
  "/:id",
  authMiddleware,
  rolemiddleware("admin"),
  deleteOrganization
);

export default router;

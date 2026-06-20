import { Router } from "express";
import { createMember, getMyMembers, removeMember } from "../controllers/team.js";
import { authMiddleware } from "../middlewares/authmiddleware.js";
import { rolemiddleware } from "../middlewares/rolemiddleware.js";

const router = Router();

router.post(
  "/create-member",
  authMiddleware,
  rolemiddleware("admin", "project_manager"),
  createMember
);

router.get(
  "/my-members",
  authMiddleware,
  getMyMembers
);

router.delete(
  "/remove-member/:userId",
  authMiddleware,
  rolemiddleware("admin", "project_manager"),
  removeMember
);

export default router;

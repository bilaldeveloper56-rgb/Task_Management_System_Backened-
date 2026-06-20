import { Router } from "express";
import { authMiddleware } from "../middlewares/authmiddleware.js";
import { rolemiddleware } from "../middlewares/rolemiddleware.js";
import {
  changePassword,
  updateAvatar,
  updateProfile,
  getAllUsers,
  getAllProjectManagers,
  getManagerTeam,
  promoteManager,
  demoteManager,
  assignManager,
  getAssignableTeamMembers,
} from "../controllers/user.js";
import { uploadImage } from "../config/multer.js";

const router = Router();

router.put("/change-password", authMiddleware, changePassword);

router.put("/update-profile", authMiddleware, updateProfile);

router.put(
  "/update-avatar",
  authMiddleware,
  uploadImage.single("avatar"),
  updateAvatar,
);

// Hierarchy management routes
router.get("/", authMiddleware, rolemiddleware("admin"), getAllUsers);
router.get("/project-managers", authMiddleware, getAllProjectManagers);
router.get("/my-team", authMiddleware, rolemiddleware("project_manager", "admin"), getManagerTeam);
router.get("/assignable-team-members", authMiddleware, rolemiddleware("project_manager", "admin"), getAssignableTeamMembers);
router.patch("/:userId/promote-manager", authMiddleware, rolemiddleware("admin"), promoteManager);
router.patch("/:userId/demote-manager", authMiddleware, rolemiddleware("admin"), demoteManager);
router.patch("/:userId/assign-manager", authMiddleware, rolemiddleware("admin"), assignManager);

export default router;

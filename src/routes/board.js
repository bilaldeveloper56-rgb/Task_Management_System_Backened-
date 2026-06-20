import { Router } from "express";
import {
  addboard,
  deleteboard,
  getallboard,
  getBoardMembers,
  getsingleboard,
  inviteMember,
  removeMember,
  updateboard,
} from "../controllers/boards.js";
import { authMiddleware } from "../middlewares/authmiddleware.js";
// import { roleMiddleware } from "../middlewares/rolemiddleware.js";
// import { parseImageUpload } from "../middlewares/multermiddleware.js";
import { rolemiddleware } from "../middlewares/rolemiddleware.js";
import { uploadImage } from "../config/multer.js";
import { createBoardFromTemplate } from "../controllers/templates.js";

const router = Router();

router.post(
  "/createboard",
  authMiddleware,
  rolemiddleware("admin"),
  uploadImage.single("image"),
  addboard,
);

router.post(
  "/create-from-template",
  authMiddleware,
  rolemiddleware("admin"),
  createBoardFromTemplate
);

router.get("/getallboard", authMiddleware, getallboard);
router.get("/getsingleboard/:boardId", authMiddleware, getsingleboard);
router.put(
  "/updateboard/:boardId",
  authMiddleware,
  rolemiddleware("admin"),
  uploadImage.single("image"),
  updateboard,
);
router.delete(
  "/deleteboard/:boardId",
  authMiddleware,
  rolemiddleware("admin"),
  uploadImage.single("image"),
  deleteboard,
);

router.post(
  "/invite/:boardId",
  authMiddleware,
  rolemiddleware("admin", "project_manager"),
  inviteMember,
);

router.delete(
  "/remove-member/:boardId/:userId",
  authMiddleware,
  rolemiddleware("admin", "project_manager"),
  removeMember,
);

router.get("/members/:boardId", authMiddleware, getBoardMembers);

export default router;

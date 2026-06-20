import { Router } from "express";
import {
  forgotPassword,
  getprofile,
  login,
  logout,
  resetPassword,
  signUp,
} from "../controllers/auth.js";
import { authMiddleware } from "../middlewares/authmiddleware.js";

const router = Router();

router.post("/register", signUp);
router.post("/login", login);
router.get("/me", authMiddleware, getprofile);
router.delete("/logout", logout);
router.post("/forgot-password", forgotPassword);
// src/routes/auth.js

router.post("/reset-password", resetPassword);
export default router;

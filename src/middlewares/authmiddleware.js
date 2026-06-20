import User from "../models/User.js";
import jwt from "jsonwebtoken";
export const authMiddleware = async (req, res, next) => {
  const token = req.cookies?.token;
  if (!token) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const findedUser = await User.findById(decoded.id);
    if (!findedUser) {
      return res.status(404).json({ message: "User not found" });
    }

    req.user = findedUser;
    next();
  } catch (error) {
    return res.status(401).json({ message: "Unauthorized" });
  }
};

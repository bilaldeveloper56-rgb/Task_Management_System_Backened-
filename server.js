import express from "express";
import dotenv from "dotenv";
dotenv.config();
import { connectDB } from "./src/config/db.js";
import allRouter from "./src/app.js";
import cookie from "cookie-parser";
import { cloudinaryConfig } from "./src/config/cloudinary.js";
import http from "http";
import { initializeSocket } from "./src/socket/socket.js";
import { initCronJobs } from "./src/services/cronService.js";

import cors from "cors";

const app = express();
connectDB();
cloudinaryConfig();

const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
app.use(cors({
  origin: frontendUrl,
  credentials: true,
}));

app.use(express.json());
app.use(cookie());
app.use("/api", allRouter);

const server = http.createServer(app);

initializeSocket(server);
initCronJobs();

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server Running on port ${PORT}`);
});

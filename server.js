import express from "express";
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

app.use(cors({
  origin: "http://localhost:5173",
  credentials: true,
}));

app.use(express.json());
app.use(cookie());
app.use("/api", allRouter);

const server = http.createServer(app);

initializeSocket(server);
initCronJobs();

server.listen(5000, () => {
  console.log("Server Running");
});

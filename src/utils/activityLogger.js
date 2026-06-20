import ActivityLog from "../models/ActivityLog.js";

export const logActivity = async (req, { boardId, taskId, action, oldValue, newValue, description }) => {
  try {
    const userAgentString = req.headers["user-agent"] || "";
    let browser = "Unknown Browser";
    let device = "Desktop";

    // Detect browser
    if (userAgentString.includes("Firefox")) {
      browser = "Firefox";
    } else if (userAgentString.includes("Chrome") && !userAgentString.includes("Chromium") && !userAgentString.includes("Edg")) {
      browser = "Chrome";
    } else if (userAgentString.includes("Safari") && !userAgentString.includes("Chrome")) {
      browser = "Safari";
    } else if (userAgentString.includes("Edg")) {
      browser = "Microsoft Edge";
    } else if (userAgentString.includes("PostmanRuntime")) {
      browser = "Postman Client";
    } else if (userAgentString.includes("Mozilla")) {
      browser = "Mozilla Client";
    }

    // Detect device
    if (/Mobi|Android|iPhone|iPod/i.test(userAgentString)) {
      device = "Mobile";
    } else if (/iPad|Tablet/i.test(userAgentString)) {
      device = "Tablet";
    }

    // IP & Geolocation mocking
    const ipAddress = req.headers["x-forwarded-for"] || req.ip || req.socket.remoteAddress || "127.0.0.1";
    const location = (ipAddress === "127.0.0.1" || ipAddress === "::1" || ipAddress.includes("127.0.0.1")) 
      ? "Localhost" 
      : "Remote Server";

    await ActivityLog.create({
      board: boardId,
      task: taskId,
      performedBy: req.user._id,
      action,
      description,
      oldValue,
      newValue,
      ipAddress,
      browser,
      device,
      location,
    });
  } catch (error) {
    console.error("Error creating activity log:", error);
  }
};

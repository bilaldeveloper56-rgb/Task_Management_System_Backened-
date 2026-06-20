import cron from "node-cron";
import Task from "../models/Task.js";
import Notification from "../models/Notification.js";
import { emitSocketEvent } from "../socket/socketHelper.js";

/**
 * Initializes all system background tasks (cron schedules).
 */
export const initCronJobs = () => {
  // Daily check at midnight (0 0 * * *)
  cron.schedule("0 0 * * *", async () => {
    console.log("[Cron Service] Running daily task due-date check...");
    try {
      const today = new Date();
      
      const tomorrowStart = new Date();
      tomorrowStart.setDate(today.getDate() + 1);
      tomorrowStart.setHours(0, 0, 0, 0);

      const tomorrowEnd = new Date();
      tomorrowEnd.setDate(today.getDate() + 1);
      tomorrowEnd.setHours(23, 59, 59, 999);

      // 1. Fetch tasks due tomorrow that are not done
      const tasksDueTomorrow = await Task.find({
        dueDate: { $gte: tomorrowStart, $lte: tomorrowEnd },
        status: { $ne: "done" },
        assignedTo: { $exists: true, $ne: null }
      });

      for (const task of tasksDueTomorrow) {
        // Prevent duplicate alerts in the past 24 hours
        const hasRecentAlert = await Notification.findOne({
          receiver: task.assignedTo,
          task: task._id,
          type: "TASK_DUE",
          createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
        });

        if (!hasRecentAlert) {
          const message = `Reminder: Task "${task.title}" is due tomorrow!`;
          const notification = await Notification.create({
            receiver: task.assignedTo,
            type: "TASK_DUE",
            message,
            board: task.boardId,
            task: task._id
          });

          // Emit sockets
          emitSocketEvent(task.assignedTo.toString(), "NOTIFICATION_CREATED", notification);
          emitSocketEvent(task.assignedTo.toString(), "new-notification", {
            title: "Task Due Tomorrow",
            message
          });
        }
      }

      // 2. Fetch overdue tasks
      const overdueTasks = await Task.find({
        dueDate: { $lt: today },
        status: { $ne: "done" },
        assignedTo: { $exists: true, $ne: null }
      });

      for (const task of overdueTasks) {
        // Prevent duplicate overdue alerts in the past 24 hours
        const hasRecentOverdueAlert = await Notification.findOne({
          receiver: task.assignedTo,
          task: task._id,
          type: "TASK_DUE",
          message: /overdue/i,
          createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
        });

        if (!hasRecentOverdueAlert) {
          const message = `Alert: Task "${task.title}" is overdue!`;
          const notification = await Notification.create({
            receiver: task.assignedTo,
            type: "TASK_DUE",
            message,
            board: task.boardId,
            task: task._id
          });

          // Emit sockets
          emitSocketEvent(task.assignedTo.toString(), "NOTIFICATION_CREATED", notification);
          emitSocketEvent(task.assignedTo.toString(), "new-notification", {
            title: "Task Overdue",
            message
          });
        }
      }

      console.log("[Cron Service] Finished checking task due dates.");
    } catch (error) {
      console.error("[Cron Service] Error running due-date cron check:", error);
    }
  });

  console.log("[Cron Service] Background Scheduler successfully initialized.");
};

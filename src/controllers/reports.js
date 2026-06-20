import Task from "../models/Task.js";
import Board from "../models/Board.js";
import ActivityLog from "../models/ActivityLog.js";
import User from "../models/User.js";
import PDFDocument from "pdfkit";

// Helper to escape CSV cell values
const escapeCSV = (val) => {
  if (val === null || val === undefined) return "";
  let str = val.toString();
  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    str = str.replace(/"/g, '""');
    return `"${str}"`;
  }
  return str;
};

/**
 * GET /api/reports/tasks
 * Exports tasks based on user role and organization.
 */
export const exportTasks = async (req, res) => {
  try {
    const { format = "csv" } = req.query;
    let query = {};

    if (req.user.role === "admin") {
      query = { organization: req.user.organization };
    } else if (req.user.role === "project_manager") {
      const pmBoards = await Board.find({
        $or: [{ members: req.user._id }, { createdBy: req.user._id }]
      }).select("_id").lean();
      const boardIds = pmBoards.map(b => b._id);
      query = { boardId: { $in: boardIds } };
    } else {
      query = { assignedTo: req.user._id };
    }

    const tasks = await Task.find(query)
      .populate("boardId", "title")
      .populate("assignedTo", "name email")
      .sort({ createdAt: -1 })
      .lean();

    if (format === "pdf") {
      const doc = new PDFDocument({ margin: 30 });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", "attachment; filename=tasks_report.pdf");
      doc.pipe(res);

      doc.fontSize(20).text("ProFlow Enterprise Tasks Report", { align: "center" });
      doc.fontSize(10).text(`Generated at: ${new Date().toLocaleString()}`, { align: "center" });
      doc.moveDown(2);

      tasks.forEach((task, index) => {
        doc.fontSize(12).font("Helvetica-Bold").text(`${index + 1}. ${task.title}`);
        doc.fontSize(10).font("Helvetica").text(`Description: ${task.description || "N/A"}`);
        doc.text(`Board: ${task.boardId?.title || "N/A"}`);
        doc.text(`Status: ${task.status.toUpperCase()} | Priority: ${task.priority.toUpperCase()}`);
        doc.text(`Assignee: ${task.assignedTo?.name || "Unassigned"} (${task.assignedTo?.email || ""})`);
        doc.text(`Est. Hours: ${task.estimatedHours || 0} | Spent Hours: ${task.spentHours || 0}`);
        doc.text(`Due Date: ${task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "No Due Date"}`);
        doc.moveDown(1.5);
      });

      doc.end();
    } else {
      // CSV/Excel
      let csv = "ID,Title,Description,Board,Status,Priority,Assignee,Estimated Hours,Spent Hours,Due Date\n";
      tasks.forEach(task => {
        csv += `${escapeCSV(task._id)},${escapeCSV(task.title)},${escapeCSV(task.description)},${escapeCSV(task.boardId?.title)},${escapeCSV(task.status)},${escapeCSV(task.priority)},${escapeCSV(task.assignedTo?.name)},${task.estimatedHours || 0},${task.spentHours || 0},${task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "N/A"}\n`;
      });

      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", "attachment; filename=tasks_report.csv");
      return res.status(200).send(csv);
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/reports/boards
 * Exports boards based on user role and organization.
 */
export const exportBoards = async (req, res) => {
  try {
    const { format = "csv" } = req.query;
    let query = {};

    if (req.user.role === "admin") {
      query = { organization: req.user.organization };
    } else {
      query = {
        $or: [{ members: req.user._id }, { createdBy: req.user._id }]
      };
    }

    const boards = await Board.find(query)
      .populate("createdBy", "name email")
      .populate("members", "name email")
      .sort({ createdAt: -1 })
      .lean();

    if (format === "pdf") {
      const doc = new PDFDocument({ margin: 30 });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", "attachment; filename=boards_report.pdf");
      doc.pipe(res);

      doc.fontSize(20).text("ProFlow Enterprise Boards Report", { align: "center" });
      doc.fontSize(10).text(`Generated at: ${new Date().toLocaleString()}`, { align: "center" });
      doc.moveDown(2);

      boards.forEach((board, index) => {
        doc.fontSize(12).font("Helvetica-Bold").text(`${index + 1}. ${board.title}`);
        doc.fontSize(10).font("Helvetica").text(`Description: ${board.description || "N/A"}`);
        doc.text(`Created By: ${board.createdBy?.name || "N/A"} (${board.createdBy?.email || ""})`);
        doc.text(`Total Members: ${board.members.length}`);
        doc.text(`Status: ${board.isArchived ? "Archived" : "Active"}`);
        doc.moveDown(1.5);
      });

      doc.end();
    } else {
      // CSV/Excel
      let csv = "ID,Title,Description,Created By,Members Count,Is Archived\n";
      boards.forEach(board => {
        csv += `${escapeCSV(board._id)},${escapeCSV(board.title)},${escapeCSV(board.description)},${escapeCSV(board.createdBy?.name)},${board.members.length},${board.isArchived}\n`;
      });

      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", "attachment; filename=boards_report.csv");
      return res.status(200).send(csv);
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/reports/activity
 * Exports activity logs.
 */
export const exportActivity = async (req, res) => {
  try {
    const { format = "csv" } = req.query;
    let query = {};

    if (req.user.role === "admin") {
      // Admin sees org-wide logs
      const orgBoards = await Board.find({ organization: req.user.organization }).select("_id").lean();
      const boardIds = orgBoards.map(b => b._id);
      query = { board: { $in: boardIds } };
    } else if (req.user.role === "project_manager") {
      // PM sees logs for boards they manage/participate in
      const pmBoards = await Board.find({
        $or: [{ members: req.user._id }, { createdBy: req.user._id }]
      }).select("_id").lean();
      const boardIds = pmBoards.map(b => b._id);
      query = { board: { $in: boardIds } };
    } else {
      // Team Member sees logs for their assigned tasks or boards they participate in
      const [userBoards, userTasks] = await Promise.all([
        Board.find({ members: req.user._id }).select("_id").lean(),
        Task.find({ assignedTo: req.user._id }).select("_id").lean()
      ]);
      const boardIds = userBoards.map(b => b._id);
      const taskIds = userTasks.map(t => t._id);
      query = {
        $or: [
          { board: { $in: boardIds } },
          { task: { $in: taskIds } }
        ]
      };
    }

    const logs = await ActivityLog.find(query)
      .populate("performedBy", "name email")
      .populate("board", "title")
      .populate("task", "title")
      .sort({ createdAt: -1 })
      .lean();

    if (format === "pdf") {
      const doc = new PDFDocument({ margin: 30 });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", "attachment; filename=activity_report.pdf");
      doc.pipe(res);

      doc.fontSize(20).text("ProFlow Enterprise Audit Trail & Activity Report", { align: "center" });
      doc.fontSize(10).text(`Generated at: ${new Date().toLocaleString()}`, { align: "center" });
      doc.moveDown(2);

      logs.forEach((log, index) => {
        doc.fontSize(10).font("Helvetica-Bold").text(`${index + 1}. Action: ${log.action}`);
        doc.fontSize(9).font("Helvetica").text(`Description: ${log.description || "N/A"}`);
        doc.text(`Performed By: ${log.performedBy?.name || "N/A"} (${log.performedBy?.email || ""})`);
        doc.text(`Board: ${log.board?.title || "N/A"} | Task: ${log.task?.title || "N/A"}`);
        doc.text(`IP: ${log.ipAddress || "N/A"} | Browser: ${log.browser || "N/A"} | Device: ${log.device || "N/A"} | Location: ${log.location || "N/A"}`);
        doc.text(`Timestamp: ${new Date(log.createdAt).toLocaleString()}`);
        doc.moveDown(1);
      });

      doc.end();
    } else {
      // CSV/Excel
      let csv = "ID,Action,Description,Performed By,Board,Task,IP Address,Browser,Device,Location,Timestamp\n";
      logs.forEach(log => {
        csv += `${escapeCSV(log._id)},${escapeCSV(log.action)},${escapeCSV(log.description)},${escapeCSV(log.performedBy?.name)},${escapeCSV(log.board?.title)},${escapeCSV(log.task?.title)},${escapeCSV(log.ipAddress)},${escapeCSV(log.browser)},${escapeCSV(log.device)},${escapeCSV(log.location)},${new Date(log.createdAt).toLocaleString()}\n`;
      });

      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", "attachment; filename=activity_report.csv");
      return res.status(200).send(csv);
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

import Task from "../models/Task.js";
import Board from "../models/Board.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import { uploadCloudinary } from "../utils/uploadcloudinary.js";
import { logActivity } from "../utils/activityLogger.js";
import { emitSocketEvent } from "../socket/socketHelper.js";

/**
 * Helper to notify all watchers of a task (excluding the actor).
 */
const notifyWatchers = async (req, task, type, message) => {
  try {
    const senderId = req.user._id;
    // Populate watchers if not already populated
    const watchersList = task.watchers || [];
    
    for (const watcherId of watchersList) {
      if (watcherId.toString() !== senderId.toString()) {
        const notification = await Notification.create({
          receiver: watcherId,
          sender: senderId,
          type,
          message,
          board: task.boardId,
          task: task._id,
        });

        // Emit real-time updates
        emitSocketEvent(watcherId.toString(), "NOTIFICATION_CREATED", notification);
        emitSocketEvent(watcherId.toString(), "new-notification", {
          title: "Watched Task Update",
          message
        });
      }
    }
  } catch (error) {
    console.error("Error notifying watchers:", error);
  }
};

/**
 * Creates a new task. Inherits organization from the board.
 */
export const createTask = async (req, res) => {
  try {
    const { title, description, boardId, assignedTo, priority, dueDate, status } = req.body;

    if (!title || !boardId) {
      return res.status(400).json({
        success: false,
        message: "Title and Board are required",
      });
    }

    if (status) {
      const allowedStatus = ["todo", "in_progress", "review", "done"];
      if (!allowedStatus.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid status value",
        });
      }
    }

    const board = await Board.findById(boardId).select("assignedManager organization").lean();
    if (!board) {
      return res.status(404).json({
        success: false,
        message: "Board not found",
      });
    }

    if (req.user.role === "project_manager") {
      if (board.assignedManager?.toString() !== req.user._id.toString()) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: You are not assigned to this board."
        });
      }

      if (assignedTo) {
        const assignee = await User.findById(assignedTo).select("role manager").lean();
        if (!assignee) {
          return res.status(404).json({ success: false, message: "Assignee not found" });
        }
        if (assignee.role !== "team_member" || assignee.manager?.toString() !== req.user._id.toString()) {
          return res.status(403).json({
            success: false,
            message: "You can assign tasks only to members of your team."
          });
        }
      }
    }

    const task = await Task.create({
      title,
      description,
      boardId,
      assignedTo: assignedTo || null,
      status: status || "todo",
      priority: priority || "medium",
      dueDate: dueDate || null,
      createdBy: req.user._id,
      organization: board.organization || null,
      watchers: [req.user._id] // creator watches by default
    });

    const populatedTask = await Task.findById(task._id)
      .populate("assignedTo", "name email avatar")
      .populate("createdBy", "name email avatar");

    await logActivity(req, {
      boardId: board._id,
      taskId: task._id,
      action: "TASK_CREATED",
      description: `Task "${title}" created.`
    });

    emitSocketEvent(`board_${boardId}`, "TASK_CREATED", populatedTask);

    return res.status(201).json({
      success: true,
      message: "Task created successfully",
      data: populatedTask,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Fetches tasks on a specific board.
 */
export const getBoardTasks = async (req, res) => {
  try {
    const { boardId } = req.params;

    // Access scope validation
    const board = await Board.findById(boardId).select("assignedManager").lean();
    if (!board) {
      return res.status(404).json({ success: false, message: "Board not found" });
    }

    if (req.user.role === "project_manager") {
      if (board.assignedManager?.toString() !== req.user._id.toString()) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: You are not assigned to this board."
        });
      }
    }

    let query = { boardId };
    
    // Team Members can only see tasks assigned to them if strictly scoped
    if (req.user.role === "team_member") {
      query.assignedTo = req.user._id;
    }

    const tasks = await Task.find(query)
      .populate("assignedTo", "name email avatar")
      .populate("createdBy", "name email avatar")
      .lean();

    return res.status(200).json({
      success: true,
      total: tasks.length,
      data: tasks,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Fetches a single task.
 */
export const getSingleTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const task = await Task.findById(taskId)
      .populate("assignedTo", "name email avatar")
      .populate("createdBy", "name email avatar")
      .populate("boardId", "title members assignedManager")
      .populate("watchers", "name email avatar")
      .lean();

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    // Access validations
    if (req.user.role === "team_member" && task.assignedTo?._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "Access Forbidden: You are not assigned to this task"
      });
    }

    if (req.user.role === "project_manager") {
      const bManager = task.boardId?.assignedManager || null;
      if (bManager?.toString() !== req.user._id.toString()) {
        return res.status(403).json({
          success: false,
          message: "Access Forbidden: You are not assigned to the board of this task"
        });
      }
    }

    return res.status(200).json({
      success: true,
      data: task,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const updateTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const task = await Task.findById(taskId);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    // Restrict edits to PM or Admin
    if (req.user.role === "team_member") {
      return res.status(403).json({
        success: false,
        message: "Access Forbidden: Only Admins and Project Managers can update task properties"
      });
    }

    const board = await Board.findById(task.boardId).select("assignedManager").lean();
    if (!board) {
      return res.status(404).json({ success: false, message: "Associated board not found" });
    }

    if (req.user.role === "project_manager") {
      if (board.assignedManager?.toString() !== req.user._id.toString()) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: You are not assigned to the board of this task."
        });
      }
    }

    const { title, description, assignedTo, priority, dueDate } = req.body;

    if (assignedTo && req.user.role === "project_manager") {
      const assignee = await User.findById(assignedTo).select("role manager").lean();
      if (!assignee) {
        return res.status(404).json({ success: false, message: "Assignee not found" });
      }
      if (assignee.role !== "team_member" || assignee.manager?.toString() !== req.user._id.toString()) {
        return res.status(403).json({
          success: false,
          message: "You can assign tasks only to members of your team."
        });
      }
    }

    const oldValues = { title: task.title, description: task.description, assignedTo: task.assignedTo, priority: task.priority, dueDate: task.dueDate };

    if (title) task.title = title;
    if (description) task.description = description;
    if (assignedTo !== undefined) task.assignedTo = assignedTo || null;
    if (priority) task.priority = priority;
    if (dueDate !== undefined) task.dueDate = dueDate || null;

    await task.save();

    await logActivity(req, {
      boardId: task.boardId,
      taskId: task._id,
      action: "TASK_UPDATED",
      description: `Task "${task.title}" updated.`,
      oldValue: oldValues,
      newValue: { title: task.title, description: task.description, assignedTo: task.assignedTo, priority: task.priority, dueDate: task.dueDate }
    });

    // Notify watchers
    await notifyWatchers(req, task, "TASK_UPDATED", `Task "${task.title}" properties were updated by ${req.user.name}`);

    const populatedTask = await Task.findById(task._id)
      .populate("assignedTo", "name email avatar")
      .populate("createdBy", "name email avatar");

    emitSocketEvent(`board_${task.boardId}`, "TASK_UPDATED", populatedTask);

    return res.status(200).json({
      success: true,
      message: "Task updated successfully",
      data: populatedTask,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Deletes a task.
 */
export const deleteTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const task = await Task.findById(taskId);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    // Restrict to PM or Admin
    if (req.user.role === "team_member") {
      return res.status(403).json({
        success: false,
        message: "Access Forbidden: Only Admins and PMs can delete tasks."
      });
    }

    const board = await Board.findById(task.boardId).select("assignedManager").lean();
    if (!board) {
      return res.status(404).json({ success: false, message: "Associated board not found" });
    }

    if (req.user.role === "project_manager") {
      if (board.assignedManager?.toString() !== req.user._id.toString()) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: You are not assigned to the board of this task."
        });
      }
    }

    await logActivity(req, {
      boardId: task.boardId,
      taskId: task._id,
      action: "TASK_DELETED",
      description: `Task "${task.title}" was deleted.`
    });

    const boardId = task.boardId;
    await task.deleteOne();

    emitSocketEvent(`board_${boardId}`, "TASK_DELETED", { taskId });

    return res.status(200).json({
      success: true,
      message: "Task deleted successfully",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Updates a task's status.
 */
export const updateTaskStatus = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { status } = req.body;

    const allowedStatus = ["todo", "in_progress", "review", "done"];
    if (!allowedStatus.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status value",
      });
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    // Team Members can only change status if they are assigned to it
    if (req.user.role === "team_member" && task.assignedTo?.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "Access Forbidden: You can only update status on tasks assigned to you."
      });
    }

    const oldStatus = task.status;
    task.status = status;
    await task.save();

    await logActivity(req, {
      boardId: task.boardId,
      taskId: task._id,
      action: "TASK_STATUS_CHANGED",
      description: `Status changed from "${oldStatus}" to "${status}"`,
      oldValue: oldStatus,
      newValue: status,
    });

    // Notify watchers
    await notifyWatchers(req, task, "TASK_UPDATED", `Task "${task.title}" status changed to ${status.toUpperCase()} by ${req.user.name}`);

    const populatedTask = await Task.findById(task._id)
      .populate("assignedTo", "name email avatar")
      .populate("createdBy", "name email avatar");

    emitSocketEvent(`board_${task.boardId}`, "TASK_STATUS_CHANGED", populatedTask);

    return res.status(200).json({
      success: true,
      message: "Task status updated",
      data: populatedTask,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Assigns a user to a task.
 */
export const assignTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { userId } = req.body;

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    if (req.user.role === "team_member") {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Team members cannot assign tasks."
      });
    }

    const board = await Board.findById(task.boardId).select("assignedManager").lean();
    if (!board) {
      return res.status(404).json({ success: false, message: "Associated board not found" });
    }

    if (req.user.role === "project_manager") {
      if (board.assignedManager?.toString() !== req.user._id.toString()) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: You are not assigned to the board of this task."
        });
      }
    }

    let user = null;
    if (userId) {
      user = await User.findById(userId).select("role manager name").lean();
      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      if (req.user.role === "project_manager") {
        if (user.role !== "team_member" || user.manager?.toString() !== req.user._id.toString()) {
          return res.status(403).json({
            success: false,
            message: "You can assign tasks only to members of your team."
          });
        }
      }
    }

    const oldAssignee = task.assignedTo;
    task.assignedTo = userId || null;

    if (userId) {
      if (!task.watchers.includes(userId)) {
        task.watchers.push(userId);
      }
    }
    await task.save();

    const userName = user ? user.name : "Unassigned";

    await logActivity(req, {
      boardId: task.boardId,
      taskId: task._id,
      action: "TASK_ASSIGNED",
      description: `Task assigned to ${userName}`,
      oldValue: oldAssignee,
      newValue: userId || null,
    });

    if (userId) {
      const notification = await Notification.create({
        receiver: userId,
        sender: req.user._id,
        type: "TASK_ASSIGNED",
        message: `You have been assigned task "${task.title}"`,
        board: task.boardId,
        task: task._id,
      });

      emitSocketEvent(userId.toString(), "NOTIFICATION_CREATED", notification);
      emitSocketEvent(userId.toString(), "new-notification", {
        title: "Task Assigned",
        message: `You have been assigned task "${task.title}"`
      });
    }

    await notifyWatchers(req, task, "TASK_UPDATED", `Task "${task.title}" was assigned to ${userName}`);

    const populatedTask = await Task.findById(task._id)
      .populate("assignedTo", "name email avatar")
      .populate("createdBy", "name email avatar");

    emitSocketEvent(`board_${task.boardId}`, "TASK_UPDATED", populatedTask);

    return res.status(200).json({
      success: true,
      message: "Task assigned successfully",
      data: populatedTask,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Uploads attachments.
 */
export const uploadTaskAttachments = async (req, res) => {
  try {
    const { taskId } = req.params;
    const task = await Task.findById(taskId);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No files uploaded",
      });
    }

    const uploadedFiles = [];
    for (const file of req.files) {
      const result = await uploadCloudinary(file.buffer);
      uploadedFiles.push({
        fileName: file.originalname,
        fileType: file.mimetype,
        fileSize: file.size,
        url: result.secure_url,
        publicId: result.public_id,
        uploadedBy: req.user._id,
      });
    }

    task.attachments.push(...uploadedFiles);
    await task.save();

    await logActivity(req, {
      boardId: task.boardId,
      taskId: task._id,
      action: "ATTACHMENT_UPLOADED",
      description: `${uploadedFiles.length} file(s) uploaded to task.`
    });

    await notifyWatchers(req, task, "TASK_UPDATED", `New attachments uploaded to task "${task.title}" by ${req.user.name}`);

    const populatedTask = await Task.findById(task._id)
      .populate("assignedTo", "name email avatar")
      .populate("createdBy", "name email avatar");

    emitSocketEvent(`board_${task.boardId}`, "TASK_UPDATED", populatedTask);

    return res.status(200).json({
      success: true,
      message: "Files uploaded successfully",
      data: populatedTask,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Fetches tasks matching user role constraints and filters.
 */
export const getTasks = async (req, res) => {
  try {
    const { keyword, status, priority, assignedTo, page = 1, limit = 10 } = req.query;
    let query = {};

    // 1. Role-based query isolation
    if (req.user.role === "admin") {
      query = { organization: req.user.organization };
    } else if (req.user.role === "project_manager") {
      const pmBoards = await Board.find({
        $or: [{ members: req.user._id }, { createdBy: req.user._id }]
      }).select("_id").lean();
      const boardIds = pmBoards.map(b => b._id);
      query = { boardId: { $in: boardIds } };
    } else {
      // Team Member
      query = { assignedTo: req.user._id };
    }

    // Legacy fallback
    if (!req.user.organization && req.user.role === "admin") {
      query = {};
    }

    // 2. Add filter queries
    if (keyword) {
      query.title = { $regex: keyword, $options: "i" };
    }
    if (status) {
      query.status = status;
    }
    if (priority) {
      query.priority = priority;
    }
    if (assignedTo && req.user.role !== "team_member") {
      query.assignedTo = assignedTo;
    }

    const skip = (page - 1) * limit;

    const tasks = await Task.find(query)
      .populate("assignedTo", "name email avatar")
      .populate("createdBy", "name email avatar")
      .populate("boardId", "title")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean();

    const totalTasks = await Task.countDocuments(query);

    return res.status(200).json({
      success: true,
      currentPage: Number(page),
      totalPages: Math.ceil(totalTasks / limit),
      totalTasks,
      data: tasks,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/* ==================================================
   NEW IMPLEMENTATIONS (SUBTASKS, LABELS, WATCHERS, TIME TRACKING)
   ================================================== */

/**
 * POST /task/:taskId/subtask
 * Add a subtask.
 */
export const createSubtask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { title } = req.body;

    if (!title) {
      return res.status(400).json({ success: false, message: "Subtask title is required" });
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    task.subtasks.push({ title, completed: false });
    await task.save();

    await logActivity(req, {
      boardId: task.boardId,
      taskId: task._id,
      action: "TASK_UPDATED",
      description: `Subtask "${title}" added.`
    });

    await notifyWatchers(req, task, "TASK_UPDATED", `Subtask "${title}" added to "${task.title}" by ${req.user.name}`);

    const populatedTask = await Task.findById(task._id)
      .populate("assignedTo", "name email avatar")
      .populate("createdBy", "name email avatar");

    emitSocketEvent(`board_${task.boardId}`, "TASK_UPDATED", populatedTask);

    return res.status(201).json({ success: true, message: "Subtask added successfully", data: populatedTask });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * PUT /task/:taskId/subtask/:subtaskId
 * Updates a subtask's completion status or title.
 */
export const updateSubtask = async (req, res) => {
  try {
    const { taskId, subtaskId } = req.params;
    const { title, completed } = req.body;

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    const subtask = task.subtasks.id(subtaskId);
    if (!subtask) {
      return res.status(404).json({ success: false, message: "Subtask not found" });
    }

    if (title) subtask.title = title;
    if (completed !== undefined) {
      subtask.completed = completed;
      subtask.completedAt = completed ? new Date() : null;
    }

    await task.save();

    await logActivity(req, {
      boardId: task.boardId,
      taskId: task._id,
      action: "TASK_UPDATED",
      description: `Subtask "${subtask.title}" updated.`
    });

    await notifyWatchers(req, task, "TASK_UPDATED", `Subtask "${subtask.title}" in task "${task.title}" was updated by ${req.user.name}`);

    const populatedTask = await Task.findById(task._id)
      .populate("assignedTo", "name email avatar")
      .populate("createdBy", "name email avatar");

    emitSocketEvent(`board_${task.boardId}`, "TASK_UPDATED", populatedTask);

    return res.status(200).json({ success: true, message: "Subtask updated successfully", data: populatedTask });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * DELETE /task/:taskId/subtask/:subtaskId
 * Deletes a subtask.
 */
export const deleteSubtask = async (req, res) => {
  try {
    const { taskId, subtaskId } = req.params;

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    const subtask = task.subtasks.id(subtaskId);
    if (!subtask) {
      return res.status(404).json({ success: false, message: "Subtask not found" });
    }

    task.subtasks.pull(subtaskId);
    await task.save();

    await logActivity(req, {
      boardId: task.boardId,
      taskId: task._id,
      action: "TASK_UPDATED",
      description: `Subtask was deleted.`
    });

    await notifyWatchers(req, task, "TASK_UPDATED", `A subtask was removed from task "${task.title}" by ${req.user.name}`);

    const populatedTask = await Task.findById(task._id)
      .populate("assignedTo", "name email avatar")
      .populate("createdBy", "name email avatar");

    emitSocketEvent(`board_${task.boardId}`, "TASK_UPDATED", populatedTask);

    return res.status(200).json({ success: true, message: "Subtask deleted successfully", data: populatedTask });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * POST /task/:taskId/labels
 * Add labels to a task.
 */
export const addLabels = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { labels } = req.body; // array of string

    if (!Array.isArray(labels) || labels.length === 0) {
      return res.status(400).json({ success: false, message: "Labels array is required" });
    }

    const allowedLabels = ["Frontend", "Backend", "Bug", "Urgent", "Research", "Testing", "Feature"];
    const invalidLabels = labels.filter(l => !allowedLabels.includes(l));
    if (invalidLabels.length > 0) {
      return res.status(400).json({ success: false, message: `Invalid labels: ${invalidLabels.join(", ")}` });
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    // Merge unique
    labels.forEach(l => {
      if (!task.labels.includes(l)) {
        task.labels.push(l);
      }
    });

    await task.save();

    await logActivity(req, {
      boardId: task.boardId,
      taskId: task._id,
      action: "TASK_UPDATED",
      description: `Labels added: ${labels.join(", ")}`
    });

    await notifyWatchers(req, task, "TASK_UPDATED", `Labels (${labels.join(", ")}) added to task "${task.title}" by ${req.user.name}`);
    emitSocketEvent(`board_${task.boardId}`, "TASK_UPDATED", task);

    return res.status(200).json({ success: true, message: "Labels added successfully", data: task });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * DELETE /task/:taskId/labels
 * Removes a label from a task.
 */
export const removeLabels = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { label } = req.body; // single label string to remove

    if (!label) {
      return res.status(400).json({ success: false, message: "Label string is required in request body" });
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    task.labels = task.labels.filter(l => l !== label);
    await task.save();

    await logActivity(req, {
      boardId: task.boardId,
      taskId: task._id,
      action: "TASK_UPDATED",
      description: `Label "${label}" removed.`
    });

    await notifyWatchers(req, task, "TASK_UPDATED", `Label "${label}" was removed from task "${task.title}" by ${req.user.name}`);
    emitSocketEvent(`board_${task.boardId}`, "TASK_UPDATED", task);

    return res.status(200).json({ success: true, message: "Label removed successfully", data: task });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * POST /task/:taskId/watch
 * Follow/watch a task.
 */
export const watchTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const userId = req.body.userId || req.user._id;

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    if (task.watchers.includes(userId)) {
      return res.status(400).json({ success: false, message: "User is already watching this task" });
    }

    task.watchers.push(userId);
    await task.save();

    return res.status(200).json({ success: true, message: "Started watching task", data: task });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * DELETE /task/:taskId/watch/:userId
 * Unwatch a task.
 */
export const unwatchTask = async (req, res) => {
  try {
    const { taskId, userId } = req.params;

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    task.watchers = task.watchers.filter(wId => wId.toString() !== userId.toString());
    await task.save();

    return res.status(200).json({ success: true, message: "Stopped watching task", data: task });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * PATCH /task/:taskId/time
 * Updates time tracking metrics.
 */
export const updateTimeTracking = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { estimatedHours, spentHours } = req.body;

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    const oldValues = { estimatedHours: task.estimatedHours, spentHours: task.spentHours };

    if (estimatedHours !== undefined) task.estimatedHours = estimatedHours;
    if (spentHours !== undefined) task.spentHours = spentHours;

    await task.save();

    await logActivity(req, {
      boardId: task.boardId,
      taskId: task._id,
      action: "TASK_UPDATED",
      description: `Time tracking updated. Est: ${task.estimatedHours}h, Spent: ${task.spentHours}h.`,
      oldValue: oldValues,
      newValue: { estimatedHours: task.estimatedHours, spentHours: task.spentHours }
    });

    await notifyWatchers(req, task, "TASK_UPDATED", `Time tracking metrics on task "${task.title}" updated by ${req.user.name}`);
    emitSocketEvent(`board_${task.boardId}`, "TASK_UPDATED", task);

    return res.status(200).json({
      success: true,
      message: "Time tracking updated successfully",
      data: task
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

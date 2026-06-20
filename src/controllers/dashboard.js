import Board from "../models/Board.js";
import Task from "../models/Task.js";
import User from "../models/User.js";
import ActivityLog from "../models/ActivityLog.js";

/**
 * Returns dashboard statistics scoped by the user's role and organization tenancy.
 */
export const getDashboardStats = async (req, res) => {
  try {
    let boardQuery = {};
    let taskQuery = {};
    let userQuery = {};

    // 1. Role-based scoping
    if (req.user.role === "admin") {
      boardQuery = req.user.organization
        ? { organization: req.user.organization }
        : {};
      taskQuery = req.user.organization
        ? { organization: req.user.organization }
        : {};
      userQuery = req.user.organization
        ? { organization: req.user.organization }
        : {};
    } else if (req.user.role === "project_manager") {
      const pmBoardsQuery = { assignedManager: req.user._id };
      if (req.user.organization)
        pmBoardsQuery.organization = req.user.organization;
      const pmBoards = await Board.find(pmBoardsQuery).select("_id").lean();
      const boardIds = pmBoards.map((b) => b._id);
      boardQuery = { _id: { $in: boardIds } };
      taskQuery = { boardId: { $in: boardIds } };
      userQuery = { manager: req.user._id };
      if (req.user.organization) userQuery.organization = req.user.organization;
    } else {
      // Team Member: scoped only to their assignments and boards they participate in
      const tmBoardsQuery = { members: req.user._id };
      if (req.user.organization)
        tmBoardsQuery.organization = req.user.organization;
      const tmBoards = await Board.find(tmBoardsQuery).select("_id").lean();
      const boardIds = tmBoards.map((b) => b._id);
      boardQuery = { _id: { $in: boardIds } };
      taskQuery = { assignedTo: req.user._id };
      userQuery = { _id: req.user._id };
    }

    // Counts
    const [
      totalBoards,
      totalTasks,
      completedTasks,
      pendingTasks,
      overdueTasks,
      upcomingDeadlinesCount,
    ] = await Promise.all([
      Board.countDocuments(boardQuery),
      Task.countDocuments(taskQuery),
      Task.countDocuments({
        ...taskQuery,
        status: "done",
      }),
      Task.countDocuments({
        ...taskQuery,
        status: { $ne: "done" },
      }),
      Task.countDocuments({
        ...taskQuery,
        dueDate: { $lt: new Date() },
        status: { $ne: "done" },
      }),
      Task.countDocuments({
        ...taskQuery,
        dueDate: { $gte: new Date() },
        status: { $ne: "done" },
      }),
    ]);

    const [
      totalUsers,
      totalProjectManagers,
      totalTeamMembers,
      teamMembersCount,
    ] = await Promise.all([
      req.user.role === "admin" ? User.countDocuments(userQuery) : Promise.resolve(0),
      req.user.role === "admin" ? User.countDocuments({ ...userQuery, role: "project_manager" }) : Promise.resolve(0),
      req.user.role === "admin" ? User.countDocuments({ ...userQuery, role: "team_member" }) : Promise.resolve(0),
      req.user.role === "project_manager" ? User.countDocuments(userQuery) : Promise.resolve(0),
    ]);

    // Task Status distribution
    const [todoTasks, inProgressTasks, reviewTasks] = await Promise.all([
      Task.countDocuments({
        ...taskQuery,
        status: "todo",
      }),

      Task.countDocuments({
        ...taskQuery,
        status: "in_progress",
      }),

      Task.countDocuments({
        ...taskQuery,
        status: "review",
      }),
    ]);
    const doneTasks = completedTasks;

    // Task Priority counts
    const [low, medium, high, critical] = await Promise.all([
      Task.countDocuments({ ...taskQuery, priority: "low" }),
      Task.countDocuments({ ...taskQuery, priority: "medium" }),
      Task.countDocuments({ ...taskQuery, priority: "high" }),
      Task.countDocuments({ ...taskQuery, priority: "critical" }),
    ]);

    // Team Productivity Metrics (Completion rates)
    const teamProductivity = [];
    const users = await User.find(userQuery).select("name role").lean();

    // for (const u of users) {
    //   const uTotal = await Task.countDocuments({ assignedTo: u._id });
    //   const uDone = await Task.countDocuments({
    //     assignedTo: u._id,
    //     status: "done",
    //   });
    //   const rate = uTotal > 0 ? Math.round((uDone / uTotal) * 100) : 0;

    //   teamProductivity.push({
    //     userId: u._id,
    //     name: u.name,
    //     role: u.role,
    //     totalTasks: uTotal,
    //     completedTasks: uDone,
    //     completionRate: rate,
    //   });
    // }

    // Sort productivity by highest rate
    teamProductivity.sort((a, b) => b.completionRate - a.completionRate);

    return res.status(200).json({
      success: true,
      data: {
        totalBoards,
        totalTasks,
        completedTasks,
        pendingTasks,
        overdueTasks,
        upcomingDeadlinesCount,
        totalUsers,
        totalProjectManagers,
        totalTeamMembers,
        teamMembersCount,
        taskStatus: {
          todo: todoTasks,
          inProgress: inProgressTasks,
          review: reviewTasks,
          done: doneTasks,
        },
        taskPriority: {
          low,
          medium,
          high,
          critical,
        },
        teamProductivity,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Returns recent activity feeds.
 */
export const getRecentActivities = async (req, res) => {
  try {
    let boardIds = [];
    if (req.user.role === "admin") {
      const orgBoards = req.user.organization
        ? await Board.find({ organization: req.user.organization }).select("_id").lean()
        : await Board.find({}).select("_id").lean();
      boardIds = orgBoards.map((b) => b._id);
    } else if (req.user.role === "project_manager") {
      const pmBoards = req.user.organization
        ? await Board.find({
            organization: req.user.organization,
            assignedManager: req.user._id,
          }).select("_id").lean()
        : await Board.find({ assignedManager: req.user._id }).select("_id").lean();
      boardIds = pmBoards.map((b) => b._id);
    } else {
      const tmBoards = req.user.organization
        ? await Board.find({
            organization: req.user.organization,
            members: req.user._id,
          }).select("_id").lean()
        : await Board.find({ members: req.user._id }).select("_id").lean();
      boardIds = tmBoards.map((b) => b._id);
    }

    // Query logs matching the boards list (or all if empty)
    const activityQuery =
      boardIds.length > 0 ? { board: { $in: boardIds } } : {};

    const activities = await ActivityLog.find(activityQuery)
      .populate("performedBy", "name")
      .populate("board", "title")
      .populate("task", "title")
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    return res.status(200).json({
      success: true,
      total: activities.length,
      data: activities,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Returns task count by priorities, scoped by role and org.
 */
export const getTaskPriorityStats = async (req, res) => {
  try {
    let taskQuery = {};
    if (req.user.role === "admin") {
      taskQuery = req.user.organization
        ? { organization: req.user.organization }
        : {};
    } else if (req.user.role === "project_manager") {
      const pmQuery = { assignedManager: req.user._id };
      if (req.user.organization) pmQuery.organization = req.user.organization;
      const pmBoards = await Board.find(pmQuery).select("_id").lean();
      const boardIds = pmBoards.map((b) => b._id);
      taskQuery = { boardId: { $in: boardIds } };
    } else {
      taskQuery = { assignedTo: req.user._id };
    }

    const [low, medium, high, critical] = await Promise.all([
      Task.countDocuments({
        ...taskQuery,
        priority: "low",
      }),

      Task.countDocuments({
        ...taskQuery,
        priority: "medium",
      }),

      Task.countDocuments({
        ...taskQuery,
        priority: "high",
      }),

      Task.countDocuments({
        ...taskQuery,
        priority: "critical",
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: { low, medium, high, critical },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Returns list of overdue tasks scoped by role and org.
 */
export const getOverdueTasks = async (req, res) => {
  try {
    let taskQuery = {
      dueDate: { $lt: new Date() },
      status: { $ne: "done" },
    };

    if (req.user.role === "admin") {
      if (req.user.organization) taskQuery.organization = req.user.organization;
    } else if (req.user.role === "project_manager") {
      const pmQuery = { assignedManager: req.user._id };
      if (req.user.organization) pmQuery.organization = req.user.organization;
      const pmBoards = await Board.find(pmQuery).select("_id").lean();
      const boardIds = pmBoards.map((b) => b._id);
      taskQuery.boardId = { $in: boardIds };
    } else {
      taskQuery.assignedTo = req.user._id;
    }

    const tasks = await Task.find(taskQuery)
      .select("title dueDate status priority assignedTo boardId")
      .populate("assignedTo", "name")
      .populate("boardId", "title")
      .limit(10)
      .lean();

    return res.status(200).json({
      success: true,
      total: tasks.length,
      data: tasks,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

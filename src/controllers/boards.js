import { cloudinary } from "../config/cloudinary.js";
import Board from "../models/Board.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import { uploadCloudinary } from "../utils/uploadcloudinary.js";
import { logActivity } from "../utils/activityLogger.js";
import { emitSocketEvent } from "../socket/socketHelper.js";

/**
 * Creates a new board. Links it to the creator's organization.
 */
export const addboard = async (req, res) => {
  try {
    const { title, description, assignedManager } = req.body;

    if (!title) {
      return res.status(400).json({
        success: false,
        message: "Board title is required",
      });
    }

    if (assignedManager) {
      const pmUser = await User.findOne({ _id: assignedManager, role: "project_manager" }).select("_id").lean();
      if (!pmUser) {
        return res.status(400).json({ success: false, message: "Assigned manager must be a Project Manager" });
      }
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please provide a board image",
      });
    }

    const result = await uploadCloudinary(req.file.buffer);

    const membersList = [req.user._id];
    if (assignedManager) {
      membersList.push(assignedManager);
    }

    const newboard = await Board.create({
      title,
      description,
      boardImage: {
        url: result.secure_url,
        publicId: result.public_id,
      },
      createdBy: req.user._id,
      members: membersList,
      assignedManager: assignedManager || null,
      organization: req.user.organization || null
    });

    // Log action with audit metadata
    await logActivity(req, {
      boardId: newboard._id,
      action: "BOARD_CREATED",
      description: `Board "${title}" created.`
    });

    if (assignedManager) {
      // Send notification to PM
      const notification = await Notification.create({
        receiver: assignedManager,
        sender: req.user._id,
        type: "BOARD_ASSIGNED",
        message: `You have been assigned to board "${title}"`,
        board: newboard._id,
      });

      emitSocketEvent(assignedManager.toString(), "NOTIFICATION_CREATED", notification);
      emitSocketEvent(assignedManager.toString(), "new-notification", {
        title: "Board Assigned",
        message: `You have been assigned to board "${title}"`
      });

      // Log board assignment activity
      await logActivity(req, {
        boardId: newboard._id,
        action: "BOARD_ASSIGNED",
        description: `Board "${title}" assigned to Project Manager.`,
        newValue: assignedManager
      });
    }

    // Notify organization room if one exists
    if (req.user.organization) {
      emitSocketEvent(`org_${req.user.organization}`, "BOARD_CREATED", newboard);
    }

    return res.status(201).json({
      success: true,
      message: "Board created successfully",
      data: newboard,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Returns all boards scoped by user role and organization.
 */
export const getallboard = async (req, res) => {
  try {
    let query = {};

    if (req.user.role === "admin") {
      query = req.user.organization ? { organization: req.user.organization } : {};
    } else if (req.user.role === "project_manager") {
      query = { assignedManager: req.user._id };
      if (req.user.organization) {
        query.organization = req.user.organization;
      }
    } else {
      // Team Member sees boards they are members of
      query = { members: req.user._id };
      if (req.user.organization) {
        query.organization = req.user.organization;
      }
    }

    const boards = await Board.find(query)
      .populate("createdBy", "name email")
      .populate("members", "name email role avatar manager")
      .lean();

    return res.status(200).json({
      message: "All boards",
      success: true,
      data: boards,
      total: boards.length,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Returns a single board verifying access rights.
 */
export const getsingleboard = async (req, res) => {
  try {
    const { boardId } = req.params;
    const findboard = await Board.findById(boardId)
      .populate("createdBy", "name email")
      .populate("members", "name email role avatar manager")
      .lean();

    if (!findboard) {
      return res.status(404).json({
        success: false,
        message: "Board not found",
      });
    }

    // Authorize access
    const isMember = findboard.members.some(m => m._id.toString() === req.user._id.toString());
    const sameOrg = req.user.organization && findboard.organization && findboard.organization.toString() === req.user.organization.toString();

    if (req.user.role === "admin") {
      if (req.user.organization && !sameOrg) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: This board belongs to another organization"
        });
      }
    } else if (req.user.role === "project_manager") {
      const isAssigned = findboard.assignedManager && findboard.assignedManager.toString() === req.user._id.toString();
      if (!isAssigned) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: You are not authorized to view this board."
        });
      }
    } else {
      if (!isMember) {
        return res.status(403).json({
          success: false,
          message: "Forbidden: You are not authorized to view this board."
        });
      }
    }

    return res.status(200).json({
      message: "Board Exist",
      success: true,
      data: findboard,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message,
      success: false,
    });
  }
};

/**
 * Updates board configurations. Enforces access checks.
 */
export const updateboard = async (req, res) => {
  try {
    const { boardId } = req.params;
    const { title, description, assignedManager } = req.body;

    const findboard = await Board.findById(boardId);
    if (!findboard) {
      return res.status(404).json({
        success: false,
        message: "Board not found",
      });
    }

    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Only Admins can update boards."
      });
    }

    const oldValues = {
      title: findboard.title,
      description: findboard.description,
      assignedManager: findboard.assignedManager
    };

    if (assignedManager !== undefined) {
      if (assignedManager) {
        const pmUser = await User.findOne({ _id: assignedManager, role: "project_manager" }).select("_id").lean();
        if (!pmUser) {
          return res.status(400).json({ success: false, message: "Assigned manager must be a Project Manager" });
        }
        findboard.assignedManager = assignedManager;
        if (!findboard.members.includes(assignedManager)) {
          findboard.members.push(assignedManager);
        }
      } else {
        findboard.assignedManager = null;
      }
    }

    if (title) findboard.title = title;
    if (description) findboard.description = description;

    if (req.file) {
      if (findboard.boardImage?.publicId) {
        await cloudinary.uploader.destroy(findboard.boardImage.publicId);
      }
      const result = await uploadCloudinary(req.file.buffer);
      findboard.boardImage = {
        url: result.secure_url,
        publicId: result.public_id,
      };
    }

    await findboard.save();

    await logActivity(req, {
      boardId: findboard._id,
      action: "BOARD_UPDATED",
      description: `Board "${findboard.title}" was updated.`,
      oldValue: oldValues,
      newValue: { title: findboard.title, description: findboard.description, assignedManager: findboard.assignedManager }
    });

    if (assignedManager && (!oldValues.assignedManager || oldValues.assignedManager.toString() !== assignedManager)) {
      const notification = await Notification.create({
        receiver: assignedManager,
        sender: req.user._id,
        type: "BOARD_ASSIGNED",
        message: `You have been assigned to board "${findboard.title}"`,
        board: findboard._id,
      });

      emitSocketEvent(assignedManager.toString(), "NOTIFICATION_CREATED", notification);
      emitSocketEvent(assignedManager.toString(), "new-notification", {
        title: "Board Assigned",
        message: `You have been assigned to board "${findboard.title}"`
      });

      await logActivity(req, {
        boardId: findboard._id,
        action: "BOARD_ASSIGNED",
        description: `Board "${findboard.title}" assigned to Project Manager.`,
        newValue: assignedManager
      });
    }

    emitSocketEvent(`board_${findboard._id}`, "BOARD_UPDATED", findboard);

    return res.status(200).json({
      message: "Updated successfully",
      success: true,
      data: findboard,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Deletes a board.
 */
export const deleteboard = async (req, res) => {
  try {
    const { boardId } = req.params;
    const findboard = await Board.findById(boardId);
    if (!findboard) {
      return res.status(404).json({
        success: false,
        message: "Board not found",
      });
    }

    // Enforce ownership / role checks
    const isCreator = findboard.createdBy.toString() === req.user._id.toString();
    const sameOrg = req.user.organization && findboard.organization && findboard.organization.toString() === req.user.organization.toString();

    if (!isCreator && !(sameOrg && req.user.role === "admin")) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Only the creator or organization Admin can delete this board."
      });
    }

    await logActivity(req, {
      boardId: findboard._id,
      action: "BOARD_DELETED",
      description: `Board "${findboard.title}" deleted.`
    });

    if (findboard.boardImage?.publicId) {
      await cloudinary.uploader.destroy(findboard.boardImage.publicId);
    }

    await findboard.deleteOne();

    emitSocketEvent(`board_${boardId}`, "BOARD_DELETED", { boardId });

    return res.status(200).json({
      message: "Board Deleted Successfully",
      success: true,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Invites a user as a member to the board.
 */
export const inviteMember = async (req, res) => {
  try {
    const { boardId } = req.params;
    const { email } = req.body;

    const board = await Board.findById(boardId);
    if (!board) {
      return res.status(404).json({
        success: false,
        message: "Board not found",
      });
    }

    const user = await User.findOne({ email }).select("_id name email organization").lean();
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Verify user belongs to same organization
    if (board.organization && user.organization && board.organization.toString() !== user.organization.toString()) {
      return res.status(400).json({
        success: false,
        message: "User belongs to another organization"
      });
    }

    const alreadyMember = board.members.includes(user._id);
    if (alreadyMember) {
      return res.status(400).json({
        success: false,
        message: "User is already a member of this board",
      });
    }

    board.members.push(user._id);
    await board.save();

    const notification = await Notification.create({
      receiver: user._id,
      sender: req.user._id,
      type: "MEMBER_ADDED",
      message: `You were added to board "${board.title}"`,
      board: board._id,
    });

    await logActivity(req, {
      boardId: board._id,
      action: "MEMBER_ADDED",
      description: `Member ${user.name} added to board.`,
      newValue: { memberId: user._id }
    });

    // Sockets
    emitSocketEvent(user._id.toString(), "NOTIFICATION_CREATED", notification);
    emitSocketEvent(user._id.toString(), "new-notification", {
      title: "Board Invitation",
      message: `You were added to board "${board.title}"`
    });
    emitSocketEvent(`board_${boardId}`, "MEMBER_ADDED", { boardId, user });

    return res.status(200).json({
      success: true,
      message: "Member added successfully",
      data: board,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Removes a member from the board.
 */
export const removeMember = async (req, res) => {
  try {
    const { boardId, userId } = req.params;

    const board = await Board.findById(boardId);
    if (!board) {
      return res.status(404).json({
        success: false,
        message: "Board not found",
      });
    }

    const isMember = board.members.includes(userId);
    if (!isMember) {
      return res.status(400).json({
        success: false,
        message: "User is not a member of this board",
      });
    }

    board.members = board.members.filter(
      (mId) => mId.toString() !== userId,
    );
    await board.save();

    await logActivity(req, {
      boardId: board._id,
      action: "MEMBER_REMOVED",
      description: `Member was removed from board.`,
      oldValue: { memberId: userId }
    });

    emitSocketEvent(`board_${boardId}`, "MEMBER_REMOVED", { boardId, userId });

    return res.status(200).json({
      success: true,
      message: "Member removed successfully",
      data: board,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * Gets all members of a board.
 */
export const getBoardMembers = async (req, res) => {
  try {
    const { boardId } = req.params;

    const board = await Board.findById(boardId)
      .populate("members", "name email avatar role")
      .select("members")
      .lean();

    if (!board) {
      return res.status(404).json({
        success: false,
        message: "Board not found",
      });
    }

    return res.status(200).json({
      success: true,
      totalMembers: board.members.length,
      data: board.members,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

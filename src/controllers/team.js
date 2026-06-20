import User from "../models/User.js";
import Board from "../models/Board.js";
import Organization from "../models/Organization.js";
import bcrypt from "bcryptjs";

/**
 * Creates a new team member.
 * PMs can only create Team Members under their direct hierarchy.
 * Admins can create PMs or Team Members, and specify managers.
 */
export const createMember = async (req, res) => {
  try {
    const { name, email, password, role, manager } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email, and password are required"
      });
    }

    const isExisting = await User.findOne({ email }).select("_id").lean();
    if (isExisting) {
      return res.status(400).json({
        success: false,
        message: "User already exists"
      });
    }

    let resolvedRole = "team_member";
    let resolvedManager = null;

    if (req.user.role === "project_manager") {
      resolvedRole = "team_member";
      resolvedManager = req.user._id;
    } else if (req.user.role === "admin") {
      resolvedRole = role || "team_member";
      if (resolvedRole === "team_member" && manager) {
        resolvedManager = manager;
      }
    } else {
      return res.status(403).json({
        success: false,
        message: "Access denied. Only Admins and Project Managers can create members."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newMember = await User.create({
      name,
      email,
      password: hashedPassword,
      role: resolvedRole,
      manager: resolvedManager,
      organization: req.user.organization || null
    });

    // If creator belongs to an organization, add the new member to it
    if (req.user.organization) {
      await Organization.findByIdAndUpdate(req.user.organization, {
        $addToSet: { members: newMember._id }
      });
    }

    const savedUser = await User.findById(newMember._id).select("-password").lean();

    return res.status(201).json({
      success: true,
      message: "Member created successfully",
      data: savedUser
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Fetches the members accessible by the user based on hierarchy.
 */
export const getMyMembers = async (req, res) => {
  try {
    let members = [];

    if (req.user.role === "admin") {
      // Admins see all users in their organization
      members = await User.find({ organization: req.user.organization }).select("-password").lean();
    } else if (req.user.role === "project_manager") {
      // PMs see only their assigned team members
      members = await User.find({ manager: req.user._id }).select("-password").lean();
    } else {
      // Team Members see their manager and teammates
      if (req.user.manager) {
        const [teammates, manager] = await Promise.all([
          User.find({ manager: req.user.manager }).select("-password").lean(),
          User.findById(req.user.manager).select("-password").lean(),
        ]);
        members = [...teammates];
        if (manager) {
          members.unshift(manager);
        }
      } else {
        members = [await User.findById(req.user._id).select("-password").lean()];
      }
    }

    return res.status(200).json({
      success: true,
      total: members.length,
      data: members
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Removes a member from the team.
 * Sets manager reference to null and pulls user from all matching boards.
 */
export const removeMember = async (req, res) => {
  try {
    const { userId } = req.params;

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    // Role checks
    if (req.user.role === "project_manager" && targetUser.manager?.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: You can only remove members from your own team."
      });
    }

    // Unassign manager
    targetUser.manager = null;
    await targetUser.save();

    // Pull from relevant boards
    const boardFilter = req.user.role === "admin" 
      ? { organization: req.user.organization }
      : { createdBy: req.user._id };

    await Board.updateMany(boardFilter, {
      $pull: { members: userId }
    });

    return res.status(200).json({
      success: true,
      message: "Member removed from team successfully"
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

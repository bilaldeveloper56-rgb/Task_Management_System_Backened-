import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import { uploadCloudinary } from "../utils/uploadcloudinary.js";
import { logActivity } from "../utils/activityLogger.js";
import { emitSocketEvent } from "../socket/socketHelper.js";

export const changePassword = async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;

    if (!oldPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    // const user = await User.findById(req.user._id).select("+password");

    // const isMatch = await bcrypt.compare(oldPassword, user.password);

    // if (!isMatch) {
    //   return res.status(400).json({
    //     success: false,
    //     message: "Old password is incorrect",
    //   });
    // }

    // user.password = await bcrypt.hash(newPassword, 10);
    const user = await User.findById(req.user._id).select("+password");

    // ✅ FIX: Protect against the "Illegal arguments: string, undefined" crash
    if (!user || !user.password) {
      return res.status(400).json({
        success: false,
        message: "Account configuration issue. Please use forgot password.",
      });
    }

    const isMatch = await bcrypt.compare(oldPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Old password is incorrect",
      });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.status(200).json({
      success: true,
      message: "Password changed successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const { name } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Name field is required",
      });
    }

    // ✅ FIX: Use findByIdAndUpdate to only modify the name field
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { name } },
      { new: true, runValidators: true }, // Returns the modified document
    );

    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: updatedUser,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const updateAvatar = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload image",
      });
    }
    const existingUser = await User.findById(req.user._id);

    // Delete old avatar
    if (existingUser.avatar?.publicId) {
      await cloudinary.uploader.destroy(existingUser.avatar.publicId);
    }

    const result = await uploadCloudinary(req.file.buffer);

    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        avatar: {
          url: result.secure_url,
          publicId: result.public_id,
        },
      },
      { new: true },
    );

    return res.status(200).json({
      success: true,
      message: "Avatar updated",
      data: user,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// 1. Get All Users (Admin only)
export const getAllUsers = async (req, res) => {
  try {
    const query = req.user.organization ? { organization: req.user.organization } : {};
    const users = await User.find(query).select("-password").populate("manager", "name email").lean();
    return res.status(200).json({
      success: true,
      data: users,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// 2. Get All Project Managers
export const getAllProjectManagers = async (req, res) => {
  try {
    const query = { role: "project_manager" };
    if (req.user.organization) {
      query.organization = req.user.organization;
    }
    const managers = await User.find(query).select("name email role avatar").lean();
    return res.status(200).json({
      success: true,
      data: managers,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// 3. Get Manager Team
export const getManagerTeam = async (req, res) => {
  try {
    let query;
    if (req.user.role === "admin") {
      query = { role: "team_member" };
      if (req.user.organization) {
        query.organization = req.user.organization;
      }
    } else {
      query = { manager: req.user._id, role: "team_member" };
    }

    const team = await User.find(query).select("-password").lean();
    return res.status(200).json({
      success: true,
      data: team,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// 4. Promote User
export const promoteManager = async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const oldRole = user.role;
    if (oldRole === "project_manager") {
      return res.status(400).json({ success: false, message: "User is already a project manager" });
    }

    user.role = "project_manager";
    user.manager = null;
    await user.save();

    await logActivity(req, {
      action: "USER_PROMOTED",
      description: `User "${user.name}" promoted to Project Manager.`,
      oldValue: oldRole,
      newValue: "project_manager",
    });

    const notification = await Notification.create({
      receiver: user._id,
      sender: req.user._id,
      type: "USER_PROMOTED",
      message: "You have been promoted to Project Manager!",
    });

    emitSocketEvent(user._id.toString(), "NOTIFICATION_CREATED", notification);
    emitSocketEvent(user._id.toString(), "new-notification", {
      title: "Role Update",
      message: "You have been promoted to Project Manager!",
    });

    return res.status(200).json({
      success: true,
      message: "User promoted to Project Manager successfully",
      data: user,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// 5. Demote User
export const demoteManager = async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const oldRole = user.role;
    if (oldRole !== "project_manager") {
      return res.status(400).json({ success: false, message: "User is not a project manager" });
    }

    user.role = "team_member";
    user.manager = null;
    await user.save();

    await User.updateMany({ manager: user._id }, { manager: null });

    await logActivity(req, {
      action: "USER_DEMOTED",
      description: `User "${user.name}" demoted to Team Member.`,
      oldValue: oldRole,
      newValue: "team_member",
    });

    const notification = await Notification.create({
      receiver: user._id,
      sender: req.user._id,
      type: "USER_PROMOTED", // Reuse or general notifications
      message: "Your role has been updated to Team Member.",
    });

    emitSocketEvent(user._id.toString(), "NOTIFICATION_CREATED", notification);
    emitSocketEvent(user._id.toString(), "new-notification", {
      title: "Role Update",
      message: "Your role has been updated to Team Member.",
    });

    return res.status(200).json({
      success: true,
      message: "User demoted to Team Member successfully",
      data: user,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// 6. Assign Manager
export const assignManager = async (req, res) => {
  try {
    const { userId } = req.params;
    const managerId = req.body.managerId || req.body.manager;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (user.role !== "team_member") {
      return res.status(400).json({ success: false, message: "Only Team Members can be assigned to a manager" });
    }

    const oldManager = user.manager;

    if (managerId) {
      const manager = await User.findById(managerId);
      if (!manager) {
        return res.status(404).json({ success: false, message: "Manager not found" });
      }
      if (manager.role !== "project_manager") {
        return res.status(400).json({ success: false, message: "Assigned manager must be a Project Manager" });
      }

      user.manager = managerId;
      await user.save();

      await logActivity(req, {
        action: "MANAGER_ASSIGNED",
        description: `Team Member "${user.name}" assigned to Project Manager "${manager.name}".`,
        oldValue: oldManager,
        newValue: managerId,
      });

      const notification = await Notification.create({
        receiver: user._id,
        sender: req.user._id,
        type: "MANAGER_ASSIGNED",
        message: `You have been assigned to Project Manager: ${manager.name}`,
      });

      emitSocketEvent(user._id.toString(), "NOTIFICATION_CREATED", notification);
      emitSocketEvent(user._id.toString(), "new-notification", {
        title: "Manager Assigned",
        message: `You have been assigned to Project Manager: ${manager.name}`,
      });
    } else {
      user.manager = null;
      await user.save();

      await logActivity(req, {
        action: "MANAGER_ASSIGNED",
        description: `Team Member "${user.name}" manager unassigned.`,
        oldValue: oldManager,
        newValue: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Manager reference updated successfully",
      data: user,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get assignable team members (only team members managed by the PM or under the organization for Admins)
export const getAssignableTeamMembers = async (req, res) => {
  try {
    if (req.user.role !== "project_manager" && req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Access denied. Only Admins and Project Managers can fetch assignable team members.",
      });
    }

    let query = { role: "team_member" };
    if (req.user.role === "project_manager") {
      query.manager = req.user._id;
    } else if (req.user.role === "admin" && req.user.organization) {
      query.organization = req.user.organization;
    }

    const teamMembers = await User.find(query)
      .select("_id name email avatar")
      .lean();

    return res.status(200).json({
      success: true,
      data: teamMembers,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};


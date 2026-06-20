import Organization from "../models/Organization.js";
import User from "../models/User.js";

/**
 * Creates a new Organization. Restricted to admin role.
 */
export const createOrganization = async (req, res) => {
  try {
    const { name } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Organization name is required"
      });
    }

    const isExisting = await Organization.findOne({ name });
    if (isExisting) {
      return res.status(400).json({
        success: false,
        message: "Organization name already exists"
      });
    }

    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Only admins can register new organizations."
      });
    }

    const organization = await Organization.create({
      name,
      owner: req.user._id,
      members: [req.user._id]
    });

    // Update creator user model with the organization reference
    req.user.organization = organization._id;
    await req.user.save();

    return res.status(201).json({
      success: true,
      message: "Organization registered successfully",
      data: organization
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Fetches the organization matching the logged-in user.
 */
export const getOrganization = async (req, res) => {
  try {
    if (!req.user.organization) {
      return res.status(200).json({
        success: true,
        message: "User is not linked to any organization",
        data: null
      });
    }

    const organization = await Organization.findById(req.user.organization)
      .populate("owner", "name email role")
      .populate("members", "name email role");

    return res.status(200).json({
      success: true,
      data: organization
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Updates organization settings. Restricted to organization owner.
 */
export const updateOrganization = async (req, res) => {
  try {
    const { id } = req.params;
    const { name } = req.body;

    const organization = await Organization.findById(id);
    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found"
      });
    }

    if (organization.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "Access Denied: Only the owner of the organization can perform updates."
      });
    }

    if (name) {
      organization.name = name;
    }
    await organization.save();

    return res.status(200).json({
      success: true,
      message: "Organization updated successfully",
      data: organization
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Deletes organization. Restricted to owner. Removes references from users.
 */
export const deleteOrganization = async (req, res) => {
  try {
    const { id } = req.params;

    const organization = await Organization.findById(id);
    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found"
      });
    }

    if (organization.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "Access Denied: Only the owner of the organization can delete it."
      });
    }

    // Set organization field to null for all member users
    await User.updateMany({ organization: id }, { organization: null });

    await organization.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Organization deleted successfully"
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

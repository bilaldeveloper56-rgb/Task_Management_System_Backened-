import mongoose from "mongoose";

const activityLogSchema = new mongoose.Schema(
  {
    board: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Board",
    },

    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
    },

    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    action: {
      type: String,
      required: true,
      enum: [
        // Board Actions
        "BOARD_CREATED",
        "BOARD_UPDATED",
        "BOARD_DELETED",
        "BOARD_ARCHIVED",
        "BOARD_ASSIGNED",

        // Member Actions
        "MEMBER_ADDED",
        "MEMBER_REMOVED",

        // Task Actions
        "TASK_CREATED",
        "TASK_UPDATED",
        "TASK_DELETED",
        "TASK_ASSIGNED",
        "TASK_STATUS_CHANGED",
        "TASK_PRIORITY_CHANGED",

        // Comment Actions
        "COMMENT_ADDED",
        "COMMENT_UPDATED",
        "COMMENT_DELETED",

        // Attachment Actions
        "ATTACHMENT_UPLOADED",
        "ATTACHMENT_DELETED",

        // Company Hierarchy Actions
        "USER_PROMOTED",
        "USER_DEMOTED",
        "MANAGER_ASSIGNED",
      ],
    },

    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    oldValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    newValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    ipAddress: {
      type: String,
      default: "",
    },

    browser: {
      type: String,
      default: "",
    },

    device: {
      type: String,
      default: "",
    },

    location: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  },
);

// Indexes for faster activity timeline queries
activityLogSchema.index({
  board: 1,
  createdAt: -1,
});

activityLogSchema.index({
  task: 1,
  createdAt: -1,
});

activityLogSchema.index({
  performedBy: 1,
  createdAt: -1,
});

activityLogSchema.index({
  createdAt: -1,
});

export default mongoose.model("ActivityLog", activityLogSchema);

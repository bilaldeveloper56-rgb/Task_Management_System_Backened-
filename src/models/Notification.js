import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    type: {
      type: String,
      enum: ["TASK_ASSIGNED", "COMMENT_ADDED", "MEMBER_ADDED", "TASK_DUE", "USER_PROMOTED", "MANAGER_ASSIGNED", "BOARD_ASSIGNED"],
      required: true,
    },

    message: {
      type: String,
      required: true,
    },

    isRead: {
      type: Boolean,
      default: false,
    },

    board: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Board",
    },

    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
    },
  },
  {
    timestamps: true,
  },
);

notificationSchema.index({ receiver: 1, createdAt: -1 });
notificationSchema.index({ isRead: 1 });

export default mongoose.model("Notification", notificationSchema);

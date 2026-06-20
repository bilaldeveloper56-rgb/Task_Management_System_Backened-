import mongoose from "mongoose";

const attachmentSchema = new mongoose.Schema(
  {
    fileName: String,

    fileType: String,

    fileSize: Number,

    url: String,

    publicId: String,

    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false },
);

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Task title is required"],
      trim: true,
      maxlength: 150,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 2000,
    },

    boardId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Board",
      required: true,
    },

    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    status: {
      type: String,
      enum: ["todo", "in_progress", "review", "done"],
      default: "todo",
    },

    priority: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      default: "medium",
    },

    dueDate: {
      type: Date,
    },

    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
    },

    subtasks: [
      {
        title: {
          type: String,
          required: [true, "Subtask title is required"],
        },
        completed: {
          type: Boolean,
          default: false,
        },
        completedAt: {
          type: Date,
        },
      },
    ],

    labels: {
      type: [String],
      enum: [
        "Frontend",
        "Backend",
        "Bug",
        "Urgent",
        "Research",
        "Testing",
        "Feature",
      ],
      default: [],
    },

    watchers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    estimatedHours: {
      type: Number,
      default: 0,
    },

    spentHours: {
      type: Number,
      default: 0,
    },

    attachments: [attachmentSchema],
  },
  {
    timestamps: true,
  },
);
taskSchema.index({
  boardId: 1,
});

taskSchema.index({
  assignedTo: 1,
});

taskSchema.index({
  status: 1,
});

taskSchema.index({
  priority: 1,
});

taskSchema.index({
  dueDate: 1,
});

taskSchema.index({
  organization: 1,
});

export default mongoose.model("Task", taskSchema);

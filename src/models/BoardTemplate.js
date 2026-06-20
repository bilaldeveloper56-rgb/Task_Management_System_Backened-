import mongoose from "mongoose";

const boardTemplateSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Template name is required"],
      unique: true,
      trim: true,
    },

    description: {
      type: String,
      trim: true,
    },

    defaultTasks: [
      {
        title: {
          type: String,
          required: [true, "Default task title is required"],
        },
        description: {
          type: String,
          default: "",
        },
        priority: {
          type: String,
          enum: ["low", "medium", "high", "critical"],
          default: "medium",
        },
      },
    ],

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("BoardTemplate", boardTemplateSchema);

import mongoose from "mongoose";

const boardSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Board title is required"],
      trim: true,
      maxlength: 100,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    boardImage: {
      url: {
        type: String,
        default: "",
      },
      publicId: {
        type: String,
        default: "",
      },
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
    },

    isArchived: {
      type: Boolean,
      default: false,
    },

    assignedManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// boardSchema.index({ createdBy: 1 });
// boardSchema.index({ organization: 1 });
// boardSchema.index({ members: 1 });
// boardSchema.index({ assignedManager: 1 });

boardSchema.index({
  assignedManager: 1,
});

boardSchema.index({
  organization: 1,
});

boardSchema.index({
  members: 1,
});

export default mongoose.model("Board", boardSchema);

// import ActivityLog from "../models/ActivityLog.js";

import ActivityLog from "../models/ActivityLog.js";

export const getBoardActivity = async (req, res) => {
  try {
    const { boardId } = req.params;

    const logs = await ActivityLog.find({
      board: boardId,
    })
      .populate("performedBy", "name email")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      total: logs.length,
      data: logs,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

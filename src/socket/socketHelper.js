import { getIO } from "./socket.js";

/**
 * Utility helper to emit real-time Socket.io events.
 * @param {string} room - Room name (e.g., 'board_BOARD_ID', 'task_TASK_ID', 'user_USER_ID')
 * @param {string} eventName - Name of the event to emit
 * @param {object} data - Payload data
 */
export const emitSocketEvent = (room, eventName, data) => {
  try {
    const io = getIO();
    if (io) {
      io.to(room.toString()).emit(eventName, data);
      console.log(`[Socket.io] Emitted ${eventName} to room ${room}`);
    } else {
      console.warn("[Socket.io] Socket server not initialized yet.");
    }
  } catch (error) {
    console.error("[Socket.io] Error emitting event:", error);
  }
};

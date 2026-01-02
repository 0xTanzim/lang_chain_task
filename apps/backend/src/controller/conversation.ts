import { superAgentX } from "../graph";
import { logger } from "../utils/logger";

export class ConversationController {
  /**
   * Get full conversation history for a specific thread
   */
  static async getHistory(c: any) {
    const { thread_id } = c.req.valid("param");

    if (!thread_id) {
      return c.json({ error: "thread_id is required" }, 400);
    }

    try {
      const state = await superAgentX.getState({
        configurable: { thread_id },
      });

      if (!state || !state.values || !state.values.messages) {
        return c.json({
          thread_id,
          messages: [],
          summary: "",
          metadata: {
            exists: false
          }
        });
      }

      return c.json({
        thread_id,
        messages: state.values.messages,
        summary: state.values.summary || "",
        metadata: {
          exists: true,
          last_updated: new Date().toISOString(), // MemorySaver doesn't track this natively, but we can add it to state later if needed
        }
      });
    } catch (error: any) {
      logger.error({ error: error.message, thread_id }, "Error retrieving conversation history");
      return c.json({ error: "Failed to retrieve history" }, 500);
    }
  }

  /**
   * Clear conversation history for a specific thread
   */
  static async clearHistory(c: any) {
    const { thread_id } = c.req.valid("param");

    if (!thread_id) {
      return c.json({ error: "thread_id is required" }, 400);
    }

    try {
      // In LangGraph, we "clear" by updating the state with an empty list or using RemoveMessage
      // For MemorySaver, we can also just overwrite the state
      await superAgentX.updateState(
        { configurable: { thread_id } },
        { messages: [], summary: "" }
      );

      logger.info({ thread_id }, "Conversation history cleared");
      return c.json({ message: "History cleared successfully", thread_id });
    } catch (error: any) {
      logger.error({ error: error.message, thread_id }, "Error clearing conversation history");
      return c.json({ error: "Failed to clear history" }, 500);
    }
  }
}

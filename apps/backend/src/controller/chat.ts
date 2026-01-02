import { HumanMessage } from "@langchain/core/messages";
import { stream } from "hono/streaming";
import { v4 as uuidv4 } from "uuid";
import { superAgentX } from "../graph";
import { logger } from "../utils/logger";

export class ChatController {
  static async handleChat(c: any) {
    const { query, thread_id: requestedThreadId } = c.req.valid("json");

    if (!query) {
      logger.warn("Chat request received without query");
      return c.json({ error: "Query is required" }, 400);
    }

    const thread_id = requestedThreadId || uuidv4();
    logger.info({ thread_id, query }, "Processing chat request");

    // Set headers for SSE
    c.header("Content-Type", "text/event-stream");
    c.header("Cache-Control", "no-cache");
    c.header("Connection", "keep-alive");
    c.header("X-Content-Type-Options", "nosniff");

    return stream(c, async (stream) => {
      try {
        const result = await superAgentX.stream(
          {
            messages: [new HumanMessage(query)],
          },
          {
            streamMode: ["updates", "custom"],
            configurable: {
              thread_id,
            },
          }
        );

        for await (const [mode, chunk] of result) {
          let payload: any = null;

          if (mode === "custom") {
            payload = { type: "thought", content: chunk };
          } else if (mode === "updates") {
            const update = chunk as any;
            const nodeName = Object.keys(update)[0];
            if (update[nodeName] && update[nodeName].finalResult) {
              payload = {
                type: "final",
                content: update[nodeName].finalResult,
                metadata: {
                  thread_id,
                  node: nodeName,
                  timestamp: new Date().toISOString(),
                },
              };
            }
          }

          if (payload) {
            await stream.write(`data: ${JSON.stringify(payload)}\n\n`);
          }
        }
      } catch (error: any) {
        // Log the full error for debugging
        logger.error({
          error: error.message,
          stack: error.stack,
          cause: error.cause,
          thread_id
        }, "Error in chat stream");

        await stream.write(
          `data: ${JSON.stringify({ type: "error", content: error.message || "An unexpected error occurred" })}\n\n`
        );
      }
    });
  }
}

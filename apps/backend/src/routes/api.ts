import { createRoute, z } from "@hono/zod-openapi";
import {
  ChatRequestSchema,
  ClearHistoryResponseSchema,
  ConversationResponseSchema,
  ErrorResponseSchema,
  HealthResponseSchema,
  ModelsResponseSchema,
} from "../schema/api";

export const healthRoute = createRoute({
  method: "get",
  path: "/health",
  responses: {
    200: {
      content: {
        "application/json": {
          schema: HealthResponseSchema,
        },
      },
      description: "Health check status",
    },
  },
});

export const chatRoute = createRoute({
  method: "post",
  path: "/chat",
  request: {
    body: {
      content: {
        "application/json": {
          schema: ChatRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "SSE Stream of agent responses",
      content: {
        "text/event-stream": {
          schema: z.string().openapi({ description: "SSE data chunks" }),
        },
      },
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorResponseSchema,
        },
      },
      description: "Bad Request",
    },
  },
});

export const modelsRoute = createRoute({
  method: "get",
  path: "/models",
  responses: {
    200: {
      content: {
        "application/json": {
          schema: ModelsResponseSchema,
        },
      },
      description: "List of available models",
    },
  },
});

export const getHistoryRoute = createRoute({
  method: "get",
  path: "/conversations/{thread_id}",
  request: {
    params: z.object({
      thread_id: z.string().openapi({ example: "uuid-v4" }),
    }),
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: ConversationResponseSchema,
        },
      },
      description: "Conversation history",
    },
    404: {
      content: {
        "application/json": {
          schema: ErrorResponseSchema,
        },
      },
      description: "Conversation not found",
    },
  },
});

export const clearHistoryRoute = createRoute({
  method: "delete",
  path: "/conversations/{thread_id}",
  request: {
    params: z.object({
      thread_id: z.string().openapi({ example: "uuid-v4" }),
    }),
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: ClearHistoryResponseSchema,
        },
      },
      description: "History cleared successfully",
    },
  },
});

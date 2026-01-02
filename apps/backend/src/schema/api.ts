import { z } from "@hono/zod-openapi";

export const HealthResponseSchema = z.object({
  status: z.string().openapi({ example: "ok" }),
  timestamp: z.string().openapi({ example: "2024-01-01T00:00:00.000Z" }),
  version: z.string().openapi({ example: "1.0.0" }),
}).openapi("HealthResponse");

export const ChatRequestSchema = z.object({
  query: z.string().min(1).openapi({ description: "The user's question or command", example: "What is the capital of France?" }),
  thread_id: z.string().optional().openapi({ description: "Optional thread ID for conversation persistence", example: "uuid-v4-string" }),
}).openapi("ChatRequest");

export const ModelInfoSchema = z.object({
  id: z.string(),
  name: z.string(),
  provider: z.string(),
  description: z.string(),
});

export const ModelsResponseSchema = z.object({
  models: z.array(ModelInfoSchema),
}).openapi("ModelsResponse");

export const ConversationResponseSchema = z.object({
  thread_id: z.string(),
  messages: z.array(z.any()),
  summary: z.string(),
  metadata: z.object({
    exists: z.boolean(),
    last_updated: z.string().optional(),
  }),
}).openapi("ConversationResponse");

export const ClearHistoryResponseSchema = z.object({
  message: z.string(),
  thread_id: z.string(),
}).openapi("ClearHistoryResponse");

export const ErrorResponseSchema = z.object({
  error: z.string(),
}).openapi("ErrorResponse");

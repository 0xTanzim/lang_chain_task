import { serve } from "@hono/node-server";
import { swaggerUI } from "@hono/swagger-ui";
import { OpenAPIHono } from "@hono/zod-openapi";
import "dotenv/config";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { ChatController } from "./controller/chat";
import { ConversationController } from "./controller/conversation";
import { AVAILABLE_MODELS } from "./model/base";
import {
  chatRoute,
  clearHistoryRoute,
  getHistoryRoute,
  healthRoute,
  modelsRoute,
} from "./routes/api";
import { logger as pinoLogger } from "./utils/logger";

const app = new OpenAPIHono();

// Professional Request Logger Middleware
app.use("*", async (c, next) => {
  const start = Date.now();
  const { method, url } = c.req;

  await next();

  const duration = Date.now() - start;
  const status = c.res.status;

  pinoLogger.info(`${method} ${url} ${status} - ${duration}ms`);
});

app.use("*", secureHeaders());
app.use("*", cors());

// Swagger UI
app.get("/ui", swaggerUI({ url: "/doc" }));

// OpenAPI Documentation
app.doc("/doc", {
  openapi: "3.0.0",
  info: {
    version: "1.0.0",
    title: "Agentic Backend API",
    description: "Professional AI Agent Backend with LangGraph and Hono",
  },
});

app.get("/", (c) => {
  return c.text("🚀 Agentic Backend is running!");
});

// Health check
app.openapi(healthRoute, (c) => {
  return c.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    version: "1.0.0",
  });
});

// Chat Endpoint
app.openapi(chatRoute, ChatController.handleChat);

// Model Info
app.openapi(modelsRoute, (c) => {
  return c.json({ models: [...AVAILABLE_MODELS] });
});

// Conversation Management
app.openapi(getHistoryRoute, ConversationController.getHistory);
app.openapi(clearHistoryRoute, ConversationController.clearHistory);

const port = 3000;
pinoLogger.info(`🚀 Server is running on http://localhost:${port}`);
pinoLogger.info(`📖 Swagger UI available at http://localhost:${port}/ui`);

serve({
  fetch: app.fetch,
  port,
});

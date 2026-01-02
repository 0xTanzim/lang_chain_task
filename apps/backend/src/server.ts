import { serve } from "@hono/node-server";
import "dotenv/config";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { ChatController } from "./controller/chat";
import { logger as pinoLogger } from "./utils/logger";

const app = new Hono();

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

app.get("/", (c) => {
  return c.text("Agentic Backend is running!");
});

app.post("/chat", ChatController.handleChat);

const port = 3000;
pinoLogger.info(`🚀 Server is running on http://localhost:${port}`);

serve({
  fetch: app.fetch,
  port,
});

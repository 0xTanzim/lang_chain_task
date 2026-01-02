import { tool, ToolRuntime } from '@langchain/core/tools';
import { TavilySearch } from "@langchain/tavily";
import * as z from 'zod';

const searchTool = new TavilySearch({
  maxResults: 3,
  tavilyApiKey: process.env.TAVILY_API_KEY || '',
});

// ========================================
// SEARCH TOOLS
// ========================================

export const webSearch = tool(
  async ({ query }, config: ToolRuntime) => {
    config.writer?.("🌐 Searching the web...");
    try {
      const results = await searchTool.invoke({ query }, config);
      return results;
    } catch (error: any) {
      return `Search Error: ${error.message}`;
    }
  },
  {
    name: "web_search",
    description: "Search the internet for general information.",
    schema: z.object({ query: z.string() }),
  }
);

export const getNews = tool(
  async ({ topic }, config: ToolRuntime) => {
    config.writer?.("📰 Fetching news...");
    try {
      const results = await searchTool.invoke({ query: topic, topic: "news" }, config);
      return results;
    } catch (error: any) {
      return `News Error: ${error.message}`;
    }
  },
  {
    name: "get_news",
    description: "Get latest news on a topic.",
    schema: z.object({ topic: z.string() }),
  }
);

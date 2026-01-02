---
description: 'Instructions for using LangChain with TypeScript/JavaScript'
applyTo: '**'
---

# LangChain TypeScript Instructions

These instructions guide GitHub Copilot in generating code and documentation for LangChain applications in TypeScript and JavaScript. Focus on LangChain-specific patterns, APIs, and type-safe best practices.

## Runnable Interface (LangChain-specific)

LangChain's `Runnable` interface is the foundation for composing and executing chains, chat models, output parsers, retrievers, and LangGraph graphs. In JS/TS, composition is achieved via the `.pipe()` method.

**Key LangChain-specific features:**

- All major LangChain components (chat models, output parsers, retrievers, graphs) implement the `Runnable` interface.
- Core methods: `invoke`, `batch`, `stream`, and `streamEvents`. All return `Promise` or `AsyncIterator`.
- Compose Runnables with `.pipe()`: `const chain = prompt.pipe(model).pipe(parser)`.
- Batching (`batch`) is optimized for parallel API calls; use `maxConcurrency` in the `RunnableConfig` object to control parallelism.
- Use `RunnableLambda` for simple functional transforms and `RunnableSequence` for explicit chains.
- Propagate `RunnableConfig` (tags, metadata, callbacks) by passing it as the second argument to `invoke`, `stream`, etc.
- Configure runtime attributes with `.configurableFields()` and `.configurableAlternatives()` for dynamic behavior.

**Best practices:**

- Use `streamEvents` for granular tracing of intermediate steps in complex chains.
- Prefer `.pipe()` over manual function nesting for readability and built-in tracing.
- Use `RunnableConfig` to pass `tags` and `metadata` for better LangSmith observability.
- Wrap custom logic in `RunnableLambda.from()` to maintain the Runnable interface throughout your pipeline.

## Chat Models

LangChain provides a unified interface for chat models using a list of message objects as input and output.

- Import messages from `@langchain/core/messages`: `SystemMessage`, `HumanMessage`, `AIMessage`, `ToolMessage`.
- Use `bindTools(tools)` for attaching tool definitions.
- Use `withStructuredOutput(schema)` for guaranteed JSON/Zod-validated responses.

Example:
```typescript
import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";

const chat = new ChatOpenAI({
  model: "gpt-4",
  temperature: 0,
});

const response = await chat.invoke([
  new SystemMessage("You are a helpful assistant."),
  new HumanMessage("What is LangChain?"),
]);

console.log(response.content);
```

## Tools & Tool Calling

Define tools using the `tool()` function with a Zod schema for strict type safety.

```typescript
import { tool } from "@langchain/core/tools";
import { z } from "zod";

const searchTool = tool(
  async ({ query }) => {
    // Implement tool logic here
    return `Results for: ${query}`;
  },
  {
    name: "search",
    description: "Search the web for information.",
    schema: z.object({
      query: z.string().describe("The search query"),
    }),
  }
);

// Bind to model
const modelWithTools = model.bindTools([searchTool]);
```

## Vector Stores

Use the `VectorStore` interface for semantic search and RAG.

- Use `InMemoryVectorStore` for development and testing.
- Use `addDocuments(documents)` and `similaritySearch(query, k)` for core operations.
- Always initialize with an `Embeddings` implementation (e.g., `OpenAIEmbeddings`).

```typescript
import { InMemoryVectorStore } from "langchain/vectorstores/memory";
import { OpenAIEmbeddings } from "@langchain/openai";
import { Document } from "@langchain/core/documents";

const vectorStore = new InMemoryVectorStore(new OpenAIEmbeddings());
await vectorStore.addDocuments([
  new Document({ pageContent: "LangChain is great!", metadata: { id: 1 } }),
]);

const results = await vectorStore.similaritySearch("How is LangChain?", 1);
```

## Best Practices & Patterns

- **LCEL Composition**: Use `.pipe()` exclusively for building chains.
- **Type Safety**: Use Zod schemas with `withStructuredOutput` to ensure valid data models.
- **Async Patterns**: Use `for await...of` with `stream()` or `streamEvents()` for responsive UIs.
- **Error Handling**: Use `RunnableRetry` for automated retries on API failures.
- **Observability**: Always include `tags` and `metadata` in your `RunnableConfig` to simplify LangSmith debugging.
- **Security**: Treat model outputs as untrusted; use Zod to validate all structured outputs before processing.
```

**Relevant docs:**
- [LangChain JS/TS Expression Language (LCEL)](https://js.langchain.com/docs/concepts/lcel)
- [Chat Models in JS/TS](https://js.langchain.com/docs/concepts/chat_models)
- [Tool Calling with JS/TS](https://js.langchain.com/docs/concepts/tool_calling)
- [Vector Stores in JS/TS](https://js.langchain.com/docs/concepts/vectorstores)
